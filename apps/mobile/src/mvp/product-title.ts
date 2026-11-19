import type { BrowseProduct } from "../private-preview/catalog";

const correctedTitles = new Map([
  ["gid://shopify/Product/15993232949617", "2023-24 MVP Hockey Retail Box"],
  [
    "gid://shopify/Product/15993233277297",
    "2023-24 Panini NBA Prizm Hanger Box",
  ],
]);
const exactCorrectedQueries = new Set(
  [...correctedTitles.values()].map((title) => title.toLowerCase()),
);

export function displayProductTitle({
  id,
  title,
}: Pick<BrowseProduct, "id" | "title">) {
  // These Shopify titles use an en dash in the leading season.
  return correctedTitles.has(id)
    ? title.replace(/^2023\u201324 /, "2023-24 ")
    : title;
}

export function catalogSearchQuery(query: string) {
  // The catalog matches the stored title as a substring.
  return exactCorrectedQueries.has(query.toLowerCase())
    ? query.replace(/^2023-24 /, "2023\u201324 ")
    : query;
}
