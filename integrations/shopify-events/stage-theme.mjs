import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tradeNightMarkup } from "./trade-night.mjs";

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
const announcementPath = join(root, "sections/header-group.json");
const { prefix: indexPrefix, contents: index } = parseThemeJson(
  await readFile(indexPath, "utf8"),
);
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

function parseThemeJson(raw) {
  const prefix = raw.match(/^\s*\/\*[\s\S]*?\*\/\s*/)?.[0] ?? "";
  return { prefix, contents: JSON.parse(raw.slice(prefix.length)) };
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

const rawHeader = await readFile(announcementPath, "utf8").catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return null;
});
const headerGroup = rawHeader === null ? null : parseThemeJson(rawHeader);
let announcementRemoved = false;
const staleOpeningAnnouncement =
  "GRAND OPENING · NOVEMBER 20 · RIBBON CUTTING AT 3 PM";
for (const [id, section] of Object.entries(
  headerGroup?.contents.sections ?? {},
)) {
  if (section.type !== "header-announcements") continue;
  const staleBlocks = Object.entries(section.blocks ?? {})
    .filter(
      ([, block]) =>
        block.type === "_announcement" &&
        block.settings?.text === staleOpeningAnnouncement,
    )
    .map(([blockId]) => blockId);
  if (staleBlocks.length === 0) continue;

  announcementRemoved = true;
  for (const blockId of staleBlocks) delete section.blocks[blockId];
  if (section.block_order) {
    section.block_order = section.block_order.filter(
      (blockId) => !staleBlocks.includes(blockId),
    );
  }
  if (Object.keys(section.blocks).length === 0) {
    delete headerGroup.contents.sections[id];
    headerGroup.contents.order = headerGroup.contents.order.filter(
      (sectionId) => sectionId !== id,
    );
  }
}

const eventsPage = {
  sections: { northside_events: feedSection("page") },
  order: ["northside_events"],
};
await mkdir(join(root, "sections"), { recursive: true });
await mkdir(join(root, "assets"), { recursive: true });
await mkdir(join(root, "snippets"), { recursive: true });
await writeFile(
  join(root, "snippets/northside-trade-night.liquid"),
  `{% doc %}Displays the permanent Northside Trade Night guide.{% enddoc %}\n${tradeNightMarkup()}\n`,
);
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
await writeFile(indexPath, `${indexPrefix}${JSON.stringify(index, null, 2)}\n`);
if (announcementRemoved) {
  await writeFile(
    announcementPath,
    `${headerGroup.prefix}${JSON.stringify(headerGroup.contents, null, 2)}\n`,
  );
}
console.log(
  "Staged the Events page and homepage sections in the local Shopify theme copy.",
);
