import "server-only";
import { previewId, type openPreviewDatabase } from "./grading-preview";
import { saveShow } from "./measurement";

const retailFloor = "6800 Forest Hills Rd, Unit 3, Loves Park, IL 61111";

const events = [
  {
    slug: "grand-opening",
    title: "Northside Collectibles Grand Opening",
    local_date: "2026-12-12",
    local_time: "14:00",
    description:
      "Visit Northside Collectibles in Loves Park for our grand opening.",
    location: retailFloor,
    published: true,
    editor_notes: "Optional: add approved grand opening artwork and alt text.",
  },
  {
    slug: "northside-card-show",
    title: "Northside Card Show",
    local_date: "2027-01-30",
    description: "Join us for the first Northside Card Show.",
    published: true,
    editor_notes:
      "Confirm the show hours and venue details. Add approved show artwork and alt text.",
  },
  {
    slug: "black-friday",
    title: "Black Friday at Northside",
    local_date: "2026-11-27",
    description: "Visit Northside Collectibles on Black Friday.",
    editor_notes:
      "Confirm hours, planned activities, and any approved offers and terms before publishing.",
  },
  {
    slug: "food-drive",
    title: "Northside Food Drive",
    local_date: "2026-11-27",
    description:
      "Northside Collectibles is planning a food drive for the holiday season.",
    editor_notes:
      "Working names heard: Cans for Cards and Cans for Cardboard. Confirm the final name, charity partner, who provides the bin and where it goes, accepted items, the intended November 27 start and the end date, and any card exchange terms, limits and eligibility. No exchange is approved.",
  },
  {
    slug: "trade-night",
    title: "Trade Night",
    description:
      "Bring cards in a binder or case, meet other collectors, and make trades together.",
    editor_notes:
      "Options discussed: Friday, December 18 at 4:00 PM CT, or Saturday, December 19 before the game, around 4:00 PM CT. Windows discussed were 4–7 PM or 4–8 PM CT. Confirm the date, opening and closing times, and any participation details.",
  },
  {
    slug: "bears-bills-watch-party",
    title: "Bears at Bills Watch Party",
    local_date: "2026-12-19",
    description:
      "A possible watch party at Northside for the Chicago Bears at Buffalo Bills game.",
    editor_notes:
      "Official game kickoff: Saturday, December 19 at 7:20 PM CT (chicagobears.com/schedule). The store event is tentative and its start time is undecided. Confirm whether it is happening, doors and end time, and any approved offers.",
  },
  {
    slug: "christmas-event",
    title: "Christmas Event",
    description: "A possible Christmas gathering at Northside Collectibles.",
    editor_notes:
      "Confirm whether the store will hold an event, its date and time, the activities, and any approved offers.",
  },
];

export async function seedEventReview(
  preview: Awaited<ReturnType<typeof openPreviewDatabase>>,
) {
  const ids = events.map((_, index) => previewId(9101 + index));
  await preview.run("staff", async (db, actor) => {
    const { rows } = await db.query<{ id: string }>(
      "select id from ns.show_events where tenant_id=$1 and id=any($2::uuid[])",
      [actor.tenant_id, ids],
    );
    const seeded = new Set(rows.map(({ id }) => id));
    for (const [index, event] of events.entries()) {
      if (!seeded.has(ids[index]))
        await saveShow(
          db,
          actor,
          { ...event, id: ids[index], brand: "northside" },
          true,
        );
    }
  });
}
