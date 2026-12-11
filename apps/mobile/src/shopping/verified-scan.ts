import {
  barcodeCandidates,
  isProductBarcode,
} from "../../../../packages/customer-contracts/src/native-scan";
import { slabVariant } from "./barcode-scanner";
import { MobileFailure } from "../api/client";

/** The old preview backend accepts the exact canonical Shopify barcode.
 * Decoded input stays separate; never send expanded UPC-E as UPC-E. */
export function verifiedScanAddInput(
  raw: string,
  format: string | undefined,
  barcode: string | null,
  variantId?: string,
) {
  const slab = slabVariant(raw, format);
  if (slab && slab === variantId && raw === barcode) return { code: raw, format: "qr" as const };
  if (
    !barcode ||
    !isProductBarcode(barcode) ||
    !barcodeCandidates(raw, format).includes(barcode)
  )
    throw new MobileFailure("missing_or_unverified_variant");
  return { code: barcode, format: "code128" as const };
}
