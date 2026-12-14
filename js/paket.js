// Paket pekerjaan rotasi perawatan BUMDES, diatur SPV / Suptend per rotasi di halaman blok.
// - Item paket standar boleh diganti item lain (mis. penebasan → penyemprotan Round Up): harga paket tetap.
// - Item tambahan di luar paket: dibayar terpisah (pekerjaan khusus, harga dari Master harga).
// Item menentukan permintaan material ke Gudang (NPK 100 g/pohon, Round Up 4 L/Ha) dan foto wajib saat "Perawatan selesai".
import { S, L, ins, upd, $$, toast, sheet, uid, notify } from './core.js';
import * as G from './logic.js';
import { isRole } from './app.js';
import { hargaRow } from './bayar.js';
const { esc, fmt, tgl } = G;
const IT = G.ITEM_RAWAT;
export const canPaket = () => isRole('admin', 'spv', 'suptend');
const nmOf = id => S.profiles.find(p => p.id === id)?.nama || '';
const haOf = b => Math.round((Number(b.ha) || 0) * 100) / 100;
const matTxt = (k, b) => { const n = G.needs(b.ha); return k === 'pupuk' ? `NPK ${fmt(n.npkRawat, 1)} kg` : k === 'semprot' ? `Round Up ${fmt(n.roundup, 1)} liter` : ''; };

export function paketCard(b, p) {
  if (!p || p.tipe !== 'rotasi' || isRole('nursery', 'crew')) return '';
  const k = G.paketOf(p), it = G.paketItems(p), ubah = Object.keys(k.ganti).length || Object.keys(k.tambah).length;
  const row = x => { const std = G.PAKET_STD.includes(x), dari = Object.entries(k.ganti).find(([, v]) => v === x)?.[0], tb = !!k.tambah[x] && !std && !dari, m = matTxt(x, b);
    return `<div class="row between" style="gap:8px;padding:4px 0"><span>${esc(IT[x]?.lbl || x)}${IT[x]?.takar ? ` <small class="muted">${IT[x].takar}</small>` : ''}${dari ? ` <small class="muted">(pengganti ${esc(IT[dari].lbl)})</small>` : ''}</span><span class="small" style="text-align:right">${m ? esc(m) : ''}${tb ? `${m ? '<br>' : ''}<span class="pill s-warn">tambahan</span>` : ''}</span></div>`; };
  const bisa = canPaket() && p.status === 'pelaksanaan' && !(p.pp?.foto || []).some(Boolean);
  return `<div class="card stack"><div class="row between"><h2>Paket pekerjaan · rotasi ${p.nomor}</h2>${ubah ? '<span class="pill s-warn">diubah</span>' : '<span class="pill s-idle">standar</span>'}</div>
    <div>${it.map(row).join('')}</div>
    ${ubah ? `<p class="small muted" style="margin:0">Diubah ${esc(nmOf(k.oleh))} · ${tgl(k.at)}${k.alasan ? ' · ' + esc(k.alasan) : ''}</p>` : ''}
    <p class="note" style="margin:0">Mengganti item paket tidak mengubah harga paket. Pekerjaan tambahan di luar paket dibayar terpisah (lihat Pembayaran vendor).</p>
    ${bisa ? '<button class="btn ghost block" id="pkUbah">Atur paket pekerjaan</button>' : ''}</div>`;
}

export function bindPaket(b, p, rerender) {
  const bt = document.getElementById('pkUbah'); if (!bt) return;
  bt.addEventListener('click', () => paketSheet(b, p, rerender));
}

