// Inti: state, pemuatan data, antrean offline, GPS, scanner QR, foto, util UI.
import { SB } from './sb.js';
import { makeLogic, esc, setSim, applyRules } from './logic.js';
import { kvGet, kvSet, blobGet, blobSet, blobDel, SAT_URL, ORTHO, orthoUrl, SLOTS } from './offline.js';

export const S = { me: null, ready: false };
export let L = null;
const TABLES = ['setting', 'profiles', 'jenis', 'blok', 'periode', 'sesi', 'sulam_tim', 'sulam_anggota', 'tag', 'tag_event', 'bedengan', 'nursery_fitur', 'lot', 'lot_log', 'minta', 'kirim', 'tampung_log', 'barang', 'barang_tx', 'alat', 'pinjam', 'ba', 'beli', 'beli_log', 'kembali', 'kembali_log', 'kirim_mat', 'opname', 'opname_baris', 'notif', 'delegasi', 'sesi_anggota', 'bedengan_pinjam', 'alat_log', 'perawatan_bulanan', 'blok_hijau', 'izin_paksa', 'nursery_ajuan', 'crew_vendor', 'pekerjaan_khusus'];
const PK = { jenis: 'kode', bedengan: 'kode', barang: 'nama', setting: 'k' };
const pkOf = t => PK[t] || 'id';

// data dimuat dari server; tanpa sinyal memakai salinan terakhir di HP, lalu antrean lokal diterapkan di atasnya
// Pemuatan yang lambat tidak boleh menimpa catatan yang dibuat selagi memuat: bila ada tulisan di tengah jalan, muat ulang;
// bila ada pemuatan lebih baru yang sudah dipakai, hasil yang lama diabaikan.
const ambilSemua = () => Promise.all(TABLES.map(t => SB.select(t, t === 'barang_tx' ? { order: 'at.desc', limit: 300 } : t === 'lot_log' ? { order: 'at.desc', limit: 500 } : {}).catch(e => { if (e.status === 404) return []; throw e; })));
let tulis = 0, muatKe = 0, muatDipakai = 0;
export async function loadAll() {
  let res = null; let ke = 0;
  try {
    for (let i = 0; i < 5; i++) { const w = tulis; ke = ++muatKe; res = await ambilSemua(); if (w === tulis) break; }
    if (ke < muatDipakai) return;
    muatDipakai = ke;
    TABLES.forEach((t, i) => { S[t] = res[i] || []; });
    S.offline = false; S.snapAt = new Date().toISOString();
    saveSnap();
  } catch (e) {
    if (!e.net) throw e;
    const snap = await kvGet(snapKey());
    if (!snap) throw e;
    TABLES.forEach(t => { S[t] = snap.data[t] || []; });
    S.offline = true; S.snapAt = snap.at; netState(false);
  }
  replayOutbox();
  derive();
  S.ready = true;
}
const snapKey = () => 'snap:' + (SB.user()?.id || 'anon');
let snapT = null;
function saveSnap() { clearTimeout(snapT); snapT = setTimeout(() => { const data = {}; TABLES.forEach(t => { data[t] = (S[t] || []).filter(r => !r._pending); }); kvSet(snapKey(), { at: S.snapAt || new Date().toISOString(), data }); }, 300); }
function replayOutbox() {
  for (const o of outbox) {
    if (o.op === 'insert') applyLocal('insert', o.t, o.rows.map(r => ({ ...r, _pending: true, at: r.at || o.at, created_at: r.created_at || o.at })), null, null, true);
    else if (o.op === 'update') applyLocal('update', o.t, null, o.match, o.patch, true);
    else if (o.op === 'rpc') (o.local || []).forEach(x => x.op === 'insert' ? applyLocal('insert', x.t, [].concat(x.rows).map(r => ({ ...r, _pending: true })), null, null, true) : applyLocal(x.op, x.t, null, x.match, x.patch, true));
  }
}
// ---------- mode "Lihat sebagai" (khusus administrator): tampilan mengikuti akun lain, hanya melihat ----------
const VA = 'hm-viewas';
export const viewAsId = () => { try { return sessionStorage.getItem(VA); } catch (e) { return null; } };
export const setViewAs = id => { try { id ? sessionStorage.setItem(VA, id) : sessionStorage.removeItem(VA); } catch (e) {} };
export const viewing = () => !!(S.realMe && S.me && S.realMe.id !== S.me.id);
const roErr = () => Object.assign(new Error('Mode "Lihat sebagai" hanya untuk melihat. Ketuk Keluar di bagian atas untuk kembali ke akun Anda.'), { viewAs: true });
for (const k of ['insert', 'update', 'rpc', 'upload', 'remove']) { const f = SB[k]; if (typeof f === 'function') SB[k] = (...a) => viewing() ? Promise.reject(roErr()) : f.apply(SB, a); }
export function derive() {
  setSim((S.setting || []).find(x => x.k === 'sim_days')?.v || 0);
  applyRules((S.setting || []).find(x => x.k === 'aturan')?.v);
  S.jenisMap = Object.fromEntries(S.jenis.map(j => [j.kode, j]));
  S.jenisAktif = S.jenis.filter(j => j.aktif !== false);
  S.blokMap = Object.fromEntries(S.blok.map(b => [b.id, b]));
  S.bedMap = Object.fromEntries(S.bedengan.map(b => [b.kode, b]));
  S.profMap = Object.fromEntries(S.profiles.map(p => [p.id, p]));
  const u = SB.user(); S.me = u ? S.profMap[u.id] || null : null; S.realMe = S.me;
  const va = viewAsId(); if (S.me?.role === 'admin' && va && S.profMap[va] && va !== S.me.id) S.me = S.profMap[va];
  L = makeLogic(S);
}

