import { expect, it, jest } from "@jest/globals";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Stack } from "expo-router";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { MOBILE_CONTRACT_VERSION } from "@northside/customer-contracts/mobile";
import type {
  MobileInfo,
  MobileProduct,
} from "@northside/customer-contracts/mvp";
import Scan from "../src/app/(tabs)/scan";
import { MobileApi } from "../src/api/client";
import { AuthProvider } from "../src/auth/Provider";
import { MvpProvider } from "../src/mvp/Provider";
import { ShoppingProvider } from "../src/shopping/Provider";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        mobile: {
          variant: "preview",
          guestRelease: true,
          guestScanStockCamera: true,
        },
      },
    },
  },
}));

const permission = {
  granted: true,
  canAskAgain: true,
  status: "granted",
  expires: "never",
};
const mockGetPermission = jest.fn(async () => permission);
const mockRequestPermission = jest.fn(async () => permission);
const mockLenses = jest.fn(async () => []);
const mockPrepareCamera = jest.fn(async () => {
  throw Error("No custom bridge");
});

jest.mock("expo-camera", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [
      permission,
      mockRequestPermission,
      mockGetPermission,
    ],
    CameraView: React.forwardRef(function MockCameraView(props: object, ref) {
      React.useImperativeHandle(ref, () => ({
        getAvailableLensesAsync: mockLenses,
      }));
      return React.createElement(View, props);
    }),
  };
});

jest.mock("../src/shopping/camera-capabilities", () => ({
  ...jest.requireActual<typeof import("../src/shopping/camera-capabilities")>(
    "../src/shopping/camera-capabilities",
  ),
  prepareBarcodeCamera: () => mockPrepareCamera(),
}));

function info(scanLookupConfigured: boolean): MobileInfo {
  return {
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "customer-info",
    store: {
      name: "Northside Collectibles",
      website: "https://northsidecollectibles.com",
      address: null,
      phone: null,
      hours: [],
    },
    links: { privacy: null, deletion: null, support: null },
    events: { status: "unavailable" },
    scanLookupConfigured,
  };
}

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
  });
}

async function renderScan(request: typeof fetch) {
  const api = new MobileApi("https://api.northsidecollectibles.com", request);
  const Layout = () => (
    <SafeAreaProvider>
      <MvpProvider api={api}>
        <AuthProvider>
          <ShoppingProvider>
            <Stack screenOptions={{ headerShown: false }} />
          </ShoppingProvider>
        </AuthProvider>
      </MvpProvider>
    </SafeAreaProvider>
  );
  await renderRouter(
    { _layout: Layout, scan: Scan, shop: () => <Text>Product search</Text> },
    { initialUrl: "/scan" },
  );
}

it("does not ask for the camera while capability is pending or unavailable", async () => {
  let answer: (response: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  await renderScan(async () => pending);
  expect(screen.getByText("Checking barcode lookup")).toBeVisible();
  expect(mockGetPermission).not.toHaveBeenCalled();
  await act(async () => answer(json(info(false))));
  expect(screen.getByText("Barcode lookup unavailable")).toBeVisible();
  expect(screen.getByText("Search products")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Contact Northside support" }),
  ).toBeVisible();
  expect(mockGetPermission).not.toHaveBeenCalled();
  expect(mockRequestPermission).not.toHaveBeenCalled();
});

it("uses the stock camera for a verified guest lookup and exposes no item or cart writes", async () => {
  const barcode = "036000291452";
  const price = { amountCents: 1250, currencyCode: "USD" } as const;
  const observedAt = Date.now();
  const detail: MobileProduct = {
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "product-detail",
    observedAt: new Date(observedAt).toISOString(),
    expiresAt: new Date(observedAt + 60_000).toISOString(),
    product: {
      id: "gid://shopify/Product/1",
      handle: "synthetic-card",
      title: "Synthetic card",
      description: "",
      productType: "Cards",
      publication: "published",
      availableForSale: true,
      featuredImage: null,
      minVariantPrice: price,
      selectedVariantId: null,
      productPath: "/shop/synthetic-card",
      onlineStoreUrl: null,
      variants: {
        after: null,
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [
          {
            id: "gid://shopify/ProductVariant/11",
            productId: "gid://shopify/Product/1",
            title: "Default Title",
            identifiers: { state: "observed", sku: null, barcode },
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
    },
  };
  const request = jest.fn<typeof fetch>(async (url) => {
    if (String(url).endsWith("/info")) return json(info(true));
    if (String(url).endsWith("/scan")) return json(detail);
    return new Response(null, { status: 404 });
  });
  await renderScan(request);
  const camera = await screen.findByTestId("product-camera");
  await fireEvent(camera, "cameraReady");
  await fireEvent(camera, "barcodeScanned", { data: barcode, type: "upc_a" });
  expect(await screen.findByText("Synthetic card")).toBeVisible();
  expect(screen.getByText("$12.50")).toBeVisible();
  expect(screen.queryByText(/Add to items|Review items|Cart/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Zoom 2×" })).toBeNull();
  expect(mockLenses).not.toHaveBeenCalled();
  expect(mockPrepareCamera).not.toHaveBeenCalled();
  expect(
    request.mock.calls.map(([url]) => new URL(String(url)).pathname),
  ).toEqual(["/api/mobile/v1/info", "/api/mobile/v1/scan"]);
});
