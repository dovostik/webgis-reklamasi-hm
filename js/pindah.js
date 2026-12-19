// Masa pindah alamat: aplikasi lama (GitHub Pages) menampilkan pemberitahuan pindah ke Cloudflare Pages.
// Tombol "Pindah" baru aktif kalau tidak ada catatan yang belum terkirim di HP ini (data di alamat lama tidak ikut pindah).
import { flush, pending, outboxGagal, isOnline } from './core.js';
import { adaTamu } from './tamu.js';

export const BARU = 'https://reklamasi-hm.pages.dev/';
const APK = 'https://github.com/dovostik/webgis-reklamasi-hm-android/releases/latest';
export const alamatLama = () => location.hostname === 'dovostik.github.io';

try { if (document.referrer.startsWith('android-app://')) sessionStorage.setItem('hm-twa', '1'); } catch (e) {}
const diApk = () => { try { return sessionStorage.getItem('hm-twa') === '1'; } catch (e) { return false; } };

let el = null, kecil = false, kirim = false;
function sisa() {
  if (adaTamu()) return { n: 1, pesan: 'Anda sedang ikut inspeksi sebagai anggota tim. Selesaikan dan serahkan data ke GL dulu, baru pindah.' };
  const n = pending(), g = outboxGagal().length;
  if (n) return { n, pesan: `Masih ada <b>${n}</b> catatan belum terkirim. ${isOnline() ? 'Tekan "Kirim sekarang".' : 'Cari sinyal dulu, lalu tekan "Kirim sekarang".'}` };
  if (g) return { n: g, pesan: `Ada <b>${g}</b> catatan ditolak server. Buka menu Akun → kirim ulang / periksa dulu sebelum pindah.` };
  return { n: 0 };
}
function paint() {
  if (!el) return;
  const s = sisa();
  if (kecil) { el.innerHTML = `<button class="pdh-mini" data-buka>⚠ Aplikasi pindah alamat — ketuk</button>`; return; }
  el.innerHTML = `<div class="pdh-box">
    <b>Aplikasi pindah alamat</b>
    <div>Mulai sekarang buka <b>reklamasi-hm.pages.dev</b>. Di alamat baru Anda perlu <b>login ulang</b>, dan peta offline diunduh ulang.</div>
    ${s.n ? `<div class="pdh-warn">${s.pesan}</div>` : `<div class="pdh-ok">✓ Semua catatan di HP ini sudah terkirim. Aman untuk pindah.</div>`}
    ${diApk() ? `<div>Pengguna aplikasi Android: setelah semua terkirim, <a href="${APK}" target="_blank" rel="noopener">unduh APK terbaru</a> lalu pasang (cukup update, tidak perlu hapus aplikasi).</div>` : ''}
    <div class="pdh-btn">
      ${s.n && !adaTamu() && pending() ? `<button data-kirim ${kirim ? 'disabled' : ''}>${kirim ? 'Mengirim…' : 'Kirim sekarang'}</button>` : ''}
      <button data-pindah ${s.n ? 'disabled' : ''}>Pindah sekarang</button>
      <button data-nanti class="pdh-ghost">Nanti</button>
    </div></div>`;
}
export function pasangPindah() {
  if (!alamatLama() || el) return;
  const st = document.createElement('style');
  st.textContent = `#pdh{position:fixed;left:8px;right:8px;bottom:calc(64px + env(safe-area-inset-bottom));z-index:3000;font:14px/1.4 system-ui,sans-serif}
#pdh .pdh-box{background:#FFF8E1;color:#3E2723;border:2px solid #F9A825;border-radius:12px;padding:12px;box-shadow:0 6px 20px rgba(0,0,0,.25);display:grid;gap:6px;max-width:560px;margin:0 auto}
#pdh .pdh-warn{background:#FFE0B2;border-radius:8px;padding:6px 8px}#pdh .pdh-ok{background:#C8E6C9;border-radius:8px;padding:6px 8px;color:#1B5E20}
#pdh .pdh-btn{display:flex;gap:6px;flex-wrap:wrap}#pdh button{flex:1;min-height:40px;border:0;border-radius:8px;background:#1D6B47;color:#fff;font-weight:600}
#pdh button:disabled{background:#9E9E9E}#pdh .pdh-ghost{background:transparent;color:#5D4037;border:1px solid #BCAAA4;flex:0 0 auto;padding:0 14px}
#pdh .pdh-mini{display:block;margin:0 auto;background:#F9A825;color:#3E2723;border:0;border-radius:20px;padding:8px 14px;font-weight:600;box-shadow:0 3px 10px rgba(0,0,0,.25)}`;
  document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'pdh'; document.body.appendChild(el);
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-nanti')) { kecil = true; return paint(); }
    if (b.hasAttribute('data-buka')) { kecil = false; return paint(); }
    if (b.hasAttribute('data-kirim')) { kirim = true; paint(); try { await flush(); } catch (x) {} kirim = false; return paint(); }
    if (b.hasAttribute('data-pindah')) { if (sisa().n) return paint(); location.href = BARU; }
  });
  paint(); setInterval(paint, 3000);
}
