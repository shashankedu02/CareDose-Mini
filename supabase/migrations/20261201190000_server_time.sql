-- Server time (T-011): lets the app notice a wrong phone clock (M09, TC-S-06).
-- Contract: docs/API_DOCUMENTATION.md section 2. It reads and writes no table
-- itself, so there is no audit row.

create function public.get_server_time()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if not public.is_active_staff() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only active staff can read the server time.';
  end if;

  -- jsonb writes the time as ISO 8601 with its offset. The time zone is the one
  -- schedules are read in (CLAUDE.md section 3), not the session's setting.
  return jsonb_build_object('now', now(), 'timezone', 'Asia/Kolkata');
end;
$$;

-- Callable by signed-in users only; the function checks activity (D-037).
revoke execute on function public.get_server_time()
  from public, anon, authenticated, service_role;
grant execute on function public.get_server_time() to authenticated;
