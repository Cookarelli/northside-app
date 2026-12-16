import { useState } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { CustomerScreen as Screen } from "../components/CustomerScreen";
import { ActionLink, Button, Card } from "../components/Controls";
import { useCustomerAuth } from "../auth/Provider";
import { ExternalAction } from "../mvp/ExternalAction";
import { storefrontUi as ui } from "../mvp/Components";
import { hasGuestAccount } from "../guest-release";

function NorthsidePrivacyLinks() {
  return (
    <>
      <ExternalAction
        appearance="storefront"
        url="https://northsidecollectibles.com/policies/privacy-policy"
        label="Read Northside privacy policy"
      />
      <ExternalAction
        appearance="storefront"
        url="https://northsidecollectibles.com/pages/delete-account"
        label="Read account deletion instructions"
      />
    </>
  );
}

export default function PrivacyScreen() {
  if (!hasGuestAccount()) return <CustomerPrivacyScreen />;

  return (
    <Screen eyebrow="Your information" title="Privacy & account deletion">
      <Text style={ui.copy}>
        Scan reads product barcodes on your device and sends the code to Northside
        for a catalog lookup.
      </Text>
      <NorthsidePrivacyLinks />
      <ActionLink
        appearance="storefront"
        href="/account"
        label="Back to Account"
        secondary
      />
    </Screen>
  );
}

function CustomerPrivacyScreen() {
  const { state, controller } = useCustomerAuth(),
    [typed, setTyped] = useState({ key: "", value: "" });
  const principal = controller.accountPrincipal();
  const customerKey = principal
    ? principal.customerId + ":" + principal.sessionExpiresAt
    : "";
  const confirmation = typed.key === customerKey ? typed.value : "";
  const setConfirmation = (value: string) =>
    setTyped({ key: customerKey, value });
  return (
    <Screen
      eyebrow="Your information"
      title="Privacy & account deletion"
      description="Control access to your Northside customer data."
    >
      <ActionLink appearance="storefront" href="/account" label="Back to Account" secondary />
      <Card appearance="storefront">
        <Text style={ui.heading}>Your privacy</Text>
        <Text style={ui.copy}>
          Shopify manages your customer identity. Northside uses verified
          customer ownership to show orders and services. Private records are
          not available offline. Northside does not add first-party analytics,
          advertising or notifications in this version. This explanation does
          not replace the company privacy policy.
        </Text>
        <Text style={ui.copy}>
          Scan reads barcodes and slab QR codes on your device and sends the code to
          Northside to find a product. You can enter a barcode manually.
        </Text>
        {Platform.OS === "android" && (
          <>
            <Text style={ui.copy}>
              Android scanning uses Google ML Kit. Google documents device,
              installation and diagnostic data collection by this SDK.
            </Text>
            <ExternalAction appearance="storefront"
              url="https://developers.google.com/ml-kit/android-data-disclosure"
              label="Read Google scanner privacy information"
            />
          </>
        )}
      </Card>
      <NorthsidePrivacyLinks />
      <Text style={ui.heading}>Request account deletion</Text>
      <Text style={ui.copy}>
        A deletion request starts a review of your account and associated data.
        It does not mark your account deleted immediately. Orders, legal records
        and active grading or consignment obligations may require retention
        under the company policy. You will be signed out after your request is
        recorded. Deletion fulfillment and timing require Northside
        confirmation.
      </Text>
      {state.message === "deletion_requested" && (
        <Text accessibilityRole="alert" style={ui.copy}>
          Your deletion request was recorded. Processing is pending; your
          account has not yet been deleted.
        </Text>
      )}
      {state.status === "authenticated" ? (
        <>
          {state.deletion?.request && (
            <Card appearance="storefront">
              <Text style={ui.label}>
                Recorded request status: {state.deletion.request.status}
              </Text>
              <Text style={ui.copy}>
                Requested{" "}
                {new Date(
                  state.deletion.request.createdAt,
                ).toLocaleDateString()}
              </Text>
            </Card>
          )}
          <View style={ui.row}>
            <Text style={ui.label}>Type DELETE MY ACCOUNT to confirm</Text>
            <TextInput
              accessibilityLabel="Account deletion confirmation"
              value={confirmation}
              onChangeText={setConfirmation}
              autoCorrect={false}
              maxLength={30}
              style={ui.input}
            />
            <Button
              appearance="storefront"
              label="Request account deletion"
              disabled={
                !principal || confirmation !== "DELETE MY ACCOUNT" || state.busy
              }
              onPress={() => {
                if (principal) void controller.requestDeletion(principal);
                setConfirmation("");
              }}
            />
          </View>
          {state.message && state.message !== "deletion_requested" && (
            <Text accessibilityRole="alert" style={ui.copy}>
              The request could not be confirmed. You may need to sign in again
              to verify a recent login. If the connection failed, refresh
              request status before retrying.
            </Text>
          )}
        </>
      ) : (
        <ActionLink appearance="storefront"
          href="/account"
          label="Sign in to request account deletion"
        />
      )}
    </Screen>
  );
}
