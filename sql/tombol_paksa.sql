-- Tombol paksa khusus admin: melewati kunci waktu/progress. Tidak menerbitkan atau menyetujui BA.
alter table public.periode add column if not exists paksa jsonb not null default '[]'::jsonb;

create or replace function public.paksa_jaga() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.paksa is distinct from old.paksa and auth.uid() is not null and public.my_role() <> 'admin' then
    raise exception 'Riwayat paksa hanya diubah admin';
  end if;
  return new;
end $f$;
drop trigger if exists paksa_jaga on public.periode;
create trigger paksa_jaga before update on public.periode for each row execute function public.paksa_jaga();

create or replace function public.paksa_periode(p_periode uuid, p_aksi text, p_alasan text, p_tanam jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare p public.periode; v2 boolean; v3 boolean; n int := 0; r record; h jsonb; ke text; al text := trim(coalesce(p_alasan, ''));
begin
  if public.my_role() <> 'admin' then raise exception 'Hanya admin yang boleh memakai tombol paksa' using errcode = 'P0001'; end if;
  if al = '' then raise exception 'Alasan wajib diisi' using errcode = 'P0001'; end if;
  select * into p from public.periode where id = p_periode for update;
  if not found then raise exception 'Pekerjaan tidak ditemukan' using errcode = 'P0001'; end if;
  if p.status in ('selesai', 'inspeksi') then raise exception 'Tidak bisa dipaksa: pekerjaan sudah selesai atau inspeksi sedang berjalan' using errcode = 'P0001'; end if;
  v2 := coalesce((p.hasil->>'v2')::boolean, false); v3 := coalesce((p.hasil->>'v3')::boolean, false);
  ke := p.status;

  if p_aksi = 'jeda' then
    update public.periode set pp = coalesce(pp, '{}'::jsonb) || jsonb_build_object('tanpa_jeda', jsonb_build_object('at', now(), 'alasan', al)) where id = p.id;

  elsif p_aksi = 'bibit' then
    if p.tipe <> 'rotasi' or p.status <> 'pelaksanaan' then raise exception 'Hanya untuk rotasi yang sedang dikerjakan' using errcode = 'P0001'; end if;
    update public.periode set pp = coalesce(pp, '{}'::jsonb) || jsonb_build_object('tanpa_tag', jsonb_build_object('at', now(), 'alasan', al)) where id = p.id;

  elsif p_aksi in ('tag', 'selesai') then
    if p_aksi = 'tag' and p.status not in ('pelaksanaan', 'sulam_gl') then raise exception 'Tidak ada tahap sulam yang bisa dipaksa' using errcode = 'P0001'; end if;
    if p_aksi = 'selesai' and (p.status <> 'pelaksanaan' or (p.tipe = 'retensi' and v2)) then raise exception 'Tahap ini tidak memakai tombol selesai' using errcode = 'P0001'; end if;
    -- tutup tag yang masih mati (tanpa jenis bibit: stok tidak berkurang, tidak dihitung sebagai bibit tertanam)
    for r in select t.id from public.tag t where t.blok_id = p.blok_id and t.status = 'mati' and (
        (p.status = 'sulam_gl' and (v2 or v3)) or (p.tipe = 'retensi' and v2)
        or (p.status = 'sulam_gl' and t.periode_id = p.id and t.sumber = 'gl')
        or (p.status = 'pelaksanaan' and t.periode_id = p.id and t.sumber = 'vendor'))
    loop
      insert into public.tag_event (tag_id, periode_id, tipe, oleh, client_at, manual, ket_manual)
        values (r.id, p.id, 'sulam', auth.uid(), now(), true, 'Dipaksa admin: ' || al);
      update public.tag set status = 'disulam' where id = r.id;
      n := n + 1;
    end loop;
    if p_aksi = 'selesai' then
      if p.tipe = 'cek1' then
        insert into public.tampung_log (blok_id, jenis, tipe, n, oleh)
          select p.blok_id, e.key, 'tanam', e.value::int, auth.uid() from jsonb_each_text(coalesce(p_tanam, '{}'::jsonb)) e where e.value::int > 0;
        if not exists (select 1 from public.tampung_log where blok_id = p.blok_id and tipe = 'tanam') then
          raise exception 'Belum ada bibit diterima di lapangan, penanaman tidak bisa dinyatakan selesai' using errcode = 'P0001'; end if;
        ke := 'pp_diajukan';
        update public.periode set status = ke, pp = coalesce(pp, '{}'::jsonb) || jsonb_build_object('diajukan_at', now(), 'oleh', auth.uid(), 'dipaksa', true) where id = p.id;
        update public.minta set status = 'selesai' where blok_id = p.blok_id and status = 'terbuka';
      else
        ke := 'siap_inspeksi';
        update public.periode set status = ke, vendor_selesai_at = now(),
          pp = coalesce(pp, '{}'::jsonb) || jsonb_build_object('diajukan_at', now(), 'oleh', auth.uid(), 'dipaksa', true)
            || case when p.tipe = 'rotasi' then jsonb_build_object('tanpa_tag', coalesce(pp->'tanpa_tag', jsonb_build_object('at', now(), 'alasan', al))) else '{}'::jsonb end
          where id = p.id;
      end if;
    end if;
  else
    raise exception 'Aksi tidak dikenal' using errcode = 'P0001';
  end if;

  h := jsonb_build_object('at', now(), 'oleh', auth.uid(), 'aksi', p_aksi, 'alasan', al, 'dari', p.status, 'ke', ke, 'tag', n);
  update public.periode set paksa = paksa || jsonb_build_array(h) where id = p.id;
  return h;
end $f$;
revoke all on function public.paksa_periode(uuid, text, text, jsonb) from public, anon;
grant execute on function public.paksa_periode(uuid, text, text, jsonb) to authenticated;
