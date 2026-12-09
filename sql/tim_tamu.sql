-- Anggota tim inspeksi tanpa login: HP crew scan QR "Tambah anggota" dari GL, lalu mencatat lewat fungsi di bawah
-- (kunci anon). Hak akses dibatasi ke satu sesi lewat token rahasia per anggota.
alter table public.sesi_anggota alter column oleh drop not null;
alter table public.sesi_anggota add column if not exists tamu boolean not null default false;

create table if not exists public.tim_token (anggota_id uuid primary key references public.sesi_anggota(id) on delete cascade, token uuid not null default gen_random_uuid());
alter table public.tim_token enable row level security; -- tanpa policy: hanya fungsi security definer yang membaca
create table if not exists public.tim_cid (cid text primary key, anggota_id uuid, hasil jsonb, at timestamptz default now());
alter table public.tim_cid enable row level security;

create or replace function public.tim__cek(p_anggota uuid, p_token uuid)
returns public.sesi_anggota language plpgsql stable security definer set search_path = public as $$
declare a public.sesi_anggota;
begin
  select sa.* into a from sesi_anggota sa join tim_token t on t.anggota_id = sa.id where sa.id = p_anggota and t.token = p_token;
  if not found then raise exception 'Akses tim tidak berlaku. Scan ulang QR dari GL.' using errcode = 'P0001'; end if;
  return a;
end $$;

create or replace function public.tim__paket(p_sesi uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sesi', (select jsonb_build_object('id', s.id, 'tipe', s.tipe, 'blok_id', s.blok_id, 'periode_id', s.periode_id, 'selesai_at', s.selesai_at, 'mulai_at', s.mulai_at,
              'ketua', (select nama from profiles where id = s.oleh), 'track', s.track) from sesi s where s.id = p_sesi),
    'periode', (select jsonb_build_object('id', p.id, 'tipe', p.tipe, 'nomor', p.nomor, 'vendor', p.vendor) from sesi s join periode p on p.id = s.periode_id where s.id = p_sesi),
    'blok', (select jsonb_build_object('id', b.id, 'nama', b.nama, 'layer', b.layer, 'kode_bastl', b.kode_bastl, 'geom', b.geom) from sesi s join blok b on b.id = s.blok_id where s.id = p_sesi),
    'tag', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'lat', t.lat, 'lon', t.lon, 'status', t.status, 'sumber', t.sumber, 'periode_id', t.periode_id, 'jalur', t.jalur, 'kondisi', t.kondisi, 'acc', t.acc, 'low_acc', t.low_acc,
              'sulam_at', (select max(e.at) from tag_event e where e.tag_id = t.id and e.tipe = 'sulam'),
              'jenis_akhir', (select e.jenis from tag_event e where e.tag_id = t.id and e.tipe in ('sulam', 'mati') and e.jenis is not null order by e.at desc limit 1)))
              from sesi s join tag t on t.blok_id = s.blok_id where s.id = p_sesi), '[]'),
    'nilai', coalesce((select jsonb_agg(jsonb_build_object('tag_id', e.tag_id, 'tipe', e.tipe, 'anggota_id', e.anggota_id)) from tag_event e where e.sesi_id = p_sesi), '[]'),
    'anggota', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nama', a.nama, 'joined_at', a.joined_at, 'selesai_at', a.selesai_at, 'track', a.track) order by a.joined_at) from sesi_anggota a where a.sesi_id = p_sesi), '[]'),
    'jenis', coalesce((select jsonb_agg(jsonb_build_object('kode', j.kode, 'nama', j.nama, 'tipe', j.tipe) order by j.nama) from jenis j where j.aktif is not false), '[]'),
    'server_at', now())
$$;

