const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sourcePath = process.argv[2] || 'api/handler.mjs';
let source = fs.readFileSync(sourcePath, 'utf8');
if (crypto.createHash('sha1').update(source).digest('hex') !== '727622b168fabad9832701431e2f7782f84213fc') {
  throw Error('Unexpected backend source: apply the pinned loyalty patch first');
}
const before = '      if (!["request", "verify", "read", "logout", "accept", "counter"].includes(req.body?.action)) return res.status(403).json({ error: "feature_disabled" });';
const after = '      if (["google_config", "google"].includes(req.body?.action)) return res.json(await handleGoogleAccount(req.body, req.headers["x-northside-session"] ?? null, { AccessError, liveOnly, publicReleaseEnabled, transaction, checkPwaRateLimit, uniqueShopifyMatch, opaqueToken, hashToken, digest, TENANT, SHOP }));\n' + before;
if (source.split(before).length !== 2) throw Error('Expected one Google account route anchor');
source = source.replace(before, after);
const healthBefore = 'loyaltyRelease: "2026-12-11-annual-v1" });';
const healthAfter = 'loyaltyRelease: "2026-12-11-annual-v1", googleSignInConfigured: googleSignInConfigured(), googleSignInRelease: "2026-12-11-gis-v1" });';
if (source.split(healthBefore).length !== 2) throw Error('Expected one Google health anchor');
source = source.replace(healthBefore, healthAfter);
source = 'import { handleGoogleAccount } from "../lib/google-account.mjs";\nimport { googleSignInConfigured } from "../lib/google-config.mjs";\n' + source;
fs.writeFileSync(sourcePath, source);
execFileSync(process.execPath, ['--check', sourcePath], { stdio: 'pipe' });
console.log('Google account route added behind existing release, origin and bridge checks.');
console.log('Google backend source SHA1: ' + crypto.createHash('sha1').update(source).digest('hex'));
