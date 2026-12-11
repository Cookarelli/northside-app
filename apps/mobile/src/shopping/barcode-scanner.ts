/** Camera formats for the customer Scan tab. Product QR payloads go through the same exact barcode lookup. */
export const RETAIL_BARCODE_FORMATS = [
  "upc_a",
  "upc_e",
  "ean13",
  "ean8",
  "code128",
  "qr",
] as const;
export function isRetailBarcodeFormat(
  format: string,
): format is (typeof RETAIL_BARCODE_FORMATS)[number] {
  return (RETAIL_BARCODE_FORMATS as readonly string[]).includes(format);
}

/** The measured scroll viewport already excludes the safe area, header and tab bar. */
export function barcodePreviewHeight(viewport: number, top: number) {
  return Math.max(0, Math.min(420, Math.floor(viewport - top - 16)));
}

/** Northside prints this exact URL as the Shopify variant barcode on slab labels. */
export function slabVariant(code: string, format?: string) {
  if (format !== "qr" || code !== code.trim()) return null;
  const match = /^https:\/\/northsidecollectibles\.com\/pages\/slab-scan#([1-9]\d{1,19})$/.exec(code);
  return match ? "gid://shopify/ProductVariant/" + match[1] : null;
}
