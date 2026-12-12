import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { copyEdits, originalSha1, digest, patchLoyaltyBundle, rewriteAssetReferences } from "./patch-pwa-loyalty-copy.mjs";

const sourcePath = process.env.NORTHSIDE_ORIGINAL_COMMON_JS || "/tmp/northside-common-live.js";
const original = await readFile(sourcePath, "utf8");
const patched = patchLoyaltyBundle(original);

test("pins the recovered deployment and refuses any different source bytes", () => {
  assert.equal(digest(original), originalSha1);
  assert.throws(() => patchLoyaltyBundle(original + "\n"), /different deployment asset/);
});

test("patched JavaScript parses and the complete change is confined to approved copy", () => {
  assert.doesNotThrow(() => new vm.Script(patched.source));
  let restored = patched.source;
  for (const edit of [...copyEdits].reverse()) {
    assert.equal(restored.split(edit.to).length - 1, 1);
    restored = restored.replace(edit.to, edit.from);
  }
  assert.equal(restored, original, "Unexpected change outside the approved copy edits");
  assert(!patched.source.includes("Rolling six months from signup"));
  assert(!patched.source.includes(String.raw`Lounge purchases don\u2019t earn points.`));
});

test("actual terminal-tier expression separates GOAT invitations from HOF earned status", () => {
  const expression = copyEdits[2].to.slice("children:".length);
  const actual = vm.runInNewContext("(s) => (" + expression + ")");
  assert.equal(actual({ level: "GOAT" }), "GOAT membership is by invitation.");
  assert.equal(actual({ level: "HOF" }), "You’ve reached the highest earned level. GOAT is by invitation only.");
  assert(patched.source.includes("children:" + expression));
});

test("new asset name is content-derived and all exact references are rewritten", () => {
  assert(patched.manifest.newAsset.endsWith(digest(patched.source, "md5") + ".js"));
  const filename = patched.manifest.originalAsset.split("/").at(-1);
  const html = '<script src="' + patched.manifest.originalAsset + '"></script>' +
    '<link href="' + filename + '" /><script src="/unrelated.js"></script>';
  const rewritten = rewriteAssetReferences(html, patched.manifest.newAsset);
  assert(!rewritten.includes(filename));
  assert.equal(rewritten.split(patched.manifest.newAsset.split("/").at(-1)).length - 1, 2);
  assert(rewritten.includes('<script src="/unrelated.js"></script>'));
});
