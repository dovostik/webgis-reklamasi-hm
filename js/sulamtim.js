// Tim sulam vendor (ExDAS/BUMDES).
// Petugas vendor (login) membuka tim sulam di satu blok dan menampilkan QR. Tenaga harian scan QR itu dari layar login
// ("Ikut tim"), tanpa akun, lalu men-scan tag GL di ajir untuk mencatat sulam. Semua aturan dicek di server (fungsi sulam_*).
import { SB } from './sb.js';
import { S, ins, upd, flush, loadAll, $, toast, sheet, confirmSheet, GPS, dist, waitGPS, scanQR, newMap, locateControl, uid } from './core.js';
import * as G from './logic.js';
import { encodeParts, collector, encodeQR, parseQR } from './timqr.js';
const { esc, fmt } = G;

const online = () => navigator.onLine !== false;
const QR_PREFIX = 'HMU1';
export const isSulamQR = v => typeof v === 'string' && (v.startsWith(QR_PREFIX + '|') || v.startsWith('HMU2'));

// ---------- sisi petugas vendor (login) ----------
// ---------- progres sulam & penanda "aman" (tampil untuk semua akun yang bisa melihat blok) ----------
export function sulamAman(bid, pid) {
  const tim = (S.sulam_tim || []).filter(t => t.blok_id === bid && (!pid || t.periode_id === pid));
  if (!tim.length) return null;
  const ids = new Set(tim.map(t => t.id)), ag = (S.sulam_anggota || []).filter(a => ids.has(a.tim_id));
  if (!ag.length) return { k: 'wait', t: 'Tim sulam sudah dibuat, belum ada anggota yang bergabung.' };
  const pend = ag.reduce((n, a) => n + Math.max(0, (a.total_dicatat || 0) - (a.diterima || 0)), 0);
  const blm = ag.filter(a => !a.selesai_at), unk = ag.filter(a => a.total_dicatat == null);
  if (pend) return { k: 'warn', t: `${pend} catatan masih di HP anggota dan belum masuk server.` };
  if (unk.length) return { k: 'wait', t: `Menunggu laporan jumlah catatan dari HP: ${unk.map(a => a.nama).join(', ')}. Minta mereka membuka aplikasi dengan sinyal.` };
  if (blm.length) return { k: 'wait', t: `Menunggu ${blm.length} anggota menyatakan selesai: ${blm.map(a => a.nama).join(', ')}.` };
  return { k: 'ok', t: 'AMAN: data semua anggota tim sulam sudah masuk server.' };
}
export function sulamProgres(bid) {
  const tg = (S.tag || []).filter(t => t.blok_id === bid), mati = tg.filter(t => t.status === 'mati').length, sul = tg.filter(t => t.status === 'disulam').length;
  return { total: mati + sul, sisa: mati, selesai: sul, pct: mati + sul ? Math.round(sul / (mati + sul) * 100) : 0 };
}
export function sulamProgresCard(b, p) {
  const pr = sulamProgres(b.id); if (!pr.total) return '';
  const am = sulamAman(b.id, p?.id), col = { ok: 'var(--ok)', warn: 'var(--bad)', wait: 'var(--warn)' };
  return `<div class="card stack"><div class="row between"><h2>Progres sulam</h2>${pr.sisa === 0 ? '<span class="pill s-ok">Semua tag selesai</span>' : `<span class="pill s-warn">Sisa ${fmt(pr.sisa)} tag</span>`}</div>
    <div style="height:10px;background:rgba(127,127,127,.2);border-radius:6px;overflow:hidden"><div style="width:${pr.pct}%;height:100%;background:var(--ok)"></div></div>
    <p class="small" style="margin:0"><b>${fmt(pr.selesai)}</b> dari <b>${fmt(pr.total)}</b> tag sudah disulam (${pr.pct}%). <b>Sisa ${fmt(pr.sisa)} tag lagi.</b></p>
    ${am ? `<div class="alert ${am.k === 'ok' ? 'ok' : 'warn'}" style="border-left:4px solid ${col[am.k]}">${am.k === 'ok' ? '✅ ' : am.k === 'warn' ? '⚠️ ' : '⏳ '}${esc(am.t)}</div>` : ''}</div>`;
}

export const timAktif = (b, p) => (S.sulam_tim || []).find(t => t.blok_id === b.id && t.periode_id === p.id && !t.selesai_at) || null;

