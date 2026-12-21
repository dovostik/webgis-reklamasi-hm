-- Tim sulam vendor (ExDAS/BUMDES): petugas vendor membuka tim sulam di satu blok dan menampilkan QR.
-- Tenaga harian scan QR itu (tanpa login), lalu mencatat sulam tag GL lewat fungsi di bawah.
-- Aturan sama dengan sulam di HP petugas: tag harus mati, periode sulam, jenis boleh untuk titik, stok ada, posisi <= 15 m.
create table if not exists public.sulam_tim (
  id uuid primary key, blok_id text not null, periode_id uuid not null, vendor text not null,
  oleh uuid not null, kode text not null default encode(gen_random_bytes(6), 'hex'),
  mulai_at timestamptz not null default now(), selesai_at timestamptz);
create table if not exists public.sulam_anggota (
  id uuid primary key, tim_id uuid not null references public.sulam_tim(id) on delete cascade,
  nama text not null,
  joined_at timestamptz not null default now(), selesai_at timestamptz);
create table if not exists public.sulam_token (anggota_id uuid primary key references public.sulam_anggota(id) on delete cascade, token uuid not null default gen_random_uuid());
create table if not exists public.sulam_cid (cid text primary key, anggota_id uuid, hasil jsonb, at timestamptz default now());
alter table public.sulam_tim enable row level security;
alter table public.sulam_anggota enable row level security;
alter table public.sulam_cid enable row level security;
alter table public.sulam_token enable row level security; -- tanpa policy: hanya fungsi security definer yang membaca

drop policy if exists st_r on public.sulam_tim; drop policy if exists st_w on public.sulam_tim;
create policy st_r on public.sulam_tim for select using (can_see_blok(blok_id));
create policy st_w on public.sulam_tim for all
  using (has_role('admin') or (has_role('exdas', 'bumdes') and oleh = auth.uid()))
  with check (has_role('admin') or (has_role('exdas', 'bumdes') and oleh = auth.uid() and can_see_blok(blok_id)));
drop policy if exists sg_r on public.sulam_anggota; drop policy if exists sg_u on public.sulam_anggota;
create policy sg_r on public.sulam_anggota for select using (exists (select 1 from sulam_tim t where t.id = tim_id and can_see_blok(t.blok_id)));
create policy sg_u on public.sulam_anggota for all
  using (exists (select 1 from sulam_tim t where t.id = tim_id and (t.oleh = auth.uid() or has_role('admin'))))
  with check (exists (select 1 from sulam_tim t where t.id = tim_id and (t.oleh = auth.uid() or has_role('admin'))));

create or replace function public.sulam__cek(p_anggota uuid, p_token uuid)
returns public.sulam_anggota language plpgsql stable security definer set search_path = public as $$
declare a public.sulam_anggota;
begin
  select sa.* into a from sulam_anggota sa join sulam_token k on k.anggota_id = sa.id where sa.id = p_anggota and k.token = p_token;
  if not found then raise exception 'Akses tim sulam tidak berlaku. Scan ulang QR dari petugas.' using errcode = 'P0001'; end if;
  return a;
end $$;

-- stok bibit di lapangan blok (sama dengan L.stokTampung di aplikasi)
create or replace function public.sulam__stok(p_blok text)
returns jsonb language sql stable security definer set search_path = public as $$
  with kir as (select jenis, sum(n) n from kirim where blok_id = p_blok and status = 'diterima' group by jenis),
  ev as (select e.tag_id, e.tipe, e.jenis, sum(case when e.tipe = 'mati' then 1 else 0 end) over (partition by e.tag_id order by e.at, e.id) grp
         from tag_event e join tag t on t.id = e.tag_id where t.blok_id = p_blok),
  sul as (select jenis, count(*) n from (select distinct on (tag_id, grp) tag_id, grp, jenis from ev where tipe = 'sulam' and jenis is not null order by tag_id, grp) x group by jenis),
  tam as (select jenis, sum(n) n from tampung_log where blok_id = p_blok group by jenis),
  kem as (select jenis, sum(n) n from kembali where blok_id = p_blok group by jenis),
  jj as (select jenis from kir union select jenis from sul union select jenis from tam union select jenis from kem)
  select coalesce(jsonb_object_agg(jenis, v) filter (where v > 0), '{}') from (
    select jj.jenis, coalesce((select n from kir where kir.jenis = jj.jenis), 0) - coalesce((select n from sul where sul.jenis = jj.jenis), 0)
      - coalesce((select n from tam where tam.jenis = jj.jenis), 0) - coalesce((select n from kem where kem.jenis = jj.jenis), 0) v from jj) z
