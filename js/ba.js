// Berita acara: persetujuan Suptend, terbit nomor, tanda tangan elektronik, arsip foto (asli dihapus); cetak tag QR.
import { SB } from './sb.js';
import { S, L, ins, upd, $, $$, toast, confirmSheet, uid, nm, pickFile, fileUrl, notify } from './core.js';
import * as G from './logic.js';
import { isRole, seesBlok, seesBA, delegDari, delegKe } from './app.js';
import { tagihan } from './bayar.js';
import { bodySO } from './opname.js';
import { slipSheet, canUpah } from './upah.js';
import { SAT_URL, ORTHO, orthoUrl, SLOTS } from './offline.js';
const { esc, fmt, tgl, jam } = G;

const JUDUL = { PP: 'BERITA ACARA PENYELESAIAN PEKERJAAN', KP: 'BERITA ACARA KEBERHASILAN PENILAIAN', KPR: 'BERITA ACARA KEBERHASILAN PENILAIAN RETENSI', SO: 'BERITA ACARA STOCK OPNAME' };
const KODE = { PP: 'PP', KP: 'KP', KPR: 'KPR', SO: 'SO' };
// BA ExDAS alur baru: inspeksi 1 = BA Penilaian Penyelesaian Pekerjaan (tabel tanaman mati), retensi = BA Penilaian Pekerjaan Retensi
export const judul = a => a.data?.v2 ? (a.jenis === 'KP' ? 'BERITA ACARA PENILAIAN PENYELESAIAN PEKERJAAN' : a.jenis === 'KPR' ? 'BERITA ACARA PENILAIAN PEKERJAAN RETENSI' : JUDUL[a.jenis]) : JUDUL[a.jenis];
// angka → kata (untuk tanggal BA)
function terbilang(n) {
  const s = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  if (n < 12) return s[n]; if (n < 20) return terbilang(n - 10) + ' Belas'; if (n < 100) return (terbilang(Math.floor(n / 10)) + ' Puluh ' + terbilang(n % 10)).trim();
  if (n < 200) return ('Seratus ' + terbilang(n - 100)).trim(); if (n < 1000) return (terbilang(Math.floor(n / 100)) + ' Ratus ' + terbilang(n % 100)).trim();
  if (n < 2000) return ('Seribu ' + terbilang(n - 1000)).trim(); return (terbilang(Math.floor(n / 1000)) + ' Ribu ' + terbilang(n % 1000)).trim();
}
const hariPanjang = s => { const d = G.toDate(s), dd = d.getUTCDate(), mm = d.getUTCMonth(), yy = d.getUTCFullYear();
  return `${G.HARI[d.getUTCDay()]}, Tanggal ${terbilang(dd)} ${G.BLN_PANJANG[mm]} ${terbilang(yy)} (${String(dd).padStart(2, '0')}/${String(mm + 1).padStart(2, '0')}/${yy})`; };
const byJab = re => S.profiles.find(p => p.aktif !== false && re.test(p.jabatan || ''));
// penanda tangan: jika pemegang jabatan sedang job pending, kolomnya ditandatangani penerima dengan label "for"
export const asSig = (p, jab) => { if (!p) return { id: null, nama: '……………………', jabatan: jab }; const d = delegDari(p.id), q = d && S.profMap[d.ke]; return q ? { id: q.id, nama: q.nama, jabatan: jab, for: { id: p.id, nama: p.nama } } : { id: p.id, nama: p.nama, jabatan: jab }; };
// yang sedang menyetujui (akun ini): langsung, atau "for" bila memegang peran itu lewat job pending
export const actorSig = (roleKey, jab) => { const me = S.me; if (me.role === roleKey) return { id: me.id, nama: me.nama, jabatan: jab }; const d = delegKe().find(x => S.profMap[x.dari]?.role === roleKey); return { id: me.id, nama: me.nama, jabatan: jab, ...(d ? { for: { id: d.dari, nama: S.profMap[d.dari]?.nama } } : {}) }; };
// pelaku lama (mis. GL yang menginspeksi): "for" bila saat itu memegang peran lewat job pending
const forAt = (p, roleKey, jab, at) => { if (!p) return { id: null, nama: '……………………', jabatan: jab }; if (p.role === roleKey) return { id: p.id, nama: p.nama, jabatan: jab }; const day = String(at || G.today()).slice(0, 10); const d = (S.delegasi || []).find(x => x.ke === p.id && S.profMap[x.dari]?.role === roleKey && x.mulai <= day && day <= x.sampai && (!x.dicabut_at || x.dicabut_at.slice(0, 10) >= day)); return { id: p.id, nama: p.nama, jabatan: jab, ...(d ? { for: { id: d.dari, nama: S.profMap[d.dari]?.nama } } : {}) }; };
// satu orang tidak boleh menandatangani dua kolom di BA yang sama
export function dupSigner(ttd) { const seen = {}; for (const s of Object.values(ttd || {})) { if (!s?.id) continue; if (seen[s.id]) return `${s.nama} tercantum di dua kolom tanda tangan (${seen[s.id]} dan ${s.for ? 'for ' : ''}${s.jabatan}). BA belum bisa terbit: tunggu pemegang jabatan kembali atau limpahkan job pending ke orang lain.`; seen[s.id] = (s.for ? 'for ' : '') + s.jabatan; } return null; }
const signer = (re, jab) => asSig(byJab(re), jab);
const vendorSigner = v => { const p = S.profiles.find(x => x.role === v && x.aktif !== false); return { id: p?.id || null, nama: p?.nama || '……………………', jabatan: p?.jabatan || (v === 'exdas' ? 'Pelaksana ExDAS' : 'Ketua BUMDES') }; };

