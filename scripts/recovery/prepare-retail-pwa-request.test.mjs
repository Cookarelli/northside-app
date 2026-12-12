import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { prepareRequest, release } from "./prepare-retail-pwa-request.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const template = JSON.parse(await readFile(path.join(root, "docs/launch/google-live-frontend-request.json"), "utf8"));
const snapshot = JSON.parse(await readFile(path.join(root, "docs/launch/retail-pwa-source-files-dec12.json"), "utf8"));
const manifestSource = await readFile(path.join(root, "scripts/recovery/pwa-retail-only-combined-manifest.json"), "utf8");

test("release request changes only the manifest and preserves all 89 other verified live source files", () => {
  const unchanged = structuredClone(template);
  const request = prepareRequest(template, snapshot, manifestSource);
  assert.deepEqual(template, unchanged, "Generator does not mutate the source template");
  assert.equal(request.requestBody.files.length, 90);
  assert.deepEqual(request.requestBody.projectSettings, template.requestBody.projectSettings);
  const live = new Map(snapshot.files.filter(file => file.path.startsWith("src/")).map(file => [file.path.slice(4), file.uid]));
  const changed = request.requestBody.files.filter(file => file.data !== undefined);
  assert.deepEqual(changed, [{ file: release.manifestPath, data: manifestSource }]);
  for (const file of request.requestBody.files.filter(file => file.data === undefined)) {
    assert.equal(file.sha, live.get(file.file), file.file);
  }
  assert.equal(request.teamId, release.teamId);
  assert.equal(request.requestBody.project, release.projectId);
  assert.equal(request.requestBody.target, "production");
  assert.equal(request.forceNew, "1");
});

test("generator rejects partial source lists, project drift, unrelated source drift, and unreviewed manifest edits", () => {
  const partial = structuredClone(snapshot); partial.context.truncated = true;
  assert.throws(() => prepareRequest(template, partial, manifestSource), /partial source listing/);
  const wrongProject = structuredClone(snapshot); wrongProject.projectId = "another-project";
  assert.throws(() => prepareRequest(template, wrongProject, manifestSource), /Unexpected live project/);
  const drift = structuredClone(template);
  drift.requestBody.files.find(file => file.file === "apps/customer/sw.js").sha = "0".repeat(40);
  assert.throws(() => prepareRequest(drift, snapshot, manifestSource), /Unrelated source drift/);
  assert.throws(() => prepareRequest(template, snapshot, manifestSource + "\n"), /Unexpected reviewed Retail-only manifest/);
});

test("checked-in deployment request is exactly reproducible from reviewed inputs", async () => {
  const actual = await readFile(path.join(root, "docs/launch/retail-only-live-frontend-request.json"), "utf8");
  assert.equal(actual, JSON.stringify(prepareRequest(template, snapshot, manifestSource), null, 2) + "\n");
});
