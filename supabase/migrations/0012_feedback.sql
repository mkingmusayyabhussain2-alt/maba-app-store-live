-- MABA App Store — review / feedback system (0012_feedback.sql)
-- Run in the Neon SQL editor BEFORE (ya deploy ke saath) — feedback
-- form is table mein likhta hai; table na ho to form error dikhaye ga
-- (koi fake "ho gaya" nahi), aur admin Reviews section khaali aayegi.
--
-- feedback: store se aaya har review / masla / darkhwast / suggestion.
-- - type: 'review' | 'problem' | 'request' | 'suggestion'
-- - rating: 1-5 stars (sirf review par, optional — warna NULL)
-- - profile_email / username: login user ho to snapshot; guest ho to
--   NULL aur guest_name mein jo naam likha ho (optional).
-- - country: Vercel ke x-vercel-ip-country header se ISO alpha-2 code,
--   maloom na ho to NULL.
-- - ip_hash: sirf spam rate-limit ginne ke liye SHA-256 hash —
--   asal IP address store NAHI hota.
-- - status: 'new' (naya, owner ne nahi parha) | 'read' (parh liya).
--
-- Backfill: koi nahi — feedback migration chalne ke baad se aayega.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('review', 'problem', 'request', 'suggestion')),
  rating smallint check (rating is null or (rating >= 1 and rating <= 5)),
  message text not null,
  profile_email text,
  username text,
  guest_name text,
  country text,
  ip_hash text,
  status text not null default 'new' check (status in ('new', 'read')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists feedback_status_created_idx
  on public.feedback (status, created_at desc);

create index if not exists feedback_ip_hash_created_idx
  on public.feedback (ip_hash, created_at desc);

alter table public.feedback disable row level security;
