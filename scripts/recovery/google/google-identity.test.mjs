import test from 'node:test';
import assert from 'node:assert/strict';
import { googleClientId, googleVerificationOptions, validatedGoogleClaims, verifyGoogleIdentity } from './google-identity.mjs';
import { googleSignInConfigured } from './google-config.mjs';

const clientId = '123456789-test.apps.googleusercontent.com';
const env = { NORTHSIDE_GOOGLE_SIGN_IN: '1', NORTHSIDE_GOOGLE_CLIENT_ID: clientId };
const nonce = 'A'.repeat(43), credential = 'A'.repeat(40) + '.' + 'B'.repeat(40) + '.' + 'C'.repeat(40);
const now = 1800000000000;
const claims = extra => ({ iss: 'https://accounts.google.com', aud: clientId, sub: '123456789012345678901',
  email: 'STEVE@gmail.com', email_verified: true, iat: now / 1000 - 10, exp: now / 1000 + 3600, nonce, ...extra });

test('only explicit enabled Google client configuration is accepted', () => {
  assert.equal(googleClientId(env), clientId);
  assert.equal(googleSignInConfigured(env), true);
  assert.equal(googleSignInConfigured({}), false);
  assert.equal(googleSignInConfigured({ ...env, NORTHSIDE_GOOGLE_SIGN_IN: '0' }), false);
  assert.equal(googleSignInConfigured({ ...env, NORTHSIDE_GOOGLE_CLIENT_ID: 'invalid' }), false);
  for (const value of [undefined, '0', 'true', 'yes']) assert.throws(() => googleClientId({ ...env, NORTHSIDE_GOOGLE_SIGN_IN: value }));
  for (const value of [undefined, '', 'https://evil.example', clientId + '/extra']) assert.throws(() => googleClientId({ ...env, NORTHSIDE_GOOGLE_CLIENT_ID: value }));
});

test('verification pins Google issuers, audience and RS256, and requires nonce and expiry', () => {
  const options = googleVerificationOptions(clientId);
  assert.deepEqual(options.issuer, ['https://accounts.google.com', 'accounts.google.com']);
  assert.deepEqual(options.algorithms, ['RS256']);
  assert.equal(options.audience, clientId);
  for (const key of ['iss', 'aud', 'sub', 'exp', 'iat', 'email', 'email_verified', 'nonce']) assert(options.requiredClaims.includes(key));
  assert.equal(options.maxTokenAge, '10m');
});

test('Google subject is preserved while email is normalized without stripping dots or plus aliases', () => {
  const identity = validatedGoogleClaims(claims({ email: 'S.TEVE+app@gmail.com' }), clientId, nonce, now);
  assert.equal(identity.subject, '123456789012345678901');
  assert.equal(identity.email, 's.teve+app@gmail.com');
  assert.equal(identity.provider, 'google');
  assert.equal(identity.issuer, 'https://accounts.google.com');
  assert.equal(identity.emailAuthoritative, true);
});

test('Gmail and verified Workspace are authoritative; third-party Google email needs another proof before binding', () => {
  assert.equal(validatedGoogleClaims(claims({ email: 'steve@northsidecollectibles.com', hd: 'northsidecollectibles.com' }), clientId, nonce, now).emailAuthoritative, true);
  assert.equal(validatedGoogleClaims(claims({ email: 'steve@example.com' }), clientId, nonce, now).emailAuthoritative, false);
  assert.equal(validatedGoogleClaims(claims({ email: 'steve@example.com', hd: '' }), clientId, nonce, now).emailAuthoritative, false);
});

test('reject wrong issuer, audience, authorized party, unverified email, nonce, and subject', () => {
  const changes = [{ iss: 'https://evil.example' }, { aud: 'another-client' }, { aud: [clientId, 'another-client'] },
    { azp: 'another-client' }, { email_verified: false }, { email_verified: 'true' }, { nonce: 'B'.repeat(43) },
    { nonce: undefined }, { sub: '' }, { sub: 'bad subject' }, { sub: 'x'.repeat(256) }, { email: 'bad' }];
  for (const change of changes) assert.throws(() => validatedGoogleClaims(claims(change), clientId, nonce, now), /google_identity_invalid/);
});

test('reject expired, future-issued, stale, nonintegral and inverted timestamps', () => {
  for (const change of [{ exp: now / 1000 - 6 }, { iat: now / 1000 + 6 }, { iat: now / 1000 - 606 },
    { iat: 1.5 }, { exp: '9999999999' }, { exp: now / 1000 - 20 }]) {
    assert.throws(() => validatedGoogleClaims(claims(change), clientId, nonce, now));
  }
});

test('untrusted credentials cannot bypass cryptographic verifier or alter its policy', async () => {
  let calls = 0;
  const identity = await verifyGoogleIdentity(credential, nonce, { env, now, verifyToken: async (token, options) => {
    calls++; assert.equal(token, credential); assert.deepEqual(options, googleVerificationOptions(clientId)); return { payload: claims() };
  } });
  assert.equal(calls, 1); assert.equal(identity.subject, claims().sub);
  await assert.rejects(verifyGoogleIdentity(credential, nonce, { env, now, verifyToken: async () => { throw new Error('invalid signature'); } }), /google_identity_invalid/);
  await assert.rejects(verifyGoogleIdentity(credential, nonce, { env, now, verifyToken: async () => ({ payload: claims({ aud: 'wrong' }) }) }), /google_identity_invalid/);
});

test('malformed input fails before network lookup and key service failure is unavailable, never authenticated', async () => {
  for (const value of ['', 'not-a-jwt', null, 'A'.repeat(20000)]) {
    await assert.rejects(verifyGoogleIdentity(value, nonce, { env, now, verifyToken: async () => { throw new Error('should not execute'); } }), /google_identity_invalid/);
  }
  await assert.rejects(verifyGoogleIdentity(credential, nonce, { env, now, verifyToken: async () => { const e = new Error(); e.code = 'ERR_JWKS_TIMEOUT'; throw e; } }), /google_unavailable/);
});
