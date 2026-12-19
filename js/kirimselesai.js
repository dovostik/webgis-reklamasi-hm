// Pengiriman selesai: GL Nursery menyatakan semua bibit dan bahan penanaman sudah terkirim ke blok.
// Tombol "Penanaman selesai · BA PP" vendor baru aktif setelah ini.
import { SB } from './sb.js';
import { S, L, loadAll, $$, toast, confirmSheet, notify, nm } from './core.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, fmt, tgl, jam } = G;
export const canSet = () => isRole('admin', 'nursery');

// ringkasan pengiriman ke satu blok penanaman
export function ringkas(p) {
  const b = S.blokMap[p.blok_id], n = G.needs(b?.ha), isF = k => S.jenisMap[k]?.tipe === 'pionir';
  const ks = S.kirim.filter(k => k.blok_id === p.blok_id && k.status === 'diterima'), f = ks.filter(k => isF(k.jenis)).reduce((a, k) => a + Number(k.n), 0), s = ks.reduce((a, k) => a + Number(k.n), 0) - f;
  const jb = S.kirim.filter(k => k.blok_id === p.blok_id && k.status === 'dikirim').reduce((a, k) => a + Number(k.n), 0), jm = (S.kirim_mat || []).filter(k => k.blok_id === p.blok_id && k.status === 'dikirim').length;
  const jalan = (jb ? 1 : 0) + jm;
  const mat = L.matDemand().filter(x => x.p.id === p.id);
  const minta = S.minta.filter(m => m.blok_id === p.blok_id && m.status === 'terbuka').length;
  const kurang = [];
  if (f < n.pio) kurang.push(`FG ${fmt(f)} dari rencana ${fmt(n.pio)}`);
  if (s < n.sis) kurang.push(`sisipan ${fmt(s)} dari rencana ${fmt(n.sis)}`);
  mat.filter(x => x.kurang > 0).forEach(x => kurang.push(`${x.lbl.toLowerCase()} ${fmt(x.sent, 1)} dari ${fmt(x.need, 1)} ${x.sat}`));
  return { b, n, f, s, jalan, jb, jm, mat, minta, kurang };
}
const isi = (p, r) => `<p class="small muted" style="margin:0">Diterima di lapangan / rencana</p><dl class="kv"><dt>Bibit FG</dt><dd>${fmt(r.f)} / ${fmt(r.n.pio)}</dd><dt>Bibit sisipan</dt><dd>${fmt(r.s)} / ${fmt(r.n.sis)}</dd>${r.mat.map(x => `<dt>${esc(x.lbl)}</dt><dd>${fmt(x.sent, 1)} / ${fmt(x.need, 1)} ${x.sat}</dd>`).join('')}</dl>`;
const tombol = (p, r) => !canSet() ? '' : p.kirim_selesai
  ? `<button class="btn ghost sm" data-ks-buka="${p.id}">Buka lagi pengiriman</button>`
  : `<button class="btn sm block" data-ks-set="${p.id}" ${r.jalan ? 'disabled' : ''}>Semua bibit &amp; bahan sudah diterima di lapangan</button>${r.jalan ? `<p class="note" style="margin:0">Belum diterima vendor: ${[r.jb ? fmt(r.jb) + ' bibit' : '', r.jm ? r.jm + ' kiriman bahan' : ''].filter(Boolean).join(' dan ')}. Tombol aktif setelah semua diterima di lapangan.</p>` : ''}`;
export const status = p => p.kirim_selesai ? `<span class="pill s-ok">Pengiriman selesai</span>` : `<span class="pill s-warn">Pengiriman berjalan</span>`;

// kartu di halaman blok
export function blokCard(p) {
  if (!p || p.tipe !== 'cek1' || p.status !== 'pelaksanaan') return '';
  const r = ringkas(p);
  return `<div class="card stack"><div class="row between"><h2>Pengiriman bibit &amp; bahan</h2>${status(p)}</div>${isi(p, r)}
    ${p.kirim_selesai ? `<p class="small" style="margin:0">Dinyatakan selesai oleh ${esc(nm(p.kirim_selesai.oleh))} ${tgl(p.kirim_selesai.at)} ${jam(p.kirim_selesai.at)}.</p>` : '<p class="note" style="margin:0">Vendor baru bisa lapor penanaman selesai setelah GL Nursery menyatakan semua bibit dan bahan sudah terkirim.</p>'}${tombol(p, r)}</div>`;
}
// kartu di halaman Kirim (nursery): semua blok penanaman yang sedang berjalan
export function kirimCard() {
  if (!canSet()) return '';
  const ps = S.periode.filter(p => p.tipe === 'cek1' && p.status === 'pelaksanaan' && S.blokMap[p.blok_id]);
  if (!ps.length) return '';
  return `<div class="card stack"><h2>Blok penanaman berjalan</h2><p class="note" style="margin:0">Setelah semua bibit dan bahan terkirim, tekan tombolnya supaya vendor bisa membuat BA Penyelesaian Pekerjaan.</p>
    ${ps.map(p => { const r = ringkas(p); return `<div class="sec"><div class="row between"><a href="#blok/${encodeURIComponent(p.blok_id)}"><b>${esc(G.blokName(r.b))}</b></a>${status(p)}</div>${isi(p, r)}${tombol(p, r)}</div>`; }).join('')}</div>`;
}
export function bindKS(rerender) {
  const run = async (b, id, set) => {
    const p = S.periode.find(x => x.id === id); if (!p) return; const r = ringkas(p), nmB = G.blokName(r.b);
    if (set) {
      const msg = `Nyatakan semua bibit dan bahan untuk <b>${esc(nmB)}</b> sudah terkirim dan diterima di lapangan?${r.kurang.length ? `<div class="alert warn" style="margin-top:8px"><b>Masih di bawah rencana:</b><ul style="margin:4px 0 0;padding-left:18px">${r.kurang.map(k => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}${r.minta ? `<p class="small">${r.minta} permintaan bibit yang masih terbuka akan ditutup.</p>` : ''}<p class="small">Setelah ini vendor bisa lapor penanaman selesai.</p>`;
      if (!(await confirmSheet(msg, 'Ya, sudah terkirim semua'))) return;
    } else if (!(await confirmSheet(`Buka lagi pengiriman ke <b>${esc(nmB)}</b>? Vendor belum bisa lapor selesai sampai pengiriman dinyatakan selesai lagi.`, 'Buka lagi'))) return;
    b.disabled = true;
    try {
      await SB.rpc('set_kirim_selesai', { p_periode: id, p_set: set }); await loadAll().catch(() => {});
      await notify(S.profiles.filter(x => x.aktif !== false && (x.role === p.vendor || x.role === 'owner')).map(x => x.id), set ? `Pengiriman ke ${nmB} selesai` : `Pengiriman ke ${nmB} dibuka lagi`, set ? 'Semua bibit dan bahan sudah terkirim. Selesaikan penanaman lalu buat BA Penyelesaian Pekerjaan.' : 'GL Nursery akan mengirim bibit/bahan lagi.', '#blok/' + p.blok_id);
      toast(set ? 'Pengiriman dinyatakan selesai. Vendor bisa lapor penanaman selesai.' : 'Pengiriman dibuka lagi.', 3500); rerender();
    } catch (x) { b.disabled = false; toast(x.net ? 'Butuh sinyal.' : x.message, 4000); }
  };
  $$('[data-ks-set]').forEach(b => b.addEventListener('click', () => run(b, b.dataset.ksSet, true)));
  $$('[data-ks-buka]').forEach(b => b.addEventListener('click', () => run(b, b.dataset.ksBuka, false)));
}
