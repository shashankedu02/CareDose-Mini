-- Foundation (T-007): staff, home settings, round times and the audit log.
-- Contract: docs/DATABASE_SCHEMA.md. Choices not spelled out there: DECISIONS D-034, D-037.
-- No extension is created: gen_random_uuid() is built into Postgres 13 and later.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('caregiver', 'supervisor', 'admin');

-- ---------------------------------------------------------------------------
-- Tables (parents first). RLS is on from the start; policies follow the helpers.
-- ---------------------------------------------------------------------------

create table public.staff_profiles (
  id uuid primary key references auth.users (id),
  -- 2 to 100 characters once spaces, tabs and line breaks are trimmed from the
  -- ends, and at most 200 as stored.
  full_name text not null
    constraint staff_profiles_full_name_length
    check (
      char_length(btrim(full_name, E' \t\r\n')) between 2 and 100
      and char_length(full_name) <= 200
    ),
  role public.user_role not null,
  active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.staff_profiles enable row level security;

create table public.app_settings (
  id smallint primary key
    constraint app_settings_single_row check (id = 1),
  home_name text not null
    constraint app_settings_home_name_valid
    check (btrim(home_name, E' \t\r\n') <> '' and char_length(home_name) <= 200),
  is_demo boolean not null default true,
  early_record_minutes integer not null default 60
    constraint app_settings_early_record_minutes_min check (early_record_minutes >= 1),
  notify_before_minutes integer not null default 10
    constraint app_settings_notify_before_minutes_min check (notify_before_minutes >= 1),
  overdue_after_minutes integer not null default 30
    constraint app_settings_overdue_after_minutes_min check (overdue_after_minutes >= 1),
  missed_after_minutes integer not null default 120
    constraint app_settings_missed_after_minutes_min check (missed_after_minutes >= 1),
  late_entry_limit_hours integer not null default 12
    constraint app_settings_late_entry_limit_range
    check (late_entry_limit_hours between 1 and 72),
  event_horizon_hours integer not null default 48
    constraint app_settings_event_horizon_range
    check (event_horizon_hours between 24 and 96),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff_profiles (id),
  constraint app_settings_missed_after_overdue
    check (missed_after_minutes > overdue_after_minutes)
);
alter table public.app_settings enable row level security;

create table public.round_slots (
  id uuid primary key default gen_random_uuid(),
  label text not null
    constraint round_slots_label_valid
    check (btrim(label, E' \t\r\n') <> '' and char_length(label) <= 200),
  -- Read as Asia/Kolkata. Postgres also accepts '24:00', which would move a dose
  -- to the next day, and seconds, which the screens would not show.
  slot_time time not null
    constraint round_slots_slot_time_whole_minute
    check (slot_time < time '24:00' and extract(second from slot_time) = 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.round_slots enable row level security;

create unique index round_slots_one_active_per_time
  on public.round_slots (slot_time) where active;

-- actor_id has no foreign key: it is null for system jobs, and an audit row
-- must never depend on another row still being there.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb
);
alter table public.audit_log enable row level security;

-- ---------------------------------------------------------------------------
-- Table privileges: read only for signed-in staff, nothing for anyone else.
-- Supabase's default grants differ between projects, so revoke first. The
-- service role gets no table or sequence privilege at all (D-037).
-- ---------------------------------------------------------------------------

revoke all on table
  public.staff_profiles, public.app_settings, public.round_slots, public.audit_log
  from public, anon, authenticated, service_role;

revoke insert, update, delete, truncate on all tables in schema public
  from anon, authenticated;

grant select on table
  public.staff_profiles, public.app_settings, public.round_slots, public.audit_log
  to authenticated;

-- Nor may anyone but the owner use the audit log's identity sequence.
revoke all on sequence public.audit_log_id_seq
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers used by RLS and views. Security definer, so reading staff_profiles
-- here does not recurse into its own policy. They answer only about the caller,
-- and give nothing for a caller who is not active staff.
-- ---------------------------------------------------------------------------

create function public.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.staff_profiles as s
  where s.id = (select auth.uid()) and s.active
$$;

create function public.current_staff_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
  from public.staff_profiles as s
  where s.id = (select auth.uid()) and s.active
$$;

create function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_profiles as s
    where s.id = (select auth.uid()) and s.active
  )
$$;

revoke execute on function
  public.current_staff_id(), public.current_staff_role(), public.is_active_staff()
  from public, anon, service_role;

grant execute on function
  public.current_staff_id(), public.current_staff_role(), public.is_active_staff()
  to authenticated;

-- ---------------------------------------------------------------------------
-- Internal functions: no client role, and not the service role, may call them.
-- ---------------------------------------------------------------------------

create function public.write_audit(
  p_actor uuid,
  p_action text,
  p_entity text,
  p_entity_id uuid,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Callers pass ids and codes only, never resident or medicine names.
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (p_actor, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

create function public.forbid_update_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = 'APPEND_ONLY',
    detail = 'Rows in this table cannot be changed or deleted.';
end;
$$;

revoke execute on function
  public.write_audit(uuid, text, text, uuid, jsonb), public.forbid_update_delete()
  from public, anon, authenticated, service_role;

create trigger audit_log_forbid_update_delete
  before update or delete on public.audit_log
  for each row execute function public.forbid_update_delete();

-- A row trigger does not fire for TRUNCATE, so it needs its own.
create trigger audit_log_forbid_truncate
  before truncate on public.audit_log
  for each statement execute function public.forbid_update_delete();

-- ---------------------------------------------------------------------------
-- Row Level Security (DATABASE_SCHEMA section 7). Select policies only.
-- ---------------------------------------------------------------------------

create policy app_settings_select on public.app_settings
  for select to authenticated
  using (public.is_active_staff());

create policy round_slots_select on public.round_slots
  for select to authenticated
  using (public.is_active_staff());

-- Caregivers see their own row; supervisors and admins see all.
-- Both helpers give null for anyone who is not active staff.
create policy staff_profiles_select on public.staff_profiles
  for select to authenticated
  using (
    id = public.current_staff_id()
    or public.current_staff_role() in
      ('supervisor'::public.user_role, 'admin'::public.user_role)
  );

create policy audit_log_select on public.audit_log
  for select to authenticated
  using (public.current_staff_role() = 'admin'::public.user_role);

-- ---------------------------------------------------------------------------
-- Names for display. Owner-run on purpose, so that every active staff member
-- can see who recorded a dose without reading staff_profiles. It is a simple
-- single-table view, which Postgres can write through, so the revoke below is
-- what stops anyone renaming a colleague through it.
-- security_barrier stops a caller's own conditions running before the filter.
-- ---------------------------------------------------------------------------

create view public.v_staff_names
with (security_invoker = false, security_barrier = true)
as
  select s.id, s.full_name
  from public.staff_profiles as s
  where public.is_active_staff();

revoke all on public.v_staff_names from public, anon, authenticated, service_role;
grant select on public.v_staff_names to authenticated;
