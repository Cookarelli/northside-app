import test from "node:test";
import assert from "node:assert/strict";
import { counterQaOrigin } from "../lib/counter-qa-host";
import { NORTHSIDE_NATIVE_API_PREVIEW_HOST } from "../lib/native-api-ingress";
import { mobileHandler } from "../lib/server/mobile/http";

const nativeOrigin = `https://${NORTHSIDE_NATIVE_API_PREVIEW_HOST}`;
const staffOrigin =
  "https://northside-customer-pilot-git-in-a7ee5f-steves-projects-e37a4ef4.vercel.app";
const project = "nrsuosydvjqovrevmych";
const pooler = (role: string, target = project) =>
  `postgresql://${role}.${target}:fixture@aws-0-us-east-2.pooler.supabase.com:6543/postgres`;
const start = Date.parse("2026-11-30T21:05:00.000Z");
const end = start + 24 * 60 * 60 * 1000;
const preview = {
  NODE_ENV: "production" as const,
  VERCEL: "1",
  VERCEL_ENV: "preview",
  NORTHSIDE_COUNTER_REHEARSAL: "hosted-qa",
  NORTHSIDE_MOBILE_ENVIRONMENT: "staging",
  NORTHSIDE_FIXTURES: "0",
  DATA_MODE: "postgres",
  NORTHSIDE_DATA_SCOPE: "customer",
  APP_ORIGIN: staffOrigin,
  NORTHSIDE_NATIVE_API_HOST: NORTHSIDE_NATIVE_API_PREVIEW_HOST,
  NORTHSIDE_MOBILE_AUTH_ORIGIN: nativeOrigin,
  NORTHSIDE_MOBILE_CUSTOMER_SERVICES_APPROVED: "true",
  NORTHSIDE_MOBILE_QA_APPROVED_AT: new Date(start).toISOString(),
  NORTHSIDE_MOBILE_QA_EXPIRES_AT: new Date(end).toISOString(),
  NORTHSIDE_DATA_DATABASE_URL: pooler("northside_customer_server"),
  AUTH_DATABASE_URL: pooler("northside_auth"),
  DATABASE_URL: pooler("northside_runtime"),
};

test("hosted counter selects native and protected staff origins during the existing QA window", () => {
  assert.equal(counterQaOrigin("native", preview, start), nativeOrigin);
  assert.equal(counterQaOrigin("staff", preview, start), staffOrigin);
  assert.equal(counterQaOrigin("native", preview, end - 1), nativeOrigin);
  assert.equal(counterQaOrigin("native", preview, start - 1), null);
  assert.equal(counterQaOrigin("staff", preview, end), null);
  const nativeOnly = { ...preview, APP_ORIGIN: nativeOrigin };
  assert.equal(counterQaOrigin("native", nativeOnly, start), nativeOrigin);
  assert.equal(counterQaOrigin("staff", nativeOnly, start), null);
});

test("hosted counter fails closed outside exact Vercel Preview and QA project isolation", () => {
  for (const overrides of [
    { VERCEL: undefined },
    { VERCEL_ENV: "production" },
    { NORTHSIDE_COUNTER_REHEARSAL: "1" },
    { NORTHSIDE_MOBILE_ENVIRONMENT: "production" },
    { NORTHSIDE_FIXTURES: "1" },
    { DATA_MODE: "sqlite" },
    { NORTHSIDE_DATA_SCOPE: "control" },
    { NORTHSIDE_NATIVE_API_HOST: "preview.example" },
    { NORTHSIDE_MOBILE_CUSTOMER_SERVICES_APPROVED: "false" },
    { APP_ORIGIN: "https://api.northsidecollectibles.com" },
    { APP_ORIGIN: "https://unapproved-preview.vercel.app" },
    { AUTH_DATABASE_URL: pooler("northside_auth", "wrongproject") },
    { DATABASE_URL: pooler("postgres") },
    {
      NORTHSIDE_DATA_DATABASE_URL: pooler(
        "northside_customer_server",
        "wrongproject",
      ),
    },
    { NORTHSIDE_DATA_DATABASE_URL: "" },
    {
      NORTHSIDE_DATA_DATABASE_URL: `postgresql://postgres:fixture@db.${project}.supabase.co/postgres`,
    },
    {
      NORTHSIDE_DATA_DATABASE_URL: `postgresql://northside_customer_server.${project}:fixture@pooler.supabase.com.attacker.invalid/postgres`,
    },
  ]) {
    assert.equal(
      counterQaOrigin("native", { ...preview, ...overrides }, start),
      null,
    );
    assert.equal(
      counterQaOrigin("staff", { ...preview, ...overrides }, start),
      null,
    );
  }
  assert.equal(
    counterQaOrigin(
      "native",
      { ...preview, NORTHSIDE_MOBILE_AUTH_ORIGIN: undefined },
      start,
    ),
    null,
  );
});

