-- =====================================================================
-- Web GIS Reklamasi & Nursery PT Hamparan Mulya
-- 01_schema.sql : struktur database, aturan akses (RLS), fungsi bantu
-- Jalankan sekali di Supabase > SQL Editor, lalu 02_seed.sql.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- profil & peran ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nama text not null default '',
  jabatan text not null default '',
  role text not null default 'viewer'
    check (role in ('admin','spv','admrek','owner','nursery','crew','exdas','bumdes','viewer')),
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid() and aktif), 'none')
$$;

create or replace function public.has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = any(roles)
$$;

-- vendor hanya melihat blok pekerjaannya
create or replace function public.can_see_layer(layer text) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role()
    when 'exdas'  then layer = 'bastl'
    when 'bumdes' then layer = 'perawatan'
    when 'none'   then false
    else true end
$$;


-- profil baru otomatis saat admin membuat user di Authentication
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, nama, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'nama', split_part(new.email,'@',1)),
          case when (select count(*) from public.profiles) = 0 then 'admin' else 'viewer' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- jam server: kolom waktu selalu diisi server, bukan HP
create or replace function public.set_server_time() returns trigger
language plpgsql as $$
declare c text;
begin
  foreach c in array TG_ARGV loop
    if TG_OP = 'INSERT' then
      new := jsonb_populate_record(new, jsonb_build_object(c, now()));
    end if;
  end loop;
  return new;
end $$;

-- nomor urut (tag QR, BA)
create table if not exists public.counter (name text primary key, val bigint not null default 0);
alter table public.counter enable row level security;
create or replace function public.next_number(p_name text, p_n int default 1) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  insert into public.counter(name, val) values (p_name, p_n)
  on conflict (name) do update set val = public.counter.val + p_n
  returning val into v;
  return v;
end $$;

-- ---------- master ----------
create table if not exists public.jenis (
  kode text primary key, nama text not null, latin text, kelompok text, tipe text,
  tersedia boolean, tergenang boolean, berpasir boolean, ob boolean,
  durasi_sapih int not null default 56, durasi_besar int not null default 14, durasi_bst int not null default 14
);
alter table public.jenis enable row level security;

create table if not exists public.blok (
  id text primary key,                         -- mis. P:HRP-10, B:CLR-1, S:13
  layer text not null check (layer in ('berhasil','perawatan','bastl')),
  nama text,                                   -- nama blok (HRP-27 dst.)
  kode_bastl text, no_bastl text, pit text,
  ha numeric not null,
  geom jsonb not null,                         -- GeoJSON (Polygon/MultiPolygon, lon/lat WGS84)
  bln_tanam text,                              -- dari shp lama (YYYY-MM)
  tgl_tanam date,                              -- tanggal closing BA retensi (input admin / sistem)
  tgl_rotasi_terakhir date,                    -- input manual admin untuk data lama
  tahun text,
  created_at timestamptz not null default now()
);
alter table public.blok enable row level security;

create or replace function public.can_see_blok(bid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.blok b where b.id = bid and public.can_see_layer(b.layer))
$$;

