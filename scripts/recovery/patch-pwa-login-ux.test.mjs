import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { patchLoginUx, verifiedGoogleStartEdit } from "./patch-pwa-login-ux.mjs";

const sourcePath = process.env.NORTHSIDE_LOGIN_COMMON_JS || "/workspace/scratch/24fa0f395460/recovered/__common-0ae34003ca142f3c51e52179da315604.js";
const source = await readFile(sourcePath, "utf8");
const patched = patchLoginUx(source);

function guestForm(bundle, { code = "", sent = true, busy = false } = {}) {
  const start = bundle.indexOf("function B({s:e})");
  const end = bundle.indexOf("function T(", start);
  assert(start >= 0 && end > start);
  const jsx = (type, props) => ({ type, ...props });
  const calls = [], edits = [], navigations = [];
  const view = vm.runInNewContext("(" + bundle.slice(start, end) + ")", {
    c: { Card: "card", Button: "button" }, m: { jsx, jsxs: jsx, Fragment: "fragment" },
    r: { default: "text" }, o: { default: "input" }, f: { storefrontUi: {} }, C: {}, S: x => x,
    l: { z: { email: () => ({ safeParse: () => ({ success: true }) }) } },
    window: { location: { assign: x => navigations.push(x) } },
  });
  const tree = view({ s: { email: "test@example.invalid", code, sent, busy, message: "",
    run: (...args) => calls.push(args), setCode: x => edits.push(x), setSent() {}, setEmail() {} } });
  const elements = [];
  const walk = x => { if (!x || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(walk); elements.push(x); walk(x.children); };
  walk(tree);
  return { elements, calls, edits, navigations };
}

test("OTP field keeps leading zeros, supports formatted paste and caps normalized input at eight digits", () => {
  const h = guestForm(patched.source);
  const input = h.elements.find(x => x.type === "input");
  assert.equal(input.autoComplete, "one-time-code");
  assert.equal(input.inputMode, "numeric");
  assert.equal(input.autoCorrect, false);
  assert.equal(input.spellCheck, false);
  assert.equal(input.autoCapitalize, "none");
  input.onChangeText("00 12-34 56");
  input.onChangeText("001234567890");
  assert.deepEqual(h.edits, ["00123456", "00123456"]);
});

test("only an eight-digit code can be submitted by button or Enter, and busy remains blocking", () => {
  for (const code of ["123456", "1234567", "00123456", "123456789", "1234567890"]) {
    for (const busy of [false, true]) {
      const h = guestForm(patched.source, { code, busy });
      const input = h.elements.find(x => x.type === "input");
      const button = h.elements.find(x => x.type === "button" && x.label === "Verify code");
      assert.equal(button.disabled, busy || code.length !== 8);
      input.onSubmitEditing();
      assert.equal(h.calls.length, !busy && code.length === 8 ? 1 : 0);
      if (h.calls.length) {
        assert.equal(h.calls[0][0], "verify");
        assert.equal(h.calls[0][1].email, "test@example.invalid");
        assert.equal(h.calls[0][1].code, code);
      }
    }
  }
});

test("no Google button or endpoint is added without a separately supplied verified start path", () => {
  const h = guestForm(patched.source, { sent: false });
  assert(!h.elements.some(x => x.label === "Continue with Google"));
  assert.equal(patched.manifest.googleEnabled, false);
  assert.throws(() => verifiedGoogleStartEdit("https://example.invalid/start"));
  assert.throws(() => verifiedGoogleStartEdit("//example.invalid/start"));
});

test("optional redirect adapter preserves email flow and uses only the explicitly supplied same-origin path", () => {
  const verifiedTestPath = "/verified-test-only-google-start?returnTo=%2Fwallet";
  const googlePatch = patchLoginUx(source, { verifiedGoogleStartPath: verifiedTestPath });
  const h = guestForm(googlePatch.source, { sent: false });
  const button = h.elements.find(x => x.label === "Continue with Google");
  assert(button);
  assert(h.elements.some(x => x.label === "Email me a code"));
  button.onPress();
  assert.deepEqual(h.navigations, [verifiedTestPath]);
  assert(!guestForm(googlePatch.source, { sent: true }).elements.some(x => x.label === "Continue with Google"));
});

test("JavaScript parses and no changes occurred beyond the declared UI edits", () => {
  new vm.Script(patched.source);
  let restored = patched.source;
  for (const edit of [...patched.manifest.edits].reverse()) restored = restored.replace(edit.to, edit.from);
  assert.equal(restored, source);
  assert(patched.source.includes('fetch("/api/mobile/v1/account",{method:"POST"'));
  assert(patched.source.includes('credentials:"same-origin",cache:"no-store",redirect:"error"'));
  assert(patched.source.includes('"terms"===t.data?.state'));
});