$$;

-- jenis yang boleh untuk satu titik (sama dengan L.allowed)
create or replace function public.sulam__boleh(p_tag text)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(j.kode order by j.nama), '{}') from jenis j, tag t
  where t.id = p_tag and j.aktif is not false
    and not exists (select 1 from tag_event e where e.tag_id = t.id and e.tipe = 'mati' and e.jenis = j.kode)
    and case t.kondisi when 'tergenang' then j.tergenang is true when 'berpasir' then j.berpasir is true when 'ob' then j.ob is true else true end
$$;

-- apakah tag ini boleh disulam sekarang (sama dengan vendorOk di aplikasi)
create or replace function public.sulam__ok(p_tag public.tag, p_per public.periode)
returns boolean language sql immutable as $$
  select p_tag.status = 'mati' and p_per.id is not null and (
    (p_tag.sumber = 'vendor' and p_per.status = 'pelaksanaan') or (p_tag.sumber = 'gl' and p_per.status = 'sulam_gl')
    or (p_per.status = 'pelaksanaan' and p_per.tipe <> 'cek1'))
$$;

create or replace function public.sulam__paket(p_tim uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tim', jsonb_build_object('id', m.id, 'blok_id', m.blok_id, 'selesai_at', m.selesai_at, 'ketua', (select nama from profiles where id = m.oleh), 'vendor', m.vendor),
    'periode', jsonb_build_object('id', p.id, 'tipe', p.tipe, 'status', p.status),
    'blok', (select jsonb_build_object('id', b.id, 'nama', b.nama, 'geom', b.geom) from blok b where b.id = m.blok_id),
    'terbuka', (p.status not in ('inspeksi', 'selesai')),
    'tag', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'lat', t.lat, 'lon', t.lon, 'status', t.status, 'kondisi', t.kondisi, 'low_acc', t.low_acc, 'acc', t.acc,
              'ok', sulam__ok(t, p), 'boleh', sulam__boleh(t.id))) from tag t where t.blok_id = m.blok_id and t.status in ('mati', 'disulam')), '[]'),
    'stok', sulam__stok(m.blok_id),
    'jenis', coalesce((select jsonb_agg(jsonb_build_object('kode', j.kode, 'nama', j.nama) order by j.nama) from jenis j where j.aktif is not false), '[]'),
    'server_at', now())
  from sulam_tim m join periode p on p.id = m.periode_id where m.id = p_tim
$$;

