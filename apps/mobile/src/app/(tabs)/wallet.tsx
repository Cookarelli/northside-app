import { useCallback, useSyncExternalStore } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { storefront } from "../../theme";
import { maxConsignmentAdvancePercent } from "@northside/customer-contracts/service-requests";
import { CustomerScreen as Screen } from "../../components/CustomerScreen";
import { ActionLink, Button, Card } from "../../components/Controls";
import { StatePanel } from "../../components/StatePanel";
import { useCustomerAuth } from "../../auth/Provider";
import { AccountTermsPanel } from "../../auth/AccountTermsPanel";
import { storefrontUi as ui } from "../../mvp/Components";
import { ExternalAction } from "../../mvp/ExternalAction";
import { isInternalWalletQa, isNativeAccountConfigured, showsPreviewWallet } from "../../guest-release";

const activityDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/Chicago",
});
const activityPoints = new Intl.NumberFormat("en-US", { signDisplay: "always" });

const unavailableOnServer = () => false;
export default function WalletScreen() {
  return showsPreviewWallet() ? <ConnectedWalletScreen /> : <StoreWalletScreen />;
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
            <Text style={styles.brand}>MEMBER BALANCE</Text>
            {!internalWalletQa && (
              <Text style={styles.tier}>{wallet.tier ?? "Tier not available"}</Text>
            )}
            <Text style={styles.balance}>
              {wallet.available.toLocaleString("en-US")} available points
            </Text>
            <Text style={styles.detail}>
              Ledger balance: {wallet.balance.toLocaleString("en-US")} · Held:{" "}
              {wallet.held.toLocaleString("en-US")}
            </Text>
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
              <Card appearance="storefront" key={reward.id}>
                <Text style={ui.label}>{reward.title}</Text>
                <Text style={ui.copy}>
                  {reward.pointsCost.toLocaleString("en-US")} points · read-only
                </Text>
              </Card>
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
    borderTopWidth: 4,
    borderTopColor: storefront.colors.cyan,
    padding: 20,
    gap: 12,
  },
  brand: { ...storefront.type.eyebrow, color: storefront.colors.cyan },
  tier: { ...storefront.type.button, color: storefront.colors.white },
  balance: {
    ...storefront.type.pageTitle,
    fontFamily: storefront.displayFamily,
    fontVariant: ["tabular-nums"],
    color: storefront.colors.white,
  },
  detail: { ...storefront.type.body, color: storefront.colors.inverseBody },
});