export function sulamPanel(b, p) {
  const t = timAktif(b, p);
  const ag = t ? (S.sulam_anggota || []).filter(a => a.tim_id === t.id) : [];
  const n = a => S.tag_event.filter(e => e.anggota_id === a.id && e.tipe === 'sulam').length;
  return `<div class="card stack" id="suBox"><h2>Tim sulam (tenaga harian)</h2>${t ? `
    ${t._pending ? '<div class="alert warn">Tim dibuat tanpa sinyal. Harian <b>sudah bisa</b> scan QR dan mencatat sulam. Data mereka baru diterima server setelah HP Anda mendapat sinyal.</div>' : ''}
    <p class="small" style="margin:0">Tim aktif sejak ${G.tgl(t.mulai_at)} ${G.jam(t.mulai_at)}. Harian membuka aplikasi, menekan <b>Ikut tim</b> di layar login, lalu scan QR dari HP Anda. Setelah itu mereka scan tag di ajir untuk mencatat sulam.</p>
    ${ag.length ? `<ul class="small" style="margin:0;padding-left:18px">${ag.map(a => `<li>${esc(a.nama)} · ${n(a)} tag${a.selesai_at ? ' · selesai' : ''}${a.selesai_at && !n(a) ? ' · <b>0 tag, cek HP-nya</b>' : ''}${(a.total_dicatat || 0) > (a.diterima || 0) ? ` · <b>${a.total_dicatat - a.diterima} masih di HP</b>` : ''}</li>`).join('')}</ul>` : '<p class="note" style="margin:0">Belum ada yang bergabung.</p>'}
    <div class="grid2"><button class="btn" id="suQR">Tampilkan QR</button><button class="btn ghost" id="suRef">Muat ulang</button></div>
    <button class="btn ghost block" id="suTerima">Terima data anggota (scan QR)</button>
    <p class="note" style="margin:0">Kalau HP harian tidak ada sinyal, mereka menyerahkan datanya lewat QR. Scan di sini; tidak perlu sinyal di HP Anda, data terkirim otomatis nanti.${tqGet().length ? ` <b>${tqGet().length} data anggota menunggu terkirim dari HP ini.</b>` : ''}</p>
    <button class="btn ghost block" id="suStop">Tutup tim sulam</button>` : `
    <p class="small" style="margin:0">Buat tim supaya tenaga harian bisa ikut mencatat sulam di HP masing-masing tanpa akun, cukup dengan scan QR dari HP Anda. Aturannya sama dengan sulam di HP Anda: tag harus sudah dibuka GL, posisi dalam 15 m, jenis sesuai titik, stok bibit ada.</p>
    <button class="btn block" id="suStart">Mulai tim sulam</button>`}</div>`;
}

async function tampilQR(t, b) {
  // QR berisi semua yang dibutuhkan harian untuk bergabung TANPA sinyal (seperti QR sesi GL)
  const jenis = (S.jenis || []).filter(j => j.aktif !== false).map(j => [j.kode, j.nama]);
  const per = (S.periode || []).find(x => x.id === t.periode_id), mode = per && per.status === 'pelaksanaan' && per.tipe !== 'cek1' ? 'pasang' : 'tutup';
  const txt = await encodeQR('HMU2', { t: t.id, k: t.kode, b: G.blokName(b), g: S.me?.nama || '', j: jenis, m: mode });
  sheet(`<div class="stack" style="text-align:center"><h2>QR tim sulam</h2><p class="small" style="margin:0">${esc(G.blokName(b))}. Minta harian scan QR ini dari layar login, tombol <b>Ikut tim</b>. Tidak perlu sinyal untuk bergabung.</p>
    <div id="suQrImg" style="display:flex;justify-content:center;background:#fff;padding:10px;border-radius:10px"></div><button class="btn ghost block" data-close>Tutup</button></div>`, box => {
    const el = box.querySelector('#suQrImg');
    try { new window.QRCode(el, { text: txt, width: 300, height: 300, correctLevel: window.QRCode.CorrectLevel.L }); } catch (e) { el.textContent = 'QR gagal dibuat.'; }
  });
}

