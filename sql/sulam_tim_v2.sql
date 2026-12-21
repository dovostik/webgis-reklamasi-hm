-- Tim sulam v2: proses catatan dipisah jadi fungsi bersama, dipakai oleh
--  (1) sulam_kirim: HP harian kirim langsung (pakai token), dan
--  (2) sulam_terima: petugas vendor memasukkan data anggota yang diserahkan lewat QR (tanpa sinyal di HP anggota).
-- Catatan yang terlambat (anggota sudah "selesai" atau tim sudah ditutup) tetap diterima, karena sulam fisiknya sudah terjadi.
create or replace function public.sulam__proses(a public.sulam_anggota, m public.sulam_tim, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.periode; it jsonb; k text; res jsonb; done jsonb; out jsonb := '[]';
        t public.tag; v_jenis text; d float8; lim float8; la float8; lo float8;
begin
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    k := it->>'kind';
    select hasil into done from sulam_cid where cid = it->>'cid';
    if found then out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || done); continue; end if;
    begin
      if k = 'selesai' then update sulam_anggota set selesai_at = coalesce(selesai_at, now()) where id = a.id; res := jsonb_build_object('ok', true);
      elsif k <> 'sulam' then res := jsonb_build_object('ok', false, 'pesan', 'Jenis catatan tidak dikenal');
      else
        select * into p from periode where id = m.periode_id;
        select * into t from tag where id = it->>'tag';
        v_jenis := it->>'jenis'; la := (it->>'lat')::float8; lo := (it->>'lon')::float8;
        if not found or t.blok_id <> m.blok_id then res := jsonb_build_object('ok', false, 'pesan', 'Tag bukan milik blok ini');
        elsif p.status = 'inspeksi' then res := jsonb_build_object('ok', false, 'pesan', 'Sesi inspeksi GL sedang terbuka. Sulam belum bisa dicatat.');
        elsif t.status = 'disulam' then res := jsonb_build_object('ok', false, 'pesan', 'Tag ' || t.id || ' sudah disulam');
        elsif not sulam__ok(t, p) then res := jsonb_build_object('ok', false, 'pesan', 'Tag ini belum bisa disulam (status ' || t.status || ', periode ' || p.status || ')');
        elsif not (v_jenis = any (sulam__boleh(t.id))) then res := jsonb_build_object('ok', false, 'pesan', 'Jenis itu sudah pernah mati di titik ini atau tidak aktif');
        elsif la is null or lo is null then res := jsonb_build_object('ok', false, 'pesan', 'Posisi GPS belum ada');
        else
          d := null; lim := null;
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
  end loop;
  return out;
end $$;

create or replace function public.sulam_kirim(p_anggota uuid, p_token uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.sulam_anggota; m public.sulam_tim;
begin
  a := sulam__cek(p_anggota, p_token);
  select * into m from sulam_tim where id = a.tim_id;
  return sulam__proses(a, m, p_items);
end $$;

-- petugas vendor (login) memasukkan data anggota yang diserahkan lewat QR
create or replace function public.sulam_terima(p_tim uuid, p_anggota uuid, p_nama text, p_selesai boolean, p_items jsonb)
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
  if coalesce(p_selesai, false) then update sulam_anggota set selesai_at = coalesce(selesai_at, now()) where id = a.id; end if;
  return jsonb_build_object('nama', a.nama, 'hasil', hasil);
end $$;

revoke all on function public.sulam__proses(public.sulam_anggota, public.sulam_tim, jsonb) from public, anon, authenticated;
revoke all on function public.sulam_terima(uuid, uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.sulam_terima(uuid, uuid, text, boolean, jsonb) to authenticated;
grant execute on function public.sulam_kirim(uuid, uuid, jsonb) to anon, authenticated;
