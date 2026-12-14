// Presentation-only step after the existing Northside PWA install completes.
// Keep the release archive, gateway, sign-in build and all runtime JS unchanged.
const fs = require("node:fs");
const path = require("node:path");

function applyStyles(css) {
  const fs = require("node:fs");
  const sha = (file) => require("node:crypto").createHash("sha1").update(fs.readFileSync(file)).digest("hex");
  const entry = "public/index.html";
  const pinned = {
    [entry]: "94eef54028cbf27a87e80a1ca6dcf00e974230c9",
    "public/_expo/static/js/web/__common-1d447ab5900be6f755b8f004af4057e1.js": "1d447ab5900be6f755b8f004af4057e1cc8f05bc",
    "public/_expo/static/js/web/entry-27874a2fc0e43119aa3ca84ff4fbc175.js": "27874a2fc0e43119aa3ca84ff4fbc175fa2b34ea",
  };
  for (const [file, digest] of Object.entries(pinned)) {
    if (sha(file) !== digest) throw new Error("Unexpected Northside release asset " + file);
  }
  const html = fs.readFileSync(entry, "utf8");
  if (html.split("</head>").length !== 2 || !css.trim() || /<\/style|@import/i.test(css)) {
    throw new Error("Invalid storefront stylesheet or insertion point");
  }
  const style = '<style id="northside-storefront">\n' + css + "</style>";
  fs.writeFileSync(entry, html.replace("</head>", () => style + "</head>"));
  console.log("Verified Northside storefront HTML", sha(entry));
}

if (require.main === module) {
  applyStyles(fs.readFileSync(path.join(__dirname, "storefront-pwa.css"), "utf8"));
}
module.exports = { applyStyles };
