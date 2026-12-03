import "server-only";
import {
  barcodeCandidates,
  isProductBarcode,
} from "../../../../../packages/customer-contracts/src/native-scan";
import { MOBILE_CONTRACT_VERSION } from "../../../../../packages/customer-contracts/src/mobile";
import {
  activeItemScanSchema,
  mobileProductSchema,
} from "../../../../../packages/customer-contracts/src/mvp";
import { adminQuery, type AdminScanDiagnostic } from "../admin-shopify";
import { cents, required } from "../shopify-config";
import { AccessError } from "../security";
import { storefront, type Query } from "../storefront";
import { approvedCollection, projectCatalogProduct } from "./catalog";
import { approvedNativeScan } from "./approved-native-catalog";

const SCAN_VARIANTS = `query ActiveScanVariants($search:String!,$after:String) {
  shop {currencyCode}
  productVariants(first:25,query:$search,after:$after) {
    nodes {id title price product {id title status}
      barcodes(first:20) {nodes {value} pageInfo {hasNextPage}}}
    pageInfo {hasNextPage endCursor}
  }
}`;
const visibleVariantQuery = (
  approvalFields: string,
) => `query NativeScannedVariant($id:ID!) {
  node(id:$id) {... on ProductVariant {
    id title sku barcode availableForSale currentlyNotInStock price {amount currencyCode}
    product {id handle title description productType publishedAt availableForSale
      featuredImage {url altText} priceRange {minVariantPrice {amount currencyCode}}
      ${approvalFields}}
  }}
}`;
const VISIBLE_VARIANT = visibleVariantQuery("");
const APPROVED_VISIBLE_VARIANT = visibleVariantQuery(
  "collections(first:100) {nodes {handle} pageInfo {hasNextPage}}",
);

