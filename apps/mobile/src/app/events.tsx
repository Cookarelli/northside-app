import { Stack } from "expo-router";
import { ActionLink } from "../components/Controls";
import { Screen } from "../components/Screen";
import { EventsSection } from "../mvp/EventsSection";

export default function EventsScreen() {
  return (
    <Screen
      appearance="storefront"
      eyebrow=""
      title="Events at Northside"
      introSize="minimal"
    >
      <Stack.Screen options={{ statusBarStyle: "light" }} />
      <EventsSection />
      <ActionLink
        appearance="storefront"
        href="/"
        secondary
        label="Back to Home"
      />
    </Screen>
  );
}
