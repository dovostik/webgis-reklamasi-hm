// Aturan bisnis reklamasi & nursery (dipakai semua layar).
// standar per pohon: pupuk kandang 1 kg, NPK 50 g (penanaman saja; retensi hanya sulam), NPK 100 g (rotasi perawatan BUMDES); LCC 20 kg per Ha
// titik label blok: centroid (luas) cincin luar poligon terbesar, [lat, lon]
export function labelPt(geom) {
  if (!geom) return null; const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
  let best = null, bestA = -1;
  polys.forEach(pg => { const r = pg[0]; let A = 0, cx = 0, cy = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; A += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; }
    if (Math.abs(A) > bestA && A) { bestA = Math.abs(A); best = [cy / (3 * A), cx / (3 * A), r]; } });
  if (!best) return null; const [la, lo, r] = best;
  // centroid bisa jatuh di luar poligon cekung: ambil tengah segmen dalam terlebar pada garis lintang sekitar centroid
  const inside = (x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  if (inside(lo, la)) return [la, lo];
  const ys = r.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys); let bw = -1, bp = [la, lo];
  for (let t = 0; t <= 20; t++) { const y = la + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * (y1 - y0) / 24; if (y <= y0 || y >= y1) continue;
    const xs = []; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y)) xs.push((xj - xi) * (y - yi) / (yj - yi) + xi); }
    xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > bw) { bw = xs[i + 1] - xs[i]; bp = [y, (xs[i] + xs[i + 1]) / 2]; } }
  return bp;
}
export const JALUR = j => j === 'pioneer' ? 'FG' : j === 'sisipan' ? 'Sisipan' : (j || '');
export const STD = { lubang: 881, koheKg: 1, npkG: 50, pupuk: 881, npk: 44.05, npkRawatG: 100, npkRawat: 88.1, roundup: 4, pio: 625, sis: 256, lcc: 20, kohe: 25, sekam: 25, ambang: 90 };
export let CAP_DEFAULT = 1300;
// ---------- aturan yang bisa diubah (menu Aturan; disimpan di setting k = 'aturan') ----------
// Semua durasi dalam hari. Nilai di sini adalah standar awal; nilai dari server menimpa.
export const RULE_DEF = {
  durasi: { pionir: { sapih: 56, besar: 28, bst: 7 }, lokal: { sapih: 56, besar: 28, bst: 7 }, mpts: { sapih: 56, besar: 28, bst: 7 } },
  aklim: 7, cap: 1300,
  lubang: 881, pio: 625, sis: 256, koheKg: 1, kohe: 25, npkG: 50, lcc: 20,
  npkRawatG: 100, roundup: 4,
  ambang: 90, jedaCek1: 14, jedaRetensi: 14, umurSulam: 7,
  rotasiBulan: 4, rotasiPertama: 3, rotasiWarn: 30, umurSiang: 365,
};
export const RULE = JSON.parse(JSON.stringify(RULE_DEF));
export function applyRules(v) {
  const src = v && typeof v === 'object' ? v : {}, def = JSON.parse(JSON.stringify(RULE_DEF));
  const num = (x, d) => { const n = Number(x); return Number.isFinite(n) && n >= 0 ? n : d; };
  Object.keys(def).forEach(k => { if (k === 'durasi') return; RULE[k] = num(src[k], def[k]); });
  RULE.durasi = {}; Object.keys(def.durasi).forEach(g => { RULE.durasi[g] = {}; ['sapih', 'besar', 'bst'].forEach(t => { RULE.durasi[g][t] = num(src.durasi?.[g]?.[t], def.durasi[g][t]); }); });
  Object.assign(STD, { lubang: RULE.lubang, pio: RULE.pio, sis: RULE.sis, koheKg: RULE.koheKg, kohe: RULE.kohe, npkG: RULE.npkG, lcc: RULE.lcc, npkRawatG: RULE.npkRawatG, roundup: RULE.roundup, ambang: RULE.ambang,
    pupuk: RULE.lubang * RULE.koheKg, npk: Math.round(RULE.lubang * RULE.npkG / 10) / 100, npkRawat: Math.round(RULE.lubang * RULE.npkRawatG / 10) / 100 });
  CAP_DEFAULT = RULE.cap;
  ITEM_RAWAT.pupuk.takar = `${fmtN(RULE.npkRawatG)} g/pohon`; ITEM_RAWAT.semprot.takar = `${fmtN(RULE.roundup)} L/Ha`;
}
const fmtN = n => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
// teks durasi: kelipatan 7 hari ditulis minggu
export const mg = d => { d = Number(d) || 0; return d && d % 7 === 0 ? `${fmtN(d / 7)} minggu` : `${fmtN(d)} hari`; };
// durasi tahap nursery per jenis: isian khusus di master jenis menang, selain itu ikut aturan kelompok
export const durasiJenis = j => { const g = RULE.durasi[j?.kelompok] || RULE.durasi[j?.tipe === 'pionir' ? 'pionir' : 'lokal']; return { sapih: j?.durasi_sapih ?? g.sapih, besar: j?.durasi_besar ?? g.besar, bst: j?.durasi_bst ?? g.bst }; };
export const KONDISI = [['pmk', 'PMK spreading'], ['tergenang', 'Tergenang'], ['berpasir', 'Berpasir'], ['ob', 'Tanah OB']];
export const KONDLBL = Object.fromEntries(KONDISI);
export const ROLE_LBL = { admin: 'Administrator', spv: 'SPV Reklamasi', admrek: 'Admin Reklamasi', suptend: 'Reclamation Suptend', owner: 'GL lapangan', nursery: 'GL Nursery', crew: 'Tenaga harian nursery', exdas: 'Vendor ExDAS', bumdes: 'Vendor BUMDES', viewer: 'Atasan (lihat saja)' };
export const STATUS_LBL = {
  pelaksanaan: 'Pelaksanaan vendor', pp_diajukan: 'BA PP menunggu persetujuan', ajukan_ba: 'Siap diajukan BA', siap_inspeksi: 'Siap inspeksi GL', inspeksi: 'Inspeksi berjalan',
  sulam_gl: 'Vendor menyulam tag GL', verifikasi: 'Siap verifikasi GL', cek_sulam: 'Tim inspeksi cek hasil sulam', menunggu_spv: 'Menunggu persetujuan SPV', menunggu_persetujuan: 'Menunggu persetujuan Suptend', selesai: 'Selesai'
};
export const PP_FOTO = ['Pengajiran', 'Pupuk kandang di lubang tanam', 'Penanaman', 'Penaburan LCC'];
// BUMDES rotasi perawatan: 4 foto kegiatan sesuai rincian BA Penyelesaian Pekerjaan perawatan
export const PP_FOTO_RAWAT = ['Penebasan / Pendangiran', 'Pemupukan NPK', 'Penyulaman', 'Kondisi blok setelah perawatan'];
// Paket pekerjaan rotasi BUMDES. Standar: tebas + pupuk + sulam (harga paket). Item standar boleh diganti item lain
// (harga paket tetap); item tambahan di luar paket dibayar terpisah sebagai pekerjaan khusus (master harga).
export const ITEM_RAWAT = {
  tebas: { lbl: 'Penebasan / Pendangiran', foto: 'Penebasan / Pendangiran' },
  pupuk: { lbl: 'Pemupukan NPK', foto: 'Pemupukan NPK', mat: 'npk', takar: '100 g/pohon' },
  sulam: { lbl: 'Penyulaman', foto: 'Penyulaman' },
  semprot: { lbl: 'Penyemprotan Round Up', foto: 'Penyemprotan Round Up', mat: 'roundup', takar: '4 L/Ha', kode: 'penyemprotan' },
  siang: { lbl: 'Penyiangan', foto: 'Penyiangan', kode: 'penyiangan' }
};
export const PAKET_STD = ['tebas', 'pupuk', 'sulam'];
export const paketOf = p => { const k = p?.hasil?.paket || {}; return { ganti: k.ganti || {}, tambah: k.tambah || {}, alasan: k.alasan || null, oleh: k.oleh || null, at: k.at || null }; };
// item yang dikerjakan di rotasi ini (urut: paket standar/penggantinya, lalu tambahan)
export const paketItems = p => { const k = paketOf(p), out = PAKET_STD.map(x => k.ganti[x] || x); Object.keys(k.tambah).forEach(x => { if (!out.includes(x)) out.push(x); }); return out; };
// judul foto yang tersimpan bersama foto dipakai lebih dulu, supaya BA tetap sesuai walau paket berubah kemudian
export const ppFotoLbl = p => Array.isArray(p?.pp?.label) && p.pp.label.length ? p.pp.label : p && p.tipe === 'rotasi' ? (p.hasil?.paket ? [...paketItems(p).map(x => ITEM_RAWAT[x]?.foto || x), 'Kondisi blok setelah perawatan'] : PP_FOTO_RAWAT) : PP_FOTO;
// penanaman (cek 1): BA penilaian hanya boleh diproses bila persen hidup ≥ ambang; di bawahnya: sulam → inspeksi ulang
export const lulusTanam = p => !p || p.tipe !== 'cek1' || Number(p.pct) >= STD.ambang;
// tanggal penanaman selesai = persetujuan BA PP; tidak bergeser bila blok diinspeksi ulang
export const tglSelesai = p => (p?.tipe === 'cek1' && p.pp?.approved_at) || p?.vendor_selesai_at;
export const TIPE_LBL = { cek1: 'Cek 1 penanaman', retensi: 'Retensi', rotasi: 'Rotasi perawatan' };

