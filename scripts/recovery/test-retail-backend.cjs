const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(process.argv[2] || 'api/handler.mjs', 'utf8');
const start = source.indexOf('async function accountCommand(value, token2) {');
const end = source.indexOf('\nasync function acceptAndFund(', start);
assert(start > 0 && end > start, 'Account function must remain present');
const accountSource = source.slice(start, end);
const actor = { tenant_id: '11111111-1111-4111-8111-111111111111', customer_id: '33333333-3333-4333-8333-333333333333', shopify_id: 'gid://shopify/Customer/42' };
const enrollment = '2026-12-12T08:00:00Z';
const token = 'A'.repeat(43);
const connectionContext = { URL, process: {env: {NODE_ENV:'production'}} };
vm.createContext(connectionContext);
const configStart = source.indexOf('function databaseConfig(value, environment = process.env) {');
const configEnd = source.indexOf('\nvar init_database_config', configStart);
vm.runInContext(source.slice(configStart, configEnd), connectionContext);
const normalizeStart = source.indexOf('function retailLoyaltyDatabaseUrl(raw) {');
const normalizeEnd = source.indexOf('\nfunction pool(kind)', normalizeStart);
vm.runInContext(source.slice(normalizeStart, normalizeEnd), connectionContext);

function harness(options = {}) {
  const calls = [], warnings = [];
  let aborted = false;
  let clock = Date.now();
  const db = { async query(sql, params) {
    calls.push({ kind: 'sql', sql, params });
    if (sql === 'ROLLBACK TO SAVEPOINT northside_retail_read') { aborted = false; return { rows: [] }; }
    if (aborted) throw Object.assign(Error('private database detail'), { code: '25P02' });
    if (sql.startsWith('select enrolled_at')) {
      assert.deepEqual(Array.from(params), [actor.tenant_id, actor.customer_id]);
      if (options.enrollmentError) { aborted = true; throw Object.assign(Error('private database detail'), { code: options.enrollmentError }); }
      return { rows: options.noEnrollment ? [] : [{ enrolled_at: enrollment }] };
    }
    return { rows: [] };
  } };
  const context = {
    Date: class extends Date { static now() { return clock; } },
    process: { env: { NORTHSIDE_PWA_GENERAL_VERSION: '2026-12-11-v1', NORTHSIDE_PWA_LEVELS: '1', COMMERCE_DATABASE_URL: 'configured-test-placeholder', LOYALTY_DATABASE_URL: 'configured-test-placeholder', ...options.env } },
    console: { warn: (...args) => warnings.push(args) },
    AccessError: class extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } },
    liveOnly() { calls.push({ kind: 'release-check' }); },
    input: { safeParse: (value) => ({ success: true, data: value }) },
    validToken: value => value === token,
    async transaction(kind, fn) { assert.equal(kind, 'runtime'); calls.push({ kind: 'transaction', role: kind }); return fn(db); },
    async pwaOwner() { calls.push({ kind: 'owner' }); if (options.ownerError) throw Object.assign(Error('session_expired'), { status: 401 }); return actor; },
    async readAccountTerms() { return { status: options.termsRequired ? 'required' : 'accepted', documents: [{ kind: 'general', version: '2026-12-11-v1' }] }; },
    async acceptAccountTerms() { throw Error('Unexpected terms change'); },
    async adminQuery(version) { assert.equal(version, '2026-10'); calls.push({ kind: 'provider' }); return function query() {}; },
    async reconcileRetailMember(args) {
      assert.equal(args.actor, actor); assert.equal(args.enrolledAt, new Date(enrollment).toISOString()); assert.equal(typeof args.query, 'function'); assert.equal(args.transaction, context.transaction);
      assert(Number.isInteger(args.maxDurationMs) && args.maxDurationMs >= 1000 && args.maxDurationMs <= 6000);
      calls.push({ kind: 'reconcile', budget: args.maxDurationMs }); if (options.syncError) throw Error('private provider detail');
      await args.query('local-test-read', {});
      return { status: options.pending ? 'pending' : 'ready', reason: options.pending ? 'commerce_unavailable' : undefined };
    },
    async trackingList() { return { cards: [] }; },
    async profile() { return { firstName: 'Local fixture' }; },
    async readCashForCustomer() { calls.push({ kind: 'cash' }); clock += options.cashDurationMs || 0; return { balanceCents: 500, activity: [] }; },
    async readLevel() { calls.push({ kind: 'level' }); return options.levelUnavailable ? null : { points: 50, level: 'Rookie' }; },
    async customerAdvances() { return []; },
    counterProof() { calls.push({ kind: 'counter' }); return { proof: 'local-test-only' }; },
    SHOP: '9i3hnb-jw.myshopify.com', TENANT: actor.tenant_id
  };
  vm.createContext(context); vm.runInContext(accountSource, context);
  return { run: (action = 'read') => context.accountCommand({ action, binding: 'b'.repeat(64) }, token), calls, warnings };
}

