/**
 * Retail merchandise earning policy. This module performs no I/O and creates no
 * ledger entries. Its result is a cumulative current order projection, not a
 * delta. The caller must upsert by tenant/shop/order and reject stale versions.
 *
 * Shopify 2026-10: priceAfterAllDiscountsBeforeTaxesSet is the current FULL LINE
 * total after all discounts, without taxes or refunded/removed quantities.
 * Never multiply it by quantity or subtract refund subtotals a second time.
 * https://shopify.dev/changelog/posts/lineitem-priceafteralldiscountsbeforetaxesset-field-now-available
 */
export const RETAIL_SHOP = "9i3hnb-jw.myshopify.com";
export const POLICY_EFFECTIVE_AT = "2026-12-12T08:00:00Z";

export const RETAIL_PRODUCT_TYPES = Object.freeze([
  "Accessories", "All Sports Products", "Apparel", "Baseball", "Baseball Hobby",
  "Baseball Retail", "Basketball", "Basketball Hobby", "Basketball Retail",
  "Card Supplies", "Collectibles", "Football", "Football Hobby", "Football Retail",
  "Funko Pop", "Hobby", "Hockey", "Hockey Hobby", "Lego", "Memorabilia",
  "NASCAR (7AN33SL636WPVI7LSBYHRPI4)", "NASCAR (YH27NGA7XHIBWMSY55JCMWPO)",
  "One Touch Protectors", "PlushStuffed Animals", "Pokemon", "Pokémon", "Retail",
  "Singles", "Sleeves & Bags", "Soccer", "Soccer Hobby", "Sports Card Single",
  "Star Wars", "Star Wars, UFC, Other..", "Star Wars\\, UFC\\, Other..",
  "Storage Card Boxes", "Supplies", "Top Loaders & Semi Rigids", "UFC / Wrestling",
]);

export const SERVICE_PRODUCT_TYPES = Object.freeze([
  "Gift Card", "Grading", "Group Breaks", "Card Show", "Northside Purchase", "Table Profit",
]);

export const LOUNGE_PRODUCT_TYPES = Object.freeze([
  "Appetizers", "Beer", "candy snacks", "Coffee", "Craft Beer", "Domestic Beer",
  "Draft Beer", "Drinks", "Hard Cider", "Hard Seltzer", "Import Beer", "Lounge Beverage",
  "Non-Alcoholic", "Nonalcoholic Beverage", "Pizza", "Premium Drinks", "Sides",
  "Soda Pop", "Specialty Cocktails", "Water", "Well Drinks",
]);

export function normalizeProductType(value) {
  return typeof value === "string"
    ? value.normalize("NFC").trim().toLowerCase().replaceAll("\\,", ",").replace(/\s+/g, " ")
    : "";
}

const retailTypes = new Set(RETAIL_PRODUCT_TYPES.map(normalizeProductType));
const serviceTypes = new Set(SERVICE_PRODUCT_TYPES.map(normalizeProductType));
const loungeTypes = new Set(LOUNGE_PRODUCT_TYPES.map(normalizeProductType));

/** Eligibility uses provider product metadata, never the line/product title. */
export function classifyRetailLine(line) {
  if (line?.isGiftCard === true) return { eligible: false, reason: "gift_card" };
  if (line?.isGiftCard !== false) return { eligible: false, reason: "unknown_gift_card_state" };
  const product = line.product;
  if (!product || !isGid(product.id, "Product")) return { eligible: false, reason: "unknown_product" };
  const type = normalizeProductType(product.productType);
  const tags = Array.isArray(product.tags) ? product.tags.map(normalizeProductType) : [];
  if (serviceTypes.has(type)) return { eligible: false, reason: "service" };
  if (
    loungeTypes.has(type) ||
    normalizeProductType(product.vendor) === "northside lounge" ||
    tags.includes("northside lounge")
  ) return { eligible: false, reason: "lounge" };
  if (retailTypes.has(type)) return { eligible: true, reason: "retail_product_type" };
  // This exact affirmative catalog tag is only approved for uncategorized sealed packs.
  if ((type === "" || type === "uncategorized") && tags.includes("northside-online-sealed")) {
    return { eligible: true, reason: "verified_sealed_pack" };
  }
  return { eligible: false, reason: "unknown_product_type" };
}

export class RetailPolicyError extends Error {
  constructor(code) {
    super(code);
    this.name = "RetailPolicyError";
    this.code = code;
  }
}

const fail = (code) => { throw new RetailPolicyError(code); };
const isGid = (value, type) => typeof value === "string" && new RegExp(`^gid://shopify/${type}/[1-9][0-9]*$`).test(value);
const validTime = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const integer = (value, min = 0) => Number.isSafeInteger(value) && value >= min;