// ---------- tanggal ----------
export const DAY = 864e5;
// SIM: geser tanggal untuk uji coba (diatur admin/SPV, berlaku untuk semua akun)
export let SIM = 0;
export const setSim = n => { SIM = Number(n) || 0; };
export const today = () => new Date(Date.now() + 7 * 3600e3 + SIM * 864e5).toISOString().slice(0, 10); // tanggal WIB
export const toDate = s => s ? new Date(String(s).length <= 10 ? s + 'T12:00:00Z' : s) : null;
export const iso = d => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const addMonths = (s, n) => { const d = toDate(s); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return iso(d); };
export const diffDays = (a, b) => Math.floor((toDate(a) - toDate(b)) / DAY);
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const BLN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const wib = s => { const d = new Date(new Date(s).getTime() + 7 * 3600e3); return d; };
export const tgl = s => { if (!s) return '–'; const d = String(s).length <= 10 ? toDate(s) : wib(s); return `${d.getUTCDate()} ${BLN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const jam = s => { if (!s) return ''; const d = wib(s); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
export const tglWIB = s => s ? iso(wib(s)) : null;
export const fmt = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- blok ----------
export function blokName(b) { if (!b) return '–'; if (b.layer === 'bastl') return b.nama || `${b.kode_bastl} · petak ${b.id.slice(2)}`; return b.nama; }
export const vendorOf = b => b.layer === 'bastl' ? 'exdas' : 'bumdes';
export function needs(ha) { return { lubang: Math.round(STD.lubang * ha), pupuk: Math.round(STD.pupuk * ha), npk: Math.round(STD.npk * ha * 10) / 10, npkRawat: Math.round(STD.npkRawat * ha * 10) / 10, roundup: Math.round(STD.roundup * ha * 10) / 10, pio: Math.round(STD.pio * ha), sis: Math.round(STD.sis * ha), lcc: Math.round(STD.lcc * ha), sakKohe: Math.ceil(STD.pupuk * ha / STD.kohe), hariKerja: Math.ceil(ha / 10 * 30) }; }

export function makeLogic(S) {
  const J = () => S.jenisMap;
  const periodes = bid => S.periode.filter(p => p.blok_id === bid).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const aktif = bid => periodes(bid).filter(p => p.status !== 'selesai').pop() || null;
  const selesai = (bid, tipe) => periodes(bid).filter(p => p.status === 'selesai' && (!tipe || p.tipe === tipe));
  const tags = bid => S.tag.filter(t => t.blok_id === bid);
  const events = tid => S.tag_event.filter(e => e.tag_id === tid).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const deadAt = tag => new Set(events(tag.id).filter(e => e.tipe === 'mati' && e.jenis).map(e => e.jenis));
  function allowed(tag) {
    const dead = deadAt(tag);
    return S.jenis.filter(j => {
      if (j.aktif === false) return false;
      if (dead.has(j.kode)) return false;
      if (tag.kondisi === 'tergenang') return j.tergenang === true;
      if (tag.kondisi === 'berpasir') return j.berpasir === true;
      if (tag.kondisi === 'ob') return j.ob === true;
      return true;
    });
  }
  function stokTampung(bid) {
    const m = {};
    S.kirim.filter(k => k.blok_id === bid && k.status === 'diterima').forEach(k => { m[k.jenis] = (m[k.jenis] || 0) + k.n; });
    // sulam dihitung sekali per titik sampai titik itu mati lagi (ketukan ganda tidak mengurangi stok dua kali)
    tags(bid).forEach(t => { let sul = false; events(t.id).forEach(e => { if (e.tipe === 'sulam' && e.jenis) { if (!sul) m[e.jenis] = (m[e.jenis] || 0) - 1; sul = true; } else if (e.tipe === 'mati') sul = false; }); });
    S.tampung_log.filter(l => l.blok_id === bid).forEach(l => { m[l.jenis] = (m[l.jenis] || 0) - l.n; });
    // bibit pindahan dari blok lain
    S.tampung_log.filter(l => l.tipe === 'pindah' && l.tujuan === bid).forEach(l => { m[l.jenis] = (m[l.jenis] || 0) + l.n; });
    (S.kembali || []).filter(k => k.blok_id === bid).forEach(k => { m[k.jenis] = (m[k.jenis] || 0) - k.n; });
    Object.keys(m).forEach(k => { if (m[k] <= 0) delete m[k]; });
    return m;
  }
  const dalamKirim = bid => S.kirim.filter(k => k.blok_id === bid && k.status === 'dikirim');
  function realisasi(b) {
    if (b.layer === 'bastl' || selesai(b.id, 'cek1').length) {
      const r = { pio: 0, sis: 0 };
      S.tampung_log.filter(l => l.blok_id === b.id && l.tipe === 'tanam').forEach(l => { const j = J()[l.jenis]; r[j && j.tipe === 'pionir' ? 'pio' : 'sis'] += l.n; });
      if (r.pio + r.sis > 0) return { ...r, aktual: true };
    }
    return { pio: Math.round(STD.pio * b.ha), sis: Math.round(STD.sis * b.ha), aktual: false };
  }
  function lastSulam(bid, since) {
    const ids = new Set(tags(bid).map(t => t.id)); let last = null;
    S.tag_event.filter(e => e.tipe === 'sulam' && ids.has(e.tag_id) && (!since || e.at >= since)).forEach(e => { if (!last || e.at > last) last = e.at; });
    return last;
  }
  function lockInfo(p) {
    if (!p) return { why: 'Belum ada pekerjaan vendor di blok ini.' };
    // ExDAS alur baru: inspeksi retensi 2 minggu setelah BA Penilaian Penyelesaian Pekerjaan (atau 2 minggu setelah sulam selesai bila inspeksi ulang)
    if (p.tipe === 'retensi' && p.hasil?.v2) {
      if (!['pelaksanaan', 'siap_inspeksi'].includes(p.status)) return { why: 'Status: ' + STATUS_LBL[p.status] + '.' };
      if (p.pp?.tanpa_jeda) return null;
      const ulang = S.sesi.some(s => s.periode_id === p.id && s.selesai_at), base = ulang ? (p.vendor_selesai_at || p.mulai_at) : p.mulai_at;
      const until = addDays(tglWIB(base), RULE.jedaRetensi); if (today() < until) return { why: ulang ? `Sulam hasil inspeksi retensi selesai ${tgl(base)}; inspeksi ulang ${mg(RULE.jedaRetensi)} setelahnya.` : `BA Penilaian Penyelesaian Pekerjaan terbit ${tgl(base)}; inspeksi retensi ${mg(RULE.jedaRetensi)} setelahnya.`, until };
      return null;
    }
    if (!['siap_inspeksi', 'verifikasi'].includes(p.status)) return { why: 'Status: ' + STATUS_LBL[p.status] + '.' };
    if (p.pp?.tanpa_jeda) return null; // pengecualian per periode: inspeksi boleh dimulai tanpa menunggu jeda
    // penanaman (Cek 1): inspeksi GL 14 hari setelah BA Penyelesaian Pekerjaan disetujui
    if (p.tipe === 'cek1') { const ok = p.pp?.approved_at || p.vendor_selesai_at; if (ok) { const until = addDays(tglWIB(ok), RULE.jedaCek1); if (today() < until) return { why: `BA Penyelesaian Pekerjaan disetujui ${tgl(ok)}; inspeksi penanaman dilakukan ${mg(RULE.jedaCek1)} setelahnya.`, until }; } }
    const base = [p.tipe === 'cek1' ? null : p.vendor_selesai_at, lastSulam(p.blok_id, p.created_at)].filter(Boolean).sort().pop();
    if (base) { const until = addDays(tglWIB(base), RULE.umurSulam); if (today() < until) return { why: `Bibit ${p.tipe === 'cek1' ? 'sulam' : 'tanam/sulam'} terakhir ${tgl(base)} belum berumur ${RULE.umurSulam} hari.`, until }; }
    return null;
  }
  function retensiInfo(p) {
    if (!p || p.tipe !== 'retensi') return null;
    if (p.hasil?.v2) { const until = addDays(tglWIB(p.mulai_at), RULE.jedaRetensi); return { until, left: diffDays(until, today()), v2: true }; } // alur baru: inspeksi retensi 2 minggu setelah BA Penilaian Penyelesaian Pekerjaan
    const c1 = selesai(p.blok_id, 'cek1').pop(); if (!c1) return null;
    if (p.pp?.tanpa_jeda) return { until: today(), left: 0 };
    const until = addMonths(tglWIB(c1.approved_at), 3); // retensi dimulai 3 bulan setelah BA KP
    return { until, left: diffDays(until, today()) };
  }
  function rotasiInfo(b) {
    if (b.layer !== 'perawatan') return null;
    const tanam = b.tgl_tanam ? { tgl: b.tgl_tanam, perkiraan: false } : b.bln_tanam ? { tgl: b.bln_tanam + '-01', perkiraan: true } : null;
    if (!tanam) return null;
    const ap = selesai(b.id, 'rotasi').map(p => tglWIB(p.approved_at));
    const last = [b.tgl_rotasi_terakhir, ...ap].filter(Boolean).sort().pop() || null;
    let next, perk = false;
    if (last) next = addMonths(last, RULE.rotasiBulan);
    else if (b.asal_bastl && !tanam.perkiraan) next = addMonths(tanam.tgl, RULE.rotasiPertama); // eks BASTL: rotasi 1 tepat 3 bulan setelah BA retensi
    else { perk = true; next = addMonths(tanam.tgl, RULE.rotasiPertama); while (next < today()) next = addMonths(next, RULE.rotasiBulan); }
    const umur = diffDays(today(), tanam.tgl);
    const dleft = diffDays(next, today());
    let st = !perk && dleft < 0 ? ['bad', 'Lewat jadwal'] : dleft <= RULE.rotasiWarn ? ['warn', `Rotasi ≤ ${RULE.rotasiWarn} hari`] : ['ok', 'Terjadwal'];
    if (perk && st[0] !== 'warn') st = ['pend', 'Terjadwal (perkiraan)'];
    return { tanam, last, next, perk, umur, dleft, kegiatan: umur >= RULE.umurSiang ? 'Penyiangan' : 'Pendangiran', status: { k: st[0], t: st[1] } };
  }
  function blokStatus(b) {
    if (b.layer === 'berhasil') return { k: 'done', t: 'Berhasil penilaian' };
    const p = aktif(b.id);
    if (b.layer === 'bastl') {
      if (!b.nama) return { k: 'idle', t: 'Belum diberi nama' };
      if (!p) return periodes(b.id).length ? { k: 'idle', t: 'Menunggu pekerjaan' } : { k: 'idle', t: 'Belum dimulai' };
      if (p.status === 'pelaksanaan' && p.tipe === 'cek1') { const st = stokTampung(b.id); return Object.keys(st).length || S.tampung_log.some(l => l.blok_id === b.id) ? { k: 'tanam', t: 'Penanaman berjalan' } : { k: 'idle', t: 'Menunggu bibit' }; }
      return { k: p.status === 'menunggu_persetujuan' ? 'warn' : 'pend', t: TIPE_LBL[p.tipe] + ' · ' + STATUS_LBL[p.status] };
    }
    if (p) return { k: p.status === 'menunggu_persetujuan' ? 'warn' : 'pend', t: TIPE_LBL[p.tipe] + ' ' + p.nomor + ' · ' + STATUS_LBL[p.status] };
    const r = rotasiInfo(b); return r ? r.status : { k: 'idle', t: '–' };
  }
  // tag GL yang masih harus disulam vendor dalam periode ini
  const openGL = p => S.tag.filter(t => t.blok_id === p.blok_id && t.periode_id === p.id && t.sumber === 'gl' && t.status === 'mati');
  const openBlok = bid => S.tag.filter(t => t.blok_id === bid && t.status === 'mati'); // semua titik mati yang belum disulam di blok
  const openVendor = p => S.tag.filter(t => t.blok_id === p.blok_id && t.periode_id === p.id && t.sumber === 'vendor' && t.status === 'mati');
  // permintaan sulam gabungan per blok x jenis mati
  function sulamDemand() {
    const out = {};
    // blok perawatan BUMDES (rotasi): bibit diminta manual (FG/lokal) lewat tabel minta tipe 'sulam', bukan dihitung dari tag
    S.tag.filter(t => t.status === 'mati' && aktif(t.blok_id)?.tipe !== 'rotasi').forEach(t => {
      const ev = events(t.id).filter(e => e.tipe === 'mati').pop();
      const jm = ev?.jenis || '?';
      const o = out[t.blok_id] = out[t.blok_id] || { blok_id: t.blok_id, perJenis: {}, total: 0, tags: [] };
      o.perJenis[jm] = (o.perJenis[jm] || 0) + 1; o.total++; o.tags.push(t);
    });
    // dipisah per kelompok: FG (pionir) dan lokal (sisipan); jenis tak diketahui dihitung terpisah
    const grp = k => k === '?' || !J()[k] ? 'x' : J()[k].tipe === 'pionir' ? 'pio' : 'sis';
    Object.values(out).forEach(o => {
      const st = stokTampung(o.blok_id), dkL = dalamKirim(o.blok_id), dk = dkL.reduce((a, k) => a + k.n, 0);
      o.tersedia = Object.values(st).reduce((a, b) => a + b, 0) + dk;
      o.kurang = Math.max(0, o.total - o.tersedia);
      o.grup = { pio: { mati: 0, tersedia: 0, jenis: {} }, sis: { mati: 0, tersedia: 0, jenis: {} }, x: { mati: 0, tersedia: 0, jenis: {} } };
      Object.entries(o.perJenis).forEach(([k, v]) => { const g = o.grup[grp(k)]; g.mati += v; g.jenis[k] = v; });
      Object.entries(st).forEach(([k, v]) => { if (v > 0) o.grup[grp(k)].tersedia += v; });
      dkL.forEach(k => { o.grup[grp(k.jenis)].tersedia += k.n; });
      Object.values(o.grup).forEach(g => { g.kurang = Math.max(0, g.mati - g.tersedia); });
    });
    return Object.values(out);
  }
  function tanamDemand(tipe = 'tanam') {
    return S.minta.filter(m => m.tipe === tipe && m.status === 'terbuka').map(m => {
      const sent = { pio: 0, sis: 0 };
      S.kirim.filter(k => k.minta_id === m.id).forEach(k => { const j = J()[k.jenis]; sent[j && j.tipe === 'pionir' ? 'pio' : 'sis'] += k.n; });
      const kembali = { pio: 0, sis: 0 };
      [...S.tampung_log.filter(l => l.blok_id === m.blok_id && (l.tipe === 'kembali' || l.tipe === 'afkir')), ...(S.kembali || []).filter(k => k.blok_id === m.blok_id)].forEach(l => { const j = J()[l.jenis]; kembali[j && j.tipe === 'pionir' ? 'pio' : 'sis'] += l.n; });
      return { ...m, sent, kembali };
    });
  }
  // ---------- nursery ----------
  const bed = k => S.bedMap[k];
  const lotsIn = k => S.lot.filter(l => l.bedengan === k && l.jumlah > 0);
  const fill = k => lotsIn(k).reduce((a, l) => a + l.jumlah, 0);
  // pinjam bedengan: bedengan dipakai sementara sebagai tahap lain (mis. PB dipakai BST karena BST penuh)
  const pinjamOf = k => (S.bedengan_pinjam || []).find(p => p.bedengan === k && !p.selesai_at);
  // bedengan pinjaman sudah pernah dipakai sejak pinjaman disetujui (p.at): ada bibit masuk atau catatan bibit keluar sesudahnya
  const pinjamDipakai = p => { const t0 = Date.parse(p.at); if (fill(p.bedengan) > 0) return true; const ls = S.lot.filter(l => l.bedengan === p.bedengan), ids = new Set(ls.map(l => l.id)); return ls.some(l => Date.parse(l.created_at) >= t0) || (S.lot_log || []).some(g => ids.has(g.lot_id) && Date.parse(g.at) >= t0); };
  const tahapOf = k => pinjamOf(k)?.tahap || bed(k)?.tahap;
  const realBST = c => S.bedengan.filter(b => b.status === 'aktif' && b.cluster === c && !pinjamOf(b.kode));
  const pinjamBST = () => S.bedengan.filter(b => b.status === 'aktif' && pinjamOf(b.kode)?.tahap === 'BST');
  function stage(l) {
    const b = bed(l.bedengan); const T = tahapOf(l.bedengan); const j = J()[l.jenis] || {}; const inBed = diffDays(today(), l.tgl_masuk);
    const dd = durasiJenis(j), dS = dd.sapih, dB = dd.besar, dT = dd.bst;
    if (!b) return { tahap: '?', left: 0 };
    if (l.aklim_sampai) { const left = diffDays(l.aklim_sampai, today()); return { tahap: 'BST', left, due: false, ready: false, aklim: true, next: null }; }
    if (l.sumber === 'beli' && T !== 'Penyapihan' && T !== 'Pembesaran') return { tahap: 'BST', left: 0, due: false, ready: true, next: null };
    if (T === 'Penyapihan') { const left = dS - diffDays(today(), l.tgl_sapih); return { tahap: T, left, due: left <= 0, ready: false, next: 'Pembesaran' }; }
    if (T === 'Pembesaran') { const left = dB - inBed; return { tahap: T, left, due: left <= 0, ready: false, next: j.tipe === 'pionir' ? 'BF' : 'BL' }; }
    const left = dT - inBed; return { tahap: 'BST', left, due: false, ready: left <= 0, next: null };
  }
  function readyStock() { const m = {}; S.lot.forEach(l => { if (l.jumlah > 0 && stage(l).ready) m[l.jenis] = (m[l.jenis] || 0) + l.jumlah; }); return m; }
  // stok BST per jenis: siap kirim, belum cukup umur di BST (dengan tanggal siap terdekat), aklimatisasi bibit beli
  function bstInfo() { const m = {}; S.lot.forEach(l => { if (!(l.jumlah > 0)) return; const st = stage(l); if (st.tahap !== 'BST') return; const x = m[l.jenis] = m[l.jenis] || { siap: 0, muda: 0, aklim: 0, next: null };
    if (st.ready) x.siap += l.jumlah; else { st.aklim ? x.aklim += l.jumlah : x.muda += l.jumlah; const d = addDays(today(), Math.max(0, st.left || 0)); if (!x.next || d < x.next) x.next = d; } }); return m; }
  function readyLots(jk) { return S.lot.filter(l => l.jenis === jk && l.jumlah > 0 && stage(l).ready).sort((a, b) => (pinjamOf(a.bedengan) ? 0 : 1) - (pinjamOf(b.bedengan) ? 0 : 1) || a.tgl_masuk.localeCompare(b.tgl_masuk)); } // bedengan pinjaman dikosongkan lebih dulu
  function targetCluster(l, mode) { if (mode === 'real') return realBST(J()[l.jenis]?.tipe === 'pionir' ? 'BF' : 'BL'); const st = stage(l); if (st.next === 'Pembesaran') return S.bedengan.filter(b => tahapOf(b.kode) === 'Pembesaran'); if (st.next === 'BF' || st.next === 'BL') return realBST(st.next); return []; }
  function suggestTargets(l, mode) {
    const beds = targetCluster(l, mode).filter(b => b.status === 'aktif' && b.kode !== l.bedengan);
    const cap = b => b.kapasitas || CAP_DEFAULT;
    const same = beds.filter(b => { const ls = lotsIn(b.kode); return ls.length && ls.some(x => x.jenis === l.jenis) && fill(b.kode) < cap(b); }); // bedengan yang sudah berisi jenis ini boleh ditambah
    const empty = beds.filter(b => fill(b.kode) === 0);
    const partial = beds.filter(b => { const f = fill(b.kode); return f > 0 && f <= cap(b) / 2 && !same.includes(b) && new Set(lotsIn(b.kode).map(x => x.jenis)).size < 2; });
    const plan = []; let rest = l.jumlah;
    const take = (arr, why) => { for (const b of arr) { if (rest <= 0) break; const room = cap(b) - fill(b.kode) - plan.filter(p => p.bed === b.kode).reduce((s, p) => s + p.n, 0); if (room <= 0) continue; const n = Math.min(room, rest); plan.push({ bed: b.kode, n, why }); rest -= n; } };
    take(same, 'jenis sama'); if (rest > 0) take(empty, 'bedengan kosong'); if (rest > 0 && !empty.length) take(partial, 'campur, tidak ada bedengan kosong');
    // BST asli penuh: pakai bedengan yang sedang dipinjam untuk BST
    if (rest > 0 && mode !== 'real' && ['BF', 'BL'].includes(stage(l).next)) { const pb = pinjamBST().filter(b => b.kode !== l.bedengan); take(pb.filter(b => lotsIn(b.kode).every(x => x.jenis === l.jenis)), 'bedengan pinjaman BST'); if (rest > 0) take(pb, 'bedengan pinjaman BST, campur'); }
    return { plan, rest };
  }
  // ---------- sensus ----------
  function sensus(p, b, sesiList) {
    const rl = realisasi(b);
    const latest = sesiList.filter(s => s.selesai_at).pop();
    let deadIds = new Set();
    if (latest) S.tag_event.filter(e => e.sesi_id === latest.id && e.tipe === 'mati').forEach(e => deadIds.add(e.tag_id));
    // retensi ExDAS: tanaman mati hasil inspeksi sebelumnya yang belum disulam tetap dihitung mati
    if (p.tipe === 'retensi' && p.hasil?.v2) S.tag.filter(t => t.blok_id === b.id && t.status === 'mati').forEach(t => deadIds.add(t.id));
    const dead = [...deadIds].map(id => S.tag.find(t => t.id === id)).filter(Boolean);
    const mp = dead.filter(t => t.jalur === 'pioneer').length, ms = dead.length - mp;
    const rows = [['Fast growing (FG)', rl.pio, mp], ['Sisipan', rl.sis, ms], ['Jumlah', rl.pio + rl.sis, mp + ms]].map(([n, r, m]) => ({ n, r, m, h: r - m, p: r ? (r - m) / r * 100 : 0 }));
    return { rows, pct: rows[2].p, aktual: rl.aktual };
  }
  // kebutuhan material per pekerjaan aktif: BASTL (penanaman) = pupuk kandang + NPK + LCC; retensi yang sudah mulai & rotasi = NPK seluruh luas
  const MAT = { kohe: { lbl: 'Pupuk kandang (kohe)', sat: 'sak', match: b => /kohe|kandang/i.test(b.nama) }, lcc: { lbl: 'LCC / cover crop', sat: 'kg', match: b => (b.kategori || '').toUpperCase() === 'LCC' }, roundup: { lbl: 'Round Up', sat: 'liter', match: b => /round\s*-?\s*up/i.test(b.nama) && !/kep|nozel|nozzle|semprotan/i.test(b.nama) }, npk: { lbl: 'Pupuk NPK', sat: 'kg', match: b => /npk/i.test(b.nama) } };
  const unitK = (sat, to) => { const s = String(sat || '').toLowerCase(); if (to === 'kg') return s === 'gr' || s === 'g' || s === 'gram' ? 0.001 : 1; if (to === 'liter') return s === 'ml' ? 0.001 : 1; return 1; };
  function matDemand() {
    const out = [];
    S.periode.filter(p => p.status === 'pelaksanaan').forEach(p => {
      const b = S.blokMap[p.blok_id]; if (!b) return; const n = needs(b.ha); const want = [];
      if (p.tipe === 'cek1') want.push(['kohe', n.sakKohe], ['npk', n.npk], ['lcc', n.lcc]);
      else if (p.tipe === 'rotasi') { const it = paketItems(p); if (it.includes('pupuk')) want.push(['npk', n.npkRawat]); if (it.includes('semprot')) want.push(['roundup', n.roundup]); }
      // retensi ExDAS: tidak ada pemupukan, hanya sulam
      want.forEach(([kel, need]) => {
        const rows = (S.kirim_mat || []).filter(k => k.periode_id === p.id && k.kel === kel);
        const sent = rows.reduce((a, k) => a + Number(k.n) * unitK(S.barang.find(x => x.nama === k.barang)?.satuan, MAT[kel].sat), 0); // sisa yang kembali tidak membuka permintaan lagi
        out.push({ p, b, kel, need, sent, kurang: Math.max(0, need - sent), ...MAT[kel] });
      });
    });
    return out;
  }
  // progres rotasi perawatan = NPK terpakai dibanding kebutuhan 100 g/pohon; NPK diterima hari ini dihitung terpakai mulai besok
  // Penanaman harian per blok BASTL, pro rata: bibit diterima dianggap tertanam esok harinya; hasil akhir blok
  // (luas & bibit tertanam setelah dikurangi kembali/afkir/mati, atau angka BA Penyelesaian Pekerjaan bila sudah diajukan)
  // dibagi ke hari-hari penerimaan sebanding jumlah bibit yang diterima hari itu. Luas tidak pernah melebihi luas blok.
  function tanamHarian(b) {
    if (!b || b.layer !== 'bastl') return null; const t0 = today(), recv = {}; let gross = 0;
    S.kirim.filter(k => k.blok_id === b.id && k.status === 'diterima').forEach(k => { const d = addDays(tglWIB(k.diterima_at), 1); if (d > t0) return; recv[d] = (recv[d] || 0) + Number(k.n); gross += Number(k.n); });
    if (!gross) return null;
    const loss = (S.kembali || []).filter(k => k.blok_id === b.id).reduce((a, k) => a + Number(k.n), 0) + (S.tampung_log || []).filter(l => l.blok_id === b.id && l.tipe !== 'tanam').reduce((a, l) => a + Number(l.n), 0);
    const c1 = periodes(b.id).filter(p => p.tipe === 'cek1'), selesai = c1.length && !c1.some(p => p.status === 'pelaksanaan');
    const lapor = (S.tampung_log || []).filter(l => l.blok_id === b.id && l.tipe === 'tanam').reduce((a, l) => a + Number(l.n), 0);
    const bibit = selesai && lapor > 0 ? lapor : Math.max(0, gross - loss), ha = Number(b.ha) || 0;
    const area = selesai ? ha : Math.min(ha, bibit / STD.lubang);
    const days = {}; Object.entries(recv).forEach(([d, n]) => { days[d] = { ha: area * n / gross, bibit: bibit * n / gross }; });
    return { area, bibit, gross, loss, selesai: !!selesai, lebih: Math.max(0, gross - bibit), days };
  }
  // progres rotasi perawatan = rata-rata material terpakai dibanding kebutuhan paket (NPK 100 g/pohon, Round Up 4 L/Ha);
  // material diterima hari ini dihitung terpakai mulai besok
  function progresRawat(p) {
    if (!p || p.tipe !== 'rotasi') return null; const b = S.blokMap[p.blok_id]; if (!b) return null;
    const n = needs(b.ha), t0 = today(), it = paketItems(p), kels = [...(it.includes('pupuk') ? ['npk'] : []), ...(it.includes('semprot') ? ['roundup'] : [])];
    const parts = kels.map(kel => { const need = kel === 'npk' ? n.npkRawat : n.roundup; let used = 0, hari = 0;
      (S.kirim_mat || []).filter(k => k.periode_id === p.id && k.kel === kel && k.status === 'diterima').forEach(k => {
        const f = unitK(S.barang.find(x => x.nama === k.barang)?.satuan, MAT[kel].sat), v = (Number(k.n) - Number(k.sisa_at ? k.sisa || 0 : k.kembali_at ? k.kembali || 0 : 0)) * f;
        if (tglWIB(k.diterima_at) < t0) used += v; else hari += v; });
      return { kel, lbl: kel === 'npk' ? 'NPK' : 'Round Up', sat: MAT[kel].sat, need, used, hari, pct: need ? Math.min(100, used / need * 100) : 0 }; });
    const npk = parts.find(x => x.kel === 'npk') || { need: 0, used: 0, hari: 0 };
    if (p.status !== 'pelaksanaan') return { pct: 100, used: npk.used + npk.hari, need: npk.need, hari: 0, selesai: true, parts: parts.map(x => ({ ...x, used: x.used + x.hari, hari: 0 })) };
    return { pct: parts.length ? parts.reduce((a, x) => a + x.pct, 0) / parts.length : 0, used: npk.used, need: npk.need, hari: npk.hari, parts };
  }
  return { openBlok, MAT, unitK, matDemand, tanamHarian, progresRawat, periodes, aktif, selesai, tags, events, deadAt, allowed, stokTampung, dalamKirim, realisasi, lastSulam, lockInfo, retensiInfo, rotasiInfo, blokStatus, openGL, openVendor, sulamDemand, tanamDemand, bed, lotsIn, fill, pinjamOf, pinjamDipakai, tahapOf, realBST, pinjamBST, stage, readyStock, readyLots, bstInfo, suggestTargets, sensus };
}
