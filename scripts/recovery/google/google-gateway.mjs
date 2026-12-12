import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { validGoogleClientId } from './google-config.mjs';

export const googleNonceCookie = '__Host-ns-google';
export const googleChallengeTtlMs = 5 * 60 * 1000;

function challengeSignature(nonce, expires, secret) {
  return createHmac('sha256', secret).update('northside-google-challenge-v1\0' + nonce + '\0' + expires).digest('hex');
}

export function makeGoogleChallenge(secret, now = Date.now(), random = randomBytes) {
  if (typeof secret !== 'string' || secret.length < 32) throw Error('google_unavailable');
  const nonce = random(32).toString('base64url');
  const expiresAt = now + googleChallengeTtlMs;
  return { nonce, expiresAt, cookieValue: nonce + '.' + expiresAt + '.' + challengeSignature(nonce, expiresAt, secret) };
}

export function readGoogleChallenge(headers, secret, now = Date.now()) {
  if (typeof secret !== 'string' || secret.length < 32) throw Error('google_unavailable');
  const matches = String(headers.cookie || '').split(';').map(x => x.trim()).filter(x => x.startsWith(googleNonceCookie + '='));
  if (matches.length !== 1) throw Error('google_challenge_expired');
  const value = matches[0].slice(googleNonceCookie.length + 1);
  const parts = /^([A-Za-z0-9_-]{43})\.(\d{13})\.([a-f0-9]{64})$/.exec(value);
  if (!parts) throw Error('google_challenge_expired');
  const [, nonce, expires, signature] = parts;
  if (Number(expires) <= now || Number(expires) > now + googleChallengeTtlMs + 5000 ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(challengeSignature(nonce, expires, secret)))) {
    throw Error('google_challenge_expired');
  }
  return nonce;
}

export async function handleGoogleGateway(req, res, fail, signal, {
  sessionOf, cookie, clear, callAccount, env = process.env, now = Date.now, random = randomBytes,
}) {
  const b = req.body;
  if (env.VERCEL_ENV !== 'production') return fail(403, 'feature_disabled');
  if (req.method !== 'POST' || req.headers.origin !== 'https://' + req.headers.host ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return fail(403, 'invalid_origin');
  if (!b || !['google_start', 'google'].includes(b.action)) return fail(400, 'invalid_request');
  const allowed = b.action === 'google_start' ? ['action'] : ['action', 'credential'];
  if (Object.keys(b).some(key => !allowed.includes(key)) || JSON.stringify(b).length > (b.action === 'google' ? 16384 : 4096) ||
      (b.action === 'google' && typeof b.credential !== 'string')) return fail(400, 'invalid_request');
  let token;
  try { token = sessionOf(req); } catch { clear(res); return fail(401, 'session_expired'); }
  if (token) return fail(409, 'sign_out_first');
  const secret = env.NORTHSIDE_PWA_BRIDGE_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) return fail(503, 'google_unavailable');
  if (b.action === 'google_start') {
    const config = await callAccount({ action: 'google_config' }, null, signal);
    if (config.status !== 200 || !validGoogleClientId(config.data?.clientId)) return fail(503, 'google_unavailable');
    const challenge = makeGoogleChallenge(secret, now(), random);
    res.setHeader('Set-Cookie', cookie(googleNonceCookie, challenge.cookieValue, googleChallengeTtlMs / 1000));
    return res.json({ state: 'google_ready', clientId: config.data.clientId, nonce: challenge.nonce, expiresAt: new Date(challenge.expiresAt).toISOString() });
  }
  // The browser never supplies an expected nonce in JSON. Only the signed HttpOnly cookie can bind a login.
  const clearChallenge = cookie(googleNonceCookie, '', 0);
  res.setHeader('Set-Cookie', clearChallenge);
  let nonce;
  try { nonce = readGoogleChallenge(req.headers, secret, now()); }
  catch (error) { return fail(error.message === 'google_unavailable' ? 503 : 401, error.message); }
  const { status, data } = await callAccount({ action: 'google', credential: b.credential, nonce }, null, signal);
  if (status !== 200) {
    if (status === 429 && Number.isInteger(data?.retryAfterSeconds) && data.retryAfterSeconds >= 1 && data.retryAfterSeconds <= 600) {
      res.setHeader('Retry-After', String(data.retryAfterSeconds));
      return res.status(429).json({ contractVersion: 'northside.mobile.v1', kind: 'error', error: { code: 'rate_limited', retryAfterSeconds: data.retryAfterSeconds } });
    }
    const codes = new Set(['google_identity_invalid', 'google_email_verification_required', 'google_unavailable', 'sign_out_first']);
    const code = data?.error === 'staff_review_required' ? 'account_unavailable' : codes.has(data?.error) ? data.error : status === 429 ? 'rate_limited' : 'google_unavailable';
    return fail([400, 401, 403, 409, 429].includes(status) ? status : 503, code);
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(data?.session || '')) return fail(503, 'google_unavailable');
  res.setHeader('Set-Cookie', [clearChallenge, cookie('__Host-ns-pwa', data.session, 28800)]);
  return res.json({ state: 'verified' });
}
