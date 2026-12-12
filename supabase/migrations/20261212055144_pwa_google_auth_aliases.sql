-- Northside Google identity support. Apply only to nrsuosydvjqovrevmych
-- through an authorized schema-owner connection, with Google sign-in disabled.
-- Additive metadata only: no customer, wallet, balance, or session rows change.
-- Existing UUID subjects remain internal IDs. provider_subject holds Google's
-- exact verified raw sub. Existing OTP aliases keep provider_subject NULL.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
set local idle_in_transaction_session_timeout = '60s';
set local search_path = pg_catalog;

do $migration$
declare
  alias_table oid := to_regclass('ns.pwa_auth_aliases');
  session_table oid := to_regclass('ns.pwa_sessions');
  alias_owner oid;
  old_policies jsonb;
  new_policies jsonb;
  old_table_security jsonb;
  new_table_security jsonb;
  context_hash constant text := 'da284e59d7eabd85369e834e5d179a82';
  immutable_hash constant text := '96c21171faffb5d13acf2a6f0445167c';
begin
  if current_user = any(array[
    'northside_auth', 'northside_runtime', 'northside_loyalty',
    'northside_commerce', 'northside_engagement'
  ]) then
    raise exception 'Schema-owner connection required; application roles cannot run this migration';
  end if;
  if alias_table is null or session_table is null then
    raise exception 'Expected Northside PWA authentication tables are missing';
  end if;
  select relowner into alias_owner from pg_class where oid = alias_table;
  if not pg_has_role(alias_owner, 'USAGE') then
    raise exception 'Current role does not have schema-owner privileges';
  end if;
  -- This catalog expression was inspected live. It includes the exact tenant
  -- and shop scope; no customer rows or uninspected tenant schema are required.
  if not exists (
    select from pg_policies
    where schemaname = 'ns' and tablename = 'pwa_auth_aliases'
      and policyname = 'pwa_auth_alias_insert' and cmd = 'INSERT'
      and permissive = 'PERMISSIVE' and roles = array['northside_auth']::name[]
      and md5(with_check) = '1d5ff4e18a319464e6e414fd9861c257'
  ) then
    raise exception 'Reviewed Northside tenant/shop policy preflight failed';
  end if;
  if exists (
    select from pg_attribute
    where attrelid = alias_table and attname = 'provider_subject'
      and attnum > 0 and not attisdropped
  ) or to_regclass('ns.pwa_auth_aliases_provider_subject_key') is not null then
    raise exception 'Provider-subject migration is already present or conflicts with another change';
  end if;
  if (
    select count(*) from pg_attribute
    where attrelid in (alias_table, session_table)
      and attname = 'subject' and atttypid = 'uuid'::regtype
      and attnotnull and not attisdropped
  ) <> 2 then
    raise exception 'Existing UUID subject contract differs from the reviewed schema';
  end if;
  if not exists (
    select from pg_constraint
    where conrelid = alias_table
      and conname = 'pwa_auth_aliases_proof_kind_check'
      and contype = 'c' and convalidated
      and pg_get_constraintdef(oid, true) =
        'CHECK (proof_kind = ''email_otp+shopify_verified_email''::text)'
  ) then
    raise exception 'Existing proof constraint differs from the reviewed schema';
  end if;
  if not exists (
    select from pg_constraint
    where conrelid = alias_table
      and conname = 'pwa_auth_aliases_tenant_id_shop_provider_issuer_subject_key'
      and contype = 'u'
      and pg_get_constraintdef(oid, true) =
        'UNIQUE (tenant_id, shop, provider, issuer, subject)'
  ) then
    raise exception 'Existing identity uniqueness contract differs from the reviewed schema';
  end if;
  if exists (select from ns.pwa_auth_aliases where provider = 'google') then
    raise exception 'Reserved Google provider already has aliases; review before migrating';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('ns.context()'))) is distinct from context_hash
    or md5(pg_get_functiondef(to_regprocedure('ns.pwa_auth_alias_fixed()'))) is distinct from immutable_hash then
    raise exception 'Authentication context or identity-immutability function changed since review';
  end if;
  if not exists (
    select from pg_trigger
    where tgrelid = alias_table and tgname = 'pwa_auth_alias_fixed'
      and tgfoid = to_regprocedure('ns.pwa_auth_alias_fixed()')
      and not tgisinternal and tgenabled = 'O'
  ) then
    raise exception 'Expected active identity-immutability trigger is missing';
  end if;

  select jsonb_agg(to_jsonb(p) order by p.tablename, p.policyname)
    into old_policies
  from pg_policies p
  where p.schemaname = 'ns' and p.tablename in ('pwa_auth_aliases', 'pwa_sessions');
  select jsonb_agg(jsonb_build_array(oid, relowner, relacl::text,
      relrowsecurity, relforcerowsecurity) order by oid)
    into old_table_security
  from pg_class where oid in (alias_table, session_table);
  if exists (
    select from pg_class
    where oid in (alias_table, session_table) and not relrowsecurity
  ) then
    raise exception 'Expected row-level security is disabled';
  end if;

  alter table ns.pwa_auth_aliases add column provider_subject text;
  comment on column ns.pwa_auth_aliases.provider_subject is
    'Exact externally verified identity subject. Google uses raw OIDC sub; legacy OTP aliases remain NULL. Internal subject UUID and session bindings are unchanged.';

  alter table ns.pwa_auth_aliases
    drop constraint pwa_auth_aliases_proof_kind_check;
  alter table ns.pwa_auth_aliases
    add constraint pwa_auth_aliases_proof_kind_check check (
      (
        proof_kind = 'email_otp+shopify_verified_email'
        and provider <> 'google'
        and provider_subject is null
      )
      or
      (
        proof_kind = 'google_oidc+shopify_verified_email'
        and provider = 'google'
        and issuer = 'https://accounts.google.com'
        and provider_subject is not null
        and char_length(provider_subject) between 1 and 255
      )
    );
  create unique index pwa_auth_aliases_provider_subject_key
    on ns.pwa_auth_aliases
      (tenant_id, shop, provider, issuer, provider_subject)
    where provider_subject is not null;

  -- Postconditions run before commit. A failed assertion rolls everything back.
  if not exists (
    select from pg_attribute
    where attrelid = alias_table and attname = 'provider_subject'
      and atttypid = 'text'::regtype and not attnotnull
      and not atthasdef and not attisdropped
  ) then
    raise exception 'Provider subject column postcheck failed';
  end if;
  if not exists (
    select from pg_constraint
    where conrelid = alias_table and conname = 'pwa_auth_aliases_proof_kind_check'
      and contype = 'c' and convalidated
  ) then
    raise exception 'Validated identity proof constraint postcheck failed';
  end if;
  if not exists (
    select from pg_index
    where indexrelid = to_regclass('ns.pwa_auth_aliases_provider_subject_key')
      and indrelid = alias_table and indisunique and indisvalid and indisready
      and pg_get_expr(indpred, indrelid) = '(provider_subject IS NOT NULL)'
  ) then
    raise exception 'Unique external identity index postcheck failed';
  end if;
  if (
    select count(*) from pg_attribute
    where attrelid in (alias_table, session_table)
      and attname = 'subject' and atttypid = 'uuid'::regtype
      and attnotnull and not attisdropped
  ) <> 2 then
    raise exception 'Internal UUID subject contract changed';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('ns.context()'))) is distinct from context_hash
    or md5(pg_get_functiondef(to_regprocedure('ns.pwa_auth_alias_fixed()'))) is distinct from immutable_hash then
    raise exception 'Authentication functions changed during migration';
  end if;
  select jsonb_agg(to_jsonb(p) order by p.tablename, p.policyname)
    into new_policies
  from pg_policies p
  where p.schemaname = 'ns' and p.tablename in ('pwa_auth_aliases', 'pwa_sessions');
  select jsonb_agg(jsonb_build_array(oid, relowner, relacl::text,
      relrowsecurity, relforcerowsecurity) order by oid)
    into new_table_security
  from pg_class where oid in (alias_table, session_table);
  if new_policies is distinct from old_policies
    or new_table_security is distinct from old_table_security then
    raise exception 'Row-level security or table permissions changed';
  end if;
end
$migration$;

commit;

select
  'google_alias_schema_ready'::text as status,
  'provider_subject'::text as provider_subject_column,
  'google_oidc+shopify_verified_email'::text as google_proof_kind,
  true as existing_uuid_subjects_preserved,
  true as existing_rls_context_and_permissions_preserved,
  false as google_sign_in_activated;
