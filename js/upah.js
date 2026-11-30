// Slip gaji ExDAS: luasan termin (75% / 25%) dikonversi ke rupiah, dibagi rata ke pekerja ExDAS, keluar sebagai Excel
// (sheet Rekap = realisasi pekerjaan per hari + THP, lalu satu sheet slip gaji per pekerja), mengikuti format Helper Enviro HM.
import { S, upd, toast, sheet } from './core.js';
import * as G from './logic.js';
import { isRole, terminInfo, exPengajiran } from './app.js';
const { esc, fmt } = G;
const set = k => (S.setting || []).find(x => x.k === k)?.v;
export const canUpah = () => isRole('admin', 'spv', 'suptend', 'admrek');
const DEF_TARIF = 3800000;
export const tarif = () => Number(set('exdas_tarif')) || DEF_TARIF;
const pekerja = () => (Array.isArray(set('exdas_pekerja')) ? set('exdas_pekerja') : []).filter(p => p && p.nama);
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

// semua termin ExDAS yang sudah siap (belum/ sudah ditagih) untuk dipilih
export function terminList() {
  return S.blok.flatMap(b => (terminInfo(b) || []).filter(x => x.siap).map(x => ({ b, x, key: x.key })));
}

export function slipSheet(preKeys = [], after) {
  const all = terminList(); if (!all.length) return toast('Belum ada termin ExDAS yang siap ditagih.');
  const pd = defPeriode(), pk = pekerja();
  sheet(`<form class="stack" id="sg" novalidate><h2>Slip gaji ExDAS (Excel)</h2>
    <p class="small" style="margin:0">Luasan dikonversi ke rupiah: Rp ${fmt(tarif())}/Ha × 75% (termin 1, dikurangi pengajiran bila ada) atau 25% (termin 2); pengajiran Rp/Ha sesuai catatan. Dibagi rata ke pekerja. Hasilnya file Excel berisi sheet <b>Rekap</b> dan <b>slip gaji</b> tiap pekerja.</p>
    <div class="sec"><h3>Termin</h3><div class="list">${all.map(({ b, x, key }) => `<label class="item" style="gap:10px"><input type="checkbox" data-tk="${key}" ${preKeys.includes(key) || (!preKeys.length && !x.tagih) ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none;margin:0"><div class="grow"><b>${esc(G.blokName(b))} · ${x.judul}${x.persen ? ` (${x.persen}%)` : ''}</b><span>${fmt(x.ha, 2)} Ha · Rp ${fmt(x.nilai)}${x.kode === 'pj' ? ' · sudah dibayar' : x.tagih ? ' · sudah ditagih' : ''}</span></div></label>`).join('')}</div><p class="note" style="margin:0">Satu file hanya untuk satu jenis: pengajiran, termin 1 (75%), atau termin 2 (25%).</p></div>
    <div class="grid2"><label class="f" for="sgA">Periode mulai<input type="date" id="sgA" value="${pd.start}"></label><label class="f" for="sgB">Periode sampai<input type="date" id="sgB" value="${pd.end}"></label></div>
    <div class="grid2"><label class="f" for="sgP">Tanggal gaji<input type="date" id="sgP" value="${pd.bayar}"></label><label class="f" for="sgT">Harga total /Ha (Rp)<input type="number" id="sgT" inputmode="numeric" value="${tarif()}"></label></div>
    <div class="sec"><div class="row between"><h3>Pekerja ExDAS (${pk.length})</h3><button type="button" class="btn ghost sm" id="sgEd">Ubah daftar</button></div>
      ${pk.length ? `<div class="list">${pk.map((p, i) => `<label class="item" style="gap:10px"><input type="checkbox" data-pi="${i}" ${p.aktif === false ? '' : 'checked'} style="width:22px;height:22px;min-height:0;flex:none;margin:0"><div class="grow"><b>${esc(p.nama)}</b><span>${esc(p.jabatan || 'Crew Reklamasi')}</span></div></label>`).join('')}</div>` : '<p class="err" style="margin:0">Daftar pekerja ExDAS masih kosong. Tekan Ubah daftar.</p>'}</div>
    <label class="f" for="sgH">Diketahui HRGA Supt. <small>nama</small><input id="sgH" value="${esc(set('hrga_supt') || '')}" placeholder="nama HRGA Supt."></label>
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="sgM" checked style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span class="small">Tandai termin terpilih <b>sudah ditagih</b></span></label>
    <p class="err" id="sgE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Tutup</button><button class="btn" type="submit">Unduh Excel</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), fail = m => { q('#sgE').textContent = m; q('#sgE').hidden = false; };
    q('#sgEd').addEventListener('click', () => { close(); pekerjaSheet(() => slipSheet(preKeys, after)); });
    q('#sg').addEventListener('submit', async e => {
      e.preventDefault(); q('#sgE').hidden = true;
      const sel = all.filter(t => q(`[data-tk="${t.key}"]`).checked); if (!sel.length) return fail('Pilih minimal satu termin.');
      if (new Set(sel.map(t => t.x.kode)).size > 1) return fail('Pengajiran, termin 1, dan termin 2 harus dibuat di file terpisah.');
      const orang = pk.filter((p, i) => q(`[data-pi="${i}"]`).checked); if (!orang.length) return fail('Pilih minimal satu pekerja.');
      const a = q('#sgA').value, bb = q('#sgB').value, bayar = q('#sgP').value, tf = Number(q('#sgT').value) || 0, hrga = q('#sgH').value.trim();
      if (!a || !bb || bb < a) return fail('Periode tidak valid.'); if (!(tf > 0)) return fail('Isi harga total per Ha.');
      const bt = q('button[type=submit]'); bt.disabled = true; bt.textContent = 'Menyusun…';
      try {
        await buatExcel({ sel, orang, start: a, end: bb, bayar, tf, hrga });
        if (hrga && hrga !== set('hrga_supt')) upd('setting', { k: 'hrga_supt' }, { v: hrga }).catch(() => {});
        if (tf !== tarif()) upd('setting', { k: 'exdas_tarif' }, { v: tf }).catch(() => {});
        if (q('#sgM').checked) for (const t of sel.filter(t => t.x.ba && !t.x.tagih)) await upd('ba', { id: t.x.ba.id }, { tagih: { at: new Date().toISOString(), oleh: S.me.id, ket: `slip gaji ${tglPanjang(a)} – ${tglPanjang(bb)}` } }, { offline: false }).catch(() => {});
        close(); toast('File Excel slip gaji diunduh.', 3000); after && after();
      } catch (x) { bt.disabled = false; bt.textContent = 'Unduh Excel'; fail(x.message); }
    });
  });
}

