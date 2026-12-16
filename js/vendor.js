// Menu "Vendor & harga": master harga pekerjaan (riwayat per tanggal berlaku), data diri crew ExDAS/BUMDES, tagihan siap ditagih.
import { S, ins, upd, del, $, $$, toast, sheet, confirmSheet, uid } from './core.js';
import * as G from './logic.js';
import { isRole, role } from './app.js';
import { masterHarga, POLA_LBL, VENDOR_LBL, canBayar, semuaTagihan } from './bayar.js';
const { esc, fmt, tgl } = G;
let TAB = null;
export function renderVendor(shell) {
  const own = isRole('exdas') ? 'exdas' : isRole('bumdes') ? 'bumdes' : null, adm = canBayar();
  const tabs = own ? [['crew_' + own, 'Crew ' + VENDOR_LBL[own]]] : [['harga', 'Master harga'], ['crew_exdas', 'Crew ExDAS'], ['crew_bumdes', 'Crew BUMDES'], ['tagih', 'Tagihan']];
  if (!TAB || !tabs.some(t => t[0] === TAB)) TAB = tabs[0][0];
  let body = '';
  if (TAB === 'harga') {
    const by = {}; masterHarga().forEach(r => { (by[r.kode] = by[r.kode] || []).push(r); });
    body = `<div class="card stack"><div class="row between"><h2>Master harga pekerjaan</h2>${adm ? '<button class="btn sm" id="hAdd">+ Harga</button>' : ''}</div><p class="note" style="margin:0">Harga baru cukup ditambah dengan tanggal berlaku baru; pekerjaan lama tetap memakai harga lamanya.</p>
      ${Object.values(by).map(rows => { rows.sort((a, b) => String(b.berlaku).localeCompare(String(a.berlaku))); const r = rows[0];
        return `<div class="sec"><div class="row between"><b>${esc(r.nama)}</b><span class="pill s-idle">${VENDOR_LBL[r.vendor] || 'Semua'}</span></div><p class="small" style="margin:2px 0 0"><b>Rp ${fmt(r.harga)}/${esc(r.satuan)}</b> · berlaku ${tgl(r.berlaku)} · ${esc(POLA_LBL[r.pola] || r.pola)}${r.ket ? '<br>' + esc(r.ket) : ''}</p>
          ${rows.length > 1 ? `<p class="small muted" style="margin:2px 0 0">Riwayat: ${rows.slice(1).map(x => `Rp ${fmt(x.harga)} (${tgl(x.berlaku)})`).join(' · ')}</p>` : ''}${adm ? `<div class="row" style="gap:6px;margin-top:4px"><button class="btn ghost sm" data-hn="${esc(r.kode)}">Harga baru</button><button class="btn ghost sm" data-he="${esc(r.id)}">Ubah</button><button class="btn ghost sm" data-hd="${esc(r.kode)}" style="color:var(--bad)">Hapus</button></div>` : ''}</div>`; }).join('')}</div>`;
  } else if (TAB.startsWith('crew_')) {
    const v = TAB.slice(5), list = (S.crew_vendor || []).filter(c => c.vendor === v).sort((a, b) => (b.aktif !== false) - (a.aktif !== false) || String(a.nama).localeCompare(String(b.nama)));
    body = `<div class="card stack"><div class="row between"><h2>Crew ${VENDOR_LBL[v]} (${list.filter(c => c.aktif !== false).length} aktif)</h2><button class="btn sm" id="cAdd">+ Crew</button></div>
      ${list.length ? `<div class="list">${list.map(c => `<div class="item" data-ce="${c.id}" role="button" tabindex="0" style="${c.aktif === false ? 'opacity:.55' : ''}"><div class="grow"><b>${esc(c.nama)}</b><span>${esc(c.jabatan || 'Crew Reklamasi')}${c.no_hp ? ' · ' + esc(c.no_hp) : ''}${c.tgl_masuk ? ' · masuk ' + tgl(c.tgl_masuk) : ''}${c.aktif === false ? ' · tidak aktif' : ''}</span></div>${adm ? `<button class="btn ghost sm" data-cd="${c.id}" style="color:var(--bad);flex:none">Hapus</button>` : ''}</div>`).join('')}</div>` : '<p class="small muted" style="margin:0">Belum ada data crew.</p>'}
      <p class="note" style="margin:0">Crew aktif dipakai sebagai daftar pekerja di slip gaji ${VENDOR_LBL[v]}.</p></div>`;
  } else {
    const rows = semuaTagihan(x => x.siap && !x.tagih && x.nilai > 0), sum = v => rows.filter(r => r.x.vendor === v).reduce((a, r) => a + r.x.nilai, 0);
    body = `<div class="card stack"><h2>Siap ditagih</h2><div class="grid2"><div class="tile"><span>ExDAS</span><b>Rp ${fmt(sum('exdas'))}</b></div><div class="tile"><span>BUMDES</span><b>Rp ${fmt(sum('bumdes'))}</b></div></div>
      ${rows.length ? `<div class="list">${rows.map(({ b, x }) => `<a class="item" href="#blok/${encodeURIComponent(b.id)}"><div class="grow"><b>${esc(G.blokName(b))} · ${esc(x.judul)}</b><span>${VENDOR_LBL[x.vendor]} · ${fmt(x.ha, 2)} ${esc(x.satuan)} · Rp ${fmt(x.nilai)}</span></div></a>`).join('')}</div>` : '<p class="small muted" style="margin:0">Tidak ada tagihan yang menunggu.</p>'}
      ${adm ? '<div class="grid2"><button class="btn ghost" data-sv="exdas">Slip gaji ExDAS</button><button class="btn ghost" data-sv="bumdes">Slip gaji BUMDES</button></div>' : ''}</div>`;
  }
  shell(own ? 'Crew saya' : 'Vendor & harga', null, `<div class="stack">${tabs.length > 1 ? `<div class="seg" role="tablist">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === TAB ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}${body}</div>`);
  const re = () => renderVendor(shell);
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => { TAB = b.dataset.tab; re(); }));
  $('#hAdd')?.addEventListener('click', () => hargaSheet(null, null, re));
  $$('[data-hn]').forEach(b => b.addEventListener('click', () => hargaSheet(null, b.dataset.hn, re)));
  $$('[data-he]').forEach(b => b.addEventListener('click', () => hargaSheet(masterHarga().find(r => r.id === b.dataset.he), null, re)));
  $('#cAdd')?.addEventListener('click', () => crewSheet(null, TAB.slice(5), re));
  // hapus crew
  $$('[data-cd]').forEach(b => b.addEventListener('click', async e => { e.stopPropagation(); const c = (S.crew_vendor || []).find(x => x.id === b.dataset.cd); if (!c) return;
    if (!(await confirmSheet(`Hapus crew <b>${esc(c.nama)}</b> secara permanen? Bila hanya tidak ikut lagi, cukup matikan "Aktif" di data crew supaya riwayatnya tetap ada.`, 'Hapus', true))) return;
    try { await del('crew_vendor', { id: c.id }); toast(`${c.nama} dihapus.`); re(); } catch (x) { toast(x.net ? 'Menghapus butuh sinyal.' : x.message, 5000); } }));
  // hapus jenis pekerjaan beserta seluruh riwayat harganya
  const INTI = ['exdas_tanam', 'pengajiran', 'bumdes_rotasi', 'penyemprotan', 'penyiangan'];
  $$('[data-hd]').forEach(b => b.addEventListener('click', async () => { const kode = b.dataset.hd, rows = masterHarga().filter(r => r.kode === kode), nama = rows[0]?.nama || kode;
    if (INTI.includes(kode)) return toast(`${nama} dipakai langsung oleh aplikasi (termin, paket rotasi, pengajiran, paket pekerjaan) dan tidak bisa dihapus. Ubah harganya saja.`, 6000);
    const n = (S.pekerjaan_khusus || []).filter(x => x.kode === kode && !x.batal).length;
    if (n) return toast(`${nama} masih dipakai di ${n} pekerjaan khusus. Batalkan pekerjaannya dulu.`, 6000);
    if (!(await confirmSheet(`Hapus pekerjaan <b>${esc(nama)}</b> beserta ${rows.length} baris harganya dari Master harga?`, 'Hapus', true))) return;
    try { await upd('setting', { k: 'master_harga' }, { v: masterHarga().filter(r => r.kode !== kode) }, { offline: false }); toast(`${nama} dihapus dari Master harga.`); re(); } catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message, 5000); } }));
  $$('[data-ce]').forEach(a => a.addEventListener('keydown', e => { if (e.key === 'Enter') a.click(); }));
  $$('[data-ce]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); crewSheet((S.crew_vendor || []).find(c => c.id === a.dataset.ce), TAB.slice(5), re); }));
  $$('[data-sv]').forEach(b => b.addEventListener('click', async () => { const { slipSheet } = await import('./upah.js'); slipSheet({ vendor: b.dataset.sv }, re); }));
}
// harga: tambah jenis baru, harga baru (tanggal berlaku baru) untuk jenis yang ada, atau ubah baris
function hargaSheet(cur, kodeBaru, after) {
  const all = masterHarga(), base = cur || (kodeBaru ? all.filter(r => r.kode === kodeBaru).sort((a, b) => String(b.berlaku).localeCompare(String(a.berlaku)))[0] : null);
  const fixed = !!base;
  sheet(`<form class="stack" id="hf" novalidate><h2>${cur ? 'Ubah harga' : kodeBaru ? 'Harga baru · ' + esc(base.nama) : 'Pekerjaan / harga baru'}</h2>
    <label class="f" for="hN">Nama pekerjaan<input id="hN" value="${esc(base?.nama || '')}" ${fixed && !cur ? 'readonly' : ''} placeholder="mis. Penyemprotan hama"></label>
    <div class="grid2"><label class="f" for="hV">Vendor<select id="hV" ${fixed && !cur ? 'disabled' : ''}>${Object.entries(VENDOR_LBL).map(([k, l]) => `<option value="${k}" ${base?.vendor === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f" for="hS">Satuan<input id="hS" value="${esc(base?.satuan || 'Ha')}" ${fixed && !cur ? 'readonly' : ''}></label></div>
    <div class="grid2"><label class="f" for="hH">Harga (Rp)<input id="hH" type="number" inputmode="numeric" value="${cur ? cur.harga : ''}"></label><label class="f" for="hB">Berlaku mulai<input id="hB" type="date" value="${cur?.berlaku || G.today()}"></label></div>
    <label class="f" for="hP">Pola bayar<select id="hP" ${fixed && !cur ? 'disabled' : ''}>${['tambahan', 'potong', 'sekali', 'termin'].map(k => `<option value="${k}" ${(base?.pola || 'tambahan') === k ? 'selected' : ''}>${POLA_LBL[k]}</option>`).join('')}</select></label>
    <label class="f" for="hK">Keterangan <small>tercetak di rekap slip gaji</small><input id="hK" value="${esc(cur?.ket ?? base?.ket ?? '')}"></label>
    <p class="err" id="hE" hidden></p><div class="grid2">${cur ? '<button type="button" class="btn ghost" id="hX" style="color:var(--bad)">Hapus baris</button>' : '<button type="button" class="btn ghost" data-close>Batal</button>'}<button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), save = async v => { try { await upd('setting', { k: 'master_harga' }, { v }, { offline: false }); close(); toast('Master harga tersimpan.'); after(); } catch (x) { q('#hE').textContent = x.net ? 'Butuh sinyal.' : x.message; q('#hE').hidden = false; } };
    q('#hX')?.addEventListener('click', async () => { if (!(await confirmSheet('Hapus baris harga ini? Tagihan yang memakai tanggal ini akan memakai harga sebelumnya.', 'Hapus'))) return; save(all.filter(r => r.id !== cur.id)); });
    q('#hf').addEventListener('submit', e => {
      e.preventDefault(); const nama = q('#hN').value.trim(), h = Number(q('#hH').value), b = q('#hB').value;
      if (!nama) { q('#hE').textContent = 'Isi nama pekerjaan.'; q('#hE').hidden = false; return; } if (!(h >= 0) || q('#hH').value === '') { q('#hE').textContent = 'Isi harga.'; q('#hE').hidden = false; return; }
      const kode = base?.kode || nama.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Math.random().toString(36).slice(2, 5);
      const row = { id: cur?.id || 'h' + uid().slice(0, 8), kode, nama, vendor: q('#hV').value, satuan: q('#hS').value.trim() || 'Ha', harga: h, berlaku: b || G.today(), pola: q('#hP').value, ket: q('#hK').value.trim() };
      if (cur) save(all.map(r => r.id === cur.id ? row : r.kode === kode ? { ...r, nama: row.nama, vendor: row.vendor, satuan: row.satuan, pola: row.pola } : r)); else save([...all, row]);
    });
  });
}
// data diri crew vendor
function crewSheet(c, v, after) {
  const f = (id, lbl, val, type = 'text', extra = '') => `<label class="f" for="${id}">${lbl}<input id="${id}" type="${type}" value="${esc(val ?? '')}" ${extra}></label>`;
  sheet(`<form class="stack" id="cf" novalidate><h2>${c ? 'Ubah' : 'Tambah'} crew ${VENDOR_LBL[v]}</h2>
    ${f('cN', 'Nama lengkap', c?.nama)}${f('cJ', 'Jabatan', c?.jabatan || 'Crew Reklamasi')}
    <div class="grid2">${f('cK', 'NIK', c?.nik, 'text', 'inputmode="numeric"')}<label class="f" for="cG">Jenis kelamin<select id="cG"><option value="">–</option><option value="L" ${c?.jk === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${c?.jk === 'P' ? 'selected' : ''}>Perempuan</option></select></label></div>
    <div class="grid2">${f('cT', 'Tempat lahir', c?.tempat_lahir)}${f('cL', 'Tanggal lahir', c?.tgl_lahir, 'date')}</div>
    ${f('cA', 'Alamat', c?.alamat)}
    <div class="grid2">${f('cH', 'No. HP', c?.no_hp, 'tel')}${f('cM', 'Tanggal masuk', c?.tgl_masuk, 'date')}</div>
    <div class="grid2">${f('cB', 'Bank', c?.bank)}${f('cR', 'No. rekening', c?.no_rek, 'text', 'inputmode="numeric"')}</div>
    ${f('cX', 'Keterangan', c?.ket)}
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="cO" ${c?.aktif === false ? '' : 'checked'} style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span class="small">Aktif (ikut di slip gaji)</span></label>
    <p class="err" id="cE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s);
    q('#cf').addEventListener('submit', async e => {
      e.preventDefault(); const nama = q('#cN').value.trim(); if (!nama) { q('#cE').textContent = 'Isi nama.'; q('#cE').hidden = false; return; }
      const val = id => q(id).value.trim() || null;
      const d = { vendor: v, nama, jabatan: val('#cJ') || 'Crew Reklamasi', nik: val('#cK'), jk: val('#cG'), tempat_lahir: val('#cT'), tgl_lahir: val('#cL'), alamat: val('#cA'), no_hp: val('#cH'), tgl_masuk: val('#cM'), bank: val('#cB'), no_rek: val('#cR'), ket: val('#cX'), aktif: q('#cO').checked };
      try { if (c) await upd('crew_vendor', { id: c.id }, d, { offline: false }); else await ins('crew_vendor', { id: uid(), ...d, created_by: S.me.id }, { offline: false }); close(); toast('Data crew tersimpan.'); after(); }
      catch (x) { q('#cE').textContent = x.net ? 'Butuh sinyal.' : x.message; q('#cE').hidden = false; }
    });
  });
}
