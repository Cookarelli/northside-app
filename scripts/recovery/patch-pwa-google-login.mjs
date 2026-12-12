import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { patchLoginUx } from "./patch-pwa-login-ux.mjs";

const directory = path.dirname(fileURLToPath(import.meta.url));
export const component = await readFile(path.join(directory, "pwa-google-signin-component.js"), "utf8");
export const googleEdits = [
  {
    purpose: "After Google verifies, use the existing cleanup, session-change broadcast and owned-account read.",
    from: 'if("verify"===e&&(u(""),h(""),m(!1),P(),s=await U({action:"read"},r))',
    to: 'if(["verify","google"].includes(e)&&(u(""),h(""),m(!1),P(),s=await U({action:"read"},r))',
  },
  {
    purpose: "Keep email sign-in available when a Google verification fails.",
    from: ':["request","verify"].includes(e)&&"account_unavailable"!==s||(accountDataRef.current=void 0,n(void 0))',
    to: ':("google"===e||["request","verify"].includes(e)&&"account_unavailable"!==s)||(accountDataRef.current=void 0,n(void 0))',
  },
  {
    purpose: "Explain Google verification, challenge, and configuration failures without exposing account records.",
    from: 'A={delivery_unavailable:',
    to: 'A={google_unavailable:"Google sign-in is temporarily unavailable. Use an email code below.",google_identity_invalid:"We couldn’t verify Google sign-in. Try again or use an email code.",google_challenge_expired:"Google sign-in expired. Try Google again or use an email code.",google_email_verification_required:"Use an email code to verify this email address.",delivery_unavailable:',
  },
  {
    purpose: "Give Google verification its own timeout message.",
    from: ':"verify"===e?"Verification took longer than expected. Try the latest code again, or request a new one if it has expired."',
    to: ':"google"===e?"Google sign-in took longer than expected. Try again or use an email code.":"verify"===e?"Verification took longer than expected. Try the latest code again, or request a new one if it has expired."',
  },
  {
    purpose: "Load and render the official GIS button with a server nonce and retain email-code fallback.",
    from: 'function B({s:e})',
    to: component + '\nfunction B({s:e})',
  },
  {
    purpose: "Display Google sign-in on the guest form before the existing email option.",
    from: String.raw`"Use your Shopify customer email. We\u2019ll verify it here to link your orders, rewards and Northside Cash."}),e.sent?`,
    to: '"Use the email linked to your Northside customer account."}),!e.sent&&(0,m.jsx)(NorthsideGoogleSignIn,{account:e}),e.sent?',
  },
];
export const digest = (s, algorithm = "sha1") => createHash(algorithm).update(s).digest("hex");

export function patchGoogleLogin(source) {
  const otp = patchLoginUx(source);
  let result = otp.source;
  for (const edit of googleEdits) {
    assert.equal(result.split(edit.from).length - 1, 1, "Expected one exact Google UI anchor: " + edit.purpose);
    result = result.replace(edit.from, edit.to);
  }
  new vm.Script(result);
  const newAsset = "/_expo/static/js/web/__common-" + digest(result, "md5") + ".js";
  return { source: result, manifest: {
    status: "Prepared locally; not deployed. Requires the verified Google gateway/backend contract and configured web client.",
    originalAsset: otp.manifest.originalAsset, originalSha1: otp.manifest.originalSha1,
    newAsset, newSha1: digest(result), sizeBytes: Buffer.byteLength(result),
    edits: [...otp.manifest.edits, ...googleEdits],
    googleContract: {
      endpoint: "/api/mobile/v1/account", method: "POST", credentials: "same-origin",
      start: { action: "google_start", response: ["state=google_ready", "clientId", "nonce", "expiresAt"] },
      finish: { action: "google", fields: ["credential"], success: "Existing verified session cookie, then action=read; terms remain enforced." },
      sdk: "https://accounts.google.com/gsi/client", use_fedcm_for_button: true, auto_select: false, button_auto_select: false,
      requestedGoogleApiScopes: [],
    },
    requiredHeaders: {
      referrerPolicy: "strict-origin-when-cross-origin",
      cspAdditions: { "script-src": ["https://accounts.google.com/gsi/client"], "connect-src": ["https://accounts.google.com/gsi/"], "frame-src": ["https://accounts.google.com/gsi/"], "style-src": ["https://accounts.google.com/gsi/style"] },
      coopIfPopupFallbackIsOtherwiseBlocked: "same-origin-allow-popups",
    },
    docs: ["https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid", "https://developers.google.com/identity/gsi/web/reference/js-reference"],
    referenceUpdate: { from: path.posix.basename(otp.manifest.originalAsset), to: path.posix.basename(newAsset), retainOldAsset: true },
  } };
}

async function main() {
  const [sourcePath, outputDirectory] = process.argv.slice(2);
  assert(sourcePath && outputDirectory, "Usage: node patch-pwa-google-login.mjs SOURCE_0AE_COMMON OUTPUT_DIRECTORY");
  const result = patchGoogleLogin(await readFile(sourcePath, "utf8"));
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, path.posix.basename(result.manifest.newAsset)), result.source);
  await writeFile(path.join(outputDirectory, "pwa-google-login-manifest.json"), JSON.stringify(result.manifest, null, 2) + "\n");
  process.stdout.write(JSON.stringify({ newAsset: result.manifest.newAsset, sha1: result.manifest.newSha1, bytes: result.manifest.sizeBytes }, null, 2) + "\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
