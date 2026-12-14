// Installed as prepare.cjs. Preserve the verified existing web release and
// add the catalog routing step after its checks, without modifying its assets.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const installer = "prepare-storefront.cjs";
const hash = createHash("sha1").update(fs.readFileSync(installer)).digest("hex");
if (hash !== "5e2f91f3a40a109a62d0441665abb1f5c59ad3dc") throw Error("Unexpected web installer");
execFileSync(process.execPath, [installer], {stdio: "inherit"});
fs.appendFileSync("loyalty-release/opening-pwa.cjs", '\nrequire("../patch-singles.cjs");\n');
