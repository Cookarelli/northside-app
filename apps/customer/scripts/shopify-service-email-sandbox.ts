import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { createServiceEmailHandlers } from "../lib/server/shopify-service-email";

const bind = "127.0.0.1";
const port = 3973;
const localOrigin = `http://${bind}:${port}`;
const shopifyOrigin = process.env.SHOPIFY_SERVICE_EMAIL_SANDBOX_ORIGIN;
assert.ok(shopifyOrigin && new URL(shopifyOrigin).origin === shopifyOrigin);
const acceptedMessages = new Map<string, { id: string; email: unknown }>();
let failNext = false;
let failedAttempts = 0;

const handlers = createServiceEmailHandlers(
  {
    SHOPIFY_SERVICE_EMAIL_ALLOWED_ORIGINS: shopifyOrigin,
    RESEND_API_KEY: "loopback-only-sandbox-key",
    NOTIFICATION_EMAIL_FROM: "Northside Sandbox <sandbox@example.invalid>",
  },
  (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    return fetch(`${localOrigin}/sandbox/internal-capture`, options);
  },
);

function json(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function asWebRequest(req: IncomingMessage) {
  const method = req.method ?? "GET";
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(key, value.toString());
  }
  const requestOptions: RequestInit & { duplex?: "half" } = {
    method,
    headers,
  };
  if (method === "POST") {
    requestOptions.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
    requestOptions.duplex = "half";
  }
  return new Request(`${localOrigin}${req.url ?? "/"}`, requestOptions);
}

const server = createServer(async (req, res) => {
  try {
    const request = asWebRequest(req);
    const { pathname } = new URL(request.url);
    if (pathname === "/api/shopify/service-email") {
      const method = request.method;
      if (method === "GET" || method === "OPTIONS" || method === "POST") {
        const response = await handlers[method](request);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
    }
    if (pathname === "/sandbox/messages" && request.method === "GET") {
      json(res, 200, {
        messages: Array.from(acceptedMessages, ([idempotency_key, entry]) => ({
          idempotency_key,
          ...entry,
        })),
        failed_attempts: failedAttempts,
      });
      return;
    }
    if (pathname === "/sandbox/fail-next" && request.method === "POST") {
      failNext = true;
      json(res, 200, { ok: true });
      return;
    }
    if (pathname === "/sandbox/internal-capture" && request.method === "POST") {
      assert.equal(
        request.headers.get("authorization"),
        "Bearer loopback-only-sandbox-key",
      );
      const key = request.headers.get("idempotency-key");
      assert.ok(key);
      if (failNext) {
        failNext = false;
        failedAttempts += 1;
        json(res, 502, { error: "Simulated provider rejection." });
        return;
      }
      const email: unknown = await request.json();
      const existing = acceptedMessages.get(key);
      if (existing) {
        try {
          assert.deepEqual(existing.email, email);
        } catch {
          json(res, 409, { error: "Idempotency payload did not match." });
          return;
        }
        json(res, 200, { id: existing.id });
        return;
      }
      const id = randomUUID();
      acceptedMessages.set(key, { id, email });
      json(res, 200, { id });
      return;
    }
    json(res, 404, { error: "Unknown sandbox path." });
  } catch {
    json(res, 500, { error: "Sandbox request failed." });
  }
});

server.listen(port, bind, () => {
  console.log(
    `Loopback-only Shopify email capture is listening at ${localOrigin}.`,
  );
});
