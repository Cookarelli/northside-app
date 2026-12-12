export function validGoogleClientId(value) {
  return typeof value === 'string' && /^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);
}

// Safe health/configuration signal: never expose credentials or the client ID.
export function googleSignInConfigured(env = process.env) {
  return env.NORTHSIDE_GOOGLE_SIGN_IN === '1' && validGoogleClientId(env.NORTHSIDE_GOOGLE_CLIENT_ID);
}
