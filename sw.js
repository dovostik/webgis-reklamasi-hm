// Service worker: simpan kerangka aplikasi agar bisa dibuka tanpa sinyal.
const V = 'hm-v120';
const CORE = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/core.js', 'js/sb.js', 'js/logic.js', 'js/field.js', 'js/tamu.js', 'js/timqr.js', 'js/nursery.js', 'js/ba.js', 'js/offline.js', 'js/master.js', 'js/ortho-up.js', 'js/beli.js', 'js/denah.js', 'js/exif.js', 'js/opname.js', 'js/dash.js', 'js/cetakpeta.js', 'js/laporan.js', 'js/hijau.js', 'js/paksa.js', 'js/kirimselesai.js', 'js/bayar.js', 'js/vendor.js', 'js/upah.js', 'js/slipcetak.js',
  'lib/leaflet/leaflet.js', 'lib/leaflet/leaflet.css', 'lib/jsQR.js', 'lib/html2canvas.min.js', 'lib/jspdf.umd.min.js', 'js/taglabel.js', 'lib/qrcode.min.js',
  'img/logo.svg', 'img/mark.svg', 'img/icon-192.png', 'img/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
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
    // network-first untuk file aplikasi agar pembaruan cepat sampai, fallback cache
    // sinyal lemah: tunggu jaringan maksimal 4 detik, lalu pakai salinan di HP
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; });
    const local = () => caches.match(e.request).then(r => r || caches.match('index.html'));
    e.respondWith(new Promise(res => {
      let done = false; const t = setTimeout(() => local().then(r => { if (r && !done) { done = true; res(r); } }), 4000);
      net.then(r => { if (!done) { done = true; clearTimeout(t); res(r); } }).catch(() => local().then(r => { if (!done) { done = true; clearTimeout(t); res(r || new Response('Offline', { status: 503 })); } }));
    }));
  }
});
