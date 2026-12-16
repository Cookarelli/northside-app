import { sampleAccountTerms, sampleTermsDocuments } from "./fixtures/account-terms";
import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { act, render } from "@testing-library/react-native";
import { createElement } from "react";
import {
  renderRouter,
  screen,
  fireEvent,
  waitFor,
} from "expo-router/testing-library";
import { AppState, Platform, type AppStateStatus } from "react-native";
import * as WebBrowser from "expo-web-browser";
import RootLayout from "../src/app/_layout";
import TabLayout from "../src/app/(tabs)/_layout";
import Home from "../src/app/(tabs)/index";
import Shop from "../src/app/(tabs)/shop";
import Scan from "../src/app/(tabs)/scan";
import Wallet from "../src/app/(tabs)/wallet";
import Account from "../src/app/(tabs)/account";
import MyCards from "../src/app/account/my-cards";
import Product from "../src/app/product/[handle]";
import Privacy from "../src/app/privacy";
import Events from "../src/app/events";
import { MvpProvider } from "../src/mvp/Provider";
import { categoryGroups } from "../src/mvp/catalog-filters";
import { MobileApi } from "../src/api/client";
import { MobileFailure } from "../src/api/client";
import { AuthController, type AuthPorts } from "../src/auth/controller";
import * as native from "../src/auth/native";
import * as controls from "../src/components/Controls";
import { MOBILE_CONTRACT_VERSION as contractVersion } from "@northside/customer-contracts/mobile";
import type {
  ShoppingAction,
  ShoppingCart,
} from "@northside/customer-contracts/shopping";
import {
  tradeNight,
  type MobileProduct,
  type PublicEventsFeed,
} from "@northside/customer-contracts/mvp";
import * as barcodeCamera from "../src/shopping/BarcodeCamera";
import { CartView } from "../src/shopping/CartView";
import { ShoppingController } from "../src/shopping/controller";

let mockPermission = {
  granted: true,
  canAskAgain: true,
  status: "granted",
  expires: "never",
};
let mockExpoConfig: {
  extra: {
    mobile: {
      apiOrigin: string;
      variant: string;
      authApiOrigin?: string;
      authReturnUri?: string;
      guestRelease?: boolean;
      guestScanStockCamera?: boolean;
      nativeStore?: boolean;
      internalWalletQa?: boolean;
      internalCounterQa?: boolean;
    };
  };
} | null = null;
let mockExecutionEnvironment = "standalone";
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() { return mockExpoConfig; },
    platform: { ios: { buildNumber: "10" } },
    get executionEnvironment() { return mockExecutionEnvironment; },
  },
}));
const mockLenses = jest.fn<
  () => Promise<{ deviceType: string; localizedName: string }[]>
