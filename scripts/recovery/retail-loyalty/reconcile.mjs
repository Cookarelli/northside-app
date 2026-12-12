import { createHash } from "node:crypto";
import { calculateRetailEarnedSpend, POLICY_EFFECTIVE_AT, RETAIL_SHOP, usdCents } from "./policy.mjs";
import { fetchRetailOrder } from "./shopify-orders.mjs";

/** Account-read reconciliation only. No scheduling, member enumeration, tokens,
 * webhook receipts, financial ledger events, or access-control changes here. */
export const ACCOUNT_REFRESH_LIMITS = Object.freeze({
  maxOrders: 250,
  maxPages: 5,
  maxFullOrders: 10,
  maxApiCalls: 50,
  maxDurationMs: 12000,
});

export const RETAIL_MEMBER_ORDERS_QUERY = `query RetailLoyaltyMemberOrders($id: ID!, $after: String, $filter: String!) {
  customer(id: $id) {
    id
    orders(first: 50, after: $after, query: $filter, sortKey: UPDATED_AT) {
      pageInfo { hasNextPage endCursor }
      nodes { id updatedAt test currencyCode customer { id } }
    }
  }
}`;

export const RETAIL_ORDER_SCOPES_QUERY = `query RetailLoyaltyOrderScopes {
  currentAppInstallation { accessScopes { handle } }
}`;

const mirrorColumns = "order_id,shopify_customer_id,name,financial_status,cancelled_at,currency,total_cents,received_cents,refunded_cents,provider_updated_at,fingerprint";
const spendColumns = "order_id,shopify_customer_id,provider_updated_at,paid_at,cents";
const readMirrorSql = `select ${mirrorColumns} from ns.shopify_orders
  where tenant_id=$1 and shop=$2 and shopify_customer_id=$3 and provider_updated_at >= $4
  order by provider_updated_at,order_id limit 251`;
const readSpendSql = `select ${spendColumns} from ns.pwa_spend
  where tenant_id=$1 and shop=$2 and shopify_customer_id=$3 and provider_updated_at >= $4
  order by provider_updated_at,order_id limit 251`;

class ReconcileError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = (code) => { throw new ReconcileError(code); };
const gid = (value, type) => typeof value === "string" && new RegExp(`^gid://shopify/${type}/[1-9][0-9]*$`).test(value);
const uuid = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function epoch(value) {
  const time = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(time)) fail("invalid_timestamp");
  return time;
}
const iso = (value) => new Date(epoch(value)).toISOString();
function dbCents(value) {
  if (value === null) return null;
  if (typeof value !== "number" && (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value))) fail("invalid_stored_spend");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) fail("invalid_stored_spend");
  return parsed;
}
const ownerMatches = (row, actor) => row.shopify_customer_id === actor.shopify_id;
const orderKey = (actor, orderId) => `${actor.tenant_id}/${RETAIL_SHOP}/${orderId}`;

function validateRows(rows, actor) {
  if (!Array.isArray(rows) || rows.length > ACCOUNT_REFRESH_LIMITS.maxOrders) fail("stored_order_limit");
  const map = new Map();
  for (const row of rows) {
    if (!gid(row.order_id, "Order") || !ownerMatches(row, actor) || map.has(row.order_id)) fail("stored_owner_or_identity_mismatch");
    epoch(row.provider_updated_at);
    if (Object.hasOwn(row, "cents")) dbCents(row.cents);
    map.set(row.order_id, row);
  }
  return map;
}

function validateKnownOrders(mirrors, spends, orders, actor) {
  const ids = new Set(orders.map((order) => order.id));
  for (const row of [...mirrors.values(), ...spends.values()]) {
    if (!ownerMatches(row, actor) || !ids.has(row.order_id)) fail("known_order_missing_from_discovery");
  }
}

function isExcluded(order) {
  return order.test === true || order.currencyCode !== "USD";
}

function versionState(order, mirror, spend, actor) {
  if (isExcluded(order)) {
    if (mirror || spend) fail("excluded_order_already_mirrored");
    return "excluded";
  }
  for (const row of [mirror, spend].filter(Boolean)) {
    if (!ownerMatches(row, actor)) fail("stored_owner_or_identity_mismatch");
    if (epoch(row.provider_updated_at) > epoch(order.updatedAt)) fail("stale_provider_snapshot");
  }
  if (
    mirror && spend &&
    epoch(mirror.provider_updated_at) === epoch(order.updatedAt) &&
    epoch(spend.provider_updated_at) === epoch(order.updatedAt) &&
    dbCents(spend.cents) !== null
  ) return "resolved";
  return "needs_refresh";
}

