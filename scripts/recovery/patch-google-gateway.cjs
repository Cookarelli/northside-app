const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sourcePath = process.argv[2] || 'api/browse.mjs';
let source = fs.readFileSync(sourcePath, 'utf8');
const sha = crypto.createHash('sha1').update(source).digest('hex');
if (sha !== '7ff7c4f265f1e624842d2fc716749817bf5de2ba') throw Error('Unexpected original Google gateway source');
function edit(before, after) {
  if (source.split(before).length !== 2) throw Error('Expected one Google gateway anchor');
  source = source.replace(before, after);
}
edit('async function account(req, res, fail, signal) {\n  const b = req.body;',
  'async function account(req, res, fail, signal) {\n  const b = req.body;\n  if (["google_start", "google"].includes(b?.action)) return handleGoogleGateway(req, res, fail, signal, { sessionOf, cookie, clear, callAccount });');
edit('if (resource === "account" && !["request", "verify", "read", "logout", "accept"].includes(action))',
  'if (resource === "account" && !["request", "verify", "read", "logout", "accept", "google_start", "google"].includes(action))');
edit('if (Number(req.headers["content-length"]) > 4096) return fail(413);',
  'if (Number(req.headers["content-length"]) > (resource === "account" && req.body?.action === "google" ? 16384 : 4096)) return fail(413);');
edit('cookie(counterName, "", 0)\n  ]);', 'cookie(counterName, "", 0),\n    cookie("__Host-ns-google", "", 0)\n  ]);');
source = 'import { handleGoogleGateway } from "../lib/google-gateway.mjs";\n' + source;
fs.writeFileSync(sourcePath, source);
execFileSync(process.execPath, ['--check', sourcePath], { stdio: 'pipe' });
console.log('Pinned gateway Google actions patched; exact-origin and legacy account controls retained.');
console.log('Gateway source SHA1: ' + crypto.createHash('sha1').update(source).digest('hex'));