-- ---------- reklamasi: periode kerja ----------
create table if not exists public.periode (
  id uuid primary key default gen_random_uuid(),
  blok_id text not null references public.blok(id),
  tipe text not null check (tipe in ('cek1','retensi','rotasi')),
  nomor int not null default 1,
  vendor text not null check (vendor in ('exdas','bumdes')),
  status text not null default 'pelaksanaan'
    check (status in ('pelaksanaan','siap_inspeksi','inspeksi','sulam_gl','verifikasi','menunggu_persetujuan','selesai')),
  mulai_at timestamptz,
  vendor_selesai_at timestamptz,
  pct numeric,
  hasil jsonb,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.periode enable row level security;
create index if not exists periode_blok on public.periode(blok_id);

create table if not exists public.sesi (
  id uuid primary key default gen_random_uuid(),
  periode_id uuid not null references public.periode(id),
  blok_id text not null references public.blok(id),
  tipe text not null check (tipe in ('inspeksi','verifikasi')),
  oleh uuid references public.profiles(id),
  mulai_at timestamptz not null default now(),
  selesai_at timestamptz,
  track jsonb not null default '[]',           -- [[lon,lat,acc,epochMs],...]
  foto jsonb not null default '[]',            -- path storage foto kegiatan (4)
  pct numeric, hasil jsonb
);
alter table public.sesi enable row level security;

create table if not exists public.tag (
  id text primary key,                         -- HM-T-000001
  blok_id text not null references public.blok(id),
  periode_id uuid references public.periode(id),
  sumber text not null check (sumber in ('vendor','gl')),
  lon double precision, lat double precision, acc real, low_acc boolean not null default false,
  jalur text check (jalur in ('pioneer','sisipan')),
  kondisi text check (kondisi in ('pmk','tergenang','berpasir','ob')),
  status text not null default 'mati' check (status in ('mati','disulam','closed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table public.tag enable row level security;
create index if not exists tag_blok on public.tag(blok_id);

create table if not exists public.tag_event (
  id bigserial primary key,
  tag_id text not null references public.tag(id),
  periode_id uuid references public.periode(id),
  sesi_id uuid references public.sesi(id),
  tipe text not null check (tipe in ('mati','sulam','hidup')),
  jenis text references public.jenis(kode),
  lon double precision, lat double precision, acc real,
  oleh uuid references public.profiles(id),
  client_at timestamptz,
  at timestamptz not null default now()
);
alter table public.tag_event enable row level security;
create index if not exists tag_event_tag on public.tag_event(tag_id);

-- ---------- nursery ----------
create table if not exists public.bedengan (
  kode text primary key, cluster text not null, tahap text not null,
  kapasitas int not null default 1300, status text not null default 'aktif', luas_m2 numeric,
  geom jsonb not null
);
alter table public.bedengan enable row level security;
create table if not exists public.nursery_fitur (
  id serial primary key, layer text not null check (layer in ('cluster','fasilitas','parit')),
  props jsonb not null default '{}', geom jsonb not null
);
alter table public.nursery_fitur enable row level security;
create table if not exists public.lot (
  id uuid primary key default gen_random_uuid(),
  bedengan text not null references public.bedengan(kode),
  jenis text not null references public.jenis(kode),
  jumlah int not null check (jumlah >= 0),
  tgl_sapih date not null, tgl_masuk date not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.lot enable row level security;
create table if not exists public.lot_log (
  id bigserial primary key, lot_id uuid references public.lot(id),
  tipe text not null check (tipe in ('baru','mati','afkir','pindah_keluar','pindah_masuk','kirim','kembali','opname')),
  n int not null, ket text, oleh uuid references public.profiles(id), nama_pencatat text,
  at timestamptz not null default now()
);
alter table public.lot_log enable row level security;

-- ---------- permintaan, kiriman, penampungan ----------
create table if not exists public.minta (
  id uuid primary key default gen_random_uuid(),
  blok_id text not null references public.blok(id),
  tipe text not null check (tipe in ('tanam','sulam')),
  pio int not null default 0, sis int not null default 0,
  status text not null default 'terbuka' check (status in ('terbuka','selesai')),
  created_at timestamptz not null default now()
);
alter table public.minta enable row level security;
create table if not exists public.kirim (
  id uuid primary key default gen_random_uuid(),
  blok_id text not null references public.blok(id),
  minta_id uuid references public.minta(id),
  jenis text not null references public.jenis(kode),
  n int not null check (n > 0),
  lot_id uuid references public.lot(id), bedengan text,
  status text not null default 'dikirim' check (status in ('dikirim','diterima')),
  dikirim_oleh uuid references public.profiles(id), dikirim_at timestamptz not null default now(),
  diterima_oleh uuid references public.profiles(id), diterima_at timestamptz
);
alter table public.kirim enable row level security;
create table if not exists public.tampung_log (     -- pengurang stok penampungan selain sulam
  id bigserial primary key, blok_id text not null references public.blok(id),
  jenis text not null references public.jenis(kode),
  tipe text not null check (tipe in ('tanam','kembali','afkir')),
  n int not null check (n > 0), bedengan text, lot_id uuid,
  oleh uuid references public.profiles(id), at timestamptz not null default now()
);
alter table public.tampung_log enable row level security;

-- ---------- gudang ----------
create table if not exists public.barang (
  nama text primary key, kategori text, satuan text, minimum numeric, stok numeric
);
alter table public.barang enable row level security;
create table if not exists public.barang_tx (
  id bigserial primary key, barang text not null references public.barang(nama),
  tipe text not null check (tipe in ('masuk','keluar','opname')),
  n numeric not null, keperluan text, lokasi text, bukti text,
  oleh uuid references public.profiles(id), at timestamptz not null default now()
);
alter table public.barang_tx enable row level security;
create table if not exists public.alat (
  id serial primary key, nama text not null, kategori text, satuan text, stok numeric, ket text
);
alter table public.alat enable row level security;
create table if not exists public.pinjam (
  id uuid primary key default gen_random_uuid(),
  alat_id int not null references public.alat(id),
  peminjam text not null, ket text not null,
  oleh uuid references public.profiles(id), at timestamptz not null default now(),
  kembali_at timestamptz, kondisi text, kembali_oleh uuid references public.profiles(id)
);
alter table public.pinjam enable row level security;

-- ---------- berita acara ----------
create table if not exists public.ba (
  id uuid primary key default gen_random_uuid(),
  jenis text not null,                          -- PP / KP / KPR / SO
  unit text, nomor text not null,
  blok_id text references public.blok(id), periode_id uuid references public.periode(id),
  data jsonb not null default '{}',
  created_by uuid references public.profiles(id), created_at timestamptz not null default now(),
  scan_path text, scan_at timestamptz, confirmed_by uuid references public.profiles(id), confirmed_at timestamptz
);
alter table public.ba enable row level security;

-- ---------- jam server pada kolom waktu ----------
do $$
declare r record;
begin
  for r in select * from (values
    ('periode','created_at'),('sesi','mulai_at'),('tag','created_at'),('tag_event','at'),
    ('lot','created_at'),('lot_log','at'),('minta','created_at'),('kirim','dikirim_at'),
    ('tampung_log','at'),('barang_tx','at'),('pinjam','at'),('ba','created_at')) t(tbl,col)
  loop
    execute format('drop trigger if exists srv_time on public.%I', r.tbl);
    execute format('create trigger srv_time before insert on public.%I for each row execute function public.set_server_time(%L)', r.tbl, r.col);
  end loop;
end $$;

-- waktu pada update status juga diambil dari server
create or replace function public.stamp_updates() returns trigger language plpgsql as $$
begin
  if TG_TABLE_NAME = 'periode' then
    if new.status is distinct from old.status then
      if new.status = 'siap_inspeksi' then new.vendor_selesai_at := now(); end if;
      if new.status = 'selesai' then new.approved_at := now(); new.approved_by := auth.uid(); end if;
    end if;
    if new.mulai_at is distinct from old.mulai_at and new.mulai_at is not null then new.mulai_at := now(); end if;
  elsif TG_TABLE_NAME = 'sesi' then
    if new.selesai_at is not null and old.selesai_at is null then new.selesai_at := now(); end if;
  elsif TG_TABLE_NAME = 'kirim' then
    if new.status = 'diterima' and old.status <> 'diterima' then new.diterima_at := now(); new.diterima_oleh := auth.uid(); end if;
  elsif TG_TABLE_NAME = 'tag' then
    if new.status = 'closed' and old.status <> 'closed' then new.closed_at := now(); end if;
  elsif TG_TABLE_NAME = 'pinjam' then
    if new.kembali_at is not null and old.kembali_at is null then new.kembali_at := now(); new.kembali_oleh := auth.uid(); end if;
  elsif TG_TABLE_NAME = 'ba' then
    if new.scan_path is distinct from old.scan_path and new.scan_path is not null then new.scan_at := now(); end if;
    if new.confirmed_at is not null and old.confirmed_at is null then new.confirmed_at := now(); new.confirmed_by := auth.uid(); end if;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['periode','sesi','kirim','tag','pinjam','ba'] loop
    execute format('drop trigger if exists srv_upd on public.%I', t);
    execute format('create trigger srv_upd before update on public.%I for each row execute function public.stamp_updates()', t);
  end loop;
end $$;

-- ---------- RLS ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','counter','jenis','blok','periode','sesi','tag','tag_event','bedengan','nursery_fitur',
    'lot','lot_log','minta','kirim','tampung_log','barang','barang_tx','alat','pinjam','ba'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- baca
drop policy if exists r on public.profiles;      create policy r on public.profiles      for select to authenticated using (true);
drop policy if exists r on public.jenis;         create policy r on public.jenis         for select to authenticated using (true);
drop policy if exists r on public.bedengan;      create policy r on public.bedengan      for select to authenticated using (true);
drop policy if exists r on public.nursery_fitur; create policy r on public.nursery_fitur for select to authenticated using (true);
drop policy if exists r on public.lot;           create policy r on public.lot           for select to authenticated using (true);
drop policy if exists r on public.lot_log;       create policy r on public.lot_log       for select to authenticated using (true);
drop policy if exists r on public.barang;        create policy r on public.barang        for select to authenticated using (public.my_role() <> 'none');
drop policy if exists r on public.barang_tx;     create policy r on public.barang_tx     for select to authenticated using (public.my_role() <> 'none');
drop policy if exists r on public.alat;          create policy r on public.alat          for select to authenticated using (public.my_role() <> 'none');
drop policy if exists r on public.pinjam;        create policy r on public.pinjam        for select to authenticated using (public.my_role() <> 'none');
drop policy if exists r on public.blok;          create policy r on public.blok          for select to authenticated using (public.can_see_layer(layer));
drop policy if exists r on public.periode;       create policy r on public.periode       for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.sesi;          create policy r on public.sesi          for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.tag;           create policy r on public.tag           for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.tag_event;     create policy r on public.tag_event     for select to authenticated using (exists(select 1 from public.tag g where g.id = tag_id and public.can_see_blok(g.blok_id)));
drop policy if exists r on public.minta;         create policy r on public.minta         for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.kirim;         create policy r on public.kirim         for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.tampung_log;   create policy r on public.tampung_log   for select to authenticated using (public.can_see_blok(blok_id));
drop policy if exists r on public.ba;            create policy r on public.ba            for select to authenticated using (blok_id is null and public.my_role() <> 'none' or public.can_see_blok(blok_id));

-- tulis
drop policy if exists w on public.profiles;  create policy w on public.profiles  for update to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists w on public.jenis;     create policy w on public.jenis     for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists w on public.blok;      create policy w on public.blok      for update to authenticated using (public.has_role('admin','exdas','bumdes','owner')) with check (public.has_role('admin') or public.can_see_layer(layer));
drop policy if exists wi on public.periode;  create policy wi on public.periode  for insert to authenticated with check (public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id));
drop policy if exists wu on public.periode;  create policy wu on public.periode  for update to authenticated using (public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id));
drop policy if exists w on public.sesi;      create policy w on public.sesi      for all to authenticated using (public.has_role('admin','owner')) with check (public.has_role('admin','owner'));
drop policy if exists wi on public.tag;      create policy wi on public.tag      for insert to authenticated with check (public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id));
drop policy if exists wu on public.tag;      create policy wu on public.tag      for update to authenticated using (public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id));
drop policy if exists w on public.tag_event; create policy w on public.tag_event for insert to authenticated with check (public.has_role('admin','owner','exdas','bumdes') and oleh = auth.uid());
drop policy if exists w on public.bedengan;  create policy w on public.bedengan  for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists w on public.nursery_fitur; create policy w on public.nursery_fitur for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists w on public.lot;       create policy w on public.lot       for all to authenticated using (public.has_role('admin','nursery','crew')) with check (public.has_role('admin','nursery','crew'));
drop policy if exists w on public.lot_log;   create policy w on public.lot_log   for insert to authenticated with check (public.has_role('admin','nursery','crew'));
drop policy if exists w on public.minta;     create policy w on public.minta     for all to authenticated using (public.has_role('admin','owner','nursery','exdas','bumdes')) with check (public.has_role('admin','owner','nursery','exdas','bumdes'));
drop policy if exists wi on public.kirim;    create policy wi on public.kirim    for insert to authenticated with check (public.has_role('admin','nursery'));
drop policy if exists wu on public.kirim;    create policy wu on public.kirim    for update to authenticated using (public.has_role('admin','owner','exdas','bumdes','nursery') and public.can_see_blok(blok_id));
drop policy if exists w on public.tampung_log; create policy w on public.tampung_log for insert to authenticated with check (public.has_role('admin','owner','nursery','exdas','bumdes'));
drop policy if exists w on public.barang;    create policy w on public.barang    for update to authenticated using (public.has_role('admin','nursery','crew'));
drop policy if exists w on public.barang_tx; create policy w on public.barang_tx for insert to authenticated with check (public.has_role('admin','nursery','crew'));
drop policy if exists w on public.alat;      create policy w on public.alat      for update to authenticated using (public.has_role('admin','nursery'));
drop policy if exists wi on public.pinjam;   create policy wi on public.pinjam   for insert to authenticated with check (public.my_role() <> 'none' and oleh = auth.uid());
drop policy if exists wu on public.pinjam;   create policy wu on public.pinjam   for update to authenticated using (public.my_role() <> 'none');
drop policy if exists wi on public.ba;       create policy wi on public.ba       for insert to authenticated with check (public.has_role('admin','owner','nursery'));
drop policy if exists wu on public.ba;       create policy wu on public.ba       for update to authenticated using (public.has_role('admin','owner','nursery'));

grant execute on function public.next_number(text,int) to authenticated;

-- ---------- penyimpanan foto & scan ----------
insert into storage.buckets (id, name, public) values ('foto','foto',false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('scan','scan',false) on conflict (id) do nothing;
drop policy if exists foto_r on storage.objects; create policy foto_r on storage.objects for select to authenticated using (bucket_id in ('foto','scan'));
drop policy if exists foto_w on storage.objects; create policy foto_w on storage.objects for insert to authenticated with check (bucket_id in ('foto','scan') and public.my_role() <> 'none');
drop policy if exists foto_d on storage.objects; create policy foto_d on storage.objects for delete to authenticated using (bucket_id = 'foto' and public.has_role('admin'));
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.can_see_blok(text), public.can_see_layer(text), public.has_role(text[]), public.my_role(), public.next_number(text,int), public.handle_new_user() from anon, public;
revoke execute on function public.handle_new_user() from authenticated;
alter function public.stamp_updates() set search_path = public;
alter function public.set_server_time() set search_path = public;
-- SPV Reklamasi: beri nama BASTL, tanggal blok lama, unggah/konfirmasi scan BA
create policy spv_blok_u on public.blok for update to authenticated using (public.has_role('spv')) with check (public.has_role('spv'));
create policy spv_periode_i on public.periode for insert to authenticated with check (public.has_role('spv'));
create policy spv_minta on public.minta for insert to authenticated with check (public.has_role('spv'));
create policy spv_ba_u on public.ba for update to authenticated using (public.has_role('spv'));
create policy spv_sesi_u on public.sesi for update to authenticated using (public.has_role('spv'));
create policy spv_foto_d on storage.objects for delete to authenticated using (bucket_id = 'foto' and public.has_role('spv'));
-- Admin Reklamasi: seperti SPV tanpa penamaan BASTL, tanggal blok lama, dan simulasi tanggal
create policy admrek_ba_u on public.ba for update to authenticated using (public.has_role('admrek'));
create policy admrek_sesi_u on public.sesi for update to authenticated using (public.has_role('admrek'));
create policy admrek_foto_d on storage.objects for delete to authenticated using (bucket_id = 'foto' and public.has_role('admrek'));
-- pengaturan bersama (simulasi tanggal uji coba)
create table if not exists public.setting (k text primary key, v jsonb not null default '0', updated_by uuid references public.profiles(id), updated_at timestamptz not null default now());
alter table public.setting enable row level security;
create policy setting_r on public.setting for select to authenticated using (public.my_role() <> 'none');
create policy setting_u on public.setting for update to authenticated using (public.has_role('admin','spv')) with check (public.has_role('admin','spv'));
grant select, update on public.setting to authenticated;
insert into public.setting (k, v) values ('sim_days', '0') on conflict (k) do nothing;
-- master data dinamis
alter table public.barang add column if not exists aktif boolean not null default true;
alter table public.alat add column if not exists aktif boolean not null default true;
alter table public.jenis add column if not exists aktif boolean not null default true;
alter table public.barang_tx drop constraint if exists barang_tx_barang_fkey;
alter table public.barang_tx add constraint barang_tx_barang_fkey foreign key (barang) references public.barang(nama) on update cascade;
create policy barang_i on public.barang for insert to authenticated with check (public.has_role('admin','nursery'));
create policy alat_i on public.alat for insert to authenticated with check (public.has_role('admin','nursery'));
-- bibit dari beli: aklimatisasi 7 hari di BST, riwayat terpisah dari produksi mandiri, afkir dirawat, hutang pemasok
create table if not exists public.beli (
  id uuid primary key default gen_random_uuid(),
  tgl_datang date not null, pemasok text not null, no_dok text, bukti text,
  jenis text not null references public.jenis(kode),
  n_datang int not null check (n_datang > 0),
  pengganti_untuk uuid references public.beli(id),
  status text not null default 'aklimatisasi' check (status in ('aklimatisasi','selesai')),
  aklim_sampai date not null, n_hidup int, n_afkir int, dihitung_at timestamptz,
  created_by uuid references public.profiles(id), created_at timestamptz not null default now()
);
alter table public.beli enable row level security;
create table if not exists public.beli_log (      -- afkir beli: pulih ke BST atau mati
  id bigserial primary key, beli_id uuid not null references public.beli(id),
  tipe text not null check (tipe in ('pulih','mati')), n int not null check (n > 0),
  bedengan text, lot_id uuid, oleh uuid references public.profiles(id), nama_pencatat text,
  at timestamptz not null default now()
);
alter table public.beli_log enable row level security;
alter table public.lot add column if not exists sumber text not null default 'mandiri';
alter table public.lot add column if not exists beli_id uuid references public.beli(id);
alter table public.lot add column if not exists aklim_sampai date;
do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.lot_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%tipe%';
  if c is not null then execute format('alter table public.lot_log drop constraint %I', c); end if;
  alter table public.lot_log add constraint lot_log_tipe_check check (tipe in ('baru','mati','afkir','pindah_keluar','pindah_masuk','kirim','kembali','opname','beli_masuk','aklim_hidup','aklim_afkir','pulih'));
end $$;
drop policy if exists r on public.beli;     create policy r on public.beli     for select to authenticated using (public.my_role() <> 'none');
drop policy if exists r on public.beli_log; create policy r on public.beli_log for select to authenticated using (public.my_role() <> 'none');
drop policy if exists w on public.beli;     create policy w on public.beli     for all to authenticated using (public.has_role('admin','nursery','crew')) with check (public.has_role('admin','nursery','crew'));
drop policy if exists w on public.beli_log; create policy w on public.beli_log for insert to authenticated with check (public.has_role('admin','nursery','crew'));
grant select, insert, update on public.beli to authenticated;
grant select, insert on public.beli_log to authenticated;
grant usage, select on sequence public.beli_log_id_seq to authenticated;
create trigger srv_time before insert on public.beli for each row execute function public.set_server_time('created_at');
create trigger srv_time before insert on public.beli_log for each row execute function public.set_server_time('at');
-- bibit kembali dari lapangan (sisa sehat / afkir): vendor mengembalikan, nursery menerima ke penampungan,
-- GL Nursery menyetujui sisa sehat masuk BST; afkir dirawat (pulih → BST) atau dibuang bila mati
create table if not exists public.kembali (
  id uuid primary key default gen_random_uuid(),
  blok_id text not null references public.blok(id),
  jenis text not null references public.jenis(kode),
  n int not null check (n > 0),
  kondisi text not null check (kondisi in ('sehat','afkir')),
  status text not null default 'dikirim' check (status in ('dikirim','diterima')),
  lot_src uuid, dikirim_oleh uuid references public.profiles(id), dikirim_at timestamptz not null default now(),
  diterima_oleh uuid references public.profiles(id), diterima_at timestamptz
);
alter table public.kembali enable row level security;
create table if not exists public.kembali_log (
  id bigserial primary key, kembali_id uuid not null references public.kembali(id),
  tipe text not null check (tipe in ('masuk_bst','mati')), n int not null check (n > 0),
  bedengan text, lot_id uuid, oleh uuid references public.profiles(id), nama_pencatat text,
  at timestamptz not null default now()
);
alter table public.kembali_log enable row level security;
create policy r on public.kembali for select to authenticated using (public.can_see_blok(blok_id));
create policy wi on public.kembali for insert to authenticated with check (public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id));
create policy wu on public.kembali for update to authenticated using (public.has_role('admin','nursery'));
create policy r on public.kembali_log for select to authenticated using (public.my_role() <> 'none');
create policy w on public.kembali_log for insert to authenticated with check (public.has_role('admin','nursery','crew'));
create trigger srv_time before insert on public.kembali for each row execute function public.set_server_time('dikirim_at');
create trigger srv_time before insert on public.kembali_log for each row execute function public.set_server_time('at');
grant select, insert, update on public.kembali to authenticated;
grant select, insert on public.kembali_log to authenticated;
grant usage, select on sequence public.kembali_log_id_seq to authenticated;
-- BASTL yang sudah closed (BA retensi) pindah ke perawatan BUMDES; ExDAS tetap bisa melihat riwayatnya
alter table public.blok add column if not exists asal_bastl boolean not null default false;
create or replace function public.can_see_blok(bid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.blok b where b.id = bid and (public.can_see_layer(b.layer) or (b.asal_bastl and public.my_role() = 'exdas')))
$$;
alter policy r on public.blok using (public.can_see_layer(layer) or (asal_bastl and public.my_role() = 'exdas'));
-- alur ExDAS baru: BA PP diajukan vendor (4 foto kegiatan), BA KP diajukan GL, BA KPR diajukan ExDAS; semua disetujui admin (tanda tangan elektronik)
alter table public.periode drop constraint if exists periode_status_check;
alter table public.periode add constraint periode_status_check check (status in ('pelaksanaan','pp_diajukan','siap_inspeksi','inspeksi','sulam_gl','verifikasi','ajukan_ba','menunggu_persetujuan','selesai'));
alter table public.periode add column if not exists pp jsonb;
-- kiriman material ke lapangan (pupuk kandang & LCC saat penanaman BASTL, NPK saat retensi/rotasi); sisa ditimbang lalu masuk gudang
create table if not exists public.kirim_mat (
  id uuid primary key default gen_random_uuid(),
  periode_id uuid references public.periode(id), blok_id text not null references public.blok(id),
  kel text not null check (kel in ('kohe','lcc','npk')),
  barang text not null references public.barang(nama) on update cascade,
  n numeric not null check (n > 0),
  status text not null default 'dikirim' check (status in ('dikirim','diterima')),
  dikirim_oleh uuid references public.profiles(id), dikirim_at timestamptz not null default now(),
  diterima_oleh uuid references public.profiles(id), diterima_at timestamptz,
  sisa numeric not null default 0, sisa_oleh uuid references public.profiles(id), sisa_at timestamptz
);
alter table public.kirim_mat enable row level security;
create policy r on public.kirim_mat for select to authenticated using (public.can_see_blok(blok_id));
create policy wi on public.kirim_mat for insert to authenticated with check (public.has_role('admin','nursery','crew'));
create policy wu on public.kirim_mat for update to authenticated using (public.has_role('admin','nursery','crew','owner','exdas','bumdes') and public.can_see_blok(blok_id));
create trigger srv_time before insert on public.kirim_mat for each row execute function public.set_server_time('dikirim_at');
grant select, insert, update on public.kirim_mat to authenticated;
update public.barang set kategori = 'LCC' where nama in ('Biji CP','Biji CM','Koro');
-- BA: ExDAS hanya melihat BA ExDAS (TEWEH), BUMDES hanya BA BUMDES
alter policy r on public.ba using (
  case public.my_role()
    when 'exdas' then unit = 'TEWEH' and public.can_see_blok(blok_id)
    when 'bumdes' then unit = 'BUMDES' and public.can_see_blok(blok_id)
    else (blok_id is null and public.my_role() <> 'none') or public.can_see_blok(blok_id) end);

-- ===== Stock opname bibit nursery =====
create table if not exists public.opname (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'berjalan' check (status in ('berjalan','selesai','disetujui')),
  mulai_at timestamptz default now(), selesai_at timestamptz, oleh uuid references public.profiles(id),
  pertama boolean default false, catatan text, ba_id uuid
);
create table if not exists public.opname_baris (
  id uuid primary key default gen_random_uuid(),
  opname_id uuid references public.opname(id) on delete cascade, bedengan text, lot_id uuid, jenis text,
  sistem int default 0, fisik int default 0, baris int, per_baris int, sisa int, tgl_sapih date, tgl_masuk date,
  alasan text, penghitung text, oleh uuid, at timestamptz default now()
);
alter table public.opname enable row level security; alter table public.opname_baris enable row level security;
create policy opname_r on public.opname for select using (my_role() <> 'none');
create policy opname_w on public.opname for all using (has_role(array['admin','nursery','crew'])) with check (has_role(array['admin','nursery','crew']));
create policy opname_baris_r on public.opname_baris for select using (my_role() <> 'none');
create policy opname_baris_w on public.opname_baris for all using (has_role(array['admin','nursery','crew'])) with check (has_role(array['admin','nursery','crew']));
create trigger opname_t before insert on public.opname for each row execute function set_server_time('mulai_at');
create trigger opname_baris_t before insert on public.opname_baris for each row execute function set_server_time('at');
grant select, insert, update, delete on public.opname, public.opname_baris to authenticated;

-- ===== GL Nursery boleh ubah kapasitas bedengan (lewat fungsi, kolom lain tetap admin) =====
create or replace function public.set_kapasitas(p_kode text[], p_n int) returns int
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if not public.has_role('admin','nursery') then raise exception 'Hanya admin atau GL Nursery yang boleh mengubah kapasitas'; end if;
  if p_n is null or p_n < 1 or p_n > 20000 then raise exception 'Kapasitas tidak valid'; end if;
  update public.bedengan set kapasitas = p_n where kode = any(p_kode);
  get diagnostics c = row_count; return c;
end $$;
revoke all on function public.set_kapasitas(text[], int) from public, anon;
grant execute on function public.set_kapasitas(text[], int) to authenticated;

-- ===== QR tanda tangan: sidik dokumen + verifikasi publik minimal; notifikasi akun =====
alter table public.ba add column if not exists sidik text;
create or replace function public.ba_sidik() returns trigger language plpgsql as $$
begin new.sidik := upper(substr(md5(coalesce(new.data,'{}'::jsonb)::text),1,4)||'-'||substr(md5(coalesce(new.data,'{}'::jsonb)::text),5,4)); return new; end $$;
drop trigger if exists ba_sidik_t on public.ba;
create trigger ba_sidik_t before insert or update of data on public.ba for each row execute function public.ba_sidik();
create or replace function public.verifikasi_ba(p_id uuid, p_s text default null) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('nomor', nomor, 'jenis', jenis, 'unit', unit, 'tanggal', data->>'tanggal', 'objek', data->'blok'->>'nama',
    'esign', coalesce((data->>'esign')::boolean, false), 'sidik', sidik, 'terbit', created_at,
    'penanda', case when p_s is null then null else json_build_object('nama', data->'ttd'->p_s->>'nama', 'jabatan', data->'ttd'->p_s->>'jabatan', 'at', data->'ttd'->p_s->>'at') end,
    'semua', (select json_agg(json_build_object('jabatan', v->>'jabatan', 'nama', v->>'nama', 'at', v->>'at')) from jsonb_each(data->'ttd') e(k, v)))
  from public.ba where id = p_id
$$;
revoke all on function public.verifikasi_ba(uuid, text) from public;
grant execute on function public.verifikasi_ba(uuid, text) to anon, authenticated;
create table if not exists public.notif (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  judul text not null, isi text, href text, at timestamptz default now(), dibaca_at timestamptz);
create index if not exists notif_user on public.notif(user_id, at desc);
alter table public.notif enable row level security;
create policy notif_r on public.notif for select to authenticated using (user_id = auth.uid());
create policy notif_u on public.notif for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_i on public.notif for insert to authenticated with check (public.my_role() <> 'none');
create trigger notif_t before insert on public.notif for each row execute function set_server_time('at');
grant select, insert, update on public.notif to authenticated;
-- ===== 1) Peran Reclamation Suptend =====
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','suptend','spv','admrek','owner','nursery','crew','exdas','bumdes','viewer'));
update public.profiles set role = 'suptend', jabatan = 'Reclamation Suptend' where id = (select id from auth.users where email = 'casimin@padangbara.com');
update public.profiles set jabatan = 'Administrator sistem' where id = (select id from auth.users where email = 'dovos1234@gmail.com');

