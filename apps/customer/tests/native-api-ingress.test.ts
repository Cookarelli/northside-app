import test from "node:test";
import assert from "node:assert/strict";
import {
  isProductionMobileApiHost,
  nativeIngressAllowed,
  productionIngressAllowed,
} from "../lib/native-api-ingress";
const host =
  "northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app";

test("production API permits guest mobile reads and preserves the exact Shopify relay and agreements", () => {
  const api = "https://api.northsidecollectibles.com";
  for (const path of [
    "info",
    "events",
    "releases",
    "catalog?q=topps",
    "catalog/topps?after=cursor",
  ])
    assert.equal(
      productionIngressAllowed(`${api}/api/mobile/v1/${path}`, "GET"),
      true,
    );
  for (const method of ["GET", "OPTIONS", "POST"])
    assert.equal(
      productionIngressAllowed(`${api}/api/shopify/service-email`, method),
      true,
    );
  for (const method of ["GET", "HEAD"])
    for (const service of ["grading", "consignment"])
      assert.equal(
        productionIngressAllowed(
          `${api}/terms/${service}-site-2026-11-14.pdf`,
          method,
        ),
        true,
      );
});

test("production guest ingress keeps write, staff and authenticated feature routes closed", () => {
  const host = "api.northsidecollectibles.com";
  for (const path of [
    "/staff",
    "/api/private/me",
    "/preview",
    "/api/shopify/contact-email",
    "/api/shopify/service-email?preview=true",
    "/terms/draft.pdf",
    "/api/mobile/v1/me",
    "/api/mobile/v1/me/account-terms",
    "/api/mobile/v1/auth/start?intent=example",
    "/api/mobile/v1/scan?format=qr",
    "/api/mobile/v1/scan/",
    "/api/mobile/v1/shopping",
    "/api/mobile/v1/shop-cart",
    "/api/mobile/v1/events?draft=true",
    "/api/mobile/v1/catalog/detail/nested",
  ]) {
    for (const method of ["GET", "POST", "OPTIONS"])
      assert.equal(
        productionIngressAllowed(`http://localhost:3000${path}`, method, host),
        false,
        `${method} ${path}`,
      );
  }
  assert.equal(
    productionIngressAllowed(`https://${host}/api/mobile/v1/catalog`, "POST"),
    false,
  );
  assert.equal(
    productionIngressAllowed(`https://${host}/staff`, "GET", "preview.example"),
    false,
  );
  assert.equal(
    productionIngressAllowed(
      "https://preview.example/staff",
      "GET",
      "preview.example",
    ),
    true,
  );
});
test("only the exact queryless POST can enter production Scan", () => {
  const url = "https://api.northsidecollectibles.com/api/mobile/v1/scan";
  assert.equal(productionIngressAllowed(url, "POST"), true);
  for (const method of ["GET", "HEAD", "PUT", "OPTIONS", "DELETE"])
    assert.equal(productionIngressAllowed(url, method), false);
});
test("only the exact immutable production deployment host shares branded ingress", () => {
  const immutable =
    "northside-customer-example123-northside-collectibles.vercel.app";
  const environment = {
    VERCEL_URL: immutable,
    VERCEL_ENV: "production",
    NORTHSIDE_MOBILE_ENVIRONMENT: "production",
  };
  const url = (path: string) => "https://" + immutable + path;
  assert.equal(isProductionMobileApiHost(url("/"), null, environment), true);
  assert.equal(
    productionIngressAllowed(
      url("/api/mobile/v1/scan"),
      "POST",
      null,
      environment,
    ),
    true,
  );
  assert.equal(
    productionIngressAllowed(url("/staff"), "GET", null, environment),
    false,
  );
  assert.equal(
    productionIngressAllowed(
      url("/api/mobile/v1/shopping"),
      "POST",
      null,
      environment,
    ),
    false,
  );
  assert.equal(
    isProductionMobileApiHost("https://" + host + "/", null, environment),
    false,
  );
  assert.equal(
    isProductionMobileApiHost(
      "https://project-wtf54.vercel.app/",
      null,
      environment,
    ),
    false,
  );
  assert.equal(
    isProductionMobileApiHost(url("/"), null, {
      ...environment,
      VERCEL_ENV: "preview",
    }),
    false,
  );
});
test("native API preview default preserves scan/shopping and keeps website, checkout, auth, staff and assets closed", () => {
  for (const path of ["/api/mobile/v1/scan", "/api/mobile/v1/shopping"])
    assert.equal(
      nativeIngressAllowed(`https://${host}${path}`, "POST", host),
      true,
    );
  for (const path of [
    "/",
    "/shop",
    "/staff",
    "/api/private/store",
    "/api/commerce/cart",
    "/api/mobile/v1/auth/intents",
    "/api/mobile/v1/me",
    "/_next/static/app.js",
    "/api/mobile/v1/scan?unexpected=1",
    "/api/mobile/v1/shopping/",
  ])
    for (const method of ["GET", "POST", "DELETE", "OPTIONS"])
      assert.equal(
        nativeIngressAllowed(`https://${host}${path}`, method, host),
        false,
      );
  assert.equal(
    nativeIngressAllowed(`https://${host}/api/mobile/v1/shopping`, "GET", host),
    false,
  );
});
test("other protected hosts are unchanged; missing API routing is inert and malformed configuration fails closed", () => {
  assert.equal(
    nativeIngressAllowed(
      "https://protected-preview.vercel.app/staff",
      "GET",
      host,
    ),
    true,
  );
  assert.equal(
    nativeIngressAllowed("https://production.example/shop", "GET"),
    true,
  );
  assert.equal(
    nativeIngressAllowed(
      `https://${host}/api/mobile/v1/shopping`,
      "POST",
      "https://" + host,
    ),
    false,
  );
});
test("actual Host takes precedence over an internal Next URL; forwarded-host cannot choose policy", () => {
  assert.equal(
    nativeIngressAllowed("http://127.0.0.1:3100/shop", "GET", host, host),
    false,
  );
  assert.equal(
    nativeIngressAllowed(
      "http://127.0.0.1:3100/api/mobile/v1/scan",
      "POST",
      host,
      host.toUpperCase(),
    ),
    true,
  );
});
test("reserved public API hostname fails closed if an updated deployment drops its env setting", () => {
  assert.equal(nativeIngressAllowed(`https://${host}/`, "GET"), false);
  assert.equal(
    nativeIngressAllowed(`https://${host}/api/mobile/v1/shopping`, "POST"),
    false,
  );
});

