// Shell aplikasi: login, menu per peran, router, beranda, peta, detail blok, admin.
import { approveCard, bindPaksa } from './paksa.js';
import { setujuCard, bindAjuan, menunggu as ajuanMenunggu } from './ajuan.js';
import { blokCard as ksBlokCard, bindKS, mintaSelesai, VERIF } from './kirimselesai.js';
import { blokCard as bayarCard, bindBlokCard as bindBayar } from './bayar.js';
import { paketCard, bindPaket } from './paket.js';
import { paksaCard, bindTombolPaksa } from './tombolpaksa.js';
import { renderVendor } from './vendor.js';
import { renderAturan } from './aturan.js';
import { SB } from './sb.js';
import { pasangPindah } from './pindah.js';
import { S, L, loadAll, derive, ins, upd, flush, pending, outboxGagal, kirimUlangGagal, netState, isOnline, notify, viewing, setViewAs, $, $$, toast, sheet, confirmSheet, uid, nm, newMap, locateControl, fileUrl, uploadOrQueue, pickPhoto, pickPhotoGeo, GPS } from './core.js';
import { inBlok } from './exif.js';
import * as G from './logic.js';
import { sulamPanel, bindSulam, sulamProgresCard } from './sulamtim.js';
import { downloadTiles, tileList, tileInfo, tileJob, canInstall, isInstalled, promptInstall, persist, loadOrtho, ORTHO, SLOTS, orthoKey } from './offline.js';
import { tokenGet, tokenSet, checkToken, uploadOrtho, jobStatus, lastJob } from './ortho-up.js';
import { renderSesi, openScan, tagSheet, vendorNewTag } from './field.js';
import { renderNursery, renderKirim, renderTampung, renderGudang, kembaliSheet, sisaTeks, SISA_LBL, kembaliDue, kembaliMatSheet } from './nursery.js';
import { renderBAList, renderBA, approvePeriode, approvePP, renderCetakTag } from './ba.js';
import { renderMaster } from './master.js';
import { renderOpname } from './opname.js';
import { dashHtml, bindDash, tahunSel } from './dash.js';
import { renderCetakPeta } from './cetakpeta.js';
import { renderLaporan } from './laporan.js';
import { hijauRows, hijauLast, orthoBelum, autoHijau, hijauRunning } from './hijau.js';
const { esc, fmt, tgl, jam } = G;

const app = document.getElementById('app');
const ICON = {
  laporan: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 17v-3m3 3v-6m3 6v-4"/>',
  cetakpeta: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  beranda: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
  peta: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  tugas: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  scan: '<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><path d="M7 12h10"/>',
  nursery: '<path d="M12 20v-8"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/><path d="M5 20h14"/>',
  kirim: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  tampung: '<rect x="3" y="8" width="18" height="12" rx="1"/><path d="M3 8l3-4h12l3 4M9 8v12M15 8v12"/>',
  gudang: '<path d="M3 9l9-5 9 5v11H3z"/><path d="M8 20v-6h8v6"/>',
  ba: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
  aturan: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  lainnya: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};
const LBL = { beranda: 'Beranda', peta: 'Peta', tugas: 'Tugas', scan: 'Scan tag', nursery: 'Nursery', kirim: 'Kirim', tampung: 'Penampungan', gudang: 'Gudang', ba: 'BA', lainnya: 'Lainnya', admin: 'Pengguna', cetak: 'Cetak tag', cetakpeta: 'Cetak peta', laporan: 'Laporan lengkap', akun: 'Akun saya', master: 'Master data', vendor: 'Vendor & harga', aturan: 'Aturan' };
const MENU = {
  admin: ['beranda', 'tugas', 'peta', 'kirim', 'lainnya'],
  spv: ['beranda', 'tugas', 'peta', 'nursery', 'lainnya'],
  admrek: ['beranda', 'peta', 'nursery', 'ba', 'lainnya'],
  suptend: ['beranda', 'tugas', 'peta', 'ba', 'lainnya'],
  owner: ['tugas', 'peta', 'scan', 'kirim', 'lainnya'],
  nursery: ['nursery', 'kirim', 'tampung', 'gudang', 'lainnya'],
  crew: ['nursery', 'scan', 'gudang', 'beranda', 'lainnya'],
  exdas: ['tugas', 'peta', 'scan', 'kirim', 'lainnya'],
  bumdes: ['tugas', 'peta', 'scan', 'kirim', 'lainnya'],
  viewer: ['beranda', 'peta', 'nursery', 'ba', 'lainnya'],
};
const MORE = {
  admin: ['nursery', 'tampung', 'gudang', 'ba', 'scan', 'admin', 'master', 'aturan', 'vendor', 'laporan', 'cetakpeta', 'cetak', 'akun'],
  spv: ['kirim', 'tampung', 'gudang', 'ba', 'aturan', 'vendor', 'laporan', 'cetakpeta', 'cetak', 'akun'],
  admrek: ['tugas', 'kirim', 'tampung', 'gudang', 'aturan', 'vendor', 'laporan', 'cetakpeta', 'cetak', 'akun'],
  suptend: ['nursery', 'kirim', 'tampung', 'gudang', 'aturan', 'vendor', 'laporan', 'cetakpeta', 'cetak', 'akun'],
  owner: ['beranda', 'tampung', 'ba', 'gudang', 'laporan', 'cetakpeta', 'cetak', 'akun'],
  nursery: ['beranda', 'ba', 'master', 'aturan', 'scan', 'akun'],
  crew: ['kirim', 'tampung', 'akun'],
  exdas: ['beranda', 'tampung', 'ba', 'vendor', 'akun'], bumdes: ['beranda', 'tampung', 'ba', 'vendor', 'akun'],
  viewer: ['kirim', 'tampung', 'gudang', 'laporan', 'cetakpeta', 'akun'],
};
export const role = () => S.me?.role || 'none';
// job pending: pelimpahan tugas yang sedang aktif (tanggal hari ini di antara mulai–sampai, belum dicabut)
export const delegAktif = d => !d.dicabut_at && d.mulai <= G.today() && G.today() <= d.sampai;
export const delegKe = (uid = S.me?.id) => (S.delegasi || []).filter(d => d.ke === uid && delegAktif(d) && S.profMap[d.dari]?.aktif !== false);
export const delegDari = uid => (S.delegasi || []).find(d => d.dari === uid && delegAktif(d));
export const roles = () => [...new Set([role(), ...delegKe().map(d => S.profMap[d.dari]?.role).filter(Boolean)])];
export const isRole = (...r) => roles().some(x => r.includes(x));
const menuMain = () => MENU[role()] || [];
const menuMore = () => { const m = menuMain(); return [...new Set([...(MORE[role()] || []), ...roles().slice(1).flatMap(x => [...(MENU[x] || []), ...(MORE[x] || [])])])].filter(k => k !== 'lainnya' && !m.includes(k)); };

// ---------- shell ----------
function shell(title, sub, body) {
  const r = role(); const cur = (location.hash.slice(1).split('/')[0]) || menuMain()[0];
  const badges = countBadges();
  const tabs = menuMain().map(k => `<a href="#${k}" class="${cur === k || (k === 'lainnya' && menuMore().includes(cur)) ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${LBL[k]}${badges[k] ? `<span class="badge">${badges[k]}</span>` : ''}</a>`).join('');
  app.className = '';
  app.innerHTML = `<header class="top"><div class="logo"><img src="img/logo.svg" alt="PT Hamparan Mulya"></div><div class="t"><b>${esc(title)}</b><span>${esc(sub || (S.me ? S.me.nama + ' · ' + G.ROLE_LBL[r] : ''))}</span></div>${S.me ? (() => { const n = (S.notif || []).filter(x => x.user_id === S.me.id && !x.dibaca_at).length; return `<a href="#notif" class="bell" aria-label="Notifikasi${n ? ', ' + n + ' baru' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>${n ? `<span class="badge">${n}</span>` : ''}</a>`; })() : ''}<span class="net" id="net">Online</span></header><main id="main">${viewing() ? `<div class="alert warn" style="position:sticky;top:0;z-index:20;margin-bottom:12px;display:flex;gap:10px;align-items:center"><div style="flex:1">Melihat sebagai <b>${esc(S.me.nama)}</b> · ${esc(G.ROLE_LBL[S.me.role] || S.me.role)}<br><span class="small">Hanya melihat, tidak bisa menyimpan.</span></div><button class="btn sm" id="vaOut">Keluar</button></div>` : ''}${S.me && delegKe().length ? `<a class="alert" href="#akun" style="display:block;margin-bottom:12px;text-decoration:none;color:inherit">Job pending: Anda memegang tugas ${delegKe().map(d => `<b>for ${esc(G.ROLE_LBL[S.profMap[d.dari]?.role] || '')}</b> (${esc(S.profMap[d.dari]?.nama || '')}) s/d ${tgl(d.sampai)}`).join(', ')}.</a>` : ''}${G.SIM ? `<div class="alert warn" style="margin-bottom:12px">Mode uji coba: tanggal sistem ${tgl(G.today())} (dimajukan ${G.SIM} hari).</div>` : ''}${body}</main><nav class="tabs">${tabs}</nav>`;
  netState(isOnline());
  const vo = document.getElementById('vaOut'); if (vo) vo.addEventListener('click', () => { setViewAs(null); derive(); location.hash = '#lainnya'; route(); });
  return $('#main');
}
function countBadges() {
  const r = role(), b = {};
  if (!S.ready || !S.me) return b;
  const t = tugasList().length; if (t) b.tugas = t;
  if (isRole('admin', 'nursery')) { const n = L.sulamDemand().filter(o => o.kurang > 0).length + L.tanamDemand().length + L.tanamDemand('sulam').filter(m => m.pio + m.sis > m.sent.pio + m.sent.sis).length; if (n) b.kirim = n; }
  if (isRole('owner', 'exdas', 'bumdes', 'admin')) { const k = S.kirim.filter(x => x.status === 'dikirim' && seesBlok(S.blokMap[x.blok_id])).length + (S.kirim_mat || []).filter(x => x.status === 'dikirim' && seesBlok(S.blokMap[x.blok_id])).length; if (k) b.kirim = (b.kirim || 0) + k; }
  if (isRole('admin', 'nursery')) { const m = L.matDemand().filter(x => x.kurang > 0).length; if (m) b.kirim = (b.kirim || 0) + m; }
  if (isRole('admin', 'nursery')) { const k = (S.kembali || []).filter(x => x.status === 'dikirim').length + (S.kirim_mat || []).filter(x => x.kembali_at && !x.sisa_at).length; if (k) b.tampung = k; }
  if (isRole('suptend')) { const a = S.periode.filter(p => p.status === 'menunggu_persetujuan').length; if (a) b.tugas = (b.tugas || 0); }
  if (isRole('admin', 'spv', 'suptend')) { const n = ajuanMenunggu().length; if (n) b.tugas = (b.tugas || 0) + n; }
  return b;
}
// ExDAS hanya BA ExDAS (TEWEH), BUMDES hanya BA BUMDES
export function seesBA(a) { if (!a) return false; const r = role(); if (a.blok_id && !seesBlok(S.blokMap[a.blok_id])) return false; if (r === 'exdas') return a.unit === 'TEWEH'; if (r === 'bumdes') return a.unit === 'BUMDES'; return true; }
export function seesBlok(b) { if (!b) return false; const r = role(); if (r === 'exdas') return b.layer === 'bastl' || !!b.asal_bastl; if (r === 'bumdes') return b.layer === 'perawatan'; return true; }

// ---------- login ----------
function renderLogin(msg = '') {
  app.className = '';
  const demo = SB.mode === 'demo';
  const demoUsers = demo ? (S.profiles || []).filter(p => p.email) : [];
  app.innerHTML = `<main style="max-width:420px;padding-top:calc(30px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card" style="text-align:center;background:#fff"><img src="img/logo.svg" alt="PT Hamparan Mulya" style="width:230px;max-width:80%"><p class="small" style="color:#444;margin:8px 0 0">Web GIS Reklamasi &amp; Nursery</p></div>
    <form class="card stack" id="lf" novalidate><h1>Masuk</h1>
      <label class="f" for="le">Email<input id="le" type="email" autocomplete="username" inputmode="email" required></label>
      <label class="f" for="lp">Kata sandi<input id="lp" type="password" autocomplete="current-password" ${demo ? '' : 'required'}></label>
      <p class="err" id="lerr" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
      <button class="btn block" type="submit">Masuk</button>
      <button type="button" class="btn ghost block" id="lForgot">Lupa kata sandi?</button></form>
    <div class="card stack"><h2 style="margin:0">Tim lapangan</h2><p class="small" style="margin:0">Tenaga harian yang membantu inspeksi GL atau penyulaman vendor tidak perlu login. Scan QR yang ditampilkan di HP GL (inspeksi) atau HP petugas vendor (sulam). Satu tombol untuk keduanya. Scan QR "Tambah anggota" yang ditampilkan di HP GL.</p><button type="button" class="btn block" id="lTim">Ikut tim (scan QR)</button></div>
    <p class="small muted" style="text-align:center;margin:0"><span id="appV"></span> · <a href="#" id="lUpd">Perbarui aplikasi</a></p>
    ${demo ? `<div class="card stack"><h3>Mode demo</h3><p class="note">Data hanya tersimpan di HP ini. Pilih akun:</p><div class="list">${demoUsers.map(p => `<button class="item" data-demo="${esc(p.email)}" style="text-align:left;font:inherit;width:100%"><div class="grow"><b>${esc(p.nama)}</b><span>${esc(G.ROLE_LBL[p.role])}</span></div></button>`).join('')}</div></div>` : ''}
  </div></main>`;
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault(); const em = $('#le').value.trim(), pw = $('#lp').value; const er = $('#lerr');
    if (!em) { er.textContent = 'Isi email.'; er.hidden = false; return; }
    if (!pw && !demo) { er.textContent = 'Isi kata sandi.'; er.hidden = false; return; }
    try { await SB.login(em, pw); await boot(); } catch (x) { const c = x.body?.error_code || x.body?.code || ''; er.textContent = x.net ? 'Tidak ada koneksi internet.' : c === 'invalid_credentials' ? 'Email atau kata sandi salah.' : c === 'email_not_confirmed' ? 'Email belum dikonfirmasi. Admin perlu mencentang Auto Confirm User saat membuat akun.' : `Gagal masuk: ${x.message}${c ? ' (' + c + ')' : ''} [${x.status}]`; er.hidden = false; }
  });
  $$('[data-demo]').forEach(b => b.addEventListener('click', async () => { await SB.login(b.dataset.demo, ''); await boot(); }));
  $('#lForgot').addEventListener('click', () => forgotSheet($('#le').value.trim()));
  $('#lTim').addEventListener('click', async () => { const sm = await import('./sulamtim.js'); sm.mulaiTim(app); });
  appVersi(); $('#lUpd').addEventListener('click', e => { e.preventDefault(); perbaruiApp(); });
}
const APP_URL = () => location.origin + location.pathname;
// versi aplikasi yang tersimpan di HP + paksa ambil versi terbaru (butuh sinyal)
export function appVersi() { try { caches.keys().then(ks => { const v = ks.filter(k => /^hm-v\d+$/.test(k)).sort().pop(); const el = document.getElementById('appV'); if (el) el.textContent = 'Versi ' + (v ? v.replace('hm-', '') : 'web'); }); } catch (e) {} }
export async function perbaruiApp() {
  if (!navigator.onLine) return toast('Perbarui aplikasi butuh sinyal.');
  if (!(await confirmSheet('Ambil versi aplikasi terbaru? Data yang belum terkirim tetap aman di HP.', 'Perbarui'))) return;
  try { const regs = await navigator.serviceWorker?.getRegistrations?.() || []; await Promise.all(regs.map(r => r.unregister())); const ks = await caches.keys(); await Promise.all(ks.filter(k => k !== 'hm-tiles').map(k => caches.delete(k))); } catch (e) {}
  location.reload();
}
function forgotSheet(em0 = '') {
  sheet(`<form class="stack" id="fg"><h2>Lupa kata sandi</h2><p class="small" style="margin:0">Masukkan email akun Anda. Link untuk membuat kata sandi baru dikirim ke email tersebut dan berlaku 1 jam.</p>
    <label class="f" for="fgE">Email<input id="fgE" type="email" inputmode="email" autocomplete="username" value="${esc(em0)}" required></label>
    <p class="err" id="fgErr" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Kirim link</button></div></form>`, (box, close) => {
    box.querySelector('#fg').addEventListener('submit', async e => {
      e.preventDefault(); const em = box.querySelector('#fgE').value.trim(), er = box.querySelector('#fgErr'), bt = box.querySelector('button[type=submit]');
      if (!/^\S+@\S+\.\S+$/.test(em)) { er.textContent = 'Email tidak valid.'; er.hidden = false; return; }
      bt.disabled = true;
      try { await SB.recover(em, APP_URL()); close(); sheet(`<div class="stack"><h2>Cek email Anda</h2><p style="margin:0">Jika <b>${esc(em)}</b> terdaftar, link untuk membuat kata sandi baru sudah dikirim. Periksa juga folder <b>Spam</b>. Email bisa butuh beberapa menit: <b>jangan minta link lagi</b> sebelum email ini masuk, karena link lama otomatis batal. Ketuk link di email yang paling baru, satu kali saja.</p><button class="btn block" data-close>Mengerti</button></div>`); }
      catch (x) { bt.disabled = false; er.textContent = x.net ? 'Tidak ada koneksi internet.' : x.status === 429 ? 'Terlalu sering meminta link. Tunggu beberapa menit lalu coba lagi.' : 'Gagal mengirim: ' + x.message; er.hidden = false; }
    });
  });
}
// halaman buat kata sandi baru (dari link email lupa kata sandi)
function renderSetPassword() {
  app.className = '';
  app.innerHTML = `<main style="max-width:420px;padding-top:calc(30px + env(safe-area-inset-top,0px))"><div class="stack">
    <div class="card" style="text-align:center;background:#fff"><img src="img/logo.svg" alt="PT Hamparan Mulya" style="width:200px;max-width:70%"></div>
    <form class="card stack" id="sp"><h1>Buat kata sandi baru</h1><p class="small" style="margin:0">Akun: <b>${esc(SB.user()?.email || '')}</b></p>
      <label class="f" for="sp1">Kata sandi baru <small>minimal 8 karakter</small><input id="sp1" type="password" autocomplete="new-password" required></label>
      <label class="f" for="sp2">Ulangi kata sandi baru<input id="sp2" type="password" autocomplete="new-password" required></label>
      <p class="err" id="spErr" hidden></p><button class="btn block" type="submit">Simpan kata sandi</button></form></div></main>`;
  $('#sp').addEventListener('submit', async e => {
    e.preventDefault(); const a = $('#sp1').value, b = $('#sp2').value, er = $('#spErr'), fail = m => { er.textContent = m; er.hidden = false; };
    if (a.length < 8) return fail('Kata sandi minimal 8 karakter.'); if (a !== b) return fail('Kedua kata sandi tidak sama.');
    try { await SB.setPassword(a); toast('Kata sandi baru tersimpan.'); location.hash = ''; await boot(); }
    catch (x) { fail(x.net ? 'Tidak ada koneksi internet.' : /same|different/i.test(x.message) ? 'Kata sandi baru harus berbeda dari yang lama.' : /weak|short/i.test(x.message) ? 'Kata sandi terlalu lemah. Pakai kombinasi huruf dan angka.' : x.message); }
  });
}

// ---------- tag QR bibit sulam BUMDES ----------
// Rotasi perawatan yang paketnya berisi sulam: setiap bibit sulam dipasangi tag QR, discan, dan dicatat jenisnya.
// Closing terkunci sampai semua bibit sulam yang diterima di blok sudah ditag (atau sisanya dikembalikan ke nursery).
// Pengecualian per rotasi: pp.tanpa_tag (mis. HRP-01–05 rotasi berjalan Des 2026; mulai rotasi berikutnya wajib tag).
export const tagWajib = p => !!p && p.tipe === 'rotasi' && G.paketItems(p).includes('sulam') && !p.pp?.tanpa_tag;
export function tagSulam(b, p) {
  const st = L.stokTampung(b.id), belum = Object.values(st).reduce((a, n) => a + n, 0), jalan = L.dalamKirim(b.id).reduce((a, k) => a + k.n, 0);
  const sudah = S.tag_event.filter(e => e.periode_id === p.id && e.tipe === 'sulam' && e.jenis).length;
  return { st, belum, jalan, sudah, kunci: tagWajib(p) && (belum > 0 || jalan > 0) };
}

