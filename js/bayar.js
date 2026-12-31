// Pembayaran vendor: master harga (riwayat per tanggal berlaku), tagihan per blok (ExDAS termin 75/25 + pengajiran,
// BUMDES paket rotasi per Ha + pekerjaan khusus tambahan), kartu "Pembayaran vendor" di halaman blok.
import { S, L, ins, upd, $$, toast, sheet, confirmSheet, uid, nm } from './core.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, fmt, tgl } = G;
const setV = k => (S.setting || []).find(x => x.k === k)?.v;
export const canBayar = () => isRole('admin', 'spv', 'suptend', 'admrek');
export const VENDOR_LBL = { exdas: 'ExDAS', bumdes: 'BUMDES' };
const DEF = [
  { id: 'h1', kode: 'exdas_tanam', nama: 'Penanaman (paket ExDAS)', vendor: 'exdas', satuan: 'Ha', harga: 3800000, berlaku: '2026-01-01', pola: 'termin', ket: '' },
  { id: 'h2', kode: 'pengajiran', nama: 'Pengajiran', vendor: 'exdas', satuan: 'Ha', harga: 500000, berlaku: '2026-01-01', pola: 'potong', ket: 'Kasus khusus, dibayar di depan lalu dipotong dari termin 1' },
  { id: 'h3', kode: 'bumdes_rotasi', nama: 'Pemeliharaan (paket rotasi BUMDES)', vendor: 'bumdes', satuan: 'Ha', harga: 2060000, berlaku: '2026-01-01', pola: 'sekali', ket: 'kegiatan pemeliharaan berupa penyiangan, pendangiran, pemupukan dan penyulaman' },
  { id: 'h4', kode: 'penyemprotan', nama: 'Penyemprotan', vendor: 'bumdes', satuan: 'Ha', harga: 475500, berlaku: '2026-01-01', pola: 'tambahan', ket: '' },
  { id: 'h5', kode: 'penyiangan', nama: 'Penyiangan', vendor: 'bumdes', satuan: 'Ha', harga: 1152000, berlaku: '2026-01-01', pola: 'tambahan', ket: '' }
];
export const POLA_LBL = { termin: 'Termin 75% / 25% (paket ExDAS)', sekali: 'Sekali bayar per rotasi (paket BUMDES)', tambahan: 'Tambahan di luar paket', potong: 'Dibayar di depan, dipotong dari termin 1' };
export const masterHarga = () => { const v = setV('master_harga'); return Array.isArray(v) && v.length ? v : DEF; };
// harga yang berlaku pada tanggal tertentu (baris terakhir dengan tanggal berlaku ≤ tanggal itu)
export function hargaRow(kode, tanggal) {
  const rows = masterHarga().filter(r => r.kode === kode).sort((a, b) => String(a.berlaku).localeCompare(String(b.berlaku))); if (!rows.length) return null;
  const t = String(tanggal || G.today()).slice(0, 10); return rows.filter(r => String(r.berlaku) <= t).pop() || rows[0];
}
export const harga = (kode, tanggal) => Number(hargaRow(kode, tanggal)?.harga) || 0;
// jenis pekerjaan (kode unik, harga terbaru) untuk pilihan
export const jenisPekerjaan = () => { const m = {}; masterHarga().forEach(r => { const o = m[r.kode]; if (!o || String(r.berlaku) > String(o.berlaku)) m[r.kode] = r; }); return Object.values(m); };
const tanpaPaket = () => { const v = setV('bumdes_tanpa_paket'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const pkBlok = bid => (S.pekerjaan_khusus || []).filter(x => x.blok_id === bid && !x.batal);

// semua tagihan vendor di satu blok
export function tagihan(b) {
  // luas untuk pembayaran dibulatkan 2 desimal (sama dengan yang dipakai di lapangan)
  const out = [], ha = Math.round((Number(b.ha) || 0) * 100) / 100, lnk = a => `<a href="#ba/${a.id}">${esc(a.nomor)}</a>`, pks = pkBlok(b.id);
  // --- ExDAS (blok BASTL / eks BASTL) ---
  const bas = S.ba.filter(a => a.blok_id === b.id && a.data?.v2 && !a.batal);
  const pot = pks.filter(x => x.vendor === 'exdas' && x.pola === 'potong');
  if (bas.length || pot.length) {
    const c1 = L.periodes(b.id).find(p => p.tipe === 'cek1'), tH = harga('exdas_tanam', G.tglWIB(c1?.mulai_at || new Date().toISOString())), potN = pot.reduce((a, x) => a + Math.round(x.volume * x.harga), 0);
    const kp = bas.find(a => a.jenis === 'KP'), kpr = bas.find(a => a.jenis === 'KPR'), ret = kpr && S.periode.find(p => p.id === kpr.periode_id);
    pot.forEach(x => out.push({ vendor: 'exdas', kode: x.kode, key: 'pk:' + x.id, pk: x, judul: x.nama, ha: Number(x.volume), satuan: x.satuan, harga: Number(x.harga), nilai: Math.round(x.volume * x.harga), siap: true, tagih: x.tagih, potong: true, ket: `${fmt(x.volume, 2)} ${esc(x.satuan)} × Rp ${fmt(x.harga)} · ${tgl(x.tanggal)}${x.ket ? ' · ' + esc(x.ket) : ''}. Dipotong dari termin 1.` }));
    out.push({ vendor: 'exdas', kode: 't1', key: kp?.id || 't1:' + b.id, ke: 1, persen: 75, ba: kp, judul: 'Termin 1 · 75%', ha, satuan: 'Ha', harga: tH, paket: tH, nilai: Math.round(ha * tH * 0.75) - potN, potongN: potN, siap: !!kp, tagih: kp?.tagih,
      ket: (kp ? `BA Penilaian Penyelesaian Pekerjaan ${lnk(kp)} · ${tgl(kp.created_at)}` : 'Setelah BA Penilaian Penyelesaian Pekerjaan terbit.') + ` 75% × Rp ${fmt(Math.round(ha * tH))} (${fmt(ha, 2)} Ha × Rp ${fmt(tH)}) = Rp ${fmt(Math.round(ha * tH * 0.75))}${potN ? ` − pengajiran sudah dibayar Rp ${fmt(potN)}` : ''}.` });
    out.push({ vendor: 'exdas', kode: 't2', key: kpr?.id || 't2:' + b.id, ke: 2, persen: 25, ba: kpr, judul: 'Termin 2 · 25%', ha, satuan: 'Ha', harga: tH, paket: tH, nilai: Math.round(ha * tH * 0.25), siap: !!kpr && ret?.status === 'selesai', tagih: kpr?.tagih,
      ket: !kpr ? `Setelah BA Penilaian Pekerjaan Retensi terbit. 25% × Rp ${fmt(Math.round(ha * tH))} = Rp ${fmt(Math.round(ha * tH * 0.25))}.` : ret?.status === 'selesai' ? `BA ${lnk(kpr)} · sulam selesai ${tgl(ret.approved_at || kpr.created_at)}` : `BA ${lnk(kpr)} terbit; menunggu vendor menyelesaikan sulam ${L.openBlok(b.id).length} tanaman mati.` });
  }
  // --- BUMDES: paket rotasi per Ha setelah BA keberhasilan rotasi terbit ---
  const tp = tanpaPaket();
  S.periode.filter(p => p.blok_id === b.id && p.tipe === 'rotasi' && p.vendor === 'bumdes').sort((a, c) => a.nomor - c.nomor).forEach(p => {
    const kp = S.ba.find(a => a.periode_id === p.id && a.jenis === 'KP' && !a.batal); if (!kp) return;
    const off = tp[p.id], h = harga('bumdes_rotasi', G.tglWIB(p.mulai_at || kp.created_at));
    out.push({ vendor: 'bumdes', kode: 'bumdes_rotasi', key: kp.id, ba: kp, periode: p, judul: `Rotasi ${p.nomor} · paket pemeliharaan`, ha, satuan: 'Ha', harga: h, nilai: off ? 0 : Math.round(ha * h), siap: !off, off, tagih: kp.tagih,
      ket: off ? `Tanpa paket borongan (${esc(off.ket || 'kasus khusus')}); dibayar lewat pekerjaan khusus.` : `${fmt(ha, 2)} Ha × Rp ${fmt(h)} · BA ${lnk(kp)} · ${tgl(kp.created_at)}` });
  });
  // --- pekerjaan khusus tambahan (di luar paket) ---
  pks.filter(x => x.pola !== 'potong').forEach(x => {
    // tambahan yang menempel pada paket rotasi BUMDES baru bisa ditagih setelah BA keberhasilan rotasi itu terbit
    const p = x.vendor === 'bumdes' && S.periode.find(q => q.blok_id === b.id && q.tipe === 'rotasi' && Object.values(q.hasil?.paket?.tambah || {}).includes(x.id));
    const kp = p && S.ba.find(a => a.periode_id === p.id && a.jenis === 'KP' && !a.batal);
    out.push({ vendor: x.vendor, kode: x.kode, key: 'pk:' + x.id, pk: x, judul: p ? `Rotasi ${p.nomor} · tambahan ${x.nama}` : x.nama, ha: Number(x.volume), satuan: x.satuan, harga: Number(x.harga), nilai: Math.round(x.volume * x.harga), siap: !p || !!kp, tagih: x.tagih,
      ket: `Tambahan ${VENDOR_LBL[x.vendor]} · ${fmt(x.volume, 2)} ${esc(x.satuan)} × Rp ${fmt(x.harga)} · ${tgl(x.tanggal)}${x.ket ? ' · ' + esc(x.ket) : ''}${p ? (kp ? ` · BA ${lnk(kp)}` : ' · menunggu BA rotasi terbit') : ''}` });
  });
  return out;
}
export const semuaTagihan = (filter = () => true) => S.blok.flatMap(b => tagihan(b).filter(filter).map(x => ({ b, x })));

// ---------- kartu di halaman blok ----------
export function blokCard(b) {
  if (isRole('nursery', 'crew')) return '';
  const own = isRole('exdas') ? 'exdas' : isRole('bumdes') ? 'bumdes' : null;
  const items = tagihan(b).filter(x => !own || x.vendor === own), adm = canBayar();
  if (!items.length && !(adm && (b.layer === 'bastl' || b.layer === 'perawatan' || b.asal_bastl))) return '';
  const byV = v => items.filter(x => x.vendor === v);
  const sec = v => { const xs = byV(v); if (!xs.length) return ''; const tot = xs.reduce((a, x) => a + x.nilai, 0);
    return `<div class="sec"><div class="row between"><h3 style="margin:0">${VENDOR_LBL[v]}${v === 'exdas' ? ` · ${xs.some(x => x.potong) ? '3' : '2'} invoice` : ''}</h3><b class="small">${v === 'exdas' ? 'Total ' : ''}Rp ${fmt(tot)}</b></div>${xs.map(x => `<div style="margin-top:8px"><div class="row between"><b class="small">${esc(x.judul)}</b><span class="pill ${x.tagih ? 's-pend' : x.siap ? 's-ok' : 's-idle'}">${x.potong ? 'Dibayar di depan' : x.tagih ? 'Sudah ditagih' : x.off ? 'Tanpa paket' : x.siap ? 'Siap ditagih' : 'Belum'}</span></div>
      <p class="small" style="margin:2px 0 0"><b>Rp ${fmt(x.nilai)}</b> · ${x.ket}${x.tagih && !x.potong ? `<br>Ditagih ${tgl(x.tagih.at)}${x.tagih.oleh ? ' oleh ' + esc(nm(x.tagih.oleh)) : ''}${x.tagih.ket ? ' · ' + esc(x.tagih.ket) : ''}` : ''}</p>
      ${adm ? `<div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap">${x.siap && !x.tagih ? `<button class="btn ghost sm" data-tg="${x.key}">Tandai ditagih</button>` : ''}${x.tagih && !x.potong ? `<button class="btn ghost sm" data-tgx="${x.key}" style="color:var(--bad)">Batalkan tanda ditagih</button>` : ''}${x.siap || x.potong ? `<button class="btn ghost sm" data-slip="${x.key}">Slip gaji / BA pembayaran</button>` : ''}${x.pk ? `<button class="btn ghost sm" data-pke="${x.pk.id}">Ubah</button>` : ''}${x.periode ? `<button class="btn ghost sm" data-tp="${x.periode.id}">${x.off ? 'Pakai paket borongan' : 'Tanpa paket borongan'}</button>` : ''}</div>` : ''}</div>`).join('')}</div>`; };
  return `<div class="card stack"><div class="row between"><h2>Pembayaran vendor</h2></div>${sec('exdas')}${sec('bumdes')}${!items.length ? '<p class="small muted" style="margin:0">Belum ada tagihan di blok ini.</p>' : ''}
    ${adm ? '<button class="btn ghost block" id="pkAdd">+ Pekerjaan khusus (pengajiran, penyemprotan, penebasan, dll.)</button>' : ''}<p class="note" style="margin:0">Harga dari Master harga sesuai tanggal berlaku (menu Lainnya → Vendor & harga).</p></div>`;
}
export function bindBlokCard(b, rerender) {
  const find = key => tagihan(b).find(x => x.key === key);
  $$('[data-tg]').forEach(bt => bt.addEventListener('click', () => { const x = find(bt.dataset.tg); if (x) tagihSheet([x], rerender); }));
  $$('[data-tgx]').forEach(bt => bt.addEventListener('click', async () => { const x = find(bt.dataset.tgx); if (!x) return;
    if (!(await confirmSheet(`Batalkan tanda "sudah ditagih" untuk <b>${esc(x.judul)}</b> (Rp ${fmt(x.nilai)})? Tagihan kembali berstatus siap ditagih.`, 'Batalkan tanda', true))) return;
    try { if (x.pk) await upd('pekerjaan_khusus', { id: x.pk.id }, { tagih: null }, { offline: false }); else if (x.ba) await upd('ba', { id: x.ba.id }, { tagih: null }, { offline: false }); toast('Tanda ditagih dibatalkan.'); rerender(); }
    catch (e) { toast(e.net ? 'Butuh sinyal.' : e.message); } }));
  $$('[data-slip]').forEach(bt => bt.addEventListener('click', async () => { const { slipSheet } = await import('./upah.js'); const x = find(bt.dataset.slip); slipSheet({ vendor: x?.vendor, keys: [bt.dataset.slip] }, rerender); }));
  $$('[data-pke]').forEach(bt => bt.addEventListener('click', () => pekerjaanSheet(b, (S.pekerjaan_khusus || []).find(x => x.id === bt.dataset.pke), rerender)));
  $$('[data-tp]').forEach(bt => bt.addEventListener('click', () => tanpaPaketSheet(bt.dataset.tp, rerender)));
  const a = document.getElementById('pkAdd'); if (a) a.addEventListener('click', () => pekerjaanSheet(b, null, rerender));
}
// tandai sudah ditagih (BA → kolom tagih di BA; pekerjaan khusus → kolom tagih di barisnya)
export async function setTagih(list, ket) {
  const t = { at: new Date().toISOString(), oleh: S.me.id, ket: ket || null };
  for (const x of list) { if (x.tagih) continue; if (x.pk) await upd('pekerjaan_khusus', { id: x.pk.id }, { tagih: t }, { offline: false }); else if (x.ba) await upd('ba', { id: x.ba.id }, { tagih: t }, { offline: false }); }
}
function tagihSheet(list, after) {
  sheet(`<form class="stack" id="tgf"><h2>Sudah ditagih</h2><p class="small" style="margin:0">${list.map(x => esc(x.judul) + ' · Rp ' + fmt(x.nilai)).join('<br>')}</p><label class="f" for="tgK">No. invoice / keterangan <small>opsional</small><input id="tgK"></label><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    box.querySelector('#tgf').addEventListener('submit', async e => { e.preventDefault(); try { await setTagih(list, box.querySelector('#tgK').value.trim()); close(); toast('Tercatat sudah ditagih.'); after && after(); } catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message); } });
  });
}
// pekerjaan khusus per blok (harga dari master sesuai tanggal, bisa disesuaikan)
export function pekerjaanSheet(b, cur, after) {
  const defV = b.layer === 'perawatan' && !b.asal_bastl ? 'bumdes' : b.layer === 'perawatan' ? (L.aktif(b.id)?.vendor || 'bumdes') : 'exdas';
  const jp = jenisPekerjaan().filter(r => r.pola === 'tambahan' || r.pola === 'potong');
  if (!jp.length) return toast('Belum ada pekerjaan khusus di Master harga.');
  const v0 = cur?.vendor || defV, k0 = cur?.kode || (jp.find(r => r.vendor === v0) || jp[0]).kode;
  sheet(`<form class="stack" id="pkf" novalidate><h2>${cur ? 'Ubah' : 'Tambah'} pekerjaan khusus · ${esc(G.blokName(b))}</h2>
    <div class="grid2"><label class="f" for="pkV">Vendor<select id="pkV">${Object.entries(VENDOR_LBL).map(([k, l]) => `<option value="${k}" ${k === v0 ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f" for="pkD">Tanggal<input type="date" id="pkD" value="${cur?.tanggal || G.today()}"></label></div>
    <label class="f" for="pkJ">Pekerjaan<select id="pkJ">${jp.map(r => `<option value="${esc(r.kode)}" ${r.kode === k0 ? 'selected' : ''}>${esc(r.nama)} · ${r.pola === 'potong' ? 'dipotong dari termin 1' : 'tambahan'}</option>`).join('')}</select></label>
    <div class="grid2"><label class="f" for="pkN">Volume <small id="pkS">Ha</small><input id="pkN" type="number" step="0.01" inputmode="decimal" value="${cur ? cur.volume : (Number(b.ha) || 0).toFixed(2)}"></label><label class="f" for="pkH">Harga /satuan (Rp)<input id="pkH" type="number" inputmode="numeric"></label></div>
    <p class="small" id="pkT" style="margin:0"></p>
    <label class="f" for="pkK">Keterangan <small>opsional</small><input id="pkK" value="${esc(cur?.ket || '')}" placeholder="mis. hama ulat, kemarau panjang"></label>
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="pkB" ${cur?.tagih ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span class="small">Sudah dibayar / ditagih</span></label>
    <p class="err" id="pkE" hidden></p><div class="grid2">${cur ? '<button type="button" class="btn ghost" id="pkX" style="color:var(--bad)">Hapus</button>' : '<button type="button" class="btn ghost" data-close>Batal</button>'}<button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), row = () => hargaRow(q('#pkJ').value, q('#pkD').value);
    const sync = (setH) => { const r = row(); q('#pkS').textContent = r?.satuan || 'Ha'; if (setH) q('#pkH').value = r ? r.harga : 0; q('#pkT').innerHTML = `Nilai <b>Rp ${fmt(Math.round((Number(q('#pkN').value) || 0) * (Number(q('#pkH').value) || 0)))}</b>${r?.ket ? ' · ' + esc(r.ket) : ''}`; };
    q('#pkH').value = cur ? cur.harga : (row()?.harga || 0); sync(false);
    q('#pkJ').addEventListener('change', () => sync(true)); q('#pkD').addEventListener('change', () => sync(true)); [q('#pkN'), q('#pkH')].forEach(x => x.addEventListener('input', () => sync(false)));
    q('#pkX')?.addEventListener('click', async () => { if (!(await confirmSheet(`Hapus ${esc(cur.nama)} di ${esc(G.blokName(b))}?`, 'Hapus'))) return; try { await upd('pekerjaan_khusus', { id: cur.id }, { batal: true }, { offline: false }); toast('Dihapus.'); after && after(); } catch (x) { toast(x.message); } });
    q('#pkf').addEventListener('submit', async e => {
      e.preventDefault(); const r = row(), vol = Math.round(Number(q('#pkN').value) * 100) / 100, h = Number(q('#pkH').value), er = q('#pkE');
      if (!(vol > 0)) { er.textContent = 'Isi volume.'; er.hidden = false; return; } if (!(h >= 0)) { er.textContent = 'Isi harga.'; er.hidden = false; return; }
      const data = { blok_id: b.id, vendor: q('#pkV').value, kode: r.kode, nama: r.nama, satuan: r.satuan || 'Ha', volume: vol, harga: h, pola: r.pola === 'potong' ? 'potong' : 'tambahan', tanggal: q('#pkD').value || G.today(), ket: q('#pkK').value.trim() || null,
        tagih: q('#pkB').checked ? (cur?.tagih || { at: new Date().toISOString(), oleh: S.me.id, ket: r.pola === 'potong' ? 'sudah dibayar' : null }) : null };
      try { if (cur) await upd('pekerjaan_khusus', { id: cur.id }, data, { offline: false }); else await ins('pekerjaan_khusus', { id: uid(), ...data, created_by: S.me.id }, { offline: false }); close(); toast('Tersimpan.'); after && after(); }
      catch (x) { er.textContent = x.net ? 'Butuh sinyal.' : x.message; er.hidden = false; }
    });
  });
}
function tanpaPaketSheet(pid, after) {
  const all = tanpaPaket(), cur = all[pid];
  if (cur) return confirmSheet('Pakai lagi paket borongan untuk rotasi ini?', 'Pakai paket').then(async ok => { if (!ok) return; const v = { ...all }; delete v[pid]; await upd('setting', { k: 'bumdes_tanpa_paket' }, { v }, { offline: false }).catch(x => toast(x.message)); after && after(); });
  sheet(`<form class="stack" id="tpf"><h2>Rotasi tanpa paket borongan</h2><p class="small" style="margin:0">Kasus khusus: paket pemeliharaan per Ha untuk rotasi ini tidak dibayar. Pekerjaan yang dikerjakan dicatat sebagai pekerjaan khusus dengan harga rincian.</p><label class="f" for="tpK">Alasan<input id="tpK" required placeholder="mis. hanya penyemprotan karena kemarau"></label><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    box.querySelector('#tpf').addEventListener('submit', async e => { e.preventDefault(); const k = box.querySelector('#tpK').value.trim(); if (!k) return;
      try { await upd('setting', { k: 'bumdes_tanpa_paket' }, { v: { ...all, [pid]: { at: new Date().toISOString(), oleh: S.me.id, ket: k } } }, { offline: false }); close(); toast('Rotasi ditandai tanpa paket borongan.'); after && after(); } catch (x) { toast(x.message); } });
  });
}