-- ===== 2) Job pending (pelimpahan tugas) =====
create table if not exists public.delegasi (
  id uuid primary key default gen_random_uuid(),
  dari uuid not null references public.profiles(id) on delete cascade,
  ke uuid not null references public.profiles(id) on delete cascade,
  mulai date not null, sampai date not null, alasan text,
  dibuat_oleh uuid references public.profiles(id), at timestamptz default now(),
  dicabut_at timestamptz, dicabut_oleh uuid references public.profiles(id)
);
alter table public.delegasi enable row level security;
drop policy if exists delegasi_r on public.delegasi;
drop policy if exists delegasi_i on public.delegasi;
drop policy if exists delegasi_u on public.delegasi;
create policy delegasi_r on public.delegasi for select to authenticated using (public.my_role() <> 'none');
create policy delegasi_i on public.delegasi for insert to authenticated with check ((dari = auth.uid() and public.my_role() <> 'admin') or public.my_role() in ('admin','suptend'));
create policy delegasi_u on public.delegasi for update to authenticated using (dari = auth.uid() or public.my_role() in ('admin','suptend'));
grant select, insert, update on public.delegasi to authenticated;
drop trigger if exists delegasi_t on public.delegasi;
create trigger delegasi_t before insert on public.delegasi for each row execute function set_server_time('at');

