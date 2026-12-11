import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { login, MemoryStore, requireRole } from "@northside/data";
import QRCode from "qrcode";
import { mobileShoppingHandler } from "../lib/server/mobile/shopping";
import { ShoppingCartService } from "../lib/server/shopping-cart";
import { shoppingHttp } from "../lib/server/shopping-http";
import { AccessError } from "../lib/server/security";
import type { ScanResult } from "../lib/store";
import { counterQaLocalEnabled } from "../lib/policy.mjs";
import { SHOPPING_SESSION_HEADER } from "../../../packages/customer-contracts/src/shopping";

const base = "http://127.0.0.1:3104";
const tenant = "local-counter";
const customerId = "counter-member";
const customerGid = "gid://shopify/Customer/88011";
const locationId = "gid://shopify/Location/88011";
const nativeSession = "T".repeat(43);
const fixtures = Array.from({ length: 5 }, (_, index) => ({
  code: index === 0 ? "793397728021" : `QA-SCAN-${index + 1}`,
  id: `gid://shopify/ProductVariant/${88011 + index}`,
  quantity: index === 0 ? 1 : 4,
}));
const oldEnv = { ...process.env };
Object.assign(process.env, {
  SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 31).toString("base64"),
  STAFF_PASSWORD: "local-counter-staff-test-password",
  NODE_ENV: "test",
  NORTHSIDE_FIXTURES: "1",
});
test.after(() => {
  process.env = oldEnv;
});

