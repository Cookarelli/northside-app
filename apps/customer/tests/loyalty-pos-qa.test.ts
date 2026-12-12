import test from "node:test";
import assert from "node:assert/strict";
import type { LoyaltyOrder, LoyaltyRules } from "../lib/loyalty";
import {
  approveRule,
  createRule,
  reconcileLoyaltyOrder,
} from "../lib/server/loyalty";
import { TENANT } from "../lib/server/providers";
import { readOwnedNativeWalletActivity } from "../lib/server/mobile/customer-content";
import { readOwnedWebWallet } from "../lib/server/wallet-ledger";
import {
  fail,
  loyaltyFixture,
  sampleOrder,
  sampleRules,
} from "./support/loyalty-fixture";

const retail = "gid://shopify/Location/121087263089";
const lounge = "gid://shopify/Location/128939655537";
const rules: LoyaltyRules = {
  ...sampleRules,
  points_per_dollar: 1,
  pos_policy: "northside_paid_pos_qa",
  eligible_products: [],
};

test("the sample POS rule freezes eligible spend, applied discounts, location and points for refunds", async () => {
  const f = await loyaltyFixture();
  try {
    const apply = (order: LoyaltyOrder) =>
      f.worker((db) =>
        reconcileLoyaltyOrder(db, order, "sample", TENANT, {
          requirePosQa: true,
        }),
      );
    const missingPosRule = { message: "pos_qa_rule_required" };
    const legacyCart = sampleOrder(899, 2);
    await assert.rejects(apply(legacyCart), missingPosRule);
    assert.equal(
      (
        await f.db.query(
          "select order_id from ns.loyalty_orders where order_id=$1",
          [legacyCart.id],
        )
      ).rows.length,
      0,
    );
    await assert.rejects(
      f.run("staff", (db, actor) =>
        createRule(db, actor, rules, "QA policy", "live"),
      ),
      fail(409),
    );
    const draft = await f.run("staff", (db, actor) =>
      createRule(db, actor, rules, "QA policy", "sample"),
    );
    const rule = await f.run("staff", (db, actor) =>
      approveRule(
        db,
        actor,
        draft.id,
        new Date().toISOString(),
        "QA policy",
        "sample",
      ),
    );
    await assert.rejects(apply(sampleOrder(100)), missingPosRule);
    const applyState = async (order: LoyaltyOrder, state: string) =>
      assert.equal((await apply(order)).state, state);
    const points = async (who = "b") =>
      f.run(who, async (db, actor) => {
        const web = (await readOwnedWebWallet(db, actor))!;
        const native = await readOwnedNativeWalletActivity(db, actor);
        assert.equal(native.status, "ready");
        assert.equal(native.available, web.points);
        assert.deepEqual(native.activity, web.activity);
        return web.points;
      });
    const sale = (
      id: number,
      locationId: string,
      originalNetCents: number,
    ): LoyaltyOrder => {
      const order = sampleOrder(id, 2);
      return {
        ...order,
        locationId,
        channel: "pos",
        lines: [
          {
            ...order.lines[0],
            originalNetCents,
            currentNetCents: originalNetCents,
            posProductKind: locationId === lounge ? "lounge" : "merchandise",
            discountCents: locationId === lounge ? 100 : 200,
          },
        ],
      };
    };

    const control = await points("a");
    assert.equal(await points(), 0);
    const retailSale = sale(801, retail, 1000);
    await applyState(retailSale, "reconciled");
    assert.equal(await points(), 10);
    const loungeSale = sale(802, lounge, 500);
    await applyState(
      { ...loungeSale, financialStatus: "PENDING", paidAt: null },
      "awaiting_pos_payment",
    );
    assert.equal(await points(), 10);
    await applyState(loungeSale, "reconciled");
    assert.equal(await points(), 15);
    await applyState(loungeSale, "duplicate");
    assert.equal(await points(), 15);
    const refund = {
      ...loungeSale,
      financialStatus: "REFUNDED",
      updatedAt: new Date(
        Date.parse(loungeSale.updatedAt) + 1000,
      ).toISOString(),
      lines: [
        {
          ...loungeSale.lines[0],
          currentQuantity: 0,
          currentNetCents: 0,
          refundedQuantity: 1,
          refundedCents: 500,
          posProductKind: "unknown" as const,
        },
      ],
    };
    await applyState({ ...refund, locationId: retail }, "review");
    assert.equal(await points(), 15);
    await applyState(refund, "reconciled");
    assert.equal(await points(), 10);
    await applyState(refund, "duplicate");
    await applyState(loungeSale, "stale_ignored");
    await applyState(
      { ...loungeSale, updatedAt: refund.updatedAt },
      "reconciled",
    );
    assert.equal(await points(), 10);
    const allocations = await f.db.query<{
      eligibility: {
        discountCents: number;
        locationId: string;
        posProductKind: string;
      };
      original_cents: number;
      original_points: number;
      current_points: number;
      rule_id: string;
    }>("select * from ns.loyalty_line_allocations where order_id = $1", [
      loungeSale.id,
    ]);
    const allocation = allocations.rows[0];
    assert.equal(Number(allocation.original_cents), 500);
    assert.equal(allocation.original_points, 5);
    assert.equal(allocation.current_points, 0);
    assert.equal(allocation.rule_id, rule.id);
    assert.equal(allocation.eligibility.locationId, lounge);
    assert.equal(allocation.eligibility.discountCents, 100);
    assert.equal(allocation.eligibility.posProductKind, "lounge");

    const anonymous = sale(803, retail, 1000);
    await applyState({ ...anonymous, customerId: null }, "anonymous_pos_order");
    await applyState(anonymous, "anonymous_pos_order");
    await applyState(
      sale(804, "gid://shopify/Location/1", 1000),
      "not_eligible_pos_order",
    );
    await applyState(
      { ...sale(805, retail, 1000), channel: "online_or_other" },
      "not_eligible_pos_order",
    );
    assert.equal(await points(), 10);

    const basket = sale(806, retail, 725);
    basket.lines[0] = { ...basket.lines[0], quantity: 2, currentQuantity: 2 };
    basket.lines.push(
      {
        ...basket.lines[0],
        id: "gid://shopify/LineItem/807",
        posProductKind: "service",
      },
      {
        ...basket.lines[0],
        id: "gid://shopify/LineItem/808",
        isGiftCard: true,
      },
      {
        ...basket.lines[0],
        id: "gid://shopify/LineItem/809",
        posProductKind: "unknown",
      },
      {
        ...basket.lines[0],
        id: "gid://shopify/LineItem/810",
        posProductKind: "beverage",
      },
    );
    await applyState(basket, "reconciled");
    assert.equal(await points(), 17);
    const partial = {
      ...basket,
      financialStatus: "PARTIALLY_REFUNDED",
      updatedAt: new Date(Date.parse(basket.updatedAt) + 1000).toISOString(),
      lines: [
        {
          ...basket.lines[0],
          currentQuantity: 1,
          currentNetCents: 363,
          refundedQuantity: 1,
          refundedCents: 362,
        },
        {
          ...basket.lines[1],
          currentQuantity: 1,
          currentNetCents: 363,
          refundedQuantity: 1,
          refundedCents: 362,
        },
        ...basket.lines.slice(2),
      ],
    };
    await applyState(partial, "reconciled");
    await applyState(partial, "duplicate");
    assert.equal(await points(), 14);
    assert.equal(await points("a"), control);
  } finally {
    await f.close();
  }
});