>(async () => []);
const cameraCaps = {
  hasTorch: true,
  isTorchAvailable: true,
  visibleRegion: { x: 0, y: 0.2, width: 1, height: 0.6 },
  minZoomFactor: 1,
  maxZoomFactor: 16,
  maxAvailableZoomFactor: 16,
  currentZoomFactor: 1,
  actualFormatWidth: 1920,
  actualFormatHeight: 1080,
  deviceType: "AVCaptureDeviceTypeBuiltInWideAngleCamera",
  continuousAutoFocusSupported: true,
  continuousAutoExposureSupported: true,
};
const mockAndroidTorch = jest.fn<() => Promise<boolean>>(async () => true);
const mockPrepareCamera = jest.fn<() => Promise<typeof cameraCaps>>(
  async () => cameraCaps,
);
jest.mock("../src/shopping/camera-capabilities", () => ({
  ...jest.requireActual<typeof import("../src/shopping/camera-capabilities")>(
    "../src/shopping/camera-capabilities",
  ),
  prepareBarcodeCamera: () => mockPrepareCamera(),
  androidTorchAvailable: () => mockAndroidTorch(),
  androidZoomLimit: async () => 8,
}));
const mockRequest = jest.fn<() => Promise<typeof mockPermission>>(
  async () => mockPermission,
);
const mockGetPermission = jest.fn<() => Promise<typeof mockPermission>>(
  async () => mockPermission,
);
jest.mock("expo-camera", () => {
  const React = jest.requireActual<typeof import("react")>("react"),
    RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [
      mockPermission,
      mockRequest,
      mockGetPermission,
    ],
    CameraView: React.forwardRef(function MockCameraView(props: object, ref) {
      React.useImperativeHandle(ref, () => ({
        getAvailableLensesAsync: mockLenses,
      }));
      return React.createElement(RN.View, props);
    }),
  };
});
const customerId = "11111111-1111-4111-8111-111111111111";
const opaque = "A".repeat(43);
function product(): MobileProduct["product"] {
  return {
    id: "gid://shopify/Product/1",
    handle: "synthetic-item",
    title: "Synthetic Approved Card",
    description: "Synthetic test product only.",
    productType: "Sports Cards",
    publication: "published",
    availableForSale: true,
    featuredImage: null,
    minVariantPrice: { amountCents: 1234, currencyCode: "USD" },
    variants: {
      after: null,
      nodes: [
        {
          id: "gid://shopify/ProductVariant/11",
          productId: "gid://shopify/Product/1",
          title: "Base",
          identifiers: {
            state: "observed",
            sku: "SYNTHETIC",
            barcode: "036000291452",
          },
          price: { amountCents: 1234, currencyCode: "USD" },
          availability: {
            state: "unknown",
            availableForSale: true,
            currentlyNotInStock: false,
            quantityAvailable: null,
          },
        },
        {
          id: "gid://shopify/ProductVariant/12",
          productId: "gid://shopify/Product/1",
          title: "Parallel",
          identifiers: { state: "observed", sku: "TEST-2", barcode: null },
          price: { amountCents: 2000, currencyCode: "USD" },
          availability: {
            state: "unavailable",
            availableForSale: false,
            currentlyNotInStock: false,
            quantityAvailable: null,
          },
        },
      ],
      pageInfo: { hasNextPage: false, endCursor: null },
    },
    selectedVariantId: null,
    productPath: "/shop/synthetic-item",
    onlineStoreUrl: null,
  };
}
function harness(
  variant: "development" | "production" = "development",
  retail?: { nativeBasketEnabled?: boolean; sample?: boolean },
) {
  let offline = false,
    unknown: boolean | string = false,
    onlyRemainingVariant = false,
    currentCustomer = customerId,
    appState = "",
    walletUnavailable = false, termsRequired = false;
  const absolute = new Date(Date.now() + 3600000).toISOString();
  let events: Extract<PublicEventsFeed, { status: "ready" }>["items"] = [
    {
      id: customerId,
      slug: "synthetic-verified-event",
      title: "Synthetic verified event",
      description: "Only a test fixture",
      localDate: "2027-01-30",
      startsAt: null,
      dateLabel: "Saturday, January 30, 2027",
      location: null,
      artwork: null,
    },
  ];
  const scans: string[] = [];
  const shoppingActions: ShoppingAction[] = [];
  let shoppingCart: ShoppingCart = {
    version: 1,
    sample: retail ? retail.sample === true : true,
    phase: "shopping",
    lines: [],
    subtotalCents: 0,
    currency: "USD",
    paymentStatus: "unpaid",
    handoff: null,
  };
  let scanTransform = (value: ReturnType<typeof product>) => value;
  let shoppingOffline = false;
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
  const response = (v: unknown, status = 200) =>
    new Response(JSON.stringify(v), {
      status,
      headers: { "content-type": "application/json" },
    });
  const request = jest.fn<typeof fetch>(async (url, init) => {
    if (offline) throw Error("PRIVATE RAW NETWORK DETAIL");
    const u = new URL(String(url)),
      path = u.pathname,
      body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, string>)
        : undefined;
    if (path.endsWith("/shopping")) {
      if (shoppingOffline) throw Error("PRIVATE shopping transport detail");
      const action = JSON.parse(String(init?.body)) as ShoppingAction;
      shoppingActions.push(action);
      if (action.action === "add") {
        const quantity = (shoppingCart.lines[0]?.quantity ?? 0) + 1;
        shoppingCart = {
          ...shoppingCart,
          version: shoppingCart.version + 1,
          lines: [
            {
              variantId: action.variantId,
              productId: product().id,
              title: product().title,
              variantTitle: "Base",
              image: null,
              priceCents: 1234,
              quantity,
            },
          ],
          subtotalCents: quantity * 1234,
        };
      }
      if (action.action === "set")
        shoppingCart = {
          ...shoppingCart,
          version: shoppingCart.version + 1,
          lines: action.quantity
            ? [{ ...shoppingCart.lines[0], quantity: action.quantity }]
            : [],
          subtotalCents: action.quantity * 1234,
        };
      if (action.action === "ready")
        shoppingCart = {
          ...shoppingCart,
          version: shoppingCart.version + 1,
          phase: "ready_for_staff",
          handoff: {
            reference: "R".repeat(43),
            barcodeReference: "0012345678901234",
            expiresAt: Date.now() + 600000,
          },
        };
      if (action.action === "cancel")
        shoppingCart = {
          ...shoppingCart,
          version: shoppingCart.version + 1,
          phase: "shopping",
          handoff: null,
        };
      return response({
        contractVersion,
        kind: "shopping",
        cart: shoppingCart,
        ...(action.action === "start" ? { sessionToken: "S".repeat(43) } : {}),
      });
    }
    if (path.endsWith("/events"))
      return response({
        contractVersion,
        kind: "public-events",
        status: "ready",
        tradeNight,
        items: events,
      });
    if (path.endsWith("/info"))
      return response({
        contractVersion,
        kind: "customer-info",
        store: {
          name: "Northside Collectibles",
          website: "https://www.northsidecollectibles.com/",
          address: "Synthetic test address",
          hours: ["Synthetic test hours"],
          phone: null,
        },
        links: {
          privacy: "https://stage.example.test/privacy",
          deletion: "https://stage.example.test/delete",
          support: "https://stage.example.test/support",
        },
        events: {
          status: "ready",
          items: [
            {
              id: customerId,
              title: "Legacy info event",
              description: "Only a test fixture",
              startsAt: iso(86400000),
              location: null,
            },
          ],
        },
        scanLookupConfigured: true,
        nativeBasketEnabled: retail?.nativeBasketEnabled,
      });
    if (path.endsWith("/releases"))
      return response({
        contractVersion,
        kind: "catalog",
        products: [],
        pageInfo: { hasNextPage: false, endCursor: null },
        categories: [],
        observedAt: iso(0),
        expiresAt: iso(60000),
      });
    if (path.endsWith("/catalog"))
      return response({
        contractVersion,
        kind: "catalog",
        products:
          u.searchParams.get("q") === "unknown"
            ? []
            : [
                {
                  ...product(),
                  title: u.searchParams.has("after")
                    ? "Synthetic page two"
                    : u.searchParams.get("feed") === "singles-new-arrivals"
                      ? "Synthetic verified singles arrival"
                      : "Synthetic Approved Card",
                },
              ],
        pageInfo: {
          hasNextPage: !u.searchParams.has("after"),
          endCursor: u.searchParams.has("after") ? null : "cursor-two",
        },
        categories: ["Sports Cards"],
        observedAt: iso(0),
        expiresAt: iso(60000),
      });
    if (path.includes("/catalog/"))
      return response({
        contractVersion,
        kind: "product-detail",
        product: onlyRemainingVariant
          ? {
              ...product(),
              variants: {
                ...product().variants,
                nodes: [product().variants.nodes[1]],
              },
            }
          : product(),
        observedAt: iso(0),
        expiresAt: iso(60000),
      });
    if (path.endsWith("/scan")) {
      scans.push(body?.code ?? "");
      if (unknown === true || unknown === body?.code)
        return response(
          {
            contractVersion,
            kind: "error",
            error: { code: "not_found" },
            requestId: customerId,
          },
          404,
        );
      return response({
        contractVersion,
        kind: "product-detail",
        product: scanTransform({
          ...product(),
          selectedVariantId: "gid://shopify/ProductVariant/11",
        }),
        observedAt: iso(0),
        expiresAt: iso(60000),
      });
    }
    if (path.endsWith("/intents")) {
      appState = body?.appState ?? "";
      return response({
        contractVersion,
        kind: "auth-intent",
        intentId: opaque,
        startUrl:
          "https://stage.example.test/api/mobile/v1/auth/start?intent=" +
          opaque,
        expiresAt: iso(300000),
      });
    }
    if (path.endsWith("/renew") || path.endsWith("/exchange"))
      return response({
        contractVersion,
        kind: "session",
        accessToken: opaque,
        renewalToken: "B".repeat(43),
        accessExpiresAt: iso(600000),
        absoluteExpiresAt: absolute,
        customerId: currentCustomer,
        providerRenewal: "refresh_available",
      });
    if (path.endsWith("/logout"))
      return response({
        contractVersion,
        kind: "logout",
        revoked: true,
        providerLogout: "not_performed",
      });
    if (path.endsWith("/account-terms")) {
      if (init?.method === "POST") termsRequired = false;
      return response(sampleAccountTerms(termsRequired ? "required" : "accepted"));
    }
    if (path.endsWith("/me"))
      return response({
        contractVersion,
        kind: "account",
        customer: {
          id: currentCustomer,
          firstName:
            currentCustomer === customerId
              ? "Synthetic Collector"
              : "Second Collector",
          lastName: null,
          email: null,
        },
        sessionExpiresAt: absolute,
      });
    if (path.endsWith("/orders"))
      return response({
        contractVersion,
        kind: "orders",
        orders: [
          {
            id: "gid://shopify/Order/123",
            name: "#SYNTHETIC123",
            processedAt: iso(-86400000),
            financialStatus: "PAID",
            total: { amountCents: 1234, currencyCode: "USD" },
          },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      });
    if (path.endsWith("/wallet") && walletUnavailable)
      return response({
        contractVersion,
        kind: "wallet",
        status: "unavailable",
        reason: "not_launched",
      });
    if (path.endsWith("/wallet"))
      return response({
        contractVersion,
        kind: "wallet",
        status: "ready",
        balance: 500,
        held: 50,
        available: 450,
        tier: "Verified Test Tier",
        rewards: [
          {
            id: customerId,
            title: "Synthetic read-only reward",
            pointsCost: 100,
          },
        ],
        observedAt: iso(0),
      });
    if (path.endsWith("/breaks"))
      return response({
        contractVersion,
        kind: "customer-breaks",
        items: [
          {
            id: customerId,
            title: "Synthetic owned break",
            status: "scheduled",
            source: "shopify",
            quantity: 1,
          },
        ],
      });
    if (path.endsWith("/deletion-request"))
      return response({
        contractVersion,
        kind: "deletion-request",
        request: body
          ? { id: customerId, status: "requested", createdAt: iso(0) }
          : null,
      });
    return response({ contractVersion, kind: "services", items: [] });
  });
  const api = new MobileApi(
    retail ? "https://api.northsidecollectibles.com" : "https://stage.example.test",
    request,
    1000,
    async () => {},
  );
  const values = new Map<string, string>([["renewal", opaque]]);
  const ports: AuthPorts = {
    storage: {
      async get(k) {
        return values.get(k) ?? null;
      },
      async set(k, v) {
        values.set(k, v);
      },
      async remove(k) {
        values.delete(k);
      },
    },
    async token() {
      return opaque;
    },
    async challenge() {
      return opaque;
    },
    browser: {
      async open() {
        return {
          type: "success",
          url:
            "test://auth/return?ticket=" +
            opaque +
            "&intent=" +
            opaque +
            "&state=" +
            appState,
        };
      },
      dismiss() {},
    },
    now: () => Date.now(),
  };
  const controller = new AuthController(
    api,
    { variant, returnUri: "test://auth/return" },
    ports,
  );
  return {
    api,
    controller,
    clearSavedSession: () => values.delete("renewal"),
    request,
    scans,
    shoppingActions,
    shoppingCart: () => shoppingCart,
    transformScan: (transform: typeof scanTransform) => {
      scanTransform = transform;
    },
    shoppingOffline: (value: boolean) => {
      shoppingOffline = value;
    },
    setOffline: (v: boolean) => {
      offline = v;
    },
    setUnknown: (code?: string) => {
      unknown = code ?? true;
    },
    removeScannedVariant: () => {
      onlyRemainingVariant = true;
    },
    expireEvent: () => {
      events = [];
    },
    setCustomer: () => {
      currentCustomer = "22222222-2222-4222-8222-222222222222";
    },
    requireTerms: () => { termsRequired = true; },
    unlaunched: () => {
      walletUnavailable = true;
    },
  };
}
async function renderApp(
  h: ReturnType<typeof harness>,
  url: string,
  authenticated = false,
  browseApi = h.api,
) {
  if (authenticated) {
    jest.spyOn(native, "createNativeAuth").mockReturnValue(h.controller);
  }
  const Root = () => (
    <MvpProvider api={browseApi}>
      <RootLayout />
    </MvpProvider>
  );
  await renderRouter(
    {
      _layout: Root,
      "(tabs)/_layout": TabLayout,
      "(tabs)/index": Home,
      "(tabs)/shop": Shop,
      "(tabs)/scan": Scan,
      "(tabs)/wallet": Wallet,
      "(tabs)/account": Account,
      "account/my-cards": MyCards,
      "product/[handle]": Product,
      privacy: Privacy,
      events: Events,
    },
    { initialUrl: url },
  );
}
beforeEach(() => {
  mockExpoConfig = null;
  mockExecutionEnvironment = "standalone";
  mockLenses.mockImplementation(async () => []);
  mockPrepareCamera.mockImplementation(async () => cameraCaps);
  mockPermission = {
    granted: true,
    canAskAgain: true,
    status: "granted",
    expires: "never",
  };
  mockRequest.mockImplementation(async () => mockPermission);
  mockGetPermission.mockImplementation(async () => mockPermission);
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe("native Retail basket", () => {
  function member(options: { nativeBasketEnabled?: boolean; sample?: boolean }) {
    const h = harness("production", options);
    mockExpoConfig = {
      extra: {
        mobile: {
          variant: "production",
          guestRelease: true,
          nativeStore: true,
          apiOrigin: h.api.origin,
          authReturnUri: "northside-collectibles://auth/return",
        },
      },
    };
    return h;
  }

  it.each(["signed out", "terms required", "missing capability", "disabled capability"])(
    "keeps lookup read-only when %s",
    async (reason) => {
      const h = member({
        nativeBasketEnabled: reason === "missing capability" ? undefined : reason !== "disabled capability",
      });
      if (reason === "signed out") h.clearSavedSession();
      if (reason === "terms required") h.requireTerms();
      await renderApp(h, "/scan", true);
      await waitFor(() => expect(h.controller.snapshot().status).toBe(
        reason === "signed out" ? "signed_out" : "authenticated",
      ));
      await screen.findByRole("button", { name: "Enter code manually" });
      await fireEvent.changeText(await manualInput(), "036000291452");
      await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
      expect(await screen.findByText("$12.34")).toBeVisible();
      expect(screen.queryByRole("button", { name: "Add to Cart" })).toBeNull();
      expect(screen.queryByRole("tab", { name: "Cart" })).toBeNull();
      expect(h.shoppingActions).toEqual([]);
    },
  );

  it("requires authenticated commands, displays unpaid handoff and clears it on logout", async () => {
    const h = member({ nativeBasketEnabled: true });
    await renderApp(h, "/scan", true);
    expect(await screen.findByRole("tab", { name: "Cart" })).toBeVisible();
    await lookupSample();
    expect(h.shoppingActions).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await fireEvent.press(await screen.findByRole("button", { name: "View Cart (1)" }));
    const prepare = await screen.findByRole("button", { name: "Ready to Checkout — Generate Retail Barcode" });
    await waitFor(() => expect(prepare).toBeEnabled());
    await fireEvent.press(prepare);
    expect(await screen.findByLabelText("Unpaid counter handoff barcode")).toBeVisible();
    expect(screen.getByText("UNPAID · COUNTER HANDOFF")).toBeVisible();
    expect(h.shoppingActions.map(a => a.action)).toEqual(["start", "add", "read", "ready"]);
    for (const [url, init] of h.request.mock.calls) {
      const path = new URL(String(url));
      expect(path.pathname.endsWith("/shop-cart")).toBe(false);
      if (path.pathname.endsWith("/shopping")) {
        expect(path.origin).toBe("https://api.northsidecollectibles.com");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer " + opaque);
      }
    }
    await act(async () => { await h.controller.logout(); });
    expect(screen.queryByLabelText("Unpaid counter handoff barcode")).toBeNull();
    expect(screen.queryByRole("tab", { name: /Cart/ })).toBeNull();
  });

  it("refuses to add to a rehearsal basket returned by a production server", async () => {
    const h = member({ nativeBasketEnabled: true, sample: true });
    await renderApp(h, "/scan", true);
    await screen.findByRole("tab", { name: "Cart" });
    await lookupSample();
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    expect(await screen.findByText(/could not be verified safely/)).toBeVisible();
    expect(h.shoppingActions.map(a => a.action)).toEqual(["start"]);
  });
});

describe("customer barcode scanner", () => {
  it("scans in Expo Go without calling the unavailable Northside native camera bridge", async () => {
    mockExecutionEnvironment = "storeClient";
    mockPrepareCamera.mockImplementation(async () => { throw Error("missing native bridge"); });
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() => expect(screen.getByTestId("product-camera")).toBeVisible());
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await waitFor(() => expect(screen.getByText("Camera ready")).toBeVisible());
    expect(mockPrepareCamera).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Zoom 2×" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Turn torch on" })).toBeNull();
    await fireEvent(camera, "barcodeScanned", { data: "0036000291452", type: "ean13" });
    await waitFor(() => expect(screen.getByText("YOUR ITEM")).toBeVisible());
    expect(h.scans).toEqual(["0036000291452"]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("keeps guest lookup and the stock camera while isolating the member counter cart", async () => {
    const h = harness("production");
    const browseApi = new MobileApi(
      "https://api.northsidecollectibles.com",
      h.request,
    );
    h.clearSavedSession();
    mockExpoConfig = {
      extra: {
        mobile: {
          variant: "production",
          guestRelease: true,
          guestScanStockCamera: true,
          internalWalletQa: true,
          internalCounterQa: true,
          apiOrigin: browseApi.origin,
          authApiOrigin: h.api.origin,
          authReturnUri: "test://auth/return",
        },
      },
    };
    jest.spyOn(globalThis, "fetch").mockImplementation(h.request);
    await renderApp(h, "/scan", true, browseApi);
    await waitFor(() =>
      expect(h.controller.snapshot().status).toBe("signed_out"),
    );
    let camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(await screen.findByText("$12.34")).toBeVisible();
    const signInToAdd = screen.getByRole("link", {
      name: "Sign in to add to cart",
    });
    expect(signInToAdd).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add to Cart" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Cart" })).toBeNull();
    expect(h.shoppingActions).toEqual([]);

    await fireEvent.press(signInToAdd);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Sign in or create account" }),
    );
    await waitFor(() =>
      expect(h.controller.snapshot().accountTerms?.status).toBe("accepted"),
    );
    await fireEvent.press(screen.getByLabelText(/^Scan, tab,/));
    camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "code128",
    });
    expect(await screen.findByText("$12.34")).toBeVisible();
    expect(mockPrepareCamera).not.toHaveBeenCalled();
    expect(h.shoppingActions).toEqual([]);
    expect(screen.getByText("Add one now. You can change the quantity in your cart.")).toBeVisible();
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "View Cart (1)" }),
      ).toBeVisible(),
    );
    expect(h.shoppingCart().lines).toMatchObject([
      {
        variantId: "gid://shopify/ProductVariant/11",
        quantity: 1,
        priceCents: 1234,
      },
    ]);
    expect(h.shoppingActions.map(({ action }) => action)).toEqual(["start", "add"]);
    const counterRequests = h.request.mock.calls.filter(([url]) =>
      /\/(scan|shopping)$/.test(new URL(String(url)).pathname),
    );
    expect(
      counterRequests.map(([url, init]) => [
        new URL(String(url)).origin,
        new Headers(init?.headers).get("Authorization"),
      ]),
    ).toEqual([
      [h.api.origin, null],
      [h.api.origin, null],
      [h.api.origin, `Bearer ${opaque}`],
      [h.api.origin, `Bearer ${opaque}`],
    ]);
    const normalRequest = h.request.getMockImplementation()!;
    h.request.mockImplementation((url, init) => {
      const route = new URL(String(url));
      return route.origin === h.api.origin && route.pathname.endsWith("/scan")
        ? Promise.resolve(new Response(null, { status: 503 }))
        : normalRequest(url, init);
    });
    await fireEvent.press(screen.getByRole("button", { name: "Scan next item" }));
    camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(await screen.findByText("$12.34")).toBeVisible();
    expect(screen.getByText(/The in-store cart is unavailable/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Add to [Cc]art|Add One More/ })).toBeNull();
    const [publicUrl, publicInit] = h.request.mock.calls.at(-1)!;
    expect(new URL(String(publicUrl)).origin).toBe(browseApi.origin);
    expect(new Headers(publicInit?.headers).get("Authorization")).toBeNull();
    expect(h.shoppingActions.map(({ action }) => action)).toEqual(["start", "add"]);
    expect(screen.queryByText(/Checkout|Buy now/)).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Shop, tab,/));
    await fireEvent.press(await screen.findByText("Synthetic Approved Card"));
    await fireEvent.press(await screen.findByText("Base · $12.34"));
    expect(screen.queryByRole("button", { name: "Add to Cart" })).toBeNull();
    expect(screen.queryByText(/Checkout|Buy now/)).toBeNull();
    expect(
      h.request.mock.calls.some(([url]) =>
        new URL(String(url)).pathname.endsWith("/shop-cart"),
      ),
    ).toBe(false);
  });
  it("opens the customer scanner without a QA control or report", async () => {
    await renderApp(harness(), "/scan");
    expect(await screen.findByTestId("product-camera")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Internal QA diagnostics" }),
    ).toBeNull();
    expect(screen.queryByTestId("scan-diagnostic-report")).toBeNull();
  });
  it.each(["camera", "manual"])(
    "resolves a valid padded GTIN from %s and sends only the verified canonical barcode on explicit Add",
    async (source) => {
      const h = harness();
      await renderApp(h, "/scan");
      if (source === "manual") {
        await fireEvent.changeText(await manualInput(), "0036000291452");
        await fireEvent.press(
          screen.getByRole("button", { name: "Look up code" }),
        );
      } else {
        await waitFor(() =>
          expect(screen.getByTestId("product-camera")).toBeVisible(),
        );
        const camera = screen.getByTestId("product-camera");
        await fireEvent(camera, "cameraReady");
        await fireEvent(camera, "barcodeScanned", {
          data: "0036000291452",
          type: "code128",
        });
      }
      await waitFor(() =>
        expect(screen.getByText("YOUR ITEM")).toBeVisible(),
      );
      expect(h.shoppingActions).toHaveLength(0);
      await fireEvent.press(
        screen.getByRole("button", { name: "Add to Cart" }),
      );
      await waitFor(() => expect(h.shoppingActions).toHaveLength(2));
      expect(h.shoppingActions[1]).toMatchObject({
        action: "add",
        code: "036000291452",
        format: "code128",
        variantId: "gid://shopify/ProductVariant/11",
      });
    },
  );
  it.each(["housing first", "product first"])(
    "chooses the retail UPC when both Code 128 labels are in view (%s)",
    async (order) => {
      const housing = "8000000421";
      const productCode = "036000291452";
      const h = harness();
      await renderApp(h, "/scan");
      const camera = await screen.findByTestId("product-camera");
      await fireEvent(camera, "cameraReady");
      const codes =
        order === "housing first"
          ? [housing, productCode]
          : [productCode, housing];
      await act(async () => {
        for (const data of codes)
          camera.props.onBarcodeScanned({ data, type: "code128" });
      });
      expect(await screen.findByText("YOUR ITEM")).toBeVisible();
      expect(h.scans).toEqual([productCode]);
      expect(h.shoppingActions).toEqual([]);
    },
  );
  it("falls back to the custom active barcode when the preferred retail code misses", async () => {
    const h = harness();
    const custom = "BOX-SMALL";
    h.setUnknown("036000291452");
    h.transformScan((p) => ({
      ...p,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v, i) =>
          i
            ? v
            : {
                ...v,
                identifiers: {
                  ...v.identifiers,
                  state: "observed" as const,
                  barcode: custom,
                },
              },
        ),
      },
    }));
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      for (const data of [custom, "036000291452"])
        camera.props.onBarcodeScanned({ data, type: "code128" });
    });
    expect(await screen.findByText("YOUR ITEM")).toBeVisible();
    expect(h.scans).toEqual(["036000291452", custom]);
  });
  it("preserves a verified result if the finished camera reports a late mount error", async () => {
    const actualCamera = barcodeCamera.BarcodeCamera;
    let lateError: Parameters<typeof actualCamera>[0]["onError"] | undefined;
    jest.spyOn(barcodeCamera, "BarcodeCamera").mockImplementation((props) => {
      lateError = props.onError;
      return createElement(actualCamera, props);
    });
    await renderApp(harness(), "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(await screen.findByText("YOUR ITEM")).toBeVisible();
    expect(lateError).toBeDefined();
    await act(async () => lateError!("camera_unavailable"));
    expect(screen.getByText("YOUR ITEM")).toBeVisible();
  });
  it("keeps a product callback received while an unregistered code is being checked", async () => {
    const h = harness();
    const original = h.api.scan.bind(h.api);
    let finishMiss!: () => void;
    jest.spyOn(h.api, "scan").mockImplementationOnce(
      (...args) =>
        new Promise((resolve, reject) => {
          finishMiss = () => original(...args).then(resolve, reject);
        }),
    );
    h.setUnknown("NEW-HOUSING");
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      camera.props.onBarcodeScanned({ data: "NEW-HOUSING", type: "code128" });
    });
    await waitFor(() => expect(finishMiss).toBeDefined());
    await act(async () => {
      for (const data of ["036000291452", "NEW-HOUSING"])
        camera.props.onBarcodeScanned({ data, type: "code128" });
    });
    expect(camera).toBeVisible();
    await act(async () => finishMiss());
    expect(await screen.findByText("YOUR ITEM")).toBeVisible();
    expect(h.scans).toEqual(["NEW-HOUSING", "036000291452"]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("skips repeated camera misses and still resolves a similar ten-digit product code", async () => {
    const h = harness();
    const productCode = "8000000422";
    h.setUnknown("NEW-HOUSING");
    h.transformScan((p) => ({
      ...p,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v, i) =>
          i
            ? v
            : {
                ...v,
                identifiers: {
                  ...v.identifiers,
                  state: "observed" as const,
                  barcode: productCode,
                },
              },
        ),
      },
    }));
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "NEW-HOUSING",
      type: "code128",
    });
    expect(await screen.findByText(/Still scanning/)).toBeVisible();
    await fireEvent(camera, "barcodeScanned", {
      data: "NEW-HOUSING",
      type: "code128",
    });
    expect(camera).toBeVisible();
    expect(screen.queryByText(/No active product matches/)).toBeNull();
    await fireEvent(camera, "barcodeScanned", {
      data: productCode,
      type: "code128",
    });
    expect(await screen.findByText("YOUR ITEM")).toBeVisible();
    expect(h.scans).toEqual(["NEW-HOUSING", productCode]);
  });
  it("tries a UPC-E read even if the same digits as Code 128 just missed", async () => {
    const h = harness();
    const scan = h.api.scan.bind(h.api);
    jest.spyOn(h.api, "scan").mockImplementationOnce(async (...args) => {
      h.setUnknown();
      try {
        return await scan(...args);
      } finally {
        h.setUnknown("OTHER");
      }
    });
    h.transformScan((p) => ({
      ...p,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v, i) =>
          i
            ? v
            : {
                ...v,
                identifiers: {
                  ...v.identifiers,
                  state: "observed" as const,
                  barcode: "042100005264",
                },
              },
        ),
      },
    }));
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      camera.props.onBarcodeScanned({ data: "04252614", type: "code128" });
    });
    expect(await screen.findByText(/Still scanning/)).toBeVisible();
    await act(async () => {
      camera.props.onBarcodeScanned({ data: "04252614", type: "upc_e" });
    });
    expect(await screen.findByText("YOUR ITEM")).toBeVisible();
    expect(h.scans).toEqual(["04252614", "04252614"]);
  });
  it("looks up an explicitly entered housing ID and shows the catalog response", async () => {
    const housing = "8000000421";
    const h = harness();
    h.setUnknown();
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), housing);
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    expect(await screen.findByText(/No active product matches/)).toBeVisible();
    expect(h.scans).toEqual([housing]);
  });
  it.each([
    ["not_found", /No active product matches/],
    ["ambiguous_scan", /matches more than one variant/],
    ["offline", /Connection unavailable/],
    ["server_error", /lookup service returned an error/],
    ["scan_access_denied", /could not access the store lookup/],
    ["product_unavailable", /currently unavailable in the app/],
  ] as const)(
    "distinguishes %s after a detected barcode",
    async (failure, message) => {
      const h = harness();
      jest.spyOn(h.api, "scan").mockRejectedValue(new MobileFailure(failure));
      await renderApp(h, "/scan");
      await fireEvent.changeText(await manualInput(), "8003148023");
      await fireEvent.press(
        screen.getByRole("button", { name: "Look up code" }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Retry barcode lookup" }),
        ).toBeVisible(),
      );
      expect(screen.getByText(message)).toBeVisible();
      expect(h.shoppingActions).toEqual([]);
    },
  );
  it("shows an active counter-only item without offering an app cart add", async () => {
    const h = harness();
    jest.spyOn(h.api, "scan").mockResolvedValue({
      contractVersion,
      kind: "active-item",
      product: {
        id: "gid://shopify/Product/1",
        title: "Counter Value Box",
        selectedVariantId: "gid://shopify/ProductVariant/11",
        variantTitle: "Default Title",
        barcode: "887521144914",
        price: { amountCents: 2995, currencyCode: "USD" },
      },
      observedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), "887521144914");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText("Counter Value Box")).toBeVisible(),
    );
    expect(screen.queryByRole("button", { name: "Add to Cart" })).toBeNull();
    expect(h.shoppingActions).toEqual([]);
  });
  it("separates an unavailable verified product from a lookup failure", async () => {
    const h = harness();
    h.transformScan((p) => ({
      ...p,
      availableForSale: false,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v) => ({
          ...v,
          availability: {
            ...v.availability,
            availableForSale: false,
            state: "unavailable" as const,
          },
        })),
      },
    }));
    await renderApp(h, "/scan");
    await lookupSample();
    expect(screen.getByRole("button", { name: "Add to Cart" })).toBeDisabled();
    expect(
      screen.getByText("Product found · Unavailable in the app"),
    ).toBeVisible();
  });
});

