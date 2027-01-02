// Lapangan: sesi inspeksi GL (jejak GPS, scan tag, foto), scan tag umum, sulam vendor.
import { SB } from './sb.js';
import { S, L, ins, upd, $, $$, toast, sheet, confirmSheet, uid, nm, GPS, dist, waitGPS, scanQR, pickPhoto, newMap, locateControl, uploadOrQueue, fileUrl, loadAll, isOnline, flush, pending, rpcOrQueue, dropOutbox, cekTagManual, takeManual, scanInfo } from './core.js';
import { encodeSesiQR, parseSesiQR, isSesiQR, collector } from './timqr.js';
import * as G from './logic.js';
import { role, isRole, seesBlok, route, tagColor, tagItem } from './app.js';
const { esc, fmt, tgl, jam } = G;

// ---------- tim inspeksi: HP anggota (crew) bergabung ke sesi GL lewat QR ----------
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const agKey = sid => 'hm-ag-' + sid;
export const anggota = s => (S.sesi_anggota || []).filter(a => a.sesi_id === s.id).sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
// baris anggota milik HP ini (akun crew bisa dipakai di banyak HP, jadi dikenali dari penyimpanan HP)
export const myAg = s => { const id = lsGet(agKey(s.id)); const a = id && (S.sesi_anggota || []).find(x => x.id === id); return a && a.oleh === S.me.id && !a.selesai_at && !s.selesai_at ? a : null; };
const isLead = s => s.oleh === S.me.id && !s.selesai_at && !myAg(s);
const worker = s => !!s && !s.selesai_at && (isLead(s) || !!myAg(s));
const who = s => { const a = s && myAg(s); return a ? { pencatat: a.nama, anggota_id: a.id } : { pencatat: S.me.nama, anggota_id: null }; };
// sesi tim yang diikuti HP ini dan masih berjalan
export const mySesiTim = () => (S.sesi || []).find(s => !s.selesai_at && myAg(s));
// pembagian area: blok dibagi jalur memanjang sesuai jumlah orang (GL = jalur 1)
function zones(b, n) {
  const pts = []; const walk = c => Array.isArray(c[0]) ? c.forEach(walk) : pts.push(c); walk(b.geom.coordinates);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const wide = (x1 - x0) * Math.cos((y0 + y1) / 2 * Math.PI / 180) >= (y1 - y0);
  return Array.from({ length: n }, (_, i) => wide ? [[y0, x0 + (x1 - x0) * i / n], [y1, x0 + (x1 - x0) * (i + 1) / n]] : [[y1 - (y1 - y0) * i / n, x0], [y1 - (y1 - y0) * (i + 1) / n, x1]]);
}
const ZC = ['#29B6F6', '#FF9800', '#AB47BC', '#66BB6A', '#EF5350', '#FFEE58', '#8D6E63', '#26C6DA'];
export async function joinSesi(payload) {
  const q = await parseSesiQR(payload); if (!q) return toast('QR sesi tidak terbaca.');
  if (isRole('exdas', 'bumdes')) return toast('Akun vendor tidak bisa bergabung ke tim inspeksi GL.');
  if (!isOnline()) return toast('Bergabung ke sesi butuh sinyal. Setelah bergabung, pencatatan bisa tanpa sinyal.', 4500);
  try { await loadAll(); } catch (e) {}
  const s = S.sesi.find(x => x.id === q.s);
  if (!s || s.selesai_at) return toast('Sesi ini sudah ditutup atau tidak ditemukan.');
  if (s.kode !== q.k) return toast('QR sudah tidak berlaku. Minta GL menampilkan QR terbaru.');
  if (myAg(s)) { location.hash = '#sesi/' + s.id; return; }
  const nama = await new Promise(res => sheet(`<form class="stack" id="jn"><h2>Gabung inspeksi</h2><p class="small" style="margin:0">${esc(G.blokName(S.blokMap[s.blok_id]))} · ketua ${esc(nm(s.oleh))}</p>
    <label class="f" for="jnN">Nama Anda <small>tercatat di setiap scan</small><input id="jnN" value="${esc(lsGet('hm-nama-anggota') || '')}" autocomplete="name" required></label>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Gabung</button></div></form>`, (box, close) => {
    box.querySelector('[data-close]').addEventListener('click', () => res(null));
    box.querySelector('#jn').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#jnN').value.trim(); if (!v) return; close(); res(v); });
  }));
  if (!nama) return;
  const id = uid();
  try { await ins('sesi_anggota', { id, sesi_id: s.id, oleh: S.me.id, nama, kode: q.k, track: [] }, { offline: false }); }
  catch (e) { return toast(e.net ? 'Sinyal putus, coba lagi.' : 'Gagal bergabung: ' + e.message, 4500); }
  lsSet(agKey(s.id), id); lsSet('hm-nama-anggota', nama);
  toast('Bergabung. Kerjakan area warna Anda di peta.'); location.hash = '#sesi/' + s.id;
}
const timCfg = s => { try { return JSON.parse(localStorage.getItem('hm-tim-' + s.id) || 'null') || {}; } catch (e) { return {}; } };
// QR "Tambah anggota": berisi sesi, kode, nama blok, kotak area, jumlah orang, nomor jalur, dan daftar jenis
// supaya HP crew bisa bergabung tanpa login dan tanpa sinyal
function qrSheet(s, rerender) {
  const b = S.blokMap[s.blok_id], p = S.periode.find(x => x.id === s.periode_id);
  const pts = []; const walk = c => Array.isArray(c[0]) ? c.forEach(walk) : pts.push(c); if (b?.geom) walk(b.geom.coordinates);
  const bb = pts.length ? [Math.min(...pts.map(x => x[0])), Math.min(...pts.map(x => x[1])), Math.max(...pts.map(x => x[0])), Math.max(...pts.map(x => x[1]))].map(v => +v.toFixed(6)) : null;
  const ZK = 'hm-tim-' + s.id; let cfg; try { cfg = JSON.parse(localStorage.getItem(ZK) || 'null'); } catch (e) { cfg = null; }
  cfg = { n: Math.max(2, anggota(s).length + 2), z: anggota(s).length + 2, awas: false, ...(cfg || {}) };
  const z0 = () => cfg.awas ? 1 : 2, maxN = () => cfg.awas ? 7 : 8;
  const jenis = S.jenisAktif.map(j => [j.kode, j.nama, j.tipe === 'pionir' ? 1 : 0]);
  sheet(`<div class="stack" style="align-items:center;text-align:center"><h2>Tambah anggota tim</h2><p class="small" style="margin:0">Di HP crew: buka aplikasi → layar masuk → <b>Ikut inspeksi GL (scan QR)</b> → scan QR ini. Tidak perlu login dan <b>tidak perlu sinyal</b>.</p>
    <label style="display:flex;gap:10px;align-items:center;font-weight:600;align-self:stretch;text-align:left"><input type="checkbox" id="qrAw" ${cfg.awas ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none;margin:0"> GL hanya mengawasi (tidak menyapu jalur)</label>
    <div class="grid2" style="width:100%"><label class="f" for="qrN"><span id="qrNL">Jumlah orang (termasuk GL)</span><input id="qrN" type="number" min="1" max="8" inputmode="numeric" value="${cfg.n}"></label><label class="f" for="qrZ">QR untuk jalur<select id="qrZ"></select></label></div>
    <div id="qrS" style="background:#fff;padding:10px;border-radius:10px"></div><b id="qrL"></b>
    <button class="btn ghost block" id="qrNext">Anggota berikutnya ›</button>
    <p class="small muted" style="margin:0">Kode ${esc(s.kode)} · tiap anggota scan QR jalurnya sendiri. Jalur 1 = GL, kecuali GL hanya mengawasi.</p><button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const q = x => box.querySelector(x);
    const opts = () => { cfg.awas = q('#qrAw').checked; q('#qrNL').textContent = cfg.awas ? 'Jumlah crew yang menyapu' : 'Jumlah orang (termasuk GL)'; const n = Math.min(maxN(), Math.max(z0(), +q('#qrN').value || z0())); q('#qrN').value = n;
      q('#qrZ').innerHTML = Array.from({ length: n - z0() + 1 }, (_, i) => `<option value="${i + z0()}">Jalur ${i + z0()}</option>`).join(''); if (cfg.z > n || cfg.z < z0()) cfg.z = z0(); q('#qrZ').value = cfg.z; };
    const draw = async () => {
      cfg.n = Math.min(maxN(), Math.max(z0(), +q('#qrN').value || z0())); cfg.z = +q('#qrZ').value || z0(); try { localStorage.setItem(ZK, JSON.stringify(cfg)); } catch (e) {}
      const txt = await encodeSesiQR({ s: s.id, k: s.kode, b: G.blokName(b), t: s.tipe, pt: p?.tipe, g: S.me.nama, z: cfg.z, n: cfg.n, bb, j: jenis });
      const el = q('#qrS'); if (!el) return; el.innerHTML = ''; if (window.QRCode) new window.QRCode(el, { text: txt, width: 260, height: 260, correctLevel: window.QRCode.CorrectLevel.L });
      q('#qrL').textContent = `Jalur ${cfg.z} dari ${cfg.n}${cfg.awas ? ' · GL mengawasi' : ''}`;
    };
    opts(); draw();
    q('#qrN').addEventListener('change', () => { opts(); draw(); }); q('#qrZ').addEventListener('change', draw);
    q('#qrAw').addEventListener('change', () => { cfg.awas = q('#qrAw').checked; q('#qrN').value = Math.max(1, cfg.awas ? cfg.n - 1 : cfg.n + 1); cfg.z = z0(); opts(); draw(); });
    q('#qrNext').addEventListener('click', () => { cfg.z = cfg.z >= cfg.n ? z0() : cfg.z + 1; q('#qrZ').value = cfg.z; draw(); });
    box.querySelector('[data-close]').addEventListener('click', () => rerender());
  });
}
// GL: terima data anggota tanpa sinyal (QR "HMT1" dari HP crew), tampil langsung di sesi, terkirim ke server saat ada sinyal
async function terimaAnggota(s, rerender) {
  const col = collector(); let res = null;
  for (;;) {
    const t = await scanQR(res ? `QR berikutnya (${res.got}/${res.n} diterima${res.missing?.length ? ', kurang ' + res.missing.join(', ') : ''})` : 'Scan QR data di HP anggota'); if (!t) return;
    if (!t.startsWith('HMT1')) { toast('Bukan QR data anggota.'); continue; }
    const r = col.add(t); if (r.err) { toast(r.err, 3500); continue; }
    res = r; if (r.done) break; toast(`QR ${r.got}/${r.n} diterima. Scan QR berikutnya.`, 1500);
  }
  let d; try { d = await col.data(); } catch (e) { return toast('Data QR rusak. Ulangi dari awal.'); }
  // data dari sesi lain: tolak bila sesi itu ada (salah sesi); bila tidak dikenal (mis. sesi pagi yang hilang di HP GL), boleh dialihkan ke sesi ini
  if (d.s !== s.id) {
    if (S.sesi.some(x => x.id === d.s)) return toast('Data ini untuk sesi inspeksi lain.');
    if (!(await confirmSheet(`Data ${esc(d.nm)} berasal dari sesi inspeksi lain yang tidak ada di HP ini (mis. sesi sebelum logout). Masukkan ke sesi ini?`, 'Masukkan'))) return;
  }
  if (s.selesai_at) return toast('Sesi ini sudah ditutup.');
  const p = S.periode.find(x => x.id === s.periode_id), verif = s.tipe === 'verifikasi', now = new Date().toISOString();
  const judged = new Set(S.tag_event.filter(e => e.sesi_id === s.id).map(e => e.tag_id)), local = [], ok = [], skip = [];
  const ada = (S.sesi_anggota || []).find(a => a.id === d.a);
  local.push({ op: 'insert', t: 'sesi_anggota', rows: [{ ...(ada || {}), id: d.a, sesi_id: s.id, oleh: null, nama: d.nm, kode: d.k, track: d.tr || [], tamu: true, zona: d.z, joined_at: ada?.joined_at || now, selesai_at: d.sel ? (ada?.selesai_at || now) : ada?.selesai_at || null }] });
  const cek = [];
  const ev = (x, tipe, jenis) => ({ manual: !!x.manual, ket_manual: x.ket_manual || null, id: -Math.floor(Math.random() * 1e12), tag_id: x.tag, periode_id: s.periode_id, sesi_id: s.id, tipe, jenis: jenis || null, lon: x.lon, lat: x.lat, acc: x.acc, oleh: s.oleh, client_at: x.client_at, at: now, pencatat: d.nm, anggota_id: d.a });
  for (const x of d.it || []) {
    if (x.kind === 'baru') {
      if (verif) { skip.push(`${x.tag}: verifikasi tidak menerima tag baru`); continue; }
      if (S.tag.find(t => t.id === x.tag) || judged.has(x.tag)) { if (!judged.has(x.tag)) skip.push(`${x.tag}: sudah terpakai`); continue; }
      local.push({ op: 'insert', t: 'tag', rows: [{ id: x.tag, blok_id: s.blok_id, periode_id: s.periode_id, sumber: 'gl', lon: x.lon, lat: x.lat, acc: x.acc, low_acc: !!x.low, jalur: x.jalur, kondisi: x.kondisi, status: 'mati', created_by: s.oleh, pencatat: d.nm, created_at: now }] });
      local.push({ op: 'insert', t: 'tag_event', rows: [ev(x, 'mati', x.jenis)] }); judged.add(x.tag); ok.push(x.tag);
    } else if (x.kind === 'hidup' || x.kind === 'mati') {
      const t = S.tag.find(y => y.id === x.tag);
      if (!t || t.blok_id !== s.blok_id) { skip.push(`${x.tag}: bukan tag blok ini`); continue; }
      if (judged.has(x.tag)) continue;
      if (verif && !(t.sumber === 'gl' && t.periode_id === p.id)) { skip.push(`${x.tag}: bukan tag GL periode ini`); continue; }
      if (x.kind === 'hidup' && t.status === 'mati') { skip.push(`${x.tag}: masih mati (belum disulam)`); continue; }
      if (x.manual && t.lat && x.lat) { const jj = dist({ lat: t.lat, lon: t.lon }, { lat: x.lat, lon: x.lon }); if (jj > 30) cek.push(`${x.tag}: diketik manual, ${Math.round(jj)} m dari titik tag`); }
      const jn = x.kind === 'mati' ? L.events(t.id).filter(e => ['sulam', 'mati'].includes(e.tipe) && e.jenis).pop()?.jenis : null;
      local.push({ op: 'insert', t: 'tag_event', rows: [ev(x, x.kind, jn)] });
      local.push({ op: 'update', t: 'tag', match: { id: t.id }, patch: x.kind === 'hidup' ? { status: 'closed' } : { status: 'mati', sumber: 'gl', periode_id: s.periode_id } });
      judged.add(x.tag); ok.push(x.tag);
    }
  }
  const items = [...(d.it || []), ...(d.tr?.length ? [{ cid: 'trk-' + d.a, kind: 'track', track: d.tr }] : [])];
  try {
    const r = await rpcOrQueue('tim_kirim2', { p_sesi: s.id, p_kode: d.s === s.id ? d.k : (s.kode ?? null), p_anggota: d.a, p_token: d.tk, p_nama: d.nm, p_zona: d.z || null, p_items: items }, local);
    if (r.sent) { try { await loadAll(); } catch (e) {} }
    sheet(`<div class="stack"><h2>Data ${esc(d.nm)} diterima</h2><p style="margin:0">${ok.length} penilaian tag masuk ke sesi ini${d.sel ? '; bagian anggota ini tercatat selesai' : ''}. ${r.sent ? 'Sudah terkirim ke server.' : 'Tersimpan di HP Anda, terkirim otomatis saat ada sinyal.'}</p>
      ${cek.length ? `<div class="alert bad"><b>${cek.length} perlu dicek (kemungkinan salah ketik):</b><ul class="small" style="margin:4px 0 0;padding-left:18px">${cek.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}</ul><span class="small">Bila salah, minta anggota mencatat ulang lalu cek di "catatan diketik manual".</span></div>` : ''}
      ${skip.length ? `<div class="alert warn"><b>${skip.length} catatan tidak dipakai:</b><ul class="small" style="margin:4px 0 0;padding-left:18px">${skip.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <p class="note" style="margin:0">Minta ${esc(d.nm)} menekan <b>GL sudah men-scan semua QR</b> di HP-nya.</p><button class="btn block" data-close>OK</button></div>`, (box) => box.querySelector('[data-close]').addEventListener('click', () => rerender()));
  } catch (e) { toast(e.body?.message || e.message, 5000); }
}