// petugas: terima data anggota yang diserahkan lewat QR (HMT1). Boleh tanpa sinyal: disimpan di HP petugas, terkirim otomatis nanti
const TQ = 'hm-sulam-terima';
const belumAda = e => /Tim sulam tidak ditemukan/i.test(e.body?.message || e.message || '');
const tqGet = () => { try { return JSON.parse(localStorage.getItem(TQ) || '[]'); } catch (e) { return []; } };
const tqSet = a => { try { localStorage.setItem(TQ, JSON.stringify(a)); } catch (e) {} };
const kirimTerima = async d => {
  const a = { p_tim: d.t, p_anggota: d.a, p_nama: d.nm, p_selesai: !!d.sel, p_items: d.it || [] };
  if (d.tot == null) return SB.rpc('sulam_terima', a);
  try { return await SB.rpc('sulam_terima', { ...a, p_total: d.tot }); }
  catch (e) { if (e.body?.code === 'PGRST202' || e.status === 404) return SB.rpc('sulam_terima', a); throw e; }
};
export async function flushTerima() {
  const q = tqGet(); if (!q.length || !online()) return 0;
  try { await flush(); } catch (e) {} // tim yang dibuat tanpa sinyal harus sampai server dulu
  const sisa = []; let n = 0;
  for (const d of q) { try { await kirimTerima(d); n++; } catch (e) { if (e.body?.code === 'P0001' && !belumAda(e)) toast(`Data ${d.nm} ditolak server: ${e.body?.message || e.message}`, 7000); else sisa.push(d); /* gangguan jaringan/login: simpan, coba lagi */ } }
  tqSet(sisa); if (n) toast(`${n} data anggota yang tertunda sudah terkirim.`, 3500); return n;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { flushTerima(); });
  setInterval(() => { if (tqGet().length) flushTerima(); }, 60000);
}
async function terimaAnggota(t, go) {
  const col = collector(); let res = null;
  for (;;) {
    const x = await scanQR(res ? `QR berikutnya (${res.got}/${res.n} diterima${res.missing?.length ? ', kurang ' + res.missing.join(', ') : ''})` : 'Scan QR data di HP anggota'); if (!x) return;
    if (!x.startsWith('HMT1')) { toast('Bukan QR data anggota.'); continue; }
    const r = col.add(x); if (r.err) { toast(r.err, 3500); continue; }
    res = r; if (r.done) break; toast(`QR ${r.got}/${r.n} diterima. Scan QR berikutnya.`, 1500);
  }
  let d; try { d = await col.data(); } catch (e) { return toast('Data QR rusak. Ulangi dari awal.'); }
  if (d.t !== t.id) return toast('Data ini untuk tim sulam lain.', 4000);
  const simpan = () => { const q = tqGet().filter(x => !(x.a === d.a && JSON.stringify(x.it) === JSON.stringify(d.it))); q.push(d); tqSet(q); toast(`Data ${d.nm} (${(d.it || []).length} catatan) tersimpan di HP ini dan terkirim otomatis saat ada sinyal.`, 6000); go(); };
  if (!online()) return simpan();
  try {
    await flush();
    const r = await kirimTerima(d);
    const h = r.hasil || [], ok = h.filter(x => x.ok !== false).length, bad = h.filter(x => x.ok === false);
    const tagOf = c => (d.it || []).find(i => i.cid === c)?.tag || '';
    sheet(`<div class="stack"><h2>Data ${esc(r.nama)} diterima</h2><p style="margin:0"><b>${ok}</b> catatan masuk${bad.length ? `, <b>${bad.length}</b> ditolak` : ''}.</p>
      ${bad.length ? `<ul class="small" style="margin:0;padding-left:18px">${bad.slice(0, 20).map(x => `<li>${esc(tagOf(x.cid))} ${esc(x.pesan || '')}</li>`).join('')}</ul>` : ''}
      <button class="btn block" data-close>Tutup</button></div>`);
    try { await loadAll(); } catch (e) {} go();
  } catch (e) { if (e.net || belumAda(e)) return simpan(); toast(errMsg(e), 6000); }
}

export function bindSulam(root, b, p, refresh) {
  flushTerima();
  const q = s => root.querySelector(s);
  const go = typeof refresh === 'function' ? refresh : () => {};
  const st = q('#suStart');
  if (st) st.addEventListener('click', async () => {
    st.disabled = true;
    try {
      const row = { id: uid(), blok_id: b.id, periode_id: p.id, vendor: G.vendorOf(b), oleh: S.me.id, kode: uid().replace(/-/g, '').slice(0, 12), mulai_at: new Date().toISOString() };
      await ins('sulam_tim', row); // tanpa sinyal: antre di HP, QR tetap bisa langsung ditampilkan
      if (online()) toast('Tim sulam dibuat.'); await tampilQR(row, b); go();
    } catch (e) { st.disabled = false; toast(e.net ? 'Butuh sinyal.' : (e.body?.message || e.message), 5000); }
  });
  const tm = q('#suTerima'); if (tm) tm.addEventListener('click', () => { const t = timAktif(b, p); if (t) terimaAnggota(t, go); });
  const qr = q('#suQR'); if (qr) qr.addEventListener('click', () => { const t = timAktif(b, p); if (t) tampilQR(t, b); });
  const rf = q('#suRef'); if (rf) rf.addEventListener('click', async () => { try { await loadAll(); go(); } catch (e) { toast('Belum bisa memuat. Cek sinyal.'); } });
  const sp = q('#suStop'); if (sp) sp.addEventListener('click', async () => {
    const t = timAktif(b, p); if (!t) return;
    if (!(await confirmSheet('Tutup tim sulam? HP harian tidak bisa mencatat lagi. Catatan yang sudah masuk tetap tersimpan.', 'Tutup tim'))) return;
    try { await flush(); await upd('sulam_tim', { id: t.id }, { selesai_at: new Date().toISOString() }, { offline: false }); toast('Tim sulam ditutup.'); go(); }
    catch (e) { toast(e.net ? 'Butuh sinyal.' : (e.body?.message || e.message), 5000); }
  });
}

