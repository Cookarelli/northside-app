import type { Connection } from "./commerce";

type Collection = { handle: string; title: string };
const normalized = (title: string) =>
  title.trim().toLowerCase().replace(/\s+/g, " ");

// Merchandising labels come from published Shopify collections, never a guessed date or price.
export function homeCollections(collections: Collection[]) {
  return {
    featured: collections.find((c) =>
      [
        "featured",
        "featured products",
        "staff picks",
        "staff favorites",
      ].includes(normalized(c.title)),
    ),
    releases: collections.find((c) =>
      ["new releases", "new arrivals", "latest releases"].includes(
        normalized(c.title),
      ),
    ),
  };
}

export async function discoverHomeCollections(
  initial: Connection<Collection>,
  next: (after: string) => Promise<Connection<Collection>>,
  maxPages = 8,
) {
  let page = initial;
  const collections = [...initial.nodes];
  const cursors = new Set<string>();
  for (let count = 1; page.pageInfo.hasNextPage; count++) {
    const selected = homeCollections(collections);
    if ((selected.featured && selected.releases) || count >= maxPages) break;
    const cursor = page.pageInfo.endCursor;
    if (!cursor || cursors.has(cursor))
      throw Error("Collection pagination unavailable");
    cursors.add(cursor);
    page = await next(cursor);
    collections.push(...page.nodes);
  }
  return {
    ...homeCollections(collections),
    complete: !page.pageInfo.hasNextPage,
  };
}
