import test from 'node:test';
import assert from 'node:assert/strict';
import { handleGoogleGateway, makeGoogleChallenge, readGoogleChallenge, googleNonceCookie } from './google-gateway.mjs';

const now = 1800000000000, secret = 's'.repeat(43), clientId = '123456789-test.apps.googleusercontent.com';
const cookie = (name, value, age) => name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;
const env = { VERCEL_ENV: 'production', NORTHSIDE_PWA_BRIDGE_SECRET: secret };
function harness(body, options = {}) {
  const calls = [], headers = {};
  const req = { method: 'POST', headers: { host: 'northside-guest-pwa-preview.vercel.app', origin: 'https://northside-guest-pwa-preview.vercel.app', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...options.headers }, body };
  const res = { code: 200, body: null, setHeader(k,v) { headers[k] = v; }, status(code) { this.code=code; return this; }, json(value) { this.body=value; return this; } };
  const fail = (status, code) => res.status(status).json({ error: { code } });
  const dependencies = { env, now: () => now, random: () => Buffer.alloc(32, 2), cookie,
    sessionOf: () => options.token ?? null,
    clear: () => { headers['Set-Cookie'] = 'session-cleared'; },
    callAccount: async (b, session, signal) => { calls.push({body:b, session, signal}); return options.response ?? {status:200,data:{clientId}}; } };
  return { req, res, headers, calls, dependencies, run: () => handleGoogleGateway(req,res,fail,undefined,dependencies) };
}

test('Google start obtains client ID through backend and sets a signed HttpOnly five-minute nonce', async () => {
  const h=harness({action:'google_start'}); await h.run();
  assert.equal(h.res.code,200); assert.equal(h.res.body.state,'google_ready');
  assert.equal(h.res.body.clientId,clientId); assert.equal(h.res.body.expiresAt,new Date(now+300000).toISOString());
  assert.deepEqual(h.calls[0].body,{action:'google_config'});
  for(const attribute of ['HttpOnly','Secure','SameSite=Strict','Path=/','Max-Age=300']) assert(h.headers['Set-Cookie'].includes(attribute));
  assert.equal(readGoogleChallenge({cookie:h.headers['Set-Cookie']},secret,now),h.res.body.nonce);
  assert(!JSON.stringify(h.res.body).includes(secret));
});

test('Google nonce rejects duplicates, forgery, expiry, and absent cookies', () => {
  const challenge=makeGoogleChallenge(secret,now,()=>Buffer.alloc(32,1));
  const value=googleNonceCookie+'='+challenge.cookieValue;
  assert.equal(readGoogleChallenge({cookie:value},secret,now),challenge.nonce);
  for(const bad of ['',value+'; '+value,value.replace(/.$/,'Z')]) assert.throws(()=>readGoogleChallenge({cookie:bad},secret,now));
  assert.throws(()=>readGoogleChallenge({cookie:value},secret,now+300000));
  assert.throws(()=>readGoogleChallenge({cookie:value},'x'.repeat(43),now));
  assert.throws(()=>readGoogleChallenge({cookie:value},secret,now-6000));
});

test('existing account session prevents both Google start and completion', async () => {
  for(const body of [{action:'google_start'},{action:'google',credential:'token'}]) {
    const h=harness(body,{token:'A'.repeat(43)}); await h.run();
    assert.equal(h.res.code,409); assert.equal(h.res.body.error.code,'sign_out_first'); assert.equal(h.calls.length,0);
  }
});

test('wrong origin, cross-site requests and unexpected fields fail before backend calls', async () => {
  for(const options of [{headers:{origin:'https://evil.example'}},{headers:{'sec-fetch-site':'cross-site'}},{headers:{'content-type':'text/plain'}}]) {
    const h=harness({action:'google_start'},options); await h.run(); assert.equal(h.res.code,403); assert.equal(h.calls.length,0);
  }
  for(const body of [{action:'google_start',email:'wrong@example.com'},{action:'google',credential:'token',nonce:'A'.repeat(43)},{action:'google',credential:'x'.repeat(17000)}]) {
    const h=harness(body); await h.run(); assert.equal(h.res.code,400); assert.equal(h.calls.length,0);
  }
});

test('Google finish sends only token and trusted cookie nonce, then uses existing eight-hour session cookie', async () => {
  const challenge=makeGoogleChallenge(secret,now,()=>Buffer.alloc(32,3));
  const session='R'.repeat(43);
  const h=harness({action:'google',credential:'signed-token'},{headers:{cookie:googleNonceCookie+'='+challenge.cookieValue},response:{status:200,data:{session}}});
  await h.run(); assert.equal(h.res.code,200); assert.deepEqual(h.res.body,{state:'verified'});
  assert.deepEqual(h.calls[0].body,{action:'google',credential:'signed-token',nonce:challenge.nonce});
  assert.equal(h.calls[0].session,null);
  assert(h.headers['Set-Cookie'].some(x=>x.startsWith('__Host-ns-pwa='+session)&&x.includes('Max-Age=28800')&&x.includes('HttpOnly')));
  assert(h.headers['Set-Cookie'].some(x=>x.startsWith(googleNonceCookie+'=;')&&x.includes('Max-Age=0')));
  assert(!JSON.stringify(h.res.body).includes(session));
});

test('Google failures remain distinct from email invalid_code and consume the browser challenge', async () => {
  const challenge=makeGoogleChallenge(secret,now,()=>Buffer.alloc(32,4));
  for(const [status,error,expected] of [[401,'google_identity_invalid','google_identity_invalid'],[403,'google_email_verification_required','google_email_verification_required'],[403,'staff_review_required','account_unavailable'],[503,'google_unavailable','google_unavailable']]) {
    const h=harness({action:'google',credential:'signed-token'},{headers:{cookie:googleNonceCookie+'='+challenge.cookieValue},response:{status,data:{error}}});
    await h.run(); assert.equal(h.res.code,status); assert.equal(h.res.body.error.code,expected); assert(h.headers['Set-Cookie'].includes('Max-Age=0'));
  }
});

test('missing challenge fails closed and no session is issued for malformed backend response', async () => {
  const h=harness({action:'google',credential:'signed-token'}); await h.run();
  assert.equal(h.res.code,401); assert.equal(h.res.body.error.code,'google_challenge_expired'); assert.equal(h.calls.length,0);
  const challenge=makeGoogleChallenge(secret,now,()=>Buffer.alloc(32,5));
  const malformed=harness({action:'google',credential:'signed-token'},{headers:{cookie:googleNonceCookie+'='+challenge.cookieValue},response:{status:200,data:{session:'short'}}});
  await malformed.run(); assert.equal(malformed.res.code,503); assert(!malformed.headers['Set-Cookie'].includes('__Host-ns-pwa='));
});

test('rate limiting retains bounded retry timing', async () => {
  const challenge=makeGoogleChallenge(secret,now,()=>Buffer.alloc(32,6));
  const h=harness({action:'google',credential:'signed-token'},{headers:{cookie:googleNonceCookie+'='+challenge.cookieValue},response:{status:429,data:{error:'rate_limited',retryAfterSeconds:60}}});
  await h.run(); assert.equal(h.res.code,429); assert.equal(h.headers['Retry-After'],'60'); assert.equal(h.res.body.error.retryAfterSeconds,60);
});
