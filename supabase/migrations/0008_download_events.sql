-- MABA App Store — download hisaab / tracking (0008_download_events.sql)
-- Run in the Neon SQL editor BEFORE (ya deploy ke saath) — tracking code
-- is table mein likhta hai; table na ho to bhi download kabhi nahi
-- rukta (endpoint insert ko try/catch mein rakhta hai), lekin hisaab
-- tabhi bane ga jab ye migration chal chuki ho.
--
-- download_events: har download/install ka aik record, owner ke
-- "Downloads ka hisaab" ke liye.
-- - source: 'download-site' (website se store APK download) ya
--   'store-install' (store ke andar kisi app ka download mukammal).
-- - package: store-install par app ka package name (submitted app ka
--   package_name na ho to us ki id); download-site par NULL.
-- - country: Vercel ke x-vercel-ip-country header se ISO alpha-2 code,
--   maloom na ho to NULL. Koi IP address ya personal data store
--   NAHI hota — sirf ginati ke liye hai.
--
-- Backfill: koi nahi — hisaab migration chalne ke baad se shuru hota hai.

create table if not exists public.download_events (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('download-site', 'store-install')),
  package text,
  country text,
  created_at timestamptz not null default now()
);

create index if not exists download_events_source_created_idx
  on public.download_events (source, created_at desc);

create index if not exists download_events_package_idx
  on public.download_events (package);

alter table public.download_events disable row level security;
