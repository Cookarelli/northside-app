export function fixturesAllowed(env) {
  return env.NODE_ENV !== "production" && env.NORTHSIDE_FIXTURES === "1";
}
export function counterQaLocalEnabled(env) {
  if (
    env.NORTHSIDE_COUNTER_REHEARSAL !== "1" ||
    !["development", "test"].includes(env.NODE_ENV) ||
    env.VERCEL ||
    env.NORTHSIDE_MOBILE_ENVIRONMENT !== "staging" ||
    env.NORTHSIDE_FIXTURES !== "0" ||
    env.NORTHSIDE_DATA_DATABASE_URL ||
    env.DATA_MODE === "postgres" ||
    env.SHOPIFY_CUSTOMER_CLIENT_ID ||
    env.SHOPIFY_CUSTOMER_CLIENT_SECRET
  )
    return false;
  try {
    const origin = new URL(env.APP_ORIGIN);
    return (
      origin.protocol === "https:" &&
      /^[a-z0-9-]+\.test$/.test(origin.hostname) &&
      origin.origin === env.APP_ORIGIN &&
      [env.DATABASE_URL, env.AUTH_DATABASE_URL].every((value) => {
        const db = new URL(value);
        return ["127.0.0.1", "localhost", "[::1]"].includes(db.hostname);
      })
    );
  } catch {
    return false;
  }
}
export const publicFlags = Object.freeze({
  purchases: false,
  loyaltyEarning: false,
  loyaltyRedemption: false,
  barcodeScanning: false,
  aisleNavigation: false,
  pickup: false,
});
