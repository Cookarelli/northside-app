/**
 * Read-only Shopify Admin 2026-10 order snapshots. Authentication stays in the
 * caller's existing adminQuery(document, variables). No token/env access here.
 * Connections are paginated; capped array fields fail closed at their limit.
 */
export const SHOPIFY_API_VERSION = "2026-10";
const money = "shopMoney { amount currencyCode }";
const pageInfo = "pageInfo { hasNextPage endCursor }";

export const RETAIL_ORDER_HEADER_QUERY = `query RetailLoyaltyOrderHeader($id: ID!) {
  order(id: $id) {
    id name customer { id } createdAt updatedAt processedAt cancelledAt test
    currencyCode sourceName taxesIncluded fullyPaid displayFinancialStatus
    totalPriceSet { ${money} }
    totalReceivedSet { ${money} }
    totalRefundedSet { ${money} }
    currentTotalPriceSet { ${money} }
    refundDiscrepancySet { ${money} }
    transactions(first: 250) {
      id kind status processedAt test amountSet { ${money} }
    }
    refunds(first: 100) { id }
  }
}`;

export const RETAIL_ORDER_LINES_QUERY = `query RetailLoyaltyOrderLines($id: ID!, $after: String) {
  order(id: $id) {
    id updatedAt
    lineItems(first: 100, after: $after) {
      ${pageInfo}
      nodes {
        id isGiftCard quantity currentQuantity sellingPlan { name }
        product { id productType vendor tags }
        priceAfterAllDiscountsBeforeTaxesSet { ${money} }
      }
    }
  }
}`;

export const RETAIL_REFUND_QUERY = `query RetailLoyaltyRefund(
  $id: ID!, $lineAfter: String, $shippingAfter: String, $transactionAfter: String,
  $includeLines: Boolean!, $includeShipping: Boolean!, $includeTransactions: Boolean!
) {
  refund(id: $id) {
    id updatedAt totalRefundedSet { ${money} }
    order { id }
    orderAdjustments(first: 1) { ${pageInfo} nodes { id } }
    refundLineItems(first: 50, after: $lineAfter) @include(if: $includeLines) {
      ${pageInfo}
      nodes { id lineItem { id } quantity subtotalSet { ${money} } totalTaxSet { ${money} } }
    }
    refundShippingLines(first: 50, after: $shippingAfter) @include(if: $includeShipping) {
      ${pageInfo}
      nodes { id subtotalAmountSet { ${money} } taxAmountSet { ${money} } }
    }
    transactions(first: 50, after: $transactionAfter) @include(if: $includeTransactions) {
      ${pageInfo}
      nodes { id kind status test amountSet { ${money} } }
    }
  }
}`;

export const RETAIL_ORDER_VERSION_QUERY = `query RetailLoyaltyOrderVersion($id: ID!) {
  order(id: $id) { id updatedAt }
}`;

export class RetailOrderFetchError extends Error {
  constructor(code) {
    super(code);
    this.name = "RetailOrderFetchError";
    this.code = code;
  }
}

const fail = (code) => { throw new RetailOrderFetchError(code); };
const complete = (nodes) => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
const validId = (id, type) => typeof id === "string" && new RegExp(`^gid://shopify/${type}/[1-9][0-9]*$`).test(id);
const validTime = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));

function page(connection, code) {
  if (!Array.isArray(connection?.nodes) || typeof connection?.pageInfo?.hasNextPage !== "boolean") fail(code);
  const { hasNextPage, endCursor } = connection.pageInfo;
  if (hasNextPage && (typeof endCursor !== "string" || !endCursor)) fail(code);
  if (hasNextPage && connection.nodes.length === 0) fail(code);
  return connection;
}

async function queryData(query, document, variables) {
  const result = await query(document, variables);
  // Existing adminQuery returns data directly. A GraphQL envelope is accepted
  // for injected adapters, but partial GraphQL data must never be used.
  if (!result || (Array.isArray(result.errors) && result.errors.length)) fail("provider_query_failed");
  const data = Object.hasOwn(result, "data") ? result.data : result;
  if (!data || typeof data !== "object") fail("provider_query_failed");
  return data;
}

function checkOrder(order, orderId, updatedAt) {
  if (!order || order.id !== orderId || !validTime(order.updatedAt)) fail("order_snapshot_unavailable");
  if (updatedAt !== undefined && order.updatedAt !== updatedAt) fail("order_changed_during_fetch");
}

