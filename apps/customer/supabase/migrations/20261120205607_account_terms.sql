begin;

-- Service terms remain under the existing owner-approved publication system.
-- General account terms have their own immutable approved text and exact PDF.
create table ns.general_account_terms (
  tenant_id uuid not null references ns.tenants,
  id uuid not null default gen_random_uuid(),
  revision bigint generated always as identity,
  version text not null check (length(btrim(version)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 200),
  body text not null check (length(btrim(body)) between 1 and 16000),
  pdf bytea not null check (
    octet_length(pdf) between 100 and 5242880
    and substring(pdf from 1 for 5) = convert_to('%PDF-', 'UTF8')
  ),
  approval_reference text not null check (length(btrim(approval_reference)) between 1 and 1000),
  published_by uuid not null,
  published_at timestamptz not null default clock_timestamp(),
  primary key (tenant_id, id),
  unique (tenant_id, version),
  foreign key (tenant_id, published_by) references ns.staff_memberships(tenant_id, id)
);

create table ns.account_terms_acceptances (
  tenant_id uuid not null,
  customer_id uuid not null,
  general_terms_id uuid not null,
  grading_terms_id uuid not null,
  consignment_terms_id uuid not null,
  accepted_at timestamptz not null default clock_timestamp(),
  primary key (tenant_id, customer_id, general_terms_id, grading_terms_id, consignment_terms_id),
  foreign key (tenant_id, customer_id) references ns.customers(tenant_id, id),
  foreign key (tenant_id, general_terms_id) references ns.general_account_terms(tenant_id, id),
  foreign key (tenant_id, grading_terms_id) references ns.service_terms(tenant_id, id),
  foreign key (tenant_id, consignment_terms_id) references ns.service_terms(tenant_id, id),
  check (grading_terms_id <> consignment_terms_id)
);

alter table ns.general_account_terms enable row level security;
alter table ns.account_terms_acceptances enable row level security;
grant select (tenant_id, id, revision, version, title, body) on ns.general_account_terms to northside_runtime;
grant select on ns.account_terms_acceptances to northside_runtime;

create policy general_account_terms_customer_read on ns.general_account_terms
  for select to northside_runtime using (
    tenant_id = (select tenant_id from ns.context())
    and (select customer_id from ns.context()) is not null
  );
create policy own_account_terms_acceptance on ns.account_terms_acceptances
  for select to northside_runtime using (
    tenant_id = (select tenant_id from ns.context())
    and customer_id = (select customer_id from ns.context())
  );

create trigger immutable_general_account_terms
  before update or delete on ns.general_account_terms
  for each row execute function ns.prevent_rewrite();
create trigger immutable_account_terms_acceptance
  before update or delete on ns.account_terms_acceptances
  for each row execute function ns.prevent_rewrite();
create index general_account_terms_current
  on ns.general_account_terms(tenant_id, revision desc);

create function ns.publish_general_account_terms(
  v text, t text, b text, p bytea, ref text, previous uuid
) returns uuid
language plpgsql security definer set search_path = pg_catalog, ns as $$
declare actor record; existing ns.general_account_terms; latest uuid; result uuid;
begin
  select * into actor from ns.context();
  if actor.tenant_id is null or actor.staff_id is null or actor.customer_id is not null
     or actor.staff_role is null or actor.staff_role not in ('owner', 'admin')
  then raise exception 'Terms publisher permission required'; end if;

  perform pg_advisory_xact_lock(hashtext(actor.tenant_id::text || ':account-terms:general'));
  select * into existing from ns.general_account_terms where tenant_id = actor.tenant_id and version = v;
  if found then
    if existing.title is distinct from t or existing.body is distinct from b
       or existing.pdf is distinct from p or existing.approval_reference is distinct from ref
    then raise exception 'Terms version is immutable'; end if;
    return existing.id;
  end if;
  select id into latest from ns.general_account_terms
    where tenant_id = actor.tenant_id order by revision desc limit 1;
  if latest is distinct from previous then raise exception 'Terms changed; reload'; end if;

  insert into ns.general_account_terms(tenant_id, version, title, body, pdf, approval_reference, published_by)
    values(actor.tenant_id, v, t, b, p, ref, actor.staff_id) returning id into result;
  return result;
end $$;

-- The same per-service locks are used by the existing service publishing functions.
-- Client input cannot select an actor, timestamp, or a retired document set.
create function ns.accept_account_terms(general_id uuid, grading_id uuid, consignment_id uuid)
returns boolean
language plpgsql security definer set search_path = pg_catalog, ns as $$
declare actor record; current_general uuid; current_grading uuid; current_consignment uuid;
begin
  select * into actor from ns.context();
  if actor.tenant_id is null or actor.customer_id is null or actor.staff_id is not null
     or actor.staff_role is not null
  then raise exception 'Customer acceptance required'; end if;

  perform pg_advisory_xact_lock(hashtext(actor.tenant_id::text || ':account-terms:general'));
  perform pg_advisory_xact_lock(hashtext(actor.tenant_id::text || ':service-terms:grading'));
  perform pg_advisory_xact_lock(hashtext(actor.tenant_id::text || ':service-terms:consignment'));
  select id into current_general from ns.general_account_terms
    where tenant_id = actor.tenant_id order by revision desc limit 1;
  select id into current_grading from ns.service_terms
    where tenant_id = actor.tenant_id and service = 'grading' order by revision desc limit 1;
  select id into current_consignment from ns.service_terms
    where tenant_id = actor.tenant_id and service = 'consignment' order by revision desc limit 1;
  if current_general is null or current_grading is null or current_consignment is null
     or general_id is distinct from current_general or grading_id is distinct from current_grading
     or consignment_id is distinct from current_consignment
  then return false; end if;

  insert into ns.account_terms_acceptances(
    tenant_id, customer_id, general_terms_id, grading_terms_id, consignment_terms_id
  ) values(actor.tenant_id, actor.customer_id, general_id, grading_id, consignment_id)
  on conflict do nothing;
  return true;
end $$;

-- This explicit projection exposes a published legal document, never receipts or customer data.
create function ns.public_general_terms_pdf(t uuid, doc uuid) returns bytea
language sql stable security definer set search_path = pg_catalog, ns as $$
  select pdf from ns.general_account_terms where tenant_id = t and id = doc
$$;

revoke all on function
  ns.publish_general_account_terms(text, text, text, bytea, text, uuid),
  ns.accept_account_terms(uuid, uuid, uuid),
  ns.public_general_terms_pdf(uuid, uuid) from public;
grant execute on function
  ns.publish_general_account_terms(text, text, text, bytea, text, uuid),
  ns.accept_account_terms(uuid, uuid, uuid),
  ns.public_general_terms_pdf(uuid, uuid) to northside_runtime;

commit;