function buildMirror(order, actor) {
  if (
    order.test !== false || order.currencyCode !== "USD" || order.customer?.id !== actor.shopify_id ||
    typeof order.name !== "string" || !order.name || order.name.length > 1000 ||
    !["AUTHORIZED", "EXPIRED", "PAID", "PARTIALLY_PAID", "PARTIALLY_REFUNDED", "PENDING", "REFUNDED", "VOIDED"].includes(order.displayFinancialStatus)
  ) fail("invalid_order_mirror");
  // Same shape as the existing fetchOrder/order-jobs mirror. This deliberately
  // uses CURRENT total for total_cents, as that mirror has always done.
  return {
    id: order.id,
    test: false,
    customerId: actor.shopify_id,
    name: order.name,
    financialStatus: order.displayFinancialStatus,
    cancelledAt: order.cancelledAt == null ? null : iso(order.cancelledAt),
    updatedAt: iso(order.updatedAt),
    currency: "USD",
    totalCents: usdCents(order.currentTotalPriceSet?.shopMoney),
    receivedCents: usdCents(order.totalReceivedSet?.shopMoney),
    refundedCents: usdCents(order.totalRefundedSet?.shopMoney),
  };
}

function sameMirror(row, snapshot) {
  return row.shopify_customer_id === snapshot.customerId && row.name === snapshot.name &&
    row.financial_status === snapshot.financialStatus && row.currency === snapshot.currency &&
    (row.cancelled_at == null ? null : iso(row.cancelled_at)) === snapshot.cancelledAt &&
    dbCents(row.total_cents) === snapshot.totalCents && dbCents(row.received_cents) === snapshot.receivedCents &&
    dbCents(row.refunded_cents) === snapshot.refundedCents;
}

async function persistMirror(runTransaction, actor, snapshot) {
  return runTransaction("commerce", async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext($1))", [orderKey(actor, snapshot.id)]);
    const prior = (await db.query(`select ${mirrorColumns} from ns.shopify_orders where tenant_id=$1 and shop=$2 and order_id=$3 for update`, [actor.tenant_id, RETAIL_SHOP, snapshot.id])).rows[0];
    if (prior) {
      if (prior.shopify_customer_id != null && !ownerMatches(prior, actor)) fail("stored_owner_or_identity_mismatch");
      const difference = epoch(prior.provider_updated_at) - epoch(snapshot.updatedAt);
      if (difference > 0) fail("stale_provider_snapshot");
      if (difference === 0) {
        if (!sameMirror(prior, snapshot)) fail("same_version_order_conflict");
        return prior;
      }
    }
    const fingerprint = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
    const row = (await db.query(`insert into ns.shopify_orders(tenant_id,shop,order_id,shopify_customer_id,name,financial_status,cancelled_at,currency,total_cents,received_cents,refunded_cents,provider_updated_at,fingerprint)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      on conflict(tenant_id,shop,order_id) do update set
      shopify_customer_id=excluded.shopify_customer_id,name=excluded.name,financial_status=excluded.financial_status,cancelled_at=excluded.cancelled_at,
      currency=excluded.currency,total_cents=excluded.total_cents,received_cents=excluded.received_cents,refunded_cents=excluded.refunded_cents,
      provider_updated_at=excluded.provider_updated_at,fingerprint=excluded.fingerprint,reconciled_at=now()
      where ns.shopify_orders.provider_updated_at < excluded.provider_updated_at
        and (ns.shopify_orders.shopify_customer_id is null or ns.shopify_orders.shopify_customer_id=excluded.shopify_customer_id)
      returning ${mirrorColumns}`, [
      actor.tenant_id, RETAIL_SHOP, snapshot.id, actor.shopify_id, snapshot.name, snapshot.financialStatus,
      snapshot.cancelledAt, snapshot.currency, snapshot.totalCents, snapshot.receivedCents,
      snapshot.refundedCents, snapshot.updatedAt, fingerprint,
    ])).rows[0];
    if (!row || !ownerMatches(row, actor) || epoch(row.provider_updated_at) !== epoch(snapshot.updatedAt)) fail("mirror_write_not_confirmed");
    return row;
  });
}

