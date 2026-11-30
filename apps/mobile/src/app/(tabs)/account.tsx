import { useState } from "react";
import { useRouter } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { nativeApplicationVersion, nativeBuildVersion } from "expo-application";
import Constants from "expo-constants";
import { ActionLink, Button, Card } from "../../components/Controls";
import { CustomerScreen as Screen } from "../../components/CustomerScreen";
import { StatePanel } from "../../components/StatePanel";
import { useCustomerAuth } from "../../auth/Provider";
import { AccountTermsPanel } from "../../auth/AccountTermsPanel";
import { useResource } from "../../mvp/Provider";
import { ExternalAction } from "../../mvp/ExternalAction";
import { storefront } from "../../theme";
import { hasGuestAccount, isGuestRelease } from "../../guest-release";

const messages: Record<string, string> = {
  cancelled: "Sign-in was cancelled. You can try again.",
  offline:
    "Northside could not be reached. Check your connection and try again.",
  timeout: "Northside took too long to respond. Please try again.",
  invalid_response: "Account services could not be reached. Try again later or contact Northside support.",
  not_configured: "Shopify sign-in is currently unavailable. Try again later or contact Northside support.",
  logged_out:
    "You are signed out on this device. The browser may still remember your Shopify account.",
  storage_unavailable:
    "Secure device storage is unavailable. Sign-in cannot continue safely.",
  invalid_callback:
    "This sign-in return could not be verified. Start sign-in again.",
  session_expired: "Your session ended. Please sign in again.",
  reauthentication_required: "Please sign in again to continue.",
  deletion_requested: "Your account deletion request was recorded. Northside will confirm when processing is complete.",
  account_terms_required: "Review the current terms to continue.",
  account_terms_changed:
    "The account terms changed before your acceptance was saved.",
};
export default function AccountScreen() {
  return hasGuestAccount() ? <StoreAccountScreen /> : <ConnectedAccountScreen />;
}

function StoreAccountScreen() {
  return (
    <Screen
      eyebrow="Your Northside"
      title="Account"
      description="Get help with your Northside account and online orders."
    >
      <ExternalAction
        appearance="storefront"
        url="https://northsidecollectibles.com/pages/contact"
        label="Contact Northside support"
      />
      <ActionLink
        appearance="storefront"
        href="/privacy"
        label="Privacy & account deletion"
        secondary
      />
    </Screen>
  );
}

