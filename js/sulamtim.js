// Tim sulam vendor (ExDAS/BUMDES).
// Petugas vendor (login) membuka tim sulam di satu blok dan menampilkan QR. Tenaga harian scan QR itu dari layar login
// ("Ikut tim"), tanpa akun, lalu men-scan tag GL di ajir untuk mencatat sulam. Semua aturan dicek di server (fungsi sulam_*).
import { SB } from './sb.js';
import { S, ins, upd, loadAll, $, toast, sheet, confirmSheet, GPS, dist, waitGPS, scanQR, newMap, locateControl, uid } from './core.js';
import * as G from './logic.js';
const { esc, fmt } = G;

const online = () => navigator.onLine !== false;
const QR_PREFIX = 'HMU1';
export const isSulamQR = v => typeof v === 'string' && v.startsWith(QR_PREFIX + '|');

// ---------- sisi petugas vendor (login) ----------
export const timAktif = (b, p) => (S.sulam_tim || []).find(t => t.blok_id === b.id && t.periode_id === p.id && !t.selesai_at) || null;

export function sulamPanel(b, p) {
  const t = timAktif(b, p);
  const ag = t ? (S.sulam_anggota || []).filter(a => a.tim_id === t.id) : [];
  const n = a => S.tag_event.filter(e => e.anggota_id === a.id && e.tipe === 'sulam').length;
  return `<div class="card stack" id="suBox"><h2>Tim sulam (tenaga harian)</h2>${t ? `
    <p class="small" style="margin:0">Tim aktif sejak ${G.tgl(t.mulai_at)} ${G.jam(t.mulai_at)}. Harian membuka aplikasi, menekan <b>Ikut tim</b> di layar login, lalu scan QR dari HP Anda. Setelah itu mereka scan tag di ajir untuk mencatat sulam.</p>
    ${ag.length ? `<ul class="small" style="margin:0;padding-left:18px">${ag.map(a => `<li>${esc(a.nama)} · ${n(a)} tag${a.selesai_at ? ' · selesai' : ''}</li>`).join('')}</ul>` : '<p class="note" style="margin:0">Belum ada yang bergabung.</p>'}
    <div class="grid2"><button class="btn" id="suQR">Tampilkan QR</button><button class="btn ghost" id="suRef">Muat ulang</button></div>
    <button class="btn ghost block" id="suStop">Tutup tim sulam</button>` : `
    <p class="small" style="margin:0">Buat tim supaya tenaga harian bisa ikut mencatat sulam di HP masing-masing tanpa akun, cukup dengan scan QR dari HP Anda. Aturannya sama dengan sulam di HP Anda: tag harus sudah dibuka GL, posisi dalam 15 m, jenis sesuai titik, stok bibit ada.</p>
    <button class="btn block" id="suStart">Mulai tim sulam</button>`}</div>`;
}

