import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const originalSha1 = "63e721e1b9d605609dabcf6b2aad16edf8517c51";
export const originalAsset = "/_expo/static/js/web/__common-0ae34003ca142f3c51e52179da315604.js";
export const otpEdits = [
  {
    purpose: "Explain the verified eight-digit code contract, expiry, and replacement rule.",
    from: '"Enter the one-time code sent to "+t+"."',
    to: '"Enter the 8-digit code sent to "+t+". It expires in 10 minutes. A new code replaces the previous one."',
  },
  {
    purpose: "Keep OTP entry as text with numeric keyboard, support formatted paste and leading zeros, and submit exactly eight digits.",
    from: String.raw`accessibilityLabel:"Email code",autoComplete:"one-time-code",keyboardType:"number-pad",style:C.input,value:e.code,maxLength:10,onChangeText:t=>e.setCode(t.replace(/\D/g,"")),onSubmitEditing:()=>{e.code.length>=6&&!e.busy&&n()}`,
    to: String.raw`accessibilityLabel:"8-digit email code",accessibilityHint:"Enter the latest 8-digit code from your email.",autoComplete:"one-time-code",autoCapitalize:"none",autoCorrect:!1,spellCheck:!1,inputMode:"numeric",keyboardType:"number-pad",enterKeyHint:"done",style:C.input,value:e.code,maxLength:32,onChangeText:t=>e.setCode(t.replace(/\D/g,"").slice(0,8)),onSubmitEditing:()=>{e.code.length===8&&!e.busy&&n()}`,
  },
  {
    purpose: "Prevent six-, seven-, nine-, or ten-digit verification submissions.",
    from: 'label:"Verify code",disabled:e.busy||e.code.length<6',
    to: 'label:"Verify code",disabled:e.busy||e.code.length!==8',
  },
  {
    purpose: "Tell customers that only the newest eight-digit code can be verified.",
    from: 'invalid_code:"That code is incorrect or expired. Try again or request a new code."',
    to: 'invalid_code:"That 8-digit code is incorrect or expired. Use the latest code, or request a new one."',
  },
  {
    purpose: "Expose a useful delivery or sign-in availability error without revealing account existence.",
    from: 'A={invalid_code:',
    to: 'A={delivery_unavailable:"We couldn’t send a code right now. Please try again shortly.",customer_auth_unavailable:"Sign-in is temporarily unavailable. Please try again shortly.",invalid_code:',
  },
  {
    purpose: "Describe request and verification timeouts accurately while preserving existing auth state handling.",
    from: 'l("logout"===e?"Account hidden. Reconnect to finish signing out.":"rate_limited"===s?',
    to: 'l("logout"===e?"Account hidden. Reconnect to finish signing out.":r.aborted&&"timeout"===r.reason?"request"===e?"Sending the email took longer than expected. Check your inbox before requesting another code.":"verify"===e?"Verification took longer than expected. Try the latest code again, or request a new one if it has expired.":"Refreshing your account took longer than expected. Please try again.":"rate_limited"===s?',
  },
];

export const digest = (s, algorithm = "sha1") => createHash(algorithm).update(s).digest("hex");

// This produces no live button unless the caller supplies a separately verified
// same-origin start URL. It is a redirect-flow adapter, not a Google identity
// verifier; if the backend adopts another flow, replace this adapter accordingly.
export function verifiedGoogleStartEdit(startPath) {
  assert(typeof startPath === "string" && startPath.startsWith("/") && !startPath.startsWith("//"), "A verified same-origin Google start path is required.");
  const url = new URL(startPath, "https://northside.invalid");
  assert.equal(url.origin, "https://northside.invalid", "Google start must use the application's own origin.");
  assert(!url.hash && !/\s|[\\\u0000-\u001f]/.test(startPath), "Invalid Google start path.");
  const from = String.raw`"Use your Shopify customer email. We\u2019ll verify it here to link your orders, rewards and Northside Cash."}),e.sent?`;
  return {
    purpose: "Show the verified Google redirect option while keeping email-code sign-in available.",
    from,
    to: from.slice(0, -"e.sent?".length) + '!e.sent&&(0,m.jsx)(c.Button,{appearance:"storefront",label:"Continue with Google",disabled:e.busy,onPress:()=>{window.location.assign(' + JSON.stringify(startPath) + ')}}),e.sent?',
  };
}

export function patchLoginUx(source, { verifiedGoogleStartPath } = {}) {
  assert.equal(digest(source), originalSha1, "Unexpected source asset; refusing login UX patch.");
  const edits = [...otpEdits];
  if (verifiedGoogleStartPath !== undefined) edits.push(verifiedGoogleStartEdit(verifiedGoogleStartPath));
  let result = source;
  for (const edit of edits) {
    assert.equal(result.split(edit.from).length - 1, 1, "Expected one exact anchor: " + edit.purpose);
    result = result.replace(edit.from, edit.to);
  }
  new vm.Script(result);
  const newAsset = "/_expo/static/js/web/__common-" + digest(result, "md5") + ".js";
  return { source: result, manifest: {
    status: "Prepared locally; not deployed.", originalAsset, originalSha1,
    newAsset, newSha1: digest(result), sizeBytes: Buffer.byteLength(result), edits,
    googleEnabled: verifiedGoogleStartPath !== undefined,
    googleStartPath: verifiedGoogleStartPath ?? null,
    verifiedOtpContract: { digits: 8, expiresAfterMinutes: 10, requestLimitPerTenMinutes: 3, verifyLimitPerTenMinutes: 8, newRequestReplacesPreviousCode: true },
    persistence: "Email/challenge is held in memory and survives visibility switches. Reload, pagehide/pageshow, logout, and session-change reset remain unchanged; no OTP or token is stored in browser storage.",
    runtimeChanges: "Frontend input validation, code instructions, and error copy only. Existing account endpoints, cookie handling, terms, callbacks, and verification state changes are preserved.",
    referenceUpdate: { from: path.posix.basename(originalAsset), to: path.posix.basename(newAsset), retainOldAsset: true },
  } };
}

async function main() {
  const [sourcePath, outputDirectory, verifiedGoogleStartPath] = process.argv.slice(2);
  assert(sourcePath && outputDirectory, "Usage: node patch-pwa-login-ux.mjs SOURCE OUTPUT_DIRECTORY [VERIFIED_GOOGLE_START_PATH]");
  const result = patchLoginUx(await readFile(sourcePath, "utf8"), { verifiedGoogleStartPath });
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, path.posix.basename(result.manifest.newAsset)), result.source);
  await writeFile(path.join(outputDirectory, "pwa-login-ux-manifest.json"), JSON.stringify(result.manifest, null, 2) + "\n");
  process.stdout.write(JSON.stringify({ newAsset: result.manifest.newAsset, sha1: result.manifest.newSha1, bytes: result.manifest.sizeBytes, googleEnabled: result.manifest.googleEnabled }, null, 2) + "\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
