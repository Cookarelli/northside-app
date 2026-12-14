const assert = require("node:assert/strict");
const {test} = require("node:test");
const {addCustomerDomain} = require("./customer-domain.cjs");

const before = '["northside-guest-pwa-preview.vercel.app", e.VERCEL_URL].includes(host)';
const after = '["northside-guest-pwa-preview.vercel.app", "app.northsidecollectibles.com", e.VERCEL_URL].includes(host)';
test("only the exact app hostname is added to the production hosts", () => {
  const wrap = rule => 'const allowed = e.VERCEL_ENV === "production" && ' + rule +
    ' && req.headers.origin === "https://" + req.headers.host;';
  assert.equal(addCustomerDomain(wrap(before)), wrap(after));
});
test("missing, duplicated, unrecognized or previously patched inputs fail closed", () => {
  for (const input of ["", before+before, before.replace("e.VERCEL_URL","other"),after]) {
    assert.throws(() => addCustomerDomain(input), /Unexpected production host list/);
  }
});
