import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act } from "@testing-library/react-native";
import type { PresentCallbacks } from "@shopify/checkout-kit-react-native";
import { Stack } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { MOBILE_CONTRACT_VERSION } from "@northside/customer-contracts/mobile";
import type {
  ShopCartAction,
  ShoppingResponse,
} from "@northside/customer-contracts/shopping";
import type { MobileProduct } from "@northside/customer-contracts/mvp";
import { MobileApi } from "../src/api/client";
import Product from "../src/app/product/[handle]";
import Shop from "../src/app/(tabs)/shop";
import ShopCart from "../src/app/shop-cart";
import { nativeCartStorage } from "../src/shopping/native";
import { ShoppingProvider } from "../src/shopping/Provider";

const origin = "https://sandbox-api.example.test";
const checkoutUrl =
  "https://development-store.myshopify.com/checkouts/synthetic";
const shopHandle = "S".repeat(43);
const scanHandle = "X".repeat(43);
const variantId = "gid://shopify/ProductVariant/11" as const;
const product: MobileProduct["product"] = {
  id: "gid://shopify/Product/1",
  handle: "test-single",
  title: "Test Single",
  description: "Synthetic single for the phone flow.",
  productType: "Sports Cards",
  publication: "published",
  availableForSale: true,
  featuredImage: null,
  minVariantPrice: { amountCents: 1500, currencyCode: "USD" },
  selectedVariantId: variantId,
  productPath: "/shop/test-single",
  onlineStoreUrl: null,
  variants: {
    after: null,
    pageInfo: { hasNextPage: false, endCursor: null },
    nodes: [
      {
        productId: "gid://shopify/Product/1",
        id: variantId,
        title: "Base",
        identifiers: { state: "observed", sku: null, barcode: null },
        price: { amountCents: 1500, currencyCode: "USD" },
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

const mockValues = new Map<string, string>();
const mockProductDetail = { kind: "product-detail", product };
const mockCatalogPage = { products: [], categories: [], next: [] };
let mockApi: MobileApi;
let mockEnabled: boolean;
let mockCallbacks: PresentCallbacks;
const mockPresent = jest.fn<(url: string, handlers: PresentCallbacks) => void>(
  (_url, handlers) => {
    mockCallbacks = handlers;
  },
);
jest.mock("@shopify/checkout-kit-react-native", () => ({
  ShopifyCheckout: class {
    present = mockPresent;
    dismiss() {}
  },
}));
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { mobile: { shopCheckout: mockEnabled } } };
    },
  },
}));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA256" },
  digestStringAsync: async (_algorithm: string, value: string) =>
    jest
      .requireActual<typeof import("node:crypto")>("node:crypto")
      .createHash("sha256")
      .update(value)
      .digest("hex"),
}));
jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  isAvailableAsync: async () => true,
  getItemAsync: async (key: string) => mockValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockValues.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockValues.delete(key);
  },
}));

const mockAuth = {
  shoppingIdentity: () => "signed_out",
  shopStoragePrincipal: () => "guest",
  shopCartOn: (
    api: MobileApi,
    action: ShopCartAction,
    handle?: string,
    signal?: AbortSignal,
  ) => api.shopCart(action, handle, undefined, signal),
};
jest.mock("../src/auth/Provider", () => ({
  useCustomerAuth: () => ({
    state: { status: "signed_out", busy: false },
    controller: mockAuth,
  }),
}));
jest.mock("../src/mvp/Provider", () => ({
  useMvp: () => ({ api: mockApi, active: true }),
  useResource: (_loader: unknown, key: string) => ({
    status: "ready",
    data: key.startsWith("test-single:") ? mockProductDetail : mockCatalogPage,
    reload() {},
  }),
}));

function Layout() {
  return (
    <ShoppingProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </ShoppingProvider>
  );
}
const routes = {
  _layout: Layout,
  shop: Shop,
  "product/[handle]": Product,
  "shop-cart": ShopCart,
};

