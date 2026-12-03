import test from "node:test";
import assert from "node:assert/strict";
import type { Query } from "../lib/server/storefront";
import {
  lookupActiveScan,
  lookupCartScan,
} from "../lib/server/mobile/active-scan";
import { mobileHandler } from "../lib/server/mobile/http";

const barcode = "887521144914",
  id = "gid://shopify/ProductVariant/12";
const product = {
  id: "gid://shopify/Product/5",
  title: "Value Box",
  status: "ACTIVE",
};
const claim = {
  id,
  title: "Default Title",
  price: "29.95",
  product,
  barcodes: {
    nodes: [{ value: barcode }, { value: "BOX-ABC" }],
    pageInfo: { hasNextPage: false },
  },
};
function page(nodes: (typeof claim)[], cursor: string | null = null) {
  return {
    shop: { currencyCode: "USD" },
    productVariants: {
      nodes,
      pageInfo: { hasNextPage: !!cursor, endCursor: cursor },
    },
  };
}
const visible = {
  id,
  title: "Default Title",
  sku: "SKU-ONLY",
  barcode,
  availableForSale: true,
  currentlyNotInStock: false,
  price: { amount: "29.95", currencyCode: "USD" },
  product: {
    id: product.id,
    title: product.title,
    handle: "value-box",
    description: "",
    productType: "Cards",
    publishedAt: "2026-01-01T00:00:00Z",
    availableForSale: true,
    featuredImage: null,
    priceRange: { minVariantPrice: { amount: "29.95", currencyCode: "USD" } },
  },
};
const returns =
  (value: unknown): Query =>
  async <T>() =>
    value as T;
test("looks up an active barcode even without a Storefront listing and excludes it from app cart", async () => {
  const admin: Query = async <T>(_doc: string, vars: object) => {
    assert.deepEqual(vars, {
      search:
        'product_status:active AND (barcode:"887521144914" OR barcode:"0887521144914")',
      after: null,
    });
    return page([claim]) as T;
  };
  const scan = await lookupActiveScan(
    barcode,
    "code128",
    returns({ node: null }),
    admin,
  );
  assert.equal(scan.kind, "active-item");
  assert.equal(scan.product.selectedVariantId, id);
  assert.deepEqual(Object.keys(scan.product).sort(), [
    "barcode",
    "id",
    "price",
    "selectedVariantId",
    "title",
    "variantTitle",
  ]);
  await assert.rejects(
    lookupCartScan(barcode, "code128", returns({ node: null }), admin),
    { code: "quantity_unavailable" },
  );
});
test("joined variant matches its Shopify alternate barcode, including when sold out", async () => {
  const result = await lookupActiveScan(
    "BOX-ABC",
    "code128",
    returns({ node: { ...visible, availableForSale: false } }),
    returns(page([claim])),
  );
  assert.equal(result.kind, "product-detail");
  assert.equal(result.product.variants.nodes[0].identifiers.barcode, "BOX-ABC");
  assert.equal(
    result.product.variants.nodes[0].availability.state,
    "unavailable",
  );
});
test("distinct active IDs across pages are ambiguous even if one matches a padded code", async () => {
  const other = {
    ...claim,
    id: "gid://shopify/ProductVariant/13",
    barcodes: { ...claim.barcodes, nodes: [{ value: "0" + barcode }] },
  };
  const admin: Query = async <T>(_doc: string, vars: object) =>
    ("after" in vars && vars.after
      ? page([other])
      : page([claim], "next")) as T;
  await assert.rejects(
    lookupActiveScan(barcode, "code128", returns(null), admin),
    { code: "ambiguous_scan" },
  );
});
test("ignores draft, archived, unlisted and inexact index hits", async () => {
  const inactive = ["DRAFT", "ARCHIVED", "UNLISTED"].map((status) => ({
    ...claim,
    product: { ...product, status },
  }));
  const other = {
    ...claim,
    barcodes: { ...claim.barcodes, nodes: [{ value: "box-abc" }] },
  };
  await assert.rejects(
    lookupActiveScan(
      "BOX-ABC",
      "code128",
      returns(null),
      returns(page([...inactive, other])),
    ),
    { code: "not_found" },
  );
});
test("rejects inconsistent provider results, invalid scans and incomplete pages", async () => {
  await assert.rejects(
    lookupActiveScan(
      barcode,
      "code128",
      returns({ node: { ...visible, id: "gid://shopify/ProductVariant/84" } }),
      returns(page([claim])),
    ),
    { code: "invalid_provider_data" },
  );
  await assert.rejects(
    lookupActiveScan(
      barcode,
      "code128",
      returns(null),
      returns(page([claim], "loop")),
    ),
    { code: "invalid_provider_data" },
  );
  await assert.rejects(
    lookupActiveScan("\u0000INVALID", "code128", returns(null), returns(null)),
    { code: "invalid_request" },
  );
});
test("future publication is lookup-only and long literal barcode searches use escaped input", async () => {
  const literal = "A".repeat(128) + '" (BOX):\\';
  const row = {
    ...claim,
    barcodes: {
      ...claim.barcodes,
      nodes: [{ value: barcode }, { value: literal }],
    },
  };
  const admin: Query = async <T>(_doc: string, vars: object) => {
    assert.equal(
      (vars as { search: string }).search,
      'product_status:active AND (barcode:"' +
        "A".repeat(128) +
        '\\" \\(BOX\\)\\:\\\\")',
    );
    return page([row]) as T;
  };
  const result = await lookupActiveScan(
    literal,
    "code128",
    returns({
      node: {
        ...visible,
        product: {
          ...visible.product,
          publishedAt: new Date(Date.now() + 86400000).toISOString(),
        },
      },
    }),
    admin,
  );
  assert.equal(result.kind, "active-item");
});
test("the scanner HTTP response preserves an ambiguous active barcode", async () => {
  const { mobileError } = await import("../lib/server/mobile/http");
  const other = { ...claim, id: "gid://shopify/ProductVariant/31" };
  const response = await lookupActiveScan(
    barcode,
    "code128",
    returns(null),
    returns(page([claim, other])),
  ).catch(mobileError);
  assert.ok(response instanceof Response);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "ambiguous_scan");
});