async function manualInput() {
  const open = screen.queryByRole("button", { name: "Enter code manually" });
  if (open) await fireEvent.press(open);
  return screen.getByLabelText("Product barcode");
}

async function lookupSample() {
  await fireEvent.changeText(await manualInput(), "036000291452");
  await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
  await waitFor(() =>
    expect(screen.getByText("YOUR ITEM")).toBeVisible(),
  );
}

describe("native scan to unpaid counter shopping UI (simulated backend)", () => {
  it("opens retail barcodes immediately without a mode selector", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(screen.queryByRole("tab", { name: "Shelf QR" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Box barcode" })).toBeNull();
    expect(
      screen.getByTestId("product-camera").props.barcodeScannerSettings
        .barcodeTypes,
    ).toEqual(["upc_a", "upc_e", "ean13", "ean8", "code128", "qr"]);
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.scans).toEqual(["036000291452"]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("returns to camera automatically after backgrounding an active scanner", async () => {
    const listeners: ((value: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove() {} };
      });
    await renderApp(harness(), "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    await act(async () => listeners.forEach((fn) => fn("background")));
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await act(async () => listeners.forEach((fn) => fn("active")));
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
  });
  it("recovers a camera permission grant after the system dialog backgrounds the app", async () => {
    const listeners: ((value: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove() {} };
      });
    mockPermission = {
      ...mockPermission,
      granted: false,
      status: "undetermined",
    };
    let grant!: (value: typeof mockPermission) => void;
    mockRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    );
    await renderApp(harness(), "/scan");
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    await act(async () => listeners.forEach((fn) => fn("inactive")));
    mockPermission = { ...mockPermission, granted: true, status: "granted" };
    await act(async () => {
      listeners.forEach((fn) => fn("active"));
      grant(mockPermission);
    });
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it("automatically starts an initially inactive focused scanner when the app becomes active", async () => {
    const listeners: ((value: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove() {} };
      });
    (AppState as { currentState: AppStateStatus }).currentState = "inactive";
    await renderApp(harness(), "/scan");
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await act(async () => listeners.forEach((fn) => fn("active")));
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
  });
  it.each(["pause", "manual", "cart"])(
    "does not override explicit %s when returning to the foreground",
    async (intent) => {
      const listeners: ((value: AppStateStatus) => void)[] = [];
      jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((_event, listener) => {
          listeners.push(listener);
          return { remove() {} };
        });
      await renderApp(harness(), "/scan");
      await waitFor(() =>
        expect(screen.getByTestId("product-camera")).toBeVisible(),
      );
      await fireEvent.press(
        screen.getByRole(intent === "cart" ? "tab" : "button", {
          name:
            intent === "pause"
              ? "Pause camera"
              : intent === "manual"
                ? "Enter code manually"
                : "Cart",
        }),
      );
      await act(async () => listeners.forEach((fn) => fn("background")));
      await act(async () => listeners.forEach((fn) => fn("active")));
      expect(screen.queryByTestId("product-camera")).toBeNull();
      if (intent === "manual") {
        await fireEvent.press(
          screen.getByRole("button", { name: "Hide manual entry" }),
        );
        await waitFor(() =>
          expect(screen.getByTestId("product-camera")).toBeVisible(),
        );
      }
    },
  );
  it("shows initialization until ready and lets a timed-out camera retry", async () => {
    await renderApp(harness(), "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(screen.getByText("Opening camera…")).toBeVisible();
    await act(async () => {
      jest.advanceTimersByTime(10001);
    });
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Retry camera" }),
    );
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await waitFor(() =>
      expect(screen.getByText("Camera ready")).toBeVisible(),
    );
    await act(async () => {
      jest.advanceTimersByTime(10001);
    });
    expect(screen.getByText("Camera ready")).toBeVisible();
    expect(screen.getByTestId("product-camera")).toBeVisible();
  });
  it("shows the shelf-tag instructions and uses continuous focus and calibrated zoom", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(screen.getByRole("button", { name: "Zoom 2×" })).toBeDisabled();
    expect(screen.getByText("Point the camera at the product barcode or Northside slab QR code")).toHaveStyle({
      fontWeight: "700",
    });
    expect(
      screen.getByText("If it looks blurry, move back and try 2x."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Turn torch on" })).toBeDisabled();
    await fireEvent(screen.getByTestId("product-camera"), "cameraReady");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Zoom 2×" }),
      ).not.toBeDisabled(),
    );
    expect(screen.getByTestId("product-camera").props).toMatchObject({
      autofocus: "off",
      pictureSize: "1920x1080",
      zoom: Math.log(1.5) / Math.log(16),
    });
    await fireEvent.press(screen.getByRole("button", { name: "Zoom 1.5×" }));
    expect(screen.getByTestId("product-camera").props.zoom).toBeCloseTo(
      Math.log(1.5) / Math.log(16),
    );
    expect(
      screen.getByRole("button", { name: "Zoom 1.5×", selected: true }),
    ).toBeVisible();
    await fireEvent.press(screen.getByRole("button", { name: "Zoom 2×" }));
    expect(screen.getByTestId("product-camera").props.zoom).toBeCloseTo(0.25);
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Turn torch on" }));
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Pause camera" }));
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Resume camera" }),
    );
    await fireEvent(screen.getByTestId("product-camera"), "cameraReady");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Zoom 1.5×", selected: true }),
      ).not.toBeDisabled(),
    );
    expect(screen.getByTestId("product-camera").props.zoom).toBeCloseTo(Math.log(1.5) / Math.log(16));
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(false);
    expect(h.shoppingActions).toEqual([]);
  });
  it("selects only an available main rear lens and fences the old camera callback", async () => {
    mockLenses.mockResolvedValue([
      {
        deviceType: "AVCaptureDeviceTypeBuiltInWideAngleCamera",
        localizedName: "Back Camera",
      },
    ]);
    const h = harness();
    await renderApp(h, "/scan");
    const old = await screen.findByTestId("product-camera");
    await fireEvent(old, "cameraReady");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera").props.selectedLens).toBe(
        cameraCaps.deviceType,
      ),
    );
    await fireEvent(old, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(h.scans).toEqual([]);
    await fireEvent(screen.getByTestId("product-camera"), "cameraReady");
    await fireEvent(screen.getByTestId("product-camera"), "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.scans).toEqual(["036000291452"]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("disables unsupported zoom and uses the default lens fallback", async () => {
    mockPrepareCamera.mockResolvedValue({
      ...cameraCaps,
      maxAvailableZoomFactor: 1.6,
      hasTorch: false,
      isTorchAvailable: false,
    });
    await renderApp(harness(), "/scan");
    await fireEvent(await screen.findByTestId("product-camera"), "cameraReady");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Zoom 1.5×" }),
      ).not.toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Zoom 2×" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Turn torch on" })).toBeDisabled();
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(false);
    expect(
      screen.getByTestId("product-camera").props.selectedLens,
    ).toBeUndefined();
  });
  it("stops setup failure safely and offers camera retry/manual entry", async () => {
    mockPrepareCamera.mockRejectedValue(
      Error("SYNTHETIC native bridge unavailable"),
    );
    const h = harness();
    await renderApp(h, "/scan");
    await fireEvent(await screen.findByTestId("product-camera"), "cameraReady");
    await waitFor(() =>
      expect(
        screen.getByText(/Camera controls could not initialize/),
      ).toBeVisible(),
    );
    expect(screen.queryByTestId("product-camera")).toBeNull();
    mockPrepareCamera.mockResolvedValue(cameraCaps);
    await fireEvent.press(screen.getByRole("button", { name: "Retry camera" }));
    await fireEvent(screen.getByTestId("product-camera"), "cameraReady");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Zoom 2×" }),
      ).not.toBeDisabled(),
    );
    expect(h.shoppingActions).toEqual([]);
  });
  it("pauses frame acceptance until the newest layout preparation finishes", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    const resolve: ((value: typeof cameraCaps) => void)[] = [];
    mockPrepareCamera.mockImplementation(
      () =>
        new Promise((done) => {
          resolve.push(done);
        }),
    );
    await fireEvent(camera, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 240 } },
    });
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(h.scans).toEqual([]);
    await fireEvent(camera, "responsiveOrientationChanged", {
      orientation: "landscapeLeft",
    });
    expect(resolve).toHaveLength(2);
    await act(async () => resolve[0](cameraCaps));
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(h.scans).toEqual([]);
    await act(async () => resolve[1](cameraCaps));
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    await waitFor(() => expect(h.scans).toEqual(["036000291452"]));
    expect(h.shoppingActions).toEqual([]);
  });
  it("ignores delayed preparation after leaving the Scan tab", async () => {
    let resolve!: (value: typeof cameraCaps) => void;
    mockPrepareCamera.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const h = harness();
    await renderApp(h, "/scan");
    const camera = await screen.findByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await fireEvent.press(screen.getByLabelText(/^Home, tab,/));
    await act(async () => resolve(cameraCaps));
    await fireEvent(camera, "barcodeScanned", {
      data: "036000291452",
      type: "upc_a",
    });
    expect(screen.queryByTestId("product-camera")).toBeNull();
    expect(h.scans).toEqual([]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("requests undetermined camera permission once and opens immediately after grant", async () => {
    mockPermission = {
      ...mockPermission,
      granted: false,
      status: "undetermined",
    };
    mockRequest.mockImplementation(async () => {
      mockPermission = { ...mockPermission, granted: true, status: "granted" };
      return mockPermission;
    });
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it("shows a verified product photo, then a safe placeholder if it fails to load", async () => {
    const h = harness();
    h.transformScan((p) => ({
      ...p,
      featuredImage: {
        url: "https://cdn.shopify.com/s/files/1/0000/test.png",
        altText: "Synthetic approved product photo",
      },
    }));
    await renderApp(h, "/scan");
    await lookupSample();
    await fireEvent(
      screen.getByLabelText("Synthetic approved product photo"),
      "error",
      { nativeEvent: { error: "SYNTHETIC image failure" } },
    );
    expect(screen.getByText("Product image unavailable")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Add to Cart" }),
    ).not.toBeDisabled();
  });
  it("automatically opens granted camera, fences repeated A/B/A frames and preserves exact format/leading zeroes", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    expect(mockRequest).not.toHaveBeenCalled();
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      camera.props.onBarcodeScanned({ data: "0036000291452", type: "ean13" });
      camera.props.onBarcodeScanned({ data: "OTHER", type: "code128" });
      camera.props.onBarcodeScanned({ data: "0036000291452", type: "ean13" });
    });
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.scans).toEqual(["0036000291452"]);
    expect(h.shoppingActions).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "View Cart (1)" }),
      ).toBeVisible(),
    );
    expect(h.shoppingActions[1]).toMatchObject({
      action: "add",
      code: "036000291452",
      format: "code128",
      variantId: "gid://shopify/ProductVariant/11",
      reviewedPriceCents: 1234,
    });
    await fireEvent.press(screen.getByRole("button", { name: "Add One More" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "View Cart (2)" }),
      ).toBeVisible(),
    );
    expect(h.shoppingCart().paymentStatus).toBe("unpaid");
  });
  it("reviews quantities, removes items and prepares/cancels the existing unpaid handoff", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await lookupSample();
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "View Cart (1)" }),
    );
    const increase = () =>
      screen.getByRole("button", { name: /Increase quantity of/ });
    await fireEvent.press(increase());
    await waitFor(() => expect(screen.getByText("Quantity 2")).toBeVisible());
    await fireEvent.press(
      screen.getByRole("button", { name: /Decrease quantity of/ }),
    );
    await waitFor(() => expect(screen.getByText("Quantity 1")).toBeVisible());
    await fireEvent.press(
      screen.getByRole("button", { name: "Ready to Checkout — Generate Retail Barcode" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Ready for Register Checkout")).toBeVisible(),
    );
    expect(screen.getByText("UNPAID · COUNTER HANDOFF")).toBeVisible();
    expect(screen.getByLabelText("Unpaid counter handoff barcode")).toBeVisible();
    expect(screen.getByText("0012345678901234")).toBeVisible();
    expect(increase()).toBeDisabled();
    expect(h.shoppingCart().paymentStatus).toBe("unpaid");
    expect(screen.queryByText(/Payment successful|Order confirmed/)).toBeNull();
    expect(screen.getByLabelText(/^Shop, tab,/)).toBeVisible();
    await fireEvent.press(
      screen.getByRole("button", { name: "Cancel handoff and keep shopping" }),
    );
    await waitFor(() => expect(increase()).not.toBeDisabled());
    await fireEvent.press(
      screen.getByRole("button", { name: /Remove Synthetic Approved Card/ }),
    );
    await waitFor(() => expect(h.shoppingCart().lines).toHaveLength(0));
    expect(
      screen.getByRole("button", { name: "Ready to Checkout — Generate Retail Barcode" }),
    ).toBeDisabled();
    await fireEvent.press(
      screen.getByRole("button", { name: "Back to scanner" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
  });
  it("selects only the unique barcode variant even when the backend omits its selection", async () => {
    const h = harness();
    h.transformScan((p) => ({ ...p, selectedVariantId: null }));
    await renderApp(h, "/scan");
    await lookupSample();
    expect(screen.queryByRole("radio", { name: "Parallel" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Add to Cart" }),
    ).not.toBeDisabled();
    expect(h.shoppingActions).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await waitFor(() =>
      expect(h.shoppingCart().lines[0].variantId).toBe(
        "gid://shopify/ProductVariant/11",
      ),
    );
  });
  it.each(["product unavailable", "mapped variant missing"])(
    "never adds when %s",
    async (mode) => {
      const h = harness();
      h.transformScan((p) =>
        mode === "product unavailable"
          ? {
              ...p,
              availableForSale: false,
              variants: {
                ...p.variants,
                nodes: p.variants.nodes.map((v) => ({
                  ...v,
                  availability: {
                    ...v.availability,
                    availableForSale: false,
                    state: "unavailable",
                  },
                })),
              },
            }
          : { ...p, selectedVariantId: "gid://shopify/ProductVariant/999" },
      );
      await renderApp(h, "/scan");
      await fireEvent.changeText(await manualInput(), "036000291452");
      await fireEvent.press(
        screen.getByRole("button", { name: "Look up code" }),
      );
      if (mode === "product unavailable")
        await waitFor(() =>
          expect(screen.getByText("Currently unavailable")).toBeVisible(),
        );
      else
        await waitFor(() =>
          expect(
            screen.getByText(/could not be verified safely/),
          ).toBeVisible(),
        );
      const add = screen.queryByRole("button", { name: "Add to Cart" });
      if (add) expect(add).toBeDisabled();
      expect(h.shoppingActions).toEqual([]);
    },
  );
  it("network failure hides stale cart and requires explicit refresh without duplicate Add", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await lookupSample();
    await fireEvent.press(screen.getByRole("button", { name: "Add to Cart" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add One More" }),
      ).toBeVisible(),
    );
    h.shoppingOffline(true);
    await fireEvent.press(screen.getByRole("button", { name: "Add One More" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "View Cart · refresh needed" }),
      ).toBeVisible(),
    );
    expect(screen.queryByText(/PRIVATE shopping/)).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "View Cart · refresh needed" }),
    );
    expect(screen.queryByText("Quantity 1")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Ready to Checkout — Generate Retail Barcode" }),
    ).toBeDisabled();
    h.shoppingOffline(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Refresh shopping list" }),
    );
    await waitFor(() => expect(screen.getByText("Quantity 1")).toBeVisible());
    expect(h.shoppingActions.filter((a) => a.action === "add")).toHaveLength(1);
  });
});