function ConnectedAccountScreen() {
  const { controller, state } = useCustomerAuth();
  const accountOnly = isGuestRelease();
  const router = useRouter(),
    [reviewIdentity, setReviewIdentity] = useState("");
  const principal = controller.accountPrincipal();
  const accountIdentity = principal
    ? principal.customerId + ":" + principal.sessionExpiresAt
    : "";
  const showTerms = Boolean(
    accountIdentity && accountIdentity === reviewIdentity,
  );
  const info = useResource((api, signal) => api.info(signal), "account-info");
  const signedIn = state.status === "authenticated",
    termsAccepted = state.accountTerms?.status === "accepted",
    waiting = state.status === "authenticating" || state.status === "booting";
  const termsServiceUnavailable =
    signedIn && !state.accountTerms && state.message === "service_unavailable";
  return (
    <Screen
      eyebrow="Your Northside"
      title="One collecting journey."
      description={accountOnly ? "Your account and orders." : "Your account, orders and Northside services."}
    >
      <ActionLink
        appearance="storefront"
        href="/privacy"
        label="Privacy & account deletion"
        secondary
      />
      {state.status === "unconfigured" ? (
        <>
          <StatePanel
            appearance="storefront"
            icon="account"
            state={{
              status: "unavailable",
              title: "Account access unavailable",
              message:
                "Customer sign-in is not available here yet. Your account details stay private.",
            }}
          />
          <Button
            appearance="storefront"
            label="Sign-in unavailable"
            disabled
          />
        </>
      ) : waiting ? (
        <>
          <StatePanel
            appearance="storefront"
            icon="account"
            state={{
              status: "loading",
              title:
                state.status === "booting"
                  ? "Checking your session"
                  : "Continue in your browser",
              message:
                "Enter your email on Shopify to get a one-time code. The app opens again after you sign in.",
            }}
          />
          {state.status === "authenticating" && (
            <Button
              appearance="storefront"
              label="Cancel sign-in"
              onPress={() => {
                void controller.logout();
              }}
            />
          )}
        </>
      ) : !signedIn ? (
        <Button
          appearance="storefront"
          label="Sign in or create account"
          onPress={() => {
            void controller.login();
          }}
        />
      ) : null}
      {signedIn && (!termsAccepted || showTerms) && (
        <AccountTermsPanel
          onAccepted={() => {
            const destination = controller.accountDestination();
            if (destination !== "/account" && controller.snapshot().account)
              router.replace(destination);
          }}
        />
      )}
      {signedIn && termsAccepted && (
        <Button
          appearance="storefront"
          secondary
          label={
            showTerms ? "Hide account terms" : "Review accepted account terms"
          }
          onPress={() => setReviewIdentity(showTerms ? "" : accountIdentity)}
        />
      )}
      {state.message && !termsServiceUnavailable && (
        <Text accessibilityRole="alert" style={styles.copy}>
          {messages[state.message] ??
            "Your account could not be loaded safely. Please try again or sign in again."}
        </Text>
      )}
      {state.logoutConfirmed === false &&
        state.localCredentialsCleared === true && (
          <Text style={styles.copy}>
            Server sign-out could not be confirmed. Local credentials were
            cleared; the server session remains bounded by its expiry.
          </Text>
        )}
      {!accountOnly && (
        <ActionLink appearance="storefront" href="/account/my-cards" label="My Cards" />
      )}
      {signedIn && termsAccepted && (
        <>
          <Card appearance="storefront">
            <Text accessibilityRole="header" style={styles.title}>
              {state.account?.customer.firstName
                ? `Hello, ${state.account.customer.firstName}`
                : "Your customer account"}
            </Text>
            {state.account?.customer.email && (
              <Text style={styles.copy}>{state.account.customer.email}</Text>
            )}
            <Button
              appearance="storefront"
              label="Refresh account"
              disabled={state.busy}
              onPress={() => {
                void controller.load();
              }}
            />
          </Card>
          {state.busy && (
            <StatePanel
              appearance="storefront"
              icon="account"
              state={{
                status: "loading",
                title: "Loading your account",
                message: "Fetching customer-owned records securely.",
              }}
            />
          )}
          {state.orders && (
            <Card appearance="storefront">
              <Text accessibilityRole="header" style={styles.title}>
                Order history
              </Text>
              {state.orders.orders.length === 0 ? (
                <Text style={styles.copy}>
                  No orders were returned for this account.
                </Text>
              ) : (
                state.orders.orders.map((order) => (
                  <Text key={order.id} style={styles.copy}>
                    {order.name} ·{" "}
                    {new Date(order.processedAt).toLocaleDateString()} ·{" "}
                    {order.total.currencyCode}{" "}
                    {(order.total.amountCents / 100).toFixed(2)} ·{" "}
                    {order.financialStatus ?? "Status unavailable"}
                  </Text>
                ))
              )}
              {state.orders.pageInfo.hasNextPage && (
                <Button
                  appearance="storefront"
                  label="Load more orders"
                  disabled={state.busy}
                  onPress={() => {
                    void controller.load(
                      state.orders?.pageInfo.endCursor ?? undefined,
                    );
                  }}
                />
              )}
            </Card>
          )}
          {state.services && (
            <Card appearance="storefront">
              <Text accessibilityRole="header" style={styles.title}>
                My Cards
              </Text>
              {state.services.items.length === 0 ? (
                <Text style={styles.copy}>
                  No grading or consignment records were returned for this
                  account.
                </Text>
              ) : (
                state.services.items.map((item) => (
                  <Text key={item.id} style={styles.copy}>
                    {item.title} · {item.kind} · {item.status}
                  </Text>
                ))
              )}
            </Card>
          )}
        </>
      )}
      {signedIn && (
        <>
          <Button
            appearance="storefront"
            secondary
            label="Sign out"
            onPress={() => {
              setReviewIdentity("");
              void controller.logout();
            }}
          />
          <Text style={styles.copy}>
            To switch accounts, sign out here first. If Shopify remembers your
            previous account, sign out in the system browser before choosing
            another. Private iOS browser sessions are requested when supported.
          </Text>
        </>
      )}
      {signedIn && termsAccepted && state.breaks && (
        <Card appearance="storefront">
          <Text style={styles.title}>Your breaks</Text>
          {state.breaks.items.length ? (
            state.breaks.items.map((item) => (
              <Text key={item.id} style={styles.copy}>
                {item.title} · {item.status} · {item.quantity} spots ·{" "}
                {item.source === "legacy"
                  ? "Legacy payment record"
                  : "Shopify order record"}
              </Text>
            ))
          ) : (
            <Text style={styles.copy}>
              No break records were returned for this account.
            </Text>
          )}
        </Card>
      )}
      {state.extraError && signedIn && (
        <Text style={styles.copy}>
          {accountOnly
            ? "Deletion request status could not be verified. Refresh when connected."
            : "Some wallet, break or privacy-request information could not be verified. Refresh when connected."}
        </Text>
      )}
      {info.data && (
        <ExternalAction
          appearance="storefront"
          url={info.data.links.support ?? info.data.store.website}
          label={
            info.data.links.support
              ? "Contact Northside support"
              : "Visit Northside website"
          }
        />
      )}
      <ActionLink
        appearance="storefront"
        href="/"
        label="Back to Home"
        secondary
      />
      {nativeApplicationVersion && nativeBuildVersion &&
        Constants.executionEnvironment !== "storeClient" && (
        <Text style={styles.copy}>
          Version {nativeApplicationVersion} (build {nativeBuildVersion})
        </Text>
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  title: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
    fontFamily: storefront.fontFamily,
    color: storefront.colors.ink,
  },
  copy: {
    ...storefront.type.body,
    fontFamily: storefront.fontFamily,
    color: storefront.colors.body,
  },
});