function testProvider() {
  let version = 1;
  let stockedLine = false;
  let soldOut = false;
  let status: ShoppingResponse["checkoutStatus"];
  const commands: { action: ShopCartAction; handle: string | null }[] = [];
  const transport: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    expect(url.pathname).toBe("/api/mobile/v1/shop-cart");
    const action = JSON.parse(String(init?.body)) as ShopCartAction;
    const handle = new Headers(init?.headers).get(
      "X-Northside-Shopping-Session",
    );
    commands.push({ action, handle });
    if (action.action !== "start") expect(handle).toBe(shopHandle);
    if (action.action === "add_product") {
      expect(action).toEqual({
        action: "add_product",
        version,
        variantId,
        reviewedPriceCents: 1500,
      });
      stockedLine = true;
    }
    if (action.action === "checkout") {
      expect(action.version).toBe(version);
      status = "pending";
    }
    const confirmed = status === "confirmed";
    const subtotal = stockedLine && !confirmed ? 1500 : 0;
    const now = Date.now();
    const response: ShoppingResponse = {
      contractVersion: MOBILE_CONTRACT_VERSION,
      kind: "shopping",
      cart: {
        source: "shopify_cart",
        version: ++version,
        phase: "shopping",
        sample: false,
        lines: subtotal
          ? [
              {
                variantId,
                productId: product.id,
                title: product.title,
                variantTitle: "Base",
                quantity: 1,
                image: null,
                priceCents: 1500,
                lineTotalCents: 1500,
                availability: soldOut ? "unavailable" : "available",
              },
            ]
          : [],
        currency: "USD",
        paymentStatus: "unpaid",
        handoff: null,
        subtotalCents: subtotal,
        cost: {
          subtotalCents: subtotal,
          totalCents: subtotal,
          estimated: true,
          checkoutEnabled: !!subtotal && !soldOut,
        },
        observedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 60000).toISOString(),
      },
      ...(action.action === "start" ? { sessionToken: shopHandle } : {}),
      ...(action.action === "checkout" ? { checkoutUrl } : {}),
      ...(status ? { checkoutStatus: status } : {}),
      ...(confirmed ? { order: { name: "#TEST-101" } } : {}),
    };
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  mockApi = new MobileApi(origin, transport);
  return {
    commands,
    confirm: () => {
      status = "confirmed";
    },
    sellLastCopy: () => {
      soldOut = true;
    },
  };
}

beforeEach(() => {
  mockValues.clear();
  mockPresent.mockClear();
  mockEnabled = true;
});

async function startCheckout() {
  const button = await screen.findByRole("button", {
    name: "Continue to Shopify checkout",
  });
  await waitFor(() => expect(button).toBeEnabled());
  await fireEvent.press(button);
  await waitFor(() => expect(mockPresent).toHaveBeenCalledTimes(1));
}

it("keeps retail basket handles isolated across accounts and preview or online carts", async () => {
  const saved = nativeCartStorage(origin, "customer:one", "retail")!;
  await saved.set(scanHandle);
  expect(await saved.get()).toBe(scanHandle);
  expect(await nativeCartStorage(origin, "customer:two", "retail")!.get()).toBeNull();
  expect(await nativeCartStorage(origin, "customer:one", "scan")!.get()).toBeNull();
  expect(await nativeCartStorage(origin, "customer:one", "shop")!.get()).toBeNull();
});

