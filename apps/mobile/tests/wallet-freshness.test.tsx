import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { AppState, Text, type AppStateStatus } from "react-native";
import { Slot } from "expo-router";
import { renderRouter, screen as routerScreen } from "expo-router/testing-library";
import type { PropsWithChildren } from "react";
import type { AccountDestination, AuthSnapshot } from "../src/auth/controller";
import Wallet from "../src/app/(tabs)/wallet";
import AuthReturn from "../src/app/auth/return";
import { sampleAccountTerms } from "./fixtures/account-terms";

let mockState: AuthSnapshot;
let mockInternalWalletQa = false;
let mockDestination: AccountDestination = "/account";
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return {
        extra: {
          mobile: mockInternalWalletQa
            ? { variant: "production", guestRelease: true, internalWalletQa: true }
            : {},
        },
      };
    },
  },
}));
const mockLogin = jest.fn<(destination: string) => Promise<void>>();
const mockLoad = jest.fn<() => Promise<void>>();
jest.mock("../src/auth/Provider", () => ({
  useCustomerAuth: () => ({
    state: mockState,
    controller: {
      load: mockLoad,
      login: mockLogin,
      accountDestination: () => mockDestination,
    },
  }),
}));
jest.mock("../src/components/CustomerScreen", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CustomerScreen: ({ children }: PropsWithChildren) =>
      React.createElement(RN.View, null, children),
  };
});
const observedAt = "2026-11-09T16:00:00.000Z";
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date(observedAt));
  mockState = {
    status: "authenticated",
    busy: false,
    accountTerms: sampleAccountTerms(),
    wallet: {
      contractVersion: "northside.mobile.v1",
      kind: "wallet",
      status: "ready",
      balance: 500,
      held: 50,
      available: 450,
      tier: "SAMPLE tier",
      rewards: [],
      observedAt,
    },
  };
});
afterEach(async () => {
  await cleanup();
  mockInternalWalletQa = false;
  mockDestination = "/account";
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("removes the verified wallet balance exactly at its freshness deadline", async () => {
  await render(<Wallet />);
  expect(screen.getByText("450 available points")).toBeVisible();
  await act(async () => { jest.advanceTimersByTime(59999); });
  expect(screen.getByText("450 available points")).toBeVisible();
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(screen.queryByText("450 available points")).toBeNull();
  expect(screen.getByText("Refresh your wallet")).toBeVisible();
});

it("rechecks wall time on foreground even when the expiry timer was delayed", async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
    listeners.push(listener);
    return { remove() {} };
  });
  await render(<Wallet />);
  expect(screen.getByText("450 available points")).toBeVisible();
  // Move the clock without running timers, as when the OS suspends JavaScript.
  jest.setSystemTime(new Date(Date.parse(observedAt) + 60001));
  await act(async () => { listeners.forEach(listener => listener("active")); });
  expect(screen.queryByText("450 available points")).toBeNull();
  expect(screen.getByText("Refresh your wallet")).toBeVisible();
  expect(mockLoad).not.toHaveBeenCalled();
});

it("does not reuse an earlier clock when a late stale wallet response rerenders", async () => {
  const view = await render(<Wallet />);
  jest.setSystemTime(new Date(Date.parse(observedAt) + 120000));
  mockState = { ...mockState, wallet: { ...mockState.wallet! } };
  await view.rerender(<Wallet />);
  expect(screen.queryByText("450 available points")).toBeNull();
  expect(screen.getByText("Refresh your wallet")).toBeVisible();
});

it("describes the consignment-only credit ceiling without quoting a credit balance", async () => {
  await render(<Wallet />);
  expect(screen.getByText(/For consigned cards only, you can request an advance of up to 30% of the card’s estimated sale price/)).toBeVisible();
});


it("starts Shopify sign-in directly from the internal QA Wallet", async () => {
  mockInternalWalletQa = true;
  mockState = { status: "signed_out", busy: false };
  await render(<Wallet />);
  await fireEvent.press(screen.getByRole("button", { name: "Sign in with Shopify" }));
  expect(mockLogin).toHaveBeenCalledWith("/wallet");
  expect(screen.queryByText("450 available points")).toBeNull();
});

it("reviews required terms in Wallet before showing the balance or activity", async () => {
  mockInternalWalletQa = true;
  mockState = { ...mockState, accountTerms: sampleAccountTerms("required") };
  await render(<Wallet />);
  expect(screen.getByRole("header", { name: "Account terms" })).toBeVisible();
  expect(screen.getByRole("checkbox")).toBeVisible();
  expect(screen.queryByText("450 available points")).toBeNull();
  expect(screen.queryByRole("header", { name: "Recent points activity" })).toBeNull();
});

