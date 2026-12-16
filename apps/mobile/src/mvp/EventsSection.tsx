import { isNativeStoreRelease } from "../guest-release";

import { useState } from "react";
import { Image } from "expo-image";
import { Linking, StyleSheet, Text, View } from "react-native";
import {
  tradeNight,
  type PublicEventsFeed,
} from "@northside/customer-contracts/mvp";
import { Button, Card, SectionHeading } from "../components/Controls";
import { storefront } from "../theme";
import { useResource } from "./Provider";

type Event = Extract<PublicEventsFeed, { status: "ready" }>["items"][number];

export function EventsSection() {
  const events = useResource((api, signal) => api.events(signal), "events");
  const schedule = events.data;
  const [linkFailed, setLinkFailed] = useState(false);
  const showWebsite = isNativeStoreRelease() && events.status !== "loading" && schedule?.status !== "ready";
  const trade = schedule?.tradeNight ?? tradeNight;

  return (
    <View style={styles.section}>
      <SectionHeading title="Upcoming" />
      {schedule?.status === "ready" ? (
        schedule.items.length ? (
          schedule.items.map((event) => (
            <EventCard
              key={`${event.id}:${event.artwork?.url ?? ""}`}
              event={event}
            />
          ))
        ) : (
          <Text accessibilityLiveRegion="polite" style={styles.copy}>
            No upcoming Northside events are currently published.
          </Text>
        )
      ) : showWebsite ? (
        <>
          <Button appearance="storefront" label="View the Northside events calendar"
            onPress={() => {
              setLinkFailed(false);
              void Linking.openURL("https://northsidecollectibles.com/pages/contact?view=northside-events")
                .catch(() => setLinkFailed(true));
            }} />
          {linkFailed && <Text accessibilityRole="alert" style={styles.copy}>Cannot open the calendar. Please try again.</Text>}
        </>
      ) : (
        <Text accessibilityLiveRegion="polite" style={styles.copy}>
          {events.status === "loading"
            ? "Loading upcoming events…"
            : "Upcoming events are unavailable right now."}
        </Text>
      )}
      {!showWebsite && events.status !== "loading" && events.status !== "unconfigured" && (
        <Button
          appearance="storefront"
          secondary
          label="Refresh events"
          onPress={events.reload}
        />
      )}
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={styles.heading}>
          {trade.title}
        </Text>
        <Text style={styles.copy}>{trade.description}</Text>
        <Text style={styles.copy}>{trade.scheduleNote}</Text>
      </Card>
    </View>
  );
}

function EventCard({ event }: { event: Event }) {
  const [artworkFailed, setArtworkFailed] = useState(false);

  return (
    <Card appearance="storefront">
      {event.artwork && !artworkFailed && (
        <Image
          source={{ uri: event.artwork.url }}
          alt={event.artwork.alt}
          accessibilityLabel={event.artwork.alt}
          contentFit="contain"
          style={styles.artwork}
          onError={() => setArtworkFailed(true)}
        />
      )}
      <Text accessibilityRole="header" style={styles.heading}>
        {event.title}
      </Text>
      <Text style={styles.date}>{event.dateLabel}</Text>
      {event.location && <Text style={styles.copy}>{event.location}</Text>}
      {event.description && (
        <Text style={styles.copy}>{event.description}</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16 },
  date: { ...storefront.type.button, color: storefront.colors.accent },
  heading: {
    fontFamily: storefront.fontFamily,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
    color: storefront.colors.ink,
  },
  copy: {
    ...storefront.type.body,
    fontFamily: storefront.fontFamily,
    color: storefront.colors.body,
  },
  artwork: { width: "100%", aspectRatio: 16 / 9 },
});
