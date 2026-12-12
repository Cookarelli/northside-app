import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { component, patchGoogleLogin } from "./patch-pwa-google-login.mjs";

const source = await readFile(process.env.NORTHSIDE_LOGIN_COMMON_JS || "/workspace/scratch/24fa0f395460/recovered/__common-0ae34003ca142f3c51e52179da315604.js", "utf8");
const patched = patchGoogleLogin(source);
const credential = "header".repeat(12) + "." + "payload".repeat(20) + "." + "signature".repeat(12);
const now = Date.parse("2026-12-12T12:00:00Z");
const goodConfig = () => ({ state: "google_ready", clientId: "123456-test.apps.googleusercontent.com", nonce: "n".repeat(43), expiresAt: new Date(now + 300000).toISOString() });

function environment({ config = goodConfig(), hasSdk = true } = {}) {
  let clock = now, timerIndex = 0;
  const timers = new Map(), requests = [], statuses = [], runs = [], scripts = [];
  const identity = { initialize(options) { identity.options = options; }, renderButton(target, options) { identity.target = target; identity.renderOptions = options; } };
  const window = hasSdk ? { google: { accounts: { id: identity } } } : {};
  const document = {
    getElementById(id) { return scripts.find(s => !s.removed && s.id === id) || null; },
    createElement(name) { const listeners = new Map(); return { name, listeners, addEventListener(type, fn) { listeners.set(type, fn); }, removeEventListener(type) { listeners.delete(type); }, remove() { this.removed = true; } }; },
    head: { appendChild(script) { scripts.push(script); } },
  };
  const DateMock = class extends Date { static now() { return clock; } };
  const context = { window, document, Date: DateMock, Promise, Error,
    setTimeout(fn, delay) { const id = ++timerIndex; timers.set(id, { fn, delay }); return id; }, clearTimeout(id) { timers.delete(id); },
    U: async (body, signal) => { requests.push({ body, signal }); if (config instanceof Error) throw config; return config; },
  };
  const helpers = vm.runInNewContext(component + "\n({northsideGoogleSdk,northsideGoogleConfiguration,northsideMountGoogleButton})", context);
  const container = { clientWidth: 280, clears: 0, replaceChildren() { this.clears++; } };
  const controller = new AbortController();
  const accountRef = { current: { busy: false, run: async (...args) => { runs.push(args); } } };
  let retries = 0;
  const args = { container, signal: controller.signal, accountRef, onStatus: value => statuses.push(value), retry: () => retries++ };
  return { helpers, args, identity, window, document, scripts, context, requests, statuses, runs, timers, controller, accountRef, container,
    get retries() { return retries; }, advance(ms) { clock += ms; } };
}

test("verified config initializes the official identity button with nonce and no automatic sign-in or extra API access", async () => {
  const h = environment();
  const cleanup = await h.helpers.northsideMountGoogleButton(h.args);
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].body.action, "google_start");
  assert.equal(Object.keys(h.requests[0].body).length, 1);
  assert.equal(h.identity.options.client_id, goodConfig().clientId);
  assert.equal(h.identity.options.nonce, goodConfig().nonce);
  assert.equal(h.identity.options.auto_select, false);
  assert.equal(h.identity.options.button_auto_select, false);
  assert.equal(h.identity.options.use_fedcm_for_button, true);
  assert.equal(h.identity.options.scope, undefined);
  assert.equal(h.identity.target, h.container);
  assert.equal(h.identity.renderOptions.text, "continue_with");
  assert.equal(h.statuses.at(-1).state, "ready");
  h.identity.options.callback({ credential });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(h.runs.length, 1);
  assert.equal(h.runs[0][0], "google");
  assert.deepEqual(Object.keys(h.runs[0][1]), ["credential"]);
  assert.equal(h.runs[0][1].credential, credential);
  h.identity.options.callback({ credential });
  assert.equal(h.runs.length, 1, "Duplicate callback must not submit twice");
  assert.equal(h.retries, 1);
  cleanup();
  assert.equal(h.timers.size, 0);
});

test("busy, expired, aborted and malformed callbacks cannot submit a credential", async () => {
  for (const condition of ["busy", "expired", "aborted", "malformed"]) {
    const h = environment();
    const cleanup = await h.helpers.northsideMountGoogleButton(h.args);
    if (condition === "busy") h.accountRef.current.busy = true;
    if (condition === "expired") h.advance(300001);
    if (condition === "aborted") h.controller.abort();
    h.identity.options.callback({ credential: condition === "malformed" ? "invalid" : credential });
    assert.equal(h.runs.length, 0, condition);
    cleanup();
  }
});

