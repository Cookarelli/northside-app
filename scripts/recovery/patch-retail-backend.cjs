const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const sourcePath = process.argv[2] || 'api/handler.mjs';
let source = fs.readFileSync(sourcePath, 'utf8');
if (crypto.createHash('sha1').update(source).digest('hex') !== 'd02f53fd1118b87a7152a2a561f3f3ecc55e27a5') {
  throw Error('Unexpected backend source: preserve the verified Google and loyalty release first');
}
function replaceExactly(before, after) {
  if (source.split(before).length !== 2) throw Error('Expected one Retail integration anchor');
  source = source.replace(before, after);
}

// Correct surrounding whitespace only for the already verified production
// loyalty role. The original parser, TLS and runtime-role checks remain intact.
replaceExactly('function pool(kind) {', `function retailLoyaltyDatabaseUrl(raw) {
  if (typeof raw !== "string" || raw === raw.trim()) return raw;
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    const user = decodeURIComponent(url.username);
    const project = "nrsuosydvjqovrevmych";
    const direct = url.hostname === "db." + project + ".supabase.co" && user === "northside_loyalty";
    const pooled = url.hostname.endsWith(".pooler.supabase.com") && user === "northside_loyalty." + project;
    if (!direct && !pooled) return raw;
    databaseConfig(trimmed);
    return trimmed;
  } catch { return raw; }
}
function pool(kind) {`);
replaceExactly(
  '  const value = process.env[kind === "engagement" ? "ENGAGEMENT_DATABASE_URL" : kind === "runtime" ? "DATABASE_URL" : kind === "auth" ? "AUTH_DATABASE_URL" : kind === "loyalty" ? "LOYALTY_DATABASE_URL" : "COMMERCE_DATABASE_URL"];',
  '  const rawValue = process.env[kind === "engagement" ? "ENGAGEMENT_DATABASE_URL" : kind === "runtime" ? "DATABASE_URL" : kind === "auth" ? "AUTH_DATABASE_URL" : kind === "loyalty" ? "LOYALTY_DATABASE_URL" : "COMMERCE_DATABASE_URL"];\n  const value = kind === "loyalty" ? retailLoyaltyDatabaseUrl(rawValue) : rawValue;'
);

replaceExactly('async function accountCommand(value, token2) {\n  liveOnly();',
  'async function accountCommand(value, token2) {\n  const retailAccountStartedAt = Date.now();\n  liveOnly();');
// Cash/profile retain their existing read path and run first. Optional earning
// work uses only the remaining request budget, including lazy token setup.
const anchor = `    const [customer, cash] = await Promise.all([
      profile(a.shopify_id),
      readCashForCustomer(db, a)
    ]);
    return {`;
replaceExactly(anchor, `    const [customer, cash] = await Promise.all([
      profile(a.shopify_id),
      readCashForCustomer(db, a)
    ]);
    let retailReconciliation = { status: "pending" };
    let retailLevel = null;
    if (process.env.NORTHSIDE_PWA_LEVELS === "1" && process.env.COMMERCE_DATABASE_URL && process.env.LOYALTY_DATABASE_URL && Date.now() - retailAccountStartedAt < 16000) {
      await db.query("SAVEPOINT northside_retail_read");
      try {
        await db.query("SET LOCAL statement_timeout='1s'");
        const enrollment = (await db.query(
          "select enrolled_at from ns.pwa_members where tenant_id=$1 and customer_id=$2",
          [a.tenant_id, a.customer_id]
        )).rows[0]?.enrolled_at;
        let retailProvider;
        const maxDurationMs = Math.min(6000, 17000 - (Date.now() - retailAccountStartedAt));
        if (enrollment && maxDurationMs >= 1000) retailReconciliation = await reconcileRetailMember({
          actor: a,
          enrolledAt: new Date(enrollment).toISOString(),
          query: (document, variables) => (retailProvider ??= adminQuery("2026-10")).then(run => run(document, variables)),
          transaction,
          maxDurationMs
        });
        if (retailReconciliation.status === "ready" && Date.now() - retailAccountStartedAt < 18000) {
          retailLevel = await readLevel(db, a);
          if (!retailLevel) retailReconciliation = { status: "pending", reason: "level_read_pending" };
        }
      } catch (error) {
        retailLevel = null;
        retailReconciliation = { status: "pending" };
        console.warn("northside_retail_sync_unavailable", /^[0-9A-Z]{5}$/.test(error?.code || "") ? error.code : "unavailable");
      } finally {
        // This savepoint contains only runtime reads. Rollback restores the
        // original timeout; verified commerce/loyalty writes use separate roles.
        await db.query("ROLLBACK TO SAVEPOINT northside_retail_read");
        await db.query("RELEASE SAVEPOINT northside_retail_read");
      }
    }
    if (!retailLevel) console.warn("northside_retail_sync_pending", /^[a-z_]{1,64}$/.test(retailReconciliation.reason || "") ? retailReconciliation.reason : "unavailable");
    return {`);
replaceExactly('      level: await readLevel(db, a),',
  '      level: retailLevel,\n      loyaltySync: { status: retailLevel && retailReconciliation.status === "ready" ? "ready" : "pending", policy: "retail-merchandise-v1" },');
replaceExactly('googleSignInRelease: "2026-12-11-gis-v1" });',
  'googleSignInRelease: "2026-12-11-gis-v1", retailLoyaltyRelease: "2026-12-12-retail-v1", retailEarningConfigured: process.env.NORTHSIDE_PWA_LEVELS === "1" && Boolean(process.env.COMMERCE_DATABASE_URL) && Boolean(process.env.LOYALTY_DATABASE_URL), retailEarningSync: "account-refresh" });');
source = 'import { reconcileRetailMember } from "../lib/retail-loyalty/reconcile.mjs";\n' + source;
fs.writeFileSync(sourcePath, source);
execFileSync(process.execPath, ['--check', sourcePath], { stdio: 'pipe' });
console.log('Retail loyalty integration applied; existing authentication and native Cash flow preserved.');
console.log('Retail backend source SHA1: ' + crypto.createHash('sha1').update(source).digest('hex'));
