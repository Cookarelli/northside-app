import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sha1 = value => createHash("sha1").update(value).digest("hex");
export const release = {
  teamId: "team_QcKwT24v1ZlEYzSdLCC6ocGz",
  projectId: "prj_ScfAEVU2yvHdbJHuBANsgCTO4RRg",
  name: "northside-guest-pwa-preview",
  deploymentId: "dpl_5yChh4WrLTb1291RgsPYhBqosYsi",
  manifestPath: "apps/customer/loyalty-release/manifest.json",
  liveManifestSha1: "3a8d9374bc8756b359ec88a9424e81829e417b9e",
  newManifestSha1: "12cb3cb716bb1689062744a18d24783eb6a988c2",
  newBundleSha1: "a0cd38b507803da4a9142da53540b4a4cca7fff6",
  newBundle: "/_expo/static/js/web/__common-c362db5e391979e74085cb3f7c94fb6f.js",
};

export function prepareRequest(template, snapshot, manifestSource) {
  assert.equal(snapshot.deploymentId, release.deploymentId, "Unexpected live deployment");
  assert.equal(snapshot.projectId, release.projectId, "Unexpected live project");
  assert.equal(snapshot.teamId, release.teamId, "Unexpected live team");
  assert.equal(snapshot.context.truncated, false, "Do not prepare from a partial source listing");
  assert.equal(snapshot.context.returnedFiles, snapshot.context.totalFiles);
  assert.equal(snapshot.context.omittedFiles || 0, 0);
  assert.equal((snapshot.context.incompleteDirectories || []).length, 0);
  assert.equal(snapshot.files.length, snapshot.context.returnedFiles);

  const sourceFiles = snapshot.files.filter(file => file.path.startsWith("src/"));
  const source = new Map(sourceFiles.map(file => [file.path.slice(4), file.uid]));
  assert.equal(sourceFiles.length, 90, "Unexpected current source count");
  assert.equal(source.size, sourceFiles.length, "Duplicate source paths");
  for (const [name, digest] of source) {
    assert(name.startsWith("apps/customer/") && !name.includes("\\") && !name.split("/").includes(".."), "Unexpected source path");
    assert.match(digest, /^[a-f0-9]{40}$/, "Unexpected Vercel source SHA");
  }
  assert.equal(source.get(release.manifestPath), release.liveManifestSha1);
  assert.equal(source.get("apps/customer/loyalty-build.cjs"), "e333220df6f3407b4a062fc54eb5e653d4bf642a");
  assert.equal(source.get("apps/customer/api/browse.mjs"), "7ff7c4f265f1e624842d2fc716749817bf5de2ba");

  assert.equal(template.teamId, release.teamId);
  const body = template.requestBody;
  assert.equal(body.project, release.projectId);
  assert.equal(body.name, release.name);
  assert.equal(body.target, "production");
  assert.deepEqual(body.projectSettings, {
    rootDirectory: "apps/customer", framework: null,
    buildCommand: "node loyalty-build.cjs", installCommand: "",
    outputDirectory: "public", nodeVersion: "24.x",
  });
  assert.equal(body.files.length, source.size);
  assert.equal(new Set(body.files.map(file => file.file)).size, source.size);
  for (const file of body.files) {
    assert(source.has(file.file), "Template path missing from verified live deployment: " + file.file);
    assert.deepEqual(Object.keys(file).sort(), ["file", "sha"]);
    if (file.file !== release.manifestPath) {
      assert.equal(file.sha, source.get(file.file), "Unrelated source drift: " + file.file);
    }
  }

  assert.equal(sha1(manifestSource), release.newManifestSha1, "Unexpected reviewed Retail-only manifest");
  const manifest = JSON.parse(manifestSource);
  assert.equal(manifest.policySourceDeployment, release.deploymentId);
  assert.equal(manifest.policySourceManifestSha1, release.liveManifestSha1);
  assert.equal(manifest.newSha1, release.newBundleSha1);
  assert.equal(manifest.newAsset, release.newBundle);
  assert.equal(manifest.copyEdits.length, 27);
  assert.equal(manifest.gateway.originalSha1, source.get("apps/customer/api/browse.mjs"));
  assert.equal(manifest.gateway.patchedSha1, "523359bc1c804fb95c910d6166d07f6dbbd8ddb2");

  const request = structuredClone(template);
  request.forceNew = "1";
  request.requestBody.files = body.files.map(file => file.file === release.manifestPath
    ? { file: file.file, data: manifestSource }
    : { file: file.file, sha: source.get(file.file) });
  return request;
}

async function main() {
  const output = process.argv[2] || path.join(root, "docs/launch/retail-only-live-frontend-request.json");
  const [templateSource, snapshotSource, manifestSource] = await Promise.all([
    readFile(path.join(root, "docs/launch/google-live-frontend-request.json"), "utf8"),
    readFile(path.join(root, "docs/launch/retail-pwa-source-files-dec12.json"), "utf8"),
    readFile(path.join(root, "scripts/recovery/pwa-retail-only-combined-manifest.json"), "utf8"),
  ]);
  const request = prepareRequest(JSON.parse(templateSource), JSON.parse(snapshotSource), manifestSource);
  const requestSource = JSON.stringify(request, null, 2) + "\n";
  await writeFile(output, requestSource);
  process.stdout.write(JSON.stringify({
    output, sourceDeployment: release.deploymentId,
    sourceFiles: request.requestBody.files.length,
    untouchedSourceFiles: request.requestBody.files.length - 1,
    changedFile: release.manifestPath,
    requestSha1: sha1(requestSource), manifestSha1: release.newManifestSha1,
    expectedBundleSha1: release.newBundleSha1,
    status: "Prepared and verified locally; no deployment performed.",
  }, null, 2) + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
