const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const { buildCustomerAssets } = require('./build-pwa-loyalty.cjs');
const root = __dirname;
const readJson = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const manifest = readJson('pwa-google-combined-manifest.json');
const digest = value => crypto.createHash('sha1').update(value).digest('hex');

test('combined manifest preserves all 24 reviewed edits and each previously published bundle', () => {
  const loyalty = readJson('pwa-loyalty-copy-manifest.json');
  const google = readJson('pwa-google-login-manifest.json');
  const otp = readJson('pwa-login-ux-manifest.json');
  assert.equal(loyalty.copyEdits.length, 12, 'Original manifest remains unchanged');
  assert.equal(loyalty.newSha1, '63e721e1b9d605609dabcf6b2aad16edf8517c51');
  assert.deepEqual(manifest.copyEdits, [...loyalty.copyEdits, ...google.edits]);
  assert.equal(manifest.copyEdits.length, 24);
  assert.deepEqual(google.edits.slice(0, 6), otp.edits);
  assert.equal(manifest.newSha1, '2c3452b06ff11ebcf7cb2e82c176239357085434');
  assert.deepEqual(manifest.intermediateAssets.map(x => x.afterEdits), [3, 12, 18]);
  assert.deepEqual(manifest.retainedAssets.slice(0, loyalty.retainedAssets.length), loyalty.retainedAssets);
  assert.equal(manifest.retainedAssets.at(-1).sha1, 'abd33ca1d749c51368bc5eeb99a133eda1edc8d8');
  assert.equal(manifest.gateway.patchedSha1, '523359bc1c804fb95c910d6166d07f6dbbd8ddb2');
});

test('actual asset build reconstructs exact final and retained bundles, updates loaders, and excludes server/build files', () => {
  const cwd = process.cwd();
  const fixture = fs.mkdtempSync(path.join(root, 'google-build-fixture-'));
  const write = (name, value) => {
    const target = path.join(fixture, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, value);
  };
  try {
    const originalPath = manifest.originalAsset.slice(1);
    const source = fs.readFileSync(path.join(root, path.basename(originalPath)));
    assert.equal(digest(source), manifest.originalSha1);
    write(originalPath, source);
    write('index.html', '<script src="' + manifest.originalAsset + '"></script>');
    write('wallet.html', '<script src="' + manifest.intermediateAssets[1].asset + '"></script>');
    write('loader.js', 'const bundle=' + JSON.stringify(path.basename(manifest.intermediateAssets[2].asset)) + ';');
    write('site.webmanifest', JSON.stringify({ bundle: path.basename(manifest.intermediateAssets[0].asset) }));
    write('image.bin', Buffer.from([0, 1, 2, 255]));
    const privateFiles = ['api/browse.mjs', 'lib/google-gateway.mjs', 'lib/google-config.mjs',
      'lib/google-gateway.test.mjs', 'loyalty-release/manifest.json', 'package.json', 'vercel.json', 'build-pwa-loyalty.cjs'];
    for (const name of privateFiles) write(name, name.endsWith('.json') ? '{"privateTestCanary":true}' : 'PRIVATE_TEST_CANARY');
    write('public/lib/stale-helper.mjs', 'PRIVATE_TEST_CANARY');
    process.chdir(fixture);
    buildCustomerAssets(manifest, [originalPath, 'index.html', 'wallet.html', 'loader.js', 'site.webmanifest', 'image.bin', ...privateFiles]);
    const finalPath = path.join(fixture, 'public', manifest.newAsset.slice(1));
    assert.equal(digest(fs.readFileSync(finalPath)), manifest.newSha1);
    assert.deepEqual(fs.readFileSync(finalPath), fs.readFileSync(path.join(root, path.basename(manifest.newAsset))));
    const retained = [{ asset: manifest.originalAsset, sha1: manifest.originalSha1 },
      ...manifest.intermediateAssets, ...manifest.retainedAssets];
    for (const old of retained) assert.equal(digest(fs.readFileSync(path.join(fixture, 'public', old.asset.slice(1)))), old.sha1);
    for (const name of ['index.html', 'wallet.html', 'loader.js', 'site.webmanifest']) {
      const output = fs.readFileSync(path.join(fixture, 'public', name), 'utf8');
      assert(output.includes(manifest.referenceUpdate.to), name);
      for (const old of retained) assert(!output.includes(path.basename(old.asset)), name);
    }
    for (const name of [...privateFiles, 'lib/stale-helper.mjs']) assert(!fs.existsSync(path.join(fixture, 'public', name)), name);
    assert.deepEqual(fs.readFileSync(path.join(fixture, 'public/image.bin')), Buffer.from([0, 1, 2, 255]));
  } finally {
    process.chdir(cwd);
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
