import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sql } from "../lib/server/db";
import {
  POS_PROMOTION_LOCATIONS,
  cancelPosPromotion,
  createPosPromotion,
  editPosPromotion,
  listPosPromotions,
  resolvePosPromotion,
} from "../lib/server/pos-promotions";
import { TENANT } from "../lib/server/providers";
import { AccessError } from "../lib/server/security";
import { loyaltyFixture } from "./support/loyalty-fixture";

const [retail, lounge] = POS_PROMOTION_LOCATIONS.map(({ id }) => id);

function local(db: Sql): Sql {
  return {
    query<T>(statement: string, params?: unknown[]) {
      if (statement.startsWith("select inet_server_addr()"))
        return Promise.resolve({ rows: [{ local: true } as unknown as T] });
      return db.query<T>(statement, params);
    },
  };
}

const fails = (code: string) => (error: unknown) =>
  error instanceof AccessError && error.code === code;
const hour = 60 * 60 * 1000;

function sunday(year: number, month: number, occurrence: number) {
  const first = new Date(Date.UTC(year, month, 1));
  first.setUTCDate(1 + ((7 - first.getUTCDay()) % 7) + 7 * (occurrence - 1));
  return first.toISOString().slice(0, 10);
}

test("staff promotes Central calendar days with date/location exclusivity and guarded edits", async () => {
  const fixture = await loyaltyFixture();
  try {
    const year = new Date().getUTCFullYear() + 1;
    const spring = sunday(year, 2, 2);
    const fall = sunday(year, 10, 1);
    const create = (
      centralDate: string,
      multiplier: 2 | 3,
      locations: string[],
    ) =>
      fixture.run("staff", (db, actor) =>
        createPosPromotion(local(db), actor, {
          centralDate,
          multiplier,
          locations,
        }),
      );

    await assert.rejects(
      create(`${year}-02-30`, 2, [retail]),
      fails("invalid_pos_promotion"),
    );
    await assert.rejects(
      create(spring, 2, [retail, retail]),
      fails("invalid_pos_promotion"),
    );
    await assert.rejects(
      create("2000-01-01", 2, [retail]),
      fails("pos_promotion_started"),
    );
    await assert.rejects(
      fixture.run("staff", (db, actor) => listPosPromotions(db, actor)),
      fails("pos_qa_loopback_database_required"),
    );
    await assert.rejects(
      fixture.run("a", (db, actor) => listPosPromotions(local(db), actor)),
      fails("staff_permission_required"),
    );

    const first = await create(spring, 2, [retail]);
    assert.equal(first.startsAt, `${spring}T06:00:00.000Z`);
    assert.equal(
      Date.parse(first.endsAt) - Date.parse(first.startsAt),
      23 * hour,
    );
    assert.equal(first.editable, true);
    const separate = await create(spring, 3, [lounge]);
    await assert.rejects(
      create(spring, 3, [retail, lounge]),
      fails("pos_promotion_overlap"),
    );

    const both = await create(fall, 3, [lounge, retail]);
    assert.deepEqual(both.locations, [retail, lounge]);
    assert.equal(both.startsAt, `${fall}T05:00:00.000Z`);
    assert.equal(
      Date.parse(both.endsAt) - Date.parse(both.startsAt),
      25 * hour,
    );

    const at = (location: string, instant: string, tenant = TENANT) =>
      fixture.worker((db) =>
        resolvePosPromotion(db, tenant, location, instant),
      );
    assert.equal(
      await at(retail, new Date(Date.parse(first.startsAt) - 1).toISOString()),
      null,
    );
    assert.deepEqual(await at(retail, first.startsAt), {
      id: first.id,
      version: 1,
      multiplier: 2,
    });
    assert.deepEqual(await at(lounge, first.startsAt), {
      id: separate.id,
      version: 1,
      multiplier: 3,
    });
    assert.equal(await at(retail, first.endsAt), null);
    assert.equal(
      await at(retail, first.startsAt, "22222222-2222-4222-8222-222222222222"),
      null,
    );

    await assert.rejects(
      fixture.run("staff", (db, actor) =>
        editPosPromotion(local(db), actor, first.id, 1, {
          centralDate: spring,
          multiplier: 3,
          locations: [retail, lounge],
        }),
      ),
      fails("pos_promotion_overlap"),
    );
    const amended = await fixture.run("staff", (db, actor) =>
      editPosPromotion(local(db), actor, first.id, 1, {
        centralDate: spring,
        multiplier: 3,
        locations: [retail],
      }),
    );
    assert.equal(amended.id, first.id);
    assert.equal(amended.version, 2);
    await assert.rejects(
      fixture.run("staff", (db, actor) =>
        cancelPosPromotion(local(db), actor, first.id, 1),
      ),
      fails("pos_promotion_conflict"),
    );
    const cancelled = await fixture.run("staff", (db, actor) =>
      cancelPosPromotion(local(db), actor, first.id, 2),
    );
    assert.equal(cancelled.version, 3);
    assert.equal(cancelled.editable, false);
    assert(cancelled.canceledAt);
    assert.equal(await at(retail, first.startsAt), null);
    const replacement = await create(spring, 2, [retail]);
    assert.notEqual(replacement.id, first.id);

    const memberRows = await fixture.run("a", (db) =>
      db.query("select id from ns.loyalty_pos_qa_promotions"),
    );
    assert.deepEqual(memberRows.rows, []);
    await assert.rejects(
      fixture.worker((db) =>
        db.query("delete from ns.loyalty_pos_qa_promotions"),
      ),
      /permission denied/,
    );
    const staffRows = await fixture.run("staff", (db, actor) =>
      listPosPromotions(local(db), actor),
    );
    assert.equal(staffRows.length, 4);
    const audit = await fixture.run("staff", (db) =>
      db.query<{ action: string; reason: string }>(
        "select action,reason from ns.loyalty_audit where action like 'pos_qa_promotion.%'",
      ),
    );
    assert.equal(audit.rows.length, 6);
    const cancellation = audit.rows.find(
      ({ action }) => action === "pos_qa_promotion.cancel",
    );
    assert.equal(JSON.parse(cancellation!.reason).version, 3);
  } finally {
    await fixture.close();
  }
});
