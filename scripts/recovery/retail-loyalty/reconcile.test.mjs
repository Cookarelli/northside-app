import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { reconcileRetailMember, RETAIL_MEMBER_ORDERS_QUERY, RETAIL_ORDER_SCOPES_QUERY } from "./reconcile.mjs";
import { RETAIL_SHOP } from "./policy.mjs";
import { RETAIL_ORDER_HEADER_QUERY, RETAIL_ORDER_LINES_QUERY, RETAIL_REFUND_QUERY, RETAIL_ORDER_VERSION_QUERY } from "./shopify-orders.mjs";

const require = createRequire(import.meta.url);
const { PGlite } = require(process.env.NORTHSIDE_TEST_PGLITE_ENTRY || "@electric-sql/pglite");
// Local synthetic Postgres fixtures. These tests cannot connect to a real DB.
const gid = (type, id) => `gid://shopify/${type}/${id}`;
const actor = { tenant_id: "11111111-1111-4111-8111-111111111111", customer_id: "22222222-2222-4222-8222-222222222222", shopify_id: gid("Customer", 1) };
const enrolledAt = "2026-12-12T08:00:00Z";
const asOf = "2026-12-12T09:00:00Z";
const bag = (amount) => ({ shopMoney: { amount, currencyCode: "USD" } });
const page = (nodes = []) => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
const clone = structuredClone;
function fixtureOrder(number = 1, overrides = {}) {
  return {
    id: gid("Order", number), name: `#FIXTURE-${number}`, customer: { id: actor.shopify_id },
    createdAt: "2026-12-12T08:04:00Z", updatedAt: "2026-12-12T08:10:00Z", processedAt: "2026-12-12T08:04:00Z",
    cancelledAt: null, test: false, currencyCode: "USD", sourceName: "pos", fullyPaid: true, displayFinancialStatus: "PAID",
    totalPriceSet: bag("100.00"), totalReceivedSet: bag("100.00"), totalRefundedSet: bag("0.00"), currentTotalPriceSet: bag("100.00"), refundDiscrepancySet: bag("0.00"),
    transactions: [{ id: gid("OrderTransaction", number), kind: "SALE", status: "SUCCESS", test: false, processedAt: "2026-12-12T08:05:00Z", amountSet: bag("100.00") }],
    lineItems: page([{ id: gid("LineItem", number), isGiftCard: false, quantity: 1, currentQuantity: 1, sellingPlan: null,
      product: { id: gid("Product", number), productType: "Baseball", vendor: "Northside Retail", tags: [] }, priceAfterAllDiscountsBeforeTaxesSet: bag("90.00") }]),
    refunds: [], ...overrides,
  };
}

const schema = `
  create schema ns;
  create role northside_commerce;
  create role northside_loyalty;
  create table ns.shopify_orders(
    tenant_id uuid not null, shop text not null, order_id text not null,
    shopify_customer_id text, name text not null, financial_status text not null,
    cancelled_at timestamptz, currency text not null check(currency='USD'),
    total_cents bigint not null check(total_cents>=0), received_cents bigint not null check(received_cents>=0), refunded_cents bigint not null check(refunded_cents>=0),
    provider_updated_at timestamptz not null, reconciled_at timestamptz not null default now(), fingerprint text not null,
    primary key(tenant_id,shop,order_id)
  );
  create table ns.pwa_spend(
    tenant_id uuid not null, shop text not null, order_id text not null,
    shopify_customer_id text not null, provider_updated_at timestamptz not null,
    paid_at timestamptz, cents bigint check(cents>=0), primary key(tenant_id,shop,order_id),
    foreign key(tenant_id,shop,order_id) references ns.shopify_orders(tenant_id,shop,order_id)
  );
  grant usage on schema ns to northside_commerce,northside_loyalty;
  grant select,insert,update on ns.shopify_orders to northside_commerce;
  grant select,insert,update on ns.pwa_spend to northside_loyalty;
  alter table ns.shopify_orders enable row level security;
  alter table ns.pwa_spend enable row level security;
  create policy commerce_access on ns.shopify_orders to northside_commerce using(tenant_id='11111111-1111-4111-8111-111111111111') with check(tenant_id='11111111-1111-4111-8111-111111111111');
  create policy loyalty_access on ns.pwa_spend to northside_loyalty using(tenant_id='11111111-1111-4111-8111-111111111111') with check(tenant_id='11111111-1111-4111-8111-111111111111');
`;

