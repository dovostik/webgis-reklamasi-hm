// Menu "Aturan": semua angka aturan kerja yang bisa diubah tanpa ubah kode.
// Disimpan di tabel setting (k = 'aturan', v = jsonb). Nilai yang tidak diisi ikut standar awal (G.RULE_DEF).
import { S, upd, derive, $, $$, toast, confirmSheet } from './core.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, fmt, tgl } = G;

const KEL = [['pionir', 'Fast growing (FG)'], ['lokal', 'Lokal'], ['mpts', 'MPTS']];
const TAHAP = [['sapih', 'Penyapihan'], ['besar', 'Pembesaran'], ['bst', 'BST (sebelum siap kirim)']];
// [kunci, label, satuan, keterangan]
const GRUP = [
  ['Nursery', [
    ['aklim', 'Aklimatisasi bibit beli', 'hari', 'Bibit beli belum masuk stok siap kirim selama masa ini.'],
    ['cap', 'Kapasitas standar bedengan', 'bibit', 'Dipakai bila bedengan tidak punya kapasitas sendiri.'],
  ]],
  ['Standar penanaman per Ha', [
    ['lubang', 'Lubang tanam', 'lubang/Ha', 'Juga jumlah ajir dan dasar kebutuhan pupuk.'],
    ['pio', 'Bibit fast growing', 'bibit/Ha', ''],
    ['sis', 'Bibit sisipan (lokal/MPTS)', 'bibit/Ha', ''],
    ['koheKg', 'Pupuk kandang (kohe)', 'kg/pohon', ''],
    ['kohe', 'Isi 1 sak kohe', 'kg/sak', ''],
    ['npkG', 'NPK pupuk dasar', 'g/pohon', ''],
    ['lcc', 'LCC', 'kg/Ha', ''],
  ]],
  ['Perawatan', [
    ['npkRawatG', 'NPK perawatan', 'g/pohon', ''],
    ['roundup', 'Round Up (penyemprotan)', 'L/Ha', ''],
    ['rotasiPertama', 'Rotasi pertama setelah tanam', 'bulan', ''],
    ['rotasiBulan', 'Jarak antar rotasi', 'bulan', ''],
    ['rotasiWarn', 'Peringatan rotasi mendekat', 'hari', 'Blok ditandai “Rotasi ≤ N hari”.'],
    ['umurSiang', 'Umur tanaman mulai penyiangan', 'hari', 'Sebelum umur ini kegiatannya pendangiran.'],
  ]],
  ['Inspeksi & penilaian', [
    ['ambang', 'Ambang keberhasilan (persen hidup)', '%', 'BA keberhasilan bisa terbit bila hasil ≥ angka ini.'],
    ['jedaCek1', 'Jeda inspeksi penanaman setelah BA PP disetujui', 'hari', ''],
    ['jedaRetensi', 'Jeda inspeksi retensi', 'hari', 'Setelah BA Penilaian Penyelesaian Pekerjaan, atau setelah sulam selesai.'],
    ['umurSulam', 'Umur minimal sulaman sebelum dinilai', 'hari', ''],
  ]],
];

const cur = () => (S.setting || []).find(x => x.k === 'aturan');
const canEdit = () => isRole('admin', 'spv', 'suptend');
const minggu = d => { const w = d / 7; return Math.round(w * 100) / 100; };

