-- dose_records also refuses TRUNCATE (D-058), the same way as audit_log.
-- Contract: docs/DATABASE_SCHEMA.md section 4.

-- A row trigger does not fire for TRUNCATE, so it needs its own. It also stops
-- a truncate of another table that cascades to this one.
create trigger dose_records_forbid_truncate
  before truncate on public.dose_records
  for each statement execute function public.forbid_update_delete();
