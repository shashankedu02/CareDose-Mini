-- confirm_prescription (D-065, D-067): the one way a prescription that waits
-- after a reactivation gets doses again.
-- Design: docs/DESIGN_D065_CONFIRMATION.md. Provisional, pending real clinical
-- review.

-- ---------------------------------------------------------------------------
-- One prescription for each call, supervisors only. Order: signed in, active
-- supervisor, dose-events lock, the prescription, then its resident, which is
-- read without a row lock (D-039). A second call changes nothing and says so.
-- Doses whose time is still ahead are created again; one whose time has passed
-- stays cancelled.
-- ---------------------------------------------------------------------------

create function public.confirm_prescription(p_prescription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_prescription record;
  v_before integer;
  v_created integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can confirm a prescription.';
  end if;
  v_caller := public.current_staff_id();

  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  select p.resident_id, p.stop_effective_on, p.end_date,
         p.awaiting_confirmation_since
    into v_prescription
  from public.prescriptions as p
  where p.id = p_prescription_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No prescription has this id.';
  end if;
  -- Stopped from today or earlier, or past its end date: no dose can follow.
  if v_prescription.stop_effective_on <= v_today
     or v_prescription.end_date < v_today then
    raise exception using errcode = 'P0001', message = 'PRESCRIPTION_INACTIVE',
      detail = 'This prescription has stopped or ended.';
  end if;
  if v_prescription.awaiting_confirmation_since is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'This prescription is not waiting for confirmation.';
  end if;
  if not exists (
       select 1 from public.residents as r
        where r.id = v_prescription.resident_id and r.active) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'Reactivate the resident first.';
  end if;

  -- Live doses, counted before and after, so the count is this one's own.
  select count(*) into v_before
  from public.dose_events as e
  where e.prescription_id = p_prescription_id and e.state <> 'cancelled';

  update public.prescriptions as p
  set awaiting_confirmation_since = null
  where p.id = p_prescription_id;

  -- A cancelled dose does not block its round and date, so one still ahead is
  -- created again as a new row. The generator never creates a past one.
  perform public.m05_generate_events();

  select count(*) - v_before into v_created
  from public.dose_events as e
  where e.prescription_id = p_prescription_id and e.state <> 'cancelled';

  -- Ids, a time and a count only: no names.
  perform public.write_audit(
    v_caller, 'prescription.confirmed', 'prescription', p_prescription_id,
    jsonb_build_object(
      'resident_id', v_prescription.resident_id,
      'awaiting_since', v_prescription.awaiting_confirmation_since,
      'events_created', v_created));

  return jsonb_build_object(
    'ok', true, 'prescription_id', p_prescription_id,
    'events_created', v_created);
end;
$$;

revoke execute on function public.confirm_prescription(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.confirm_prescription(uuid) to authenticated;