// ---------- antrean offline ----------
const OB = 'hm-outbox';
let outbox = []; try { outbox = JSON.parse(localStorage.getItem(OB) || '[]'); } catch (e) { outbox = []; }
const saveOB = () => { try { localStorage.setItem(OB, JSON.stringify(outbox)); } catch (e) {} };
export const pending = () => outbox.length;
// foto: unggah sekarang, atau simpan di HP dan unggah otomatis saat ada sinyal
export async function uploadOrQueue(bucket, path, blob) {
  try { await SB.upload(bucket, path, blob); return 'sent'; }
  catch (e) {
    if (!e.net) throw e;
    const key = bucket + '/' + path; await blobSet(key, blob);
    outbox.push({ op: 'upload', bucket, path, key }); saveOB(); netState(false); return 'queued';
  }
}
export async function fileUrl(bucket, path) {
  const b = await blobGet(bucket + '/' + path); if (b) return URL.createObjectURL(b);
  return SB.signedUrl(bucket, path);
}
function applyLocal(op, t, rows, match, patch, quiet) {
  S[t] = S[t] || [];
  if (op === 'delete') S[t] = S[t].filter(r => !Object.entries(match).every(([k, v]) => String(r[k]) === String(v)));
  else if (op === 'insert') [].concat(rows).forEach(r => { const k = pkOf(t); const i = S[t].findIndex(x => x[k] === r[k]); if (i >= 0) S[t][i] = { ...S[t][i], ...r }; else S[t].push(r); });
  else if (rows && !rows.length) return; // server tidak mengubah baris apa pun: tampilan lokal tetap
  else S[t].forEach((r, i) => { if (Object.entries(match).every(([k, v]) => String(r[k]) === String(v))) S[t][i] = { ...r, ...(rows && rows.find(x => x[pkOf(t)] === r[pkOf(t)]) || patch) }; });
  if (!quiet) { derive(); saveSnap(); }
}
export async function ins(t, rows, opts = {}) {
  if (viewing()) throw roErr();
  rows = [].concat(rows).map(r => ({ ...r }));
  try { const out = await SB.insert(t, rows); tulis++; applyLocal('insert', t, out); return out; }
  catch (e) {
    if (e.net && opts.offline !== false) { outbox.push({ op: 'insert', t, rows, at: new Date().toISOString() }); saveOB(); applyLocal('insert', t, rows.map(r => ({ ...r, _pending: true, at: r.at || new Date().toISOString(), created_at: r.created_at || new Date().toISOString() }))); netState(false); toast('Tersimpan di HP. Dikirim otomatis saat ada sinyal.'); return rows; }
    throw e;
  }
}
// hapus baris (butuh sinyal); RLS yang menolak mengembalikan 0 baris
export async function del(t, match) {
  if (viewing()) throw roErr();
  const out = await SB.del(t, match); if (!out || !out.length) throw new Error('Data tidak terhapus (tidak ditemukan atau tidak berhak).');
  tulis++; applyLocal('delete', t, null, match); return out;
}
export async function upd(t, match, patch, opts = {}) {
  if (viewing()) throw roErr();
  try { const out = await SB.update(t, match, patch); tulis++; applyLocal('update', t, out, match, patch); return out; }
  catch (e) {
    if (e.net && opts.offline !== false) { outbox.push({ op: 'update', t, match, patch }); saveOB(); applyLocal('update', t, null, match, patch); netState(false); toast('Tersimpan di HP. Dikirim otomatis saat ada sinyal.'); return []; }
    throw e;
  }
}
// panggil fungsi server; tanpa sinyal: antre di HP dan perubahan lokalnya langsung tampil (local: [{op, t, rows | match, patch}])
export async function rpcOrQueue(fn, args, local = []) {
  if (viewing()) throw roErr();
  const apply = pend => { local.forEach(x => x.op === 'insert' ? applyLocal('insert', x.t, [].concat(x.rows).map(r => pend ? { ...r, _pending: true } : r), null, null, true) : applyLocal(x.op, x.t, null, x.match, x.patch, true)); derive(); saveSnap(); };
  try { const r = await SB.rpc(fn, args); tulis++; apply(false); return { sent: true, r }; }
  catch (e) { if (!e.net) throw e; outbox.push({ op: 'rpc', fn, args, local, at: new Date().toISOString() }); saveOB(); apply(true); netState(false); return { sent: false }; }
}
// buang antrean yang belum terkirim (mis. data anggota tim yang dibatalkan)
export function dropOutbox(pred) { const n = outbox.length; outbox = outbox.filter(o => !pred(o)); saveOB(); return n - outbox.length; }
let flushing = false;
// antrean yang gagal karena data ditolak server disimpan terpisah (tidak dibuang) supaya bisa diperiksa / dikirim ulang
const OBG = 'hm-outbox-gagal';
export const outboxGagal = () => { try { return JSON.parse(localStorage.getItem(OBG) || '[]'); } catch (e) { return []; } };
const simpanGagal = (o, e) => { try { const g = outboxGagal(); g.push({ ...o, gagal: { status: e.status, pesan: e.message, at: new Date().toISOString(), user: SB.user()?.id } }); localStorage.setItem(OBG, JSON.stringify(g.slice(-500))); } catch (x) {} };
export async function kirimUlangGagal() { const g = outboxGagal(); if (!g.length) return 0; outbox.push(...g.map(({ gagal, ...o }) => o)); saveOB(); try { localStorage.removeItem(OBG); } catch (e) {} await flush(); return g.length; }
export async function flush() {
  if (flushing || !outbox.length) return;
  if (SB.mode !== 'demo' && !SB.user()) return; // belum masuk / sesi habis: tunggu login, antrean tetap disimpan
  flushing = true;
  try {
    while (outbox.length) {
      const o = outbox[0];
      try {
        if (o.op === 'upload') { const b = await blobGet(o.key); if (b) await SB.upload(o.bucket, o.path, b); await blobDel(o.key); }
        else if (o.op === 'insert') await SB.insert(o.t, o.rows.map(r => { const x = { ...r }; delete x._pending; return x; }));
        else if (o.op === 'rpc') await SB.rpc(o.fn, o.args);
        else await SB.update(o.t, o.match, o.patch);
        outbox.shift(); saveOB();
      }
      catch (e) {
        if (e.net) { netState(false); break; }
        if (e.status === 409) { outbox.shift(); saveOB(); continue; }
        // notifikasi hanya pemberitahuan: bila ditolak, dibuang supaya data di belakangnya tidak ikut tertahan
        if (o.t === 'notif' && e.status !== 401 && e.status < 500 && SB.user()) { console.warn('notif ditolak', e); outbox.shift(); saveOB(); continue; }
        // sesi login habis / ditolak sementara / server bermasalah: berhenti, antrean TIDAK dibuang
        if ([401, 403, 408, 429].includes(e.status) || e.status >= 500 || !SB.user()) { toast(e.status === 401 || e.status === 403 || !SB.user() ? 'Login berakhir. Masuk lagi; data di HP akan dikirim otomatis.' : 'Server sibuk, data di HP dikirim ulang nanti.', 4000); break; }
        console.warn('outbox gagal', o, e); simpanGagal(o, e); outbox.shift(); saveOB(); toast('Satu data ditolak server dan disimpan di HP untuk diperiksa: ' + e.message, 5000);
      }
    }
    if (!outbox.length) { netState(true); await loadAll(); window.dispatchEvent(new Event('hm:data')); }
  } finally { flushing = false; }
}
let online = navigator.onLine;
export const isOnline = () => online && navigator.onLine;
export function netState(v) { online = v; const el = document.getElementById('net'); if (el) { el.className = 'net' + (v ? '' : ' off'); el.textContent = v ? (outbox.length ? `${outbox.length} antre` : 'Online') : `Offline${outbox.length ? ' · ' + outbox.length + ' antre' : ''}`; } }
window.addEventListener('online', () => { netState(true); flush(); });
window.addEventListener('offline', () => netState(false));
setInterval(() => { if (outbox.length) flush(); }, 30000);

