import "server-only";
import { databaseConfig } from "./server/database-config.mjs";

export const NORTHSIDE_PRODUCTION_API_HOST = "api.northsidecollectibles.com";
export const NORTHSIDE_PRODUCTION_API_ORIGIN =
  "https://" + NORTHSIDE_PRODUCTION_API_HOST;
export const NORTHSIDE_PRODUCTION_NATIVE_RETURN_URI =
  "northside-collectibles://auth/return";
export const NORTHSIDE_PRODUCTION_SHOPIFY_ISSUER =
  "https://shopify.com/authentication/103967392113";

export type AccountEnvironment = Readonly<Record<string, string | undefined>>;

function hasTlsDatabaseRole(
  value: string | undefined,
  role: "northside_auth" | "northside_runtime",
  environment: AccountEnvironment,
) {
  if (!value) return false;
  try {
    const config = databaseConfig(value, {
      ...environment,
      NODE_ENV: "production",
    });
    return (
      typeof config.user === "string" &&
      config.user.split(".")[0] === role &&
      typeof config.password === "string" &&
      config.password.length > 0 &&
      typeof config.ssl === "object" &&
      config.ssl.rejectUnauthorized === true
    );
  } catch {
    return false;
  }
}

export function productionNativeAccountConfigured(
  environment: AccountEnvironment = process.env,
) {
  return (
    environment.NORTHSIDE_MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED === "true" &&
    environment.NORTHSIDE_MOBILE_ENVIRONMENT === "production" &&
    environment.NORTHSIDE_FIXTURES === "0" &&
    [
      NORTHSIDE_PRODUCTION_API_ORIGIN,
      NORTHSIDE_PRODUCTION_API_ORIGIN + "/",
    ].includes(environment.APP_ORIGIN ?? "") &&
    environment.NORTHSIDE_MOBILE_PRODUCTION_RETURN_URI ===
      NORTHSIDE_PRODUCTION_NATIVE_RETURN_URI &&
    environment.SHOPIFY_SHOP === "9i3hnb-jw.myshopify.com" &&
    environment.SHOPIFY_EXPECTED_ISSUER ===
      NORTHSIDE_PRODUCTION_SHOPIFY_ISSUER &&
    !!environment.SHOPIFY_CUSTOMER_CLIENT_ID?.trim() &&
    !!environment.SHOPIFY_CUSTOMER_CLIENT_SECRET?.trim() &&
    Buffer.from(environment.SESSION_ENCRYPTION_KEY || "", "base64").length ===
      32 &&
    hasTlsDatabaseRole(
      environment.AUTH_DATABASE_URL,
      "northside_auth",
      environment,
    ) &&
    hasTlsDatabaseRole(
      environment.DATABASE_URL,
      "northside_runtime",
      environment,
    )
  );
}