// daftar pekerja ExDAS (nama, jabatan) disimpan di setting exdas_pekerja
export function pekerjaSheet(after) {
  const pk = pekerja().map(p => ({ ...p }));
  const rows = () => pk.map((p, i) => `<div class="row" style="gap:6px;flex-wrap:nowrap"><input data-n="${i}" value="${esc(p.nama)}" placeholder="Nama" aria-label="Nama"><input data-j="${i}" value="${esc(p.jabatan || 'Crew Reklamasi')}" aria-label="Jabatan" style="max-width:42%"><button type="button" class="btn ghost sm" data-x="${i}" aria-label="Hapus">✕</button></div>`).join('');
  sheet(`<form class="stack" id="pkx"><h2>Pekerja ExDAS</h2><p class="small" style="margin:0">Nama yang tercetak di rekap dan slip gaji. Upah dibagi rata ke pekerja yang dicentang saat membuat slip.</p><div class="stack" id="pkRows">${rows()}</div>
    <button type="button" class="btn ghost" id="pkAdd">+ Tambah pekerja</button><p class="err" id="pkE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const sync = () => { box.querySelectorAll('[data-n]').forEach(x => { pk[+x.dataset.n].nama = x.value; }); box.querySelectorAll('[data-j]').forEach(x => { pk[+x.dataset.j].jabatan = x.value; }); };
    const draw = () => { box.querySelector('#pkRows').innerHTML = rows(); box.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => { sync(); pk.splice(+b.dataset.x, 1); draw(); })); };
    draw(); box.querySelector('#pkAdd').addEventListener('click', () => { sync(); pk.push({ nama: '', jabatan: 'Crew Reklamasi' }); draw(); box.querySelector(`[data-n="${pk.length - 1}"]`).focus(); });
    box.querySelector('#pkx').addEventListener('submit', async e => {
      e.preventDefault(); sync(); const v = pk.map(p => ({ nama: p.nama.trim(), jabatan: (p.jabatan || '').trim() || 'Crew Reklamasi' })).filter(p => p.nama);
      try { await upd('setting', { k: 'exdas_pekerja' }, { v }, { offline: false }); close(); toast('Daftar pekerja tersimpan.'); after && after(); }
      catch (x) { const er = box.querySelector('#pkE'); er.textContent = x.net ? 'Butuh sinyal.' : x.message; er.hidden = false; }
    });
  });
}

// ---------- Excel ----------
async function buatExcel({ sel, orang, start, end, bayar, tf, hrga }) {
  const X = await loadXL(); const wb = new X.Workbook(); wb.creator = 'Web GIS Reklamasi HM';
  const kode = sel[0].x.kode, persen = sel[0].x.persen, n = orang.length, isPj = kode === 'pj';
  // nilai rupiah per blok mengikuti harga yang sedang diisi (tf); termin 1 dikurangi pengajiran yang sudah dibayar
  const nilaiOf = t => { const ha = Number(t.x.ha) || 0; if (isPj) return t.x.nilai; const pj = exPengajiran()[t.b.id], pjN = pj ? Math.round(Number(pj.ha) * Number(pj.tarif)) : 0; return kode === 't1' ? Math.round(ha * tf * 0.75) - pjN : Math.round(ha * tf * 0.25); };
  const ha = +sel.reduce((a, t) => a + Number(t.x.ha || 0), 0).toFixed(3), total = sel.reduce((a, t) => a + nilaiOf(t), 0), potong = kode === 't1' ? sel.reduce((a, t) => { const pj = exPengajiran()[t.b.id]; return a + (pj ? Math.round(Number(pj.ha) * Number(pj.tarif)) : 0); }, 0) : 0;
  const days = []; for (let d = G.toDate(start); iso(d) <= end; d = new Date(d.getTime() + 864e5)) days.push(new Date(d));
  const D = days.length, upahHa = ha ? total / ha : 0, ttl = total, pjTarif = isPj ? (sel.length === 1 ? Number(exPengajiran()[sel[0].b.id]?.tarif) : upahHa) : 0;
  const thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin }, rp = '#,##0', haF = '0.000';
  const kolom = i => { let s = '', k = i; while (k > 0) { const m = (k - 1) % 26; s = String.fromCharCode(65 + m) + s; k = Math.floor((k - 1) / 26); } return s; };
  const periodeTxt = `${tglPanjang(start)} s.d ${tglPanjang(end)}`, kota = `Hajak, ${tglPanjang(bayar)}`;
  // ---- Rekap ----
  const ws = wb.addWorksheet('Rekap', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
  const c0 = 5, cL = c0 + D - 1, cT = cL + 1, R0 = 7, RL = R0 + n - 1, RJ = RL + 1;
  ws.getColumn(1).width = 5; ws.getColumn(2).width = 24; ws.getColumn(3).width = 17; ws.getColumn(4).width = 10; for (let c = c0; c <= cL; c++) ws.getColumn(c).width = 6.2; ws.getColumn(cT).width = 15;
  ws.mergeCells(1, 1, 1, cT); ws.getCell(1, 1).value = `REALISASI PEKERJAAN ${isPj ? 'PENGAJIRAN' : 'KARYAWAN'} REKLAMASI HM TIM EX DAS LUAS ${fmt(ha, 2)} Ha`;
  ws.mergeCells(2, 1, 2, cT); ws.getCell(2, 1).value = `PERIODE ${periodeTxt.toUpperCase()}`;
  [1, 2].forEach(r => { const c = ws.getCell(r, 1); c.font = { bold: true, size: 13 }; c.alignment = { horizontal: 'center' }; });
  const hd = (r, c, v, r2 = r, c2 = c) => { if (r2 !== r || c2 !== c) ws.mergeCells(r, c, r2, c2); const x = ws.getCell(r, c); x.value = v; x.font = { bold: true, size: 9 }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } }; };
  hd(4, 1, 'No.', 6, 1); hd(4, 2, 'Nama Karyawan', 6, 2); hd(4, 3, 'Jabatan', 6, 3); hd(4, 4, 'Luasan (ha)', 6, 4); hd(4, c0, periodeTxt, 4, cL); hd(4, cT, 'THP', 5, cT);
  days.forEach((d, i) => { hd(5, c0 + i, d.getUTCDate()); hd(6, c0 + i, G.HARI[d.getUTCDay()].slice(0, 3)); });
  hd(6, cT, isPj ? 'Pengajiran' : `Upah ${fmt(persen)}%`);
  // sel bantu: luas total, per orang, per hari
  const rH = RJ + 2; ws.getCell(rH, cT - 3).value = 'Luas total (Ha)'; ws.getCell(rH, cT).value = ha;
  ws.getCell(rH + 1, cT - 3).value = 'Per orang (Ha)'; ws.getCell(rH + 1, cT).value = { formula: `${kolom(cT)}${rH}/${n}` };
  ws.getCell(rH + 2, cT - 3).value = 'Per hari (Ha)'; ws.getCell(rH + 2, cT).value = { formula: `${kolom(cT)}${rH + 1}/${D}` };
  ws.getCell(rH + 3, cT - 3).value = 'Upah /Ha (Rp)'; ws.getCell(rH + 3, cT).value = isPj ? Math.round(upahHa) : potong ? { formula: `(${Math.round(ha * tf * 0.75)}-${potong})/${ha}` } : { formula: `${tf}*${persen}%` };
  [0, 1, 2].forEach(k => { ws.getCell(rH + k, cT).numFmt = '0.00000'; }); ws.getCell(rH + 3, cT).numFmt = rp;
  ws.getCell(rH + 4, cT - 3).value = 'Total (Rp)'; ws.getCell(rH + 4, cT).value = total; ws.getCell(rH + 4, cT).numFmt = rp; ws.getCell(rH + 4, cT - 3).font = { size: 8, color: { argb: 'FF666666' } };
  for (let k = 0; k < 4; k++) ws.getCell(rH + k, cT - 3).font = { size: 8, color: { argb: 'FF666666' } };
  const perHari = `$${kolom(cT)}$${rH + 2}`, upahC = `$${kolom(cT)}$${rH + 3}`;
  orang.forEach((p, i) => { const r = R0 + i;
    ws.getCell(r, 1).value = i + 1; ws.getCell(r, 2).value = p.nama; ws.getCell(r, 3).value = p.jabatan || 'Crew Reklamasi';
    ws.getCell(r, 4).value = { formula: `SUM(${kolom(c0)}${r}:${kolom(cL)}${r})` }; ws.getCell(r, 4).numFmt = haF;
    for (let c = c0; c <= cL; c++) { ws.getCell(r, c).value = { formula: perHari }; ws.getCell(r, c).numFmt = haF; }
    ws.getCell(r, cT).value = { formula: `ROUND(D${r}*${upahC},0)` }; ws.getCell(r, cT).numFmt = '"Rp" #,##0';
  });
  ws.mergeCells(RJ, 1, RJ, 3); ws.getCell(RJ, 1).value = 'Jumlah'; ws.getCell(RJ, 1).alignment = { horizontal: 'center' };
  for (let c = 4; c <= cT; c++) { ws.getCell(RJ, c).value = { formula: `SUM(${kolom(c)}${R0}:${kolom(c)}${RL})` }; ws.getCell(RJ, c).numFmt = c === cT ? '"Rp" #,##0' : haF; }
  for (let r = 4; r <= RJ; r++) for (let c = 1; c <= cT; c++) { const x = ws.getCell(r, c); x.border = box; if (r >= R0) x.font = { size: 9, bold: r === RJ }; }
  const blokTxt = sel.map(t => `${G.blokName(t.b)} ${fmt(t.x.ha, 2)} Ha${t.x.ba ? ` (${t.x.ba.nomor})` : ''}`).join('; ');
  const n2 = isPj ? `2. Pembayaran pengajiran seluas ${fmt(ha, 2)} Ha dengan harga per ha Rp ${fmt(Math.round(pjTarif))},-`
    : potong ? `2. Pembayaran luasan ${fmt(ha, 2)} Ha dilakukan 75% dari harga total/ha Rp ${fmt(tf)} = Rp ${fmt(Math.round(ha * tf * 0.75))}, dikurangi pengajiran yang sudah dibayar Rp ${fmt(potong)} = Rp ${fmt(total)}`
    : `2. Pembayaran luasan ${fmt(ha, 2)} Ha dilakukan ${fmt(persen)}% dari harga total/ha Rp ${fmt(tf)} = (Rp ${fmt(Math.round(tf * persen / 100))}/Ha)`;
  const notes = ['Note :', `1. Penggajian pada tanggal ${tglPanjang(bayar)} terlampir`, n2, `3. Blok: ${blokTxt}`];
  notes.forEach((t, i) => { ws.getCell(RJ + 1 + i, 2).value = t; ws.getCell(RJ + 1 + i, 2).font = { size: 9 }; });
  const rS = RJ + 7, cols = [2, Math.max(6, Math.round(cT * 0.3)), Math.max(10, Math.round(cT * 0.58)), Math.max(14, cT - 5)];
  ws.getCell(rS - 1, 2).value = kota; ws.getCell(rS - 1, 2).font = { size: 9 };
  const sg = [['Dibuat oleh,', nmRole('spv') || nmJab(/spv/i) || '', 'SPV Reclamation'], ['Diperiksa oleh,', nmRole('suptend') || '', 'Reclamation Supt.'], ['Diketahui oleh,', hrga, 'HRGA Supt.'], ['Diketahui oleh,', nmJab(/ktt|kepala teknik/i) || '', 'KTT - PT HM']];
  sg.forEach(([l, nmv, j], i) => { const c = cols[i]; ws.getCell(rS, c).value = l; ws.getCell(rS + 5, c).value = nmv; ws.getCell(rS + 5, c).font = { bold: true, underline: true, size: 9 }; ws.getCell(rS + 6, c).value = j; [rS, rS + 6].forEach(r => { ws.getCell(r, c).font = { size: 9 }; }); });
  // ---- slip per pekerja ----
  orang.forEach((p, i) => {
    const r = R0 + i, name = `${i + 1}. ${p.nama}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    const s = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    [12, 2, 22, 7, 4, 3, 12, 2, 13].forEach((w, k) => { s.getColumn(k + 1).width = w; });
    s.getCell('A1').value = 'SLIP GAJI HARIAN'; s.getCell('A1').font = { bold: true, size: 12 };
    const kv = (row, a, v, fmtv) => { s.getCell(`A${row}`).value = a; s.getCell(`B${row}`).value = ':'; s.getCell(`C${row}`).value = v; if (fmtv) s.getCell(`C${row}`).numFmt = fmtv; };
    kv(4, 'Nama', { formula: `Rekap!B${r}` }); s.getCell('C4').font = { bold: true };
    kv(5, 'Jabatan', { formula: `Rekap!C${r}` }); kv(6, 'Periode', periodeTxt); kv(7, 'Besaran Upah', { formula: `Rekap!${upahC.replace(/\$/g, '')}` }, '#,##0'); s.getCell('D7').value = '/Ha';
    kv(8, 'Note', 'Luasan'); s.getCell('D8').value = { formula: `Rekap!D${r}` }; s.getCell('D8').numFmt = haF; s.getCell('E8').value = 'Ha'; ['A8', 'C8', 'D8', 'E8'].forEach(k => { s.getCell(k).font = { italic: true }; });
    s.getCell('G4').value = 'Income :'; s.getCell('G5').value = 'Gaji'; s.getCell('I5').value = { formula: `Rekap!${kolom(cT)}${r}` }; s.getCell('I5').numFmt = '#,##0';
    s.getCell('A12').value = 'Take Home Pay'; s.getCell('G12').value = kota; s.getCell('G12').font = { italic: true };
    s.mergeCells('A15:C15'); const th = s.getCell('A15'); th.value = { formula: `Rekap!${kolom(cT)}${r}` }; th.numFmt = '"Rp" #,##0'; th.font = { bold: true, size: 14 }; th.alignment = { horizontal: 'center' }; th.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'medium' }, right: { style: 'medium' } };
    s.mergeCells('G16:I16'); s.getCell('G16').value = { formula: `Rekap!B${r}` }; s.getCell('G16').alignment = { horizontal: 'center' }; s.mergeCells('G12:I12');
    s.getCell('A18').value = `Blok: ${blokTxt}`; s.getCell('A18').font = { size: 8, color: { argb: 'FF666666' } };
  });
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const fn = `Helper Enviro HM Ex Das - ${G.BLN_PANJANG[G.toDate(start).getUTCMonth()]} - ${G.BLN_PANJANG[G.toDate(end).getUTCMonth()]} ${G.toDate(end).getUTCFullYear()} ${isPj ? 'Pengajiran' : 'Termin ' + sel[0].x.ke} ${String(ha).replace('.', ',')} Ha${isPj ? '' : ' ' + persen + '%'}.xlsx`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return { ha, ttl, fn };
}