async function persistSpend(runTransaction, actor, projection) {
  return runTransaction("loyalty", async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext($1))", [orderKey(actor, projection.orderId)]);
    const prior = (await db.query(`select ${spendColumns} from ns.pwa_spend where tenant_id=$1 and shop=$2 and order_id=$3 for update`, [actor.tenant_id, RETAIL_SHOP, projection.orderId])).rows[0];
    if (prior) {
      if (!ownerMatches(prior, actor)) fail("stored_owner_or_identity_mismatch");
      const difference = epoch(prior.provider_updated_at) - epoch(projection.providerUpdatedAt);
      if (difference > 0) fail("stale_provider_snapshot");
      // A provider version's resolved classification is immutable. Repeated
      // account reads must not reclassify historic lines after catalog edits.
      if (difference === 0 && dbCents(prior.cents) !== null) return prior;
    }
    const row = (await db.query(`insert into ns.pwa_spend(tenant_id,shop,order_id,shopify_customer_id,provider_updated_at,paid_at,cents)
      values($1,$2,$3,$4,$5,$6,$7)
      on conflict(tenant_id,shop,order_id) do update set
      provider_updated_at=excluded.provider_updated_at,paid_at=excluded.paid_at,cents=excluded.cents
      where ns.pwa_spend.shopify_customer_id=excluded.shopify_customer_id
        and (ns.pwa_spend.provider_updated_at < excluded.provider_updated_at
          or (ns.pwa_spend.provider_updated_at=excluded.provider_updated_at and ns.pwa_spend.cents is null))
      returning ${spendColumns}`, [
      actor.tenant_id, RETAIL_SHOP, projection.orderId, actor.shopify_id,
      iso(projection.providerUpdatedAt), projection.paidAt, projection.cents,
    ])).rows[0];
    if (!row || !ownerMatches(row, actor) || epoch(row.provider_updated_at) !== epoch(projection.providerUpdatedAt)) fail("spend_write_not_confirmed");
    dbCents(row.cents);
    return row;
  });
}

/**
 * Called only after accepted terms and enrollment under the existing owner
 * session. The root handler MUST render level:null on pending, while retaining
 * the unrelated account/Cash response. This is not an autonomous background
 * processor: only this authenticated member's orders are refreshed.
 *
 * transaction(kind, fn) is the existing role-checked DB wrapper. Its rollback,
 * role, TLS and SQL timeout behavior must remain intact. A timed-out in-flight
 * operation may finish/roll back; no subsequent query is started after deadline.
 * The caller may shorten maxDurationMs to preserve time for the original account
 * response. Initialize the provider lazily inside query so token work shares it.
 */
