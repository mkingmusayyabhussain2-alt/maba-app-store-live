-- MABA App Store — app screenshots + update rows (0006_screenshots_and_updates.sql)
-- Run in the Neon SQL editor BEFORE deploying the code that uses these
-- columns (the new /api/release, /api/apps/mine and admin approve routes
-- all read/write them — deploy se pehle ye migration chalana zaroori hai).
--
-- - apps.screenshots: jsonb array of public Blob URLs. Har app ke liye
--   EXACTLY 3 screenshots hote hain (submit karte waqt zaroori).
-- - apps.replaces_id: aik update row ke liye — woh LIVE app jisay ye
--   update approve hote hi replace karegi. Pehli submission par NULL.
--   Approve route transaction mein pehle nayi row ko approved karta hai,
--   phir purani row delete karta hai, phir replaces_id NULL kar deta hai.
--
-- Backfill: purani apps (screenshots se pehle submit hui) ke screenshots
-- [] rehte hain — developer "Meri Apps" se update bhej kar 3 screenshots
-- add kar sakta hai. Koi data delete nahi hota.

alter table public.apps
  add column if not exists screenshots jsonb not null default '[]'::jsonb;

alter table public.apps
  add column if not exists replaces_id uuid references public.apps(id) on delete set null;

create index if not exists apps_replaces_idx on public.apps (replaces_id);
