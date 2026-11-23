import {
  entertainmentFranchises,
  type CatalogInput,
  type MobileCatalog,
} from "@northside/customer-contracts/mvp";
import { MobileFailure } from "../api/client";
import type { BrowseApi, BrowseProduct } from "../private-preview/catalog";

export type CategoryFilter = {
  label: string;
  values: string[];
};

export type CategoryGroup = {
  label: string;
  options: CategoryFilter[];
};

const sportCategories = [
  "Baseball",
  "Basketball",
  "Football",
  "Hockey",
  "Soccer",
];
const formats = ["Hobby", "Retail"];
const entertainment = "Entertainment";
export const entertainmentFilter: CategoryFilter = {
  label: "Entertainment categories",
  values: [entertainment, ...entertainmentFranchises],
};

export function catalogCategoryLabel(value: string) {
  if (/^NASCAR \([A-Z0-9]{24}\)$/.test(value)) return "NASCAR";
  if (/^Star Wars\\?, UFC\\?, Other\.{0,2}$/.test(value))
    return "Star Wars, UFC, Other";
  return value;
}

export function categoryGroups(values: string[]) {
  const remaining = new Set(values);
  const groups: CategoryGroup[] = [];
  for (const sport of sportCategories) {
    const formatsInCatalog = formats
      .map((format) => `${sport} ${format}`)
      .filter((value) => remaining.has(value));
    if (!formatsInCatalog.length) continue;

    const all = [sport, ...formatsInCatalog].filter((value) =>
      remaining.delete(value),
    );
    groups.push({
      label: sport,
      options: [
        { label: `All ${sport}`, values: all },
        ...formatsInCatalog.map((value) => ({ label: value, values: [value] })),
      ],
    });
  }

  const franchises = entertainmentFranchises.filter((value) =>
    remaining.delete(value),
  );
  if (franchises.length) {
    groups.push({
      label: entertainment,
      options: [
        {
          label: entertainmentFilter.label,
          values: remaining.delete(entertainment)
            ? [entertainment, ...franchises]
            : franchises,
        },
        ...franchises.map((value) => ({ label: value, values: [value] })),
      ],
    });
  }

  const byLabel = new Map<string, CategoryFilter>();
  for (const value of remaining) {
    const label = catalogCategoryLabel(value);
    const existing = byLabel.get(label);
    if (existing) existing.values.push(value);
    else byLabel.set(label, { label, values: [value] });
  }
  return {
    groups,
    options: [...byLabel.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    ),
  };
}

export type CategoryPage = readonly (string | null | undefined)[];

export async function readShopPage(
  api: BrowseApi,
  input: Pick<CatalogInput, "q" | "feed">,
  values: string[],
  after: CategoryPage,
  signal: AbortSignal,
) {
  // Each exact category keeps its own backend cursor. An exhausted category
  // is skipped on forward navigation but its prior pages remain reachable.
  const categories = values.length ? values : [undefined];
  const results = await Promise.all(
    categories.map((category, index) => {
      const cursor = after[index];
      if (cursor === null) return null;
      return api.catalog({ ...input, category, after: cursor }, signal);
    }),
  );
  const pages = results.filter((page) => page !== null);
  const first = pages[0];
  if (!first) throw new MobileFailure("invalid_response");

  const products = new Map<string, BrowseProduct>();
  let oldest: MobileCatalog | undefined;
  for (const page of pages) {
    if (
      page.kind === "catalog" &&
      (!oldest || page.expiresAt < oldest.expiresAt)
    )
      oldest = page;
    for (const product of page.products) products.set(product.id, product);
  }

  return {
    ...(oldest
      ? { observedAt: oldest.observedAt, expiresAt: oldest.expiresAt }
      : {}),
    kind: first.kind,
    products: [...products.values()],
    categories: [...new Set(pages.flatMap((page) => page.categories))],
    next: results.map((page) =>
      page?.pageInfo.hasNextPage ? page.pageInfo.endCursor : null,
    ),
  };
}