function tampilQR(t, b) {
  const txt = [QR_PREFIX, t.id, t.kode, G.blokName(b), S.me?.nama || ''].join('|');
  sheet(`<div class="stack" style="text-align:center"><h2>QR tim sulam</h2><p class="small" style="margin:0">${esc(G.blokName(b))}. Minta harian scan QR ini dari layar login, tombol <b>Ikut tim</b>.</p>
    <div id="suQrImg" style="display:flex;justify-content:center"></div><button class="btn ghost block" data-close>Tutup</button></div>`, box => {
    const el = box.querySelector('#suQrImg');
    try { new window.QRCode(el, { text: txt, width: 260, height: 260, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { el.textContent = 'QR gagal dibuat.'; }
  });
}

export function bindSulam(root, b, p, refresh) {
  const q = s => root.querySelector(s);
  const go = typeof refresh === 'function' ? refresh : () => {};
  const st = q('#suStart');
  if (st) st.addEventListener('click', async () => {
    if (!online()) return toast('Butuh sinyal untuk membuat tim.');
    st.disabled = true;
    try {
      const row = { id: uid(), blok_id: b.id, periode_id: p.id, vendor: G.vendorOf(b), oleh: S.me.id, kode: uid().replace(/-/g, '').slice(0, 12) };
      await ins('sulam_tim', row, { offline: false }); toast('Tim sulam dibuat.'); tampilQR(row, b); go();
    } catch (e) { st.disabled = false; toast(e.net ? 'Butuh sinyal.' : (e.body?.message || e.message), 5000); }
  });
  const qr = q('#suQR'); if (qr) qr.addEventListener('click', () => { const t = timAktif(b, p); if (t) tampilQR(t, b); });
  const rf = q('#suRef'); if (rf) rf.addEventListener('click', async () => { try { await loadAll(); go(); } catch (e) { toast('Belum bisa memuat. Cek sinyal.'); } });
  const sp = q('#suStop'); if (sp) sp.addEventListener('click', async () => {
    const t = timAktif(b, p); if (!t) return;
    if (!(await confirmSheet('Tutup tim sulam? HP harian tidak bisa mencatat lagi. Catatan yang sudah masuk tetap tersimpan.', 'Tutup tim'))) return;
    try { await upd('sulam_tim', { id: t.id }, { selesai_at: new Date().toISOString() }, { offline: false }); toast('Tim sulam ditutup.'); go(); }
    catch (e) { toast(e.net ? 'Butuh sinyal.' : (e.body?.message || e.message), 5000); }
  });
}

// ---------- sisi tenaga harian (tanpa login) ----------
const KEY = 'hm-sulam';
let st = null; try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
if (st && !st.tim) st = null;
const save = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch (e) {} };
export const adaSulam = () => !!st;
let app = null, unsubGps = null, syncing = false, map = null, layer = null;
const errMsg = e => e.net ? 'Butuh sinyal.' : (e.body?.message || e.message || 'Gagal');

export async function mulaiSulam(appEl, v) {
  app = appEl;
  const [, tim, kode, blok, ketua] = String(v).split('|');
  if (!tim || !kode) return toast('QR tim sulam tidak terbaca. Minta petugas menampilkan QR lagi.', 4500);
  const nama = await new Promise(res => sheet(`<form class="stack" id="suJn"><h2>Ikut tim sulam</h2><p class="small" style="margin:0">${esc(blok || 'Blok')}${ketua ? ' · petugas ' + esc(ketua) : ''}. Tanpa login. Butuh sinyal saat bergabung.</p>
    <label class="f" for="suJnN">Nama Anda<input id="suJnN" value="${esc(localStorage.getItem('hm-nama-anggota') || '')}" autocomplete="name" required></label>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Gabung</button></div></form>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#suJn').addEventListener('submit', e => { e.preventDefault(); const n = box.querySelector('#suJnN').value.trim(); if (!n) return; close(); res(n); });
  }));
  if (!nama) return;
  try {
    const r = await SB.rpc('sulam_gabung', { p_tim: tim, p_kode: kode, p_nama: nama, p_id: uid() });
    st = { tim, kode, aid: r.anggota_id, tok: r.token, nama, paket: r.paket, q: [], gagal: [], jumlah: 0 }; save();
    try { localStorage.setItem('hm-nama-anggota', nama); } catch (e) {}
    toast('Bergabung. Scan tag di ajir untuk mencatat sulam.', 3500); renderSulam(appEl);
  } catch (e) { toast(errMsg(e), 6000); }
}

async function sync(quiet = true) {
  if (!st || syncing || !online()) return false;
  syncing = true;
  try {
    if (st.q.length) {
      const r = await SB.rpc('sulam_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: st.q });
      const sent = new Set((r || []).map(x => x.cid));
      const bad = (r || []).filter(x => x.ok === false).map(x => ({ ...x, tag: st.q.find(i => i.cid === x.cid)?.tag }));
      st.q = st.q.filter(x => !sent.has(x.cid));
      if (bad.length) { st.gagal = [...(st.gagal || []), ...bad].slice(-30); if (!quiet) toast(bad.map(x => `${x.tag || ''} ${x.pesan}`).join('; '), 6000); }
    }
    const p = await SB.rpc('sulam_paket', { p_anggota: st.aid, p_token: st.tok });
    st.paket = p; st.jumlah = p.jumlah_saya || 0; save();
    if (!quiet) toast(st.q.length ? `Masih ${st.q.length} catatan antre.` : 'Data diperbarui.');
    return true;
  } catch (e) {
    if (!quiet) toast(errMsg(e), 5000);
    if (/tidak berlaku/i.test(e.body?.message || e.message || '')) { st = null; save(); toast('Akses tim tidak berlaku lagi. Scan ulang QR dari petugas.', 6000); location.reload(); }
    return false;
  } finally { syncing = false; if (app && document.getElementById('suMap')) paint(); }
}

const tagList = () => st?.paket?.tag || [];
const stok = () => st?.paket?.stok || {};
const jenisNama = k => (st?.paket?.jenis || []).find(j => j.kode === k)?.nama || k;

function paint() {
  if (!st) return;
  const tg = tagList(), mati = tg.filter(t => t.status === 'mati'), ok = mati.filter(t => t.ok), sul = tg.filter(t => t.status === 'disulam');
  const el = id => document.getElementById(id);
  if (el('suN')) el('suN').textContent = st.jumlah + st.q.length;
  if (el('suQ')) el('suQ').textContent = st.q.length ? `${st.q.length} antre` : 'terkirim';
  if (el('suSisa')) el('suSisa').textContent = `${ok.length} siap disulam · ${mati.length - ok.length} menunggu · ${sul.length} sudah`;
  if (el('suStok')) el('suStok').innerHTML = Object.keys(stok()).length ? Object.entries(stok()).map(([k, n]) => `<span class="chip">${esc(jenisNama(k))} ${fmt(n)}</span>`).join('') : '<span class="note">Stok bibit di blok kosong.</span>';
  if (map && layer) {
    layer.clearLayers();
    tg.filter(t => t.lat).forEach(t => window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1, fillOpacity: .95, fillColor: t.status === 'disulam' ? '#4F86C6' : t.ok ? '#E0473B' : '#9AA5A0' }).addTo(layer));
  }
}

export function renderSulam(appEl) {
  app = appEl || app; if (!st) return;
  const pk = st.paket || {};
  const done = !!pk.saya?.selesai_at, tutup = !!pk.tim?.selesai_at;
  app.className = '';
  app.innerHTML = `<main style="max-width:560px;padding-top:calc(14px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card stack"><h1 style="margin:0">Sulam · ${esc(pk.blok?.nama || 'Blok')}</h1>
      <p class="small muted" style="margin:2px 0 0">Petugas ${esc(pk.tim?.ketua || '–')} · Anda: <b>${esc(st.nama)}</b> · tanpa login</p></div>
    ${tutup ? '<div class="alert warn">Tim sulam sudah ditutup petugas. Catatan baru tidak bisa dikirim.</div>' : ''}
    ${!pk.terbuka && !tutup ? '<div class="alert warn">Sesi inspeksi GL masih terbuka. Sulam bisa dicatat setelah GL menutup sesi.</div>' : ''}
    ${done ? '<div class="alert ok">Bagian Anda sudah ditandai selesai.</div>' : ''}
    <div class="card"><div class="row between"><span class="gps" id="suAcc">± – m</span><span class="small muted" id="suSisa"></span></div><p class="note" id="suMsg" style="margin:6px 0 0">Posisi HP dicek saat mencatat: harus dalam 15 m dari titik tag.</p></div>
    ${!done && !tutup ? '<button class="btn big block" id="suScan">Scan tag</button>' : ''}
    <div class="tiles"><div class="tile"><span>Sulam saya</span><b id="suN">0</b><span id="suQ"></span></div><div class="tile"><span>Stok bibit blok</span><div class="chips" id="suStok"></div></div></div>
    <div class="map short" id="suMap"></div>
    <p class="small muted" style="margin:0"><span style="color:#E0473B">●</span> siap disulam · <span style="color:#9AA5A0">●</span> menunggu · <span style="color:#4F86C6">●</span> sudah disulam</p>
    ${(st.gagal || []).length ? `<div class="card stack"><h2>Ditolak server</h2><ul class="small" style="margin:0;padding-left:18px">${st.gagal.slice(-8).reverse().map(g => `<li>${esc(g.tag || '')} ${esc(g.pesan || '')}</li>`).join('')}</ul></div>` : ''}
    <button class="btn ghost block" id="suSync">Muat ulang data</button>
    ${!done && !tutup ? '<button class="btn ghost block" id="suDone">Bagian saya selesai</button>' : ''}
    <button class="btn ghost block" id="suOut">Keluar dari mode tim</button>
  </div></main>`;
  map = newMap($('#suMap')); layer = window.L.layerGroup().addTo(map);
  const geom = pk.blok?.geom;
  if (geom) { const gj = window.L.geoJSON(geom, { style: { color: '#fff', weight: 2, fillOpacity: .08 } }).addTo(map); map.fitBounds(gj.getBounds(), { padding: [10, 10] }); }
  locateControl(map); paint();
  if (unsubGps) unsubGps();
  unsubGps = GPS.sub(pos => {
    const a = document.getElementById('suAcc'); if (!a) { unsubGps && unsubGps(); return; }
    if (!pos) { $('#suMsg').textContent = GPS.err || 'Menunggu GPS…'; return; }
    a.textContent = '± ' + pos.acc.toFixed(1) + ' m'; a.style.color = pos.acc <= 6 ? 'var(--ok)' : pos.acc <= 15 ? 'var(--warn)' : 'var(--bad)';
  });
  const sc = $('#suScan'); if (sc) sc.addEventListener('click', scanTag);
  $('#suSync').addEventListener('click', () => sync(false));
  const dn = $('#suDone'); if (dn) dn.addEventListener('click', async () => {
    if (!(await confirmSheet('Tandai bagian Anda selesai? Setelah ini Anda tidak bisa mencatat sulam lagi.', 'Selesai'))) return;
    try { await sync(true); await SB.rpc('sulam_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: [{ cid: uid(), kind: 'selesai' }] }); await sync(true); renderSulam(); }
    catch (e) { toast(errMsg(e), 5000); }
  });
  $('#suOut').addEventListener('click', async () => {
    const msg = st.q.length ? `Masih ${st.q.length} catatan belum terkirim dan akan hilang. Keluar?` : 'Keluar dari mode tim di HP ini?';
    if (!(await confirmSheet(msg, 'Keluar', true))) return;
    st = null; save(); if (unsubGps) unsubGps(); location.reload();
  });
  sync(true);
}

async function scanTag() {
  const id = await scanQR('Scan tag di ajir'); if (!id) return;
  if (/^HM[KSTU][12]/.test(id)) return toast('Itu QR sesi/data, bukan tag ajir.');
  const pk = st.paket || {};
  if (pk.tim?.selesai_at) return toast('Tim sulam sudah ditutup petugas.');
  if (!pk.terbuka) return toast('Sesi inspeksi GL masih terbuka. Sulam belum bisa dicatat.', 4500);
  const t = tagList().find(x => x.id === id);
  if (!t) return toast(`Tag ${id} tidak ada di daftar tag blok ini. Tekan "Muat ulang data" lalu scan lagi. Pastikan blok dan tag benar.`, 6000);
  if (t.status === 'disulam' || st.q.some(x => x.tag === id)) return toast(`Tag ${id} sudah disulam.`);
  if (!t.ok) return toast(`Tag ${id} belum bisa disulam saat ini.`, 4500);
  const opts = (t.boleh || []).slice().sort((a, b) => ((stok()[b] > 0) - (stok()[a] > 0)) || jenisNama(a).localeCompare(jenisNama(b)));
  if (!opts.length) return toast('Semua jenis bibit sudah pernah mati di titik ini. Hubungi petugas.', 5000);
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span><span class="pill s-bad">Mati</span></div>
    <label class="f" for="suJ">Jenis yang disulam <small>semua jenis, kecuali yang sudah mati di titik ini</small><select id="suJ">${opts.map(k => `<option value="${esc(k)}">${esc(jenisNama(k))}${stok()[k] > 0 ? ' (stok ' + fmt(stok()[k]) + ')' : ''}</option>`).join('')}</select></label>
    <button class="btn block" id="suOk">Tandai sudah disulam</button>
    <p class="note">Posisi HP dicek: harus dalam 15 m${t.low_acc ? ' + ' + fmt(t.acc) + ' m (akurasi awal rendah)' : ''} dari titik tag.</p>
    <button class="btn ghost block" data-close>Batal</button></div>`, (box, close) => {
    box.querySelector('#suOk').addEventListener('click', async ev => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        const jenis = box.querySelector('#suJ').value;
        let pos = GPS.pos && Date.now() - GPS.pos.t < 20000 && GPS.pos.acc <= 15 ? GPS.pos : null;
        if (!pos) { pos = await waitGPS(15, 'Cek posisi di titik tag'); if (!pos) { btn.disabled = false; return; } }
        if (t.lat) { const d = dist({ lat: t.lat, lon: t.lon }, pos), lim = 15 + (t.low_acc ? Number(t.acc || 0) : 0); if (d > lim) { btn.disabled = false; return toast(`Posisi Anda ${fmt(d)} m dari titik tag (batas ${fmt(lim)} m). Dekati ajir lalu scan lagi.`, 4500); } }
        const it = { cid: uid(), kind: 'sulam', tag: id, jenis, lon: pos.lon, lat: pos.lat, acc: pos.acc, client_at: new Date().toISOString() };
        close();
        if (!online()) { st.q.push(it); t.status = 'disulam'; save(); toast(`${id} dicatat di HP, terkirim saat ada sinyal.`); return paint(); }
        try {
          const r = (await SB.rpc('sulam_kirim', { p_anggota: st.aid, p_token: st.tok, p_items: [it] }))[0];
          if (r?.ok) { t.status = 'disulam'; if (st.paket.stok[jenis] > 0) st.paket.stok[jenis]--; st.jumlah++; save(); toast(`${id} disulam ${jenisNama(jenis)}.`); }
          else { st.gagal = [...(st.gagal || []), { tag: id, pesan: r?.pesan || 'Ditolak' }].slice(-30); save(); toast(r?.pesan || 'Ditolak server', 6000); }
        } catch (e) {
          if (e.net) { st.q.push(it); t.status = 'disulam'; save(); toast(`${id} dicatat di HP, terkirim saat ada sinyal.`); } else toast(errMsg(e), 6000);
        }
        paint(); sync(true);
      } catch (e) { btn.disabled = false; toast(errMsg(e)); }
    });
  });
}

// satu pintu untuk tombol "Ikut tim" di layar login: QR sulam (HMU1) atau QR inspeksi GL (HMS)
export async function mulaiTim(appEl) {
  const v = await scanQR('Scan QR tim dari HP GL atau petugas vendor'); if (!v) return;
  if (isSulamQR(v)) return mulaiSulam(appEl, v);
  const tm = await import('./tamu.js'); return tm.mulaiTamu(appEl, v);
}
