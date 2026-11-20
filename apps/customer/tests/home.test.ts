import test from "node:test";
import assert from "node:assert/strict";
import { discoverHomeCollections, homeCollections } from "../lib/home";

test("Home uses published collection metadata without guessing release chronology", () => {
  const archive = { handle: "archive", title: "New releases archive" };
  const releases = {
    handle: "merchant-chosen-handle",
    title: " New   Arrivals ",
  };
  const featured = { handle: "staff", title: "Staff Picks" };
  assert.deepEqual(homeCollections([archive, releases, featured]), {
    featured,
    releases,
  });
  assert.equal(
    homeCollections([archive, { handle: "all", title: "All products" }])
      .releases,
    undefined,
  );
  assert.deepEqual(homeCollections([]), {
    featured: undefined,
    releases: undefined,
  });
});

test("Home discovers real merchandising collections on later pages using opaque cursors", async () => {
  const featured = { handle: "merchant-featured", title: "Featured products" };
  const releases = { handle: "merchant-release", title: "New releases" };
  const cursors: string[] = [];
  const result = await discoverHomeCollections(
    { nodes: [], pageInfo: { hasNextPage: true, endCursor: "opaque-page-2" } },
    async (after) => {
      cursors.push(after);
      return {
        nodes: [featured, releases],
        pageInfo: { hasNextPage: false, endCursor: null },
      };
    },
  );
  assert.deepEqual(cursors, ["opaque-page-2"]);
  assert.deepEqual(result, { featured, releases, complete: true });
});

test("Home never treats a bounded or broken collection search as a confirmed empty result", async () => {
  const first = {
    nodes: [],
    pageInfo: { hasNextPage: true, endCursor: "same-cursor" },
  };
  assert.equal(
    (await discoverHomeCollections(first, async () => first, 1)).complete,
    false,
  );
  await assert.rejects(
    () => discoverHomeCollections(first, async () => first),
    /pagination unavailable/,
  );
});
