import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const sourceDeployment = "dpl_5yChh4WrLTb1291RgsPYhBqosYsi";
export const originalAsset = "/_expo/static/js/web/__common-6c57522bc421c8fcc28316f887382bdd.js";
export const originalSha1 = "2c3452b06ff11ebcf7cb2e82c176239357085434";
export const originalManifestSha1 = "3a8d9374bc8756b359ec88a9424e81829e417b9e";

const literal = text => "children:" + JSON.stringify(text);

export const edits = [
  {
    purpose: "Limit point earning to eligible Retail merchandise after discounts; exclude all Lounge food and beverages.",
    from: literal("Each $1 of eligible retail merchandise and Sports Lounge food spending earns 1 point toward your reward level. Beverages do not earn points. Level points have no cash value."),
    to: literal("Each $1 spent on eligible Retail merchandise after discounts earns 1 point toward your reward level. Sports Lounge food and beverages do not earn points. Level points have no cash value."),
  },
  {
    purpose: "Explain merchandise-only Northside Cash usage with the existing manual register and Shopify checkout flow.",
    from: literal("At the counter, confirm your profile and ask to use store credit. Online, select store credit at Shopify payment. Shopify may ask you to verify your account there."),
    to: literal("Use Northside Cash toward eligible Retail merchandise only. At the Retail register, confirm your profile and ask to use store credit. Online, select store credit at Shopify payment and verify your account if asked. Sports Lounge food and beverages are excluded."),
  },
  {
    purpose: "Repeat the Retail-only Cash policy at online checkout without changing payment or balance behavior.",
    from: literal("To use Northside Cash, verify the same account at Shopify payment and select store credit there. Your subtotal does not include credit."),
    to: literal("Northside Cash is for eligible Retail merchandise only. Sports Lounge food and beverages are excluded. At Shopify payment, verify the same account and select store credit. Your subtotal does not include credit."),
  },
];

export const digest = (source, algorithm = "sha1") =>
  createHash(algorithm).update(source).digest("hex");

export function patchRetailPolicy(source) {
  assert.equal(digest(source), originalSha1,
    "Unexpected customer bundle; refuse to replace a different production revision.");
  let result = source;
  for (const edit of edits) {
    assert.equal(result.split(edit.from).length - 1, 1,
      "Expected exactly one policy-copy anchor: " + edit.purpose);
    result = result.replace(edit.from, edit.to);
  }
  new vm.Script(result, { filename: "northside-retail-policy-common.js" });
  return {
    source: result,
    newAsset: "/_expo/static/js/web/__common-" + digest(result, "md5") + ".js",
    newSha1: digest(result),
    newMd5: digest(result, "md5"),
    sizeBytes: Buffer.byteLength(result),
  };
}

export function createCombinedManifest(previousManifestSource, patched) {
  assert.equal(digest(previousManifestSource), originalManifestSha1,
    "Unexpected reviewed build manifest; refuse to discard another change.");
  const previous = JSON.parse(previousManifestSource);
  assert.equal(previous.newAsset, originalAsset);
  assert.equal(previous.newSha1, originalSha1);
  assert.equal(previous.copyEdits.length, 24);
  assert.equal(previous.gateway.patchedSha1, "523359bc1c804fb95c910d6166d07f6dbbd8ddb2");

  return {
    ...previous,
    status: "Prepared and tested locally; Retail-only policy copy is not deployed.",
    policySourceDeployment: sourceDeployment,
    policySourceManifestSha1: originalManifestSha1,
    newAsset: patched.newAsset,
    newSha1: patched.newSha1,
    newMd5: patched.newMd5,
    sizeBytes: patched.sizeBytes,
    copyEdits: [...previous.copyEdits, ...edits],
    intermediateAssets: [...previous.intermediateAssets, {
      afterEdits: previous.copyEdits.length,
      asset: originalAsset,
      sha1: originalSha1,
    }],
    referenceUpdate: {
      ...previous.referenceUpdate,
      to: path.posix.basename(patched.newAsset),
      alsoFrom: [...new Set([
        ...(previous.referenceUpdate.alsoFrom || []),
        path.posix.basename(originalAsset),
      ])],
    },
    runtimeChanges: "Three customer-facing policy strings only. Eligible Retail merchandise earns one point per dollar after discounts. Sports Lounge food and beverages are excluded from earning and Northside Cash redemption. The prior Google challenge refresh, email sign-in, session handling, annual tiers, invitation-only GOAT, and checkout/account behavior are preserved byte-for-byte outside those strings. No earning, redemption, QR scanner, POS tile, balance adjustment, or financial reward is activated by this patch.",
    retailOnlyPolicy: {
      points: "One point per dollar of eligible Retail merchandise after discounts.",
      cash: "Eligible Retail merchandise only.",
      exclusions: ["Sports Lounge food", "Sports Lounge beverages"],
      registerInstructions: "Existing customer-profile lookup and native store credit; no new account QR or POS tile is claimed.",
      actualEnforcement: "Requires backend earning eligibility, checkout policy, and register configuration outside this copy patch.",
    },
  };
}

async function main() {
  const [sourcePath, previousManifestPath, outputDirectory] = process.argv.slice(2);
  assert(sourcePath && previousManifestPath && outputDirectory,
    "Usage: node patch-pwa-retail-only.mjs LIVE_COMMON_JS REVIEWED_MANIFEST_JSON OUTPUT_DIRECTORY");
  const [source, previousManifestSource] = await Promise.all([
    readFile(sourcePath, "utf8"), readFile(previousManifestPath, "utf8"),
  ]);
  const patched = patchRetailPolicy(source);
  const manifest = createCombinedManifest(previousManifestSource, patched);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, path.posix.basename(patched.newAsset)), patched.source);
  await writeFile(path.join(outputDirectory, "pwa-retail-only-combined-manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n");
  process.stdout.write(JSON.stringify({
    newAsset: patched.newAsset, sha1: patched.newSha1, sizeBytes: patched.sizeBytes,
    edits: edits.length, retainedLiveAsset: originalAsset,
    status: "Prepared locally; no deployment performed.",
  }, null, 2) + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