// ---------- util UI ----------
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export function toast(m, ms = 2800) { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
export function sheet(html, onBind) {
  const w = document.createElement('div'); w.className = 'sheet'; w.innerHTML = `<div class="box" role="dialog">${html}</div>`;
  document.body.appendChild(w);
  const close = () => w.remove();
  w.addEventListener('click', e => { if (e.target === w) close(); });
  w.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
  onBind && onBind(w.firstElementChild, close);
  return close;
}
export function confirmSheet(msg, okLbl = 'Ya, lanjutkan', danger = false) {
  return new Promise(res => sheet(`<div class="stack"><p style="margin:0">${msg}</p><div class="grid2"><button class="btn ghost" data-close>Batal</button><button class="btn ${danger ? 'bad' : ''}" id="cfOk">${esc(okLbl)}</button></div></div>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(false));
    box.querySelector('#cfOk').addEventListener('click', () => { close(); res(true); });
  }));
}
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
// notifikasi di akun pengguna (lonceng di atas)
export async function notify(ids, judul, isi, href) { const u = [...new Set((ids || []).filter(x => x && x !== S.me?.id))]; if (!u.length) return; try { await ins('notif', u.map(user_id => ({ id: uid(), user_id, judul, isi, href }))); } catch (e) {} }
export const nm = id => S.profMap[id]?.nama || '–';

// ---------- GPS ----------
export const GPS = {
  pos: null, err: null, watch: null, subs: new Set(),
  start() {
    if (this.watch != null || !navigator.geolocation) { if (!navigator.geolocation) this.err = 'HP tidak mendukung GPS'; return; }
    this.watch = navigator.geolocation.watchPosition(p => {
      this.pos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, head: p.coords.heading, spd: p.coords.speed, t: Date.now() }; this.err = null;
      this.subs.forEach(f => { try { f(this.pos); } catch (e) {} });
    }, e => { this.err = e.code === 1 ? 'Izin lokasi ditolak. Aktifkan lokasi untuk browser ini.' : 'GPS belum mendapat sinyal'; this.subs.forEach(f => { try { f(null); } catch (x) {} }); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  },
  sub(f) { this.subs.add(f); this.start(); if (this.pos) setTimeout(() => { if (this.subs.has(f)) f(this.pos); }, 0); return () => this.subs.delete(f); },
  // minta posisi baru (HP diam kadang jarang mengirim update watchPosition)
  fresh() { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(p => { this.pos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; this.subs.forEach(f => { try { f(this.pos); } catch (e) {} }); }, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }); },
};
export function dist(a, b) { const R = 6371000, r = Math.PI / 180; const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }

// menunggu GPS akurat (≤ maxAcc m); pengguna bisa memilih simpan dengan akurasi rendah
export function waitGPS(maxAcc = 6, title = 'Mengunci posisi GPS') {
  return new Promise(res => {
    let unsub = null, t0 = Date.now();
    const close = sheet(`<div class="stack"><h2>${esc(title)}</h2><div class="row between"><span class="gps" id="gAcc">± – m</span><span class="small muted" id="gMsg">menunggu sinyal…</span></div><div class="alert" id="gTip">Berdiri di tempat terbuka sebentar. Titik tersimpan otomatis begitu akurasi ≤ ${maxAcc} m.</div><div class="grid2"><button class="btn ghost" id="gCancel">Batal</button><button class="btn warn" id="gLow" hidden>Simpan dengan catatan</button></div></div>`, (box, cl) => {
      box.querySelector('#gCancel').addEventListener('click', () => { unsub && unsub(); cl(); res(null); });
      box.querySelector('#gLow').addEventListener('click', () => { unsub && unsub(); cl(); res({ ...GPS.pos, low: true }); });
      GPS.fresh();
      unsub = GPS.sub(p => {
        if (!p) { box.querySelector('#gMsg').textContent = GPS.err || 'menunggu sinyal…'; return; }
        box.querySelector('#gAcc').textContent = '± ' + p.acc.toFixed(1) + ' m';
        box.querySelector('#gAcc').style.color = p.acc <= maxAcc ? 'var(--ok)' : 'var(--warn)';
        if (p.acc <= maxAcc && Date.now() - p.t < 30000) { unsub && unsub(); cl(); res({ ...p, low: false }); return; }
        box.querySelector('#gMsg').textContent = 'perlu ≤ ' + maxAcc + ' m';
        if (Date.now() - t0 > 20000) { box.querySelector('#gLow').hidden = false; box.querySelector('#gTip').textContent = 'Akurasi belum tercapai. Tunggu lagi, atau simpan dengan catatan "akurasi rendah, sulit ditemukan" supaya tim berikutnya tahu.'; box.querySelector('#gTip').className = 'alert warn'; }
      });
      setTimeout(() => { const b = box.querySelector('#gLow'); if (b && GPS.pos) b.hidden = false; }, 20000);
    });
  });
}

// ---------- scanner QR ----------
export function scanQR(title = 'Arahkan kamera ke QR tag') {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'scanner';
    // kontrol di ATAS layar: di sebagian HP Android bagian bawah tertutup tombol navigasi
    w.innerHTML = `<div class="bar"><div class="row between" style="gap:10px"><b>${esc(title)}</b><button class="btn ghost sm" id="qCancel" style="color:#fff;border-color:#555">Batal</button></div><span class="small" id="qMsg">Membuka kamera…</span><button class="btn sm" id="qRetry" hidden>Coba buka kamera lagi</button><label class="btn ghost sm" style="color:#fff;border-color:#555;text-align:center">Pakai foto QR (aplikasi kamera)<input type="file" accept="image/*" capture="environment" id="qPhoto" hidden></label><div class="row" style="flex-wrap:nowrap;gap:0;align-items:stretch" id="qMRow"><span id="qPre" style="background:#1f3a30;color:#9FE1CB;font-family:ui-monospace,monospace;font-size:18px;padding:0 2px 0 10px;display:flex;align-items:center;border-radius:8px 0 0 8px">HM-T-</span><button type="button" id="qBlk" title="Ganti blok depan" style="background:#1f3a30;color:#FAC775;font-family:ui-monospace,monospace;font-size:18px;border:0;border-bottom:2px dashed #FAC775;padding:0 6px;min-height:0">${tagBlok()}</button><input id="qManual" inputmode="numeric" autocomplete="off" placeholder="3 digit" style="background:#222;color:#fff;border-color:#444;font-family:ui-monospace,monospace;font-size:18px;border-radius:0;min-width:0"><button class="btn sm" id="qOk" style="border-radius:0 8px 8px 0">OK</button></div>
      <div class="row between" style="gap:8px"><span class="small" id="qPrev" style="color:#9FE1CB">Ketik 3 digit terakhir nomor tag</span><a href="#" id="qFree" class="small" style="color:#bbb">ketik bebas</a></div>
      <div id="qBlkPick" hidden style="background:#1c1c1c;border-radius:10px;padding:8px"><span class="small" style="color:#aaa">Ganti blok depan (3 digit pertama nomor):</span><div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap" id="qBlkOpt"></div></div></div><div class="cam"><video playsinline muted autoplay></video><div class="frame"></div></div>`;
    document.body.appendChild(w);
    const video = w.querySelector('video'), msg = w.querySelector('#qMsg'), retry = w.querySelector('#qRetry'); let stream = null, stop = false, watch = null;
    const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const stopCam = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; clearTimeout(watch); };
    let manual = false;
    const done = v => { stop = true; stopCam(); w.remove(); scanInfo.manual = manual && !!v; scanInfo.alasan = null; scanInfo.id = v; scanInfo.at = Date.now(); const m = /^HM-T-(\d{3})\d{3}$/.exec(v || ''); if (m) setTagBlok(m[1]); res(v); };
    // ketik manual: HM-T- dan blok 3 digit depan diingat; petugas cukup mengetik 3 digit terakhir
    const qM = w.querySelector('#qManual'), qP = w.querySelector('#qPrev'), qB = w.querySelector('#qBlk'); let bebas = false;
    const manVal = () => { const t = qM.value.trim(); if (bebas) return /^HM[KST][12]/.test(t) ? t : normTag(t.toUpperCase()); const d = t.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); if (!d) return ''; return d.length <= 3 ? 'HM-T-' + tagBlok() + d.padStart(3, '0') : 'HM-T-' + d.padStart(6, '0'); };
    const prev = () => { const v = manVal(); qB.textContent = tagBlok(); qB.style.opacity = !bebas && qM.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').length > 3 ? .35 : 1; qP.textContent = v ? 'Akan dicari: ' + v : bebas ? 'Ketik nomor lengkap' : 'Ketik 3 digit terakhir nomor tag'; };
    qM.addEventListener('input', () => { if (!bebas && /^\s*HM/i.test(qM.value)) { bebas = true; w.querySelector('#qPre').hidden = true; qB.hidden = true; } if (!bebas) qM.value = qM.value.replace(/\D/g, '').slice(0, 7); prev(); });
    qM.addEventListener('keydown', e => { if (e.key === 'Enter') w.querySelector('#qOk').click(); });
    w.querySelector('#qFree').addEventListener('click', e => { e.preventDefault(); bebas = !bebas; w.querySelector('#qPre').hidden = bebas; qB.hidden = bebas; qM.setAttribute('inputmode', bebas ? 'text' : 'numeric'); qM.placeholder = bebas ? 'mis. HM-T-000123' : '3 digit'; qM.style.borderRadius = bebas ? '8px 0 0 8px' : '0'; e.target.textContent = bebas ? 'cukup 3 digit' : 'ketik bebas'; qM.value = ''; prev(); qM.focus(); });
    qB.addEventListener('click', () => { const pk = w.querySelector('#qBlkPick'), cur = +tagBlok(); pk.hidden = !pk.hidden; if (pk.hidden) return;
      const opt = [...new Set([cur - 1, cur, cur + 1, cur + 2].filter(x => x >= 0 && x <= 999))];
      w.querySelector('#qBlkOpt').innerHTML = opt.map(x => `<button type="button" class="btn ghost sm" data-blk="${String(x).padStart(3, '0')}" style="color:#fff;border-color:#555;font-family:ui-monospace,monospace">${String(x).padStart(3, '0')}</button>`).join('') + '<span class="small" style="color:#888;align-self:center">atau ketik 4–6 angka sekali</span>';
      pk.querySelectorAll('[data-blk]').forEach(b => b.addEventListener('click', () => { setTagBlok(b.dataset.blk); pk.hidden = true; prev(); qM.focus(); })); });
    prev();
    const fail = t => { msg.innerHTML = t; msg.style.color = '#FFB4A9'; retry.hidden = false; };
    w.querySelector('#qCancel').addEventListener('click', () => done(null));
    w.querySelector('#qOk').addEventListener('click', () => { const v = manVal(); if (!v) { qP.textContent = 'Ketik nomornya dulu'; qP.style.color = '#FFB4A9'; return; } manual = true; done(v); });
    const tick = () => {
      if (stop || !stream) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const vw = video.videoWidth, vh = video.videoHeight, sz = Math.min(vw, vh) * 0.7;
        canvas.width = 480; canvas.height = 480;
        ctx.drawImage(video, (vw - sz) / 2, (vh - sz) / 2, sz, sz, 0, 0, 480, 480);
        const img = ctx.getImageData(0, 0, 480, 480);
        const code = window.jsQR && window.jsQR(img.data, 480, 480, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) { if (navigator.vibrate) navigator.vibrate(80); const t = code.data.trim(); return done(/^HM[KST][12]/.test(t) ? t : normTag(t)); }
      }
      requestAnimationFrame(tick);
    };
    const start = async () => {
      retry.hidden = true; msg.style.color = ''; msg.textContent = 'Membuka kamera…'; stopCam();
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return fail('Browser ini tidak mengizinkan kamera. Buka aplikasi lewat Chrome (Android) atau Safari (iPhone), atau ketik nomor di bawah.');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      } catch (e) {
        const n = e && e.name;
        return fail(n === 'NotAllowedError' || n === 'SecurityError' ? '<b>Izin kamera ditolak oleh HP.</b> Buka <b>Setelan HP → Aplikasi → Chrome</b> (bukan Reklamasi HM) <b>→ Izin → Kamera → Izinkan saat aplikasi digunakan</b>. Pastikan juga sakelar <b>Akses kamera</b> di panel atas HP menyala. Cek juga <b>Chrome → ⋮ → Setelan → Setelan situs → Kamera</b> harus menyala. Lalu ketuk "Coba buka kamera lagi", atau pakai tombol <b>foto QR</b> di bawah. (iPhone: Pengaturan → Safari → Kamera → Izinkan.)'
          : n === 'NotReadableError' || n === 'AbortError' ? 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera/WhatsApp video, lalu coba lagi.'
          : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Kamera tidak ditemukan di perangkat ini.' : 'Kamera tidak bisa dibuka (' + esc(n || 'error') + ').');
      }
      if (stop) return stopCam();
      video.srcObject = stream; try { await video.play(); } catch (e) {}
      msg.textContent = 'Kamera aktif. Dekatkan QR ke dalam kotak.';
      watch = setTimeout(() => { if (!stop && !(video.videoWidth > 0)) fail('Gambar kamera belum muncul. Ketuk "Coba buka kamera lagi". Bila tetap hitam, tutup lalu buka ulang aplikasi.'); }, 5000);
      tick();
    };
    retry.addEventListener('click', start);
    // cadangan: foto QR lewat aplikasi kamera HP (tidak butuh izin kamera untuk situs)
    w.querySelector('#qPhoto').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      msg.style.color = ''; msg.textContent = 'Membaca QR dari foto…';
      try {
        const bm = await createImageBitmap(f); let found = null;
        for (const max of [1400, 900, 2000]) {
          const k = Math.min(1, max / Math.max(bm.width, bm.height)); const cw = Math.round(bm.width * k), ch = Math.round(bm.height * k);
          canvas.width = cw; canvas.height = ch; ctx.drawImage(bm, 0, 0, cw, ch);
          const code = window.jsQR && window.jsQR(ctx.getImageData(0, 0, cw, ch).data, cw, ch, { inversionAttempts: 'attemptBoth' });
          if (code && code.data) { found = code.data.trim(); break; }
        }
        if (!found) { msg.style.color = '#FFB4A9'; msg.textContent = 'QR tidak terbaca di foto. Ambil foto lebih dekat, tegak lurus, dan tidak silau.'; return; }
        if (navigator.vibrate) navigator.vibrate(80); done(/^HM[KST][12]/.test(found) ? found : normTag(found));
      } catch (x) { msg.style.color = '#FFB4A9'; msg.textContent = 'Foto tidak bisa dibaca.'; }
    });
    start();
  });
}
// blok 3 digit depan nomor tag (HM-T-<blok><3 digit>), diingat per HP
export const tagBlok = () => { try { return localStorage.getItem('hm-tag-blok') || '000'; } catch (e) { return '000'; } };
export const setTagBlok = b => { try { localStorage.setItem('hm-tag-blok', b); } catch (e) {} };
// hasil scan terakhir: diketik manual atau dari kamera (dipakai untuk konfirmasi & penanda catatan)
export const scanInfo = { manual: false, alasan: null };
export const takeManual = (id) => { const r = scanInfo.manual && (!id || id === scanInfo.id) && Date.now() - (scanInfo.at || 0) < 10 * 60000 ? { manual: true, ket_manual: scanInfo.alasan || null } : {}; scanInfo.manual = false; scanInfo.alasan = null; return r; };
// konfirmasi nomor yang diketik manual. info: { tag, jarak (m) | null, blokLain (nama) | null, dekat: [id], tahu: bool }
export function konfirmTagManual(id, info = {}) {
  const { tag, jarak, blokLain, dekat = [], tahu = true } = info;
  const curiga = !!blokLain || (jarak != null && jarak > 30);
  return new Promise(res => sheet(`<form class="stack" id="kt"><span class="small muted">Nomor diketik manual</span><div class="tagid" style="font-size:22px">${esc(id)}</div>
    ${!tahu ? '<div class="alert">Daftar tag blok belum ada di HP ini. Pastikan nomornya sesuai label di ajir.</div>'
      : !tag ? '<div class="alert ok">Belum pernah dipakai. Akan dicatat sebagai tag baru.</div>'
      : curiga ? `<div class="alert bad"><b>Kemungkinan salah ketik.</b> Tag ini terpasang ${blokLain ? 'di blok <b>' + esc(blokLain) + '</b>' : ''}${jarak != null ? `${blokLain ? ', ' : ''}<b>${Math.round(jarak)} m</b> dari posisi Anda` : ''}.</div>${dekat.length ? `<p class="small" style="margin:0">Tag terdekat dari posisi Anda: ${dekat.map(x => `<b>${esc(x)}</b>`).join(' · ')}</p>` : ''}`
      : `<div class="alert">Sudah terpasang${jarak != null ? ` · ± ${Math.round(jarak)} m dari posisi Anda` : ''}.</div>`}
    ${curiga ? '<label class="f" for="ktA">Alasan tetap memakai nomor ini <small>wajib</small><input id="ktA" placeholder="mis. label tag rusak, sudah dicek fisik"></label>' : ''}
    <p class="err" id="ktE" hidden></p>
    <div class="grid2"><button type="button" class="btn ${curiga ? '' : 'ghost'}" id="ktU">Ketik ulang</button><button class="btn ${curiga ? 'ghost' : ''}" type="submit">${curiga ? 'Tetap pakai' : tag ? 'Ya, tag ini' : 'Lanjut'}</button></div></form>`, (box, close) => {
    box.querySelector('#ktU').addEventListener('click', () => { close(); res(null); });
    box.querySelector('#kt').addEventListener('submit', e => { e.preventDefault(); const a = curiga ? box.querySelector('#ktA').value.trim() : '';
      if (curiga && !a) { const er = box.querySelector('#ktE'); er.textContent = 'Isi alasannya, atau ketik ulang nomornya.'; er.hidden = false; return; }
      scanInfo.alasan = a || null; close(); res(true); });
  }));
}
// pemeriksaan dengan data aplikasi (akun login): tag ada di mana, seberapa jauh dari posisi sekarang
export async function cekTagManual(id, blokId = null) {
  if (!scanInfo.manual) return true;
  const t = S.tag.find(x => x.id === id), pos = GPS.pos;
  const jarak = t && t.lat && pos ? dist({ lat: t.lat, lon: t.lon }, pos) : null;
  const blokLain = t && blokId && t.blok_id !== blokId ? (S.blokMap[t.blok_id]?.nama || t.blok_id) : null;
  const dekat = pos ? S.tag.filter(x => x.lat && (!blokId || x.blok_id === blokId) && x.id !== id).map(x => [x.id, dist({ lat: x.lat, lon: x.lon }, pos)]).filter(x => x[1] <= 15).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]) : [];
  const r = await konfirmTagManual(id, { tag: t, jarak, blokLain, dekat });
  if (!r) { scanInfo.manual = false; return false; } return true;
}
export function normTag(v) { const m = /(\d{1,6})\s*$/.exec(v); if (/^HM-T-\d{6}$/.test(v)) return v; if (m && /HM|T|^\d+$/.test(v)) return 'HM-T-' + m[1].padStart(6, '0'); return v; }