async function harness(t, initial = [fixtureOrder()]) {
  const db = new PGlite();
  await db.exec(schema);
  t.after(() => db.close());
  const orders = new Map(initial.map((order) => [order.id, clone(order)]));
  const queries = [];
  const sql = [];
  const hooks = {};
  let clock = Date.parse(asOf);
  const query = async (document, variables) => {
    queries.push({ document, variables: clone(variables) });
    if (hooks.query) {
      const replacement = await hooks.query(document, variables);
      if (replacement !== undefined) return clone(replacement);
    }
    if (document === RETAIL_ORDER_SCOPES_QUERY) return { currentAppInstallation: { accessScopes: (hooks.scopes || []).map((handle) => ({ handle })) } };
    if (document === RETAIL_MEMBER_ORDERS_QUERY) {
      assert.equal(variables.id, actor.shopify_id);
      assert.ok(!variables.filter.includes("financial_status"));
      const matches = [...variables.filter.matchAll(/'([^']+)'/g)].map((match) => Date.parse(match[1]));
      assert.equal(matches.length, 2);
      const eligible = [...orders.values()].filter((order) => Date.parse(order.updatedAt) >= matches[0] && Date.parse(order.updatedAt) <= matches[1])
        .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt) || a.id.localeCompare(b.id));
      const offset = variables.after == null ? 0 : Number(variables.after.slice(7));
      const nodes = eligible.slice(offset, offset + 50).map(({ id, updatedAt, test, currencyCode, customer }) => ({ id, updatedAt, test, currencyCode, customer }));
      return clone({ customer: { id: actor.shopify_id, orders: { nodes, pageInfo: { hasNextPage: offset + nodes.length < eligible.length, endCursor: nodes.length ? `cursor-${offset + nodes.length}` : null } } } });
    }
    if (document === RETAIL_REFUND_QUERY) {
      for (const order of orders.values()) {
        const refund = order.refunds.find((item) => item.id === variables.id);
        if (refund) return clone({ refund });
      }
      return { refund: null };
    }
    const order = orders.get(variables.id);
    if (!order) return { order: null };
    if (document === RETAIL_ORDER_HEADER_QUERY) return clone({ order: { ...order, refunds: order.refunds.map(({ id }) => ({ id })) } });
    if (document === RETAIL_ORDER_LINES_QUERY) return clone({ order: { id: order.id, updatedAt: order.updatedAt, lineItems: order.lineItems } });
    if (document === RETAIL_ORDER_VERSION_QUERY) return clone({ order: { id: order.id, updatedAt: order.updatedAt } });
    assert.fail("unknown GraphQL operation");
  };
  const transaction = async (kind, fn) => {
    assert.ok(["commerce", "loyalty"].includes(kind));
    if (hooks.beforeTransaction) await hooks.beforeTransaction(kind);
    let mutated = false;
    const result = await db.transaction(async (tx) => {
      await tx.exec(`set local role northside_${kind}`);
      return fn({ query: async (text, params) => {
        sql.push({ kind, text, params: clone(params) });
        if (hooks.sql) await hooks.sql(kind, text, params);
        if (text.startsWith("insert into")) mutated = true;
        return tx.query(text, params);
      } });
    });
    if (hooks.afterTransaction) await hooks.afterTransaction(kind, mutated);
    return result;
  };
  const run = (overrides = {}) => reconcileRetailMember({ actor, enrolledAt, query, transaction, now: () => clock, ...overrides });
  const rows = async (table) => (await db.query(`select * from ns.${table} order by order_id`)).rows;
  return { db, orders, queries, sql, hooks, run, rows, setClock: (time) => { clock = Date.parse(time); } };
}

