import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { authorizeOn, type Sql } from "../lib/server/db";
import { openPreviewDatabase, previewId } from "../lib/server/grading-preview";
import {
  approveRule,
  createRule,
  enroll,
  reconcileLoyaltyOrder,
  wallet,
} from "../lib/server/loyalty";
import { SHOP, TENANT } from "../lib/server/providers";
import {
  AccessError,
  accountTermsReviewPath,
  safeReturn,
} from "../lib/server/security";
import { isWalletSignInRequired } from "../lib/server/wallet";
import { readOwnedWebWallet } from "../lib/server/wallet-ledger";
import { sampleOrder, sampleRules } from "./support/loyalty-fixture";

test("Wallet is an exact authenticated return path and classifies expired sessions separately from outages", () => {
  assert.equal(safeReturn("/wallet"), "/wallet");
  assert.equal(
    accountTermsReviewPath("/wallet"),
    "/account?returnTo=%2Fwallet",
  );
  for (const invalid of [
    "//foreign.example/wallet",
    "/wallet?customer=1",
    "/wallet/",
    "https://foreign.example/wallet",
  ])
    assert.equal(safeReturn(invalid), "/account");
  assert.equal(
    isWalletSignInRequired(new AccessError(401, "sign_in_again")),
    true,
  );
  assert.equal(
    isWalletSignInRequired(new AccessError(503, "database_not_configured")),
    false,
  );
});

test("Wallet reuses the ledger, distinguishes a verified new customer, and hides another customer's order reference", async () => {
  const directory = await mkdtemp(join(tmpdir(), "northside-web-wallet-"));
  const fixture = await openPreviewDatabase(directory);
  try {
    await fixture.db.exec(
      await readFile("supabase/migrations/202609120006_loyalty.sql", "utf8"),
    );
    assert.equal(
      await fixture.run("a", readOwnedWebWallet),
      null,
      "an unmapped identity cannot be shown as a new member",
    );
    await assert.rejects(fixture.run("staff", readOwnedWebWallet), {
      message: "customer_account_required",
    });
    for (const customer of [1, 2]) {
      await fixture.db.query(
        "insert into ns.shopify_customers(tenant_id, customer_id, shop, shopify_id) values($1,$2,$3,$4)",
        [
          TENANT,
          previewId(customer),
          SHOP,
          `gid://shopify/Customer/${customer}`,
        ],
      );
    }
    const draft = await fixture.run("staff", (db, actor) =>
      createRule(db, actor, sampleRules, "Local Wallet test rule", "sample"),
    );
    await fixture.run("staff", (db, actor) =>
      approveRule(
        db,
        actor,
        draft.id,
        new Date(Date.now() - 60_000).toISOString(),
        "Local test only",
        "sample",
      ),
    );
    await fixture.run("a", (db, actor) => enroll(db, actor, "sample"));

    const order = sampleOrder(701);
    // This record supplies only the display name of an order with the same verified Shopify customer GID.
    const addOrder = (id: string, customer: number, name: string) =>
      fixture.db.query(
        `insert into ns.shopify_orders(tenant_id,shop,order_id,shopify_customer_id,name,financial_status,
         currency,total_cents,received_cents,refunded_cents,provider_updated_at,fingerprint)
       values ($1,$2,$3,$4,$5,'PAID','USD',20000,20000,0,now(),'local-wallet-fixture')`,
        [TENANT, SHOP, id, `gid://shopify/Customer/${customer}`, name],
      );
    await addOrder(order.id, 1, "#NS-701");
    const work = (order: ReturnType<typeof sampleOrder>) =>
      fixture.db.transaction(async (db) => {
        await db.exec("set local role northside_loyalty");
        return reconcileLoyaltyOrder(db as unknown as Sql, order, "sample");
      });
    await work(order);
    const secondOrder = sampleOrder(702, 2);
    await addOrder(secondOrder.id, 2, "#NS-702");
    await work(secondOrder);
    const mismatchedReference = sampleOrder(703);
    await addOrder(mismatchedReference.id, 2, "#NS-703");
    await work(mismatchedReference);
    await work({
      ...order,
      financialStatus: "PARTIALLY_REFUNDED",
      updatedAt: new Date(Date.parse(order.updatedAt) + 1000).toISOString(),
      lines: order.lines.map((line) => ({ ...line, refundedCents: 5000 })),
    });

    const result = await fixture.run("a", readOwnedWebWallet);
    assert.equal(result?.points, 3500);
    const existing = await fixture.run("a", (db, actor) =>
      wallet(db, actor, "sample"),
    );
    assert.equal(result.points, existing.spendable);
    assert.deepEqual(
      result.activity.map(({ kind, points, orderReference }) => ({
        kind,
        points,
        orderReference,
      })),
      [
        { kind: "reversal", points: -500, orderReference: "#NS-701" },
        { kind: "earned", points: 2000, orderReference: null },
        { kind: "earned", points: 2000, orderReference: "#NS-701" },
      ],
    );
    assert(
      result.activity.every((entry) =>
        /^\d{4}-\d{2}-\d{2}T/.test(entry.occurredAt),
      ),
    );
    assert(
      result.activity.every(
        (entry) =>
          entry.multiplier === undefined && entry.pointsPerDollar === undefined,
      ),
      "historical entries without a frozen rate keep their original projection",
    );
    assert.equal(JSON.stringify(result).includes("gid://"), false);
    assert.equal(JSON.stringify(result).includes("#NS-702"), false);
    assert.equal(JSON.stringify(result).includes("#NS-703"), false);
    assert.deepEqual(await fixture.run("b", readOwnedWebWallet), {
      points: 0,
      activity: [],
    });
    assert.deepEqual(await fixture.run("a", readOwnedWebWallet), result);
    await assert.rejects(
      fixture.run("a", (db) => authorizeOn(db, undefined)),
      { message: "sign_in_required" },
    );
  } finally {
    await fixture.db.close();
    await rm(directory, { recursive: true, force: true });
  }
});
