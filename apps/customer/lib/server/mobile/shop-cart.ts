import "server-only";
import { adminQuery } from "../admin-shopify";
import { checkoutTestProvider } from "../checkout-test";
import {
  bindCustomer,
  customerQuery,
  verifiedBuyerId,
} from "../customer-commerce";
import { transaction } from "../db";
import { liveOnly } from "../providers";
import { AccessError } from "../security";
import { buyerIP, cents, commerceConfig } from "../shopify-config";
import { checkout, storefront, type Query } from "../storefront";
import { projectCatalogProduct } from "./catalog";
import {
  nativeCartPorts,
  type NativeCartPorts,
  type ShopCheckoutPorts,
} from "./storefront-cart";
import type { nativeParent } from "./service";

type Environment = Record<string, string | undefined>;
type ShopApproval = {
  locationId: string;
  locationName: string;
  variants: Set<string>;
};
type ShopBuyer = { shopifyId: string; accessToken: string };
type ShopProvider = {
  shop: string;
  storefront: Query;
  admin: Query;
  approval: ShopApproval;
  buyer?: ShopBuyer;
};

export function nativeShopCheckoutSelected(env: Environment = process.env) {
  return env.NORTHSIDE_MOBILE_SHOP_CHECKOUT_MODE === "development-store";
}

export function nativeRetailShopCheckoutSelected(
  env: Environment = process.env,
) {
  return (
    env.NORTHSIDE_MOBILE_SHOP_CHECKOUT_MODE === "retail" &&
    env.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
    env.NORTHSIDE_FIXTURES === "0" &&
    env.SHOPIFY_RETAIL_LOCATION_ID === "gid://shopify/Location/121087263089"
  );
}

export function nativeShopTestProvider(
  request: Request,
  env: Environment = process.env,
  run: typeof fetch = fetch,
) {
  if (
    !nativeShopCheckoutSelected(env) ||
    env.NORTHSIDE_MOBILE_ENVIRONMENT === "production"
  )
    throw new AccessError(503, "checkout_disabled");
  const approval = shopApproval(
    env.SHOPIFY_TEST_RETAIL_LOCATION_ID,
    env.SHOPIFY_TEST_RETAIL_LOCATION_NAME?.trim(),
    env.SHOPIFY_TEST_SHOP_VARIANT_IDS,
  );
  return {
    ...checkoutTestProvider(buyerIP(request.headers, env), env, run),
    approval,
  };
}

function shopApproval(
  locationId: string | undefined,
  locationName: string | undefined,
  variantIds: string | undefined,
): ShopApproval {
  const variants = variantIds?.split(",").map((v) => v.trim()) ?? [];
  if (
    !locationId ||
    !/^gid:\/\/shopify\/Location\/[1-9]\d*$/.test(locationId) ||
    !locationName ||
    locationName.length > 150 ||
    !variants.length ||
    variants.length > 20 ||
    variants.some(
      (v) => !/^gid:\/\/shopify\/ProductVariant\/[1-9]\d*$/.test(v),
    ) ||
    new Set(variants).size !== variants.length
  )
    throw new AccessError(503, "checkout_disabled");
  return { locationId, locationName, variants: new Set(variants) };
}

export async function nativeShopProvider(
  request: Request,
  session: Awaited<ReturnType<typeof nativeParent>> | undefined,
): Promise<ShopProvider> {
  if (nativeShopCheckoutSelected()) {
    if (session) throw new AccessError(401, "unauthorized");
    return nativeShopTestProvider(request);
  }
  if (!nativeRetailShopCheckoutSelected())
    throw new AccessError(503, "checkout_disabled");
  if (!session) throw new AccessError(401, "unauthorized");
  liveOnly();
  const { shop } = commerceConfig();
  const approval = shopApproval(
    process.env.SHOPIFY_RETAIL_LOCATION_ID,
    "Northside Retail Floor",
    process.env.SHOPIFY_RETAIL_SHOP_VARIANT_IDS,
  );
  const ip = buyerIP(request.headers);
  const accessToken = session.providerTokens.access_token;
  const shopifyId = await verifiedBuyerId(await customerQuery(accessToken));
  await transaction("auth", (db) => bindCustomer(db, session.actor, shopifyId));
  return {
    shop,
    storefront: storefront(ip),
    admin: await adminQuery(),
    approval,
    buyer: { shopifyId, accessToken },
  };
}

