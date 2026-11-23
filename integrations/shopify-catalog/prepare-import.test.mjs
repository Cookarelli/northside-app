import assert from "node:assert/strict";
import test from "node:test";
import {
  disneyImportIdentity as identity,
  prepareDisneyMerchandisingUpdate,
  prepareMerchandisingImport,
} from "./prepare-import.mjs";

const header =
  "\ufeffTitle,URL handle,SKU,Barcodes,Type,Tags,Status,Published on online store,Price,Cost per item,Description\r\n";
const otherRow =
  '"Stár Wars, Hobby",star-wars,hobby,012345,Star Wars,Star Wars,active,true,65,23,"First line\r\nSecond line"\r\n';
const laterRow =
  "UFC Hobby,ufc-hobby,ufc,999,UFC,UFC,active,true,45,15,Stays in draft";
const disneyRow = `${identity.title},${identity.handle},${identity.sku},${identity.barcode},"Star Wars, UFC, Other..","UFC,Star Wars,Other..",archived,true,1.95,0.01,"Previously saved\r\nCSV values"\r\n`;
const current = () => ({
  id: identity.variantId,
  sku: identity.sku,
  barcodes: { nodes: [{ value: identity.barcode }] },
  price: "49.95",
  inventoryQuantity: 0,
  inventoryItem: { unitCost: { amount: "26.00", currencyCode: "USD" } },
  product: {
    id: identity.productId,
    handle: identity.handle,
    productType: "Star Wars, UFC, Other..",
    tags: [
      "ns:group:entertainment",
      "ns:year:2025",
      "Other..",
      "Square Migration",
      "Star Wars",
      "UFC",
      "newly reviewed",
      "ns:group:operational-fixture",
      "Star Wars\\, UFC\\, Other..",
    ],
    status: "ACTIVE",
    onlineStoreUrl: null,
    image: "https://example.test/review.png",
    publications: {
      shop: true,
      headless: true,
      pos: true,
      onlineStore: false,
      fanatics: false,
    },
  },
});

test("protects the exact row and copies other CSV bytes, including BOM, quoted newlines and CRLF", () => {
  const variant = current();
  const planned = prepareMerchandisingImport(
    header + otherRow + "\r\n" + disneyRow + laterRow,
    variant,
  );
  assert.equal(planned.protectedRows, 1);
  assert.equal(planned.remainingCsv, header + otherRow + "\r\n" + laterRow);
  assert.deepEqual(planned.updates, [
    {
      id: identity.productId,
      productType: "Disney",
      tags: [
        "ns:group:entertainment",
        "ns:year:2025",
        "Square Migration",
        "newly reviewed",
        "ns:group:operational-fixture",
        "Disney",
      ],
    },
  ]);
  assert.deepEqual(variant, current());
});

test("re-import of the stale CSV keeps the protected row out after the metadata is corrected", () => {
  const variant = current();
  const csv = header + otherRow + disneyRow + laterRow;
  const [update] = prepareMerchandisingImport(csv, variant).updates;
  const after = { ...variant, product: { ...variant.product, ...update } };
  assert.deepEqual(prepareMerchandisingImport(csv, after), {
    updates: [],
    remainingCsv: header + otherRow + laterRow,
    protectedRows: 1,
  });
  assert.deepEqual(after.product.publications, variant.product.publications);
  assert.equal(after.product.status, variant.product.status);
  assert.equal(after.price, variant.price);
  assert.equal(after.inventoryQuantity, variant.inventoryQuantity);
  assert.equal(after.inventoryItem, variant.inventoryItem);
  assert.equal(after.product.image, variant.product.image);
});

test("fails closed for duplicate or disagreeing identity and newer category decisions", () => {
  const variant = current();
  assert.throws(
    () => prepareMerchandisingImport(header + disneyRow + disneyRow, variant),
    /duplicate/,
  );
  assert.throws(
    () =>
      prepareMerchandisingImport(
        header + disneyRow.replace(identity.sku, "DIFFERENT"),
        variant,
      ),
    /conflicting/,
  );
  assert.throws(
    () =>
      prepareDisneyMerchandisingUpdate({
        ...variant,
        id: "gid://shopify/ProductVariant/1",
      }),
    /does not identify/,
  );
  assert.throws(
    () =>
      prepareDisneyMerchandisingUpdate({ ...variant, barcodes: { nodes: [] } }),
    /does not identify/,
  );
  assert.throws(
    () =>
      prepareDisneyMerchandisingUpdate({
        ...variant,
        product: {
          ...variant.product,
          productType: "Owner reviewed new category",
        },
      }),
    /type changed/,
  );
  assert.throws(
    () =>
      prepareDisneyMerchandisingUpdate({
        ...variant,
        product: {
          ...variant.product,
          tags: [...variant.product.tags, "ns:group:ufc"],
        },
      }),
    /conflicting merchandise group/,
  );
});

test("an unrelated import passes through byte-for-byte", () => {
  const csv = header + otherRow + laterRow;
  assert.deepEqual(prepareMerchandisingImport(csv, current()), {
    updates: [],
    remainingCsv: csv,
    protectedRows: 0,
  });
});