create or replace function public.delegasi_cek() returns trigger language plpgsql security definer set search_path = public as $$
declare rd text; rk text; ak boolean;
begin
  select role into rd from public.profiles where id = new.dari;
  select role, aktif into rk, ak from public.profiles where id = new.ke;
  if new.dari = new.ke then raise exception 'Tidak bisa melimpahkan ke diri sendiri'; end if;
  if rd = 'admin' then raise exception 'Peran admin teknis tidak bisa dilimpahkan'; end if;
  if not coalesce(ak, false) then raise exception 'Akun penerima tidak aktif'; end if;
  if rd in ('exdas','bumdes') and rk is distinct from rd then raise exception 'Akun vendor hanya bisa dilimpahkan ke vendor yang sama'; end if;
  if rd not in ('exdas','bumdes') and rk in ('exdas','bumdes') then raise exception 'Peran internal tidak bisa dilimpahkan ke akun vendor'; end if;
  if new.sampai < new.mulai then raise exception 'Tanggal sampai sebelum tanggal mulai'; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.delegasi d where d.dari = new.dari and d.dicabut_at is null and d.mulai <= new.sampai and new.mulai <= d.sampai) then
    raise exception 'Sudah ada job pending yang tanggalnya bentrok'; end if;
  return new;
end $$;
drop trigger if exists delegasi_cek_t on public.delegasi;
create trigger delegasi_cek_t before insert or update on public.delegasi for each row execute function public.delegasi_cek();