// ---------- daftar tugas per peran ----------
export function tugasList() {
  const r = role(), out = [];
  if (!S.ready) return out;
  for (const b of S.blok) {
    if (!seesBlok(b) || b.layer === 'berhasil') continue;
    const p = L.aktif(b.id);
    if (isRole('spv') && b.layer === 'bastl' && !b.nama) { out.push({ b, p: null, t: 'Beri nama blok BASTL', k: 'warn' }); continue; }
    if (isRole('spv') && b.layer === 'bastl' && b.nama && !L.periodes(b.id).length && !S.minta.some(m => m.blok_id === b.id)) { out.push({ b, p: null, t: 'Mulai penanaman', k: 'idle' }); continue; }
    if (isRole('spv') && !p && b.layer === 'perawatan') { const ri = L.rotasiInfo(b); if (ri && ri.dleft <= 30) out.push({ b, p: null, t: `Buka rotasi perawatan (jatuh tempo ${tgl(ri.next)})`, k: ri.dleft < 0 ? 'bad' : 'warn' }); }
    if (isRole('suptend')) {
      if (b.layer === 'bastl' && !b.nama) continue;
      if (p && p.status === 'menunggu_persetujuan') out.push({ b, p, t: 'Setujui dan terbitkan BA', k: 'warn' });
      if (p && p.status === 'pp_diajukan') out.push({ b, p, t: 'Setujui BA Penyelesaian Pekerjaan', k: 'warn' });
    }
    if (isRole(...VERIF) && mintaSelesai(p)) out.push({ b, p, t: 'Vendor minta penyelesaian: terima semua bibit & bahan / batalkan', k: 'warn' });
    if (isRole('spv', 'suptend') && !isRole('owner', 'admin') && p && p.tipe === 'rotasi' && p.status === 'siap_inspeksi' && !p.pp?.gl_ok) out.push({ b, p, t: 'Periksa penyelesaian perawatan BUMDES (setujui / batalkan)', k: 'warn' });
    if ((isRole('owner') || isRole('admin')) && p && p.status === 'cek_sulam') out.push({ b, p, t: 'Cek hasil sulam vendor (OK sulam)', k: 'warn' });
    if ((isRole('spv') || isRole('admin')) && p && p.status === 'menunggu_spv') out.push({ b, p, t: 'Setujui BA (SPV)', k: 'warn' });
    if ((isRole('owner') || isRole('admin')) && p && p.status === 'ajukan_ba' && p.tipe === 'cek1') out.push({ b, p, t: 'Ajukan BA Keberhasilan Penilaian', k: 'warn' });
    if ((isRole('exdas') || isRole('bumdes') || isRole('owner')) && S.kirim.some(k => k.blok_id === b.id && k.status === 'dikirim')) { const ks = S.kirim.filter(k => k.blok_id === b.id && k.status === 'dikirim'); out.push({ b, p, t: `Terima kiriman bibit: ${ks.map(k => (S.jenisMap[k.jenis]?.nama || k.jenis) + ' ' + fmt(k.n)).join(', ')}`, k: 'warn', href: '#kirim' }); }
    if ((isRole('exdas') || isRole('bumdes') || isRole('owner')) && (S.kirim_mat || []).some(k => k.blok_id === b.id && k.status === 'dikirim')) { const ks = S.kirim_mat.filter(k => k.blok_id === b.id && k.status === 'dikirim'); out.push({ b, p, t: `Terima material: ${ks.map(k => k.barang + ' ' + fmt(k.n, 1)).join(', ')}`, k: 'warn', href: '#kirim' }); }
    if (isRole('owner') || isRole('admin')) {
      if (p && p.tipe === 'rotasi' && p.status === 'siap_inspeksi' && !p.pp?.gl_ok) out.push({ b, p, t: 'Periksa penyelesaian perawatan BUMDES (setujui / batalkan)', k: 'warn' });
      else if (p && (['siap_inspeksi', 'verifikasi'].includes(p.status) || (p.tipe === 'retensi' && p.hasil?.v2 && p.status === 'pelaksanaan'))) { const lk = L.lockInfo(p); out.push({ b, p, t: (p.status === 'verifikasi' ? 'Verifikasi tag GL' : p.tipe === 'retensi' ? 'Inspeksi retensi' : 'Inspeksi') + (lk ? ` · mulai ${tgl(lk.until)}` : ' · siap'), k: lk ? 'idle' : 'pend' }); }
      if (p && p.status === 'inspeksi') out.push({ b, p, t: 'Inspeksi sedang berjalan', k: 'pend' });
    }
    if (isRole('exdas') || isRole('bumdes')) {
      if (b.layer === 'bastl' && !b.nama) continue;
      if (isRole('exdas') && b.layer !== 'bastl') continue; // blok yang sudah diserahkan ke BUMDES: riwayat saja
      if (!p && b.layer === 'perawatan') continue; // rotasi dibuka SPV / Suptend
      if (!p) continue;
      if (p.status === 'pelaksanaan') { const ret = L.retensiInfo(p); out.push({ b, p, t: p.tipe === 'cek1' ? `Penanaman berjalan · ${fmt(progresTanam(b)?.pct || 0, 0)}%` : p.tipe === 'retensi' ? (ret?.v2 ? `Sulam ${L.openBlok(b.id).length} tanaman mati · inspeksi retensi ${ret.left > 0 ? tgl(ret.until) : 'segera'}` : ret && ret.left > 0 ? `Retensi dimulai ${tgl(ret.until)}` : 'Retensi berjalan') : `Perawatan berjalan · ${fmt(L.progresRawat(p)?.pct || 0, 0)}%`, k: ret && ret.left > 0 ? 'idle' : 'pend' }); }
      if (p.status === 'pelaksanaan' && isRole('bumdes') && tagWajib(p)) { const ts = tagSulam(b, p); if (ts.belum) out.push({ b, p, t: `Pasang tag QR, scan, dan catat jenis bibit sulam: ${fmt(ts.belum)} bibit belum ditag`, k: 'warn', keep: true }); }
      if (p.status === 'ajukan_ba' && p.tipe === 'retensi' && isRole('exdas')) out.push({ b, p, t: 'Ajukan BA Keberhasilan Penilaian Retensi', k: 'warn' });
      if (p.status === 'sulam_gl') out.push({ b, p, t: p.hasil?.v2 || p.hasil?.v3 ? `Sulam ${L.openBlok(b.id).length} tanaman mati` : `Sulam ${L.openGL(p).length} tag GL`, k: 'bad' });
    }
  }
  // tugas blok perawatan: yang paling lama tidak dirawat di atas (urutan tugas lain tetap)
  const ix = out.map((x, i) => x.b.layer === 'perawatan' ? i : -1).filter(i => i >= 0), pr = ix.map(i => out[i]).sort((a, c) => rotKey(a.b).localeCompare(rotKey(c.b)));
  ix.forEach((i, j) => { out[i] = pr[j]; });
  return out;
}
// progres penanaman blok BASTL: bibit tertanam (diterima di lapangan − dikembalikan − afkir/mati di penampungan) dibanding kebutuhan FG + sisipan
export function progresTanam(b) {
  const c1 = b && b.layer === 'bastl' ? L.periodes(b.id).filter(p => p.tipe === 'cek1') : []; if (!c1.length) return null;
  const jalan = c1.some(p => p.status === 'pelaksanaan'); // setelah vendor menyatakan selesai: jumlah tertanam = kebutuhan aktual (100%)
  const n = G.needs(b.ha), fg = j => S.jenisMap[j]?.tipe === 'pionir' || String(S.jenisMap[j]?.kelompok || '').toLowerCase() === 'pionir', today = G.today();
  // bibit yang diterima hari ini belum dihitung tertanam (ditanam esok harinya); yang diterima sebelum hari ini dianggap sudah tertanam
  const T = { f: 0, s: 0 }, H = { f: 0, s: 0 }, R = { f: 0, s: 0 }; const k_ = j => fg(j) ? 'f' : 's';
  S.kirim.filter(k => k.blok_id === b.id && k.status !== 'batal').forEach(k => { const t = k_(k.jenis), v = Number(k.n);
    if (k.status === 'diterima' && G.tglWIB(k.diterima_at) < today) T[t] += v; else if (k.status === 'diterima') H[t] += v; R[t] += v; });
  (S.kembali || []).filter(k => k.blok_id === b.id).forEach(k => { const t = k_(k.jenis); T[t] -= Number(k.n); R[t] -= Number(k.n); });
  (S.tampung_log || []).filter(l => l.blok_id === b.id && l.tipe !== 'tanam').forEach(l => { const t = k_(l.jenis); T[t] -= Number(l.n); R[t] -= Number(l.n); });
  const lap = { f: 0, s: 0 }; (S.tampung_log || []).filter(l => l.blok_id === b.id && l.tipe === 'tanam').forEach(l => { lap[k_(l.jenis)] += Number(l.n); });
  const f = Math.max(0, T.f), s = Math.max(0, T.s), hari = H.f + H.s;
  if (!jalan) { const useLap = lap.f + lap.s > 0, af = useLap ? lap.f : Math.max(0, T.f + H.f), as = useLap ? lap.s : Math.max(0, T.s + H.s); return { pct: 100, f: af, s: as, tf: af, ts: as, tot: af + as, target: af + as, selesai: true }; }
  // kebutuhan = rencana standar, atau total bibit yang diminta/dikirim bila lebih banyak
  const tf = Math.max(n.pio, R.f), ts = Math.max(n.sis, R.s), target = tf + ts, done = Math.min(f, tf) + Math.min(s, ts);
  return { pct: target ? Math.min(100, done / target * 100) : 0, f, s, tf, ts, tot: f + s, target, hari };
}
const rawatBar = pr => `<div class="row between small"><b>Progres perawatan</b><b>${fmt(pr.pct, 0)}%</b></div><div class="bar" style="margin:4px 0"><span style="width:${pr.pct}%;background:var(--pend,#4F86C6)"></span></div><p class="small muted" style="margin:0">${!(pr.parts || []).length ? 'Paket rotasi ini tanpa material; progres dari pekerjaan di lapangan.' : pr.parts.map(x => pr.selesai ? `Selesai · ${x.lbl} terpakai ${fmt(x.used, 1)} ${x.sat}` : `${x.lbl} terpakai ${fmt(x.used, 1)} dari ${fmt(x.need, 1)} ${x.sat} (${x.kel === 'npk' ? G.STD.npkRawatG + ' g/pohon' : G.STD.roundup + ' L/Ha'})${x.hari ? ` · diterima hari ini ${fmt(x.hari, 1)} ${x.sat}, dihitung mulai besok` : ''}`).join('<br>')}</p>`;
const rotAktif = b => { const ps = L.periodes(b.id).filter(p => p.tipe === 'rotasi'); return ps.find(p => p.status === 'pelaksanaan') || null; };
const progBar = pr => `<div class="row between small"><b>Progres penanaman</b><b>${fmt(pr.pct, 0)}%</b></div><div class="bar" style="margin:4px 0"><span style="width:${pr.pct}%;background:var(--tanam,#8E44AD)"></span></div><p class="small muted" style="margin:0">Tertanam ${fmt(pr.tot)} dari ${fmt(pr.target)} bibit · FG ${fmt(pr.f)}/${fmt(pr.tf)} · sisipan ${fmt(pr.s)}/${fmt(pr.ts)}${pr.hari ? `<br>Diterima hari ini ${fmt(pr.hari)} bibit: dihitung tertanam mulai besok.` : ''}</p>`;
// kunci urut perawatan: tanggal rotasi terakhir (belum pernah = paling atas)
const rotKey = b => String(b.tgl_rotasi_terakhir || '0000-00-00').slice(0, 10);
const urutBlok = list => list.slice().sort((a, b) => { const la = a.layer === 'perawatan' ? 0 : 1, lb = b.layer === 'perawatan' ? 0 : 1;
  return la - lb || (la === 0 ? rotKey(a).localeCompare(rotKey(b)) : 0) || G.blokName(a).localeCompare(G.blokName(b), 'id', { numeric: true }); });

