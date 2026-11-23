import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("staging removes the old opening announcement and preserves the rest of the header", async (t) => {
  const theme = await mkdtemp(join(tmpdir(), "northside-test-theme-"));
  t.after(() => rm(theme, { recursive: true, force: true }));
  await Promise.all(
    ["layout", "templates", "sections"].map((dir) => mkdir(join(theme, dir))),
  );
  await writeFile(
    join(theme, "layout/theme.liquid"),
    "{% sections 'header-group' %}",
  );
  await writeFile(
    join(theme, "templates/index.json"),
    JSON.stringify({
      sections: {
        northside_events: { type: "northside-information" },
        northside_opening: { type: "northside-promotion" },
      },
      order: ["northside_events", "northside_opening"],
    }),
  );

  const oldOpening = {
    type: "_announcement",
    settings: { text: "GRAND OPENING · NOVEMBER 20 · RIBBON CUTTING AT 3 PM" },
  };
  const storeHours = {
    type: "_announcement",
    settings: { text: "See our regular store hours", link: "/pages/contact" },
  };
  const header = {
    type: "header",
    name: "Header group",
    sections: {
      onlyOpening: {
        type: "header-announcements",
        blocks: { oldOpening },
        block_order: ["oldOpening"],
      },
      announcements: {
        type: "header-announcements",
        blocks: { oldOpening, storeHours },
        block_order: ["oldOpening", "storeHours"],
        settings: { speed: 5, padding_block_start: 15 },
      },
      navigation: { type: "header", settings: { menu: "review-navigation" } },
    },
    order: ["onlyOpening", "announcements", "navigation"],
  };
  const prefix = "/* Shopify-generated section settings */\n";
  const headerPath = join(theme, "sections/header-group.json");
  await writeFile(headerPath, prefix + JSON.stringify(header));

  const stage = () =>
    execFileSync(process.execPath, [
      fileURLToPath(new URL("./stage-theme.mjs", import.meta.url)),
      theme,
      "https://candidate.example.test/api/mobile/v1/events",
    ]);
  stage();
  const eventsSection = await readFile(
    join(theme, "sections/northside-events-feed.liquid"),
    "utf8",
  );
  const tradeNight = await readFile(
    join(theme, "snippets/northside-trade-night.liquid"),
    "utf8",
  );
  assert.match(eventsSection, /{% render 'northside-trade-night' %}/);
  assert.match(tradeNight, /<h2>Trade Night<\/h2>/);
  assert.match(tradeNight, /Bring cards you’re open to trading/);
  const staged = await readFile(headerPath, "utf8");
  assert.ok(staged.startsWith(prefix));
  assert.deepEqual(JSON.parse(staged.slice(prefix.length)), {
    ...header,
    sections: {
      announcements: {
        ...header.sections.announcements,
        blocks: { storeHours },
        block_order: ["storeHours"],
      },
      navigation: header.sections.navigation,
    },
    order: ["announcements", "navigation"],
  });
  stage();
  assert.equal(await readFile(headerPath, "utf8"), staged);
});