test("the QA project direct TLS connection uses the restricted role without a pooler suffix", () => {
  const direct = `postgresql://northside_customer_server:fixture@db.${project}.supabase.co:5432/postgres`;
  assert.equal(
    counterQaOrigin(
      "native",
      { ...preview, NORTHSIDE_DATA_DATABASE_URL: direct },
      start,
    ),
    nativeOrigin,
  );
});

test("expired hosted QA never falls through to the old storefront cart", async (t) => {
  const saved = process.env;
  process.env = {
    ...saved,
    ...preview,
    NORTHSIDE_MOBILE_SCAN_CART_APPROVED: "true",
  };
  t.after(() => {
    process.env = saved;
  });
  t.mock.method(Date, "now", () => end);
  const post = (path: string, body: Record<string, string>) =>
    mobileHandler(
      new Request(`${nativeOrigin}/api/mobile/v1/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const shopping = await post("shopping", { action: "start" });
  assert.equal(shopping.status, 404);
  const scan = await post("scan", { code: "793397728021", format: "upc_a" });
  assert.equal(scan.status, 503);
  assert.equal((await scan.json()).error.code, "not_configured");
});

test("a signed QA register can identify itself without permission to import a basket", async (t) => {
  const { POST, OPTIONS } = await import("../app/api/pos/basket/route");
  const { SignJWT } = await import("jose");
  const { randomBytes } = await import("node:crypto");
  const secret = randomBytes(32).toString("hex");
  const shop = "9i3hnb-jw.myshopify.com";
  const now = Date.now();
  const env = process.env;
  process.env = { ...env, ...preview, NORTHSIDE_MOBILE_QA_APPROVED_AT: new Date(now - 60000).toISOString(),
    NORTHSIDE_MOBILE_QA_EXPIRES_AT: new Date(now + 60000).toISOString(), NORTHSIDE_POS_CLIENT_ID: "qa-app",
    NORTHSIDE_POS_CLIENT_SECRET: secret, NORTHSIDE_POS_BASKET_QA: JSON.stringify({ shop,
      publication:"gid://shopify/Publication/365847052657", registers:[] }) };
  t.after(() => { process.env = env; });
  const url = nativeOrigin + "/api/pos/basket";
  const register = { device:22, location:121087263089, staff:71 };
  const token = await new SignJWT({dest:"https://" + shop}).setProtectedHeader({alg:"HS256"})
    .setIssuer("https://" + shop + "/admin").setAudience("qa-app").setSubject("qa-user")
    .setNotBefore("0s").setExpirationTime("1m").sign(new TextEncoder().encode(secret));
  const call = (body:unknown, bearer?:string) => POST(new Request(url,{method:"POST",
    headers:bearer?{Authorization:"Bearer " + bearer}:{}, body:JSON.stringify(body)}));
  assert.equal(OPTIONS(new Request(url)).status,204);
  assert.equal((await call({action:"register",...register})).status,401);
  const check = await call({action:"register",...register},token);
  assert.equal(check.status,200);
  assert.deepEqual(await check.json(),{...register,subject:"qa-user",authorized:false});
  assert.equal((await call({action:"review",...register,reference:"A".repeat(43)},token)).status,403);
  assert.equal((await call({action:"register",...register,location:99},token)).status,403);
});