// ---------- beranda (atasan & admin) ----------
function renderNotif() {
  const list = (S.notif || []).filter(x => x.user_id === S.me.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  shell('Notifikasi', null, `<div class="card stack">${list.length ? `<div class="list">${list.map(n => `<a class="item${n.dibaca_at ? '' : ' notif-new'}" href="${esc(n.href || '#notif')}"><div class="grow"><b>${esc(n.judul)}</b><span>${esc(n.isi || '')}</span><span class="muted">${tgl(n.at)} ${jam(n.at)}</span></div>${n.dibaca_at ? '' : '<span class="pill s-pend">Baru</span>'}</a>`).join('')}</div>` : '<p class="muted small" style="margin:0">Belum ada notifikasi.</p>'}</div>`);
  const now = new Date().toISOString(); list.filter(n => !n.dibaca_at).forEach(n => upd('notif', { id: n.id }, { dibaca_at: now }).catch(() => {}));
}
function renderBeranda() {
  // vendor (Exdas / Bumdes) hanya melihat pekerjaannya sendiri; akun lain melihat semua
  const own = role() === 'exdas' || role() === 'bumdes' ? role() : null, mineP = p => !own || p.vendor === own;
  const per = S.blok.filter(b => b.layer === 'perawatan' && seesBlok(b)), bs = S.blok.filter(b => b.layer === 'bastl' && seesBlok(b)), bh = S.blok.filter(b => b.layer === 'berhasil');
  const sum = a => a.reduce((s, b) => s + Number(b.ha), 0);
  const late = own === 'exdas' ? [] : per.filter(b => { const r = L.rotasiInfo(b); return r && !r.perk && r.dleft < 0; });
  const thn = String(tahunSel()), done = S.periode.filter(p => p.status === 'selesai' && p.pct != null && mineP(p) && seesBlok(S.blokMap[p.blok_id]) && (G.tglWIB(p.approved_at || p.vendor_selesai_at || p.mulai_at || p.created_at) || '').slice(0, 4) === thn);
  const avg = done.length ? done.reduce((s, p) => s + Number(p.pct), 0) / done.length : null;
  const ready = L.readyStock(); const tr = Object.values(ready).reduce((a, b) => a + b, 0);
  const wait = S.periode.filter(p => p.status === 'menunggu_persetujuan' && mineP(p) && seesBlok(S.blokMap[p.blok_id]));
  const el = shell('Beranda', null, `<div class="stack">
    <div class="tiles">
      ${own !== 'exdas' ? `<div class="tile"><span>Luas dalam perawatan</span><b>${fmt(sum(per), 2)} Ha</b><span>${per.length} blok</span></div>` : ''}
      ${own !== 'bumdes' ? `<div class="tile"><span>BASTL ${[...new Set(bs.map(b => b.tahun).filter(Boolean))].sort().join(' & ') || ''}</span><b>${fmt(sum(bs), 2)} Ha</b><span>${bs.length} petak</span></div>` : ''}
      <div class="tile"><span>Rata-rata keberhasilan</span><b>${avg == null ? '–' : fmt(avg, 1) + '%'}</b><span>${done.length} BA keberhasilan ${thn}</span></div>
      ${own ? '' : `<div class="tile"><span>Bibit siap kirim</span><b>${fmt(tr)}</b><span>cukup umur di BST</span></div>`}
    </div>
    ${dashHtml(seesBlok, { tanam: own !== 'bumdes', rawat: own !== 'exdas', own, laporan: menuMore().includes('laporan') })}
    <div class="card stack"><h2>Perlu perhatian</h2>
      ${wait.map(p => `<a class="item" href="#blok/${esc(p.blok_id)}"><div class="grow"><b>${esc(G.blokName(S.blokMap[p.blok_id]))}</b><span>${G.TIPE_LBL[p.tipe]} · hasil ${fmt(p.pct, 2)}%</span></div><span class="pill s-warn">Menunggu persetujuan</span></a>`).join('')}
      ${late.map(b => `<a class="item" href="#blok/${esc(b.id)}"><div class="grow"><b>${esc(b.nama)}</b><span>Rotasi jatuh tempo ${tgl(L.rotasiInfo(b).next)}</span></div><span class="pill s-bad">Lewat jadwal</span></a>`).join('')}
      ${!wait.length && !late.length ? '<p class="muted small" style="margin:0">Tidak ada yang mendesak.</p>' : ''}
    </div>
    ${own ? `<p class="note">Menampilkan pekerjaan ${own === 'exdas' ? 'Exdas (penanaman)' : 'Bumdes (perawatan)'} saja.</p>` : `<p class="note">Reklamasi berhasil penilaian: ${bh.length} blok, ${fmt(sum(bh), 2)} Ha (tampilan peta saja).</p>`}</div>`);
  void el; bindDash(renderBeranda);
}

// ---------- tugas ----------
function renderTugas() {
  // pekerjaan yang sedang berjalan (penanaman / perawatan / retensi) tampil paling atas untuk semua akun, lengkap dengan progresnya
  const jalan = S.blok.filter(b => seesBlok(b) && L.aktif(b.id)?.status === 'pelaksanaan').map(b => { const p = L.aktif(b.id), pr = p.tipe === 'cek1' ? progresTanam(b) : p.tipe === 'rotasi' ? L.progresRawat(p) : null, ret = p.tipe === 'retensi' ? L.retensiInfo(p) : null;
    return { b, p, pr, t: p.tipe === 'cek1' ? 'Penanaman' : p.tipe === 'rotasi' ? `Perawatan rotasi ${p.nomor || ''}` : ret && ret.left > 0 ? `Retensi dimulai ${tgl(ret.until)}` : 'Retensi' }; })
    .sort((a, c) => (a.pr ? a.pr.pct : 101) - (c.pr ? c.pr.pct : 101));
  const list = tugasList().filter(x => !(x.p && x.p.status === 'pelaksanaan') || mintaSelesai(x.p) || x.keep); const r = role();
  const mine = urutBlok(S.blok.filter(b => seesBlok(b) && b.layer !== 'berhasil' && (b.layer !== 'bastl' || b.nama)));
  shell('Tugas', null, `<div class="stack">
    ${setujuCard()}${approveCard()}
    ${jalan.length ? `<div class="card stack"><div class="row between"><h2>Sedang berjalan</h2><span class="small muted">${jalan.length} blok</span></div><div class="list">${jalan.map(x => `<a class="item" href="#blok/${esc(x.b.id)}"><div class="grow"><b>${esc(G.blokName(x.b))} <span class="muted small">${fmt(x.b.ha, 2)} Ha</span></b><span>${esc(x.t)}${x.pr ? ` · ${x.p.tipe === 'rotasi' ? `NPK ${fmt(x.pr.used, 1)}/${fmt(x.pr.need, 1)} kg` : `${fmt(x.pr.tot)}/${fmt(x.pr.target)} bibit`}` : ''}</span>${x.pr ? `<div class="bar" style="margin-top:5px"><span style="width:${x.pr.pct}%;background:${x.p.tipe === 'rotasi' ? 'var(--pend,#4F86C6)' : 'var(--tanam,#8E44AD)'}"></span></div>` : ''}</div><span class="pill ${x.p.tipe === 'cek1' ? 's-tanam' : 's-pend'}">${x.pr ? fmt(x.pr.pct, 0) + '%' : 'berjalan'}</span></a>`).join('')}</div></div>` : ''}
    <div class="list">${list.length ? list.map(x => `<a class="item" href="${x.href || '#blok/' + esc(x.b.id)}"><div class="grow"><b>${esc(G.blokName(x.b))} <span class="muted small">${fmt(x.b.ha, 2)} Ha</span></b><span>${esc(x.t)}</span></div><span class="pill s-${x.k}">${x.p ? esc(G.STATUS_LBL[x.p.status]) : 'Jadwal'}</span></a>`).join('') : '<div class="card"><p class="muted" style="margin:0">Tidak ada tugas saat ini.</p></div>'}</div>
    <div class="card stack"><div class="row between"><h2>${isRole('exdas') || isRole('bumdes') ? 'Blok saya' : 'Semua blok kerja'}</h2><span class="small muted">${mine.length}</span></div>
      <input id="tq" placeholder="Cari nama blok" aria-label="Cari blok">
      <div class="list" id="tl">${mine.map(b => blokItem(b)).join('')}</div></div></div>`);
  bindPaksa(renderTugas); bindAjuan(renderTugas);
  $('#tq').addEventListener('input', e => { const q = e.target.value.toLowerCase(); $('#tl').innerHTML = mine.filter(b => G.blokName(b).toLowerCase().includes(q) || (b.kode_bastl || '').toLowerCase().includes(q)).map(blokItem).join(''); });
}
const blokItem = b => { const s = L.blokStatus(b); return `<a class="item" href="#blok/${esc(b.id)}"><div class="grow"><b>${esc(G.blokName(b))}</b><span>${fmt(b.ha, 2)} Ha · ${b.layer === 'bastl' ? esc(b.kode_bastl) : esc(b.pit || '')}${b.layer === 'perawatan' ? ` · dirawat ${b.tgl_rotasi_terakhir ? tgl(b.tgl_rotasi_terakhir) : 'belum pernah'}` : ''}${(pr => pr && !pr.selesai ? ` · tertanam ${fmt(pr.pct, 0)}%` : '')(progresTanam(b))}${(pr => pr ? ` · rotasi ${fmt(pr.pct, 0)}%` : '')(b.layer === 'perawatan' ? L.progresRawat(rotAktif(b)) : null)}</span></div><span class="pill s-${s.k}">${esc(s.t)}</span></a>`; };

// ---------- peta ----------
const COL = { ok: '#2F8A57', warn: '#D99A1B', bad: '#C8452F', pend: '#4F86C6', idle: '#B49A6A', done: '#9AA59D', tanam: '#8E44AD' };
let mapState = null;
function renderPeta() {
  const el = shell('Peta reklamasi', null, `<div class="stack"><div class="map" id="map"></div>
    <div class="legend"><span><i class="sw" style="background:${COL.ok}"></i>Terjadwal</span><span><i class="sw" style="background:${COL.warn}"></i>Segera / menunggu</span><span><i class="sw" style="background:${COL.bad}"></i>Lewat jadwal</span><span><i class="sw" style="background:${COL.tanam}"></i>Penanaman berjalan</span><span><i class="sw" style="background:${COL.pend}"></i>Dalam pekerjaan</span><span><i class="sw" style="background:${COL.idle}"></i>BASTL siap tanam</span><span><i class="sw" style="background:${COL.done}"></i>Berhasil penilaian</span><span><i class="sw" style="background:#E0473B;border-radius:50%"></i>Tag GL</span><span><i class="sw" style="background:#F2C230;border-radius:50%"></i>Tag vendor</span></div>${menuMore().includes('cetakpeta') ? '<a class="btn ghost block" href="#cetakpeta" style="margin-top:8px">Cetak peta (layout PT HM)</a>' : ''}
    <div id="pdet"></div></div>`);
  const map = newMap($('#map'));
  const groups = {};
  const vis = S.blok.filter(seesBlok);
  vis.forEach(b => {
    const s = L.blokStatus(b);
    const lay = window.L.geoJSON(b.geom, { style: { color: '#fff', weight: 1.2, fillColor: COL[s.k] || '#999', fillOpacity: b.layer === 'berhasil' ? .35 : .55 } });
    lay.on('click', () => showBlokSheet(b.id));
    lay.bindTooltip(esc(G.blokName(b)), { permanent: false, direction: 'center', className: 'lbl-blok' });
    const g = groups[b.layer] = groups[b.layer] || window.L.featureGroup(); lay.addTo(g);
  });
  // label nama blok permanen saat diperbesar
  const lblG = window.L.layerGroup(); vis.forEach(b => { const lp = G.labelPt(b.geom); if (lp) window.L.marker(lp, { interactive: false, keyboard: false, icon: window.L.divIcon({ className: 'blk-lbl sm', html: `<span>${esc(b.nama || G.blokName(b))}</span>`, iconSize: [0, 0] }) }).addTo(lblG); });
  const lblZ = () => { if (map.getZoom() >= 16) { if (!map.hasLayer(lblG)) lblG.addTo(map); } else if (map.hasLayer(lblG)) map.removeLayer(lblG); }; map.on('zoomend', lblZ); setTimeout(lblZ, 0);
  const names = { berhasil: 'Reklamasi berhasil', perawatan: 'Perawatan BUMDES', bastl: 'BASTL (penanaman)' };
  const ov = {}; Object.entries(groups).forEach(([k, g]) => { g.addTo(map); ov[names[k]] = g; });
  const tg = window.L.layerGroup();
  S.tag.filter(t => t.lat && seesBlok(S.blokMap[t.blok_id]) && t.status !== 'closed').forEach(t => window.L.circleMarker([t.lat, t.lon], { radius: 5, color: '#fff', weight: 1, fillColor: t.sumber === 'gl' ? '#E0473B' : '#F2C230', fillOpacity: 1 }).on('click', () => tagSheet(t.id)).addTo(tg));
  tg.addTo(map); ov['Tag terbuka'] = tg;
  const nur = window.L.featureGroup(); S.bedengan.forEach(b => window.L.geoJSON(b.geom, { style: { color: '#333', weight: .6, fillColor: '#A9D08E', fillOpacity: .8 } }).addTo(nur)); nur.addTo(map); ov['Nursery'] = nur;
  Object.entries(ov).forEach(([k, l]) => map._lc.addOverlay(l, k));
  const all = window.L.featureGroup(Object.values(groups));
  if (mapState) map.setView(mapState.c, mapState.z); else if (all.getLayers().length) map.fitBounds(all.getBounds(), { padding: [10, 10] });
  map.on('moveend', () => { mapState = { c: map.getCenter(), z: map.getZoom() }; });
  locateControl(map);
  void el;
}
// ---------- tingkat kehijauan (arsip per ortho) ----------
function hijauBlokCard(b) {
  const rows = hijauRows(b.id); if (!rows.length) return '';
  const last = hijauLast(b.id), col = v => v >= 70 ? 'var(--ok)' : v >= 40 ? 'var(--warn)' : 'var(--bad)';
  const prev = rows.filter(x => x !== last).slice(-1)[0];
  return `<div class="card stack"><div class="row between"><h2>Tingkat kehijauan</h2>${last ? `<b style="font-size:22px;color:${col(last.pct)}">${fmt(last.pct, 1)}%</b>` : ''}</div>
    <p class="small muted" style="margin:0">% luas blok yang tampak hijau pada ortho drone${last ? ` · terakhir ${tgl(last.tanggal)}` : ''}${last && prev ? ` · ${last.pct >= prev.pct ? '▲' : '▼'} ${fmt(Math.abs(last.pct - prev.pct), 1)} poin dari ${tgl(prev.tanggal)}` : ''}</p>
    <div class="stack" style="gap:6px">${rows.slice().reverse().map(x => `<div><div class="row between small"><span>${tgl(x.tanggal)} · ortho utama</span><b>${fmt(x.pct, 1)}%</b></div><div class="bar"><span style="width:${Math.min(100, x.pct)}%;background:${col(x.pct)}"></span></div></div>`).join('')}</div>
    <p class="note" style="margin:0">Perkiraan dari foto drone biasa (RGB): LCC dan gulma ikut terhitung hijau. Bandingkan antar-tanggal untuk melihat perkembangan.</p></div>`;
}
function hijauAuto() {
  if (!isRole('admin') || viewing() || hijauRunning() || !orthoBelum().length) return;
  let pill = document.getElementById('hjPill'); if (!pill) { pill = document.createElement('div'); pill.id = 'hjPill'; pill.className = 'hj-pill'; document.body.appendChild(pill); }
  pill.textContent = 'Menghitung % hijau ortho utama…';
  autoHijau((x, i, n) => { pill.textContent = `Menghitung % hijau ortho utama ${tgl(x.o.tanggal)}: ${i}/${n} blok`; })
    .then(n => { pill.remove(); if (n) { toast(`% hijau ortho utama tersimpan untuk ${n} blok.`, 4000); route(); } })
    .catch(() => { pill.remove(); });
}
function showBlokSheet(id) {
  const b = S.blokMap[id]; const s = L.blokStatus(b);
  sheet(`<div class="stack"><div class="row between"><div><div class="eyebrow">${b.layer === 'bastl' ? `BASTL ${b.tahun || ''} · ExDAS` : b.layer === 'perawatan' ? 'Perawatan · ' + esc(b.pit || '') : 'Reklamasi berhasil'}</div><h2>${esc(G.blokName(b))}</h2></div><span class="pill s-${s.k}">${esc(s.t)}</span></div>
    <dl class="kv"><dt>Luas</dt><dd>${fmt(b.ha, 2)} Ha</dd>${(pr => pr ? `<dt>Progres perawatan</dt><dd><b>${fmt(pr.pct, 0)}%</b> <small class="muted">${(pr.parts || []).length ? '(' + pr.parts.map(x => `${x.lbl} ${fmt(x.used, 1)}/${fmt(x.need, 1)} ${x.sat}`).join(' · ') + ')' : ''}</small></dd>` : '')(b.layer === 'perawatan' ? L.progresRawat(rotAktif(b)) : null)}${(pr => pr ? `<dt>Progres tanam</dt><dd><b>${fmt(pr.pct, 0)}%</b> <small class="muted">(${pr.selesai ? `selesai · ${fmt(pr.tot)} bibit` : `${fmt(pr.tot)}/${fmt(pr.target)} bibit`})</small></dd>` : '')(progresTanam(b))}${(h => h ? `<dt>% hijau</dt><dd>${fmt(h.pct, 1)}% <small class="muted">(${tgl(h.tanggal)})</small></dd>` : '')(hijauLast(b.id))}${b.kode_bastl ? `<dt>Kode BASTL</dt><dd>${esc(b.kode_bastl)}</dd>` : ''}${b.no_bastl ? `<dt>No. BASTL</dt><dd>${esc(b.no_bastl)}</dd>` : ''}${b.layer === 'berhasil' ? `<dt>Tahun reklamasi</dt><dd>${esc(b.tahun || '')}</dd>` : ''}</dl>
    <div class="grid2"><button class="btn ghost" data-close>Tutup</button>${b.layer !== 'berhasil' ? `<a class="btn" href="#blok/${esc(b.id)}">Buka blok</a>` : '<span></span>'}</div></div>`, (box, close) => { box.querySelectorAll('a').forEach(a => a.addEventListener('click', close)); });
}

// ---------- detail blok ----------
// jumlah tag di blok yang disulam sejak inspeksi terakhir ditutup
function sulamSejak(p) { const t0 = p.hasil?.gl?.at || p.mulai_at; return new Set(S.tag_event.filter(e => e.tipe === 'sulam' && e.at >= t0 && S.tag.find(t => t.id === e.tag_id)?.blok_id === p.blok_id).map(e => e.tag_id)).size; }
function renderBlok(id) {
  const b = S.blokMap[id]; if (!b || !seesBlok(b)) { shell('Blok', '', '<p class="muted">Blok tidak ditemukan atau bukan bagian pekerjaan akun ini.</p>'); return; }
  const r = role(); const p = L.aktif(id); const st = L.blokStatus(b);
  const ri = L.rotasiInfo(b); const n = G.needs(b.ha); const stok = L.stokTampung(id); const dk = L.dalamKirim(id);
  const plist = L.periodes(id); const tags = L.tags(id);
  let act = '';
  // --- admin: beri nama BASTL ---
  // blok dari SHP sudah bernama: SPV memulai penanaman (permintaan bibit ke nursery + pekerjaan ExDAS)
  if (b.layer === 'bastl' && b.nama && !L.periodes(b.id).length && !S.minta.some(m => m.blok_id === b.id)) {
    act += (isRole('admin') || isRole('spv') || isRole('suptend')) ? `<div class="card stack"><h2>Mulai penanaman</h2><p class="small" style="margin:0">Luas ${fmt(b.ha, 2)} Ha · bibit ${fmt(n.pio)} FG + ${fmt(n.sis)} sisipan.</p><p class="note" style="margin:0">Setelah dimulai, permintaan bibit langsung masuk ke nursery dan pekerjaan ExDAS dimulai.</p><button class="btn block" id="bStart">Mulai penanaman ${esc(b.nama)}</button></div>` : '<div class="alert">Blok ini belum dimulai oleh SPV.</div>';
  }
  if (b.layer === 'bastl' && !b.nama) {
    act += (isRole('admin') || isRole('spv')) ? `<div class="card stack"><h2>Beri nama blok</h2><p class="note">Melanjutkan urutan terakhir blok. Setelah disimpan, permintaan bibit penanaman langsung masuk ke nursery dan pekerjaan ExDAS dimulai.</p><div class="row" style="flex-wrap:nowrap"><input id="bnm" value="${esc(nextHRP())}" aria-label="Nama blok"><button class="btn" id="bnmOk">Simpan</button></div></div>` : '<div class="alert">Petak ini belum diberi nama oleh administrator.</div>';
  }
  // --- vendor ---
  // Suptend / SPV boleh mengaktifkan rotasi perawatan (tindakan vendor lainnya tetap milik BUMDES)
  // job dibuka oleh SPV / Suptend / admin; vendor (ExDAS, BUMDES) tidak boleh membuka job sendiri
  const rotStart = !p && b.layer === 'perawatan' && (isRole('admin', 'suptend', 'spv'));
  if ((isRole('exdas') && b.layer === 'bastl') || (isRole('bumdes') && b.layer === 'perawatan') || isRole('admin') || rotStart) {
    if (!p && b.layer === 'perawatan') {
      const no = L.selesai(id, 'rotasi').length + 1;
      act += `<div class="card stack"><h2>Rotasi perawatan ${no}</h2><p class="small" style="margin:0">Jadwal: ${tgl(ri?.next)} · kegiatan ${ri?.kegiatan || '–'} + NPK ${G.STD.npkRawatG} g/pohon (${fmt(G.needs(b.ha).npkRawat, 1)} kg) + sulam.</p>${rotStart ? '<button class="btn block" id="vStart">Mulai perawatan</button>' : '<p class="note" style="margin:0">Rotasi dibuka oleh SPV atau Suptend. Pekerjaan dimulai setelah blok dibuka.</p>'}</div>`;
    }
    if (p && (p.status === 'sulam_gl' || (p.status === 'pelaksanaan' && p.tipe !== 'cek1'))) act += sulamPanel(b, p);
    if (p && p.status === 'pelaksanaan') {
      if (p.tipe === 'cek1') {
        const tot = Object.values(stok).reduce((a, x) => a + x, 0), mjalan = (S.kirim_mat || []).filter(k => k.blok_id === b.id && k.status === 'dikirim').length;
        act += `<div class="card stack"><h2>Penanaman ExDAS</h2>${(pr => pr ? progBar(pr) : '')(progresTanam(b))}<p class="small" style="margin:0">Bibit diterima di lapangan (blok ini): <b>${fmt(tot)}</b>${dk.length ? ` · ${fmt(dk.reduce((a, k) => a + k.n, 0))} dalam pengiriman` : ''}.</p>${isRole('exdas') && !isRole('admin') && !p.kirim_selesai ? '<p class="note" style="margin:0">Tombol penyelesaian muncul setelah GL menyatakan semua bibit dan bahan sudah terkirim di lapangan.</p>' : `<button class="btn block" id="vLapor" ${tot > 0 && !dk.length && !mjalan && !mintaSelesai(p) ? '' : 'disabled'}>${p.kirim_selesai ? 'Penanaman selesai · buat BA Penyelesaian Pekerjaan' : mintaSelesai(p) ? 'Penyelesaian diajukan · menunggu pemeriksaan' : 'Ajukan penyelesaian pekerjaan'}</button><p class="note" style="margin:0">Isi jumlah tertanam, unggah 4 foto (pengajiran, pupuk kandang di lubang tanam, penanaman, penaburan LCC), lalu kirim BA PP ke Suptend. Peta blok terlampir otomatis.</p>`}${dk.length || mjalan ? `<p class="note">Terima dulu semua kiriman ${dk.length && mjalan ? 'bibit dan bahan' : dk.length ? 'bibit' : 'bahan'}.</p>` : !tot ? '<p class="note">Menunggu bibit dari nursery.</p>' : !p.kirim_selesai ? (mintaSelesai(p) ? '<p class="note"><b>Menunggu pemeriksaan</b> GL Nursery, GL, SPV atau Suptend: terima semua bibit &amp; bahan atau batalkan.</p>' : '<p class="note">Pengiriman bibit &amp; bahan belum dinyatakan selesai. Bila penanaman sudah selesai, tekan <b>Ajukan penyelesaian pekerjaan</b>; GL Nursery, GL, SPV atau Suptend akan memeriksa pengiriman.</p>') : ''}</div>`;
      } else if (p.tipe === 'retensi' && p.hasil?.v2) {
        const ret = L.retensiInfo(p), ob = L.openBlok(b.id);
        act += `<div class="card stack"><h2>Retensi ExDAS · sulam tanaman mati</h2><p class="small" style="margin:0">Sulam semua tanaman mati hasil penilaian penyelesaian pekerjaan, lalu scan tag yang sama. Belum disulam: <b>${ob.length}</b>.</p><div class="alert ${ret.left > 0 ? '' : 'warn'}">Inspeksi retensi GL ${ret.left > 0 ? `mulai <b>${tgl(ret.until)}</b> (${ret.left} hari lagi)` : '<b>sudah bisa dilakukan</b>'}. Tanaman mati yang belum disulam saat inspeksi tetap dihitung mati.</div><a class="btn ghost block" href="#scan">Scan sulam</a></div>`;
      } else if (L.retensiInfo(p)?.left > 0) {
        const ret = L.retensiInfo(p);
        act += `<div class="card stack"><h2>Retensi ExDAS</h2><div class="alert">Retensi dimulai <b>${tgl(ret.until)}</b> (${ret.left} hari lagi), 3 bulan setelah BA Keberhasilan Penilaian. Setelah itu ExDAS merawat, memasang tag pada tanaman mati, menyulam, lalu menyatakan retensi selesai.</div></div>`;
      } else {
        const ov = L.openVendor(p); const ret = null; const rot = p.tipe === 'rotasi', ts = rot ? tagSulam(b, p) : null;
        if (rot) act += mintaSulamCard(b);
        act += `<div class="card stack"><h2>${p.tipe === 'retensi' ? 'Retensi ExDAS' : 'Perawatan rotasi ' + p.nomor}</h2>
          <p class="small" style="margin:0">${rot ? 'Sulam tanaman mati sambil memasang tag di ajir: tekan + Pasang tag, scan tag, lalu pilih bibit yang disulam. Tag yang belum disulam' : 'Tandai setiap tanaman mati dengan tag, sulam, lalu scan tag yang sama. Tag vendor belum disulam'}: <b>${ov.length}</b>.</p>
          ${rot && tagWajib(p) ? `<div class="alert ${ts.kunci ? 'warn' : 'ok'}"><b>Tag QR bibit sulam</b> · ${fmt(ts.sudah)} bibit sudah ditag &amp; disulam di rotasi ini.${ts.belum ? `<br>Masih <b>${fmt(ts.belum)}</b> bibit sulam di penampungan belum ditag: ${Object.entries(ts.st).map(([j, n]) => `${esc(S.jenisMap?.[j]?.nama || j)} ${fmt(n)}`).join(', ')}. Pasang tag di ajir setiap bibit yang ditanam, scan, lalu pilih jenisnya. Sisa yang tidak ditanam di sini dicatat lewat tombol di bawah.` : ''}${ts.jalan ? `<br>${fmt(ts.jalan)} bibit sulam masih dalam pengiriman: terima dulu kirimannya.` : ''}</div>` : rot && p.pp?.tanpa_tag ? `<p class="note" style="margin:0">Rotasi ini <b>tanpa tag QR</b>${p.pp.tanpa_tag.alasan ? ': ' + esc(p.pp.tanpa_tag.alasan) : ''}. Bisa langsung closing; mulai rotasi berikutnya bibit sulam wajib ditag.</p>` : ''}
          ${rot && ts.belum && isRole('admin', 'owner', 'exdas', 'bumdes') ? '<button class="btn ghost block" id="kbBtn2">Catat sisa bibit (kembali / dipakai di tempat lain)</button>' : ''}
          <div class="grid2"><button class="btn ghost" id="vTag">${rot ? '+ Pasang tag & sulam' : '+ Tag tanaman mati'}</button><a class="btn ghost" href="#scan">Scan sulam</a></div>
          <button class="btn block" id="vDone" ${ov.length || (ret && ret.left > 0) || ts?.kunci ? 'disabled' : ''}>${p.tipe === 'retensi' ? 'Retensi selesai' : 'Perawatan selesai'}</button>
          ${ov.length ? '<p class="note">Terkunci: masih ada tag vendor yang belum disulam.</p>' : ts?.kunci ? '<p class="note">Terkunci: semua bibit sulam harus ditag dulu (atau sisanya dikembalikan ke nursery).</p>' : ret && ret.left > 0 ? `<p class="note">Retensi berakhir ${tgl(ret.until)} (${ret.left} hari lagi).</p>` : ''}</div>`;
      }
    }
    if (p && p.status === 'ajukan_ba' && p.tipe === 'retensi') {
      act += `<div class="card stack"><h2>Ajukan BA Keberhasilan Penilaian Retensi</h2><p class="small" style="margin:0">Hasil inspeksi retensi ${fmt(p.pct, 2)}% (≥ ${G.STD.ambang}%) dan semua tag GL sudah disulam.</p><button class="btn block" id="vAjukan" ${isRole('exdas') || isRole('admin') ? '' : 'disabled'}>Ajukan BA KPR ke Suptend</button></div>`;
    }
    if (p && p.status === 'sulam_gl' && p.hasil?.v3) {
      const og = L.openBlok(b.id);
      act += `<div class="card stack"><h2>Sulam tanaman mati (${og.length})</h2><p class="small" style="margin:0">Hasil inspeksi ${p.tipe === 'cek1' ? 'penanaman' : 'retensi'}: hidup ${fmt(p.pct, 2)}%. Sulam semua tanaman mati di titik tag lalu scan tag yang sama. ${G.lulusTanam(p) ? `Setelah semua disulam, tim inspeksi mengecek, lalu SPV dan Suptend menyetujui BA ${p.tipe === 'cek1' ? '(termin 1 · 75%)' : '(termin 2 · 25%)'}.` : ''}</p>${G.lulusTanam(p) ? '' : `<div class="alert warn">Hidup di bawah <b>${G.STD.ambang}%</b>: BA dan termin 1 belum bisa diproses. Setelah semua disulam, GL menginspeksi ulang ${G.RULE.umurSulam} hari setelah sulam terakhir.</div>`}<a class="btn ghost block" href="#scan">Scan sulam</a><button class="btn block" id="vSulamDone" ${og.length ? 'disabled' : ''}>Konfirmasi sulam selesai</button>${og.length ? '<p class="note">Terkunci: masih ada tanaman mati yang belum disulam.</p>' : ''}</div>`;
    } else if (p && p.status === 'sulam_gl' && p.hasil?.v2) {
      const og = L.openBlok(b.id), sudahBA = !!p.hasil?.ba_id;
      act += `<div class="card stack"><h2>Sulam tanaman mati (${og.length})</h2><p class="small" style="margin:0">${sudahBA ? 'BA Penilaian Pekerjaan Retensi sudah terbit. Selesaikan sulam semua tanaman mati; setelah dikonfirmasi, termin pembayaran 25% siap ditagih dan blok diserahkan ke perawatan.' : `Hasil inspeksi retensi ${fmt(p.pct, 2)}% (di bawah ${G.STD.ambang}%). Sulam semua tanaman mati; inspeksi retensi diulang 2 minggu setelah sulam dikonfirmasi selesai.`}</p><a class="btn ghost block" href="#scan">Scan sulam</a><button class="btn block" id="vSulamDone" ${og.length ? 'disabled' : ''}>Konfirmasi sulam selesai</button>${og.length ? '<p class="note">Terkunci: masih ada tanaman mati yang belum disulam.</p>' : ''}</div>`;
    } else if (p && p.status === 'sulam_gl') {
      const og = L.openGL(p);
      act += `<div class="card stack"><h2>Sulam tag GL (${og.length})</h2><p class="small" style="margin:0">Semua tag GL wajib disulam lalu discan. ${!p.hasil?.final ? 'Setelah semua selesai, GL melakukan verifikasi.' : p.tipe === 'cek1' ? 'Setelah semua selesai, GL mengajukan BA Keberhasilan Penilaian.' : p.tipe === 'retensi' ? 'Setelah semua selesai, ExDAS mengajukan BA Keberhasilan Penilaian Retensi.' : 'Setelah semua selesai, BA menunggu persetujuan Suptend.'}</p><a class="btn ghost block" href="#scan">Scan sulam</a><button class="btn block" id="vSulamDone" ${og.length ? 'disabled' : ''}>${p.hasil?.final && p.tipe === 'retensi' ? 'Sulam selesai · ajukan BA KPR' : 'Konfirmasi sulam selesai'}</button>${og.length ? `<p class="note">Terkunci: ${og.length} tag GL belum disulam (${og.map(t => esc(t.id.slice(-6))).join(', ')}). Tombol aktif setelah semua tag discan sulam.</p>` : ''}</div>`;
    }
  }
  // --- GL owner ---
  const rawatCek = p && p.tipe === 'rotasi' && p.status === 'siap_inspeksi' && !p.pp?.gl_ok;
  if ((isRole('owner') || isRole('admin')) && p) {
    if (!rawatCek && (['siap_inspeksi', 'verifikasi'].includes(p.status) || (p.tipe === 'retensi' && p.hasil?.v2 && p.status === 'pelaksanaan'))) {
      const lk = L.lockInfo(p);
      act += `<div class="card stack"><h2>${p.status === 'verifikasi' ? 'Verifikasi tag GL' : 'Inspeksi ' + G.TIPE_LBL[p.tipe].toLowerCase()}</h2>${lk ? `<div class="alert warn">${esc(lk.why)}${lk.until ? ` Bisa dimulai ${tgl(lk.until)}.` : ''}</div>` : '<p class="small" style="margin:0">Sapu seluruh jalur. Jejak GPS direkam otomatis. Wajib 4 foto kegiatan.</p>'}<button class="btn block" id="gStart" ${lk ? 'disabled' : ''}>Mulai ${p.status === 'verifikasi' ? 'verifikasi' : 'inspeksi'}</button></div>`;
    }
    if (p.status === 'ajukan_ba' && p.tipe === 'cek1') act += `<div class="card stack"><h2>Ajukan BA Keberhasilan Penilaian</h2><p class="small" style="margin:0">Hasil Cek 1 ${fmt(p.pct, 2)}% (≥ ${G.STD.ambang}%) dan semua tag GL sudah disulam ExDAS. Lampiran: 4 foto inspeksi, peta jejak GPS, dan titik tag.</p><button class="btn block" id="gAjukan">Ajukan BA KP ke Suptend</button></div>`;
    if (p.status === 'inspeksi') { const s = S.sesi.find(x => x.periode_id === p.id && !x.selesai_at); act += `<div class="card stack"><h2>Sesi berjalan</h2><p class="small" style="margin:0">Oleh ${esc(nm(s?.oleh))} sejak ${tgl(s?.mulai_at)} ${jam(s?.mulai_at)}.</p><a class="btn block" href="#sesi/${s?.id}">Lanjutkan sesi</a></div>`; }
  }
  // penyelesaian perawatan BUMDES: GL memeriksa dulu (material, foto) lalu menyetujui atau membatalkan
  if (p && p.tipe === 'rotasi' && p.status === 'siap_inspeksi' && isRole('admin', 'spv', 'suptend', 'owner')) {
    const n0 = G.needs(b.ha), it = G.paketItems(p), parts = [...(it.includes('pupuk') ? [['npk', 'NPK', n0.npkRawat, 'kg']] : []), ...(it.includes('semprot') ? [['roundup', 'Round Up', n0.roundup, 'liter']] : [])].map(([kel, lbl, need, sat]) => {
      const used = (S.kirim_mat || []).filter(k => k.periode_id === p.id && k.kel === kel && k.status === 'diterima').reduce((a, k) => a + Number(k.n) - Number(k.sisa_at ? k.sisa || 0 : k.kembali_at ? k.kembali || 0 : 0), 0);
      const kirim = (S.kirim_mat || []).filter(k => k.periode_id === p.id && k.kel === kel && k.status === 'dikirim').reduce((a, k) => a + Number(k.n), 0);
      return { lbl, need, sat, used, kirim, pct: need ? used / need * 100 : 100 }; });
    const kurang = parts.filter(x => x.pct < 90), ok = p.pp?.gl_ok, bisaOk = isRole('owner', 'admin', 'spv', 'suptend') && !ok, bisaBatal = !S.sesi.some(s => s.periode_id === p.id);
    act += `<div class="card stack" style="border-left:4px solid var(${ok ? '--ok' : kurang.length ? '--bad' : '--warn'})"><div class="row between"><h2>Penyelesaian perawatan rotasi ${p.nomor}</h2>${ok ? '<span class="pill s-ok">Disetujui</span>' : '<span class="pill s-warn">Menunggu GL</span>'}</div>
      <p class="small" style="margin:0">Dinyatakan selesai oleh ${esc(nm(p.pp?.oleh))} · ${tgl(p.pp?.diajukan_at || p.vendor_selesai_at)} ${jam(p.pp?.diajukan_at || p.vendor_selesai_at)}</p>
      ${parts.length ? `<table class="tbl small"><tr><th>Material</th><th style="text-align:right">Diterima/terpakai</th><th style="text-align:right">Kebutuhan</th><th style="text-align:right">%</th></tr>${parts.map(x => `<tr><td>${x.lbl}</td><td style="text-align:right">${fmt(x.used, 1)} ${x.sat}${x.kirim ? `<br><small class="muted">+${fmt(x.kirim, 1)} masih dikirim</small>` : ''}</td><td style="text-align:right">${fmt(x.need, 1)} ${x.sat}</td><td style="text-align:right;${x.pct < 90 ? 'color:var(--bad);font-weight:700' : ''}">${fmt(x.pct, 0)}%</td></tr>`).join('')}</table>` : '<p class="small muted" style="margin:0">Paket rotasi ini tanpa material.</p>'}
      ${kurang.length ? `<div class="alert bad">Material belum lengkap: ${kurang.map(x => `${x.lbl} baru ${fmt(x.pct, 0)}%`).join(', ')}. Pertimbangkan <b>Batalkan penyelesaian</b> supaya BUMDES melanjutkan pekerjaan setelah material dikirim.</div>` : ''}
      ${ppFotos(p)}
      ${ok ? `<p class="small" style="margin:0">Disetujui ${esc(nm(ok.oleh))} · ${tgl(ok.at)} ${jam(ok.at)}${ok.catatan ? ' · ' + esc(ok.catatan) : ''}. GL dapat melanjutkan inspeksi.</p>` : ''}
      ${bisaOk || bisaBatal ? `<div class="grid2">${bisaBatal ? '<button class="btn ghost" id="rBatal" style="color:var(--bad);border-color:var(--bad)">Batalkan penyelesaian</button>' : '<span></span>'}${bisaOk ? '<button class="btn" id="rOk">Setujui penyelesaian</button>' : '<span></span>'}</div>` : ''}
      <p class="note" style="margin:0">Dibatalkan = rotasi kembali ke BUMDES (pelaksanaan); foto lama disimpan di riwayat dan BUMDES melapor selesai lagi setelah pekerjaan lengkap.</p></div>`;
  }
  if (p && p.tipe === 'rotasi' && p.status === 'pelaksanaan' && p.pp?.batal?.length) { const h = p.pp.batal[p.pp.batal.length - 1];
    act += `<div class="alert warn">Penyelesaian perawatan sebelumnya <b>dibatalkan</b> oleh ${esc(nm(h.oleh))} ${tgl(h.at)}. Alasan: ${esc(h.alasan)}. Lanjutkan pekerjaan sesuai paket, lalu tekan Perawatan selesai lagi.${(p.pp?.foto || []).some(Boolean) ? ' Foto sebelumnya tetap tersimpan dan otomatis terpasang saat melapor selesai.' : ''}</div>${(p.pp?.foto || []).some(Boolean) ? ppFotos(p) : ''}`; }
  act += ksBlokCard(p);
  if (b.layer === 'perawatan') act += paketCard(b, rotAktif(b));
  if (p) act += paksaCard(p, p.tipe === 'rotasi' && p.status === 'pelaksanaan' && tagSulam(b, p).kunci);
  // blok dibuka keliru: batalkan penanaman / rotasi perawatan selama belum ada kegiatan
  if (p && p.status === 'pelaksanaan' && ((p.tipe === 'cek1' && p.nomor === 1) || p.tipe === 'rotasi') && isRole('admin', 'spv', 'suptend'))
    act += `<div class="card stack"><button class="btn ghost block" id="bBatal" style="color:var(--bad);border-color:var(--bad)">Batalkan ${p.tipe === 'rotasi' ? 'rotasi perawatan ' + p.nomor : 'penanaman'}</button><p class="note" style="margin:0">Untuk blok yang dibuka keliru. Bisa dibatalkan selama belum ada kegiatan: ${p.tipe === 'rotasi' ? 'material belum dikirim' : 'bibit dan material belum dikirim'}, belum ada tag, foto selesai, atau BA.</p></div>`;
  act += bayarCard(b);
  // analisa penyelesaian penanaman + tombol batal (SPV / Suptend / admin) selama belum diinspeksi
  if (p && p.tipe === 'cek1' && ['pp_diajukan', 'siap_inspeksi'].includes(p.status) && isRole('admin', 'spv', 'suptend', 'owner')) {
    const an = analisaTanam(b, p, n), bisa = isRole('admin', 'spv', 'suptend') && !S.sesi.some(s => s.periode_id === p.id);
    act += `<div class="card stack" ${an.flags.length ? 'style="border-left:4px solid var(--bad)"' : ''}><h2>Analisa penyelesaian penanaman</h2>${an.html}${bisa ? '<button class="btn ghost block" id="aBatal" style="color:var(--bad);border-color:var(--bad)">Batalkan penyelesaian</button><p class="note" style="margin:0">Pekerjaan kembali ke vendor (pelaksanaan). Angka tertanam di BA PP dihapus' + (p.pp?.ba_id ? ', BA PP yang sudah terbit ditandai DIBATALKAN' : '') + '. Vendor bisa minta bibit lagi lalu menyelesaikan ulang.</p>' : ''}</div>`;
  }
  if (p && p.tipe === 'cek1' && p.status === 'pelaksanaan' && p.pp?.batal?.length) { const h = p.pp.batal[p.pp.batal.length - 1];
    act += `<div class="alert warn">Penyelesaian penanaman sebelumnya <b>dibatalkan</b> oleh ${esc(nm(h.oleh))} ${tgl(h.at)}. Alasan: ${esc(h.alasan)}. Lanjutkan penanaman sesuai rencana, lalu ajukan BA Penyelesaian Pekerjaan lagi.</div>`; }
  if (p && p.status === 'pp_diajukan') {
    act += `<div class="card stack"><h2>BA Penyelesaian Pekerjaan diajukan</h2><p class="small" style="margin:0">Dikirim ${tgl(p.pp?.diajukan_at)} ${jam(p.pp?.diajukan_at)}. Menunggu persetujuan Suptend. Setelah disetujui, GL owner menginspeksi penanaman ${G.mg(G.RULE.jedaCek1)} kemudian.</p>${ppFotos(p)}${isRole('suptend') ? '<button class="btn block" id="aPP">Setujui BA Penyelesaian Pekerjaan</button>' : ''}</div>`;
  }
  // alur Des 2026: tim inspeksi cek hasil sulam (satu tombol), lalu SPV menyetujui sebelum Suptend
  if (p && p.status === 'cek_sulam') {
    const ds = sulamSejak(p);
    act += `<div class="card stack"><h2>Cek hasil sulam</h2><p class="small" style="margin:0">Vendor menyatakan semua tanaman mati sudah disulam${p.hasil?.sulam_vendor ? ' (' + tgl(p.hasil.sulam_vendor.at) + ')' : ''}: <b>${fmt(ds)}</b> tag disulam sejak inspeksi. Tim inspeksi mengecek di lapangan; tag tidak perlu di-closing satu per satu.</p>${G.lulusTanam(p) ? '' : `<div class="alert warn">Hasil inspeksi terakhir ${fmt(p.pct, 2)}% (di bawah ${G.STD.ambang}%). Setelah OK, blok masuk <b>inspeksi ulang</b>, belum ke SPV.</div>`}${isRole('owner', 'admin') ? '<button class="btn block" id="gSulamOk">OK, semua sudah disulam</button>' : '<p class="note" style="margin:0">Menunggu tim inspeksi (GL).</p>'}</div>`;
  }
  if (p && p.status === 'menunggu_spv') {
    const rw = p.hasil?.rows?.[2];
    act += `<div class="card stack"><h2>Persetujuan SPV · ${p.tipe === 'cek1' ? 'BA Penilaian Penyelesaian Pekerjaan' : 'BA Penilaian Pekerjaan Retensi'}</h2><p class="small" style="margin:0">Tertanam ${fmt(rw?.r)} · mati <b>${fmt(rw?.m)}</b> (${fmt(rw?.r ? rw.m / rw.r * 100 : 0, 1)}%) · hidup ${fmt(p.pct, 2)}%. Semua tanaman mati sudah disulam${p.hasil?.sulam_ok ? ', dicek ' + esc(nm(p.hasil.sulam_ok.id)) + ' ' + tgl(p.hasil.sulam_ok.at) : ''}. Setelah SPV setuju, Suptend menyetujui dan BA terbit (${p.tipe === 'cek1' ? 'termin 1 · 75%' : 'termin 2 · 25%'}).</p>${G.lulusTanam(p) ? '' : `<div class="alert bad">Hidup di bawah ${G.STD.ambang}%: BA tidak bisa disetujui. Blok harus diinspeksi ulang.</div>`}${isRole('spv', 'admin') ? `<button class="btn block" id="sSetuju">${G.lulusTanam(p) ? 'Setujui (SPV)' : 'Kembalikan ke inspeksi ulang'}</button>` : '<p class="note" style="margin:0">Menunggu SPV Reklamasi.</p>'}</div>`;
  }
  if (isRole('suptend') && p && p.status === 'menunggu_persetujuan') {
    const v2 = p.vendor === 'exdas' && (p.tipe === 'cek1' || p.hasil?.v2), rw = p.hasil?.rows?.[2];
    act += `<div class="card stack"><h2>Persetujuan Suptend${v2 ? ' · ' + (p.tipe === 'cek1' ? 'BA Penilaian Penyelesaian Pekerjaan' : 'BA Penilaian Pekerjaan Retensi') : ''}</h2><p class="small" style="margin:0">${v2 ? `Tertanam ${fmt(rw?.r)} · mati <b>${fmt(rw?.m)}</b> (${fmt(rw?.r ? rw.m / rw.r * 100 : 0, 1)}%) · hidup ${fmt(p.pct, 2)}%. ${p.hasil?.v3 ? `Semua tanaman mati sudah disulam${p.hasil?.spv ? '; disetujui SPV ' + esc(nm(p.hasil.spv.id)) + ' ' + tgl(p.hasil.spv.at) : ''}. Setelah terbit, ${p.tipe === 'cek1' ? `termin 1 (75%) siap ditagih dan inspeksi retensi ${G.mg(G.RULE.jedaRetensi)} lagi.` : 'termin 2 (25%) siap ditagih.'}` : p.tipe === 'cek1' ? 'Setelah terbit, termin 75% siap ditagih dan vendor menyulam semua tanaman mati.' : 'Vendor tetap menyulam tanaman mati; termin 25% setelah sulam selesai.'}` : `Hasil ${fmt(p.pct, 2)}% (≥ ${G.STD.ambang}%). Semua tag GL sudah disulam vendor.`}${p.hasil?.diajukan ? ` Diajukan ${esc(nm(p.hasil.diajukan.id))} ${tgl(p.hasil.diajukan.at)}.` : ''}</p>${p.tipe === 'rotasi' && (p.pp?.foto || []).length ? `<p class="small" style="margin:0"><b>Foto kegiatan perawatan dari BUMDES</b> (masuk lampiran BA PP):</p>${ppFotos(p)}` : ''}<button class="btn block" id="aOk">Setujui dan terbitkan BA (tanda tangan elektronik)</button></div>`;
  }
  // --- admin input data lama perawatan ---
  if ((isRole('admin') || isRole('spv')) && b.layer === 'perawatan') {
    act += `<details class="card"><summary><b>Input manual admin</b></summary><div class="stack" style="margin-top:10px"><div class="grid2"><label class="f" for="aT">Tanggal closing BA tanam<input type="date" id="aT" value="${esc(b.tgl_tanam || '')}"></label><label class="f" for="aR">Realisasi rotasi terakhir<input type="date" id="aR" value="${esc(b.tgl_rotasi_terakhir || '')}"></label></div><button class="btn ghost" id="aSave">Simpan tanggal</button></div></details>`;
  }
  const bag = (b.bagian || []).filter(x => x.bastl || x.split); const bagH = bag.length && (bag.length > 1 || bag[0].split) ? `<dt>Bagian petak</dt><dd>${bag.map(x => `${esc(x.bastl || '–')}${x.split ? ' · split ' + esc(x.split) : ''} (${fmt(x.ha, 2)} Ha)`).join('<br>')}</dd>` : '';
  const info = `<dl class="kv"><dt>Luas</dt><dd>${fmt(b.ha, 2)} Ha</dd>${bagH}${b.kode_bastl ? `<dt>Kode BASTL</dt><dd class="mono">${esc(b.kode_bastl)}</dd>` : ''}${b.no_bastl ? `<dt>No. BASTL</dt><dd>${esc(b.no_bastl)}</dd>` : ''}
    ${ri ? `<dt>Tanggal tanam</dt><dd>${tgl(ri.tanam.tgl)}${ri.tanam.perkiraan ? ' *' : ''}</dd><dt>Umur</dt><dd>${fmt(ri.umur / 30.4)} bulan</dd><dt>Kegiatan</dt><dd>${ri.kegiatan}</dd><dt>Rotasi terakhir</dt><dd>${ri.last ? tgl(ri.last) : 'belum diisi'}</dd><dt>Rotasi berikutnya</dt><dd>${tgl(ri.next)}</dd>` : ''}</dl>${ri?.tanam.perkiraan ? '<p class="note">* Perkiraan dari bulan tanam di shapefile.</p>' : ''}`;
  const prT = progresTanam(b);
  const need = b.layer === 'bastl' ? `${prT?.selesai ? `<div class="sec"><div class="row between small"><b>Penanaman selesai</b><b>100%</b></div><p class="small muted" style="margin:2px 0 0">Tertanam aktual ${fmt(prT.tot)} bibit · FG ${fmt(prT.f)} · sisipan ${fmt(prT.s)}</p></div>` : ''}<div class="sec"><h3>Kebutuhan penanaman</h3><dl class="kv"><dt>Ajir & lubang</dt><dd>${fmt(n.lubang)}</dd><dt>Pupuk kandang ${G.STD.koheKg} kg/pohon</dt><dd>${fmt(n.pupuk)} kg · ${fmt(n.sakKohe)} sak</dd><dt>NPK ${G.STD.npkG} g/pohon</dt><dd>${fmt(n.npk, 1)} kg</dd><dt>FG / sisipan</dt><dd>${fmt(n.pio)} / ${fmt(n.sis)}</dd><dt>LCC ${G.STD.lcc} kg/Ha</dt><dd>${fmt(n.lcc)} kg</dd><dt>Perkiraan durasi</dt><dd>${n.hariKerja} hari</dd></dl></div>` : `<div class="sec"><h3>Kebutuhan per rotasi</h3><dl class="kv"><dt>Populasi</dt><dd>${fmt(G.STD.lubang * b.ha)} pohon</dd><dt>NPK ${G.STD.npkG} g/pohon</dt><dd>${fmt(G.STD.npk * b.ha, 1)} kg</dd></dl></div>`;
  const prR = b.layer === 'perawatan' ? L.progresRawat(rotAktif(b)) : null, rawatHtml = prR ? `<div class="sec">${rawatBar(prR)}</div>` : '';
  const stokHtml = Object.keys(stok).length || dk.length ? `<div class="sec"><div class="row between"><h3>Bibit di lapangan</h3>${kembaliDue(id) != null && Object.keys(stok).length ? `<span class="pill ${kembaliDue(id) < 0 ? 's-bad' : 's-warn'}">${kembaliDue(id) < 0 ? 'Lewat ' + (-kembaliDue(id)) + ' hari' : 'Kembalikan ≤ ' + kembaliDue(id) + ' hari'}</span>` : ''}</div><div class="chips">${Object.entries(stok).map(([k, v]) => `<span class="chip">${esc(S.jenisMap[k]?.nama || k)} ${fmt(v)}</span>`).join('')}${dk.map(k => `<span class="chip">dikirim: ${esc(S.jenisMap[k.jenis]?.nama)} ${fmt(k.n)}</span>`).join('')}</div>${Object.keys(stok).length && isRole('admin', 'owner', 'exdas', 'bumdes') ? '<button class="btn ghost block" id="kbBtn">Catat sisa bibit (kembali / dipakai di tempat lain)</button>' : ''}</div>` : '';
  const sisaLog = (S.tampung_log || []).filter(l => SISA_LBL[l.tipe] && (l.blok_id === id || l.tujuan === id));
  const sisaHtml = sisaLog.length ? `<div class="sec"><h3>Sisa bibit yang tidak kembali ke nursery</h3><ul class="small" style="margin:0;padding-left:18px">${sisaLog.map(l => `<li>${esc(sisaTeks(l))} <span class="muted">(${esc(nm(l.oleh))}, ${tgl(l.at)})</span></li>`).join('')}</ul></div>` : '';
  const mats = (S.kirim_mat || []).filter(k => k.blok_id === id);
  const matHtml = mats.length ? `<div class="sec"><h3>Material ke blok ini</h3><div class="chips">${mats.map(k => `<span class="chip">${esc(k.barang)} ${fmt(k.n, 1)} ${esc(S.barang.find(x => x.nama === k.barang)?.satuan || '')}${k.status === 'dikirim' ? ' · dalam pengiriman' : k.sisa_at ? (Number(k.sisa) ? ' · sisa ' + fmt(k.sisa, 1) + ' kembali' : ' · habis') : k.kembali_at ? ' · sisa ' + fmt(k.kembali, 1) + ' dikirim kembali' : ''}</span>`).join('')}</div>${mats.some(k => k.status === 'diterima' && !k.sisa_at && !k.kembali_at) && isRole('admin', 'owner', 'exdas', 'bumdes') ? '<button class="btn ghost block" id="kmBtn">Kembalikan sisa material ke gudang</button>' : ''}</div>` : '';
  const hist = plist.length ? `<div class="card stack"><h2>Riwayat pekerjaan</h2><div class="tbl"><table><thead><tr><th>Periode</th><th>Status</th><th class="r">Hasil</th><th>Tgl</th></tr></thead><tbody>${plist.slice().reverse().map(x => `<tr><td>${G.TIPE_LBL[x.tipe]}${x.tipe === 'rotasi' ? ' ' + x.nomor : ''}</td><td>${G.STATUS_LBL[x.status]}</td><td class="r">${x.pct != null ? fmt(x.pct, 2) + '%' : '–'}</td><td>${tgl(x.approved_at || x.vendor_selesai_at || x.mulai_at || x.created_at)}</td></tr>`).join('')}</tbody></table></div>${S.ba.filter(a => a.blok_id === id && seesBA(a)).map(a => `<a class="item" href="#ba/${a.id}"><div class="grow"><b>BA ${esc(a.jenis)} · ${esc(a.nomor)}</b><span>${tgl(a.created_at)}${a.scan_path ? ' · scan diunggah' : ''}</span></div></a>`).join('')}</div>` : '';
  shell(G.blokName(b), b.layer === 'bastl' ? 'BASTL · ' + (b.kode_bastl || '') : b.layer === 'perawatan' ? 'Perawatan BUMDES' : '', `<div class="stack">
    <div class="card"><div class="row between"><div><div class="eyebrow">${b.layer === 'bastl' ? `BASTL ${b.tahun || ''} · ExDAS` : b.layer === 'perawatan' ? 'Perawatan · ' + esc(b.pit || '') : 'Berhasil penilaian'}</div><h1>${esc(G.blokName(b))}</h1></div><span class="pill s-${st.k}">${esc(st.t)}</span></div><div class="sec" style="border:0;margin:0">${info}</div>${need}${rawatHtml}${stokHtml}${sisaHtml}${matHtml}</div>
    ${sulamProgresCard(b, p)}
    ${act}
    ${hijauBlokCard(b)}
    <div class="card stack"><div class="row between"><h2>Peta & tag</h2><span class="small muted">${tags.filter(t => t.status !== 'closed').length} terbuka · ${tags.length} total</span></div><div class="map short" id="bmap"></div><div class="legend"><span><i class="sw" style="background:#E0473B;border-radius:50%"></i>Tag GL mati</span><span><i class="sw" style="background:#F2C230;border-radius:50%"></i>Tag vendor mati</span><span><i class="sw" style="background:#4F86C6;border-radius:50%"></i>Disulam</span><span><i class="sw" style="background:#2F8A57;border-radius:50%"></i>Hidup / closed</span></div>
      <div class="list">${tags.slice().reverse().slice(0, 40).map(t => tagItem(t)).join('')}</div></div>
    ${hist}</div>`);
  // peta blok
  const map = newMap($('#bmap')); const gj = window.L.geoJSON(b.geom, { style: { color: '#fff', weight: 2, fillColor: COL[st.k] || '#888', fillOpacity: .25 } }).addTo(map);
  map.fitBounds(gj.getBounds(), { padding: [12, 12] });
  { const lp = G.labelPt(b.geom); if (lp) window.L.marker(lp, { interactive: false, keyboard: false, icon: window.L.divIcon({ className: 'blk-lbl', html: `<span>${esc(G.blokName(b))}<br><small>${fmt(b.ha, 2)} Ha</small></span>`, iconSize: [0, 0] }) }).addTo(map); }
  // tag per termin: termin 1 = mati di inspeksi penanaman (cek 1), termin 2 = mati di inspeksi retensi; bisa ditumpuk untuk analisa
  const perT = { 1: new Set(), 2: new Set() }; const pTipe = Object.fromEntries(plist.map(x => [x.id, x.tipe]));
  S.tag_event.filter(e => e.tipe === 'mati' && e.sesi_id && pTipe[e.periode_id]).forEach(e => { if (tags.some(t => t.id === e.tag_id)) perT[pTipe[e.periode_id] === 'cek1' ? 1 : 2]?.add(e.tag_id); });
  const adaT = perT[1].size && perT[2].size; let modeT = adaT ? (p?.tipe === 'retensi' ? '2' : '1') : 'semua';
  const lyT = window.L.layerGroup().addTo(map);
  const drawT = () => { lyT.clearLayers();
    tags.filter(t => t.lat).forEach(t => { const in1 = perT[1].has(t.id), in2 = perT[2].has(t.id);
      if (modeT === '1' && !in1) return; if (modeT === '2' && !in2) return;
      if (in2 && modeT !== '1') window.L.circleMarker([t.lat, t.lon], { radius: 10, color: '#7F77DD', weight: 3, fill: false, interactive: false }).addTo(lyT);
      window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: tagColor(t), fillOpacity: 1 }).bindTooltip(`${t.id}${in1 ? ' · T1' : ''}${in2 ? ' · T2' : ''}`).on('click', () => tagSheet(t.id)).addTo(lyT); });
    $$('[data-tmode]').forEach(x => x.classList.toggle('on', x.dataset.tmode === modeT)); };
  if (adaT) { const box = document.createElement('div'); box.className = 'seg'; box.style.margin = '0 0 6px'; box.innerHTML = `<button type="button" data-tmode="1">Termin 1 (${perT[1].size})</button><button type="button" data-tmode="2">Termin 2 (${perT[2].size})</button><button type="button" data-tmode="semua">Tumpuk keduanya</button>`;
    $('#bmap').before(box); box.querySelectorAll('[data-tmode]').forEach(x => x.addEventListener('click', () => { modeT = x.dataset.tmode; drawT(); }));
    const lg = document.createElement('p'); lg.className = 'small muted'; lg.style.margin = '4px 0 0'; lg.innerHTML = 'Titik = tag (warna = status sekarang). <span style="color:#7F77DD">◯</span> cincin ungu = mati lagi di termin 2.'; $('#bmap').after(lg); }
  drawT();
  locateControl(map);
  $$('[data-tag]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); tagSheet(a.dataset.tag); }));
  // aksi
  const on = (sel, fn) => { const x = $(sel); if (x) x.addEventListener('click', async () => { x.disabled = true; try { await fn(); } catch (e) { toast(e.message); } finally { x.disabled = false; } }); };
  if (p && $('#suBox')) bindSulam($('#suBox'), b, p, () => route());
  on('#bStart', async () => {
    if (!(await confirmSheet(`Mulai penanaman ${esc(b.nama)} (${fmt(b.ha, 2)} Ha)? Permintaan ${fmt(n.pio + n.sis)} bibit dikirim ke nursery.`, 'Mulai'))) return;
    await ins('minta', { id: uid(), blok_id: id, tipe: 'tanam', pio: n.pio, sis: n.sis });
    await ins('periode', { id: uid(), blok_id: id, tipe: 'cek1', nomor: 1, vendor: 'exdas', status: 'pelaksanaan', mulai_at: new Date().toISOString() });
    toast(`${b.nama} dimulai. Permintaan ${fmt(n.pio + n.sis)} bibit dikirim ke nursery.`); route();
  });
  on('#bnmOk', async () => {
    const v = $('#bnm').value.trim().toUpperCase(); if (!v) return toast('Isi nama blok.');
    if (S.blok.some(x => x.nama === v)) return toast(`Nama ${v} sudah dipakai.`);
    await upd('blok', { id }, { nama: v });
    await ins('minta', { id: uid(), blok_id: id, tipe: 'tanam', pio: n.pio, sis: n.sis });
    await ins('periode', { id: uid(), blok_id: id, tipe: 'cek1', nomor: 1, vendor: 'exdas', status: 'pelaksanaan', mulai_at: new Date().toISOString() });
    toast(`${v} tersimpan. Permintaan ${fmt(n.pio + n.sis)} bibit dikirim ke nursery.`); route();
  });
  on('#vStart', async () => { const no = L.selesai(id, 'rotasi').length + 1; await ins('periode', { id: uid(), blok_id: id, tipe: 'rotasi', nomor: no, vendor: 'bumdes', status: 'pelaksanaan', mulai_at: new Date().toISOString() }); toast('Perawatan dimulai.'); route(); });
  on('#bBatal', async () => {
    const apa = p.tipe === 'rotasi' ? 'rotasi perawatan ' + p.nomor : 'penanaman';
    const alasan = await new Promise(res => sheet(`<form class="stack" id="bbf"><h2>Batalkan ${apa}</h2><p class="small" style="margin:0">${esc(G.blokName(b))} kembali seperti sebelum dibuka${p.tipe === 'rotasi' ? '' : '; permintaan bibit ke nursery ikut dihapus'}. Pekerjaan tambahan dari paket rotasi ikut batal.</p><label class="f" for="bbA">Alasan pembatalan<input id="bbA" required placeholder="mis. salah pilih blok"></label><p class="err" id="bbE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Kembali</button><button class="btn bad" type="submit">Batalkan</button></div></form>`, (box, close) => {
      box.querySelector('#bbf').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#bbA').value.trim(); if (!v) return; close(); res(v); });
      const iv = setInterval(() => { if (!document.getElementById('bbf')) { clearInterval(iv); res(null); } }, 400);
    }));
    if (!alasan) return;
    try { await SB.rpc('batal_buka_blok', { p_periode: p.id, p_alasan: alasan }); }
    catch (x) { return toast(x.net ? 'Membatalkan butuh sinyal.' : x.message, 6000); }
    await loadAll().catch(() => {});
    const ids = S.profiles.filter(x => x.aktif !== false && x.id !== S.me.id && ['spv', 'suptend', p.vendor, ...(p.tipe === 'rotasi' ? [] : ['nursery'])].includes(x.role)).map(x => x.id);
    notify(ids, `${G.blokName(b)}: ${apa} dibatalkan`, `${S.me.nama}: ${alasan}`, '#blok/' + b.id).catch(() => {});
    toast(`${apa[0].toUpperCase() + apa.slice(1)} di ${G.blokName(b)} dibatalkan.`, 3500); route();
  });
  on('#rOk', async () => {
    const cat = await new Promise(res => sheet(`<form class="stack" id="rof"><h2>Setujui penyelesaian perawatan</h2><p class="small" style="margin:0">${esc(G.blokName(b))} rotasi ${p.nomor}. Setelah disetujui, GL melanjutkan inspeksi.</p><label class="f" for="roC">Catatan <small>opsional</small><input id="roC"></label><div class="grid2"><button type="button" class="btn ghost" data-close>Kembali</button><button class="btn" type="submit">Setujui</button></div></form>`, (box, close) => {
      box.querySelector('#rof').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#roC').value.trim(); close(); res({ v }); });
      const iv = setInterval(() => { if (!document.getElementById('rof')) { clearInterval(iv); res(null); } }, 400);
    }));
    if (!cat) return;
    try { await upd('periode', { id: p.id }, { pp: { ...(p.pp || {}), gl_ok: { oleh: S.me.id, at: new Date().toISOString(), catatan: cat.v || null } } }, { offline: false });
      notify(S.profiles.filter(x => x.aktif !== false && x.id !== S.me.id && ['bumdes', 'owner', 'spv', 'suptend'].includes(x.role)).map(x => x.id), `Penyelesaian perawatan ${G.blokName(b)} disetujui ${nm(S.me.id)}`, `Rotasi ${p.nomor}${cat.v ? ' · ' + cat.v : ''}`, '#blok/' + b.id).catch(() => {});
      toast('Penyelesaian disetujui. Inspeksi bisa dimulai.', 3000); route(); }
    catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message); }
  });
  on('#rBatal', async () => {
    const al = await new Promise(res => sheet(`<form class="stack" id="rbf"><h2>Batalkan penyelesaian perawatan</h2><p class="small" style="margin:0">${esc(G.blokName(b))} rotasi ${p.nomor} kembali ke BUMDES (pelaksanaan). Paket pekerjaan dan material yang sudah diterima tetap tercatat.</p><label class="f" for="rbA">Alasan <small>wajib, tampil ke BUMDES</small><textarea id="rbA" rows="3" placeholder="mis. Round Up belum dikirim, NPK baru 45%"></textarea></label><p class="err" id="rbE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Kembali</button><button class="btn" type="submit" style="background:var(--bad)">Batalkan</button></div></form>`, (box, close) => {
      box.querySelector('#rbf').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#rbA').value.trim(); if (!v) { const er = box.querySelector('#rbE'); er.textContent = 'Isi alasan.'; er.hidden = false; return; } close(); res(v); });
      const iv = setInterval(() => { if (!document.getElementById('rbf')) { clearInterval(iv); res(null); } }, 400);
    }));
    if (!al) return;
    try { await SB.rpc('batal_penyelesaian_rawat', { p_periode: p.id, p_alasan: al }); await loadAll().catch(() => {});
      notify(S.profiles.filter(x => x.aktif !== false && ['bumdes', 'spv', 'suptend', 'owner'].includes(x.role) && x.id !== S.me.id).map(x => x.id), `Penyelesaian perawatan ${G.blokName(b)} dibatalkan`, `Alasan: ${al}. Lanjutkan pekerjaan lalu tekan Perawatan selesai lagi.`, '#blok/' + b.id).catch(() => {});
      toast('Penyelesaian dibatalkan. Rotasi kembali ke BUMDES.', 3500); route(); }
    catch (x) { toast(x.net ? 'Membatalkan butuh sinyal.' : x.message, 5000); }
  });
  on('#vLapor', async () => laporTanam(b, p));
  on('#vTag', async () => { await vendorNewTag(b, p); route(); });
  on('#vMinta', async () => { const pio = Math.max(0, Math.floor(Number($('#mFG')?.value) || 0)), sis = Math.max(0, Math.floor(Number($('#mLK')?.value) || 0)); if (!pio && !sis) return toast('Isi jumlah FG atau lokal.'); try { await ins('minta', { id: uid(), blok_id: b.id, tipe: 'sulam', pio, sis }); toast('Permintaan dikirim ke nursery.'); route(); } catch (e) { toast(e.message, 5000); } });
  on('#vDone', async () => { if (p.tipe === 'rotasi') return laporTanam(b, p); if (!(await confirmSheet(`Nyatakan ${p.tipe === 'retensi' ? 'retensi' : 'perawatan'} di ${esc(G.blokName(b))} selesai? GL akan menerima tugas inspeksi ${G.RULE.umurSulam} hari setelah sulam terakhir.`))) return; await upd('periode', { id: p.id }, { status: 'siap_inspeksi' }); toast('Dilaporkan selesai. Tugas inspeksi masuk ke GL.'); route(); });
  const diajukan = () => ({ ...(p.hasil || {}), diajukan: { id: S.me.id, at: new Date().toISOString() } });
  on('#vSulamDone', async () => {
    if (p.hasil?.v3) { if (L.openBlok(b.id).length) return toast('Masih ada tanaman mati yang belum disulam.'); await upd('periode', { id: p.id }, { status: 'cek_sulam', hasil: { ...(p.hasil || {}), sulam_vendor: { id: S.me.id, at: new Date().toISOString() } } }); toast('Sulam dikonfirmasi. Tim inspeksi akan mengecek hasil sulam.', 3500); return route(); }
    if (p.hasil?.v2 && p.tipe === 'retensi') {
      if (p.hasil?.ba_id) { await upd('periode', { id: p.id }, { status: 'selesai' }); await upd('blok', { id: b.id }, { tgl_tanam: G.today(), layer: 'perawatan', asal_bastl: true }); toast('Sulam selesai. Termin 25% siap ditagih; blok diserahkan ke perawatan.', 3500); }
      else { await upd('periode', { id: p.id }, { status: 'siap_inspeksi' }); toast(`Sulam selesai. Inspeksi retensi ulang ${G.mg(G.RULE.jedaRetensi)} lagi.`, 3500); }
      return route();
    }
    const next = !p.hasil?.final ? 'verifikasi' : p.vendor === 'exdas' && p.tipe === 'cek1' ? 'ajukan_ba' : 'menunggu_persetujuan';
    await upd('periode', { id: p.id }, next === 'menunggu_persetujuan' && p.tipe === 'retensi' ? { status: next, hasil: diajukan() } : { status: next });
    toast(next === 'verifikasi' ? 'Sulam selesai. GL akan memverifikasi tag GL.' : next === 'ajukan_ba' ? 'Sulam selesai. GL tinggal mengajukan BA Keberhasilan Penilaian.' : p.tipe === 'retensi' ? 'BA KPR diajukan ke Suptend.' : 'Sulam selesai. Menunggu persetujuan Suptend.'); route();
  });
  // penanaman di bawah ambang: BA ditahan, blok kembali ke GL untuk inspeksi ulang (riwayat hasil sebelumnya disimpan)
  const inspeksiUlang = async () => {
    const me = { id: S.me.id, at: new Date().toISOString() }, h = { ...(p.hasil || {}) };
    h.ulang = [...(h.ulang || []), { pct: p.pct, rows: h.rows, sesi_id: h.sesi_id, sulam_vendor: h.sulam_vendor, sulam_ok: me }]; h.final = false; delete h.sulam_vendor; delete h.sulam_ok;
    await upd('periode', { id: p.id }, { status: 'siap_inspeksi', hasil: h });
    notify(S.profiles.filter(x => x.aktif !== false && ['owner', p.vendor].includes(x.role)).map(x => x.id), 'Inspeksi ulang penanaman', `${G.blokName(b)}: hidup ${fmt(p.pct, 2)}%, di bawah ${G.STD.ambang}%. Inspeksi ulang ${G.RULE.umurSulam} hari setelah sulam terakhir.`, '#blok/' + encodeURIComponent(b.id)).catch(() => {});
    toast(`Hasil sebelumnya di bawah ${G.STD.ambang}%. Blok masuk inspeksi ulang GL.`, 4000); route();
  };
  on('#gSulamOk', async () => {
    if (!G.lulusTanam(p)) { if (await confirmSheet(`Semua tanaman mati di ${esc(G.blokName(b))} sudah disulam vendor? Hasil inspeksi ${fmt(p.pct, 2)}% masih di bawah ${G.STD.ambang}%, jadi blok masuk <b>inspeksi ulang</b>, belum ke SPV.`, 'OK, sudah disulam')) await inspeksiUlang(); return; }
    if (!(await confirmSheet(`Semua tanaman mati di ${esc(G.blokName(b))} sudah disulam vendor? Pengajuan BA diteruskan ke SPV.`, 'OK, sudah disulam'))) return;
    const me = { id: S.me.id, at: new Date().toISOString() }; await upd('periode', { id: p.id }, { status: 'menunggu_spv', hasil: { ...(p.hasil || {}), sulam_ok: me } });
    const ids = S.profiles.filter(x => x.aktif !== false && x.role === 'spv').map(x => x.id); notify(ids, 'Persetujuan SPV', `${G.blokName(b)}: hasil sulam sudah dicek tim inspeksi. Mohon persetujuan BA.`, '#blok/' + encodeURIComponent(b.id)).catch(() => {});
    toast('Diteruskan ke SPV.'); route();
  });
  on('#sSetuju', async () => {
    if (!G.lulusTanam(p)) { if (await confirmSheet(`Kembalikan ${esc(G.blokName(b))} ke inspeksi ulang? Hidup ${fmt(p.pct, 2)}%, di bawah ${G.STD.ambang}%.`, 'Kembalikan')) await inspeksiUlang(); return; }
    if (!(await confirmSheet(`Setujui pengajuan BA ${esc(G.blokName(b))} dan teruskan ke Suptend?`, 'Setujui'))) return;
    const me = { id: S.me.id, at: new Date().toISOString() }; await upd('periode', { id: p.id }, { status: 'menunggu_persetujuan', hasil: { ...(p.hasil || {}), spv: me, diajukan: me } });
    const ids = S.profiles.filter(x => x.aktif !== false && x.role === 'suptend').map(x => x.id); notify(ids, 'Persetujuan BA', `${G.blokName(b)}: disetujui SPV, menunggu persetujuan Suptend.`, '#blok/' + encodeURIComponent(b.id)).catch(() => {});
    toast('Disetujui SPV. Menunggu Suptend.'); route();
  });
  on('#vAjukan', async () => { await upd('periode', { id: p.id }, { status: 'menunggu_persetujuan', hasil: diajukan() }); toast('BA KPR diajukan ke Suptend.'); route(); });
  on('#gAjukan', async () => { await upd('periode', { id: p.id }, { status: 'menunggu_persetujuan', hasil: diajukan() }); toast('BA KP diajukan ke Suptend.'); route(); });
  on('#aPP', async () => { await approvePP(p); route(); });
  on('#aBatal', async () => batalSelesai(b, p));
  bindTombolPaksa(b, p, route);
  bindBayar(b, route); bindPaket(b, rotAktif(b), route);
  bindKS(route);
  $$('img[data-ppfoto]').forEach(async im => { try { im.src = await fileUrl('foto', im.dataset.ppfoto); } catch (e) {} });
  on('#gStart', async () => { const sid = uid(); await ins('sesi', { id: sid, periode_id: p.id, blok_id: id, tipe: p.status === 'verifikasi' ? 'verifikasi' : 'inspeksi', oleh: S.me.id }); await upd('periode', { id: p.id }, { status: 'inspeksi' }); location.hash = '#sesi/' + sid; });
  on('#aOk', async () => { await approvePeriode(p); route(); });
  $$('#kbBtn, #kbBtn2').forEach(x => x.addEventListener('click', () => kembaliSheet(id, route)));
  const km = $('#kmBtn'); if (km) km.addEventListener('click', () => kembaliMatSheet(id, route));
  on('#aSave', async () => { await upd('blok', { id }, { tgl_tanam: $('#aT').value || null, tgl_rotasi_terakhir: $('#aR').value || null }); toast('Tanggal tersimpan.'); route(); });
}
export const tagColor = t => t.status === 'closed' ? '#2F8A57' : t.status === 'disulam' ? '#4F86C6' : t.sumber === 'gl' ? '#E0473B' : '#F2C230';
export const tagItem = t => { const ev = L.events(t.id); const last = ev[ev.length - 1]; return `<a class="item" href="#" data-tag="${esc(t.id)}"><span class="tagid">${esc(t.id.slice(-6))}</span><div class="grow"><b>${t.status === 'mati' ? 'Mati' : t.status === 'disulam' ? 'Disulam' : 'Hidup, closed'} · ${t.sumber === 'gl' ? 'tag GL' : 'tag vendor'}</b><span>${esc(G.JALUR(t.jalur))} · ${esc(G.KONDLBL[t.kondisi] || '')}${t.low_acc ? ' · akurasi rendah' : ''} · ${last ? esc(S.jenisMap[last.jenis]?.nama || '') + ' ' + tgl(last.at) : ''}</span></div></a>`; };
function nextHRP() { let mx = 0; S.blok.forEach(b => { const m = /^HRP-(\d+)/.exec(b.nama || ''); if (m) mx = Math.max(mx, +m[1]); }); return 'HRP-' + (mx + 1); }

