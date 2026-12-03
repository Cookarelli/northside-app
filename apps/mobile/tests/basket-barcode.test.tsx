import { describe, expect, it } from "@jest/globals";
import { basketBarcode } from "../src/shopping/code128";

describe("basket barcode encoding", () => {
  it("encodes leading zeros, Code C checksum and stop, with ten clear modules on each side", () => {
    const { bars, modules } = basketBarcode("0012345678901234");
    const widths: number[] = [];
    for (const [index, bar] of bars.entries()) {
      const previous = bars[index - 1];
      if (previous) widths.push(bar.x - previous.x - previous.width);
      widths.push(bar.width);
    }
    // Independent Code 128C vector: start, 00 12 34 56 78 90 12 34, checksum 93, stop.
    expect(widths.join("")).toBe("2112322122221122321311233311212411122141211122321311231113412331112");
    expect(bars[0].x).toBe(10);
    const last = bars[bars.length - 1];
    expect(modules - last.x - last.width).toBe(10);
  });

  it.each(["", "793397728021", "001234567890123X", "00123456789012345"])(
    "rejects malformed basket reference %j",
    (value) => expect(() => basketBarcode(value)).toThrow("Invalid basket barcode"),
  );
});
