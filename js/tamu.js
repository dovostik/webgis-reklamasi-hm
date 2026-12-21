// Anggota tim inspeksi tanpa login dan tanpa sinyal.
// Bergabung: scan QR "Tambah anggota" di HP GL (berisi sesi, blok, pembagian area, daftar jenis) → tidak perlu internet.
// Mencatat: semua scan tag disimpan di HP. Selesai: data diserahkan ke GL lewat QR (HP GL yang mengirim ke server),
// atau terkirim langsung dari HP crew bila sempat dapat sinyal.
import { SB } from './sb.js';
import { $, toast, sheet, confirmSheet, GPS, dist, waitGPS, scanQR, newMap, locateControl, uid, scanInfo, takeManual, konfirmTagManual } from './core.js';
import { encodeParts, parseSesiQR, isSesiQR } from './timqr.js';
import * as G from './logic.js';
const { esc, fmt, tgl, jam } = G;

const KEY = 'hm-tamu';
const ZC = ['#29B6F6', '#FF9800', '#AB47BC', '#66BB6A', '#EF5350', '#FFEE58', '#8D6E63', '#26C6DA'];
let st = null; try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
if (st && !st.s) st = null; // format lama
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
export const adaTamu = () => !!st;
const online = () => navigator.onLine !== false;
let app = null, unsubGps = null, timer = null, syncing = false;

