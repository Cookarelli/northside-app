'use strict';

// Private, read-only build diagnostic. Never deploy this as a successful build.
// Package layout: api/handler.mjs (original pinned source), package.json (the
// pinned production package), this file, and sibling retail-loyalty/*.mjs.
// Only adminQuery is added to an ephemeral copy; the HTTP handler is never run.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const PROJECT = 'prj_ew70zOV4frVoFmU5nfljsNDoxHbZ';
const SHOP = '9i3hnb-jw.myshopify.com';
const APP = 'gid://shopify/App/436021788673';
const API_VERSION = '2026-10';
const HANDLER_SHA1 = '1e5cc8536b70c161f9b75cd670e9c90371a7182c';
const PACKAGE_SHA1 = 'f2c494fa3a89b65a0d0da06f2feaefee9b22750e';
const POLICY_SHA1 = 'b121b77675c7d55f7707f01f6482696bde7ddf7c';
const ORDERS_SHA1 = 'd432fff7b2162ce54d938cc3349e0d43bf276ca6';
const MAX_QUERIES = 32;

// Validated against the Shopify Admin 2026-10 schema. No customer/order details
// from these responses are printed; order IDs remain only in process memory.
const CONTEXT_QUERY = `query NorthsideRetailProviderContext {
  shop { myshopifyDomain }
  currentAppInstallation { app { id } accessScopes { handle } }
}`;
const RECENT_QUERY = `query NorthsideRetailProviderRecentOrders {
  orders(first: 2, sortKey: CREATED_AT, reverse: true, query: "test:false") {
    nodes { id test }
    pageInfo { hasNextPage }
  }
}`;

const SAFE_CODES = new Set([
  'incorrect_deployment_scope', 'source_integrity_mismatch', 'package_integrity_mismatch',
  'policy_integrity_mismatch', 'orders_integrity_mismatch', 'provider_module_unavailable',
  'network_request_blocked', 'query_not_allowlisted', 'query_budget_exceeded',
  'token_exchange_budget_exceeded', 'invalid_provider_context', 'wrong_provider_shop',
  'wrong_provider_app', 'required_order_scopes_missing', 'invalid_order_discovery',
  'invalid_order_field_shape', 'invalid_projection', 'watchdog_timeout',
  'uncaught_exception', 'unhandled_rejection', 'provider_query_failed',
  'order_snapshot_unavailable', 'order_changed_during_fetch', 'incomplete_payment_transactions',
  'incomplete_refunds', 'incomplete_order_lines', 'invalid_line_identity',
  'order_snapshot_limit_exceeded', 'order_cursor_did_not_advance', 'invalid_refund_identity',
  'refund_snapshot_unavailable', 'refund_changed_during_fetch', 'incomplete_refund_adjustments',
  'incomplete_refund_connection', 'duplicate_refund_connection_node',
  'refund_snapshot_limit_exceeded', 'refund_cursor_did_not_advance',
  'invalid_usd_money', 'invalid_money_precision', 'negative_money', 'money_overflow',
  'admin_oauth_token_expired', 'admin_installation_unverified', 'admin_authorization_failed',
  'admin_scope_or_expiry_invalid', 'shopify_not_configured', 'shopify_shop_not_configured',
  'shopify_version_requires_validation', 'live_commerce_disabled_in_fixture_mode',
  'shopify_unavailable', 'shopify_query_failed', 'shopify_version_mismatch',
]);
const SAFE_REASONS = new Set([
  'non_retail_shop', 'test_or_unverified_order', 'unsupported_currency', 'no_customer',
  'cancelled_order', 'fully_refunded', 'not_fully_paid', 'member_enrollment_required',
  'before_policy_start', 'before_enrollment', 'no_eligible_merchandise', 'retail_merchandise',
  'invalid_order_identity', 'invalid_order_timestamp', 'customer_mismatch',
  'unverified_paid_state', 'incomplete_payment_transactions', 'invalid_transaction_identity',
  'unverified_payment_timestamp', 'invalid_payment_timestamp', 'successful_payment_required',
  'inconsistent_paid_totals', 'incomplete_order_lines', 'invalid_line_identity',
  'invalid_line_quantity', 'inconsistent_current_line_total', 'selling_plan_requires_review',
  'inconsistent_order_line_totals', 'refund_exceeds_received', 'missing_refund_evidence',
  'invalid_usd_money', 'invalid_money_precision', 'negative_money', 'money_overflow',
  'incomplete_refunds', 'refund_discrepancy', 'invalid_refund_identity',
  'incomplete_refund_adjustments', 'unallocated_refund_adjustment', 'incomplete_refund_lines',
  'invalid_refund_line', 'invalid_refund_quantity', 'incomplete_refund_shipping',
  'unallocated_refund', 'incomplete_refund_transactions', 'unsettled_refund', 'refund_total_mismatch',
]);
const SAFE_UPSTREAM = new Set(['ACCESS_DENIED', 'THROTTLED', 'MAX_COST_EXCEEDED', 'INTERNAL_SERVER_ERROR', 'undefinedField']);

