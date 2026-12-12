import { registerOrMatch } from './google-registration.mjs';
import { createHmac, randomUUID } from 'node:crypto';
import { GoogleIdentityError, googleClientId, verifyGoogleIdentity } from './google-identity.mjs';

const PROVIDER = 'google';
const ISSUER = 'https://accounts.google.com';
const PROOF = 'google_oidc+shopify_verified_email';
const GID = /^gid:\/\/shopify\/Customer\/[1-9]\d*$/;

// provider_subject stores the exact Google sub. subject remains the existing
// internal UUID used by pwa_sessions and ns.context; no existing identity changes.
export async function findGoogleAlias(db, identity, { TENANT, SHOP, AccessError }) {
  const result = await db.query(
    'select id,subject,shopify_id,revoked_at from ns.pwa_auth_aliases where tenant_id=$1 and shop=$2 and provider=$3 and issuer=$4 and provider_subject=$5',
    [TENANT, SHOP, PROVIDER, ISSUER, identity.subject],
  );
  if (result.rows.length > 1) throw new AccessError(403, 'staff_review_required');
  return result.rows[0] ?? null;
}

export async function linkGoogleAlias(db, identity, candidateGid, deps) {
  const { TENANT, SHOP, AccessError, opaqueToken, hashToken, digest, now = Date.now, makeUuid = randomUUID } = deps;
  await db.query('select pg_advisory_xact_lock(hashtext($1))', [JSON.stringify([TENANT, SHOP, PROVIDER, ISSUER, identity.subject])]);
  const previous = await findGoogleAlias(db, identity, deps);
  if (previous?.revoked_at) throw new AccessError(403, 'staff_review_required');
  const gid = previous?.shopify_id ?? candidateGid;
  if (!GID.test(gid || '')) throw new AccessError(403, 'staff_review_required');
  if (!previous && !identity.emailAuthoritative) throw new AccessError(403, 'google_email_verification_required');
  // Same lock key as the existing email/Supabase paths prevents duplicate canonical customers.
  await db.query('select pg_advisory_xact_lock(hashtext($1))', [TENANT + '/pwa/' + gid]);
  let aliasId = previous?.id, internalSubject = previous?.subject;
  if (!previous) {
    const conflicts = await db.query(
      'select id,provider_subject from ns.pwa_auth_aliases where tenant_id=$1 and shop=$2 and provider=$3 and issuer=$4 and shopify_id=$5',
      [TENANT, SHOP, PROVIDER, ISSUER, gid],
    );
    if (conflicts.rows.length) throw new AccessError(403, 'staff_review_required');
    const canonical = await db.query(
      'select customer_id from ns.shopify_customers where tenant_id=$1 and shop=$2 and shopify_id=$3',
      [TENANT, SHOP, gid],
    );
    if (canonical.rows.length > 1) throw new AccessError(403, 'staff_review_required');
    if (!canonical.rows.length) {
      const customerId = makeUuid();
      await db.query('insert into ns.customers(tenant_id,id) values($1,$2)', [TENANT, customerId]);
      await db.query('insert into ns.shopify_customers(tenant_id,customer_id,shop,shopify_id) values($1,$2,$3,$4)', [TENANT, customerId, SHOP, gid]);
    }
    internalSubject = makeUuid();
    const alias = await db.query(
      'insert into ns.pwa_auth_aliases(tenant_id,shop,provider,issuer,subject,shopify_id,email_hash,proof_kind,provider_subject) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id',
      [TENANT, SHOP, PROVIDER, ISSUER, internalSubject, gid, digest(identity.email), PROOF, identity.subject],
    );
    aliasId = alias.rows[0]?.id;
  }
  if (!aliasId || !internalSubject) throw new AccessError(403, 'identity_unverified');
  const token = opaqueToken();
  // Preserve the current eight-hour, alias-bound session contract. Google tokens
  // are discarded after verification and are never returned to the browser.
  const session = await db.query(
    `insert into ns.pwa_sessions(token_hash,tenant_id,customer_id,shop,shopify_id,subject,alias_id,expires_at)
     select $1,c.tenant_id,c.customer_id,c.shop,c.shopify_id,a.subject,a.id,
       least(now()+interval '8 hours',$7::timestamptz)
     from ns.shopify_customers c join ns.pwa_auth_aliases a
       on a.tenant_id=c.tenant_id and a.shop=c.shop and a.shopify_id=c.shopify_id
     where a.id=$2 and a.tenant_id=$3 and a.shop=$4 and a.subject=$5 and a.shopify_id=$6
       and a.provider=$8 and a.issuer=$9 and a.provider_subject=$10 and a.proof_kind=$11
       and a.revoked_at is null and $7::timestamptz>now()
     returning customer_id`,
    [hashToken(token), aliasId, TENANT, SHOP, internalSubject, gid,
      new Date(now() + 8 * 3600000).toISOString(), PROVIDER, ISSUER, identity.subject, PROOF],
  );
  if (session.rows.length !== 1) throw new AccessError(403, 'identity_unverified');
  return { session: token };
}