test("the native preview alias accepts only an unqualified GET of public events", () => {
  const events = `https://${host}/api/mobile/v1/events`;
  assert.equal(nativeIngressAllowed(events, "GET", host), true);
  assert.equal(nativeIngressAllowed(events, "GET"), false);
  assert.equal(nativeIngressAllowed(events, "POST", host), false);
  assert.equal(
    nativeIngressAllowed(events + "?draft=true", "GET", host),
    false,
  );
});

test("account terms API obeys the existing customer window and only legal PDFs are public", () => {
  const path = `https://${host}/api/mobile/v1/me/account-terms`;
  for (const method of ["GET", "POST"]) {
    assert.equal(nativeIngressAllowed(path, method, host), false);
    assert.equal(nativeIngressAllowed(path, method, host, null, true), true);
  }
  const pdf = `https://${host}/terms/grading-site-2026-11-14.pdf`;
  assert.equal(nativeIngressAllowed(pdf, "GET", host), true);
  assert.equal(nativeIngressAllowed(pdf, "HEAD", host), true);
  assert.equal(nativeIngressAllowed(pdf, "POST", host), false);
  assert.equal(nativeIngressAllowed(pdf, "GET"), false);
  const general = `https://${host}/terms/general/12345678-1111-4111-8111-123456789012.pdf`;
  assert.equal(nativeIngressAllowed(general, "GET", host), true);
  assert.equal(
    nativeIngressAllowed(`https://${host}/terms/draft.pdf`, "GET", host),
    false,
  );
});

