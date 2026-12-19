// Slip gaji PDF ukuran kertas continuous form 241 × 140 mm (margin 5 mm), tata letak sama dengan aplikasi absen_rek
// (judul, isian Nama/Jabatan/Periode/Besaran Upah/Note, oval Take Home Pay, tempat-tanggal + nama penerima).
const muat = src => new Promise((ok, gagal) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => gagal(new Error('Gagal memuat ' + src + '. Butuh sinyal sekali.')); document.head.appendChild(s); });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const angka = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const K = { w: 241, h: 140, m: 5 };
const CSS = `#slipcetak{position:fixed;left:-10000px;top:0;z-index:-1}
#slipcetak *{box-sizing:border-box}
#slipcetak .slip{background:#fff;color:#000;font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;width:${K.w - 2 * K.m}mm;height:${K.h - 2 * K.m - 0.5}mm;overflow:hidden;font-size:${Math.max(9.5, Math.min(13, (K.h - 2 * K.m - 0.5) * 0.093)).toFixed(1)}pt;line-height:1.3;padding:.6em 1.4em;display:flex;flex-direction:column}
#slipcetak .b{font-weight:700}#slipcetak .i{font-style:italic}
#slipcetak .judul{font-weight:700;font-size:1.15em;margin-bottom:.6em}
#slipcetak .isian{border-collapse:collapse}
#slipcetak table,#slipcetak td,#slipcetak tr{border:0!important;background:none!important;font-size:inherit;color:inherit}
#slipcetak .isian td{padding:.08em .5em .08em 0;vertical-align:top}
#slipcetak .isian td:first-child{width:8.5em}
#slipcetak .jarak{display:inline-block;min-width:3em;text-align:right;padding-right:.6em}
#slipcetak .bawah{display:flex;justify-content:space-between;align-items:flex-end;margin-top:auto}
#slipcetak .kiri{width:55%}#slipcetak .kanan{width:40%;text-align:center}
#slipcetak .oval{margin-top:.5em;display:inline-flex;gap:3.5em;justify-content:space-between;align-items:center;min-width:15em;padding:.5em 1.8em;border:1.4pt solid #000;border-radius:50%;font-size:1.3em;font-weight:700}
#slipcetak .ruang-ttd{height:3.2em}
#slipcetak .penerima{display:inline-block;min-width:15em;border-top:.6pt dotted #000;padding-top:.2em}`;
function slip({ judul = 'SLIP GAJI HARIAN', nama, jabatan, periodeTeks, besaran, notes, thp, tempatTanggal }) {
  return `<section class="slip"><div class="judul">${esc(judul)}</div>
    <table class="isian"><tr><td>Nama</td><td>:</td><td class="b">${esc(nama)}</td></tr><tr><td>Jabatan</td><td>:</td><td>${esc(jabatan)}</td></tr>
      <tr><td>Periode</td><td>:</td><td>${esc(periodeTeks)}</td></tr><tr><td>Besaran Upah</td><td>:</td><td>${esc(besaran)}</td></tr>
      ${notes.map(x => `<tr><td class="i">Note</td><td>:</td><td class="i">${x}</td></tr>`).join('')}</table>
    <div class="bawah"><div class="kiri"><div>Take Home Pay</div><div class="oval"><span>Rp</span><span>${angka(thp)}</span></div></div>
      <div class="kanan"><div class="i">${esc(tempatTanggal)}</div><div class="ruang-ttd"></div><div class="penerima">${esc(nama)}</div></div></div></section>`;
}
// list: [{ nama, jabatan, periodeTeks, besaran, notes: [html], thp, tempatTanggal }]
export async function unduhSlipPdf(list, namaFile) {
  await Promise.all([muat('lib/html2canvas.min.js'), muat('lib/jspdf.umd.min.js')]);
  const { jsPDF } = window.jspdf;
  const st = document.createElement('style'); st.textContent = CSS; const box = document.createElement('div'); box.id = 'slipcetak';
  box.innerHTML = list.map(slip).join(''); document.head.appendChild(st); document.body.appendChild(box);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    const pdf = new jsPDF({ unit: 'mm', format: [K.w, K.h], orientation: 'landscape', compress: true });
    const hal = [...box.querySelectorAll('.slip')];
    for (let i = 0; i < hal.length; i++) {
      const kanvas = await window.html2canvas(hal[i], { scale: 4, backgroundColor: '#ffffff', logging: false });
      if (i > 0) pdf.addPage([K.w, K.h], 'landscape');
      const rw = K.w - 2 * K.m, rh = K.h - 2 * K.m, r = Math.min(rw / kanvas.width, rh / kanvas.height), w = kanvas.width * r, h = kanvas.height * r;
      pdf.addImage(kanvas.toDataURL('image/jpeg', 0.92), 'JPEG', K.m + (rw - w) / 2, K.m, w, h);
    }
    pdf.save(namaFile.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf');
  } finally { box.remove(); st.remove(); }
}

