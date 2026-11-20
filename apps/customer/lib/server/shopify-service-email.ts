import "server-only";
import { isIP } from "node:net";
import { fixturesAllowed } from "../policy.mjs";

const resendEndpoint = "https://api.resend.com/emails";
const maxBodyBytes = 32 * 1024;
const rateWindowMs = 60_000;
const maxSubmissionsPerClient = 5;
const maxClients = 1_024;
const requestIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern =
  /^[a-z0-9!#$%&'*+/=?^_{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_{|}~-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const services = {
  grading: {
    recipient: "nick@northsidecollectibles.com",
    subject: "Northside | Grading request",
  },
  consignment: {
    recipient: "brody@northsidecollectibles.com",
    subject: "Northside | Consignment request",
  },
} as const;

type Service = keyof typeof services;
type ServiceEmailEnv = Record<string, string | undefined>;
type FormField =
  | "full_name"
  | "email"
  | "phone"
  | "address"
  | "grading_service"
  | "terms_accepted"
  | "listing_count"
  | "tracking_number"
  | "instructions";
type FieldErrors = Partial<Record<FormField, string>>;
type FormValue = Record<string, unknown>;
type Submission = {
  requestId: string;
  service: Service;
  email: string;
  text: string;
};

function isRecord(value: unknown): value is FormValue {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exactHttpsOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value ? value : null;
  } catch {
    return null;
  }
}

function allowedOrigin(request: Request, env: ServiceEmailEnv) {
  const supplied = request.headers.get("origin");
  if (!supplied || !exactHttpsOrigin(supplied)) return null;
  const allowed = (env.SHOPIFY_SERVICE_EMAIL_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim());
  return allowed.includes(supplied) ? supplied : null;
}

function responseHeaders(origin: string | null) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function json(origin: string | null, status: number, body: object) {
  return Response.json(body, { status, headers: responseHeaders(origin) });
}

class BodyTooLarge extends Error {}

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    throw new BodyTooLarge();
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let totalBytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function textField(value: unknown, maxLength: number, multiline = false) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length > maxLength) return null;
  const normalized = multiline ? text.replace(/\r\n?/g, "\n") : text;
  for (const character of normalized) {
    const code = character.charCodeAt(0);
    if (multiline && (character === "\n" || character === "\t")) continue;
    if (code < 32 || code === 127) return null;
  }
  return normalized;
}

function validate(value: unknown): {
  submission?: Submission;
  errors?: FieldErrors;
} {
  if (!isRecord(value)) return {};
  const { request_id: requestId, service } = value;
  if (
    typeof requestId !== "string" ||
    !requestIdPattern.test(requestId) ||
    (service !== "grading" && service !== "consignment")
  ) {
    return {};
  }

  const errors: FieldErrors = {};
  const name = textField(value.full_name, 160);
  const email = textField(value.email, 254);
  const phone = textField(value.phone, 60);
  if (!name) errors.full_name = "Enter your full name.";
  if (!email || !emailPattern.test(email) || email.split("@")[0].length > 64) {
    errors.email = "Enter a valid email address.";
  }
  if (!phone || phone.replace(/\D/g, "").length < 7) {
    errors.phone = "Enter a valid phone number.";
  }

  let lines: string[];
  if (service === "grading") {
    const address = textField(value.address, 1_000, true);
    const choice = value.grading_service;
    if (!address) errors.address = "Enter your address.";
    if (choice !== "PSA" && choice !== "SGC") {
      errors.grading_service = "Choose PSA or SGC.";
    }
    if (value.terms_accepted !== true) {
      errors.terms_accepted = "Select I Agree to submit.";
    }
    lines = [
      `Full name: ${name}`,
      `Email: ${email}`,
      `Phone number: ${phone}`,
      `Address: ${address}`,
      `Grading service: ${choice === "PSA" || choice === "SGC" ? choice : ""}`,
      "Terms & Agreement: I Agree",
    ];
  } else {
    const count = textField(value.listing_count, 20);
    const tracking = textField(value.tracking_number ?? "", 200);
    const instructions = textField(value.instructions, 5_000, true);
    if (!count || !/^[0-9]*[1-9][0-9]*$/.test(count)) {
      errors.listing_count = "Enter a positive whole number.";
    }
    if (tracking === null)
      errors.tracking_number = "Enter a valid tracking number.";
    if (!instructions)
      errors.instructions = "Enter your specific instructions.";
    lines = [
      `Full name: ${name}`,
      `Listing count: ${count}`,
      `Phone number: ${phone}`,
      `Email: ${email}`,
      `Tracking number: ${tracking || "Not provided"}`,
      `Any specific instructions: ${instructions}`,
    ];
  }
  if (Object.keys(errors).length || !email) return { errors };
  return {
    submission: {
      requestId,
      service,
      email,
      text: lines.join("\n"),
    },
  };
}