async function fetchRefund(query, refundId, orderId, limits) {
  if (!validId(refundId, "Refund")) fail("invalid_refund_identity");
  const accumulated = { refundLineItems: [], refundShippingLines: [], transactions: [] };
  const cursor = { refundLineItems: null, refundShippingLines: null, transactions: null };
  const active = new Set(Object.keys(accumulated));
  const seen = Object.fromEntries(Object.keys(accumulated).map((key) => [key, new Set()]));
  const cursorSeen = Object.fromEntries(Object.keys(accumulated).map((key) => [key, new Set()]));
  const maxima = {
    refundLineItems: limits.maxRefundLineItems,
    refundShippingLines: limits.maxRefundShippingLines,
    transactions: limits.maxRefundTransactions,
  };
  let snapshot;
  while (active.size) {
    const data = await queryData(query, RETAIL_REFUND_QUERY, {
      id: refundId,
      lineAfter: cursor.refundLineItems,
      shippingAfter: cursor.refundShippingLines,
      transactionAfter: cursor.transactions,
      includeLines: active.has("refundLineItems"),
      includeShipping: active.has("refundShippingLines"),
      includeTransactions: active.has("transactions"),
    });
    const refund = data.refund;
    if (!refund || refund.id !== refundId || refund.order?.id !== orderId || !validTime(refund.updatedAt)) fail("refund_snapshot_unavailable");
    if (snapshot && snapshot.updatedAt !== refund.updatedAt) fail("refund_changed_during_fetch");
    snapshot ??= refund;
    page(refund.orderAdjustments, "incomplete_refund_adjustments");
    for (const key of [...active]) {
      const connection = page(refund[key], "incomplete_refund_connection");
      for (const item of connection.nodes) {
        // RefundLineItem.id is nullable in Shopify. Cursor progress + the final
        // order version check still guard those rows; non-null IDs deduplicate.
        if (item.id != null) {
          if (seen[key].has(item.id)) fail("duplicate_refund_connection_node");
          seen[key].add(item.id);
        }
        accumulated[key].push(item);
      }
      if (accumulated[key].length > maxima[key]) fail("refund_snapshot_limit_exceeded");
      if (!connection.pageInfo.hasNextPage) {
        active.delete(key);
      } else {
        if (accumulated[key].length >= maxima[key]) fail("refund_snapshot_limit_exceeded");
        const next = connection.pageInfo.endCursor;
        if (cursorSeen[key].has(next)) fail("refund_cursor_did_not_advance");
        cursorSeen[key].add(next);
        cursor[key] = next;
      }
    }
  }
  return {
    ...snapshot,
    refundLineItems: complete(accumulated.refundLineItems),
    refundShippingLines: complete(accumulated.refundShippingLines),
    transactions: complete(accumulated.transactions),
  };
}

/**
 * Fetch one complete provider version. The caller handles order discovery,
 * rate-limit retries, customer ownership, and DB transactions. No writes here.
 */
export async function fetchRetailOrder(query, orderId, options = {}) {
  if (typeof query !== "function" || !validId(orderId, "Order")) fail("invalid_order_request");
  const limits = {
    maxLineItems: 1000,
    maxRefundLineItems: 1000,
    maxRefundShippingLines: 250,
    maxRefundTransactions: 250,
    ...options,
  };
  for (const key of ["maxLineItems", "maxRefundLineItems", "maxRefundShippingLines", "maxRefundTransactions"]) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1 || limits[key] > 10000) fail("invalid_snapshot_limit");
  }
  const headerData = await queryData(query, RETAIL_ORDER_HEADER_QUERY, { id: orderId });
  const header = headerData.order;
  checkOrder(header, orderId);
  if (!Array.isArray(header.transactions) || header.transactions.length >= 250) fail("incomplete_payment_transactions");
  if (!Array.isArray(header.refunds) || header.refunds.length >= 100) fail("incomplete_refunds");
  const lineItems = [];
  const lineIds = new Set();
  const cursors = new Set();
  let after = null;
  do {
    const data = await queryData(query, RETAIL_ORDER_LINES_QUERY, { id: orderId, after });
    checkOrder(data.order, orderId, header.updatedAt);
    const connection = page(data.order.lineItems, "incomplete_order_lines");
    for (const line of connection.nodes) {
      if (!validId(line.id, "LineItem") || lineIds.has(line.id)) fail("invalid_line_identity");
      lineIds.add(line.id);
      lineItems.push(line);
    }
    if (lineItems.length > limits.maxLineItems) fail("order_snapshot_limit_exceeded");
    if (!connection.pageInfo.hasNextPage) break;
    if (lineItems.length >= limits.maxLineItems) fail("order_snapshot_limit_exceeded");
    after = connection.pageInfo.endCursor;
    if (cursors.has(after)) fail("order_cursor_did_not_advance");
    cursors.add(after);
  } while (true);
  const refunds = [];
  const refundIds = new Set();
  for (const refund of header.refunds) {
    if (refundIds.has(refund.id)) fail("invalid_refund_identity");
    refundIds.add(refund.id);
    refunds.push(await fetchRefund(query, refund.id, orderId, limits));
  }
  const finalData = await queryData(query, RETAIL_ORDER_VERSION_QUERY, { id: orderId });
  checkOrder(finalData.order, orderId, header.updatedAt);
  return { ...header, lineItems: complete(lineItems), refunds };
}
