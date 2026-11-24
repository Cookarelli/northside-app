import { expect, it, jest } from "@jest/globals";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";
import { MOBILE_CONTRACT_VERSION } from "@northside/customer-contracts/mobile";
import type { MobileProduct } from "@northside/customer-contracts/mvp";
import { MobileApi } from "../src/api/client";
import RootLayout from "../src/app/_layout";
import TabLayout from "../src/app/(tabs)/_layout";
import Home from "../src/app/(tabs)/index";
import Privacy from "../src/app/privacy";
import Product from "../src/app/product/[handle]";
import { MvpProvider } from "../src/mvp/Provider";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: { mobile: { variant: "production", guestRelease: true } },
    },
  },
}));

const mockOpenBrowser = jest.fn(async (_url: string) => ({ type: "cancel" }));
jest.mock("expo-web-browser", () => ({
  ...jest.requireActual<typeof import("expo-web-browser")>("expo-web-browser"),
  openBrowserAsync: (url: string) => mockOpenBrowser(url),
}));

const PrivateScreen = () => <Text>Private screen opened</Text>;
const routes = {
  _layout: RootLayout,
  "(tabs)/_layout": TabLayout,
  "(tabs)/index": Home,
  "(tabs)/shop": () => <Text>Public shop opened</Text>,
  "(tabs)/scan": PrivateScreen,
  "(tabs)/wallet": PrivateScreen,
  "(tabs)/account": PrivateScreen,
  "account/my-cards": PrivateScreen,
  "my-cards/index": PrivateScreen,
  "auth/return": PrivateScreen,
  "service-requests": PrivateScreen,
  "shop-cart": PrivateScreen,
  events: () => <Text>Public events opened</Text>,
  privacy: Privacy,
  "product/[handle]": Product,
};

it("shows guest Home with Shop, Events, and the website action", async () => {
  await renderRouter(routes, { initialUrl: "/" });
  expect(
    screen.getByText(/Browse products and events in the app/),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Visit Northside’s website" }),
  ).toBeVisible();
  expect(screen.getByText("Shop")).toBeVisible();
  expect(screen.getByText("Open events")).toBeVisible();
  for (const privateLabel of [
    "Scan",
    "Wallet",
    "Account",
    "Find a card",
    "Your Northside wallet",
    "Your collecting journey",
  ]) {
    expect(screen.queryByText(privateLabel)).toBeNull();
  }
});

it.each([
  ["/shop", "Public shop opened"],
  ["/events", "Public events opened"],
])("opens %s signed out", async (initialUrl, label) => {
  await renderRouter(routes, { initialUrl });
  expect(screen.getByText(label)).toBeVisible();
});

it("shows the official privacy policy and Home without private guest actions", async () => {
  await renderRouter(routes, { initialUrl: "/privacy" });
  expect(screen.getByText("Back to Home")).toBeVisible();
  expect(screen.queryByText("Back to Account")).toBeNull();
  expect(screen.queryByText(/Sign in|scanner|Android scanning/i)).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "Read Northside privacy policy" }),
  );
  expect(mockOpenBrowser).toHaveBeenCalledWith(
    "https://northsidecollectibles.com/policies/privacy-policy",
  );
});

const verifiedProductUrl =
  "https://9i3hnb-jw.myshopify.com/products/guest-product";

it.each([
  [
    null,
    "Shop on Northside’s website",
    "https://northsidecollectibles.com/collections/all",
  ],
  [verifiedProductUrl, "View product on our website", verifiedProductUrl],
])(
  "opens a verified guest product destination when Shopify returns %s",
  async (onlineStoreUrl, label, url) => {
    const price = { amountCents: 1500, currencyCode: "USD" } as const;
    const product: MobileProduct["product"] = {
      id: "gid://shopify/Product/1",
      handle: "guest-product",
      title: "Guest Product",
      description: "",
      productType: "Cards",
      publication: "published",
      availableForSale: true,
      featuredImage: null,
      minVariantPrice: price,
      selectedVariantId: null,
      productPath: "/shop/guest-product",
      onlineStoreUrl,
      variants: {
        after: null,
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [
          {
            id: "gid://shopify/ProductVariant/11",
            productId: "gid://shopify/Product/1",
            title: "Default Title",
            identifiers: { state: "not_provided", sku: null, barcode: null },
            price,
            availability: {
              state: "in_stock",
              availableForSale: true,
              currentlyNotInStock: false,
              quantityAvailable: 1,
            },
          },
        ],
      },
    };
    const api = new MobileApi(
      "https://api.northsidecollectibles.com",
      async (request) => {
        if (!String(request).endsWith("/catalog/guest-product"))
          return new Response(null, { status: 404 });
        const observedAt = Date.now();
        return new Response(
          JSON.stringify({
            contractVersion: MOBILE_CONTRACT_VERSION,
            kind: "product-detail",
            product,
            observedAt: new Date(observedAt).toISOString(),
            expiresAt: new Date(observedAt + 60_000).toISOString(),
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    );
    const ProductRoot = () => (
      <MvpProvider api={api}>
        <RootLayout />
      </MvpProvider>
    );
    await renderRouter(
      { ...routes, _layout: ProductRoot },
      { initialUrl: "/product/guest-product" },
    );
    const action = await screen.findByRole("button", { name: label });
    await fireEvent.press(action);
    expect(mockOpenBrowser).toHaveBeenCalledWith(url);
  },
);

it.each([
  "/scan",
  "/wallet",
  "/account",
  "/account/my-cards",
  "/my-cards",
  "/auth/return",
  "/service-requests",
  "/shop-cart",
])("redirects guest links for %s to Home", async (initialUrl) => {
  await renderRouter(routes, { initialUrl });
  expect(screen.queryByText("Private screen opened")).toBeNull();
  expect(
    screen.getByText(/Browse products and events in the app/),
  ).toBeVisible();
});