// ---------- arsip foto: salinan ringkas disimpan di BA, file asli dihapus ----------
async function archivePhotos(items) {
  const out = [];
  for (const it of items) {
    try {
      const url = await fileUrl('foto', it.path); const r = await fetch(url); const bl = await r.blob(); const bm = await createImageBitmap(bl);
      const k = Math.min(1, 1000 / Math.max(bm.width, bm.height)); const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); out.push({ ...it, src: c.toDataURL('image/jpeg', 0.6) });
    } catch (e) { out.push({ ...it, src: null }); }
  }
  return out;
}
const stamp = at => ({ at: at || new Date().toISOString() });
function signers(p, extra = {}) {
  const now = new Date().toISOString(), appr = { id: S.me.id, at: now };
  const sesiList = S.sesi.filter(s => s.periode_id === p.id && s.selesai_at);
  const glP = S.profMap[p.hasil?.gl?.id] || (sesiList.length ? S.profMap[sesiList[sesiList.length - 1].oleh] : null);
  const vendAt = extra.vendorAt || p.hasil?.diajukan?.at || p.vendor_selesai_at || now;
  const glAt = (p.tipe === 'cek1' && p.hasil?.diajukan?.at) || p.hasil?.gl?.at || sesiList[sesiList.length - 1]?.selesai_at || now;
  return {
    approver: appr,
    ttd: { dibuat: { ...asSig(S.profiles.find(x => x.role === 'spv' && x.aktif !== false) || byJab(/spv/i), 'SPV Reklamasi'), ...stamp(now) }, vendor: { ...vendorSigner(p.vendor), ...stamp(vendAt) }, gl: { ...forAt(glP, 'owner', 'GL Reklamasi', glAt), ...stamp(glAt) }, rs: { ...actorSig('suptend', 'Reclamation Suptend'), ...stamp(now) }, ktt: { ...signer(/ktt|kepala teknik/i, 'KTT PT Hamparan Mulya'), ...stamp(now) } }
  };
}
async function issue(p, b, jenis, base) {
  const dup = dupSigner(base.ttd); if (dup) throw new Error(dup);
  const unit = p.vendor === 'exdas' ? 'TEWEH' : 'BUMDES';
  const td = G.toDate(G.today()), rom = G.ROM[td.getUTCMonth()], th = td.getUTCFullYear(); const ids = [];
  for (const j of jenis) {
    const n = await SB.rpc('next_number', { p_name: `ba-${unit}-${th}`, p_n: 1 });
    const nomor = `${String(n).padStart(3, '0')}/HM/BA/${KODE[j]}/${unit}/${rom}/${th}`;
    const id = uid(); ids.push(id);
    await ins('ba', { id, jenis: j, unit, nomor, blok_id: b.id, periode_id: p.id, data: base, created_by: S.me.id, confirmed_by: S.me.id, confirmed_at: new Date().toISOString() }, { offline: false });
    await notify(Object.values(base.ttd || {}).map(s => s.id), `BA ${j} ${G.blokName(b)} sudah Anda tandatangani`, `Nomor ${nomor}. Tanda tangan elektronik atas nama Anda tercantum di BA ini.`, '#ba/' + id);
    for (const s of Object.values(base.ttd || {}).filter(s => s.for)) await notify([s.for.id], `BA ${j} ${G.blokName(b)} ditandatangani for Anda`, `${s.nama} menandatangani sebagai for ${s.jabatan} (job pending). Nomor ${nomor}.`, '#ba/' + id);
  }
  return ids;
}
function baseData(p, b) {
  const tanam = {}; S.tampung_log.filter(l => l.blok_id === b.id && l.tipe === 'tanam').forEach(l => { tanam[l.jenis] = (tanam[l.jenis] || 0) + l.n; });
  const sulam = {}; S.tag_event.filter(e => e.tipe === 'sulam' && e.jenis && S.tag.find(t => t.id === e.tag_id && t.periode_id === p.id)).forEach(e => { sulam[e.jenis] = (sulam[e.jenis] || 0) + 1; });
  return {
    blok: { id: b.id, nama: G.blokName(b), ha: b.ha, pit: b.pit, kode_bastl: b.kode_bastl, no_bastl: b.no_bastl, geom: b.geom },
    periode: { tipe: p.tipe, nomor: p.nomor, vendor: p.vendor, mulai_at: p.mulai_at, vendor_selesai_at: p.vendor_selesai_at || p.pp?.diajukan_at },
    pct: p.pct, rows: p.hasil?.rows, tanggal: G.today(), tanam, sulam, realisasi: L.realisasi(b),
    umur: b.tgl_tanam ? G.diffDays(G.today(), b.tgl_tanam) : null, esign: true, paket: p.tipe === 'rotasi' && p.hasil?.paket ? G.paketItems(p) : null,
    mat: (() => { const m = {}; (S.kirim_mat || []).filter(k => k.periode_id === p.id && k.status === 'diterima').forEach(k => { const sat = L.MAT[k.kel].sat; const v = (Number(k.n) - Number(k.sisa || 0)) * L.unitK(S.barang.find(x => x.nama === k.barang)?.satuan, sat); m[k.kel] = (m[k.kel] || 0) + v; }); return m; })()
  };
}
// ExDAS: BA Penyelesaian Pekerjaan diajukan vendor dengan 4 foto kegiatan
export async function approvePP(p) {
  const b = S.blokMap[p.blok_id];
  if (!(await confirmSheet(`Setujui BA Penyelesaian Pekerjaan ${esc(G.blokName(b))}? BA terbit dengan tanda tangan elektronik semua pihak. Foto asli diarsipkan ringkas di BA lalu dihapus dari penyimpanan.`, 'Setujui & terbitkan'))) return;
  { const dup = dupSigner(signers(p).ttd); if (dup) return toast(dup, 7000); }
  try {
    toast('Menerbitkan BA…', 8000);
    const fotos = await archivePhotos((p.pp?.foto || []).map((path, i) => ({ path, label: G.PP_FOTO[i], ...(p.pp?.meta?.[i] || {}) })));
    const base = { ...baseData(p, b), ...signers(p, { vendorAt: p.pp?.diajukan_at }), foto: fotos.map(({ path, ...x }) => x), periode: { ...baseData(p, b).periode, vendor_selesai_at: p.pp?.diajukan_at } };
    const ids = await issue(p, b, ['PP'], base);
    await upd('periode', { id: p.id }, { status: 'siap_inspeksi', pp: { ...p.pp, approved_at: new Date().toISOString(), approved_by: S.me.id, ba_id: ids[0] } }, { offline: false });
    const paths = (p.pp?.foto || []).filter(Boolean); if (paths.length) await SB.remove('foto', paths).catch(() => {});
    toast(`BA PP terbit. GL owner menginspeksi penanaman ${G.mg(G.RULE.jedaCek1)} lagi.`); location.hash = '#ba/' + ids[0];
  } catch (e) { toast(e.message, 5000); }
}
export async function approvePeriode(p) {
  const b = S.blokMap[p.blok_id];
  const v2 = p.vendor === 'exdas' && (p.tipe === 'cek1' || p.hasil?.v2); // alur ExDAS baru: BA terbit dulu, sulam menyusul
  if (!p.hasil?.final || !G.lulusTanam(p)) return toast(`Hasil belum ≥ ${G.STD.ambang}%. BA tidak bisa terbit.`);
  if (!v2 && L.openGL(p).length) return toast('Masih ada tag GL yang belum disulam vendor.');
  const mati = v2 ? (p.hasil?.rows?.[2]?.m ?? 0) : 0;
  if (!(await confirmSheet(v2 ? `Setujui ${p.tipe === 'cek1' ? 'BA Penilaian Penyelesaian Pekerjaan' : 'BA Penilaian Pekerjaan Retensi'} ${esc(G.blokName(b))}: ${fmt(mati)} tanaman mati, hidup ${fmt(p.pct, 2)}%? BA terbit dengan tanda tangan elektronik${p.hasil?.v3 ? (p.tipe === 'cek1' ? ', lalu termin 1 (75%) siap ditagih. Inspeksi retensi (termin 2) 2 minggu lagi.' : ', lalu termin 2 (25%) siap ditagih dan blok diserahkan ke perawatan.') : p.tipe === 'cek1' ? ', lalu termin pembayaran 75% siap ditagih. Vendor menyulam semua tanaman mati; inspeksi retensi 2 minggu lagi.' : '. Vendor tetap menyulam tanaman mati; termin 25% siap ditagih setelah sulam selesai.'}` : `Setujui hasil ${fmt(p.pct, 2)}% di ${esc(G.blokName(b))} dan terbitkan BA dengan tanda tangan elektronik? Foto inspeksi asli diarsipkan ringkas di BA lalu dihapus dari penyimpanan.`, 'Setujui & terbitkan'))) return;
  { const dup = dupSigner(signers(p).ttd); if (dup) return toast(dup, 7000); }
  try {
    toast('Menerbitkan BA…', 8000);
    // ExDAS: PP sudah terbit di awal → cek1 = KP saja, retensi = KPR. BUMDES: PP + KP.
    const jenis = p.tipe === 'retensi' ? ['KPR'] : p.vendor === 'exdas' ? ['KP'] : ['PP', 'KP'];
    const sesiList = S.sesi.filter(s => s.periode_id === p.id && s.selesai_at);
    const items = sesiList.flatMap(s => (s.foto || []).map(path => { const ts = +(/-(\d{12,})\./.exec(path)?.[1] || 0); const near = (s.track || []).reduce((best, q) => !best || Math.abs(q[3] - ts) < Math.abs(best[3] - ts) ? q : best, null); return { path, label: 'Foto inspeksi', at: ts ? new Date(ts).toISOString() : null, lat: near?.[1], lon: near?.[0] }; }));
    const fotos = await archivePhotos(items);
    // BUMDES: 4 foto kegiatan perawatan dari vendor → lampiran BA Penyelesaian Pekerjaan
    const ppItems = p.vendor === 'bumdes' ? (p.pp?.foto || []).map((path, i) => path && ({ path, label: G.ppFotoLbl(p)[i], ...(p.pp?.meta?.[i] || {}) })).filter(Boolean) : [];
    const fotoPP = ppItems.length ? await archivePhotos(ppItems) : [];
    const base = { ...baseData(p, b), ...signers(p), sesi: sesiList.map(s => s.id), foto: fotos.map(({ path, ...x }) => x), ...(fotoPP.length ? { foto_pp: fotoPP.map(({ path, ...x }) => x) } : {}), ...(v2 ? { v2: true, termin: p.tipe === 'cek1' ? { ke: 1, persen: 75 } : { ke: 2, persen: 25 } } : {}) };
    const ids = await issue(p, b, jenis, base);
    // retensi ExDAS baru: bila masih ada tanaman mati, vendor menyulam dulu (status sulam_gl) sebelum pekerjaan ditutup
    const sisa = v2 && p.tipe === 'retensi' ? L.openBlok(b.id).length : 0;
    await upd('periode', { id: p.id }, sisa ? { status: 'sulam_gl', hasil: { ...(p.hasil || {}), ba_id: ids[0] } } : { status: 'selesai' }, { offline: false });
    const paths = [...items, ...ppItems].map(x => x.path); if (paths.length) { await SB.remove('foto', paths).catch(() => {}); for (const s of sesiList) await upd('sesi', { id: s.id }, { foto: [] }, { offline: false }).catch(() => {}); }
    if (p.tipe === 'cek1') await ins('periode', { id: uid(), blok_id: b.id, tipe: 'retensi', nomor: 1, vendor: 'exdas', status: 'pelaksanaan', mulai_at: new Date().toISOString(), ...(v2 ? { hasil: { v2: true, v3: !!p.hasil?.v3 } } : {}) });
    if (p.tipe === 'retensi' && !sisa) await upd('blok', { id: b.id }, { tgl_tanam: G.today(), layer: 'perawatan', asal_bastl: true }); // penanaman closed: blok diserahkan ke perawatan BUMDES
    if (p.tipe === 'rotasi') await upd('blok', { id: b.id }, { tgl_rotasi_terakhir: G.today() });
    toast(`BA terbit: ${jenis.join(' + ')}.${v2 ? p.tipe === 'cek1' ? ' Termin 75% siap ditagih.' : sisa ? ` Vendor menyulam ${sisa} tanaman mati, lalu termin 25% siap ditagih.` : ' Termin 25% siap ditagih.' : ''}`);
    location.hash = '#ba/' + ids[0];
  } catch (e) { toast(e.message, 5000); }
}