test("real SQL role isolation, FK ordering and cumulative projection succeed; repeat reads skip a resolved version", async (t) => {
  const h = await harness(t);
  assert.equal((await h.run()).status, "ready");
  const mirrors = await h.rows("shopify_orders");
  const spends = await h.rows("pwa_spend");
  assert.equal(mirrors.length, 1);
  assert.equal(Number(mirrors[0].total_cents), 10000);
  assert.equal(Number(spends[0].cents), 9000);
  assert.equal(new Date(spends[0].paid_at).toISOString(), "2026-12-12T08:05:00.000Z");
  const initialFullReads = h.queries.filter(({ document }) => document === RETAIL_ORDER_HEADER_QUERY).length;
  h.orders.get(gid("Order", 1)).lineItems.nodes[0].product.productType = "Pizza";
  const again = await h.run();
  assert.equal(again.status, "ready");
  assert.equal(again.processed, 0);
  assert.equal(h.queries.filter(({ document }) => document === RETAIL_ORDER_HEADER_QUERY).length, initialFullReads);
  assert.equal(Number((await h.rows("pwa_spend"))[0].cents), 9000);
  for (const call of h.sql.filter(({ text }) => text.startsWith("insert into"))) {
    assert.equal(call.params[0], actor.tenant_id);
    assert.equal(call.params[1], RETAIL_SHOP);
    assert.equal(call.params[3], actor.shopify_id);
    assert.ok(!call.text.includes("webhook_receipts"));
    assert.ok(!call.text.includes("order_ledger"));
  }
  await assert.rejects(h.db.transaction(async (tx) => { await tx.exec("set local role northside_loyalty"); await tx.query("select * from ns.shopify_orders"); }));
});

test("a commerce commit followed by spend failure is pending and safely completed on retry", async (t) => {
  const h = await harness(t);
  h.hooks.sql = (kind, sql) => { if (kind === "loyalty" && sql.startsWith("insert into")) throw new Error("synthetic write interruption"); };
  const interrupted = await h.run();
  assert.equal(interrupted.status, "pending");
  assert.equal(interrupted.reason, "loyalty_unavailable");
  assert.equal((await h.rows("shopify_orders")).length, 1);
  assert.equal((await h.rows("pwa_spend")).length, 0);
  delete h.hooks.sql;
  assert.equal((await h.run()).status, "ready");
  assert.equal(Number((await h.rows("pwa_spend"))[0].cents), 9000);
});

test("a newer refund version persists null for unallocated refunds and never leaves old positive spend current", async (t) => {
  const h = await harness(t);
  assert.equal((await h.run()).status, "ready");
  const order = h.orders.get(gid("Order", 1));
  order.updatedAt = "2026-12-12T08:30:00Z";
  order.displayFinancialStatus = "PARTIALLY_REFUNDED";
  order.totalRefundedSet = bag("20.00");
  order.refunds = [{ id: gid("Refund", 1), updatedAt: order.updatedAt, order: { id: order.id }, totalRefundedSet: bag("20.00"),
    orderAdjustments: page(), refundLineItems: page(), refundShippingLines: page(),
    transactions: page([{ id: gid("OrderTransaction", 2), kind: "REFUND", status: "SUCCESS", test: false, amountSet: bag("20.00") }]),
  }];
  const result = await h.run();
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "order_review_required");
  const spend = (await h.rows("pwa_spend"))[0];
  assert.equal(spend.cents, null);
  assert.equal(new Date(spend.provider_updated_at).toISOString(), "2026-12-12T08:30:00.000Z");
  order.displayFinancialStatus = "REFUNDED";
  order.updatedAt = "2026-12-12T08:40:00Z";
  order.totalRefundedSet = bag("100.00");
  assert.equal((await h.run()).status, "ready");
  assert.equal(Number((await h.rows("pwa_spend"))[0].cents), 0);
  assert.equal((await h.rows("pwa_spend"))[0].paid_at, null);
});

