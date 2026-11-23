import test from "node:test";
import assert from "node:assert/strict";
import fixture from "./fixtures/p07-shopify-catalog.json";
import {
  browse,
  product as webProduct,
  type Query,
} from "../lib/server/storefront";
import {
  readNativeCatalog,
  readNativeProduct,
} from "../lib/server/mobile/approved-native-catalog";
import { entertainmentCollection } from "../../../packages/customer-contracts/src/merchandising";
import { prepareDisneyMerchandisingUpdate } from "../../../integrations/shopify-catalog/prepare-import.mjs";

const channels = {
  headless: "gid://shopify/Publication/370678989169",
  onlineStore: "gid://shopify/Publication/365846987121",
  fanatics: "gid://shopify/Publication/368154509681",
};
const pageInfo = { hasNextPage: false, endCursor: null };

function storefrontFixture(
  row: typeof fixture.disney,
  publication: string,
): Query {
  const published = row.product.resourcePublicationsV2.nodes.some(
    ({ isPublished, publication: { id } }) => isPublished && id === publication,
  );
  // The observed Shopify Entertainment collection is published only on Online Store.
  const collectionPublished = publication === channels.onlineStore;
  const price = { amount: row.price, currencyCode: "USD" };
  const p = {
    id: row.product.id,
    handle: row.product.handle,
    title: row.product.title,
    description: "Disney and Pixar trading cards",
    productType: row.product.productType,
    publishedAt: "2026-11-20T12:00:00Z",
    availableForSale: row.inventoryQuantity > 0,
    featuredImage: row.product.media.nodes[0].image,
    priceRange: { minVariantPrice: price },
    variants: {
      nodes: [
        {
          id: row.id,
          title: "Default Title",
          sku: row.sku,
          barcode: row.barcodes.nodes[0].value,
          availableForSale: row.inventoryQuantity > 0,
          currentlyNotInStock: false,
          price,
        },
      ],
      pageInfo,
    },
  };
  return async <T>(document: string, variables: object) => {
    const v = variables as {
      query?: string;
      handle?: string;
      filters?: { productType?: string }[];
    };
    if (document.startsWith("query NativePublicScanProducts")) {
      return { products: { nodes: published ? [p] : [], pageInfo } } as T;
    }
    if (document.startsWith("query Collections")) {
      return {
        collections: {
          nodes: collectionPublished
            ? [{ handle: entertainmentCollection, title: "Entertainment" }]
            : [],
          pageInfo,
        },
      } as T;
    }
    if (document.startsWith("query Collection(")) {
      assert.equal(v.handle, entertainmentCollection);
      if (!collectionPublished) return { collection: null } as T;
      const matchesType =
        !v.filters?.length || v.filters[0].productType === p.productType;
      const matchesRule = row.product.tags.includes("ns:group:entertainment");
      return {
        collection: {
          products: {
            nodes: published && matchesType && matchesRule ? [p] : [],
            pageInfo,
          },
        },
      } as T;
    }
    if (document.startsWith("query Products(")) {
      assert.match(v.query ?? "", /tag:"ns:group:entertainment"/);
      const matchesGroup = row.product.tags.includes("ns:group:entertainment");
      const matchesType =
        !v.query?.includes("product_type:") ||
        v.query.includes(`product_type:"${p.productType}"`);
      return {
        products: {
          nodes: published && matchesGroup && matchesType ? [p] : [],
          pageInfo,
        },
      } as T;
    }
    if (document.startsWith("query Product(")) {
      assert.equal(v.handle, p.handle);
      return { product: published ? p : null } as T;
    }
    throw new Error("Unexpected Storefront document in P07 fixture");
  };
}

test("P07 imports this Disney variant into the exact Entertainment facet without widening publication", async () => {
  const before = fixture.disney;
  const patch = prepareDisneyMerchandisingUpdate(before);
  assert.ok(patch);
  assert.deepEqual(Object.keys(patch).sort(), ["id", "productType", "tags"]);
  assert.equal(patch.id, before.product.id);
  assert.equal(patch.productType, "Disney");
  assert.deepEqual(
    [...patch.tags].sort(),
    [
      "Disney",
      "Square Migration",
      "ns:group:entertainment",
      "ns:year:2025",
    ].sort(),
  );
  const after = { ...before, product: { ...before.product, ...patch } };
  assert.deepEqual(
    {
      ...after,
      product: {
        ...after.product,
        productType: before.product.productType,
        tags: before.product.tags,
      },
    },
    before,
  );
  assert.equal(prepareDisneyMerchandisingUpdate(after), null);

  const disney = { category: "Disney" };
  const collectionDisney = { collection: entertainmentCollection, ...disney };
  const headlessDisney = { group: entertainmentCollection, ...disney } as const;
  assert.deepEqual(
    (
      await readNativeCatalog(
        disney,
        storefrontFixture(before, channels.headless),
      )
    ).products,
    [],
  );
  assert.deepEqual(
    (await browse(storefrontFixture(before, channels.headless), headlessDisney))
      .products.nodes,
    [],
  );

  const web = await browse(
    storefrontFixture(after, channels.headless),
    headlessDisney,
  );
  assert.deepEqual(
    web.products.nodes.map(({ id, productType }) => [id, productType]),
    [[before.product.id, "Disney"]],
  );
  assert.equal(web.products.nodes[0].availableForSale, false);

  const native = await readNativeCatalog(
    disney,
    storefrontFixture(after, channels.headless),
  );
  assert.deepEqual(
    native.products.map(({ id, variants }) => [id, variants.nodes[0].id]),
    [[before.product.id, before.id]],
  );
  assert.deepEqual(native.categories, ["Disney"]);
  assert.equal(native.products[0].selectedVariantId, null);

  for (const publication of [channels.onlineStore, channels.fanatics]) {
    assert.ok(
      before.product.unpublishedPublications.nodes.some(
        ({ id }) => id === publication,
      ),
    );
    const q = storefrontFixture(after, publication);
    if (publication === channels.onlineStore)
      assert.deepEqual((await browse(q, collectionDisney)).products.nodes, []);
    else
      await assert.rejects(browse(q, collectionDisney), {
        code: "collection_unavailable",
      });
    assert.deepEqual((await browse(q, headlessDisney)).products.nodes, []);
    assert.equal(await webProduct(q, after.product.handle), null);
    await assert.rejects(
      readNativeProduct(after.product.handle, undefined, q),
      { code: "not_found" },
    );
  }
});

test("P07 keeps the existing Marvel, Star Wars and UFC controls on their approved group rules", () => {
  const [marvel, starWars, ufc] = fixture.controls;
  for (const { product: control } of [marvel, starWars]) {
    assert.ok(control.tags.includes("ns:group:entertainment"));
    assert.ok(!control.tags.includes("ns:group:ufc"));
    assert.equal(control.productType, "Star Wars, UFC, Other..");
  }
  assert.ok(ufc.product.tags.includes("ns:group:ufc"));
  assert.ok(!ufc.product.tags.includes("ns:group:entertainment"));
  assert.equal(
    ufc.product.category?.id,
    "gid://shopify/TaxonomyCategory/ae-2-2-3-4",
  );
});