create or replace function public.sulam_gabung(p_tim uuid, p_kode text, p_nama text, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.sulam_tim; v_id uuid := coalesce(p_id, gen_random_uuid()); v_tok uuid;
begin
  select * into m from sulam_tim where id = p_tim;
  if not found or m.selesai_at is not null then raise exception 'Tim sulam ini sudah ditutup atau tidak ditemukan.' using errcode = 'P0001'; end if;
  if m.kode <> p_kode then raise exception 'QR sudah tidak berlaku. Minta petugas menampilkan QR terbaru.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_nama), '') = '' then raise exception 'Isi nama Anda.' using errcode = 'P0001'; end if;
  if exists (select 1 from sulam_anggota where id = v_id) then
    select k.token into v_tok from sulam_anggota sa join sulam_token k on k.anggota_id = sa.id where sa.id = v_id and sa.tim_id = p_tim;
    if v_tok is null then raise exception 'ID anggota bentrok.' using errcode = 'P0001'; end if;
  else
    insert into sulam_anggota (id, tim_id, nama) values (v_id, p_tim, left(trim(p_nama), 60));
    insert into sulam_token (anggota_id) values (v_id) returning token into v_tok;
  end if;
  return jsonb_build_object('anggota_id', v_id, 'token', v_tok, 'paket', sulam__paket(p_tim));
end $$;

create or replace function public.sulam_paket(p_anggota uuid, p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.sulam_anggota;
begin a := sulam__cek(p_anggota, p_token);
  return sulam__paket(a.tim_id) || jsonb_build_object('saya', jsonb_build_object('id', a.id, 'nama', a.nama, 'selesai_at', a.selesai_at),
    'jumlah_saya', (select count(*) from tag_event e where e.anggota_id = a.id and e.tipe = 'sulam')); end $$;

-- items: [{cid, kind:'sulam', tag, jenis, lon, lat, acc, client_at}] atau {cid, kind:'selesai'}
create or replace function public.sulam_kirim(p_anggota uuid, p_token uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.sulam_anggota; m public.sulam_tim; p public.periode; it jsonb; k text; res jsonb; done jsonb; out jsonb := '[]';
        t public.tag; v_jenis text; d float8; lim float8; la float8; lo float8;
begin
  a := sulam__cek(p_anggota, p_token);
  select * into m from sulam_tim where id = a.tim_id;
  select * into p from periode where id = m.periode_id;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    k := it->>'kind';
    select hasil into done from sulam_cid where cid = it->>'cid';
    if found then out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || done); continue; end if;
    begin
      if k = 'selesai' then update sulam_anggota set selesai_at = coalesce(selesai_at, now()) where id = a.id; res := jsonb_build_object('ok', true);
      elsif k <> 'sulam' then res := jsonb_build_object('ok', false, 'pesan', 'Jenis catatan tidak dikenal');
      elsif m.selesai_at is not null then res := jsonb_build_object('ok', false, 'pesan', 'Tim sulam sudah ditutup petugas');
      elsif a.selesai_at is not null then res := jsonb_build_object('ok', false, 'pesan', 'Bagian Anda sudah ditandai selesai');
      else
        select * into p from periode where id = m.periode_id;
        select * into t from tag where id = it->>'tag';
        v_jenis := it->>'jenis'; la := (it->>'lat')::float8; lo := (it->>'lon')::float8;
        if not found or t.blok_id <> m.blok_id then res := jsonb_build_object('ok', false, 'pesan', 'Tag bukan milik blok ini');
        elsif p.status = 'inspeksi' then res := jsonb_build_object('ok', false, 'pesan', 'Sesi inspeksi GL sedang terbuka. Sulam belum bisa dicatat.');
        elsif t.status = 'disulam' then res := jsonb_build_object('ok', false, 'pesan', 'Tag ' || t.id || ' sudah disulam');
        elsif not sulam__ok(t, p) then res := jsonb_build_object('ok', false, 'pesan', 'Tag ini belum bisa disulam (status ' || t.status || ', periode ' || p.status || ')');
        elsif not (v_jenis = any (sulam__boleh(t.id))) then res := jsonb_build_object('ok', false, 'pesan', 'Jenis itu tidak boleh untuk titik ini');
        elsif coalesce((sulam__stok(m.blok_id)->>v_jenis)::int, 0) <= 0 then res := jsonb_build_object('ok', false, 'pesan', 'Stok bibit jenis itu di blok habis');
        elsif la is null or lo is null then res := jsonb_build_object('ok', false, 'pesan', 'Posisi GPS belum ada');
        else
          if t.lat is not null then
            d := 6371000 * 2 * asin(least(1, sqrt(power(sin(radians(la - t.lat) / 2), 2) + cos(radians(t.lat)) * cos(radians(la)) * power(sin(radians(lo - t.lon) / 2), 2))));
            lim := 15 + case when t.low_acc then coalesce(t.acc, 0) else 0 end;
          end if;
          if d is not null and d > lim then res := jsonb_build_object('ok', false, 'pesan', 'Posisi ' || round(d) || ' m dari titik tag (batas ' || round(lim) || ' m)');
          else
            insert into tag_event (tag_id, periode_id, tipe, jenis, lon, lat, acc, oleh, client_at, pencatat, anggota_id)
              values (t.id, m.periode_id, 'sulam', v_jenis, lo, la, (it->>'acc')::real, m.oleh, (it->>'client_at')::timestamptz, a.nama, a.id);
            update tag set status = 'disulam' where id = t.id;
            res := jsonb_build_object('ok', true);
          end if;
        end if;
      end if;
    exception when others then res := jsonb_build_object('ok', false, 'pesan', sqlerrm);
    end;
    insert into sulam_cid (cid, anggota_id, hasil) values (it->>'cid', a.id, res) on conflict do nothing;
    out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || res);
    d := null; lim := null;
  end loop;
  return out;
end $$;

revoke all on function public.sulam__cek(uuid, uuid), public.sulam__stok(text), public.sulam__boleh(text), public.sulam__ok(public.tag, public.periode), public.sulam__paket(uuid) from public, anon, authenticated;
grant execute on function public.sulam_gabung(uuid, text, text, uuid), public.sulam_paket(uuid, uuid), public.sulam_kirim(uuid, uuid, jsonb) to anon, authenticated;