const jenisOpts = (jalur, sel) => {
  const grp = jalur === 'pioneer' ? S.jenisAktif.filter(j => j.tipe === 'pionir') : S.jenisAktif.filter(j => j.tipe !== 'pionir');
  const rest = S.jenisAktif.filter(j => !grp.includes(j));
  return `<optgroup label="${jalur === 'pioneer' ? 'Fast growing (FG)' : 'Lokal & MPTS'}">${grp.map(j => `<option value="${j.kode}" ${j.kode === sel ? 'selected' : ''}>${esc(j.nama)}</option>`).join('')}</optgroup><optgroup label="Lainnya">${rest.map(j => `<option value="${j.kode}">${esc(j.nama)}</option>`).join('')}</optgroup>`;
};

// form tanaman mati (tag baru)
function deadForm(tagId, pos, title) {
  return new Promise(res => {
    sheet(`<form class="stack" id="df"><div class="row between"><h2>${esc(title)}</h2><span class="tagid">${esc(tagId)}</span></div>
      <p class="small" style="margin:0;${pos.low ? 'color:var(--warn);font-weight:600' : ''}">± ${fmt(pos.acc, 1)} m${pos.low ? ' · akurasi rendah, akan diberi catatan sulit ditemukan' : ''}</p>
      <div class="seg" role="group" aria-label="Jalur"><button type="button" class="on" data-j="pioneer">Jalur FG</button><button type="button" data-j="sisipan">Jalur sisipan</button></div>
      <label class="f" for="dfJ">Jenis yang mati<select id="dfJ">${jenisOpts('pioneer')}</select></label>
      <label class="f" for="dfK">Kondisi titik<select id="dfK">${G.KONDISI.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan tag</button></div></form>`, (box, close) => {
      let jalur = 'pioneer';
      box.querySelectorAll('[data-j]').forEach(b => b.addEventListener('click', () => { jalur = b.dataset.j; box.querySelectorAll('[data-j]').forEach(x => x.classList.toggle('on', x === b)); box.querySelector('#dfJ').innerHTML = jenisOpts(jalur); }));
      box.querySelector('[data-close]').addEventListener('click', () => res(null));
      box.querySelector('#df').addEventListener('submit', e => { e.preventDefault(); close(); res({ jalur, jenis: box.querySelector('#dfJ').value, kondisi: box.querySelector('#dfK').value }); });
    });
  });
}
async function newTag({ id, b, p, sesi, sumber }) {
  if (S.tag.find(t => t.id === id)) { toast('Tag ' + id + ' sudah terpakai di ' + G.blokName(S.blokMap[S.tag.find(t => t.id === id).blok_id]) + '.'); return null; }
  const pos = await waitGPS(6, 'Kunci posisi tag ' + id); if (!pos) return null;
  const f = await deadForm(id, pos, sumber === 'gl' ? 'Tag GL: tanaman mati' : 'Tag vendor: tanaman mati'); if (!f) return null;
  const w = who(sesi);
  await ins('tag', { id, blok_id: b.id, periode_id: p.id, sumber, lon: pos.lon, lat: pos.lat, acc: Math.round(pos.acc * 10) / 10, low_acc: !!pos.low, jalur: f.jalur, kondisi: f.kondisi, status: 'mati', created_by: S.me.id, ...(sesi ? { pencatat: w.pencatat } : {}) });
  await ins('tag_event', { tag_id: id, periode_id: p.id, sesi_id: sesi?.id || null, tipe: 'mati', jenis: f.jenis, lon: pos.lon, lat: pos.lat, acc: pos.acc, oleh: S.me.id, client_at: new Date().toISOString(), ...(sesi ? w : {}), ...takeManual(id) });
  toast(sumber === 'vendor' && p.tipe === 'rotasi' ? `Tag ${id} tersimpan. Pilih bibit yang disulam.` : `Tag ${id} tersimpan. Masuk ke ringkasan permintaan bibit.`);
  return id;
}
export async function vendorNewTag(b, p) {
  const id = await scanQR('Scan tag yang dipasang di ajir'); if (!id) return;
  if (!(await cekTagManual(id, b.id))) return;
  const nid = await newTag({ id, b, p, sesi: null, sumber: 'vendor' });
  // BUMDES perawatan: pasang tag dan langsung pilih bibit sulam dalam satu kali scan
  if (nid && isRole('bumdes') && p.tipe === 'rotasi') tagSheet(nid, null, () => route());
}

