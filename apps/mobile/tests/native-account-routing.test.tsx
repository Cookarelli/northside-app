import { afterEach, expect, it, jest } from "@jest/globals";
import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Platform, Text } from "react-native";
import RootLayout from "../src/app/_layout";
import Account from "../src/app/(tabs)/account";
import Wallet from "../src/app/(tabs)/wallet";

let mockAccountConfigured = false;
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return {
        extra: {
          mobile: {
            variant: "production",
            guestRelease: true,
            ...(mockAccountConfigured
              ? {
                  apiOrigin: "https://api.northsidecollectibles.com",
                  authReturnUri: "northside-collectibles://auth/return",
                }
              : {}),
          },
        },
      };
    },
  },
}));

const Private = () => <Text>Private screen opened</Text>;
const routes = {
  _layout: RootLayout,
  "(tabs)/_layout": Slot,
  "(tabs)/index": () => <Text>Guest Home</Text>,
  "(tabs)/account": Account,
  "(tabs)/wallet": Wallet,
  "auth/return": () => <Text>Account return opened</Text>,
  "account/my-cards": Private,
  "my-cards/index": Private,
  "service-requests": Private,
  "shop-cart": Private,
};

afterEach(() => {
  jest.restoreAllMocks();
  mockAccountConfigured = false;
});

it.each(["ios", "android"] as const)("opens only the configured native Account return on %s", async (platform) => {
  jest.replaceProperty(Platform, "OS", platform);
  mockAccountConfigured = true;
  await renderRouter(routes, { initialUrl: "/auth/return" });
  expect(screen.getByText("Account return opened")).toBeVisible();
});

it("continues blocking the Account return in the guest-only build", async () => {
  await renderRouter(routes, { initialUrl: "/auth/return" });
  expect(screen.getByText("Guest Home")).toBeVisible();
  expect(screen.queryByText("Account return opened")).toBeNull();
});

it("opens the same passwordless Account entry from signed-out Wallet", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  jest.spyOn(global, "fetch").mockImplementation(async () => new Response(null, { status: 404 }));
  mockAccountConfigured = true;
  await renderRouter(routes, { initialUrl: "/wallet" });
  await fireEvent.press(await screen.findByRole("link", { name: "Sign in or create account" }));
  expect(await screen.findByRole("button", { name: "Sign in or create account" })).toBeVisible();
});

it.each(["/account/my-cards", "/my-cards", "/service-requests", "/shop-cart"])(
  "keeps %s out of the connected Account guest release",
  async (initialUrl) => {
    mockAccountConfigured = true;
    await renderRouter(routes, { initialUrl });
    expect(screen.getByText("Guest Home")).toBeVisible();
    expect(screen.queryByText("Private screen opened")).toBeNull();
  },
);