test("pre-enrollment, unpaid and cancelled orders are mirrored with zero rather than fabricated payment dates", async (t) => {
  const h = await harness(t, [
    fixtureOrder(1, { fullyPaid: false, displayFinancialStatus: "PENDING", transactions: [] }),
    fixtureOrder(2, { cancelledAt: "2026-12-12T08:08:00Z" }),
    fixtureOrder(3, { transactions: [{ ...fixtureOrder(3).transactions[0], processedAt: "2026-12-12T08:01:00Z" }] }),
  ]);
  assert.equal((await h.run({ enrolledAt: new Date("2026-12-12T08:02:00Z") })).status, "ready");
  const spends = await h.rows("pwa_spend");
  assert.deepEqual(spends.map((row) => Number(row.cents)), [0, 0, 0]);
  assert.equal(spends[0].paid_at, null);
  assert.equal(spends[1].paid_at, null);
});

test("test and non-USD orders are confirmed in discovery and excluded from the USD mirror", async (t) => {
  const h = await harness(t, [fixtureOrder(1, { test: true }), fixtureOrder(2, { currencyCode: "CAD" })]);
  const result = await h.run();
  assert.equal(result.status, "ready");
  assert.equal(result.skipped, 2);
  assert.equal((await h.rows("shopify_orders")).length, 0);
  assert.equal(h.queries.some(({ document }) => document === RETAIL_ORDER_HEADER_QUERY), false);
});

test("missing commerce config fails before provider work and preserves account read callers", async () => {
  let calls = 0;
  const result = await reconcileRetailMember({ actor, enrolledAt,
    now: () => Date.parse(asOf), query: async () => { calls++; throw new Error("must not query"); },
    transaction: async () => { throw new Error("database_not_configured: private connection data"); },
  });
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "commerce_unavailable");
  assert.equal(calls, 0);
  assert.ok(!JSON.stringify(result).includes("private"));
});

test("older provider snapshots cannot downgrade either DB version", async (t) => {
  const h = await harness(t);
  assert.equal((await h.run()).status, "ready");
  await h.db.query("update ns.shopify_orders set provider_updated_at='2026-12-12T08:40:00Z'");
  await h.db.query("update ns.pwa_spend set provider_updated_at='2026-12-12T08:40:00Z',cents=4500");
  const result = await h.run();
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "stale_provider_snapshot");
  assert.equal(Number((await h.rows("pwa_spend"))[0].cents), 4500);
  assert.equal(new Date((await h.rows("shopify_orders"))[0].provider_updated_at).toISOString(), "2026-12-12T08:40:00.000Z");
});

test("a concurrent newer mirror committed between role writes prevents ready", async (t) => {
  const h = await harness(t);
  let changed = false;
  h.hooks.afterTransaction = async (kind, mutated) => {
    if (kind === "loyalty" && mutated && !changed) {
      changed = true;
      await h.db.query("update ns.shopify_orders set provider_updated_at='2026-12-12T08:40:00Z'");
    }
  };
  const result = await h.run();
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "stale_provider_snapshot");
});

test("changed or missing provider ownership is pending without writing another customer's order", async (t) => {
  const h = await harness(t);
  h.hooks.query = (document) => {
    if (document === RETAIL_ORDER_HEADER_QUERY) return { order: { ...fixtureOrder(), customer: { id: gid("Customer", 2) } } };
  };
  assert.equal((await h.run()).reason, "provider_order_owner_mismatch");
  assert.equal((await h.rows("shopify_orders")).length, 0);
  delete h.hooks.query;
  assert.equal((await h.run()).status, "ready");
  h.orders.clear();
  const missing = await h.run();
  assert.equal(missing.status, "pending");
  assert.equal(missing.reason, "known_order_missing_from_discovery");
});

test("complete paginated discovery includes every status and applies bounded work across reads", async (t) => {
  const h = await harness(t, Array.from({ length: 11 }, (_, index) => fixtureOrder(index + 1)));
  const first = await h.run();
  assert.equal(first.status, "pending");
  assert.equal(first.reason, "refresh_order_work_limit");
  assert.equal(first.processed, 10);
  assert.equal((await h.rows("pwa_spend")).length, 10);
  const retry = await h.run();
  assert.equal(retry.status, "ready");
  assert.equal(retry.processed, 1);
  assert.equal(retry.skipped, 10);
  assert.equal(h.queries.filter(({ document }) => document === RETAIL_ORDER_HEADER_QUERY).length, 11);
  assert.equal((await h.rows("pwa_spend")).reduce((sum, row) => sum + Number(row.cents), 0), 99000);
});