// ---------- gabung (tanpa sinyal) ----------
export async function mulaiTamu(appEl, pre) {
  app = appEl;
  const v = pre || await scanQR('Scan QR "Tambah anggota" di HP GL'); if (!v) return;
  if (!isSesiQR(v)) return toast('Ini bukan QR tim inspeksi. Minta GL membuka sesi lalu tekan "Tambah anggota (QR)".', 4500);
  const q = await parseSesiQR(v); if (!q || !q.s || !q.k) return toast('QR sesi tidak terbaca. Minta GL menampilkan QR lagi.');
  const nama = await new Promise(res => sheet(`<form class="stack" id="tjn"><h2>Ikut inspeksi GL</h2><p class="small" style="margin:0">${esc(q.b || 'Blok')}${q.g ? ' · ketua ' + esc(q.g) : ''}${q.z ? ' · jalur ' + q.z : ''}. Tanpa login dan tanpa sinyal. Nama Anda tercatat di setiap tag yang Anda nilai.</p>
    <label class="f" for="tjnN">Nama Anda<input id="tjnN" value="${esc(localStorage.getItem('hm-nama-anggota') || '')}" autocomplete="name" required></label>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Gabung</button></div></form>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#tjn').addEventListener('submit', e => { e.preventDefault(); const n = box.querySelector('#tjnN').value.trim(); if (!n) return; close(); res(n); });
  }));
  if (!nama) return;
  st = { aid: uid(), tok: uid(), nama, s: q, jenis: q.j || [], paket: null, log: [], q: [], track: [], gagal: [], at: null, mulai: Date.now() }; save();
  try { localStorage.setItem('hm-nama-anggota', nama); } catch (e) {}
  toast('Bergabung. Kerjakan area warna Anda di peta.', 3500); renderTamu(appEl);
}

// ---------- kirim langsung bila kebetulan ada sinyal ----------
async function sync(quiet = true) {
  if (!st || syncing || !online()) return false;
  syncing = true;
  try {
    const items = [...st.q, ...(st.track.length ? [{ cid: 'trk-' + Date.now(), kind: 'track', track: st.track }] : [])];
    const r = await SB.rpc('tim_kirim2', { p_sesi: st.s.s, p_kode: st.s.k, p_anggota: st.aid, p_token: st.tok, p_nama: st.nama, p_zona: st.s.z || null, p_items: items });
    const sent = new Set((r || []).map(x => x.cid));
    const bad = (r || []).filter(x => x.ok === false && !String(x.cid).startsWith('trk-'));
    st.q = st.q.filter(x => !sent.has(x.cid));
    if (bad.length) { st.gagal = [...(st.gagal || []), ...bad.map(x => ({ ...x, tag: items.find(i => i.cid === x.cid)?.tag }))].slice(-30); if (!quiet) toast(`${bad.length} catatan ditolak server: ${bad.map(x => x.pesan).join('; ')}`, 6000); }
    try { st.paket = await SB.rpc('tim_paket', { p_anggota: st.aid, p_token: st.tok }); if (st.paket?.jenis?.length) st.jenis = st.paket.jenis.map(j => [j.kode, j.nama, j.tipe === 'pionir' ? 1 : 0]); } catch (e) {}
    st.at = Date.now(); save();
    if (!quiet) toast(st.q.length ? `Masih ${st.q.length} catatan antre.` : 'Semua catatan terkirim ke server.');
    return true;
  } catch (e) {
    if (!quiet) toast(e.net ? 'Belum ada sinyal. Catatan tetap aman di HP; serahkan ke GL lewat QR.' : (e.body?.message || e.message), 5000);
    return false;
  } finally { syncing = false; if (app && document.getElementById('tmMap')) paint(); }
}
const antre = it => { const x = { cid: uid(), client_at: new Date().toISOString(), ...it }; st.q.push(x); st.log.push(x); save(); sync(); };

// ---------- tampilan ----------
function zonesBB([x0, y0, x1, y1], n) {
  const wide = (x1 - x0) * Math.cos((y0 + y1) / 2 * Math.PI / 180) >= (y1 - y0);
  return Array.from({ length: n }, (_, i) => wide ? [[y0, x0 + (x1 - x0) * i / n], [y1, x0 + (x1 - x0) * (i + 1) / n]] : [[y1 - (y1 - y0) * i / n, x0], [y1 - (y1 - y0) * (i + 1) / n, x1]]);
}
function bbOf(geom) { const pts = []; const walk = c => Array.isArray(c[0]) ? c.forEach(walk) : pts.push(c); walk(geom.coordinates); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
// status tag: data server (bila pernah dapat sinyal) + catatan di HP ini
function view() {
  const pk = st.paket, tags = new Map((pk?.tag || []).map(t => [t.id, { ...t }])), nilai = [...(pk?.nilai || [])];
  st.log.forEach(x => {
    if (x.kind === 'baru') { if (!tags.has(x.tag)) tags.set(x.tag, { id: x.tag, lat: x.lat, lon: x.lon, status: 'mati', sumber: 'gl', jalur: x.jalur, _hp: true }); if (!nilai.some(e => e.tag_id === x.tag)) nilai.push({ tag_id: x.tag, tipe: 'mati', anggota_id: st.aid }); }
    if (x.kind === 'hidup' || x.kind === 'mati') { const t = tags.get(x.tag); if (t) t.status = x.kind === 'hidup' ? 'closed' : 'mati'; else tags.set(x.tag, { id: x.tag, lat: x.lat, lon: x.lon, status: x.kind === 'hidup' ? 'closed' : 'mati', _hp: true }); if (!nilai.some(e => e.tag_id === x.tag)) nilai.push({ tag_id: x.tag, tipe: x.kind, anggota_id: st.aid }); }
  });
  return { tags, nilai };
}
let map = null, line = null, layer = null;
function paint() {
  if (!st) return;
  const { tags, nilai } = view(), dead = new Set(nilai.filter(e => e.tipe === 'mati').map(e => e.tag_id)), hidup = new Set(nilai.filter(e => e.tipe === 'hidup').map(e => e.tag_id));
  if (map) {
    if (layer) layer.remove(); layer = window.L.layerGroup().addTo(map);
    [...tags.values()].filter(t => t.lat).forEach(t => window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: dead.has(t.id) ? '#E0473B' : hidup.has(t.id) ? '#2F8A57' : t.status === 'mati' ? '#F2994A' : t.status === 'disulam' ? '#F2C94C' : '#9AA5A0', fillOpacity: 1 }).bindTooltip(t.id).addTo(layer));
  }
  const n = st.log.filter(x => ['baru', 'hidup', 'mati'].includes(x.kind)).length;
  const el = $('#tmN'); if (el) el.textContent = n;
  const qd = $('#tmQ'); if (qd) qd.textContent = st.q.filter(x => x.kind !== 'track').length ? `${st.q.filter(x => x.kind !== 'track').length} belum sampai server` : st.at ? 'semua sampai server' : 'tersimpan di HP';
  const sy = $('#tmSy'); if (sy) sy.textContent = st.at ? 'kirim ' + jam(new Date(st.at).toISOString()) : 'belum pernah';
}
export function renderTamu(appEl) {
  app = appEl || app; if (!st) return;
  const s = st.s, z = s.z || 2, nZ = Math.max(s.n || z, z), myI = z - 1, col = ZC[myI % ZC.length];
  const done = !!st.selesai, verif = s.t === 'verifikasi';
  app.className = '';
  app.innerHTML = `<main style="max-width:560px;padding-top:calc(14px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card stack"><div class="row between"><div><h1 style="margin:0">${verif ? 'Verifikasi' : 'Inspeksi'} · ${esc(s.b || 'Blok')}</h1><p class="small muted" style="margin:2px 0 0">Ketua ${esc(s.g || 'GL')}${s.pt ? ' · ' + esc(G.TIPE_LBL[s.pt] || '') : ''}</p></div><span class="pill" style="background:${col};color:#111">jalur ${z}</span></div>
      <p class="small" style="margin:0">Anda: <b>${esc(st.nama)}</b> · tanpa login · bisa tanpa sinyal</p></div>
    ${done ? `<div class="alert ok">Bagian Anda selesai. Tunjukkan QR data ke GL untuk diserahkan${st.diserahkan ? ' (sudah discan GL)' : ''}.</div>` : ''}
    <div class="card"><div class="row between"><span class="gps" id="tmAcc">± – m</span><span class="small muted" id="tmInfo">${st.track.length} titik jejak</span></div><p class="note" id="tmMsg" style="margin:6px 0 0">Jejak penyapuan direkam selama layar ini terbuka.</p></div>
    ${!done ? `<button class="btn big block" id="tmScan">Scan tag</button>` : ''}
    <div class="tiles"><div class="tile"><span>Catatan saya</span><b id="tmN">0</b><span id="tmQ"></span></div><div class="tile"><span>Ke server</span><b style="font-size:15px" id="tmSy"></b><span><button class="btn ghost sm" id="tmSync">Kirim (bila ada sinyal)</button></span></div></div>
    <div class="map short" id="tmMap"></div>
    <p class="small muted" style="margin:0">Kotak warna = pembagian area tim (${nZ} orang). Area Anda bergaris tebal. Titik: <span style="color:#E0473B">●</span> mati · <span style="color:#2F8A57">●</span> hidup · <span style="color:#F2994A">●</span> tag mati lama · <span style="color:#F2C94C">●</span> disulam.</p>
    ${(st.gagal || []).length ? `<div class="card stack"><h2>Ditolak server</h2><ul class="small" style="margin:0;padding-left:18px">${st.gagal.slice(-8).reverse().map(g => `<li>${esc(g.tag || '')} ${esc(g.pesan || '')}</li>`).join('')}</ul></div>` : ''}
    ${!done && st.log.some(x => ['baru', 'hidup', 'mati'].includes(x.kind)) ? '<button class="btn ghost block" id="tmUndo">Batalkan catatan terakhir</button>' : ''}
    <button class="btn block" id="tmQR">${done ? 'Tampilkan QR data untuk GL' : 'Serahkan data ke GL (QR)'}</button>
    ${!done ? '<button class="btn ghost block" id="tmDone">Bagian saya selesai</button>' : ''}
    <button class="btn ghost block" id="tmOut">Keluar dari mode tim</button>
    <p class="note" style="margin:0">Tanpa sinyal: setelah selesai, tunjukkan <b>QR data</b> ke GL. GL men-scan dari sesi inspeksinya ("Terima data anggota"), lalu data terkirim dari HP GL saat ada sinyal.</p>
  </div></main>`;
  // peta: batas blok dari data server bila ada, selain itu kotak area dari QR GL
  map = newMap($('#tmMap'));
  const geom = st.paket?.blok?.geom, bb = geom ? bbOf(geom) : s.bb;
  if (geom) { const gj = window.L.geoJSON(geom, { style: { color: '#fff', weight: 2, fillOpacity: .08 } }).addTo(map); map.fitBounds(gj.getBounds(), { padding: [10, 10] }); }
  if (bb) { zonesBB(bb, nZ).forEach((zz, i) => window.L.rectangle(zz, { color: ZC[i % ZC.length], weight: i === myI ? 2.5 : 1, fillOpacity: i === myI ? .18 : .06, dashArray: i === myI ? null : '4 4', interactive: false }).addTo(map)); if (!geom) map.fitBounds([[bb[1], bb[0]], [bb[3], bb[2]]], { padding: [10, 10] }); }
  line = window.L.polyline(st.track.map(x => [x[1], x[0]]), { color: col, weight: 3 }).addTo(map);
  locateControl(map); paint();
  // jejak
  if (unsubGps) unsubGps(); if (timer) clearInterval(timer);
  unsubGps = GPS.sub(pos => {
    const a = $('#tmAcc'); if (!a) { unsubGps && unsubGps(); return; }
    if (!pos) { $('#tmMsg').textContent = GPS.err || 'Menunggu GPS…'; return; }
    a.textContent = '± ' + pos.acc.toFixed(1) + ' m'; a.style.color = pos.acc <= 6 ? 'var(--ok)' : pos.acc <= 15 ? 'var(--warn)' : 'var(--bad)';
    if (done || pos.acc > 25) return;
    const last = st.track[st.track.length - 1];
    if (!last || dist({ lat: last[1], lon: last[0] }, pos) >= 3 || pos.t - last[3] > 30000) {
      st.track.push([+pos.lon.toFixed(7), +pos.lat.toFixed(7), Math.round(pos.acc), pos.t]); line.addLatLng([pos.lat, pos.lon]); save();
      const inf = $('#tmInfo'); if (inf) inf.textContent = st.track.length + ' titik jejak';
    }
  });
  timer = setInterval(() => { if (!document.getElementById('tmMap')) return clearInterval(timer); sync(); }, 60000);
  $('#tmSync').addEventListener('click', () => sync(false));
  const sc = $('#tmScan'); if (sc) sc.addEventListener('click', scanTag);
  $('#tmQR').addEventListener('click', qrSerah);
  const un = $('#tmUndo'); if (un) un.addEventListener('click', async () => {
    const x = [...st.log].reverse().find(y => ['baru', 'hidup', 'mati'].includes(y.kind)); if (!x) return;
    if (!st.q.some(y => y.cid === x.cid)) return toast('Catatan itu sudah terkirim ke server. Minta GL membatalkannya dari sesi inspeksi.', 5000);
    if (!(await confirmSheet(`Batalkan catatan ${esc(x.kind === 'baru' ? 'tag baru (mati)' : x.kind)} untuk ${esc(x.tag)}?`, 'Batalkan catatan', true))) return;
    st.q = st.q.filter(y => y.cid !== x.cid); st.log = st.log.filter(y => y.cid !== x.cid); save(); toast('Catatan dibatalkan. Scan ulang tag yang benar.'); renderTamu();
  });
  const dn = $('#tmDone'); if (dn) dn.addEventListener('click', async () => {
    if (!(await confirmSheet('Bagian Anda sudah selesai disapu? Setelah ini Anda tidak bisa mencatat lagi dan tinggal menyerahkan data ke GL.', 'Selesai'))) return;
    const x = { cid: uid(), kind: 'selesai', track: st.track, client_at: new Date().toISOString() }; st.q.push(x); st.log.push(x); st.selesai = true; save();
    await sync(); renderTamu(); qrSerah();
  });
  $('#tmOut').addEventListener('click', async () => {
    const belum = st.q.filter(x => x.kind !== 'track').length;
    if (belum && !st.diserahkan && !(await confirmSheet(`Ada ${belum} catatan yang belum sampai server dan belum diserahkan ke GL. Data ini akan hilang. Tetap keluar?`, 'Keluar', true))) return;
    if (!belum || st.diserahkan) { if (!(await confirmSheet('Keluar dari mode tim di HP ini?', 'Keluar'))) return; }
    if (unsubGps) unsubGps(); clearInterval(timer); st = null; save(); location.reload();
  });
  if (!window.__tmOnline) { window.__tmOnline = true; window.addEventListener('online', () => sync()); }
  sync();
}

// ---------- serah terima ke GL lewat QR ----------
function jejakRingkas(tr, max = 150) { if (tr.length <= max) return tr; const k = tr.length / max; return Array.from({ length: max }, (_, i) => tr[Math.floor(i * k)]).concat([tr[tr.length - 1]]); }
async function qrSerah() {
  const data = { v: 1, s: st.s.s, k: st.s.k, a: st.aid, tk: st.tok, nm: st.nama, z: st.s.z || null, sel: !!st.selesai, tr: jejakRingkas(st.track).map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2], p[3]]),
    it: st.log.filter(x => x.kind !== 'track').map(x => { const o = { ...x }; if (o.kind === 'selesai') delete o.track; return o; }) };
  const parts = await encodeParts(data); let i = 0, auto = true, tmr = null;
  sheet(`<div class="stack" style="align-items:center;text-align:center"><h2>QR data untuk GL</h2><p class="small" style="margin:0">Di HP GL: buka sesi inspeksi → <b>Terima data anggota (scan QR)</b>, lalu scan ${parts.length > 1 ? `<b>${parts.length} QR</b> ini satu per satu` : 'QR ini'}.</p>
    <div id="tqS" style="background:#fff;padding:10px;border-radius:10px"></div><b id="tqI"></b>
    ${parts.length > 1 ? '<div class="grid2" style="width:100%"><button class="btn ghost" id="tqP">‹ Sebelumnya</button><button class="btn ghost" id="tqN">Berikutnya ›</button></div>' : ''}
    <p class="small muted" style="margin:0">${st.log.filter(x => ['baru', 'hidup', 'mati'].includes(x.kind)).length} catatan tag · ${st.track.length} titik jejak</p>
    <button class="btn block" id="tqOk">${st.diserahkan ? 'Sudah discan GL' : 'GL sudah men-scan semua QR'}</button><button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const draw = () => { const el = box.querySelector('#tqS'); if (!el) return clearInterval(tmr); el.innerHTML = ''; new window.QRCode(el, { text: parts[i], width: 280, height: 280, correctLevel: window.QRCode.CorrectLevel.L }); box.querySelector('#tqI').textContent = parts.length > 1 ? `QR ${i + 1} dari ${parts.length}` : ''; };
    draw();
    if (parts.length > 1) {
      tmr = setInterval(() => { if (!auto) return; i = (i + 1) % parts.length; draw(); }, 2500);
      box.querySelector('#tqP').addEventListener('click', () => { auto = false; i = (i - 1 + parts.length) % parts.length; draw(); });
      box.querySelector('#tqN').addEventListener('click', () => { auto = false; i = (i + 1) % parts.length; draw(); });
    }
    box.querySelector('#tqOk').addEventListener('click', () => { st.diserahkan = Date.now(); save(); clearInterval(tmr); close(); toast('Tercatat sudah diserahkan ke GL. Anda boleh keluar dari mode tim.', 4000); renderTamu(); });
    box.querySelector('[data-close]').addEventListener('click', () => clearInterval(tmr));
  });
}

