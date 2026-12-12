import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as orders from './retail-loyalty/shopify-orders.mjs';
import * as policy from './retail-loyalty/policy.mjs';

const require = createRequire(import.meta.url);
const diagnostic = require('./verify-retail-provider.cjs');
const scopes = ['read_orders', 'read_products', 'read_customers', 'read_store_credit_accounts',
  'read_store_credit_account_transactions', 'write_store_credit_account_transactions'];
const context = () => ({ shop: { myshopifyDomain: '9i3hnb-jw.myshopify.com' },
  currentAppInstallation: { app: { id: 'gid://shopify/App/436021788673' }, accessScopes: scopes.map(handle => ({ handle })) } });
const money = amount => ({ shopMoney: { amount, currencyCode: 'USD' } });
const complete = nodes => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
function snapshot(customer = true) {
  return {
    id: 'gid://shopify/Order/987654321', name: 'PRIVATE_ORDER_TITLE',
    customer: customer ? { id: 'gid://shopify/Customer/876543219' } : null,
    createdAt: '2026-12-11T15:00:00Z', updatedAt: '2026-12-11T15:05:00Z',
    processedAt: '2026-12-11T15:00:00Z', cancelledAt: null, test: false,
    currencyCode: 'USD', sourceName: 'pos', taxesIncluded: false, fullyPaid: true,
    displayFinancialStatus: 'PAID', totalPriceSet: money('321.45'), totalReceivedSet: money('321.45'),
    totalRefundedSet: money('0.00'), currentTotalPriceSet: money('321.45'), refundDiscrepancySet: money('0.00'),
    transactions: [{ id: 'gid://shopify/OrderTransaction/765432198', kind: 'SALE', status: 'SUCCESS',
      processedAt: '2026-12-11T15:05:00Z', test: false, amountSet: money('321.45') }],
    refunds: [], lineItems: complete([{ id: 'gid://shopify/LineItem/654321987', isGiftCard: false,
      quantity: 1, currentQuantity: 1, sellingPlan: null,
      product: { id: 'gid://shopify/Product/543219876', productType: 'Singles', vendor: 'Northside', tags: [] },
      priceAfterAllDiscountsBeforeTaxesSet: money('321.45') }]),
  };
}
function adapter(source, providerContext = context()) {
  return async document => {
    if (document === diagnostic.CONTEXT_QUERY) return providerContext;
    if (document === diagnostic.RECENT_QUERY) return { orders: { nodes: [{ id: source.id, test: false }], pageInfo: { hasNextPage: true } } };
    if (document === orders.RETAIL_ORDER_HEADER_QUERY) return { order: source };
    if (document === orders.RETAIL_ORDER_LINES_QUERY) return { order: { id: source.id, updatedAt: source.updatedAt, lineItems: source.lineItems } };
    if (document === orders.RETAIL_ORDER_VERSION_QUERY) return { order: { id: source.id, updatedAt: source.updatedAt } };
    throw new Error('Unexpected test request');
  };
}

test('real fetch/policy modules are probed without invented enrollment or emitted private data', async () => {
  const source = snapshot();
  const original = JSON.stringify(source);
  const events = [];
  const result = await diagnostic.inspectProvider(adapter(source), orders, policy, (event, data) => events.push({ event, ...data }));
  assert.equal(result.ordersFetched, 1);
  assert.equal(result.merchandiseLines, 1);
  assert.equal(result.orderFieldProbeComplete, true);
  assert.equal(result.allCashScopesPresent, true);
  assert.equal(result.enrollmentContextVerified, false);
  assert.deepEqual(result.policyReasons, { member_enrollment_required: 1 });
  assert.equal(JSON.stringify(source), original);
  const emitted = JSON.stringify(events);
  for (const privateValue of ['987654321', '876543219', '765432198', '654321987', '543219876', '321.45', 'PRIVATE_ORDER_TITLE'])
    assert.equal(emitted.includes(privateValue), false);
  assert.equal(Object.hasOwn(result, 'cents'), false);
});

test('cash scopes are measured independently of successful order reads', async () => {
  const c = context();
  c.currentAppInstallation.accessScopes = c.currentAppInstallation.accessScopes.filter(x => !x.handle.includes('store_credit'));
  const result = await diagnostic.inspectProvider(adapter(snapshot(false), c), orders, policy, () => {});
  assert.equal(result.allCashScopesPresent, false);
  assert.equal(result.orderFieldProbeComplete, true);
  assert.deepEqual(result.policyReasons, { no_customer: 1 });
});

test('wrong shop or app stops before any order discovery', async () => {
  for (const [field, code] of [['shop', 'wrong_provider_shop'], ['app', 'wrong_provider_app']]) {
    const c = context();
    if (field === 'shop') c.shop.myshopifyDomain = 'different.myshopify.com';
    else c.currentAppInstallation.app.id = 'gid://shopify/App/1';
    let calls = 0;
    await assert.rejects(diagnostic.inspectProvider(async () => { calls++; return c; }, orders, policy, () => {}), { code });
    assert.equal(calls, 1);
  }
});

