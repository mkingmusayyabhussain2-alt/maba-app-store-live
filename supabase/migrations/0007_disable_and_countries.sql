-- MABA App Store — disable live apps + country availability (0007_disable_and_countries.sql)
-- Run in the Neon SQL editor BEFORE deploying the code that uses these
-- columns/tables (public routes filter disabled/blocked apps, admin routes
-- write them — deploy se pehle ye migration chalana zaroori hai).
--
-- - apps.package_name: submitted app ka Android package name (optional,
--   release form se aata hai). Country control aur package block isi key
--   par hota hai; package na ho to app ki id key banti hai.
-- - apps.disabled_note: owner ne live app kyun band ki (band karne ki
--   wajah) — "Meri Apps" mein developer ko dikhti hai.
-- - apps.status 'disabled': band ki hui live app — public store se gayab,
--   sirf owner wapas enable kar sakta hai.
-- - blocked_packages: F-Droid package names jo store se band hain (owner
--   block karta hai) — poori catalog se gayab ho jate hain.
-- - app_countries: har package/id key ke liye allowed countries ki list
--   (jsonb array of ISO alpha-2 codes). Row na ho ya list khaali ho to
--   har mulk mein available.
--
-- Backfill: koi nahi — purani apps ka package_name NULL rehta hai (un ki
-- key un ki id hai), aur koi app pehle se disabled ya blocked nahi hoti.

alter table public.apps
  add column if not exists package_name text;

alter table public.apps
  add column if not exists disabled_note text;

alter table public.apps
  drop constraint if exists apps_status_check;

alter table public.apps
  add constraint apps_status_check
  check (status in ('pending', 'approved', 'rejected', 'disabled'));

create table if not exists public.blocked_packages (
  package text primary key,
  reason text not null,
  blocked_by text,
  blocked_at timestamptz not null default now()
);

create table if not exists public.app_countries (
  package text primary key,
  allowed_countries jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
