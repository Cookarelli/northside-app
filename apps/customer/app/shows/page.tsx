import Link from "next/link";
import { LoungeFeature } from "@/components/lounge-feature";
import { tradeNight } from "@/lib/events";
import { fixturesAllowed } from "@/lib/policy.mjs";
import { readUpcomingEvents } from "@/lib/server/events";
import { showRead } from "@/lib/server/show-public";
import { showListState } from "@/lib/show-list";
import { EventArtwork, EventDate } from "./event-appearance";

export default async function Page() {
  const result = await showListState(() => showRead(readUpcomingEvents));
  const fictional =
    fixturesAllowed(process.env) && process.env.NORTHSIDE_EVENT_REVIEW !== "1";
  const hasTradeNight =
    result.status === "ready" &&
    result.shows.some(
      ({ slug }) => slug === "trade-night" || slug.startsWith("trade-night-"),
    );
  return (
    <div className="engagement-workspace">
      <h1>Events at Northside</h1>
      <section aria-labelledby="upcoming-events">
        <h2 id="upcoming-events">Upcoming</h2>
        {result.status === "unavailable" ? (
          <div className="notice" role="alert">
            <p>Events are temporarily unavailable. Please try again.</p>
            <form action="/shows" method="get">
              <button className="button secondary" type="submit">
                Try again
              </button>
            </form>
          </div>
        ) : result.shows.length ? (
          result.shows.map((event) => (
            <article className="loyalty-card" key={event.id}>
              {fictional && (
                <p className="eyebrow">SAMPLE · FICTIONAL SHOW</p>
              )}
              {event.artwork && <EventArtwork {...event.artwork} />}
              <h3>{event.title}</h3>
              <p>
                <EventDate
                  localDate={event.localDate}
                  startsAt={event.startsAt}
                />
                {event.location && ` · ${event.location}`}
              </p>
              <p>{event.description}</p>
              <Link
                className="button"
                href={"/shows/" + event.slug}
                prefetch={false}
                aria-label={`Event details for ${event.title}`}
              >
                Event details
              </Link>
            </article>
          ))
        ) : (
          <p>No upcoming events are published yet.</p>
        )}
      </section>
      <section className="loyalty-card" aria-labelledby="trade-night">
        <h2 id="trade-night">{tradeNight.title}</h2>
        <p>{tradeNight.description}</p>
        {result.status === "ready" && !hasTradeNight && (
          <p>{tradeNight.scheduleNote}</p>
        )}
      </section>
      <LoungeFeature eager />
      <p>
        <Link href="/shop">Browse cards</Link> ·{" "}
        <Link href="/install">Install Northside</Link>
      </p>
    </div>
  );
}
