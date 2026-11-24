import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseShopifyCalendar,
  readShopifyPublicEvents,
  upcomingShopifyCalendarEvents,
} from "../lib/server/shopify-public-events";

const opening = {
  id: 1,
  title: "Grand Opening",
  date: "2026-12-12",
  time: "2:00 PM CT",
  venue: "6800 Forest Hills Road, Suite 3, Loves Park, IL 61111",
  details: "First 200 kids get an exclusive Zquishy.",
  category: "opening",
  flyerAlt: "Grand Opening",
  flyer: null,
};
const cardShow = {
  ...opening,
  id: 2,
  title: "Northside Card Show",
  date: "2027-01-30",
  time: "",
  venue: "",
  details: "Join us for the first Northside Card Show.",
  category: "card-show",
  flyerAlt: "Northside Card Show",
};

const calendar = (rows: unknown[]) =>
  '<northside-calendar class="ns ns-events-calendar">' +
  '<script type="application/json" data-event-records>' +
  JSON.stringify(rows).replaceAll("<", "\\u003c") +
  "</script></northside-calendar>";

test("projects the two verified live event shapes and stable slot identities", () => {
  const [first, second] = parseShopifyCalendar(calendar([opening, cardShow]));
  assert.match(
    first.id,
    /^[0-9a-f-]{14}5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  assert.equal(first.startsAt, "2026-12-12T20:00:00.000Z");
  assert.equal(first.dateLabel, "Saturday, December 12, 2026 · 2:00 PM CT");
  assert.equal(first.description, "First 200 kids get an exclusive Zquishy.");
  assert.equal(second.startsAt, null);
  assert.equal(second.dateLabel, "Saturday, January 30, 2027");
  assert.equal(second.location, null);
  assert.equal(
    parseShopifyCalendar(
      calendar([{ ...opening, title: "Renamed opening" }]),
    )[0].id,
    first.id,
  );
});

test("applies Central daylight saving, treats ambiguous clock time as date-only", () => {
  const records = parseShopifyCalendar(
    calendar([
      { ...opening, date: "2026-07-25", time: "2 PM CT" },
      { ...opening, id: 2, date: "2026-11-01", time: "1:30 AM CT" },
      { ...opening, id: 3, date: "2026-11-01", time: "1:30 AM CST" },
      { ...opening, id: 4, date: "2027-03-14", time: "2:30 AM CT" },
    ]),
  );
  assert.deepEqual(
    records.map(({ startsAt }) => startsAt),
    ["2026-07-25T19:00:00.000Z", null, "2026-11-01T07:30:00.000Z", null],
  );
});

test("keeps a time-unconfirmed event through Chicago midnight only", () => {
  const records = parseShopifyCalendar(calendar([cardShow, opening]));
  const titles = (now: string) =>
    upcomingShopifyCalendarEvents(records, new Date(now)).map(
      ({ title }) => title,
    );
  assert.deepEqual(titles("2026-12-12T20:00:00.000Z"), [
    "Grand Opening",
    "Northside Card Show",
  ]);
  assert.deepEqual(titles("2026-12-12T20:00:00.001Z"), ["Northside Card Show"]);
  assert.deepEqual(titles("2027-01-31T05:59:59.999Z"), ["Northside Card Show"]);
  assert.deepEqual(titles("2027-01-31T06:00:00.000Z"), []);
});

test("rejects unrelated scripts, unpublished shapes, duplicate slots and impossible dates", () => {
  assert.throws(() =>
    parseShopifyCalendar(
      '<script type="application/json" data-event-records>[]</script>',
    ),
  );
  assert.throws(() =>
    parseShopifyCalendar(calendar([opening]) + calendar([cardShow])),
  );
  assert.throws(() =>
    parseShopifyCalendar(calendar([{ ...opening, published: false }])),
  );
  assert.throws(() => parseShopifyCalendar(calendar([opening, opening])));
  assert.throws(() =>
    parseShopifyCalendar(calendar([{ ...opening, date: "2027-02-29" }])),
  );
  assert.deepEqual(parseShopifyCalendar(calendar([])), []);
});

test("accepts only Northside Shopify public artwork", () => {
  const [shop, cdn, offsite, anotherShop] = parseShopifyCalendar(
    calendar([
      {
        ...opening,
        flyer:
          "//northsidecollectibles.com/cdn/shop/files/opening.jpg?width=1350",
      },
      {
        ...cardShow,
        flyer:
          "https://cdn.shopify.com/s/files/1/1039/6739/2113/files/card-show.png",
      },
      {
        ...opening,
        id: 3,
        flyer:
          "https://northsidecollectibles.com.example.com/cdn/shop/files/opening.jpg",
      },
      {
        ...opening,
        id: 4,
        flyer:
          "https://cdn.shopify.com/s/files/1/1111/2222/3333/files/opening.jpg",
      },
    ]),
  );
  assert.equal(
    shop.artwork?.url,
    "https://northsidecollectibles.com/cdn/shop/files/opening.jpg?width=1350",
  );
  assert.equal(cdn.artwork?.alt, "Northside Card Show");
  assert.equal(offsite.artwork, null);
  assert.equal(anotherShop.artwork, null);
});

test("fetches the fixed public page without following redirects and re-filters cached events", async (context) => {
  const mockFetch = context.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(
        url,
        "https://northsidecollectibles.com/pages/contact?view=northside-events",
      );
      assert.equal(options.redirect, "error");
      assert.equal(options.cache, "no-store");
      return new Response(calendar([opening, cardShow]), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  );
  const before = await readShopifyPublicEvents(
    new Date("2026-12-12T19:59:59Z"),
  );
  const after = await readShopifyPublicEvents(new Date("2026-12-12T20:00:01Z"));
  assert.deepEqual(
    before.map(({ title }) => title),
    ["Grand Opening", "Northside Card Show"],
  );
  assert.deepEqual(
    after.map(({ title }) => title),
    ["Northside Card Show"],
  );
  assert.equal(mockFetch.mock.callCount(), 1);
});