// ---------- daftar BA ----------
export function renderBAList(shell) {
  const wait = S.periode.filter(p => ['menunggu_persetujuan', 'pp_diajukan'].includes(p.status) && seesBlok(S.blokMap[p.blok_id]) && (!isRole('exdas', 'bumdes') || isRole(p.vendor)));
  const list = S.ba.filter(seesBA).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  shell('Berita acara', null, `<div class="stack">
    ${wait.length ? `<div class="card stack"><h2>Menunggu persetujuan Suptend (${wait.length})</h2><div class="list">${wait.map(p => `<a class="item" href="#blok/${encodeURIComponent(p.blok_id)}"><div class="grow"><b>${esc(G.blokName(S.blokMap[p.blok_id]))} · ${p.status === 'pp_diajukan' ? 'BA Penyelesaian Pekerjaan' : G.TIPE_LBL[p.tipe]}</b><span>${p.status === 'pp_diajukan' ? 'Diajukan ExDAS ' + tgl(p.pp?.diajukan_at) : `Hasil ${fmt(p.pct, 2)}% ${p.hasil?.final ? '· siap disetujui' : ''}`}</span></div>${isRole('suptend') ? '<span class="pill s-warn">Setujui</span>' : ''}</a>`).join('')}</div></div>` : ''}
    ${(S.opname || []).filter(o => o.status === 'selesai').map(o => `<div class="card stack"><h2>BA Stock Opname menunggu persetujuan</h2><a class="item" href="#nursery"><div class="grow"><b>Stock opname bibit nursery</b><span>Selesai ${tgl(o.selesai_at)}</span></div>${isRole('suptend') ? '<span class="pill s-warn">Setujui</span>' : ''}</a></div>`).join('')}
    ${(() => { if (isRole('bumdes', 'nursery', 'crew')) return ''; const rows = S.blok.filter(b => seesBlok(b)).flatMap(b => tagihan(b).filter(x => x.siap && !x.tagih && x.nilai > 0).map(x => ({ b, x }))); const slip = canUpah() ? '<div class="grid2"><button class="btn ghost" data-bslip="exdas">Slip gaji ExDAS</button><button class="btn ghost" data-bslip="bumdes">Slip gaji BUMDES</button></div>' : ''; return rows.length ? `<div class="card stack"><h2>Tagihan vendor siap ditagih (${rows.length})</h2><div class="list">${rows.map(({ b, x }) => `<a class="item" href="#blok/${encodeURIComponent(b.id)}"><div class="grow"><b>${esc(G.blokName(b))} · ${esc(x.judul)}</b><span>${x.vendor === 'bumdes' ? 'BUMDES' : 'ExDAS'} · ${fmt(x.ha, 2)} ${esc(x.satuan)} · Rp ${fmt(x.nilai)}</span></div><span class="pill s-ok">Siap</span></a>`).join('')}</div>${slip}</div>` : slip ? `<div class="card">${slip}</div>` : ''; })()}
    <div class="card stack"><h2>Arsip BA (${list.length})</h2>${list.length ? `<div class="list">${list.map(a => `<a class="item" href="#ba/${a.id}"><div class="grow"><b>BA ${esc(a.jenis)} · ${esc(a.data?.blok?.nama || '')}${a.batal ? ' <span class="pill s-bad">Dibatalkan</span>' : ''}</b><span class="mono">${esc(a.nomor)}</span><span>${tgl(a.created_at)}</span></div><span class="pill ${a.data?.esign || a.confirmed_at ? 's-ok' : a.scan_path ? 's-pend' : 's-idle'}">${a.data?.esign ? 'Final · TTE' : a.confirmed_at ? 'Final' : a.scan_path ? 'Scan diunggah' : 'Perlu ttd'}</span></a>`).join('')}</div>` : '<p class="muted small" style="margin:0">Belum ada BA. BA terbit setelah hasil ≥ ${G.STD.ambang}%, semua tag GL disulam, dan disetujui owner.</p>'}</div></div>`);
  $$('[data-bslip]').forEach(b => b.addEventListener('click', () => slipSheet({ vendor: b.dataset.bslip }, () => renderBAList(shell))));
}