test("server-managed public catalog reads are available without opening customer service routes", () => {
  for (const path of [
    "/api/mobile/v1/catalog",
    "/api/mobile/v1/catalog?q=topps",
    "/api/mobile/v1/catalog/topps-series-one?after=cursor",
  ]) {
    assert.equal(
      nativeIngressAllowed(`https://${host}${path}`, "GET", host),
      true,
    );
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"])
      assert.equal(
        nativeIngressAllowed(`https://${host}${path}`, method, host),
        false,
      );
  }
  for (const path of [
    "/api/mobile/v1/catalog/",
    "/api/mobile/v1/catalog/UPPERCASE",
    "/api/mobile/v1/catalog/item/extra",
  ])
    assert.equal(
      nativeIngressAllowed(`https://${host}${path}`, "GET", host),
      false,
    );
});

test("explicit customer-service ingress exposes only the supported native methods and paths", () => {
  const allowed: [string, string][] = [
    ...[
      "auth/intents",
      "auth/exchange",
      "auth/renew",
      "auth/logout",
      "me/service-requests",
      "me/tracking/terms",
      "me/deletion-request",
    ].map((path) => ["POST", path] as [string, string]),
    ...[
      "auth/start?intent=" + "A".repeat(43),
      "auth/callback?code=SAMPLE&state=SAMPLE",
      "info",
      "releases",
      "me",
      "me/orders?after=cursor",
      "me/wallet",
      "me/breaks",
      "me/deletion-request",
      "me/service-requests",
      "me/service-requests/config",
      "me/request-photos?photo_id=00000000-0000-4000-8000-000000000001",
      "me/cards",
      "me/consignments/00000000-0000-4000-8000-000000000001",
      "me/tracking/grading",
      "me/tracking/consignment/00000000-0000-4000-8000-000000000001/photos/00000000-0000-4000-8000-000000000002",
    ].map((path) => ["GET", path] as [string, string]),
    [
      "POST",
      "me/request-photos?request_id=00000000-0000-4000-8000-000000000001&photo_id=00000000-0000-4000-8000-000000000002",
    ],
  ];
  for (const [method, path] of allowed) {
    const url = `https://${host}/api/mobile/v1/${path}`;
    assert.equal(
      nativeIngressAllowed(url, method, host, null, true),
      true,
      `${method} ${path}`,
    );
    assert.equal(
      nativeIngressAllowed(url, method, host, null, false),
      false,
      `disabled ${method} ${path}`,
    );
    assert.equal(
      nativeIngressAllowed(url, method, undefined, null, true),
      false,
      `unconfigured ${method} ${path}`,
    );
  }
});

test("customer-service opt-in never opens staff, browser, private, checkout or future native routes", () => {
  for (const path of [
    "/",
    "/account",
    "/staff",
    "/api/private/service-requests",
    "/api/private/service-request-photos",
    "/api/commerce/cart",
    "/_next/static/app.js",
    "/api/mobile/v1/staff",
    "/api/mobile/v1/me/admin",
    "/api/mobile/v1/me/service-requests/unknown",
    "/api/mobile/v1/auth/intents/extra",
    "/api/mobile/v1/me/tracking/grading/not-a-uuid",
  ]) {
    for (const method of ["GET", "POST", "PUT", "DELETE", "OPTIONS"])
      assert.equal(
        nativeIngressAllowed(
          `https://${host}${path}`,
          method,
          host,
          null,
          true,
        ),
        false,
        `${method} ${path}`,
      );
  }
  assert.equal(
    nativeIngressAllowed(
      `https://${host}/api/mobile/v1/me`,
      "POST",
      host,
      null,
      true,
    ),
    false,
  );
  assert.equal(
    nativeIngressAllowed(
      `https://${host}/api/mobile/v1/auth/intents?extra=1`,
      "POST",
      host,
      null,
      true,
    ),
    false,
  );
});

test("only a windowed QA POS request can reach the cashier handler on the native alias", () => {
  const url = "https://" + host + "/api/pos/basket";
  for (const method of ["POST", "OPTIONS"]) {
    assert.equal(nativeIngressAllowed(url, method, host, host, true), true);
    assert.equal(nativeIngressAllowed(url, method, host, host, false), false);
    assert.equal(nativeIngressAllowed(url + "?debug=1", method, host, host, true), false);
    assert.equal(productionIngressAllowed("https://api.northsidecollectibles.com/api/pos/basket", method), false);
  }
  for (const method of ["GET", "PUT", "DELETE"])
    assert.equal(nativeIngressAllowed(url, method, host, host, true), false);
});