-- hak akses: peran sendiri ATAU peran yang sedang dilimpahkan ke akun ini (tanggal WIB)
create or replace function public.has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.my_role() <> 'none' and (
    public.my_role() = any(roles)
    or exists (select 1 from public.delegasi d join public.profiles p on p.id = d.dari
               where d.ke = auth.uid() and d.dicabut_at is null and p.aktif and p.role = any(roles)
                 and (now() at time zone 'Asia/Jakarta')::date between d.mulai and d.sampai))
$$;

-- ===== 3) Persetujuan oleh Reclamation Suptend =====
alter policy wi on public.ba with check (public.has_role('admin','owner','nursery','suptend'));
alter policy wu on public.ba using (public.has_role('admin','owner','nursery','suptend'));
alter policy wi on public.periode with check (public.has_role('admin','owner','exdas','bumdes','suptend') and public.can_see_blok(blok_id));
alter policy wu on public.periode using (public.has_role('admin','owner','exdas','bumdes','suptend') and public.can_see_blok(blok_id));
alter policy w on public.blok using (public.has_role('admin','exdas','bumdes','owner','suptend')) with check (public.has_role('admin','suptend') or public.can_see_layer(layer));
alter policy w on public.sesi using (public.has_role('admin','owner','suptend')) with check (public.has_role('admin','owner','suptend'));
alter policy w on public.opname using (public.has_role('admin','nursery','crew','suptend')) with check (public.has_role('admin','nursery','crew','suptend'));
drop policy if exists suptend_foto_d on storage.objects;
create policy suptend_foto_d on storage.objects for delete to authenticated using (bucket_id = 'foto' and public.has_role('suptend'));

-- ===== 4) Halaman verifikasi menampilkan "for" =====
create or replace function public.verifikasi_ba(p_id uuid, p_s text default null) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('nomor', nomor, 'jenis', jenis, 'unit', unit, 'tanggal', data->>'tanggal', 'objek', data->'blok'->>'nama',
    'esign', coalesce((data->>'esign')::boolean, false), 'sidik', sidik, 'terbit', created_at,
    'penanda', case when p_s is null then null else json_build_object('nama', data->'ttd'->p_s->>'nama',
       'jabatan', (case when data->'ttd'->p_s ? 'for' then 'for ' else '' end) || (data->'ttd'->p_s->>'jabatan'), 'at', data->'ttd'->p_s->>'at') end,
    'semua', (select json_agg(json_build_object('jabatan', (case when v ? 'for' then 'for ' else '' end) || (v->>'jabatan'), 'nama', v->>'nama', 'at', v->>'at')) from jsonb_each(data->'ttd') e(k, v)))
  from public.ba where id = p_id
$$;
-- ===== Tim inspeksi: crew bergabung ke sesi GL lewat QR (pekerjaan saja, tanpa otoritas) =====
alter table public.sesi add column if not exists kode text;
alter table public.tag add column if not exists pencatat text;
alter table public.tag_event add column if not exists pencatat text;
alter table public.tag_event add column if not exists anggota_id uuid;

create table if not exists public.sesi_anggota (
  id uuid primary key default gen_random_uuid(),
  sesi_id uuid not null references public.sesi(id) on delete cascade,
  oleh uuid not null default auth.uid() references public.profiles(id),
  nama text not null, kode text,
  joined_at timestamptz default now(), selesai_at timestamptz,
  track jsonb not null default '[]'::jsonb, zona int
);
create index if not exists sesi_anggota_sesi on public.sesi_anggota(sesi_id);
alter table public.sesi_anggota enable row level security;
drop policy if exists sa_r on public.sesi_anggota;
drop policy if exists sa_i on public.sesi_anggota;
drop policy if exists sa_u on public.sesi_anggota;
create policy sa_r on public.sesi_anggota for select to authenticated using (public.my_role() <> 'none');
-- bergabung hanya dengan kode QR sesi yang masih terbuka, dan bukan akun vendor
create policy sa_i on public.sesi_anggota for insert to authenticated with check (
  oleh = auth.uid() and public.my_role() not in ('none','exdas','bumdes')
  and exists (select 1 from public.sesi s where s.id = sesi_id and s.selesai_at is null and s.kode is not null and s.kode = sesi_anggota.kode));
-- anggota memperbarui baris miliknya; ketua sesi (GL) boleh menandai anggota selesai
create policy sa_u on public.sesi_anggota for update to authenticated using (
  oleh = auth.uid() or exists (select 1 from public.sesi s where s.id = sesi_id and s.oleh = auth.uid()) or public.has_role('admin','suptend'));
grant select, insert, update on public.sesi_anggota to authenticated;
drop trigger if exists sesi_anggota_t on public.sesi_anggota;
create trigger sesi_anggota_t before insert on public.sesi_anggota for each row execute function set_server_time('joined_at');

-- anggota aktif di sesi terbuka untuk periode ini
create or replace function public.in_tim(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sesi_anggota a join public.sesi s on s.id = a.sesi_id
                 where a.oleh = auth.uid() and a.selesai_at is null and s.selesai_at is null and s.periode_id = pid)
$$;
grant execute on function public.in_tim(uuid) to authenticated;