// ---------- dokumen ----------
const kop = () => `<div class="kop"><img src="img/logo.svg" alt="PT Hamparan Mulya"><small>PT HAMPARAN MULYA · Site Muara Teweh<br>Departemen Reklamasi</small></div>`;
let CUR = null; // BA yang sedang ditampilkan (untuk QR tanda tangan)
const vUrl = (id, k) => new URL(`v.html?b=${id}&s=${k}`, location.href).href;
const ttdBox = (cols, items) => `<div class="ttd" style="grid-template-columns:repeat(${cols},1fr)">${items.map(([lbl, s]) => { const k = CUR?.data?.esign && s.at ? Object.keys(CUR.data.ttd || {}).find(x => CUR.data.ttd[x] === s) : null; return `<div>${lbl ? lbl + '<br>' : ''}${s.for ? 'for ' : ''}${esc(s.jabatan)}${k ? `<div class="sigqr" data-qr="${esc(vUrl(CUR.id, k))}" title="Scan untuk verifikasi"></div><em class="esign q">Ditandatangani elektronik<br>${tgl(s.at)} ${jam(s.at)} WIB</em>` : s.at ? `<em class="esign">✓ Ditandatangani elektronik<br>${tgl(s.at)} ${jam(s.at)} WIB</em>` : ''}<span${s.at ? ' class="es"' : ''}>${esc(s.nama)}</span></div>`; }).join('')}</div>`;
function sensusTbl(rows) {
  return `<table class="g"><thead><tr><th rowspan="2">Jalur</th><th colspan="3">Jumlah tanaman (pohon)</th><th rowspan="2">Keberhasilan</th></tr><tr><th>Realisasi</th><th>Mati</th><th>Hidup</th></tr></thead><tbody>${rows.map(r => `<tr${r.n === 'Jumlah' ? ' style="font-weight:700"' : ''}><td>${esc(r.n)}</td><td style="text-align:right">${fmt(r.r)}</td><td style="text-align:right">${fmt(r.m)}</td><td style="text-align:right">${fmt(r.h)}</td><td style="text-align:right">${fmt(r.p, 2)}%</td></tr>`).join('')}</tbody></table>`;
}
function idTbl(d, extra = []) {
  const v = d.periode.vendor === 'exdas' ? 'ExDAS (Pelaksana Penanaman)' : 'BUMDES (Pelaksana Perawatan)';
  const rows = [['Lokasi / blok', d.blok.nama], ['Pit', d.blok.pit || '–'], ['Luas', fmt(d.blok.ha, 2) + ' Ha'], ...(d.blok.kode_bastl ? [['Kode BASTL', d.blok.kode_bastl + (d.blok.no_bastl ? ' (' + d.blok.no_bastl + ')' : '')]] : []), ['Pelaksana', v], ...extra];
  return `<table class="id">${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>: ${esc(b)}</td></tr>`).join('')}</table>`;
}
const hariTgl = s => { const d = G.toDate(s); return `${G.HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${G.BLN_PANJANG[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
function bodyPP(a) {
  const d = a.data;
  if (d.periode.vendor === 'exdas') {
    const ha = d.blok.ha, n = G.needs(ha), rl = d.realisasi;
    const keg = [['Pemasangan ajir', fmt(n.lubang), 'batang'], ['Pembuatan lubang tanam', fmt(n.lubang), 'lubang'], ['Pemberian pupuk dasar (kohe ' + G.STD.koheKg + ' kg/lubang)', fmt(d.mat?.kohe != null ? d.mat.kohe * G.STD.kohe : n.pupuk), 'kg'], ['Penanaman tanaman fast growing (4×4 m)', fmt(rl.pio), 'pohon'], ['Penanaman tanaman sisipan (6×8 m)', fmt(rl.sis), 'pohon'], ['Pemupukan NPK (50 g/pohon)', fmt(d.mat?.npk != null ? d.mat.npk : n.npk, 1), 'kg'], ['Penaburan LCC / cover crop', fmt(d.mat?.lcc != null ? d.mat.lcc : n.lcc, 1), 'kg']];
    return `<p>Pada hari ini ${hariTgl(d.tanggal)}, telah diselesaikan pekerjaan penanaman reklamasi dengan rincian:</p>${idTbl(d, [['Mulai', tgl(d.periode.mulai_at)], ['Lapor selesai', tgl(d.periode.vendor_selesai_at)]])}
      <table class="g" style="margin-top:10px"><thead><tr><th>No</th><th>Kegiatan</th><th>Volume</th><th>Satuan</th></tr></thead><tbody>${keg.map((k, i) => `<tr><td>${i + 1}</td><td>${k[0]}</td><td style="text-align:right">${k[1]}</td><td>${k[2]}</td></tr>`).join('')}</tbody></table>
      ${Object.keys(d.tanam || {}).length ? (() => { const e = Object.entries(d.tanam), h = Math.ceil(e.length / 2), two = e.length > 4, c = ([k, v]) => `<td>${esc(S.jenisMap[k]?.nama || k)}</td><td style="text-align:right">${fmt(v)}</td>`;
        return `<p style="margin-bottom:4px">Rincian jenis tertanam:</p><table class="g"><thead><tr><th>Jenis</th><th>Jumlah</th>${two ? '<th>Jenis</th><th>Jumlah</th>' : ''}</tr></thead><tbody>${two ? e.slice(0, h).map((x, i) => `<tr>${c(x)}${e[h + i] ? c(e[h + i]) : '<td></td><td></td>'}</tr>`).join('') : e.map(x => `<tr>${c(x)}</tr>`).join('')}</tbody></table>`; })() : ''}
      <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>${ttdBox(2, [['Dibuat oleh,', d.ttd.dibuat], ['Pelaksana,', d.ttd.vendor]])}${ttdBox(2, [['Mengetahui,', d.ttd.rs], ['Mengetahui,', d.ttd.ktt]])}`;
  }
  const n = G.needs(d.blok.ha); const keg = d.umur != null && d.umur >= 365 ? 'Penyiangan' : 'Pendangiran';
  return `<p>Pada hari ini ${hariTgl(d.tanggal)}, telah diselesaikan pekerjaan perawatan tanaman reklamasi rotasi ke-${d.periode.nomor} dengan rincian:</p>${idTbl(d, [['Rotasi ke', String(d.periode.nomor)], ['Mulai', tgl(d.periode.mulai_at)], ['Lapor selesai', tgl(d.periode.vendor_selesai_at)]])}
    <table class="g" style="margin-top:10px"><thead><tr><th>No</th><th>Kegiatan</th><th>Volume</th><th>Satuan</th></tr></thead><tbody>${(d.paket || G.PAKET_STD).map((x, i) => { const r = x === 'tebas' ? [keg, fmt(d.blok.ha, 2), 'Ha'] : x === 'pupuk' ? [`Pemupukan NPK (${G.STD.npkRawatG} g/pohon)`, fmt(d.mat?.npk != null ? d.mat.npk : n.npkRawat, 1), 'kg'] : x === 'sulam' ? ['Penyulaman', fmt(Object.values(d.sulam || {}).reduce((a, y) => a + y, 0)), 'pohon'] : x === 'semprot' ? [`Penyemprotan Round Up (${G.STD.roundup} L/Ha; ${fmt(d.mat?.roundup != null ? d.mat.roundup : n.roundup, 1)} liter)`, fmt(d.blok.ha, 2), 'Ha'] : [G.ITEM_RAWAT[x]?.lbl || x, fmt(d.blok.ha, 2), 'Ha'];
      return `<tr><td>${i + 1}</td><td>${r[0]}</td><td style="text-align:right">${r[1]}</td><td>${r[2]}</td></tr>`; }).join('')}</tbody></table>
    ${Object.keys(d.sulam || {}).length ? `<p style="margin-bottom:4px">Rincian sulam per jenis:</p><table class="g"><thead><tr><th>Jenis</th><th>Jumlah</th></tr></thead><tbody>${Object.entries(d.sulam).map(([k, v]) => `<tr><td>${esc(S.jenisMap[k]?.nama || k)}</td><td style="text-align:right">${fmt(v)}</td></tr>`).join('')}</tbody></table>` : ''}
    <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>${ttdBox(2, [['Dibuat oleh,', d.ttd.dibuat], ['Pelaksana,', d.ttd.vendor]])}${ttdBox(2, [['Mengetahui,', d.ttd.rs], ['Mengetahui,', d.ttd.ktt]])}`;
}
function bodyKPv2(a) {
  const d = a.data, ret = a.jenis === 'KPR', r = d.rows?.[2] || { r: 0, m: 0, h: 0, p: 0 }, tglTxt = (() => { const x = G.toDate(d.tanggal); return `${x.getUTCDate()} ${G.BLN_PANJANG[x.getUTCMonth()]} ${x.getUTCFullYear()}`; })();
  const td = 'style="text-align:center"';
  const tbl = ret
    ? `<table class="g" style="margin:6px auto 0;min-width:70%"><thead><tr><th>No</th><th>Jumlah Tanaman</th><th>Hidup</th><th>Mati</th><th>Persentase Hidup</th></tr></thead><tbody><tr><td ${td}>1</td><td ${td}>${fmt(r.r)}</td><td ${td}>${fmt(r.h)}</td><td ${td}>${fmt(r.m)}</td><td ${td}>${fmt(r.p, 1)}%</td></tr></tbody></table>`
    : `<table class="g" style="margin:6px auto 0;min-width:70%"><thead><tr><th>No</th><th>Jumlah Tanaman Tertanam</th><th>Tanaman Mati</th><th>Persentase Mati</th></tr></thead><tbody><tr><td ${td}>1</td><td ${td}>${fmt(r.r)}</td><td ${td}>${fmt(r.m)}</td><td ${td}>${fmt(r.r ? r.m / r.r * 100 : 0, 1)}%</td></tr></tbody></table>`;
  const id = `<table class="id"><tr><td>Blok</td><td>: ${esc(d.blok.nama)}</td></tr><tr><td>Luas</td><td>: ${fmt(d.blok.ha, 2)} Ha</td></tr>${d.blok.kode_bastl ? `<tr><td>Kode BASTL</td><td>: ${esc(d.blok.kode_bastl)}</td></tr>` : ''}<tr><td>Hasil Penilaian</td><td>:</td></tr></table>`;
  const intro = ret ? `telah dilakukan penilaian retensi hasil pekerjaan Penanaman di Area Reklamasi PT. Hamparan Mulya dengan hasil sebagai berikut:`
    : `telah dilakukan penilaian penyelesaian pekerjaan Penanaman di Area Reklamasi PT. Hamparan Mulya, 2 (dua) minggu setelah Berita Acara Penyelesaian Pekerjaan, dengan metode sensus (penyapuan seluruh jalur dan pencatatan seluruh tanaman mati), dengan hasil sebagai berikut:`;
  const after = ret ? '' : `<p>Seluruh tanaman mati hasil penilaian ini wajib disulam oleh pelaksana. Penilaian retensi dilakukan 2 (dua) minggu setelah berita acara ini dengan metode yang sama.</p>`;
  return `<p style="text-indent:40px;text-align:justify">Pada hari ini ${hariPanjang(d.tanggal)} ${intro}</p>${id}${tbl}${after}
    <p style="text-indent:40px;text-align:justify">Demikian Berita Acara ini dibuat dengan sebenar-benarnya, agar dapat dipergunakan sebagaimana mestinya.</p><p>Muara Teweh, ${tglTxt}</p>
    ${ttdBox(2, [['Dibuat oleh,', d.ttd.dibuat], ['Pelaksana', d.ttd.vendor]])}<p style="text-align:center;font-weight:700;margin:10px 0 0">Mengetahui,</p>${ttdBox(2, [['', d.ttd.rs], ['', d.ttd.ktt]])}`;
}
function bodyKP(a) {
  if (a.data?.v2) return bodyKPv2(a);
  const d = a.data; const ret = a.jenis === 'KPR';
  const ttdTop = d.periode.vendor === 'bumdes' ? ttdBox(3, [['Dibuat oleh,', d.ttd.dibuat], ['Disetujui,', d.ttd.vendor], ['Diperiksa,', d.ttd.gl]]) : ttdBox(2, [['Dibuat oleh,', d.ttd.dibuat], ['Disetujui,', d.ttd.vendor]]);
  return `<p>Pada hari ini ${hariTgl(d.tanggal)}, telah dilakukan penilaian keberhasilan tanaman${ret ? ' masa retensi' : ''} dengan metode sensus (penyapuan seluruh jalur, pencatatan tanaman mati) pada:</p>${idTbl(d)}
    <p style="margin-bottom:4px">Hasil sensus:</p>${sensusTbl(d.rows)}
    <p>Dengan persentase keberhasilan <b>${fmt(d.pct, 2)}%</b> (≥ ${G.STD.ambang}%), pekerjaan dinyatakan <b>BERHASIL</b>${ret ? ' dan masa retensi selesai' : ''}. Seluruh tanaman mati hasil inspeksi telah disulam dan diverifikasi.</p>
    <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>${ttdTop}${ttdBox(2, [['Mengetahui,', d.ttd.rs], ['Mengetahui,', d.ttd.ktt]])}`;
}
function mapSVG(d, tags, tracks) {
  const rings = [];
  const g = d.blok.geom; const polys = g ? (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) : [];
  polys.forEach(pl => pl.forEach(r => rings.push(r)));
  // batas peta = blok + titik tag; jejak GPS di luar batas dipotong, tidak memperkecil peta
  const pts = [...rings.flat(), ...tags.filter(t => t.lon).map(t => [t.lon, t.lat])];
  if (!pts.length) tracks.forEach(t => pts.push(...t.pts));
  if (!pts.length) return '<p class="small">Tidak ada geometri.</p>';
  const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length, k = Math.cos(lat0 * Math.PI / 180), m = 40 / 111320;
  const xs = pts.map(p => p[0] * k), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs) - m * k, x1 = Math.max(...xs) + m * k, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m;
  const W = 700, H = 460, pad = 16, s = Math.min((W - 2 * pad) / (x1 - x0 || 1e-6), (H - 2 * pad) / (y1 - y0 || 1e-6));
  const P = p => [(pad + (p[0] * k - x0) * s).toFixed(1), (pad + (y1 - p[1]) * s).toFixed(1)];
  const mPer = 111320 * k; const bar = [10, 20, 50, 100, 200, 500].find(q => q * s / mPer > 60) || 500;
  const col = { mati: '#E0473B', disulam: '#4F86C6', closed: '#2F8A57', foto: '#7B3FA0' };
  const inView = p => { const [x, y] = P(p).map(Number); return x > -60 && x < W + 60 && y > -60 && y < H + 60; };
  // citra latar: Esri + ortho drone gabungan (utama lalu mingguan di atasnya), ubin ditempatkan per sudut
  const lonA = ((0 - pad) / s + x0) / k, lonB = ((W - pad) / s + x0) / k, latA = y1 + pad / s, latB = y1 - (H - pad) / s;
  const zWant = Math.max(12, Math.min(20, Math.round(Math.log2(360 * k * s / 384))));
  const t2lon = (x, n) => x / n * 360 - 180, t2lat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  const tiles = (tpl, z, bnd) => { if (!tpl) return ''; const n = 2 ** z, tx = lon => Math.floor((lon + 180) / 360 * n), ty = lat => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n); let out = '';
    for (let x = tx(lonA); x <= tx(lonB); x++) for (let y = ty(latA); y <= ty(latB); y++) { const w = t2lon(x, n), e = t2lon(x + 1, n), nn = t2lat(y, n), so = t2lat(y + 1, n);
      if (bnd && (e < bnd[0] || w > bnd[2] || nn < bnd[1] || so > bnd[3])) continue; const [ax, ay] = P([w, nn]).map(Number), [bx, by] = P([e, so]).map(Number);
      out += `<image href="${tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y)}" x="${ax.toFixed(1)}" y="${ay.toFixed(1)}" width="${(bx - ax + .6).toFixed(1)}" height="${(by - ay + .6).toFixed(1)}" preserveAspectRatio="none"/>`; }
    return out; };
  const citra = tiles(SAT_URL, Math.min(zWant, 19)) + SLOTS.map(([kk]) => { const o = ORTHO[kk]; return o ? tiles(orthoUrl(kk), Math.max(o.minzoom || 0, Math.min(zWant, o.maxzoom || 20)), o.bounds) : ''; }).join('');
  const lp = G.labelPt(g); const lbl = lp ? (() => { const [lx, ly] = P([lp[1], lp[0]]); return `<g font-family="Arial" text-anchor="middle" paint-order="stroke" stroke="#000" stroke-width="3" stroke-linejoin="round" fill="#fff"><text x="${lx}" y="${ly}" font-size="17" font-weight="700">${esc(d.blok.nama || '')}</text><text x="${lx}" y="${Number(ly) + 17}" font-size="12.5" font-weight="600">${fmt(d.blok.ha, 2)} Ha</text></g>`; })() : '';
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;border:1px solid #999;background:#dfe5df" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="cpm"><rect width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#cpm)">${citra}
    ${rings.map(r => `<polygon points="${r.map(p => P(p).join(',')).join(' ')}" fill="#FFE14D" fill-opacity=".12" stroke="#FFE14D" stroke-width="2.2"/>`).join('')}
    ${tracks.map(t => { const q = t.pts.filter(inView); return q.length ? `<polyline points="${q.map(p => P(p).join(',')).join(' ')}" fill="none" stroke="${t.c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" stroke-opacity=".9"/>${q.map(p => { const [x, y] = P(p); return `<circle cx="${x}" cy="${y}" r="2" fill="${t.c}"/>`; }).join('')}` : ''; }).join('')}
    ${tags.filter(t => t.lon).map(t => { const [x, y] = P([t.lon, t.lat]); return `<circle cx="${x}" cy="${y}" r="4.5" fill="${col[t.status] || '#E0473B'}" stroke="#fff" stroke-width="1.2"/>`; }).join('')}${lbl}</g>
    <g transform="translate(${W - pad - 16},${pad})"><rect x="-6" y="-4" width="24" height="40" rx="3" fill="#fff" fill-opacity=".85"/><path d="M0 18 L6 0 L12 18 L6 13 Z" fill="#111"/><text x="6" y="30" font-size="11" text-anchor="middle" font-family="Arial">U</text></g>
    <g transform="translate(${pad},${H - pad})"><rect x="-5" y="-17" width="${(bar * s / mPer + 10).toFixed(1)}" height="26" rx="3" fill="#fff" fill-opacity=".85"/><rect width="${(bar * s / mPer).toFixed(1)}" height="5" fill="#111"/><text y="-4" font-size="10" font-family="Arial">${bar} m</text></g>
    <text x="${W - 6}" y="${H - 6}" text-anchor="end" font-size="9" font-family="Arial" fill="#fff" stroke="#000" stroke-width="2.4" paint-order="stroke">Citra: ${SLOTS.filter(([kk]) => ORTHO[kk]).map(([kk, l]) => `${l.toLowerCase()} ${ORTHO[kk].tanggal || ''}`).join(', ')}${Object.keys(ORTHO).length ? ', ' : ''}Esri World Imagery</text></svg>`;
}
const fotoGrid = list => `<div class="fotos">${list.map(f => `<figure>${f.src ? `<img src="${f.src}" alt="${esc(f.label || 'Foto')}">` : f.path ? `<img data-foto="${esc(f.path)}" alt="${esc(f.label || 'Foto')}">` : '<div class="small">foto tidak tersedia</div>'}<figcaption>${esc(f.label || '')}${f.at ? ' · ' + tgl(f.at) + ' ' + jam(f.at) : ''}${f.lat ? ` · ${(+f.lat).toFixed(6)}, ${(+f.lon).toFixed(6)}` : ''}</figcaption></figure>`).join('')}</div>`;
function lampiranPP(a) {
  const d = { ...a.data, foto: a.data.foto_pp || a.data.foto }; const rawat = d.periode?.tipe === 'rotasi'; const qrTxt = `${a.nomor}|${d.blok.nama}|PP|${a.id}`;
  return `<div class="doc pgbreak">${kop()}<h4>LAMPIRAN</h4><p class="nomor">${esc(a.nomor)}</p>
    <p style="margin:0 0 6px"><b>1. Peta blok dan lokasi foto</b></p>${mapSVG(d, (d.foto || []).filter(f => f.lon).map(f => ({ lon: f.lon, lat: f.lat, status: 'foto' })), [])}${(d.foto || []).some(f => f.lon) ? '<p class="small" style="font-family:Arial;font-size:10px;margin:4px 0"><span style="color:#7B3FA0">●</span> lokasi foto kegiatan (GPS foto)</p>' : ''}
    <p style="margin:10px 0 4px"><b>2. Foto kegiatan ${rawat ? 'perawatan' : 'penanaman'}</b></p>${d.foto?.length ? fotoGrid(d.foto) : '<p class="small">Tidak ada foto.</p>'}
    <div style="display:flex;gap:12px;align-items:center;margin-top:12px"><div id="baqr" data-qr="${esc(qrTxt)}"></div><p class="small" style="font-family:Arial;font-size:10px;margin:0">Kode verifikasi dokumen<br>${esc(a.nomor)}<br>ID ${esc(a.id)}</p></div></div>`;
}
const DAYC = ['#1F6FB5', '#D9822B', '#7B3FA0', '#2A9D8F', '#C2185B', '#6D4C41', '#455A64'];
function lampiran(a) {
  const d = a.data; const sesiList = (d.sesi || []).map(id => S.sesi.find(s => s.id === id)).filter(Boolean);
  const tags = S.tag.filter(t => t.periode_id === a.periode_id && t.blok_id === d.blok.id);
  // jejak per hari per orang (ketua GL + anggota tim)
  const srcs = sesiList.flatMap(s => [{ who: nm(s.oleh), tr: s.track || [] }, ...(S.sesi_anggota || []).filter(x => x.sesi_id === s.id).map(x => ({ who: x.nama, tr: x.track || [] }))]);
  const days = {}; srcs.forEach(o => o.tr.forEach(p => { const k = G.tglWIB(new Date(p[3]).toISOString()) + '|' + o.who; (days[k] = days[k] || []).push([p[0], p[1]]); }));
  const multi = srcs.filter(o => o.tr.length).length > sesiList.length;
  const tracks = Object.keys(days).sort().map((k, i) => ({ day: k.split('|')[0], who: k.split('|')[1], pts: days[k], c: DAYC[i % DAYC.length] }));
  const team = [...new Set(sesiList.flatMap(s => (S.sesi_anggota || []).filter(x => x.sesi_id === s.id).map(x => x.nama)))];
  const dead = {}; tags.forEach(t => { const e = S.tag_event.find(x => x.tag_id === t.id && x.tipe === 'mati'); const j = e?.jenis || '–'; dead[j] = (dead[j] || 0) + 1; });
  const fotos = sesiList.flatMap(s => (s.foto || []).map(path => ({ path, s })));
  const qrTxt = `${a.nomor}|${d.blok.nama}|${fmt(d.pct, 2)}%|${a.id}`;
  return `<div class="doc pgbreak">${kop()}<h4>LAMPIRAN</h4><p class="nomor">${esc(a.nomor)}</p>
    <p style="margin:0 0 6px"><b>1. Peta jejak penyapuan dan titik tag</b></p>${mapSVG(d, tags, tracks)}
    <p class="small" style="font-family:Arial;font-size:10px;margin:4px 0">${tracks.map(t => `<span style="display:inline-block;margin-right:10px"><i style="display:inline-block;width:14px;height:3px;background:${t.c};vertical-align:middle"></i> ${tgl(t.day)}${multi ? ' · ' + esc(t.who) : ''}</span>`).join('')}<span style="color:#E0473B">●</span> mati &nbsp;<span style="color:#4F86C6">●</span> disulam &nbsp;<span style="color:#2F8A57">●</span> closed</p>
    ${team.length ? `<p class="small" style="font-family:Arial;font-size:10px;margin:2px 0">Tim inspeksi: ${esc([...new Set(sesiList.map(s => nm(s.oleh)))].join(', '))} (ketua), ${esc(team.join(', '))}</p>` : ''}
    <p style="margin:10px 0 4px"><b>2. Rekap tanaman mati per jenis</b></p><table class="g"><thead><tr><th>Jenis mati</th><th>Titik</th></tr></thead><tbody>${Object.entries(dead).map(([k, v]) => `<tr><td>${esc(S.jenisMap[k]?.nama || k)}</td><td style="text-align:right">${v}</td></tr>`).join('') || '<tr><td colspan="2">Tidak ada</td></tr>'}</tbody></table>
    ${Object.keys(d.sulam || {}).length ? `<p style="margin:10px 0 4px"><b>Jenis bibit penyulaman</b></p><table class="g"><tbody>${Object.entries(d.sulam).map(([k, v]) => `<tr><td>${esc(S.jenisMap[k]?.nama || k)}</td><td style="text-align:right">${v}</td></tr>`).join('')}</tbody></table>` : ''}
    <p style="margin:10px 0 4px"><b>3. Daftar titik</b></p><table class="g"><thead><tr><th>Tag</th><th>Sumber</th><th>Jalur</th><th>Kondisi</th><th>Koordinat</th><th>Status</th></tr></thead><tbody>${tags.map(t => `<tr><td>${esc(t.id)}</td><td>${t.sumber === 'gl' ? 'GL' : 'Vendor'}</td><td>${esc(G.JALUR(t.jalur))}</td><td>${esc(G.KONDLBL[t.kondisi] || '')}</td><td>${(+t.lat).toFixed(6)}, ${(+t.lon).toFixed(6)}</td><td>${esc(t.status)}</td></tr>`).join('') || '<tr><td colspan="6">Tidak ada</td></tr>'}</tbody></table>
    <p style="margin:10px 0 4px"><b>4. ${d.v2 ? `Dokumentasi Kegiatan Penilaian${a.jenis === 'KPR' ? ' Retensi' : ' Pekerjaan'}` : 'Foto kegiatan inspeksi'}</b></p>${d.foto ? fotoGrid(d.foto) : a.confirmed_at && a.scan_path ? '<p class="small">Foto asli telah dihapus setelah scan BA dikonfirmasi; arsip foto ada di scan BA.</p>' : fotoGrid(fotos.map(f => { const ts = +(/-(\d{12,})\./.exec(f.path)?.[1] || 0); return { path: f.path, label: 'Foto inspeksi', at: ts ? new Date(ts).toISOString() : null }; }))}
    <div style="display:flex;gap:12px;align-items:center;margin-top:12px"><div id="baqr" data-qr="${esc(qrTxt)}"></div><p class="small" style="font-family:Arial;font-size:10px;margin:0">Kode verifikasi dokumen<br>${esc(a.nomor)}<br>ID ${esc(a.id)}</p></div></div>`;
}
export function renderBA(id, shell) {
  const a = S.ba.find(x => x.id === id && seesBA(x));
  if (!a) return shell('BA', null, '<div class="card"><p>BA tidak ditemukan.</p></div>');
  const d = a.data; const kp = a.jenis === 'KP' || a.jenis === 'KPR';
  const sib = S.ba.filter(x => x.periode_id && x.periode_id === a.periode_id && x.id !== a.id);
  const admin = isRole('suptend'); CUR = a;
  shell('BA ' + a.jenis, d.blok?.nama, `<div class="stack">
    ${a.batal ? `<div class="alert bad"><b>BA ini DIBATALKAN</b> oleh ${esc(nm(a.batal.oleh))} ${tgl(a.batal.at)} ${jam(a.batal.at)}. Alasan: ${esc(a.batal.alasan || '')}. Penanaman dibuka kembali; BA PP baru terbit setelah vendor menyelesaikan ulang.</div>` : ''}
    <div class="card stack noprint"><div class="row between"><b class="mono small">${esc(a.nomor)}</b><span class="pill ${d.esign || a.confirmed_at ? 's-ok' : a.scan_path ? 's-pend' : 's-idle'}">${d.esign ? 'Final · tanda tangan elektronik' : a.confirmed_at ? 'Final' : a.scan_path ? 'Menunggu konfirmasi' : 'Perlu tanda tangan'}</span></div>
      ${sib.map(x => `<a class="item" href="#ba/${x.id}"><div class="grow"><b>BA ${esc(x.jenis)} pasangan</b><span class="mono">${esc(x.nomor)}</span></div></a>`).join('')}
      <div class="grid2"><button class="btn" id="bPrint">Cetak / simpan PDF</button>${a.scan_path ? '<button class="btn ghost" id="bScanV">Lihat scan</button>' : '<span></span>'}</div>
      ${!d.esign && (admin || isRole('spv', 'admrek')) ? `<button class="btn ghost block" id="bScan">${a.scan_path ? 'Ganti' : 'Unggah'} scan BA bertanda tangan</button>` : ''}
      ${!d.esign && (admin || isRole('spv', 'admrek')) && a.scan_path && !a.confirmed_at ? `<button class="btn block" id="bConf">${kp ? 'Konfirmasi scan & hapus foto asli inspeksi' : 'Konfirmasi scan'}</button>` : ''}
      <p class="note">${d.esign ? `Ditandatangani secara elektronik oleh semua pihak, disetujui ${esc(nm(d.approver?.id))} ${tgl(d.approver?.at)} ${jam(d.approver?.at)} WIB. Keaslian dapat dicek lewat kode QR di lampiran.` : `Cetak, tanda tangan basah semua pihak, lalu unggah scan-nya.${kp ? ' Setelah admin konfirmasi, 4 foto inspeksi asli dihapus permanen.' : ''}`}</p></div>
    <div class="doc">${kop()}<h4>${judul(a)}</h4><p class="nomor">Nomor: ${esc(a.nomor)}</p>${a.jenis === 'SO' ? bodySO(a, ttdBox) : kp ? bodyKP(a) : bodyPP(a)}${d.esign && a.sidik ? `<p class="sidik">Sidik dokumen <b>${esc(a.sidik)}</b> · scan QR tanda tangan untuk memeriksa keaslian. Sidik di halaman verifikasi harus sama dengan yang tercetak di sini.</p>` : ''}</div>
    ${a.jenis === 'SO' ? '' : kp ? lampiran(a) : d.foto_pp || d.foto ? lampiranPP(a) : ''}</div>`);
  $('#bPrint').addEventListener('click', () => window.print());
  $$('.sigqr').forEach(el => { if (window.QRCode) new window.QRCode(el, { text: el.dataset.qr, width: 160, height: 160, correctLevel: window.QRCode.CorrectLevel.M }); });
  const qr = $('#baqr'); if (qr && window.QRCode) new window.QRCode(qr, { text: qr.dataset.qr, width: 84, height: 84, correctLevel: window.QRCode.CorrectLevel.M });
  $$('img[data-foto]').forEach(async im => { try { im.src = await fileUrl('foto', im.dataset.foto); } catch (e) {} });
  const sv = $('#bScanV'); if (sv) sv.addEventListener('click', async () => { try { window.open(await SB.signedUrl('scan', a.scan_path), '_blank'); } catch (e) { toast(e.message); } });
  const su = $('#bScan'); if (su) su.addEventListener('click', async () => {
    const f = await pickFile('image/*,application/pdf'); if (!f) return;
    const ext = /pdf/.test(f.type) ? 'pdf' : 'jpg'; const path = `ba/${a.id}.${ext}`;
    try { su.disabled = true; su.textContent = 'Mengunggah…'; await SB.upload('scan', path, f); await upd('ba', { id: a.id }, { scan_path: path }, { offline: false }); toast('Scan terunggah.'); renderBA(id, shell); }
    catch (e) { toast(e.net ? 'Unggah butuh sinyal.' : e.message); su.disabled = false; }
  });
  const cf = $('#bConf'); if (cf) cf.addEventListener('click', async () => {
    if (!(await confirmSheet(kp ? 'Scan sudah benar dan lengkap ditandatangani? Foto asli inspeksi untuk BA ini akan dihapus permanen.' : 'Scan sudah benar dan lengkap ditandatangani?', kp ? 'Konfirmasi & hapus' : 'Konfirmasi', kp))) return;
    try {
      if (kp) {
        const sesiList = (d.sesi || []).map(x => S.sesi.find(s => s.id === x)).filter(Boolean);
        const paths = sesiList.flatMap(s => s.foto || []);
        if (paths.length) await SB.remove('foto', paths);
        for (const s of sesiList) await upd('sesi', { id: s.id }, { foto: [] }, { offline: false });
      }
      await upd('ba', { id: a.id }, { confirmed_by: S.me.id, confirmed_at: new Date().toISOString() }, { offline: false });
      toast(kp ? 'BA final. Foto asli dihapus.' : 'BA final.'); renderBA(id, shell);
    } catch (e) { toast(e.message); }
  });
}

// ---------- cetak tag QR ----------
let lastTags = null;
export function renderCetakTag(shell) {
  shell('Cetak tag', null, `<div class="stack">
    <div class="card stack noprint"><p class="small" style="margin:0">Pesan nomor tag berurutan lalu cetak. Tag belum terikat ke blok; terikat saat scan pertama di lapangan.</p>
      <div class="grid2"><label class="f" for="ctN">Jumlah tag<input id="ctN" type="number" min="1" max="500" value="40" inputmode="numeric"></label><label class="f" for="ctS">Ukuran<select id="ctS"><option value="label" selected>Stiker 100×50 mm · 2 QR</option><option value="30">Kertas biasa 30 mm</option><option value="40">Kertas biasa 40 mm</option><option value="50">Kertas biasa 50 mm</option></select></label></div>
      <button class="btn" id="ctGo">Pesan nomor & tampilkan</button>${lastTags ? (lastTags.mm === 'label' ? '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="ctRot"> <span class="small">Putar 90° (centang bila hasil cetak menyamping / terbelah ke 2 stiker)</span></label><button class="btn" id="ctLs">Cetak langsung ke printer label</button><button class="btn ghost" id="ctPdf">Unduh PDF stiker (100×50 mm)</button>' : '<button class="btn ghost" id="ctPr">Cetak</button>') : ''}
      <p class="note">Nomor yang sudah dipesan tidak dipakai ulang. <b>Stiker 100×50 mm</b>: 1 stiker berisi 2 QR yang sama, mepet tepi kiri & kanan (tengahnya kosong untuk lekukan ajir) → lingkarkan ke ajir supaya bisa di-scan dari dua sisi. <br><b>Cetak langsung</b> (laptop + driver TSC): pilih printer TSC di dialog Print, ukuran kertas 100 × 50 mm, margin None/Tidak ada, skala 100% (Default), matikan Headers and footers.</p></div>
    <div id="ctOut" class="taggrid"></div></div>`);
  const draw = () => {
    if (!lastTags) return; const mm = lastTags.mm; const out = $('#ctOut');
    if (mm === 'label') {
      out.style.cssText = 'display:flex;flex-wrap:wrap;gap:3mm;background:#fff;padding:2mm';
      const lihat = lastTags.ids.slice(0, 12);
      out.innerHTML = lihat.map(t => `<div style="width:100mm;height:50mm;border:1px solid #999;border-radius:2mm;display:flex;font-family:Arial;color:#000">${[0, 1].map(k => `<div style="width:50mm;${k ? '' : 'border-right:1px dashed #bbb;'}display:flex;justify-content:${k ? 'flex-end' : 'flex-start'};padding:4.5mm 2mm 0"><div style="width:30mm;text-align:center"><div data-q="${t}" style="display:flex;justify-content:center"></div><div style="font-weight:700;font-size:13pt;margin-top:1.5mm">${t}</div><div style="font-size:7pt">PT HAMPARAN MULYA</div></div></div>`).join('')}</div>`).join('') + (lastTags.ids.length > lihat.length ? `<p class="small" style="width:100%">Pratinjau ${lihat.length} dari ${lastTags.ids.length} stiker — PDF berisi semuanya.</p>` : '');
      out.querySelectorAll('[data-q]').forEach(el => new window.QRCode(el, { text: el.dataset.q, width: 113, height: 113, correctLevel: window.QRCode.CorrectLevel.M }));
      return;
    }
    out.style.cssText = `display:grid;grid-template-columns:repeat(auto-fill,${mm}mm);gap:2mm;background:#fff;padding:2mm`;
    out.innerHTML = lastTags.ids.map(t => `<div style="width:${mm}mm;border:1px dashed #999;padding:1.5mm;text-align:center;font-family:Arial;color:#000;break-inside:avoid"><div data-q="${t}" style="display:flex;justify-content:center"></div><div style="font-size:${Math.max(7, mm / 4.4)}px;font-weight:700;margin-top:1mm">${t}</div><div style="font-size:6px">PT HAMPARAN MULYA</div></div>`).join('');
    const px = Math.round((mm - 5) * 3.78);
    out.querySelectorAll('[data-q]').forEach(el => new window.QRCode(el, { text: el.dataset.q, width: px, height: px, correctLevel: window.QRCode.CorrectLevel.M }));
  };
  draw();
  $('#ctGo').addEventListener('click', async () => {
    const n = Math.min(500, Math.max(1, Number($('#ctN').value) || 0));
    try { const end = Number(await SB.rpc('next_number', { p_name: 'tag', p_n: n })); lastTags = { mm: $('#ctS').value === 'label' ? 'label' : Number($('#ctS').value), ids: Array.from({ length: n }, (_, i) => 'HM-T-' + String(end - n + 1 + i).padStart(6, '0')) }; toast(`${lastTags.ids[0]} s/d ${lastTags.ids[n - 1]}`); renderCetakTag(shell); }
    catch (e) { toast(e.net ? 'Pesan nomor butuh sinyal.' : e.message); }
  });
  const pr = $('#ctPr'); if (pr) pr.addEventListener('click', () => window.print());
  const ls = $('#ctLs'); if (ls) ls.addEventListener('click', async () => {
    try { const { cetakLangsung } = await import('./taglabel.js'); await cetakLangsung(lastTags.ids, $('#ctRot')?.checked); } catch (e) { toast(e.message); }
  });
  const pd = $('#ctPdf'); if (pd) pd.addEventListener('click', async () => {
    pd.disabled = true; pd.textContent = 'Menyusun PDF…';
    try { const { unduhLabelPdf } = await import('./taglabel.js'); const ids = lastTags.ids; await unduhLabelPdf(ids, `Tag QR ${ids[0]} sd ${ids[ids.length - 1]} (${ids.length} stiker 100x50)`); toast('PDF stiker diunduh.'); }
    catch (e) { toast(e.message); } finally { pd.disabled = false; pd.textContent = 'Unduh PDF stiker (100×50 mm)'; }
  });
}