test('an empty store is not claimed as a completed order-field probe', async () => {
  const run = async document => document === diagnostic.CONTEXT_QUERY ? context() : { orders: { nodes: [] } };
  const result = await diagnostic.inspectProvider(run, orders, policy, () => {});
  assert.equal(result.orderFieldProbeComplete, false);
  assert.equal(result.ordersFetched, 0);
});

test('missing net line-total evidence fails even when enrollment is unknown', async () => {
  const source = snapshot();
  delete source.lineItems.nodes[0].priceAfterAllDiscountsBeforeTaxesSet;
  await assert.rejects(diagnostic.inspectProvider(adapter(source), orders, policy, () => {}), { code: 'invalid_usd_money' });
});

test('network guard permits only exact read documents and one configured OAuth exchange', async () => {
  const documents = diagnostic.allowedQueries(orders);
  const calls = [];
  const run = diagnostic.readOnlyFetch(async (...args) => { calls.push(args); return { ok: true }; }, documents);
  const graph = 'https://9i3hnb-jw.myshopify.com/admin/api/2026-10/graphql.json';
  await run(graph, { method: 'POST', body: JSON.stringify({ query: diagnostic.CONTEXT_QUERY }), redirect: 'follow' });
  assert.equal(calls[0][1].redirect, 'error');
  await assert.rejects(run(graph, { method: 'POST', body: JSON.stringify({ query: 'mutation { productDelete(input:{id:"x"}) { deletedProductId } }' }) }), { code: 'query_not_allowlisted' });
  for (const url of ['https://other.myshopify.com/admin/api/2026-10/graphql.json',
    'https://9i3hnb-jw.myshopify.com/admin/api/2026-07/graphql.json',
    'https://user:pass@9i3hnb-jw.myshopify.com/admin/api/2026-10/graphql.json']) {
    await assert.rejects(run(url, { method: 'POST', body: '{}' }), { code: 'network_request_blocked' });
  }
  const tokenRequest = { method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials', client_id: 'fixture', client_secret: 'fixture' }) };
  await run('https://9i3hnb-jw.myshopify.com/admin/oauth/access_token', tokenRequest);
  await assert.rejects(run('https://9i3hnb-jw.myshopify.com/admin/oauth/access_token', tokenRequest), { code: 'token_exchange_budget_exceeded' });
  assert.equal(calls.length, 2);
});

test('query budget blocks unexpectedly large snapshots and non-allowlisted reads', async () => {
  let calls = 0;
  const query = diagnostic.checkedQuery(async () => { calls++; return {}; }, diagnostic.allowedQueries(orders));
  await assert.rejects(query('query { customers(first:100) { nodes { email } } }'), { code: 'query_not_allowlisted' });
  for (let i = 0; i < 32; i++) await query(diagnostic.CONTEXT_QUERY);
  await assert.rejects(query(diagnostic.CONTEXT_QUERY), { code: 'query_budget_exceeded' });
  assert.equal(calls, 32);
});

test('untrusted error text and dynamic reason strings cannot become log codes', async () => {
  assert.equal(diagnostic.safeFailureCode({ code: 'PRIVATE_CUSTOMER_DATA', message: 'PRIVATE_SECRET' }), 'unavailable');
  const badPolicy = { ...policy, calculateRetailEarnedSpend: () => ({ status: 'review', reason: 'PRIVATE_CUSTOMER_DATA' }) };
  await assert.rejects(diagnostic.inspectProvider(adapter(snapshot()), orders, badPolicy, () => {}), { code: 'invalid_projection' });
});

test('script pins the reviewed pure modules', () => {
  for (const [name, expected] of [['policy.mjs', diagnostic.POLICY_SHA1], ['shopify-orders.mjs', diagnostic.ORDERS_SHA1]]) {
    const file = fileURLToPath(new URL('./retail-loyalty/' + name, import.meta.url));
    assert.equal(crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex'), expected);
  }
});

test('CLI always fails closed outside the pinned project and creates no output', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'northside-provider-test-'));
  try {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('./verify-retail-provider.cjs', import.meta.url))], {
      cwd, env: { PATH: process.env.PATH, VERCEL_PROJECT_ID: 'wrong-project', VERCEL_ENV: 'production' }, encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, '');
    const records = result.stdout.trim().split('\n').map(line => JSON.parse(line.replace(/^NS_RETAIL_PROVIDER /, '')));
    assert.deepEqual(records, [{ event: 'failure', code: 'incorrect_deployment_scope' }, { event: 'forced_build_failure', publishable: false }]);
    assert.deepEqual(fs.readdirSync(cwd), []);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});
