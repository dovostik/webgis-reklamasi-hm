// Pengajuan nursery yang menunggu persetujuan SPV atau Suptend sebelum stok berubah:
// pindah paksa, catat mati/afkir, selisih hitung fisik, pinjam bedengan, campur jenis, dan bibit tanpa catatan asal.
// Formulir nursery merekam perubahan (lot, lot_log, bedengan_pinjam) tanpa menjalankannya;
// saat disetujui, server menjalankan rekaman itu sekaligus (rpc nursery_ajuan_setujui).
import { S, ins, upd, $$, toast, sheet, uid, notify, loadAll } from './core.js';
import { SB } from './sb.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, tgl, jam } = G;
const nmOf = id => S.profiles.find(p => p.id === id)?.nama || '';
export const LBL = { paksa: 'Pindah paksa', mati: 'Mati / afkir', selisih: 'Selisih hitung', pinjam: 'Pinjam bedengan', campur: 'Campur jenis', tanpa_asal: 'Bibit tanpa catatan asal' };
export const ajuan = () => S.nursery_ajuan || [];
export const canSetuju = () => isRole('admin', 'spv', 'suptend');
const canAju = () => isRole('admin', 'nursery', 'crew');
const approvers = () => S.profiles.filter(p => p.aktif !== false && ['spv', 'suptend'].includes(p.role)).map(p => p.id);
export const menunggu = () => ajuan().filter(a => a.status === 'menunggu');
// lot / bedengan yang sedang diajukan dikunci dari aksi lain sampai diputuskan
export const ajuanLot = id => menunggu().find(a => (a.lot_ids || []).includes(id));
export const ajuanBed = kode => menunggu().filter(a => a.bedengan === kode || (a.ops || []).some(o => o.row?.bedengan === kode));

// perekam: dipakai formulir di tempat ins/upd; perubahan baru berlaku setelah disetujui
export function perekam() {
  const ops = [], lots = new Set();
  return {
    ops, lots,
    async ins(t, row) { ops.push({ o: 'ins', t, row: { ...row } }); if (t === 'lot_log' && row.lot_id) lots.add(row.lot_id); },
    async upd(t, m, patch) {
      if (t === 'barang') { const b = S.barang.find(x => x.nama === m.nama); if (b && patch.stok != null) ops.push({ o: 'stok', t, nama: m.nama, delta: Number(patch.stok) - Number(b.stok) }); return; }
      const cur = t === 'lot' ? S.lot.find(x => x.id === m.id) : null; ops.push({ o: 'upd', t, id: m.id, patch: { ...patch }, cek: cur ? { jumlah: cur.jumlah } : null }); if (t === 'lot') lots.add(m.id); }
  };
}
// jenis baru dicampur ke bedengan yang tidak memenuhi aturan: boleh, asal ada alasan dan disetujui SPV / Suptend.
// Pertama kali muncul kolom alasan; tekan lagi setelah diisi. Mengembalikan alasan, atau null bila belum diisi.
export function alasanCampur(box, er) {
  const i = box.querySelector('.campA');
  if (!i) { er.insertAdjacentHTML('beforebegin', '<label class="f">Alasan mencampur jenis <small>wajib · diajukan ke SPV / Suptend</small><input class="campA" placeholder="mis. sisa sedikit, bedengan kosong dipakai jenis lain"></label>'); box.querySelector('.campA').focus(); return null; }
  return i.value.trim() || null;
}
export const CAMPUR_INFO = ' Bila tetap ingin dicampur, isi alasan lalu tekan lagi; akan diajukan ke SPV / Suptend.';
// penulis langsung (tanpa persetujuan)
export const langsung = { ins: (t, row) => ins(t, row), upd: (t, m, p) => upd(t, m, p) };

export async function ajukan({ jenis, judul, alasan, who, bedengan, rec }) {
  const a = { id: uid(), jenis, judul, alasan: alasan || null, ops: rec.ops, lot_ids: [...rec.lots].filter(id => S.lot.some(l => l.id === id)), bedengan: bedengan || null, nama_pencatat: who, status: 'menunggu', diminta_oleh: S.me.id };
  await ins('nursery_ajuan', a);
  notify(approvers(), 'Persetujuan nursery: ' + jenis.map(j => LBL[j]).join(', '), `${who}: ${judul}${alasan ? '. Alasan: ' + alasan : ''}`, '#tugas').catch(() => {});
  return a;
}
export const toastAju = () => toast('Diajukan ke SPV / Suptend. Stok bedengan belum berubah sampai disetujui.', 4000);

const pill = a => ({ menunggu: '<span class="pill s-warn">Menunggu</span>', disetujui: '<span class="pill s-ok">Disetujui</span>', ditolak: '<span class="pill s-bad">Ditolak</span>', batal: '<span class="pill s-idle">Batal</span>' }[a.status] || '');
const row = (a, act) => `<div class="sec"><div class="row between" style="align-items:flex-start;gap:8px"><b>${esc(a.judul)}</b>${pill(a)}</div>
  <div class="chips" style="margin-top:4px">${(a.jenis || []).map(j => `<span class="chip">${esc(LBL[j] || j)}</span>`).join('')}</div>
  ${a.alasan ? `<p class="small" style="margin:4px 0 0">Alasan: ${esc(a.alasan)}</p>` : ''}
  <p class="small muted" style="margin:2px 0 0">Diajukan ${esc(a.nama_pencatat || nmOf(a.diminta_oleh))} · ${tgl(a.diminta_at)} ${jam(a.diminta_at)}${a._pending ? ' · <b>belum terkirim (tanpa sinyal)</b>' : ''}${a.diputus_at ? ` · ${a.status === 'ditolak' ? 'ditolak' : a.status === 'batal' ? 'dibatalkan' : 'disetujui'} ${esc(nmOf(a.diputus_oleh))} ${tgl(a.diputus_at)} ${jam(a.diputus_at)}` : ''}${a.catatan ? ` · ${esc(a.catatan)}` : ''}</p>${act || ''}</div>`;