test("production barcode HTTP uses live Shopify with the staging cart flag off", async (t) => {
  const shop = "9i3hnb-jw.myshopify.com";
  const settings = {
    NODE_ENV: "production",
    APP_ORIGIN: "https://api.example.test",
    NORTHSIDE_MOBILE_ENVIRONMENT: "production",
    NORTHSIDE_MOBILE_SCAN_CART_APPROVED: "false",
    NORTHSIDE_MOBILE_APPROVED_COLLECTION: "",
    NORTHSIDE_MOBILE_SCAN_READS_APPROVED: "false",
    NORTHSIDE_MOBILE_DELETION_URL: "",
    NORTHSIDE_MOBILE_PRIVACY_URL: "",
    NORTHSIDE_MOBILE_SUPPORT_URL: "",
    NORTHSIDE_QR_ORIGIN: "",
    NORTHSIDE_FIXTURES: "0",
    ENGAGEMENT_DATABASE_URL: "",
    VERCEL_URL:
      "northside-customer-example123-northside-collectibles.vercel.app",
    VERCEL_ENV: "production",
    SHOPIFY_SHOP: shop,
    SHOPIFY_API_VERSION: "2026-07",
    SHOPIFY_ADMIN_AUTH_MODE: "installed_oauth",
    SHOPIFY_ADMIN_ACCESS_TOKEN: "synthetic-admin-token",
    SHOPIFY_ADMIN_TOKEN_EXPIRES_AT: new Date(
      Date.now() + 3_600_000,
    ).toISOString(),
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN: "synthetic-storefront-token",
  };
  const before = Object.keys(settings).map(
    (key) => [key, process.env[key]] as const,
  );
  t.after(() => {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, settings);

  const unknown = "012345678905";
  let claims = [claim];
  let node:
    | (typeof visible & {
        product: typeof visible.product & {
          collections?: {
            nodes: { handle: string }[];
            pageInfo: { hasNextPage: boolean };
          };
        };
      })
    | null = visible;
  let providerUnavailable = false;
  let enforceGuest = false;
  const log = t.mock.method(console, "error", (message: string) => {
    assert.equal(typeof message, "string");
  });
  const provider = t.mock.method(
    globalThis,
    "fetch",
    async (url: string | Request | URL, init?: RequestInit) => {
      if (
        url ===
        "https://northsidecollectibles.com/pages/contact?view=northside-events"
      )
        return new Response(
          '<northside-calendar><script type="application/json" data-event-records>[]</script></northside-calendar>',
          { headers: { "content-type": "text/html" } },
        );
      const { query, variables } = JSON.parse(String(init?.body));
      if (url === `https://${shop}/admin/api/2026-10/graphql.json`) {
        assert.match(query, /^query ActiveScanVariants/);
        if (providerUnavailable) return new Response(null, { status: 503 });
        const requested = variables.search.includes(`barcode:"${unknown}"`)
          ? []
          : claims;
        return Response.json({ data: page(requested) });
      }
      assert.equal(url, `https://${shop}/api/2026-07/graphql.json`);
      assert.match(query, /^query NativeScannedVariant/);
      assert.equal(query.includes("collections(first:100)"), enforceGuest);
      assert.deepEqual(variables, { id });
      return Response.json({ data: { node } });
    },
  );
  const post = (path: string, body: object, origin = settings.APP_ORIGIN) =>
    mobileHandler(
      new Request(`${origin}/api/mobile/v1/${path}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
    );
  const scan = (code = barcode, format = "upc_a") =>
    post("scan", { code, format });
  async function expectError(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    const body = await response.json();
    assert.equal(body.kind, "error");
    assert.deepEqual(body.error, { code });
    return body.requestId as string;
  }

  const published = await scan();
  assert.equal(published.status, 200);
  const detail = await published.json();
  assert.equal(detail.kind, "product-detail");
  assert.equal(detail.product.selectedVariantId, id);
  assert.equal(detail.product.variants.nodes.length, 1);
  assert.deepEqual(detail.product.variants.nodes[0].price, {
    amountCents: 2995,
    currencyCode: "USD",
  });
  const equivalent = await scan(`0${barcode}`, "ean13");
  assert.equal(equivalent.status, 200);
  assert.equal((await equivalent.json()).product.selectedVariantId, id);

  node = null;
  const scanOnly = await scan();
  assert.equal(scanOnly.status, 200);
  assert.equal((await scanOnly.json()).kind, "active-item");
  await expectError(await scan(unknown), 404, "not_found");
  claims = [claim, { ...claim, id: "gid://shopify/ProductVariant/31" }];
  await expectError(await scan(), 400, "ambiguous_scan");
  assert.equal(log.mock.callCount(), 0);
  providerUnavailable = true;
  const failedRequest = await expectError(
    await scan(),
    503,
    "service_unavailable",
  );
  const [message] = log.mock.calls[0].arguments;
  const diagnostic = JSON.parse(message);
  assert.equal(diagnostic.event, "mobile_barcode_scan_failed");
  assert.equal(diagnostic.requestId, failedRequest);
  assert.equal(diagnostic.step, "admin_barcode_query");
  assert.equal(diagnostic.upstreamStatus, 503);
  assert.equal(diagnostic.reason, "shopify_unavailable");
  assert.doesNotMatch(
    message,
    /synthetic-admin-token|synthetic-storefront-token/,
  );
  assert.ok(!message.includes(barcode));

  const readCalls = provider.mock.callCount();
  for (const key of [
    "SHOPIFY_STOREFRONT_PRIVATE_TOKEN",
    "SHOPIFY_ADMIN_ACCESS_TOKEN",
  ] as const) {
    delete process.env[key];
    await expectError(await scan(), 503, "not_configured");
    process.env[key] = settings[key];
  }
  await expectError(
    await post("shopping", { action: "start" }),
    404,
    "not_found",
  );
  await expectError(
    await scan("https://api.example.test/q/123", "qr"),
    503,
    "not_configured",
  );
  await expectError(
    await post("scan", { code: "https://api.example.test/q/123" }),
    503,
    "not_configured",
  );
  process.env.NORTHSIDE_FIXTURES = "1";
  await expectError(await scan(), 503, "not_configured");
  assert.equal(provider.mock.callCount(), readCalls);

  process.env.NORTHSIDE_FIXTURES = "0";
  process.env.NORTHSIDE_MOBILE_APPROVED_COLLECTION = "northside-app-catalog";
  enforceGuest = true;
  providerUnavailable = false;
  claims = [claim];
  const guest = (code = barcode, format = "upc_a") =>
    post("scan", { code, format }, "https://api.northsidecollectibles.com");
  node = {
    ...visible,
    product: {
      ...visible.product,
      collections: {
        nodes: [{ handle: "northside-app-catalog" }],
        pageInfo: { hasNextPage: false },
      },
    },
  };
  const guestProduct = await guest(`0${barcode}`, "ean13");
  assert.equal(guestProduct.status, 200);
  assert.equal(
    guestProduct.headers.get("cache-control"),
    "private, no-store, max-age=0",
  );
  const publicProduct = await guestProduct.json();
  assert.equal(publicProduct.kind, "product-detail");
  assert.equal(publicProduct.product.selectedVariantId, id);
  assert.equal(
    publicProduct.product.variants.nodes[0].identifiers.barcode,
    barcode,
  );
  const stagedProduct = await post(
    "scan",
    { code: barcode, format: "upc_a" },
    "https://" + settings.VERCEL_URL,
  );
  assert.equal(stagedProduct.status, 200);
  assert.equal((await stagedProduct.json()).product.selectedVariantId, id);

  node.product.collections!.nodes = [{ handle: "pos-only" }];
  await expectError(await guest(), 404, "not_found");
  node = null;
  await expectError(await guest(), 404, "not_found");
  await expectError(await guest(unknown), 404, "not_found");
  claims = [claim, { ...claim, id: "gid://shopify/ProductVariant/31" }];
  await expectError(await guest(), 400, "ambiguous_scan");

  const guestReadCalls = provider.mock.callCount();
  await expectError(
    await guest("https://northsidecollectibles.com/q/123", "qr"),
    400,
    "invalid_request",
  );
  await expectError(
    await guest("https://northsidecollectibles.com/q/123", "code128"),
    400,
    "invalid_request",
  );
  await expectError(
    await guest("not a barcode", "upc_a"),
    400,
    "invalid_request",
  );
  await expectError(
    await mobileHandler(
      new Request("https://api.northsidecollectibles.com/api/mobile/v1/scan", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ code: barcode }),
      }),
    ),
    400,
    "invalid_request",
  );
  assert.equal(provider.mock.callCount(), guestReadCalls);

  const canonical = "https://api.northsidecollectibles.com";
  const immutable = "https://" + settings.VERCEL_URL;
  const infoRequest = (host: string) =>
    mobileHandler(new Request(host + "/api/mobile/v1/info"));
  const info = async (host: string) => {
    const response = await infoRequest(host);
    assert.equal(response.status, 200);
    return response.json();
  };
  delete process.env.NORTHSIDE_MOBILE_DELETION_URL;
  delete process.env.NORTHSIDE_MOBILE_PRIVACY_URL;
  delete process.env.NORTHSIDE_MOBILE_SUPPORT_URL;
  const productionInfo = await info(canonical);
  assert.equal(productionInfo.scanLookupConfigured, true);
  assert.deepEqual(productionInfo.links, {
    privacy: "https://northsidecollectibles.com/policies/privacy-policy",
    deletion: "https://northsidecollectibles.com/pages/delete-account",
    support: "https://northsidecollectibles.com/pages/contact",
  });
  assert.equal((await info(immutable)).scanLookupConfigured, true);
  assert.equal((await info(settings.APP_ORIGIN)).scanLookupConfigured, false);
  process.env.NORTHSIDE_MOBILE_SCAN_READS_APPROVED = "true";
  process.env.NORTHSIDE_QR_ORIGIN = "https://example.test";
  assert.equal((await info(settings.APP_ORIGIN)).scanLookupConfigured, true);
  delete process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  assert.equal((await info(canonical)).scanLookupConfigured, false);
  assert.equal((await info(immutable)).scanLookupConfigured, false);
  assert.equal((await info(settings.APP_ORIGIN)).scanLookupConfigured, true);

  const override = settings.APP_ORIGIN + "/privacy/deletion";
  process.env.NORTHSIDE_MOBILE_DELETION_URL = override;
  assert.equal((await info(canonical)).links.deletion, override);
  process.env.NORTHSIDE_MOBILE_DELETION_URL = "";
  assert.equal((await info(canonical)).links.deletion, null);
  process.env.NORTHSIDE_MOBILE_DELETION_URL = "https://outside.example/delete";
  await expectError(await infoRequest(canonical), 503, "not_configured");
  delete process.env.NORTHSIDE_MOBILE_DELETION_URL;
  process.env.NORTHSIDE_MOBILE_ENVIRONMENT = "staging";
  assert.deepEqual((await info(settings.APP_ORIGIN)).links, {
    privacy: null,
    deletion: null,
    support: null,
  });
  process.env.NORTHSIDE_MOBILE_DELETION_URL = override;
  assert.equal((await info(settings.APP_ORIGIN)).links.deletion, override);
});

test("QA cart preserves the exact approved variant, canonical barcode, price and register stock", async () => {
  const { resolveCounterCartScan } = await import("../lib/server/mobile/counter-cart-scan");
  const handle = "northside-app-catalog";
  const approved = { node: { ...visible, product: { ...visible.product,
    collections: { nodes: [{ handle }], pageInfo: { hasNextPage: false } } } } };
  const retail = "gid://shopify/Location/121087263089";
  const lounge = "gid://shopify/Location/128939655537";
  function level(id: string, name: string, quantity: number) {
    return { location: { id, name }, quantities: [{ name: "available", quantity }] };
  }
  const stock = {
    id, price: claim.price, product: { ...product, publishedOnPublication: true },
    inventoryItem: { tracked: true, retail: level(retail, "Northside Retail Floor", 3),
      lounge: level(lounge, "Northside Lounge", 2) },
  };
  function adminFor(stockRow: unknown): Query {
    return async <T>(doc: string, vars: object) => {
      if (doc.includes("ActiveScanVariants")) return page([claim]) as T;
      assert.deepEqual(vars, { id, retail, lounge, publication: "gid://shopify/Publication/365847052657" });
      return { shop: { currencyCode: "USD" }, productVariant: stockRow } as T;
    };
  }
  const scan = await resolveCounterCartScan("0" + barcode, returns(approved), adminFor(stock), handle);
  assert.equal(scan.resolved_code, barcode);
  assert.equal(scan.selected_variant, id);
  assert.equal(scan.product.fixture, false);
  assert.deepEqual(scan.product.variants[0].locations.map(l => l.label), ["Northside Retail Floor", "Northside Lounge"]);
  assert.deepEqual(scan.availability.variants[0], { id, title: visible.title, available: true, quantity: 3,
    price: { amount: "29.95", currencyCode: "USD" } });
  const privateProduct = { node: { ...approved.node, product: { ...approved.node.product,
    collections: { nodes: [], pageInfo: { hasNextPage: false } } } } };
  await assert.rejects(resolveCounterCartScan(barcode, returns(privateProduct), adminFor(stock), handle), { code: "not_found" });
  await assert.rejects(resolveCounterCartScan(barcode, returns({ node: null }), adminFor(stock), handle), { code: "not_found" });
  await assert.rejects(resolveCounterCartScan(barcode, returns(approved), adminFor(stock), "other-collection"), { code: "not_configured" });
  await assert.rejects(resolveCounterCartScan(barcode, returns(approved), adminFor({ ...stock, price: "27.99" }), handle),
    { code: "scan_price_changed_review_required" });
  await assert.rejects(resolveCounterCartScan(barcode, returns(approved),
    adminFor({ ...stock, product: { ...stock.product, publishedOnPublication: false } }), handle), { code: "quantity_unavailable" });
  const untracked = await resolveCounterCartScan(barcode, returns(approved),
    adminFor({ ...stock, inventoryItem: { ...stock.inventoryItem, tracked: false } }), handle);
  assert.equal(untracked.availability.variants[0].quantity, null);
  assert.equal(untracked.availability.variants[0].available, false);
});
