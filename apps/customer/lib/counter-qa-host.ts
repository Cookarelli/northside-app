import {
  NORTHSIDE_NATIVE_API_PREVIEW_HOST,
  nativeCustomerServicesApproved,
} from "./native-api-ingress";
import { counterQaLocalEnabled } from "./policy.mjs";

type Environment = Record<string, string | undefined>;
type Surface = "native" | "staff";

const nativeOrigin = `https://${NORTHSIDE_NATIVE_API_PREVIEW_HOST}`;
const staffOrigin =
  "https://northside-customer-pilot-git-in-a7ee5f-steves-projects-e37a4ef4.vercel.app";
const qaProject = "nrsuosydvjqovrevmych";

function qaDatabase(value: string | undefined, role: string) {
  if (!value) return false;
  try {
    const { protocol, hostname, username, password, pathname } = new URL(value);
    if (
      !["postgres:", "postgresql:"].includes(protocol) ||
      !password ||
      pathname !== "/postgres"
    )
      return false;
    return (
      (hostname === `db.${qaProject}.supabase.co` && username === role) ||
      (/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(hostname) &&
        username === `${role}.${qaProject}`)
    );
  } catch {
    return false;
  }
}

export function counterQaOrigin(
  surface: Surface,
  env: Environment = process.env,
  now = Date.now(),
) {
  if (counterQaLocalEnabled(env)) return env.APP_ORIGIN!;
  if (env.NORTHSIDE_COUNTER_REHEARSAL !== "hosted-qa") return null;
  const configured = {
    preview: env.VERCEL === "1" && env.VERCEL_ENV === "preview",
    fixturesOff: env.NORTHSIDE_FIXTURES === "0",
    customerStore:
      env.DATA_MODE === "postgres" && env.NORTHSIDE_DATA_SCOPE === "customer",
    approvedWindow: nativeCustomerServicesApproved(env, now),
    qaStore: qaDatabase(
      env.NORTHSIDE_DATA_DATABASE_URL,
      "northside_customer_server",
    ),
    qaRuntime: qaDatabase(env.DATABASE_URL, "northside_runtime"),
    qaAuth: qaDatabase(env.AUTH_DATABASE_URL, "northside_auth"),
    staffOrigin: env.APP_ORIGIN === staffOrigin,
    nativeOrigin: env.NORTHSIDE_MOBILE_AUTH_ORIGIN === nativeOrigin,
  };
  if (env.NORTHSIDE_COUNTER_QA_DIAGNOSTICS === "1")
    console.info(
      "[northside-counter-qa-gate]",
      JSON.stringify({ surface, ...configured }),
    );
  if (
    !configured.preview ||
    !configured.fixturesOff ||
    !configured.customerStore ||
    !configured.approvedWindow ||
    !configured.qaStore ||
    !configured.qaRuntime ||
    !configured.qaAuth
  )
    return null;

  if (surface === "staff") return configured.staffOrigin ? staffOrigin : null;
  return configured.nativeOrigin &&
    (configured.staffOrigin || env.APP_ORIGIN === nativeOrigin)
    ? nativeOrigin
    : null;
}

/** A register rehearsal always uses real variants, including during register setup. */
export function counterQaUsesShopifyCatalog(env: Environment = process.env) {
  return Boolean(env.NORTHSIDE_POS_BASKET_QA) || env.NORTHSIDE_COUNTER_CATALOG === "shopify";
}
