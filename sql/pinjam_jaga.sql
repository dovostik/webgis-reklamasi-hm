-- Pinjaman bedengan tidak boleh berakhir otomatis sebelum pernah diisi sejak disetujui.
-- Penjaga di server untuk HP yang masih memakai versi aplikasi lama (perubahannya diabaikan).
create or replace function public.bedengan_pinjam_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.selesai_at is null and new.selesai_at is not null and new.selesai_alasan = 'kosong (otomatis)' then
    if exists (select 1 from lot l where l.bedengan = old.bedengan and l.jumlah > 0)
       or not exists (select 1 from lot l where l.bedengan = old.bedengan and (l.created_at >= old.at
            or exists (select 1 from lot_log g where g.lot_id = l.id and g.at >= old.at))) then
      return null;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.bedengan_pinjam_jaga() from public, anon, authenticated;
drop trigger if exists bedengan_pinjam_jaga on public.bedengan_pinjam;
create trigger bedengan_pinjam_jaga before update on public.bedengan_pinjam for each row execute function public.bedengan_pinjam_jaga();
