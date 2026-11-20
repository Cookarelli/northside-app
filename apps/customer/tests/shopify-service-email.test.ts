import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createServiceEmailHandlers } from "../lib/server/shopify-service-email";

const origin = "https://northside-review.example.invalid";
const apiUrl =
  "https://northside-api.example.invalid/api/shopify/service-email";
const env = {
  SHOPIFY_SERVICE_EMAIL_ALLOWED_ORIGINS: origin,
  RESEND_API_KEY: "sandbox-only-no-network-key",
  NOTIFICATION_EMAIL_FROM: "Northside Sandbox <sandbox@example.invalid>",
};
const grading = {
  request_id: "410b2715-6641-4de5-918c-cf5d1792748f",
  service: "grading",
  full_name: "Synthetic Grading Customer",
  email: "grade.customer@example.invalid",
  phone: "+1 815 555 0100",
  address: "100 Sample Street\nLoves Park, IL 61111",
  grading_service: "SGC",
  terms_accepted: true,
};
const consignment = {
  request_id: "40f5bef5-a5e1-4b31-a495-03cc6af86aaf",
  service: "consignment",
  full_name: "Synthetic Consignment Customer",
  listing_count: "3",
  phone: "+1 815 555 0101",
  email: "consign.customer@example.invalid",
  tracking_number: "",
  instructions: "In-person drop off.\nPlease keep the three listings together.",
};

function request(body: object, headers?: Record<string, string>) {
  return new Request(apiUrl, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("isolated capture sandbox checks both emails and failed delivery", async (context) => {
  const attempts: { key: string | string[] | undefined; email: unknown }[] = [];
  let rejectDelivery = false;
  const mailbox = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    attempts.push({
      key: req.headers["idempotency-key"],
      email: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    });
    res.writeHead(rejectDelivery ? 502 : 200, {
      "Content-Type": "application/json",
    });
    res.end(
      JSON.stringify(
        rejectDelivery
          ? { message: "Sandbox rejection" }
          : { id: "sandbox-id" },
      ),
    );
  });
  mailbox.listen(0, "127.0.0.1");
  context.after(
    () => new Promise<void>((resolve) => mailbox.close(() => resolve())),
  );
  await once(mailbox, "listening");
  const inboxUrl = `http://127.0.0.1:${(mailbox.address() as AddressInfo).port}/emails`;
  const { POST } = createServiceEmailHandlers(env, (target, init) => {
    assert.equal(target, "https://api.resend.com/emails");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      `Bearer ${env.RESEND_API_KEY}`,
    );
    return fetch(inboxUrl, init);
  });

  await context.test(
    "grading routes one email to Nick with the exact fields",
    async () => {
      const response = await POST(request(grading));
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), {
        ok: true,
        request_id: grading.request_id,
      });
      assert.equal(attempts.length, 1);
      assert.deepEqual(attempts[0], {
        key: `northside-shopify-grading-${grading.request_id}`,
        email: {
          from: env.NOTIFICATION_EMAIL_FROM,
          to: ["nick@northsidecollectibles.com"],
          reply_to: grading.email,
          subject: "Northside | Grading request",
          text: [
            `Full name: ${grading.full_name}`,
            `Email: ${grading.email}`,
            `Phone number: ${grading.phone}`,
            `Address: ${grading.address}`,
            "Grading service: SGC",
            "Terms & Agreement: I Agree",
          ].join("\n"),
        },
      });
    },
  );

  await context.test(
    "in-person consignment routes one email to Brody with Not provided",
    async () => {
      const response = await POST(request(consignment));
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), {
        ok: true,
        request_id: consignment.request_id,
      });
      assert.equal(attempts.length, 2);
      assert.deepEqual(attempts[1], {
        key: `northside-shopify-consignment-${consignment.request_id}`,
        email: {
          from: env.NOTIFICATION_EMAIL_FROM,
          to: ["brody@northsidecollectibles.com"],
          reply_to: consignment.email,
          subject: "Northside | Consignment request",
          text: [
            `Full name: ${consignment.full_name}`,
            "Listing count: 3",
            `Phone number: ${consignment.phone}`,
            `Email: ${consignment.email}`,
            "Tracking number: Not provided",
            `Any specific instructions: ${consignment.instructions}`,
          ].join("\n"),
        },
      });
    },
  );

  await context.test(
    "grading without explicit agreement cannot reach the mailbox",
    async () => {
      const response = await POST(
        request({ ...grading, terms_accepted: false }),
      );
      assert.equal(response.status, 422);
      assert.deepEqual(await response.json(), {
        ok: false,
        code: "invalid_submission",
        field_errors: { terms_accepted: "Select I Agree to submit." },
      });
      assert.equal(attempts.length, 2);
    },
  );

  await context.test(
    "invalid listing count and a forged reply address cannot reach the mailbox",
    async () => {
      const response = await POST(
        request({
          ...consignment,
          email: "bad@example.invalid\r\nBcc:other@example.invalid",
          listing_count: "1.5",
        }),
      );
      assert.equal(response.status, 422);
      const payload = await response.json();
      assert.ok(payload.field_errors.email);
      assert.ok(payload.field_errors.listing_count);
      assert.equal(attempts.length, 2);
    },
  );

  await context.test(
    "provider failure keeps the request retryable with the same idempotency key",
    async () => {
      const sample = {
        ...consignment,
        request_id: "ac16a735-0ae9-42b2-9dad-a9ac92d980e6",
        tracking_number: "000AB0490",
      };
      rejectDelivery = true;
      const failure = await POST(request(sample));
      assert.equal(failure.status, 502);
      assert.deepEqual(await failure.json(), {
        ok: false,
        code: "delivery_failed",
      });
      assert.equal(attempts.length, 3);
      assert.match(
        (attempts[2].email as { text: string }).text,
        /Tracking number: 000AB0490/,
      );
      rejectDelivery = false;

      const retry = await POST(request(sample));
      assert.equal(retry.status, 202);
      assert.deepEqual(attempts[3], attempts[2]);
    },
  );
});

