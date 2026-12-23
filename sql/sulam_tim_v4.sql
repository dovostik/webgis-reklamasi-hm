-- Tim sulam v4: kind 'pasang' = pasang tag baru + sulam dalam satu catatan (petugas harian BUMDES/retensi)
create or replace function public.sulam__proses(a public.sulam_anggota, m public.sulam_tim, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.periode; it jsonb; k text; res jsonb; done jsonb; out jsonb := '[]';
        t public.tag; v_jenis text; d float8; lim float8; la float8; lo float8; v_jm text; v_jalur text;
begin
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    k := it->>'kind';
    select hasil into done from sulam_cid where cid = it->>'cid';
    if found then out := out || jsonb_build_array(jsonb_build_object('cid', it->>'cid') || done); continue; end if;
    begin
      if k = 'selesai' then update sulam_anggota set selesai_at = coalesce(selesai_at, now()) where id = a.id; res := jsonb_build_object('ok', true);
      elsif k = 'pasang' then
        -- perawatan BUMDES / retensi: pasang tag baru di ajir dan langsung catat bibit yang disulam (satu kali scan)
        select * into p from periode where id = m.periode_id;
        la := (it->>'lat')::float8; lo := (it->>'lon')::float8; v_jenis := it->>'jenis'; v_jm := nullif(it->>'jm', '');
        if p.status <> 'pelaksanaan' or p.tipe = 'cek1' then res := jsonb_build_object('ok', false, 'pesan', 'Pasang tag baru hanya saat perawatan atau retensi sedang berjalan');
        elsif coalesce(it->>'tag', '') = '' or exists (select 1 from tag where id = it->>'tag') then res := jsonb_build_object('ok', false, 'pesan', 'Tag ' || coalesce(it->>'tag', '') || ' sudah terpakai');
        elsif coalesce(it->>'kondisi', '') not in ('pmk', 'tergenang', 'berpasir', 'ob') then res := jsonb_build_object('ok', false, 'pesan', 'Kondisi tanah tidak valid');
        elsif not exists (select 1 from jenis j where j.kode = v_jenis and j.aktif is not false) then res := jsonb_build_object('ok', false, 'pesan', 'Jenis bibit sulam tidak valid');
        elsif v_jm is not null and v_jm = v_jenis then res := jsonb_build_object('ok', false, 'pesan', 'Jenis sulam tidak boleh sama dengan jenis yang mati');
        elsif la is null or lo is null then res := jsonb_build_object('ok', false, 'pesan', 'Posisi GPS belum ada');
        else
          select case when j.tipe = 'pionir' then 'pioneer' else 'sisipan' end into v_jalur from jenis j where j.kode = coalesce(v_jm, v_jenis);
          insert into tag (id, blok_id, periode_id, sumber, lon, lat, acc, low_acc, jalur, kondisi, status, created_by, pencatat)
            values (it->>'tag', m.blok_id, m.periode_id, 'vendor', lo, la, (it->>'acc')::real, coalesce((it->>'low')::boolean, false), coalesce(v_jalur, 'sisipan'), it->>'kondisi', 'disulam', m.oleh, a.nama);
          insert into tag_event (tag_id, periode_id, tipe, jenis, lon, lat, acc, oleh, client_at, pencatat, anggota_id)
            values (it->>'tag', m.periode_id, 'mati', v_jm, lo, la, (it->>'acc')::real, m.oleh, (it->>'client_at')::timestamptz, a.nama, a.id);
          insert into tag_event (tag_id, periode_id, tipe, jenis, lon, lat, acc, oleh, client_at, pencatat, anggota_id)
            values (it->>'tag', m.periode_id, 'sulam', v_jenis, lo, la, (it->>'acc')::real, m.oleh, (it->>'client_at')::timestamptz, a.nama, a.id);
          res := jsonb_build_object('ok', true);
        end if;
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

revoke all on function public.sulam__proses(public.sulam_anggota, public.sulam_tim, jsonb) from public, anon, authenticated;