// ---------- foto ----------
// opts.gallery: tawarkan pilihan Kamera atau Galeri (untuk foto bukti dokumen); tanpa itu langsung kamera (foto lapangan)
export function pickPhoto(opts = {}) {
  return new Promise(res => {
    const open = cam => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.capture = 'environment';
      i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return res(null); res(await compress(f)); }; i.click(); };
    if (!opts.gallery) return open(true);
    sheet(`<div class="stack"><h2>${esc(opts.title || 'Ambil foto bukti')}</h2><div class="grid2"><button class="btn" id="ppCam">Kamera</button><button class="btn ghost" id="ppGal">Galeri / file</button></div><button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
      box.querySelector('#ppCam').addEventListener('click', () => { close(); open(true); });
      box.querySelector('#ppGal').addEventListener('click', () => { close(); open(false); });
      box.querySelector('[data-close]').addEventListener('click', () => res(null));
    });
  });
}
// posisi HP saat ini (akurasi tinggi), null bila tidak bisa
export function posisiHP(timeout = 20000) {
  return new Promise(res => { if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout, maximumAge: 30000 }); });
}
// foto bukti berlokasi: Kamera (lokasi = GPS HP saat memotret) atau Galeri (lokasi dari EXIF; Android sering menghapusnya,
// maka bila kosong dipakai GPS HP saat foto dipilih). Lokasi & waktu dicetak di foto sebagai cap.
export function pickPhotoGeo(opts = {}) {
  return new Promise(res => {
    const run = cam => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/jpeg,image/*'; if (cam) i.capture = 'environment';
      const posP = cam ? posisiHP() : null; // mulai cari GPS bersamaan dengan membuka kamera
      i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return res(null); toast('Membaca lokasi…', 1500);
        let exif = { lat: null, lon: null, time: null };
        if (!cam) { const { readExif } = await import('./exif.js'); exif = await readExif(f); }
        if (cam || exif.lat == null) { const g = await (posP || posisiHP()); if (g) exif = { ...exif, lat: g.lat, lon: g.lon, acc: g.acc, time: cam ? new Date().toISOString() : exif.time, src: 'hp' }; }
        else exif.src = 'foto';
        const blob = await compress(f, 1600, 0.72, exif.lat != null ? [opts.label || '', `${exif.lat.toFixed(6)}, ${exif.lon.toFixed(6)}${exif.acc ? ` ±${Math.round(exif.acc)} m` : ''}`, new Date(exif.time || Date.now()).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB · ' + (exif.src === 'foto' ? 'lokasi foto' : 'GPS HP')].filter(Boolean) : null);
        res({ blob, exif, cam }); };
      i.click(); };
    sheet(`<div class="stack"><h2>${esc(opts.title || 'Foto kegiatan')}</h2><p class="small" style="margin:0">Paling pasti: <b>Kamera</b> saat berada di dalam blok. Lokasi diambil dari GPS HP dan dicetak di foto.</p>
      <div class="grid2"><button class="btn" id="pgCam">Kamera</button><button class="btn ghost" id="pgGal">Galeri</button></div><p class="note" style="margin:0">Galeri: bila lokasi di foto tidak terbaca (sering terjadi di Android), dipakai lokasi HP saat ini, jadi pilih foto selagi masih di dalam blok.</p><button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
      box.querySelector('#pgCam').addEventListener('click', () => { close(); run(true); });
      box.querySelector('#pgGal').addEventListener('click', () => { close(); run(false); });
      box.querySelector('[data-close]').addEventListener('click', () => res(null));
    });
  });
}
export async function compress(file, max = 1600, q = 0.72, cap = null) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    if (cap && cap.length) { const fs = Math.max(14, Math.round(c.width / 42)), lh = fs * 1.3, h = lh * cap.length + fs * 0.8;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, c.height - h, c.width, h); g.fillStyle = '#fff'; g.font = `600 ${fs}px system-ui,sans-serif`; g.textBaseline = 'top';
      cap.forEach((t, k) => g.fillText(t, fs * 0.6, c.height - h + fs * 0.4 + k * lh)); }
    return await new Promise(r => c.toBlob(r, 'image/jpeg', q));
  } finally { URL.revokeObjectURL(url); }
}
export function pickFile(accept = 'image/*,application/pdf') {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files && i.files[0] || null); i.click(); });
}

