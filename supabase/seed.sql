-- =============================================================================
-- DEMO SEED FOR LOCAL AND CI STACKS ONLY (D-038).
--
-- NEVER RUN THIS AGAINST A HOSTED PROJECT: not in the SQL editor, not with
-- `db push --include-seed`, not in any other way. It creates sign-in accounts
-- whose passwords are written below, in a public repository.
--
-- Everything here is made up. Emails use the reserved domain example.test.
-- It is safe to run twice: existing rows are left as they are.
-- The settings row comes from a migration, not from here.
-- =============================================================================

-- Backstop only: it cannot recognise a new, empty hosted project.
do $$
begin
  if exists (select 1 from public.app_settings where not is_demo)
     or exists (
       select 1 from auth.users
       where email is null or email not like '%@example.test')
  then
    raise exception
      'seed.sql is for local and CI stacks only (D-038): this database holds other data';
  end if;
end
$$;

-- Three demo sign-ins, one per role. The empty token strings are there because
-- Supabase Auth cannot read an account that has NULL in those columns.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000'::uuid, demo.id, 'authenticated',
  'authenticated', demo.email,
  extensions.crypt(demo.password, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', ''
from (
  values
    ('00000000-0000-4000-9000-000000000001'::uuid,
     'caregiver@example.test', 'demo-only-caregiver'),
    ('00000000-0000-4000-9000-000000000002'::uuid,
     'supervisor@example.test', 'demo-only-supervisor'),
    ('00000000-0000-4000-9000-000000000003'::uuid,
     'admin@example.test', 'demo-only-admin')
) as demo (id, email, password)
on conflict do nothing;

-- Email sign-in also needs an identity for each account.
insert into auth.identities (
  id, user_id, provider_id, provider, identity_data,
  last_sign_in_at, created_at, updated_at
)
select
  u.id, u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users as u
where u.id in (
  '00000000-0000-4000-9000-000000000001',
  '00000000-0000-4000-9000-000000000002',
  '00000000-0000-4000-9000-000000000003')
on conflict do nothing;

insert into public.staff_profiles (id, full_name, role)
values
  ('00000000-0000-4000-9000-000000000001', 'DEMO Caregiver', 'caregiver'),
  ('00000000-0000-4000-9000-000000000002', 'DEMO Supervisor', 'supervisor'),
  ('00000000-0000-4000-9000-000000000003', 'DEMO Admin', 'admin')
on conflict (id) do nothing;

-- Round times in Asia/Kolkata. The medical reviewer has yet to confirm them.
insert into public.round_slots (id, label, slot_time, sort_order)
values
  ('00000000-0000-4000-9000-000000000101', 'Morning (DEMO)', '08:00', 1),
  ('00000000-0000-4000-9000-000000000102', 'Afternoon (DEMO)', '13:00', 2),
  ('00000000-0000-4000-9000-000000000103', 'Evening (DEMO)', '20:00', 3)
on conflict do nothing;
