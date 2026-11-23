import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Use the parser pinned by the customer app's other catalog/data import paths.
const require = createRequire(
  new URL("../../apps/customer/package.json", import.meta.url),
);
const { parse } = require("csv-parse/sync");

export const disneyImportIdentity = Object.freeze({
  title: "2025 Topps Chrome Disney Value Box",
  productId: "gid://shopify/Product/15993258180977",
  variantId: "gid://shopify/ProductVariant/64522017407345",
  handle: "2025-topps-chrome-disney-value-box-regular",
  sku: "410816P",
  barcode: "887521146345",
});

const legacyTypes = new Set([
  "Star Wars, UFC, Other..",
  "Star Wars\\, UFC\\, Other..",
  "Star Wars, UFC, Other",
  "Star Wars\\, UFC\\, Other",
]);
const legacyTags = new Set(["Other..", "Star Wars", "UFC", ...legacyTypes]);
const productType = "Disney";
const merchandisingTags = ["ns:group:entertainment", "Disney"];

/**
 * @typedef {{
 *   id: string;
 *   sku: string;
 *   barcodes: { nodes: Array<{ value: string }> };
 *   product: { id: string; handle: string; productType: string; tags: string[] };
 * }} ShopifyVariantReadback
 */

/** @param {ShopifyVariantReadback} variant */
export function prepareDisneyMerchandisingUpdate(variant) {
  const identity = disneyImportIdentity;
  if (
    variant?.id !== identity.variantId ||
    variant.sku !== identity.sku ||
    !Array.isArray(variant.barcodes?.nodes) ||
    !variant.barcodes.nodes.some(
      (barcode) => barcode?.value === identity.barcode,
    ) ||
    variant.product?.id !== identity.productId ||
    variant.product.handle !== identity.handle
  ) {
    throw new Error(
      "The Shopify readback does not identify the protected Disney variant.",
    );
  }

  const product = variant.product;
  if (
    typeof product.productType !== "string" ||
    !Array.isArray(product.tags) ||
    product.tags.some((tag) => typeof tag !== "string")
  ) {
    throw new Error(
      "The Shopify readback is missing the product's current type or tags.",
    );
  }
  if (
    !legacyTypes.has(product.productType) &&
    !["", "Entertainment", productType].includes(product.productType)
  ) {
    throw new Error(
      "The Disney product type changed. Review the current merchandising before importing.",
    );
  }
  if (product.tags.includes("ns:group:ufc")) {
    throw new Error(
      "The Disney product has a conflicting merchandise group. Review it before importing.",
    );
  }

  const tags = product.tags.filter((tag) => !legacyTags.has(tag));
  for (const tag of merchandisingTags) {
    if (!tags.includes(tag)) tags.push(tag);
  }
  if (
    product.productType === productType &&
    tags.length === product.tags.length &&
    tags.every((tag, index) => tag === product.tags[index])
  ) {
    return null;
  }
  return { id: product.id, productType, tags };
}

/**
 * @param {string} csv
 * @param {ShopifyVariantReadback} variant
 */
export function prepareMerchandisingImport(csv, variant) {
  const bytes = Buffer.from(csv, "utf8");
  /** @type {{record: string[]; info: {bytes: number}}[]} */
  const records = parse(bytes, {
    info: true,
    bom: true,
    skip_empty_lines: true,
  });
  const header = records[0]?.record ?? [];
  const required = ["Title", "URL handle", "SKU", "Barcodes"];
  if (
    required.some(
      (name) =>
        header.indexOf(name) === -1 ||
        header.indexOf(name) !== header.lastIndexOf(name),
    )
  ) {
    throw new Error(
      "The CSV must contain one each of Title, URL handle, SKU and Barcodes.",
    );
  }
  const [title, handle, sku, barcode] = required.map((name) =>
    header.indexOf(name),
  );
  const identity = disneyImportIdentity;
  const candidates = records
    .slice(1)
    .filter(
      ({ record }) =>
        record[title].trim().toLowerCase() === identity.title.toLowerCase() ||
        record[handle].trim().toLowerCase() === identity.handle ||
        record[sku].trim().toUpperCase() === identity.sku ||
        record[barcode]
          .split(/[,;]/)
          .some((value) => value.trim() === identity.barcode),
    );

  if (!candidates.length)
    return { updates: [], remainingCsv: csv, protectedRows: 0 };

  const candidate = candidates[0];
  const row = candidate.record;
  if (
    candidates.length !== 1 ||
    row[handle] !== identity.handle ||
    row[sku] !== identity.sku ||
    row[barcode] !== identity.barcode
  ) {
    throw new Error(
      "A Disney import row has a duplicate or conflicting handle, SKU or barcode.",
    );
  }

  const update = prepareDisneyMerchandisingUpdate(variant);
  const end = candidate.info.bytes;
  const start = records[records.indexOf(candidate) - 1].info.bytes;
  // Parser offsets include quoted newlines and CRLF. Keep leading blank lines.
  const blankLines =
    bytes
      .subarray(start, end)
      .toString("utf8")
      .match(/^(?:\r\n|\r|\n)+/)?.[0] ?? "";
  const remainingCsv = Buffer.concat([
    bytes.subarray(0, start + blankLines.length),
    bytes.subarray(end),
  ]).toString("utf8");
  return { updates: update ? [update] : [], remainingCsv, protectedRows: 1 };
}

/** @param {string[]} args */
async function main(args) {
  if (args.length !== 3) {
    throw new Error(
      "Usage: node integrations/shopify-catalog/prepare-import.mjs <draft.csv> <variant-readback.json> <new-review-directory>",
    );
  }
  const [draft, readbackFile, output] = args;
  const csv = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    await readFile(draft),
  );
  const readback = JSON.parse(await readFile(readbackFile, "utf8"));
  if (!readback || (Array.isArray(readback.errors) && readback.errors.length)) {
    throw new Error("Use a successful Shopify Admin readback.");
  }
  let variant =
    readback.data?.productVariant ?? readback.productVariant ?? readback;
  if (readback.before?.productVariant) {
    variant = readback.before.productVariant;
    const barcodeRead = readback.barcode?.productVariant;
    if (
      barcodeRead &&
      (barcodeRead.id !== variant.id || barcodeRead.sku !== variant.sku)
    ) {
      throw new Error(
        "The Shopify product and barcode reads refer to different variants.",
      );
    }
    variant = {
      ...variant,
      barcodes: barcodeRead?.barcodes ?? variant.barcodes,
    };
  }
  const result = prepareMerchandisingImport(csv, variant);
  await mkdir(output);
  await writeFile(
    join(output, "metadata-only.json"),
    JSON.stringify(result.updates, null, 2) + "\n",
    { flag: "wx" },
  );
  await writeFile(join(output, "remaining-draft.csv"), result.remainingCsv, {
    flag: "wx",
  });
  console.log(
    JSON.stringify({
      protectedRows: result.protectedRows,
      proposedUpdates: result.updates.length,
    }),
  );
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
