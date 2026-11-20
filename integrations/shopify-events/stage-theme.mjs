import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [target, feed] = process.argv.slice(2);
if (!target || !feed || process.argv.length !== 4) {
  throw new Error(
    "Usage: node integrations/shopify-events/stage-theme.mjs <local theme copy> <https://candidate-host/api/mobile/v1/events>",
  );
}
const endpoint = new URL(feed);
if (
  endpoint.protocol !== "https:" ||
  endpoint.username ||
  endpoint.password ||
  endpoint.pathname !== "/api/mobile/v1/events" ||
  endpoint.search ||
  endpoint.hash
) {
  throw new Error(
    "Use the HTTPS published-events endpoint with no query, hash or credentials.",
  );
}

const root = resolve(target);
const source = fileURLToPath(new URL("./theme/", import.meta.url));
const assets = fileURLToPath(
  new URL("../../apps/customer/public/shopify-events/", import.meta.url),
);
const indexPath = join(root, "templates/index.json");
const rawIndex = await readFile(indexPath, "utf8");
const header = rawIndex.match(/^\s*\/\*[\s\S]*?\*\/\s*/)?.[0] ?? "";
const index = JSON.parse(rawIndex.slice(header.length));
const { northside_events: events, northside_opening: opening } =
  index.sections ?? {};
if (
  !(await stat(join(root, "layout/theme.liquid"))).isFile() ||
  !["northside-information", "northside-events-feed"].includes(events?.type) ||
  !["northside-promotion", "northside-events-feed"].includes(opening?.type) ||
  !index.order?.includes("northside_events") ||
  !index.order.includes("northside_opening")
) {
  throw new Error(
    "Expected the Northside storefront theme with existing Events and Grand Opening sections.",
  );
}

function feedSection(mode) {
  return {
    type: "northside-events-feed",
    settings: { mode, feed: endpoint.href },
  };
}

index.sections.northside_events = feedSection("home");
index.sections.northside_opening = feedSection("opening");
const hero = index.sections.northside_hero;
if (hero?.blocks?.opening) {
  delete hero.blocks.opening;
  hero.block_order = hero.block_order.filter((id) => id !== "opening");
}
const visitSettings = index.sections.northside_visit?.settings;
if (visitSettings?.note_label === "Grand Opening") {
  delete visitSettings.note_label;
  delete visitSettings.note;
}

const eventsPage = {
  sections: { northside_events: feedSection("page") },
  order: ["northside_events"],
};
await mkdir(join(root, "sections"), { recursive: true });
await mkdir(join(root, "assets"), { recursive: true });
await copyFile(
  join(source, "sections/northside-events-feed.liquid"),
  join(root, "sections/northside-events-feed.liquid"),
);
for (const filename of ["northside-events.css", "northside-events.js"]) {
  await copyFile(join(assets, filename), join(root, "assets", filename));
}
await writeFile(
  join(root, "templates/page.northside-events.json"),
  `${JSON.stringify(eventsPage, null, 2)}\n`,
);
await writeFile(indexPath, `${header}${JSON.stringify(index, null, 2)}\n`);
console.log(
  "Staged the Events page and homepage sections in the local Shopify theme copy.",
);