describe("customer mobile MVP with simulated services", () => {
  it("ignores a captured Add handler after leaving the scanner", async () => {
    const h = harness();
    let stalePress: (() => void) | undefined;
    const realButton = controls.Button;
    jest.spyOn(controls, "Button").mockImplementation((props) => {
      if (props.label === "Add to Cart") stalePress = props.onPress;
      return realButton(props);
    });
    const shoppingRequest = jest
      .spyOn(h.api, "shopping")
      .mockImplementation(async () => {
        throw new Error(
          "Unexpected shopping request from stale scanner handler",
        );
      });
    await renderApp(h, "/scan", true);
    await waitFor(() =>
      expect(h.controller.snapshot().status).toBe("authenticated"),
    );
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    const button = screen.getByRole("button", { name: "Add to Cart" });
    expect(button).not.toBeDisabled();
    // Retain the native callback to model an event queued before blur.
    expect(stalePress).toEqual(expect.any(Function));
    if (!stalePress) throw new Error("Add callback not found");
    const captured = stalePress;
    await fireEvent.press(screen.getByLabelText(/^Shop, tab,/));
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Shop" })).toBeVisible(),
    );
    await act(async () => {
      captured();
      for (let turn = 0; turn < 8; turn++) await Promise.resolve();
    });
    expect(shoppingRequest).not.toHaveBeenCalled();
    expect(
      h.request.mock.calls.filter(([url]) => String(url).endsWith("/shopping")),
    ).toHaveLength(0);
  });

  it("automatically opens the camera after cold-start auth settles during a permission check", async () => {
    const h = harness();
    let releaseInitialize!: () => void;
    const initializeGate = new Promise<void>((resolve) => {
      releaseInitialize = resolve;
    });
    const initialize = h.controller.initialize.bind(h.controller);
    jest.spyOn(h.controller, "initialize").mockImplementation(async (url) => {
      await initializeGate;
      await initialize(url);
    });
    let releasePermission: ((value: typeof mockPermission) => void) | undefined;
    mockGetPermission.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releasePermission = resolve;
        }),
    );
    const granted = { ...mockPermission, granted: true, status: "granted" };
    try {
      await renderApp(h, "/scan", true);
      await waitFor(() => expect(mockGetPermission).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("product-camera")).toBeNull();
      await act(async () => {
        releaseInitialize();
        await Promise.resolve();
      });
      await waitFor(() =>
        expect(h.controller.snapshot().status).toBe("authenticated"),
      );
      mockPermission = granted;
      await act(async () => {
        releasePermission?.(granted);
        await Promise.resolve();
      });
      await waitFor(() =>
        expect(screen.getByTestId("product-camera")).toBeVisible(),
      );
      expect(mockGetPermission.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(mockRequest).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("button", { name: "Resume camera" }),
      ).toBeNull();
    } finally {
      releaseInitialize();
      releasePermission?.(granted);
    }
  });

  it("does not substitute another sole variant when the scanned identity disappears", async () => {
    const h = harness();
    h.removeScannedVariant();
    await renderApp(
      h,
      "/product/synthetic-item?variant=gid%3A%2F%2Fshopify%2FProductVariant%2F11",
    );
    await waitFor(() =>
      expect(
        screen.getByText(/The requested variant is not on this current page/),
      ).toBeVisible(),
    );
    const remaining = screen.getByRole("radio", { name: /Parallel/ });
    expect(
      screen.getByRole("radio", { name: /Parallel/, checked: false }),
    ).toBeVisible();
    expect(screen.queryByText("SKU: TEST-2")).toBeNull();
    await fireEvent.press(remaining);
    expect(screen.getByText("SKU: TEST-2")).toBeVisible();
  });
  it("can still select a sole variant automatically for an ordinary product visit", async () => {
    const h = harness();
    h.removeScannedVariant();
    await renderApp(h, "/product/synthetic-item");
    await waitFor(() => expect(screen.getByText("SKU: TEST-2")).toBeVisible());
    expect(
      screen.getByRole("radio", { name: /Parallel/, checked: true }),
    ).toBeVisible();
  });
  it("opens the published lounge menu from Home", async () => {
    const open = jest.spyOn(WebBrowser, "openBrowserAsync").mockResolvedValue({
      type: WebBrowser.WebBrowserResultType.OPENED,
    });
    try {
      await renderApp(harness(), "/");
      await fireEvent.press(await screen.findByRole("button", { name: "View lounge menu" }));
      expect(open).toHaveBeenCalledWith("https://northsidecollectibles.com/pages/northside-lounge-menu");
    } finally {
      open.mockRestore();
    }
  });
  it("Home renders approved merchandise, verified events and the confirmed Northside address", async () => {
    const h = harness();
    await renderApp(h, "/");
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    expect(screen.getByText("Synthetic verified event")).toBeVisible();
    expect(screen.getByText("Saturday, January 30, 2027")).toBeVisible();
    expect(screen.queryByText("Legacy info event")).toBeNull();
    expect(
      screen.getByText("6800 Forest Hills Road, Suite 3, Loves Park, IL 61111"),
    ).toBeVisible();
    expect(screen.queryByText(/Checkout now/)).toBeNull();
  });
  it("shows Trade Night after a refreshed Upcoming list becomes empty", async () => {
    const h = harness();
    await renderApp(h, "/events");
    await waitFor(() =>
      expect(screen.getByText("Synthetic verified event")).toBeVisible(),
    );
    expect(screen.getByText("Saturday, January 30, 2027")).toBeVisible();
    expect(screen.queryByText(/\b(?:AM|PM)\b/)).toBeNull();
    h.expireEvent();
    await fireEvent.press(screen.getByRole("button", { name: "Refresh events" }));
    await waitFor(() =>
      expect(screen.getByText(/No upcoming Northside events/)).toBeVisible(),
    );
    expect(screen.queryByText("Synthetic verified event")).toBeNull();
    expect(screen.getByRole("header", { name: tradeNight.title })).toBeVisible();
    expect(screen.getByText(tradeNight.description)).toBeVisible();
  });
  it("Shop filters/searches/paginates and opens real native product variant detail", async () => {
    const h = harness();
    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "All categories" }),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Sports Cards" }));
    await waitFor(() =>
      expect(
        h.request.mock.calls.some(([u]) =>
          String(u).includes("category=Sports+Cards"),
        ),
      ).toBe(true),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Next products" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Synthetic page two")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Previous products" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("link", { name: /Synthetic Approved Card/ }),
    );
    await waitFor(() =>
      expect(screen.getByText("Choose a variant")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("radio", { name: "Parallel · $20.00" }),
    );
    expect(
      screen.getByText("This variant is currently unavailable."),
    ).toBeVisible();
    expect(screen.getByText("Product image unavailable")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Add to [Cc]art|Checkout/ }),
    ).toBeNull();
  });
  it("unknown search has an honest empty-page continuation", async () => {
    const h = harness();
    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Search cards and boxes"),
      "unknown",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Search catalog" }),
    );
    await waitFor(() =>
      expect(screen.getByText(/No matches on this page/)).toBeVisible(),
    );
    expect(screen.getByRole("button", { name: "Next products" })).toBeVisible();
  });
  it("browses Entertainment and filters Disney by its exact Shopify product type", async () => {
    const h = harness();
    const other = "Star Wars, UFC, Other..";
    const legacyOnly = categoryGroups(["Entertainment", "UFC", other]);
    expect(legacyOnly.groups).toEqual([]);
    expect(legacyOnly.options).toEqual([
      { label: "Entertainment", values: ["Entertainment"] },
      { label: "Star Wars, UFC, Other", values: [other] },
      { label: "UFC", values: ["UFC"] },
    ]);
    const fixtureProducts = [
      ["Disney", "Synthetic Disney value box"],
      ["Marvel", "Synthetic Marvel box"],
      ["Star Wars", "Synthetic Star Wars box"],
      ["UFC", "Synthetic UFC box"],
      [other, "Synthetic legacy category box"],
    ].map(([productType, title], index) => {
      const fixture = product();
      const id = "gid://shopify/Product/" + (index + 101);
      const handle = "synthetic-category-" + index;
      return {
        ...fixture,
        id,
        title,
        handle,
        productPath: "/shop/" + handle,
        productType,
        variants: {
          ...fixture.variants,
          nodes: fixture.variants.nodes.map((variant, number) => ({
            ...variant,
            id: "gid://shopify/ProductVariant/" + (index * 2 + number + 1011),
            productId: id,
          })),
        },
      };
    });
    const request = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) => {
      const endpoint = new URL(String(url));
      if (!endpoint.pathname.endsWith("/catalog")) return request(url, init);
      const category = endpoint.searchParams.get("category");
      return new Response(
        JSON.stringify({
          contractVersion,
          kind: "catalog",
          products: fixtureProducts.filter(
            (item) => !category || item.productType === category,
          ),
          pageInfo: { hasNextPage: false, endCursor: null },
          categories: fixtureProducts.map((item) => item.productType),
          observedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
        { headers: { "content-type": "application/json" } },
      );
    });

    await renderApp(h, "/");
    await fireEvent.press(
      screen.getByRole("link", { name: "Browse Entertainment" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Entertainment categories" }),
      ).toBeVisible();
      expect(screen.getByText("Synthetic Disney value box")).toBeVisible();
    });
    expect(screen.getByText("Synthetic Marvel box")).toBeVisible();
    expect(screen.getByText("Synthetic Star Wars box")).toBeVisible();
    expect(screen.queryByText("Synthetic UFC box")).toBeNull();
    expect(screen.queryByText("Synthetic legacy category box")).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "Entertainment categories" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Entertainment" }));
    expect(screen.getByRole("radio", { name: "Marvel" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Star Wars" })).toBeVisible();
    expect(screen.queryByRole("radio", { name: "UFC" })).toBeNull();
    expect(
      screen.queryByRole("radio", { name: "Star Wars, UFC, Other" }),
    ).toBeNull();
    const previousRequests = h.request.mock.calls.length;
    await fireEvent.press(screen.getByRole("radio", { name: "Disney" }));
    await waitFor(() => {
      expect(screen.getByText("Synthetic Disney value box")).toBeVisible();
      expect(screen.queryByText("Synthetic Marvel box")).toBeNull();
    });
    const filters = h.request.mock.calls
      .slice(previousRequests)
      .map(([url]) => new URL(String(url)))
      .filter((url) => url.pathname.endsWith("/catalog"))
      .map((url) => url.searchParams.get("category"));
    expect(filters).toEqual(["Disney"]);
  });
  it("combines search with both exact Other category values and keeps their cursors separate", async () => {
    const h = harness();
    const normal = "Star Wars, UFC, Other..";
    const escaped = String.raw`Star Wars\, UFC\, Other..`;
    h.request.mockImplementation(async (url) => {
      const { searchParams } = new URL(String(url));
      const category = searchParams.get("category");
      const after = searchParams.get("after");
      const query = searchParams.get("q");
      const id =
        category === escaped ? "gid://shopify/Product/2" : product().id;
      const title =
        category === escaped
          ? "Collector Wars"
          : after
            ? "Collector wrestling"
            : "Collector UFC";
      const item = product();
      return new Response(
        JSON.stringify({
          contractVersion,
          kind: "catalog",
          products:
            query && query !== "Collector"
              ? []
              : [
                  {
                    ...item,
                    id,
                    title,
                    productType: category ?? item.productType,
                    variants: {
                      ...item.variants,
                      nodes: item.variants.nodes.map((variant) => ({
                        ...variant,
                        productId: id,
                      })),
                    },
                  },
                ],
          pageInfo: {
            hasNextPage: category === normal && !after && query === "Collector",
            endCursor:
              category === normal && !after && query === "Collector"
                ? "other-page-two"
                : null,
          },
          categories: [
            "Basketball",
            "Basketball Hobby",
            "Basketball Retail",
            normal,
            escaped,
          ],
          observedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
        { headers: { "content-type": "application/json" } },
      );
    });

    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Collector UFC")).toBeVisible(),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Search cards and boxes"),
      "Collector",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "All categories" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Basketball" }));
    expect(screen.getByRole("radio", { name: "All Basketball" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Hobby" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Retail" })).toBeVisible();
    await fireEvent.press(
      screen.getByRole("button", { name: "Back to all categories" }),
    );
    await fireEvent.press(
      screen.getByRole("radio", { name: "Star Wars, UFC, Other" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Collector Wars")).toBeVisible(),
    );
    expect(screen.getByText("Collector UFC")).toBeVisible();
    const hits = h.request.mock.calls
      .slice(-2)
      .map(([url]) => new URL(String(url)).searchParams);
    expect(hits.map((params) => params.get("category"))).toEqual([
      normal,
      escaped,
    ]);
    expect(hits.map((params) => params.get("q"))).toEqual([
      "Collector",
      "Collector",
    ]);
    await fireEvent.press(
      screen.getByRole("button", { name: "Next products" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Collector wrestling")).toBeVisible(),
    );
    expect(screen.queryByText("Collector Wars")).toBeNull();
    const next = new URL(String(h.request.mock.calls.at(-1)?.[0])).searchParams;
    expect(next.get("category")).toBe(normal);
    expect(next.get("after")).toBe("other-page-two");

    await fireEvent.changeText(
      screen.getByLabelText("Search cards and boxes"),
      "Nothing",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Search catalog" }),
    );
    await waitFor(() => expect(screen.getByText("No results")).toBeVisible());
    await fireEvent.press(
      screen.getByRole("button", { name: "Reset filters" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Collector UFC")).toBeVisible(),
    );
    expect(
      screen.getByRole("button", { name: "All categories" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Search cards and boxes")).toHaveDisplayValue(
      "",
    );
  });

  it("offline catalog removes prices and keeps raw errors out of UI", async () => {
    const h = harness();
    h.setOffline(true);
    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Connection unavailable")).toBeVisible(),
    );
    expect(screen.queryByText("Synthetic Approved Card")).toBeNull();
    expect(screen.queryByText(/PRIVATE RAW/)).toBeNull();
  });
  it("denied camera permission retains settings recovery and manual lookup without reprompting", async () => {
    const h = harness();
    mockPermission = {
      ...mockPermission,
      granted: false,
      canAskAgain: false,
      status: "denied",
    };
    await renderApp(h, "/scan");
    expect(mockRequest).not.toHaveBeenCalled();
    expect(screen.queryByTestId("product-camera")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Open camera settings" }),
    ).toBeVisible();
    expect(await manualInput()).toBeVisible();
  });
  it("camera scans once and unmounts after a result; manual unknown codes stay safe", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      camera.props.onBarcodeScanned({ data: "036000291452", type: "upc_a" });
      camera.props.onBarcodeScanned({ data: "036000291452", type: "upc_a" });
    });
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.scans).toHaveLength(1);
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Scan next item" }),
    );
    h.setUnknown();
    await fireEvent.changeText(await manualInput(), "unregistered");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText(/No active product matches/)).toBeVisible(),
    );
  });
  it("ignores URL QR and unsupported formats and fences callbacks from an old camera epoch", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    const oldCamera = screen.getByTestId("product-camera");
    await fireEvent(oldCamera, "cameraReady");
    await act(async () => {
      oldCamera.props.onBarcodeScanned({
        data: "https://9i3hnb-jw.myshopify.com/m",
        type: "qr",
      });
      oldCamera.props.onBarcodeScanned({
        data: "036000291452",
        type: "code39",
      });
    });
    expect(h.scans).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Pause camera" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Resume camera" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    const camera = screen.getByTestId("product-camera");
    await fireEvent(camera, "cameraReady");
    await act(async () => {
      oldCamera.props.onBarcodeScanned({ data: "OLD-CAMERA", type: "code128" });
      camera.props.onBarcodeScanned({ data: "036000291452", type: "ean13" });
    });
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.scans).toEqual(["036000291452"]);
    expect(h.shoppingActions).toEqual([]);
  });
  it.each([
    ["upc_a", "036000291452", "036000291452"],
    ["upc_e", "04252614", "042100005264"],
    ["ean13", "0036000291452", "036000291452"],
    ["ean8", "96385074", "96385074"],
    ["code128", "BOX-001", "BOX-001"],
    ["qr", "https://northsidecollectibles.com/pages/slab-scan#11", "https://northsidecollectibles.com/pages/slab-scan#11"],
  ])(
    "decodes %s and confirms the actual Shopify variant barcode",
    async (type, code, stored) => {
      const h = harness();
      h.transformScan((p) => ({
        ...p,
        variants: {
          ...p.variants,
          nodes: p.variants.nodes.map((v, i) =>
            i
              ? v
              : {
                  ...v,
                  identifiers: {
                    state: "observed" as const,
                    sku: v.identifiers.sku,
                    barcode: stored,
                  },
                },
          ),
        },
      }));
      await renderApp(h, "/scan");
      await waitFor(() =>
        expect(screen.getByTestId("product-camera")).toBeVisible(),
      );
      const camera = screen.getByTestId("product-camera");
      await fireEvent(camera, "cameraReady");
      await fireEvent(camera, "barcodeScanned", type === "qr"
        ? { data: "Northside slab", raw: code, type }
        : { data: code, type });
      await waitFor(() =>
        expect(screen.getByText("YOUR ITEM")).toBeVisible(),
      );
      expect(h.scans).toEqual([code]);
      expect(screen.getByText("Barcode: " + stored)).toBeVisible();
      expect(h.shoppingActions).toEqual([]);
    },
  );
  it("refuses a SKU-only backend match and duplicate returned barcodes", async () => {
    const h = harness();
    h.transformScan((p) => ({
      ...p,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v, i) =>
          i
            ? v
            : {
                ...v,
                identifiers: {
                  state: "observed" as const,
                  sku: "036000291452",
                  barcode: "OTHER-BARCODE",
                },
              },
        ),
      },
    }));
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText(/could not be verified safely/)).toBeVisible(),
    );
    expect(screen.queryByText("YOUR ITEM")).toBeNull();
    expect(h.shoppingActions).toEqual([]);
    h.transformScan((p) => ({
      ...p,
      variants: {
        ...p.variants,
        nodes: p.variants.nodes.map((v) => ({
          ...v,
          identifiers: {
            state: "observed" as const,
            sku: v.identifiers.sku,
            barcode: "036000291452",
          },
        })),
      },
    }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Retry barcode lookup" }),
    );
    expect(await screen.findByText(/matches more than one variant/)).toBeVisible();
    expect(h.scans).toHaveLength(2);
    expect(screen.queryByText("YOUR ITEM")).toBeNull();
    expect(h.shoppingActions).toEqual([]);
  });
  it("retries a temporary lookup failure without adding or opening a cart", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    h.setOffline(true);
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText(/Connection unavailable/)).toBeVisible(),
    );
    h.setOffline(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Retry barcode lookup" }),
    );
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    expect(h.shoppingActions).toEqual([]);
  });
  it("rejects manual QR URLs before a lookup request", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await fireEvent.changeText(
      await manualInput(),
      "https://9i3hnb-jw.myshopify.com/m",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a product barcode, up to 255 characters.",
    );
    expect(h.scans).toEqual([]);
    expect(h.shoppingActions).toEqual([]);
  });
  it("switching tabs stops the camera and ignores a late permission grant", async () => {
    const h = harness();
    mockPermission = {
      ...mockPermission,
      granted: false,
      status: "undetermined",
    };
    let finish!: (v: typeof mockPermission) => void;
    mockRequest.mockImplementation(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    await renderApp(h, "/scan");
    await fireEvent.press(screen.getByLabelText(/^Shop, tab,/));
    await act(async () =>
      finish({ ...mockPermission, granted: true, status: "granted" }),
    );
    expect(screen.queryByTestId("product-camera")).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Shop" })).toBeVisible(),
    );
  });
  it("camera hardware error leaves manual fallback without exposing native error text", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
    await fireEvent(screen.getByTestId("product-camera"), "mountError", {
      message: "PRIVATE HARDWARE",
    });
    expect(screen.queryByTestId("product-camera")).toBeNull();
    expect(screen.getByText(/camera couldn.t open/)).toBeVisible();
    expect(screen.queryByText(/PRIVATE HARDWARE/)).toBeNull();
  });
  it("authenticated Wallet displays verified points/rewards without redemption", async () => {
    const h = harness();
    await renderApp(h, "/wallet", true);
    await waitFor(() =>
      expect(screen.getByText("450 available points")).toBeVisible(),
    );
    expect(screen.getByText("Verified Test Tier")).toBeVisible();
    expect(screen.getByText("Synthetic read-only reward")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Redeem|Enroll|Transfer/ }),
    ).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Account, tab,/));
    expect(screen.getByText(/#SYNTHETIC123/)).toBeVisible();
    expect(screen.getByText(/Synthetic owned break/)).toBeVisible();
  });
  it("privacy requires explicit confirmation and distinguishes request recorded from deletion completed", async () => {
    const h = harness();
    await renderApp(h, "/account", true);
    await waitFor(() =>
      expect(screen.getByText("Hello, Synthetic Collector")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("link", { name: "Privacy & account deletion" }),
    );
    const submit = screen.getByRole("button", {
      name: "Request account deletion",
    });
    expect(submit).toBeDisabled();
    await fireEvent.changeText(
      screen.getByLabelText("Account deletion confirmation"),
      "DELETE MY ACCOUNT",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Request account deletion" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(/Your deletion request was recorded/),
      ).toBeVisible(),
    );
    expect(h.controller.snapshot().status).toBe("signed_out");
    expect(h.controller.snapshot().account).toBeUndefined();
  });

  it("production sign-in loads only account, orders, terms, and deletion data", async () => {
    const h = harness("production");
    await renderApp(h, "/account", true);
    await waitFor(() =>
      expect(screen.getByText("Hello, Synthetic Collector")).toBeVisible(),
    );
    const paths = h.request.mock.calls.map(([url]) => new URL(String(url)).pathname);
    expect(paths).toEqual(expect.arrayContaining([
      "/api/mobile/v1/me/account-terms",
      "/api/mobile/v1/me",
      "/api/mobile/v1/me/orders",
      "/api/mobile/v1/me/deletion-request",
    ]));
    expect(paths.filter((path) => /\/me\/(cards|consignments|wallet|breaks)$/.test(path))).toEqual([]);
    expect(h.controller.snapshot().extraError).toBeUndefined();
  });
});

