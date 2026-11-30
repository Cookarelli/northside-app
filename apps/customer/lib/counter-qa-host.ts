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
  if (
    env.NORTHSIDE_COUNTER_REHEARSAL !== "hosted-qa" ||
    env.VERCEL !== "1" ||
    env.VERCEL_ENV !== "preview" ||
    env.NORTHSIDE_FIXTURES !== "0" ||
    env.DATA_MODE !== "postgres" ||
    env.NORTHSIDE_DATA_SCOPE !== "customer" ||
    !nativeCustomerServicesApproved(env, now) ||
    !qaDatabase(env.NORTHSIDE_DATA_DATABASE_URL, "northside_customer_server") ||
    !qaDatabase(env.DATABASE_URL, "northside_runtime") ||
    !qaDatabase(env.AUTH_DATABASE_URL, "northside_auth")
  )
    return null;

  if (surface === "staff")
    return env.APP_ORIGIN === staffOrigin ? staffOrigin : null;
  return env.NORTHSIDE_MOBILE_AUTH_ORIGIN === nativeOrigin &&
    (env.APP_ORIGIN === staffOrigin || env.APP_ORIGIN === nativeOrigin)
    ? nativeOrigin
    : null;
}
