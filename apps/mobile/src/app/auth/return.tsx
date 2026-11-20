import { ActionLink } from "../../components/Controls";
import { Screen } from "../../components/Screen";
import { Redirect } from "expo-router";
import { useCustomerAuth } from "../../auth/Provider";
// Deep links are consumed once by the controller, never rendered or logged.
export default function AuthReturn() {
  const { controller, state } = useCustomerAuth();
  if (state.status === "authenticated") {
    if (state.account && state.accountTerms?.status === "accepted")
      return <Redirect href={controller.accountDestination()} />;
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