-- gabung: butuh kode QR terbaru dari GL. Mengembalikan id anggota + token rahasia + paket data blok
create or replace function public.tim_gabung(p_sesi uuid, p_kode text, p_nama text, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.sesi; v_id uuid := coalesce(p_id, gen_random_uuid()); v_tok uuid;
begin
  select * into s from sesi where id = p_sesi;
  if not found or s.selesai_at is not null then raise exception 'Sesi inspeksi ini sudah ditutup atau tidak ditemukan.' using errcode = 'P0001'; end if;
  if s.kode is null or s.kode <> p_kode then raise exception 'QR sudah tidak berlaku. Minta GL menampilkan QR terbaru.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_nama), '') = '' then raise exception 'Isi nama Anda.' using errcode = 'P0001'; end if;
  if exists (select 1 from sesi_anggota where id = v_id) then
    if not exists (select 1 from sesi_anggota where id = v_id and sesi_id = p_sesi and tamu) then raise exception 'ID anggota bentrok.' using errcode = 'P0001'; end if;
    select token into v_tok from tim_token where anggota_id = v_id;
  else
    insert into sesi_anggota (id, sesi_id, oleh, nama, kode, track, tamu) values (v_id, p_sesi, null, left(trim(p_nama), 60), p_kode, '[]', true);
    insert into tim_token (anggota_id) values (v_id) returning token into v_tok;
  end if;
  return jsonb_build_object('anggota_id', v_id, 'token', v_tok, 'paket', tim__paket(p_sesi));
end $$;

create or replace function public.tim_paket(p_anggota uuid, p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.sesi_anggota;
begin a := tim__cek(p_anggota, p_token); return tim__paket(a.sesi_id) || jsonb_build_object('saya', jsonb_build_object('id', a.id, 'nama', a.nama, 'selesai_at', a.selesai_at)); end $$;

-- kirim catatan antrean dari HP crew. Setiap item punya cid unik (aman dikirim ulang).
-- kind: baru {tag, lon, lat, acc, low, jalur, jenis, kondisi, client_at} | hidup/mati {tag, lon, lat, acc, client_at} | track {track} | selesai {track}
create or replace function public.tim_kirim(p_anggota uuid, p_token uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.sesi_anggota; s public.sesi; it jsonb; out jsonb := '[]'; res jsonb; t public.tag; v_jenis text; k text; done jsonb;
begin
  a := tim__cek(p_anggota, p_token);
  select * into s from sesi where id = a.sesi_id;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    k := it->>'kind';
    select hasil into done from tim_cid where cid = it->>'cid';
    if found then out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || done); continue; end if;
    begin
      if s.selesai_at is not null and k <> 'track' then res := jsonb_build_object('ok', false, 'pesan', 'Sesi sudah ditutup GL');
      elsif a.selesai_at is not null and k not in ('track', 'selesai') then res := jsonb_build_object('ok', false, 'pesan', 'Bagian Anda sudah ditandai selesai');
      elsif k = 'track' then
        update sesi_anggota set track = coalesce(it->'track', '[]') where id = a.id; res := jsonb_build_object('ok', true);
      elsif k = 'selesai' then
        update sesi_anggota set track = coalesce(it->'track', track), selesai_at = coalesce(selesai_at, now()) where id = a.id; res := jsonb_build_object('ok', true);
      elsif k = 'baru' then
        if s.tipe = 'verifikasi' then res := jsonb_build_object('ok', false, 'pesan', 'Verifikasi hanya untuk tag GL periode ini');
        elsif exists (select 1 from tag where id = it->>'tag') then res := jsonb_build_object('ok', false, 'pesan', 'Tag ' || (it->>'tag') || ' sudah terpakai');
        else
          insert into tag (id, blok_id, periode_id, sumber, lon, lat, acc, low_acc, jalur, kondisi, status, created_by, pencatat)
            values (it->>'tag', s.blok_id, s.periode_id, 'gl', (it->>'lon')::float8, (it->>'lat')::float8, (it->>'acc')::real, coalesce((it->>'low')::boolean, false), it->>'jalur', it->>'kondisi', 'mati', s.oleh, a.nama);
          insert into tag_event (tag_id, periode_id, sesi_id, tipe, jenis, lon, lat, acc, oleh, client_at, pencatat, anggota_id)
            values (it->>'tag', s.periode_id, s.id, 'mati', it->>'jenis', (it->>'lon')::float8, (it->>'lat')::float8, (it->>'acc')::real, s.oleh, (it->>'client_at')::timestamptz, a.nama, a.id);
          res := jsonb_build_object('ok', true);
        end if;
      elsif k in ('hidup', 'mati') then
        select * into t from tag where id = it->>'tag';
        if not found or t.blok_id <> s.blok_id then res := jsonb_build_object('ok', false, 'pesan', 'Tag bukan milik blok ini');
        elsif s.tipe = 'verifikasi' and not (t.sumber = 'gl' and t.periode_id = s.periode_id) then res := jsonb_build_object('ok', false, 'pesan', 'Verifikasi hanya untuk tag GL periode ini');
        elsif exists (select 1 from tag_event where sesi_id = s.id and tag_id = t.id) then res := jsonb_build_object('ok', false, 'pesan', 'Tag sudah dinilai di sesi ini');
        elsif k = 'hidup' and t.status = 'mati' then res := jsonb_build_object('ok', false, 'pesan', 'Tag masih mati (belum disulam)');
        else
          select e.jenis into v_jenis from tag_event e where e.tag_id = t.id and e.tipe in ('sulam', 'mati') and e.jenis is not null order by e.at desc limit 1;
          insert into tag_event (tag_id, periode_id, sesi_id, tipe, jenis, lon, lat, acc, oleh, client_at, pencatat, anggota_id)
            values (t.id, s.periode_id, s.id, k, case when k = 'mati' then v_jenis end, (it->>'lon')::float8, (it->>'lat')::float8, (it->>'acc')::real, s.oleh, (it->>'client_at')::timestamptz, a.nama, a.id);
          if k = 'hidup' then update tag set status = 'closed' where id = t.id;
          else update tag set status = 'mati', sumber = 'gl', periode_id = s.periode_id where id = t.id; end if;
          res := jsonb_build_object('ok', true);
        end if;
      else res := jsonb_build_object('ok', false, 'pesan', 'Jenis catatan tidak dikenal');
      end if;
    exception when others then res := jsonb_build_object('ok', false, 'pesan', sqlerrm);
    end;
    if k <> 'track' then insert into tim_cid (cid, anggota_id, hasil) values (it->>'cid', a.id, res) on conflict do nothing; end if;
    out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || res);
  end loop;
  return out;
end $$;

revoke all on function public.tim__cek(uuid, uuid), public.tim__paket(uuid) from public, anon, authenticated;
grant execute on function public.tim_gabung(uuid, text, text, uuid), public.tim_paket(uuid, uuid), public.tim_kirim(uuid, uuid, jsonb) to anon, authenticated;

-- tim_kirim2: anggota yang bergabung tanpa sinyal didaftarkan saat data pertama sampai (dari HP crew atau HP GL)
-- (lihat migrasi tim_kirim2_offline)
