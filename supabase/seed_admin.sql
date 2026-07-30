-- ============================================================================
-- Grant an existing auth user admin access.
-- 1. First create the user in the Supabase dashboard:
--      Authentication → Users → Add user  (set an email + password)
-- 2. Then edit the email below and run this in the SQL editor.
-- A user with no profiles row cannot see any data (enforced by RLS).
-- ============================================================================
insert into profiles (id, full_name, role)
select id, 'Admin', 'admin'
from auth.users
where email = 'CHANGE-ME@example.com'
on conflict (id) do update set role = 'admin';