function fail(code) { const error = new Error('Provider inspection stopped'); error.code = code; throw error; }
function safeFailureCode(error) { return SAFE_CODES.has(error?.code) ? error.code : 'unavailable'; }
function pinnedFile(file, sha, code) {
  const source = fs.readFileSync(file);
  if (crypto.createHash('sha1').update(source).digest('hex') !== sha) fail(code);
  return source;
}
function allowedQueries(orders) {
  return new Set([CONTEXT_QUERY, RECENT_QUERY, orders.RETAIL_ORDER_HEADER_QUERY,
    orders.RETAIL_ORDER_LINES_QUERY, orders.RETAIL_REFUND_QUERY, orders.RETAIL_ORDER_VERSION_QUERY]);
}

// Defense in depth: even the recovered adapter can contact only this shop's
// token endpoint or the exact read-only GraphQL documents reviewed here.
function readOnlyFetch(fetchImpl, documents) {
  let graphCalls = 0, tokenCalls = 0;
  return async (input, options = {}) => {
    if (typeof input !== 'string' || options.method !== 'POST') fail('network_request_blocked');
    let url;
    try { url = new URL(input); } catch { fail('network_request_blocked'); }
    if (url.origin !== `https://${SHOP}` || url.search || url.hash || url.username || url.password)
      fail('network_request_blocked');
    if (url.pathname === '/admin/oauth/access_token') {
      if (++tokenCalls > 1) fail('token_exchange_budget_exceeded');
      const body = options.body instanceof URLSearchParams ? options.body : null;
      if (!body || body.get('grant_type') !== 'client_credentials' ||
          [...body.keys()].some(key => !['grant_type', 'client_id', 'client_secret'].includes(key)))
        fail('network_request_blocked');
    } else if (url.pathname === `/admin/api/${API_VERSION}/graphql.json`) {
      let body;
      try { body = JSON.parse(options.body); } catch { fail('network_request_blocked'); }
      if (!documents.has(body.query)) fail('query_not_allowlisted');
      if (++graphCalls > MAX_QUERIES) fail('query_budget_exceeded');
    } else fail('network_request_blocked');
    return fetchImpl(input, { ...options, redirect: 'error' });
  };
}

function checkedQuery(query, documents) {
  let calls = 0;
  const run = async (document, variables) => {
    if (!documents.has(document)) fail('query_not_allowlisted');
    if (++calls > MAX_QUERIES) fail('query_budget_exceeded');
    return query(document, variables);
  };
  run.count = () => calls;
  return run;
}

