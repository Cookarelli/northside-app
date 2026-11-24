begin;

alter table ns.mobile_privacy_requests
  add column processing_staff_id uuid,
  add column processing_at timestamptz,
  add column completed_staff_id uuid,
  add column completed_at timestamptz,
  add column fulfillment_reference text,
  add column confirmation_reference text,
  add foreign key (tenant_id, processing_staff_id) references ns.staff_memberships (tenant_id, id),
  add foreign key (tenant_id, completed_staff_id) references ns.staff_memberships (tenant_id, id);

create index mobile_privacy_staff_queue
  on ns.mobile_privacy_requests (tenant_id, created_at, id);

revoke select, insert on ns.mobile_privacy_requests from northside_auth;
grant select (tenant_id, customer_id, id, status, created_at)
  on ns.mobile_privacy_requests to northside_auth;
grant insert (tenant_id, customer_id)
  on ns.mobile_privacy_requests to northside_auth;

grant select on ns.mobile_privacy_requests to northside_runtime;
grant update (status, fulfillment_reference, confirmation_reference)
  on ns.mobile_privacy_requests to northside_runtime;

create policy mobile_privacy_staff_read on ns.mobile_privacy_requests
  for select to northside_runtime
  using (ns.staff_can(tenant_id, array['owner', 'admin']));

create policy mobile_privacy_staff_update on ns.mobile_privacy_requests
  for update to northside_runtime
  using (ns.staff_can(tenant_id, array['owner', 'admin']))
  with check (ns.staff_can(tenant_id, array['owner', 'admin']));

-- Show an exact provider subject only while an authorized operator has an open request.
grant select (tenant_id, customer_id, subject) on ns.customer_identities to northside_runtime;
create policy mobile_privacy_staff_identity on ns.customer_identities
  for select to northside_runtime
  using (
    ns.staff_can(tenant_id, array['owner', 'admin'])
    and exists (
      select 1 from ns.mobile_privacy_requests request
      where request.tenant_id = customer_identities.tenant_id
        and request.customer_id = customer_identities.customer_id
        and request.status in ('requested', 'processing')
    )
  );

create function ns.record_privacy_fulfillment() returns trigger
language plpgsql
set search_path = pg_catalog, ns
as $$
declare actor record;
begin
  select * into actor from ns.context();
  if actor.staff_id is null or actor.staff_role not in ('owner', 'admin')
    or actor.tenant_id is distinct from old.tenant_id then
    raise exception 'Privacy staff permission required' using errcode = '42501';
  end if;

  if old.status = 'requested' and new.status = 'processing'
    and new.fulfillment_reference is null and new.confirmation_reference is null then
    new.processing_staff_id := actor.staff_id;
    new.processing_at := clock_timestamp();
    new.updated_at := new.processing_at;
  elsif old.status = 'processing' and new.status = 'completed'
    and new.fulfillment_reference ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,119}$'
    and new.confirmation_reference ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,119}$' then
    new.completed_staff_id := actor.staff_id;
    new.completed_at := clock_timestamp();
    new.updated_at := new.completed_at;
  else
    raise exception 'Invalid privacy state change or missing evidence' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function ns.record_privacy_fulfillment() from public;
create trigger mobile_privacy_fulfillment
  before update on ns.mobile_privacy_requests
  for each row execute function ns.record_privacy_fulfillment();

commit;