// termin pembayaran ExDAS (alur baru): 75% setelah BA Penilaian Penyelesaian Pekerjaan, 25% setelah BA KPR dan sulam selesai
// bandingkan rencana kebutuhan bibit dengan yang dikirim, dikembalikan, dan dilaporkan tertanam di BA PP
function analisaTanam(b, p, n) {
  const isF = k => S.jenisMap[k]?.tipe === 'pionir', ha = Number(b.ha) || 0, z = () => ({ f: 0, s: 0 });
  const add = (o, k, v) => { o[isF(k) ? 'f' : 's'] += Number(v) || 0; };
  const kir = z(), jalan = z(), kem = z(), tan = z();
  S.kirim.filter(k => k.blok_id === b.id).forEach(k => add(k.status === 'diterima' ? kir : jalan, k.jenis, k.n));
  (S.kembali || []).filter(k => k.blok_id === b.id).forEach(k => add(kem, k.jenis, k.n));
  (S.tampung_log || []).filter(l => l.blok_id === b.id).forEach(l => add(l.tipe === 'tanam' ? tan : kem, l.jenis, l.n));
  const sisa = Object.values(L.stokTampung(b.id)).reduce((a, v) => a + v, 0);
  const plan = n.pio + n.sis, T = tan.f + tan.s, pc = plan ? T / plan * 100 : 0, kurang = Math.max(0, plan - T);
  const hari = p.mulai_at && (p.pp?.diajukan_at || p.vendor_selesai_at) ? G.diffDays(G.tglWIB(p.pp?.diajukan_at || p.vendor_selesai_at), G.tglWIB(p.mulai_at)) : null;
  const flags = [];
  if (pc < 95) flags.push(`Tertanam baru <b>${fmt(pc, 1)}%</b> dari rencana: kurang ${fmt(kurang)} bibit (≈ ${fmt(kurang / G.STD.lubang, 2)} Ha dari ${fmt(ha, 2)} Ha).`);
  if (tan.f < n.pio * 0.95) flags.push(`FG tertanam ${fmt(tan.f)} dari rencana ${fmt(n.pio)}.`);
  if (tan.s < n.sis * 0.95) flags.push(`Sisipan tertanam ${fmt(tan.s)} dari rencana ${fmt(n.sis)}.`);
  if (kir.f + kir.s < plan * 0.95) flags.push(`Bibit yang diterima di lapangan (${fmt(kir.f + kir.s)}) belum memenuhi rencana ${fmt(plan)}.`);
  if (jalan.f + jalan.s) flags.push(`Masih ada ${fmt(jalan.f + jalan.s)} bibit dalam pengiriman, belum diterima.`);
  if (sisa > 0) flags.push(`Masih ada ${fmt(sisa)} bibit di penampungan lapangan yang belum dilaporkan tertanam atau dikembalikan.`);
  const td = (a, c) => `<td class="r">${fmt(a)}</td><td class="r">${fmt(c)}</td><td class="r"><b>${fmt(a + c)}</b></td>`;
  const html = `<div class="tbl"><table><thead><tr><th></th><th class="r">FG</th><th class="r">Sisipan</th><th class="r">Total</th></tr></thead><tbody>
    <tr><td>Rencana (${fmt(ha, 2)} Ha)</td>${td(n.pio, n.sis)}</tr><tr><td>Diterima di lapangan</td>${td(kir.f, kir.s)}</tr><tr><td>Kembali / afkir / mati</td>${td(kem.f, kem.s)}</tr><tr><td>Tertanam (BA PP)</td>${td(tan.f, tan.s)}</tr></tbody></table></div>
    <dl class="kv"><dt>Capaian</dt><dd><b>${fmt(pc, 1)}%</b> dari rencana · ${fmt(ha ? T / ha : 0)} pohon/Ha (standar ${fmt(G.STD.lubang)})</dd>${hari != null ? `<dt>Lama pekerjaan</dt><dd>${fmt(hari)} hari (${tgl(p.mulai_at)} – ${tgl(p.pp?.diajukan_at || p.vendor_selesai_at)})</dd>` : ''}</dl>
    ${flags.length ? `<div class="alert bad"><b>Perlu dicek:</b><ul style="margin:4px 0 0;padding-left:18px">${flags.map(f => `<li>${f}</li>`).join('')}</ul></div>` : '<p class="small" style="margin:0;color:var(--ok)">Tertanam sesuai rencana (≥ 95%).</p>'}`;
  return { html, flags, pc };
}
async function batalSelesai(b, p) {
  sheet(`<form class="stack" id="bsf"><h2>Batalkan penyelesaian ${esc(G.blokName(b))}</h2><p class="small" style="margin:0">Status kembali ke <b>pelaksanaan vendor</b>. Angka tertanam di BA PP dihapus${p.pp?.ba_id ? ' dan BA PP yang sudah terbit ditandai DIBATALKAN' : ''}. Vendor dan GL Owner mendapat notifikasi.</p>
    <label class="f" for="bsA">Alasan <small>wajib, tampil ke vendor</small><textarea id="bsA" rows="3" placeholder="mis. bibit tertanam baru 62% dari rencana, area utara belum ditanam"></textarea></label>
    <p class="err" id="bsE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Kembali</button><button class="btn" type="submit" style="background:var(--bad)">Batalkan</button></div></form>`, (box, close) => {
    box.querySelector('#bsf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#bsE'), al = box.querySelector('#bsA').value.trim(); if (!al) { er.textContent = 'Isi alasan.'; er.hidden = false; return; }
      const bt = box.querySelector('button[type=submit]'); bt.disabled = true;
      try {
        await SB.rpc('batal_penyelesaian', { p_periode: p.id, p_alasan: al }); await loadAll().catch(() => {});
        await notify(S.profiles.filter(x => x.aktif !== false && (x.role === p.vendor || x.role === 'owner')).map(x => x.id), `Penyelesaian penanaman ${G.blokName(b)} dibatalkan`, `Alasan: ${al}. Lanjutkan penanaman lalu ajukan BA PP lagi.`, '#blok/' + b.id);
        close(); toast('Penyelesaian dibatalkan. Penanaman kembali berjalan.', 3500); route();
      } catch (x) { bt.disabled = false; er.textContent = x.net ? 'Pembatalan butuh sinyal.' : x.message; er.hidden = false; }
    });
  });
}
const ppFotos = p => (p.pp?.foto || []).length ? `<div class="grid2">${p.pp.foto.map((f, i) => `<figure style="margin:0"><img data-ppfoto="${esc(f)}" alt="${esc(G.ppFotoLbl(p)[i])}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:var(--sunk)"><figcaption class="small">${esc(G.ppFotoLbl(p)[i])}</figcaption></figure>`).join('')}</div>` : '';
// ExDAS: penanaman selesai → jumlah tertanam + 4 foto kegiatan → kirim BA PP ke Suptend
// BUMDES: perawatan rotasi selesai → 4 foto kegiatan (syarat sama dengan BA PP ExDAS) → GL menginspeksi
async function laporTanam(b, p) {
  if (p.tipe === 'cek1' && !p.kirim_selesai) {
    // vendor menekan penyelesaian sebelum pengiriman dinyatakan selesai → diteruskan ke GL Nursery / GL / SPV / Suptend
    if (p.pp?.minta_selesai) return toast('Sudah diajukan. Menunggu GL Nursery, GL, SPV atau Suptend memeriksa pengiriman.', 4000);
    if (!(await confirmSheet(`Pengiriman bibit &amp; bahan ke <b>${esc(G.blokName(b))}</b> belum dinyatakan selesai. Ajukan penyelesaian pekerjaan? GL Nursery, GL, SPV atau Suptend akan memeriksa lalu <b>menerima semua bibit &amp; bahan</b> atau <b>membatalkan</b>.`, 'Ajukan penyelesaian'))) return;
    try { const pp = { ...(p.pp || {}) }; delete pp.minta_tolak; pp.minta_selesai = { at: new Date().toISOString(), oleh: S.me.id };
      await upd('periode', { id: p.id }, { pp }, { offline: false }); await loadAll().catch(() => {});
      await notify(S.profiles.filter(x => x.aktif !== false && VERIF.includes(x.role) && x.role !== 'admin').map(x => x.id), `${G.blokName(b)}: vendor minta penyelesaian`, 'Periksa pengiriman bibit & bahan: terima semua atau batalkan.', '#blok/' + b.id);
      toast('Penyelesaian diajukan. Setelah pengiriman diterima, tekan lagi untuk melapor selesai dan membuat BA PP.', 4500); route();
    } catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message, 4000); }
    return;
  }
  if (p.tipe === 'rotasi' && tagSulam(b, p).kunci) return toast('Semua bibit sulam harus dipasangi tag QR dan dicatat jenisnya dulu, atau sisanya dikembalikan ke nursery.', 4500);
  const rawat = p.tipe === 'rotasi', FL = G.ppFotoLbl(p);
  const stok = rawat ? {} : L.stokTampung(b.id); const foto = FL.map(() => null), meta = FL.map(() => null);
  // pengajuan ulang setelah dibatalkan: foto pengajuan sebelumnya dipakai lagi (bisa diganti)
  const prev = (p.pp?.foto || []).some(Boolean) ? { foto: p.pp.foto, meta: p.pp.meta, label: p.pp.label } : (p.pp?.batal || []).slice(-1)[0], prevBA = prev?.ba_id && S.ba.find(a => a.id === prev.ba_id);
  // foto lama dipasang menurut judulnya (paket bisa berubah setelah dibatalkan)
  const pi = i => { if (!prev?.label) return i; const k = prev.label.indexOf(FL[i]); return k; };
  const prevN = prev ? (prev.foto || []).filter(Boolean).length || (prevBA?.data?.foto || []).filter(f => f?.src).length : 0;
  sheet(`<form class="stack" id="lt"><h2>${rawat ? 'Perawatan rotasi ' + p.nomor + ' selesai' : 'BA Penyelesaian Pekerjaan'}</h2><p class="small" style="margin:0">${rawat ? `Lampirkan ${FL.length} foto kegiatan perawatan di blok ini.`+' Foto ini masuk ke lampiran BA Penyelesaian Pekerjaan perawatan.' : 'Isi jumlah bibit yang benar-benar tertanam per jenis. Sisa yang tidak tertanam dikembalikan lewat tombol Kembalikan ke nursery.'}</p>
    ${Object.entries(stok).map(([k, v]) => `<label class="f" for="lt-${k}">${esc(S.jenisMap[k]?.nama)} <small>diterima di lapangan ${fmt(v)}</small><input type="number" min="0" max="${v}" id="lt-${k}" value="${v}" inputmode="numeric"></label>`).join('')}
    <div class="sec"><h3>${FL.length} foto kegiatan <small class="muted">wajib, lokasi harus di dalam blok</small></h3>${prevN ? `<p class="small" style="margin:0 0 6px;color:var(--ok)">Foto dari pengajuan sebelumnya (yang dibatalkan) sudah dipasang. Tekan kotaknya bila ingin mengganti.</p>` : ''}<p class="note" style="margin:0">Paling mudah: tekan tiap kotak lalu pilih <b>Kamera</b> saat berada di dalam blok. Lokasi diambil dari GPS HP dan dicetak di foto. Foto dari <b>Galeri</b> juga bisa: bila lokasi di foto tidak terbaca, dipakai lokasi HP saat memilih, jadi pilih selagi masih di blok.</p><div class="grid2">${FL.map((l, i) => `<button type="button" class="btn ghost" data-pf="${i}" style="flex-direction:column;min-height:110px;padding:6px"><span id="pfi-${i}" class="small muted">+ foto</span><b class="small">${esc(l)}</b></button>`).join('')}</div></div>
    <p class="note">${rawat ? `Setelah dikirim, GL menerima tugas inspeksi ${G.RULE.umurSulam} hari setelah sulam terakhir. BA Penyelesaian Pekerjaan dan BA Keberhasilan Penilaian terbit setelah hasil inspeksi disetujui.` : `Peta blok dilampirkan otomatis. Setelah dikirim, Suptend menyetujui BA PP, lalu GL owner menginspeksi ${G.mg(G.RULE.jedaCek1)} setelah disetujui.`}</p>
    <p class="err" id="ltErr" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">${rawat ? 'Perawatan selesai' : 'Kirim BA PP'}</button></div></form>`, (box, close) => {
    const er = box.querySelector('#ltErr'), err = m => { er.textContent = m; er.hidden = false; };
    if (prev) (async () => {
      for (let i = 0; i < FL.length; i++) {
        const sp = box.querySelector('#pfi-' + i);
        try {
          const j = pi(i); if (j < 0) continue;
          if (prev.foto?.[j]) { foto[i] = prev.foto[j]; meta[i] = prev.meta?.[j] || null; sp.innerHTML = `<img src="${await fileUrl('foto', foto[i])}" style="width:100%;height:80px;object-fit:cover;border-radius:6px" alt="">`; }
          else if (prevBA?.data?.foto?.[j]?.src) { // BA PP sudah terbit: foto asli sudah dihapus, pakai salinan arsip di BA
            const f = prevBA.data.foto[j]; sp.textContent = 'menyalin…'; const blob = await (await fetch(f.src)).blob(); const path = `pp/${p.id}/${i + 1}-${Date.now()}.jpg`;
            await uploadOrQueue('foto', path, blob); foto[i] = path; meta[i] = { lat: f.lat ?? null, lon: f.lon ?? null, at: f.at || null, src: f.src_type || 'arsip' }; sp.innerHTML = `<img src="${f.src}" style="width:100%;height:80px;object-fit:cover;border-radius:6px" alt="">`;
          }
        } catch (e) { sp.textContent = '+ foto'; foto[i] = null; }
      }
    })();
    box.querySelectorAll('[data-pf]').forEach(btn => btn.addEventListener('click', async () => {
      const i = +btn.dataset.pf; const got = await pickPhotoGeo({ title: 'Foto ' + FL[i], label: `${G.blokName(b)} · ${FL[i]}` }); if (!got) return; const { blob, exif } = got;
      if (exif.lat == null) return toast('Lokasi tidak terbaca. Nyalakan GPS/lokasi HP dan izinkan aplikasi memakai lokasi, lalu ambil foto lewat Kamera di dalam blok.', 6500);
      if (!inBlok(b.geom, exif.lon, exif.lat, 30)) return toast(exif.src === 'hp' ? `Posisi HP sekarang (${exif.lat.toFixed(5)}, ${exif.lon.toFixed(5)}) di luar blok ${G.blokName(b)}. ${got.cam ? 'Ambil foto saat berada di dalam blok.' : 'Foto galeri ini tidak membawa lokasi, jadi dipakai posisi HP: pilih fotonya saat berada di dalam blok, atau pakai Kamera.'}` : `Lokasi foto (${exif.lat.toFixed(5)}, ${exif.lon.toFixed(5)}) di luar blok ${G.blokName(b)}. Pilih foto yang diambil di dalam blok.`, 7000);
      if (exif.time && p.mulai_at && exif.time.slice(0, 10) < G.tglWIB(p.mulai_at)) return toast(`Foto diambil ${tgl(exif.time)}, sebelum pekerjaan blok ini dimulai (${tgl(p.mulai_at)}).`, 5500);
      const path = `pp/${p.id}/${i + 1}-${Date.now()}.jpg`; const sp = box.querySelector('#pfi-' + i);
      try { sp.textContent = 'mengunggah…'; const how = await uploadOrQueue('foto', path, blob); foto[i] = path; meta[i] = { lat: exif.lat, lon: exif.lon, at: exif.time || null, src: exif.src || 'foto' }; sp.innerHTML = `<img src="${URL.createObjectURL(blob)}" style="width:100%;max-height:80px;object-fit:cover;border-radius:6px"><span class="small">${exif.time ? tgl(exif.time) + ' ' + jam(exif.time) : ''} ✓ dalam blok</span>`; if (how === 'queued') toast('Foto disimpan di HP, diunggah otomatis saat ada sinyal.'); }
      catch (e) { sp.textContent = '+ foto'; toast(e.message); }
    }));
    box.querySelector('#lt').addEventListener('submit', async e => {
      e.preventDefault(); const rows = [];
      for (const [k, v] of Object.entries(stok)) { const x = Number(box.querySelector('#lt-' + k).value); if (!(x >= 0) || x > v) return err(`Jumlah ${S.jenisMap[k]?.nama} harus 0–${v}.`); if (x > 0) rows.push({ blok_id: b.id, jenis: k, tipe: 'tanam', n: x, oleh: S.me.id }); }
      if (!rawat && !rows.length) return err('Belum ada bibit yang tertanam.');
      const miss = FL.filter((l, i) => !foto[i]); if (miss.length) return err('Foto belum lengkap: ' + miss.join(', ') + '.');
      const sb = box.querySelector('button[type=submit]'); sb.disabled = true;
      if (rawat) {
        try { await upd('periode', { id: p.id }, { status: 'siap_inspeksi', vendor_selesai_at: new Date().toISOString(), pp: { ...(p.pp?.batal ? { batal: p.pp.batal } : {}), ...(p.pp?.tanpa_tag ? { tanpa_tag: p.pp.tanpa_tag } : {}), foto, meta, label: FL, diajukan_at: new Date().toISOString(), oleh: S.me.id } }); close(); toast('Perawatan dilaporkan selesai. Tugas inspeksi masuk ke GL.'); route(); }
        catch (x) { sb.disabled = false; err(x.message); }
        return;
      }
      try {
        await ins('tampung_log', rows);
        await upd('periode', { id: p.id }, { status: 'pp_diajukan', pp: { foto, meta, diajukan_at: new Date().toISOString(), oleh: S.me.id } });
        S.minta.filter(m => m.blok_id === b.id && m.status === 'terbuka').forEach(m => upd('minta', { id: m.id }, { status: 'selesai' }));
        close(); toast('BA Penyelesaian Pekerjaan dikirim ke Suptend.'); route();
      } catch (x) { sb.disabled = false; err(x.message); }
    });
  });
}

