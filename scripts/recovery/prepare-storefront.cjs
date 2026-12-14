// Vercel's existing install command calls this as prepare.cjs. Run the pinned
// release installer first, then apply CSS only to the verified public HTML.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const installer = "prepare-release.cjs";
const hash = createHash("sha1").update(fs.readFileSync(installer)).digest("hex");
if (hash !== "02cd9a5d4d40036cb9275ed3bb81cc98ebb37ada") throw new Error("Unexpected installer");
execFileSync(process.execPath, [installer], { stdio: "inherit" });

// The archive generates public/index.html during its build, after installation.
// Append a separate style step at the end of the verified page generator.
const generator = "loyalty-release/opening-pwa.cjs";
const digest = createHash("sha1").update(fs.readFileSync(generator)).digest("hex");
if (digest !== "00c6943e83312fb2dd2ed35cf480c72ceb870fea") {
  throw new Error("Unexpected page generator " + digest);
}
fs.appendFileSync(generator, '\nrequire("../storefront-pwa.cjs").applyStyles(require("node:fs").readFileSync("storefront-pwa.css","utf8"));\n');
