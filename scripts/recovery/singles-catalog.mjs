// This public API enforces collection membership, publication and verified arrival
// tags. The in-store catalog has no equivalent merchandising feed.
const catalogURL = "https://api.northsidecollectibles.com/api/mobile/v1/catalog";
export const singlesFeed = "singles-new-arrivals";

async function read(url, signal, kind) {
  const response = await fetch(url, {
    method: "GET", signal, cache: "no-store", redirect: "error", credentials: "omit",
    headers: { accept: "application/json" },
  });
  if (response.status !== 200) throw new Error("Public catalog unavailable");
  const data = await response.json();
  if (data?.contractVersion !== "northside.mobile.v1" || data.kind !== kind ||
      !(Date.parse(data.expiresAt) > Date.now())) throw new Error("Invalid public catalog");
  return data;
}

function published(product) {
  return product?.publication === "published" && /^gid:\/\/shopify\/Product\/\d+$/.test(product.id) &&
    typeof product.handle === "string" && /^[a-z0-9-]{1,150}$/.test(product.handle);
}

export async function readSingles(params, signal) {
  if (params.feed !== singlesFeed) throw new Error("Unexpected feed");
  const url = new URL(catalogURL);
  url.searchParams.set("feed", singlesFeed);
  for (const field of ["q", "category", "after"]) {
    if (params[field] != null) url.searchParams.set(field, params[field]);
  }
  const page = await read(url, signal, "catalog");
  if (!Array.isArray(page.products) || page.products.length > 12 ||
      !page.products.every(published) || typeof page.pageInfo?.hasNextPage !== "boolean") {
    throw new Error("Invalid Singles page");
  }
  return page;
}

// Detail links contain only a handle, even when opened directly. Keep successful
// POS responses. If POS has no detail, verify membership in the current public
// feed before reading a public detail. Never expand this to the general catalog.
export async function productWithSinglesFallback(params, signal, readPos) {
  try {
    return await readPos(params, signal);
  } catch (original) {
    if (signal.aborted || typeof params.handle !== "string" || !/^[a-z0-9-]{1,150}$/.test(params.handle)) throw original;
    // Put a short ceiling on extra work for unrelated POS errors.
    const lookup = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
    const seen = new Set();
    let after;
    for (let page = 0; page < 8; page++) {
      const data = await readSingles({ feed: singlesFeed, after }, lookup).catch(() => { throw original; });
      const item = data.products.find(p => p.handle === params.handle);
      if (item) {
        const url = new URL(catalogURL + "/" + item.handle);
        if (params.after) url.searchParams.set("after", params.after);
        const detail = await read(url, lookup, "product-detail").catch(() => { throw original; });
        if (!published(detail.product) || detail.product.id !== item.id ||
            detail.product.handle !== item.handle || !(Date.parse(data.expiresAt) > Date.now())) throw original;
        return detail;
      }
      after = data.pageInfo.endCursor;
      if (!data.pageInfo.hasNextPage || !after || seen.has(after)) break;
      seen.add(after);
    }
    throw original;
  }
}
