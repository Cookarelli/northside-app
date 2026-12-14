// Executed after the standard release builder checks and tests the gateway.
const fs = require("node:fs");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const digest = source => crypto.createHash("sha1").update(source).digest("hex");
const file = "api/browse.mjs";
const before = fs.readFileSync(file, "utf8");
if (digest(before) !== "523359bc1c804fb95c910d6166d07f6dbbd8ddb2") throw Error("Unexpected gateway revision");
const catalog = 'if (usesPOSCatalog() && resource === "catalog") return res.json(await catalog(params, signal));';
const detail = 'if (usesPOSCatalog() && resource === "product") return res.json(await productDetail(params, signal));';
if ([catalog, detail].some(line => before.split(line).length !== 2)) throw Error("Missing catalog route");
const source = 'import * as nsSingles from "../lib/singles-catalog.mjs";\n' +
  before.replace(catalog, catalog.replace("await catalog(params, signal)",
    'await (params.feed === nsSingles.singlesFeed ? nsSingles.readSingles(params, signal) : catalog(params, signal))'))
    .replace(detail, detail.replace("await productDetail(params, signal)",
      "await nsSingles.productWithSinglesFallback(params, signal, productDetail)"));
if (digest(source) !== "66d3a0ecdc7a72ff2bd1b7e0c311f74374296e7b") throw Error("Unexpected catalog patch");
fs.writeFileSync(file, source);
execFileSync(process.execPath, ["--check", file]);
execFileSync(process.execPath, ["--check", "lib/singles-catalog.mjs"]);
console.log("Verified Singles catalog gateway", digest(source));