function setup() {
  let now = 1_800_000_000_000;
  const store = new MemoryStore();
  const resolve = async (code: string): Promise<ScanResult> => {
    const fixture = fixtures.find((line) => line.code === code);
    if (!fixture) throw new AccessError(404, "not_found");
    const { id, quantity } = fixture;
    return {
      product: {
        id,
        product_id: id.replace("ProductVariant", "Product"),
        title: "QA item " + code,
        handle: "qa-each",
        fixture: true,
        image: null,
        variants: [
          {
            id,
            variant_id: id,
            sku: code,
            locations: [
              { label: "QA floor", zone: "Display", side: null, aisle: null },
            ],
          },
        ],
      },
      selected_variant: id,
      campaign_key: null,
      destination: "product",
      availability: {
        checked_at: new Date(now).toISOString(),
        source: "sample",
        variants: [
          {
            id,
            title: "Base",
            available: true,
            quantity,
            price: { amount: "12.00", currencyCode: "USD" },
          },
        ],
      },
    };
  };
  const service = new ShoppingCartService(store, resolve, true, () => now, {
    counterQa: {
      stock: Object.fromEntries(
        fixtures.map((line) => [line.id, line.quantity]),
      ),
      locationId,
      shopifyCustomers: { [customerId]: customerGid },
    },
  });
  const nativeCall = async (body: object, token = "", auth = nativeSession, barcode = false) => {
    const headers = new Headers();
    if (barcode) headers.set("X-Northside-Handoff-Format", "code128");
    if (token) headers.set(SHOPPING_SESSION_HEADER, token);
    if (auth) headers.set("authorization", "Bearer " + auth);
    return mobileShoppingHandler(
      new Request(base + "/api/mobile/v1/shopping", {
        method: "POST",
        headers,
      }),
      body,
      {
        gate: () => {},
        service: () => service,
        owner: async (accessToken) => {
          if (accessToken && accessToken !== nativeSession)
            throw new AccessError(401, "unauthorized");
          return { tenant, customerId: accessToken ? customerId : null };
        },
        canonicalCode: async (code) => code,
      },
    );
  };
  const staffCall = (body: object, cookie = "", allowCounter = true) =>
    shoppingHttp(
      new Request(base + "/api/shopping", {
        method: "POST",
        headers: { origin: base, cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      {
        gate: () => {},
        sameOrigin: (request) => {
          if (request.headers.get("origin") !== base)
            throw new AccessError(403, "invalid_origin");
        },
        service: () => service,
        owner: async () => ({ tenant, customerId: null }),
        staff: async () => tenant,
        ...(allowCounter
          ? {
              counterStaff: async (request: Request) => {
                try {
                  await requireRole(request, "staff", store);
                } catch {
                  throw new AccessError(401, "staff_sign_in_required");
                }
                // This fixture uses one shared role. A hash of the validated
                // local session distinguishes the two cashier stations.
                return {
                  tenant,
                  staffId: createHash("sha256")
                    .update(request.headers.get("cookie")!)
                    .digest("hex"),
                };
              },
            }
          : {}),
        resolve,
        token: () => "",
        remember: () => {},
      },
    );
  const signInStaff = async () => {
    const response = await login(
      new Request(base + "/api/in-store/staff/login", {
        method: "POST",
        headers: { origin: base, "content-type": "application/json" },
        body: JSON.stringify({ password: process.env.STAFF_PASSWORD }),
      }),
      "staff",
      store,
    );
    return response.headers.get("set-cookie")!.split(";")[0];
  };
  const list = async (lines = fixtures, auth = nativeSession) => {
    const started = await ok(await nativeCall({ action: "start" }, "", auth));
    let { cart } = started;
    for (const fixture of lines)
      ({ cart } = await ok(
        await nativeCall(
          add(fixture, cart.version),
          started.sessionToken,
          auth,
        ),
      ));
    assert.equal(cart.handoff, null);
    return { token: started.sessionToken, cart };
  };
  return {
    service,
    store,
    resolve,
    nativeCall,
    staffCall,
    signInStaff,
    list,
    get now() {
      return now;
    },
    advance: (elapsed: number) => (now += elapsed),
  };
}

function add(fixture: (typeof fixtures)[number], version: number) {
  return {
    action: "add",
    variantId: fixture.id,
    code: fixture.code,
    reviewedPriceCents: 1200,
    version,
  };
}

async function ok(response: Response) {
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

test("a five-line native QR hands the frozen basket and authentic QA customer to one cashier, who can simulate one payment", async () => {
  const p = setup();
  const { token, cart } = await p.list();
  p.advance(120_000);
  const ready = await ok(
    await p.nativeCall({ action: "ready", version: cart.version }, token),
  );
  const { reference, expiresAt } = ready.cart.handoff;
  assert.equal(expiresAt, p.now + 300_000);
  assert.equal(ready.cart.paymentStatus, "unpaid");
  assert.equal(
    ready.qr,
    await QRCode.toDataURL("northside-handoff:v1:" + reference, {
      width: 288,
      margin: 4,
    }),
  );
  p.advance(20_000);
  const retried = await ok(
    await p.nativeCall({ action: "ready", version: cart.version }, token),
  );
  assert.deepEqual(retried.cart.handoff, ready.cart.handoff);
  const claim = { action: "counter-claim", reference };
  assert.equal((await p.staffCall(claim)).status, 401);
  const cashier = await p.signInStaff(),
    second = await p.signInStaff();
  assert.equal((await p.staffCall(claim, cashier, false)).status, 404);
  const pay = { action: "counter-test-payment", reference };
  assert.equal((await p.staffCall(pay, cashier)).status, 409);
  const claimed = await ok(await p.staffCall(claim, cashier));
  assert.equal(claimed.cart.lines.length, 5);
  assert.deepEqual(claimed.cart.lines, cart.lines);
  assert.equal(claimed.shopifyCustomerId, customerGid);
  assert.equal(claimed.replayed, false);
  const replay = await ok(await p.staffCall(claim, cashier));
  assert.deepEqual(replay, { ...claimed, replayed: true });
  assert.equal((await p.staffCall(claim, second)).status, 409);
  assert.equal((await p.staffCall(pay, second)).status, 409);
  assert.equal(
    (await p.staffCall({ ...pay, amountMinor: 1 }, cashier)).status,
    400,
  );
  const races = await Promise.all(
    [p.staffCall(pay, cashier), p.staffCall(pay, cashier)].map(async (result) =>
      ok(await result),
    ),
  );
  const order = races[0].order;
  assert.deepEqual(races[1].order, order);
  assert.deepEqual(races.map((entry) => entry.replayed).sort(), [false, true]);
  assert.match(order.orderId, /^gid:\/\/shopify\/Order\/\d+$/);
  assert.equal(order.locationId, locationId);
  assert.equal(order.shopifyCustomerId, customerGid);
  assert.equal(order.amountMinor, 6000);
  assert.deepEqual(order.lines, cart.lines);
  const paidCart = await p.nativeCall(
    { action: "cancel", version: cart.version },
    token,
  );
  assert.equal(paidCart.status, 409);
  assert.equal((await paidCart.json()).error.code, "counter_payment_complete");
  const fresh = await ok(await p.nativeCall({ action: "start" }));
  assert.notEqual(fresh.sessionToken, token);
  assert.deepEqual(fresh.cart.lines, []);
  assert.equal(fresh.cart.handoff, null);
  p.advance(300_000);
  assert.deepEqual(await ok(await p.staffCall(pay, cashier)), {
    order,
    replayed: true,
  });
  assert.deepEqual(await ok(await p.staffCall(claim, cashier)), {
    ...claimed,
    order,
    replayed: true,
  });
  const shopper2 = await p.list([]);
  assert.equal(
    (
      await p.nativeCall(
        add(fixtures[0], shopper2.cart.version),
        shopper2.token,
      )
    ).status,
    409,
  );
  // This variant started at four; only one test sale may have decremented it.
  const oneItem = await ok(
    await p.nativeCall(add(fixtures[1], shopper2.cart.version), shopper2.token),
  );
  const set = {
    action: "set",
    version: oneItem.cart.version,
    variantId: fixtures[1].id,
  };
  assert.equal(
    (await p.nativeCall({ ...set, quantity: 4 }, shopper2.token)).status,
    409,
  );
  assert.equal(
    (await p.nativeCall({ ...set, quantity: 3 }, shopper2.token)).status,
    200,
  );
});

test("last fixture unit has one active hold, cancellation revokes it, and exact fifth-minute expiry releases it", async () => {
  const p = setup();
  const cashier = await p.signInStaff();
  const [a, b] = await Promise.all([
    p.list(fixtures.slice(0, 1)),
    p.list(fixtures.slice(0, 1), ""),
  ]);
  const prepare = (cart: typeof a, auth?: string) =>
    p.nativeCall(
      { action: "ready", version: cart.cart.version },
      cart.token,
      auth,
    );
  const first = await ok(await prepare(a));
  assert.equal((await prepare(b, "")).status, 409);
  const claim = (reference: string) =>
    p.staffCall({ action: "counter-claim", reference }, cashier);
  await ok(await claim(first.cart.handoff.reference));
  const canceled = await ok(
    await p.nativeCall({ action: "cancel", version: a.cart.version }, a.token),
  );
  assert.equal(canceled.cart.handoff, null);
  assert.equal((await claim(first.cart.handoff.reference)).status, 404);
  const second = await ok(await prepare(b, ""));
  p.advance(299_999);
  const guest = await ok(await claim(second.cart.handoff.reference));
  assert.equal(guest.shopifyCustomerId, null);
  p.advance(1);
  assert.equal((await claim(second.cart.handoff.reference)).status, 410);
  assert.equal(
    (
      await p.staffCall(
        {
          action: "counter-test-payment",
          reference: second.cart.handoff.reference,
        },
        cashier,
      )
    ).status,
    410,
  );
  const newHold = await ok(
    await prepare({ token: a.token, cart: canceled.cart }),
  );
  assert.notEqual(
    newHold.cart.handoff.reference,
    second.cart.handoff.reference,
  );
});

test("the counter route is enabled only for a local sandbox, with production, hosted, remote SQL and Shopify credentials rejected", () => {
  const settings = {
    NORTHSIDE_COUNTER_REHEARSAL: "1",
    NODE_ENV: "development",
    NORTHSIDE_MOBILE_ENVIRONMENT: "staging",
    NORTHSIDE_FIXTURES: "0",
    APP_ORIGIN: "https://northside-qa.test:3443",
    DATABASE_URL: "postgresql://northside_runtime@127.0.0.1:5432/qa",
    AUTH_DATABASE_URL: "postgresql://northside_auth@127.0.0.1:5432/qa",
  };
  assert.equal(counterQaLocalEnabled(settings), true);
  for (const overrides of [
    { NODE_ENV: "production" },
    { VERCEL: "1" },
    { APP_ORIGIN: "https://api.northsidecollectibles.com" },
    { AUTH_DATABASE_URL: "postgresql://example@db.example.com/qa" },
    { SHOPIFY_CUSTOMER_CLIENT_SECRET: "unexpected" },
    { NORTHSIDE_FIXTURES: "1" },
    { NORTHSIDE_COUNTER_REHEARSAL: "" },
  ]) {
    assert.equal(counterQaLocalEnabled({ ...settings, ...overrides }), false);
  }
});


test("a QA guest stock read leaves the commerce aggregate untouched", async (t) => {
  const { service, store } = setup();
  let writes = 0;
  t.mock.method(store, "transact", () => {
    writes++;
    throw new Error("A guest lookup must not write checkout state");
  });
  assert.equal(await service.counterQaStock(fixtures[0].id), 1);
  assert.equal(await service.counterQaStock("unknown"), 0);
  assert.equal(writes, 0);
});

test("native barcode handoff negotiates the new response and preserves older clients", async () => {
  const p = setup();
  const { token, cart } = await p.list([fixtures[0]]);
  const legacy = await ok(await p.nativeCall({action:"ready", version:cart.version}, token));
  assert.ok(legacy.qr);
  assert.equal(legacy.cart.handoff.barcodeReference, undefined);
  const current = await ok(await p.nativeCall({action:"read"}, token, nativeSession, true));
  assert.equal(current.qr, undefined);
  assert.equal(current.cart.handoff.reference, legacy.cart.handoff.reference);
  assert.match(current.cart.handoff.barcodeReference, /^[0-9]{16}$/);
  const retry = await ok(await p.nativeCall({action:"ready", version:cart.version}, token, nativeSession, true));
  assert.deepEqual(retry.cart.handoff, current.cart.handoff);
});

test("cashier barcode and legacy reference share cancellation, expiry and one-time claim", async t => {
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  Object.assign(process.env, {
    NORTHSIDE_FIXTURES:"0", NORTHSIDE_COUNTER_CATALOG:"shopify", NORTHSIDE_COUNTER_REHEARSAL:"1",
    NORTHSIDE_MOBILE_ENVIRONMENT:"staging", APP_ORIGIN:"https://northside-qa.test",
    DATABASE_URL:"postgresql://local@127.0.0.1/qa", AUTH_DATABASE_URL:"postgresql://local@127.0.0.1/qa",
  });
  const p = setup();
  const pos = new ShoppingCartService(p.store, async code => {
    const result = await p.resolve(code);
    return {...result, product:{...result.product,fixture:false}, availability:{...result.availability,source:"shopify"}};
  }, false, () => p.now, {posQa:true});
  const owner = {tenant, customerId, shopifyCustomerId:customerGid};
  const start = await pos.start(owner);
  const cart = await pos.add(start.token, owner, start.cart.version, fixtures[0].code,fixtures[0].id,1200);
  const first = await pos.ready(start.token, owner, cart.version);
  const firstCode = first.handoff!.barcodeReference!;
  assert.match(firstCode, /^[0-9]{16}$/);
  assert.deepEqual(await pos.posBasket(firstCode, tenant), await pos.posBasket(first.handoff!.reference, tenant));
  await assert.rejects(pos.posBasket(firstCode, "another-tenant"), /handoff_not_found/);
  const reopened = await pos.cancel(start.token, owner, first.version);
  await assert.rejects(pos.posBasket(firstCode,tenant), /handoff_not_found/);
  const second = await pos.ready(start.token, owner, reopened.version);
  const code = second.handoff!.barcodeReference!;
  assert.notEqual(code,firstCode);
  await pos.claimPosBasket(code, tenant, second.version, "retail");
  await assert.rejects(pos.claimPosBasket(second.handoff!.reference, tenant, second.version, "lounge"), /handoff_already_claimed/);
  await assert.rejects(pos.acknowledgePosBasket(code, tenant, "lounge"), /handoff_claim_required/);
  const cancelResponse = () => mobileShoppingHandler(
    new Request(base + "/api/mobile/v1/shopping", {method:"POST", headers:{[SHOPPING_SESSION_HEADER]:start.token}}),
    {action:"cancel", version:second.version},
    {gate:()=>{}, service:()=>pos, owner:async()=>owner, canonicalCode:async value=>value},
  );
  const unacknowledged = await cancelResponse();
  assert.equal(unacknowledged.status,409);
  assert.equal((await unacknowledged.json()).error.code,"handoff_already_claimed");
  await pos.acknowledgePosBasket(code, tenant, "retail");
  const imported = await cancelResponse();
  assert.equal(imported.status,409);
  assert.equal((await imported.json()).error.code,"handoff_already_imported");
  // Ownership and version checks run before revealing the acknowledgement.
  await assert.rejects(pos.cancel(start.token,{...owner,customerId:"other-customer"},second.version),/cart_owner_mismatch/);
  await assert.rejects(pos.cancel(start.token,{...owner,tenant:"other-tenant"},second.version),/cart_owner_mismatch/);
  await assert.rejects(pos.cancel(start.token,owner,second.version+1),/cart_changed_reload/);
  const retained = await pos.read(start.token,owner);
  assert.equal(retained.paymentStatus,"unpaid");
  assert.equal(retained.handoff!.barcodeReference,code);
  const fresh = await pos.start(owner);
  assert.notEqual(fresh.token,start.token);
  assert.deepEqual(fresh.cart.lines,[]);
  assert.equal(fresh.cart.handoff,null);
  assert.equal(fresh.cart.paymentStatus,"unpaid");
  await assert.rejects(pos.posBasket(code,tenant),/handoff_already_claimed/);
  await assert.rejects(pos.claimPosBasket(code,tenant,second.version,"retail"),/handoff_already_claimed/);
  await assert.rejects(pos.claimPosBasket(second.handoff!.reference,tenant,second.version,"lounge"),/handoff_already_claimed/);
  p.advance(300000);
  await assert.rejects(pos.posBasket(code, tenant), /handoff_expired/);
});