describe("MVP lifecycle and private-account regression cases", () => {
  it("initial background launch makes no device requests until foregrounded", async () => {
    (AppState as { currentState: AppStateStatus }).currentState = "background";
    const listeners: ((value: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove() {} };
      });
    const h = harness();
    await renderApp(h, "/scan");
    expect(mockGetPermission).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(h.request).not.toHaveBeenCalled();
    await act(async () => {
      (AppState as { currentState: AppStateStatus }).currentState = "active";
      listeners.forEach((fn) => fn("active"));
    });
    expect(mockGetPermission).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId("product-camera")).toBeVisible(),
    );
  });
  it("scanned product prices expire and require a fresh lookup", async () => {
    const h = harness();
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(
      screen.getByRole("button", { name: "Look up code" }),
    );
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    await act(async () => {
      jest.advanceTimersByTime(60001);
    });
    expect(screen.queryByText("YOUR ITEM")).toBeNull();
    expect(screen.getByText(/product information expired/)).toBeVisible();
  });
  it("backgrounding clears a review result without silently resuming or adding", async () => {
    const listeners: ((value: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove() {} };
      });
    const h = harness();
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText("YOUR ITEM")).toBeVisible(),
    );
    await act(async () => listeners.forEach((fn) => fn("background")));
    await act(async () => listeners.forEach((fn) => fn("active")));
    expect(screen.queryByText("YOUR ITEM")).toBeNull();
    expect(screen.queryByTestId("product-camera")).toBeNull();
  });
  it("deletion confirmation typed for A cannot authorize B after account switching", async () => {
    const h = harness();
    await renderApp(h, "/account", true);
    await waitFor(() =>
      expect(screen.getByText("Hello, Synthetic Collector")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("link", { name: "Privacy & account deletion" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Account deletion confirmation"),
      "DELETE MY ACCOUNT",
    );
    expect(
      screen.getByRole("button", { name: "Request account deletion" }),
    ).not.toBeDisabled();
    await act(async () => {
      await h.controller.logout();
      h.setCustomer();
      await h.controller.login();
    });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Request account deletion" }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByLabelText("Account deletion confirmation"),
    ).toHaveDisplayValue("");
    expect(
      h.request.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith("/deletion-request") && init?.method === "POST",
      ),
    ).toHaveLength(0);
  });
  it("accepts the three current terms from one checkbox without opening any document", async () => {
    mockExpoConfig = {
      extra: { mobile: { apiOrigin: "http://127.0.0.1:3100", variant: "development" } },
    };
    const openBrowser = jest.spyOn(WebBrowser, "openBrowserAsync");
    const h = harness();
    h.requireTerms();
    await renderApp(h, "/wallet", true);
    const termsLink = await screen.findByRole("link", { name: "Review account terms" });
    expect(screen.queryByText("450 available points")).toBeNull();
    expect(h.request.mock.calls.some(([url]) => String(url).endsWith("/wallet"))).toBe(false);

    await fireEvent.press(termsLink);
    const confirm = screen.getByRole("checkbox", {
      name: "I agree to the General, Grading and Consignment terms.",
      checked: false,
    });
    const accept = screen.getByRole("button", { name: "Accept and continue" });
    expect(accept).toBeDisabled();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "General account terms" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Grading service terms" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Consignment service terms" })).toBeVisible();
    await fireEvent.press(confirm);
    await fireEvent.press(accept);
    await screen.findByText("Hello, Synthetic Collector");
    expect(openBrowser).not.toHaveBeenCalled();
    const writes = h.request.mock.calls.filter(
      ([url, init]) => String(url).endsWith("/me/account-terms") && init?.method === "POST",
    );
    expect(writes).toHaveLength(1);
    expect(JSON.parse(String(writes[0][1]?.body))).toEqual({
      accepted: true,
      versions: {
        general: sampleTermsDocuments[0].id,
        grading: sampleTermsDocuments[1].id,
        consignment: sampleTermsDocuments[2].id,
      },
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Wallet, tab,/));
    expect(await screen.findByText("450 available points")).toBeVisible();
  });

  it("opens the same published service PDF from My Cards before and after acceptance", async () => {
    const origin = "http://127.0.0.1:3100";
    mockExpoConfig = { extra: { mobile: { apiOrigin: origin, variant: "development" } } };
    const openBrowser = jest.spyOn(WebBrowser, "openBrowserAsync").mockResolvedValue({
      type: WebBrowser.WebBrowserResultType.OPENED,
    });
    const h = harness();
    h.requireTerms();
    await renderApp(h, "/account/my-cards?service=consignment", true);
    expect(await screen.findByRole("link", { name: "Review account terms" })).toBeVisible();
    expect(h.request.mock.calls.some(([url]) => String(url).includes("/me/tracking/"))).toBe(false);
    expect(h.request.mock.calls.some(([url]) => String(url).endsWith("/me/cards"))).toBe(false);

    const name = "Read consignment terms (PDF)";
    const pdf = `${origin}/terms/consignment-site-2026-11-14.pdf`;
    await fireEvent.press(screen.getByRole("link", { name }));
    expect(openBrowser).toHaveBeenNthCalledWith(1, pdf);

    await act(async () => {
      const accepted = await h.controller.acceptAccountTerms({
        accepted: true,
        versions: {
          general: sampleTermsDocuments[0].id,
          grading: sampleTermsDocuments[1].id,
          consignment: sampleTermsDocuments[2].id,
        },
      });
      expect(accepted).toBe(true);
    });
    expect(screen.queryByRole("link", { name: "Review account terms" })).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name }));
    expect(openBrowser).toHaveBeenNthCalledWith(2, pdf);
  });

  it("unlaunched wallet never displays a fabricated balance", async () => {
    const h = harness();
    h.unlaunched();
    await renderApp(h, "/wallet", true);
    await waitFor(() =>
      expect(
        screen.getByText(/Northside loyalty has not launched/),
      ).toBeVisible(),
    );
    expect(screen.queryByText(/available points/)).toBeNull();
  });
});

