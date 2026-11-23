# Protected Shopify catalog import preparation

P07 protects the existing 2025 Topps Chrome Disney Value Box. Run this preflight on a Shopify product draft before passing that draft to a catalog import. The planner uses the exact handle, SKU, barcode, and Shopify product and variant identities. It reads the existing product's current type and tags from a fresh Shopify Admin readback.

```sh
node integrations/shopify-catalog/prepare-import.mjs \
  path/to/shopify-product-draft.csv path/to/variant-readback.json path/to/new-review-directory
```

The CSV uses the existing Shopify headings `Title`, `URL handle`, `SKU`, and `Barcodes`. The Admin JSON can be the product variant object, a `data.productVariant` or `productVariant` response, or the P07 read-only evidence envelope with separate product and barcode reads. Request `id`, `sku`, `barcodes.nodes.value`, and `product` with `id`, `handle`, `productType`, and `tags`. Take the readback again before any later authorized update because Shopify replaces the complete tag list in this input. [Shopify product update input](https://shopify.dev/docs/api/admin-graphql/latest/input-objects/ProductUpdateInput)

Review `metadata-only.json` as a proposed patch for the Disney listing. Its fields are product ID, type `Disney`, and tags. The plan keeps the Entertainment grouping and takes operational tags from the readback. It removes only the known imported UFC, Star Wars and Other labels on this item and adds `Disney`. The protected row is omitted from `remaining-draft.csv`, with other source records preserved. Review that draft under the usual import controls. Keep the original source as an audit copy. The historical draft includes status and other product fields that can become stale. Shopify documents that overwriting existing handles with a CSV can replace populated fields and change variant identity. [Shopify product CSV guidance](https://help.shopify.com/en/manual/products/import-export/using-csv#overwriting-product-details-using-an-import-csv-file)

A duplicate or mismatched identity, a newly reviewed type, or a conflicting canonical UFC group is grounds for review before this preflight produces files. A corrected readback produces an empty patch and still protects the Disney row from future draft replay. Brody owns decisions about ambiguous or mixed labels, wrestling versus UFC, overlapping TCG placement, and any separate native Shopify taxonomy change.

Run the planner regressions with `node --test integrations/shopify-catalog/prepare-import.test.mjs`.
