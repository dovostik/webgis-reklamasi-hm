// Slip gaji ExDAS: luasan termin (75% / 25%) dikonversi ke rupiah, dibagi rata ke pekerja ExDAS, keluar sebagai Excel
// (sheet Rekap = realisasi pekerjaan per hari + THP, lalu satu sheet slip gaji per pekerja), mengikuti format Helper Enviro HM.
import { S, upd, toast, sheet } from './core.js';
import * as G from './logic.js';
import { semuaTagihan, setTagih, canBayar, VENDOR_LBL, hargaRow } from './bayar.js';
const { esc, fmt } = G;
const set = k => (S.setting || []).find(x => x.k === k)?.v;
export const canUpah = canBayar;
const crew = v => (S.crew_vendor || []).filter(c => c.vendor === v && c.aktif !== false).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
const nmJab = re => S.profiles.find(p => p.aktif !== false && re.test(p.jabatan || ''))?.nama;
const nmRole = r => S.profiles.find(p => p.aktif !== false && p.role === r)?.nama;
const tglPanjang = s => { const d = G.toDate(s); return `${d.getUTCDate()} ${G.BLN_PANJANG[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const iso = d => d.toISOString().slice(0, 10);
function defPeriode() { // 26 bulan lalu s.d 25 bulan ini, dibayar tanggal 28
  const t = G.toDate(G.today()); let y = t.getUTCFullYear(), m = t.getUTCMonth(); if (t.getUTCDate() > 25) m += 1;
  const end = new Date(Date.UTC(y, m, 25)), start = new Date(Date.UTC(y, m - 1, 26)), bayar = new Date(Date.UTC(y, m, 28));
  return { start: iso(start), end: iso(end), bayar: iso(bayar) };
}
let XL = null;
const loadXL = () => XL ? Promise.resolve(XL) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/exceljs.min.js'; s.onload = () => res(XL = window.ExcelJS); s.onerror = () => rej(new Error('Pustaka Excel gagal dimuat. Butuh sinyal sekali.')); document.head.appendChild(s); });

// luasan per orang 3 desimal (dibulatkan ke bawah); sisa 0,001 Ha ditambahkan ke pekerja nomor 1, 2, ... (seperti di Excel HM)
// supaya jumlah luasan = luas blok dan THP = luasan × upah tepat
export function bagiLuas(ha, n) {
  if (!n) return [];
  const tot = Math.round(Number(ha) * 1000), base = Math.floor(tot / n), sisa = tot - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < sisa ? 1 : 0)) / 1000);
}
// slip gaji: pilih vendor, lalu tagihan siap (satu jenis pekerjaan per file), pekerja dari data crew vendor
export function slipSheet(opt = {}, after) {
  const vendor = opt.vendor || 'exdas', preKeys = opt.keys || [];
  const all = semuaTagihan(x => x.vendor === vendor && (x.siap || x.potong) && x.nilai > 0).map(t => ({ ...t, key: t.x.key }));
  const pk = crew(vendor), pd = defPeriode();
  sheet(`<form class="stack" id="sg" novalidate><h2>Slip gaji ${VENDOR_LBL[vendor]}</h2>
    <div class="seg" role="group">${Object.entries(VENDOR_LBL).map(([k, l]) => `<button type="button" data-vv="${k}" class="${k === vendor ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="small" style="margin:0">Nilai tiap pekerjaan dari Master harga, dibagi rata ke pekerja yang dicentang. <b>Slip PDF</b> siap cetak di kertas 24 × 14 cm (sama dengan aplikasi absen); <b>Excel</b> berisi sheet Rekap + slip tiap pekerja.</p>
    <div class="sec"><h3>Pekerjaan</h3>${all.length ? `<div class="list">${all.map(({ b, x, key }) => `<label class="item" style="gap:10px"><input type="checkbox" data-tk="${esc(key)}" ${preKeys.includes(key) || (!preKeys.length && !x.tagih) ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none;margin:0"><div class="grow"><b>${esc(G.blokName(b))} · ${esc(x.judul)}</b><span>${fmt(x.ha, 2)} ${esc(x.satuan)} · Rp ${fmt(x.nilai)}${x.potong ? ' · dibayar di depan' : x.tagih ? ' · sudah ditagih' : ''}</span></div></label>`).join('')}</div>` : '<p class="small muted" style="margin:0">Belum ada tagihan siap untuk vendor ini.</p>'}<p class="note" style="margin:0">Satu file hanya untuk satu jenis pekerjaan (mis. termin 1, penyemprotan, paket pemeliharaan).</p></div>
    <div class="grid2"><label class="f" for="sgA">Periode mulai<input type="date" id="sgA" value="${pd.start}"></label><label class="f" for="sgB">Periode sampai<input type="date" id="sgB" value="${pd.end}"></label></div>
    <label class="f" for="sgP">Tanggal gaji<input type="date" id="sgP" value="${pd.bayar}"></label>
    <div class="sec"><div class="row between"><h3>Crew ${VENDOR_LBL[vendor]} (${pk.length})</h3><a class="btn ghost sm" href="#vendor">Data crew</a></div>
      ${pk.length ? `<div class="list">${pk.map(p => `<label class="item" style="gap:10px"><input type="checkbox" data-pi="${p.id}" checked style="width:22px;height:22px;min-height:0;flex:none;margin:0"><div class="grow"><b>${esc(p.nama)}</b><span>${esc(p.jabatan || 'Crew Reklamasi')}</span></div></label>`).join('')}</div>` : '<p class="err" style="margin:0">Data crew masih kosong. Isi di menu Vendor & harga.</p>'}</div>
    <label class="f" for="sgH">Diketahui HRGA Supt. <small>nama</small><input id="sgH" value="${esc(set('hrga_supt') || '')}" placeholder="nama HRGA Supt."></label>
    <div class="sec"><h3>Berita Acara pembayaran <small class="muted">tiap closing termin / pekerjaan</small></h3>
      <div class="grid2"><label class="f" for="sgJ">Jenis pembayaran<input id="sgJ" value="${esc(set('ba_bayar_jenis') || 'Transport')}"></label><label class="f" for="sgT">Tempat<input id="sgT" value="${esc(set('ba_bayar_tempat') || 'Hajak')}"></label></div>
      <label class="f" for="sgK">Mengetahui KTT HM <small>nama</small><input id="sgK" value="${esc(set('ktt_nama') || nmJab(/\bktt\b/i) || '')}" placeholder="nama KTT"></label>
      <button class="btn ghost block" type="submit" data-out="ba">Unduh Berita Acara pembayaran (PDF)</button></div>
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="sgM" checked style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span class="small">Tandai pekerjaan terpilih <b>sudah ditagih</b></span></label>
    <p class="err" id="sgE" hidden></p><button class="btn block" type="submit" data-out="pdf">Unduh slip PDF (kertas 24 × 14 cm)</button><div class="grid2"><button type="button" class="btn ghost" data-close>Tutup</button><button class="btn ghost" type="submit" data-out="xlsx">Unduh Excel (rekap + slip)</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), fail = m => { q('#sgE').textContent = m; q('#sgE').hidden = false; };
    box.querySelectorAll('[data-vv]').forEach(bt => bt.addEventListener('click', () => { if (bt.dataset.vv === vendor) return; close(); slipSheet({ vendor: bt.dataset.vv }, after); }));
    q('#sg').addEventListener('submit', async e => {
      e.preventDefault(); q('#sgE').hidden = true;
      const sel = all.filter(t => q(`[data-tk="${CSS.escape(t.key)}"]`)?.checked); if (!sel.length) return fail('Pilih minimal satu pekerjaan.');
      if (new Set(sel.map(t => t.x.kode)).size > 1) return fail('Jenis pekerjaan berbeda harus dibuat di file terpisah.');
      const orang = pk.filter(p => q(`[data-pi="${p.id}"]`).checked); if (!orang.length && (e.submitter?.dataset.out !== 'ba')) return fail('Pilih minimal satu pekerja.');
      const a = q('#sgA').value, bb = q('#sgB').value, bayar = q('#sgP').value, hrga = q('#sgH').value.trim();
      if (!a || !bb || bb < a) return fail('Periode tidak valid.');
      const bt = e.submitter || q('button[type=submit]'), out = bt.dataset.out || 'xlsx', lbl = bt.textContent; bt.disabled = true; bt.textContent = 'Menyusun…';
      try {
        if (out === 'ba') { const jenis = q('#sgJ').value.trim() || 'Transport', tempat = q('#sgT').value.trim() || 'Hajak', ktt = q('#sgK').value.trim();
          await baPdf({ vendor, sel, start: a, end: bb, bayar, hrga, ktt, jenis, tempat });
          [['ba_bayar_jenis', jenis], ['ba_bayar_tempat', tempat], ['ktt_nama', ktt]].forEach(([k, v]) => { if (v && v !== set(k)) upd('setting', { k }, { v }).catch(() => {}); });
          if (hrga && hrga !== set('hrga_supt')) upd('setting', { k: 'hrga_supt' }, { v: hrga }).catch(() => {});
          bt.disabled = false; bt.textContent = lbl; toast('Berita Acara pembayaran diunduh.', 3000); return; }
        if (out === 'pdf') await slipPdf({ vendor, sel, orang, start: a, end: bb, bayar });
        else await buatExcel({ vendor, sel, orang, start: a, end: bb, bayar, hrga });
        if (hrga && hrga !== set('hrga_supt')) upd('setting', { k: 'hrga_supt' }, { v: hrga }).catch(() => {});
        if (q('#sgM').checked) await setTagih(sel.map(t => t.x).filter(x => !x.tagih), `slip gaji ${tglPanjang(a)} – ${tglPanjang(bb)}`).catch(() => {});
        close(); toast(out === 'pdf' ? 'Slip gaji PDF diunduh.' : 'File Excel slip gaji diunduh.', 3000); after && after();
      } catch (x) { bt.disabled = false; bt.textContent = lbl; fail(x.message); }
    });
  });
}

// ---------- Excel ----------
async function buatExcel({ vendor, sel, orang, start, end, bayar, hrga }) {
  const X = await loadXL(); const wb = new X.Workbook(); wb.creator = 'Web GIS Reklamasi HM';
  const x0 = sel[0].x, kode = x0.kode, persen = x0.persen, n = orang.length, termin = kode === 't1' || kode === 't2';
  const ha = +sel.reduce((a, t) => a + Number(t.x.ha || 0), 0).toFixed(3), total = sel.reduce((a, t) => a + t.x.nilai, 0), potong = kode === 't1' ? sel.reduce((a, t) => a + (t.x.potongN || 0), 0) : 0;
  const tf = termin ? x0.paket : 0, satuan = x0.satuan || 'Ha', namaKerja = termin ? 'Penanaman' : (x0.pk?.nama || hargaRow(kode)?.nama || x0.judul).replace(/\s*\(.*\)\s*$/, '');
  const ketMaster = termin ? '' : (hargaRow(kode)?.ket || '');
  const days = []; for (let d = G.toDate(start); iso(d) <= end; d = new Date(d.getTime() + 864e5)) days.push(new Date(d));
  const D = days.length, upahHa = ha ? total / ha : 0, ttl = total, sama = new Set(sel.map(t => t.x.harga)).size === 1, tim = vendor === 'bumdes' ? 'BUMDES' : 'EX DAS';
  const thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin }, rp = '#,##0', haF = '0.000';
  const kolom = i => { let s = '', k = i; while (k > 0) { const m = (k - 1) % 26; s = String.fromCharCode(65 + m) + s; k = Math.floor((k - 1) / 26); } return s; };
  const periodeTxt = `${tglPanjang(start)} s.d ${tglPanjang(end)}`, kota = `Hajak, ${tglPanjang(bayar)}`;
  // ---- Rekap ----
  const ws = wb.addWorksheet('Rekap', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
  const c0 = 5, cL = c0 + D - 1, cT = cL + 1, R0 = 7, RL = R0 + n - 1, RJ = RL + 1;
  ws.getColumn(1).width = 5; ws.getColumn(2).width = 24; ws.getColumn(3).width = 17; ws.getColumn(4).width = 10; for (let c = c0; c <= cL; c++) ws.getColumn(c).width = 6.2; ws.getColumn(cT).width = 15;
  ws.mergeCells(1, 1, 1, cT); ws.getCell(1, 1).value = `REALISASI PEKERJAAN ${termin ? 'KARYAWAN' : namaKerja.toUpperCase()} REKLAMASI HM TIM ${tim} LUAS ${fmt(ha, 2)} ${satuan}`;
  ws.mergeCells(2, 1, 2, cT); ws.getCell(2, 1).value = `PERIODE ${periodeTxt.toUpperCase()}`;
  [1, 2].forEach(r => { const c = ws.getCell(r, 1); c.font = { bold: true, size: 13 }; c.alignment = { horizontal: 'center' }; });
  const hd = (r, c, v, r2 = r, c2 = c) => { if (r2 !== r || c2 !== c) ws.mergeCells(r, c, r2, c2); const x = ws.getCell(r, c); x.value = v; x.font = { bold: true, size: 9 }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } }; };
  hd(4, 1, 'No.', 6, 1); hd(4, 2, 'Nama Karyawan', 6, 2); hd(4, 3, 'Jabatan', 6, 3); hd(4, 4, satuan === 'Ha' ? 'Luasan (ha)' : 'Volume (' + satuan + ')', 6, 4); hd(4, c0, periodeTxt, 4, cL); hd(4, cT, 'THP', 5, cT);
  days.forEach((d, i) => { hd(5, c0 + i, d.getUTCDate()); hd(6, c0 + i, G.HARI[d.getUTCDay()].slice(0, 3)); });
  hd(6, cT, termin ? `Upah ${fmt(persen)}%` : namaKerja);
  // sel bantu: luas total, per orang, per hari
  // upah per Ha langsung di rumus (tanpa sel bantu di bawah tabel)
  const upahV = !termin ? (sama ? Number(x0.harga) : Math.round(upahHa)) : potong ? (Math.round(ha * tf * 0.75) - potong) / ha : tf * persen / 100;
  const upahC = String(+upahV.toFixed(6)), luasO = bagiLuas(ha, n);
  orang.forEach((p, i) => { const r = R0 + i;
    ws.getCell(r, 1).value = i + 1; ws.getCell(r, 2).value = p.nama; ws.getCell(r, 3).value = p.jabatan || 'Crew Reklamasi';
    ws.getCell(r, 4).value = { formula: `SUM(${kolom(c0)}${r}:${kolom(cL)}${r})` }; ws.getCell(r, 4).numFmt = haF;
    for (let c = c0; c <= cL; c++) { ws.getCell(r, c).value = luasO[i] / D; ws.getCell(r, c).numFmt = haF; }
    ws.getCell(r, cT).value = { formula: `ROUND(D${r}*${upahC},0)` }; ws.getCell(r, cT).numFmt = '"Rp" #,##0';
  });
  ws.mergeCells(RJ, 1, RJ, 3); ws.getCell(RJ, 1).value = 'Jumlah'; ws.getCell(RJ, 1).alignment = { horizontal: 'center' };
  for (let c = 4; c <= cT; c++) { ws.getCell(RJ, c).value = { formula: `SUM(${kolom(c)}${R0}:${kolom(c)}${RL})` }; ws.getCell(RJ, c).numFmt = c === cT ? '"Rp" #,##0' : haF; }
  for (let r = 4; r <= RJ; r++) for (let c = 1; c <= cT; c++) { const x = ws.getCell(r, c); x.border = box; if (r >= R0) x.font = { size: 9, bold: r === RJ }; }
  const blokTxt = sel.map(t => `${G.blokName(t.b)} ${fmt(t.x.ha, 2)} ${satuan}${t.x.ba ? ` (${t.x.ba.nomor})` : ''}`).join('; ');
  // catatan di bawah tabel; termin ExDAS diberi rincian kalkulasi per hektar (nilai rupiah rata kanan di kolom THP)
  const notes = [{ t: 'Note :', b: true }, { t: `1. Penggajian pada tanggal ${tglPanjang(bayar)} terlampir` }];
  if (termin) {
    const tH = Math.round(tf * persen / 100), pjHa = potong && ha ? Math.round(potong / ha) : 0, sisaHa = tH - pjHa, perHa = '"Rp" #,##0" /Ha"';
    notes.push({ t: `2. Rincian kalkulasi Termin ${x0.ke} per hektar (luasan ${fmt(ha, 2)} Ha)`, b: true, kepala: true, v: 'Nilai', f: '@' },
      { t: '     a. Harga paket penanaman ExDAS', v: tf, f: perHa },
      { t: `     b. Termin ${x0.ke} sebesar ${fmt(persen)}% × Rp ${fmt(tf)}`, v: tH, f: perHa });
    if (potong) notes.push({ t: '     c. Dikurangi upah pengajiran (sudah dibayar di depan)', v: -pjHa, f: '"− Rp" #,##0" /Ha";"− Rp" #,##0" /Ha"' },
      { t: `     d. Sisa biaya termin ${x0.ke}`, v: sisaHa, f: perHa, b: true, garis: true });
    notes.push({ t: `     ${potong ? 'e' : 'c'}. Total dibayarkan ${fmt(ha, 2)} Ha × Rp ${fmt(potong ? sisaHa : tH)} (jumlah THP)`, v: { formula: `${kolom(cT)}${RJ}` }, f: '"Rp" #,##0', b: true, garis: true, akhir: true });
  } else notes.push({ t: `2. Pembayaran ${namaKerja.toLowerCase()} seluas ${fmt(ha, 2)} ${satuan} dengan Harga per ${satuan.toLowerCase()} adalah Rp ${fmt(sama ? Number(x0.harga) : Math.round(upahHa))},-` });
  if (ketMaster) notes.push({ t: `3. ${ketMaster.charAt(0).toUpperCase() + ketMaster.slice(1)}` });
  notes.push({ t: `${ketMaster ? 4 : 3}. Blok: ${blokTxt}` });
  // rincian termin: tabel kecil berbingkai — uraian di kolom B:D, nilai di beberapa kolom tanggal pertama
  const vA = D >= 4 ? c0 : cT, vB = D >= 4 ? Math.min(c0 + 5, cL) : cT, hijau = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F3EC' } };
  notes.forEach((n, i) => {
    const r = RJ + 1 + i, c = ws.getCell(r, 2); c.value = n.t.trim(); c.font = { size: 9, bold: !!n.b };
    if (n.v == null && !n.kepala) return;
    ws.mergeCells(r, 2, r, 4); if (vB > vA) ws.mergeCells(r, vA, r, vB);
    const v = ws.getCell(r, vA); c.alignment = { indent: n.kepala ? 0 : 1, vertical: 'middle' };
    if (n.v != null) { v.value = n.v; v.numFmt = n.f; v.font = { size: 9, bold: !!n.b }; v.alignment = { horizontal: 'right', vertical: 'middle' }; }
    for (let k = 2; k <= vB; k++) { if (k > 4 && k < vA) continue; const x = ws.getCell(r, k); x.border = { top: n.garis || n.kepala ? thin : undefined, bottom: n.akhir || n.kepala ? thin : undefined, left: k === 2 ? thin : undefined, right: k === vB || k === 4 ? thin : undefined }; if (n.kepala || n.b) x.fill = hijau; }
  });;
  const rS = RJ + notes.length + 3, cols = [2, Math.max(6, Math.round(cT * 0.3)), Math.max(10, Math.round(cT * 0.58)), Math.max(14, cT - 5)];
  ws.getCell(rS - 1, 2).value = kota; ws.getCell(rS - 1, 2).font = { size: 9 };
  const sg = [['Dibuat oleh,', nmRole('spv') || nmJab(/spv/i) || '', 'SPV Reclamation'], ['Diperiksa oleh,', nmRole('suptend') || '', 'Reclamation Supt.'], ['Diketahui oleh,', hrga, 'HRGA Supt.'], ['Diketahui oleh,', nmJab(/ktt|kepala teknik/i) || '', 'KTT - PT HM']];
  sg.forEach(([l, nmv, j], i) => { const c = cols[i]; ws.getCell(rS, c).value = l; ws.getCell(rS + 5, c).value = nmv; ws.getCell(rS + 5, c).font = { bold: true, underline: true, size: 9 }; ws.getCell(rS + 6, c).value = j; [rS, rS + 6].forEach(r => { ws.getCell(r, c).font = { size: 9 }; }); });
  // ---- slip per pekerja ----
  orang.forEach((p, i) => {
    const r = R0 + i, name = `${i + 1}. ${p.nama}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    // pengaturan cetak disamakan dengan template slip HM: kertas continuous form 24 × 14 cm, skala 94%, area A1:I18
    const s = wb.addWorksheet(name, { pageSetup: { paperSize: 147, paperWidth: '240mm', paperHeight: '140mm', orientation: 'portrait', scale: 94, fitToPage: false, printArea: 'A1:I18', margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } } });
    [14.14, 1.86, 13.29, 7.57, 11.29, 9.14, 8.43, 8.43, 16].forEach((w, k) => { s.getColumn(k + 1).width = w; }); s.getRow(15).height = 18.75;
    s.getCell('A1').value = 'SLIP GAJI HARIAN'; s.getCell('A1').font = { bold: true, size: 11 };
    const kv = (row, a, v, fmtv) => { s.getCell(`A${row}`).value = a; s.getCell(`B${row}`).value = ':'; s.getCell(`C${row}`).value = v; if (fmtv) s.getCell(`C${row}`).numFmt = fmtv; };
    kv(4, 'Nama', { formula: `Rekap!B${r}` }); s.getCell('C4').font = { bold: true };
    kv(5, 'Jabatan', { formula: `Rekap!C${r}` }); kv(6, 'Periode', periodeTxt); kv(7, 'Besaran Upah', upahV, '#,##0'); s.getCell('D7').value = '/' + satuan;
    kv(8, 'Note', satuan === 'Ha' ? 'Luasan' : 'Volume'); s.getCell('D8').value = { formula: `Rekap!D${r}` }; s.getCell('D8').numFmt = haF; s.getCell('E8').value = satuan; ['A8', 'C8', 'D8', 'E8'].forEach(k => { s.getCell(k).font = { italic: true }; });
    s.getCell('G4').value = 'Income :'; s.getCell('G5').value = 'Gaji'; s.getCell('I5').value = { formula: `Rekap!${kolom(cT)}${r}` }; s.getCell('I5').numFmt = '#,##0';
    s.getCell('A12').value = 'Take Home Pay'; s.getCell('G12').value = kota; s.getCell('G12').font = { italic: true };
    s.mergeCells('A15:C15'); const th = s.getCell('A15'); th.value = { formula: `Rekap!${kolom(cT)}${r}` }; th.numFmt = '"Rp" #,##0'; th.font = { bold: true, size: 14 }; th.alignment = { horizontal: 'center' }; th.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'medium' }, right: { style: 'medium' } };
    s.mergeCells('G16:I16'); s.getCell('G16').value = { formula: `Rekap!B${r}` }; s.getCell('G16').alignment = { horizontal: 'center' }; s.mergeCells('G12:I12');
    s.getCell('A18').value = `Blok: ${blokTxt}`; s.getCell('A18').font = { size: 8, color: { argb: 'FF666666' } };
  });
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const fn = `Helper Enviro HM ${vendor === 'bumdes' ? 'BUMDES' : 'Ex Das'} - ${G.BLN_PANJANG[G.toDate(start).getUTCMonth()]} - ${G.BLN_PANJANG[G.toDate(end).getUTCMonth()]} ${G.toDate(end).getUTCFullYear()} ${termin ? 'Termin ' + x0.ke : namaKerja} ${String(ha).replace('.', ',')} ${satuan}${termin ? ' ' + persen + '%' : ''}.xlsx`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return { ha, ttl, fn };
}


