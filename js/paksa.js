// Izin paksa bibit: (1) pindah Pembesaran → BST sebelum waktunya, (2) kirim bibit yang belum siap (BST < 1 minggu atau masih Pembesaran)
// Diajukan GL Nursery dengan alasan, disetujui salah satu: SPV Reklamasi atau Reclamation Suptend. Setelah disetujui, nursery yang mengeksekusi.
import { S, L, ins, upd, $$, toast, sheet, uid, notify } from './core.js';
import * as G from './logic.js';
import { isRole } from './app.js';
const { esc, fmt, tgl, jam } = G;
const jn = k => S.jenisMap[k]?.nama || k;
const nmOf = id => S.profiles.find(p => p.id === id)?.nama || '';
const approvers = () => S.profiles.filter(p => p.aktif !== false && ['spv', 'suptend'].includes(p.role)).map(p => p.id);
export const canApprove = () => isRole('admin', 'spv', 'suptend');
const canRun = () => isRole('admin', 'nursery', 'crew');
const izin = () => S.izin_paksa || [];
// lot belum siap kirim: masih di BST < durasi BST, atau masih di Pembesaran (bibit beli yang aklimatisasi tidak termasuk)
export function belumSiapLots(jk) {
  return S.lot.filter(l => l.jenis === jk && l.jumlah > 0).map(l => ({ l, st: L.stage(l) })).filter(({ st }) => !st.aklim && ((st.tahap === 'BST' && !st.ready) || st.tahap === 'Pembesaran'))
    .sort((a, b) => (a.st.tahap === 'BST' ? 0 : 1) - (b.st.tahap === 'BST' ? 0 : 1) || a.l.tgl_masuk.localeCompare(b.l.tgl_masuk));
}
export const belumSiapN = jk => belumSiapLots(jk).reduce((a, x) => a + x.l.jumlah, 0);
const dipesan = lotId => izin().filter(z => z.lot_id === lotId && ['menunggu', 'disetujui'].includes(z.status)).reduce((a, z) => a + z.n, 0);
const lotLbl = ({ l, st }) => `${l.bedengan} · ${st.tahap === 'BST' ? `BST ${G.diffDays(G.today(), l.tgl_masuk)} hari` : `Pembesaran ${G.diffDays(G.today(), l.tgl_masuk)} hari`} · ${fmt(l.jumlah)} bibit`;
const desc = z => z.tipe === 'pindah'
  ? `Pindah ${fmt(z.n)} ${jn(z.jenis)} ${esc(z.bedengan_asal || '')} → ${esc(z.bedengan_tujuan || '')} sebelum waktunya`
  : `Kirim ${fmt(z.n)} ${jn(z.jenis)} belum siap dari ${esc(z.bedengan_asal || '')} → ${esc(G.blokName(S.blokMap[z.blok_id]))}`;

