// Run after the existing build has verified both the original customer gateway
// and the Singles patch. The staff API and host-only session cookies stay as-is.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");

const oldHosts = '["northside-guest-pwa-preview.vercel.app", e.VERCEL_URL].includes(host)';
const newHosts = '["northside-guest-pwa-preview.vercel.app", "app.northsidecollectibles.com", e.VERCEL_URL].includes(host)';
const digest = source => createHash("sha1").update(source).digest("hex");

function addCustomerDomain(source) {
  if (source.split(oldHosts).length !== 2 || source.includes("app.northsidecollectibles.com")) {
    throw Error("Unexpected production host list");
  }
  return source.replace(oldHosts, newHosts);
}

function install() {
  const file = "api/browse.mjs";
  const before = fs.readFileSync(file, "utf8");
  if (digest(before) !== "66d3a0ecdc7a72ff2bd1b7e0c311f74374296e7b") throw Error("Unexpected customer gateway");
  const after = addCustomerDomain(before);
  if (after.replace(newHosts, oldHosts) !== before) throw Error("Unexpected gateway changes");
  fs.writeFileSync(file, after);
  execFileSync(process.execPath, ["--check", file]);
  console.log("Verified customer app domain", digest(after));
}

module.exports = {addCustomerDomain, install};
