import {
  mobileCatalogSchema,
  mobileProductSchema,
  mobileScanSchema,
  mobileInfoSchema,
  publicEventsFeedSchema,
  mobileWalletSchema,
  nativeRetailWalletSchema,
  mobileBreaksSchema,
  mobileDeletionSchema,
  accountTermsSchema,
  accountTermsAcceptanceSchema,
  type AccountTermsAcceptance,
  type CatalogInput,
} from "@northside/customer-contracts/mvp";
import {
  mobileErrorSchema,
  mobileIntentSchema,
  mobileSessionSchema,
  mobileAccountSchema,
  mobileOrdersSchema,
  mobileServicesSchema,
  mobileLogoutSchema,
  type MobileIntentRequest,
  type MobileExchangeRequest,
} from "@northside/customer-contracts/mobile";
import {
  SHOPPING_SESSION_HEADER,
  shopCartActionSchema,
  shoppingActionSchema,
  shoppingErrorSchema,
  shoppingResponseSchema,
  type ShopCartAction,
  type ShoppingAction,
} from "@northside/customer-contracts/shopping";
import {
  trackingListSchema,
  trackingDetailSchema,
  serviceTermsSchema,
  termsAcceptanceSchema,
  type TrackingService,
  type TermsAcceptance,
} from "@northside/customer-contracts/tracking";
import {
  requestConfigSchema,
  requestListSchema,
  requestReceiptSchema,
  requestClaimReceiptSchema,
  requestSchema,
  type ServiceRequestInput,
} from "@northside/customer-contracts/service-requests";

