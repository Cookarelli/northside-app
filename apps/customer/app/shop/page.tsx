import { entertainmentCollection } from "../../../../packages/customer-contracts/src/merchandising";
import { ShopPage } from "@/components/preview";
import { LiveShop } from "@/components/live-shop";
import { fixturesAllowed } from "@/lib/policy.mjs";
import { Suspense } from "react";
import { ShopLoading } from "@/components/shop-loading";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (fixturesAllowed(process.env)) return <ShopPage />;
  const params = await searchParams;
  const one = (key: string) =>
    typeof params[key] === "string" ? (params[key] as string) : undefined;
  return (
    <Suspense fallback={<ShopLoading />}>
      <LiveShop
        input={{
          q: one("q"),
          category: one("category"),
          collection: one("collection"),
          group:
            one("group") === entertainmentCollection
              ? entertainmentCollection
              : undefined,
          after: one("after"),
          collectionsAfter: one("collectionsAfter"),
        }}
        campaign={one("campaign")}
      />
    </Suspense>
  );
}