test("discovery paginates beyond the first page, and an incomplete cap performs no writes", async (t) => {
  const h = await harness(t, Array.from({ length: 251 }, (_, index) => fixtureOrder(index + 1, { test: true })));
  const result = await h.run();
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "discovery_page_limit");
  assert.equal(h.queries.length, 5);
  assert.equal((await h.rows("shopify_orders")).length, 0);
  h.orders.delete(gid("Order", 251));
  const complete = await h.run();
  assert.equal(complete.status, "ready");
  assert.equal(complete.skipped, 250);
});

test("a changed discovery inventory at final verification returns pending", async (t) => {
  const h = await harness(t);
  let discoveries = 0;
  h.hooks.query = (document) => {
    if (document === RETAIL_MEMBER_ORDERS_QUERY && ++discoveries === 2) h.orders.set(gid("Order", 2), fixtureOrder(2));
  };
  assert.equal((await h.run()).reason, "discovery_changed_during_refresh");
});

test("the history scope is verified before older-than-60-day discovery", async (t) => {
  const h = await harness(t, []);
  h.setClock("2027-03-12T09:00:00Z");
  assert.equal((await h.run()).reason, "order_history_scope_required");
  assert.equal(h.queries.some(({ document }) => document === RETAIL_MEMBER_ORDERS_QUERY), false);
  h.hooks.scopes = ["read_orders", "read_all_orders"];
  assert.equal((await h.run()).status, "ready");
});

test("time budget stops new work and a hung provider cannot hold the wallet open indefinitely", async (t) => {
  const h = await harness(t);
  h.hooks.query = () => { h.setClock("2026-12-12T09:00:13Z"); };
  assert.equal((await h.run()).reason, "refresh_time_limit");
  assert.equal((await h.rows("shopify_orders")).length, 0);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending = reconcileRetailMember({ actor, enrolledAt, now: () => Date.parse(asOf),
    transaction: async (_kind, fn) => fn({ query: async () => ({ rows: [] }) }),
    query: async () => new Promise(() => {}),
  });
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(12001);
  assert.equal((await pending).reason, "refresh_time_limit");
  t.mock.timers.reset();
});

test("malformed actor context cannot call providers or databases", async () => {
  const forbidden = async () => assert.fail("unexpected I/O");
  const result = await reconcileRetailMember({ actor: { ...actor, shopify_id: "email@example.invalid" }, enrolledAt, query: forbidden, transaction: forbidden });
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "invalid_member_context");
});

test("a caller's shorter budget includes lazy provider initialization", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let initializations = 0;
  let queryCalls = 0;
  let settled = false;
  let initializing;
  const initializeProvider = () => {
    initializations++;
    return new Promise(() => {}); // Synthetic slow token initialization, no I/O.
  };
  const query = (document, variables) => {
    queryCalls++;
    return (initializing ??= initializeProvider()).then((run) => run(document, variables));
  };
  const resultPromise = reconcileRetailMember({
    actor, enrolledAt, now: () => Date.parse(asOf), maxDurationMs: 1000, query,
    transaction: async (_kind, fn) => fn({ query: async () => ({ rows: [] }) }),
  }).then((result) => { settled = true; return result; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(initializations, 1);
  assert.equal(queryCalls, 1);
  t.mock.timers.tick(999);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  t.mock.timers.tick(1);
  const result = await resultPromise;
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "refresh_time_limit");
  assert.equal(result.processed, 0);
  assert.equal(queryCalls, 1);
  t.mock.timers.reset();
});

test("invalid or oversized refresh budgets are rejected before any I/O", async () => {
  const forbidden = async () => assert.fail("unexpected I/O");
  for (const maxDurationMs of [0, -1, 0.5, 12001, Number.NaN, Infinity, "1000", null]) {
    const result = await reconcileRetailMember({ actor, enrolledAt, query: forbidden, transaction: forbidden, maxDurationMs });
    assert.equal(result.status, "pending", String(maxDurationMs));
    assert.equal(result.reason, "invalid_refresh_budget", String(maxDurationMs));
  }
});
