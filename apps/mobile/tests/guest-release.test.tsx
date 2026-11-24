import { expect, it, jest } from "@jest/globals";
import { renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";
import RootLayout from "../src/app/_layout";
import TabLayout from "../src/app/(tabs)/_layout";
import Home from "../src/app/(tabs)/index";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: { mobile: { variant: "production", guestRelease: true } },
    },
  },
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
  "product/[handle]": () => <Text>Public product opened</Text>,
};

it("shows guest Home with Shop, Events, and the website action", async () => {
  await renderRouter(routes, { initialUrl: "/" });
  expect(screen.getByText(/Browse products and events in the app/)).toBeVisible();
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
  ["/product/guest-product", "Public product opened"],
])("opens %s signed out", async (initialUrl, label) => {
  await renderRouter(routes, { initialUrl });
  expect(screen.getByText(label)).toBeVisible();
});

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
  expect(screen.getByText(/Browse products and events in the app/)).toBeVisible();
});
