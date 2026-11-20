-- Keep calendar-only dates independent of UTC start instants.
alter table ns.show_events
  add column local_date date,
  add column artwork_url text,
  add column artwork_alt text,
  add column editor_notes text not null default '';

update ns.show_events
set local_date = (starts_at at time zone 'America/Chicago')::date
where starts_at is not null;

alter table ns.show_events
  add constraint show_event_local_date_matches_start check (
    starts_at is null or (
      local_date is not null
      and local_date = (starts_at at time zone 'America/Chicago')::date
    )
  ),
  add constraint show_event_artwork_fields check (
    (artwork_url is null and artwork_alt is null)
    or (
      artwork_url is not null and artwork_url like 'https://%'
      and length(artwork_url) <= 2048
      and artwork_alt is not null and length(btrim(artwork_alt)) between 1 and 250
    )
  ),
  add constraint show_event_editor_notes_length check (length(editor_notes) <= 4000);
