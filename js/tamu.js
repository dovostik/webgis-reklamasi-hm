// Anggota tim inspeksi tanpa login: scan QR "Tambah anggota" dari HP GL, isi nama, lalu mencatat tag di lapangan.
// Semua catatan disimpan di HP (bisa tanpa sinyal) dan dikirim otomatis lewat fungsi tim_* saat ada internet.
import { SB } from './sb.js';
import { $, $$, toast, sheet, confirmSheet, GPS, dist, waitGPS, scanQR, newMap, locateControl, uid } from './core.js';
import * as G from './logic.js';
const { esc, fmt, tgl, jam } = G;

const KEY = 'hm-tamu';
const ZC = ['#29B6F6', '#FF9800', '#AB47BC', '#66BB6A', '#EF5350', '#FFEE58', '#8D6E63', '#26C6DA'];
let st = null; try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
export const adaTamu = () => !!st;
const online = () => navigator.onLine !== false;
let app = null, unsubGps = null, timer = null, syncing = false;

// ---------- gabung ----------
export async function mulaiTamu(appEl) {
  app = appEl;
  const v = await scanQR('Scan QR "Tambah anggota" di HP GL'); if (!v) return;
  if (!v.startsWith('HMS1')) return toast('Ini bukan QR tim inspeksi. Minta GL membuka sesi lalu tekan "Tambah anggota (QR)".', 4500);
  let q; try { q = JSON.parse(v.slice(4)); } catch (e) { return toast('QR sesi tidak terbaca.'); }
  const nama = await new Promise(res => sheet(`<form class="stack" id="tjn"><h2>Ikut inspeksi GL</h2><p class="small" style="margin:0">Tanpa login. Nama Anda tercatat di setiap tag yang Anda nilai.</p>
    <label class="f" for="tjnN">Nama Anda<input id="tjnN" value="${esc(localStorage.getItem('hm-nama-anggota') || '')}" autocomplete="name" required></label>
    <p class="err" id="tjnE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Gabung</button></div></form>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#tjn').addEventListener('submit', e => { e.preventDefault(); const n = box.querySelector('#tjnN').value.trim(); if (!n) return; close(); res(n); });
  }));
  if (!nama) return;
  if (!online()) return toast('Bergabung butuh sinyal sekali. Setelah bergabung, pencatatan bisa tanpa sinyal.', 4500);
  const id = uid();
  try {
    const r = await SB.rpc('tim_gabung', { p_sesi: q.s, p_kode: q.k, p_nama: nama, p_id: id });
    st = { aid: r.anggota_id, tok: r.token, nama, paket: r.paket, q: [], track: [], gagal: [], at: Date.now() }; save();
    try { localStorage.setItem('hm-nama-anggota', nama); } catch (e) {}
    toast('Bergabung. Kerjakan area warna Anda di peta.', 3500); renderTamu(appEl);
  } catch (e) { toast(e.net ? 'Sinyal putus, coba lagi.' : (e.body?.message || e.message), 5000); }
}

// ---------- sinkron ----------
async function sync(quiet = true) {
  if (!st || syncing || !online()) return false;
  syncing = true;
  try {
    const items = [...st.q, ...(st.track.length ? [{ cid: 'trk-' + Date.now(), kind: 'track', track: st.track }] : [])];
    if (items.length) {
      const r = await SB.rpc('tim_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: items });
      const sent = new Set((r || []).map(x => x.cid));
      const bad = (r || []).filter(x => x.ok === false && !String(x.cid).startsWith('trk-'));
      st.q = st.q.filter(x => !sent.has(x.cid));
      if (bad.length) { st.gagal = [...(st.gagal || []), ...bad.map(x => ({ ...x, at: Date.now(), tag: items.find(i => i.cid === x.cid)?.tag }))].slice(-30); toast(`${bad.length} catatan ditolak server: ${bad.map(x => x.pesan).join('; ')}`, 6000); }
    }
    const pk = await SB.rpc('tim_paket', { p_anggota: st.aid, p_token: st.tok });
    st.paket = pk; st.at = Date.now(); save();
    if (!quiet) toast(st.q.length ? `Masih ${st.q.length} catatan antre.` : 'Semua catatan terkirim.');
    return true;
  } catch (e) {
    if (!e.net && /tidak berlaku/i.test(e.body?.message || e.message)) { toast('Akses tim sudah tidak berlaku. Scan ulang QR dari GL.', 5000); }
    else if (!quiet) toast(e.net ? 'Belum ada sinyal. Catatan tetap aman di HP.' : (e.body?.message || e.message), 4500);
    return false;
  } finally { syncing = false; if (app && document.getElementById('tmMap')) paint(); }
}
const antre = it => { st.q.push({ cid: uid(), client_at: new Date().toISOString(), ...it }); save(); sync(); };

// ---------- tampilan ----------
function zones(geom, n) {
  const pts = []; const walk = c => Array.isArray(c[0]) ? c.forEach(walk) : pts.push(c); walk(geom.coordinates);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const wide = (x1 - x0) * Math.cos((y0 + y1) / 2 * Math.PI / 180) >= (y1 - y0);
  return Array.from({ length: n }, (_, i) => wide ? [[y0, x0 + (x1 - x0) * i / n], [y1, x0 + (x1 - x0) * (i + 1) / n]] : [[y1 - (y1 - y0) * i / n, x0], [y1 - (y1 - y0) * (i + 1) / n, x1]]);
}
// status tag setelah antrean lokal diterapkan
function view() {
  const pk = st.paket, tags = new Map(pk.tag.map(t => [t.id, { ...t }])), nilai = [...pk.nilai];
  st.q.forEach(x => {
    if (x.kind === 'baru') { tags.set(x.tag, { id: x.tag, lat: x.lat, lon: x.lon, status: 'mati', sumber: 'gl', periode_id: pk.sesi.periode_id, jalur: x.jalur, _antre: true }); nilai.push({ tag_id: x.tag, tipe: 'mati', anggota_id: st.aid }); }
    if (x.kind === 'hidup' || x.kind === 'mati') { const t = tags.get(x.tag); if (t) { t.status = x.kind === 'hidup' ? 'closed' : 'mati'; t._antre = true; } nilai.push({ tag_id: x.tag, tipe: x.kind, anggota_id: st.aid }); }
  });
  return { tags, nilai };
}
let map = null, line = null, layer = null;
function paint() {
  if (!map || !st) return;
  const { tags, nilai } = view(), dead = new Set(nilai.filter(e => e.tipe === 'mati').map(e => e.tag_id)), hidup = new Set(nilai.filter(e => e.tipe === 'hidup').map(e => e.tag_id));
  if (layer) layer.remove(); layer = window.L.layerGroup().addTo(map);
  const verif = st.paket.sesi.tipe === 'verifikasi';
  [...tags.values()].filter(t => t.lat && (!verif || (t.sumber === 'gl' && t.periode_id === st.paket.sesi.periode_id))).forEach(t => window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: dead.has(t.id) ? '#E0473B' : hidup.has(t.id) ? '#2F8A57' : t.status === 'mati' ? '#F2994A' : t.status === 'disulam' ? '#F2C94C' : '#9AA5A0', fillOpacity: 1 }).bindTooltip(t.id).addTo(layer));
  const mine = nilai.filter(e => e.anggota_id === st.aid);
  const el = $('#tmN'); if (el) el.textContent = mine.length;
  const qd = $('#tmQ'); if (qd) qd.textContent = st.q.length ? `${st.q.length} catatan belum terkirim` : 'semua terkirim';
  const sy = $('#tmSy'); if (sy) sy.textContent = st.at ? 'sinkron ' + jam(new Date(st.at).toISOString()) : '';
}
export function renderTamu(appEl) {
  app = appEl || app; if (!st) return;
  const pk = st.paket, s = pk.sesi, b = pk.blok, ang = pk.anggota || [];
  const myI = Math.max(0, ang.findIndex(a => a.id === st.aid)) + 1, col = ZC[myI % ZC.length];
  const me = ang.find(a => a.id === st.aid), done = !!(me?.selesai_at || st.selesai);
  const verif = s.tipe === 'verifikasi';
  app.className = '';
  app.innerHTML = `<main style="max-width:560px;padding-top:calc(14px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card stack"><div class="row between"><div><h1 style="margin:0">${verif ? 'Verifikasi' : 'Inspeksi'} · ${esc(G.blokName(b))}</h1><p class="small muted" style="margin:2px 0 0">Ketua ${esc(s.ketua || 'GL')} · ${esc(G.TIPE_LBL[pk.periode?.tipe] || '')}${pk.periode?.tipe === 'rotasi' ? ' ' + pk.periode.nomor : ''}</p></div><span class="pill" style="background:${col};color:#111">jalur ${myI + 1}</span></div>
      <p class="small" style="margin:0">Anda: <b>${esc(st.nama)}</b> · tanpa login</p></div>
    ${s.selesai_at ? `<div class="alert warn">Sesi sudah ditutup GL ${tgl(s.selesai_at)} ${jam(s.selesai_at)}. Catatan baru tidak diterima lagi.</div>` : ''}
    ${done ? '<div class="alert ok">Bagian Anda sudah tercatat selesai. Terima kasih.</div>' : ''}
    <div class="card"><div class="row between"><span class="gps" id="tmAcc">± – m</span><span class="small muted" id="tmInfo">${st.track.length} titik jejak</span></div><p class="note" id="tmMsg" style="margin:6px 0 0">Jejak penyapuan direkam selama layar ini terbuka.</p></div>
    ${!done && !s.selesai_at ? `<button class="btn big block" id="tmScan">Scan tag</button>` : ''}
    <div class="tiles"><div class="tile"><span>Catatan saya</span><b id="tmN">0</b><span id="tmQ"></span></div><div class="tile"><span>Sinkron</span><b style="font-size:15px" id="tmSy"></b><span><button class="btn ghost sm" id="tmSync">Kirim sekarang</button></span></div></div>
    <div class="map short" id="tmMap"></div>
    <p class="small muted" style="margin:0">Kotak warna = pembagian area tim. Area Anda bergaris tebal. Titik: <span style="color:#E0473B">●</span> mati di sesi ini · <span style="color:#2F8A57">●</span> hidup · <span style="color:#F2994A">●</span> tag mati lama · <span style="color:#F2C94C">●</span> disulam.</p>
    ${(st.gagal || []).length ? `<div class="card stack"><h2>Ditolak server</h2><ul class="small" style="margin:0;padding-left:18px">${st.gagal.slice(-8).reverse().map(g => `<li>${esc(g.tag || '')} ${esc(g.pesan || '')}</li>`).join('')}</ul></div>` : ''}
    ${!done && !s.selesai_at ? '<button class="btn block" id="tmDone">Bagian saya selesai</button><p class="note" style="margin:0">Tekan setelah area Anda selesai disapu. Butuh sinyal agar semua catatan terkirim.</p>' : '<button class="btn ghost block" id="tmOut">Keluar dari mode tim</button>'}
  </div></main>`;
  // peta
  map = newMap($('#tmMap'));
  const gj = window.L.geoJSON(b.geom, { style: { color: '#fff', weight: 2, fillOpacity: .08 } }).addTo(map); map.fitBounds(gj.getBounds(), { padding: [10, 10] });
  zones(b.geom, ang.length + 1).forEach((z, i) => window.L.rectangle(z, { color: ZC[i % ZC.length], weight: i === myI ? 2.5 : 1, fillOpacity: i === myI ? .18 : .06, dashArray: i === myI ? null : '4 4', interactive: false }).addTo(map));
  line = window.L.polyline(st.track.map(x => [x[1], x[0]]), { color: col, weight: 3 }).addTo(map);
  locateControl(map); paint();
  // jejak
  if (unsubGps) unsubGps(); if (timer) clearInterval(timer);
  unsubGps = GPS.sub(pos => {
    const a = $('#tmAcc'); if (!a) { unsubGps && unsubGps(); return; }
    if (!pos) { $('#tmMsg').textContent = GPS.err || 'Menunggu GPS…'; return; }
    a.textContent = '± ' + pos.acc.toFixed(1) + ' m'; a.style.color = pos.acc <= 6 ? 'var(--ok)' : pos.acc <= 15 ? 'var(--warn)' : 'var(--bad)';
    if (done || s.selesai_at || pos.acc > 25) return;
    const last = st.track[st.track.length - 1];
    if (!last || dist({ lat: last[1], lon: last[0] }, pos) >= 3 || pos.t - last[3] > 30000) {
      st.track.push([+pos.lon.toFixed(7), +pos.lat.toFixed(7), Math.round(pos.acc), pos.t]); line.addLatLng([pos.lat, pos.lon]); save();
      const inf = $('#tmInfo'); if (inf) inf.textContent = st.track.length + ' titik jejak';
    }
  });
  timer = setInterval(() => { if (!document.getElementById('tmMap')) return clearInterval(timer); sync(); }, 60000);
  $('#tmSync').addEventListener('click', () => sync(false));
  const sc = $('#tmScan'); if (sc) sc.addEventListener('click', scanTag);
  const dn = $('#tmDone'); if (dn) dn.addEventListener('click', async () => {
    if (!(await confirmSheet('Bagian Anda sudah selesai disapu? Setelah ini Anda tidak bisa mencatat lagi di sesi ini.', 'Selesai'))) return;
    st.q.push({ cid: uid(), kind: 'selesai', track: st.track }); save();
    const ok = await sync(false);
    if (!ok || st.q.length) return toast(`Masih ada ${st.q.length} catatan belum terkirim. Cari sinyal lalu tekan "Kirim sekarang".`, 5000);
    st.selesai = true; save(); toast('Bagian Anda tercatat selesai. Terima kasih.', 3500); renderTamu();
  });
  const out = $('#tmOut'); if (out) out.addEventListener('click', async () => {
    if (st.q.length && !(await confirmSheet(`Masih ada ${st.q.length} catatan belum terkirim dan akan hilang. Tetap keluar?`, 'Keluar', true))) return;
    if (unsubGps) unsubGps(); clearInterval(timer); st = null; save(); location.reload();
  });
  if (!window.__tmOnline) { window.__tmOnline = true; window.addEventListener('online', () => sync()); }
  sync();
}

// ---------- scan & nilai ----------
const jenisOpts = (jalur) => {
  const J = st.paket.jenis || []; const grp = jalur === 'pioneer' ? J.filter(j => j.tipe === 'pionir') : J.filter(j => j.tipe !== 'pionir');
  return grp.map(j => `<option value="${esc(j.kode)}">${esc(j.nama)}</option>`).join('');
};
function deadForm(id, pos) {
  return new Promise(res => sheet(`<form class="stack" id="tdf"><div class="row between"><h2>Tanaman mati</h2><span class="tagid">${esc(id)}</span></div>
    <p class="small" style="margin:0;${pos.low ? 'color:var(--warn);font-weight:600' : ''}">± ${fmt(pos.acc, 1)} m${pos.low ? ' · akurasi rendah, akan diberi catatan sulit ditemukan' : ''}</p>
    <div class="seg" role="group" aria-label="Jalur"><button type="button" class="on" data-j="pioneer">Jalur FG</button><button type="button" data-j="sisipan">Jalur sisipan</button></div>
    <label class="f" for="tdfJ">Jenis yang mati<select id="tdfJ">${jenisOpts('pioneer')}</select></label>
    <label class="f" for="tdfK">Kondisi titik<select id="tdfK">${G.KONDISI.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan tag</button></div></form>`, (box, close) => {
    let jalur = 'pioneer';
    box.querySelectorAll('[data-j]').forEach(bt => bt.addEventListener('click', () => { jalur = bt.dataset.j; box.querySelectorAll('[data-j]').forEach(x => x.classList.toggle('on', x === bt)); box.querySelector('#tdfJ').innerHTML = jenisOpts(jalur); }));
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#tdf').addEventListener('submit', e => { e.preventDefault(); close(); res({ jalur, jenis: box.querySelector('#tdfJ').value, kondisi: box.querySelector('#tdfK').value }); });
  }));
}
async function scanTag() {
  const id = await scanQR('Scan tag di ajir'); if (!id) return;
  if (/^HM[KS]1/.test(id)) return toast('Itu QR sesi/surat jalan, bukan tag ajir.');
  const s = st.paket.sesi, verif = s.tipe === 'verifikasi';
  const { tags, nilai } = view(); const t = tags.get(id);
  if (!t) {
    if (verif) return toast('Verifikasi hanya untuk tag GL periode ini.');
    const pos = await waitGPS(6, 'Kunci posisi tag ' + id); if (!pos) return;
    const f = await deadForm(id, pos); if (!f) return;
    antre({ kind: 'baru', tag: id, lon: pos.lon, lat: pos.lat, acc: Math.round(pos.acc * 10) / 10, low: !!pos.low, ...f });
    toast(`Tag ${id} tersimpan${online() ? '' : ' di HP, terkirim saat ada sinyal'}.`); return paint();
  }
  if (verif && !(t.sumber === 'gl' && t.periode_id === s.periode_id)) return toast('Verifikasi hanya untuk tag GL periode ini.');
  if (nilai.some(e => e.tag_id === id)) return toast('Tag ' + id + ' sudah dinilai di sesi ini.');
  const umur = t.sulam_at ? G.diffDays(G.today(), G.tglWIB(t.sulam_at)) : null;
  if (t.status === 'disulam' && umur != null && umur < 7) return toast(`Sulaman baru ${umur} hari. Bisa dinilai mulai ${tgl(G.addDays(G.tglWIB(t.sulam_at), 7))}.`, 4500);
  const jn = (st.paket.jenis || []).find(j => j.kode === t.jenis_akhir)?.nama;
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span><span class="pill ${t.status === 'closed' ? 's-ok' : t.status === 'disulam' ? 's-pend' : 's-bad'}">${t.status === 'mati' ? 'Mati' : t.status === 'disulam' ? 'Disulam' : 'Hidup, closed'}</span></div>
    <dl class="kv"><dt>Jalur</dt><dd>${esc(G.JALUR(t.jalur))}</dd><dt>Kondisi</dt><dd>${esc(G.KONDLBL[t.kondisi] || '–')}</dd>${jn ? `<dt>Jenis terakhir</dt><dd>${esc(jn)}</dd>` : ''}</dl>
    <div class="grid2"><button class="btn" id="tmH" ${t.status === 'mati' ? 'disabled' : ''}>Hidup</button><button class="btn bad" id="tmM">Mati</button></div>
    ${t.status === 'mati' ? '<p class="note">Tag ini masih berstatus mati (belum disulam), otomatis dihitung mati.</p>' : ''}<button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const go = kind => { const p = GPS.pos; antre({ kind, tag: id, lon: p?.lon, lat: p?.lat, acc: p?.acc }); close(); toast(`${id} ${kind}.${online() ? '' : ' Tersimpan di HP.'}`); paint(); };
    box.querySelector('#tmH').addEventListener('click', () => go('hidup'));
    box.querySelector('#tmM').addEventListener('click', () => go('mati'));
  });
}