/** Strict decimal-to-integer conversion: no floating point multiplication. */
export function usdCents(money, { allowNegative = false } = {}) {
  if (money?.currencyCode !== "USD" || typeof money.amount !== "string") fail("invalid_usd_money");
  if (!/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/.test(money.amount)) fail("invalid_money_precision");
  const negative = money.amount.startsWith("-");
  if (negative && !allowNegative) fail("negative_money");
  const [whole, fraction = ""] = money.amount.replace(/^-/, "").split(".");
  const magnitude = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (magnitude > BigInt(Number.MAX_SAFE_INTEGER)) fail("money_overflow");
  return Number(negative ? -magnitude : magnitude);
}

const bagCents = (bag, options) => usdCents(bag?.shopMoney, options);
const addCents = (left, right) => {
  const value = left + right;
  if (!Number.isSafeInteger(value)) fail("money_overflow");
  return value;
};

function completeNodes(connection, code) {
  if (!connection || !Array.isArray(connection.nodes) || connection.pageInfo?.hasNextPage !== false) fail(code);
  return connection.nodes;
}

function validatedRefunds(order, lineMap) {
  if (!Array.isArray(order.refunds) || order.refunds.length >= 100) fail("incomplete_refunds");
  if (bagCents(order.refundDiscrepancySet, { allowNegative: true }) !== 0) fail("refund_discrepancy");
  const refundedQuantity = new Map();
  const refundIds = new Set();
  let total = 0;
  for (const refund of order.refunds) {
    if (!isGid(refund.id, "Refund") || refundIds.has(refund.id)) fail("invalid_refund_identity");
    refundIds.add(refund.id);
    const refundTotal = bagCents(refund.totalRefundedSet);
    const adjustments = completeNodes(refund.orderAdjustments, "incomplete_refund_adjustments");
    if (adjustments.length) fail("unallocated_refund_adjustment");
    let attributed = 0;
    for (const item of completeNodes(refund.refundLineItems, "incomplete_refund_lines")) {
      const line = lineMap.get(item.lineItem?.id);
      if (!line || !integer(item.quantity, 1)) fail("invalid_refund_line");
      const count = (refundedQuantity.get(line.id) || 0) + item.quantity;
      if (!Number.isSafeInteger(count) || count + line.currentQuantity > line.quantity) fail("invalid_refund_quantity");
      refundedQuantity.set(line.id, count);
      attributed = addCents(attributed, bagCents(item.subtotalSet));
      attributed = addCents(attributed, bagCents(item.totalTaxSet));
    }
    for (const shipping of completeNodes(refund.refundShippingLines, "incomplete_refund_shipping")) {
      attributed = addCents(attributed, bagCents(shipping.subtotalAmountSet));
      attributed = addCents(attributed, bagCents(shipping.taxAmountSet));
    }
    // Missing attribution includes money-only refunds, duties, fees, and manual adjustments.
    // Those need review; assigning an order-level refund to merchandise would be guessing.
    if (attributed !== refundTotal) fail("unallocated_refund");
    let returned = 0;
    const transactionIds = new Set();
    for (const transaction of completeNodes(refund.transactions, "incomplete_refund_transactions")) {
      if (
        !isGid(transaction.id, "OrderTransaction") || transactionIds.has(transaction.id) ||
        transaction.kind !== "REFUND" || transaction.status !== "SUCCESS" || transaction.test !== false
      ) fail("unsettled_refund");
      transactionIds.add(transaction.id);
      returned = addCents(returned, bagCents(transaction.amountSet));
    }
    if (returned !== refundTotal) fail("unsettled_refund");
    total = addCents(total, refundTotal);
  }
  if (total !== bagCents(order.totalRefundedSet)) fail("refund_total_mismatch");
  return total;
}

/**
 * @param {object} order Complete result of fetchRetailOrder.
 * @param {object} context Trusted shop/member context; never accept it from a QR.
 * @returns {{status:string,cents:number|null,paidAt:string|null,reason:string,
 * orderId:string|null,shopifyCustomerId:string|null,providerUpdatedAt:string|null,
 * eligibleLineCount:number}}
 *
 * review => persist null/pending or retry; never retain a prior positive award as
 * if it had been verified against this provider version. excluded => current 0.
 */
