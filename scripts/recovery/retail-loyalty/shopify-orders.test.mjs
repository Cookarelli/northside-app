import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchRetailOrder, RETAIL_ORDER_HEADER_QUERY, RETAIL_ORDER_LINES_QUERY,
  RETAIL_REFUND_QUERY, RETAIL_ORDER_VERSION_QUERY,
} from "./shopify-orders.mjs";

const gid = (type, id) => `gid://shopify/${type}/${id}`;
const id = gid("Order", 1);
const version = "2026-12-12T09:00:00Z";
const bag = (amount) => ({ shopMoney: { amount, currencyCode: "USD" } });
const page = (nodes = [], hasNextPage = false, endCursor = null) => ({ nodes, pageInfo: { hasNextPage, endCursor } });
const header = (overrides = {}) => ({ id, updatedAt: version, transactions: [], refunds: [], ...overrides });
const lines = (nodes, hasNextPage = false, endCursor = null) => ({ order: { id, updatedAt: version, lineItems: page(nodes, hasNextPage, endCursor) } });
const end = () => ({ order: { id, updatedAt: version } });
const line = (number) => ({ id: gid("LineItem", number) });
function refund(overrides = {}) {
  return {
    id: gid("Refund", 1), order: { id }, updatedAt: version, totalRefundedSet: bag("10.00"),
    orderAdjustments: page(), refundLineItems: page(), refundShippingLines: page(), transactions: page(),
    ...overrides,
  };
}
function scripted(steps) {
  const calls = [];
  const query = async (document, variables) => {
    calls.push({ document, variables });
    const step = steps.shift();
    assert.ok(step, "unexpected extra provider request");
    assert.equal(document, step.document);
    if (step.variables) assert.deepEqual(variables, step.variables);
    return structuredClone(step.result);
  };
  return { query, calls, done: () => assert.equal(steps.length, 0) };
}

test("pages all order lines and verifies the provider version before returning a complete snapshot", async () => {
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header() } },
    { document: RETAIL_ORDER_LINES_QUERY, variables: { id, after: null }, result: lines([line(1)], true, "line-1") },
    { document: RETAIL_ORDER_LINES_QUERY, variables: { id, after: "line-1" }, result: lines([line(2)]) },
    { document: RETAIL_ORDER_VERSION_QUERY, variables: { id }, result: end() },
  ]);
  const result = await fetchRetailOrder(mock.query, id);
  assert.deepEqual(result.lineItems.nodes, [line(1), line(2)]);
  assert.equal(result.lineItems.pageInfo.hasNextPage, false);
  mock.done();
});

test("pages refund connections independently without replaying completed connections", async () => {
  const first = refund({
    refundLineItems: page([{ id: gid("RefundLineItem", 1) }], true, "r-line-1"),
    refundShippingLines: page([{ id: gid("RefundShippingLine", 1) }]),
    transactions: page([{ id: gid("OrderTransaction", 2) }]),
  });
  const second = refund({ refundLineItems: page([{ id: gid("RefundLineItem", 2) }]) });
  delete second.refundShippingLines;
  delete second.transactions;
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header({ refunds: [{ id: gid("Refund", 1) }] }) } },
    { document: RETAIL_ORDER_LINES_QUERY, result: lines([line(1)]) },
    { document: RETAIL_REFUND_QUERY, result: { refund: first } },
    { document: RETAIL_REFUND_QUERY, variables: {
      id: gid("Refund", 1), lineAfter: "r-line-1", shippingAfter: null, transactionAfter: null,
      includeLines: true, includeShipping: false, includeTransactions: false,
    }, result: { refund: second } },
    { document: RETAIL_ORDER_VERSION_QUERY, result: end() },
  ]);
  const result = await fetchRetailOrder(mock.query, id);
  assert.equal(result.refunds[0].refundLineItems.nodes.length, 2);
  assert.equal(result.refunds[0].refundShippingLines.nodes.length, 1);
  assert.equal(result.refunds[0].transactions.nodes.length, 1);
  assert.equal(result.refunds[0].refundLineItems.pageInfo.hasNextPage, false);
  mock.done();
});

test("accepts data-only adapters or clean GraphQL envelopes but rejects errors with partial data", async () => {
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { data: { order: header() } } },
    { document: RETAIL_ORDER_LINES_QUERY, result: { data: lines([line(1)]) } },
    { document: RETAIL_ORDER_VERSION_QUERY, result: { data: end() } },
  ]);
  await fetchRetailOrder(mock.query, id);
  mock.done();
  await assert.rejects(fetchRetailOrder(async () => ({ data: { order: header() }, errors: [{ message: "private provider detail" }] }), id), { code: "provider_query_failed" });
});