// halaman Tugas: SPV / Suptend / admin
export function setujuCard() {
  if (!canSetuju()) return '';
  const w = menunggu().sort((a, b) => String(a.diminta_at).localeCompare(String(b.diminta_at))); if (!w.length) return '';
  return `<div class="card stack" style="border-left:4px solid var(--warn)"><div class="row between"><h2>Persetujuan nursery</h2><span class="pill s-warn">${w.length}</span></div>
    ${w.map(a => row(a, `<div class="grid2" style="margin-top:6px"><button class="btn ghost sm" data-aj-no="${a.id}">Tolak</button><button class="btn sm" data-aj-ok="${a.id}">Setujui</button></div>`)).join('')}
    <p class="note" style="margin:0">Cukup disetujui salah satu: SPV Reklamasi atau Reclamation Suptend. Setelah disetujui, stok bedengan langsung berubah sesuai pengajuan.</p></div>`;
}
// halaman Nursery: pengajuan yang menunggu + yang diputus 7 hari terakhir
export function ajuanCard() {
  if (!canAju() && !canSetuju()) return '';
  const old = G.addDays(G.today(), -7);
  const xs = ajuan().filter(a => a.status === 'menunggu' || (a.diputus_at && G.tglWIB(a.diputus_at) >= old)).sort((a, b) => String(b.diminta_at).localeCompare(String(a.diminta_at)));
  if (!xs.length) return '';
  return `<div class="card stack"><div class="row between"><h2>Pengajuan nursery</h2>${menunggu().length ? `<span class="pill s-warn">${menunggu().length} menunggu</span>` : ''}</div>
    ${xs.map(a => row(a, a.status === 'menunggu' ? (canSetuju() ? `<div class="grid2" style="margin-top:6px"><button class="btn ghost sm" data-aj-no="${a.id}">Tolak</button><button class="btn sm" data-aj-ok="${a.id}">Setujui</button></div>` : canAju() ? `<button class="btn ghost sm" style="margin-top:6px" data-aj-batal="${a.id}">Batalkan pengajuan</button>` : '') : '')).join('')}</div>`;
}

export function bindAjuan(rerender) {
  const get = id => ajuan().find(a => a.id === id);
  const kabari = (a, ok, cat) => notify([a.diminta_oleh, ...S.profiles.filter(p => p.aktif !== false && p.role === 'nursery').map(p => p.id)], ok ? 'Pengajuan nursery disetujui' : 'Pengajuan nursery ditolak', `${a.judul}${cat ? '. ' + cat : ''}`, '#nursery').catch(() => {});
  $$('[data-aj-ok]').forEach(b => b.addEventListener('click', async () => {
    const a = get(b.dataset.ajOk); if (!a) return; b.disabled = true;
    try { await SB.rpc('nursery_ajuan_setujui', { p_id: a.id }); await loadAll().catch(() => {}); kabari(a, true); toast('Disetujui. Stok bedengan sudah diperbarui.', 3500); rerender(); }
    catch (x) { b.disabled = false; toast(x.net ? 'Menyetujui butuh sinyal.' : x.message, 6000); }
  }));
  $$('[data-aj-no]').forEach(b => b.addEventListener('click', async () => {
    const a = get(b.dataset.ajNo); if (!a) return;
    const cat = await new Promise(res => sheet(`<form class="stack" id="ajt"><h2>Tolak pengajuan</h2><p class="small" style="margin:0">${esc(a.judul)}</p><label class="f" for="ajC">Alasan ditolak<input id="ajC" required></label><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn bad" type="submit">Tolak</button></div></form>`, (box, close) => {
      box.querySelector('#ajt').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#ajC').value.trim(); if (!v) return; close(); res(v); });
      const iv = setInterval(() => { if (!document.getElementById('ajt')) { clearInterval(iv); res(null); } }, 400);
    }));
    if (!cat) return; b.disabled = true;
    try { await upd('nursery_ajuan', { id: a.id }, { status: 'ditolak', diputus_oleh: S.me.id, diputus_at: new Date().toISOString(), catatan: cat }, { offline: false }); kabari(a, false, cat); toast('Ditolak. Stok bedengan tidak berubah.'); rerender(); }
    catch (x) { b.disabled = false; toast(x.net ? 'Butuh sinyal.' : x.message); }
  }));
  $$('[data-aj-batal]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await upd('nursery_ajuan', { id: b.dataset.ajBatal }, { status: 'batal', diputus_oleh: S.me.id, diputus_at: new Date().toISOString() }); toast('Pengajuan dibatalkan.'); rerender(); }
    catch (x) { b.disabled = false; toast(x.message); }
  }));
}