// ---------- scan & nilai ----------
const jenisOpts = jalur => (st.jenis || []).filter(j => jalur === 'pioneer' ? j[2] : !j[2]).map(j => `<option value="${esc(j[0])}">${esc(j[1])}</option>`).join('') || '<option value="">(daftar jenis tidak ada)</option>';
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
    box.querySelector('#tdf').addEventListener('submit', e => { e.preventDefault(); close(); res({ jalur, jenis: box.querySelector('#tdfJ').value || null, kondisi: box.querySelector('#tdfK').value }); });
  }));
}
async function tagBaru(id, verif) {
  if (verif) return toast('Verifikasi hanya untuk tag GL periode ini.');
  const pos = await waitGPS(6, 'Kunci posisi tag ' + id); if (!pos) return;
  const f = await deadForm(id, pos); if (!f) return;
  antre({ kind: 'baru', tag: id, lon: pos.lon, lat: pos.lat, acc: Math.round(pos.acc * 10) / 10, low: !!pos.low, ...f, ...takeManual(id) });
  toast(`Tag ${id} tersimpan di HP.`); paint();
}
function nilaiSheet(id, t) {
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span>${t ? `<span class="pill ${t.status === 'closed' ? 's-ok' : t.status === 'disulam' ? 's-pend' : 's-bad'}">${t.status === 'mati' ? 'Mati' : t.status === 'disulam' ? 'Disulam' : 'Hidup, closed'}</span>` : '<span class="pill s-idle">Tag lama</span>'}</div>
    ${t ? `<dl class="kv"><dt>Jalur</dt><dd>${esc(G.JALUR(t.jalur))}</dd><dt>Kondisi</dt><dd>${esc(G.KONDLBL[t.kondisi] || '–')}</dd></dl>` : '<p class="small" style="margin:0">Data tag ini belum ada di HP (belum pernah dapat sinyal). Penilaian dicek GL saat data diserahkan.</p>'}
    <div class="grid2"><button class="btn" id="tmH" ${t?.status === 'mati' ? 'disabled' : ''}>Hidup</button><button class="btn bad" id="tmM">Mati</button></div>
    ${t?.status === 'mati' ? '<p class="note">Tag ini masih berstatus mati (belum disulam), otomatis dihitung mati.</p>' : ''}<button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const go = kind => { const p = GPS.pos; antre({ kind, tag: id, lon: p?.lon, lat: p?.lat, acc: p?.acc, ...takeManual(id) }); close(); toast(`${id} ${kind}, tersimpan di HP.`); paint(); };
    box.querySelector('#tmH').addEventListener('click', () => go('hidup'));
    box.querySelector('#tmM').addEventListener('click', () => go('mati'));
  });
}
async function scanTag() {
  const id = await scanQR('Scan tag di ajir'); if (!id) return;
  if (/^HM[KST][12]/.test(id)) return toast('Itu QR sesi/data, bukan tag ajir.');
  const verif = st.s.t === 'verifikasi';
  const { tags, nilai } = view(); const t = tags.get(id);
  // nomor diketik manual: tunjukkan nomor lengkap + cek jarak ke tag (bila daftar tag blok ada di HP)
  if (scanInfo.manual) {
    const pos = GPS.pos, known = t && !t._hp ? t : null;
    const jarak = known?.lat && pos ? dist({ lat: known.lat, lon: known.lon }, pos) : null;
    const dekat = pos ? [...tags.values()].filter(x => x.lat && x.id !== id).map(x => [x.id, dist({ lat: x.lat, lon: x.lon }, pos)]).filter(x => x[1] <= 15).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]) : [];
    if (!(await konfirmTagManual(id, { tag: known, jarak, dekat, tahu: !!st.paket }))) return;
  }
  if (nilai.some(e => e.tag_id === id)) return toast('Tag ' + id + ' sudah dinilai di sesi ini.');
  if (t && !t._hp) {
    const umur = t.sulam_at ? G.diffDays(G.today(), G.tglWIB(t.sulam_at)) : null;
    if (t.status === 'disulam' && umur != null && umur < G.RULE.umurSulam) return toast(`Sulaman baru ${umur} hari. Bisa dinilai mulai ${tgl(G.addDays(G.tglWIB(t.sulam_at), G.RULE.umurSulam))}.`, 4500);
    return nilaiSheet(id, t);
  }
  if (st.paket) return tagBaru(id, verif); // data blok lengkap di HP: tag tak dikenal = tag baru
  // tanpa data server: tanya petugas
  sheet(`<div class="stack"><div class="row between"><h2>Tag ${esc(id)}</h2></div><p class="small" style="margin:0">HP ini belum punya daftar tag blok (tanpa sinyal). Pilih sesuai kondisi di lapangan:</p>
    ${verif ? '' : '<button class="btn block" id="tsB">Tag baru: tanaman mati</button>'}
    <button class="btn ghost block" id="tsL">Tag lama (sudah terpasang): nilai hidup/mati</button><button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
    const b = box.querySelector('#tsB'); if (b) b.addEventListener('click', () => { close(); tagBaru(id, verif); });
    box.querySelector('#tsL').addEventListener('click', () => { close(); nilaiSheet(id, null); });
  });
}