-- hak catat tag & penilaian untuk anggota tim (tetap tidak bisa menutup sesi / mengajukan BA)
alter policy wi on public.tag with check ((public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id)) or public.in_tim(periode_id));
alter policy wu on public.tag using ((public.has_role('admin','owner','exdas','bumdes') and public.can_see_blok(blok_id)) or public.in_tim(periode_id));
alter policy w on public.tag_event with check ((public.has_role('admin','owner','exdas','bumdes') or public.in_tim(periode_id)) and oleh = auth.uid());
-- SPV boleh memberi nama blok BASTL (memulai penanaman): ubah blok, buat permintaan bibit, buat periode Cek 1
alter policy w on public.blok using (public.has_role('admin','exdas','bumdes','owner','suptend','spv')) with check (public.has_role('admin','suptend','spv') or public.can_see_layer(layer));
alter policy w on public.minta using (public.has_role('admin','owner','nursery','exdas','bumdes','spv')) with check (public.has_role('admin','owner','nursery','exdas','bumdes','spv'));
alter policy wi on public.periode with check (public.has_role('admin','owner','exdas','bumdes','suptend','spv') and public.can_see_blok(blok_id));
-- ===== Pinjam bedengan: bedengan dipakai sementara sebagai tahap lain (riwayat tercatat) =====
create table if not exists public.bedengan_pinjam (
  id uuid primary key default gen_random_uuid(),
  bedengan text not null references public.bedengan(kode),
  tahap text not null check (tahap in ('Penyapihan','Pembesaran','BST')),
  mulai date not null default current_date, alasan text,
  oleh uuid default auth.uid() references public.profiles(id), at timestamptz default now(),
  selesai_at timestamptz, selesai_oleh uuid references public.profiles(id), selesai_alasan text
);
create unique index if not exists bedengan_pinjam_aktif on public.bedengan_pinjam(bedengan) where selesai_at is null;
alter table public.bedengan_pinjam enable row level security;
drop policy if exists bp_r on public.bedengan_pinjam;
drop policy if exists bp_i on public.bedengan_pinjam;
drop policy if exists bp_u on public.bedengan_pinjam;
create policy bp_r on public.bedengan_pinjam for select to authenticated using (public.my_role() <> 'none');
create policy bp_i on public.bedengan_pinjam for insert to authenticated with check (public.has_role('admin','nursery'));
create policy bp_u on public.bedengan_pinjam for update to authenticated using (public.has_role('admin','nursery','crew'));
grant select, insert, update on public.bedengan_pinjam to authenticated;
drop trigger if exists bedengan_pinjam_t on public.bedengan_pinjam;
create trigger bedengan_pinjam_t before insert on public.bedengan_pinjam for each row execute function set_server_time('at');

-- kondisi aktual saat ini: PB-01 s/d PB-05 dan PB-10 s/d PB-17 dipakai sebagai BST (BST penuh)
insert into public.bedengan_pinjam (bedengan, tahap, mulai, alasan, oleh)
select b.kode, 'BST', coalesce((select min(l.tgl_masuk) from public.lot l where l.bedengan = b.kode and l.jumlah > 0), current_date), 'BST penuh (kondisi awal)',
       (select p.id from public.profiles p join auth.users u on u.id = p.id where u.email = 'casimin@padangbara.com')
from public.bedengan b
where b.kode in ('PB-01','PB-02','PB-03','PB-04','PB-05','PB-10','PB-11','PB-12','PB-13','PB-14','PB-15','PB-16','PB-17')
  and not exists (select 1 from public.bedengan_pinjam x where x.bedengan = b.kode and x.selesai_at is null);

-- ===== Blok gabungan beberapa petak/BASTL (dari SHP): rincian bagian {bastl, split, ha} =====
alter table public.blok add column if not exists bagian jsonb;
-- ===== Gudang: kondisi alat (baik / rusak) + riwayat =====
alter table public.alat add column if not exists rusak numeric not null default 0;
create table if not exists public.alat_log (
  id bigserial primary key,
  alat_id integer not null references public.alat(id) on delete cascade,
  tipe text not null check (tipe in ('rusak','baik','buang','hilang')),
  n numeric not null, ket text, oleh uuid default auth.uid() references public.profiles(id), nama_pencatat text, at timestamptz default now()
);
alter table public.alat_log enable row level security;
drop policy if exists al_r on public.alat_log;
drop policy if exists al_i on public.alat_log;
create policy al_r on public.alat_log for select to authenticated using (public.my_role() <> 'none');
create policy al_i on public.alat_log for insert to authenticated with check (public.has_role('admin','nursery','crew'));
grant select, insert on public.alat_log to authenticated;
grant usage, select on sequence public.alat_log_id_seq to authenticated;
drop trigger if exists alat_log_t on public.alat_log;
create trigger alat_log_t before insert on public.alat_log for each row execute function set_server_time('at');
-- crew gudang boleh mencatat kondisi alat
alter policy w on public.alat using (public.has_role('admin','nursery','crew'));

-- ===== Sisa material dikembalikan dari lapangan (vendor/GL) lalu ditimbang nursery =====
alter table public.kirim_mat add column if not exists kembali numeric, add column if not exists kembali_oleh uuid references public.profiles(id), add column if not exists kembali_at timestamptz, add column if not exists kembali_ket text;

-- ===== Umur tahap baru: Pembesaran 4 minggu, BST 1 minggu (tanggal masuk lot tidak diubah, umur tidak mundur) =====
update public.jenis set durasi_besar = 28, durasi_bst = 7;
alter table public.jenis alter column durasi_besar set default 28, alter column durasi_bst set default 7;
-- ===== Izin paksa: pindah Pembesaran → BST sebelum waktunya / kirim bibit belum siap; disetujui SPV atau Suptend =====
create table if not exists public.izin_paksa (
  id uuid primary key default gen_random_uuid(),
  tipe text not null check (tipe in ('pindah','kirim')),
  lot_id uuid references public.lot(id), jenis text references public.jenis(kode), n int not null check (n > 0),
  bedengan_asal text, bedengan_tujuan text, blok_id text references public.blok(id), minta_id uuid references public.minta(id),
  alasan text not null, nama_pencatat text,
  status text not null default 'menunggu' check (status in ('menunggu','disetujui','ditolak','dipakai','batal')),
  diminta_oleh uuid default auth.uid() references public.profiles(id), diminta_at timestamptz default now(),
  diputus_oleh uuid references public.profiles(id), diputus_at timestamptz, catatan text, dipakai_at timestamptz
);
alter table public.izin_paksa enable row level security;
drop policy if exists ip_r on public.izin_paksa;
drop policy if exists ip_i on public.izin_paksa;
drop policy if exists ip_u on public.izin_paksa;
create policy ip_r on public.izin_paksa for select to authenticated using (public.my_role() <> 'none');
create policy ip_i on public.izin_paksa for insert to authenticated with check (public.has_role('admin','nursery','crew'));
create policy ip_u on public.izin_paksa for update to authenticated using (public.has_role('admin','nursery','crew','spv','suptend'));
grant select, insert, update on public.izin_paksa to authenticated;
drop trigger if exists izin_paksa_t on public.izin_paksa;
create trigger izin_paksa_t before insert on public.izin_paksa for each row execute function set_server_time('diminta_at');