// slip gaji PDF 24 × 14 cm (tata letak sama dengan aplikasi absen); angka sama dengan sheet Rekap Excel
async function slipPdf({ vendor, sel, orang, start, end, bayar }) {
  const { unduhSlipPdf, angka } = await import('./slipcetak.js');
  const x0 = sel[0].x, kode = x0.kode, persen = x0.persen, n = orang.length, termin = kode === 't1' || kode === 't2';
  const ha = +sel.reduce((a, t) => a + Number(t.x.ha || 0), 0).toFixed(3), total = sel.reduce((a, t) => a + t.x.nilai, 0), potong = kode === 't1' ? sel.reduce((a, t) => a + (t.x.potongN || 0), 0) : 0;
  const tf = termin ? x0.paket : 0, satuan = x0.satuan || 'Ha', sama = new Set(sel.map(t => t.x.harga)).size === 1;
  const namaKerja = termin ? 'Penanaman' : (x0.pk?.nama || hargaRow(kode)?.nama || x0.judul).replace(/\s*\(.*\)\s*$/, '');
  const upah = termin ? (potong ? (ha * tf * 0.75 - potong) / ha : tf * persen / 100) : (sama ? Number(x0.harga) : (ha ? total / ha : 0));
  const luasO = bagiLuas(ha, n), blokTxt = sel.map(t => `${G.blokName(t.b)} ${fmt(t.x.ha, 2)} ${satuan}`).join(', ');
  const periodeTeks = `${tglPanjang(start)} s.d ${tglPanjang(end)}`, tempatTanggal = `Hajak, ${tglPanjang(bayar)}`;
  const list = orang.map((p, i) => ({ nama: p.nama, jabatan: p.jabatan || 'Crew Reklamasi', periodeTeks, tempatTanggal, thp: Math.round(luasO[i] * upah),
    besaran: `Rp ${angka(upah)}/${satuan}`,
    notes: [`${satuan === 'Ha' ? 'Luasan' : 'Volume'} <span class="jarak">${luasO[i].toFixed(3)}</span> ${esc(satuan)}`,
      `${esc(namaKerja)}${termin ? ` · termin ${x0.ke} (${persen}%)` : ''} → ${esc(blokTxt)}`] }));
  const tim = vendor === 'bumdes' ? 'BUMDES' : 'Ex Das';
  await unduhSlipPdf(list, `Slip gaji ${tim} - ${termin ? 'Termin ' + x0.ke : namaKerja} ${String(ha).replace('.', ',')} ${satuan} - ${tglPanjang(bayar)}`);
}