test("an order changed during line pagination or at the final read is retried, never partially awarded", async () => {
  for (const changeAt of ["lines", "final"]) {
    const changed = "2026-12-12T09:00:01Z";
    const steps = [
      { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header() } },
      { document: RETAIL_ORDER_LINES_QUERY, result: changeAt === "lines" ? { order: { ...lines([line(1)]).order, updatedAt: changed } } : lines([line(1)]) },
    ];
    if (changeAt === "final") steps.push({ document: RETAIL_ORDER_VERSION_QUERY, result: { order: { id, updatedAt: changed } } });
    const mock = scripted(steps);
    await assert.rejects(fetchRetailOrder(mock.query, id), { code: "order_changed_during_fetch" });
    mock.done();
  }
});

test("a refund changed during pagination is retried", async () => {
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header({ refunds: [{ id: gid("Refund", 1) }] }) } },
    { document: RETAIL_ORDER_LINES_QUERY, result: lines([line(1)]) },
    { document: RETAIL_REFUND_QUERY, result: { refund: refund({ refundLineItems: page([{ id: gid("RefundLineItem", 1) }], true, "a") }) } },
    { document: RETAIL_REFUND_QUERY, result: { refund: refund({ updatedAt: "2026-12-12T09:00:01Z" }) } },
  ]);
  await assert.rejects(fetchRetailOrder(mock.query, id), { code: "refund_changed_during_fetch" });
  mock.done();
});

test("capped non-connection arrays cannot masquerade as complete provider data", async () => {
  for (const [overrides, code] of [
    [{ transactions: Array.from({ length: 250 }, (_, n) => ({ id: gid("OrderTransaction", n + 1) })) }, "incomplete_payment_transactions"],
    [{ refunds: Array.from({ length: 100 }, (_, n) => ({ id: gid("Refund", n + 1) })) }, "incomplete_refunds"],
  ]) {
    const mock = scripted([{ document: RETAIL_ORDER_HEADER_QUERY, result: { order: header(overrides) } }]);
    await assert.rejects(fetchRetailOrder(mock.query, id), { code });
    mock.done();
  }
});

test("line count budget fails closed rather than silently using a partial order", async () => {
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header() } },
    { document: RETAIL_ORDER_LINES_QUERY, result: lines([line(1)], true, "a") },
  ]);
  await assert.rejects(fetchRetailOrder(mock.query, id, { maxLineItems: 1 }), { code: "order_snapshot_limit_exceeded" });
  mock.done();
});

test("duplicate line nodes and broken or repeated cursors cannot inflate earned value", async () => {
  for (const [first, second, code] of [
    [lines([line(1)], true, "a"), lines([line(1)]), "invalid_line_identity"],
    [lines([line(1)], true, null), null, "incomplete_order_lines"],
    [lines([line(1)], true, "a"), lines([line(2)], true, "a"), "order_cursor_did_not_advance"],
    [lines([], true, "a"), null, "incomplete_order_lines"],
  ]) {
    const steps = [
      { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header() } },
      { document: RETAIL_ORDER_LINES_QUERY, result: first },
    ];
    if (second) steps.push({ document: RETAIL_ORDER_LINES_QUERY, result: second });
    const mock = scripted(steps);
    await assert.rejects(fetchRetailOrder(mock.query, id), { code });
    mock.done();
  }
});

test("refund from a different order is rejected before reconciliation", async () => {
  const mock = scripted([
    { document: RETAIL_ORDER_HEADER_QUERY, result: { order: header({ refunds: [{ id: gid("Refund", 1) }] }) } },
    { document: RETAIL_ORDER_LINES_QUERY, result: lines([line(1)]) },
    { document: RETAIL_REFUND_QUERY, result: { refund: refund({ order: { id: gid("Order", 2) } }) } },
  ]);
  await assert.rejects(fetchRetailOrder(mock.query, id), { code: "refund_snapshot_unavailable" });
  mock.done();
});

test("rejects invalid request IDs and limits without calling the provider", async () => {
  const forbidden = async () => assert.fail("provider must not be called");
  await assert.rejects(fetchRetailOrder(forbidden, "#1001"), { code: "invalid_order_request" });
  await assert.rejects(fetchRetailOrder(forbidden, id, { maxLineItems: 0 }), { code: "invalid_snapshot_limit" });
});
