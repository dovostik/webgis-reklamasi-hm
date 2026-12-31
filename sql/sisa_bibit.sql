-- Sisa bibit yang TIDAK kembali ke nursery: dipakai di blok lain (pindah), mati/rusak di lapangan, atau sebab lain.
alter table public.tampung_log add column if not exists ket text;
alter table public.tampung_log add column if not exists tujuan text references public.blok(id);
alter table public.tampung_log drop constraint if exists tampung_log_tipe_check;
alter table public.tampung_log add constraint tampung_log_tipe_check check (tipe in ('tanam','kembali','afkir','pindah','mati','lain'));

drop policy if exists r on public.tampung_log;
create policy r on public.tampung_log for select to authenticated
  using (public.can_see_blok(blok_id) or (tujuan is not null and public.can_see_blok(tujuan)));

create or replace function public.sulam__stok(p_blok text)
returns jsonb language sql stable security definer set search_path = public as $$
  with kir as (select jenis, sum(n) n from kirim where blok_id = p_blok and status = 'diterima' group by jenis),
  ev as (select e.tag_id, e.tipe, e.jenis, sum(case when e.tipe = 'mati' then 1 else 0 end) over (partition by e.tag_id order by e.at, e.id) grp
         from tag_event e join tag t on t.id = e.tag_id where t.blok_id = p_blok),
  sul as (select jenis, count(*) n from (select distinct on (tag_id, grp) tag_id, grp, jenis from ev where tipe = 'sulam' and jenis is not null order by tag_id, grp) x group by jenis),
  tam as (select jenis, sum(n) n from tampung_log where blok_id = p_blok group by jenis),
  msk as (select jenis, sum(n) n from tampung_log where tujuan = p_blok and tipe = 'pindah' group by jenis),
  kem as (select jenis, sum(n) n from kembali where blok_id = p_blok group by jenis),
  jj as (select jenis from kir union select jenis from sul union select jenis from tam union select jenis from kem union select jenis from msk)
  select coalesce(jsonb_object_agg(jenis, v) filter (where v > 0), '{}') from (
    select jj.jenis, coalesce((select n from kir where kir.jenis = jj.jenis), 0) + coalesce((select n from msk where msk.jenis = jj.jenis), 0)
      - coalesce((select n from sul where sul.jenis = jj.jenis), 0)
      - coalesce((select n from tam where tam.jenis = jj.jenis), 0) - coalesce((select n from kem where kem.jenis = jj.jenis), 0) v from jj) z
$$;

create or replace function public.tampung_cek() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipe in ('pindah','mati','lain') then
    if not can_see_blok(new.blok_id) then raise exception 'Blok ini bukan bagian akun Anda.' using errcode = 'P0001'; end if;
    if coalesce(trim(new.ket), '') = '' then raise exception 'Keterangan wajib diisi.' using errcode = 'P0001'; end if;
    if new.tipe = 'pindah' and (new.tujuan is null or new.tujuan = new.blok_id or not can_see_blok(new.tujuan)) then
      raise exception 'Pilih blok tujuan.' using errcode = 'P0001'; end if;
    if coalesce((sulam__stok(new.blok_id)->>new.jenis)::int, 0) < new.n then
      raise exception 'Jumlah melebihi bibit yang ada di lapangan.' using errcode = 'P0001'; end if;
  end if;
  if new.tipe <> 'pindah' then new.tujuan := null; end if;
  return new;
end $$;
revoke all on function public.tampung_cek() from public, anon, authenticated;
drop trigger if exists tampung_cek on public.tampung_log;
create trigger tampung_cek before insert on public.tampung_log for each row execute function public.tampung_cek();