describe("customer MVP error boundaries", () => {
  it("expired scan responses are never presented as current matches", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) =>
      String(url).endsWith("/scan")
        ? new Response(
            JSON.stringify({
              contractVersion,
              kind: "product-detail",
              product: product(),
              observedAt: new Date(Date.now() - 60000).toISOString(),
              expiresAt: new Date(Date.now() - 1000).toISOString(),
            }),
            { headers: { "content-type": "application/json" } },
          )
        : original(url, init),
    );
    await renderApp(h, "/scan");
    await fireEvent.changeText(await manualInput(), "036000291452");
    await fireEvent.press(screen.getByRole("button", { name: "Look up code" }));
    await waitFor(() =>
      expect(screen.getByText(/product information expired/)).toBeVisible(),
    );
    expect(screen.queryByText("YOUR ITEM")).toBeNull();
  });
  it("an expired private wallet session clears the entire account boundary", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) =>
      String(url).endsWith("/wallet")
        ? new Response(
            JSON.stringify({
              contractVersion,
              kind: "error",
              error: { code: "session_expired" },
              requestId: customerId,
            }),
            { status: 401, headers: { "content-type": "application/json" } },
          )
        : original(url, init),
    );
    await renderApp(h, "/account", true);
    await waitFor(() =>
      expect(h.controller.snapshot().status).toBe("signed_out"),
    );
    expect(screen.queryByText("Hello, Synthetic Collector")).toBeNull();
    expect(h.controller.snapshot().orders).toBeUndefined();
  });
  it("failed product images show an accessible placeholder without fake artwork", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) =>
      String(url).includes("/catalog/synthetic-item")
        ? new Response(
            JSON.stringify({
              contractVersion,
              kind: "product-detail",
              product: {
                ...product(),
                featuredImage: {
                  url: "https://cdn.shopify.com/s/files/1/1234/5678/products/synthetic.jpg",
                  altText: "Synthetic image",
                },
              },
              observedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 60000).toISOString(),
            }),
            { headers: { "content-type": "application/json" } },
          )
        : original(url, init),
    );
    await renderApp(h, "/product/synthetic-item");
    await waitFor(() =>
      expect(screen.getByLabelText("Synthetic image")).toBeVisible(),
    );
    await fireEvent(screen.getByLabelText("Synthetic image"), "error", {
      nativeEvent: { error: "synthetic image unavailable" },
    });
    expect(screen.getByText("Product image unavailable")).toBeVisible();
    await fireEvent.press(
      screen.getByRole("button", { name: "Refresh product" }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Synthetic image")).toBeVisible(),
    );
    expect(screen.queryByText("Product image unavailable")).toBeNull();
  });
});

