-- Tim sulam v3: progres & penanda "aman" (data semua anggota sudah masuk server).
-- JALANKAN di Supabase > SQL Editor. Aman diulang (idempoten).
alter table public.sulam_anggota add column if not exists total_dicatat int, add column if not exists diterima int not null default 0;
update public.sulam_anggota a set diterima = (select count(*) from public.sulam_cid c where c.anggota_id = a.id and c.cid not like 'sel-%');

create or replace function public.sulam__hitung(p_anggota uuid) returns void language sql security definer set search_path = public as $$
  update sulam_anggota set diterima = (select count(*) from sulam_cid c where c.anggota_id = p_anggota and c.cid not like 'sel-%') where id = p_anggota
$$;

create or replace function public.sulam_kirim(p_anggota uuid, p_token uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.sulam_anggota; m public.sulam_tim; r jsonb;
begin
  a := sulam__cek(p_anggota, p_token);
  select * into m from sulam_tim where id = a.tim_id;
  r := sulam__proses(a, m, p_items);
  perform sulam__hitung(a.id);
  return r;
end $$;

-- HP anggota melaporkan berapa catatan yang sudah ia buat (untuk tahu apakah masih ada yang tertinggal di HP)
create or replace function public.sulam_lapor(p_anggota uuid, p_token uuid, p_total int)
returns void language plpgsql security definer set search_path = public as $$
declare a public.sulam_anggota;
begin
  a := sulam__cek(p_anggota, p_token);
  update sulam_anggota set total_dicatat = greatest(coalesce(total_dicatat, 0), coalesce(p_total, 0)) where id = a.id;
end $$;

drop function if exists public.sulam_terima(uuid, uuid, text, boolean, jsonb);
create or replace function public.sulam_terima(p_tim uuid, p_anggota uuid, p_nama text, p_selesai boolean, p_items jsonb, p_total int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.sulam_tim; a public.sulam_anggota; hasil jsonb;
begin
  select * into m from sulam_tim where id = p_tim;
  if not found then raise exception 'Tim sulam tidak ditemukan.' using errcode = 'P0001'; end if;
  if not (m.oleh = auth.uid() or has_role('admin')) then raise exception 'Hanya petugas pemilik tim yang bisa menerima data.' using errcode = 'P0001'; end if;
  select * into a from sulam_anggota where id = p_anggota;
  if found and a.tim_id <> p_tim then raise exception 'Data ini milik tim sulam lain.' using errcode = 'P0001'; end if;
  if not found then
    if coalesce(trim(p_nama), '') = '' then raise exception 'Nama anggota kosong.' using errcode = 'P0001'; end if;
    insert into sulam_anggota (id, tim_id, nama) values (p_anggota, p_tim, left(trim(p_nama), 60)) returning * into a;
    insert into sulam_token (anggota_id) values (p_anggota) on conflict do nothing;
  end if;
  hasil := sulam__proses(a, m, p_items);
  perform sulam__hitung(a.id);
  if p_total is not null then update sulam_anggota set total_dicatat = greatest(coalesce(total_dicatat, 0), p_total) where id = a.id; end if;
  if coalesce(p_selesai, false) then update sulam_anggota set selesai_at = coalesce(selesai_at, now()) where id = a.id; end if;
  return jsonb_build_object('nama', a.nama, 'hasil', hasil);
end $$;

revoke all on function public.sulam__hitung(uuid) from public, anon, authenticated;
revoke all on function public.sulam_terima(uuid, uuid, text, boolean, jsonb, int) from public, anon;
grant execute on function public.sulam_terima(uuid, uuid, text, boolean, jsonb, int) to authenticated;
grant execute on function public.sulam_lapor(uuid, uuid, int) to anon, authenticated;
grant execute on function public.sulam_kirim(uuid, uuid, jsonb) to anon, authenticated;