// pengajiran (kasus khusus, mis. kemarau panjang): dibayar di depan, dipotong dari termin 1. Disimpan di setting exdas_pengajiran per blok.
export function pengajiranSheet(b, after) {
  const all = exPengajiran(), cur = all[b.id];
  sheet(`<form class="stack" id="pjf"><h2>Pengajiran ${esc(G.blokName(b))}</h2><p class="small" style="margin:0">Kasus khusus: pengajiran dibayar di depan (invoice terpisah) lalu <b>dipotong dari termin 1</b>, sehingga blok ini memakai 3 invoice.</p>
    <div class="grid2"><label class="f" for="pjH">Luas pengajiran (Ha)<input id="pjH" type="number" step="0.01" inputmode="decimal" value="${cur ? cur.ha : (Number(b.ha) || 0).toFixed(2)}"></label><label class="f" for="pjT">Harga /Ha (Rp)<input id="pjT" type="number" inputmode="numeric" value="${cur ? cur.tarif : 500000}"></label></div>
    <label class="f" for="pjK">Keterangan <small>mis. periode / file slip</small><input id="pjK" value="${esc(cur?.ket || '')}" placeholder="mis. slip Agustus–September 2026"></label>
    <p class="err" id="pjE" hidden></p><div class="grid2">${cur ? '<button type="button" class="btn ghost" id="pjDel" style="color:var(--bad)">Hapus catatan</button>' : '<button type="button" class="btn ghost" data-close>Batal</button>'}<button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), save = async v => { try { await upd('setting', { k: 'exdas_pengajiran' }, { v }, { offline: false }); close(); toast('Tersimpan.'); after && after(); } catch (x) { q('#pjE').textContent = x.net ? 'Butuh sinyal.' : x.message; q('#pjE').hidden = false; } };
    q('#pjDel')?.addEventListener('click', () => { const v = { ...all }; delete v[b.id]; save(v); });
    q('#pjf').addEventListener('submit', e => { e.preventDefault(); const ha = Number(q('#pjH').value), tf = Number(q('#pjT').value);
      if (!(ha > 0) || !(tf > 0)) { q('#pjE').textContent = 'Isi luas dan harga.'; q('#pjE').hidden = false; return; }
      save({ ...all, [b.id]: { ha, tarif: tf, ket: q('#pjK').value.trim() || null, at: cur?.at || new Date().toISOString(), oleh: cur?.oleh || S.me.id } }); });
  });
}