// ---------- Berita Acara pembayaran (A4, tiap closing termin / pekerjaan) ----------
const BA_CSS = `#bacetak{position:fixed;left:-10000px;top:0;z-index:-1}
#bacetak .ba{background:#fff;color:#000;font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;width:200mm;padding:8mm 10mm 10mm;font-size:12.5pt;line-height:1.45}
#bacetak .kop{text-align:center;margin-bottom:5mm}#bacetak .kop img{height:13mm}
#bacetak .jd{text-align:center;font-weight:700;text-decoration:underline;margin:0 0 6mm}
#bacetak .b{font-weight:700}#bacetak p{margin:0 0 4mm}
#bacetak table{border-collapse:collapse;margin-bottom:12mm;width:100%;table-layout:fixed}#bacetak td{padding:1mm 3mm 1mm 0;vertical-align:top;border:0;background:none;font-size:12.5pt;color:#000}
#bacetak td:first-child{width:42mm;font-weight:700}#bacetak td{word-wrap:break-word;white-space:normal!important}#bacetak .ba{box-sizing:border-box}
#bacetak .ttd{display:flex;justify-content:space-between;text-align:center;margin-top:2mm}#bacetak .ttd>div{width:31%}
#bacetak .ruang{height:22mm}#bacetak .nm{font-weight:700;text-decoration:underline}#bacetak .jb{font-size:10pt}`;
// d: { perihal, jumlah, untuk, tempatTanggal, ttd: [[label, nama, jabatan] ×3] }
export async function unduhBaPdf(list, namaFile) {
  await Promise.all([muat('lib/html2canvas.min.js'), muat('lib/jspdf.umd.min.js')]);
  const { jsPDF } = window.jspdf;
  const st = document.createElement('style'); st.textContent = BA_CSS; const box = document.createElement('div'); box.id = 'bacetak';
  box.innerHTML = list.map(d => `<section class="ba"><div class="kop"><img src="img/logo.svg" alt=""></div><div class="jd">BERITA ACARA</div>
    <p class="b">${esc(d.perihal)}</p>
    <table><tr><td>Uang sejumlah</td><td class="b">: Rp. ${angka(d.jumlah)},-</td></tr><tr><td>Untuk pembayaran</td><td class="b">: ${esc(d.untuk)}</td></tr></table>
    <p class="b" style="margin-bottom:2mm">${esc(d.tempatTanggal)}</p>
    <div class="ttd">${d.ttd.map(([l, n, j]) => `<div><div>${esc(l) || '&nbsp;'}</div><div class="ruang"></div><div class="nm">${esc(n || '........................')}</div><div class="jb">${esc(j)}</div></div>`).join('')}</div></section>`).join('');
  document.head.appendChild(st); document.body.appendChild(box);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all([...box.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const hal = [...box.querySelectorAll('.ba')];
    for (let i = 0; i < hal.length; i++) {
      const kanvas = await window.html2canvas(hal[i], { scale: 3, backgroundColor: '#ffffff', logging: false });
      if (i > 0) pdf.addPage('a4', 'portrait');
      const w = 200, h = kanvas.height * w / kanvas.width; pdf.addImage(kanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 5, 8, w, Math.min(h, 280));
    }
    pdf.save(namaFile.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf');
  } finally { box.remove(); st.remove(); }
}