// ---------- sisi tenaga harian (tanpa login, boleh tanpa sinyal) ----------
// Seperti tim inspeksi GL: bergabung lewat QR tanpa sinyal, SEMUA catatan disimpan permanen di HP (riwayat tidak dihapus),
// terkirim otomatis bila ada sinyal, atau diserahkan ke petugas lewat QR bila tidak ada sinyal.
const KEY = 'hm-sulam';
let st = null; try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
if (st && !st.tim) st = null;
if (st && !st.log) { // data format lama (v154): antrean lama jadi riwayat
  st.log = (st.q || []).map(i => ({ ...i, s: 'antre' })); delete st.q; delete st.gagal;
  st.jenis = st.jenis || (st.paket?.jenis || []).map(j => [j.kode, j.nama]); st.blok = st.blok || st.paket?.blok?.nama; st.ketua = st.ketua || st.paket?.tim?.ketua;
}
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
export const adaSulam = () => !!st;
try { navigator.storage?.persist?.(); } catch (e) {} // minta browser tidak menghapus data catatan otomatis
if (typeof window !== 'undefined') {
  const retry = () => { if (st && online() && antre().length) sync(true); };
  window.addEventListener('online', retry); setInterval(retry, 45000);
}
let app = null, unsubGps = null, map = null, layer = null, syncP = null;
const errMsg = e => e.net ? 'Belum ada sinyal.' : (e.body?.message || e.message || 'Gagal');
const itemOf = x => ({ cid: x.cid, kind: x.kind || 'sulam', tag: x.tag, jenis: x.jenis, jm: x.jm, kondisi: x.kondisi, low: x.low, lon: x.lon, lat: x.lat, acc: x.acc, client_at: x.client_at });
const antre = () => (st?.log || []).filter(x => x.s === 'antre');
const jenisList = () => (st?.paket?.jenis?.length ? st.paket.jenis.map(j => [j.kode, j.nama]) : st?.jenis) || [];
const jenisNama = k => (jenisList().find(j => j[0] === k) || [])[1] || k;
const stok = () => st?.paket?.stok || {};
const tagList = () => st?.paket?.tag || [];
const pasangMode = () => { const per = st?.paket?.periode; return per ? per.status === 'pelaksanaan' && per.tipe !== 'cek1' : st?.mode === 'pasang'; };

