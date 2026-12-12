import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { edits, patchLoginVisibility } from "./patch-pwa-login-visibility.mjs";

const sourcePath = process.env.NORTHSIDE_LOYALTY_COMMON_JS || "/workspace/scratch/24fa0f395460/recovered/__common-8797802c9c8c15ee514651c22eb95ca4.js";
const source = await readFile(sourcePath, "utf8");
const result = patchLoginVisibility(source);

function harness(state, inFlight = false) {
  const model = { data: state, hidden: false, aborts: 0, reads: 0, busy: false };
  const document = { get hidden() { return model.hidden; } };
  const accountDataRef = { current: state };
  const p = { current: inFlight ? { abort() { model.aborts++; } } : null };
  const context = { document, accountDataRef, p,
    n(value) { model.data = value; }, o(value) { model.busy = value; }, b() { model.reads++; } };
  const actualHandler = edits[2].to.slice("r=".length);
  const visibility = vm.runInNewContext("(" + actualHandler + ")", context);
  return { model, accountDataRef, p, context, visibility };
}

test("guest visibility changes preserve the mounted form and do not abort or replace an active request", () => {
  for (const inFlight of [false, true]) {
    const guest = { state: "guest" }, h = harness(guest, inFlight);
    h.model.hidden = true; h.visibility();
    h.model.hidden = false; h.visibility();
    assert.equal(h.model.data, guest);
    assert.equal(h.model.aborts, 0);
    assert.equal(h.model.reads, 0);
    assert.equal(h.model.busy, false);
  }
});

test("private member data is hidden on background and refreshed on return without aborting a pending foreground read", () => {
  const h = harness({ state: "member", cash: { balanceCents: 1234 } }, true);
  h.model.hidden = true; h.visibility();
  assert.equal(h.model.data, undefined);
  assert.equal(h.model.aborts, 1);
  assert.equal(h.model.busy, true);
  assert.equal(h.p.current, null);
  assert.equal(h.accountDataRef.current, undefined, "Private data is removed from the ref before React renders");
  h.model.hidden = false; h.visibility();
  assert.equal(h.model.reads, 1);
  h.p.current = { abort() { h.model.aborts++; } };
  h.visibility();
  assert.equal(h.model.reads, 1);
  assert.equal(h.model.aborts, 1);
});

test("rapid foreground return starts a refresh before the aborted request settles and its old finally cannot clear a new controller", () => {
  const h = harness({ state: "member" }, true);
  const oldController = h.p.current;
  h.model.hidden = true; h.visibility();
  assert.equal(h.p.current, null, "Detach the aborted controller synchronously");
  h.model.hidden = false; h.visibility();
  assert.equal(h.model.reads, 1, "Refresh immediately without awaiting the aborted request's finally");
  const newController = { abort() {} };
  h.p.current = newController;
  assert(result.source.includes('p.current===s&&(p.current=null,o(!1))'));
  vm.runInNewContext('p.current===s&&(p.current=null,o(!1))', { ...h.context, s: oldController });
  assert.equal(h.p.current, newController);
  assert.equal(h.model.busy, true);
});

test("successful verification while hidden does not render private data", () => {
  const commit = edits[3].to.slice(0, -"}catch(t){".length);
  for (const hidden of [true, false]) {
    let observed;
    const accountDataRef = { current: { state: "guest" } };
    vm.runInNewContext(commit, { r: { aborted: false }, v: { parse: x => x }, s: { state: "member" }, document: { hidden }, accountDataRef, n: x => { observed = x; } });
    assert.equal(observed?.state, hidden ? undefined : "member");
    assert.equal(accountDataRef.current, observed);
  }
});

test("hidden verification then foreground before React render triggers a read", () => {
  const h = harness({ state: "guest" });
  h.model.hidden = true;
  const commit = edits[3].to.slice(0, -"}catch(t){".length);
  vm.runInNewContext(commit, { ...h.context, r: { aborted: false }, v: { parse: x => x }, s: { state: "member" } });
  assert.equal(h.accountDataRef.current, undefined);
  assert.equal(h.model.data, undefined);
  h.model.hidden = false; h.visibility();
  assert.equal(h.model.reads, 1);
});

test("visible verification then hidden before React render still removes private data", () => {
  const h = harness({ state: "guest" });
  const commit = edits[3].to.slice(0, -"}catch(t){".length);
  vm.runInNewContext(commit, { ...h.context, r: { aborted: false }, v: { parse: x => x }, s: { state: "member" } });
  assert.equal(h.accountDataRef.current.state, "member");
  h.model.hidden = true; h.visibility();
  assert.equal(h.model.data, undefined);
  assert.equal(h.accountDataRef.current, undefined);
});

test("page/session reset detaches the controller and clears form and ref synchronously", () => {
  const h = harness({ state: "member" }, true);
  const form = { email: "example", code: "example", sent: true, message: "example" };
  const resetSource = edits[5].to.slice("const e=".length).split(",t=()=>")[0];
  const reset = vm.runInNewContext("(" + resetSource + ")", { ...h.context,
    u: x => { form.email = x; }, h: x => { form.code = x; }, m: x => { form.sent = x; }, l: x => { form.message = x; } });
  reset();
  assert.equal(h.accountDataRef.current, undefined);
  assert.equal(h.model.data, undefined);
  assert.equal(h.p.current, null);
  assert.equal(h.model.aborts, 1);
  assert.deepEqual(form, { email: "", code: "", sent: false, message: "" });
});

test("only the focused state-sync edits changed and logout/storage/pagehide protections remain", () => {
  new vm.Script(result.source);
  let restored = result.source;
  for (const edit of [...edits].reverse()) restored = restored.replace(edit.to, edit.from);
  assert.equal(restored, source);
  for (const anchor of [
    '"logout"===e){accountDataRef.current=void 0,n(void 0),u(""),h(""),m(!1)',
    'const e=()=>{p.current?.abort(),p.current=null,accountDataRef.current=void 0,n(void 0),u(""),h(""),m(!1),l(""),o(!0)},t=()=>{e(),document.hidden||b()},s=e=>{e.key!==F&&e.key!==k||t()}',
    'window.addEventListener("pagehide",e),window.addEventListener("pageshow",t)',
    'window.removeEventListener("pagehide",e),window.removeEventListener("pageshow",t),document.removeEventListener("visibilitychange",r),e()',
  ]) assert(result.source.includes(anchor), "Security cleanup anchor changed");
  assert(result.source.includes('accountDataRef.current=e;return(0,s.useFocusEffect)'));
});
