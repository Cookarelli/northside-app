import "server-only";
import type { Sql } from "./db";
import { TENANT } from "./providers";
import { showRead } from "./show-public";
import { readShopifyPublicEvents } from "./shopify-public-events";
import type { Show } from "../engagement";
import {
  formatEventDate,
  publicEventsFeedSchema,
  tradeNight,
  type PublicEvent,
} from "../../../../packages/customer-contracts/src/mvp";
import { MOBILE_CONTRACT_VERSION } from "../../../../packages/customer-contracts/src/mobile";

export async function readUpcomingEvents(
  db: Sql,
  sample: boolean,
  now = new Date(),
): Promise<PublicEvent[]> {
  const { rows } = await db.query<Show>(
    `select id, slug, title, description, starts_at, local_date::text, location,
            artwork_url, artwork_alt
       from ns.show_events
      where tenant_id = $1 and fixture = $2 and published and brand = 'northside'
        and (
          starts_at >= $3::timestamptz
          or (starts_at is null and
              (local_date is null or local_date >= ($3::timestamptz at time zone 'America/Chicago')::date))
        )
      order by local_date asc nulls last, starts_at asc nulls last, title, id`,
    [TENANT, sample, now.toISOString()],
  );

  return rows.map((row) => {
    const startsAt = row.starts_at
      ? new Date(row.starts_at).toISOString()
      : null;
    const localDate = row.local_date ?? null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      localDate,
      startsAt,
      dateLabel: formatEventDate({ localDate, startsAt }),
      location: row.location,
      artwork:
        row.artwork_url && row.artwork_alt
          ? { url: row.artwork_url, alt: row.artwork_alt }
          : null,
    };
  });
}

export async function readPublicEventItems(now = new Date()) {
  if (
    process.env.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
    !process.env.ENGAGEMENT_DATABASE_URL
  )
    return readShopifyPublicEvents(now);

  return showRead((db, sample) => readUpcomingEvents(db, sample, now));
}

export async function readPublicEvents() {
  const base = {
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "public-events",
    tradeNight,
  };
  try {
    const items = await readPublicEventItems();
    return publicEventsFeedSchema.parse({ ...base, status: "ready", items });
  } catch {
    return publicEventsFeedSchema.parse({ ...base, status: "unavailable" });
  }
}
