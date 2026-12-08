// Tag QR untuk printer label thermal: 1 stiker 100 × 50 mm = 2 QR sama (kiri & kanan),
// dilingkarkan ke ajir sehingga bisa di-scan dari dua sisi. PDF vektor, ukuran halaman pasti 100 × 50 mm.
const muat = src => new Promise((ok, gagal) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => gagal(new Error('Gagal memuat ' + src + '. Butuh sinyal sekali.')); document.head.appendChild(s); });
export const LABEL = { w: 100, h: 50 };
function matriks(text) {
  const el = document.createElement('div');
  const q = new window.QRCode(el, { text, width: 64, height: 64, correctLevel: window.QRCode.CorrectLevel.M });
  const m = q._oQRCode, n = m.getModuleCount(), rows = [];
  for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(m.isDark(r, c)); rows.push(row); }
  return rows;
}
// satu sisi: QR 30 mm dimepetkan ke tepi luar (kiri / kanan) supaya bagian tengah stiker
// yang menempel di lekukan ajir kosong; nomor tag & nama perusahaan di bawah QR.
export const QS = 30, TEPI = 2;
function sisi(pdf, kanan, id, mat) {
  const n = mat.length, qs = QS, mod = qs / n, qx = kanan ? LABEL.w - TEPI - qs : TEPI, qy = 4.5, cx = qx + qs / 2;
  pdf.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!mat[r][c]) { c++; continue; } let e = c; while (e < n && mat[r][e]) e++; pdf.rect(qx + c * mod, qy + r * mod, (e - c) * mod + 0.02, mod + 0.02, 'F'); c = e; } }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.text(id, cx, 40.5, { align: 'center' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.text('PT HAMPARAN MULYA', cx, 44.5, { align: 'center' });
}
export async function unduhLabelPdf(ids, namaFile) {
  await muat('lib/jspdf.umd.min.js');
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: [LABEL.w, LABEL.h], orientation: 'landscape', compress: true });
  ids.forEach((id, i) => {
    if (i) pdf.addPage([LABEL.w, LABEL.h], 'landscape');
    const mat = matriks(id); sisi(pdf, false, id, mat); sisi(pdf, true, id, mat);
    // garis lipat tipis di tengah sebagai patokan melingkarkan ke ajir
    pdf.setDrawColor(150); pdf.setLineWidth(0.15); pdf.setLineDashPattern([1, 1.5], 0); pdf.line(50, 2, 50, 48); pdf.setLineDashPattern([], 0);
  });
  pdf.save(namaFile.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf');
}
// cetak langsung ke printer label (driver TSC di laptop/PC): dialog Print dengan halaman pasti 100 × 50 mm, QR berupa SVG vektor
function svgQR(mat) {
  const n = mat.length; let d = '';
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!mat[r][c]) { c++; continue; } let e = c; while (e < n && mat[r][e]) e++; d += `M${c} ${r}h${e - c}v1h-${e - c}z`; c = e; } }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" style="width:${QS}mm;height:${QS}mm;display:block"><path d="${d}" fill="#000"/></svg>`;
}
// putar = true: halaman dikirim tegak 50 × 100 mm dengan isi diputar 90°, untuk driver yang kertasnya diatur 50 × 100
export function cetakLangsung(ids, putar = false) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sisiH = (id, svg, kanan) => `<div class="q" style="${kanan ? 'right' : 'left'}:${TEPI}mm">${svg}<div class="n">${esc(id)}</div><div class="p">PT HAMPARAN MULYA</div></div>`;
  const body = ids.map(id => { const svg = svgQR(matriks(id)); return `<div class="pg"><div class="lbl">${sisiH(id, svg, false)}${sisiH(id, svg, true)}</div></div>`; }).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Tag QR ${esc(ids[0])} sd ${esc(ids[ids.length - 1])}</title><style>
    @page { size: ${putar ? LABEL.h : LABEL.w}mm ${putar ? LABEL.w : LABEL.h}mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: ${putar ? LABEL.h : LABEL.w}mm; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pg { position: relative; width: ${putar ? LABEL.h : LABEL.w}mm; height: ${putar ? LABEL.w : LABEL.h}mm; overflow: hidden; page-break-after: always; break-after: page; }
    .pg:last-child { page-break-after: auto; break-after: auto; }
    .lbl { position: absolute; left: 0; top: 0; width: ${LABEL.w}mm; height: ${LABEL.h}mm; font-family: Arial, Helvetica, sans-serif; color: #000; ${putar ? `transform-origin: 0 0; transform: translate(${LABEL.h}mm, 0) rotate(90deg);` : ''} }
    .q { position: absolute; top: 4.5mm; width: ${QS}mm; text-align: center; }
    .n { font-weight: 700; font-size: 13pt; line-height: 1; margin-top: 2mm; white-space: nowrap; }
    .p { font-size: 7pt; line-height: 1; margin-top: 1mm; white-space: nowrap; }
  </style></head><body>${body}</body></html>`;
  document.getElementById('tagPrintFrame')?.remove();
  const f = document.createElement('iframe'); f.id = 'tagPrintFrame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  const doc = f.contentDocument; doc.open(); doc.write(html); doc.close();
  return new Promise(ok => setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); ok(); }, 300));
}
