// Ekspor batas blok ke Shapefile (.shp .shx .dbf .prj .cpg) dalam satu ZIP. Tanpa pustaka luar.
// Koordinat WGS84 (lon/lat, EPSG:4326) sesuai data di aplikasi.
const enc = new TextEncoder();
const PRJ = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';

// ---------- geometri ----------
const area = r => { let a = 0; for (let i = 0, n = r.length - 1; i < n; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };
const closed = r => { const a = r[0], b = r[r.length - 1]; return a[0] === b[0] && a[1] === b[1] ? r : [...r, a]; };
// Shapefile: cincin luar searah jarum jam, lubang berlawanan arah jarum jam
function rings(geom) {
  const polys = !geom ? [] : geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
  const out = [];
  for (const poly of polys) poly.forEach((raw, k) => {
    if (!raw || raw.length < 3) return;
    let r = closed(raw.map(p => [+p[0], +p[1]]));
    if (r.length < 4) return;
    const a = area(r), wantCW = k === 0;
    if ((wantCW && a > 0) || (!wantCW && a < 0)) r = r.slice().reverse();
    out.push(r);
  });
  return out;
}

// ---------- tulis .shp / .shx ----------
function writeShp(feats) {
  const recs = feats.map(f => {
    const rs = rings(f.geom), pts = rs.reduce((n, r) => n + r.length, 0);
    if (!rs.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    rs.forEach(r => r.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    return { rs, pts, box: [x0, y0, x1, y1], len: 44 + 4 * rs.length + 16 * pts };
  });
  const ok = recs.filter(Boolean);
  const total = 100 + ok.reduce((n, r) => n + 8 + r.len, 0);
  const shp = new DataView(new ArrayBuffer(total)), shx = new DataView(new ArrayBuffer(100 + 8 * ok.length));
  const box = ok.reduce((b, r) => [Math.min(b[0], r.box[0]), Math.min(b[1], r.box[1]), Math.max(b[2], r.box[2]), Math.max(b[3], r.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const head = (v, words) => { v.setInt32(0, 9994); v.setInt32(24, words); v.setInt32(28, 1000, true); v.setInt32(32, 5, true); box.forEach((x, i) => v.setFloat64(36 + 8 * i, ok.length ? x : 0, true)); };
  head(shp, total / 2); head(shx, (100 + 8 * ok.length) / 2);
  let off = 100; ok.forEach((r, i) => {
    shx.setInt32(100 + 8 * i, off / 2); shx.setInt32(104 + 8 * i, r.len / 2);
    shp.setInt32(off, i + 1); shp.setInt32(off + 4, r.len / 2); let o = off + 8;
    shp.setInt32(o, 5, true); r.box.forEach((x, k) => shp.setFloat64(o + 4 + 8 * k, x, true));
    shp.setInt32(o + 36, r.rs.length, true); shp.setInt32(o + 40, r.pts, true); o += 44;
    let start = 0; r.rs.forEach(ring => { shp.setInt32(o, start, true); o += 4; start += ring.length; });
    r.rs.forEach(ring => ring.forEach(([x, y]) => { shp.setFloat64(o, x, true); shp.setFloat64(o + 8, y, true); o += 16; }));
    off += 8 + r.len;
  });
  return { shp: new Uint8Array(shp.buffer), shx: new Uint8Array(shx.buffer), kept: feats.map((f, i) => recs[i] ? f : null).filter(Boolean) };
}

// ---------- tulis .dbf ----------
// fields: [{ n: 'NAMA', t: 'C'|'N'|'D', w: 40, d: 0 }]
function writeDbf(fields, rows) {
  const hl = 33 + 32 * fields.length, rl = 1 + fields.reduce((n, f) => n + f.w, 0);
  const u = new Uint8Array(hl + rl * rows.length + 1), v = new DataView(u.buffer), now = new Date();
  u[0] = 3; u[1] = now.getFullYear() - 1900; u[2] = now.getMonth() + 1; u[3] = now.getDate();
  v.setUint32(4, rows.length, true); v.setUint16(8, hl, true); v.setUint16(10, rl, true);
  fields.forEach((f, i) => { const o = 32 + 32 * i; enc.encode(f.n).slice(0, 10).forEach((c, k) => { u[o + k] = c; }); u[o + 11] = f.t.charCodeAt(0); u[o + 16] = f.w; u[o + 17] = f.d || 0; });
  u[32 + 32 * fields.length] = 0x0d;
  const put = (o, w, bytes, right) => { const b = bytes.slice(0, w); u.fill(0x20, o, o + w); u.set(b, right ? o + w - b.length : o); };
  const cut = (s, w) => { let b = enc.encode(String(s ?? '')); if (b.length <= w) return b; while (b.length > w) { s = String(s).slice(0, -1); b = enc.encode(s); } return b; };
  rows.forEach((r, i) => {
    let o = hl + rl * i; u[o] = 0x20; o += 1;
    fields.forEach(f => {
      const val = r[f.n];
      if (f.t === 'N') put(o, f.w, enc.encode(val == null || val === '' || isNaN(val) ? '' : (+val).toFixed(f.d || 0)), true);
      else if (f.t === 'D') put(o, f.w, enc.encode(val ? String(val).slice(0, 10).replace(/-/g, '') : ''));
      else put(o, f.w, cut(val, f.w));
      o += f.w;
    });
  });
  u[u.length - 1] = 0x1a;
  return u;
}

// ---------- ZIP (tanpa kompresi) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function makeZip(files) { // files: [{ name, data: Uint8Array }]
  const parts = [], cen = []; let off = 0; const d = new Date();
  const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  for (const f of files) {
    const nm = enc.encode(f.name), c = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, c, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, f.data);
    const g = new DataView(new ArrayBuffer(46));
    g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x0800, true); g.setUint16(12, dt, true); g.setUint16(14, dd, true);
    g.setUint32(16, c, true); g.setUint32(20, f.data.length, true); g.setUint32(24, f.data.length, true); g.setUint16(28, nm.length, true); g.setUint32(42, off, true);
    cen.push(new Uint8Array(g.buffer), nm); off += 30 + nm.length + f.data.length;
  }
  const cs = cen.reduce((n, a) => n + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let o = 0; all.forEach(a => { out.set(a, o); o += a.length; });
  return out;
}

// ---------- rakit satu shapefile ----------
const FIELDS = [
  { n: 'ID', t: 'C', w: 24 }, { n: 'NAMA', t: 'C', w: 30 }, { n: 'KATEGORI', t: 'C', w: 14 }, { n: 'STATUS', t: 'C', w: 60 }, { n: 'LAYER', t: 'C', w: 12 },
  { n: 'KODE_BASTL', t: 'C', w: 20 }, { n: 'NO_BASTL', t: 'C', w: 30 }, { n: 'PIT', t: 'C', w: 30 }, { n: 'LUAS_HA', t: 'N', w: 12, d: 4 },
  { n: 'TGL_TANAM', t: 'D', w: 8 }, { n: 'BLN_TANAM', t: 'C', w: 12 }, { n: 'TAHUN', t: 'C', w: 6 }, { n: 'ASAL_BASTL', t: 'C', w: 3 }];
export function bangunShapefile(base, blocks) { // blocks: [{ geom, attr }] -> { name: bytes }
  const { shp, shx, kept } = writeShp(blocks);
  const dbf = writeDbf(FIELDS, kept.map(b => b.attr));
  return { [base + '.shp']: shp, [base + '.shx']: shx, [base + '.dbf']: dbf, [base + '.prj']: enc.encode(PRJ), [base + '.cpg']: enc.encode('UTF-8') };
}
export function bangunZip(groups) { // groups: { base: blocks[] }
  const files = [];
  Object.entries(groups).forEach(([base, blocks]) => { if (!blocks.length) return; Object.entries(bangunShapefile(base, blocks)).forEach(([name, data]) => files.push({ name, data })); });
  return makeZip(files);
}

// ---------- ambil dari data aplikasi ----------
export function kumpulBlok(S, L) {
  const KAT = { berhasil: 'Berhasil', perawatan: 'Perawatan', bastl: 'Baru tanam' };
  const sudahTanam = b => b.layer !== 'bastl' || (S.periode || []).some(p => p.blok_id === b.id); // blok rencana BASTL tanpa penanaman tidak ikut
  const mk = b => {
    let st = ''; try { st = L.blokStatus(b)?.t || ''; } catch (e) { st = ''; }
    return { geom: b.geom, attr: { ID: b.id, NAMA: b.nama, KATEGORI: KAT[b.layer] || b.layer, STATUS: st, LAYER: b.layer, KODE_BASTL: b.kode_bastl, NO_BASTL: b.no_bastl, PIT: b.pit, LUAS_HA: b.ha, TGL_TANAM: b.tgl_tanam, BLN_TANAM: b.bln_tanam, TAHUN: b.tahun, ASAL_BASTL: b.asal_bastl ? 'Ya' : 'Tidak' } };
  };
  const rows = (S.blok || []).filter(b => b.geom && KAT[b.layer] && sudahTanam(b)).map(mk);
  const per = k => rows.filter(r => r.attr.KATEGORI === k);
  return { reklamasi_semua: rows, blok_berhasil: per('Berhasil'), blok_perawatan: per('Perawatan'), blok_baru_tanam: per('Baru tanam'), jumlah: rows.length };
}
export function unduhShapefile(S, L) {
  const g = kumpulBlok(S, L); const n = g.jumlah; delete g.jumlah;
  if (!n) return 0;
  const zip = bangunZip(g), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
  a.download = `shp_reklamasi_${new Date().toISOString().slice(0, 10)}.zip`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return n;
}
