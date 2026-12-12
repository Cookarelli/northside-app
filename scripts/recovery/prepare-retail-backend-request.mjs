import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sha1 = value => createHash('sha1').update(value).digest('hex');
const baseline = 'dpl_CTF7dpAySL2nzBjtExr3efAptQy5';
const snapshot = JSON.parse(await readFile(path.join(root, 'docs/launch/retail-backend-source-files-dec12.json'), 'utf8'));
const template = JSON.parse(await readFile(path.join(root, 'docs/launch/google-live-backend-request.json'), 'utf8'));
assert.equal(snapshot.deploymentId, baseline);
assert.equal(snapshot.projectId, 'prj_ew70zOV4frVoFmU5nfljsNDoxHbZ');
assert.equal(snapshot.teamId, 'team_QcKwT24v1ZlEYzSdLCC6ocGz');
assert.equal(snapshot.context.truncated, false);
assert.equal(snapshot.context.returnedFiles, snapshot.context.totalFiles);
assert.equal(snapshot.context.omittedFiles || 0, 0);
assert.equal((snapshot.context.incompleteDirectories || []).length, 0);
const files = snapshot.files.filter(file => file.path.startsWith('src/'));
assert.equal(files.length, 16);
const current = new Map(files.map(file => [file.path.slice(4), file.uid]));
assert.equal(current.size, files.length);
assert.equal(template.teamId, snapshot.teamId);
assert.equal(template.requestBody.project, snapshot.projectId);
assert.equal(template.requestBody.target, 'production');
assert.equal(template.requestBody.files.length, current.size);
for (const file of template.requestBody.files) {
  assert.equal(file.sha || sha1(file.data), current.get(file.file), 'Live source drift: ' + file.file);
}
assert.equal(current.get('apps/customer/api/handler.mjs'), '1e5cc8536b70c161f9b75cd670e9c90371a7182c');
assert.deepEqual(template.requestBody.projectSettings, {
  framework: null, buildCommand: 'node loyalty-build.cjs', installCommand: 'npm install --ignore-scripts',
  outputDirectory: 'public', nodeVersion: '24.x', rootDirectory: 'apps/customer',
});

const newFiles = [
  ['apps/customer/loyalty-build.cjs', 'scripts/recovery/build-retail-backend.cjs'],
  ['apps/customer/loyalty-release/patch-retail.cjs', 'scripts/recovery/patch-retail-backend.cjs'],
  ['apps/customer/loyalty-release/test-retail.cjs', 'scripts/recovery/test-retail-backend.cjs'],
  ['apps/customer/loyalty-release/preflight-runtime.cjs', 'scripts/recovery/preflight-retail-runtime.cjs'],
  ...['policy.mjs', 'shopify-orders.mjs', 'reconcile.mjs', 'policy.test.mjs', 'shopify-orders.test.mjs'].map(name => [
    'apps/customer/lib/retail-loyalty/' + name, 'scripts/recovery/retail-loyalty/' + name,
  ]),
];
const replacements = new Map(await Promise.all(newFiles.map(async ([target, source]) => [target, await readFile(path.join(root, source), 'utf8')])));
const request = structuredClone(template);
request.forceNew = '1';
request.requestBody.files = [...current].map(([file, sha]) => replacements.has(file)
  ? { file, data: replacements.get(file) }
  : { file, sha });
for (const [file, data] of replacements) if (!current.has(file)) request.requestBody.files.push({ file, data });
assert.equal(new Set(request.requestBody.files.map(file => file.file)).size, request.requestBody.files.length);
const destination = process.argv[2] || path.join(root, 'docs/launch/retail-only-live-backend-request.json');
const result = JSON.stringify(request, null, 2) + '\n';
await writeFile(destination, result);
console.log(JSON.stringify({ output: destination, baseline, preservedSourceFiles: current.size - 1,
  replacedSourceFiles: 1, addedFiles: replacements.size - 1, totalFiles: request.requestBody.files.length,
  sha1: sha1(result), finalHandlerSha1: 'b4b4d5c573a4030f2d83ea4728cae97d4ab8107c', deployed: false,
}, null, 2));
