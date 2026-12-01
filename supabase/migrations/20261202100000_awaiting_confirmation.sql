-- Awaiting confirmation (D-065, D-067): after a resident is deactivated, doses
-- do not restart on their own. A supervisor confirms each prescription.
-- Design: docs/DESIGN_D065_CONFIRMATION.md. Provisional, pending real clinical
-- review. confirm_prescription comes in the next migration.

-- Empty means not waiting. The table's grants and policy already cover it:
-- staff read it, no client writes it.
alter table public.prescriptions
  add column awaiting_confirmation_since timestamptz;

-- Residents who are inactive already: without this, reactivating one of them
-- later would restart doses with no one confirming.
update public.prescriptions as p
set awaiting_confirmation_since = now()
from public.residents as res
where res.id = p.resident_id
  and not res.active
  and (p.stop_effective_on is null
    or p.stop_effective_on > (now() at time zone 'Asia/Kolkata')::date)
  and (p.end_date is null
    or p.end_date >= (now() at time zone 'Asia/Kolkata')::date);

-- ---------------------------------------------------------------------------
-- Both functions are as before except for the waiting prescriptions.
-- Replacing a function keeps its grants.
-- ---------------------------------------------------------------------------

create or replace function public.m05_generate_events()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings record;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_until timestamptz;
  v_last_date date;
  v_count integer;
begin
  -- Before any prescription, resident or round time is read. A caller that
  -- already holds it takes it again at no cost.
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  -- STRICT: without the settings row this fails loudly, never adds nothing.
  select s.early_record_minutes, s.overdue_after_minutes,
         s.missed_after_minutes, s.event_horizon_hours
    into strict v_settings
  from public.app_settings as s
  where s.id = 1;

  v_until := now() + make_interval(hours => v_settings.event_horizon_hours);
  v_last_date := (v_until at time zone 'Asia/Kolkata')::date;

  -- Every earlier prescription in the replacement chain of each one that can
  -- still have events. A chain ends, because a prescription can only replace
  -- one that already existed.
  with recursive earlier (prescription_id, earlier_id) as (
    select p.id, p.replaces_prescription_id
      from public.prescriptions as p
     where p.replaces_prescription_id is not null
       and (p.stop_effective_on is null or p.stop_effective_on > v_today)
    union all
    select e.prescription_id, p.replaces_prescription_id
      from earlier as e
      join public.prescriptions as p on p.id = e.earlier_id
     where p.replaces_prescription_id is not null
  )
  insert into public.dose_events (
    resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select
    p.resident_id, p.id, r.id, r.label, d.local_date,
    t.scheduled_at,
    t.scheduled_at
      - make_interval(mins => v_settings.early_record_minutes),
    t.scheduled_at
      + make_interval(mins => v_settings.overdue_after_minutes),
    t.scheduled_at
      + make_interval(mins => v_settings.missed_after_minutes),
    p.dose_quantity, p.dose_unit
  from (
    -- At most five dates: the horizon is at most 96 hours.
    select v_today + g.n as local_date
      from generate_series(0, v_last_date - v_today) as g (n)
  ) as d
  join public.prescriptions as p
    on p.start_date <= d.local_date
   and d.local_date <= coalesce(p.end_date, d.local_date)
   -- A stop that is still ahead keeps generating until its date.
   and (p.status = 'active' or p.stop_effective_on > d.local_date)
   and (p.stop_effective_on is null or d.local_date < p.stop_effective_on)
   -- Never for one waiting for a supervisor after a reactivation (D-065).
   and p.awaiting_confirmation_since is null
  join public.residents as res on res.id = p.resident_id and res.active
  join public.prescription_slots as ps on ps.prescription_id = p.id
  join public.round_slots as r on r.id = ps.round_slot_id and r.active
  cross join lateral (
    select (d.local_date + r.slot_time) at time zone 'Asia/Kolkata'
      as scheduled_at
  ) as t
  -- Never in the past, and no further ahead than the horizon.
  where t.scheduled_at >= now()
    and t.scheduled_at <= v_until
    -- Nobody is prompted twice for one round along a replacement chain.
    and not exists (
      select 1
        from earlier as e
        join public.dose_events as live on live.prescription_id = e.earlier_id
       where e.prescription_id = p.id
         and live.round_slot_id = r.id
         and live.local_date = d.local_date
         and live.state <> 'cancelled')
  on conflict (prescription_id, round_slot_id, local_date)
    where state <> 'cancelled'
    do nothing;

  get diagnostics v_count = row_count;

  -- The system generates events, so the row names no person.
  perform public.write_audit(
    null, 'events.generated', 'dose_event', null,
    jsonb_build_object('count', v_count));

  return v_count;
end;
$$;

create or replace function public.update_resident(
  p_resident_id uuid,
  p_display_name text,
  p_room text,
  p_allergy_note text,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_name text := btrim(p_display_name, E' \t\r\n');
  v_was_active boolean;
  v_active_changes boolean;
  v_details jsonb;
  v_cancelled integer;
  v_awaiting integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can change a resident.';
  end if;
  v_caller := public.current_staff_id();

  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_display_name: use 2 to 100 characters.';
  end if;
  if p_active is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_active: say whether the resident is active.';
  end if;

  -- FOR NO KEY UPDATE, not FOR UPDATE: it still makes two updates of one
  -- resident wait for each other, but it does not block the foreign key check
  -- of a row that refers to this resident. So whoever holds the dose-events
  -- lock and inserts such rows never waits for us while we wait for that lock.
  select r.active into v_was_active
  from public.residents as r
  where r.id = p_resident_id
  for no key update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No resident has this id.';
  end if;

  -- The shared dose-events lock (DATABASE_SCHEMA 5.3) is needed only when this
  -- call changes who has events.
  v_active_changes := v_was_active <> p_active;
  if v_active_changes then
    perform pg_advisory_xact_lock(
      hashtextextended('dose_events_maintenance', 0));
  end if;

  update public.residents as r
  set display_name = v_name,
      room = nullif(btrim(p_room, E' \t\r\n'), ''),
      allergy_note = case when btrim(p_allergy_note, E' \t\r\n') = '' then null
                          else p_allergy_note end,
      active = p_active,
      updated_at = now()
  where r.id = p_resident_id;

  v_details := jsonb_build_object(
    'active_changed', v_active_changes, 'active', p_active);

  -- The dose events, in this transaction and under the lock taken above.
  -- Deactivating cancels the scheduled and due unrecorded doses from today
  -- (D-059) and makes every prescription that could still create doses wait for
  -- a supervisor (D-065, D-067). Reactivating creates nothing.
  if v_active_changes and not p_active then
    v_cancelled := public.m05_cancel_events(
      'resident_inactive', p_resident_id);

    update public.prescriptions as p
    set awaiting_confirmation_since = now()
    where p.resident_id = p_resident_id
      and p.awaiting_confirmation_since is null
      and (p.stop_effective_on is null
        or p.stop_effective_on > (now() at time zone 'Asia/Kolkata')::date)
      and (p.end_date is null
        or p.end_date >= (now() at time zone 'Asia/Kolkata')::date);
    get diagnostics v_awaiting = row_count;

    v_details := v_details || jsonb_build_object(
      'events_cancelled', v_cancelled,
      'prescriptions_awaiting', v_awaiting);
  end if;

  perform public.write_audit(
    v_caller, 'resident.updated', 'resident', p_resident_id, v_details);

  return jsonb_build_object('ok', true, 'resident_id', p_resident_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The resident details are not valid.';
end;
$$;
