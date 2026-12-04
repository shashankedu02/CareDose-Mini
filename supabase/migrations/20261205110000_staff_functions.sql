-- Staff accounts (T-030): create_staff_profile, set_staff_active and
-- complete_password_change.
-- Contract: docs/DATABASE_SCHEMA.md 3.3 and 7; docs/API_DOCUMENTATION.md
-- sections 3, 4.2 and 5.1. Choices: D-023, D-037, D-081.
-- No function deletes a staff profile: what a person recorded keeps their name.

-- ---------------------------------------------------------------------------
-- create_staff_profile: called only by the admin-create-staff Edge Function,
-- after it has made the sign-in account. It checks the acting admin again.
-- ---------------------------------------------------------------------------

create function public.create_staff_profile(
  p_user_id uuid,
  p_full_name text,
  -- Text, not the enum: a bad value must give VALIDATION_FAILED, not a raw error.
  p_role text,
  p_actor uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_full_name, E' \t\r\n');
begin
  if not exists (
       select 1 from public.staff_profiles as s
        where s.id = p_actor and s.active
          and s.role = 'admin'::public.user_role) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active admin can add staff.';
  end if;

  if p_user_id is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_user_id: required.';
  end if;
  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_full_name: use 2 to 100 characters.';
  end if;
  if p_role is null or not exists (
       select 1 from unnest(enum_range(null::public.user_role)) as r (value)
        where r.value::text = p_role) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_role: caregiver, supervisor or admin.';
  end if;

  insert into public.staff_profiles (id, full_name, role)
  values (p_user_id, v_name, p_role::public.user_role);

  -- No name: audit details hold ids and codes only.
  perform public.write_audit(
    p_actor, 'staff.created', 'staff', p_user_id,
    jsonb_build_object('role', p_role));

  return jsonb_build_object('ok', true, 'staff_id', p_user_id);
exception
  when unique_violation or foreign_key_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_user_id: not a new sign-in account.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The staff details are not valid.';
end;
$$;

-- Service role only (D-037).
revoke execute on function
  public.create_staff_profile(uuid, text, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.create_staff_profile(uuid, text, text, uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- set_staff_active: an admin switches another person off or on again.
-- ---------------------------------------------------------------------------

create function public.set_staff_active(
  p_staff_id uuid,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_was boolean;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  -- One change of staff at a time. The role is read after the wait, so two
  -- admins cannot switch each other off and leave no admin.
  perform pg_advisory_xact_lock(hashtextextended('staff_maintenance', 0));

  if public.current_staff_role()
     is distinct from 'admin'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active admin can change staff.';
  end if;
  v_caller := public.current_staff_id();

  if p_active is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_active: say whether the person is active.';
  end if;
  if p_staff_id = v_caller and not p_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_staff_id: you cannot deactivate yourself.';
  end if;

  select s.active into v_was
  from public.staff_profiles as s
  where s.id = p_staff_id
  for no key update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No staff member has this id.';
  end if;

  update public.staff_profiles as s
  set active = p_active
  where s.id = p_staff_id;

  perform public.write_audit(
    v_caller, 'staff.updated', 'staff', p_staff_id,
    jsonb_build_object('active', p_active, 'active_changed', v_was <> p_active));

  return jsonb_build_object('ok', true, 'staff_id', p_staff_id);
end;
$$;

revoke execute on function public.set_staff_active(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_staff_active(uuid, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- complete_password_change: the caller has set a new password through Auth.
-- A screen control only: the server does not enforce it (D-023).
-- ---------------------------------------------------------------------------

create function public.complete_password_change()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  v_caller := public.current_staff_id();
  if v_caller is null then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only active staff can do this.';
  end if;

  update public.staff_profiles as s
  set must_change_password = false
  where s.id = v_caller;

  perform public.write_audit(
    v_caller, 'staff.updated', 'staff', v_caller,
    jsonb_build_object('password_changed', true));

  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.complete_password_change()
  from public, anon, authenticated, service_role;
grant execute on function public.complete_password_change()
  to authenticated;