function paketSheet(b, p, rerender) {
  const k = G.paketOf(p), ha = haOf(b), lain = Object.keys(IT).filter(x => !G.PAKET_STD.includes(x));
  const hrg = x => { const r = IT[x].kode && hargaRow(IT[x].kode, G.today()); return r ? Number(r.harga) : 0; };
  sheet(`<form class="stack" id="pkf"><h2>Paket pekerjaan · ${esc(G.blokName(b))} rotasi ${p.nomor}</h2>
    <div class="sec"><h3>Item paket <small class="muted">harga paket tetap</small></h3>
    ${G.PAKET_STD.map(x => `<label class="f" for="pg-${x}">${esc(IT[x].lbl)}<select id="pg-${x}" data-std="${x}"><option value="">Dikerjakan</option>${lain.map(y => `<option value="${y}" ${k.ganti[x] === y ? 'selected' : ''}>Diganti ${esc(IT[y].lbl)}${IT[y].takar ? ' (' + IT[y].takar + ')' : ''}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="sec"><h3>Pekerjaan tambahan <small class="muted">di luar paket, dibayar terpisah</small></h3>
    ${lain.map(y => `<label style="display:flex;gap:10px;align-items:center;margin:6px 0"><input type="checkbox" data-tb="${y}" ${k.tambah[y] ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none;margin:0"><span class="small">${esc(IT[y].lbl)}${IT[y].takar ? ' · ' + IT[y].takar : ''} · ${fmt(ha, 2)} Ha × Rp ${fmt(hrg(y))} = <b>Rp ${fmt(Math.round(ha * hrg(y)))}</b></span></label>`).join('')}</div>
    <p class="small" id="pkSum" style="margin:0"></p>
    <label class="f" for="pkA">Alasan perubahan<input id="pkA" value="${esc(k.alasan || '')}" placeholder="mis. gulma alang-alang tinggi, musim hujan"></label>
    <p class="err" id="pkE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), er = q('#pkE'), fail = m => { er.textContent = m; er.hidden = false; };
    const baca = () => { const ganti = {}, tb = []; box.querySelectorAll('[data-std]').forEach(s => { if (s.value) ganti[s.dataset.std] = s.value; }); box.querySelectorAll('[data-tb]').forEach(c => { if (c.checked) tb.push(c.dataset.tb); }); return { ganti, tb }; };
    const sync = () => { const { ganti, tb } = baca(); const it = [...G.PAKET_STD.map(x => ganti[x] || x), ...tb.filter(y => !Object.values(ganti).includes(y))];
      // item yang sudah jadi pengganti tidak bisa dicentang sebagai tambahan
      box.querySelectorAll('[data-tb]').forEach(c => { const dipakai = Object.values(ganti).includes(c.dataset.tb); c.disabled = dipakai; if (dipakai) c.checked = false; });
      const mats = it.map(x => matTxt(x, b)).filter(Boolean);
      q('#pkSum').innerHTML = `Dikerjakan: <b>${it.map(x => esc(IT[x].lbl)).join(', ')}</b>.<br>Permintaan material ke Gudang: <b>${mats.length ? mats.join(' · ') : 'tidak ada'}</b>.<br>Foto wajib saat selesai: ${it.map(x => esc(IT[x].foto)).join(', ')}, Kondisi blok.`; };
    box.querySelectorAll('select, input[type=checkbox]').forEach(x => x.addEventListener('change', sync)); sync();
    q('#pkf').addEventListener('submit', async e => {
      e.preventDefault(); const { ganti, tb } = baca(), alasan = q('#pkA').value.trim();
      const vals = Object.values(ganti); if (new Set(vals).size !== vals.length) return fail('Satu pekerjaan pengganti hanya boleh untuk satu item paket.');
      const berubah = Object.keys(ganti).length || tb.length;
      if (berubah && !alasan) return fail('Isi alasan perubahan paket.');
      // bahan yang sudah dikirim untuk item yang dihapus: beri tahu saja
      const it = [...G.PAKET_STD.map(x => ganti[x] || x), ...tb], npkKirim = !it.includes('pupuk') && (S.kirim_mat || []).some(m => m.periode_id === p.id && m.kel === 'npk');
      q('button[type=submit]').disabled = true;
      try {
        // pekerjaan tambahan = pekerjaan khusus BUMDES (masuk Pembayaran vendor); yang dihapus dibatalkan
        const tambah = {};
        for (const y of tb) {
          if (k.tambah[y]) { tambah[y] = k.tambah[y]; continue; }
          const r = hargaRow(IT[y].kode, G.today()), id = uid();
          await ins('pekerjaan_khusus', { id, blok_id: b.id, vendor: 'bumdes', kode: IT[y].kode, nama: r?.nama || IT[y].lbl, satuan: r?.satuan || 'Ha', volume: haOf(b), harga: Number(r?.harga) || 0, pola: 'tambahan', tanggal: G.today(), ket: `Tambahan paket rotasi ${p.nomor}${alasan ? ' · ' + alasan : ''}`, tagih: null, created_by: S.me.id }, { offline: false });
          tambah[y] = id;
        }
        for (const [y, id] of Object.entries(k.tambah)) if (!tb.includes(y) && id) await upd('pekerjaan_khusus', { id }, { batal: true }, { offline: false });
        const paket = berubah ? { ganti, tambah, alasan, oleh: S.me.id, at: new Date().toISOString() } : null;
        const hasil = { ...(p.hasil || {}) }; if (paket) hasil.paket = paket; else delete hasil.paket;
        await upd('periode', { id: p.id }, { hasil }, { offline: false });
        const ids = S.profiles.filter(x => x.aktif !== false && ['bumdes', 'nursery'].includes(x.role)).map(x => x.id);
        notify(ids, `Paket perawatan ${G.blokName(b)} rotasi ${p.nomor} diubah`, `Dikerjakan: ${it.map(x => IT[x].lbl).join(', ')}.${alasan ? ' Alasan: ' + alasan : ''}`, '#blok/' + b.id).catch(() => {});
        close(); toast(npkKirim ? 'Paket tersimpan. NPK sudah terkirim ke blok ini; kembalikan sisanya ke Gudang bila tidak dipakai.' : 'Paket pekerjaan tersimpan.', 4500); rerender();
      } catch (x) { q('button[type=submit]').disabled = false; fail(x.net ? 'Mengubah paket butuh sinyal.' : x.message); }
    });
  });
}
