import "server-only";
import { createHash } from "node:crypto";
import {
  eventLocalDate,
  eventLocalTime,
  formatEventDate,
} from "../../../../packages/customer-contracts/src/event-display";
import {
  upcomingEventSchema,
  type PublicEvent,
} from "../../../../packages/customer-contracts/src/mvp";

const storefront = "https://northsidecollectibles.com";
const calendarUrl = storefront + "/pages/contact?view=northside-events";
const maxHtmlBytes = 1_000_000;
const cacheMs = 60_000;
const uuidUrlNamespace = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");

const fieldNames = [
  "id",
  "title",
  "date",
  "time",
  "venue",
  "details",
  "category",
  "flyerAlt",
  "flyer",
] as const;
type CalendarField = (typeof fieldNames)[number];
type CalendarRecord = Record<CalendarField, unknown>;

let cached: { events: PublicEvent[]; expires: number } | undefined;
let loading: Promise<PublicEvent[]> | undefined;

function eventId(slot: number) {
  const digest = createHash("sha1")
    .update(uuidUrlNamespace)
    .update(calendarUrl + "#slot-" + slot)
    .digest("hex");
  const variant = ((parseInt(digest[16], 16) & 3) | 8).toString(16);
  return [
    digest.slice(0, 8),
    digest.slice(8, 12),
    "5" + digest.slice(13, 16),
    variant + digest.slice(17, 20),
    digest.slice(20, 32),
  ].join("-");
}

function stringField(value: unknown, max: number) {
  if (value === null) return "";
  if (typeof value !== "string" || value.length > max)
    throw new Error("Invalid Shopify event field");
  return value.trim();
}

function toCentralInstant(date: string, time: string) {
  const clock =
    /^(1[0-2]|[1-9])(?::([0-5]\d))?\s*(AM|PM)(?:\s*(CT|CST|CDT))?$/i.exec(
      time.toUpperCase(),
    );
  if (!clock) return null;

  const hours = (Number(clock[1]) % 12) + (clock[3] === "PM" ? 12 : 0);
  const localTime = String(hours).padStart(2, "0") + ":" + (clock[2] ?? "00");
  const clockAsUtc = Date.parse(date + "T" + localTime + ":00Z");
  const offsets = clock[4] === "CST" ? [6] : clock[4] === "CDT" ? [5] : [5, 6];
  const matching = offsets
    .map((offset) => new Date(clockAsUtc + offset * 3_600_000))
    .filter(
      (instant) =>
        eventLocalDate(instant) === date &&
        eventLocalTime(instant) === localTime,
    );
  // A nonexistent or ambiguous Chicago wall time is treated as date-only.
  return matching.length === 1 ? matching[0].toISOString() : null;
}

function artworkUrl(value: string) {
  if (!value) return null;
  try {
    const url = new URL(value, storefront);
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      return null;
    const sameStore =
      url.origin === storefront &&
      /^\/cdn\/shop\/files\/[^/]+$/.test(url.pathname);
    const shopifyCdn =
      url.hostname === "cdn.shopify.com" &&
      /^\/s\/files\/1\/1039\/6739\/2113\/files\/[^/]+$/.test(url.pathname);
    return sameStore || shopifyCdn ? url.href : null;
  } catch {
    return null;
  }
}

export function parseShopifyCalendar(html: string) {
  const calendars = Array.from(
    html.matchAll(
      /<northside-calendar(?:\s[^>]*)?>([\s\S]*?)<\/northside-calendar>/g,
    ),
  );
  if (calendars.length !== 1)
    throw new Error("Missing Shopify events calendar");
  const scripts = Array.from(
    calendars[0][1].matchAll(
      /<script\s+type="application\/json"\s+data-event-records\s*>([\s\S]*?)<\/script>/g,
    ),
  );
  if (scripts.length !== 1 || scripts[0][1].length > 40_000)
    throw new Error("Invalid Shopify events calendar");

  const rows: unknown = JSON.parse(scripts[0][1]);
  if (!Array.isArray(rows) || rows.length > 4)
    throw new Error("Invalid Shopify event count");

  const slots = new Set<number>();
  return rows.map((row: unknown) => {
    if (
      !row ||
      typeof row !== "object" ||
      Object.keys(row).length !== fieldNames.length ||
      !fieldNames.every((key) => Object.hasOwn(row, key))
    )
      throw new Error("Invalid Shopify event record");

    const { id, title, date, time, venue, details, category, flyerAlt, flyer } =
      row as CalendarRecord;
    if (
      typeof id !== "number" ||
      !Number.isInteger(id) ||
      id < 1 ||
      id > 4 ||
      slots.has(id)
    )
      throw new Error("Invalid Shopify event slot");
    slots.add(id);

    const name = stringField(title, 255);
    const localDate = stringField(date, 10);
    const dateOnly = Date.parse(localDate + "T00:00:00Z");
    if (
      !name ||
      !/^\d{4}-\d{2}-\d{2}$/.test(localDate) ||
      !Number.isFinite(dateOnly) ||
      new Date(dateOnly).toISOString().slice(0, 10) !== localDate
    )
      throw new Error("Invalid Shopify event date or title");

    stringField(category, 80);
    const startsAt = toCentralInstant(localDate, stringField(time, 80));
    const location = stringField(venue, 500) || null;
    const alt = stringField(flyerAlt, 255).slice(0, 250) || name.slice(0, 250);
    const image = artworkUrl(stringField(flyer, 2048));
    const slug = name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{Mark}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 76)
      .replace(/-$/, "");

    return upcomingEventSchema.parse({
      id: eventId(id),
      slug: (slug || "event") + "-" + id,
      title: name,
      description: stringField(details, 5000),
      localDate,
      startsAt,
      dateLabel: formatEventDate({ localDate, startsAt }),
      location,
      artwork: image ? { url: image, alt } : null,
    });
  });
}

export function upcomingShopifyCalendarEvents(
  events: PublicEvent[],
  now: Date,
) {
  const today = eventLocalDate(now);
  return events
    .filter(({ startsAt, localDate }) =>
      startsAt
        ? Date.parse(startsAt) >= now.getTime()
        : !!localDate && localDate >= today,
    )
    .sort(
      (first, second) =>
        (first.localDate ?? "").localeCompare(second.localDate ?? "") ||
        (first.startsAt ?? "9999").localeCompare(second.startsAt ?? "9999") ||
        first.title.localeCompare(second.title) ||
        first.slug.localeCompare(second.slug),
    );
}

async function fetchCalendar() {
  const response = await fetch(calendarUrl, {
    headers: { Accept: "text/html" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(4_000),
  });
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("text/html") ||
    Number(response.headers.get("content-length")) > maxHtmlBytes ||
    !response.body
  )
    throw new Error("Shopify events calendar unavailable");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxHtmlBytes) {
        await reader.cancel();
        throw new Error("Shopify events calendar too large");
      }
      html += decoder.decode(value, { stream: true });
    }
    return parseShopifyCalendar(html + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function readShopifyPublicEvents(now: Date) {
  if (cached && cached.expires > Date.now())
    return upcomingShopifyCalendarEvents(cached.events, now);

  loading ??= fetchCalendar()
    .then((events) => {
      cached = { events, expires: Date.now() + cacheMs };
      return events;
    })
    .finally(() => {
      loading = undefined;
    });
  return upcomingShopifyCalendarEvents(await loading, now);
}
