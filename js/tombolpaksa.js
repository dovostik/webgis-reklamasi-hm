// Tombol paksa (khusus admin): melewati kunci waktu / progress yang macet. Semua dicatat di periode.paksa.
// Persetujuan & BA tidak bisa dipaksa: tetap ditandatangani pejabatnya.
import { S, L, loadAll, $$, toast, sheet, nm } from './core.js';
import { SB } from './sb.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, fmt, tgl, jam } = G;
const LBL = { jeda: 'Buka kunci waktu tunggu', tag: 'Anggap semua tag sudah disulam', bibit: 'Abaikan bibit belum ditag', selesai: 'Paksa pekerjaan selesai' };

// tag mati yang menahan tahap sekarang (aturan sama dengan fungsi paksa_periode di server)
function tagMacet(p) {
  const v2 = !!p.hasil?.v2, v3 = !!p.hasil?.v3;
  if (!['pelaksanaan', 'sulam_gl'].includes(p.status)) return [];
  if ((p.status === 'sulam_gl' && (v2 || v3)) || (p.tipe === 'retensi' && v2)) return L.openBlok(p.blok_id);
  return p.status === 'sulam_gl' ? L.openGL(p) : L.openVendor(p);
}
function aksiUntuk(p, bibitKunci) {
  if (['selesai', 'inspeksi'].includes(p.status)) return [];
  const out = [], lk = L.lockInfo(p), ret = L.retensiInfo(p), n = tagMacet(p).length;
  if (lk?.until || (p.status === 'pelaksanaan' && ret && !ret.v2 && ret.left > 0)) out.push(['jeda', lk?.until ? `Inspeksi baru bisa ${tgl(lk.until)}.` : `Retensi baru mulai ${tgl(ret.until)}.`]);
  if (n) out.push(['tag', `${fmt(n)} tag masih mati / belum disulam.`]);
  if (bibitKunci) out.push(['bibit', 'Masih ada bibit sulam yang belum ditag atau dalam pengiriman.']);
  if (p.status === 'pelaksanaan' && !(p.tipe === 'retensi' && p.hasil?.v2)) out.push(['selesai', 'Melewati kunci tombol selesai, tanpa foto kegiatan.']);
  return out;
}
export function paksaCard(p, bibitKunci) {
  if (!isRole('admin') || !p) return '';
  const list = aksiUntuk(p, bibitKunci), log = p.paksa || [];
  if (!list.length && !log.length) return '';
  return `<div class="card stack" style="border-left:4px solid var(--warn)"><h2>Tombol paksa <small class="muted">admin</small></h2>
    <p class="small" style="margin:0">Hanya untuk kasus yang di lapangan memang sudah beres tetapi macet di aplikasi. Persetujuan dan BA tetap lewat pejabatnya.</p>
    ${list.map(([a, ket]) => `<div><button class="btn ghost block" data-paksa="${a}">${LBL[a]}</button><p class="note" style="margin:4px 0 0">${ket}</p></div>`).join('')}
    ${log.length ? `<div class="sec"><h3>Riwayat paksa</h3><ul class="small" style="margin:0;padding-left:18px">${log.map(h => `<li>${tgl(h.at)} ${jam(h.at)} · ${LBL[h.aksi] || esc(h.aksi)}${h.tag ? ` (${fmt(h.tag)} tag)` : ''} · ${esc(nm(h.oleh))} · ${esc(h.alasan)}</li>`).join('')}</ul></div>` : ''}</div>`;
}
export function bindTombolPaksa(b, p, rerender) {
  $$('[data-paksa]').forEach(bt => bt.addEventListener('click', () => {
    const aksi = bt.dataset.paksa;
    // penanaman: semua bibit yang diterima di lapangan dicatat tertanam (jumlahnya ditampilkan dulu)
    const tanam = aksi === 'selesai' && p.tipe === 'cek1' ? Object.fromEntries(Object.entries(L.stokTampung(b.id)).filter(([, v]) => v > 0)) : null;
    const info = aksi === 'tag' ? 'Tag ditandai sudah disulam tanpa jenis bibit. Stok penampungan tidak berkurang.'
      : aksi === 'selesai' && tanam ? (Object.keys(tanam).length ? 'Dicatat tertanam: ' + Object.entries(tanam).map(([k, v]) => `${esc(S.jenisMap[k]?.nama || k)} ${fmt(v)}`).join(', ') + '. BA PP lalu menunggu persetujuan Suptend.' : 'Tidak ada sisa bibit di penampungan untuk dicatat.')
      : aksi === 'selesai' ? 'Tag vendor yang belum disulam ikut ditutup, lalu pekerjaan masuk ke tahap GL.' : '';
    sheet(`<form class="stack" id="pks"><h2>${LBL[aksi]}</h2><p class="small" style="margin:0">${esc(G.blokName(b))}. ${info}</p>
      <label class="f" for="pkA">Alasan <small>wajib, tersimpan di riwayat</small><textarea id="pkA" rows="3"></textarea></label><p class="err" id="pkE" hidden></p>
      <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Paksa sekarang</button></div></form>`, (box, close) => {
      box.querySelector('#pks').addEventListener('submit', async e => {
        e.preventDefault(); const er = box.querySelector('#pkE'), al = box.querySelector('#pkA').value.trim(), sb = box.querySelector('button[type=submit]');
        if (!al) { er.textContent = 'Isi alasan.'; er.hidden = false; return; }
        sb.disabled = true;
        try { await SB.rpc('paksa_periode', { p_periode: p.id, p_aksi: aksi, p_alasan: al, p_tanam: tanam }); await loadAll().catch(() => {}); close(); toast('Berhasil dipaksa.'); rerender(); }
        catch (x) { sb.disabled = false; er.textContent = x.net ? 'Butuh sinyal untuk memakai tombol paksa.' : x.message; er.hidden = false; }
      });
    });
  }));
}