-- ===== Batalkan penyelesaian penanaman (vendor closing terlalu cepat): SPV / Suptend / admin =====
-- Periode kembali ke pelaksanaan, angka tertanam di BA PP dihapus, BA PP (bila sudah terbit) ditandai DIBATALKAN. Riwayat disimpan di periode.pp.batal.
alter table public.ba add column if not exists batal jsonb;
create or replace function public.batal_penyelesaian(p_periode uuid, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; n int; h jsonb;
begin
  if not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV, Suptend, atau admin yang boleh membatalkan penyelesaian'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status not in ('pp_diajukan','siap_inspeksi') then raise exception 'Hanya penanaman yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan'; end if;
  if exists (select 1 from public.sesi where periode_id = p.id) then raise exception 'Inspeksi sudah dimulai, penyelesaian tidak bisa dibatalkan'; end if;
  select coalesce(sum(t.n), 0) into n from public.tampung_log t where t.blok_id = p.blok_id and t.tipe = 'tanam';
  delete from public.tampung_log where blok_id = p.blok_id and tipe = 'tanam';
  h := jsonb_build_object('at', now(), 'oleh', auth.uid(), 'alasan', p_alasan, 'status', p.status, 'diajukan_at', p.pp->>'diajukan_at', 'diajukan_oleh', p.pp->>'oleh', 'tertanam', n, 'ba_id', p.pp->>'ba_id');
  update public.periode set status = 'pelaksanaan', vendor_selesai_at = null,
    pp = jsonb_build_object('batal', coalesce(p.pp->'batal', '[]'::jsonb) || jsonb_build_array(h)) where id = p.id;
  if p.pp ? 'ba_id' then update public.ba set batal = h where id = (p.pp->>'ba_id')::uuid; end if;
  return h;
end $$;
revoke all on function public.batal_penyelesaian(uuid, text) from public, anon;
grant execute on function public.batal_penyelesaian(uuid, text) to authenticated;

-- ===== Pengiriman selesai: GL Nursery menyatakan semua bibit & bahan penanaman sudah terkirim; baru setelah itu vendor bisa lapor selesai =====
alter table public.periode add column if not exists kirim_selesai jsonb;
create or replace function public.set_kirim_selesai(p_periode uuid, p_set boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; h jsonb;
begin
  if not public.has_role('admin','nursery') then raise exception 'Hanya GL Nursery atau admin yang boleh menyatakan pengiriman selesai'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status <> 'pelaksanaan' then raise exception 'Hanya penanaman yang sedang berjalan'; end if;
  if p_set then
    if exists (select 1 from public.kirim where blok_id = p.blok_id and status = 'dikirim') then raise exception 'Masih ada bibit dalam pengiriman. Tunggu diterima vendor dulu.'; end if;
    if exists (select 1 from public.kirim_mat where blok_id = p.blok_id and status = 'dikirim') then raise exception 'Masih ada bahan dalam pengiriman. Tunggu diterima vendor dulu.'; end if;
    update public.minta set status = 'selesai' where blok_id = p.blok_id and status = 'terbuka';
    h := jsonb_build_object('at', now(), 'oleh', auth.uid());
  end if;
  update public.periode set kirim_selesai = h where id = p.id;
  return h;
end $$;
revoke all on function public.set_kirim_selesai(uuid, boolean) from public, anon;
grant execute on function public.set_kirim_selesai(uuid, boolean) to authenticated;
-- pembatalan penyelesaian juga membuka lagi pengiriman (nursery bisa kirim kekurangannya lalu menyatakan selesai lagi)
create or replace function public.batal_penyelesaian(p_periode uuid, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; n int; h jsonb;
begin
  if not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV, Suptend, atau admin yang boleh membatalkan penyelesaian'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status not in ('pp_diajukan','siap_inspeksi') then raise exception 'Hanya penanaman yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan'; end if;
  if exists (select 1 from public.sesi where periode_id = p.id) then raise exception 'Inspeksi sudah dimulai, penyelesaian tidak bisa dibatalkan'; end if;
  select coalesce(sum(t.n), 0) into n from public.tampung_log t where t.blok_id = p.blok_id and t.tipe = 'tanam';
  delete from public.tampung_log where blok_id = p.blok_id and tipe = 'tanam';
  h := jsonb_build_object('at', now(), 'oleh', auth.uid(), 'alasan', p_alasan, 'status', p.status, 'diajukan_at', p.pp->>'diajukan_at', 'diajukan_oleh', p.pp->>'oleh', 'tertanam', n, 'ba_id', p.pp->>'ba_id');
  update public.periode set status = 'pelaksanaan', vendor_selesai_at = null, kirim_selesai = null,
    pp = jsonb_build_object('batal', coalesce(p.pp->'batal', '[]'::jsonb) || jsonb_build_array(h)) where id = p.id;
  if p.pp ? 'ba_id' then update public.ba set batal = h where id = (p.pp->>'ba_id')::uuid; end if;
  return h;
end $$;


-- ===== (revisi) Pembatalan penyelesaian / buka lagi pengiriman membuka lagi permintaan bibit blok =====
-- ===== Pengiriman selesai: GL Nursery menyatakan semua bibit & bahan penanaman sudah terkirim; baru setelah itu vendor bisa lapor selesai =====
alter table public.periode add column if not exists kirim_selesai jsonb;
create or replace function public.set_kirim_selesai(p_periode uuid, p_set boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; h jsonb;
begin
  if not public.has_role('admin','nursery') then raise exception 'Hanya GL Nursery atau admin yang boleh menyatakan pengiriman selesai'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status <> 'pelaksanaan' then raise exception 'Hanya penanaman yang sedang berjalan'; end if;
  if p_set then
    if exists (select 1 from public.kirim where blok_id = p.blok_id and status = 'dikirim') then raise exception 'Masih ada bibit dalam pengiriman. Tunggu diterima vendor dulu.'; end if;
    if exists (select 1 from public.kirim_mat where blok_id = p.blok_id and status = 'dikirim') then raise exception 'Masih ada bahan dalam pengiriman. Tunggu diterima vendor dulu.'; end if;
    update public.minta set status = 'selesai' where blok_id = p.blok_id and status = 'terbuka';
    h := jsonb_build_object('at', now(), 'oleh', auth.uid());
  else
    -- buka lagi permintaan bibit penanaman terakhir supaya nursery bisa mengirim kekurangannya
    update public.minta set status = 'terbuka' where id = (select id from public.minta where blok_id = p.blok_id and tipe = 'tanam' order by created_at desc limit 1);
  end if;
  update public.periode set kirim_selesai = h where id = p.id;
  return h;
end $$;
revoke all on function public.set_kirim_selesai(uuid, boolean) from public, anon;
grant execute on function public.set_kirim_selesai(uuid, boolean) to authenticated;
-- pembatalan penyelesaian juga membuka lagi pengiriman (nursery bisa kirim kekurangannya lalu menyatakan selesai lagi)
create or replace function public.batal_penyelesaian(p_periode uuid, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; n int; h jsonb;
begin
  if not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV, Suptend, atau admin yang boleh membatalkan penyelesaian'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status not in ('pp_diajukan','siap_inspeksi') then raise exception 'Hanya penanaman yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan'; end if;
  if exists (select 1 from public.sesi where periode_id = p.id) then raise exception 'Inspeksi sudah dimulai, penyelesaian tidak bisa dibatalkan'; end if;
  select coalesce(sum(t.n), 0) into n from public.tampung_log t where t.blok_id = p.blok_id and t.tipe = 'tanam';
  delete from public.tampung_log where blok_id = p.blok_id and tipe = 'tanam';
  h := jsonb_build_object('at', now(), 'oleh', auth.uid(), 'alasan', p_alasan, 'status', p.status, 'diajukan_at', p.pp->>'diajukan_at', 'diajukan_oleh', p.pp->>'oleh', 'tertanam', n, 'ba_id', p.pp->>'ba_id');
  update public.periode set status = 'pelaksanaan', vendor_selesai_at = null, kirim_selesai = null,
    pp = jsonb_build_object('batal', coalesce(p.pp->'batal', '[]'::jsonb) || jsonb_build_array(h)) where id = p.id;
  if p.pp ? 'ba_id' then update public.ba set batal = h where id = (p.pp->>'ba_id')::uuid; end if;
  -- buka lagi permintaan bibit penanaman terakhir supaya nursery bisa mengirim kekurangan bibit
  update public.minta set status = 'terbuka' where id = (select id from public.minta where blok_id = p.blok_id and tipe = 'tanam' order by created_at desc limit 1);
  return h;
end $$;

-- perbaikan sekali jalan: blok penanaman yang sedang berjalan (mis. HRP-35 setelah dibatalkan) dan belum dinyatakan
-- pengiriman selesai, tapi tidak punya permintaan bibit terbuka → buka lagi permintaan terakhirnya
update public.minta m set status = 'terbuka'
where m.id in (
  select distinct on (mm.blok_id) mm.id from public.minta mm
  join public.periode p on p.blok_id = mm.blok_id and p.tipe = 'cek1' and p.status = 'pelaksanaan' and p.kirim_selesai is null
  where mm.tipe = 'tanam'
    and not exists (select 1 from public.minta x where x.blok_id = mm.blok_id and x.status = 'terbuka')
  order by mm.blok_id, mm.created_at desc);

-- (revisi) batal_penyelesaian simpan foto
create or replace function public.batal_penyelesaian(p_periode uuid, p_alasan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.periode; n int; h jsonb;
begin
  if not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV, Suptend, atau admin yang boleh membatalkan penyelesaian'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan'; end if;
  if p.tipe <> 'cek1' or p.status not in ('pp_diajukan','siap_inspeksi') then raise exception 'Hanya penanaman yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan'; end if;
  if exists (select 1 from public.sesi where periode_id = p.id) then raise exception 'Inspeksi sudah dimulai, penyelesaian tidak bisa dibatalkan'; end if;
  select coalesce(sum(t.n), 0) into n from public.tampung_log t where t.blok_id = p.blok_id and t.tipe = 'tanam';
  delete from public.tampung_log where blok_id = p.blok_id and tipe = 'tanam';
  h := jsonb_build_object('at', now(), 'oleh', auth.uid(), 'alasan', p_alasan, 'status', p.status, 'diajukan_at', p.pp->>'diajukan_at', 'diajukan_oleh', p.pp->>'oleh', 'tertanam', n, 'ba_id', p.pp->>'ba_id', 'foto', p.pp->'foto', 'meta', p.pp->'meta');
  update public.periode set status = 'pelaksanaan', vendor_selesai_at = null, kirim_selesai = null,
    pp = jsonb_build_object('batal', coalesce(p.pp->'batal', '[]'::jsonb) || jsonb_build_array(h)) where id = p.id;
  if p.pp ? 'ba_id' then update public.ba set batal = h where id = (p.pp->>'ba_id')::uuid; end if;
  -- buka lagi permintaan bibit penanaman terakhir supaya nursery bisa mengirim kekurangan bibit
  update public.minta set status = 'terbuka' where id = (select id from public.minta where blok_id = p.blok_id and tipe = 'tanam' order by created_at desc limit 1);
  return h;
end $$;

-- termin pembayaran ExDAS: tanda sudah ditagih
alter table public.ba add column if not exists tagih jsonb;

-- ===== Slip gaji ExDAS: daftar pekerja, harga per Ha, nama HRGA Supt. (disimpan di setting) =====
insert into public.setting (k, v) values ('exdas_pekerja', '[]'), ('exdas_tarif', '3800000'), ('hrga_supt', '"M. Hazri"') on conflict (k) do nothing;
drop policy if exists setting_u on public.setting;
create policy setting_u on public.setting for update to authenticated using (public.has_role('admin','spv','suptend','admrek')) with check (public.has_role('admin','spv','suptend','admrek'));

-- pengajiran ExDAS (kasus khusus) per blok
insert into public.setting (k, v) values ('exdas_pengajiran', '{}') on conflict (k) do nothing;

-- harga vendor ExDAS baru: Rp 3.800.000/Ha (pengajiran tetap Rp 500.000/Ha)
update public.setting set v = '3800000' where k = 'exdas_tarif';

-- ===== Vendor: data diri crew ExDAS/BUMDES, pekerjaan khusus per blok, master harga (30 Nov 2026) =====
create table if not exists public.crew_vendor (
  id uuid primary key default gen_random_uuid(),
  vendor text not null check (vendor in ('exdas','bumdes')),
  nama text not null, jabatan text not null default 'Crew Reklamasi',
  nik text, jk text check (jk in ('L','P')), tempat_lahir text, tgl_lahir date, alamat text, no_hp text,
  bank text, no_rek text, tgl_masuk date, aktif boolean not null default true, ket text,
  created_by uuid default auth.uid() references public.profiles(id), created_at timestamptz not null default now()
);
alter table public.crew_vendor enable row level security;
drop policy if exists cv_r on public.crew_vendor; drop policy if exists cv_i on public.crew_vendor; drop policy if exists cv_u on public.crew_vendor; drop policy if exists cv_d on public.crew_vendor;
create policy cv_r on public.crew_vendor for select to authenticated using (public.has_role('admin','spv','suptend','admrek') or public.my_role() = vendor);
create policy cv_i on public.crew_vendor for insert to authenticated with check (public.has_role('admin','spv','suptend','admrek') or public.my_role() = vendor);
create policy cv_u on public.crew_vendor for update to authenticated using (public.has_role('admin','spv','suptend','admrek') or public.my_role() = vendor);
create policy cv_d on public.crew_vendor for delete to authenticated using (public.has_role('admin','spv','suptend','admrek'));
grant select, insert, update, delete on public.crew_vendor to authenticated;

create table if not exists public.pekerjaan_khusus (
  id uuid primary key default gen_random_uuid(),
  blok_id text not null references public.blok(id),
  vendor text not null check (vendor in ('exdas','bumdes')),
  kode text not null, nama text not null, satuan text not null default 'Ha',
  volume numeric not null check (volume > 0), harga numeric not null check (harga >= 0),
  pola text not null default 'tambahan' check (pola in ('tambahan','potong')),
  tanggal date not null default current_date, ket text, tagih jsonb, batal boolean not null default false,
  created_by uuid default auth.uid() references public.profiles(id), created_at timestamptz not null default now()
);
alter table public.pekerjaan_khusus enable row level security;
drop policy if exists pk_r on public.pekerjaan_khusus; drop policy if exists pk_i on public.pekerjaan_khusus; drop policy if exists pk_u on public.pekerjaan_khusus;
create policy pk_r on public.pekerjaan_khusus for select to authenticated using (public.can_see_blok(blok_id) and (public.my_role() not in ('exdas','bumdes') or public.my_role() = vendor));
create policy pk_i on public.pekerjaan_khusus for insert to authenticated with check (public.has_role('admin','spv','suptend','admrek'));
create policy pk_u on public.pekerjaan_khusus for update to authenticated using (public.has_role('admin','spv','suptend','admrek'));
grant select, insert, update on public.pekerjaan_khusus to authenticated;

-- master harga (riwayat per tanggal berlaku) dan rotasi BUMDES tanpa paket borongan
insert into public.setting (k, v) values
  ('master_harga', '[
    {"id":"h1","kode":"exdas_tanam","nama":"Penanaman (paket ExDAS)","vendor":"exdas","satuan":"Ha","harga":3800000,"berlaku":"2026-01-01","pola":"termin","ket":"Termin 1 75% setelah BA Penilaian Penyelesaian Pekerjaan, termin 2 25% setelah BA Penilaian Pekerjaan Retensi"},
    {"id":"h2","kode":"pengajiran","nama":"Pengajiran","vendor":"exdas","satuan":"Ha","harga":500000,"berlaku":"2026-01-01","pola":"potong","ket":"Kasus khusus, dibayar di depan lalu dipotong dari termin 1"},
    {"id":"h3","kode":"bumdes_rotasi","nama":"Pemeliharaan (paket rotasi BUMDES)","vendor":"bumdes","satuan":"Ha","harga":2060000,"berlaku":"2026-01-01","pola":"sekali","ket":"kegiatan pemeliharaan berupa penyiangan, pendangiran, pemupukan dan penyulaman"},
    {"id":"h4","kode":"penyemprotan","nama":"Penyemprotan","vendor":"bumdes","satuan":"Ha","harga":475500,"berlaku":"2026-01-01","pola":"tambahan","ket":""},
    {"id":"h5","kode":"penyiangan","nama":"Penyiangan","vendor":"bumdes","satuan":"Ha","harga":1152000,"berlaku":"2026-01-01","pola":"tambahan","ket":""}
  ]'),
  ('bumdes_tanpa_paket', '{}')
on conflict (k) do nothing;


-- ===== Aturan fleksibel (menu Aturan): angka aturan disimpan di setting k='aturan'; durasi per jenis jadi isian khusus opsional =====
insert into public.setting (k, v) values ('aturan', '{}'::jsonb) on conflict (k) do nothing;
alter table public.jenis alter column durasi_sapih drop not null, alter column durasi_besar drop not null, alter column durasi_bst drop not null;
alter table public.jenis alter column durasi_sapih drop default, alter column durasi_besar drop default, alter column durasi_bst drop default;
update public.jenis set durasi_sapih = null, durasi_besar = null, durasi_bst = null where durasi_sapih = 56 and durasi_besar = 28 and durasi_bst = 7;
