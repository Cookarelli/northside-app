import "server-only";
import { resolveShoppingScan } from "./mobile/shopping";
import { getStore } from "@northside/data";
import { MOBILE_CONTRACT_VERSION } from "../../../../packages/customer-contracts/src/mobile";
import {
  mobileProductSchema,
  type MobileProduct,
} from "../../../../packages/customer-contracts/src/mvp";
import { counterQaOrigin, counterQaUsesShopifyCatalog } from "../counter-qa-host";
import type { ScanResult } from "../store";
import { requireRole } from "./db";
import { privateRequest } from "./http";
import { SHOP, TENANT } from "./providers";
import { AccessError } from "./security";
import { ShoppingCartService, type ShoppingOwner } from "./shopping-cart";
import { withNativeCustomer } from "./mobile/service";

const items = [
  ["793397728021", "QA mini helmet", 1200, 1],
  ["QA-SCAN-2", "QA card sleeve pack", 200, 4],
  ["QA-SCAN-3", "QA top loader pack", 300, 4],
  ["QA-SCAN-4", "QA deck box", 500, 4],
  ["QA-SCAN-5", "QA card stand", 800, 4],
] as const;
const catalog = items.map(([code, title, price, quantity], index) => ({
  code,
  title,
  price,
  quantity,
  productId: `gid://shopify/Product/${88011 + index}`,
  variantId: `gid://shopify/ProductVariant/${88011 + index}`,
  handle: `qa-counter-item-${index + 1}`,
}));

export function counterQaGate(request: Request, surface: "native" | "staff") {
  const expected = counterQaOrigin(surface);
  if (!expected) throw new AccessError(404, "counter_rehearsal_disabled");
  const origin = new URL(expected);
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (host !== origin.host) throw new AccessError(404, "not_found");
}

export function counterQaCode(code: string, format?: string) {
  const value = code.trim();
  const item = catalog.find(
    (entry) =>
      entry.code === value ||
      (format === "ean13" && value === "0" + entry.code),
  );
  if (!item) throw new AccessError(404, "not_found");
  return item;
}

async function resolve(code: string): Promise<ScanResult> {
  const item = counterQaCode(code);
  return {
    product: {
      id: item.productId,
      product_id: item.productId,
      title: item.title,
      handle: item.handle,
      fixture: true,
      image: null,
      variants: [
        {
          id: item.variantId,
          variant_id: item.variantId,
          sku: item.code,
          locations: [
            {
              label: "QA Retail Floor",
              zone: "QA counter",
              side: null,
              aisle: null,
            },
          ],
        },
      ],
    },
    selected_variant: item.variantId,
    campaign_key: null,
    destination: "product",
    availability: {
      checked_at: new Date().toISOString(),
      source: "sample",
      variants: [
        {
          id: item.variantId,
          title: "Standard",
          available: true,
          quantity: item.quantity,
          price: { amount: (item.price / 100).toFixed(2), currencyCode: "USD" },
        },
      ],
    },
  };
}

export function counterQaCart() {
  if (counterQaUsesShopifyCatalog()) return new ShoppingCartService(getStore(), async code => (await resolveShoppingScan(code)).scan, false, Date.now, { posQa: true });
  return new ShoppingCartService(getStore(), resolve, true, Date.now, {
    counterQa: {
      stock: Object.fromEntries(
        catalog.map((item) => [item.variantId, item.quantity]),
      ),
      locationId: "gid://shopify/Location/121087263089",
      shopifyCustomers: {},
    },
  });
}

export async function counterQaScan(
  code: string,
  format?: string,
): Promise<MobileProduct> {
  const item = counterQaCode(code, format);
  const price = { amountCents: item.price, currencyCode: "USD" };
  const quantity = await counterQaCart().counterQaStock(item.variantId);
  const available = quantity > 0;
  const now = Date.now();
  return mobileProductSchema.parse({
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "product-detail",
    observedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 30_000).toISOString(),
    // The labeled QA fixture never reads or writes Shopify inventory.
    product: {
      id: item.productId,
      handle: item.handle,
      title: item.title,
      description: "Counter QA rehearsal product",
      productType: "QA",
      publication: "published",
      availableForSale: available,
      featuredImage: null,
      minVariantPrice: price,
      variants: {
        nodes: [
          {
            id: item.variantId,
            productId: item.productId,
            title: "Standard",
            identifiers: {
              state: "observed",
              sku: item.code,
              barcode: item.code,
            },
            price,
            availability: {
              state: available ? "in_stock" : "unavailable",
              availableForSale: available,
              currentlyNotInStock: false,
              quantityAvailable: quantity,
            },
          },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
        after: null,
      },
      selectedVariantId: item.variantId,
      productPath: "/shop/" + item.handle,
      onlineStoreUrl: null,
    },
  });
}

export function counterQaOwner(
  accessToken: string | undefined,
): Promise<ShoppingOwner> {
  if (!accessToken) throw new AccessError(401, "unauthorized");
  return withNativeCustomer(accessToken, async (db, actor) => {
    const result = await db.query<{ shopify_id: string }>(
      "select shopify_id from ns.shopify_customers where tenant_id=$1 and customer_id=$2 and shop=$3",
      [actor.tenant_id, actor.customer_id, SHOP],
    );
    const mapped = result.rows[0];
    if (!actor.customer_id || !mapped)
      throw new AccessError(403, "customer_account_required");
    return {
      tenant: actor.tenant_id,
      customerId: actor.customer_id,
      shopifyCustomerId: mapped.shopify_id,
    };
  });
}

export function counterQaStaff() {
  return privateRequest(async (_db, actor) => {
    requireRole(actor, ["owner", "admin", "operations"]);
    if (actor.tenant_id !== TENANT || !actor.staff_id)
      throw new AccessError(403, "staff_permission_required");
    return { tenant: actor.tenant_id, staffId: actor.staff_id };
  });
}
