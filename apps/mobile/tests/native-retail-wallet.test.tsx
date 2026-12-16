import { afterEach, expect, it, jest } from "@jest/globals";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Slot } from "expo-router";
import { Text } from "react-native";
import type { NativeRetailWallet } from "@northside/customer-contracts/mvp";
import Wallet from "../src/app/(tabs)/wallet";
import { sampleAccountTerms as mockAccountTerms } from "./fixtures/account-terms";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { mobile: {
    variant: "production", guestRelease: true, nativeStore: true,
    apiOrigin: "https://api.northsidecollectibles.com",
    authReturnUri: "northside-collectibles://auth/return",
  } } } },
}));

const mockRead = jest.fn<() => Promise<NativeRetailWallet>>();
const mockController = {
  accountPrincipal: () => ({ customerId: "member", sessionExpiresAt: "expiry" }),
  retailWallet: mockRead,
};
jest.mock("../src/auth/Provider", () => ({
  useCustomerAuth: () => ({
    controller: mockController,
    state: { status: "authenticated", busy: false, accountTerms: mockAccountTerms() },
  }),
}));
afterEach(() => { mockRead.mockReset(); });

it("shows authenticated retail data and removes old balances on failed refresh", async () => {
  mockRead.mockResolvedValueOnce({
    kind: "retail-wallet", contractVersion: "northside.mobile.v1",
    customerId: "11111111-1111-4111-8111-111111111111",
    observedAt: new Date().toISOString(),
    level: { level: "Rookie", floor: 0, points: 125, next: {name: "Vet", points: 1000} },
    cash: { balanceCents: 780, activity: [] },
  }).mockRejectedValueOnce(new Error("offline"));
  await renderRouter({ _layout: () => <Slot />, wallet: Wallet, account: () => <Text>Account</Text> },
    { initialUrl: "/wallet" });
  expect(await screen.findByText("$7.80")).toBeVisible();
  expect(screen.getByText("125 points")).toBeVisible();
  expect(screen.getByText("875 points to Vet")).toBeVisible();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh wallet" }));
  expect(await screen.findByText(/current balance is unavailable/)).toBeVisible();
  expect(screen.queryByText("$7.80")).toBeNull();
  expect(screen.queryByText("125 points")).toBeNull();
});
