// Production checks. One anonymous PKCE intent expires without sign-in or email. This uses the app's HTTP client and schemas, never
// the limited preview Shopify selection. No session, payment or basket writes.
import { createHash, randomBytes } from "node:crypto";
import { strict as assert } from "node:assert";
import { currentObservation } from "@northside/customer-contracts/mvp";
import { MobileApi, MobileFailure } from "../src/api/client";
import { createAppConfig } from "../config/app";
import eas from "../eas.json";

const profile = eas.build.production;
const origin = profile.env.MOBILE_PRODUCTION_API_ORIGIN;
const api = new MobileApi(origin, fetch, 15000, undefined, {variant: "production"});

async function check(label: string, run: () => Promise<void>) {
  try {
    await run();
    console.log("PASS", label);
  } catch (error) {
    console.error("BLOCKED", label, error instanceof MobileFailure ? error.code :
      error instanceof Error ? error.message : "connection failed");
    process.exitCode = 1;
  }
}

async function main() {
  for (const platform of ["ios", "android"] as const) {
    await check(platform + " production profile", async () => {
      const config = createAppConfig({
        ...profile.env, ...profile[platform].env, EAS_BUILD: "true",
        EAS_BUILD_PLATFORM: platform, EAS_BUILD_PROFILE: "production",
      });
      const app = config.extra?.mobile;
      assert.equal(app?.apiOrigin,"https://api.northsidecollectibles.com");
      assert.equal(app?.variant,"production");
      assert.equal(app?.nativeStore, true);
      assert.equal(app?.authReturnUri, "northside-collectibles://auth/return");
      assert(!app?.internalWalletQa && !app?.internalCounterQa && !app?.authApiOrigin);
      assert.equal(platform === "ios" ? config.ios?.bundleIdentifier : config.android?.package,
        "com.northsidecollectibles.customer");
    });
  }
  for (const feed of [undefined, "singles-new-arrivals"] as const) {
    await check(feed ?? "catalog", async () => {
      const page = await api.catalog({feed});
      assert(currentObservation(page), "expired feed");
      assert(page.products.length > 0, "empty feed");
      const detail = await api.product(page.products[0].handle);
      assert(currentObservation(detail) && detail.product.id === page.products[0].id, "product link mismatch");
    });
  }
  for (const [code, format, id] of [
    ["793397728021", "code128", "68224353927537"],
    ["0793397728021", "ean13", "68224353927537"],
    ["746134151026", "upc_a", "68224325419377"],
    ["https://northsidecollectibles.com/pages/slab-scan#69301056700785", "qr", "69301056700785"],
  ] as const) {
    await check("public lookup " + format, async () => {
      const result = await api.scan(code, undefined, format);
      assert(currentObservation(result), "expired scan");
      assert.equal(result.product.selectedVariantId, "gid://shopify/ProductVariant/" + id);
      if (result.kind === "product-detail") {
        const matched = result.product.variants.nodes.find(v => v.id === result.product.selectedVariantId);
        assert(matched && matched.identifiers.barcode === (format === "ean13" ? code.slice(1) : code), "barcode mismatch");
      }
    });
  }
  await check("unknown barcode", async () => {
    await assert.rejects(api.scan("999999999993", undefined, "upc_a"),
      (error: unknown) => error instanceof MobileFailure && error.code === "not_found");
  });
  const info = api.info();
  for (const key of ["scanLookupConfigured","nativeWalletEnabled","nativeBasketEnabled"] as const) {
    await check(key, async () => {
      assert((await info)[key] === true, "production /info must confirm support");
    });
  }
  await check("native sign-in initiation", async () => {
    const intent = await api.intent({
      variant: "production", appState: randomBytes(32).toString("base64url"),
      challengeMethod: "S256",
      challenge: createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url"),
    });
    // Never print the returned URL or intent.
    if (intent.startUrl !== api.base + "/auth/start?intent=" + intent.intentId ||
        Date.parse(intent.expiresAt) <= Date.now()) throw new Error("invalid sign-in response");
  });
  console.log("Still required on signed devices: camera, login, deletion, Wallet and retail handoff.");
}
void main();