describe("singles New Arrivals selection with simulated published data", () => {
  it("does not call a bounded empty Home preview a confirmed empty collection", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) => {
      const u = new URL(String(url));
      if (
        u.searchParams.get("feed") === "singles-new-arrivals" &&
        !u.searchParams.has("after")
      )
        return new Response(
          JSON.stringify({
            contractVersion,
            kind: "catalog",
            products: [],
            pageInfo: {
              hasNextPage: true,
              endCursor: "cursor-after-bounded-search",
            },
            categories: [],
            observedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          }),
          { headers: { "content-type": "application/json" } },
        );
      return original(url, init);
    });
    await renderApp(h, "/");
    await waitFor(() =>
      expect(
        screen.getByText(
          "No verified singles found in this part of the arrival selection. Continue browsing for more.",
        ),
      ).toBeVisible(),
    );
    expect(
      screen.queryByText(
        "No verified singles arrivals are available in the published collection.",
      ),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("link", { name: "Browse singles arrivals" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Next products" }),
      ).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Next products" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Synthetic page two")).toBeVisible(),
    );
    const last = h.request.mock.calls
      .filter(([url]) => new URL(String(url)).pathname.endsWith("/catalog"))
      .at(-1)!;
    expect(new URL(String(last[0])).searchParams.get("after")).toBe(
      "cursor-after-bounded-search",
    );
  });
  it("resets the product cursor and category when changing feeds", async () => {
    const h = harness();
    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Next products" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Synthetic page two")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Singles · New Arrivals" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText("Synthetic verified singles arrival"),
      ).toBeVisible(),
    );
    const calls = h.request.mock.calls.filter(([url]) =>
      new URL(String(url)).pathname.endsWith("/catalog"),
    );
    const selected = new URL(String(calls.at(-1)![0]));
    expect(selected.searchParams.get("feed")).toBe("singles-new-arrivals");
    expect(selected.searchParams.has("after")).toBe(false);
    expect(selected.searchParams.has("category")).toBe(false);
    expect(
      screen.queryByRole("button", { name: "Previous products" }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "All merchandise" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
  });

  it("never lets a late response from another feed replace the current selection", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    let release: ((value: Response) => void) | undefined;
    h.request.mockImplementation(async (url, init) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith("/catalog") && !u.searchParams.has("feed"))
        return new Promise<Response>((resolve) => {
          release = resolve;
        });
      return original(url, init);
    });
    await renderApp(h, "/shop");
    await waitFor(() => expect(release).toEqual(expect.any(Function)));
    await fireEvent.press(
      screen.getByRole("button", { name: "Singles · New Arrivals" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText("Synthetic verified singles arrival"),
      ).toBeVisible(),
    );
    await act(async () => {
      release?.(
        new Response(
          JSON.stringify({
            contractVersion,
            kind: "catalog",
            products: [{ ...product(), title: "STALE SYNTHETIC OTHER FEED" }],
            pageInfo: { hasNextPage: false, endCursor: null },
            categories: [],
            observedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          }),
          { headers: { "content-type": "application/json" } },
        ),
      );
    });
    expect(screen.queryByText("STALE SYNTHETIC OTHER FEED")).toBeNull();
    expect(
      screen.getByText("Synthetic verified singles arrival"),
    ).toBeVisible();
  });

  it("does not fall back to the general catalog when singles configuration is missing", async () => {
    const h = harness(),
      original = h.request.getMockImplementation()!;
    h.request.mockImplementation(async (url, init) =>
      new URL(String(url)).searchParams.has("feed")
        ? new Response(
            JSON.stringify({
              contractVersion,
              kind: "error",
              error: { code: "not_configured" },
              requestId: customerId,
            }),
            { status: 503, headers: { "content-type": "application/json" } },
          )
        : original(url, init),
    );
    await renderApp(h, "/shop");
    await waitFor(() =>
      expect(screen.getByText("Synthetic Approved Card")).toBeVisible(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Singles · New Arrivals" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Singles arrivals unavailable")).toBeVisible(),
    );
    expect(screen.queryByText("Synthetic Approved Card")).toBeNull();
  });
});