export async function mulaiSulam(appEl, v) {
  app = appEl; let tim, kode, blok, ketua, mode = null, jenis = [];
  if (v.startsWith('HMU2')) { const d = await parseQR('HMU2', v); if (!d) return toast('QR tim sulam rusak. Minta petugas menampilkan QR lagi.', 4500); tim = d.t; kode = d.k; blok = d.b; ketua = d.g; jenis = d.j || []; mode = d.m || null; }
  else { [, tim, kode, blok, ketua] = String(v).split('|'); }
  if (!tim || !kode) return toast('QR tim sulam tidak terbaca. Minta petugas menampilkan QR lagi.', 4500);
  const nama = await new Promise(res => sheet(`<form class="stack" id="suJn"><h2>Ikut tim sulam</h2><p class="small" style="margin:0">${esc(blok || 'Blok')}${ketua ? ' · petugas ' + esc(ketua) : ''}. Tanpa login. ${jenis.length ? 'Tidak perlu sinyal.' : 'Butuh sinyal saat bergabung.'}</p>
    <label class="f" for="suJnN">Nama Anda<input id="suJnN" value="${esc(localStorage.getItem('hm-nama-anggota') || '')}" autocomplete="name" required></label>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Gabung</button></div></form>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#suJn').addEventListener('submit', e => { e.preventDefault(); const n = box.querySelector('#suJnN').value.trim(); if (!n) return; close(); res(n); });
  }));
  if (!nama) return;
  if (!jenis.length && !online()) return toast('QR lama ini butuh sinyal untuk bergabung. Minta petugas menampilkan QR terbaru.', 5000);
  st = { tim, kode, aid: uid(), tok: null, nama, blok, ketua, jenis, mode, paket: null, log: [], selesai: null, selesaiOk: false, diserahkan: null }; save();
  try { localStorage.setItem('hm-nama-anggota', nama); } catch (e) {}
  toast('Bergabung. Scan tag di ajir untuk mencatat sulam.', 3500); renderSulam(appEl);
}

// satu proses sinkron pada satu waktu; pemanggil menunggu hasilnya (tidak lagi dilewati diam-diam)
function sync(quiet = true) { if (!syncP) syncP = run(quiet).finally(() => { syncP = null; if (app && document.getElementById('suMap')) paint(); }); return syncP; }
async function run(quiet) {
  if (!st) return false;
  if (!online()) { if (!quiet) toast(`Belum ada sinyal. ${antre().length} catatan aman di HP.`, 4000); return false; }
  try {
    if (!st.tok) { const r = await SB.rpc('sulam_gabung', { p_tim: st.tim, p_kode: st.kode, p_nama: st.nama, p_id: st.aid }); st.tok = r.token; st.paket = r.paket; save(); }
    for (;;) {
      const batch = antre().slice(0, 40); if (!batch.length) break;
      const items = batch.map(itemOf);
      const r = await SB.rpc('sulam_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: items });
      const by = new Map((r || []).map(x => [x.cid, x]));
      batch.forEach(x => { const h = by.get(x.cid); if (!h) return; x.s = h.ok === false ? 'tolak' : 'ok'; x.pesan = h.pesan || null; }); save();
      if (!(r || []).length) break;
    }
    if (st.selesai && !st.selesaiOk) { await SB.rpc('sulam_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: [{ cid: 'sel-' + st.aid, kind: 'selesai' }] }); st.selesaiOk = true; save(); }
    try { await SB.rpc('sulam_lapor', { p_anggota: st.aid, p_token: st.tok, p_total: st.log.length }); } catch (e) { /* SQL v3 belum dijalankan: abaikan */ }
    st.paket = await SB.rpc('sulam_paket', { p_anggota: st.aid, p_token: st.tok });
    // status lokal yang belum sampai server tetap ditampilkan sebagai sudah disulam di HP ini
    save();
    if (!quiet) toast(antre().length ? `Masih ${antre().length} catatan antre.` : 'Semua catatan sudah terkirim.', 3000);
    return true;
  } catch (e) {
    const m = e.body?.message || e.message || '';
    // belum pernah bergabung di server: tim mungkin dibuat tanpa sinyal dan HP petugas belum mengirimnya → coba lagi nanti
    if (!st.tok && /tidak ditemukan/i.test(m)) { if (!quiet) toast(`Tim belum sampai server. Minta petugas membuka aplikasi di tempat bersinyal. ${antre().length} catatan aman di HP.`, 6000); }
    else if (/ditutup|tidak ditemukan/i.test(m)) { st.ditutup = true; save(); if (!quiet) toast('Tim sulam sudah ditutup petugas. Serahkan data lewat QR ke petugas.', 6000); }
    else if (/tidak berlaku|QR sudah/i.test(m)) { st.tok = null; save(); if (!quiet) toast(m, 6000); }
    else if (!quiet) toast(errMsg(e) + (e.net ? ` ${antre().length} catatan aman di HP.` : ''), 5000);
    return false;
  }
}

const tagStatus = id => { const l = (st.log || []).find(x => x.tag === id && x.s !== 'tolak'); return l ? 'disulam' : null; };

function paint() {
  if (!st) return;
  const el = id => document.getElementById(id);
  const tg = tagList(), mati = tg.filter(t => t.status === 'mati' && !tagStatus(t.id)), ok = mati.filter(t => t.ok);
  const nOk = (st.log || []).filter(x => x.s === 'ok').length, nA = antre().length, nT = (st.log || []).filter(x => x.s === 'tolak').length;
  if (el('suN')) el('suN').textContent = (st.log || []).filter(x => x.s !== 'tolak').length;
  if (el('suQ')) el('suQ').textContent = `${nOk} terkirim${nA ? ' · ' + nA + ' antre' : ''}${nT ? ' · ' + nT + ' ditolak' : ''}`;
  if (el('suSisa')) el('suSisa').textContent = tg.length ? `Sisa ${mati.length} dari ${tg.length} tag${mati.length - ok.length ? ' · ' + (mati.length - ok.length) + ' menunggu' : ''}` : 'Daftar tag diunduh saat ada sinyal';
  if (el('suWarn')) { el('suWarn').style.display = nA ? '' : 'none'; el('suWarn').innerHTML = nA ? `<b>${nA} catatan belum sampai server.</b> Aman di HP ini. Kirim otomatis saat ada sinyal, atau serahkan ke petugas lewat QR.` : ''; }
  if (el('suHist')) el('suHist').innerHTML = (st.log || []).slice().reverse().slice(0, 40).map(x => `<li>${esc(x.tag)}${x.kind === 'pasang' ? ' (tag baru)' : ''} · ${esc(jenisNama(x.jenis))} · ${x.s === 'ok' ? 'terkirim' : x.s === 'antre' ? '<b>antre</b>' : '<b style="color:var(--bad)">ditolak: ' + esc(x.pesan || '') + '</b>'}</li>`).join('') || '<li class="muted">Belum ada catatan.</li>';
  if (map && layer) {
    layer.clearLayers();
    tg.filter(t => t.lat).forEach(t => { const mine = tagStatus(t.id); window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1, fillOpacity: .95, fillColor: (t.status === 'disulam' || mine) ? '#4F86C6' : t.ok ? '#E0473B' : '#9AA5A0' }).addTo(layer); });
  }
}

export function renderSulam(appEl) {
  app = appEl || app; if (!st) return;
  const pk = st.paket || {}, done = !!st.selesai, tutup = !!pk.tim?.selesai_at || !!st.ditutup;
  app.className = '';
  app.innerHTML = `<main style="max-width:560px;padding-top:calc(14px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card stack"><h1 style="margin:0">Sulam · ${esc(pk.blok?.nama || st.blok || 'Blok')}</h1>
      <p class="small muted" style="margin:2px 0 0">Petugas ${esc(pk.tim?.ketua || st.ketua || '–')} · Anda: <b>${esc(st.nama)}</b> · tanpa login</p></div>
    ${tutup ? '<div class="alert warn">Tim sulam sudah ditutup petugas. Catatan yang belum terkirim: serahkan ke petugas lewat QR.</div>' : ''}
    ${pk.terbuka === false && !tutup ? '<div class="alert warn">Sesi inspeksi GL masih terbuka. Sulam bisa dicatat setelah GL menutup sesi.</div>' : ''}
    ${done ? '<div class="alert ok">Bagian Anda sudah ditandai selesai.</div>' : ''}
    <div class="alert warn" id="suWarn" style="display:none"></div>
    <div class="card"><div class="row between"><span class="gps" id="suAcc">± – m</span><span class="small muted" id="suSisa"></span></div><p class="note" id="suMsg" style="margin:6px 0 0">Posisi HP dicek saat mencatat: harus dalam 15 m dari titik tag.</p></div>
    ${!done ? '<button class="btn big block" id="suScan">Scan tag</button>' : ''}
    <div class="tiles"><div class="tile"><span>Sulam saya</span><b id="suN">0</b><span id="suQ"></span></div>${Object.keys(stok()).length ? '<div class="tile"><span>Stok bibit blok</span><div class="chips" id="suStok"></div></div>' : ''}</div>
    ${pk.blok?.geom ? '<div class="map short" id="suMap"></div><p class="small muted" style="margin:0"><span style="color:#E0473B">●</span> siap disulam · <span style="color:#9AA5A0">●</span> menunggu · <span style="color:#4F86C6">●</span> sudah disulam</p>' : '<div id="suMap" style="display:none"></div>'}
    <div class="card stack"><h2>Catatan saya</h2><ul class="small" id="suHist" style="margin:0;padding-left:18px"></ul></div>
    <button class="btn block" id="suQrData">Serahkan data ke petugas (QR)</button>
    <button class="btn ghost block" id="suSync">Kirim sekarang / muat ulang</button>
    ${!done ? '<button class="btn ghost block" id="suDone">Bagian saya selesai</button>' : ''}
    <button class="btn ghost block" id="suOut">Keluar dari mode tim</button>
  </div></main>`;
  map = null; layer = null;
  if (pk.blok?.geom) { map = newMap($('#suMap')); layer = window.L.layerGroup().addTo(map); const gj = window.L.geoJSON(pk.blok.geom, { style: { color: '#fff', weight: 2, fillOpacity: .08 } }).addTo(map); map.fitBounds(gj.getBounds(), { padding: [10, 10] }); locateControl(map); }
  paint();
  const sk = document.getElementById('suStok'); if (sk) sk.innerHTML = Object.entries(stok()).map(([k, n]) => `<span class="chip">${esc(jenisNama(k))} ${fmt(n)}</span>`).join('');
  if (unsubGps) unsubGps();
  unsubGps = GPS.sub(pos => {
    const a = document.getElementById('suAcc'); if (!a) { unsubGps && unsubGps(); return; }
    if (!pos) { $('#suMsg').textContent = GPS.err || 'Menunggu GPS…'; return; }
    a.textContent = '± ' + pos.acc.toFixed(1) + ' m'; a.style.color = pos.acc <= 6 ? 'var(--ok)' : pos.acc <= 15 ? 'var(--warn)' : 'var(--bad)';
  });
  const sc = $('#suScan'); if (sc) sc.addEventListener('click', scanTag);
  $('#suSync').addEventListener('click', async () => { await sync(false); renderSulam(); });
  $('#suQrData').addEventListener('click', qrSerah);
  const dn = $('#suDone'); if (dn) dn.addEventListener('click', async () => {
    if (!(await confirmSheet('Tandai bagian Anda selesai? Setelah ini tombol Scan tag disembunyikan. Catatan yang belum terkirim tetap aman dan bisa diserahkan lewat QR.', 'Selesai'))) return;
    await sync(true);
    if (antre().length && !st.diserahkan) return toast(`Masih ${antre().length} catatan belum sampai server. Tunggu sinyal, atau serahkan dulu ke petugas lewat QR, baru tekan selesai.`, 7000);
    st.selesai = Date.now(); save(); await sync(false); renderSulam();
  });
  $('#suOut').addEventListener('click', async () => {
    await sync(true);
    const n = antre().length;
    if (n && !st.diserahkan) { if (!(await confirmSheet(`Ada ${n} catatan yang belum sampai server dan belum diserahkan ke petugas. Data ini akan hilang. Tetap keluar?`, 'Keluar', true))) return; }
    else if (!(await confirmSheet('Keluar dari mode tim di HP ini? Semua catatan yang terkirim sudah aman di server.', 'Keluar'))) return;
    st = null; save(); if (unsubGps) unsubGps(); location.reload();
  });
  sync(true).then(() => { if (document.getElementById('suMap') && !map && st?.paket?.blok?.geom) renderSulam(); });
}

// ---------- serah terima ke petugas lewat QR (tanpa sinyal) ----------
async function qrSerah() {
  const items = antre().map(x => ({ ...itemOf(x), lon: +(+x.lon).toFixed(6), lat: +(+x.lat).toFixed(6) }));
  if (!items.length && !st.selesai) return toast('Tidak ada catatan yang perlu diserahkan. Semua sudah terkirim.', 3500);
  const parts = await encodeParts({ v: 1, t: st.tim, a: st.aid, nm: st.nama, sel: !!st.selesai, tot: st.log.length, it: items }); let i = 0, auto = true, tmr = null;
  sheet(`<div class="stack" style="align-items:center;text-align:center"><h2>QR data untuk petugas</h2><p class="small" style="margin:0">Di HP petugas: buka blok → kartu Tim sulam → <b>Terima data anggota (scan QR)</b>, lalu scan ${parts.length > 1 ? `<b>${parts.length} QR</b> ini satu per satu` : 'QR ini'}.</p>
    <div id="tqS" style="background:#fff;padding:10px;border-radius:10px"></div><b id="tqI"></b>
    ${parts.length > 1 ? '<div class="grid2" style="width:100%"><button class="btn ghost" id="tqP">‹ Sebelumnya</button><button class="btn ghost" id="tqN">Berikutnya ›</button></div>' : ''}
    <p class="small muted" style="margin:0">${items.length} catatan sulam</p>
    <button class="btn block" id="tqOk">${st.diserahkan ? 'Sudah discan petugas' : 'Petugas sudah men-scan semua QR'}</button><button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const draw = () => { const el = box.querySelector('#tqS'); if (!el) return clearInterval(tmr); el.innerHTML = ''; new window.QRCode(el, { text: parts[i], width: 280, height: 280, correctLevel: window.QRCode.CorrectLevel.L }); box.querySelector('#tqI').textContent = parts.length > 1 ? `QR ${i + 1} dari ${parts.length}` : ''; };
    draw();
    if (parts.length > 1) {
      tmr = setInterval(() => { if (!auto) return; i = (i + 1) % parts.length; draw(); }, 2500);
      box.querySelector('#tqP').addEventListener('click', () => { auto = false; i = (i - 1 + parts.length) % parts.length; draw(); });
      box.querySelector('#tqN').addEventListener('click', () => { auto = false; i = (i + 1) % parts.length; draw(); });
    }
    box.querySelector('#tqOk').addEventListener('click', () => { st.diserahkan = Date.now(); save(); clearInterval(tmr); close(); toast('Tercatat sudah diserahkan ke petugas.', 3500); });
    box.querySelector('[data-close]').addEventListener('click', () => clearInterval(tmr));
  });
}