(async () => {
  let count = 0;
  const check = (value, message) => { assert(value, message); count++; };
  for (const url of [
    'postgresql://northside_loyalty:local-test@db.nrsuosydvjqovrevmych.supabase.co/postgres?sslmode=require',
    'postgresql://northside_loyalty.nrsuosydvjqovrevmych:local%20test%20@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full',
  ]) {
    const padded = ' \n' + url + '\r\n';
    assert.throws(() => connectionContext.databaseConfig(padded));
    check(connectionContext.retailLoyaltyDatabaseUrl(padded) === url, 'Only verified loyalty URL surrounding whitespace is corrected');
    const configured = connectionContext.databaseConfig(connectionContext.retailLoyaltyDatabaseUrl(padded));
    check(configured.ssl.rejectUnauthorized === true && configured.password === decodeURIComponent(new URL(url).password), 'TLS and actual credential bytes are preserved');
  }
  for (const invalid of [
    ' postgres://northside_runtime:test@db.nrsuosydvjqovrevmych.supabase.co/postgres ',
    ' postgres://northside_loyalty:test@db.otherproject.supabase.co/postgres ',
    ' postgres://northside_loyalty:test@db.nrsuosydvjqovrevmych.supabase.co/postgres?sslmode=disable ',
    ' postgres://northside_loyalty:test@db.nrsuosydvjqovrevmych.supabase.co/postgres?sslmode=require&sslmode=require ',
    ' postgres://northside_loyalty:test@db.nrsuosydvjqovrevmych.supabase.co/postgres?sslmode=require&options=unsafe ',
    ' postgres://northside_loyalty:test@db.nrsuosydvjqovrevmych.supabase.co/postgres#fragment ',
    ' http://northside_loyalty:test@db.nrsuosydvjqovrevmych.supabase.co/postgres ',
    ' \r\n ',
  ]) check(connectionContext.retailLoyaltyDatabaseUrl(invalid) === invalid, 'Foreign role/project and unsafe transport are not normalized');
  check(source.includes('const value = kind === "loyalty" ? retailLoyaltyDatabaseUrl(rawValue) : rawValue;'), 'All other runtime role configurations remain unchanged');
  let h = harness(), result = await h.run();
  check(result.state === 'member' && result.level.points === 50 && result.loyaltySync.status === 'ready', 'Verified sync unlocks the existing tier projection');
  check(h.calls.findIndex(x => x.kind === 'owner') < h.calls.findIndex(x => x.kind === 'provider'), 'Ownership precedes provider reads');
  check(h.calls.findIndex(x => x.kind === 'cash') < h.calls.findIndex(x => x.kind === 'reconcile'), 'Cash reads finish before optional earning work');
  check(result.cash.balanceCents === 500, 'Native Cash result preserved');
  check(h.calls.some(x => x.sql === "SET LOCAL statement_timeout='1s'"), 'Optional runtime reads use a short SQL deadline');
  check(h.calls.filter(x => x.kind === 'sql').slice(-2).map(x => x.sql).join('|') === 'ROLLBACK TO SAVEPOINT northside_retail_read|RELEASE SAVEPOINT northside_retail_read', 'Successful read-only savepoint restores the original timeout');
  for (const options of [{ pending: true }, { syncError: true }, { noEnrollment: true }, { enrollmentError: '42P01' }, { env: { COMMERCE_DATABASE_URL: undefined } }, { env: { LOYALTY_DATABASE_URL: undefined } }, { env: { NORTHSIDE_PWA_LEVELS: '0' } }]) {
    h = harness(options); result = await h.run();
    check(result.state === 'member' && result.level === null && result.loyaltySync.status === 'pending', 'Incomplete reconciliation never reports a current tier');
    check(result.cash.balanceCents === 500 && !h.calls.some(x => x.kind === 'level'), 'Failure leaves Cash available and avoids stale tier reads');
    check(h.warnings.every(w => (w[0] === 'northside_retail_sync_unavailable' && ['42P01', 'unavailable'].includes(w[1])) || (w[0] === 'northside_retail_sync_pending' && ['commerce_unavailable', 'unavailable'].includes(w[1]))), 'Private error detail excluded');
  }
  h = harness({ ownerError: true }); await assert.rejects(h.run());
  check(!h.calls.some(x => ['provider', 'reconcile'].includes(x.kind)), 'Unauthorized owner cannot trigger reconciliation');
  h = harness({ termsRequired: true }); result = await h.run();
  check(result.state === 'terms' && !h.calls.some(x => x.kind === 'reconcile'), 'Existing terms gate preserved');
  h = harness(); result = await h.run('counter');
  check(result.proof === 'local-test-only' && !h.calls.some(x => x.kind === 'reconcile'), 'Counter identification stays separate from earning');
  h = harness({ cashDurationMs: 16500 }); result = await h.run();
  check(result.cash.balanceCents === 500 && result.level === null && !h.calls.some(x => ['reconcile', 'provider'].includes(x.kind)), 'Slow existing Cash reads leave no optional earning work');
  h = harness({ cashDurationMs: 14500 }); result = await h.run();
  check(h.calls.find(x => x.kind === 'reconcile').budget === 2500 && result.cash.balanceCents === 500, 'Earning receives only the remaining request budget');
  h = harness({ levelUnavailable: true }); result = await h.run();
  check(result.level === null && result.cash.balanceCents === 500 && h.warnings.some(w => w[1] === 'level_read_pending'), 'Final tier projection failures have a private-data-free diagnostic');
  check(source.includes('loyaltyEarning: false') && source.includes('loyaltyRedemption: false'), 'Legacy issuance engine remains unchanged');
  check(source.includes('req.headers.origin || !bridgeAuthorized(req.headers["x-northside-bridge"])'), 'Existing server bridge preserved');
  check(source.includes('retailEarningSync: "account-refresh"'), 'Health accurately describes sync behavior');
  console.log('PASS ' + count + ' Retail account integration, identity, pending-state, Cash preservation and SQL recovery checks.');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
