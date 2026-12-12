// Uses the same jose jwtVerify implementation as production, with generated local
// RSA test keys replacing Google's remote JWKS. No real account or credential.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify, SignJWT } from 'jose';
import { verifyGoogleIdentity } from './google-identity.mjs';

const clientId = '123456789-test.apps.googleusercontent.com';
const env = { NORTHSIDE_GOOGLE_SIGN_IN: '1', NORTHSIDE_GOOGLE_CLIENT_ID: clientId };
const nonce = 'A'.repeat(43);
const now = 1800000000000;
const { privateKey, publicKey } = await generateKeyPair('RS256');
const { privateKey: wrongPrivateKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'local-synthetic-test-key', alg: 'RS256', use: 'sig' };
const keys = createLocalJWKSet({ keys: [jwk] });
const verifyToken = (credential, options) => jwtVerify(credential, keys, { ...options, currentDate: new Date(now) });
const sign = async (changes = {}, key = privateKey) => new SignJWT({
  iss: 'https://accounts.google.com', aud: clientId, sub: '123456789012345678901',
  email: 'fixture@gmail.com', email_verified: true, nonce,
  iat: now / 1000 - 10, exp: now / 1000 + 3600, ...changes,
}).setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).sign(key);

test('actual RS256 signature validates through the production identity policy', async () => {
  const credential = await sign();
  const identity = await verifyGoogleIdentity(credential, nonce, { env, now, verifyToken });
  assert.equal(identity.subject, '123456789012345678901');
  assert.equal(identity.emailAuthoritative, true);
});

test('wrong RSA private key and a modified signature are rejected', async () => {
  await assert.rejects(verifyGoogleIdentity(await sign({}, wrongPrivateKey), nonce,
    { env, now, verifyToken }), /google_identity_invalid/);
  const parts = (await sign()).split('.');
  const bytes = Buffer.from(parts[2], 'base64url');
  bytes[0] ^= 1;
  parts[2] = bytes.toString('base64url');
  await assert.rejects(verifyGoogleIdentity(parts.join('.'), nonce,
    { env, now, verifyToken }), /google_identity_invalid/);
});

test('a valid RSA signature cannot override issuer, audience, expiration or nonce', async () => {
  for (const changes of [
    { iss: 'https://untrusted.example' }, { aud: 'another-client' },
    { exp: now / 1000 - 30 }, { nonce: 'B'.repeat(43) },
  ]) {
    await assert.rejects(verifyGoogleIdentity(await sign(changes), nonce,
      { env, now, verifyToken }), /google_identity_invalid/);
  }
});