export const SHOP_RETAIL_STOCK_QUERY = `query ShopCheckoutRetailStock($id: ID!, $location: ID!) {
  productVariant(id: $id) {
    id inventoryPolicy product { id status }
    inventoryItem {
      tracked sku requiresShipping
      inventoryLevel(locationId: $location) {
        location { id name isActive fulfillsOnlineOrders }
        quantities(names: ["available"]) { name quantity }
      }
    }
  }
}`;

export const SHOP_VARIANTS_QUERY = `query ShopCheckoutVariants($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on ProductVariant {
      id title sku barcode availableForSale currentlyNotInStock
      price { amount currencyCode }
      product {
        id handle title description productType publishedAt availableForSale
        featuredImage { url altText }
        priceRange { minVariantPrice { amount currencyCode } }
      }
    }
  }
}`;

export const SHOP_ORDER_QUERY = `query ShopCheckoutOrder($filter: String!, $verifyBuyer: Boolean!) {
  orders(first: 2, query: $filter) {
    pageInfo { hasNextPage }
    nodes {
      cartToken name test fullyPaid cancelledAt displayFinancialStatus
      customer @include(if: $verifyBuyer) { id }
      lineItems(first: 100) { pageInfo { hasNextPage } nodes { quantity variant { id } } }
    }
  }
}`;

function invalid(): never {
  throw new AccessError(503, "invalid_provider_data");
}

