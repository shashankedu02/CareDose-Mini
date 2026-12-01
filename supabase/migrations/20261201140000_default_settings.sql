-- The single settings row (T-009, D-038). It comes from a migration because the
-- seed never runs on a hosted project. Every value not named here is the
-- column default from the foundation migration. An existing row is left alone.

insert into public.app_settings (id, home_name)
values (1, 'DEMO Home')
on conflict (id) do nothing;
