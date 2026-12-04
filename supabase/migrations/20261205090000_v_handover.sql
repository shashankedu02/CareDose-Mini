-- v_handover (T-028 part, SC-07, FR-23): the doses to hand over.
-- Contract: docs/DATABASE_SCHEMA.md section 6; docs/DATA_FLOW.md section 5.
-- Choices: D-077, D-079.

-- ---------------------------------------------------------------------------
-- Rows of v_dose_board whose recording has opened, with a dose time in the last
-- 24 hours, that are due, overdue or missed with no valid record, or were
-- recorded after being Missed. "Recorded after being Missed" goes by the dose's
-- Missed mark as well as by the standing record: a correction of a late entry is
-- not itself late, and must not take the dose off this list (D-079).
-- It runs with the caller's rights, like the view it reads.
-- ---------------------------------------------------------------------------

create view public.v_handover
with (security_invoker = true)
as
select b.*
from public.v_dose_board as b
where b.opens_at <= now()
  and b.scheduled_at >= now() - interval '24 hours'
  and (
    b.effective_state in ('due', 'overdue', 'missed')
    or (b.effective_state = 'recorded'
        and (b.recorded_after_missed or b.missed_marked_at is not null))
  );

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on public.v_handover
  from public, anon, authenticated, service_role;
grant select on public.v_handover to authenticated;