// ---------- sesi inspeksi / verifikasi ----------
let trackTimer = null, trackUnsub = null;
export function renderSesi(id, shell) {
  const s = S.sesi.find(x => x.id === id);
  if (!s) { shell('Sesi', '', '<p class="muted">Sesi tidak ditemukan.</p>'); return; }
  const p = S.periode.find(x => x.id === s.periode_id); const b = S.blokMap[s.blok_id];
  const lead = isLead(s), ag = myAg(s), mine = lead || !!ag;
  const tim = anggota(s); const cfgT = timCfg(s), awas = !!cfgT.awas;
  // nomor jalur: dari QR (zona) bila ada; GL = jalur 1 kecuali GL hanya mengawasi
  const zi = a => (a.zona ? a.zona : (awas ? tim.indexOf(a) + 1 : tim.indexOf(a) + 2)) - 1;
  const nZ = Math.max(awas ? 1 : 2, cfgT.n || 0, awas ? tim.length : tim.length + 1, ...tim.map(a => a.zona || 0));
  const myZ = ag ? zi(tim.find(x => x.id === ag.id) || ag) : (awas ? -1 : 0);
  const evs = S.tag_event.filter(e => e.sesi_id === s.id);
  const dead = new Set(evs.filter(e => e.tipe === 'mati').map(e => e.tag_id));
  const hidup = new Set(evs.filter(e => e.tipe === 'hidup').map(e => e.tag_id));
  const verif = s.tipe === 'verifikasi';
  const glTags = verif ? S.tag.filter(t => t.periode_id === p.id && t.sumber === 'gl') : [];
  const foto = s.foto || [];
  const LK = 'trk-' + s.id + (ag ? '-' + ag.id : ''); const base = ag ? ag.track || [] : s.track || []; let track = []; try { track = JSON.parse(localStorage.getItem(LK) || 'null') || base; } catch (e) { track = base; }
  const saveTrack = extra => ag ? upd('sesi_anggota', { id: ag.id }, { track, ...(extra || {}) }) : upd('sesi', { id: s.id }, { track, ...(extra || {}) });
  const el = shell((verif ? 'Verifikasi · ' : 'Inspeksi · ') + G.blokName(b), G.TIPE_LBL[p.tipe] + (p.tipe === 'rotasi' ? ' ' + p.nomor : ''), `<div class="stack">
    ${s.selesai_at ? `<div class="alert ok">Sesi ditutup ${tgl(s.selesai_at)} ${jam(s.selesai_at)} · hasil ${fmt(s.pct, 2)}%</div>` : ''}
    <div class="card"><div class="row between"><span class="gps" id="sAcc">± – m</span><span class="small muted" id="sInfo">${track.length} titik jejak</span></div><p class="note" id="sGpsMsg">${mine ? 'Jejak penyapuan direkam selama halaman ini terbuka. Jangan tutup layar terlalu lama.' : 'Sesi milik ' + esc(nm(s.oleh)) + '.'}</p>${ag ? `<p class="small" style="margin:4px 0 0">Anggota tim: <b>${esc(ag.nama)}</b> · area <b style="color:${ZC[myZ % ZC.length]}">jalur ${myZ + 1}</b> · ketua ${esc(nm(s.oleh))}</p>` : ''}</div>
    ${mine ? `<button class="btn big block" id="sScan">Scan tag</button>` : ''}
    ${(() => { const myLast = mine && !s.selesai_at ? evs.filter(e => e.oleh === S.me.id && !e.anggota_id).slice(-1)[0] : null, man = evs.filter(e => e.manual);
      return (myLast ? `<button class="btn ghost block" id="sUndo">Batalkan catatan terakhir saya (${esc(myLast.tag_id)} · ${esc(myLast.tipe)})</button>` : '') + (man.length ? `<button class="btn ghost block" id="sMan" style="border-color:var(--warn);color:var(--warn)">${man.length} catatan diketik manual · periksa</button>` : ''); })()}
    <div class="tiles"><div class="tile"><span>Mati di sesi ini</span><b>${dead.size}</b><span>${verif ? 'dari ' + glTags.length + ' tag GL' : 'tag GL baru + tag lama'}</span></div><div class="tile"><span>Hidup / closed</span><b>${hidup.size}</b><span>dinilai di sesi ini</span></div></div>
    <div class="map short" id="smap"></div>
    ${lead || tim.length ? `<div class="card stack"><div class="row between"><h2>Tim inspeksi (${tim.length + 1} orang${awas ? ', GL mengawasi' : ''})</h2>${lead ? '<button class="btn ghost sm" id="tmRf">Perbarui</button>' : ''}</div>
      <div class="list"><div class="item"><i class="sw" style="background:${ZC[0]};width:14px;height:14px;border-radius:3px;flex:none"></i><div class="grow"><b>${esc(nm(s.oleh))} (ketua)</b><span>${awas ? 'pengawas, tidak menyapu jalur' : 'jalur 1'} · ${evs.filter(e => !e.anggota_id).length} catatan</span></div></div>
      ${tim.map(a => `<div class="item"><i class="sw" style="background:${ZC[zi(a) % ZC.length]};width:14px;height:14px;border-radius:3px;flex:none"></i><div class="grow"><b>${esc(a.nama)}</b><span>jalur ${zi(a) + 1} · ${evs.filter(e => e.anggota_id === a.id).length} catatan · ${(a.track || []).length} titik jejak</span></div>${a.selesai_at ? '<span class="pill s-ok">Selesai</span>' : lead ? `<button class="btn ghost sm" data-agx="${a.id}">Tandai selesai</button>` : '<span class="pill s-pend">Bekerja</span>'}${lead ? `<button class="btn ghost sm" data-agbatal="${a.id}" style="color:var(--bad);border-color:var(--bad);margin-left:6px">Batalkan</button>` : ''}</div>`).join('')}</div>
      ${lead ? '<div class="grid2"><button class="btn" id="tmAdd">Tambah anggota (QR)</button><button class="btn ghost" id="tmGet">Terima data anggota (scan QR)</button></div><p class="note" style="margin:0">Anggota hanya mencatat di lapangan. Menutup sesi dan mengajukan BA tetap dari akun GL.</p>' : ''}</div>` : ''}
    ${verif ? `<div class="card stack"><h2>Tag GL yang diverifikasi</h2><div class="list">${glTags.map(t => { const d = dead.has(t.id), h = hidup.has(t.id); return `<a class="item" href="#" data-tag="${esc(t.id)}"><span class="tagid">${esc(t.id.slice(-6))}</span><div class="grow"><b>${d ? 'Mati lagi' : h ? 'Hidup' : 'Belum dinilai'}</b><span>${esc(G.JALUR(t.jalur))} · ${esc(G.KONDLBL[t.kondisi])}</span></div><span class="pill ${d ? 's-bad' : h ? 's-ok' : 's-idle'}">${d ? 'mati' : h ? 'hidup' : '–'}</span></a>`; }).join('')}</div></div>` : ''}
    <div class="card stack"><div class="row between"><h2>Foto kegiatan</h2><span class="small muted">${foto.length}/4 wajib</span></div><div class="photos">${[0, 1, 2, 3].map(i => `<button class="ph" data-ph="${i}" type="button" ${lead ? '' : 'disabled'} aria-label="Foto ${i + 1}">${foto[i] ? `<img data-src="${esc(foto[i])}" alt="Foto ${i + 1}">` : '+ foto'}</button>`).join('')}</div><p class="note">Ambil langsung dari kamera. Foto asli dihapus setelah scan BA bertanda tangan dikonfirmasi admin.</p></div>
    ${lead ? `<button class="btn block" id="sClose" ${foto.length >= 4 ? '' : 'disabled'}>Tutup sesi dan hitung hasil</button>${foto.length < 4 ? '<p class="note">Lengkapi 4 foto untuk menutup sesi.</p>' : ''}` : ''}
    ${ag ? '<button class="btn block" id="agDone">Bagian saya selesai</button><p class="note">Tekan setelah area Anda selesai disapu. Semua catatan harus sudah terkirim (butuh sinyal).</p>' : ''}
  </div>`);
  void el;
  // gambar foto
  $$('img[data-src]').forEach(async im => { try { im.src = await fileUrl('foto', im.dataset.src); } catch (e) {} });
  // peta
  const map = newMap($('#smap')); const gj = window.L.geoJSON(b.geom, { style: { color: '#fff', weight: 2, fillOpacity: .08 } }).addTo(map); map.fitBounds(gj.getBounds(), { padding: [10, 10] });
  if (lead || tim.length) { const zs = zones(b, nZ); zs.forEach((z, i) => window.L.rectangle(z, { color: ZC[i % ZC.length], weight: i === myZ ? 2.5 : 1, fillOpacity: i === myZ ? .18 : .06, dashArray: i === myZ ? null : '4 4', interactive: false }).addTo(map)); }
  if (lead || ag) { if (ag) window.L.polyline((s.track || []).map(x => [x[1], x[0]]), { color: ZC[0], weight: 2, opacity: .6 }).addTo(map); tim.filter(a => !ag || a.id !== ag.id).forEach(a => { const i = zi(a); window.L.polyline((a.track || []).map(x => [x[1], x[0]]), { color: ZC[i % ZC.length], weight: 2, opacity: .7 }).addTo(map); }); }
  const line = window.L.polyline(track.map(x => [x[1], x[0]]), { color: myZ < 0 ? '#ffffff' : ZC[myZ % ZC.length], weight: 3 }).addTo(map);
  S.tag.filter(t => t.blok_id === b.id && t.lat && (!verif || t.sumber === 'gl')).forEach(t => window.L.circleMarker([t.lat, t.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: dead.has(t.id) ? '#E0473B' : hidup.has(t.id) ? '#2F8A57' : tagColor(t), fillOpacity: 1 }).on('click', () => tagSheet(t.id, s)).addTo(map));
  locateControl(map);
  $$('[data-tag]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); tagSheet(a.dataset.tag, s); }));
  // jejak
  if (trackUnsub) { trackUnsub(); trackUnsub = null; } if (trackTimer) { clearInterval(trackTimer); trackTimer = null; }
  trackUnsub = GPS.sub(pos => {
    const a = $('#sAcc'); if (!a) { trackUnsub && trackUnsub(); return; }
    if (!pos) { $('#sGpsMsg').textContent = GPS.err || 'Menunggu GPS…'; return; }
    a.textContent = '± ' + pos.acc.toFixed(1) + ' m'; a.style.color = pos.acc <= 6 ? 'var(--ok)' : pos.acc <= 15 ? 'var(--warn)' : 'var(--bad)';
    if (!mine || pos.acc > 25) return;
    const last = track[track.length - 1];
    if (!last || dist({ lat: last[1], lon: last[0] }, pos) >= 3 || pos.t - last[3] > 30000) {
      track.push([+pos.lon.toFixed(7), +pos.lat.toFixed(7), Math.round(pos.acc), pos.t]); line.addLatLng([pos.lat, pos.lon]);
      try { localStorage.setItem(LK, JSON.stringify(track)); } catch (e) {}
      const inf = $('#sInfo'); if (inf) inf.textContent = track.length + ' titik jejak';
    }
  });
  if (mine) trackTimer = setInterval(() => { if (!document.getElementById('smap')) { clearInterval(trackTimer); return; } saveTrack().catch(() => {}); }, 60000);
  // tim
  const ta = $('#tmAdd'); if (ta) ta.addEventListener('click', async () => {
    // kode dibuat di HP GL; tanpa sinyal tersimpan dulu dan dikirim sebelum data anggota
    if (!s.kode) { const k = Math.random().toString(36).slice(2, 8).toUpperCase(); try { await upd('sesi', { id: s.id }, { kode: k }); s.kode = k; } catch (e) { return toast(e.message); } }
    qrSheet(s, () => renderSesi(id, shell));
  });
  const tg = $('#tmGet'); if (tg) tg.addEventListener('click', () => terimaAnggota(s, () => renderSesi(id, shell)));
  const tr = $('#tmRf'); if (tr) tr.addEventListener('click', async () => { tr.disabled = true; try { await flush(); await loadAll(); } catch (e) {} renderSesi(id, shell); });
  // batalkan anggota (uji coba / salah gabung): catatannya di sesi ini dihapus, jalurnya bisa dipakai lagi
  $$('[data-agbatal]').forEach(bt => bt.addEventListener('click', async () => {
    const a = tim.find(x => x.id === bt.dataset.agbatal), nEv = evs.filter(e => e.anggota_id === a.id).length;
    if (!(await confirmSheet(`Batalkan ${esc(a.nama)} dari tim?${nEv ? ` ${nEv} catatan tag miliknya di sesi ini ikut dihapus.` : ' Belum ada catatan tag.'} Jalurnya bisa dipakai lagi untuk anggota lain. HP ${esc(a.nama)} tidak bisa mengirim data ke sesi ini lagi.`, 'Batalkan anggota', true))) return;
    dropOutbox(o => o.op === 'rpc' && o.args?.p_anggota === a.id);
    const tagsHp = new Set(S.tag_event.filter(e => e.anggota_id === a.id && e.sesi_id === s.id).map(e => e.tag_id));
    const local = [{ op: 'delete', t: 'tag_event', match: { anggota_id: a.id } }, { op: 'delete', t: 'sesi_anggota', match: { id: a.id } },
      ...[...tagsHp].filter(tid => !S.tag_event.some(e => e.tag_id === tid && e.anggota_id !== a.id)).map(tid => ({ op: 'delete', t: 'tag', match: { id: tid } }))];
    try {
      const r = await rpcOrQueue('tim_batal_anggota', { p_anggota: a.id }, local);
      if (a.zona) { try { const ZK = 'hm-tim-' + s.id, c = JSON.parse(localStorage.getItem(ZK) || 'null') || {}; c.z = a.zona; localStorage.setItem(ZK, JSON.stringify(c)); } catch (e) {} }
      if (r.sent) { try { await loadAll(); } catch (e) {} }
      toast(`${a.nama} dibatalkan.${r.sent ? '' : ' Tersimpan di HP, dikirim saat ada sinyal.'}`, 3500); renderSesi(id, shell);
    } catch (e) { toast(e.body?.message || e.message, 4500); }
  }));
  $$('[data-agx]').forEach(bt => bt.addEventListener('click', async () => {
    const a = tim.find(x => x.id === bt.dataset.agx);
    if (!(await confirmSheet(`Tandai ${esc(a.nama)} selesai? Pakai ini hanya jika HP-nya mati atau ia sudah pulang. Catatan yang belum terkirim dari HP itu bisa tidak terhitung.`, 'Tandai selesai'))) return;
    try { await upd('sesi_anggota', { id: a.id }, { selesai_at: new Date().toISOString() }, { offline: false }); renderSesi(id, shell); } catch (e) { toast(e.net ? 'Butuh sinyal.' : e.message); }
  }));
  const ad = $('#agDone'); if (ad) ad.addEventListener('click', async () => {
    if (!(await confirmSheet('Bagian Anda sudah selesai disapu? Setelah ini HP Anda keluar dari sesi.', 'Selesai'))) return;
    ad.disabled = true;
    try { await saveTrack(); await flush(); } catch (e) {}
    if (pending()) { ad.disabled = false; return toast(`Masih ada ${pending()} catatan belum terkirim. Cari sinyal lalu tekan lagi.`, 4500); }
    try { await upd('sesi_anggota', { id: ag.id }, { track, selesai_at: new Date().toISOString() }, { offline: false }); }
    catch (e) { ad.disabled = false; return toast(e.net ? 'Butuh sinyal untuk menyelesaikan.' : e.message); }
    try { localStorage.removeItem(LK); } catch (e) {} lsSet(agKey(s.id), null);
    if (trackUnsub) trackUnsub(); clearInterval(trackTimer);
    toast('Terima kasih. Bagian Anda tercatat selesai.', 3500); location.hash = '#scan';
  });
  // scan
  const sc = $('#sScan'); if (sc) sc.addEventListener('click', async () => {
    const tid = await scanQR(verif ? 'Scan tag GL yang diverifikasi' : 'Scan tag di ajir'); if (!tid) return;
    if (!(await cekTagManual(tid, b.id))) return;
    const t = S.tag.find(x => x.id === tid);
    if (!t) {
      if (verif) return toast('Verifikasi hanya untuk tag GL periode ini.');
      await newTag({ id: tid, b, p, sesi: s, sumber: 'gl' }); return renderSesi(id, shell);
    }
    if (t.blok_id !== b.id) return toast(`Tag ${tid} milik ${G.blokName(S.blokMap[t.blok_id])}.`);
    if (verif && !(t.sumber === 'gl' && t.periode_id === p.id)) return toast('Verifikasi hanya untuk tag GL periode ini.');
    tagSheet(tid, s, () => renderSesi(id, shell));
  });
  // batalkan catatan terakhir (salah ketik / salah tag) selama sesi masih terbuka
  const un = $('#sUndo'); if (un) un.addEventListener('click', async () => {
    const e = evs.filter(x => x.oleh === S.me.id && !x.anggota_id).slice(-1)[0]; if (!e) return;
    if (!(await confirmSheet(`Batalkan catatan ${esc(e.tipe)} untuk tag ${esc(e.tag_id)}?${e.tipe === 'mati' && !L.events(e.tag_id).some(x => x !== e) ? ' Tag baru ini ikut dihapus.' : ''}`, 'Batalkan catatan', true))) return;
    try {
      if (e._pending) {
        // belum terkirim: buang dari antrean HP
        dropOutbox(o => o.op === 'insert' && ((o.t === 'tag_event' && o.rows.some(r => r.tag_id === e.tag_id && r.sesi_id === s.id && r.client_at === e.client_at)) || (o.t === 'tag' && o.rows.some(r => r.id === e.tag_id) && !L.events(e.tag_id).some(x => x !== e))));
        S.tag_event = S.tag_event.filter(x => x !== e); if (!S.tag_event.some(x => x.tag_id === e.tag_id)) S.tag = S.tag.filter(t => t.id !== e.tag_id);
      } else {
        const local = [{ op: 'delete', t: 'tag_event', match: { id: e.id } }]; if (!L.events(e.tag_id).some(x => x !== e)) local.push({ op: 'delete', t: 'tag', match: { id: e.tag_id } });
        const r = await rpcOrQueue('hapus_catatan_sesi', { p_event: e.id }, local); if (r.sent) { try { await loadAll(); } catch (x) {} }
      }
      toast('Catatan dibatalkan. Scan ulang tag yang benar.'); renderSesi(id, shell);
    } catch (x) { toast(x.body?.message || x.message, 4500); }
  });
  const mn = $('#sMan'); if (mn) mn.addEventListener('click', () => {
    const man = evs.filter(e => e.manual);
    sheet(`<div class="stack"><h2>Catatan diketik manual</h2><p class="small" style="margin:0">Nomor tag diketik tangan (QR tidak terbaca). Cocokkan dengan label di ajir bila ragu.</p>
      <div class="list">${man.map(e => { const t = S.tag.find(x => x.id === e.tag_id); const pos = GPS.pos; return `<div class="item"><div class="grow"><b>${esc(e.tag_id)}</b><span>${esc(e.tipe)} · ${esc(e.pencatat || nm(e.oleh))}${e.ket_manual ? ' · alasan: ' + esc(e.ket_manual) : ''}${t?.lat && e.lat ? ' · ' + Math.round(dist({ lat: t.lat, lon: t.lon }, { lat: e.lat, lon: e.lon })) + ' m dari titik tag' : ''}</span></div>${e.ket_manual ? '<span class="pill s-bad">dicek</span>' : ''}</div>`; }).join('')}</div>
      <button class="btn ghost block" data-close>Tutup</button></div>`);
  });
  // foto
  $$('[data-ph]').forEach(btn => btn.addEventListener('click', async () => {
    if (!mine) return; const i = +btn.dataset.ph; const blob = await pickPhoto({ gallery: true, title: 'Foto kegiatan inspeksi' }); if (!blob) return;
    const path = `${s.id}/${i + 1}-${Date.now()}.jpg`;
    try { btn.innerHTML = '…'; const how = await uploadOrQueue('foto', path, blob); const f = [...(s.foto || [])]; f[i] = path; await upd('sesi', { id: s.id }, { foto: f.filter(Boolean) }); if (how === 'queued') toast('Foto disimpan di HP, diunggah otomatis saat ada sinyal.'); renderSesi(id, shell); }
    catch (e) { toast(e.message); btn.innerHTML = '+ foto'; }
  }));
  // tutup sesi
  const cl = $('#sClose'); if (cl) cl.addEventListener('click', async () => {
    if (tim.length) { if (isOnline()) { try { await flush(); await loadAll(); } catch (e) {} } const blm = anggota(s).filter(a => !a.selesai_at); if (blm.length) return toast(`Belum selesai: ${blm.map(a => a.nama).join(', ')}. Minta mereka menekan "Bagian saya selesai", atau tandai selesai di daftar tim.`, 5500); if (anggota(s).length && S.tag_event.filter(e => e.sesi_id === s.id).length !== evs.length) return renderSesi(id, shell); }
    const realS = L.realisasi(b); const tot = realS.pio + realS.sis;
    const v2 = p.vendor === 'exdas' && (p.tipe === 'cek1' || p.hasil?.v2); // alur ExDAS baru: inspeksi 1 → BA Penilaian Penyelesaian Pekerjaan, inspeksi retensi → BA KPR
    const nDead = v2 && p.tipe === 'retensi' ? new Set([...dead, ...L.openBlok(b.id).map(t => t.id)]).size : dead.size, pct = tot ? (tot - nDead) / tot * 100 : 0;
    // alur Des 2026: BA menunggu sulam semua tanaman mati → tim inspeksi OK → SPV → Suptend → BA + termin
    const msgV2 = `Tanaman mati ${fmt(nDead)} dari ${fmt(tot)} tertanam · hidup ${fmt(pct, 2)}%. ${p.tipe === 'cek1' && pct < G.STD.ambang ? `Di bawah ${G.STD.ambang}%: BA belum bisa terbit. Vendor menyulam semua tanaman mati, lalu GL menginspeksi ulang ${G.RULE.umurSulam} hari setelah sulam terakhir.` : `Vendor menyulam semua tanaman mati; setelah tim inspeksi menyatakan OK, SPV lalu Suptend menyetujui ${p.tipe === 'cek1' ? 'BA Penilaian Penyelesaian Pekerjaan (termin 1 · 75%)' : 'BA Penilaian Pekerjaan Retensi (termin 2 · 25%)'}.`}`;
    if (v2) { if (!(await confirmSheet(`Tutup sesi dengan ${fmt(nDead)} tanaman mati? ${msgV2}`, 'Tutup sesi'))) return; }
    else  if (!(await confirmSheet(`Tutup sesi dengan ${dead.size} tanaman mati? Persen hidup ${fmt(pct, 2)}%. ${pct >= G.STD.ambang ? (p.vendor === 'exdas' ? (p.tipe === 'cek1' ? 'Vendor menyulam semua tag GL, lalu GL mengajukan BA Keberhasilan Penilaian.' : 'Vendor menyulam semua tag GL, lalu ExDAS mengajukan BA Keberhasilan Penilaian Retensi.') : 'Vendor wajib menyulam semua tag GL, lalu BA menunggu persetujuan Suptend.') : `Di bawah ${G.STD.ambang}%: vendor menyulam tag GL, lalu GL verifikasi ulang.`}`, 'Tutup sesi'))) return;
    try {
      await saveTrack({ selesai_at: new Date().toISOString() });
      const sesiList = S.sesi.filter(x => x.periode_id === p.id);
      const sen = L.sensus(p, b, sesiList);
      await upd('sesi', { id: s.id }, { pct: sen.pct, hasil: { rows: sen.rows, aktual: sen.aktual } });
      const openGl = L.openGL(p).length;
      const final = sen.pct >= G.STD.ambang, gl = { id: S.me.id, at: new Date().toISOString() };
      if (v2) { // BA (tabel tanaman mati) baru diproses setelah semua tanaman mati disulam dan dicek tim inspeksi
        const adaMati = nDead > 0;
        await upd('periode', { id: p.id }, { status: adaMati ? 'sulam_gl' : 'menunggu_spv', pct: sen.pct, hasil: { ...(p.hasil || {}), v3: true, final: p.tipe !== 'cek1' || final, rows: sen.rows, sesi_id: s.id, gl, ...(adaMati ? {} : { sulam_ok: gl }) } });
        try { localStorage.removeItem(LK); } catch (e) {}
        if (trackUnsub) trackUnsub(); clearInterval(trackTimer);
        toast(adaMati ? `Sesi ditutup · ${fmt(nDead)} tanaman mati. Vendor menyulam, lalu tim inspeksi cek hasil sulam.` : 'Sesi ditutup tanpa tanaman mati. Menunggu persetujuan SPV.', 4000);
        location.hash = '#blok/' + encodeURIComponent(b.id); return;
      }
      await upd('periode', { id: p.id }, { status: openGl || !final ? 'sulam_gl' : p.vendor === 'exdas' ? 'ajukan_ba' : 'menunggu_persetujuan', pct: sen.pct, hasil: { final, rows: sen.rows, sesi_id: s.id, gl: { id: S.me.id, at: new Date().toISOString() } } });
      try { localStorage.removeItem(LK); } catch (e) {}
      if (trackUnsub) trackUnsub(); clearInterval(trackTimer);
      toast(`Sesi ditutup · ${fmt(sen.pct, 2)}%. ${openGl ? openGl + ' tag GL dikirim ke vendor untuk disulam.' : p.vendor === 'exdas' ? (p.tipe === 'cek1' ? 'BA KP siap diajukan GL.' : 'BA KPR siap diajukan ExDAS.') : 'Menunggu persetujuan Suptend.'}`, 4000);
      location.hash = '#blok/' + encodeURIComponent(b.id);
    } catch (e) { toast(e.message); }
  });
}

// ---------- scan umum ----------
// cegah ketukan ganda: semua tombol aksi di lembar dikunci selama proses
function once(box, fn) { let busy = false; return async (...a) => { if (busy) return; busy = true; const bs = [...box.querySelectorAll('button.btn')], prev = bs.map(b => b.disabled); bs.forEach(b => b.disabled = true); try { await fn(...a); } finally { busy = false; if (box.isConnected) bs.forEach((b, i) => b.disabled = prev[i]); } }; }
export function openScan(shell) {
  const r = role();
  const tim = mySesiTim(); const myOpen = tim || S.sesi.find(x => x.oleh === S.me.id && !x.selesai_at && !myAg(x));
  const internal = !isRole('exdas', 'bumdes');
  shell('Scan tag', null, `<div class="stack">
    ${myOpen ? `<a class="item" href="#sesi/${myOpen.id}"><div class="grow"><b>${tim ? 'Sesi tim yang Anda ikuti' : 'Sesi inspeksi berjalan'}</b><span>${esc(G.blokName(S.blokMap[myOpen.blok_id]))}${tim ? ' · ketua ' + esc(nm(tim.oleh)) : ''}</span></div><span class="pill s-pend">Buka</span></a>` : ''}
    ${internal && !myOpen ? '<div class="alert">Ikut inspeksi GL: tekan <b>Scan QR</b> lalu arahkan ke QR "Tambah anggota" di HP GL.</div>' : ''}
    <button class="btn big block" id="scGo">Scan QR tag</button>
    <p class="note">${isRole('exdas') || isRole('bumdes') ? 'Scan tag untuk mencatat sulam, atau untuk memasang tag baru pada tanaman mati di blok yang sedang Anda kerjakan.' : 'Scan tag untuk melihat riwayat titik. Penilaian hidup/mati dilakukan dari dalam sesi inspeksi.'}</p>
    <div class="card stack"><h2>Tag terakhir saya</h2><div class="list">${S.tag_event.filter(e => e.oleh === S.me.id).slice(-10).reverse().map(e => S.tag.find(t => t.id === e.tag_id)).filter(Boolean).map(tagItem).join('') || '<p class="muted small" style="margin:0">Belum ada.</p>'}</div></div></div>`);
  $$('[data-tag]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); tagSheet(a.dataset.tag); }));
  $('#scGo').addEventListener('click', async () => {
    const id = await scanQR(); if (!id) return;
    if (id.startsWith('HMK1')) { const { terimaSuratJalan } = await import('./nursery.js'); await terimaSuratJalan(id); return openScan(shell); }
    if (isSesiQR(id)) return joinSesi(id);
    if (id.startsWith('HMT1')) return toast('Itu QR data anggota tim. Buka sesi inspeksi Anda lalu tekan "Terima data anggota (scan QR)".', 5000);
    if (!(await cekTagManual(id))) return;
    if (isOnline()) { try { await Promise.race([loadAll(), new Promise(ok => setTimeout(ok, 6000))]); } catch (e) {} } // stok & status terbaru sebelum mencatat
    const t = S.tag.find(x => x.id === id);
    if (t) { if (!seesBlok(S.blokMap[t.blok_id])) return toast('Tag ini bukan bagian pekerjaan akun Anda.'); return tagSheet(id, null, () => openScan(shell)); }
    if (isRole('exdas') || isRole('bumdes') || isRole('admin')) {
      const cands = S.blok.filter(b => seesBlok(b) && b.layer !== 'berhasil').map(b => ({ b, p: L.aktif(b.id) })).filter(x => x.p && x.p.status === 'pelaksanaan' && x.p.tipe !== 'cek1');
      if (!cands.length) return toast(`Tag ${id} tidak ditemukan di data HP Anda. Pastikan ada sinyal lalu scan ulang. Tag baru hanya bisa dipasang saat perawatan atau retensi sedang berjalan.`, 5000);
      const pick = cands.length === 1 ? cands[0] : await new Promise(res => sheet(`<div class="stack"><h2>Tag ${esc(id)} untuk blok mana?</h2><div class="list">${cands.map((c, i) => `<button class="item" data-i="${i}" style="font:inherit;text-align:left;width:100%"><div class="grow"><b>${esc(G.blokName(c.b))}</b><span>${G.TIPE_LBL[c.p.tipe]}</span></div></button>`).join('')}</div><button class="btn ghost" data-close>Batal</button></div>`, (box, close) => { box.querySelectorAll('[data-i]').forEach(x => x.addEventListener('click', () => { close(); res(cands[+x.dataset.i]); })); box.querySelector('[data-close]').addEventListener('click', () => res(null)); }));
      if (!pick) return;
      const nid = await newTag({ id, b: pick.b, p: pick.p, sesi: null, sumber: 'vendor' });
      if (nid && isRole('bumdes') && pick.p.tipe === 'rotasi') return tagSheet(nid, null, () => openScan(shell));
      return openScan(shell);
    }
    if (myOpen) { location.hash = '#sesi/' + myOpen.id; return; }
    toast('Tag ' + id + ' belum terdaftar. Tag baru dipasang dari sesi inspeksi.');
  });
}

// ---------- lembar tag ----------
export function tagSheet(id, sesi = null, after = null) {
  const t = S.tag.find(x => x.id === id); if (!t) return toast('Tag tidak ditemukan.');
  const b = S.blokMap[t.blok_id]; const p = L.aktif(b.id); const r = role();
  const ev = L.events(id); const dead = L.deadAt(t); const al = L.allowed(t);
  const lastS = ev.filter(e => e.tipe === 'sulam').pop(); const ageS = lastS ? G.diffDays(G.today(), G.tglWIB(lastS.at)) : null;
  const vendorOk = (isRole(G.vendorOf(b)) || isRole('admin')) && t.status === 'mati' && p && ((t.sumber === 'vendor' && p.status === 'pelaksanaan') || (t.sumber === 'gl' && p.status === 'sulam_gl') || (p.status === 'pelaksanaan' && p.tipe !== 'cek1'));
  const sesiOk = sesi && worker(sesi) && sesi.blok_id === b.id;
  const stok = L.stokTampung(b.id);
  let act = '';
  if (sesiOk) {
    const judged = S.tag_event.some(e => e.sesi_id === sesi.id && e.tag_id === id);
    const young = t.status === 'disulam' && ageS != null && ageS < G.RULE.umurSulam && !S.periode.find(x => x.id === sesi.periode_id)?.pp?.tanpa_jeda;
    act = judged ? '<div class="alert">Tag ini sudah dinilai di sesi ini.</div>' : young ? `<div class="alert warn">Sulaman baru ${ageS} hari. Bisa dinilai mulai ${tgl(G.addDays(G.tglWIB(lastS.at), G.RULE.umurSulam))}.</div>` :
      `<div class="grid2"><button class="btn" id="tHidup" ${t.status === 'mati' ? 'disabled' : ''}>Hidup</button><button class="btn bad" id="tMati">Mati</button></div>${t.status === 'mati' ? '<p class="note">Tag ini masih berstatus mati (belum disulam), otomatis dihitung mati.</p>' : ''}`;
  } else if (vendorOk) {
    // closing sulam: semua jenis bibit dibuka (stok & kondisi tidak membatasi), kecuali jenis yang sudah mati di titik ini
    const opts = S.jenis.filter(j => j.aktif !== false && !dead.has(j.kode)).sort((a, b) => ((stok[b.kode] > 0) - (stok[a.kode] > 0)) || String(a.nama).localeCompare(String(b.nama)));
    act = `<div class="sec"><h3>Scan sulam (${isRole('admin') ? 'vendor' : 'Anda'})</h3>${p.status === 'inspeksi' ? '<p class="err">Sesi inspeksi sedang terbuka. Sulam belum bisa dicatat.</p>' : opts.length ? `<label class="f" for="tJ">Jenis yang disulam <small>semua jenis, kecuali yang sudah mati di titik ini</small><select id="tJ">${opts.map(j => `<option value="${j.kode}">${esc(j.nama)}${stok[j.kode] > 0 ? ' (stok ' + fmt(stok[j.kode]) + ')' : ''}</option>`).join('')}</select></label><button class="btn block" id="tSulam">Tandai sudah disulam</button><p class="note">Posisi HP dicek: harus dalam 15 m${t.low_acc ? ' + ' + fmt(t.acc) + ' m (akurasi awal rendah)' : ''} dari titik tag.</p>` : '<p class="err">Semua jenis bibit sudah pernah mati di titik ini. Hubungi admin.</p>'}</div>`;
  }
  sheet(`<div class="stack"><div class="row between"><span class="tagid" style="font-size:16px">${esc(id)}</span><span class="pill ${t.status === 'closed' ? 's-ok' : t.status === 'disulam' ? 's-pend' : 's-bad'}">${t.status === 'mati' ? 'Mati' : t.status === 'disulam' ? 'Disulam' : 'Hidup, closed'}</span></div>
    <dl class="kv"><dt>Blok</dt><dd>${esc(G.blokName(b))}</dd><dt>Ditandai</dt><dd>${t.sumber === 'gl' ? 'GL owner' : 'Vendor'} · ${esc(t.pencatat || nm(t.created_by))}</dd><dt>Jalur</dt><dd>${esc(G.JALUR(t.jalur))}</dd><dt>Kondisi</dt><dd>${esc(G.KONDLBL[t.kondisi])}</dd><dt>Akurasi awal</dt><dd style="${t.low_acc ? 'color:var(--warn)' : ''}">± ${fmt(t.acc, 1)} m${t.low_acc ? ' · sulit ditemukan' : ''}</dd></dl>
    <div class="sec"><h3>Riwayat</h3><ul class="small" style="margin:0;padding-left:18px">${ev.map(e => `<li>${tgl(e.at)} ${jam(e.at)} · ${e.tipe === 'mati' ? 'Mati' : e.tipe === 'sulam' ? 'Disulam' : 'Hidup'}${e.jenis ? ': ' + esc(S.jenisMap[e.jenis]?.nama) : ''} · ${esc(e.pencatat || nm(e.oleh))}${e._pending ? ' (antre)' : ''}</li>`).join('')}</ul></div>
    <div class="sec"><h3>Jenis yang boleh untuk titik ini</h3><div class="chips">${al.map(j => `<span class="chip yes">${esc(j.nama)}</span>`).join('')}${[...dead].map(k => `<span class="chip no">${esc(S.jenisMap[k]?.nama || k)}</span>`).join('')}</div></div>
    ${act}<button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const done = () => { close(); after ? after() : route(); };
    const h = box.querySelector('#tHidup'); if (h) h.addEventListener('click', once(box, async () => {
      await ins('tag_event', { tag_id: id, periode_id: sesi.periode_id, sesi_id: sesi.id, tipe: 'hidup', oleh: S.me.id, client_at: new Date().toISOString(), lon: GPS.pos?.lon, lat: GPS.pos?.lat, acc: GPS.pos?.acc, ...who(sesi), ...takeManual(id) });
      await upd('tag', { id }, { status: 'closed' }); toast(id + ' hidup, titik ditutup.'); done();
    }));
    const m = box.querySelector('#tMati'); if (m) m.addEventListener('click', once(box, async () => {
      const jenis = lastS?.jenis || ev.filter(e => e.tipe === 'mati').pop()?.jenis;
      await ins('tag_event', { tag_id: id, periode_id: sesi.periode_id, sesi_id: sesi.id, tipe: 'mati', jenis, oleh: S.me.id, client_at: new Date().toISOString(), lon: GPS.pos?.lon, lat: GPS.pos?.lat, acc: GPS.pos?.acc, ...who(sesi), ...takeManual(id) });
      const patch = { status: 'mati' }; if (t.sumber !== 'gl' || t.periode_id !== sesi.periode_id) Object.assign(patch, { sumber: 'gl', periode_id: sesi.periode_id });
      await upd('tag', { id }, patch); toast(`${id} mati. ${S.jenisMap[jenis]?.nama || ''} dikeluarkan dari pilihan titik ini.`); done();
    }));
    const su = box.querySelector('#tSulam'); if (su) su.addEventListener('click', once(box, async () => {
      const jk = box.querySelector('#tJ').value;
      let pos = GPS.pos && Date.now() - GPS.pos.t < 20000 && GPS.pos.acc <= 15 ? GPS.pos : null;
      if (!pos) { pos = await waitGPS(15, 'Cek posisi di titik tag'); if (!pos) return; }
      if (t.lat) { const d = dist({ lat: t.lat, lon: t.lon }, pos); const lim = 15 + (t.low_acc ? Number(t.acc || 0) : 0); if (d > lim) return toast(`Posisi Anda ${fmt(d)} m dari titik tag (batas ${fmt(lim)} m). Dekati ajir lalu scan lagi.`, 4500); }
      await ins('tag_event', { tag_id: id, periode_id: p.id, tipe: 'sulam', jenis: jk, lon: pos.lon, lat: pos.lat, acc: pos.acc, oleh: S.me.id, client_at: new Date().toISOString(), ...takeManual(id) });
      await upd('tag', { id }, { status: 'disulam' }); toast(`${id} disulam ${S.jenisMap[jk]?.nama}. Bisa dinilai ${G.RULE.umurSulam} hari lagi.`); done();
    }));
  });
}
