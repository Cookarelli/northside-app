import { lookupCounterCatalogScan } from "./active-scan";
import {
  readCatalog,
  readReleases,
  readProduct,
  readScannedProduct,
} from "./catalog";
import { requestPhotoAction } from "../service-request-photo-http";
import { mobileShopCartHandler, mobileShoppingHandler } from "./shopping";
import {
  nativeShopCheckoutSelected,
  nativeShopTestProvider,
} from "./shop-cart";
import {
  readNativeCatalog,
  readNativeProduct,
} from "./approved-native-catalog";
import { lookupActiveScan, lookupApprovedGuestScan } from "./active-scan";
import {
  NORTHSIDE_NATIVE_API_PREVIEW_HOST,
  isNativeAccountPath,
  isProductionMobileApiHost,
  productionNativeAccountIngressAllowed,
} from "../../native-api-ingress";
import type { AdminScanDiagnostic } from "../admin-shopify";
import { nativeScanCartGate, nativeScanCartSelected } from "./scan-cart-gate";
import { liveOnly } from "../providers";
import { storefront } from "../storefront";
import {
  readNativeTracking,
  readNativeTrackingPhoto,
  acceptNativeTerms,
} from "./tracking";
import {
  readCustomerInfo,
  readCustomerWallet,
  readCustomerBreaks,
} from "./customer-content";
import { customerPrivacy } from "./privacy-request";
import { readPublicEvents } from "../events";
import { acceptAccountTerms, readAccountTerms } from "../account-terms";
import {
  requestConfig,
  listRequests,
  submitRequest,
  requestClaim,
} from "../service-requests";
import {
  catalogInputSchema,
  scanInputSchema,
  deletionInputSchema,
} from "../../../../../packages/customer-contracts/src/mvp";
import "server-only";
import { randomUUID } from "node:crypto";
import { AccessError, SESSION_COOKIE, validToken } from "../security";
import { counterQaOrigin, counterQaUsesShopifyCatalog } from "../../counter-qa-host";
import {
  counterQaCart,
  counterQaCode,
  counterQaGate,
  counterQaOwner,
  counterQaScan,
} from "../counter-qa";
import {
  mobileResponseSchema,
  mobileErrorCodeSchema,
  MOBILE_CONTRACT_VERSION,
  mobileIntentRequestSchema,
  mobileExchangeRequestSchema,
  mobileRenewRequestSchema,
} from "../../../../../packages/customer-contracts/src/mobile";
import {
  createMobileIntent,
  startMobileIntent,
  completeMobileCallback,
  exchangeMobile,
  renewMobile,
  logoutMobile,
  readNativeAccount,
  readNativeServices,
  MOBILE_ATTEMPT_COOKIE,
  withNativeCustomer,
} from "./service";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Authorization",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const attemptCookie = (value: string, maxAge: number) =>
  `${MOBILE_ATTEMPT_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
function cookie(request: Request, name: string) {
  const values = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(name + "="));
  if (values.length !== 1) return undefined;
  return values[0].slice(name.length + 1);
}
function hasSessionCookie(request: Request) {
  return (request.headers.get("cookie") ?? "")
    .split(";")
    .some((s) => s.trim().startsWith(SESSION_COOKIE + "="));
}
function bearer(request: Request) {
  if (hasSessionCookie(request)) throw new AccessError(401, "unauthorized");
  const match = request.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  if (!match) throw new AccessError(401, "unauthorized");
  return match[1];
}
export async function mobileJson(request: Request) {
  if (
    !/^application\/json(?:\s*;.*)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    throw new AccessError(400, "invalid_request");
  const reader = request.body?.getReader();
  if (!reader) throw new AccessError(400, "invalid_request");
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > 8192) throw new AccessError(413, "invalid_request");
      chunks.push(part.value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new AccessError(400, "invalid_request");
  }
}
function successMvp(value: unknown) {
  return Response.json(value, { headers });
}
function success(value: unknown) {
  const result = mobileResponseSchema.safeParse(value);
  if (!result.success) throw new AccessError(503, "invalid_provider_data");
  return Response.json(result.data, { headers });
}
function input<T>(
  schema: {
    safeParse: (v: unknown) => { success: true; data: T } | { success: false };
  },
  value: unknown,
): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AccessError(400, "invalid_request");
  return result.data;
}
export function mobileError(error: unknown, requestId = randomUUID()) {
  const proposed =
    error instanceof AccessError ? error.code : "service_unavailable";
  const parsed = mobileErrorCodeSchema.safeParse(proposed);
  const code = parsed.success
    ? parsed.data
    : error instanceof AccessError && [400, 413, 415].includes(error.status)
      ? "invalid_request"
      : error instanceof AccessError && error.status === 401
        ? "session_expired"
        : error instanceof AccessError && error.status === 404
          ? "not_found"
          : error instanceof AccessError && error.status === 429
            ? "rate_limited"
            : "service_unavailable";
  const status = error instanceof AccessError ? error.status : 503;
  return Response.json(
    {
      contractVersion: MOBILE_CONTRACT_VERSION,
      kind: "error",
      error: { code },
      requestId,
    },
    { status, headers },
  );
}
const scannerConfigurationErrors = new Set([
  "https_origin_not_configured",
  "https_origin_required",
  "shopify_shop_not_configured",
  "shopify_version_requires_validation",
  "shopify_not_configured",
  "admin_installation_unverified",
  "admin_oauth_token_expired",
  "not_configured",
]);

const scannerProviderErrors = new Set([
  "admin_authorization_failed",
  "admin_scope_or_expiry_invalid",
  "shopify_unavailable",
  "shopify_version_mismatch",
  "shopify_query_failed",
  "unsupported_money",
  "invalid_provider_data",
]);

async function productionBarcodeScan(
  code: string,
  format: string | undefined,
  guest = false,
) {
  let diagnostic:
    | Parameters<AdminScanDiagnostic>[0]
    | { step: "configuration" | "storefront_detail"; upstreamStatus?: number } =
    { step: "configuration" };
  try {
    if (process.env.NORTHSIDE_FIXTURES !== "0")
      throw new AccessError(503, "not_configured");
    liveOnly();
    const catalog = storefront(undefined, async (...args) => {
      diagnostic = { step: "storefront_detail" };
      const response = await fetch(...args);
      diagnostic = {
        step: "storefront_detail",
        upstreamStatus: response.status,
      };
      return response;
    });
    const lookup = guest ? lookupApprovedGuestScan : lookupActiveScan;
    return successMvp(
      await lookup(code, format, catalog, undefined, (event) => {
        diagnostic = event;
      }),
    );
  } catch (error) {
    const requestId = randomUUID();
    const reason =
      error instanceof AccessError ? error.code : "unexpected_error";
    const configurationError = scannerConfigurationErrors.has(reason);
    if (!(error instanceof AccessError) || error.status >= 500) {
      console.error(
        JSON.stringify({
          event: "mobile_barcode_scan_failed",
          requestId,
          ...diagnostic,
          reason:
            configurationError || scannerProviderErrors.has(reason)
              ? reason
              : "unexpected_error",
          adminMode:
            process.env.SHOPIFY_ADMIN_AUTH_MODE ===
            "same_org_client_credentials"
              ? "same_org_client_credentials"
              : process.env.SHOPIFY_ADMIN_AUTH_MODE === "installed_oauth"
                ? "installed_oauth"
                : "unrecognized",
          sameOrgConfirmed: process.env.SHOPIFY_SAME_ORG_CONFIRMED === "true",
        }),
      );
    }
    return mobileError(
      configurationError ? new AccessError(503, "not_configured") : error,
      requestId,
    );
  }
}

export async function mobileHandler(request: Request) {
  const url = new URL(request.url),
    path = url.pathname.replace(/^\/api\/mobile\/v1\/?/, "");
  // Production Account uses one branded origin, even when a request reaches the
  // route handler through a hosting alias that is outside the storefront proxy.
  if (
    process.env.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
    isNativeAccountPath(url.pathname) &&
    !productionNativeAccountIngressAllowed(
      request.url,
      request.method,
      request.headers.get("host"),
    )
  )
    return new Response(null, { status: 404, headers });
  const productionGuest = isProductionMobileApiHost(
    request.url,
    request.headers.get("host"),
  );
  try {
    if (path === "auth/start" && request.method === "GET") {
      if (
        url.searchParams.size !== 1 ||
        url.searchParams.getAll("intent").length !== 1
      )
        throw new AccessError(400, "invalid_request");
      const result = await startMobileIntent(
        url.searchParams.get("intent") ?? "",
      );
      return new Response(null, {
        status: 303,
        headers: {
          ...headers,
          Location: result.url,
          "Set-Cookie": attemptCookie(result.cookie, 300),
        },
      });
    }
    if (path === "auth/callback" && request.method === "GET") {
      const token = cookie(request, MOBILE_ATTEMPT_COOKIE);
      if (!validToken(token)) throw new AccessError(401, "invalid_callback");
      try {
        const target = await completeMobileCallback(token, url);
        return new Response(null, {
          status: 303,
          headers: {
            ...headers,
            Location: target,
            "Set-Cookie": attemptCookie("", 0),
          },
        });
      } catch (error) {
        const response = mobileError(error);
        response.headers.set("Set-Cookie", attemptCookie("", 0));
        return response;
      }
    }
    if (request.method === "GET" && path === "events" && !url.search) {
      return Response.json(await readPublicEvents(), {
        headers: { ...headers, "Access-Control-Allow-Origin": "*" },
      });
    }
    // Native transport never borrows a browser session or client-selected identity.
    if (hasSessionCookie(request)) throw new AccessError(401, "unauthorized");
    if (
      path === "me/request-photos" &&
      ["GET", "POST"].includes(request.method)
    ) {
      const keys = [...url.searchParams.keys()],
        allowed =
          request.method === "POST" ? ["request_id", "photo_id"] : ["photo_id"];
      if (
        keys.length !== allowed.length ||
        new Set(keys).size !== keys.length ||
        keys.some((k) => !allowed.includes(k))
      )
        throw new AccessError(400, "invalid_request");
      return await withNativeCustomer(bearer(request), (db, a) =>
        requestPhotoAction(request, db, a),
      );
    }
    if (request.method === "GET" && path === "releases" && !url.search)
      return successMvp(await readReleases());
    if (request.method === "GET" && path === "info" && !url.search)
      return successMvp(await readCustomerInfo(productionGuest));
    if (request.method === "GET" && path === "catalog") {
      const keys = [...url.searchParams.keys()];
      if (new Set(keys).size !== keys.length)
        throw new AccessError(400, "invalid_request");
      const catalogInput = input(
        catalogInputSchema,
        Object.fromEntries(url.searchParams),
      );
      if (nativeShopCheckoutSelected()) {
        const provider = nativeShopTestProvider(request);
        return successMvp(
          await readNativeCatalog(catalogInput, provider.storefront),
        );
      }
      if (nativeScanCartSelected()) {
        nativeScanCartGate();
        return successMvp(await readNativeCatalog(catalogInput));
      }
      return successMvp(await readCatalog(catalogInput));
    }
    const productHandle = path.match(/^catalog\/([a-z0-9-]{1,150})$/);
    if (request.method === "GET" && productHandle) {
      if (
        [...url.searchParams.keys()].some((k) => k !== "after") ||
        url.searchParams.getAll("after").length > 1
      )
        throw new AccessError(400, "invalid_request");
      const query = input(
        catalogInputSchema,
        Object.fromEntries(url.searchParams),
      );
      if (nativeShopCheckoutSelected()) {
        const provider = nativeShopTestProvider(request);
        return successMvp(
          await readNativeProduct(
            productHandle[1],
            query.after,
            provider.storefront,
          ),
        );
      }
      if (nativeScanCartSelected()) {
        nativeScanCartGate();
        return successMvp(
          await readNativeProduct(productHandle[1], query.after),
        );
      }
      return successMvp(await readProduct(productHandle[1], query.after));
    }
    if (request.method === "POST") {
      if (url.search) throw new AccessError(400, "invalid_request");
      const body = await mobileJson(request);
      if (path === "me/account-terms")
        return successMvp(
          await withNativeCustomer(
            bearer(request),
            (db, actor) => acceptAccountTerms(db, actor, body),
            { allowUnaccepted: true },
          ),
        );
      if (path === "me/service-requests") {
        if (!body || typeof body !== "object" || Array.isArray(body))
          throw new AccessError(400, "invalid_request");
        const b = body as Record<string, unknown>;
        return successMvp(
          await withNativeCustomer<unknown>(bearer(request), async (db, a) => {
            if (b.action === "claim") return requestClaim(db, a, b);
            if (
              b.action !== "submit" ||
              !["ios", "android"].includes(String(b.platform))
            )
              throw new AccessError(400, "invalid_request");
            return submitRequest(
              db,
              a,
              b.input,
              b.platform === "ios" ? "native_ios" : "native_android",
            );
          }),
        );
      }
      if (path === "shopping") {
        if (counterQaOrigin("native"))
          return mobileShoppingHandler(request, body, {
            gate: () => counterQaGate(request, "native"),
            service: counterQaCart,
            owner: counterQaOwner,
            canonicalCode: async (code, format) =>
              counterQaUsesShopifyCatalog() ? (await lookupCounterCatalogScan(code, format)).canonicalCode : counterQaCode(code, format).code,
          });
        if (process.env.NORTHSIDE_COUNTER_REHEARSAL === "hosted-qa")
          throw new AccessError(404, "not_found");
        return mobileShoppingHandler(request, body);
      }
      if (path === "shop-cart") return mobileShopCartHandler(request, body);
      if (path === "me/tracking/terms")
        return successMvp(await acceptNativeTerms(bearer(request), body));
      if (path === "scan") {
        const scan = input(scanInputSchema, body);
        if (counterQaOrigin("native")) {
          counterQaGate(request, "native");
          return successMvp(counterQaUsesShopifyCatalog() ? (await lookupCounterCatalogScan(scan.code, scan.format)).result : await counterQaScan(scan.code, scan.format));
        }
        if (
          process.env.NORTHSIDE_COUNTER_REHEARSAL === "hosted-qa" &&
          url.hostname === NORTHSIDE_NATIVE_API_PREVIEW_HOST
        )
          throw new AccessError(503, "not_configured");
        if (productionGuest) {
          if (process.env.NORTHSIDE_MOBILE_ENVIRONMENT !== "production")
            throw new AccessError(503, "not_configured");
          return await productionBarcodeScan(scan.code, scan.format, true);
        }
        if (
          process.env.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
          scan.format !== "qr" &&
          !/^https?:/i.test(scan.code)
        ) {
          return await productionBarcodeScan(scan.code, scan.format);
        }
        if (nativeScanCartSelected()) {
          nativeScanCartGate();
          try {
            return successMvp(await lookupActiveScan(scan.code, scan.format));
          } catch (error) {
            if (
              !(error instanceof AccessError) ||
              error.code !== "unsupported_qr"
            )
              throw error;
          }
        }
        return successMvp(await readScannedProduct(scan.code, scan.format));
      }
      if (path === "me/deletion-request") {
        input(deletionInputSchema, body);
        return successMvp(await customerPrivacy(bearer(request), true));
      }
      if (path === "auth/intents")
        return success(
          await createMobileIntent(input(mobileIntentRequestSchema, body)),
        );
      if (path === "auth/exchange")
        return success(
          await exchangeMobile(input(mobileExchangeRequestSchema, body)),
        );
      if (path === "auth/renew")
        return success(
          await renewMobile(input(mobileRenewRequestSchema, body).renewalToken),
        );
      if (path === "auth/logout")
        return success(
          await logoutMobile(
            input(mobileRenewRequestSchema, body).renewalToken,
          ),
        );
    }
    if (request.method === "GET") {
      const token = bearer(request);
      if (path === "me/account-terms" && !url.search)
        return successMvp(
          await withNativeCustomer(token, readAccountTerms, {
            allowUnaccepted: true,
          }),
        );
      if (path === "me/service-requests" && !url.search)
        return successMvp(
          await withNativeCustomer(token, (db, a) => listRequests(db, a)),
        );
      if (path === "me/service-requests/config" && !url.search)
        return successMvp(
          await withNativeCustomer(token, (db, a) => requestConfig(db, a)),
        );
      const tracking = path.match(
        /^me\/tracking\/(grading|consignment)(?:\/([a-f0-9-]{36})(?:\/photos\/([a-f0-9-]{36}))?)?$/i,
      );
      if (tracking && !url.search) {
        const service = tracking[1] as "grading" | "consignment";
        if (tracking[3])
          return await readNativeTrackingPhoto(
            token,
            service,
            tracking[2],
            tracking[3],
          );
        return successMvp(
          await readNativeTracking(token, service, tracking[2]),
        );
      }
      if (path === "me/wallet") {
        const includeActivity =
          url.searchParams.size === 1 &&
          url.searchParams.get("view") === "activity";
        if (url.search && !includeActivity)
          throw new AccessError(400, "invalid_request");
        return successMvp(await readCustomerWallet(token, includeActivity));
      }
      if (!url.search && path === "me/breaks")
        return successMvp(await readCustomerBreaks(token));
      if (!url.search && path === "me/deletion-request")
        return successMvp(await customerPrivacy(token));
      if (path === "me" && !url.search)
        return success(await readNativeAccount(token, false));
      if (path === "me/orders") {
        if (
          [...url.searchParams.keys()].some((k) => k !== "after") ||
          url.searchParams.getAll("after").length > 1
        )
          throw new AccessError(400, "invalid_request");
        return success(
          await readNativeAccount(
            token,
            true,
            url.searchParams.get("after") ?? undefined,
          ),
        );
      }
      const match = path.match(
        /^me\/(cards|consignments)(?:\/([a-f0-9-]{36}))?$/i,
      );
      if (match && !url.search)
        return success(
          await readNativeServices(
            token,
            match[1] as "cards" | "consignments",
            match[2],
          ),
        );
    }
    throw new AccessError(404, "not_found");
  } catch (error) {
    return mobileError(error);
  }
}
