import { serviceTermsPdfs } from "../../../packages/customer-contracts/src/service-terms-documents";
import {
  NORTHSIDE_PRODUCTION_API_HOST,
  NORTHSIDE_PRODUCTION_API_ORIGIN,
  productionNativeAccountConfigured,
  type AccountEnvironment,
} from "./native-account-production";

/** Restrictive host routing for a separately approved native API preview alias.
 * This is not authentication; route/service ownership checks still run normally.
 */
export const NORTHSIDE_NATIVE_API_PREVIEW_HOST =
  "northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app";

const mobilePath = "/api/mobile/v1/";
type Environment = AccountEnvironment;

export function isNativeAccountPath(pathname: string) {
  return /^\/api\/mobile\/v1\/(?:auth|me)(?:\/|$)/.test(pathname);
}

export function productionNativeAccountIngressAllowed(
  url: string,
  method: string,
  requestHost?: string | null,
  environment: Environment = process.env,
) {
  const target = new URL(url);
  if (
    target.origin !== NORTHSIDE_PRODUCTION_API_ORIGIN ||
    (requestHost != null &&
      requestHost.toLowerCase() !== NORTHSIDE_PRODUCTION_API_HOST) ||
    !productionNativeAccountConfigured(environment)
  )
    return false;

  if (
    /^\/terms\/general\/[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.pdf$/i.test(
      target.pathname,
    )
  )
    return !target.search && (method === "GET" || method === "HEAD");
  if (!isNativeAccountPath(target.pathname)) return false;

  const route = target.pathname.slice(mobilePath.length);
  if (method === "GET") {
    if (["auth/start", "auth/callback", "me/orders"].includes(route))
      return true;
    return (
      !target.search &&
      ["me", "me/account-terms", "me/deletion-request"].includes(route)
    );
  }
  return (
    method === "POST" &&
    !target.search &&
    [
      "auth/intents",
      "auth/exchange",
      "auth/renew",
      "auth/logout",
      "me/account-terms",
      "me/deletion-request",
    ].includes(route)
  );
}

function immutableProductionApiHost(environment: Environment) {
  const host = environment.VERCEL_URL;
  return environment.VERCEL_ENV === "production" &&
    environment.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
    host &&
    /^northside-customer-[a-z0-9]+-northside-collectibles\.vercel\.app$/.test(
      host,
    )
    ? host
    : null;
}

export function isProductionMobileApiHost(
  url: string,
  requestHost?: string | null,
  environment: Environment = process.env,
) {
  const host = requestHost?.toLowerCase().replace(/:\d+$/, "");
  const hostname = new URL(url).hostname;
  const immutableHost = immutableProductionApiHost(environment);
  return [hostname, host].some(
    (candidate) =>
      candidate === NORTHSIDE_PRODUCTION_API_HOST ||
      candidate === immutableHost,
  );
}

export function productionIngressAllowed(
  url: string,
  method: string,
  requestHost?: string | null,
  environment: Environment = process.env,
) {
  const { pathname, search } = new URL(url);
  const productionApi = isProductionMobileApiHost(
    url,
    requestHost,
    environment,
  );
  if (
    (productionApi ||
      environment.NORTHSIDE_MOBILE_ENVIRONMENT === "production") &&
    (isNativeAccountPath(pathname) || pathname.startsWith("/terms/general/"))
  )
    return productionNativeAccountIngressAllowed(
      url,
      method,
      requestHost,
      environment,
    );
  if (!productionApi) return true;

  if (pathname === "/api/shopify/service-email")
    return !search && ["GET", "OPTIONS", "POST"].includes(method);

  if (
    [serviceTermsPdfs.grading.path, serviceTermsPdfs.consignment.path].some(
      (pdf) => pathname === pdf,
    )
  )
    return !search && ["GET", "HEAD"].includes(method);

  if (!pathname.startsWith(mobilePath)) return false;
  const mobileRoute = pathname.slice(mobilePath.length);
  if (mobileRoute === "scan") return method === "POST" && !search;
  if (method !== "GET") return false;
  if (["info", "events", "releases"].includes(mobileRoute)) return !search;
  return (
    mobileRoute === "catalog" || /^catalog\/[a-z0-9-]{1,150}$/.test(mobileRoute)
  );
}

/** A temporary internal QA grant expires without relying on another deployment. */
export function nativeCustomerServicesApproved(
  environment: Record<string, string | undefined>,
  now = Date.now(),
) {
  if (
    environment.NORTHSIDE_MOBILE_ENVIRONMENT !== "staging" ||
    environment.NORTHSIDE_NATIVE_API_HOST !==
      NORTHSIDE_NATIVE_API_PREVIEW_HOST ||
    environment.NORTHSIDE_MOBILE_CUSTOMER_SERVICES_APPROVED !== "true" ||
    !Number.isFinite(now)
  )
    return false;
  const start = environment.NORTHSIDE_MOBILE_QA_APPROVED_AT;
  const end = environment.NORTHSIDE_MOBILE_QA_EXPIRES_AT;
  if (!start || !end) return false;
  const approvedAt = Date.parse(start),
    expiresAt = Date.parse(end);
  if (
    !Number.isFinite(approvedAt) ||
    !Number.isFinite(expiresAt) ||
    new Date(approvedAt).toISOString() !== start ||
    new Date(expiresAt).toISOString() !== end ||
    expiresAt <= approvedAt ||
    expiresAt - approvedAt > 24 * 60 * 60 * 1000
  )
    return false;
  return now >= approvedAt && now < expiresAt;
}

export function nativeIngressAllowed(
  url: string,
  method: string,
  apiHost?: string,
  requestHost?: string | null,
  customerServices = false,
) {
  const target = new URL(url);
  // Host routes the Vercel request. Do not trust client-supplied forwarded-host headers.
  const hostname = requestHost
    ? requestHost.toLowerCase().replace(/:\d+$/, "")
    : target.hostname;
  // This reserved preview alias stays closed even if a future deployment omits its env setting.
  if (hostname !== NORTHSIDE_NATIVE_API_PREVIEW_HOST) return true;
  if (apiHost !== NORTHSIDE_NATIVE_API_PREVIEW_HOST) return false;
  const path = target.pathname;
  if (
    ["GET", "HEAD"].includes(method) &&
    !target.search &&
    ([serviceTermsPdfs.grading.path, serviceTermsPdfs.consignment.path].some(
      (pdf) => path === pdf,
    ) ||
      /^\/terms\/general\/[0-9a-f-]{36}\.pdf$/.test(path))
  )
    return true;
  if (
    method === "POST" &&
    !target.search &&
    ["/api/mobile/v1/scan", "/api/mobile/v1/shopping"].includes(path)
  )
    return true;
  if (
    method === "GET" &&
    ((path === "/api/mobile/v1/events" && !target.search) ||
      path === "/api/mobile/v1/catalog" ||
      /^\/api\/mobile\/v1\/catalog\/[a-z0-9-]{1,150}$/.test(path))
  )
    return true;
  // Existing authenticated native endpoints are exposed only by an explicit
  // staging opt-in. Their own bearer/PKCE/parent-session/RLS checks still apply.
  if (!customerServices) return false;
  if (path === "/api/pos/basket" && !target.search)
    return method === "OPTIONS" || method === "POST";
  const base = "/api/mobile/v1/";
  if (
    method === "POST" &&
    !target.search &&
    [
      "auth/intents",
      "auth/exchange",
      "auth/renew",
      "auth/logout",
      "me/service-requests",
      "me/tracking/terms",
      "me/account-terms",
      "me/deletion-request",
    ].some((p) => path === base + p)
  )
    return true;
  if (
    method === "GET" &&
    [
      "auth/start",
      "auth/callback",
      "info",
      "releases",
      "me",
      "me/orders",
      "me/account-terms",
      "me/wallet",
      "me/breaks",
      "me/deletion-request",
      "me/service-requests",
      "me/service-requests/config",
    ].some((p) => path === base + p)
  )
    return true;
  if (["GET", "POST"].includes(method) && path === base + "me/request-photos")
    return true;
  return (
    method === "GET" &&
    (/^\/api\/mobile\/v1\/me\/(cards|consignments)(?:\/[a-f0-9-]{36})?$/i.test(
      path,
    ) ||
      /^\/api\/mobile\/v1\/me\/tracking\/(grading|consignment)(?:\/[a-f0-9-]{36}(?:\/photos\/[a-f0-9-]{36})?)?$/i.test(
        path,
      ))
  );
}
