# Review record

Migration: `supabase/migrations/20261212055144_pwa_google_auth_aliases.sql`

SHA-256: `7af6fb874416c733a82421b31bdb05611b1105f4d5cf13f318f5f6574df80b15`

Independent reviewer: `activation_source`

Result: **PASS — no blockers.**

The reviewer independently compared the two function hashes, tenant/shop insert-policy hash, and exact old proof constraint with `../auth-schema-catalog-live.json`. The review confirmed that the Google/OTP proof branches avoid PostgreSQL CHECK-constraint NULL bypass, preserve existing UUID subjects, session context and OTP records, require Google's canonical issuer and a bounded raw subject, and add external-subject uniqueness without modifying identity records.

Validation scope: static review against the live catalog and official PostgreSQL documentation. The migration has **not** been executed against production or a local PostgreSQL database. The read-only inspection that provided the baseline completed successfully; it did not apply this migration.

Application contract coordinated with `google-account.mjs`: `provider_subject` holds the exact verified Google subject; `subject` is a new internal UUID; proof kind is `google_oidc+shopify_verified_email`; provider is `google`; issuer is `https://accounts.google.com`. The backend's signature/nonce/claims checks were tested separately by the application agent.
