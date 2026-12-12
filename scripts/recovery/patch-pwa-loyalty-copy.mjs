import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const originalAsset = "/_expo/static/js/web/__common-0264123c96438ca479bc9c7c8e0c45ec.js";
export const originalSha1 = "2f5035b344f1c8da691dcdb0fd6edabae12dd1ff";

export const copyEdits = [
  {
    purpose: "Describe eligible food and exclude every beverage without claiming redemption is verified.",
    from: String.raw`children:"Each $1 of eligible retail and online spending earns 1 point toward your level. Points have no cash value. Lounge purchases don\u2019t earn points."`,
    to: "children:" + JSON.stringify("Each $1 of eligible retail merchandise and Sports Lounge food spending earns 1 point toward your reward level. Beverages do not earn points. Level points have no cash value."),
  },
  {
    purpose: "Show the approved rolling year and four spend levels, with GOAT invitation only.",
    from: String.raw`children:"Rolling six months from signup \xb7 Rookie 0 \xb7 Vet 2,500 \xb7 HOF 5,000 \xb7 GOAT 10,000+"`,
    to: "children:" + JSON.stringify("Rolling one year, starting from enrollment · Rookie under $1,000 · Vet $1,000–$4,999.99 · All-Pro $5,000–$9,999.99 · HOF $10,000+ · GOAT by invitation only"),
  },
  {
    purpose: "Distinguish the highest earned level from invitation-only GOAT membership.",
    from: String.raw`children:"You\u2019ve reached our highest level."`,
    to: "children:\"GOAT\"===s.level?" + JSON.stringify("GOAT membership is by invitation.") + ":" + JSON.stringify("You’ve reached the highest earned level. GOAT is by invitation only."),
  },
];

export const digest = (source, algorithm = "sha1") =>
  createHash(algorithm).update(source).digest("hex");

export function patchLoyaltyBundle(source) {
  assert.equal(digest(source), originalSha1, "Refuse to patch a different deployment asset.");
  let patched = source;
  for (const edit of copyEdits) {
    const first = patched.indexOf(edit.from);
    assert.notEqual(first, -1, "Expected copy missing: " + edit.purpose);
    assert.equal(patched.indexOf(edit.from, first + edit.from.length), -1,
      "Expected exactly one copy occurrence: " + edit.purpose);
    patched = patched.slice(0, first) + edit.to + patched.slice(first + edit.from.length);
  }
  new vm.Script(patched, { filename: "northside-loyalty-patched-common.js" });
  const newAsset = "/_expo/static/js/web/__common-" + digest(patched, "md5") + ".js";
  return {
    source: patched,
    manifest: {
      status: "Local patch only; not deployed.",
      sourceDeployment: "dpl_ALrgm5LrjwiJtrL4XDS7xdbopVDi",
      originalAsset,
      originalSha1,
      newAsset,
      newSha1: digest(patched),
      newMd5: digest(patched, "md5"),
      sizeBytes: Buffer.byteLength(patched),
      copyEdits: copyEdits.map(({ purpose, from, to }) => ({ purpose, from, to })),
      referenceUpdate: {
        from: path.posix.basename(originalAsset),
        to: path.posix.basename(newAsset),
        scope: "Replace every exact old filename reference in deployment HTML, text manifests, and JavaScript loaders. Inspect the full source tree; do not assume only wallet.html needs it.",
        retainOldAsset: true,
        rationale: "Keep the old URL available for already-open clients while new HTML loads the new content-hashed URL.",
      },
      serviceWorker: {
        changeRequired: false,
        evidence: "The live sw.js handles same-origin navigations network-first and caches only offline.html, offline.css, and northside-logo.svg. It does not intercept JavaScript assets.",
      },
      customerRefresh: "Reload or reopen the wallet after deployment to load the new HTML and bundle. An already-open client will retain its loaded code until navigation/reload.",
      runtimeChanges: "None. This patch changes customer copy and the terminal-tier caption only. It does not activate earning, redemption, invitations, coupons, or balances.",
    },
  };
}

export function rewriteAssetReferences(source, newAsset) {
  return source.replaceAll(path.posix.basename(originalAsset), path.posix.basename(newAsset));
}

async function main() {
  const [sourcePath, outputDirectory] = process.argv.slice(2);
  assert(sourcePath && outputDirectory,
    "Usage: node patch-pwa-loyalty-copy.mjs ORIGINAL_COMMON_JS OUTPUT_DIRECTORY");
  const original = await readFile(sourcePath, "utf8");
  const result = patchLoyaltyBundle(original);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, path.posix.basename(result.manifest.newAsset)), result.source);
  await writeFile(path.join(outputDirectory, "pwa-loyalty-copy-manifest.json"), JSON.stringify(result.manifest, null, 2) + "\n");
  process.stdout.write(JSON.stringify({
    newAsset: result.manifest.newAsset,
    sha1: result.manifest.newSha1,
    sizeBytes: result.manifest.sizeBytes,
    status: "Prepared locally; no deployment performed.",
  }, null, 2) + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
