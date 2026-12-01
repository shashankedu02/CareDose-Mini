-- Automatic state changes (T-021): advance_dose_states and the state part of
-- the tick_minute job.
-- Contract: docs/DATABASE_SCHEMA.md 5.1, 5.3 and 5.4; docs/API_DOCUMENTATION.md
-- 4.2. Choices: D-062.

-- ---------------------------------------------------------------------------
-- Saves each unrecorded dose's state, as the one formula gives it, and stamps
-- the moment it is marked Overdue or Missed, once, with one audit row each.
-- A dose first seen when already Missed is stamped Missed only (D-062).
-- It never touches a recorded or cancelled dose. It returns how many it changed.
-- ---------------------------------------------------------------------------

create function public.advance_dose_states()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_changed record;
  v_count integer := 0;
begin
  -- Lock only the rows that are about to change. A row someone else holds (a
  -- record or a cancellation in progress) is left for the next minute.
  select array_agg(c.id) into v_ids
  from (
    select e.id
    from public.dose_events as e
    cross join lateral (
      select public.dose_effective_state(
        e.state, false, e.opens_at, e.overdue_at, e.missed_at,
        e.missed_marked_at) as now_state
    ) as t
    where e.current_record_id is null
      -- A dose can also be stored as missed with no stamp, after a void.
      and (e.state in ('scheduled', 'due', 'overdue')
        or (e.state = 'missed' and e.missed_marked_at is null))
      and (t.now_state <> e.state
        or (t.now_state = 'overdue' and e.overdue_marked_at is null)
        or (t.now_state = 'missed' and e.missed_marked_at is null))
    order by e.id
    for update of e skip locked
  ) as c;

  -- A new statement, which repeats current_record_id is null, so a record made
  -- a moment earlier is never overwritten (DATABASE_SCHEMA 5.4).
  for v_changed in
    update public.dose_events as e
    set state = m.now_state,
        overdue_marked_at = case
          when m.now_state = 'overdue' then coalesce(e.overdue_marked_at, now())
          else e.overdue_marked_at
        end,
        missed_marked_at = case
          when m.now_state = 'missed' then coalesce(e.missed_marked_at, now())
          else e.missed_marked_at
        end,
        updated_at = now()
    from (
      -- The values from before this update.
      select b.id,
             public.dose_effective_state(
               b.state, false, b.opens_at, b.overdue_at, b.missed_at,
               b.missed_marked_at) as now_state,
             b.overdue_marked_at is null as had_no_overdue_stamp,
             b.missed_marked_at is null as had_no_missed_stamp
      from public.dose_events as b
      where b.id = any (v_ids)
    ) as m
    where e.id = m.id
      and e.current_record_id is null
      and e.state <> 'cancelled'
    returning e.id,
      m.now_state = 'overdue' and m.had_no_overdue_stamp as newly_overdue,
      m.now_state = 'missed' and m.had_no_missed_stamp as newly_missed
  loop
    v_count := v_count + 1;
    -- The system sets these, so the rows name no person.
    if v_changed.newly_overdue then
      perform public.write_audit(
        null, 'dose.overdue', 'dose_event', v_changed.id);
    end if;
    if v_changed.newly_missed then
      perform public.write_audit(
        null, 'dose.missed', 'dose_event', v_changed.id);
    end if;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.advance_dose_states()
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Every minute (DATABASE_SCHEMA 5.4). Only the state part for now: the
-- notification tasks add their calls to this job. pg_cron exists already.
-- ---------------------------------------------------------------------------

select cron.schedule(
  'tick_minute', '* * * * *',
  'select public.advance_dose_states()');
