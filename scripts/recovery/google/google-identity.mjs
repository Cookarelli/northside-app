// Server-only Google Identity Services ID-token verification.
// This module does not create users, link customers, issue sessions, or grant staff access.
import { timingSafeEqual } from 'node:crypto';
import { validGoogleClientId } from './google-config.mjs';

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const NONCE = /^[A-Za-z0-9_-]{43}$/;
let verificationRuntime;

export class GoogleIdentityError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

export function googleClientId(env = process.env) {
  if (env.NORTHSIDE_GOOGLE_SIGN_IN !== '1') throw new GoogleIdentityError(503, 'google_unavailable');
  const clientId = env.NORTHSIDE_GOOGLE_CLIENT_ID;
  if (!validGoogleClientId(clientId)) {
    throw new GoogleIdentityError(503, 'google_unavailable');
  }
  return clientId;
}

export function googleVerificationOptions(clientId) {
  return {
    issuer: GOOGLE_ISSUERS,
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['iss', 'aud', 'sub', 'exp', 'iat', 'email', 'email_verified', 'nonce'],
    maxTokenAge: '10m',
    clockTolerance: 5,
  };
}

async function verifyWithGoogleKeys(credential, options) {
  if (!verificationRuntime) {
    verificationRuntime = import('jose').then(({ createRemoteJWKSet, jwtVerify }) => ({
      jwtVerify,
      keys: createRemoteJWKSet(new URL(GOOGLE_JWKS), { timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000 }),
    })).catch(error => { verificationRuntime = undefined; throw error; });
  }
  const { jwtVerify, keys } = await verificationRuntime;
  return jwtVerify(credential, keys, options);
}

function invalid() { throw new GoogleIdentityError(401, 'google_identity_invalid'); }

export function validatedGoogleClaims(payload, clientId, expectedNonce, now = Date.now()) {
  if (!payload || !GOOGLE_ISSUERS.includes(payload.iss) || payload.aud !== clientId ||
      (payload.azp !== undefined && payload.azp !== clientId) ||
      typeof payload.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(payload.sub) ||
      payload.email_verified !== true || typeof payload.email !== 'string' ||
      payload.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) ||
      !Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
      payload.exp <= payload.iat || payload.exp * 1000 < now - 5000 ||
      payload.iat * 1000 > now + 5000 || payload.iat * 1000 < now - 605000 ||
      typeof expectedNonce !== 'string' || !NONCE.test(expectedNonce) ||
      typeof payload.nonce !== 'string' || !NONCE.test(payload.nonce) ||
      !timingSafeEqual(Buffer.from(payload.nonce), Buffer.from(expectedNonce))) invalid();
  const email = payload.email.toLowerCase();
  const domain = email.slice(email.lastIndexOf('@') + 1);
  const workspaceDomain = typeof payload.hd === 'string' && /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/i.test(payload.hd)
    ? payload.hd.toLowerCase() : null;
  return Object.freeze({
    provider: 'google',
    issuer: 'https://accounts.google.com',
    subject: payload.sub,
    email,
    emailAuthoritative: domain === 'gmail.com' || workspaceDomain !== null,
    // Preserve the Google subject exactly. Do not derive identity from email/name.
  });
}

export async function verifyGoogleIdentity(credential, expectedNonce, {
  env = process.env, now = Date.now(), verifyToken = verifyWithGoogleKeys,
} = {}) {
  const clientId = googleClientId(env);
  if (typeof credential !== 'string' || credential.length < 100 || credential.length > 16384 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(credential) ||
      typeof expectedNonce !== 'string' || !NONCE.test(expectedNonce)) invalid();
  let verified;
  try {
    verified = await verifyToken(credential, googleVerificationOptions(clientId));
  } catch (error) {
    if (['ERR_JWKS_TIMEOUT', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT'].includes(error?.code) || error instanceof TypeError) {
      throw new GoogleIdentityError(503, 'google_unavailable');
    }
    invalid();
  }
  return validatedGoogleClaims(verified?.payload, clientId, expectedNonce, now);
}
