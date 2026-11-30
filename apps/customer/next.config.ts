import type { NextConfig } from "next";
import path from "node:path";
import { counterQaLocalEnabled } from "./lib/policy.mjs";

const config: NextConfig = {
  ...(counterQaLocalEnabled(process.env)
    ? { allowedDevOrigins: [new URL(process.env.APP_ORIGIN!).hostname] }
    : {}),
  turbopack: { root: path.resolve(__dirname, "../..") },
  poweredByHeader: false,
  transpilePackages: [
    "@northside/data",
    "@northside/domain",
    "@northside/shopify",
  ],
  serverExternalPackages: ["@electric-sql/pglite", "zxing-wasm", "postgres"],
  outputFileTracingIncludes: {
    "/api/show-qr/*": ["./public/vendor/zxing-wasm/3.1.4/zxing_writer.wasm"],
    "/api/private/grading/operations": [
      "./public/vendor/zxing-wasm/3.1.4/zxing_writer.wasm",
    ],
    "/api/private/store": [
      "./public/vendor/zxing-wasm/3.1.4/zxing_writer.wasm",
    ],
  },
  devIndicators: false,
  logging: { incomingRequests: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/account",
        // Native same-origin login POSTs need Origin; external referrers stay hidden.
        headers: [{ key: "Referrer-Policy", value: "same-origin" }],
      },
      ...(process.env.NODE_ENV === "production"
        ? []
        : [
            {
              source: "/staff/rewards/promotions",
              headers: [{ key: "Referrer-Policy", value: "same-origin" }],
            },
          ]),
    ];
  },
};
export default config;
