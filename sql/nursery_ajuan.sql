-- Pengajuan nursery yang perlu persetujuan SPV / Suptend sebelum stok berubah
-- (pindah paksa, mati/afkir, selisih hitung, pinjam bedengan).
create table if not exists public.nursery_ajuan (
  id uuid primary key default gen_random_uuid(),
  jenis text[] not null default '{}',
  judul text not null,
  alasan text,
  ops jsonb not null default '[]',
  lot_ids uuid[] not null default '{}',
  bedengan text,
  nama_pencatat text,
  status text not null default 'menunggu' check (status in ('menunggu','disetujui','ditolak','batal')),
  diminta_oleh uuid references public.profiles(id) default auth.uid(),
  diminta_at timestamptz not null default now(),
  diputus_oleh uuid references public.profiles(id),
  diputus_at timestamptz,
  catatan text
);
alter table public.nursery_ajuan enable row level security;
drop policy if exists na_r on public.nursery_ajuan;
drop policy if exists na_i on public.nursery_ajuan;
drop policy if exists na_u on public.nursery_ajuan;
create policy na_r on public.nursery_ajuan for select to authenticated using (public.my_role() <> 'none');
create policy na_i on public.nursery_ajuan for insert to authenticated with check (public.has_role('admin','nursery','crew') and status = 'menunggu');
create policy na_u on public.nursery_ajuan for update to authenticated using (public.has_role('admin','nursery','crew','spv','suptend'));
grant select, insert, update on public.nursery_ajuan to authenticated;
drop trigger if exists nursery_ajuan_t on public.nursery_ajuan;
create trigger nursery_ajuan_t before insert on public.nursery_ajuan for each row execute function set_server_time('diminta_at');

-- status hanya boleh: disetujui lewat rpc; ditolak oleh SPV/Suptend/admin; batal oleh nursery/crew/admin; isi pengajuan tidak boleh diubah
create or replace function public.nursery_ajuan_jaga() returns trigger language plpgsql as $$
begin
  if old.status <> 'menunggu' then raise exception 'Pengajuan ini sudah %.', old.status using errcode = 'P0001'; end if;
  if new.ops is distinct from old.ops or new.lot_ids is distinct from old.lot_ids or new.judul is distinct from old.judul then raise exception 'Isi pengajuan tidak bisa diubah.' using errcode = 'P0001'; end if;
  if new.status = 'disetujui' and coalesce(current_setting('hm.ajuan', true), '') <> '1' then raise exception 'Setujui lewat tombol Setujui.' using errcode = 'P0001'; end if;
  if new.status = 'ditolak' and not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV atau Suptend yang bisa menolak.' using errcode = 'P0001'; end if;
  if new.status = 'batal' and not public.has_role('admin','nursery','crew') then raise exception 'Hanya nursery yang bisa membatalkan.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists nursery_ajuan_jaga on public.nursery_ajuan;
create trigger nursery_ajuan_jaga before update on public.nursery_ajuan for each row execute function public.nursery_ajuan_jaga();

-- setujui: jalankan rekaman perubahan sekaligus; batal semua bila stok lot sudah berubah sejak diajukan
create or replace function public.nursery_ajuan_setujui(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.nursery_ajuan; o jsonb; t text; cols text; cur int; n int := 0; pj text;
begin
  if not public.has_role('admin','spv','suptend') then raise exception 'Hanya SPV atau Suptend yang bisa menyetujui.' using errcode = 'P0001'; end if;
  select * into a from nursery_ajuan where id = p_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.' using errcode = 'P0001'; end if;
  if a.status <> 'menunggu' then raise exception 'Pengajuan ini sudah %.', a.status using errcode = 'P0001'; end if;
  if exists (select 1 from opname where status = 'berjalan') then raise exception 'Stock opname sedang berjalan. Setujui setelah opname selesai.' using errcode = 'P0001'; end if;
  for o in select value from jsonb_array_elements(a.ops) loop
    t := o->>'t';
    if t not in ('lot','lot_log','bedengan_pinjam','barang','barang_tx') then raise exception 'Tabel % tidak diizinkan.', t using errcode = 'P0001'; end if;
    if o->>'o' = 'ins' and t = 'bedengan_pinjam' then
      select tahap into pj from bedengan_pinjam where bedengan = o->'row'->>'bedengan' and selesai_at is null;
      if found then
        if pj = o->'row'->>'tahap' then n := n + 1; continue; end if; -- sudah dipinjam untuk tahap yang sama
        raise exception 'Bedengan % masih dipinjam sebagai %. Kembalikan dulu, lalu ajukan lagi.', o->'row'->>'bedengan', pj using errcode = 'P0001';
      end if;
    end if;
    if o->>'o' = 'stok' and t = 'barang' then
      update barang set stok = stok + (o->>'delta')::numeric where nama = o->>'nama' and stok is not null;
    elsif o->>'o' = 'ins' and t <> 'barang' then
      select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(o->'row') k
        where exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = k);
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', t, cols, cols, t) using o->'row';
    elsif o->>'o' = 'upd' and t = 'lot' then
      if o->'cek'->>'jumlah' is not null then
        select jumlah into cur from lot where id = (o->>'id')::uuid for update;
        if cur is distinct from (o->'cek'->>'jumlah')::int then
          raise exception 'Jumlah bibit di bedengan sudah berubah sejak diajukan (% → %). Tolak, lalu minta nursery mengajukan ulang.', o->'cek'->>'jumlah', coalesce(cur::text, 'tidak ada') using errcode = 'P0001';
        end if;
      end if;
      select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(o->'patch') k
        where k <> 'id' and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'lot' and c.column_name = k);
      if cols is not null then
        execute format('update public.lot set (%s) = (select %s from jsonb_populate_record(null::public.lot, $1)) where id = $2', cols, cols) using o->'patch', (o->>'id')::uuid;
      end if;
    else
      raise exception 'Operasi tidak dikenal.' using errcode = 'P0001';
    end if;
    n := n + 1;
  end loop;
  perform set_config('hm.ajuan', '1', true);
  update nursery_ajuan set status = 'disetujui', diputus_oleh = auth.uid(), diputus_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'ops', n);
end $$;
revoke all on function public.nursery_ajuan_setujui(uuid) from public, anon;
grant execute on function public.nursery_ajuan_setujui(uuid) to authenticated;
