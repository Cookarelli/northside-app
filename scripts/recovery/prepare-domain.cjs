// Vercel invokes this installer as prepare.cjs. Keep the previous installer's
// exact contents as prepare-singles.cjs and append one customer-only step.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const installer = "prepare-singles.cjs";
const hash = createHash("sha1").update(fs.readFileSync(installer)).digest("hex");
if (hash !== "594aec804a8a50caa7ce696b0c4f8dea34461eab") throw Error("Unexpected catalog installer");
execFileSync(process.execPath, [installer], {stdio:"inherit"});
fs.appendFileSync("loyalty-release/opening-pwa.cjs", '\nrequire("../customer-domain.cjs").install();\n');
