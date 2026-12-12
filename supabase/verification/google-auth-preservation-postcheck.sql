-- Read-only check after the owner applies the Google alias migration.
-- No customer, identity, session, or credential values are returned.
begin read only;
set local search_path = pg_catalog;
set local statement_timeout = '8s';

select count(*) as check_count, bool_and((value #>> '{}')::boolean) as all_checks_passed, string_agg(key, ', ') filter (where value = 'false'::jsonb) as failed_checks
from jsonb_each((select to_jsonb(checks) from (
select
  exists (
    select from pg_attribute
    where attrelid = to_regclass('ns.pwa_auth_aliases')
      and attname = 'provider_subject' and atttypid = 'text'::regtype
      and not attnotnull and not atthasdef and not attisdropped
  ) as nullable_provider_subject_present,
  exists (
    select from pg_constraint
    where conrelid = to_regclass('ns.pwa_auth_aliases')
      and conname = 'pwa_auth_aliases_proof_kind_check'
      and contype = 'c' and convalidated
      and position('google_oidc+shopify_verified_email' in pg_get_constraintdef(oid)) > 0
      and position('provider_subject IS NOT NULL' in pg_get_constraintdef(oid)) > 0
      and position('provider_subject IS NULL' in pg_get_constraintdef(oid)) > 0
  ) as google_and_otp_proof_constraint_present,
  exists (
    select from pg_index
    where indexrelid = to_regclass('ns.pwa_auth_aliases_provider_subject_key')
      and indrelid = to_regclass('ns.pwa_auth_aliases')
      and indisunique and indisvalid and indisready
      and pg_get_expr(indpred, indrelid) = '(provider_subject IS NOT NULL)'
  ) as external_identity_unique_index_valid,
  exists (
    select from pg_constraint
    where conrelid = to_regclass('ns.pwa_auth_aliases')
      and conname = 'pwa_auth_aliases_tenant_id_shop_provider_issuer_subject_key'
      and contype = 'u'
      and pg_get_constraintdef(oid, true) =
        'UNIQUE (tenant_id, shop, provider, issuer, subject)'
  ) as original_uuid_identity_uniqueness_preserved,
  (
    select count(*) = 2 from pg_attribute
    where attrelid in (to_regclass('ns.pwa_auth_aliases'), to_regclass('ns.pwa_sessions'))
      and attname = 'subject' and atttypid = 'uuid'::regtype
      and attnotnull and not attisdropped
  ) as uuid_subjects_preserved,
  (
    select count(*) = 2 from pg_class
    where oid in (to_regclass('ns.pwa_auth_aliases'), to_regclass('ns.pwa_sessions'))
      and relrowsecurity and not relforcerowsecurity
  ) as existing_row_security_enabled,
  md5(pg_get_functiondef(to_regprocedure('ns.context()'))) =
    'da284e59d7eabd85369e834e5d179a82' as existing_context_function_preserved,
  md5(pg_get_functiondef(to_regprocedure('ns.pwa_auth_alias_fixed()'))) =
    '96c21171faffb5d13acf2a6f0445167c' as existing_identity_immutability_preserved
) as checks));
rollback;
