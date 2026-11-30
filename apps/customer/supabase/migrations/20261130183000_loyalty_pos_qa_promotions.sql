begin;

create table ns.loyalty_pos_qa_promotions (
  tenant_id uuid not null references ns.tenants,
  id uuid not null default gen_random_uuid(),
  central_date date not null,
  multiplier smallint not null check (multiplier in (2, 3)),
  locations text[] not null check (locations in (
    array['gid://shopify/Location/121087263089'],
    array['gid://shopify/Location/128939655537'],
    array['gid://shopify/Location/121087263089', 'gid://shopify/Location/128939655537']
  )),
  starts_at timestamptz generated always as (central_date::timestamp at time zone 'America/Chicago') stored,
  ends_at timestamptz generated always as ((central_date + 1)::timestamp at time zone 'America/Chicago') stored,
  version integer not null default 1 check (version > 0),
  created_by uuid not null,
  updated_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  canceled_at timestamptz,
  primary key (tenant_id, id),
  foreign key (tenant_id, created_by) references ns.staff_memberships(tenant_id, id),
  foreign key (tenant_id, updated_by) references ns.staff_memberships(tenant_id, id),
  check (canceled_at is null or canceled_at < starts_at)
);

create unique index pos_qa_promotion_retail_day
  on ns.loyalty_pos_qa_promotions (tenant_id, central_date)
  where canceled_at is null and 'gid://shopify/Location/121087263089' = any(locations);
create unique index pos_qa_promotion_lounge_day
  on ns.loyalty_pos_qa_promotions (tenant_id, central_date)
  where canceled_at is null and 'gid://shopify/Location/128939655537' = any(locations);
create index pos_qa_promotion_day on ns.loyalty_pos_qa_promotions (tenant_id, central_date);

alter table ns.loyalty_pos_qa_promotions enable row level security;
revoke all on ns.loyalty_pos_qa_promotions from public;
grant select on ns.loyalty_pos_qa_promotions to northside_runtime, northside_loyalty;
grant insert (tenant_id, central_date, multiplier, locations, created_by, updated_by)
  on ns.loyalty_pos_qa_promotions to northside_runtime;
grant update (central_date, multiplier, locations, version, updated_by, updated_at, canceled_at)
  on ns.loyalty_pos_qa_promotions to northside_runtime;

create policy pos_qa_promotion_staff_read on ns.loyalty_pos_qa_promotions
  for select to northside_runtime using (ns.staff_can(tenant_id, array['owner', 'admin']));
create policy pos_qa_promotion_staff_create on ns.loyalty_pos_qa_promotions
  for insert to northside_runtime with check (
    ns.staff_can(tenant_id, array['owner', 'admin'])
    and created_by = (select staff_id from ns.context()) and updated_by = created_by
    and starts_at > clock_timestamp() and canceled_at is null and version = 1
  );
create policy pos_qa_promotion_staff_update on ns.loyalty_pos_qa_promotions
  for update to northside_runtime
  using (ns.staff_can(tenant_id, array['owner', 'admin']) and starts_at > clock_timestamp() and canceled_at is null)
  with check (
    ns.staff_can(tenant_id, array['owner', 'admin'])
    and updated_by = (select staff_id from ns.context()) and starts_at > clock_timestamp()
  );
create policy pos_qa_promotion_worker_read on ns.loyalty_pos_qa_promotions
  for select to northside_loyalty using (tenant_id = '11111111-1111-4111-8111-111111111111');

commit;
