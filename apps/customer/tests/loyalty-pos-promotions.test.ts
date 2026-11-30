import test from "node:test";
import assert from "node:assert/strict";
import type { LoyaltyOrder, LoyaltyRules } from "../lib/loyalty";
import { previewId } from "../lib/server/grading-preview";
import {
  approveRule,
  createRule,
  reconcileLoyaltyOrder,
} from "../lib/server/loyalty";
import { TENANT } from "../lib/server/providers";
import { readOwnedNativeWalletActivity } from "../lib/server/mobile/customer-content";
import { readOwnedWebWallet } from "../lib/server/wallet-ledger";
import {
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

test("POS awards use Central paid dates, freeze the original rule and multiplier, and replay and refund at that rate", async () => {
  const f = await loyaltyFixture();
  try {
    const year = new Date().getUTCFullYear() + 1;
    const spring = 8 + ((7 - new Date(Date.UTC(year, 2, 1)).getUTCDay()) % 7);
    const day = (n: number) => `${year}-03-${String(n).padStart(2, "0")}`;
    const at = (n: number, time: string) => `${day(n)}T${time}Z`;
    const draft = await f.run("staff", (db, a) =>
      createRule(db, a, rules, "QA promotional rate", "sample"),
    );
    const rule = await f.run("staff", (db, a) =>
      approveRule(
        db,
        a,
        draft.id,
        at(spring - 3, "00:00:00"),
        "QA promotional rate",
        "sample",
      ),
    );
    const schedule = async (
      centralDate: string,
      multiplier: 2 | 3,
      locations: string[],
      canceledAt: string | null = null,
    ) =>
      (
        await f.db.query<{ id: string; version: number }>(
          `insert into ns.loyalty_pos_qa_promotions
        (tenant_id, central_date, multiplier, locations, created_by, updated_by, canceled_at)
        values ($1,$2,$3,$4,$5,$5,$6) returning id,version`,
          [
            TENANT,
            centralDate,
            multiplier,
            locations,
            previewId(10),
            canceledAt,
          ],
        )
      ).rows[0];
    const double = await schedule(day(spring - 1), 2, [retail]);
    const triple = await schedule(day(spring), 3, [retail, lounge]);
    const sale = (
      id: number,
      paidAt: string,
      locationId = retail,
      createdAt = paidAt,
    ): LoyaltyOrder => {
      const original = sampleOrder(id, 2);
      return {
        ...original,
        createdAt,
        paidAt,
        updatedAt: paidAt,
        channel: "pos",
        locationId,
        lines: [
          {
            ...original.lines[0],
            originalNetCents: 1000,
            currentNetCents: 1000,
            posProductKind: locationId === lounge ? "lounge" : "merchandise",
          },
        ],
      };
    };
    const apply = (order: LoyaltyOrder) =>
      f.worker((db) =>
        reconcileLoyaltyOrder(db, order, "sample", TENANT, {
          requirePosQa: true,
        }),
      );
    const read = (who = "b") =>
      f.run(who, async (db, actor) => {
        const web = (await readOwnedWebWallet(db, actor))!;
        const native = await readOwnedNativeWalletActivity(db, actor);
        assert.equal(native.status, "ready");
        assert.equal(native.available, web.points);
        assert.deepEqual(native.activity, web.activity);
        return web;
      });
    const balance = async (points: number) =>
      assert.equal((await read())!.points, points);
    const getAward = async (order: LoyaltyOrder) => {
      const rows = (
        await f.db.query<{
          snapshot: { posAward: object };
          eligibility: { posAward: object };
          original_points: number;
          current_points: number;
        }>(
          `select o.snapshot,a.eligibility,a.original_points,a.current_points
          from ns.loyalty_orders o join ns.loyalty_line_allocations a using (tenant_id,order_id)
          where o.tenant_id = $1 and o.order_id = $2`,
          [TENANT, order.id],
        )
      ).rows;
      assert.equal(rows.length, 1);
      assert.deepEqual(rows[0].snapshot.posAward, rows[0].eligibility.posAward);
      return rows[0];
    };

    const regularOrder = sale(910, at(spring - 2, "19:00:00"));
    const doubleOrder = sale(911, at(spring - 1, "19:00:00"));
    const tripleOrder = sale(
      912,
      at(spring, "06:00:00"),
      lounge,
      at(spring, "05:59:59"),
    );
    const untouched = await read("a");
    await balance(0);
    assert.equal((await apply(regularOrder)).state, "reconciled");
    await balance(10);
    assert.equal((await apply(doubleOrder)).state, "reconciled");
    await balance(30);
    assert.equal(
      (
        await apply({
          ...tripleOrder,
          financialStatus: "PENDING",
          paidAt: null,
          updatedAt: tripleOrder.createdAt,
        })
      ).state,
      "awaiting_pos_payment",
    );
    await balance(30);
    assert.equal((await apply(tripleOrder)).state, "reconciled");
    await balance(60);
    for (const [order, multiplier, promotion] of [
      [regularOrder, 1, null],
      [doubleOrder, 2, double],
      [tripleOrder, 3, triple],
    ] as const) {
      const row = await getAward(order);
      assert.equal(row.original_points, 10 * multiplier);
      assert.deepEqual(row.snapshot.posAward, {
        paidAt: order.paidAt,
        multiplier,
        pointsPerDollar: multiplier,
        ruleVersion: rule.version,
        promotionId: promotion?.id ?? null,
        promotionVersion: promotion?.version ?? null,
      });
    }

    // Spring Sunday is only 23 hours. The following day begins at 05:00 UTC.
    const nextDay = at(spring + 1, "05:00:00");
    const restated = { ...tripleOrder, paidAt: nextDay, updatedAt: nextDay };
    await apply(restated);
    await balance(60);
    assert.equal((await apply(restated)).state, "duplicate");
    const refund = (
      order: LoyaltyOrder,
      cents: number,
      updatedAt: string,
    ): LoyaltyOrder => ({
      ...order,
      updatedAt,
      financialStatus: cents === 1000 ? "REFUNDED" : "PARTIALLY_REFUNDED",
      lines: [
        {
          ...order.lines[0],
          currentQuantity: cents === 1000 ? 0 : 1,
          refundedQuantity: cents === 1000 ? 1 : 0,
          refundedCents: cents,
          currentNetCents: 1000 - cents,
        },
      ],
    });
    const fullRefund = refund(restated, 1000, at(spring + 1, "10:00:00"));
    assert.equal((await apply(fullRefund)).state, "reconciled");
    await balance(30);
    assert.equal((await apply(fullRefund)).state, "duplicate");
    assert.equal((await apply(tripleOrder)).state, "stale_ignored");
    await balance(30);
    assert.equal((await getAward(tripleOrder)).current_points, 0);
    assert.equal(
      (await apply(refund(doubleOrder, 500, at(spring + 1, "10:01:00")))).state,
      "reconciled",
    );
    await balance(20);
    assert.equal((await getAward(doubleOrder)).current_points, 10);

    await schedule(
      day(spring + 2),
      3,
      [retail, lounge],
      at(spring + 1, "10:00:00"),
    );
    const saleOnCanceledDay = sale(913, at(spring + 2, "05:00:00"));
    assert.equal((await apply(saleOnCanceledDay)).state, "reconciled");
    await balance(30);
    assert.equal((await getAward(saleOnCanceledDay)).original_points, 10);
    assert.deepEqual(await read("a"), untouched);
    assert.deepEqual(
      (await read())!.activity
        .map((entry) => entry.points)
        .sort((a, b) => a - b),
      [-30, -10, 10, 10, 20, 30],
    );
  } finally {
    await f.close();
  }
});
