import {
  entertainmentCollection,
  entertainmentFranchises,
} from "../../../packages/customer-contracts/src/merchandising";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CatalogPhoto } from "./catalog-photo";
import {
  formatMoney,
  shopLink,
  type Browse,
  type Merchandise,
} from "@/lib/commerce";
import { browse, storefront } from "@/lib/server/storefront";
import { basketballCartEnabled } from "@/lib/approved-basketball-sales";
export function ProductImage({ product }: { product: Merchandise }) {
  return (
    <CatalogPhoto featuredImage={product.featuredImage} title={product.title} />
  );
}
export async function LiveShop({
  input,
  campaign,
}: {
  input: Browse;
  campaign?: string;
}) {
  const entertainment = input.group === entertainmentCollection;
  const data = await Promise.resolve()
    .then(() => browse(storefront(), input))
    .catch(() => null);
  return (
    <>
      <div className="intro">
        <p className="eyebrow">THE CARD SHOP</p>
        <h1>Make room for your next find.</h1>
        <p>
          {basketballCartEnabled
            ? "Browse Northside’s published online collection. Selected basketball products are available to purchase."
            : "Browse Northside’s published online collection. Purchases are not open yet."}
        </p>
      </div>
      {data &&
        process.env.COMMERCE_DATABASE_URL &&
        process.env.APP_ORIGIN &&
        campaign &&
        /^[A-Za-z0-9_-]{22,64}$/.test(campaign) && (
          <section className="notice">
            <h2>Remember this campaign?</h2>
            <p>
              With your permission, we can remember which Northside campaign
              brought you here for 30 days. This is optional.
            </p>
            <form method="post" action="/api/commerce/campaign">
              <input type="hidden" name="ref" value={campaign} />
              <button className="button" name="consent" value="yes">
                Allow campaign measurement
              </button>
              <button name="consent" value="no">
                Continue without measurement
              </button>
            </form>
          </section>
        )}
      <form className="shop-tools" action="/shop">
        <label className="search">
          Search all products
          <input
            name="q"
            defaultValue={input.q}
            maxLength={100}
            placeholder="Search the collection…"
          />
        </label>
        <label>
          {entertainment ? "Entertainment category" : "Category"}
          <select name="category" defaultValue={input.category || ""}>
            <option value="">All categories</option>
            {!entertainment &&
              ["Baseball", "Basketball", "Football", "Supplies"].map(
                (category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ),
              )}
            <optgroup label="Entertainment">
              {entertainmentFranchises.map((franchise) => (
                <option key={franchise} value={franchise}>
                  {franchise}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        {entertainment && (
          <input type="hidden" name="group" value={entertainmentCollection} />
        )}
        {input.collection && !input.q && !entertainment && (
          <input type="hidden" name="collection" value={input.collection} />
        )}
        <button className="button">Apply</button>
        <Link className="back" href="/shop">
          Clear
        </Link>
      </form>
      {input.q && input.collection && (
        <p>Search results cover all collections.</p>
      )}
      {data ? (
        <>
          <nav className="collection-links" aria-label="Collections">
            <Link href={shopLink({ category: input.category })}>
              All collections
            </Link>
            <Link
              href={shopLink({ group: entertainmentCollection })}
              aria-current={entertainment ? "page" : undefined}
            >
              Entertainment
            </Link>
            {data.collections.nodes
              .filter((c) => c.handle !== entertainmentCollection)
              .map((c) => (
                <Link
                  aria-current={
                    c.handle === input.collection && !input.q
                      ? "page"
                      : undefined
                  }
                  key={c.handle}
                  href={shopLink({
                    collection: c.handle,
                    category: input.category,
                  })}
                >
                  {c.title}
                </Link>
              ))}
          </nav>
          {data.collections.pageInfo.hasNextPage && (
            <Link
              className="back"
              href={shopLink({
                ...input,
                collectionsAfter: data.collections.pageInfo.endCursor!,
              })}
            >
              More collections →
            </Link>
          )}
          {input.collectionsAfter && (
            <Link
              className="back"
              href={shopLink({ ...input, collectionsAfter: undefined })}
            >
              First collections
            </Link>
          )}
          {data.products.nodes.length ? (
            <div className="product-grid">
              {data.products.nodes.map((p) => (
                <Link
                  className="product"
                  key={p.id}
                  href={`/shop/${p.handle}?back=${encodeURIComponent(shopLink(input))}`}
                  prefetch={false}
                >
                  <ProductImage product={p} />
                  <div className="product-copy">
                    <small>{p.productType || "Collectibles"}</small>
                    <h2>{p.title}</h2>
                    <p className="ns-card-price">
                      From {formatMoney(p.priceRange.minVariantPrice)}
                    </p>
                    <small className="ns-availability">
                      {p.availableForSale
                        ? "Available online"
                        : "Currently unavailable"}
                    </small>
                    <span className="ns-card-action">
                      View product <ArrowUpRight size={18} aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">
              <h2>No published products found</h2>
              <p>
                Try another search or collection. Products that remain Draft are
                not shown here.
              </p>
            </div>
          )}
          <nav className="collection-links" aria-label="Product pages">
            {input.after && (
              <Link href={shopLink({ ...input, after: undefined })}>
                First page
              </Link>
            )}
            {data.products.pageInfo.hasNextPage && (
              <Link
                href={shopLink({
                  ...input,
                  after: data.products.pageInfo.endCursor!,
                })}
              >
                Next page →
              </Link>
            )}
          </nav>
        </>
      ) : (
        <div className="empty" role="status">
          <h2>Catalog unavailable</h2>
          <p>
            Shopify is awaiting connection or could not be reached. Draft
            products remain unchanged. Please try again later.
          </p>
        </div>
      )}
    </>
  );
}
