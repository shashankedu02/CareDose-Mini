-- Push subscriptions (T-023, the subscription part only): which browsers a staff
-- member has asked to be notified on.
-- Contract: docs/DATABASE_SCHEMA.md 3.9 and 7; docs/API_DOCUMENTATION.md
-- section 3. Choices: D-037, D-082.
-- Nothing is sent from here. The notification log, the planner and the sender
-- come with the rest of T-023 and T-024.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff_profiles (id),
  -- The push service's address for one browser. Whoever has it, with the keys,
  -- can be notified: it is read only by its owner.
  endpoint text not null
    constraint push_subscriptions_endpoint_valid
    check (endpoint like 'https://%' and char_length(endpoint) <= 2000),
  p256dh text not null
    constraint push_subscriptions_p256dh_valid
    check (p256dh <> '' and char_length(p256dh) <= 200),
  auth text not null
    constraint push_subscriptions_auth_valid
    check (auth <> '' and char_length(auth) <= 200),
  user_agent text
    constraint push_subscriptions_user_agent_length
    check (char_length(user_agent) <= 500),
  created_at timestamptz not null default now(),
  -- Set by the sender, which does not exist yet (D-037).
  last_success_at timestamptz,
  -- Set when the push service says the subscription is gone.
  disabled_at timestamptz
);
alter table public.push_subscriptions enable row level security;

create unique index push_subscriptions_endpoint
  on public.push_subscriptions (endpoint);
create index push_subscriptions_staff
  on public.push_subscriptions (staff_id);

-- Read only; nothing for anyone else (D-037).
revoke all on table public.push_subscriptions
  from public, anon, authenticated, service_role;
grant select on table public.push_subscriptions to authenticated;

-- Each active staff member sees their own rows and no others, whatever their
-- role (DATABASE_SCHEMA section 7).
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated
  using (staff_id = (select public.current_staff_id()));

-- ---------------------------------------------------------------------------
-- save_push_subscription: registers the caller's browser, or renews it. A
-- browser has one subscription, so a shared phone's goes to whoever registered
-- it last.
-- ---------------------------------------------------------------------------

create function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;
  v_caller := public.current_staff_id();
  if v_caller is null then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only active staff can register for notifications.';
  end if;

  if p_endpoint is null or p_endpoint not like 'https://%'
     or char_length(p_endpoint) > 2000 or p_endpoint ~ '\s' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_endpoint: an https address, at most 2000 characters.';
  end if;
  if p_p256dh is null or p_p256dh = '' or char_length(p_p256dh) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_p256dh: required, at most 200 characters.';
  end if;
  if p_auth is null or p_auth = '' or char_length(p_auth) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_auth: required, at most 200 characters.';
  end if;

  insert into public.push_subscriptions as s (
    staff_id, endpoint, p256dh, auth, user_agent)
  values (v_caller, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 500))
  on conflict (endpoint) do update
    set staff_id = excluded.staff_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        -- Another person's history of this browser is not the caller's.
        last_success_at = case
          when s.staff_id = excluded.staff_id then s.last_success_at
        end,
        disabled_at = null
  returning s.id into v_id;

  -- No address and no key: audit details hold ids and codes only.
  perform public.write_audit(
    v_caller, 'push.subscribed', 'push_subscription', v_id);

  return jsonb_build_object('ok', true, 'subscription_id', v_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The subscription is not valid.';
end;
$$;

revoke execute on function
  public.save_push_subscription(text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.save_push_subscription(text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- remove_push_subscription: the caller's own, for this browser. Asking again,
-- or for one that is not theirs, removes nothing and is not an error.
-- ---------------------------------------------------------------------------

create function public.remove_push_subscription(p_endpoint text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;
  v_caller := public.current_staff_id();
  if v_caller is null then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only active staff can change notifications.';
  end if;

  delete from public.push_subscriptions as s
  where s.endpoint = p_endpoint and s.staff_id = v_caller
  returning s.id into v_id;

  if v_id is not null then
    perform public.write_audit(
      v_caller, 'push.unsubscribed', 'push_subscription', v_id);
  end if;

  return jsonb_build_object('ok', true, 'removed', v_id is not null);
end;
$$;

revoke execute on function public.remove_push_subscription(text)
  from public, anon, authenticated, service_role;
grant execute on function public.remove_push_subscription(text)
  to authenticated;