async function shopProducts(query: Query, allowed: Set<string>) {
  type Product = Parameters<typeof projectCatalogProduct>[0];
  type Node = Product["variants"]["nodes"][number] & {
    product: Omit<Product, "variants">;
  };
  const ids = [...allowed];
  const { nodes } = await query<{ nodes: (Node | null)[] }>(
    SHOP_VARIANTS_QUERY,
    { ids },
  );
  if (!Array.isArray(nodes) || nodes.length !== ids.length) return invalid();
  const products = new Map<string, Product>();
  const seen = new Set<string>();
  for (const node of nodes) {
    if (node === null) continue; // Removed from Storefront publication.
    if (!node?.product || !allowed.has(node.id) || seen.has(node.id))
      return invalid();
    seen.add(node.id);
    const { product, ...variant } = node;
    const existing = products.get(product.id);
    if (existing) existing.variants.nodes.push(variant);
    else
      products.set(product.id, {
        ...product,
        variants: {
          nodes: [variant],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      });
  }
  return [...products.values()].map((product) =>
    projectCatalogProduct(product),
  );
}

export function shopCheckoutOrder(
  admin: Query,
  buyerId?: string,
): ShopCheckoutPorts["order"] {
  return async (cartId, expected) => {
    // Use only the documented Cart ID token segment. The secret key never goes
    // to the Admin search query, response, logs, or app.
    const token = /^gid:\/\/shopify\/Cart\/([^?\r\n]+)\?key=[^&\r\n]+$/.exec(
      cartId,
    )?.[1];
    if (!token || token.length > 500) return invalid();
    const { orders } = await admin<{
      orders: {
        pageInfo: { hasNextPage: boolean };
        nodes: {
          cartToken: string | null;
          name: string;
          test: boolean;
          fullyPaid: boolean;
          cancelledAt: string | null;
          displayFinancialStatus: string | null;
          customer?: { id: string } | null;
          lineItems: {
            pageInfo: { hasNextPage: boolean };
            nodes: { quantity: number; variant: { id: string } | null }[];
          };
        }[];
      };
    }>(SHOP_ORDER_QUERY, {
      filter: `cart_token:${JSON.stringify(token)}`,
      verifyBuyer: !!buyerId,
    });
    if (!Array.isArray(orders?.nodes) || orders.pageInfo?.hasNextPage !== false)
      return invalid();
    if (!orders.nodes.length) return undefined;
    if (orders.nodes.length !== 1) return invalid();
    const [order] = orders.nodes;
    if (
      order.cartToken !== token ||
      order.test !== !buyerId ||
      (buyerId && order.customer?.id !== buyerId) ||
      typeof order.name !== "string" ||
      !order.name.trim() ||
      order.name.length > 128 ||
      /[\x00-\x1f\x7f]/.test(order.name)
    )
      return invalid();
    if (
      order.cancelledAt !== null ||
      order.fullyPaid !== true ||
      order.displayFinancialStatus !== "PAID"
    )
      return undefined;
    if (
      order.lineItems?.pageInfo?.hasNextPage !== false ||
      !Array.isArray(order.lineItems.nodes) ||
      order.lineItems.nodes.length !== expected.length ||
      !expected.every(
        (line) =>
          order.lineItems.nodes.filter(
            (item) =>
              item.variant?.id === line.variantId &&
              item.quantity === line.quantity,
          ).length === 1,
      )
    )
      return invalid();
    return { name: order.name };
  };
}

export function shopCheckoutPorts(provider: ShopProvider): {
  cart: NativeCartPorts;
  checkout: ShopCheckoutPorts;
} {
  const { shop, storefront, admin, approval, buyer } = provider;
  return {
    cart: {
      ...nativeCartPorts(storefront),
      products: () => shopProducts(storefront, approval.variants),
      retail: async (variantId, sku, productId) => {
        if (!approval.variants.has(variantId)) return 0;
        const { productVariant: product } = await admin<{
          productVariant: {
            id: string;
            inventoryPolicy: string;
            product: { id: string; status: string };
            inventoryItem: {
              tracked: boolean;
              requiresShipping: boolean;
              sku: string | null;
              inventoryLevel: {
                location: {
                  id: string;
                  name: string;
                  isActive: boolean;
                  fulfillsOnlineOrders: boolean;
                };
                quantities: { name: string; quantity: number }[];
              } | null;
            };
          } | null;
        }>(SHOP_RETAIL_STOCK_QUERY, {
          id: variantId,
          location: approval.locationId,
        });
        const item = product?.inventoryItem;
        const level = item?.inventoryLevel;
        if (
          product?.id !== variantId ||
          product.product.id !== productId ||
          product.product.status !== "ACTIVE" ||
          product.inventoryPolicy !== "DENY" ||
          item?.tracked !== true ||
          item.requiresShipping !== true ||
          (item.sku || null) !== (sku || null) ||
          level?.location.id !== approval.locationId ||
          level.location.name !== approval.locationName ||
          level.location.isActive !== true ||
          level.location.fulfillsOnlineOrders !== true
        )
          return 0;
        const counts = level.quantities.filter(
          (value) => value.name === "available",
        );
        if (counts.length !== 1 || !Number.isSafeInteger(counts[0].quantity))
          return invalid();
        return Math.max(0, counts[0].quantity);
      },
    },
    checkout: {
      scope: `${buyer ? "shop-retail" : "shop-test"}:${shop}`,
      open: async (cart, beforeMutation) => {
        const prices = new Map(
          cart.lines.nodes.map((line) => [
            line.merchandise.id,
            cents(line.merchandise.price),
          ]),
        );
        return checkout(
          async (document, variables) => {
            if (/^\s*mutation\b/.test(document)) await beforeMutation();
            return storefront(document, variables);
          },
          cart.id,
          buyer?.accessToken,
          buyer ? undefined : [shop],
          {
            assertCart(updated) {
              const quantities = new Map(
                cart.lines.nodes.map((line) => [
                  line.merchandise.id,
                  line.quantity,
                ]),
              );
              if (
                updated.lines.nodes.length !== quantities.size ||
                updated.lines.nodes.some(
                  (line) =>
                    quantities.get(line.merchandise.id) !== line.quantity ||
                    prices.get(line.merchandise.id) !==
                      cents(line.merchandise.price),
                )
              )
                throw new AccessError(409, "cart_changed_reload");
            },
            assertVariant(id) {
              if (!approval.variants.has(id))
                throw new AccessError(409, "missing_or_unverified_variant");
            },
            reviewedPriceCents: (id) => prices.get(id),
          },
        );
      },
      order: shopCheckoutOrder(admin, buyer?.shopifyId),
    },
  };
}
