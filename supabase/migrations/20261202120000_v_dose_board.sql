-- v_dose_board (T-019): the Today list and the record sheet.
-- Contract: docs/DATABASE_SCHEMA.md section 6; docs/API_DOCUMENTATION.md
-- section 2. Choices: D-068 and D-069.

-- ---------------------------------------------------------------------------
-- One row for each dose that is not cancelled. It runs with the caller's
-- rights, so row level security on every table applies; only the staff names
-- come from the owner-run v_staff_names.
-- effective_state is the one formula at the time of the read. The outcome,
-- recorder and quantity come from the valid record only: they are empty for an
-- unrecorded dose, also for one whose record was voided.
-- ---------------------------------------------------------------------------

create view public.v_dose_board
with (security_invoker = true)
as
select
  e.id as dose_event_id,
  e.local_date,
  e.scheduled_at,
  e.opens_at,
  e.round_slot_id,
  -- From the dose, never the live round time: renaming one changes no dose.
  e.slot_label,
  e.resident_id,
  res.display_name,
  res.room,
  res.allergy_note,
  e.prescription_id,
  p.status as prescription_status,
  p.stop_effective_on as prescription_stop_effective_on,
  p.medicine_name,
  p.strength_text,
  p.instruction_note,
  e.planned_quantity,
  e.dose_unit,
  public.dose_effective_state(
    e.state, e.current_record_id is not null, e.opens_at, e.overdue_at,
    e.missed_at, e.missed_marked_at) as effective_state,
  -- The latest record, also when it is a void.
  head.id as head_record_id,
  head.entry_type as head_entry_type,
  exists (
    select 1 from public.dose_records as v
     where v.dose_event_id = e.id and v.entry_type = 'void'
  ) as has_voided_record,
  valid.outcome,
  valid.quantity_given,
  valid.quantity_differs,
  who.full_name as recorded_by_name,
  valid.recorded_at,
  valid.recorded_after_missed,
  e.missed_marked_at
from public.dose_events as e
join public.residents as res on res.id = e.resident_id
join public.prescriptions as p on p.id = e.prescription_id
left join lateral (
  select h.id, h.entry_type
    from public.dose_records as h
   where h.dose_event_id = e.id
   order by h.sequence_no desc
   limit 1
) as head on true
left join public.dose_records as valid on valid.id = e.current_record_id
left join public.v_staff_names as who on who.id = valid.recorded_by
where e.state <> 'cancelled';

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on public.v_dose_board
  from public, anon, authenticated, service_role;
grant select on public.v_dose_board to authenticated;
