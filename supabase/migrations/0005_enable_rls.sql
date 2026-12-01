-- 0005_enable_rls.sql
--
-- Supabase security advisor warning (email 25 Nov 2026, issues as of
-- 22 Nov 2026): tables are publicly accessible because Row Level Security
-- was OFF on every table (set that way in 0001/0004, "by design").
--
-- What this does: enables RLS on all 7 tables WITHOUT creating any
-- policy. With RLS on and no policy, anon/authenticated roles get
-- NOTHING through the API -- no reads, no writes.
--
-- Why nothing breaks: every query in the store and review apps runs
-- server-side with the service-role key, and service_role BYPASSES RLS
-- entirely. The anon client (getAnonClient) is never called anywhere.
-- Verified 25 Nov 2026: neither site ships the anon key in its browser
-- code, and PostgREST already refuses key-less requests -- this fix
-- closes the remaining hole if the anon key ever leaks.
--
-- Run once in the Supabase dashboard SQL editor (project
-- yftmjuasknwblkgexhmp). No data changes. Safe to re-run.

alter table public.profiles enable row level security;
alter table public.verification_codes enable row level security;
alter table public.burned_emails enable row level security;
alter table public.apps enable row level security;
alter table public.sessions enable row level security;
alter table public.login_attempts enable row level security;
alter table public.appeals enable row level security;