export async function reconcileRetailMember({
  actor, enrolledAt, query, transaction, now = Date.now,
  maxDurationMs = ACCOUNT_REFRESH_LIMITS.maxDurationMs,
} = {}) {
  let processed = 0;
  let skipped = 0;
  let asOf = null;
  try {
    if (
      !uuid(actor?.tenant_id) || !uuid(actor?.customer_id) || !gid(actor?.shopify_id, "Customer") ||
      typeof query !== "function" || typeof transaction !== "function" || typeof now !== "function"
    ) fail("invalid_member_context");
    if (!Number.isInteger(maxDurationMs) || maxDurationMs < 1 || maxDurationMs > ACCOUNT_REFRESH_LIMITS.maxDurationMs) fail("invalid_refresh_budget");
    const started = epoch(now());
    const deadline = started + maxDurationMs;
    asOf = iso(started);
    const enrollment = iso(enrolledAt);
    const start = Math.max(epoch(enrollment), epoch(POLICY_EFFECTIVE_AT));
    if (start > started) fail("member_window_not_started");
    const ensureTime = () => { if (epoch(now()) >= deadline) fail("refresh_time_limit"); };
    async function bounded(action) {
      ensureTime();
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new ReconcileError("refresh_time_limit")), Math.max(1, deadline - epoch(now())));
      });
      try {
        const result = await Promise.race([Promise.resolve().then(action), timeout]);
        ensureTime();
        return result;
      } finally { clearTimeout(timer); }
    }
    const runTransaction = (kind, fn) => bounded(async () => {
      try {
        return await transaction(kind, (db) => fn({
          query: async (sql, params) => {
            ensureTime();
            const result = await db.query(sql, params);
            ensureTime();
            if (!Array.isArray(result?.rows)) fail("invalid_database_result");
            return result;
          },
        }));
      } catch (error) {
        if (error instanceof ReconcileError) throw error;
        fail(kind === "commerce" ? "commerce_unavailable" : "loyalty_unavailable");
      }
    });
    let apiCalls = 0;
    const runQuery = (document, variables) => bounded(async () => {
      if (++apiCalls > ACCOUNT_REFRESH_LIMITS.maxApiCalls) fail("refresh_api_limit");
      try {
        const response = await query(document, variables);
        ensureTime();
        if (!response || (Array.isArray(response.errors) && response.errors.length)) fail("provider_unavailable");
        const data = Object.hasOwn(response, "data") ? response.data : response;
        if (!data || typeof data !== "object") fail("provider_unavailable");
        return data;
      } catch (error) {
        if (error instanceof ReconcileError) throw error;
        fail("provider_unavailable");
      }
    });
    const readState = async () => {
      const params = [actor.tenant_id, RETAIL_SHOP, actor.shopify_id, iso(start)];
      // Sequential preflight prevents provider calls when required DB roles or
      // configuration are unavailable. Reads use the same explicit owner scope.
      const mirrors = await runTransaction("commerce", async (db) => validateRows((await db.query(readMirrorSql, params)).rows, actor));
      const spends = await runTransaction("loyalty", async (db) => validateRows((await db.query(readSpendSql, params)).rows, actor));
      return { mirrors, spends };
    };
    let state = await readState();
    if (started - start > 60 * 24 * 60 * 60 * 1000) {
      const scopes = (await runQuery(RETAIL_ORDER_SCOPES_QUERY, {})).currentAppInstallation?.accessScopes;
      if (!Array.isArray(scopes) || !scopes.some((scope) => scope.handle === "read_all_orders")) fail("order_history_scope_required");
    }
    const discover = async () => {
      const result = [];
      const seen = new Set();
      const cursors = new Set();
      let after = null;
      // No financial_status filter: refunds, cancellations and unpaid orders
      // must remain visible. A fixed upper bound makes this an as-of refresh.
      const filter = `updated_at:>='${iso(start)}' updated_at:<='${asOf}'`;
      for (let page = 0; page < ACCOUNT_REFRESH_LIMITS.maxPages; page++) {
        const data = await runQuery(RETAIL_MEMBER_ORDERS_QUERY, { id: actor.shopify_id, after, filter });
        if (data.customer?.id !== actor.shopify_id) fail("provider_customer_mismatch");
        const connection = data.customer.orders;
        if (!Array.isArray(connection?.nodes) || typeof connection.pageInfo?.hasNextPage !== "boolean") fail("incomplete_order_discovery");
        for (const order of connection.nodes) {
          if (!gid(order.id, "Order") || seen.has(order.id)) fail("duplicate_or_invalid_discovered_order");
          if (order.customer?.id !== actor.shopify_id) fail("provider_order_owner_mismatch");
          if (typeof order.test !== "boolean" || typeof order.currencyCode !== "string" || !/^[A-Z]{3}$/.test(order.currencyCode)) fail("invalid_discovered_order");
          const updated = epoch(order.updatedAt);
          if (updated < start || updated > started) fail("discovery_outside_requested_window");
          seen.add(order.id);
          result.push({ ...order, updatedAt: iso(updated) });
          if (result.length > ACCOUNT_REFRESH_LIMITS.maxOrders) fail("discovery_order_limit");
        }
        if (!connection.pageInfo.hasNextPage) return result;
        after = connection.pageInfo.endCursor;
        if (!connection.nodes.length || typeof after !== "string" || !after || cursors.has(after)) fail("incomplete_order_discovery");
        cursors.add(after);
      }
      fail("discovery_page_limit");
    };
    const orders = await discover();
    validateKnownOrders(state.mirrors, state.spends, orders, actor);
    for (const discovered of orders) {
      ensureTime();
      const status = versionState(discovered, state.mirrors.get(discovered.id), state.spends.get(discovered.id), actor);
      if (status !== "needs_refresh") { skipped++; continue; }
      if (processed >= ACCOUNT_REFRESH_LIMITS.maxFullOrders) fail("refresh_order_work_limit");
      const snapshot = await fetchRetailOrder(runQuery, discovered.id);
      if (snapshot.customer?.id !== actor.shopify_id) fail("provider_order_owner_mismatch");
      if (epoch(snapshot.updatedAt) !== epoch(discovered.updatedAt)) fail("order_changed_since_discovery");
      if (snapshot.test !== discovered.test || snapshot.currencyCode !== discovered.currencyCode) fail("inconsistent_order_snapshot");
      const projection = calculateRetailEarnedSpend(snapshot, {
        shop: RETAIL_SHOP, enrolledAt: enrollment, expectedCustomerId: actor.shopify_id,
      });
      const mirror = buildMirror(snapshot, actor);
      state.mirrors.set(discovered.id, await persistMirror(runTransaction, actor, mirror));
      const spend = await persistSpend(runTransaction, actor, projection);
      state.spends.set(discovered.id, spend);
      processed++;
      if (projection.status === "review" || dbCents(spend.cents) === null) fail("order_review_required");
    }
    // Catch commits by another refresh/worker between the two DB role writes.
    // The original level read also independently compares these versions.
    state = await readState();
    validateKnownOrders(state.mirrors, state.spends, orders, actor);
    for (const order of orders) {
      if (versionState(order, state.mirrors.get(order.id), state.spends.get(order.id), actor) === "needs_refresh") fail("order_projection_incomplete");
    }
    const finalOrders = await discover();
    const digest = (items) => JSON.stringify(items.map((item) => [item.id, item.updatedAt, item.test, item.currencyCode, item.customer.id]).sort((a, b) => a[0].localeCompare(b[0])));
    if (digest(finalOrders) !== digest(orders)) fail("discovery_changed_during_refresh");
    ensureTime();
    return { status: "ready", processed, skipped, asOf };
  } catch (error) {
    return {
      status: "pending", reason: error instanceof ReconcileError ? error.code : "order_refresh_unavailable",
      processed, skipped, asOf,
    };
  }
}