describe("inactive startup and contract-size transport boundaries", () => {
  it.each(["inactive", null, undefined] as const)(
    "does not restore private credentials or fetch public data from initial %s until active",
    async (initial) => {
      const previous = AppState.currentState,
        listeners: ((value: AppStateStatus) => void)[] = [];
      const mutable = AppState as {
        currentState: typeof AppState.currentState;
      };
      mutable.currentState = initial;
      jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((_event, listener) => {
          listeners.push(listener);
          return { remove() {} };
        });
      try {
        const h = harness();
        await renderApp(h, "/account", true);
        await act(async () => {
          await Promise.resolve();
        });
        expect(h.request).not.toHaveBeenCalled();
        mutable.currentState = "active";
        await act(async () => listeners.forEach((fn) => fn("active")));
        await waitFor(() =>
          expect(screen.getByText("Hello, Synthetic Collector")).toBeVisible(),
        );
      } finally {
        mutable.currentState = previous;
      }
    },
  );
  it("accepts a large valid private-service projection without weakening schema validation", async () => {
    const items = Array.from({ length: 300 }, (_, index) => ({
      id: "00000000-0000-4000-8000-" + index.toString(16).padStart(12, "0"),
      kind: "grading",
      title: "é".repeat(2000),
      status: "received",
    }));
    const request: typeof fetch = async () =>
      new Response(
        JSON.stringify({ contractVersion, kind: "services", items }),
        { headers: { "content-type": "application/json" } },
      );
    const result = await new MobileApi(
      "https://stage.example.test",
      request,
    ).services(opaque, "cards");
    expect(result.items).toHaveLength(300);
  });
  it("rejects an advertised oversized response before reading its body", async () => {
    const response = new Response("{}", {
      headers: {
        "content-type": "application/json",
        "content-length": "99999999",
      },
    });
    const read = jest.spyOn(response, "text");
    await expect(
      new MobileApi(
        "https://stage.example.test",
        async () => response,
      ).services(opaque, "cards"),
    ).rejects.toThrow("invalid_response");
    expect(read).not.toHaveBeenCalled();
  });
});

it("toggles Android torch only after supported-camera preparation", async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
  try {
    await render(createElement(barcodeCamera.BarcodeCamera, {
      frameStyle: {}, onLayout: () => {}, onReady: () => {},
      onError: () => {}, onBarcodeScanned: () => {},
    }));
    expect(screen.getByRole("button", { name: "Turn torch on" })).toBeDisabled();
    await fireEvent(screen.getByTestId("product-camera"), "cameraReady");
    await waitFor(() => expect(screen.getByRole("button", { name: "Turn torch on" })).not.toBeDisabled());
    expect(screen.getByTestId("product-camera").props.zoom).toBe(1.5 / 8);
    await fireEvent.press(screen.getByRole("button", { name: "Turn torch on" }));
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Turn torch off" }));
    expect(screen.getByTestId("product-camera").props.enableTorch).toBe(false);
  } finally {
    Object.defineProperty(Platform, "OS", { configurable: true, value: original });
  }
});

it.each(["handoff_already_imported", "handoff_already_claimed"])(
  "offers a fresh basket only after acknowledged POS import (%s)",
  async (error) => {
    const controller = new ShoppingController(null);
    const reset = jest.spyOn(controller, "newCart");
    await render(createElement(CartView, {
      kind: "scan", memberBasket: true, controller, onBack: () => {},
      state: { status: "error", busy: false, needsRefresh: true, error },
    }));
    if (error === "handoff_already_imported") {
      expect(screen.getByText(/Payment is still handled by the cashier/)).toBeVisible();
      await fireEvent.press(screen.getByRole("button", { name: "Start a new cart" }));
      expect(reset).toHaveBeenCalledTimes(1);
    } else {
      expect(screen.queryByRole("button", { name: "Start a new cart" })).toBeNull();
      expect(reset).not.toHaveBeenCalled();
    }
    expect(screen.queryByText(/Payment successful|Order confirmed/)).toBeNull();
    controller.dispose();
  },
);