// ---------- peta ----------
export const SAT = () => L_tiles();
function L_tiles() {
  const sat = window.L.tileLayer(SAT_URL, { maxNativeZoom: 18, maxZoom: 22, crossOrigin: true, attribution: 'Citra © Esri, Maxar' });
  const osm = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 22, attribution: '© OpenStreetMap' });
  return { sat, osm };
}
export function newMap(el, opts = {}) {
  const map = window.L.map(el, { zoomControl: true, attributionControl: true, preferCanvas: false, ...opts });
  const t = L_tiles(); t.sat.addTo(map); fullscreenControl(map);
  const base = { 'Citra satelit': t.sat, 'Peta jalan': t.osm };
  map._lc = window.L.control.layers(base, null, { position: 'topright' }).addTo(map);
  // urutan tampilan: citra online < ortho utama < ortho mingguan (terbaru paling atas); centang untuk menyembunyikan
  let hide = {}; try { hide = JSON.parse(localStorage.getItem('hm-ortho-hide') || '{}'); } catch (e) {}
  SLOTS.forEach(([k, lbl], i) => {
    const o = ORTHO[k]; if (!o) return;
    const [w, so, e, n] = o.bounds;
    const lay = window.L.tileLayer(orthoUrl(k), { maxNativeZoom: o.maxzoom, minNativeZoom: o.minzoom, maxZoom: 22, bounds: [[so, w], [n, e]], zIndex: 10 + i, attribution: `${lbl} ${o.tanggal || ''}` });
    if (!hide[k]) lay.addTo(map);
    map._lc.addOverlay(lay, `${lbl} ${o.tanggal || ''}`);
    lay.on('add', () => { hide[k] = false; try { localStorage.setItem('hm-ortho-hide', JSON.stringify(hide)); } catch (x) {} });
    lay.on('remove', () => { hide[k] = true; try { localStorage.setItem('hm-ortho-hide', JSON.stringify(hide)); } catch (x) {} });
  });
  return map;
}
// ---------- arah hadap HP (kompas) untuk penanda posisi ----------
export const HEAD = { deg: null, subs: new Set(), on: false,
  start() { if (this.on) return; this.on = true;
    const set = d => { if (d == null || isNaN(d)) return; const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0; this.deg = (d + a + 360) % 360; this.subs.forEach(f => { try { f(this.deg); } catch (e) {} }); };
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', e => { if (e.alpha != null) set(360 - e.alpha); });
    else window.addEventListener('deviceorientation', e => { if (e.webkitCompassHeading != null) set(e.webkitCompassHeading); else if (e.absolute && e.alpha != null) set(360 - e.alpha); });
  },
  // iPhone: izin kompas harus diminta dari ketukan pengguna
  async ask() { try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch (e) {} this.start(); },
  sub(f) { this.subs.add(f); this.start(); return () => this.subs.delete(f); } };
