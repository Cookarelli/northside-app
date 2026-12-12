const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const digest = value => crypto.createHash('sha1').update(value).digest('hex');
const expectedGatewaySha1 = '523359bc1c804fb95c910d6166d07f6dbbd8ddb2';

function patchGateway(manifest) {
  const gateway = manifest.gateway;
  if (!gateway || gateway.source !== 'api/browse.mjs' ||
      gateway.patch !== 'loyalty-release/patch-google-gateway.cjs' ||
      gateway.test !== 'lib/google-gateway.test.mjs' ||
      gateway.patchedSha1 !== expectedGatewaySha1) throw Error('Unexpected Google gateway build contract');
  cp.execFileSync(process.execPath, [gateway.patch, gateway.source], { stdio: 'inherit' });
  if (digest(fs.readFileSync(gateway.source)) !== expectedGatewaySha1) throw Error('Patched Google gateway hash mismatch');
  cp.execFileSync(process.execPath, ['--test', '--test-reporter=spec', gateway.test], { stdio: 'inherit' });
  console.log('PASS pinned Google gateway patch and gateway tests; SHA1: ' + expectedGatewaySha1);
}

function privateBuildFile(name) {
  return /^(?:api|lib|loyalty-release|node_modules|scripts|\.git|\.vercel)\//.test(name) ||
    /^(?:package(?:-lock)?\.json|vercel\.json|tsconfig\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(name) ||
    /(?:^|\/)(?:build-|patch-)/.test(name) || /\.(?:test|spec)\.[cm]?js$/.test(name) || /\.cjs$/.test(name);
}

function buildCustomerAssets(manifest, files) {
  if (!Array.isArray(files) || files.some(name => typeof name !== 'string' || path.isAbsolute(name) ||
      name.includes('\\') || name.includes('\0') || name.split('/').includes('..') || name.startsWith('public/'))) {
    throw Error('Unexpected source asset list');
  }
  const sourcePath = manifest.originalAsset.replace(/^\//, '');
  const newPath = manifest.newAsset.replace(/^\//, '');
  let source = fs.readFileSync(sourcePath, 'utf8');
  if (digest(source) !== manifest.originalSha1) throw Error('Unexpected original customer bundle');
  const originalSource = source;
  const preserved = new Map([[sourcePath, manifest.originalSha1]]);
  for (const [editIndex, edit] of manifest.copyEdits.entries()) {
    if (source.split(edit.from).length !== 2) throw Error('Expected unique customer copy anchor');
    source = source.replace(edit.from, edit.to);
    for (const previous of (manifest.intermediateAssets || []).filter(x => x.afterEdits === editIndex + 1)) {
      if (digest(source) !== previous.sha1) throw Error('Previous customer bundle hash mismatch');
      const previousPath = previous.asset.replace(/^\//, '');
      fs.writeFileSync(previousPath, source);
      preserved.set(previousPath, previous.sha1);
    }
  }
  for (const retained of manifest.retainedAssets || []) {
    let previousSource = originalSource;
    for (const edit of retained.edits) {
      if (previousSource.split(edit.from).length !== 2) throw Error('Expected unique retained bundle anchor');
      previousSource = previousSource.replace(edit.from, edit.to);
    }
    if (digest(previousSource) !== retained.sha1) throw Error('Retained customer bundle hash mismatch');
    const retainedPath = retained.asset.replace(/^\//, '');
    fs.writeFileSync(retainedPath, previousSource);
    preserved.set(retainedPath, retained.sha1);
  }
  if (digest(source) !== manifest.newSha1) throw Error('Customer copy hash mismatch');
  fs.writeFileSync(newPath, source);
  cp.execFileSync(process.execPath, ['--check', newPath], { stdio: 'pipe' });
  // Recreate only generated output. Server modules and build inputs are never
  // part of the public asset copy, including on a cached build.
  fs.rmSync('public', { recursive: true, force: true });
  fs.mkdirSync('public', { recursive: true });
  let referenceChanges = 0;
  const references = [...new Set([manifest.referenceUpdate.from, ...(manifest.referenceUpdate.alsoFrom || [])])];
  for (const name of new Set([...files, ...preserved.keys(), newPath])) {
    if (privateBuildFile(name)) continue;
    const output = path.join('public', name);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    if (/\.(?:html|js|mjs|json|webmanifest)$/.test(name) && name !== newPath && !preserved.has(name)) {
      const before = fs.readFileSync(name, 'utf8');
      const after = references.reduce((value, oldName) => value.split(oldName).join(manifest.referenceUpdate.to), before);
      if (after !== before) referenceChanges++;
      fs.writeFileSync(output, after);
    } else fs.copyFileSync(name, output);
  }
  if (referenceChanges < 1) throw Error('Expected customer bundle loader reference');
  if (!fs.readFileSync('public/index.html', 'utf8').includes(manifest.referenceUpdate.to)) throw Error('Updated customer bundle not loaded');
  for (const [name, sha1] of new Map([...preserved, [newPath, manifest.newSha1]])) {
    if (digest(fs.readFileSync(path.join('public', name))) !== sha1) throw Error('Published customer bundle hash mismatch');
  }
  console.log('PASS customer bundle integrity, syntax, eligible food copy, annual tiers, invitation-only GOAT, '+preserved.size+' retained bundles, and '+referenceChanges+' loader reference update(s).');
  console.log('Customer bundle SHA1: ' + manifest.newSha1);
}

if (require.main === module) {
  const manifest = JSON.parse(fs.readFileSync('loyalty-release/manifest.json', 'utf8'));
  const files = JSON.parse(fs.readFileSync('loyalty-release/files.json', 'utf8'));
  patchGateway(manifest);
  buildCustomerAssets(manifest, files);
}

module.exports = { buildCustomerAssets, patchGateway };
