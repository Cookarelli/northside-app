import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createRequire } from "node:module";
import { createCombinedManifest, digest, edits, originalAsset, originalSha1,
  patchRetailPolicy } from "./patch-pwa-retail-only.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = process.env.NORTHSIDE_RETAIL_SOURCE_JS || path.join(root, path.basename(originalAsset));
const baseSourcePath = process.env.NORTHSIDE_RETAIL_BASE_SOURCE_JS ||
  path.join(root, "__common-0264123c96438ca479bc9c7c8e0c45ec.js");
const source = await readFile(sourcePath, "utf8");
const previousManifestSource = await readFile(path.join(root, "pwa-google-combined-manifest.json"), "utf8");
const previous = JSON.parse(previousManifestSource);
const result = patchRetailPolicy(source);
const manifest = createCombinedManifest(previousManifestSource, result);

test("the patch refuses a different or already-patched live asset", () => {
  assert.throws(() => patchRetailPolicy(source + "\n"), /Unexpected customer bundle/);
  assert.throws(() => patchRetailPolicy(result.source), /Unexpected customer bundle/);
  assert.throws(() => createCombinedManifest(previousManifestSource + "\n", result), /Unexpected reviewed build manifest/);
});

test("wallet and checkout disclose merchandise-only earning and Cash redemption", () => {
  assert.match(result.source, /Each \$1 spent on eligible Retail merchandise after discounts earns 1 point/);
  assert.match(result.source, /Sports Lounge food and beverages do not earn points/);
  assert.match(result.source, /Use Northside Cash toward eligible Retail merchandise only/);
  assert.match(result.source, /At the Retail register, confirm your profile and ask to use store credit/);
  assert.match(result.source, /Northside Cash is for eligible Retail merchandise only/);
  assert(!result.source.includes("retail merchandise and Sports Lounge food spending earns"));
  assert.equal(result.source.split("Sports Lounge food and beverages are excluded.").length - 1, 2);
});

test("all behavior including Google refresh and annual tiers is byte-for-byte unchanged outside the three text strings", () => {
  let restored = result.source;
  for (const edit of [...edits].reverse()) restored = restored.replace(edit.to, edit.from);
  assert.equal(restored, source);
  assert.equal(digest(restored), originalSha1);
  for (const anchor of [
    "Rolling one year, starting from enrollment",
    "All-Pro $5,000–$9,999.99",
    "HOF $10,000+",
    "GOAT by invitation only",
    'function NorthsideGoogleSignIn({ account })',
    'use_fedcm_for_button: true',
    'accountDataRef.current=e;return(0,s.useFocusEffect)',
  ]) assert(result.source.includes(anchor), anchor);
  assert.equal(result.source.includes('action:"counter"'), source.includes('action:"counter"'));
  assert.equal(result.source.includes('run("counter"'), source.includes('run("counter"'));
});

test("the new build manifest extends the exact reviewed chain and retains the current live client", () => {
  assert.deepEqual(manifest.copyEdits.slice(0, 24), previous.copyEdits);
  assert.deepEqual(manifest.copyEdits.slice(24), edits);
  assert.equal(manifest.copyEdits.length, 27);
  assert.deepEqual(manifest.retainedAssets, previous.retainedAssets);
  assert.deepEqual(manifest.gateway, previous.gateway);
  assert.deepEqual(manifest.googleChallengeRecovery, previous.googleChallengeRecovery);
  assert.deepEqual(manifest.intermediateAssets.at(-1), { afterEdits: 24, asset: originalAsset, sha1: originalSha1 });
  assert(manifest.referenceUpdate.alsoFrom.includes(path.posix.basename(originalAsset)));
  assert.equal(manifest.newSha1, digest(result.source));
  assert.equal(manifest.newMd5, digest(result.source, "md5"));
});

test("the existing deployment builder reconstructs all retained assets, rewrites current and older loaders, and excludes private helpers", async () => {
  const { buildCustomerAssets } = createRequire(import.meta.url)("./build-pwa-loyalty.cjs");
  const fixture = await mkdtemp(path.join(tmpdir(), "northside-retail-copy-"));
  const cwd = process.cwd();
  const write = async (name, data) => {
    await mkdir(path.dirname(path.join(fixture, name)), { recursive: true });
    await writeFile(path.join(fixture, name), data);
  };
  try {
    const baseSource = await readFile(baseSourcePath);
    assert.equal(digest(baseSource), previous.originalSha1);
    const base = manifest.originalAsset.slice(1);
    await write(base, baseSource);
    await write("index.html", '<script src="' + originalAsset + '"></script>');
    await write("wallet.html", '<script src="' + previous.intermediateAssets[1].asset + '"></script>');
    await write("loader.js", 'const bundle=' + JSON.stringify(path.posix.basename(previous.retainedAssets.at(-1).asset)) + ';');
    await write("site.webmanifest", JSON.stringify({ bundle: path.posix.basename(previous.originalAsset) }));
    await write("image.bin", Buffer.from([0, 1, 2, 255]));
    const privateFiles = ["api/browse.mjs", "lib/google-gateway.mjs", "loyalty-release/manifest.json", "package.json", "vercel.json"];
    for (const name of privateFiles) await write(name, name.endsWith(".json") ? '{"privateTestCanary":true}' : "PRIVATE_TEST_CANARY");
    await write("public/lib/stale-helper.mjs", "PRIVATE_TEST_CANARY");
    process.chdir(fixture);
    buildCustomerAssets(manifest, [base, "index.html", "wallet.html", "loader.js", "site.webmanifest", "image.bin", ...privateFiles]);
    assert.equal(await readFile(path.join(fixture, "public", result.newAsset.slice(1)), "utf8"), result.source);
    const retained = [{ asset: manifest.originalAsset, sha1: manifest.originalSha1 },
      ...manifest.intermediateAssets, ...manifest.retainedAssets];
    for (const asset of retained) assert.equal(digest(await readFile(path.join(fixture, "public", asset.asset.slice(1)))), asset.sha1);
    for (const name of ["index.html", "wallet.html", "loader.js", "site.webmanifest"]) {
      const output = await readFile(path.join(fixture, "public", name), "utf8");
      assert(output.includes(manifest.referenceUpdate.to), name);
      for (const old of retained) assert(!output.includes(path.posix.basename(old.asset)), name);
    }
    for (const name of [...privateFiles, "lib/stale-helper.mjs"]) {
      await assert.rejects(access(path.join(fixture, "public", name)), { code: "ENOENT" });
    }
    assert.deepEqual(await readFile(path.join(fixture, "public/image.bin")), Buffer.from([0, 1, 2, 255]));
  } finally {
    process.chdir(cwd);
    await rm(fixture, { recursive: true, force: true });
  }
});