function assertSnapshotShape(snapshot, policy) {
  const lines = snapshot?.lineItems?.nodes;
  if (snapshot?.test !== false || !Array.isArray(lines) || snapshot.lineItems.pageInfo?.hasNextPage !== false ||
      !Array.isArray(snapshot.transactions) || !Array.isArray(snapshot.refunds)) fail('invalid_order_field_shape');
  for (const field of ['totalPriceSet', 'totalReceivedSet', 'totalRefundedSet', 'currentTotalPriceSet'])
    policy.usdCents(snapshot[field]?.shopMoney);
  policy.usdCents(snapshot.refundDiscrepancySet?.shopMoney, { allowNegative: true });
  for (const line of lines) {
    if (typeof line.isGiftCard !== 'boolean' || !Number.isSafeInteger(line.quantity) ||
        !Number.isSafeInteger(line.currentQuantity)) fail('invalid_order_field_shape');
    policy.usdCents(line.priceAfterAllDiscountsBeforeTaxesSet?.shopMoney);
    if (line.product && (typeof line.product.productType !== 'string' ||
        typeof line.product.vendor !== 'string' || !Array.isArray(line.product.tags) ||
        line.product.tags.some(tag => typeof tag !== 'string'))) fail('invalid_order_field_shape');
  }
  for (const transaction of snapshot.transactions) policy.usdCents(transaction.amountSet?.shopMoney);
  return lines;
}

async function inspectProvider(query, orders, policy, emit) {
  const run = checkedQuery(query, allowedQueries(orders));
  const context = await run(CONTEXT_QUERY);
  const installation = context?.currentAppInstallation;
  if (!context?.shop || !installation || !Array.isArray(installation.accessScopes)) fail('invalid_provider_context');
  const scopes = new Set(installation.accessScopes.map(scope => scope.handle));
  const flags = {
    shopMatches: context.shop.myshopifyDomain === SHOP,
    appMatches: installation.app?.id === APP,
    readOrders: scopes.has('read_orders'), readAllOrders: scopes.has('read_all_orders'), readProducts: scopes.has('read_products'),
    readCustomers: scopes.has('read_customers'),
    readCashAccounts: scopes.has('read_store_credit_accounts'),
    readCashTransactions: scopes.has('read_store_credit_account_transactions'),
    writeCashTransactions: scopes.has('write_store_credit_account_transactions'),
  };
  emit('provider_context', flags);
  if (!flags.shopMatches) fail('wrong_provider_shop');
  if (!flags.appMatches) fail('wrong_provider_app');
  if (!flags.readOrders || !flags.readProducts || !flags.readCustomers) fail('required_order_scopes_missing');
  const discovery = await run(RECENT_QUERY);
  const candidates = discovery?.orders?.nodes;
  if (!Array.isArray(candidates) || candidates.length > 2 ||
      candidates.some(order => !/^gid:\/\/shopify\/Order\/[1-9][0-9]*$/.test(order?.id) || order.test !== false) ||
      new Set(candidates.map(order => order.id)).size !== candidates.length) fail('invalid_order_discovery');

  const aggregate = {
    ordersSelected: candidates.length, ordersFetched: 0, linesFetched: 0,
    merchandiseLines: 0, loungeLines: 0, otherExcludedLines: 0,
    refundSnapshots: 0, snapshotsWithCustomers: 0,
    enrollmentContextVerified: false, originalDatesPreserved: true,
    policyStatuses: { eligible: 0, excluded: 0, review: 0 }, policyReasons: {},
  };
  for (const candidate of candidates) {
    const snapshot = await orders.fetchRetailOrder(run, candidate.id, {
      maxLineItems: 100, maxRefundLineItems: 100, maxRefundShippingLines: 50, maxRefundTransactions: 50,
    });
    const lines = assertSnapshotShape(snapshot, policy);
    aggregate.ordersFetched++;
    aggregate.linesFetched += lines.length;
    aggregate.refundSnapshots += snapshot.refunds.length;
    if (snapshot.customer?.id) aggregate.snapshotsWithCustomers++;
    for (const line of lines) {
      const classification = policy.classifyRetailLine(line);
      if (classification.eligible) aggregate.merchandiseLines++;
      else if (classification.reason === 'lounge') aggregate.loungeLines++;
      else aggregate.otherExcludedLines++;
    }
    // No enrollment is fabricated. This is a provider/schema probe, not an
    // award or eligibility assertion for a real member. A missing trusted
    // enrollment correctly returns review/member_enrollment_required.
    const projection = policy.calculateRetailEarnedSpend(snapshot, {
      shop: SHOP, expectedCustomerId: snapshot.customer?.id,
    });
    if (!Object.hasOwn(aggregate.policyStatuses, projection?.status) || !SAFE_REASONS.has(projection.reason))
      fail('invalid_projection');
    aggregate.policyStatuses[projection.status]++;
    aggregate.policyReasons[projection.reason] = (aggregate.policyReasons[projection.reason] || 0) + 1;
  }
  const result = { ...aggregate, orderFieldProbeComplete: candidates.length > 0,
    allCashScopesPresent: flags.readCashAccounts && flags.readCashTransactions && flags.writeCashTransactions,
    graphqlRequests: run.count() };
  emit('provider_orders', result);
  return result;
}

