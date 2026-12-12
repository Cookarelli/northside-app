import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateRetailEarnedSpend, classifyRetailLine, usdCents,
  RETAIL_PRODUCT_TYPES, SERVICE_PRODUCT_TYPES, LOUNGE_PRODUCT_TYPES, RETAIL_SHOP,
} from "./policy.mjs";

// Synthetic fixtures only. No production customer/order identifiers or records.
const gid = (type, id) => `gid://shopify/${type}/${id}`;
const bag = (amount, currencyCode = "USD") => ({ shopMoney: { amount, currencyCode } });
const connection = (nodes) => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
const context = { shop: RETAIL_SHOP, enrolledAt: "2026-12-12T08:00:00Z", expectedCustomerId: gid("Customer", 1) };
function line(id = 1, amount = "90.00", productType = "Baseball", overrides = {}) {
  return {
    id: gid("LineItem", id), isGiftCard: false, quantity: 1, currentQuantity: 1,
    sellingPlan: null,
    product: { id: gid("Product", id), productType, vendor: "Northside Retail", tags: [] },
    priceAfterAllDiscountsBeforeTaxesSet: bag(amount), ...overrides,
  };
}
function payment(id = 1, amount = "100.00", overrides = {}) {
  return {
    id: gid("OrderTransaction", id), kind: "SALE", status: "SUCCESS", test: false,
    processedAt: "2026-12-12T08:05:00Z", amountSet: bag(amount), ...overrides,
  };
}
function order(overrides = {}) {
  return {
    id: gid("Order", 1), customer: { id: gid("Customer", 1) }, name: "#FIXTURE-1",
    createdAt: "2026-12-12T08:04:00Z", updatedAt: "2026-12-12T09:00:00Z",
    processedAt: "2026-12-12T08:04:00Z", cancelledAt: null, test: false,
    currencyCode: "USD", sourceName: "pos", fullyPaid: true, displayFinancialStatus: "PAID",
    totalPriceSet: bag("100.00"), totalReceivedSet: bag("100.00"), currentTotalPriceSet: bag("100.00"),
    totalRefundedSet: bag("0.00"), refundDiscrepancySet: bag("0.00"),
    transactions: [payment()], lineItems: connection([line()]), refunds: [], ...overrides,
  };
}
function refund(overrides = {}) {
  return {
    id: gid("Refund", 1), updatedAt: "2026-12-12T08:30:00Z", order: { id: gid("Order", 1) },
    totalRefundedSet: bag("50.00"), orderAdjustments: connection([]),
    refundLineItems: connection([{ id: gid("RefundLineItem", 1), lineItem: { id: gid("LineItem", 1) }, quantity: 1, subtotalSet: bag("45.00"), totalTaxSet: bag("5.00") }]),
    refundShippingLines: connection([]),
    transactions: connection([payment(2, "50.00", { kind: "REFUND", processedAt: "2026-12-12T08:30:00Z" })]),
    ...overrides,
  };
}
function returnedOrder(overrides = {}) {
  return order({
    displayFinancialStatus: "PARTIALLY_REFUNDED", currentTotalPriceSet: bag("50.00"), totalRefundedSet: bag("50.00"),
    lineItems: connection([line(1, "45.00", "Baseball", { quantity: 2 })]), refunds: [refund()], ...overrides,
  });
}
const calculate = (value, options = context) => calculateRetailEarnedSpend(value, options);

test("every approved exact Retail type is eligible, including escaped comma metadata", () => {
  for (const type of RETAIL_PRODUCT_TYPES) {
    assert.equal(classifyRetailLine(line(1, "1.00", type)).eligible, true, type);
    assert.equal(classifyRetailLine(line(1, "1.00", ` ${type.toUpperCase()} `)).eligible, true, type);
  }
});

test("every known service and Lounge type is excluded even with the sealed-pack tag", () => {
  for (const type of [...SERVICE_PRODUCT_TYPES, ...LOUNGE_PRODUCT_TYPES]) {
    const item = line(1, "1.00", type);
    item.product.tags = ["northside-online-sealed"];
    assert.equal(classifyRetailLine(item).eligible, false, type);
  }
});

test("Lounge vendor/tag and gift-card flags override a Retail product type", () => {
  for (const product of [
    { ...line().product, vendor: " NORTHSIDE LOUNGE " },
    { ...line().product, tags: ["Northside Lounge"] },
  ]) assert.equal(classifyRetailLine(line(1, "90", "Baseball", { product })).eligible, false);
  assert.equal(classifyRetailLine(line(1, "90", "Baseball", { isGiftCard: true })).reason, "gift_card");
  assert.equal(classifyRetailLine(line(1, "90", "Baseball", { isGiftCard: undefined })).eligible, false);
});