describe("Shop checkout on the phone", () => {
  it("keeps separate carts and reopens the same checkout without ever treating dismissal as a paid order", async () => {
    const provider = testProvider();
    const scanStorage = nativeCartStorage(origin, "guest", "scan")!;
    await scanStorage.set(scanHandle);
    const first = await renderRouter(routes, {
      initialUrl: "/product/test-single",
    });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Add to cart" }),
    );
    await waitFor(() => expect(screen).toHavePathname("/shop-cart"));
    expect(
      screen.getByText(
        /Shopify checkout shows available shipping and pickup options/,
      ),
    ).toBeVisible();
    expect(screen.queryByText(/at the counter/)).toBeNull();
    await startCheckout();
    expect(mockPresent.mock.calls[0]?.[0]).toBe(checkoutUrl);
    await act(() => {
      mockCallbacks.onDismiss?.();
    });
    expect(
      await screen.findByText("Checkout closed. Your cart is saved."),
    ).toBeVisible();
    expect(screen.queryByText("Order confirmed")).toBeNull();
    expect(
      screen.getAllByRole("button", { name: "Check order status" }),
    ).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Refresh cart" })).toBeNull();

    const reopen = await screen.findByRole("button", {
      name: "Reopen Shopify checkout",
    });
    await waitFor(() => expect(reopen).toBeEnabled());
    await fireEvent.press(reopen);
    await waitFor(() => expect(mockPresent).toHaveBeenCalledTimes(2));
    expect(mockPresent.mock.calls[1]?.[0]).toBe(checkoutUrl);
    await act(() => {
      mockCallbacks.onComplete?.({} as never);
    });
    expect(screen.queryByText("Order confirmed")).toBeNull();
    await act(() => {
      mockCallbacks.onFail?.({} as never);
    });
    expect(screen.getByText("Checking your order with Shopify…")).toBeVisible();
    expect(screen.queryByText(/Shopify checkout couldn’t continue/)).toBeNull();
    provider.confirm();
    const status = screen.getByRole("button", { name: "Check order status" });
    await waitFor(() => expect(status).toBeEnabled());
    await fireEvent.press(status);
    expect(
      await screen.findByRole("header", { name: "Order confirmed" }),
    ).toBeVisible();
    expect(screen.getByText("Shopify order #TEST-101")).toBeVisible();
    expect(
      provider.commands.filter(({ action }) => action.action === "start"),
    ).toHaveLength(1);
    expect(await scanStorage.get()).toBe(scanHandle);
    expect(
      await nativeCartStorage(origin, "customer:another", "shop")!.get(),
    ).toBeNull();

    await first.unmount();
    await renderRouter(routes, { initialUrl: "/shop-cart" });
    expect(await screen.findByText("Shopify order #TEST-101")).toBeVisible();
    expect(
      provider.commands.filter(({ action }) => action.action === "start"),
    ).toHaveLength(1);
  });

  it("shows an unavailable line after the last copy sells during open checkout", async () => {
    const provider = testProvider();
    await renderRouter(routes, { initialUrl: "/product/test-single" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Add to cart" }),
    );
    await startCheckout();
    provider.sellLastCopy();
    await act(() => {
      mockCallbacks.onFail?.({} as never);
    });
    expect(
      await screen.findByText(
        "This item is no longer available for this checkout.",
      ),
    ).toBeVisible();
    expect(
      screen.getByText(/Shopify checkout couldn’t continue/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Reopen Shopify checkout" }),
    ).toBeDisabled();
    expect(screen.queryByText("Order confirmed")).toBeNull();
  });

  it("keeps the disabled checkout route and Shop entry behind the build gate", async () => {
    const provider = testProvider();
    mockEnabled = false;
    await renderRouter(routes, { initialUrl: "/shop-cart" });
    await waitFor(() => expect(screen).toHavePathname("/shop"));
    expect(screen.queryByRole("link", { name: "View cart" })).toBeNull();
    expect(provider.commands).toHaveLength(0);
  });

  it("opens the empty cart from Shop without creating a provider cart", async () => {
    const provider = testProvider();
    await renderRouter(routes, { initialUrl: "/shop" });
    await fireEvent.press(
      await screen.findByRole("link", { name: "View cart" }),
    );
    await waitFor(() => expect(screen).toHavePathname("/shop-cart"));
    expect(await screen.findByText("No items yet")).toBeVisible();
    expect(screen.getAllByText("No items yet")).toHaveLength(1);
    expect(screen.queryByText(/Reviewed subtotal/)).toBeNull();
    expect(provider.commands).toHaveLength(0);
  });
});
