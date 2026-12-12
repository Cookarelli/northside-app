const fs = require('node:fs');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const sourcePath = process.argv[2] || 'api/handler.mjs';
const original = fs.readFileSync(sourcePath, 'utf8');
const originalSha = crypto.createHash('sha1').update(original).digest('hex');
if (originalSha !== '1e5cc8536b70c161f9b75cd670e9c90371a7182c') throw Error('Unexpected backend source; refusing patch');
let source = original;
function replaceExactly(before, after) {
  if (source.split(before).length !== 2) throw Error('Expected unique patch anchor');
  source = source.replace(before, after);
}
replaceExactly(
  '["NORTHSIDE_CASH_ISSUE", "NORTHSIDE_CASH_EMAIL", "NORTHSIDE_PWA_LEVELS", "NORTHSIDE_PWA_ADVANCES"].every((key2) => env[key2] === "0")',
  '["0", "1"].includes(env.NORTHSIDE_PWA_LEVELS) && ["NORTHSIDE_CASH_ISSUE", "NORTHSIDE_CASH_EMAIL", "NORTHSIDE_PWA_ADVANCES"].every((key2) => env[key2] === "0")'
);
replaceExactly(
  'var levels = [\n  { name: "Rookie", points: 0 },\n  { name: "Vet", points: 2500 },\n  { name: "HOF", points: 5e3 },\n  { name: "GOAT", points: 1e4 }\n];',
  'var levels = [\n  { name: "Rookie", points: 0 },\n  { name: "Vet", points: 1000 },\n  { name: "All-Pro", points: 5000 },\n  { name: "HOF", points: 10000 }\n];'
);
replaceExactly("((now() at time zone 'America/Chicago') - interval '6 months') at time zone 'America/Chicago')", "((now() at time zone 'America/Chicago') - interval '1 year') at time zone 'America/Chicago')");
replaceExactly(
`async function readLevel(db, a) {
  if (process.env.NORTHSIDE_PWA_LEVELS !== "1") return null;
  const result = (await db.query(
    earnedSQL,
    [a.tenant_id, a.customer_id, SHOP]
  )).rows[0];
  if (!result || result.pending) return null;
  return {
    ...rewardLevel(Number(result.cents)),
    since: new Date(result.start_at).toISOString()
  };
}`,
`async function readLevel(db, a) {
  if (process.env.NORTHSIDE_PWA_LEVELS !== "1") return null;
  await db.query("SAVEPOINT northside_optional_level");
  try {
    const result = (await db.query(earnedSQL, [a.tenant_id, a.customer_id, SHOP])).rows[0];
    const level = !result || result.pending ? null : {
      ...rewardLevel(Number(result.cents)),
      since: new Date(result.start_at).toISOString()
    };
    await db.query("RELEASE SAVEPOINT northside_optional_level");
    return level;
  } catch (error) {
    await db.query("ROLLBACK TO SAVEPOINT northside_optional_level");
    await db.query("RELEASE SAVEPOINT northside_optional_level");
    console.warn("northside_loyalty_level_unavailable", /^[0-9A-Z]{5}$/.test(error?.code || "") ? error.code : "unavailable");
    return null;
  }
}`
);
replaceExactly(
  'return res.json({ release: "2026-12-11-v1", mode: "public", payments: false, markupPercent: 0 });',
  'return res.json({ release: "2026-12-11-v1", mode: "public", payments: false, markupPercent: 0, loyaltyLevels: process.env.NORTHSIDE_PWA_LEVELS === "1", loyaltyRelease: "2026-12-11-annual-v1" });'
);
fs.writeFileSync(sourcePath, source);
execFileSync(process.execPath, ['--check', sourcePath], {stdio:'pipe'});
console.log('Northside loyalty patch applied to pinned source; syntax verified.');
console.log('Patched source SHA1: ' + crypto.createHash('sha1').update(source).digest('hex'));