test("unknown metadata/title matches are excluded; only approved uncategorized sealed packs get the exception", () => {
  for (const type of ["", "Uncategorized", "New product", "NASCAR (OTHER)", "Baseball Service"]) {
    const item = line(1, "90", type);
    item.title = "Baseball Retail Sports Cards";
    assert.equal(classifyRetailLine(item).eligible, false, type);
  }
  for (const type of ["", "Uncategorized"]) {
    const item = line(1, "90", type);
    item.product.tags = ["northside-online-sealed"];
    assert.equal(classifyRetailLine(item).eligible, true);
  }
  const unrelated = line(1, "90", "Mystery Service");
  unrelated.product.tags = ["northside-online-sealed", "ns:group:baseball"];
  assert.equal(classifyRetailLine(unrelated).eligible, false);
  assert.equal(classifyRetailLine(line(1, "90", "Baseball", { product: null })).eligible, false);
});

test("integer USD parsing is exact and rejects extra precision, bad currency, overflow and negatives", () => {
  for (const [amount, expected] of [["0", 0], ["0.01", 1], ["1.1", 110], ["123456.78", 12345678]]) {
    assert.equal(usdCents(bag(amount).shopMoney), expected);
  }
  for (const amount of ["1.001", "1e2", "NaN", "1,000.00", "-1.00", "90071992547410.00"]) {
    assert.throws(() => usdCents(bag(amount).shopMoney));
  }
  assert.throws(() => usdCents(bag("1.00", "CAD").shopMoney));
  assert.equal(usdCents(bag("-0.01").shopMoney, { allowNegative: true }), -1);
});

test("counts the full discounted pre-tax line once, without quantity multiplication or tax/shipping", () => {
  const snapshot = order({ lineItems: connection([line(1, "81.23", "Baseball", { quantity: 3, currentQuantity: 3 })]) });
  const result = calculate(snapshot);
  assert.equal(result.status, "eligible");
  assert.equal(result.cents, 8123);
  assert.equal(result.paidAt, "2026-12-12T08:05:00Z");
  assert.equal(result.eligibleLineCount, 1);
});

test("mixed cart excludes food, beverages, services, gift cards and unknown products at any register", () => {
  const snapshot = order({
    sourceName: "pos", retailLocation: { id: gid("Location", 99) },
    lineItems: connection([
      line(1, "25.00"), line(2, "10.00", "Pizza"), line(3, "5.00", "Water"),
      line(4, "40.00", "Retail", { isGiftCard: true }), line(5, "15.00", "Grading"), line(6, "5.00", "Unknown"),
    ]),
  });
  assert.equal(calculate(snapshot).cents, 2500);
  snapshot.sourceName = "web";
  assert.equal(calculate(snapshot).cents, 2500);
});

test("fractional dollars remain cents until the account-wide point total is calculated", () => {
  const result = calculate(order({ lineItems: connection([line(1, "10.99"), line(2, "0.02")]) }));
  assert.equal(result.cents, 1101);
});

test("fully-paid partially-refunded orders retain only the remaining discounted merchandise value", () => {
  const result = calculate(returnedOrder());
  assert.equal(result.status, "eligible");
  assert.equal(result.cents, 4500); // Already current: subtracting the $45 refund again would be wrong.
  assert.equal(result.paidAt, "2026-12-12T08:05:00Z");
});

test("food-only refund does not subtract the food refund from Retail merchandise", () => {
  const snapshot = returnedOrder({
    currentTotalPriceSet: bag("67.00"), totalRefundedSet: bag("33.00"),
    lineItems: connection([line(1, "60.00"), line(2, "0.00", "Pizza", { currentQuantity: 0 })]),
    refunds: [refund({
      totalRefundedSet: bag("33.00"),
      refundLineItems: connection([{ lineItem: { id: gid("LineItem", 2) }, quantity: 1, subtotalSet: bag("30.00"), totalTaxSet: bag("3.00") }]),
      transactions: connection([payment(2, "33.00", { kind: "REFUND" })]),
    })],
  });
  assert.equal(calculate(snapshot).cents, 6000);
});

test("shipping-only refund leaves merchandise unchanged and is fully attributed", () => {
  const snapshot = returnedOrder({
    currentTotalPriceSet: bag("95.00"), totalRefundedSet: bag("5.00"), lineItems: connection([line()]),
    refunds: [refund({
      totalRefundedSet: bag("5.00"), refundLineItems: connection([]),
      refundShippingLines: connection([{ subtotalAmountSet: bag("5.00"), taxAmountSet: bag("0.00") }]),
      transactions: connection([payment(2, "5.00", { kind: "REFUND" })]),
    })],
  });
  assert.equal(calculate(snapshot).cents, 9000);
});

test("removed quantities use Shopify's remaining subtotal without needing a money refund", () => {
  assert.equal(calculate(order({ lineItems: connection([line(1, "0.00", "Baseball", { currentQuantity: 0 })]) })).cents, 0);
  assert.equal(calculate(order({ lineItems: connection([line(1, "10.00", "Baseball", { quantity: 2, currentQuantity: 1 })]) })).cents, 1000);
});