// Berita Acara pembayaran: satu lembar per pilihan pekerjaan (mis. termin 1 ExDAS, rotasi BUMDES), ditandatangani SPV, HRGA Supt., KTT
async function baPdf({ vendor, sel, start, end, bayar, hrga, ktt, jenis, tempat }) {
  const { unduhBaPdf } = await import('./slipcetak.js');
  const x0 = sel[0].x, kode = x0.kode, termin = kode === 't1' || kode === 't2';
  const ha = +sel.reduce((a, t) => a + Number(t.x.ha || 0), 0).toFixed(2), total = sel.reduce((a, t) => a + t.x.nilai, 0), satuan = x0.satuan || 'Ha';
  const namaKerja = termin ? `Penanaman Termin ${x0.ke} (${x0.persen}%)` : (x0.periode?.tipe === 'rotasi' ? `Perawatan Rotasi ${x0.periode.nomor}` : (x0.pk?.nama || hargaRow(kode)?.nama || x0.judul).replace(/\s*\(.*\)\s*$/, ''));
  const tim = vendor === 'bumdes' ? 'BUMDES' : 'Ex Das', blok = sel.map(t => G.blokName(t.b)).join(', ');
  const d = { perihal: `Pembayaran ${jenis} Pekerjaan ${namaKerja} Crew Reklamasi ${tim} periode ${tglPanjang(start)} s.d ${tglPanjang(end)}`,
    jumlah: total, untuk: `Pembayaran ${jenis} ${namaKerja} Crew Reklamasi HM ${tim} ${blok} Luas ${ha.toFixed(2)} ${satuan}`,
    tempatTanggal: `${tempat}, ${tglPanjang(bayar)}`,
    ttd: [['', nmRole('spv') || nmJab(/spv/i) || '', 'SPV Reklamation'], ['Mengetahui,', hrga, 'HRGA Supt'], ['Mengetahui,', ktt, 'KTT HM']] };
  await unduhBaPdf([d], `BA Pembayaran ${jenis} ${tim} - ${namaKerja} ${String(ha).replace('.', ',')} ${satuan} - ${tglPanjang(bayar)}`);
}