test("unconfigured or invalid server config never initializes a Google button", async () => {
  for (const config of [new Error("google_unavailable"), { ...goodConfig(), nonce: "short" }, { ...goodConfig(), expiresAt: "invalid" }]) {
    const h = environment({ config });
    await assert.rejects(h.helpers.northsideMountGoogleButton(h.args));
    assert.equal(h.identity.options, undefined);
    assert.equal(h.identity.target, undefined);
  }
});

test("configured-off state renders no Google text or button and initial checking has no Google placeholder", () => {
  for (const state of ["unavailable", "checking"]) {
    let stateIndex = 0;
    const jsx = (type, props) => ({ type, ...props });
    const render = vm.runInNewContext(component + "\nNorthsideGoogleSignIn", {
      t: { useRef: value => ({ current: value }), useState: () => [stateIndex++ === 0 ? { state, message: "" } : 0, () => {}], useCallback: value => value },
      s: { useFocusEffect() {} }, m: { jsx, jsxs: jsx }, i: { default: "view" }, r: { default: "text" }, c: { Button: "button" }, C: {},
    });
    const output = render({ account: { busy: false } });
    if (state === "unavailable") assert.equal(output, null);
    assert(!JSON.stringify(output).includes("Google"));
  }
});

test("SDK loader uses the official live script, caches successful loading and surfaces failures", async () => {
  const h = environment({ hasSdk: false });
  const loading = h.helpers.northsideGoogleSdk();
  assert.equal(h.scripts.length, 1);
  const script = h.scripts[0];
  assert.equal(script.src, "https://accounts.google.com/gsi/client");
  assert.equal(script.referrerPolicy, "strict-origin-when-cross-origin");
  h.window.google = { accounts: { id: h.identity } };
  script.listeners.get("load")();
  assert.equal(await loading, h.identity);
  assert.equal(await h.helpers.northsideGoogleSdk(), h.identity);
  assert.equal(h.scripts.length, 1);
  const failing = environment({ hasSdk: false });
  const failed = failing.helpers.northsideGoogleSdk();
  failing.scripts[0].listeners.get("error")();
  await assert.rejects(failed, /google_sdk_unavailable/);
  assert.equal(failing.scripts[0].removed, true);
});

function hookRun({ failure, readState = "terms" } = {}) {
  const startAnchor = 'b=(0,t.useCallback)(';
  const start = patched.source.indexOf(startAnchor) + startAnchor.length;
  const end = patched.source.indexOf(',[]);accountDataRef.current=e;', start);
  assert(start > 0 && end > start);
  const requestSource = patched.source.slice(start, end);
  const state = { data: { state: "guest" }, email: "test@example.invalid", code: "", sent: false, message: "", broadcasts: 0 };
  const calls = [];
  const accountDataRef = { current: state.data };
  const context = { AbortController, setTimeout, clearTimeout, Date,
    p: { current: null }, accountDataRef, q: () => false, document: { hidden: false },
    P() { state.broadcasts++; }, n: value => { state.data = value; }, o() {},
    u: value => { state.email = value; }, h: value => { state.code = value; }, m: value => { state.sent = value; }, l: value => { state.message = value; },
    v: { parse: value => value }, A: { account_unavailable: "review required", google_identity_invalid: "try email" }, E: "fallback",
    U: async body => { calls.push(body); if (body.action === "google" && failure) throw new Error(failure); return body.action === "read" ? { state: readState } : { state: "verified" }; },
  };
  return { run: vm.runInNewContext("(" + requestSource + ")", context), state, calls, accountDataRef };
}

test("Google success follows existing verified-session read and leaves terms enforcement intact", async () => {
  const h = hookRun();
  await h.run("google", { credential });
  assert.deepEqual(h.calls.map(x => x.action), ["google", "read"]);
  assert.equal(h.state.broadcasts, 1);
  assert.equal(h.state.email, "");
  assert.equal(h.state.data.state, "terms");
  assert.equal(h.accountDataRef.current, h.state.data);
});

test("Google failures preserve the guest email fallback instead of blanking the form", async () => {
  for (const failure of ["google_identity_invalid", "account_unavailable"]) {
    const h = hookRun({ failure });
    await h.run("google", { credential });
    assert.equal(h.state.data.state, "guest");
    assert.equal(h.state.email, "test@example.invalid");
    assert.equal(h.state.broadcasts, 0);
    assert.equal(h.calls.length, 1);
  }
});

test("complete bundle parses and all changes are declared in the manifest", () => {
  new vm.Script(patched.source);
  let restored = patched.source;
  for (const edit of [...patched.manifest.edits].reverse()) restored = restored.replace(edit.to, edit.from);
  assert.equal(restored, source);
  assert(!component.includes("accounts.oauth2"));
  assert(!component.includes(".prompt("));
});
