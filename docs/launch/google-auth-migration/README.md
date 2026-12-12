# Northside Google alias migration

## Status

Prepared from the live, read-only authentication catalog inspection on December 11, 2026 (America/Chicago). The SQL has **not been applied to production**. The target is the `northside-app` Supabase project, reference `nrsuosydvjqovrevmych`.

Migration file: `supabase/migrations/20261212055144_pwa_google_auth_aliases.sql`.

This schema change supports the direct Google Identity Services implementation. It does not enable Supabase's Google provider, configure a Google client, turn on the Google button, or issue a session.

## Schema contract

The existing `ns.pwa_auth_aliases.subject` and `ns.pwa_sessions.subject` columns stay UUIDs. Google aliases receive a new random internal UUID. Their exact, verified Google `sub` is stored separately in the nullable text column `provider_subject`.

| Alias kind | Provider | Issuer | Proof kind | `provider_subject` |
| --- | --- | --- | --- | --- |
| Existing email OTP | Existing non-Google provider | Existing issuer | `email_otp+shopify_verified_email` | Must be NULL |
| Google | `google` | `https://accounts.google.com` | `google_oidc+shopify_verified_email` | Required; exact verified raw Google subject, 1–255 characters |

The original uniqueness rule on `(tenant_id, shop, provider, issuer, subject)` remains. A partial unique index also protects `(tenant_id, shop, provider, issuer, provider_subject)` when `provider_subject` is not NULL. Revoked identities remain covered by both uniqueness rules and are not silently reassigned.

The migration leaves `ns.context()`, session resolution, foreign keys, row-level security policies, and existing table permissions intact. The existing immutable-alias trigger automatically covers the new column. It does not modify customer, wallet, balance, or session rows.

## Owner execution

1. Keep the backend environment flag `NORTHSIDE_GOOGLE_SIGN_IN` disabled (`0` or absent). The frontend should receive Google as unavailable.
2. Open the authorized Supabase dashboard, select `northside-app`, and verify the project reference is `nrsuosydvjqovrevmych`.
3. Open **SQL Editor → New query**, using the `postgres`/schema-owner connection. The application role `northside_auth` is intentionally insufficient.
4. Paste the **entire** migration file and run it once.
5. Confirm the returned status is `google_alias_schema_ready`, both preservation checks are `true`, and `google_sign_in_activated` is `false`.
6. Run `postcheck.sql` as a separate read-only query. All Boolean checks should be `true`.

The migration uses one transaction and short lock/statement timeouts. It stops before committing if the observed schema, proof constraint, tenant/shop policy, functions, or immutability trigger differs from the reviewed live state. Any raised error aborts the transaction. Do not delete or weaken a guard to force execution; retain the error text for review. If an interactive connection remains in a failed transaction, issue `ROLLBACK` before any later query. Do not rerun a successful migration: the existing-column guard deliberately rejects a second application.

## Application rollout

After the owner migration and read-only postcheck pass:

1. Configure the Google **Web application** client with the correct production JavaScript origin and the appropriate consent-screen audience. The direct Google button flow uses the public client ID; this application does not need a Google client secret.
2. Set the backend `NORTHSIDE_GOOGLE_CLIENT_ID` to that public client ID. Deploy the reviewed Google code with `NORTHSIDE_GOOGLE_SIGN_IN` still off.
3. Enable the flag only when both schema and client configuration are ready, then redeploy the affected backend configuration.
4. Verify a Google login resolves to the same canonical Northside/Shopify customer as email OTP. Reload the wallet and verify the session persists. Verify logout and email OTP still work. An unmatched or ambiguous customer must be rejected; a non-authoritative external email must complete the OTP fallback.

The reviewed backend validates the Google signature, issuer, audience, expiration, nonce, and verified-email claims before using `provider_subject`. Database constraints record the binding contract; they do not themselves validate a Google token.

## Rollback

If Google sign-in has a problem, turn `NORTHSIDE_GOOGLE_SIGN_IN` off and redeploy the backend configuration, or restore the verified email-OTP deployment. Leave the additive column, constraint, index, and identity history in place. Existing OTP inserts omit `provider_subject` and continue through the unchanged email proof default.

Disabling the Google flag prevents new Google authentication; it does not automatically revoke sessions already issued. Session revocation, if needed, is a separate explicit operation. Do not delete aliases or remove the new column after Google identities exist. No destructive rollback SQL is included.

## Evidence

- Source catalog: `../auth-schema-catalog-live.json` (53 catalog rows; no customer records or secret values).
- Read-only inspection deployment: `dpl_Hv5ZwfN77G9UCT7gnzThynzdSUbU`; intentionally failed after inspection, with production aliases unchanged.
- Existing context function MD5: `da284e59d7eabd85369e834e5d179a82`.
- Existing alias immutability function MD5: `96c21171faffb5d13acf2a6f0445167c`.
- PostgreSQL references: [system information functions](https://www.postgresql.org/docs/current/functions-info.html) and [constraint semantics](https://www.postgresql.org/docs/current/ddl-constraints.html).