test("readiness and preflight prove configuration without contacting a provider", async () => {
  const unopened = createServiceEmailHandlers(
    { SHOPIFY_SERVICE_EMAIL_ALLOWED_ORIGINS: origin },
    () => assert.fail("A missing credential must block delivery."),
  );
  const get = (handler: typeof unopened, originHeader = origin) =>
    handler.GET(new Request(apiUrl, { headers: { Origin: originHeader } }));
  const unavailable = get(unopened);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get("access-control-allow-origin"), origin);
  assert.equal(unavailable.headers.get("cache-control"), "no-store");
  assert.deepEqual(await unavailable.json(), {
    ready: false,
    code: "email_not_configured",
  });
  assert.equal((await unopened.POST(request(grading))).status, 503);

  const configured = createServiceEmailHandlers(env);
  assert.deepEqual(await get(configured).json(), { ready: true });
  const preflight = configured.OPTIONS(
    new Request(apiUrl, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
    }),
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  assert.equal(
    preflight.headers.get("access-control-allow-headers"),
    "Content-Type",
  );
  const denied = get(configured, `${origin}.untrusted.invalid`);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("fixture mode blocks delivery even when provider credentials are present", async () => {
  const { GET, POST } = createServiceEmailHandlers(
    { ...env, NODE_ENV: "development", NORTHSIDE_FIXTURES: "1" },
    () => assert.fail("Preview fixtures must never contact the provider."),
  );
  assert.equal(
    GET(new Request(apiUrl, { headers: { Origin: origin } })).status,
    503,
  );
  assert.equal((await POST(request(grading))).status, 503);
});

test("oversized or non-JSON submissions do not reach the provider", async () => {
  const { POST } = createServiceEmailHandlers(env, () =>
    assert.fail("Unexpected provider call."),
  );
  const oversized = await POST(
    request({ ...consignment, instructions: "x".repeat(33_000) }),
  );
  assert.equal(oversized.status, 413);
  const wrongType = await POST(
    request(consignment, { "Content-Type": "text/plain" }),
  );
  assert.equal(wrongType.status, 415);
});
