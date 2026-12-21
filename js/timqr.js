// Serah terima data tim inspeksi lewat QR (tanpa sinyal): data JSON dikompres lalu dipecah jadi beberapa QR "HMT1".
// Format satu QR: HMT1:<id 6 huruf>:<ke>/<jumlah>:<potongan base64url>
const CH = 650; // panjang potongan per QR: masih mudah dibaca kamera HP dari layar HP lain
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function pipe(u8, Stream) { const r = new Blob([u8]).stream().pipeThrough(new Stream('deflate-raw')); return new Uint8Array(await new Response(r).arrayBuffer()); }
export async function encodeParts(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  let body; try { body = 'z' + b64(await pipe(raw, CompressionStream)); } catch (e) { body = 'j' + b64(raw); }
  const id = Math.random().toString(36).slice(2, 8).toUpperCase(), n = Math.ceil(body.length / CH);
  return Array.from({ length: n }, (_, i) => `HMT1:${id}:${i + 1}/${n}:${body.slice(i * CH, (i + 1) * CH)}`);
}
// pengumpul potongan: add(teks) → { id, got, n, done }
export function collector() {
  const parts = {}; let id = null, n = 0;
  return {
    add(t) {
      const m = /^HMT1:([A-Z0-9]+):(\d+)\/(\d+):(.*)$/s.exec(t); if (!m) return { err: 'Bukan QR data tim.' };
      if (id && m[1] !== id) return { err: 'QR dari kiriman lain. Mulai ulang dari QR pertama HP yang sama.' };
      id = m[1]; n = +m[3]; parts[+m[2]] = m[4];
      const got = Object.keys(parts).length; return { id, got, n, done: got === n, missing: Array.from({ length: n }, (_, i) => i + 1).filter(i => !parts[i]) };
    },
    async data() {
      const body = Array.from({ length: n }, (_, i) => parts[i + 1]).join('');
      const u = unb64(body.slice(1)); const raw = body[0] === 'z' ? await pipe(u, DecompressionStream) : u;
      return JSON.parse(new TextDecoder().decode(raw));
    }
  };
}
// QR sesi dari GL: HMS1{json} (lama) atau HMS2<deflate base64url> (berisi data blok & jenis untuk bergabung tanpa sinyal)
export async function encodeSesiQR(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  try { return 'HMS2' + b64(await pipe(raw, CompressionStream)); } catch (e) { return 'HMS1' + JSON.stringify(obj); }
}
export async function parseSesiQR(v) {
  try {
    if (v.startsWith('HMS1')) return JSON.parse(v.slice(4));
    if (v.startsWith('HMS2')) return JSON.parse(new TextDecoder().decode(await pipe(unb64(v.slice(4)), DecompressionStream)));
  } catch (e) {}
  return null;
}
export const isSesiQR = v => /^HMS[12]/.test(v || '');

// QR umum berprefiks (mis. HMU2 untuk tim sulam): JSON dikompres deflate
export async function encodeQR(prefix, obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  try { return prefix + 'z' + b64(await pipe(raw, CompressionStream)); } catch (e) { return prefix + 'j' + b64(raw); }
}
export async function parseQR(prefix, v) {
  try {
    if (!v.startsWith(prefix)) return null; const body = v.slice(prefix.length);
    if (body[0] === 'j') return JSON.parse(new TextDecoder().decode(unb64(body.slice(1))));
    if (body[0] === 'z') return JSON.parse(new TextDecoder().decode(await pipe(unb64(body.slice(1)), DecompressionStream)));
    return null;
  } catch (e) { return null; }
}
