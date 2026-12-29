-- Notifikasi ke akun lain dulu selalu ditolak RLS karena insert memakai returning, sedangkan hanya penerima yang boleh membaca.
alter table public.notif add column if not exists oleh uuid default auth.uid();
alter policy notif_r on public.notif using (user_id = auth.uid() or oleh = auth.uid());
alter policy notif_i on public.notif with check (public.my_role() <> 'none' and oleh = auth.uid());
