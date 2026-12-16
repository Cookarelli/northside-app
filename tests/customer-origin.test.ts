import { afterEach, expect, test, vi } from "vitest";
import config from "../apps/customer/next.config";

afterEach(() => vi.unstubAllEnvs());

test.each(["production", "development"])(
  "%s preserves only the intended same-origin exceptions without exposing callback referrers",
  async (environment) => {
    vi.stubEnv("NODE_ENV", environment);
    const rules = await config.headers!();
    const baseline = rules.find((rule) => rule.source === "/:path*")!;
    expect(baseline.headers).toContainEqual({
      key: "Referrer-Policy",
      value: "no-referrer",
    });
    const overrides = rules.filter((rule) =>
      rule.headers.some(
        (header) =>
          header.key === "Referrer-Policy" && header.value !== "no-referrer",
      ),
    );
    expect(overrides).toEqual([
      {
        source: "/account",
        headers: [{ key: "Referrer-Policy", value: "same-origin" }],
      },
      ...(environment === "development"
        ? [
            {
              source: "/staff/rewards/promotions",
              headers: [{ key: "Referrer-Policy", value: "same-origin" }],
            },
          ]
        : []),
    ]);
    for (const override of overrides)
      expect(rules.indexOf(override)).toBeGreaterThan(rules.indexOf(baseline));
  },
);
