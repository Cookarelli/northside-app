import { useFocusEffect } from "expo-router";
import type { NativeRetailWallet } from "@northside/customer-contracts/mvp";
import { useCallback, useState, useId, useSyncExternalStore } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { storefront } from "../../theme";
import { maxConsignmentAdvancePercent } from "@northside/customer-contracts/service-requests";
import { CustomerScreen as Screen } from "../../components/CustomerScreen";
import { ActionLink, Button, Card } from "../../components/Controls";
import { StatePanel } from "../../components/StatePanel";
import { useCustomerAuth } from "../../auth/Provider";
import { AccountTermsPanel } from "../../auth/AccountTermsPanel";
import { storefrontUi as ui } from "../../mvp/Components";
import { ExternalAction } from "../../mvp/ExternalAction";
import { isNativeStoreRelease, isInternalWalletQa, isNativeAccountConfigured, showsPreviewWallet } from "../../guest-release";

const activityDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/Chicago",
});
const activityPoints = new Intl.NumberFormat("en-US", { signDisplay: "always" });

function BalanceArtwork() {
  const id = "balance" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" accessible={false}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={storefront.colors.canvas} />
            <Stop offset="0.55" stopColor="#082443" />
            <Stop offset="1" stopColor="#075BB7" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

function RewardProgress({ available, rewards }: {
  available: number;
  rewards: ReadonlyArray<{ title: string; pointsCost: number }>;
}) {
  // Use spendable points and the lowest unmet cost. Never reorder the API list.
  const next = rewards.reduce<(typeof rewards)[number] | undefined>(
    (best, reward) => reward.pointsCost > available && (!best || reward.pointsCost < best.pointsCost)
      ? reward : best,
    undefined,
  );
  if (!next) return null;
  const remaining = (next.pointsCost - available).toLocaleString("en-US");
  return (
    <View style={styles.progressGroup}>
      <View accessibilityRole="progressbar" accessible
        accessibilityLabel={next.title}
        accessibilityValue={{ min: 0, max: next.pointsCost, now: available }}
        style={styles.track}>
        <View style={[styles.fill, { width: `${100 * available / next.pointsCost}%` }]} />
      </View>
      <Text style={styles.progressText}>{remaining} points to {next.title}</Text>
    </View>
  );
}

const unavailableOnServer = () => false;
export default function WalletScreen() {
  if (isNativeStoreRelease()) return <MemberWallet />;
  return showsPreviewWallet() ? <ConnectedWalletScreen /> : <StoreWalletScreen />;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function MemberWallet() {
  const { state, controller } = useCustomerAuth();
  const principal = controller.accountPrincipal();
  const signedIn = state.status === "authenticated" && principal;
  return (
    <Screen eyebrow="Northside Collectibles" title="Wallet">
      {state.busy || state.status === "booting" || state.status === "authenticating" ? (
        <Text accessibilityLiveRegion="polite" style={ui.copy}>Checking your account…</Text>
      ) : !signedIn || state.accountTerms?.status !== "accepted" ? (
        <Card appearance="storefront">
          <Text accessibilityRole="header" style={ui.heading}>Northside Rewards</Text>
          <Text style={ui.copy}>
            Use the same email you use at the register to see your tier, points and Northside Cash.
          </Text>
          <ActionLink appearance="storefront" href="/account"
            label={signedIn ? "Review account terms" : "Sign in or create account"} />
        </Card>
      ) : (
        <RetailBalances key={principal.customerId + principal.sessionExpiresAt} />
      )}
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>How rewards work</Text>
        <Text style={ui.copy}>
          Earn one point per dollar on eligible retail merchandise after discounts.
          Lounge food and drinks, gift cards and services are excluded.
          Northside Cash is separate store credit. Ask the cashier to apply it at the retail counter.
        </Text>
      </Card>
    </Screen>
  );
}

function RetailBalances() {
  const { controller } = useCustomerAuth();
  const [revision, refresh] = useState(0);
  const [wallet, setWallet] = useState<NativeRetailWallet | null>();
  useFocusEffect(useCallback(() => {
    const request = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setWallet(undefined);
    void controller.retailWallet(request.signal).then(data => {
      if (request.signal.aborted) return;
      const remaining = Date.parse(data.observedAt) + 60_000 - Date.now();
      if (remaining <= 0) return setWallet(null);
      setWallet(data);
      timeout = setTimeout(() => setWallet(null), remaining);
    }, () => {
      if (!request.signal.aborted) setWallet(null);
    });
    return () => {
      request.abort();
      clearTimeout(timeout);
      setWallet(undefined);
    };
  }, [controller, revision]));
  const level = wallet?.level;
  const cash = wallet?.cash;
  return (
    <>
      {wallet === undefined ? (
        <Text accessibilityLiveRegion="polite" style={ui.copy}>Checking your wallet…</Text>
      ) : !wallet ? (
        <Text accessibilityRole="alert" style={ui.copy}>
          A current balance is unavailable. Refresh your wallet to try again.
        </Text>
      ) : (
        <>
          {level ? (
            <View style={styles.membership}>
              <BalanceArtwork />
              <Text style={styles.tier}>{level.level}</Text>
              <Text style={styles.balance}>{level.points.toLocaleString("en-US")} points</Text>
              {level.next && (
                <Text style={styles.detail}>
                  {(level.next.points - level.points).toLocaleString("en-US")} points to {level.next.name}
                </Text>
              )}
              {level.resetsAt && <Text style={styles.detail}>Resets {activityDate.format(new Date(level.resetsAt))}</Text>}
              {level.limitedHistory && <Text style={styles.detail}>Only part of your purchase history is available.</Text>}
            </View>
          ) : <Text style={ui.copy}>Points and tier are updating. Refresh again later.</Text>}
          <Card appearance="storefront">
            <Text accessibilityRole="header" style={ui.heading}>Northside Cash</Text>
            <Text style={ui.label}>{cash ? dollars.format(cash.balanceCents / 100) : "Store credit unavailable"}</Text>
            {cash?.activity.map((entry, i) => (
              <Text style={ui.copy} key={entry.at + i}>
                {activityDate.format(new Date(entry.at))} · {entry.message ?? entry.kind} · {dollars.format(entry.cents / 100)}
              </Text>
            ))}
          </Card>
        </>
      )}
      <Button appearance="storefront" label="Refresh wallet"
        disabled={wallet === undefined} onPress={() => refresh(n => n + 1)} />
    </>
  );
}

function StoreWalletScreen() {
  const { state } = useCustomerAuth();
  return (
    <Screen eyebrow="Northside Collectibles" title="Wallet">
      {isNativeAccountConfigured() && state.status === "signed_out" && (
        <ActionLink appearance="storefront" href="/account" label="Sign in or create account" />
      )}
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>
          Northside Cash
        </Text>
        <Text style={ui.copy}>
          Northside Cash is store credit at Northside Collectibles. Contact the
          shop to check your balance or ask how to use it.
        </Text>
        <ExternalAction
          appearance="storefront"
          url="https://northsidecollectibles.com/pages/contact"
          label="Ask about Northside Cash"
        />
      </Card>
      <ExternalAction
        appearance="storefront"
        url="https://northsidecollectibles.com/pages/northside-consignment"
        label="Read about Northside Consignment"
      />
    </Screen>
  );
}

function ConnectedWalletScreen() {
  const { state, controller } = useCustomerAuth();
  const internalWalletQa = isInternalWalletQa();
  const waitingForSignIn = state.status === "booting" || state.status === "authenticating";
  const signInMessage = state.message === "cancelled"
    ? "Sign-in was cancelled. You can try again."
    : "Shopify sign-in could not be completed. Please try again.";
  const wallet = state.wallet;
  const deadline = wallet?.status === "ready"
    ? Date.parse(wallet.observedAt) + 60000
    : null;
  // The clock is an external source. Its boolean snapshot is stable until the
  // deadline, rechecked on render/resume, and never preserves an old balance.
  const subscribe = useCallback((changed: () => void) => {
    if (deadline === null) return () => {};
    const timer = setTimeout(changed, Math.max(0, deadline - Date.now()));
    const app = AppState.addEventListener("change", changed);
    return () => { clearTimeout(timer); app.remove(); };
  }, [deadline]);
  const isFresh = useCallback(
    () => deadline !== null && Date.now() < deadline,
    [deadline],
  );
  const fresh = useSyncExternalStore(subscribe, isFresh, unavailableOnServer);
  return (
    <Screen
      eyebrow="Northside Collectibles"
      title={internalWalletQa ? "Your Wallet" : "Your wallet."}
      description={internalWalletQa ? undefined : "Your rewards, Northside Cash and consignment proceeds."}
    >
      <Text accessibilityRole="header" style={ui.heading}>Northside Rewards</Text>
      {internalWalletQa && waitingForSignIn ? (
        <>
          <StatePanel appearance="storefront" icon="wallet" state={{
            status: "loading",
            title: state.status === "booting" ? "Checking your session" : "Continue in your browser",
            message: state.status === "booting"
              ? "Checking for an existing account session."
              : "Enter your email and one-time code on Shopify to return to your Wallet.",
          }} />
          {state.status === "authenticating" && (
            <Button appearance="storefront" secondary label="Cancel sign-in"
              onPress={() => { void controller.logout(); }} />
          )}
        </>
      ) : state.status !== "authenticated" ? (
        <>
          <StatePanel appearance="storefront"
            icon="wallet"
            state={{
              status: "unavailable",
              title: state.status === "unconfigured"
                ? "Wallet not connected"
                : "Sign in to view your wallet",
              message: state.status === "unconfigured"
                ? "Account services are unavailable in this preview. Your verified rewards balance and loyalty tier will appear when connected."
                : "Your rewards balance and loyalty tier are linked to your Northside customer account.",
            }}
          />
          {internalWalletQa ? (
            <>
              <Button appearance="storefront" label="Sign in with Shopify"
                disabled={state.status === "unconfigured"}
                onPress={() => { void controller.login("/wallet"); }} />
              {state.message && (
                <Text accessibilityRole="alert" style={ui.copy}>{signInMessage}</Text>
              )}
            </>
          ) : (
            <ActionLink appearance="storefront" href="/account" label="Visit your account" />
          )}
        </>
      ) : internalWalletQa && !state.busy && state.accountTerms?.status !== "accepted" ? (
        <AccountTermsPanel />
      ) : state.accountTerms?.status !== "accepted" && !internalWalletQa ? (
        <>
          <StatePanel
            appearance="storefront"
            icon="wallet"
            state={{
              status: "unavailable",
              title: "Review account terms",
              message:
                "Review the current terms in Account to see your wallet.",
            }}
          />
          <ActionLink
            appearance="storefront"
            href="/account"
            label="Review account terms"
          />
        </>
      ) : state.busy ? (
        <StatePanel appearance="storefront"
          icon="wallet"
          state={{
            status: "loading",
            title: "Checking your wallet",
            message: "Loading your verified customer ledger.",
          }}
        />
      ) : wallet?.status === "ready" && fresh ? (
        <>
          <View style={styles.membership}>
            <BalanceArtwork />
            <View style={styles.memberRow}>
              <Text style={styles.brand}>MEMBER BALANCE</Text>
              <View style={styles.medal} accessible={false}>
                <Svg viewBox="0 0 24 24" width={25} height={25} accessible={false}>
                  <Path d="M12 2L15 8.5 22 9.5 17 14.5 18 21.5 12 18 6 21.5 7 14.5 2 9.5 9 8.5Z"
                    fill="none" stroke="#052D55" strokeWidth={1.8} strokeLinejoin="round" />
                </Svg>
              </View>
            </View>
            {!internalWalletQa && (
              <Text style={styles.tier}>{wallet.tier ?? "Tier not available"}</Text>
            )}
            <Text style={styles.balance}>
              {wallet.available.toLocaleString("en-US")}{" "}
              <Text style={styles.unit}>available points</Text>
            </Text>
            <Text style={styles.detail}>
              Ledger balance: {wallet.balance.toLocaleString("en-US")} · Held:{" "}
              {wallet.held.toLocaleString("en-US")}
            </Text>
            {!internalWalletQa && wallet.balance >= 0 && (
              <RewardProgress available={wallet.available} rewards={wallet.rewards} />
            )}
            {wallet.balance < 0 && (
              <Text style={styles.detail}>Your ledger balance is under review.</Text>
            )}
          </View>
          {internalWalletQa && (
            <>
              <Text accessibilityRole="header" style={ui.heading}>Recent points activity</Text>
              {wallet.activity?.length ? wallet.activity.map((entry, index) => {
                const reversal = entry.kind === "reversal";
                const points = Math.abs(entry.points) * (reversal ? -1 : 1);
                return (
                  <Card appearance="storefront" key={`${entry.occurredAt}-${index}`}>
                    <Text style={ui.label}>{reversal ? "Points reversed" : "Points earned"}</Text>
                    <Text style={ui.label}>{activityPoints.format(points)} pts</Text>
                    <Text style={ui.copy}>
                      {activityDate.format(new Date(entry.occurredAt))}
                      {entry.orderReference && ` · Order ${entry.orderReference}`}
                    </Text>
                    {entry.multiplier && entry.pointsPerDollar && (
                      <Text style={ui.copy}>
                        {entry.multiplier}× points ({entry.pointsPerDollar}{" "}
                        {entry.pointsPerDollar === 1 ? "point" : "points"} per eligible dollar)
                      </Text>
                    )}
                  </Card>
                );
              }) : (
                <Text style={ui.copy}>
                  {wallet.activity ? "There’s no points activity yet." : "Points activity is unavailable."}
                </Text>
              )}
            </>
          )}
          {!internalWalletQa && <Text style={ui.heading}>Rewards</Text>}
          {!internalWalletQa && (wallet.rewards.length ? (
            wallet.rewards.map((reward) => (
              <View key={reward.id} style={styles.reward}>
                <Text style={ui.label}>{reward.title}</Text>
                <Text style={styles.cost}>
                  {reward.pointsCost.toLocaleString("en-US")} points · read-only
                </Text>
              </View>
            ))
          ) : (
            <Text style={ui.copy}>No active rewards were returned.</Text>
          ))}
        </>
      ) : (
        <StatePanel appearance="storefront"
          icon="wallet"
          state={{
            status: "unavailable",
            title:
              wallet?.status === "unavailable" &&
              wallet.reason === "not_enrolled"
                ? "Wallet enrollment unavailable"
                : wallet?.status === "ready"
                  ? "Refresh your wallet"
                  : internalWalletQa ? "Wallet temporarily unavailable" : "Wallet not connected",
            message:
              wallet?.status === "unavailable" &&
              wallet.reason === "not_launched"
                ? "Northside loyalty has not launched. We’ll post earning and redemption details here when the program opens."
                : "A current verified balance is not available. Please refresh when connected.",
          }}
        />
      )}
      {state.status === "authenticated" && state.accountTerms?.status === "accepted" && (
        <Button appearance="storefront"
          secondary label="Refresh wallet"
          disabled={state.busy}
          onPress={() => {
            void controller.load();
          }}
        />
      )}
      {internalWalletQa ? (
        <ExternalAction appearance="storefront"
          url="https://northsidecollectibles.com/pages/northside-consignment"
          label="Read about Northside Consignment" />
      ) : (
      <>
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>Membership tiers</Text>
        <Text style={ui.copy}>Rookie · Vet · HOF · GOAT</Text>
      </Card>
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>Consignment advances</Text>
        <Text style={ui.copy}>
          For consigned cards only, you can request an advance of up to {maxConsignmentAdvancePercent}% of the card’s estimated sale price in Northside Cash store credit. Staff will confirm the estimate and any offer.
        </Text>
        <ActionLink appearance="storefront" href={{ pathname: "/service-requests", params: { topic: "advance" } }} label="Ask about a consignment advance" />
      </Card>
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>Consignment proceeds</Text>
        <Text style={ui.copy}>Follow your card in My Cards. Staff can confirm any sale proceeds and payout.</Text>
        <ActionLink appearance="storefront" secondary href={{ pathname: "/account/my-cards", params: { service: "consignment" } }} label="View my consigned cards" />
      </Card>
      </>
      )}
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>Northside Cash</Text>
        <Text style={ui.copy}>
          {internalWalletQa
            ? "Rewards points and Northside Cash are tracked separately. Northside Cash is store credit. Contact Northside to check your credit balance."
            : "Northside Cash is store credit at Northside Collectibles. Balances are unavailable in this Wallet."}
        </Text>
        {internalWalletQa && (
          <ExternalAction appearance="storefront"
            url="https://northsidecollectibles.com/pages/contact"
            label="Ask about Northside Cash" />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  membership: {
    backgroundColor: storefront.colors.panel,
    borderRadius: storefront.radius.card,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#204972",
    padding: 20,
    gap: 12,
  },
  memberRow: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "space-between" },
  brand: { ...storefront.type.eyebrow, flexShrink: 1, color: "#B5E4FF" },
  medal: {
    alignItems: "center", justifyContent: "center",
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: storefront.colors.accent, borderColor: "#BAEBFF", borderWidth: 2,
  },
  progressGroup: { gap: 10, marginTop: 4 },
  track: { backgroundColor: "#FFFFFF38", height: 7, borderRadius: 4, overflow: "hidden" },
  fill: { height: 7, borderRadius: 4, backgroundColor: storefront.colors.accent },
  progressText: { fontFamily: storefront.fontFamily, fontSize: 15, lineHeight: 21, color: storefront.colors.white },
  reward: {
    gap: 6, padding: 16, borderRadius: storefront.radius.card,
    backgroundColor: storefront.colors.surface, borderWidth: 1, borderColor: storefront.colors.border,
  },
  cost: { ...storefront.type.body, fontFamily: storefront.fontFamily, color: storefront.colors.accent },
  tier: { ...storefront.type.button, color: storefront.colors.white },
  unit: { ...storefront.type.button, fontFamily: storefront.fontFamily, letterSpacing: 0 },
  balance: {
    ...storefront.type.pageTitle,
    fontFamily: storefront.displayFamily,
    fontVariant: ["tabular-nums"],
    color: storefront.colors.white,
  },
  detail: { ...storefront.type.body, color: storefront.colors.inverseBody },
});
