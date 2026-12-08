import {
  barcodeCandidates,
  isProductBarcode,
  slabQrVariantId,
  slabQrSku,
} from "../../../../packages/customer-contracts/src/native-scan";
import { MobileFailure } from "../api/client";

/** The old preview backend accepts the exact canonical Shopify barcode.
 * Decoded input stays separate; never send expanded UPC-E as UPC-E. */
export function verifiedScanAddInput(
  raw: string,
  format: string | undefined,
  barcode: string | null,
  variantId?: string,
  sku?: string | null,
) {
  const slab = slabQrVariantId(raw);
  if (slabQrSku(raw)) {
    if (raw !== sku || !variantId)
      throw new MobileFailure("missing_or_unverified_variant");
    return { code: raw, format: "qr" as const };
  }
  if (slab) {
    if (slab !== variantId)
      throw new MobileFailure("missing_or_unverified_variant");
    return { code: raw, format: "qr" as const };
  }
  if (
    !barcode ||
    !isProductBarcode(barcode) ||
    !barcodeCandidates(raw, format).includes(barcode)
  )
    throw new MobileFailure("missing_or_unverified_variant");
  return { code: barcode, format: "code128" as const };
}
