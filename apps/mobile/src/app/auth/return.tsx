import { ActionLink } from "../../components/Controls";
import { Screen } from "../../components/Screen";
import { Redirect } from "expo-router";
import { useCustomerAuth } from "../../auth/Provider";
import { isInternalWalletQa } from "../../guest-release";
// Deep links are consumed once by the controller, never rendered or logged.
export default function AuthReturn() {
  const { controller, state } = useCustomerAuth();
  const destination = controller.accountDestination();
  if (isInternalWalletQa() && destination === "/wallet" &&
      (state.status === "signed_out" ||
        (state.status === "authenticated" &&
          (state.account || state.accountTerms || state.message)))) {
    return <Redirect href="/wallet" />;
  }
  if (state.status === "authenticated") {
    if (state.account && state.accountTerms?.status === "accepted")
      return <Redirect href={destination} />;
    if (
      state.accountTerms?.status === "required" ||
      state.accountTerms?.status === "unavailable" ||
      state.message
    )
      return <Redirect href="/account" />;
  }
  return (
    <Screen
      eyebrow="Northside"
      title="Return to your account."
      description="Your sign-in result is available in Account."
    >
      <ActionLink href="/account" label="Open Account" />
    </Screen>
  );
}