// ---------- lainnya, akun, admin pengguna ----------
function simCard() {
  if (!isRole('admin', 'spv') || !G.SIM) return ''; // uji coba selesai: kartu hanya muncul untuk mematikan simulasi yang masih aktif
  return `<div class="card stack"><h2>Simulasi waktu (uji coba)</h2><p class="small" style="margin:0">Tanggal sistem: <b>${tgl(G.today())}</b>${G.SIM ? ` · dimajukan <b>${G.SIM} hari</b> dari tanggal asli` : ' · tanggal asli'}.</p><div class="grid2"><button class="btn ghost" data-sim="1">+1 hari</button><button class="btn ghost" data-sim="7">+7 hari</button></div>${G.SIM ? '<button class="btn ghost block" data-sim="0">Kembali ke tanggal asli</button>' : ''}<p class="note">Berlaku untuk semua akun. Dipakai untuk menguji kunci 7 hari, retensi 30 hari, dan jadwal rotasi tanpa menunggu. Kembalikan ke tanggal asli sebelum aplikasi dipakai sungguhan.</p></div>`;
}
// Ortho drone: hanya admin yang mengunggah; semua akun melihat hasilnya di peta.
function orthoCard() {
  if (!isRole('admin')) return '';
  const st = SLOTS.map(([k, lbl]) => { const o = ORTHO[k]; return `<div><b>${lbl}</b>: ${o ? `${esc(o.tanggal ? tgl(o.tanggal) : o.id)} · zoom maks ${o.maxzoom} (±${fmt(o.res_m * 100, 0)} cm/piksel)` : '<span class="muted">belum ada</span>'}</div>`; }).join('');
  const tok = tokenGet(), job = lastJob();
  const body = !tok ? `<p class="small" style="margin:0">Sekali saja: tempel token GitHub khusus repo aplikasi. Token tersimpan hanya di perangkat ini.</p>
      <details class="small"><summary>Cara membuat token</summary><ol style="padding-left:18px;margin:6px 0"><li>Buka github.com → Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token.</li><li>Repository access: <b>Only select repositories</b> → webgis-reklamasi-hm.</li><li>Permissions: <b>Contents: Read and write</b>, <b>Actions: Read</b>. Expiration bebas (mis. 1 tahun).</li><li>Salin token (diawali github_pat_) lalu tempel di bawah.</li></ol></details>
      <input id="ghTok" type="password" placeholder="github_pat_…" autocomplete="off"><button class="btn block" id="ghTokSave">Simpan token</button>`
    : `<label class="small">Jenis ortho<select id="oSlot"><option value="mingguan">Ortho mingguan (terbaru, paling atas)</option><option value="utama">Ortho utama (seluruh area)</option></select></label>
      <label class="small">Tanggal terbang<input id="oTgl" type="date" value="${G.today()}"></label>
      <label class="small">File GeoTIFF (.tif)<input id="oFile" type="file" accept=".tif,.tiff,image/tiff"></label>
      <div id="oProg" class="small muted"></div>
      <button class="btn block" id="oUp">Unggah dan ganti ortho lama</button>
      <div class="row" style="gap:8px"><button class="btn ghost grow" id="oDel">Kosongkan slot terpilih</button><button class="btn ghost grow" id="ghTokDel">Ganti token</button></div>`;
  return `<div class="card stack"><h2>Ortho drone</h2><div class="small stack" style="gap:2px">${st}</div>
    <p class="small muted" style="margin:0">Urutan di peta: citra online → ortho utama → ortho mingguan (terbaru di atas). Setiap akun bisa menyembunyikan lewat tombol lapisan di peta.</p>
    ${job ? `<div class="small" id="oJob"><b>Unggahan terakhir</b> (${esc(job.slot)}, ${esc(job.tanggal || '')}): <span id="oJobSt">memeriksa…</span> <a href="#" id="oJobRf">perbarui</a></div>` : ''}
    ${body}</div>`;
}
function bindOrtho() {
  if (!isRole('admin')) return;
  const on = (id, fn) => { const x = document.getElementById(id); if (x) x.addEventListener('click', async e => { e.preventDefault(); x.disabled = true; try { await fn(); } catch (err) { toast(err.message, 5000); const p = document.getElementById('oProg'); if (p) p.textContent = err.message; } finally { x.disabled = false; } }); };
  const prog = m => { const p = document.getElementById('oProg'); if (p) p.textContent = m; };
  const refresh = async () => { const el = document.getElementById('oJobSt'); if (!el) return; try { const r = await jobStatus(); el.textContent = r ? r.teks : '–'; if (r && r.tahap !== 'selesai' && r.tahap !== 'gagal') setTimeout(() => location.hash === '#lainnya' && refresh(), 20000); } catch (e) { el.textContent = e.message; } };
  refresh(); on('oJobRf', refresh);
  on('ghTokSave', async () => { const v = $('#ghTok').value.replace(/\s+/g, ''); if (!v) return toast('Tempel token dulu.'); await checkToken(v); tokenSet(v); toast('Token tersimpan di perangkat ini.'); renderLainnya(); });
  on('ghTokDel', async () => { if (!(await confirmSheet('Hapus token dari perangkat ini? Anda perlu menempel token lagi untuk mengunggah.'))) return; tokenSet(''); renderLainnya(); });
  on('oUp', async () => {
    const f = $('#oFile').files[0], slot = $('#oSlot').value, tanggal = $('#oTgl').value;
    if (!f) return toast('Pilih file GeoTIFF.');
    if (!/\.tiff?$/i.test(f.name)) return toast('File harus GeoTIFF (.tif).');
    if (f.size > 2 * 1024 ** 3) return toast('File lebih dari 2 GB. Ekspor ulang dengan kompresi JPEG.');
    if (f.size > 400 * 1024 ** 2 && !(await confirmSheet(`File ${fmt(f.size / 1024 ** 2, 0)} MB cukup besar. Dengan internet 5 Mbps, pengiriman butuh ±${fmt(f.size * 1.34 * 8 / 5e6 / 3600, 1)} jam dan halaman harus tetap terbuka. <br><br>Disarankan kompres dulu menjadi GeoTIFF JPEG (biasanya 10–20× lebih kecil, kualitas peta tetap baik): di QGIS → klik kanan layer → Export → Save As → GeoTIFF, Create options: COMPRESS=JPEG, JPEG_QUALITY=85, PHOTOMETRIC=YCBCR, TILED=YES. Ortho 30 cm tidak perlu resolusi lebih tajam.<br><br>Tetap kirim file ini?`, 'Tetap kirim'))) return;
    const lbl = slot === 'utama' ? 'Ortho utama' : 'Ortho mingguan';
    if (!(await confirmSheet(`Unggah <b>${esc(f.name)}</b> (${fmt(f.size / 1024 ** 2, 0)} MB) sebagai <b>${lbl}</b> tanggal ${esc(tgl(tanggal))}? ${lbl} yang lama akan diganti. Jangan tutup halaman ini sampai pengiriman selesai.`))) return;
    const job = await uploadOrtho({ file: f, slot, tanggal }, s => prog(`${s.msg} (${Math.round((s.frac ?? s.i / Math.max(1, s.n)) * 100)}%)`));
    prog(''); toast('Terkirim. GitHub sedang memotong ubin, biasanya 15–40 menit.', 5000); renderLainnya();
  });
  on('oDel', async () => {
    const slot = $('#oSlot').value, lbl = slot === 'utama' ? 'Ortho utama' : 'Ortho mingguan';
    if (!ORTHO[slot]) return toast(`${lbl} memang belum ada.`);
    if (!(await confirmSheet(`Kosongkan ${lbl}? Lapisan ini hilang dari peta semua akun.`, 'Ya, kosongkan', true))) return;
    await uploadOrtho({ slot, tanggal: G.today(), action: 'hapus' }); toast('Diproses. Hilang dari peta dalam beberapa menit.'); renderLainnya();
  });
}
function offCard() {
  const ti = tileInfo(), job = tileJob(), n = S.ready ? tileList(S).length : 0;
  return `<div class="card stack"><h2>Offline di lapangan</h2>
    <dl class="kv"><dt>Data terakhir</dt><dd>${S.snapAt ? tgl(S.snapAt) + ' ' + jam(S.snapAt) : '–'}${S.offline ? ' (offline)' : ''}</dd><dt>Belum terkirim</dt><dd>${pending()} catatan</dd><dt>Peta satelit offline</dt><dd id="tileSt">${job ? `mengunduh ${job.done}/${job.total}` : ti ? `${fmt(ti.total)} ubin · ${tgl(ti.at)}` : 'belum diunduh'}</dd></dl>
    <button class="btn ghost block" id="tileGo" ${job ? 'disabled' : ''}>${ti ? 'Perbarui' : 'Unduh'} peta offline area kerja (${fmt(n)} ubin)</button>
    ${!isInstalled() ? `<button class="btn block" id="instGo">Pasang aplikasi di HP</button>` : '<p class="note" style="margin:0">Aplikasi sudah terpasang di HP.</p>'}
    <p class="note">Tanpa sinyal, semua catatan (tag, sulam, sesi inspeksi, foto, nursery, gudang) disimpan di HP dan dikirim otomatis begitu ada sinyal. Unduh peta saat ada wifi atau sinyal bagus, sekali saja; perbarui bila ada blok baru.</p></div>`;
}
function bindOff() {
  const tg = $('#tileGo'); if (tg) tg.addEventListener('click', () => startTiles(true));
  const ig = $('#instGo'); if (ig) ig.addEventListener('click', async () => { if (canInstall()) { if (await promptInstall()) toast('Aplikasi dipasang. Buka dari ikon Reklamasi HM di layar utama.'); } else toast('Di Chrome: ketuk menu ⋮ lalu "Instal aplikasi" atau "Tambahkan ke layar utama".', 5000); });
}
function startTiles(manual) {
  if (!navigator.onLine) { if (manual) toast('Butuh sinyal untuk mengunduh peta.'); return; }
  const p = downloadTiles(S, st => { const el = document.getElementById('tileSt'); if (el) el.textContent = `mengunduh ${st.done}/${st.total}`; });
  if (manual) toast('Mengunduh peta offline di latar belakang…');
  p.then(r => { if (manual || r.fail) toast(r.fail ? `Peta offline: ${r.fail} ubin gagal, coba Perbarui lagi.` : 'Peta offline siap dipakai tanpa sinyal.'); if (location.hash === '#lainnya') renderLainnya(); });
}
function viewAsCard() {
  if (S.realMe?.role !== 'admin' || viewing()) return '';
  const ps = S.profiles.filter(p => p.aktif !== false && p.id !== S.realMe.id).sort((a, b) => (G.ROLE_LBL[a.role] || '').localeCompare(G.ROLE_LBL[b.role] || '') || a.nama.localeCompare(b.nama));
  return `<div class="card stack"><h2>Lihat sebagai pengguna</h2><p class="small" style="margin:0">Tampilkan aplikasi persis seperti yang dilihat akun lain (menu, tugas, notifikasi job pending, blok yang terlihat) untuk memeriksa keluhan. Hanya melihat, tidak bisa menyimpan.</p>
    <select id="vaSel" aria-label="Pilih akun">${ps.map(p => `<option value="${p.id}">${esc(p.nama)} · ${esc(G.ROLE_LBL[p.role] || p.role)}</option>`).join('')}</select><button class="btn block" id="vaGo">Lihat sebagai akun ini</button></div>`;
}
function mintaSulamCard(b) {
  const open = L.tanamDemand('sulam').filter(m => m.blok_id === b.id), st = L.stokTampung(b.id), tot = Object.values(st).reduce((a, x) => a + x, 0);
  return `<div class="card stack"><h2>Permintaan bibit sulam</h2>
    <p class="small" style="margin:0">Isi jumlah bibit fast growing (FG) dan lokal yang dibutuhkan. Nursery mengirim ke lapangan, lalu Anda menyulam sambil memasang tag.</p>
    ${open.map(m => `<div class="sec"><div class="row between"><b>Diminta FG ${fmt(m.pio)} · Lokal ${fmt(m.sis)}</b><span class="small muted">${tgl(m.created_at)}</span></div><p class="small" style="margin:2px 0">Dikirim nursery: FG ${fmt(m.sent.pio)} · Lokal ${fmt(m.sent.sis)}</p></div>`).join('')}
    <div class="grid2"><label class="f" for="mFG">Fast growing (FG)<input type="number" min="0" inputmode="numeric" id="mFG" placeholder="0"></label><label class="f" for="mLK">Lokal<input type="number" min="0" inputmode="numeric" id="mLK" placeholder="0"></label></div>
    <button class="btn block" id="vMinta">Kirim permintaan ke nursery</button>
    <p class="note" style="margin:0">Bibit sudah di lapangan blok ini: <b>${fmt(tot)}</b>.</p></div>`;
}
function shpCard() {
  if (!['admin', 'spv', 'admrek', 'suptend'].includes(role())) return '';
  return `<div class="card stack"><h2>Unduh SHP batas blok</h2><p class="small muted" style="margin:0">Blok berhasil, perawatan, dan baru tanam (BASTL yang sudah ada penanaman). Format Shapefile dalam ZIP, koordinat WGS84. Berisi satu file gabungan dan satu file per kategori.</p><button class="btn block" id="shpBtn">Unduh SHP (zip)</button></div>`;
}
function renderLainnya() {
  const r = role();
  shell('Lainnya', null, `${viewAsCard()}${simCard()}${shpCard()}${orthoCard()}${offCard()}<div class="list">${menuMore().map(k => `<a class="item" href="#${k}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8">${ICON[k] || ICON.tugas}</svg><div class="grow"><b>${LBL[k]}</b></div></a>`).join('')}</div>`);
  { const sb = $('#shpBtn'); if (sb) sb.addEventListener('click', async () => { try { const m = await import('./shp.js'); const n = m.unduhShapefile(S, L); toast(n ? `${n} blok diunduh dalam ZIP.` : 'Tidak ada blok untuk diunduh.', 3500); } catch (e) { toast('Gagal membuat SHP: ' + e.message, 5000); } }); }
  $$('[data-sim]').forEach(b => b.addEventListener('click', async () => { const d = +b.dataset.sim; const n = d === 0 ? 0 : G.SIM + d; try { await upd('setting', { k: 'sim_days' }, { v: n, updated_by: S.me.id }, { offline: false }); toast(n ? `Tanggal sistem dimajukan ${n} hari.` : 'Kembali ke tanggal asli.'); renderLainnya(); } catch (e) { toast(e.message); } }));
  bindOff(); bindOrtho();
  const vg = $('#vaGo'); if (vg) vg.addEventListener('click', () => { setViewAs($('#vaSel').value); derive(); location.hash = ''; route(); });
}
function renderAkun() {
  const live = SB.mode !== 'demo';
  shell('Akun saya', null, `<div class="stack"><div class="card stack"><dl class="kv"><dt>Nama</dt><dd>${esc(S.me.nama)}</dd><dt>Jabatan</dt><dd>${esc(S.me.jabatan || '–')}</dd><dt>Peran</dt><dd>${esc(G.ROLE_LBL[role()])}</dd><dt>Email</dt><dd>${esc(SB.user()?.email || '–')}</dd></dl>
    <button class="btn ghost block" id="pwChg">Ganti kata sandi</button></div>
    ${jobPendingCard()}
    <div class="card stack"><button class="btn ghost block" id="sync">Perbarui data</button><button class="btn ghost block" id="updApp">Perbarui aplikasi</button>${outboxGagal().length ? `<button class="btn ghost block" id="obGagal" style="color:var(--warn);border-color:var(--warn)">Kirim ulang ${outboxGagal().length} data yang pernah ditolak</button>` : ''}<p class="small muted" style="margin:0;text-align:center" id="appV"></p><button class="btn bad block" id="out">Keluar</button>
    <p class="note">Pasang di layar utama: buka menu browser lalu pilih "Tambahkan ke layar utama".</p></div></div>`);
  $('#sync').addEventListener('click', async () => { await flush(); await loadAll(); toast('Data diperbarui.'); });
  appVersi(); $('#updApp').addEventListener('click', perbaruiApp);
  const og = $('#obGagal'); if (og) og.addEventListener('click', async () => { const n = await kirimUlangGagal(); toast(`${n} data dikirim ulang.`); route(); });
  $('#out').addEventListener('click', async () => { if (pending() && !(await confirmSheet('Masih ada data yang belum terkirim. Tetap keluar?', 'Keluar', true))) return; await SB.logout();
    // muat ulang: data akun lama bersih dari memori dan halaman masuk langsung tampil
    keDasar(() => { history.replaceState({ d: 0 }, '', location.pathname + location.search); location.reload(); }); });
  $('#pwChg').addEventListener('click', pwSheet);
  bindJobPending();
}
function pwSheet() {
  sheet(`<form class="stack" id="pw"><h2>Ganti kata sandi</h2>
    <label class="f" for="pw0">Kata sandi sekarang<input id="pw0" type="password" autocomplete="current-password" required></label>
    <label class="f" for="pw1">Kata sandi baru <small>minimal 8 karakter</small><input id="pw1" type="password" autocomplete="new-password" required></label>
    <label class="f" for="pw2">Ulangi kata sandi baru<input id="pw2" type="password" autocomplete="new-password" required></label>
    <p class="err" id="pwErr" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div>
    <p class="note" style="margin:0">Lupa kata sandi sekarang? Keluar, lalu ketuk "Lupa kata sandi?" di halaman masuk.</p></form>`, (box, close) => {
    box.querySelector('#pw').addEventListener('submit', async e => {
      e.preventDefault(); const v = k => box.querySelector(k).value, er = box.querySelector('#pwErr'), fail = m => { er.textContent = m; er.hidden = false; }, bt = box.querySelector('button[type=submit]');
      if (v('#pw1').length < 8) return fail('Kata sandi baru minimal 8 karakter.'); if (v('#pw1') !== v('#pw2')) return fail('Kedua kata sandi baru tidak sama.'); if (v('#pw1') === v('#pw0')) return fail('Kata sandi baru harus berbeda dari yang sekarang.');
      bt.disabled = true;
      try { await SB.checkPassword(SB.user()?.email || S.me.email, v('#pw0')); }
      catch (x) { bt.disabled = false; return fail(x.net ? 'Ganti kata sandi butuh sinyal.' : 'Kata sandi sekarang salah.'); }
      try { await SB.setPassword(v('#pw1')); close(); toast('Kata sandi diganti. Pakai kata sandi baru saat masuk berikutnya.', 4000); }
      catch (x) { bt.disabled = false; fail(x.net ? 'Ganti kata sandi butuh sinyal.' : /weak|short/i.test(x.message) ? 'Kata sandi terlalu lemah. Pakai kombinasi huruf dan angka.' : x.message); }
    });
  });
}
// ---------- job pending (pelimpahan tugas saat cuti) ----------
const VENDOR = ['exdas', 'bumdes'];
export function bolehDeleg(dari, ke) {
  if (!dari || !ke || dari.id === ke.id || ke.aktif === false || dari.aktif === false) return false;
  if (dari.role === 'admin') return false;                                   // admin teknis tidak dilimpahkan
  if (VENDOR.includes(dari.role)) return ke.role === dari.role;              // vendor hanya ke vendor yang sama
  return !VENDOR.includes(ke.role);                                          // peran internal tidak ke vendor
}
const delegSt = d => d.dicabut_at ? ['Dicabut', 's-idle'] : G.today() < d.mulai ? ['Terjadwal', 's-pend'] : G.today() > d.sampai ? ['Selesai', 's-idle'] : ['Aktif', 's-ok'];
const delegItem = (d, canCut) => { const [t, c] = delegSt(d); const dr = S.profMap[d.dari], ke = S.profMap[d.ke]; return `<div class="item"><div class="grow"><b>${esc(dr?.nama || '–')} → ${esc(ke?.nama || '–')}</b><span>for ${esc(G.ROLE_LBL[dr?.role] || dr?.jabatan || '')} · ${tgl(d.mulai)} – ${tgl(d.sampai)}${d.alasan ? ' · ' + esc(d.alasan) : ''}</span></div><span class="pill ${c}">${t}</span>${canCut && !d.dicabut_at && G.today() <= d.sampai ? `<button class="btn ghost sm" data-cut="${d.id}">Cabut</button>` : ''}</div>`; };
function jobPendingCard() {
  const me = S.me, mgr = isRole('admin') || role() === 'suptend';
  const hold = delegKe(); const mine = (S.delegasi || []).filter(d => d.dari === me.id || d.ke === me.id || mgr).sort((a, b) => String(b.mulai).localeCompare(String(a.mulai))).slice(0, 20);
  const canSelf = me.role !== 'admin';
  return `<div class="card stack"><h2>Job pending</h2>
    ${hold.length ? `<div class="alert">Anda sedang memegang tugas ${hold.map(d => `<b>for ${esc(G.ROLE_LBL[S.profMap[d.dari]?.role] || '')}</b> (${esc(S.profMap[d.dari]?.nama || '')}) sampai ${tgl(d.sampai)}`).join(', ')}. Menu dan persetujuannya ada di akun Anda selama periode itu.</div>` : ''}
    <p class="small" style="margin:0">Saat cuti, limpahkan tugas akun Anda ke orang lain. Selama periode itu penerima bisa mengerjakan dan menyetujui sesuai akun Anda, dan tanda tangannya di BA tertulis "for".</p>
    ${canSelf || mgr ? '<button class="btn block" id="jpNew">Limpahkan tugas</button>' : ''}
    ${mine.length ? `<div class="list">${mine.map(d => delegItem(d, d.dari === me.id || mgr)).join('')}</div>` : ''}</div>`;
}
function bindJobPending() {
  const nb = $('#jpNew'); if (nb) nb.addEventListener('click', jobPendingSheet);
  $$('[data-cut]').forEach(b => b.addEventListener('click', async () => {
    const d = S.delegasi.find(x => x.id === b.dataset.cut); if (!d) return;
    if (!(await confirmSheet(`Cabut job pending ${esc(S.profMap[d.dari]?.nama)} → ${esc(S.profMap[d.ke]?.nama)} sekarang? Penerima langsung kehilangan akses tugas ini.`, 'Cabut', true))) return;
    try { await upd('delegasi', { id: d.id }, { dicabut_at: new Date().toISOString(), dicabut_oleh: S.me.id }, { offline: false }); await notify([d.ke, d.dari], 'Job pending dicabut', `Tugas for ${G.ROLE_LBL[S.profMap[d.dari]?.role] || ''} (${S.profMap[d.dari]?.nama}) yang dipegang ${S.profMap[d.ke]?.nama} sudah dicabut.`, '#akun'); toast('Job pending dicabut.'); renderAkun(); }
    catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message); }
  }));
}
function jobPendingSheet() {
  const mgr = isRole('admin') || role() === 'suptend';
  const froms = mgr ? S.profiles.filter(p => p.aktif !== false && p.role !== 'admin') : [S.me];
  const opt = dariId => { const dr = S.profMap[dariId]; return S.profiles.filter(k => bolehDeleg(dr, k)).map(k => `<option value="${k.id}">${esc(k.nama)} · ${esc(G.ROLE_LBL[k.role] || k.role)}</option>`).join(''); };
  sheet(`<form class="stack" id="jp"><h2>Limpahkan tugas (job pending)</h2>
    ${mgr ? `<label class="f" for="jpD">Tugas milik<select id="jpD">${froms.map(p => `<option value="${p.id}" ${p.id === S.me.id ? 'selected' : ''}>${esc(p.nama)} · ${esc(G.ROLE_LBL[p.role] || p.role)}</option>`).join('')}</select></label>` : ''}
    <label class="f" for="jpK">Dilimpahkan ke<select id="jpK">${opt(froms.find(p => p.id === S.me.id)?.id || froms[0]?.id)}</select></label>
    <div class="grid2"><label class="f" for="jpM">Mulai<input id="jpM" type="date" value="${G.today()}" required></label><label class="f" for="jpS">Sampai<input id="jpS" type="date" required></label></div>
    <label class="f" for="jpA">Alasan<input id="jpA" placeholder="mis. cuti tahunan, dinas luar" value="Cuti"></label>
    <p class="note" style="margin:0">Peran internal tidak bisa dilimpahkan ke akun vendor, dan akun vendor hanya ke vendor yang sama. Satu orang tidak bisa menandatangani dua kolom di BA yang sama.</p>
    <p class="err" id="jpErr" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Limpahkan</button></div></form>`, (box, close) => {
    const dSel = box.querySelector('#jpD'); if (dSel) dSel.addEventListener('change', () => { box.querySelector('#jpK').innerHTML = opt(dSel.value); });
    box.querySelector('#jp').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#jpErr'), fail = m => { er.textContent = m; er.hidden = false; };
      const dari = dSel ? dSel.value : S.me.id, ke = box.querySelector('#jpK').value, mulai = box.querySelector('#jpM').value, sampai = box.querySelector('#jpS').value, alasan = box.querySelector('#jpA').value.trim();
      const dr = S.profMap[dari], kp = S.profMap[ke];
      if (!ke) return fail('Pilih penerima.'); if (!bolehDeleg(dr, kp)) return fail('Penerima ini tidak boleh menerima tugas tersebut.');
      if (!mulai || !sampai) return fail('Isi tanggal mulai dan sampai.'); if (sampai < mulai) return fail('Tanggal sampai sebelum tanggal mulai.'); if (sampai < G.today()) return fail('Tanggal sampai sudah lewat.');
      const bentrok = (S.delegasi || []).find(d => d.dari === dari && !d.dicabut_at && d.mulai <= sampai && mulai <= d.sampai);
      if (bentrok) return fail(`Sudah ada job pending ${dr.nama} ke ${S.profMap[bentrok.ke]?.nama} (${tgl(bentrok.mulai)} – ${tgl(bentrok.sampai)}). Cabut dulu kalau mau diganti.`);
      const btn = box.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        await ins('delegasi', { id: uid(), dari, ke, mulai, sampai, alasan: alasan || null, dibuat_oleh: S.me.id }, { offline: false });
        const lbl = G.ROLE_LBL[dr.role] || dr.jabatan;
        await notify([ke], `Job pending: Anda memegang tugas for ${lbl}`, `Dari ${dr.nama}, ${tgl(mulai)} – ${tgl(sampai)}${alasan ? ' (' + alasan + ')' : ''}. Menu dan persetujuan ${lbl} tersedia di akun Anda selama periode itu.`, '#akun');
        await notify([dari], 'Job pending dibuat', `Tugas Anda (${lbl}) dipegang ${kp.nama} ${tgl(mulai)} – ${tgl(sampai)}.`, '#akun');
        close(); toast('Job pending tersimpan.'); renderAkun();
      } catch (x) { btn.disabled = false; fail(x.net ? 'Membuat job pending butuh sinyal.' : x.message); }
    });
  });
}
function renderAdmin() {
  if (role() !== 'admin') return renderLainnya();
  shell('Pengguna', null, `<div class="stack"><div class="alert">Akun baru dibuat di Supabase: <b>Authentication → Users → Add user</b> (centang <i>Auto confirm</i>). Setelah orangnya login sekali atau muncul di daftar ini, atur nama, jabatan, dan perannya di sini.</div>
    <div class="list">${S.profiles.map(p => `<div class="card stack"><div class="grid2"><label class="f">Nama<input data-p="${p.id}" data-k="nama" value="${esc(p.nama)}"></label><label class="f">Jabatan<input data-p="${p.id}" data-k="jabatan" value="${esc(p.jabatan || '')}"></label></div><div class="grid2"><label class="f">Peran<select data-p="${p.id}" data-k="role">${Object.entries(G.ROLE_LBL).map(([k, v]) => `<option value="${k}" ${p.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">Status<select data-p="${p.id}" data-k="aktif"><option value="true" ${p.aktif !== false ? 'selected' : ''}>Aktif</option><option value="false" ${p.aktif === false ? 'selected' : ''}>Nonaktif</option></select></label></div><button class="btn ghost sm" data-save="${p.id}">Simpan</button></div>`).join('')}</div>
    <p class="note">Penanda tangan BA: peran SPV Reklamasi, peran Reclamation Suptend (yang menyetujui), jabatan "KTT", nama vendor dari akun ExDAS/BUMDES, dan GL dari pengawas yang menginspeksi (dicetak "GL Reklamasi").</p></div>`);
  $$('[data-save]').forEach(b => b.addEventListener('click', async () => { const id = b.dataset.save; const patch = {}; $$(`[data-p="${id}"]`).forEach(i => { patch[i.dataset.k] = i.dataset.k === 'aktif' ? i.value === 'true' : i.value; }); try { await upd('profiles', { id }, patch, { offline: false }); toast('Tersimpan.'); } catch (e) { toast(e.message); } }));
}

// ---------- router ----------
export function route() {
  if (!S.me) return renderLogin(SB.user() ? 'Akun Anda belum terdaftar di aplikasi. Hubungi administrator.' : '');
  const [k, a] = location.hash.slice(1).split('/');
  const r = role(); const allowed = [...menuMain(), ...menuMore(), 'blok', 'sesi', 'ba']; if (allowed.includes('nursery')) allowed.push('opname'); allowed.push('notif');
  const key = k || menuMain()[0];
  if (!allowed.includes(key)) { history.replaceState(history.state, '', '#' + menuMain()[0]); return route(); }
  window.scrollTo(0, 0);
  ({
    beranda: renderBeranda, tugas: renderTugas, peta: renderPeta, blok: () => renderBlok(decodeURIComponent(a)),
    sesi: () => renderSesi(a, shell), scan: () => openScan(shell), nursery: () => renderNursery(shell), opname: () => renderOpname(shell), kirim: () => renderKirim(shell),
    tampung: () => renderTampung(shell), gudang: () => renderGudang(shell), ba: () => a ? renderBA(a, shell) : renderBAList(shell),
    lainnya: renderLainnya, vendor: () => renderVendor(shell), notif: renderNotif, akun: renderAkun, admin: renderAdmin, cetak: () => renderCetakTag(shell), cetakpeta: () => renderCetakPeta(shell), laporan: () => renderLaporan(shell, seesBlok), master: () => renderMaster(shell), aturan: () => renderAturan(shell),
  }[key] || renderLainnya)();
}
// Link email (lupa kata sandi) bisa dibuka di aplikasi yang SEDANG terbuka: hanya bagian #… yang berubah sehingga
// boot() tidak jalan lagi. Muat ulang supaya token di link diproses.
// Tombol Kembali HP: pindah menu bawah TIDAK menumpuk riwayat, jadi Kembali di halaman menu langsung menutup aplikasi.
// Halaman rincian (blok, sesi, BA, submenu Lainnya) tetap bisa Kembali satu langkah. history.state.d = kedalaman.
let dalam = history.state?.d || 0, sesudahMundur = null;
if (!history.state) history.replaceState({ d: 0 }, '');
function keDasar(fn) { if (dalam > 0) { sesudahMundur = fn; history.go(-dalam); } else fn(); }
document.addEventListener('click', e => {
  const a = e.target.closest?.('nav.tabs a[href^="#"]'); if (!a) return;
  e.preventDefault(); keDasar(() => { history.replaceState({ d: 0 }, '', a.getAttribute('href')); route(); });
});
window.addEventListener('hashchange', () => {
  if (/access_token=|error_code=/.test(location.hash)) return location.reload();
  if (history.state) dalam = history.state.d || 0; else history.replaceState({ d: ++dalam }, '');
  if (!sesudahMundur) route();
});
window.addEventListener('popstate', () => { if (!sesudahMundur) return; const fn = sesudahMundur; sesudahMundur = null; dalam = history.state?.d || 0; fn(); });
window.addEventListener('hm:data', () => { if (!document.querySelector('.sheet,.scanner') && !location.hash.startsWith('#sesi')) route(); });
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && S.me) { try { await flush(); await loadAll(); if (!document.querySelector('.sheet,.scanner,input:focus')) route(); } catch (e) {} } });

// sesi ditolak server (mis. akun dikeluarkan / token dicabut): langsung ke halaman login, antrean di HP tetap disimpan
window.addEventListener('hm:sesi-habis', () => { $$('.sheet').forEach(x => x.remove()); S.me = null; renderLogin('Sesi masuk sudah berakhir. Silakan masuk lagi; data yang antre di HP tidak hilang.'); });
async function boot() {
  try { pasangPindah(); } catch (e) {}
  try {
    if (/access_token=|error_code=/.test(location.hash)) {
      const h = location.hash; history.replaceState({ d: 0 }, '', location.pathname + location.search);
      try { const r = await SB.fromLink(h); if (r && r.type === 'recovery') return renderSetPassword(); }
      catch (x) { return renderLogin(/expired|invalid/i.test((x.body?.error_code || '') + x.message) ? 'Link ini sudah tidak berlaku. Setiap kali meminta link baru, link di email sebelumnya otomatis batal. Buka hanya email reset yang PALING BARU (cek jam kirimnya), atau tunggu email terbaru masuk dulu sebelum mengetuk link.' : 'Link tidak berlaku: ' + x.message); }
    }
    const u = await SB.ensure();
    await loadOrtho();
    if (!u) { const sm = await import('./sulamtim.js'); if (sm.adaSulam()) return sm.renderSulam(app); const tm = await import('./tamu.js'); if (tm.adaTamu()) return tm.renderTamu(app); if (SB.mode === 'demo') await loadAll().catch(() => {}); return renderLogin(); }
    await loadAll();
    if (!S.me) { const u = SB.user() || {}; const dbg = SB.debug ? await SB.debug().catch(e => e.message) : ''; return renderLogin(`Akun Anda belum terdaftar di aplikasi. Hubungi administrator. [cek: ${u.email || '-'} · id ${String(u.id || '-').slice(0, 8)} · profil terbaca ${S.profiles.length} · blok terbaca ${S.blok.length} · ${dbg}]`); }
    route(); flush(); persist(); setTimeout(hijauAuto, 6000);
    const ti0 = tileInfo();
    if (SB.mode !== 'demo' && (!ti0 || ti0.ortho !== orthoKey()) && navigator.onLine && !(navigator.connection && navigator.connection.saveData)) setTimeout(() => startTiles(false), 4000);
  } catch (e) {
    if (e.status === 401) { await SB.logout(); return renderLogin('Sesi berakhir. Silakan masuk lagi.'); }
    app.className = ''; app.innerHTML = `<main><div class="card stack"><h1>Tidak bisa memuat data</h1><p class="small">${e.net ? 'Belum ada salinan data di HP ini. Buka aplikasi sekali saat ada sinyal, setelah itu bisa dipakai tanpa sinyal.' : esc(e.message)}</p><button class="btn" onclick="location.reload()">Coba lagi</button></div></main>`;
  }
}
export { shell, boot };
boot();
