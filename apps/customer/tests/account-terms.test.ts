import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Pool, type PoolClient } from "pg";
import {
  acceptAccountTerms,
  readAccountTerms,
  requireAccountTerms,
} from "../lib/server/account-terms";
import {
  acceptServiceTerms,
  publishServiceTerms,
  serviceTermsState,
  trackingDetail,
  trackingList,
} from "../lib/server/card-tracking";
import { createConsignment } from "../lib/server/consignment";
import { authorizeOn, type Actor, type Sql } from "../lib/server/db";
import { openPreviewDatabase, previewId } from "../lib/server/grading-preview";
import { mobileHandler } from "../lib/server/mobile/http";
import {
  completeLoginOn,
  consumeAttemptOn,
  createIntentOn,
  exchangeOn,
  loadCredentialOn,
  startIntentOn,
} from "../lib/server/mobile/store";
import { SHOP, TENANT } from "../lib/server/providers";
import { AccessError, opaqueToken } from "../lib/server/security";
import { TESTED_API_VERSION } from "../lib/server/shopify-config";
import { websiteServiceTerms } from "../lib/website-service-terms";
import {
  mobileAccountSchema,
  mobileServicesSchema,
} from "../../../packages/customer-contracts/src/mobile";
import {
  accountTermsSchema,
  mobileWalletSchema,
} from "../../../packages/customer-contracts/src/mvp";
import { trackingListSchema } from "../../../packages/customer-contracts/src/tracking";

process.env.SESSION_ENCRYPTION_KEY = Buffer.alloc(32, 23).toString("base64");

const origin = "https://northside-account-test.example.invalid";
const nativeConfig = {
  variant: "development" as const,
  origin,
  callbackUri: origin + "/api/mobile/v1/auth/callback",
  returnUri: "northside-account-test://auth/return",
};
const migrationFiles = [
  "202609120006_loyalty.sql",
  "20261104152327_native_mobile_customer_sessions.sql",
  "20261120205607_account_terms.sql",
];
const accessError = (status: number, code?: string) => (error: unknown) =>
  error instanceof AccessError &&
  error.status === status &&
  (code === undefined || error.code === code);