it("keeps Wallet gated and offers refresh when signed-in terms cannot be fetched", async () => {
  mockInternalWalletQa = true;
  mockState = {
    ...mockState,
    accountTerms: undefined,
    message: "service_unavailable",
  };
  const view = await render(<Wallet />);
  expect(
    screen.getByText("You’re signed in. Account terms are temporarily unavailable. Select Refresh account terms to try again."),
  ).toBeVisible();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByText("450 available points")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh account terms" }));
  expect(mockLoad).toHaveBeenCalledTimes(1);

  mockState = { ...mockState, accountTerms: sampleAccountTerms("unavailable") };
  await view.rerender(<Wallet />);
  expect(
    screen.getByText("Northside needs to make these terms available before you can continue. General account terms."),
  ).toBeVisible();
  expect(screen.queryByText(/Account terms are temporarily unavailable/)).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByText("450 available points")).toBeNull();
});

it("renders signed original-rate activity separately from credit and clears it when refresh is unavailable", async () => {
  mockInternalWalletQa = true;
  if (mockState.wallet?.status !== "ready") throw new Error("Ready QA wallet fixture required");
  mockState.wallet = {
    ...mockState.wallet,
    available: 30,
    balance: 30,
    held: 0,
    activity: [
      { kind: "reversal", points: -30, occurredAt: observedAt, orderReference: "QA-3", multiplier: 3, pointsPerDollar: 3 },
      { kind: "earned", points: 20, occurredAt: observedAt, orderReference: "QA-2", multiplier: 2, pointsPerDollar: 2 },
    ],
  };
  const view = await render(<Wallet />);
  expect(screen.getByText("30 available points")).toBeVisible();
  expect(screen.getByText("Points reversed")).toBeVisible();
  expect(screen.getByText("-30 pts")).toBeVisible();
  expect(screen.getByText("3× points (3 points per eligible dollar)")).toBeVisible();
  expect(screen.getByText("+20 pts")).toBeVisible();
  expect(screen.getByText("2× points (2 points per eligible dollar)")).toBeVisible();
  expect(screen.getByText(/Northside Cash is store credit/)).toBeVisible();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh wallet" }));
  expect(mockLoad).toHaveBeenCalledTimes(1);

  mockState = { ...mockState, wallet: undefined };
  await view.rerender(<Wallet />);
  expect(screen.getByText("Wallet temporarily unavailable")).toBeVisible();
  expect(screen.queryByText("30 available points")).toBeNull();
  expect(screen.queryByText("-30 pts")).toBeNull();
});

it.each(["/wallet", "/account"] as const)(
  "routes a validated native return to %s with terms still required",
  async (destination) => {
    mockInternalWalletQa = true;
    mockDestination = destination;
    mockState = {
      status: "authenticated",
      busy: false,
      accountTerms: sampleAccountTerms("required"),
    };
    await renderRouter(
      {
        _layout: () => <Slot />,
        "auth/return": AuthReturn,
        wallet: () => <Text>Wallet tab active</Text>,
        account: () => <Text>Account tab active</Text>,
      },
      { initialUrl: "/auth/return" },
    );
    expect(routerScreen).toHavePathname(destination);
  },
);

it("shows the closest unmet cost using available points and clears it with a stale balance", async () => {
  if (mockState.wallet?.status !== "ready") throw Error("Expected a ready wallet");
  mockState.wallet.rewards = [
    { id: "00000000-0000-4000-8000-000000000001", title: "Higher goal", pointsCost: 900 },
    { id: "00000000-0000-4000-8000-000000000002", title: "Lower goal", pointsCost: 400 },
    { id: "00000000-0000-4000-8000-000000000003", title: "Next goal", pointsCost: 500 },
  ];
  await render(<Wallet />);
  expect(screen.getByRole("progressbar", { name: "Next goal" })).toHaveAccessibilityValue({
    min: 0, now: 450, max: 500,
  });
  expect(screen.getByText("50 points to Next goal")).toBeVisible();
  await act(async () => { jest.advanceTimersByTime(60000); });
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.queryByText("50 points to Next goal")).toBeNull();
});

it("does not create sample progress when no higher reward is published", async () => {
  await render(<Wallet />);
  expect(screen.queryByRole("progressbar")).toBeNull();
});