export async function handleGoogleAccount(body, token, deps) {
  const { AccessError, liveOnly, publicReleaseEnabled, transaction, checkPwaRateLimit, uniqueShopifyMatch,
    env = process.env, verifyIdentity = verifyGoogleIdentity } = deps;
  liveOnly();
  if (!publicReleaseEnabled()) throw new AccessError(403, 'feature_disabled');
  if (token) throw new AccessError(409, 'sign_out_first');
  if (!body || Array.isArray(body) || !['google_config', 'google'].includes(body.action)) throw new AccessError(400, 'invalid_request');
  const fields = body.action === 'google_config' ? ['action'] : ['action', 'credential', 'nonce'];
  if (Object.keys(body).some(key => !fields.includes(key)) || JSON.stringify(body).length > 16384) throw new AccessError(400, 'invalid_request');
  try {
    const clientId = googleClientId(env);
    if (body.action === 'google_config') return { clientId };
    const identity = await verifyIdentity(body.credential, body.nonce, { env });
    if (identity.provider !== PROVIDER || identity.issuer !== ISSUER) throw new AccessError(401, 'google_identity_invalid');
    const secret = env.NORTHSIDE_PWA_BRIDGE_SECRET;
    if (typeof secret !== 'string' || secret.length < 32) throw new AccessError(503, 'google_unavailable');
    const rateKey = createHmac('sha256', secret).update(JSON.stringify(['google_verify', identity.issuer, identity.subject])).digest('hex');
    await transaction('auth', db => checkPwaRateLimit(db, rateKey, 'verify'));
    const previous = await transaction('auth', db => findGoogleAlias(db, identity, deps));
    if (previous?.revoked_at) throw new AccessError(403, 'staff_review_required');
    let candidateGid = previous?.shopify_id;
    if (!previous) {
      if (!identity.emailAuthoritative) throw new AccessError(403, 'google_email_verification_required');
      if (deps.adminQuery) {
        return transaction('auth', async db => {
          await db.query('select pg_advisory_xact_lock(hashtext($1))', [JSON.stringify([deps.TENANT, deps.SHOP, PROVIDER, ISSUER, identity.subject])]);
          const concurrent = await findGoogleAlias(db, identity, deps);
          if (concurrent?.revoked_at) throw new AccessError(403, 'staff_review_required');
          const id = concurrent?.shopify_id ?? await registerOrMatch(db, identity, deps);
          return linkGoogleAlias(db, identity, id, deps);
        });
      }
      // Older deployments without a registration adapter retain exact matching.
      candidateGid = await uniqueShopifyMatch(identity.email);
      if (!candidateGid) throw new AccessError(403, 'staff_review_required');
    }
    return transaction('auth', db => linkGoogleAlias(db, identity, candidateGid, deps));
  } catch (error) {
    if (error instanceof GoogleIdentityError) throw new AccessError(error.status, error.code);
    throw error;
  }
}
