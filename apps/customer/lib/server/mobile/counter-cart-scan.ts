import "server-only";
import { z } from "zod";
import type { ScanResult } from "../../store";
import { adminQuery } from "../admin-shopify";
import { AccessError } from "../security";
import { cents } from "../shopify-config";
import type { Query } from "../storefront";
import { lookupCounterCatalogScan } from "./active-scan";

// Verified POS channel and register locations in Northside's Shopify shop.
const publication = "gid://shopify/Publication/365847052657";
const retail = "gid://shopify/Location/121087263089";
const lounge = "gid://shopify/Location/128939655537";
const query = `query NorthsideCounterStock($id: ID!, $publication: ID!, $retail: ID!, $lounge: ID!) {
  shop { currencyCode }
  productVariant(id: $id) {
    id price product { id status publishedOnPublication(publicationId: $publication) }
    inventoryItem {
      tracked
      retail: inventoryLevel(locationId: $retail) { ...CounterLevel }
      lounge: inventoryLevel(locationId: $lounge) { ...CounterLevel }
    }
  }
}
fragment CounterLevel on InventoryLevel {
  location { id name }
  quantities(names: ["available"]) { name quantity }
}`;
const level = z
  .object({
    location: z.object({ id: z.string(), name: z.string().trim().min(1) }),
    quantities: z.tuple([
      z.object({ name: z.literal("available"), quantity: z.number().int() }),
    ]),
  })
  .nullable();
const stockResponse = z.object({
  shop: z.object({ currencyCode: z.literal("USD") }),
  productVariant: z
    .object({
      id: z.string(),
      price: z.string(),
      product: z.object({
        id: z.string(),
        status: z.string(),
        publishedOnPublication: z.boolean(),
      }),
      inventoryItem: z.object({
        tracked: z.boolean(),
        retail: level,
        lounge: level,
      }),
    })
    .nullable(),
});

export async function resolveCounterCartScan(
  code: string,
  publicQuery?: Query,
  admin?: Query,
  approval?: string,
): Promise<ScanResult> {
  const read = admin ?? (await adminQuery("2026-10"));
  const { result, variant, canonicalCode } = await lookupCounterCatalogScan(
    code,
    undefined,
    publicQuery,
    read,
    approval,
  );
  const data = stockResponse.safeParse(
    await read(query, { id: variant.id, publication, retail, lounge }),
  );
  if (!data.success) throw new AccessError(503, "invalid_provider_data");
  const item = data.data.productVariant;
  if (
    !item ||
    item.product.status !== "ACTIVE" ||
    !item.product.publishedOnPublication
  )
    throw new AccessError(409, "quantity_unavailable");
  if (item.id !== variant.id || item.product.id !== result.product.id)
    throw new AccessError(409, "scanned_variant_mismatch");
  const price = {
    amount: item.price,
    currencyCode: data.data.shop.currencyCode,
  };
  if (cents(price) !== variant.price.amountCents)
    throw new AccessError(409, "scan_price_changed_review_required");

  const inventory = item.inventoryItem;
  if (
    (inventory.retail && inventory.retail.location.id !== retail) ||
    (inventory.lounge && inventory.lounge.location.id !== lounge)
  )
    throw new AccessError(503, "invalid_provider_data");
  const levels = [inventory.retail, inventory.lounge].filter((l) => l !== null);
  // A single register must be able to fulfill the entire line. Never pool its stock with another location.
  const quantity = inventory.tracked
    ? Math.max(0, ...levels.map((l) => l.quantities[0].quantity))
    : null;
  const available =
    quantity !== null &&
    quantity > 0 &&
    result.product.availableForSale &&
    variant.availability.availableForSale &&
    !variant.availability.currentlyNotInStock;
  return {
    resolved_code: canonicalCode,
    product: {
      id: result.product.id,
      product_id: result.product.id,
      title: result.product.title,
      handle: result.product.handle,
      fixture: false,
      image: result.product.featuredImage,
      variants: [
        {
          id: variant.id,
          variant_id: variant.id,
          sku: variant.identifiers.sku ?? "",
          locations: levels.map((l) => ({
            label: l.location.name,
            zone: "",
            aisle: null,
            side: null,
          })),
        },
      ],
    },
    selected_variant: variant.id,
    campaign_key: null,
    destination: "product",
    availability: {
      checked_at: new Date().toISOString(),
      source: "shopify",
      variants: [
        { id: variant.id, title: variant.title, available, quantity, price },
      ],
    },
  };
}
