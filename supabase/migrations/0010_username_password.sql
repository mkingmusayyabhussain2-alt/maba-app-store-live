-- MABA App Store — username/password auth, OTP one-time (0010)
-- Neon SQL Editor mein chalao. Idempotent hai — dobara chalana safe hai.
--
-- Owner ka naya rule: OTP sirf aik baar (account banane ya purane
-- account par username/password set karne ke liye), 2 OTP ke baad
-- 5 minute ka wait. Us ke baad login SIRF unique username + password
-- se hota hai — email/OTP login band.
--
-- profiles.username / password_hash migration 0004 mein ban chuke hain;
-- yahan sirf yakeeni banaya gaya hai ke woh maujood hain (agar 0004
-- kabhi na chala ho to bhi ye migration sab theek kar de gi).
-- Password sirf bcrypt hash mein store hota hai, plaintext kabhi nahi.

alter table public.profiles
  add column if not exists username text;
alter table public.profiles
  add column if not exists password_hash text;
create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null;

-- OTP bhejne ka record — "2 OTP ke baad 5 minute wait" wala rule isi
-- se chalta hai (verification_codes verify hone par delete ho jate
-- hain, is liye bhejne ki ginati alag table mein hai).
-- Sirf email + waqt; code yahan store NAHI hota.
create table if not exists public.otp_sends (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  sent_at timestamptz not null default now()
);
create index if not exists otp_sends_email_sent_idx
  on public.otp_sends (email, sent_at desc);
alter table public.otp_sends disable row level security;