function syntheticPdf(line: string) {
  const stream = `BT /F1 14 Tf 40 730 Td (${line}) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let contents = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(contents);
    contents += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = Buffer.byteLength(contents);
  contents += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  contents += offsets
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("");
  contents += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(contents);
}

test("account terms and private records use the restricted database roles", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "northside-account-terms-"));
  const fixture = await openPreviewDatabase(join(directory, "database"));
  t.after(async () => {
    await fixture.db.close();
    await rm(directory, { recursive: true, force: true });
  });
  for (const file of migrationFiles) {
    await fixture.db.exec(
      await readFile(join("supabase/migrations", file), "utf8"),
    );
  }

  const syntheticShopId = "100000001";
  const customerEndpoint = `https://shopify.com/${syntheticShopId}/account/customer/api/${TESTED_API_VERSION}/graphql`;
  const profileReads: string[] = [];
  Object.assign(process.env, {
    APP_ORIGIN: nativeConfig.origin,
    SHOPIFY_API_VERSION: TESTED_API_VERSION,
    SHOPIFY_SHOP: SHOP,
    SHOPIFY_EXPECTED_ISSUER: `https://shopify.com/authentication/${syntheticShopId}`,
    NORTHSIDE_FIXTURES: "",
    NORTHSIDE_MOBILE_ENVIRONMENT: "staging",
    NORTHSIDE_MOBILE_AUTH_ORIGIN: "",
    NORTHSIDE_MOBILE_DEVELOPMENT_RETURN_URI: nativeConfig.returnUri,
    DATABASE_URL:
      "postgresql://northside_runtime@pglite.example.invalid/northside",
    AUTH_DATABASE_URL:
      "postgresql://northside_auth@pglite.example.invalid/northside",
  });
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init?: RequestInit) => {
      if (url === `https://${SHOP}/.well-known/customer-account-api`) {
        return Response.json({ graphql_api: customerEndpoint });
      }
      assert.equal(url, customerEndpoint, "Unexpected outside provider call");
      assert.equal(init?.method, "POST");
      const account = new Headers(init?.headers)
        .get("Authorization")
        ?.match(/^synthetic provider token ([ab])$/)?.[1];
      assert(account === "a" || account === "b");
      profileReads.push(account);
      return Response.json(
        {
          data: {
            customer: {
              id: `gid://shopify/Customer/${account === "a" ? "1001" : "1002"}`,
              firstName: `SAMPLE ${account.toUpperCase()}`,
              lastName: null,
              emailAddress: {
                emailAddress: `${account}.collector@example.invalid`,
              },
              orders: {
                nodes: [],
                pageInfo: { hasNextPage: false, endCursor: null },
              },
            },
          },
        },
        { headers: { "x-shopify-api-version": TESTED_API_VERSION } },
      );
    },
  );
  // Keep the real route and transaction guards. Replace only the TCP driver.
  let connectionInUse = false;
  t.mock.method(Pool.prototype, "connect", async function (this: Pool) {
    assert.equal(this.options.host, "pglite.example.invalid");
    assert.equal(connectionInUse, false);
    const role = this.options.user;
    assert(role === "northside_runtime" || role === "northside_auth");
    connectionInUse = true;
    return {
      async query(statement: string, parameters?: unknown[]) {
        const result = await fixture.db.query(statement, parameters);
        if (statement === "begin")
          await fixture.db.exec("set local role " + role);
        return result;
      },
      release() {
        connectionInUse = false;
      },
    } as unknown as PoolClient;
  });

  function auth<T>(action: (db: Sql) => Promise<T>) {
    return fixture.db.transaction(async (tx) => {
      await tx.exec("set local role northside_auth");
      return action(tx as unknown as Sql);
    });
  }
  async function login(name: "a" | "b") {
    const verifier = opaqueToken();
    const appState = opaqueToken();
    const subject = "LOCAL-FIXTURE-" + name;
    const intent = await auth((db) =>
      createIntentOn(
        db,
        {
          variant: "development",
          appState,
          challenge: createHash("sha256").update(verifier).digest("base64url"),
          challengeMethod: "S256",
        },
        nativeConfig,
      ),
    );
    const start = await auth((db) =>
      startIntentOn(db, intent.intentId, {
        state: opaqueToken(),
        nonce: opaqueToken(),
        verifier: opaqueToken(),
      }),
    );
    const attempt = await auth((db) => consumeAttemptOn(db, start.cookie));
    const callback = new URL(
      await auth((db) =>
        completeLoginOn(
          db,
          attempt,
          subject,
          {
            subject,
            access_token: "synthetic provider token " + name,
            refresh_token: "synthetic refresh token " + name,
          },
          3_600,
        ),
      ),
    );
    const ticket = callback.searchParams.get("ticket");
    assert(ticket);
    return auth((db) =>
      exchangeOn(db, { intentId: intent.intentId, ticket, appState, verifier }),
    );
  }
  type CustomerSession = Awaited<ReturnType<typeof login>>;
  async function mobile(
    path: string,
    session: CustomerSession,
    payload?: object,
  ) {
    const response = await mobileHandler(
      new Request(origin + "/api/mobile/v1/" + path, {
        method: payload ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + session.accessToken,
          ...(payload && { "Content-Type": "application/json" }),
        },
        ...(payload && { body: JSON.stringify(payload) }),
      }),
    );
    assert.match(response.headers.get("Cache-Control") ?? "", /no-store/);
    return { status: response.status, body: await response.json() };
  }
  function runtime<T>(action: (db: Sql) => Promise<T>) {
    return fixture.db.transaction(async (tx) => {
      await tx.exec("set local role northside_runtime");
      return action(tx as unknown as Sql);
    });
  }
  async function customer<T>(
    session: CustomerSession,
    action: (db: Sql, actor: Actor) => Promise<T>,
  ) {
    const parent = await auth((db) =>
      loadCredentialOn(db, session.accessToken, "access"),
    );
    return runtime(async (db) => {
      const actor = await authorizeOn(db, parent.parentToken);
      assert.equal(actor.customer_id, parent.customerId);
      assert.equal(actor.staff_id, null);
      assert.equal(actor.staff_role, null);
      return action(db, actor);
    });
  }
  function protectedCustomer<T>(
    session: CustomerSession,
    action: (db: Sql, actor: Actor) => Promise<T>,
  ) {
    return customer(session, async (db, actor) => {
      await requireAccountTerms(db, actor);
      return action(db, actor);
    });
  }
  function publishService(service: keyof typeof websiteServiceTerms) {
    const document = websiteServiceTerms[service];
    return fixture.run("staff", (db, actor) =>
      publishServiceTerms(db, actor, {
        service,
        version: document.version,
        title: document.title,
        body: document.body,
        approval_reference: document.approvalReference,
        previous_id: null,
      }),
    );
  }
  async function publishGeneral(revision: number, previousId: string | null) {
    const title = `SAMPLE general agreement revision ${revision}`;
    const body = title + " for isolated test accounts.";
    const pdf = syntheticPdf(body);
    const { rows } = await fixture.run("staff", (db) =>
      db.query<{ id: string }>(
        "select ns.publish_general_account_terms($1,$2,$3,$4,$5,$6) as id",
        [
          "sample-general-" + revision,
          title,
          body,
          pdf,
          "SAMPLE approval in the local test only",
          previousId,
        ],
      ),
    );
    return { id: rows[0].id, title, body, pdf };
  }

  const a = await login("a");
  const b = await login("b");
  assert.equal(a.customerId, previewId(1));
  assert.equal(b.customerId, previewId(2));
  const grade = await publishService("grading");
  const consignment = await publishService("consignment");

  await t.test(
    "signed out callers get no records and missing general terms fails closed",
    async () => {
      const state = await customer(a, readAccountTerms);
      assert.equal(state.status, "unavailable");
      assert.deepEqual(state.missing, ["general"]);
      assert.deepEqual(
        state.documents.map(({ version }) => version),
        [
          websiteServiceTerms.grading.version,
          websiteServiceTerms.consignment.version,
        ],
      );
      await assert.rejects(
        protectedCustomer(a, (db) => db.query("select id from ns.card_items")),
        accessError(403, "account_terms_required"),
      );
      assert.deepEqual(
        (
          await runtime((db) =>
            db.query("select customer_id from ns.account_terms_acceptances"),
          )
        ).rows,
        [],
      );
      assert.deepEqual(
        (
          await runtime((db) =>
            db.query("select id from ns.general_account_terms"),
          )
        ).rows,
        [],
      );
      for (const path of ["me", "me/tracking/grading", "me/wallet"]) {
        const response = await mobileHandler(
          new Request(origin + "/api/mobile/v1/" + path),
        );
        assert.equal(response.status, 401);
        assert.match(response.headers.get("Cache-Control") ?? "", /no-store/);
      }
    },
  );

  const general = await publishGeneral(1, null);
  const agreement = {
    accepted: true,
    versions: {
      general: general.id,
      grading: grade.id,
      consignment: consignment.id,
    },
  };
  let firstAcceptedAt: string;
  await t.test(
    "affirmative acceptance records the current set with a server timestamp and no duplicate prompt",
    async () => {
      const state = await customer(a, readAccountTerms);
      assert.equal(state.status, "required");
      assert.deepEqual(
        state.documents.map(({ pdfUrl }) => pdfUrl),
        [
          `/terms/general/${general.id}.pdf`,
          "/terms/grading-site-2026-11-14.pdf",
          "/terms/consignment-site-2026-11-14.pdf",
        ],
      );
      const { rows } = await runtime((db) =>
        db.query<{ pdf: Uint8Array }>(
          "select ns.public_general_terms_pdf($1,$2) as pdf",
          [TENANT, general.id],
        ),
      );
      assert.deepEqual(Buffer.from(rows[0].pdf), general.pdf);
      await assert.rejects(
        customer(a, (db, actor) =>
          acceptAccountTerms(db, actor, { ...agreement, accepted: false }),
        ),
        accessError(400, "invalid_request"),
      );
      await assert.rejects(
        customer(a, (db, actor) =>
          acceptAccountTerms(db, actor, {
            ...agreement,
            acceptedAt: "2000-01-01T00:00:00.000Z",
          }),
        ),
        accessError(400, "invalid_request"),
      );
      const previous = Date.now();
      const accepted = await customer(a, (db, actor) =>
        acceptAccountTerms(db, actor, agreement),
      );
      assert.equal(accepted.status, "accepted");
      assert(accepted.acceptedAt);
      firstAcceptedAt = accepted.acceptedAt;
      assert(
        Date.parse(firstAcceptedAt) >= previous &&
          Date.parse(firstAcceptedAt) <= Date.now(),
      );
      const repeat = await customer(a, (db, actor) =>
        acceptAccountTerms(db, actor, agreement),
      );
      assert.equal(repeat.acceptedAt, firstAcceptedAt);
      const returnVisit = await login("a");
      assert.equal(returnVisit.customerId, a.customerId);
      assert.equal(
        (await customer(returnVisit, readAccountTerms)).acceptedAt,
        firstAcceptedAt,
      );
      assert.equal((await customer(b, readAccountTerms)).status, "required");
      await assert.rejects(
        protectedCustomer(b, (db, actor) => trackingList(db, actor, "grading")),
        accessError(403, "account_terms_required"),
      );
    },
  );

  await t.test(
    "authenticated mobile requests enforce terms before Account, My Cards, and Wallet",
    async () => {
      const required = await mobile("me/account-terms", b);
      assert.equal(required.status, 200);
      assert.equal(accountTermsSchema.parse(required.body).status, "required");
      for (const path of [
        "me",
        "me/cards",
        "me/tracking/grading",
        "me/wallet",
      ]) {
        const { status, body } = await mobile(path, b);
        assert.equal(status, 403, path);
        assert.equal(body.error?.code, "account_terms_required", path);
        assert(
          !("cards" in body || "items" in body || "balance" in body),
          path,
        );
      }

      assert.deepEqual(profileReads, []);
      const approved = await mobile("me/account-terms", b, agreement);
      assert.equal(approved.status, 200);
      const receipt = accountTermsSchema.parse(approved.body);
      assert.equal(receipt.status, "accepted");
      assert.equal(
        accountTermsSchema.parse((await mobile("me/account-terms", b)).body)
          .acceptedAt,
        receipt.acceptedAt,
      );
      for (const [name, session] of [
        ["a", a],
        ["b", b],
      ] as const) {
        const result = await mobile("me", session);
        assert.equal(result.status, 200);
        const profile = mobileAccountSchema.parse(result.body).customer;
        assert.equal(profile.id, session.customerId);
        assert.equal(profile.email, `${name}.collector@example.invalid`);
      }
      assert.deepEqual(profileReads, ["a", "b"]);

      const aCards = mobileServicesSchema.parse(
        (await mobile("me/cards", a)).body,
      ).items;
      const bCards = mobileServicesSchema.parse(
        (await mobile("me/cards", b)).body,
      ).items;
      assert(aCards.length > 0 && bCards.length > 0);
      const aTracking = trackingListSchema.parse(
        (await mobile("me/tracking/grading", a)).body,
      );
      const bTracking = trackingListSchema.parse(
        (await mobile("me/tracking/grading", b)).body,
      );
      assert.deepEqual(
        aCards.map(({ id }) => id),
        aTracking.cards.map(({ id }) => id),
      );
      assert.deepEqual(
        bCards.map(({ id }) => id),
        bTracking.cards.map(({ id }) => id),
      );
      assert.equal(
        (await mobile("me/tracking/grading/" + aCards[0].id, b)).status,
        404,
      );
      assert.equal(
        (await mobile("me/tracking/grading/" + bCards[0].id, a)).status,
        404,
      );
      const wallet = await mobile("me/wallet", b);
      assert.equal(wallet.status, 200);
      assert.deepEqual(mobileWalletSchema.parse(wallet.body), {
        contractVersion: "northside.mobile.v1",
        kind: "wallet",
        status: "unavailable",
        reason: "not_launched",
      });
    },
  );

  await t.test(
    "combined acceptance preserves service-level signoff and both customers only see their own receipts and cards",
    async () => {
      const gradingA = await protectedCustomer(a, (db, actor) =>
        trackingList(db, actor, "grading"),
      );
      assert(gradingA.cards.length > 0);
      assert.equal(gradingA.terms.acceptedAt, null);
      const signoff = await protectedCustomer(a, (db, actor) =>
        acceptServiceTerms(db, actor, {
          service: "grading",
          terms_id: grade.id,
          card_id: gradingA.cards[0].cardId,
          confirmed: true,
        }),
      );
      assert(signoff.acceptedAt);
      assert.equal(
        (
          await customer(a, (db, actor) =>
            serviceTermsState(db, actor, "consignment"),
          )
        ).acceptedAt,
        null,
      );
      assert.equal(
        (await customer(a, readAccountTerms)).acceptedAt,
        firstAcceptedAt,
      );

      const gradingB = await protectedCustomer(b, (db, actor) =>
        trackingList(db, actor, "grading"),
      );
      assert(gradingB.cards.length > 0);
      assert.equal(gradingB.terms.acceptedAt, null);
      assert(
        gradingA.cards.every(
          (card) => !gradingB.cards.some((other) => card.id === other.id),
        ),
      );
      for (const [session, foreignId] of [
        [a, gradingB.cards[0].id],
        [b, gradingA.cards[0].id],
      ] as const) {
        await assert.rejects(
          protectedCustomer(session, (db, actor) =>
            trackingDetail(db, actor, "grading", foreignId),
          ),
          accessError(404),
        );
        const { rows } = await protectedCustomer(session, (db) =>
          db.query<{ id: string }>("select id from ns.card_items where id=$1", [
            foreignId,
          ]),
        );
        assert.deepEqual(rows, []);
        const receipt = await customer(session, (db) =>
          db.query<{
            customer_id: string;
            general_terms_id: string;
            grading_terms_id: string;
            consignment_terms_id: string;
          }>(
            "select customer_id,general_terms_id,grading_terms_id,consignment_terms_id from ns.account_terms_acceptances",
          ),
        );
        assert.deepEqual(receipt.rows, [
          {
            customer_id: session.customerId,
            general_terms_id: general.id,
            grading_terms_id: grade.id,
            consignment_terms_id: consignment.id,
          },
        ]);
      }

      const item = await fixture.run("staff", (db, actor) =>
        createConsignment(db, actor, {
          customer_id: a.customerId,
          request_id: randomUUID(),
          description: "SAMPLE owned consignment",
          received_date: "2026-09-01",
          currency: "USD",
          state_key: "received",
          reason: "Test received record",
        }),
      );
      const heldA = await protectedCustomer(a, (db, actor) =>
        trackingList(db, actor, "consignment"),
      );
      const heldB = await protectedCustomer(b, (db, actor) =>
        trackingList(db, actor, "consignment"),
      );
      assert.deepEqual(
        heldA.cards.map(({ id, status }) => ({ id, status })),
        [{ id: item.id, status: "Received at Northside" }],
      );
      assert.deepEqual(heldB.cards, []);
      await assert.rejects(
        protectedCustomer(b, (db, actor) =>
          trackingDetail(db, actor, "consignment", item.id),
        ),
        accessError(404),
      );
    },
  );

  await t.test(
    "only the controlled acceptance function can create receipts",
    async () => {
      await assert.rejects(
        customer(a, (db) =>
          db.query(
            "insert into ns.account_terms_acceptances(tenant_id,customer_id,general_terms_id,grading_terms_id,consignment_terms_id) values($1,$2,$3,$4,$5)",
            [TENANT, b.customerId, general.id, grade.id, consignment.id],
          ),
        ),
        /permission denied/i,
      );
      await assert.rejects(
        customer(a, (db) =>
          db.query("select pdf from ns.general_account_terms"),
        ),
        /permission denied/i,
      );
      await assert.rejects(
        customer(a, (db) =>
          db.query(
            "select ns.publish_general_account_terms($1,$2,$3,$4,$5,$6)",
            [
              "sample-unauthorized",
              general.title,
              general.body,
              general.pdf,
              "SAMPLE",
              general.id,
            ],
          ),
        ),
        /Terms publisher permission required/,
      );
      await fixture.db.exec(
        "create role northside_terms_test_api; grant usage on schema ns to northside_terms_test_api",
      );
      const publicRole = <T>(action: (db: Sql) => Promise<T>) =>
        fixture.db.transaction(async (tx) => {
          await tx.exec("set local role northside_terms_test_api");
          return action(tx as unknown as Sql);
        });
      await assert.rejects(
        publicRole((db) =>
          db.query("select customer_id from ns.account_terms_acceptances"),
        ),
        /permission denied/i,
      );
      await assert.rejects(
        publicRole((db) =>
          db.query("select ns.accept_account_terms($1,$2,$3)", [
            general.id,
            grade.id,
            consignment.id,
          ]),
        ),
        /permission denied/i,
      );
      await assert.rejects(
        runtime((db) =>
          db.query("select ns.accept_account_terms($1,$2,$3)", [
            general.id,
            grade.id,
            consignment.id,
          ]),
        ),
        /Customer acceptance required/,
      );
    },
  );

  await t.test(
    "revisions prompt again and sign-out revokes both native and parent credentials",
    async () => {
      const current = await publishGeneral(2, general.id);
      const state = await customer(a, readAccountTerms);
      assert.equal(state.status, "required");
      assert.equal(state.acceptedAt, null);
      await assert.rejects(
        customer(a, (db, actor) => acceptAccountTerms(db, actor, agreement)),
        accessError(409, "account_terms_changed"),
      );
      const { rows } = await customer(a, (db) =>
        db.query<{ accepted: boolean }>(
          "select ns.accept_account_terms($1,$2,$3) as accepted",
          [general.id, grade.id, consignment.id],
        ),
      );
      assert.equal(rows[0].accepted, false);
      const fresh = await customer(a, (db, actor) =>
        acceptAccountTerms(db, actor, {
          ...agreement,
          versions: { ...agreement.versions, general: current.id },
        }),
      );
      assert.equal(fresh.status, "accepted");
      assert(fresh.acceptedAt && fresh.acceptedAt >= firstAcceptedAt);
      assert.equal((await customer(b, readAccountTerms)).status, "required");

      const parent = await auth((db) =>
        loadCredentialOn(db, a.accessToken, "access"),
      );
      const logout = await mobile("auth/logout", a, {
        renewalToken: a.renewalToken,
      });
      assert.equal(logout.status, 200);
      assert.equal(logout.body.revoked, true);
      for (const path of ["me/account-terms", "me/cards", "me/wallet"]) {
        assert.equal((await mobile(path, a)).status, 401);
      }
      await assert.rejects(customer(a, readAccountTerms), accessError(401));
      await assert.rejects(
        auth((db) => loadCredentialOn(db, a.renewalToken, "renewal")),
        accessError(401),
      );
      await assert.rejects(
        runtime((db) => authorizeOn(db, parent.parentToken)),
        accessError(401),
      );
      assert.equal((await customer(b, readAccountTerms)).status, "required");

      await fixture.run("staff", (db, actor) =>
        publishServiceTerms(db, actor, {
          service: "grading",
          version: "sample-unmatched-grading",
          title: "SAMPLE unmatched document",
          body: "SAMPLE no matching approved PDF for this isolated test version.",
          approval_reference: "SAMPLE test revision",
          previous_id: grade.id,
        }),
      );
      const conflict = await customer(b, readAccountTerms);
      assert.equal(conflict.status, "unavailable");
      assert.deepEqual(conflict.missing, ["grading"]);
      await assert.rejects(
        protectedCustomer(b, (db, actor) => trackingList(db, actor, "grading")),
        accessError(403, "account_terms_required"),
      );
    },
  );
});