test("unallocated, adjusted, pending or inconsistent refunds require review instead of guessing a merchandise share", () => {
  for (const [snapshot, reason] of [
    [returnedOrder({ refunds: [refund({ refundLineItems: connection([]) })] }), "unallocated_refund"],
    [returnedOrder({ refunds: [refund({ orderAdjustments: connection([{ id: gid("OrderAdjustment", 1) }]) })] }), "unallocated_refund_adjustment"],
    [returnedOrder({ refunds: [refund({ transactions: connection([payment(2, "50.00", { kind: "REFUND", status: "PENDING" })]) })] }), "unsettled_refund"],
    [returnedOrder({ totalRefundedSet: bag("49.99") }), "refund_total_mismatch"],
    [returnedOrder({ refundDiscrepancySet: bag("-0.01") }), "refund_discrepancy"],
    [returnedOrder({ refunds: [] }), "refund_total_mismatch"],
  ]) {
    const result = calculate(snapshot);
    assert.equal(result.status, "review", reason);
    assert.equal(result.cents, null, reason);
    assert.equal(result.reason, reason);
  }
});

test("truncated pages, duplicate lines, over-refunded quantities and cross-currency evidence fail closed", () => {
  const invalid = [
    order({ lineItems: { nodes: [line()], pageInfo: { hasNextPage: true } } }),
    order({ lineItems: connection([line(), line()]) }),
    returnedOrder({ lineItems: connection([line(1, "45.00")]) }),
    returnedOrder({ refunds: [refund({ totalRefundedSet: bag("50.00", "CAD") })] }),
    order({ lineItems: connection([line(1, "9.00", "Baseball", { currentQuantity: 0 })]) }),
    order({ lineItems: connection([line(1, "101.00")]) }),
    order({ totalReceivedSet: bag("99.00") }),
  ];
  for (const snapshot of invalid) {
    const result = calculate(snapshot);
    assert.equal(result.status, "review", result.reason);
    assert.equal(result.cents, null);
  }
});

test("cancelled, fully refunded, test, foreign-shop and unpaid orders project zero", () => {
  for (const overrides of [
    { cancelledAt: "2026-12-12T08:30:00Z" }, { displayFinancialStatus: "REFUNDED" },
    { test: true }, { fullyPaid: false, displayFinancialStatus: "PARTIALLY_PAID" },
    { displayFinancialStatus: "AUTHORIZED" }, { displayFinancialStatus: "PENDING" },
    { customer: null }, { currencyCode: "CAD" },
  ]) {
    const result = calculate(order(overrides));
    assert.equal(result.status, "excluded");
    assert.equal(result.cents, 0);
  }
  assert.equal(calculate(order(), { ...context, shop: "other.myshopify.com" }).cents, 0);
});

test("authorization or Order.processedAt cannot serve as payment proof", () => {
  assert.equal(calculate(order({ transactions: [payment(1, "100.00", { kind: "AUTHORIZATION" })] })).reason, "successful_payment_required");
  assert.equal(calculate(order({ transactions: [payment(1, "100.00", { processedAt: null })] })).reason, "unverified_payment_timestamp");
  assert.equal(calculate(order({ transactions: [payment(1, "100.00", { test: true })] })).reason, "unverified_payment_timestamp");
});

test("membership and policy start boundaries prevent backfill; identity mismatch needs review", () => {
  const before = order({
    createdAt: "2026-12-12T07:58:00Z",
    transactions: [payment(1, "100.00", { processedAt: "2026-12-12T07:59:59Z" })],
  });
  assert.equal(calculate(before).reason, "before_policy_start");
  assert.equal(calculate(order(), { ...context, enrolledAt: "2026-12-12T08:05:01Z" }).reason, "before_enrollment");
  assert.equal(calculate(order(), { ...context, enrolledAt: null }).reason, "member_enrollment_required");
  assert.equal(calculate(order(), { ...context, expectedCustomerId: gid("Customer", 2) }).reason, "customer_mismatch");
  assert.equal(calculate(order(), { ...context, enrolledAt: "2026-12-12T08:05:00Z" }).status, "eligible");
});

test("split payments must be fully paid and preserve earliest successful payment across updates", () => {
  const transactions = [
    payment(2, "60.00", { kind: "CAPTURE", processedAt: "2026-12-12T08:10:00Z" }),
    payment(1, "40.00"), payment(3, "100.00", { kind: "AUTHORIZATION", processedAt: "2026-12-12T08:04:00Z" }),
  ];
  assert.equal(calculate(order({ transactions, fullyPaid: false, displayFinancialStatus: "PARTIALLY_PAID" })).cents, 0);
  assert.equal(calculate(order({ transactions })).paidAt, "2026-12-12T08:05:00Z");
});

test("the projection is deterministic, cumulative, and leaves the input untouched", () => {
  const snapshot = returnedOrder();
  const before = structuredClone(snapshot);
  const first = calculate(snapshot);
  const repeated = calculate(snapshot);
  assert.deepEqual(first, repeated);
  assert.deepEqual(snapshot, before);
  assert.equal(first.cents, 4500);
  const updated = returnedOrder({
    updatedAt: "2026-12-12T10:00:00Z", displayFinancialStatus: "REFUNDED", totalRefundedSet: bag("100.00"),
  });
  assert.equal(calculate(updated).cents, 0);
});