async function runCli() {
  process.exitCode = 1;
  const stdout = process.stdout.write.bind(process.stdout);
  const emit = (event, fields) => stdout('NS_RETAIL_PROVIDER ' + JSON.stringify({ event, ...fields }) + '\n');
  // Imported dependencies may warn or log. Only the explicit aggregate emitter
  // is allowed through; raw errors, records, token exchanges and URLs stay private.
  process.stdout.write = () => true;
  process.stderr.write = () => true;
  for (const method of ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir']) console[method] = () => {};
  let temporary;
  const cleanup = () => { if (temporary) { try { fs.unlinkSync(temporary); } catch {} temporary = null; } };
  const stop = code => { cleanup(); emit('failure', { code }); emit('forced_build_failure', { publishable: false }); process.exit(1); };
  process.on('uncaughtException', () => stop('uncaught_exception'));
  process.on('unhandledRejection', () => stop('unhandled_rejection'));
  const watchdog = setTimeout(() => stop('watchdog_timeout'), 55000);
  let upstreamCode;
  let versionVerified = false;
  try {
    if (process.env.VERCEL_PROJECT_ID !== PROJECT || process.env.VERCEL_ENV !== 'production') fail('incorrect_deployment_scope');
    const handlerPath = path.resolve('api/handler.mjs');
    const source = pinnedFile(handlerPath, HANDLER_SHA1, 'source_integrity_mismatch');
    pinnedFile(path.resolve('package.json'), PACKAGE_SHA1, 'package_integrity_mismatch');
    const policyPath = path.join(__dirname, 'retail-loyalty/policy.mjs');
    const ordersPath = path.join(__dirname, 'retail-loyalty/shopify-orders.mjs');
    pinnedFile(policyPath, POLICY_SHA1, 'policy_integrity_mismatch');
    pinnedFile(ordersPath, ORDERS_SHA1, 'orders_integrity_mismatch');
    const [policy, orders] = await Promise.all([import(pathToFileURL(policyPath)), import(pathToFileURL(ordersPath))]);
    globalThis.fetch = readOnlyFetch(globalThis.fetch.bind(globalThis), allowedQueries(orders));
    temporary = path.join(path.dirname(handlerPath), `.northside-provider-${crypto.randomBytes(12).toString('hex')}.mjs`);
    fs.writeFileSync(temporary, Buffer.concat([source, Buffer.from('\nexport { adminQuery };\n')]), { mode: 0o600, flag: 'wx' });
    const recovered = await import(pathToFileURL(temporary));
    if (typeof recovered.adminQuery !== 'function') fail('provider_module_unavailable');
    const query = await recovered.adminQuery(API_VERSION, event => {
      if (event?.apiVersionMatches === true) versionVerified = true;
      if (SAFE_UPSTREAM.has(event?.code)) upstreamCode = event.code;
    });
    await inspectProvider(query, orders, policy, emit);
    emit('provider_probe_complete', { apiVersionVerified: versionVerified, noDataWrites: true, noRedemption: true });
  } catch (error) {
    emit('failure', { code: safeFailureCode(error), ...(upstreamCode ? { upstreamCode } : {}) });
  } finally {
    clearTimeout(watchdog);
    cleanup();
    emit('forced_build_failure', { publishable: false });
    process.exit(1);
  }
}

module.exports = { CONTEXT_QUERY, RECENT_QUERY, allowedQueries, readOnlyFetch, checkedQuery,
  assertSnapshotShape, inspectProvider, safeFailureCode, HANDLER_SHA1, PACKAGE_SHA1, POLICY_SHA1, ORDERS_SHA1 };
if (require.main === module) runCli();