export function calculateRetailEarnedSpend(order, { shop = RETAIL_SHOP, enrolledAt, expectedCustomerId } = {}) {
  const base = {
    orderId: order?.id ?? null,
    shopifyCustomerId: order?.customer?.id ?? null,
    providerUpdatedAt: order?.updatedAt ?? null,
    paidAt: null,
    eligibleLineCount: 0,
  };
  const result = (status, cents, reason) => ({ ...base, status, cents, reason });
  try {
    if (shop !== RETAIL_SHOP) return result("excluded", 0, "non_retail_shop");
    if (!isGid(order?.id, "Order")) fail("invalid_order_identity");
    if (!validTime(order.createdAt) || !validTime(order.updatedAt)) fail("invalid_order_timestamp");
    if (Date.parse(order.createdAt) > Date.parse(order.updatedAt)) fail("invalid_order_timestamp");
    if (order.test !== false) return result("excluded", 0, "test_or_unverified_order");
    if (order.currencyCode !== "USD") return result("excluded", 0, "unsupported_currency");
    if (!isGid(order.customer?.id, "Customer")) return result("excluded", 0, "no_customer");
    if (expectedCustomerId !== undefined && order.customer.id !== expectedCustomerId) fail("customer_mismatch");
    if (order.cancelledAt != null) return result("excluded", 0, "cancelled_order");
    if (order.displayFinancialStatus === "REFUNDED") return result("excluded", 0, "fully_refunded");
    if (
      order.fullyPaid === false ||
      ["AUTHORIZED", "PENDING", "PARTIALLY_PAID", "EXPIRED", "VOIDED"].includes(order.displayFinancialStatus)
    ) return result("excluded", 0, "not_fully_paid");
    if (order.fullyPaid !== true || !["PAID", "PARTIALLY_REFUNDED"].includes(order.displayFinancialStatus)) fail("unverified_paid_state");
    if (!validTime(enrolledAt)) fail("member_enrollment_required");
    if (!Array.isArray(order.transactions) || order.transactions.length >= 250) fail("incomplete_payment_transactions");
    const captures = [];
    const transactionIds = new Set();
    for (const transaction of order.transactions) {
      if (!isGid(transaction.id, "OrderTransaction") || transactionIds.has(transaction.id)) fail("invalid_transaction_identity");
      transactionIds.add(transaction.id);
      if (transaction.status !== "SUCCESS" || !["SALE", "CAPTURE"].includes(transaction.kind)) continue;
      if (transaction.test !== false || !validTime(transaction.processedAt)) fail("unverified_payment_timestamp");
      if (Date.parse(transaction.processedAt) > Date.parse(order.updatedAt)) fail("invalid_payment_timestamp");
      if (bagCents(transaction.amountSet) > 0) captures.push(transaction.processedAt);
    }
    captures.sort((a, b) => Date.parse(a) - Date.parse(b));
    if (!captures.length) fail("successful_payment_required");
    // Keep the original sale date through later refunds/captures. fullyPaid is
    // the separate gate for split payments; processedAt on Order is not proof.
    base.paidAt = captures[0];
    if (Date.parse(base.paidAt) < Date.parse(POLICY_EFFECTIVE_AT)) return result("excluded", 0, "before_policy_start");
    if (Date.parse(base.paidAt) < Date.parse(enrolledAt)) return result("excluded", 0, "before_enrollment");
    const orderTotal = bagCents(order.totalPriceSet);
    const received = bagCents(order.totalReceivedSet);
    const currentTotal = bagCents(order.currentTotalPriceSet);
    if (received < orderTotal) fail("inconsistent_paid_totals");
    const lineMap = new Map();
    let allLineCents = 0;
    let eligibleCents = 0;
    for (const line of completeNodes(order.lineItems, "incomplete_order_lines")) {
      if (!isGid(line.id, "LineItem") || lineMap.has(line.id)) fail("invalid_line_identity");
      if (!integer(line.quantity, 1) || !integer(line.currentQuantity) || line.currentQuantity > line.quantity) fail("invalid_line_quantity");
      const currentCents = bagCents(line.priceAfterAllDiscountsBeforeTaxesSet);
      if (line.currentQuantity === 0 && currentCents !== 0) fail("inconsistent_current_line_total");
      lineMap.set(line.id, line);
      allLineCents = addCents(allLineCents, currentCents);
      if (classifyRetailLine(line).eligible) {
        if (line.sellingPlan != null) fail("selling_plan_requires_review");
        eligibleCents = addCents(eligibleCents, currentCents);
        if (currentCents > 0) base.eligibleLineCount += 1;
      }
    }
    if (allLineCents > currentTotal) fail("inconsistent_order_line_totals");
    const refunded = validatedRefunds(order, lineMap);
    if (refunded > received) fail("refund_exceeds_received");
    if (order.displayFinancialStatus === "PARTIALLY_REFUNDED" && refunded === 0) fail("missing_refund_evidence");
    if (eligibleCents === 0) return result("excluded", 0, "no_eligible_merchandise");
    return result("eligible", eligibleCents, "retail_merchandise");
  } catch (error) {
    if (error instanceof RetailPolicyError) return result("review", null, error.code);
    throw error;
  }
}