type Claim = {
  id: string;
  title: string;
  price: string;
  product: { id: string; title: string; status: string };
  barcodes: { nodes: { value: string }[]; pageInfo: { hasNextPage: boolean } };
};
type ClaimsPage = {
  shop: { currencyCode: string };
  productVariants: {
    nodes: Claim[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};
type RawProduct = Parameters<typeof projectCatalogProduct>[0];
type StorefrontVariant = RawProduct["variants"]["nodes"][number] & {
  product: Omit<RawProduct, "variants">;
};

async function activeClaim(candidates: string[], query: Query) {
  const terms = candidates.map((value) => {
    const literal = value.replace(/(["\\:()])/g, "\\$1");
    return `barcode:"${literal}"`;
  });
  const search = `product_status:active AND (${terms.join(" OR ")})`;
  const seen = new Set<string>();
  let after: string | null = null;
  let match: { claim: Claim; barcode: string; currency: string } | undefined;
  do {
    const page: ClaimsPage = await query<ClaimsPage>(SCAN_VARIANTS, {
      search,
      after,
    });
    const { nodes, pageInfo } = page.productVariants;
    if (!Array.isArray(nodes) || typeof pageInfo?.hasNextPage !== "boolean")
      throw new AccessError(503, "invalid_provider_data");
    for (const claim of nodes) {
      if (claim.product.status !== "ACTIVE") continue;
      if (
        !Array.isArray(claim.barcodes?.nodes) ||
        claim.barcodes.pageInfo?.hasNextPage !== false
      )
        throw new AccessError(503, "invalid_provider_data");
      const barcode = candidates.find((value) =>
        claim.barcodes.nodes.some((b) => b.value === value),
      );
      if (!barcode) continue;
      if (match && match.claim.id !== claim.id)
        throw new AccessError(400, "ambiguous_scan");
      match = { claim, barcode, currency: page.shop.currencyCode };
    }
    if (!pageInfo.hasNextPage) break;
    after = pageInfo.endCursor;
    if (!after || seen.has(after))
      throw new AccessError(503, "invalid_provider_data");
    seen.add(after);
  } while (after);
  if (!match) throw new AccessError(404, "not_found");
  return match;
}

async function lookupCatalogScan(
  code: string,
  format?: string,
  publicQuery?: Query,
  admin?: Query,
  observe?: AdminScanDiagnostic,
  approval?: string,
) {
  if (format === "qr" || /^https?:/i.test(code)) {
    if (approval) throw new AccessError(400, "unsupported_qr");
    return approvedNativeScan(code, format, publicQuery);
  }
  if (!isProductBarcode(code)) throw new AccessError(400, "invalid_request");
  let candidates: string[];
  try {
    candidates = barcodeCandidates(code, format);
  } catch {
    throw new AccessError(400, "invalid_request");
  }
  const { claim, barcode, currency } = await activeClaim(
    candidates,
    admin ?? (await adminQuery("2026-10", observe)),
  );
  const { node } = await (publicQuery ?? storefront())<{
    node: StorefrontVariant | null;
  }>(approval ? APPROVED_VISIBLE_VARIANT : VISIBLE_VARIANT, { id: claim.id });
  const now = Date.now();
  const envelope = {
    contractVersion: MOBILE_CONTRACT_VERSION,
    observedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60000).toISOString(),
  };
  if (
    node &&
    (node.id !== claim.id ||
      node.product.id !== claim.product.id ||
      (node.barcode !== null &&
        !claim.barcodes.nodes.some((b) => b.value === node.barcode)))
  )
    throw new AccessError(503, "invalid_provider_data");
  const publishedAt = node?.product.publishedAt;
  if (
    node &&
    publishedAt !== null &&
    !Number.isFinite(Date.parse(publishedAt ?? ""))
  )
    throw new AccessError(503, "invalid_provider_data");
  if (!node || publishedAt === null || Date.parse(publishedAt!) > now) {
    if (approval) throw new AccessError(404, "not_found");
    return activeItemScanSchema.parse({
      ...envelope,
      kind: "active-item",
      product: {
        id: claim.product.id,
        title: claim.product.title,
        selectedVariantId: claim.id,
        variantTitle: claim.title,
        barcode,
        price: {
          amountCents: cents({ amount: claim.price, currencyCode: currency }),
          currencyCode: currency,
        },
      },
    });
  }
  if (
    approval &&
    !node.product.collections?.nodes.some(
      (collection) => collection.handle === approval,
    )
  )
    throw new AccessError(404, "not_found");
  // This projection describes the scanned variant. Price and app availability
  // come from Storefront; the exact matching barcode may be a Shopify alternate.
  const product = projectCatalogProduct(
    {
      ...node.product,
      variants: {
        nodes: [{ ...node, barcode }],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    },
    undefined,
    claim.id,
  );
  return mobileProductSchema.parse({
    ...envelope,
    kind: "product-detail",
    product,
  });
}

/** The counter uses the same published collection and exact barcode proof as the iPhone catalog. */
export async function lookupCounterCatalogScan(
  code: string,
  format?: string,
  publicQuery?: Query,
  admin?: Query,
  approval = approvedCollection(),
) {
  if (approval !== "northside-app-catalog") throw new AccessError(503, "not_configured");
  const result = await lookupCatalogScan(code, format, publicQuery, admin, undefined, approval);
  if (result.kind !== "product-detail") throw new AccessError(404, "not_found");
  const variant = result.product.variants.nodes.find(v => v.id === result.product.selectedVariantId);
  if (!variant || variant.identifiers.state !== "observed" || !variant.identifiers.barcode)
    throw new AccessError(503, "invalid_provider_data");
  return { result, variant, canonicalCode: variant.identifiers.barcode };
}

export async function lookupActiveScan(
  code: string,
  format?: string,
  publicQuery?: Query,
  admin?: Query,
  observe?: AdminScanDiagnostic,
) {
  return lookupCatalogScan(code, format, publicQuery, admin, observe);
}

function productionGuestScanCollection() {
  if (
    process.env.NORTHSIDE_MOBILE_ENVIRONMENT !== "production" ||
    process.env.NORTHSIDE_FIXTURES !== "0"
  )
    throw new AccessError(503, "not_configured");
  const approval = approvedCollection();
  required("SHOPIFY_STOREFRONT_PRIVATE_TOKEN");

  const mode = process.env.SHOPIFY_ADMIN_AUTH_MODE;
  if (mode === "installed_oauth") {
    const expiry = Date.parse(required("SHOPIFY_ADMIN_TOKEN_EXPIRES_AT"));
    if (!Number.isFinite(expiry) || expiry < Date.now() + 60000)
      throw new AccessError(503, "not_configured");
    required("SHOPIFY_ADMIN_ACCESS_TOKEN");
  } else {
    if (
      mode !== "same_org_client_credentials" ||
      process.env.SHOPIFY_SAME_ORG_CONFIRMED !== "true"
    )
      throw new AccessError(503, "not_configured");
    required("SHOPIFY_APP_CLIENT_ID");
    required("SHOPIFY_APP_CLIENT_SECRET");
  }
  return approval;
}

export function productionGuestScanConfigured() {
  try {
    productionGuestScanCollection();
    return true;
  } catch {
    return false;
  }
}

export async function lookupApprovedGuestScan(
  code: string,
  format?: string,
  publicQuery?: Query,
  admin?: Query,
  observe?: AdminScanDiagnostic,
) {
  return lookupCatalogScan(
    code,
    format,
    publicQuery,
    admin,
    observe,
    productionGuestScanCollection(),
  );
}

export async function lookupCartScan(
  code: string,
  format?: string,
  query?: Query,
  admin?: Query,
) {
  const result = await lookupActiveScan(code, format, query, admin);
  if (result.kind === "active-item")
    throw new AccessError(409, "quantity_unavailable");
  return result;
}
