-- MABA App Store — active users + download device link (0009_active_users.sql)
-- Run in the Neon SQL editor. Idempotent: dobara chalane par bhi safe hai.
--
-- active_events: store khulne par har device ka aik anonymous ping
-- (session mein aik dafa). Sirf ginati ke liye hai ke kitne log
-- app par active hain — koi naam, email, IP ya personal data
-- store NAHI hota. device_id browser/app ke localStorage mein bana
-- hua random UUID hai, kisi shakhs se link nahi hota.
-- - platform: 'apk' (MABA app ke andar) ya 'browser'.
-- - country: Vercel ke x-vercel-ip-country header se ISO alpha-2
--   code, maloom na ho to NULL.
--
-- download_events.device_id: store ke andar ke install ko usi
-- anonymous device se jodne ke liye (optional, purani rows NULL).
--
-- Backfill: koi nahi — active ginati migration + deploy ke baad
-- se shuru hoti hai.

create table if not exists public.active_events (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  platform text not null check (platform in ('apk', 'browser')),
  country text,
  created_at timestamptz not null default now()
);

create index if not exists active_events_created_idx
  on public.active_events (created_at desc);

create index if not exists active_events_device_created_idx
  on public.active_events (device_id, created_at desc);

alter table public.active_events disable row level security;

alter table public.download_events
  add column if not exists device_id text;

create index if not exists download_events_device_idx
  on public.download_events (device_id);
