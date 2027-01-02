// Klien Supabase minimal (Auth, PostgREST, Storage) tanpa library luar.
// Juga menyediakan mode demo (mock) di memori untuk pengujian.
import { CONFIG } from '../config.js';

const SKEY = 'hm-sb-session';
let session = null;
try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }
const saveSession = s => { session = s; try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) {} };

export class NetError extends Error { constructor(m) { super(m); this.net = true; } }
export class ApiError extends Error { constructor(m, status, body) { super(m); this.status = status; this.body = body; } }

function base() { return CONFIG.SUPABASE_URL.replace(/\/$/, ''); }
function hdr(extra = {}) {
  const h = { apikey: CONFIG.SUPABASE_ANON_KEY, ...extra };
  // kunci publishable (sb_publishable_...) hanya boleh di header apikey; Authorization hanya untuk JWT
  const k = CONFIG.SUPABASE_ANON_KEY;
  if (session?.access_token) h.Authorization = 'Bearer ' + session.access_token;
  else if (/^eyJ/.test(k)) h.Authorization = 'Bearer ' + k;
  return h;
}
async function req(path, opts = {}, retry = true) {
  let r;
  // token hampir habis: perbarui dulu (satu kali untuk semua permintaan yang berjalan bersamaan)
  if (retry && session?.refresh_token && session.expires_at && session.expires_at * 1000 < Date.now() + 60000 && !path.startsWith('/auth/')) { await refresh(); if (opts.headers?.Authorization && session?.access_token) opts.headers = { ...opts.headers, Authorization: 'Bearer ' + session.access_token }; }
  // sinyal lemah: batasi waktu tunggu agar aplikasi beralih ke data di HP (unggah file diberi waktu lebih lama)
  const ctl = new AbortController(); const tmo = setTimeout(() => ctl.abort(), opts.body instanceof Blob ? 90000 : 15000);
  try { r = await fetch(base() + path, { ...opts, signal: ctl.signal }); }
  catch (e) { throw new NetError('Tidak ada koneksi'); }
  finally { clearTimeout(tmo); }
  if (r.status === 401 && retry && session?.refresh_token) {
    const ok = await refresh();
    if (ok) { opts.headers = { ...opts.headers, Authorization: 'Bearer ' + session.access_token }; return req(path, opts, false); }
  }
  const txt = await r.text();
  let body = null; try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
  if (!r.ok) throw new ApiError((body && (body.message || body.msg || body.error_description || body.error)) || ('HTTP ' + r.status), r.status, body);
  return body;
}
// satu proses perbarui token sekaligus: puluhan permintaan paralel yang kena 401 tidak boleh masing-masing memakai
// refresh token yang sama (ditolak / kena batas 429 lalu sesi terhapus = "keluar sendiri")
let refreshing = null;
function refresh() { if (!refreshing) refreshing = doRefresh().finally(() => { setTimeout(() => { refreshing = null; }, 0); }); return refreshing; }
async function doRefresh() {
  try {
    const s = await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) }, false);
    saveSession(s); return true;
  } catch (e) {
    // hanya hapus sesi bila refresh token memang ditolak; batas permintaan (429) / gangguan server: coba lagi nanti
    if (!e.net && [400, 401, 403].includes(e.status) && !/already used|rate/i.test(String(e.body?.error_description || e.body?.msg || e.message))) { saveSession(null); window.dispatchEvent(new Event('hm:sesi-habis')); }
    return false;
  }
}
const PAGE = 1000;
const enc = v => encodeURIComponent(v);
function qs(q = {}) {
  const p = [];
  for (const [k, v] of Object.entries(q)) {
    if (k === 'select' || k === 'order' || k === 'limit' || k === 'offset') p.push(k + '=' + enc(v));
    else if (Array.isArray(v)) p.push(k + '=in.(' + v.map(x => '"' + String(x).replace(/"/g, '\\"') + '"').join(',') + ')');
    else if (v === null) p.push(k + '=is.null');
    else p.push(k + '=eq.' + enc(v));
  }
  return p.length ? '?' + p.join('&') : '';
}

const real = {
  mode: 'live',
  async debug() {
    const t = session?.access_token; let claim = {};
    try { claim = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) {}
    const out = [`token ${t ? 'ada' : 'TIDAK ADA'}`, `role jwt ${claim.role || '-'}`, `alg ${(() => { try { return JSON.parse(atob(t.split('.')[0])).alg; } catch (e) { return '-'; } })()}`];
    try { const r = await fetch(base() + '/rest/v1/rpc/my_role', { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: '{}' }); out.push('my_role ' + r.status + ' ' + (await r.text()).slice(0, 80)); } catch (e) { out.push('my_role gagal ' + e.message); }
    try { const r = await fetch(base() + '/rest/v1/profiles?select=id', { headers: hdr() }); out.push('profiles ' + r.status + ' ' + (await r.text()).slice(0, 60)); } catch (e) { out.push('profiles gagal'); }
    return out.join(' · ');
  },
  user() { return session?.user || null; },
  async login(email, password) {
    const s = await req('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }, false);
    saveSession(s); return s.user;
  },
  // lupa kata sandi: Supabase mengirim link ke email; link kembali ke aplikasi dengan #access_token…&type=recovery
  async recover(email, redirectTo) { await req('/auth/v1/recover?redirect_to=' + enc(redirectTo), { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }, false); },
  async fromLink(h) {
    const p = new URLSearchParams(h.replace(/^#/, ''));
    if (p.get('error') || p.get('error_code')) { const e = new ApiError(p.get('error_description') || p.get('error') || 'Link tidak berlaku', 400, { error_code: p.get('error_code') }); throw e; }
    if (!p.get('access_token')) return null;
    saveSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Number(p.get('expires_at')) || Math.floor(Date.now() / 1000) + Number(p.get('expires_in') || 3600) });
    const u = await req('/auth/v1/user', { headers: hdr() }, false); saveSession({ ...session, user: u }); return { user: u, type: p.get('type') };
  },
  async setPassword(password) { const u = await req('/auth/v1/user', { method: 'PUT', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ password }) }, false); saveSession({ ...session, user: u }); return u; },
  async checkPassword(email, password) { await req('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }, false); },
  async logout() { try { await req('/auth/v1/logout?scope=local', { method: 'POST', headers: hdr() }, false); } catch (e) {} saveSession(null); },
  async ensure() { if (!session) return null; if (session.expires_at && session.expires_at * 1000 < Date.now() + 60000) await refresh(); return session?.user || null; },
  // Supabase membatasi 1000 baris per permintaan. Bila hasil penuh 1000, ambil ulang berhalaman (urut kunci utama)
  // supaya tabel besar (tag, tag_event) termuat utuh. Tanpa ini, tag terbaru tidak terbaca di HP.
  async select(table, q = {}) {
    const first = await req('/rest/v1/' + table + qs({ select: '*', ...q }), { headers: hdr() });
    if (q.limit || !Array.isArray(first) || first.length < PAGE) return first;
    const pk = { jenis: 'kode', bedengan: 'kode', barang: 'nama', setting: 'k' }[table] || 'id';
    const order = q.order ? q.order + ',' + pk + '.asc' : pk + '.asc';
    const all = [];
    for (let off = 0; ; off += PAGE) {
      const rows = await req('/rest/v1/' + table + qs({ select: '*', ...q, order, limit: PAGE, offset: off }), { headers: hdr() });
      all.push(...rows);
      if (rows.length < PAGE) break;
    }
    return all;
  },
  insert(table, rows) { return req('/rest/v1/' + table, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(rows) }); },
  del(table, match) { return req('/rest/v1/' + table + qs(match), { method: 'DELETE', headers: hdr({ Prefer: 'return=representation' }) }); },
  update(table, match, patch) { return req('/rest/v1/' + table + qs(match), { method: 'PATCH', headers: hdr({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(patch) }); },
  rpc(fn, args) { return req('/rest/v1/rpc/' + fn, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify(args || {}) }); },
  async upload(bucket, path, blob) {
    await req('/storage/v1/object/' + bucket + '/' + path, { method: 'POST', headers: hdr({ 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }), body: blob });
    return path;
  },
  async signedUrl(bucket, path, sec = 3600) {
    const r = await req('/storage/v1/object/sign/' + bucket + '/' + path, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: sec }) });
    const u = r.signedURL || r.signedUrl; return u.startsWith('http') ? u : base() + '/storage/v1' + u;
  },
  remove(bucket, paths) { return req('/storage/v1/object/' + bucket, { method: 'DELETE', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) }); },
};

