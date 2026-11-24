import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../lib/server/db";
import { authorizeOn } from "../lib/server/db";
import { privacyStatusOn } from "../lib/server/mobile/privacy-request";
import {
  listStaffPrivacyRequests,
  staffPrivacyPageParams,
  updateStaffPrivacyRequest,
} from "../lib/server/privacy-staff";
import { AccessError, hashToken, opaqueToken } from "../lib/server/security";

const northside = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const shop = "9i3hnb-jw.myshopify.com";
const otherShop = "privacy-test.myshopify.com";
const evidence = {
  action: "complete",
  verified: true,
  fulfillmentReference: "FULFILLMENT-123",
  confirmationReference: "CONFIRMATION-123",
};

const hasError = (status: number) => (error: unknown) =>
  error instanceof AccessError && error.status === status;

test("staff queue and audit enforce tenant scope, staff roles, and fulfillment transitions", async () => {
  const db = await PGlite.create();
  try {
    for (const name of [
      "202609120001_identity_and_records.sql",
      "20261104161250_native_customer_privacy_requests.sql",
      "20261124225749_staff_privacy_request_fulfillment.sql",
    ])
      await db.exec(await readFile("supabase/migrations/" + name, "utf8"));

    await db.query("insert into ns.tenants(id,slug,shop) values ($1,$2,$3)", [
      other,
      "privacy-test",
      otherShop,
    ]);
    async function seedCustomer(
      tenant: string,
      domain: string,
      subject: string,
    ) {
      const id = randomUUID();
      const request = randomUUID();
      const token = opaqueToken();
      await db.query("insert into ns.customers(tenant_id,id) values ($1,$2)", [
        tenant,
        id,
      ]);
      await db.query(
        "insert into ns.customer_identities(tenant_id,customer_id,shop,provider,subject) values ($1,$2,$3,'shopify',$4)",
        [tenant, id, domain, subject],
      );
      await db.query(
        "insert into ns.sessions(token_hash,tenant_id,customer_id,provider,encrypted_tokens,token_expires_at,expires_at) values ($1,$2,$3,'shopify','SYNTHETIC',now()+interval '1h',now()+interval '1h')",
        [hashToken(token), tenant, id],
      );
      await db.query(
        "insert into ns.mobile_privacy_requests(id,tenant_id,customer_id) values ($1,$2,$3)",
        [request, tenant, id],
      );
      return { id, request, token };
    }
    async function seedStaff(tenant: string, role: string) {
      const id = randomUUID();
      const token = opaqueToken();
      await db.query(
        "insert into ns.staff_memberships(tenant_id,id,auth_user_id,role) values ($1,$2,$3,$4)",
        [tenant, id, randomUUID(), role],
      );
      await db.query(
        "insert into ns.sessions(token_hash,tenant_id,staff_id,provider,encrypted_tokens,token_expires_at,expires_at) values ($1,$2,$3,'supabase','SYNTHETIC',now()+interval '1h',now()+interval '1h')",
        [hashToken(token), tenant, id],
      );
      return { id, token };
    }
    const customer = await seedCustomer(
      northside,
      shop,
      "gid://shopify/Customer/10001",
    );
    const foreign = await seedCustomer(
      other,
      otherShop,
      "gid://shopify/Customer/20001",
    );
    const owner = await seedStaff(northside, "owner");
    const admin = await seedStaff(northside, "admin");
    const operations = await seedStaff(northside, "operations");
    const content = await seedStaff(northside, "content_editor");
    const reader = await seedStaff(northside, "read_only");
    const foreignAdmin = await seedStaff(other, "admin");

    function run<T>(
      token: string,
      fn: (
        sql: Sql,
        actor: Awaited<ReturnType<typeof authorizeOn>>,
      ) => Promise<T>,
    ) {
      return db.transaction(async (tx) => {
        await tx.exec("set local role northside_runtime");
        const actor = await authorizeOn(tx as Sql, token);
        return fn(tx as Sql, actor);
      });
    }
    const list = (token: string, view: "open" | "history" = "open") =>
      run(token, (sql, actor) => listStaffPrivacyRequests(sql, actor, view, 1));
    const update = (token: string, input: unknown) =>
      run(token, (sql, actor) => updateStaffPrivacyRequest(sql, actor, input));

    for (const forbidden of [customer, operations, content, reader]) {
      await assert.rejects(list(forbidden.token), hasError(403));
      await assert.rejects(
        update(forbidden.token, { action: "start", id: customer.request }),
        hasError(403),
      );
      await run(forbidden.token, async (sql) => {
        assert.deepEqual(
          (await sql.query("select id from ns.mobile_privacy_requests")).rows,
          [],
        );
        assert.deepEqual(
          (await sql.query("select subject from ns.customer_identities")).rows,
          [],
        );
        assert.deepEqual(
          (
            await sql.query(
              "update ns.mobile_privacy_requests set status='processing' returning id",
            )
          ).rows,
          [],
        );
      });
    }
    assert.deepEqual(
      (await list(owner.token)).requests.map((r) => r.id),
      [customer.request],
    );
    assert.deepEqual(
      (await list(foreignAdmin.token)).requests.map((r) => r.id),
      [foreign.request],
    );
    assert.equal(
      (await list(owner.token)).requests[0].shopify_subject,
      "gid://shopify/Customer/10001",
    );
    await assert.rejects(
      update(admin.token, { action: "start", id: foreign.request }),
      hasError(404),
    );
    await assert.rejects(
      update(admin.token, { ...evidence, id: customer.request }),
      hasError(409),
    );
    await assert.rejects(
      run(admin.token, (sql) =>
        sql.query(
          "update ns.mobile_privacy_requests set status='completed' where id=$1",
          [customer.request],
        ),
      ),
      /Invalid privacy state change or missing evidence/,
    );
    const start = { action: "start", id: customer.request };
    assert.equal((await update(owner.token, start)).status, "processing");
    await assert.rejects(update(admin.token, start), hasError(409));
    await assert.rejects(
      update(admin.token, {
        ...evidence,
        id: customer.request,
        verified: false,
      }),
      hasError(400),
    );
    await assert.rejects(
      update(admin.token, {
        ...evidence,
        id: customer.request,
        confirmationReference: "someone@example.test",
      }),
      hasError(400),
    );
    await assert.rejects(
      run(admin.token, (sql) =>
        sql.query(
          "update ns.mobile_privacy_requests set status='completed' where id=$1",
          [customer.request],
        ),
      ),
      /Invalid privacy state change or missing evidence/,
    );

    const complete = { ...evidence, id: customer.request };
    assert.equal((await update(admin.token, complete)).status, "completed");
    await assert.rejects(update(owner.token, complete), hasError(409));
    assert.equal((await list(admin.token)).requests.length, 0);
    const historic = (await list(admin.token, "history")).requests[0];
    assert.equal(historic.processing_staff_id, owner.id);
    assert.equal(historic.completed_staff_id, admin.id);
    assert(Number(historic.completed_at) >= Number(historic.processing_at));
    assert.equal(historic.fulfillment_reference, evidence.fulfillmentReference);
    assert.equal(
      historic.confirmation_reference,
      evidence.confirmationReference,
    );
    assert.equal(historic.shopify_subject, null);
    assert.equal(historic.customer_id, null);
    await assert.rejects(
      run(admin.token, (sql) =>
        sql.query(
          "update ns.mobile_privacy_requests set confirmation_reference='REWRITE' where id=$1",
          [customer.request],
        ),
      ),
      /Invalid privacy state change or missing evidence/,
    );
    await assert.rejects(
      run(admin.token, (sql) =>
        sql.query("delete from ns.mobile_privacy_requests where id=$1", [
          customer.request,
        ]),
      ),
      /permission denied/,
    );
    await db.transaction(async (tx) => {
      await tx.exec("set local role northside_auth");
      const { request } = await privacyStatusOn(tx as Sql, customer.id);
      assert.equal(request?.status, "completed");
      assert.equal(Object.hasOwn(request!, "confirmation_reference"), false);
      const insert =
        "insert into ns.mobile_privacy_requests(tenant_id,customer_id) values ($1,$2) on conflict(tenant_id,customer_id) where status in('requested','processing') do nothing";
      await tx.query(insert, [northside, customer.id]);
      await tx.query(insert, [northside, customer.id]);
      assert.equal(
        (await privacyStatusOn(tx as Sql, customer.id)).request?.status,
        "requested",
      );
    });
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.exec("set local role northside_auth");
        await tx.query(
          "insert into ns.mobile_privacy_requests(tenant_id,customer_id,status) values($1,$2,'completed')",
          [northside, customer.id],
        );
      }),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});

test("queue rejects duplicate, extra, or invalid view selectors", () => {
  const params = (query: string) =>
    staffPrivacyPageParams(new URL("https://staff.test/?" + query));
  assert.deepEqual(params(""), { view: "open", page: 1 });
  assert.deepEqual(params("view=history&page=2"), { view: "history", page: 2 });
  for (const query of [
    "page=1&page=2",
    "view=private",
    "page=0",
    "tenant=customer",
  ])
    assert.throws(() => params(query), hasError(400));
});