function providerConfig(env: ServiceEmailEnv) {
  if (fixturesAllowed(env)) return null;
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.NOTIFICATION_EMAIL_FROM?.trim();
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

type ProviderConfig = NonNullable<ReturnType<typeof providerConfig>>;

async function sendEmail(
  submission: Submission,
  config: ProviderConfig,
  send: typeof fetch,
) {
  const { recipient, subject } = services[submission.service];
  const response = await send(resendEndpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `northside-shopify-${submission.service}-${submission.requestId.toLowerCase()}`,
    },
    body: JSON.stringify({
      from: config.from,
      to: [recipient],
      reply_to: submission.email,
      subject,
      text: submission.text,
    }),
  });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    return false;
  }
  const receipt: unknown = await response.json();
  return (
    isRecord(receipt) && typeof receipt.id === "string" && receipt.id.length > 0
  );
}

function createRateLimiter() {
  const clients = new Map<string, { expiresAt: number; count: number }>();
  return function allowSubmission(request: Request, env: ServiceEmailEnv) {
    const ip = request.headers.get("x-vercel-forwarded-for");
    if (env.VERCEL !== "1" || !ip || !isIP(ip)) return true;
    const now = Date.now();
    for (const [key, bucket] of clients) {
      if (bucket.expiresAt <= now) clients.delete(key);
    }
    const bucket = clients.get(ip);
    if (bucket) {
      if (bucket.count >= maxSubmissionsPerClient) return false;
      bucket.count += 1;
      return true;
    }
    if (clients.size >= maxClients) return false;
    clients.set(ip, { expiresAt: now + rateWindowMs, count: 1 });
    return true;
  };
}

export function createServiceEmailHandlers(
  env: ServiceEmailEnv,
  send: typeof fetch = fetch,
) {
  const allowSubmission = createRateLimiter();
  return {
    GET(request: Request) {
      const origin = allowedOrigin(request, env);
      if (!origin)
        return json(null, 403, { ready: false, code: "origin_denied" });
      if (!providerConfig(env)) {
        return json(origin, 503, {
          ready: false,
          code: "email_not_configured",
        });
      }
      return json(origin, 200, { ready: true });
    },

    OPTIONS(request: Request) {
      const origin = allowedOrigin(request, env);
      if (!origin) return json(null, 403, { ok: false, code: "origin_denied" });
      const headers = responseHeaders(origin);
      headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      return new Response(null, { status: 204, headers });
    },

    async POST(request: Request) {
      const origin = allowedOrigin(request, env);
      if (!origin) return json(null, 403, { ok: false, code: "origin_denied" });
      const contentType = request.headers
        .get("content-type")
        ?.split(";")[0]
        ?.trim()
        .toLowerCase();
      if (contentType !== "application/json") {
        return json(origin, 415, { ok: false, code: "invalid_submission" });
      }
      let body: unknown;
      try {
        body = await readBody(request);
      } catch (error) {
        return json(origin, error instanceof BodyTooLarge ? 413 : 400, {
          ok: false,
          code: "invalid_submission",
        });
      }
      const { submission, errors } = validate(body);
      if (!submission) {
        return json(origin, 422, {
          ok: false,
          code: "invalid_submission",
          ...(errors && { field_errors: errors }),
        });
      }
      const config = providerConfig(env);
      if (!config) {
        return json(origin, 503, { ok: false, code: "email_not_configured" });
      }
      if (!allowSubmission(request, env)) {
        const response = json(origin, 429, {
          ok: false,
          code: "too_many_requests",
        });
        response.headers.set("Retry-After", "60");
        return response;
      }
      try {
        if (await sendEmail(submission, config, send)) {
          return json(origin, 202, {
            ok: true,
            request_id: submission.requestId,
          });
        }
      } catch {
        // Do not expose provider response bodies or submission fields.
      }
      return json(origin, 502, { ok: false, code: "delivery_failed" });
    },
  };
}