// ---------- scan & catat ----------
async function scanTag() {
  const id = await scanQR('Scan tag di ajir'); if (!id) return;
  if (/^HM[KSTU][12]/.test(id)) return toast('Itu QR sesi/data, bukan tag ajir.');
  const pk = st.paket || {};
  const prev = (st.log || []).find(x => x.tag === id && x.s !== 'tolak');
  if (prev) return toast(`Tag ${id} sudah Anda catat${prev.s === 'antre' ? ' (menunggu terkirim)' : ''}.`);
  const t = tagList().find(x => x.id === id);
  if (!t && pasangMode() && pk.terbuka !== false) return pasangBaru(id);
  if (pk.terbuka === false) return toast('Sesi inspeksi GL masih terbuka. Sulam belum bisa dicatat.', 4500);
  if (tagList().length && !t) return toast(`Tag ${id} tidak ada di daftar tag mati blok ini. Tekan "Kirim sekarang / muat ulang" lalu scan lagi.`, 6000);
  if (t && t.status === 'disulam') return toast(`Tag ${id} sudah disulam.`);
  if (t && !t.ok) return toast(`Tag ${id} belum bisa disulam saat ini.`, 4500);
  const base = t ? (t.boleh || []).map(k => [k, jenisNama(k)]) : jenisList();
  const opts = base.slice().sort((a, b) => ((stok()[b[0]] > 0) - (stok()[a[0]] > 0)) || String(a[1]).localeCompare(String(b[1])));
  if (!opts.length) return toast(t ? 'Semua jenis bibit sudah pernah mati di titik ini. Hubungi petugas.' : 'Daftar jenis bibit kosong. Minta petugas menampilkan QR terbaru.', 5000);
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span><span class="pill s-bad">Mati</span></div>
    <label class="f" for="suJ">Jenis yang disulam <small>semua jenis${t ? ', kecuali yang sudah mati di titik ini' : ''}</small><select id="suJ">${opts.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}${stok()[k] > 0 ? ' (stok ' + fmt(stok()[k]) + ')' : ''}</option>`).join('')}</select></label>
    <button class="btn block" id="suOk">Tandai sudah disulam</button>
    <p class="note">Posisi HP dicek: harus dalam 15 m dari titik tag${t?.low_acc ? ' + ' + fmt(t.acc) + ' m (akurasi awal rendah)' : ''}. ${t ? '' : 'Titik tag diperiksa server saat data terkirim.'}</p>
    <button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
    box.querySelector('#suOk').addEventListener('click', async ev => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        const jenis = box.querySelector('#suJ').value;
        let pos = GPS.pos && Date.now() - GPS.pos.t < 20000 && GPS.pos.acc <= 15 ? GPS.pos : null;
        if (!pos) { pos = await waitGPS(15, 'Cek posisi di titik tag'); if (!pos) { btn.disabled = false; return; } }
        if (t?.lat) { const d = dist({ lat: t.lat, lon: t.lon }, pos), lim = 15 + (t.low_acc ? Number(t.acc || 0) : 0); if (d > lim) { btn.disabled = false; return toast(`Posisi Anda ${fmt(d)} m dari titik tag (batas ${fmt(lim)} m). Dekati ajir lalu scan lagi.`, 4500); } }
        // simpan dulu di HP (permanen), baru kirim
        st.log.push({ cid: uid(), tag: id, jenis, lon: pos.lon, lat: pos.lat, acc: pos.acc, client_at: new Date().toISOString(), s: 'antre' }); save();
        close(); toast(`${id} dicatat: ${jenisNama(jenis)}.`, 2500); paint();
        if (online()) sync(true).then(() => { const h = st.log.find(x => x.tag === id && x.s === 'tolak'); if (h) toast(`${id} ditolak server: ${h.pesan}`, 7000); });
      } catch (e) { btn.disabled = false; toast(errMsg(e)); }
    });
  });
}

// satu pintu untuk tombol "Ikut tim" di layar login: QR sulam (HMU) atau QR inspeksi GL (HMS)
export async function mulaiTim(appEl) {
  const v = await scanQR('Scan QR tim dari HP GL atau petugas vendor'); if (!v) return;
  if (isSulamQR(v)) return mulaiSulam(appEl, v);
  const tm = await import('./tamu.js'); return tm.mulaiTamu(appEl, v);
}

// perawatan BUMDES / retensi: tag belum terdaftar -> pasang tag baru di ajir + pilih bibit yang disulam (satu kali scan)
async function pasangBaru(id) {
  const opts = jenisList().slice().sort((a, b) => ((stok()[b[0]] > 0) - (stok()[a[0]] > 0)) || String(a[1]).localeCompare(String(b[1])));
  if (!opts.length) return toast('Daftar jenis bibit kosong. Minta petugas menampilkan QR terbaru.', 5000);
  const opt = (k, n) => `<option value="${esc(k)}">${esc(n)}${stok()[k] > 0 ? ' (stok ' + fmt(stok()[k]) + ')' : ''}</option>`;
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span><span class="pill s-warn">Tag baru</span></div>
    <p class="small" style="margin:0">Tag ini belum terdaftar. Dicatat sebagai tanaman mati yang disulam di titik ini.</p>
    <label class="f" for="pbK">Kondisi tanah<select id="pbK"><option value="pmk">Normal (PMK)</option><option value="tergenang">Tergenang</option><option value="berpasir">Berpasir</option><option value="ob">Tanah OB</option></select></label>
    <label class="f" for="pbM">Jenis yang mati <small>boleh dikosongkan bila tidak tahu</small><select id="pbM"><option value="">Tidak tahu</option>${opts.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select></label>
    <label class="f" for="pbJ">Bibit yang disulam<select id="pbJ">${opts.map(([k, n]) => opt(k, n)).join('')}</select></label>
    <button class="btn block" id="pbOk">Simpan tag dan sulam</button>
    <p class="note">Posisi HP dikunci saat menyimpan sebagai titik tag. Jenis sulam tidak boleh sama dengan jenis yang mati.</p>
    <button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
    box.querySelector('#pbOk').addEventListener('click', async ev => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        const jenis = box.querySelector('#pbJ').value, jm = box.querySelector('#pbM').value || null, kondisi = box.querySelector('#pbK').value;
        if (jm && jm === jenis) { btn.disabled = false; return toast('Jenis sulam tidak boleh sama dengan jenis yang mati.', 4000); }
        const pos = await waitGPS(6, 'Kunci posisi tag ' + id); if (!pos) { btn.disabled = false; return; }
        st.log.push({ cid: uid(), kind: 'pasang', tag: id, jenis, jm, kondisi, low: !!pos.low, lon: pos.lon, lat: pos.lat, acc: Math.round(pos.acc * 10) / 10, client_at: new Date().toISOString(), s: 'antre' }); save();
        close(); toast(`Tag ${id} dicatat: disulam ${jenisNama(jenis)}.`, 3000); paint();
        if (online()) sync(true).then(() => { const h = st.log.find(x => x.tag === id && x.s === 'tolak'); if (h) toast(`${id} ditolak server: ${h.pesan}`, 7000); });
      } catch (e) { btn.disabled = false; toast(errMsg(e)); }
    });
  });
}