// ---------- pengajuan ----------
export async function ajukanPindah(l, tujuan, n, alasan, who) {
  const z = { id: uid(), tipe: 'pindah', lot_id: l.id, jenis: l.jenis, n, bedengan_asal: l.bedengan, bedengan_tujuan: tujuan, alasan, nama_pencatat: who, status: 'menunggu', diminta_oleh: S.me.id };
  await ins('izin_paksa', z, { offline: false });
  await notify(approvers(), 'Izin pindah bibit ke BST sebelum waktunya', `${who}: ${desc(z)}. Alasan: ${alasan}`, '#tugas');
}
export function ajukanKirim({ blok_id, minta_id, jk, n }, onDone) {
  const lots = belumSiapLots(jk).filter(x => x.l.jumlah - dipesan(x.l.id) > 0);
  if (!lots.length) return toast(`Tidak ada ${jn(jk)} di BST atau Pembesaran yang bisa diajukan.`);
  sheet(`<form class="stack" id="pkf"><h2>Minta izin kirim bibit belum siap</h2>
    <p class="small" style="margin:0">${esc(jn(jk))} → <b>${esc(G.blokName(S.blokMap[blok_id]))}</b>. Disetujui salah satu: SPV Reklamasi atau Reclamation Suptend. Setelah disetujui, kirim dari kartu <b>Izin bibit paksa</b> di halaman ini.</p>
    <label class="f" for="pkL">Ambil dari<select id="pkL">${lots.map((x, i) => `<option value="${i}">${esc(lotLbl(x))}${dipesan(x.l.id) ? ` (${fmt(dipesan(x.l.id))} sudah diajukan)` : ''}</option>`).join('')}</select></label>
    <label class="f" for="pkN">Jumlah<input id="pkN" type="number" min="1" inputmode="numeric" value="${n || ''}"></label>
    <label class="f" for="pkA">Alasan <small>wajib</small><input id="pkA" placeholder="mis. kebutuhan tanam HRP-33 mendesak, BST siap kosong"></label>
    ${isRole('crew') ? '<label class="f" for="cn">Nama pencatat<input id="cn" required placeholder="Nama crew"></label>' : ''}
    <p class="err" id="pkE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Ajukan izin</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), max = () => { const x = lots[+q('#pkL').value]; return x.l.jumlah - dipesan(x.l.id); };
    const fix = () => { const v = Number(q('#pkN').value) || 0; if (!v || v > max()) q('#pkN').value = Math.min(max(), n || max()); }; fix(); q('#pkL').addEventListener('change', fix);
    q('#pkf').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#pkE'), fail = m => { er.textContent = m; er.hidden = false; };
      const x = lots[+q('#pkL').value], k = Math.round(Number(q('#pkN').value)), alasan = q('#pkA').value.trim(), who = q('#cn') ? q('#cn').value.trim() : S.me.nama;
      if (!(k > 0)) return fail('Isi jumlah.'); if (k > max()) return fail(`${x.l.bedengan} hanya ${fmt(max())} yang bisa diajukan.`);
      if (!alasan) return fail('Isi alasan.'); if (!who) return fail('Isi nama pencatat.');
      const bt = q('button[type=submit]'); bt.disabled = true;
      try {
        const z = { id: uid(), tipe: 'kirim', lot_id: x.l.id, jenis: jk, n: k, bedengan_asal: x.l.bedengan, blok_id, minta_id: minta_id || null, alasan, nama_pencatat: who, status: 'menunggu', diminta_oleh: S.me.id };
        await ins('izin_paksa', z, { offline: false });
        await notify(approvers(), 'Izin kirim bibit belum siap', `${who}: ${desc(z)}. Alasan: ${alasan}`, '#tugas');
        close(); toast('Izin diajukan. Menunggu persetujuan SPV atau Suptend.', 3500); onDone && onDone();
      } catch (x2) { bt.disabled = false; fail(x2.net ? 'Pengajuan izin butuh sinyal.' : x2.message); }
    });
  });
}

// ---------- kartu ----------
const row = (z, act) => `<div class="sec"><div class="row between" style="align-items:flex-start"><b>${desc(z)}</b>${{ menunggu: '<span class="pill s-warn">Menunggu</span>', disetujui: '<span class="pill s-ok">Disetujui</span>', ditolak: '<span class="pill s-bad">Ditolak</span>' }[z.status] || ''}</div>
  <p class="small" style="margin:2px 0 0">Alasan: ${esc(z.alasan)}</p><p class="small muted" style="margin:0">Diajukan ${esc(z.nama_pencatat || nmOf(z.diminta_oleh))} · ${tgl(z.diminta_at)} ${jam(z.diminta_at)}${z.diputus_at ? ` · ${z.status === 'ditolak' ? 'ditolak' : 'disetujui'} ${esc(nmOf(z.diputus_oleh))} ${tgl(z.diputus_at)}` : ''}${z.catatan ? ' · ' + esc(z.catatan) : ''}</p>${act || ''}</div>`;
// untuk SPV / Suptend / admin (halaman Tugas)
export function approveCard() {
  if (!canApprove()) return '';
  const w = izin().filter(z => z.status === 'menunggu').sort((a, b) => String(a.diminta_at).localeCompare(String(b.diminta_at))); if (!w.length) return '';
  return `<div class="card stack" style="border-left:4px solid var(--warn)"><div class="row between"><h2>Persetujuan bibit paksa</h2><span class="pill s-warn">${w.length}</span></div>
    ${w.map(z => row(z, `<div class="grid2" style="margin-top:6px"><button class="btn ghost sm" data-pk-no="${z.id}">Tolak</button><button class="btn sm" data-pk-ok="${z.id}">Setujui</button></div>`)).join('')}
    <p class="note" style="margin:0">Cukup disetujui salah satu: SPV Reklamasi atau Reclamation Suptend. Bibit yang dipindah paksa ke BST tetap menunggu durasi BST sebelum siap kirim, kecuali ada izin kirim paksa.</p></div>`;
}
// untuk GL Nursery (halaman Nursery: pindah, halaman Kirim: kirim)
export function nurseryCard(tipe) {
  if (!canRun() && !canApprove()) return '';
  const old = G.addDays(G.today(), -7);
  const xs = izin().filter(z => z.tipe === tipe && (['menunggu', 'disetujui'].includes(z.status) || (z.status === 'ditolak' && G.tglWIB(z.diputus_at) >= old))).sort((a, b) => String(b.diminta_at).localeCompare(String(a.diminta_at)));
  if (!xs.length) return '';
  return `<div class="card stack"><h2>Izin bibit paksa · ${tipe === 'pindah' ? 'pindah ke BST' : 'kirim'}</h2>${xs.map(z => row(z, canRun() ? (z.status === 'disetujui' ? `<div class="grid2" style="margin-top:6px"><button class="btn ghost sm" data-pk-batal="${z.id}">Batalkan</button><button class="btn sm" data-pk-run="${z.id}">${tipe === 'pindah' ? 'Pindahkan sekarang' : 'Kirim sekarang'}</button></div>` : z.status === 'menunggu' ? `<button class="btn ghost sm" data-pk-batal="${z.id}" style="margin-top:6px">Batalkan pengajuan</button>` : '') : '')).join('')}</div>`;
}

// ---------- eksekusi ----------
async function run(z) {
  const l = S.lot.find(x => x.id === z.lot_id); if (!l || !(l.jumlah > 0)) throw new Error(`Lot di ${z.bedengan_asal} sudah kosong.`);
  const n = Math.min(z.n, l.jumlah), by = nmOf(z.diputus_oleh), ket = `paksa (disetujui ${by}): ${z.alasan}`;
  if (z.tipe === 'kirim') {
    await upd('lot', { id: l.id }, { jumlah: l.jumlah - n });
    await ins('lot_log', { lot_id: l.id, tipe: 'kirim', n, ket: 'ke ' + G.blokName(S.blokMap[z.blok_id]) + ' · ' + ket, oleh: S.me.id, nama_pencatat: S.me.nama });
    await ins('kirim', { id: uid(), blok_id: z.blok_id, minta_id: z.minta_id || null, jenis: l.jenis, n, lot_id: l.id, bedengan: l.bedengan, dikirim_oleh: S.me.id });
  } else {
    const b = S.bedMap[z.bedengan_tujuan], room = (b?.kapasitas || G.CAP_DEFAULT) - L.fill(z.bedengan_tujuan);
    if (n > room) throw new Error(`${z.bedengan_tujuan} hanya muat ${fmt(Math.max(0, room))} lagi.`);
    const id = uid();
    await ins('lot', { id, bedengan: z.bedengan_tujuan, jenis: l.jenis, jumlah: n, tgl_sapih: l.tgl_sapih, tgl_masuk: G.today(), sumber: l.sumber || 'mandiri', beli_id: l.beli_id || null, created_by: S.me.id });
    await ins('lot_log', { lot_id: id, tipe: 'pindah_masuk', n, ket: 'dari ' + l.bedengan + ' · ' + ket, oleh: S.me.id, nama_pencatat: S.me.nama });
    await upd('lot', { id: l.id }, { jumlah: l.jumlah - n });
    await ins('lot_log', { lot_id: l.id, tipe: 'pindah_keluar', n, ket: 'ke ' + z.bedengan_tujuan + ' · ' + ket, oleh: S.me.id, nama_pencatat: S.me.nama });
  }
  await upd('izin_paksa', { id: z.id }, { status: 'dipakai', dipakai_at: new Date().toISOString() });
  return n;
}
export function bindPaksa(rerender) {
  const get = id => izin().find(z => z.id === id);
  $$('[data-pk-ok],[data-pk-no]').forEach(b => b.addEventListener('click', async () => {
    const z = get(b.dataset.pkOk || b.dataset.pkNo), ok = !!b.dataset.pkOk; if (!z) return;
    let catatan = null;
    if (!ok) { catatan = await new Promise(res => sheet(`<form class="stack" id="pkt"><h2>Tolak izin</h2><p class="small" style="margin:0">${desc(z)}</p><label class="f" for="pkC">Alasan ditolak<input id="pkC" required></label><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Tolak</button></div></form>`, (box, close) => { box.querySelector('#pkt').addEventListener('submit', e => { e.preventDefault(); const v = box.querySelector('#pkC').value.trim(); if (!v) return; close(); res(v); }); const iv = setInterval(() => { if (!document.getElementById('pkt')) { clearInterval(iv); res(null); } }, 400); })); if (!catatan) return; }
    b.disabled = true;
    try {
      await upd('izin_paksa', { id: z.id }, { status: ok ? 'disetujui' : 'ditolak', diputus_oleh: S.me.id, diputus_at: new Date().toISOString(), catatan });
      await notify([z.diminta_oleh, ...S.profiles.filter(p => p.aktif !== false && p.role === 'nursery').map(p => p.id)], ok ? 'Izin bibit paksa disetujui' : 'Izin bibit paksa ditolak', `${desc(z)}${catatan ? '. ' + catatan : ''}`, z.tipe === 'kirim' ? '#kirim' : '#nursery');
      toast(ok ? 'Disetujui. Nursery bisa mengeksekusi.' : 'Ditolak.'); rerender();
    } catch (x) { b.disabled = false; toast(x.message); }
  }));
  $$('[data-pk-batal]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; try { await upd('izin_paksa', { id: b.dataset.pkBatal }, { status: 'batal' }); toast('Dibatalkan.'); rerender(); } catch (x) { b.disabled = false; toast(x.message); } }));
  $$('[data-pk-run]').forEach(b => b.addEventListener('click', async () => {
    const z = get(b.dataset.pkRun); if (!z) return;
    const { activeOpname } = await import('./opname.js'); if (activeOpname()) return toast('Stock opname sedang berjalan. Pindah dan kirim bibit dikunci.', 4000);
    b.disabled = true;
    try { const n = await run(z); toast(z.tipe === 'kirim' ? `${fmt(n)} ${jn(z.jenis)} dikirim ke ${G.blokName(S.blokMap[z.blok_id])}.` : `${fmt(n)} ${jn(z.jenis)} dipindah ke ${z.bedengan_tujuan}. Siap kirim ${G.mg(G.durasiJenis(S.jenisMap[z.jenis]).bst)} lagi.`, 3500); rerender(); }
    catch (x) { b.disabled = false; toast(x.message, 4000); }
  }));
}
