import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const originalSha1 = "b9794234863bc78f4140b6583ba6a05e1f96ff1f";
export const originalAsset = "/_expo/static/js/web/__common-8797802c9c8c15ee514651c22eb95ca4.js";
export const edits = [
  {
    purpose: "Keep a current account-state reference for the stable lifecycle callbacks.",
    from: 'p=(0,t.useRef)(null),b=(0,t.useCallback)(async(e="read",t={})=>',
    to: 'p=(0,t.useRef)(null),accountDataRef=(0,t.useRef)(),b=(0,t.useCallback)(async(e="read",t={})=>',
  },
  {
    purpose: "Refresh the account-state reference each render without changing effect dependencies.",
    from: '}finally{clearTimeout(i),p.current===s&&(p.current=null,o(!1))}},[]);return(0,s.useFocusEffect)',
    to: '}finally{clearTimeout(i),p.current===s&&(p.current=null,o(!1))}},[]);accountDataRef.current=e;return(0,s.useFocusEffect)',
  },
  {
    purpose: "Preserve the guest code form and active authentication request across visibility changes; keep private account data hidden and refreshed.",
    from: 'r=()=>{document.hidden?(p.current?.abort(),n(void 0),o(!0)):b()}',
    to: 'r=()=>{if(document.hidden){if("guest"===accountDataRef.current?.state)return;p.current?.abort(),p.current=null,accountDataRef.current=void 0,n(void 0),o(!0)}else"guest"===accountDataRef.current?.state||p.current||b()}',
  },
  {
    purpose: "Do not expose private member data if verification completes while the document is hidden.",
    from: 'r.aborted||n(v.parse(s))}catch(t){',
    to: 'if(!r.aborted){const parsedAccount=v.parse(s),nextAccount=document.hidden&&"guest"!==parsedAccount.state?void 0:parsedAccount;accountDataRef.current=nextAccount,n(nextAccount)}}catch(t){',
  },
  {
    purpose: "Do not interrupt a guest sign-in form with the periodic account read.",
    from: 'const i=setInterval(()=>{document.hidden||p.current||b()},24e4);',
    to: 'const i=setInterval(()=>{document.hidden||p.current||"guest"===accountDataRef.current?.state||b()},24e4);',
  },
  {
    purpose: "Reset the synchronous account reference and detach the aborted request during page/session cleanup.",
    from: 'const e=()=>{p.current?.abort(),n(void 0),u(""),h(""),m(!1),l(""),o(!0)},t=()=>{e(),document.hidden||b()}',
    to: 'const e=()=>{p.current?.abort(),p.current=null,accountDataRef.current=void 0,n(void 0),u(""),h(""),m(!1),l(""),o(!0)},t=()=>{e(),document.hidden||b()}',
  },
  {
    purpose: "Clear the account reference synchronously at explicit logout.",
    from: '"logout"===e){n(void 0),u(""),h(""),m(!1)',
    to: '"logout"===e){accountDataRef.current=void 0,n(void 0),u(""),h(""),m(!1)',
  },
  {
    purpose: "Keep the synchronous reference aligned when an expired session becomes a guest.",
    from: '"session_expired"===s?(n({state:"guest"}),u(""),h(""),m(!1),P())',
    to: '"session_expired"===s?(accountDataRef.current={state:"guest"},n(accountDataRef.current),u(""),h(""),m(!1),P())',
  },
  {
    purpose: "Keep the synchronous reference aligned when a failed account read hides data.",
    from: ':["request","verify"].includes(e)&&"account_unavailable"!==s||n(void 0),"verify"===e',
    to: ':["request","verify"].includes(e)&&"account_unavailable"!==s||(accountDataRef.current=void 0,n(void 0)),"verify"===e',
  },
];

export const digest = (s, algorithm = "sha1") => createHash(algorithm).update(s).digest("hex");
export function patchLoginVisibility(source) {
  assert.equal(digest(source), originalSha1, "Unexpected source asset; refusing visibility patch.");
  let result = source;
  for (const edit of edits) {
    assert.equal(result.split(edit.from).length - 1, 1, "Expected one exact anchor: " + edit.purpose);
    result = result.replace(edit.from, edit.to);
  }
  new vm.Script(result);
  const newAsset = "/_expo/static/js/web/__common-" + digest(result, "md5") + ".js";
  return { source: result, manifest: {
    status: "Prepared locally; not deployed.",
    originalAsset, originalSha1, newAsset, newSha1: digest(result),
    sizeBytes: Buffer.byteLength(result), edits,
    preserves: ["Explicit logout", "Storage session-change reset", "Pagehide/pageshow reset", "Focus-effect cleanup", "Existing account API and backend origin", "Authentication and authorization checks"],
    referenceUpdate: { from: path.posix.basename(originalAsset), to: path.posix.basename(newAsset), retainOldAsset: true },
  } };
}

async function main() {
  const [sourcePath, outputDirectory] = process.argv.slice(2);
  assert(sourcePath && outputDirectory, "Usage: node patch-pwa-login-visibility.mjs SOURCE OUTPUT_DIRECTORY");
  const result = patchLoginVisibility(await readFile(sourcePath, "utf8"));
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, path.posix.basename(result.manifest.newAsset)), result.source);
  await writeFile(path.join(outputDirectory, "pwa-login-visibility-manifest.json"), JSON.stringify(result.manifest, null, 2) + "\n");
  process.stdout.write(JSON.stringify({ newAsset: result.manifest.newAsset, sha1: result.manifest.newSha1, bytes: result.manifest.sizeBytes }, null, 2) + "\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