// ---------- mode demo: semua data di memori HP, untuk pengujian ----------
function makeMock() {
  const MK = 'hm-demo-db';
  let db = null;
  try { db = JSON.parse(localStorage.getItem(MK) || 'null'); } catch (e) { db = null; }
  if (!db) db = JSON.parse(JSON.stringify(window.__DEMO_SEED__ || {}));
  db.counter = db.counter || {}; db.files = db.files || {}; if (!db.setting) db.setting = [{ k: 'sim_days', v: 0 }];
  const persist = () => { try { localStorage.setItem(MK, JSON.stringify(db)); } catch (e) {} };
  const now = () => new Date().toISOString();
  const tbl = t => (db[t] = db[t] || []);
  const pk = { blok: 'id', jenis: 'kode', bedengan: 'kode', barang: 'nama', tag: 'id', counter: 'name', setting: 'k' };
  const TIME = { periode: 'created_at', sesi: 'mulai_at', tag: 'created_at', tag_event: 'at', lot: 'created_at', lot_log: 'at', minta: 'created_at', kirim: 'dikirim_at', tampung_log: 'at', barang_tx: 'at', pinjam: 'at', ba: 'created_at', beli: 'created_at', beli_log: 'at', kembali: 'dikirim_at', kembali_log: 'at', kirim_mat: 'dikirim_at', opname: 'mulai_at', opname_baris: 'at', notif: 'at', delegasi: 'at', sesi_anggota: 'joined_at', bedengan_pinjam: 'at', alat_log: 'at', izin_paksa: 'diminta_at', nursery_ajuan: 'diminta_at' };
  const DEF = { minta: { status: 'terbuka', pio: 0, sis: 0 }, kirim: { status: 'dikirim' }, tag: { status: 'mati', low_acc: false }, periode: { status: 'pelaksanaan', nomor: 1 }, sesi: { track: [], foto: [] }, ba: { data: {} }, beli: { status: 'aklimatisasi' }, kembali: { status: 'dikirim' }, kirim_mat: { status: 'dikirim', sisa: 0 }, lot: { sumber: 'mandiri' }, opname: { status: 'berjalan', pertama: false }, sesi_anggota: { track: [] } };
  let seq = 1;
  const match = (r, q) => Object.entries(q).every(([k, v]) => ['select', 'order', 'limit'].includes(k) || (Array.isArray(v) ? v.includes(r[k]) : v === null ? r[k] == null : String(r[k]) === String(v)));
  const me = () => db.__user || null;
  const stampUpd = (t, o, n) => {
    if (t === 'periode') { if (n.status !== o.status && n.status === 'siap_inspeksi') n.vendor_selesai_at = now(); if (n.status !== o.status && n.status === 'selesai') { n.approved_at = now(); n.approved_by = me()?.id; } if (n.mulai_at && n.mulai_at !== o.mulai_at) n.mulai_at = now(); }
    if (t === 'sesi' && n.selesai_at && !o.selesai_at) n.selesai_at = now();
    if (t === 'kirim' && n.status === 'diterima' && o.status !== 'diterima') { n.diterima_at = now(); n.diterima_oleh = me()?.id; }
    if (t === 'tag' && n.status === 'closed' && o.status !== 'closed') n.closed_at = now();
    if (t === 'pinjam' && n.kembali_at && !o.kembali_at) { n.kembali_at = now(); n.kembali_oleh = me()?.id; }
    if (t === 'ba') { if (n.scan_path && n.scan_path !== o.scan_path) n.scan_at = now(); if (n.confirmed_at && !o.confirmed_at) { n.confirmed_at = now(); n.confirmed_by = me()?.id; } }
  };
  return {
    mode: 'demo',
    user() { return me(); },
    async login(email) {
      const p = tbl('profiles').find(x => x.email === email.trim().toLowerCase());
      if (!p) throw new ApiError('Akun demo tidak ditemukan', 400);
      db.__user = { id: p.id, email: p.email }; persist(); return db.__user;
    },
    async logout() { db.__user = null; persist(); },
    async recover() { db.__recover = (db.__recover || 0) + 1; persist(); }, async fromLink() { return null; }, async setPassword() { return me(); }, async checkPassword(e, p) { if (p === 'salah') throw new ApiError('Invalid login credentials', 400, { error_code: 'invalid_credentials' }); },
    async ensure() { return me(); },
    async select(t, q = {}) { return tbl(t).filter(r => match(r, q)).map(r => ({ ...r })); },
    async insert(t, rows) {
      const out = [];
      for (const r0 of [].concat(rows)) {
        const r = { ...(DEF[t] || {}), ...r0 };
        if (!r[pk[t] || 'id']) r[pk[t] || 'id'] = (t === 'tag_event' || t === 'lot_log' || t === 'tampung_log' || t === 'barang_tx' || t === 'beli_log' || t === 'kembali_log' || t === 'alat_log') ? seq++ + Date.now() : crypto.randomUUID();
        if (TIME[t]) r[TIME[t]] = now();
        if (t === 'ba') r.sidik = Math.random().toString(16).slice(2, 6).toUpperCase() + '-' + Math.random().toString(16).slice(2, 6).toUpperCase();
        if (t === 'pinjam' || t === 'tag_event') r.oleh = r.oleh || me()?.id;
        tbl(t).push(r); out.push({ ...r });
      }
      persist(); return out;
    },
    async del(t, q) { const out = tbl(t).filter(r => match(r, q)); db[t] = tbl(t).filter(r => !match(r, q)); persist(); return out; },
    async update(t, q, patch) {
      const out = [];
      tbl(t).forEach((r, i) => { if (match(r, q)) { const n = { ...r, ...patch }; stampUpd(t, r, n); db[t][i] = n; out.push({ ...n }); } });
      persist(); return out;
    },
    async rpc(fn, a) {
      if (fn === 'next_number') { db.counter[a.p_name] = (db.counter[a.p_name] || 0) + (a.p_n || 1); persist(); return db.counter[a.p_name]; }
      if (fn === 'set_kapasitas') { let c = 0; tbl('bedengan').forEach(r => { if (a.p_kode.includes(r.kode)) { r.kapasitas = a.p_n; c++; } }); persist(); return c; }
      const reopenMinta = bid => { const m = tbl('minta').filter(x => x.blok_id === bid && x.tipe === 'tanam').sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0]; if (m) m.status = 'terbuka'; };
      if (fn === 'batal_penyelesaian') { const p = tbl('periode').find(r => r.id === a.p_periode); if (!p || p.tipe !== 'cek1' || !['pp_diajukan', 'siap_inspeksi'].includes(p.status)) throw new ApiError('Hanya penanaman yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan');
        const T = tbl('tampung_log'), n = T.filter(r => r.blok_id === p.blok_id && r.tipe === 'tanam').reduce((s, r) => s + r.n, 0); db.tampung_log = T.filter(r => !(r.blok_id === p.blok_id && r.tipe === 'tanam'));
        const h = { at: now(), oleh: db.__user?.id, alasan: a.p_alasan, status: p.status, diajukan_at: p.pp?.diajukan_at, diajukan_oleh: p.pp?.oleh, tertanam: n, ba_id: p.pp?.ba_id, foto: p.pp?.foto, meta: p.pp?.meta };
        const ba = p.pp?.ba_id && tbl('ba').find(r => r.id === p.pp.ba_id); if (ba) ba.batal = h; p.pp = { batal: [...(p.pp?.batal || []), h] }; p.status = 'pelaksanaan'; p.vendor_selesai_at = null; p.kirim_selesai = null; reopenMinta(p.blok_id); persist(); return h; }
      if (fn === 'set_kirim_selesai') { const p = tbl('periode').find(r => r.id === a.p_periode); if (!p || p.tipe !== 'cek1' || p.status !== 'pelaksanaan') throw new ApiError('Hanya penanaman yang sedang berjalan');
        if (a.p_set && tbl('kirim').some(k => k.blok_id === p.blok_id && k.status === 'dikirim')) throw new ApiError('Masih ada bibit dalam pengiriman. Tunggu diterima vendor dulu.');
        if (a.p_set && tbl('kirim_mat').some(k => k.blok_id === p.blok_id && k.status === 'dikirim')) throw new ApiError('Masih ada bahan dalam pengiriman. Tunggu diterima vendor dulu.');
        if (a.p_set) tbl('minta').forEach(m => { if (m.blok_id === p.blok_id && m.status === 'terbuka') m.status = 'selesai'; }); else reopenMinta(p.blok_id);
        p.kirim_selesai = a.p_set ? { at: now(), oleh: db.__user?.id } : null; if (a.p_set && p.pp) delete p.pp.minta_selesai; persist(); return p.kirim_selesai; }
      // tim inspeksi tanpa login (versi demo sederhana)
      const paket = sid => { const s = tbl('sesi').find(r => r.id === sid), p = tbl('periode').find(r => r.id === s.periode_id), b = tbl('blok').find(r => r.id === s.blok_id);
        return { sesi: { ...s, ketua: tbl('profiles').find(r => r.id === s.oleh)?.nama }, periode: p, blok: b, tag: tbl('tag').filter(t => t.blok_id === s.blok_id).map(t => ({ ...t, jenis_akhir: tbl('tag_event').filter(e => e.tag_id === t.id && e.jenis).pop()?.jenis, sulam_at: tbl('tag_event').filter(e => e.tag_id === t.id && e.tipe === 'sulam').pop()?.at })),
          nilai: tbl('tag_event').filter(e => e.sesi_id === sid).map(e => ({ tag_id: e.tag_id, tipe: e.tipe, anggota_id: e.anggota_id })), anggota: tbl('sesi_anggota').filter(a => a.sesi_id === sid), jenis: tbl('jenis').filter(j => j.aktif !== false), server_at: now() }; };
      const cek = () => { const a = tbl('sesi_anggota').find(r => r.id === a0.p_anggota && r.token === a0.p_token); if (!a) throw new ApiError('Akses tim tidak berlaku. Scan ulang QR dari GL.', 400, { message: 'Akses tim tidak berlaku. Scan ulang QR dari GL.' }); return a; }; const a0 = a;
      if (fn === 'tim_gabung') { const s = tbl('sesi').find(r => r.id === a.p_sesi); if (!s || s.selesai_at) throw new ApiError('Sesi sudah ditutup', 400, { message: 'Sesi inspeksi ini sudah ditutup atau tidak ditemukan.' }); if (s.kode !== a.p_kode) throw new ApiError('QR', 400, { message: 'QR sudah tidak berlaku. Minta GL menampilkan QR terbaru.' });
        const tok = 'tok-' + Math.random().toString(36).slice(2); tbl('sesi_anggota').push({ id: a.p_id, sesi_id: s.id, oleh: null, nama: a.p_nama, kode: a.p_kode, track: [], tamu: true, token: tok, joined_at: now() }); persist(); return { anggota_id: a.p_id, token: tok, paket: paket(s.id) }; }
      if (fn === 'tim_paket') { const ag = cek(); return { ...paket(ag.sesi_id), saya: { id: ag.id, nama: ag.nama, selesai_at: ag.selesai_at } }; }
      if (fn === 'hapus_catatan_sesi') { const e = tbl('tag_event').find(x => String(x.id) === String(a.p_event)); if (!e) return { ok: true }; db.tag_event = tbl('tag_event').filter(x => x !== e); if (!db.tag_event.some(x => x.tag_id === e.tag_id)) db.tag = tbl('tag').filter(t => t.id !== e.tag_id); persist(); return { ok: true }; }
      if (fn === 'tim_batal_anggota') { const evs = tbl('tag_event').filter(e => e.anggota_id === a.p_anggota), tids = new Set(evs.map(e => e.tag_id)); db.tag_event = tbl('tag_event').filter(e => e.anggota_id !== a.p_anggota); db.tag = tbl('tag').filter(t => !(tids.has(t.id) && !db.tag_event.some(e => e.tag_id === t.id))); db.sesi_anggota = tbl('sesi_anggota').filter(x => x.id !== a.p_anggota); db.__batal = [...(db.__batal || []), a.p_anggota]; persist(); return { ok: true }; }
      if (fn === 'batal_penyelesaian_rawat') { const p = tbl('periode').find(r => r.id === a.p_periode); const no = m => { throw new ApiError(m, 400, { message: m }); };
        if (!p || p.tipe !== 'rotasi' || p.status !== 'siap_inspeksi') no('Hanya perawatan yang sudah dinyatakan selesai dan belum diinspeksi yang bisa dibatalkan');
        if (!String(a.p_alasan || '').trim()) no('Alasan pembatalan wajib diisi');
        const h = { at: now(), oleh: me()?.id, alasan: a.p_alasan, foto: p.pp?.foto, meta: p.pp?.meta, label: p.pp?.label, diajukan_at: p.pp?.diajukan_at };
        Object.assign(p, { status: 'pelaksanaan', vendor_selesai_at: null, pp: { batal: [...(p.pp?.batal || []), h], foto: p.pp?.foto, meta: p.pp?.meta, label: p.pp?.label, ...(p.pp?.tanpa_tag ? { tanpa_tag: p.pp.tanpa_tag } : {}) } }); persist(); return h; }
      if (fn === 'batal_buka_blok') { const p = tbl('periode').find(r => r.id === a.p_periode); const no = m => { throw new ApiError(m, 400, { message: m }); };
        if (!p) no('Periode tidak ditemukan.'); if (!String(a.p_alasan || '').trim()) no('Isi alasan pembatalan.');
        if ((tbl('kirim_mat') || []).some(k => k.periode_id === p.id)) no('Material sudah dikirim ke blok ini. Kembalikan / hapus pengiriman material dulu.');
        if ((tbl('tag_event') || []).some(k => k.periode_id === p.id) || (tbl('tag') || []).some(k => k.periode_id === p.id)) no('Sudah ada tag atau inspeksi di periode ini.');
        if (p.tipe === 'cek1') { const ms = tbl('minta').filter(m => m.blok_id === p.blok_id && m.tipe === 'tanam'); if ((tbl('kirim') || []).some(k => ms.some(m => m.id === k.minta_id))) no('Bibit sudah dikirim nursery ke blok ini. Tarik / kembalikan bibitnya dulu.'); db.minta = tbl('minta').filter(m => !ms.includes(m)); }
        Object.values(p.hasil?.paket?.tambah || {}).forEach(id => { const r = (tbl('pekerjaan_khusus') || []).find(x => x.id === id); if (r) r.batal = true; });
        db.periode = tbl('periode').filter(r => r !== p); persist(); return { ok: true }; }
      if (fn === 'nursery_ajuan_setujui') { const aj = tbl('nursery_ajuan').find(r => r.id === a.p_id); if (!aj || aj.status !== 'menunggu') { const m = 'Pengajuan ini sudah ' + (aj?.status || 'tidak ada') + '.'; throw new ApiError(m, 400, { message: m }); }
        for (const o of aj.ops) if (o.o === 'upd' && o.cek) { const r = tbl(o.t).find(x => x.id === o.id); if (!r || r.jumlah !== o.cek.jumlah) { const m = `Jumlah bibit di bedengan sudah berubah sejak diajukan (${o.cek.jumlah} → ${r?.jumlah}). Tolak, lalu minta nursery mengajukan ulang.`; throw new ApiError(m, 400, { message: m }); } }
        for (const o of aj.ops) { if (o.o === 'ins') await this.insert(o.t, o.row); else if (o.o === 'stok') { const r = tbl('barang').find(x => x.nama === o.nama); if (r) r.stok = Number(r.stok) + o.delta; } else await this.update(o.t, { id: o.id }, o.patch); }
        Object.assign(aj, { status: 'disetujui', diputus_oleh: me()?.id, diputus_at: now() }); persist(); return { ok: true, ops: aj.ops.length }; }
      if (fn === 'tim_kirim2') { if ((db.__batal || []).includes(a.p_anggota)) throw new ApiError('batal', 400, { message: 'Keanggotaan Anda di sesi ini sudah dibatalkan GL.' }); if (!tbl('sesi_anggota').some(r => r.id === a.p_anggota)) { const s = tbl('sesi').find(r => r.id === a.p_sesi); if (!s || s.kode !== a.p_kode) throw new ApiError('Kode QR sesi tidak cocok.', 400, { message: 'Kode QR sesi tidak cocok.' }); tbl('sesi_anggota').push({ id: a.p_anggota, sesi_id: s.id, oleh: null, nama: a.p_nama, kode: a.p_kode, track: [], tamu: true, zona: a.p_zona, token: a.p_token, joined_at: now() }); persist(); } fn = 'tim_kirim'; }
      if (fn === 'tim_kirim') { const ag = cek(), s = tbl('sesi').find(r => r.id === ag.sesi_id); db.__cid = db.__cid || {};
        const out = (a.p_items || []).map(it => { if (db.__cid[it.cid]) return { cid: it.cid, ...db.__cid[it.cid] }; let r = { ok: true };
          if (it.kind === 'track') ag.track = it.track; else if (it.kind === 'selesai') { ag.track = it.track || ag.track; ag.selesai_at = ag.selesai_at || now(); }
          else if (it.kind === 'baru') { if (tbl('tag').some(t => t.id === it.tag)) r = { ok: false, pesan: 'Tag ' + it.tag + ' sudah terpakai' }; else { tbl('tag').push({ id: it.tag, blok_id: s.blok_id, periode_id: s.periode_id, sumber: 'gl', lon: it.lon, lat: it.lat, acc: it.acc, low_acc: !!it.low, jalur: it.jalur, kondisi: it.kondisi, status: 'mati', created_by: s.oleh, pencatat: ag.nama, created_at: now() }); tbl('tag_event').push({ id: Date.now() + Math.random(), tag_id: it.tag, periode_id: s.periode_id, sesi_id: s.id, tipe: 'mati', jenis: it.jenis, lon: it.lon, lat: it.lat, acc: it.acc, oleh: s.oleh, pencatat: ag.nama, anggota_id: ag.id, at: now() }); } }
          else { const t = tbl('tag').find(x => x.id === it.tag); if (!t || t.blok_id !== s.blok_id) r = { ok: false, pesan: 'Tag bukan milik blok ini' }; else if (tbl('tag_event').some(e => e.sesi_id === s.id && e.tag_id === t.id)) r = { ok: false, pesan: 'Tag sudah dinilai di sesi ini' }; else { tbl('tag_event').push({ id: Date.now() + Math.random(), tag_id: t.id, periode_id: s.periode_id, sesi_id: s.id, tipe: it.kind, oleh: s.oleh, pencatat: ag.nama, anggota_id: ag.id, at: now() }); t.status = it.kind === 'hidup' ? 'closed' : 'mati'; } }
          if (it.kind !== 'track') db.__cid[it.cid] = r; return { cid: it.cid, ...r }; });
        persist(); return out; }
      throw new ApiError('rpc ' + fn + ' tidak ada di demo');
    },
    async upload(b, path, blob) {
      const url = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      db.files[b + '/' + path] = url; persist(); return path;
    },
    async signedUrl(b, path) { return db.files[b + '/' + path] || ''; },
    async remove(b, paths) { paths.forEach(p => delete db.files[b + '/' + p]); persist(); return []; },
    reset() { try { localStorage.removeItem(MK); } catch (e) {} },
  };
}

export const SB = (CONFIG.SUPABASE_URL && !/demo/.test(location.search) && !window.__DEMO_SEED__) ? real : makeMock();