export function renderAturan(shell) {
  const R = G.RULE, D = G.RULE_DEF, ed = canEdit(), row = cur(), riw = row?.v?.riwayat || [];
  const beda = (a, b) => Number(a) !== Number(b);
  const dis = ed ? '' : 'disabled';
  const durasi = `<div class="card stack"><h2>Durasi tahap nursery</h2><p class="note" style="margin:0">Dalam <b>minggu</b> (boleh desimal, mis. 1,5). Berlaku untuk semua jenis di kelompoknya, kecuali jenis yang diberi durasi khusus di Master data → Jenis bibit.</p>
    <div class="tbl"><table><thead><tr><th>Kelompok</th>${TAHAP.map(t => `<th class="r">${t[1]}</th>`).join('')}</tr></thead><tbody>${KEL.map(([g, gl]) => `<tr><td><b>${gl}</b></td>${TAHAP.map(([t]) => `<td class="r"><input data-d="${g}.${t}" type="number" min="0" step="any" inputmode="decimal" value="${minggu(R.durasi[g][t])}" style="width:80px;text-align:right${beda(R.durasi[g][t], D.durasi[g][t]) ? ';border-color:var(--warn,#C98A1B)' : ''}" ${dis}><div class="small muted" data-h="${g}.${t}">${R.durasi[g][t]} hari</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${khusus()}</div>`;
  const grup = GRUP.map(([judul, items]) => `<div class="card stack"><h2>${judul}</h2>${items.map(([k, l, sat, ket]) => `<label class="f" for="r_${k}">${l} <span class="muted small">(${sat}${beda(R[k], D[k]) ? ` · standar ${fmt(D[k], 2)}` : ''})</span><input id="r_${k}" data-k="${k}" type="number" min="0" step="any" inputmode="decimal" value="${R[k]}" ${dis}${beda(R[k], D[k]) ? ' style="border-color:var(--warn,#C98A1B)"' : ''}>${ket ? `<span class="small muted">${esc(ket)}</span>` : ''}</label>`).join('')}</div>`).join('');
  const tetap = `<div class="card stack"><h2>Yang tidak diatur di sini</h2><p class="small" style="margin:0">Tarif pekerjaan diubah di <a href="#vendor">Vendor & harga → Master harga</a>. Termin pembayaran ExDAS (75% / 25%) tetap.</p></div>`;
  const log = riw.length ? `<div class="card stack"><h2>Riwayat perubahan</h2><div class="list">${riw.slice().reverse().slice(0, 15).map(r => `<div class="item"><div class="grow"><b>${esc(r.nama || '')} · ${tgl(r.at)}</b><span>${esc((r.ubah || []).join('; ') || '–')}</span></div></div>`).join('')}</div></div>` : '';
  const aksi = ed ? `<p class="err" id="aE" hidden></p><div class="grid2"><button class="btn ghost" id="aReset" type="button">Kembali ke standar</button><button class="btn" id="aSave" type="button">Simpan aturan</button></div>` : '<div class="alert">Hanya Admin, SPV Reklamasi, dan Reclamation Suptend yang bisa mengubah aturan.</div>';
  shell('Aturan', null, `<div class="alert">Perubahan aturan langsung berlaku untuk semua pengguna setelah disimpan, termasuk perhitungan tahap bibit yang sudah ada di bedengan. Kotak berwarna = berbeda dari standar.</div>${durasi}${grup}${tetap}${aksi}${log}`);
  $$('[data-d]').forEach(i => i.addEventListener('input', () => { const h = document.querySelector(`[data-h="${i.dataset.d}"]`); if (h) h.textContent = `${Math.round((+i.value || 0) * 7)} hari`; }));
  if (!ed) return;
  $('#aSave').addEventListener('click', () => simpan(baca(), shell));
  $('#aReset').addEventListener('click', async () => { if (await confirmSheet('Kembalikan semua aturan ke angka standar awal?', 'Kembalikan')) simpan(JSON.parse(JSON.stringify(G.RULE_DEF)), shell, true); });
}

function khusus() {
  const L = (S.jenis || []).filter(j => j.durasi_sapih != null || j.durasi_besar != null || j.durasi_bst != null);
  if (!L.length) return '<p class="small muted" style="margin:0">Tidak ada jenis dengan durasi khusus.</p>';
  return `<p class="small" style="margin:0"><b>Jenis dengan durasi khusus</b> (tidak ikut tabel di atas): ${L.map(j => { const d = G.durasiJenis(j); return `${esc(j.nama)} (${G.mg(d.sapih)} / ${G.mg(d.besar)} / ${G.mg(d.bst)})`; }).join(', ')}.</p>`;
}

function baca() {
  const v = { durasi: {} };
  KEL.forEach(([g]) => { v.durasi[g] = {}; TAHAP.forEach(([t]) => { const x = document.querySelector(`[data-d="${g}.${t}"]`).value; v.durasi[g][t] = Math.round((+x || 0) * 7); }); });
  $$('[data-k]').forEach(i => { v[i.dataset.k] = i.value === '' ? G.RULE_DEF[i.dataset.k] : +i.value; });
  return v;
}

function cek(v) {
  for (const [g, gl] of KEL) if (!(v.durasi[g].sapih > 0)) return `Durasi penyapihan ${gl} harus lebih dari 0.`;
  if (!(v.ambang > 0 && v.ambang <= 100)) return 'Ambang keberhasilan harus 1–100%.';
  for (const k of ['lubang', 'pio', 'kohe', 'cap', 'rotasiBulan']) if (!(v[k] > 0)) return `${GRUP.flatMap(x => x[1]).find(x => x[0] === k)[1]} harus lebih dari 0.`;
  return '';
}

function diff(a, b) {
  const out = [], lbl = Object.fromEntries(GRUP.flatMap(x => x[1]).map(x => [x[0], [x[1], x[2]]]));
  KEL.forEach(([g, gl]) => TAHAP.forEach(([t, tl]) => { if (a.durasi[g][t] !== b.durasi[g][t]) out.push(`${tl} ${gl}: ${G.mg(a.durasi[g][t])} → ${G.mg(b.durasi[g][t])}`); }));
  Object.keys(lbl).forEach(k => { if (Number(a[k]) !== Number(b[k])) out.push(`${lbl[k][0]}: ${fmt(a[k], 2)} → ${fmt(b[k], 2)} ${lbl[k][1]}`); });
  return out;
}

async function simpan(v, shell, reset) {
  const er = $('#aE'), msg = cek(v);
  if (msg) { er.textContent = msg; er.hidden = false; return; }
  const ubah = diff(G.RULE, v);
  if (!ubah.length) return toast('Tidak ada perubahan.');
  if (!(await confirmSheet(`Simpan ${ubah.length} perubahan aturan?<br><span class="small">${ubah.map(esc).join('<br>')}</span>`, 'Simpan'))) return;
  const riwayat = [...(cur()?.v?.riwayat || []), { at: new Date().toISOString(), oleh: S.me.id, nama: S.me.nama || '', ubah: reset ? ['Kembali ke standar', ...ubah] : ubah }].slice(-50);
  try {
    await upd('setting', { k: 'aturan' }, { v: { ...v, riwayat }, updated_by: S.me.id }, { offline: false });
    derive(); toast('Aturan tersimpan dan langsung berlaku.'); renderAturan(shell);
  } catch (x) { er.textContent = x.net ? 'Menyimpan aturan butuh sinyal.' : x.message; er.hidden = false; }
}