const meIcon = () => window.L.divIcon({ className: 'gps-me', iconSize: [44, 44], iconAnchor: [22, 22], html: '<svg viewBox="0 0 44 44" width="44" height="44"><g class="gps-cone"><path d="M22 22 L8 -6 A30 30 0 0 1 36 -6 Z" fill="#2a7de1" fill-opacity=".28"/><path d="M22 3 L29 15 L22 12 L15 15 Z" fill="#fff" stroke="#2a7de1" stroke-width="1.2" stroke-linejoin="round"/></g><circle cx="22" cy="22" r="7.5" fill="#2a7de1" stroke="#fff" stroke-width="2.5"/></svg>' });
export function locateControl(map) {
  let mk = null, circ = null, gpsHead = null;
  const rot = () => { const el = mk && mk.getElement(); if (!el) return; const c = el.querySelector('.gps-cone'), d = HEAD.deg != null ? HEAD.deg : gpsHead; c.style.display = d == null ? 'none' : ''; if (d != null) c.setAttribute('transform', `rotate(${d.toFixed(0)} 22 22)`); };
  const unsub = GPS.sub(p => {
    if (!p) return; const ll = [p.lat, p.lon]; gpsHead = p.spd > 0.7 && p.head != null && !isNaN(p.head) ? p.head : gpsHead;
    if (!mk) { circ = window.L.circle(ll, { radius: p.acc, color: '#2a7de1', weight: 1, fillOpacity: .1, interactive: false }).addTo(map); mk = window.L.marker(ll, { icon: meIcon(), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(map); }
    else { mk.setLatLng(ll); circ.setLatLng(ll).setRadius(p.acc); }
    rot();
  });
  const unh = HEAD.sub(rot);
  const Btn = window.L.Control.extend({ onAdd() { const b = window.L.DomUtil.create('button', 'map-btn'); b.type = 'button'; b.title = 'Posisi saya'; b.innerHTML = '◎'; b.onclick = e => { e.stopPropagation(); HEAD.ask(); if (GPS.pos) map.setView([GPS.pos.lat, GPS.pos.lon], Math.max(map.getZoom(), 18)); else toast('Menunggu GPS…'); }; return b; } });
  new Btn({ position: 'topleft' }).addTo(map);
  map.on('unload', () => { unsub(); unh(); });
  return unsub;
}
// ---------- layar penuh untuk peta (tanpa Fullscreen API supaya juga jalan di iPhone) ----------
export function fullscreenControl(map) {
  const box = map.getContainer(); let on = false, ph = null;
  const set = v => { on = v; if (v) { ph = document.createComment('map'); box.parentNode.insertBefore(ph, box); document.body.appendChild(box); } else if (ph) { ph.parentNode.insertBefore(box, ph); ph.remove(); ph = null; }
    box.classList.toggle('map-fs', v); document.body.classList.toggle('has-map-fs', v); btn && (btn.innerHTML = v ? '✕' : '⛶', btn.title = v ? 'Keluar layar penuh' : 'Layar penuh'); setTimeout(() => map.invalidateSize(), 60); };
  let btn = null;
  const Btn = window.L.Control.extend({ onAdd() { btn = window.L.DomUtil.create('button', 'map-btn'); btn.type = 'button'; btn.title = 'Layar penuh'; btn.innerHTML = '⛶'; window.L.DomEvent.disableClickPropagation(btn); btn.onclick = e => { e.stopPropagation(); set(!on); }; return btn; } });
  new Btn({ position: 'topleft' }).addTo(map);
  const esc = e => { if (e.key === 'Escape' && on) set(false); }; document.addEventListener('keydown', esc);
  const away = () => { if (on) set(false); }; window.addEventListener('hashchange', away);
  map.on('unload', () => { document.removeEventListener('keydown', esc); window.removeEventListener('hashchange', away); if (on) { box.remove(); document.body.classList.remove('has-map-fs'); } });
}

// ---------- unduh gambar PNG dari kartu / grafik / tabel (tombol .pngbtn[data-png] di dalam .pngbox) ----------
let h2c = null;
const loadH2C = () => h2c || (h2c = new Promise((ok, no) => { if (window.html2canvas) return ok(window.html2canvas); const s = document.createElement('script'); s.src = 'lib/html2canvas.min.js'; s.onload = () => ok(window.html2canvas); s.onerror = () => { h2c = null; no(new Error('Pustaka gambar gagal dimuat (butuh sinyal sekali).')); }; document.head.appendChild(s); }));
export async function savePng(el, name) {
  const fn = await loadH2C();
  const bg = getComputedStyle(el).backgroundColor; const solid = bg && !/rgba\(.*,\s*0\)|transparent/.test(bg) ? bg : getComputedStyle(document.body).backgroundColor || '#fff';
  const c = await fn(el, { backgroundColor: solid, scale: Math.min(3, Math.max(2, window.devicePixelRatio || 2)), useCORS: true, logging: false,
    onclone: (doc, cl) => { // SVG dirender sebagai gambar terpisah: CSS var & kelas tidak ikut, jadi salin gaya terhitung ke atribut
      const o = el.querySelectorAll('svg, svg *'), k = (cl || doc).querySelectorAll('svg, svg *');
      o.forEach((n, i) => { const c = k[i]; if (!c) return; const cs = getComputedStyle(n);
        ['fill', 'stroke', 'stroke-width', 'opacity', 'font-size', 'font-weight', 'font-family', 'paint-order', 'stroke-linejoin'].forEach(pr => { const v = cs.getPropertyValue(pr); if (v && v !== 'none' || pr === 'fill' || pr === 'stroke') c.setAttribute(pr, v || 'none'); });
        if (n.tagName.toLowerCase() === 'svg') { const r = n.getBoundingClientRect(); c.setAttribute('width', r.width); c.setAttribute('height', r.height); } }); }, ignoreElements: e => e.classList && (e.classList.contains('pngbtn') || e.classList.contains('seg')) });
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}-${new Date().toISOString().slice(0, 10)}.png`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
document.addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('button[data-png]'); if (!b) return;
  e.preventDefault(); const box = b.closest('.pngbox'); if (!box) return;
  const t = b.innerHTML; b.disabled = true; b.textContent = '…';
  try { await savePng(box, b.dataset.png); toast('Gambar PNG diunduh.'); } catch (x) { toast(x.message || 'Gagal membuat gambar.'); } finally { b.disabled = false; b.innerHTML = t; }
});
