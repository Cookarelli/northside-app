import { expect, it, jest } from "@jest/globals";
import { boundedText } from "../src/api/client";
import {
  catalogSearchQuery,
  displayProductTitle,
} from "../src/mvp/product-title";

it.each([
  [
    "gid://shopify/Product/15993232949617",
    "2023–24 MVP Hockey Retail Box",
    "2023-24 MVP Hockey Retail Box",
  ],
  [
    "gid://shopify/Product/15993233277297",
    "2023–24 Panini NBA Prizm Hanger Box",
    "2023-24 Panini NBA Prizm Hanger Box",
  ],
  [
    "gid://shopify/Product/15993232818545",
    "2023–24 MVP Hockey Blaster Box",
    "2023–24 MVP Hockey Blaster Box",
  ],
  [
    "gid://shopify/Product/15993203917169",
    "2021 Pokémon Shining Fates ETB",
    "2021 Pokémon Shining Fates ETB",
  ],
])("displays the catalog title for %s", (id, title, expected) => {
  expect(displayProductTitle({ id, title })).toBe(expected);
});

it.each([
  ["2023-24 MVP Hockey Retail Box", "2023–24 MVP Hockey Retail Box"],
  [
    "2023-24 PANINI NBA PRIZM HANGER BOX",
    "2023–24 PANINI NBA PRIZM HANGER BOX",
  ],
  ["2023-24 MVP", "2023-24 MVP"],
  ["2021 Pokémon", "2021 Pokémon"],
])("preserves or translates an exact catalog query %s", (query, expected) => {
  expect(catalogSearchQuery(query)).toBe(expected);
});

it("decodes streamed titles with UTF-8 characters split across chunks", async () => {
  const titles = ["2023–24 MVP Hockey Retail Box", "Pokémon Shining Fates"];
  const bytes = new TextEncoder().encode(JSON.stringify(titles));
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        const split = bytes.indexOf(0xe2) + 1;
        controller.enqueue(bytes.subarray(0, split));
        controller.enqueue(bytes.subarray(split));
        controller.close();
      },
    }),
  );
  const standardResponse = Response;
  // Reproduce the typed-array text decoding in the native Response polyfill.
  const nativeResponse = jest
    .spyOn(globalThis, "Response")
    .mockImplementation(
      (input) =>
        new standardResponse(
          input instanceof Uint8Array ? String.fromCharCode(...input) : input,
        ),
    );
  try {
    expect(JSON.parse(await boundedText(response))).toEqual(titles);
  } finally {
    nativeResponse.mockRestore();
  }
});
