-- MABA App Store — 4 ghalat password par auto-ban (0011_auto_ban.sql)
-- Neon SQL Editor mein chalao. Idempotent hai — dobara chalana safe hai.
--
-- Owner ka naya rule: user 4 dafa lagataar ghalat password lagaye to
-- account khud-ba-khud band ho jata hai (status='banned', ban_until
-- NULL — matlab muddat khatam hone par khud nahi khulta). Account
-- sirf tab khulta hai jab owner admin app se "Account kholo" kare ya
-- appeal approve kare. Band account appeal bhej sakta hai taake owner
-- ko pata chal sake.
--
-- failed_login_count: lagataar ghalat password ki ginati. Sahi
-- password lagte hi 0 ho jati hai. Auto-ban lagte hi bhi 0 (taake
-- account khulne ke baad user ko poori 4 koshishein dobara milen).
-- auto_banned: ye ban system ne khud lagaya tha (owner ke manual ban
-- se alag pehchan, admin app mein red badge ke liye). Ban ki wajah
-- review_note mein rehti hai: '4 dafa ghalat password'.
--
-- appeals.username / ban_reason: appeal ke waqt ka snapshot, taake
-- admin Appeals tab mein username + ban ki wajah hamesha nazar aaye.

alter table public.profiles
  add column if not exists failed_login_count int not null default 0;
alter table public.profiles
  add column if not exists auto_banned boolean not null default false;

alter table public.appeals
  add column if not exists username text;
alter table public.appeals
  add column if not exists ban_reason text;
