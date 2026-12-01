-- Residents (T-012): the table and the two functions that write it.
-- Contract: docs/DATABASE_SCHEMA.md 3.4 and docs/API_DOCUMENTATION.md section 3.
-- Choices not spelled out there: DECISIONS D-039.

-- ---------------------------------------------------------------------------
-- Table. Residents are data, not users.
-- ---------------------------------------------------------------------------

create table public.residents (
  id uuid primary key default gen_random_uuid(),
  -- 2 to 100 characters, of which at least 2 remain once spaces, tabs and line
  -- breaks are trimmed from the ends.
  display_name text not null
    constraint residents_display_name_length
    check (
      char_length(display_name) <= 100
      and char_length(btrim(display_name, E' \t\r\n')) >= 2
    ),
  room text,
  -- Shown as plain text for people to read. No code may interpret it (FR-05).
  allergy_note text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null references public.staff_profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.residents enable row level security;

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on table public.residents
  from public, anon, authenticated, service_role;
grant select on table public.residents to authenticated;

create policy residents_select on public.residents
  for select to authenticated
  using (public.is_active_staff());

-- ---------------------------------------------------------------------------
-- Functions. Order of checks: signed in, active supervisor, valid input.
-- Audit rows carry ids and codes only, never a name, room or note.
-- ---------------------------------------------------------------------------

create function public.create_resident(
  p_display_name text,
  p_room text,
  p_allergy_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_name text := btrim(p_display_name, E' \t\r\n');
  v_resident_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  -- Both helpers give null for anyone who is not active staff.
  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can add a resident.';
  end if;
  v_caller := public.current_staff_id();

  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_display_name: use 2 to 100 characters.';
  end if;

  insert into public.residents (display_name, room, allergy_note, created_by)
  values (
    v_name,
    nullif(btrim(p_room, E' \t\r\n'), ''),
    -- The note is stored exactly as written; only a blank one becomes null.
    case when btrim(p_allergy_note, E' \t\r\n') = '' then null
         else p_allergy_note end,
    v_caller
  )
  returning id into v_resident_id;

  perform public.write_audit(
    v_caller, 'resident.created', 'resident', v_resident_id);

  return jsonb_build_object('ok', true, 'resident_id', v_resident_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The resident details are not valid.';
end;
$$;

create function public.update_resident(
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

  -- No dose events exist yet. T-022 adds the event hooks HERE, inside this
  -- transaction and under the lock taken above: when v_active_changes and not
  -- p_active, cancel the resident's events (m05_cancel_events, reason
  -- 'resident_inactive'); when v_active_changes and p_active, call
  -- m05_generate_events.

  perform public.write_audit(
    v_caller, 'resident.updated', 'resident', p_resident_id,
    jsonb_build_object('active_changed', v_active_changes, 'active', p_active));

  return jsonb_build_object('ok', true, 'resident_id', p_resident_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The resident details are not valid.';
end;
$$;

-- Callable by signed-in users only; the functions check role and activity.
revoke execute on function
  public.create_resident(text, text, text),
  public.update_resident(uuid, text, text, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.create_resident(text, text, text),
  public.update_resident(uuid, text, text, text, boolean)
  to authenticated;
