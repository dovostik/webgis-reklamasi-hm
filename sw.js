// Service worker: simpan kerangka aplikasi agar bisa dibuka tanpa sinyal.
const V = 'hm-v176';
const CORE = ['./', 'config.js', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/pindah.js', 'js/core.js', 'js/sb.js', 'js/logic.js', 'js/field.js', 'js/tamu.js', 'js/timqr.js', 'js/sulamtim.js', 'js/shp.js', 'js/nursery.js', 'js/ba.js', 'js/offline.js', 'js/master.js', 'js/ortho-up.js', 'js/beli.js', 'js/denah.js', 'js/exif.js', 'js/opname.js', 'js/dash.js', 'js/tombolpaksa.js', 'js/cetakpeta.js', 'js/laporan.js', 'js/hijau.js', 'js/paksa.js', 'js/ajuan.js', 'js/paket.js', 'js/kirimselesai.js', 'js/bayar.js', 'js/vendor.js', 'js/aturan.js', 'js/upah.js', 'js/slipcetak.js',
  'lib/leaflet/leaflet.js', 'lib/leaflet/leaflet.css', 'lib/jsQR.js', 'lib/html2canvas.min.js', 'lib/jspdf.umd.min.js', 'js/taglabel.js', 'lib/qrcode.min.js',
  'img/logo.svg', 'img/mark.svg', 'img/icon-192.png', 'img/icon-512.png'];
// Cloudflare Pages mengalihkan /index.html → / (308). Jawaban hasil pengalihan tidak boleh dipakai untuk membuka halaman
// (Chrome menolak: ERR_FAILED), jadi jawaban seperti itu disalin ulang menjadi jawaban biasa sebelum disimpan.
const bersih = async r => r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(async u => {
  const r = await fetch(new Request(u, { cache: 'no-cache' })); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(u, await bersih(r));
}))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'hm-tiles').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // data Supabase selalu dari jaringan (aplikasi punya antrean offline sendiri)
  if (/supabase\.co$/.test(u.hostname)) return;
  // ubin peta: cache-first, simpan untuk dipakai di lapangan tanpa sinyal
  if (/arcgisonline|tile\.openstreetmap/.test(u.hostname)) {
    e.respondWith(caches.open('hm-tiles').then(async c => {
      const hit = await c.match(e.request.url, { ignoreVary: true }); if (hit) return hit;
      try { const r = await fetch(e.request.url, { mode: 'cors' }); if (r.ok) c.put(e.request.url, r.clone()); return r; }
      catch (err) { try { return await fetch(e.request); } catch (err2) { return new Response('', { status: 504 }); } }
    }));
    return;
  }
  // ubin ortho drone (situs ini): cache-first, id ortho ada di alamat sehingga ortho baru tidak bentrok
  if (u.origin === location.origin && u.pathname.includes('/ortho/') && !u.pathname.endsWith('meta.json')) {
    e.respondWith(caches.open('hm-tiles').then(async c => { const hit = await c.match(e.request.url); if (hit) return hit; try { const r = await fetch(e.request); if (r.ok) c.put(e.request.url, r.clone()); return r; } catch (err) { return new Response('', { status: 504 }); } }));
    return;
  }
  if (u.origin === location.origin) {
    // file aplikasi: satu versi utuh dari cache (dipasang sekaligus saat install), supaya file lama & baru tidak tercampur
    // saat sinyal lemah. Versi baru dipasang di latar belakang lalu halaman dimuat ulang (lihat index.html).
    e.respondWith(caches.open(V).then(async c => {
      const key = e.request.mode === 'navigate' ? './' : e.request;
      const hit = await c.match(key, { ignoreSearch: e.request.mode === 'navigate' }); if (hit) return bersih(hit);
      try { const r = await bersih(await fetch(e.request, { cache: 'no-cache' })); if (r.ok && e.request.mode !== 'navigate') c.put(e.request, r.clone()); return r; }
      catch (err) { return (await caches.match(e.request)) || (await c.match('./')) || new Response('Offline', { status: 503 }); }
    }));
  }
});
