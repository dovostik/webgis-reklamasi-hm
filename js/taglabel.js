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
// satu sisi (lebar 50 mm): QR 33 mm, nomor tag, nama perusahaan
function sisi(pdf, x0, id, mat) {
  const n = mat.length, qs = 33, mod = qs / n, qx = x0 + (50 - qs) / 2, qy = 3;
  pdf.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!mat[r][c]) { c++; continue; } let e = c; while (e < n && mat[r][e]) e++; pdf.rect(qx + c * mod, qy + r * mod, (e - c) * mod + 0.02, mod + 0.02, 'F'); c = e; } }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.text(id, x0 + 25, 41.5, { align: 'center' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.text('PT HAMPARAN MULYA', x0 + 25, 45.5, { align: 'center' });
}
export async function unduhLabelPdf(ids, namaFile) {
  await muat('lib/jspdf.umd.min.js');
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: [LABEL.w, LABEL.h], orientation: 'landscape', compress: true });
  ids.forEach((id, i) => {
    if (i) pdf.addPage([LABEL.w, LABEL.h], 'landscape');
    const mat = matriks(id); sisi(pdf, 0, id, mat); sisi(pdf, 50, id, mat);
    // garis lipat tipis di tengah sebagai patokan melingkarkan ke ajir
    pdf.setDrawColor(150); pdf.setLineWidth(0.15); pdf.setLineDashPattern([1, 1.5], 0); pdf.line(50, 2, 50, 48); pdf.setLineDashPattern([], 0);
  });
  pdf.save(namaFile.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf');
}