export class MobileFailure extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
type Schema<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
};
// Covers the maximum bounded catalog/300-service DTOs, including UTF-8 labels.
export const MOBILE_RESPONSE_LIMIT = 4 * 1024 * 1024;
export async function boundedText(response: Response) {
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MOBILE_RESPONSE_LIMIT)
    throw new MobileFailure("invalid_response");
  if (response.body?.getReader) {
    const reader = response.body.getReader(),
      chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const value = await reader.read();
        if (value.done) break;
        bytes += value.value.length;
        if (bytes > MOBILE_RESPONSE_LIMIT)
          throw new MobileFailure("invalid_response");
        chunks.push(value.value);
      }
    } finally {
      void reader.cancel().catch(() => {});
    }
    const joined = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.length;
    }
    // React Native's Response polyfill reads a typed array as single-byte text.
    return new TextDecoder().decode(joined);
  }
  // Native fetch implementations without streams still enforce a post-read bound.
  const value = await response.text();
  if (value.length > MOBILE_RESPONSE_LIMIT)
    throw new MobileFailure("invalid_response");
  return value;
}
export class MobileApi {
  readonly base: string;
  constructor(
    readonly origin: string,
    private readonly request: typeof fetch = fetch,
    private readonly timeoutMs = 12000,
    private readonly pause = (ms: number) =>
      new Promise<void>((r) => setTimeout(r, ms)),
    options: { variant?: "development" | "preview" | "production" } = {},
  ) {
    const url = new URL(origin);
    if (
      (url.protocol !== "https:" &&
        !(
          options.variant === "development" &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        )) ||
      url.origin !== origin ||
      url.username ||
      url.password
    )
      throw new MobileFailure("not_configured");
    this.base = `${origin}/api/mobile/v1`;
  }
  private async send<T>(
    path: string,
    schema: Schema<T>,
    options: {
      body?: unknown;
      token?: string;
      signal?: AbortSignal;
      shoppingToken?: string;
      errorSchema?: Schema<{ error: { code: string } }>;
      scan?: boolean;
    } = {},
  ): Promise<T> {
    const retries = options.body === undefined ? 1 : 0;
    for (let attempt = 0; ; attempt++) {
      if (options.signal?.aborted) throw new MobileFailure("cancelled");
      const controller = new AbortController();
      const abort = () => controller.abort();
      options.signal?.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, this.timeoutMs);
      try {
        // Browser fetch rejects a MobileApi instance as its receiver.
        const request = this.request;
        const response = await request(this.base + path, {
          method: options.body === undefined ? "GET" : "POST",
          headers: {
            Accept: "application/json",
            // Legacy clients use a strict /info schema. Negotiate retail fields.
            ...(path === "/info" && this.origin === "https://api.northsidecollectibles.com"
              ? { "X-Northside-Native-Retail": "1" } : {}),
            ...(path === "/shopping" ? { "X-Northside-Handoff-Format": "code128" } : {}),
            ...(options.body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
            ...(options.token
              ? { Authorization: `Bearer ${options.token}` }
              : {}),
            ...(options.shoppingToken
              ? { [SHOPPING_SESSION_HEADER]: options.shoppingToken }
              : {}),
          },
          ...(options.body === undefined
            ? {}
            : { body: JSON.stringify(options.body) }),
          signal: controller.signal,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
        });
        if (options.scan) {
          if (response.status === 429) throw new MobileFailure("rate_limited");
          if (response.status >= 500) throw new MobileFailure("server_error");
          if ([401, 403].includes(response.status))
            throw new MobileFailure("scan_access_denied");
          if (
            response.status === 404 &&
            !/application\/json/i.test(
              response.headers.get("content-type") ?? "",
            )
          )
            throw new MobileFailure("scan_endpoint_unavailable");
        }
        // The edge may throttle before the application can return its JSON contract.
        if (response.status === 429) throw new MobileFailure("rate_limited");
        if (
          !/application\/json/i.test(response.headers.get("content-type") ?? "")
        )
          throw new MobileFailure("invalid_response");
        // Reject oversized responses before parsing and never surface raw provider/server errors.
        const raw = await boundedText(response);
        let value: unknown;
        try {
          value = JSON.parse(raw);
        } catch {
          throw new MobileFailure("invalid_response");
        }
        if (!response.ok) {
          const parsed = (options.errorSchema ?? mobileErrorSchema).safeParse(
            value,
          );
          if (
            options.scan &&
            parsed.success &&
            parsed.data.error.code === "not_found" &&
            response.status !== 404
          )
            throw new MobileFailure("invalid_response");
          if (attempt < retries && [502, 503, 504].includes(response.status)) {
            await this.pause(250);
            continue;
          }
          throw new MobileFailure(
            options.scan &&
              response.status === 404 &&
              (!parsed.success || parsed.data.error.code !== "not_found")
              ? "scan_endpoint_unavailable"
              : parsed.success
                ? parsed.data.error.code
                : response.status === 401
                  ? "session_expired"
                  : "service_unavailable",
          );
        }
        const parsed = schema.safeParse(value);
        if (!parsed.success) throw new MobileFailure("invalid_response");
        return parsed.data;
      } catch (error) {
        if (options.signal?.aborted) throw new MobileFailure("cancelled");
        if (error instanceof MobileFailure) {
          controller.abort();
          throw error;
        }
        if (attempt < retries) {
          await this.pause(250);
          continue;
        }
        throw new MobileFailure(
          controller.signal.aborted ? "timeout" : "offline",
        );
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener("abort", abort);
      }
    }
  }
  intent(input: MobileIntentRequest, signal?: AbortSignal) {
    return this.send("/auth/intents", mobileIntentSchema, {
      body: input,
      signal,
    });
  }
  exchange(input: MobileExchangeRequest, signal?: AbortSignal) {
    return this.send("/auth/exchange", mobileSessionSchema, {
      body: input,
      signal,
    });
  }
  renew(renewalToken: string, signal?: AbortSignal) {
    return this.send("/auth/renew", mobileSessionSchema, {
      body: { renewalToken },
      signal,
    });
  }
  logout(renewalToken: string) {
    return this.send("/auth/logout", mobileLogoutSchema, {
      body: { renewalToken },
    });
  }
  account(token: string, signal?: AbortSignal) {
    return this.send("/me", mobileAccountSchema, { token, signal });
  }
  orders(token: string, after?: string, signal?: AbortSignal) {
    return this.send(
      "/me/orders" + (after ? "?after=" + encodeURIComponent(after) : ""),
      mobileOrdersSchema,
      { token, signal },
    );
  }
  services(
    token: string,
    kind: "cards" | "consignments",
    signal?: AbortSignal,
  ) {
    return this.send("/me/" + kind, mobileServicesSchema, { token, signal });
  }
  tracking(token: string, service: TrackingService, signal?: AbortSignal) {
    if (!["grading", "consignment"].includes(service))
      throw new MobileFailure("invalid_request");
    return this.send(`/me/tracking/${service}`, trackingListSchema, {
      token,
      signal,
    });
  }
  async uploadServiceRequestPhoto(
    token: string,
    requestId: string,
    photoId: string,
    bytes: Uint8Array,
    signal?: AbortSignal,
  ) {
    if (
      !/^[a-f0-9-]{36}$/i.test(requestId) ||
      !/^[a-f0-9-]{36}$/i.test(photoId) ||
      !bytes.length ||
      bytes.length > 4194304
    )
      throw new MobileFailure("invalid_request");
    if (signal?.aborted) throw new MobileFailure("cancelled");
    const controller = new AbortController(),
      abort = () => controller.abort(),
      timer = setTimeout(abort, this.timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const request = this.request;
      const res = await request(
        `${this.base}/me/request-photos?request_id=${requestId}&photo_id=${photoId}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "image/jpeg",
            Accept: "application/json",
          },
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: controller.signal,
          body: new Uint8Array(bytes),
        },
      );
      if (!res.ok)
        throw new MobileFailure(
          res.status === 401
            ? "session_expired"
            : res.status === 429
              ? "rate_limited"
              : "service_unavailable",
        );
      let v: { id?: unknown };
      try {
        v = JSON.parse(await boundedText(res));
      } catch {
        throw new MobileFailure("invalid_response");
      }
      if (!v || typeof v !== "object" || v.id !== photoId)
        throw new MobileFailure("invalid_response");
      return { id: photoId };
    } catch (e) {
      if (signal?.aborted) throw new MobileFailure("cancelled");
      if (e instanceof MobileFailure) throw e;
      throw new MobileFailure(
        controller.signal.aborted ? "timeout" : "offline",
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  serviceRequests(token: string, signal?: AbortSignal) {
    return this.send("/me/service-requests", requestListSchema, {
      token,
      signal,
    });
  }
  claimServiceRequest(
    token: string,
    id: string,
    claim_token: string,
    signal?: AbortSignal,
  ) {
    return this.send("/me/service-requests", requestClaimReceiptSchema, {
      token,
      signal,
      body: { action: "claim", id, claim_token },
    });
  }
  serviceRequestConfig(token: string, signal?: AbortSignal) {
    return this.send("/me/service-requests/config", requestConfigSchema, {
      token,
      signal,
    });
  }
  submitServiceRequest(
    token: string,
    input: ServiceRequestInput,
    platform: "ios" | "android",
    signal?: AbortSignal,
  ) {
    const p = requestSchema.safeParse(input);
    if (!p.success) throw new MobileFailure("invalid_request");
    return this.send("/me/service-requests", requestReceiptSchema, {
      token,
      signal,
      body: { action: "submit", platform, input: p.data },
    });
  }
  trackingDetail(
    token: string,
    service: TrackingService,
    id: string,
    signal?: AbortSignal,
  ) {
    if (
      !["grading", "consignment"].includes(service) ||
      !/^[0-9a-f-]{36}$/i.test(id)
    )
      throw new MobileFailure("invalid_request");
    return this.send(`/me/tracking/${service}/${id}`, trackingDetailSchema, {
      token,
      signal,
    });
  }
  accountTerms(token: string, signal?: AbortSignal) {
    return this.send("/me/account-terms", accountTermsSchema, {
      token,
      signal,
    });
  }
  acceptAccountTerms(
    token: string,
    input: AccountTermsAcceptance,
    signal?: AbortSignal,
  ) {
    const parsed = accountTermsAcceptanceSchema.safeParse(input);
    if (!parsed.success) throw new MobileFailure("invalid_request");
    return this.send("/me/account-terms", accountTermsSchema, {
      token,
      signal,
      body: parsed.data,
    });
  }
  acceptTerms(token: string, input: TermsAcceptance, signal?: AbortSignal) {
    const parsed = termsAcceptanceSchema.safeParse(input);
    if (!parsed.success) throw new MobileFailure("invalid_request");
    return this.send("/me/tracking/terms", serviceTermsSchema, {
      token,
      signal,
      body: parsed.data,
    });
  }
  async trackingPhoto(
    token: string,
    service: TrackingService,
    id: string,
    photo: string,
    signal?: AbortSignal,
  ) {
    if (
      !["grading", "consignment"].includes(service) ||
      [id, photo].some((v) => !/^[0-9a-f-]{36}$/i.test(v))
    )
      throw new MobileFailure("invalid_request");
    return this.privatePhoto(
      `/me/tracking/${service}/${id}/photos/${photo}`,
      token,
      signal,
    );
  }
  serviceRequestPhoto(token: string, id: string, signal?: AbortSignal) {
    if (!/^[a-f0-9-]{36}$/i.test(id))
      throw new MobileFailure("invalid_request");
    return this.privatePhoto(
      `/me/request-photos?photo_id=${id}`,
      token,
      signal,
    );
  }
  private async privatePhoto(
    path: string,
    token: string,
    signal?: AbortSignal,
  ) {
    if (signal?.aborted) throw new MobileFailure("cancelled");
    const controller = new AbortController(),
      abort = () => controller.abort(),
      timer = setTimeout(abort, this.timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const request = this.request,
        r = await request(`${this.base}${path}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "image/jpeg,image/png,image/webp",
          },
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          signal: controller.signal,
        });
      if (!r.ok) {
        if (r.status === 401) throw new MobileFailure("session_expired");
        if (
          r.status === 403 &&
          /application\/json/i.test(r.headers.get("content-type") ?? "")
        ) {
          const value = await boundedText(r)
            .then(JSON.parse)
            .catch(() => null);
          const parsed = mobileErrorSchema.safeParse(value);
          if (
            parsed.success &&
            parsed.data.error.code === "account_terms_required"
          )
            throw new MobileFailure("account_terms_required");
        }
        throw new MobileFailure(
          r.status === 404 ? "not_found" : "service_unavailable",
        );
      }
      const mime = r.headers.get("content-type")?.split(";")[0];
      if (
        !mime ||
        !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
        Number(r.headers.get("content-length")) > 5242880
      )
        throw new MobileFailure("invalid_response");
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (r.body?.getReader) {
        const reader = r.body.getReader();
        try {
          for (;;) {
            const part = await reader.read();
            if (part.done) break;
            size += part.value.length;
            if (size > 5242880) throw new MobileFailure("invalid_response");
            chunks.push(part.value);
          }
        } finally {
          void reader.cancel().catch(() => {});
        }
      } else {
        const bytes = new Uint8Array(await r.arrayBuffer());
        size = bytes.length;
        if (size > 5242880) throw new MobileFailure("invalid_response");
        chunks.push(bytes);
      }
      if (!size) throw new MobileFailure("invalid_response");
      let binary = "";
      for (const chunk of chunks)
        for (let offset = 0; offset < chunk.length; offset += 32768)
          binary += String.fromCharCode(
            ...chunk.subarray(offset, offset + 32768),
          );
      return `data:${mime};base64,${btoa(binary)}`;
    } catch (e) {
      if (signal?.aborted) throw new MobileFailure("cancelled");
      if (e instanceof MobileFailure) throw e;
      throw new MobileFailure(
        controller.signal.aborted ? "timeout" : "offline",
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  catalog(input: CatalogInput = {}, signal?: AbortSignal) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(input))
      if (value) params.set(key, value);
    return this.send(
      "/catalog" + (params.size ? "?" + params : ""),
      mobileCatalogSchema,
      { signal },
    );
  }
  releases(signal?: AbortSignal) {
    return this.send("/releases", mobileCatalogSchema, { signal });
  }
  product(handle: string, after?: string, signal?: AbortSignal) {
    if (!/^[a-z0-9-]{1,150}$/.test(handle))
      throw new MobileFailure("not_found");
    return this.send(
      "/catalog/" +
        handle +
        (after ? "?after=" + encodeURIComponent(after) : ""),
      mobileProductSchema,
      { signal },
    );
  }
  async scan(code: string, signal?: AbortSignal, format?: string) {
    return this.send("/scan", mobileScanSchema, {
      body: { code, ...(format ? { format } : {}) },
      signal,
      scan: true,
    });
  }
  shopping(
    action: ShoppingAction,
    sessionToken?: string,
    accessToken?: string,
    signal?: AbortSignal,
  ) {
    const parsed = shoppingActionSchema.safeParse(action);
    return this.cartCommand(
      "/shopping", parsed.data, sessionToken, accessToken, signal,
    );
  }
  shopCart(
    action: ShopCartAction,
    sessionToken?: string,
    accessToken?: string,
    signal?: AbortSignal,
  ) {
    const parsed = shopCartActionSchema.safeParse(action);
    return this.cartCommand(
      "/shop-cart", parsed.data, sessionToken, accessToken, signal,
    );
  }
  private cartCommand(
    path: "/shopping" | "/shop-cart",
    action: ShoppingAction | ShopCartAction | undefined,
    sessionToken?: string,
    accessToken?: string,
    signal?: AbortSignal,
  ) {
    if (
      !action ||
      (sessionToken !== undefined && !/^[A-Za-z0-9_-]{43}$/.test(sessionToken))
    )
      throw new MobileFailure("invalid_request");
    // Every list command is POST and receives zero automatic transport retries.
    return this.send(path, shoppingResponseSchema, {
      body: action,
      shoppingToken: sessionToken,
      token: accessToken,
      signal,
      errorSchema: shoppingErrorSchema,
    }).then((result) => {
      if (
        (path === "/shopping" &&
          (result.checkoutUrl || result.checkoutStatus || result.order ||
            result.cart.cost?.checkoutEnabled)) ||
        (path === "/shop-cart" && result.checkoutUrl && action.action !== "checkout")
      ) throw new MobileFailure("invalid_response");
      return result;
    });
  }
  info(signal?: AbortSignal) {
    return this.send("/info", mobileInfoSchema, { signal });
  }
  events(signal?: AbortSignal) {
    return this.send("/events", publicEventsFeedSchema, { signal });
  }
  retailWallet(token: string, signal?: AbortSignal) {
    return this.send("/me/wallet", nativeRetailWalletSchema, { token, signal });
  }
  wallet(token: string, signal?: AbortSignal, includeActivity = false) {
    const path = includeActivity ? "/me/wallet?view=activity" : "/me/wallet";
    return this.send(path, mobileWalletSchema, { token, signal });
  }
  breaks(token: string, signal?: AbortSignal) {
    return this.send("/me/breaks", mobileBreaksSchema, { token, signal });
  }
  deletionStatus(token: string, signal?: AbortSignal) {
    return this.send("/me/deletion-request", mobileDeletionSchema, {
      token,
      signal,
    });
  }
  requestDeletion(token: string, signal?: AbortSignal) {
    return this.send("/me/deletion-request", mobileDeletionSchema, {
      token,
      body: { confirmation: "DELETE MY ACCOUNT" },
      signal,
    });
  }
}
