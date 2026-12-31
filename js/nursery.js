// Nursery (bedengan & lot), kirim bibit, penampungan lapangan, gudang.
import { SB } from './sb.js';
import { S, L, loadAll, ins, upd, $, $$, toast, sheet, confirmSheet, uid, nm, newMap, pickPhoto, scanQR, notify } from './core.js';
import * as G from './logic.js';
import { role, isRole, seesBlok } from './app.js';
import { beliCard, afkirCard, bindBeli, aklimDue } from './beli.js';
import { denahSVG, CLC } from './denah.js';
import { opnameCard, bindOpnameCard, activeOpname } from './opname.js';
import { ajukanPindah, ajukanKirim, belumSiapN, nurseryCard, bindPaksa } from './paksa.js';
import { kirimCard as ksKirimCard, bindKS } from './kirimselesai.js';
import { perekam, langsung, ajukan, toastAju, ajuanCard, bindAjuan, ajuanLot, ajuanBed, alasanCampur, CAMPUR_INFO } from './ajuan.js';
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let denahQ = '';
const { esc, fmt, tgl, jam } = G;
const jn = k => S.jenisMap[k]?.nama || k;
const crewName = () => isRole('crew') ? `<label class="f" for="cn">Nama pencatat <small>akun bersama, isi nama Anda</small><input id="cn" required placeholder="Nama crew"></label>` : '';
const getCrew = box => { const i = box.querySelector('#cn'); return i ? i.value.trim() : S.me.nama; };

// ---------- nursery ----------
let nurseryView = null;
// ---------- stok per kelompok (FG / Lokal / MPTS) × tahap, dan cukup untuk berapa Ha ----------
const KG = [['pionir', 'FG', 'var(--ok)'], ['lokal', 'Lokal', 'var(--warn)'], ['mpts', 'MPTS', 'var(--pend)']], TH = [['Penyapihan', 'Sapih'], ['Pembesaran', 'Besar'], ['BST', 'BST']];
function kelompokCard() {
  const kg = j => { const k = String(S.jenisMap[j]?.kelompok || '').toLowerCase(); return KG.some(x => x[0] === k) ? k : (S.jenisMap[j]?.tipe === 'pionir' ? 'pionir' : 'lokal'); };
  const M = {}, J = {}; let tot = 0; const RD = {}; S.lot.forEach(l => { if (l.jumlah > 0 && L.stage(l).ready) { const k = kg(l.jenis); RD[k] = (RD[k] || 0) + Number(l.jumlah); } });
  S.lot.filter(l => l.jumlah > 0).forEach(l => { const t = L.tahapOf(l.bedengan), k = kg(l.jenis), n = Number(l.jumlah); if (!TH.some(x => x[0] === t)) return;
    M[k] = M[k] || {}; M[k][t] = (M[k][t] || 0) + n; J[k] = J[k] || {}; J[k][l.jenis] = J[k][l.jenis] || {}; J[k][l.jenis][t] = (J[k][l.jenis][t] || 0) + n; tot += n; });
  if (!tot) return '';
  const sumK = k => TH.reduce((a, [t]) => a + (M[k]?.[t] || 0), 0), sumT = t => KG.reduce((a, [k]) => a + (M[k]?.[t] || 0), 0), c = v => v ? fmt(v) : '–';
  // sisa BASTL: luas belum tertanam = luas − (bibit diterima − dikembalikan) / populasi per Ha
  const bs = S.blok.filter(b => b.layer === 'bastl'); let sisaHa = 0;
  bs.forEach(b => { const h = L.tanamHarian(b); sisaHa += Math.max(0, Number(b.ha) - (h ? h.area : 0)); });
  const fgB = RD.pionir || 0, siB = (RD.lokal || 0) + (RD.mpts || 0), fgAll = sumK('pionir'), bstAll = sumT('BST'), rdAll = fgB + siB;
  const needFG = Math.round(sisaHa * G.STD.pio), needSI = Math.round(sisaHa * G.STD.sis);
  const gauge = (lbl, have, need, per, extra, bg) => { const ha = have / per, ok = have >= need; return `<div class="sec"><div class="row between small"><b>${lbl}</b><span class="pill ${ok ? 's-ok' : 's-warn'}">${fmt(ha, 1)} Ha · ${ok ? 'lebih ' + fmt(have - need) : 'kurang ' + fmt(need - have)}</span></div>
    <div class="bar" style="margin:6px 0 4px"><span style="width:${need ? Math.min(100, have / need * 100) : 100}%;background:${bg}"></span></div><p class="small muted" style="margin:0">${fmt(have)} dari ${fmt(need)} dibutuhkan${extra || ''}</p></div>`; };
  const ratio = fgB + siB ? Math.round(fgB / (fgB + siB) * 100) : 0, std = Math.round(G.STD.pio / (G.STD.pio + G.STD.sis) * 100);
  return `<div class="card stack pngbox"><div class="row between" style="align-items:flex-start"><div><h2 style="margin:0">Stok bibit per kelompok</h2><span class="small muted">Semua tahap · ${fmt(tot)} bibit · ${tgl(new Date().toISOString())}</span></div><button type="button" class="pngbtn" data-png="stok-bibit-kelompok">PNG</button></div>
    <div class="tiles t3">${KG.map(([k, l, col]) => `<div class="tile" style="border-top:4px solid ${col}"><span>${l}</span><b>${fmt(sumK(k))}</b><span>${fmt(sumK(k) / tot * 100)}% stok</span></div>`).join('')}</div>
    <div class="sec"><h3>Per tahap</h3>${TH.map(([t, s]) => { const n = sumT(t); return `<div class="row between small"><b>${t}</b><span class="muted">${fmt(n)}${t === 'BST' && n ? ` · siap kirim ${fmt(rdAll)}${n > rdAll ? ` · belum siap ${fmt(n - rdAll)}` : ''}` : ''}</span></div>
      <div class="stk">${n ? KG.filter(([k]) => M[k]?.[t]).map(([k, l, col]) => { const w = M[k][t] / n * 100; return `<i style="width:${w}%;background:${col}" title="${l} ${fmt(M[k][t])}">${w > 18 ? `${l} ${fmt(M[k][t])}` : ''}</i>`; }).join('') : ''}</div>`; }).join('')}
      <div class="small muted">${KG.map(([, l, col]) => `<i class="dot" style="background:${col}"></i>${l}`).join(' &nbsp;')}</div></div>
    <div class="sec"><div class="row between"><h3 style="margin:0">Rincian</h3><span class="small muted">ketuk kelompok untuk rincian jenis</span></div>
      <div class="tbl"><table class="kgt"><thead><tr><th>Kelompok / jenis</th>${TH.map(([, s]) => `<th class="r">${s}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>
      ${KG.filter(([k]) => M[k]).map(([k, l, col]) => `<tr class="kg" data-kg="${k}"><td><i class="dot" style="background:${col}"></i>${l} <span class="car">▸</span></td>${TH.map(([t]) => `<td class="r">${c(M[k][t])}</td>`).join('')}<td class="r">${fmt(sumK(k))}</td></tr>
        ${Object.entries(J[k]).sort((a, b) => TH.reduce((s, [t]) => s + (b[1][t] || 0), 0) - TH.reduce((s, [t]) => s + (a[1][t] || 0), 0)).map(([j, v]) => `<tr class="kj" data-kgj="${k}" hidden><td>${esc(jn(j))}</td>${TH.map(([t]) => `<td class="r">${c(v[t])}</td>`).join('')}<td class="r">${fmt(TH.reduce((s, [t]) => s + (v[t] || 0), 0))}</td></tr>`).join('')}`).join('')}
      <tr class="kt"><td>Jumlah</td>${TH.map(([t]) => `<td class="r">${fmt(sumT(t))}</td>`).join('')}<td class="r">${fmt(tot)}</td></tr></tbody></table></div></div>
    ${bs.length ? `<div class="sec"><h3>Cukup untuk berapa Ha?</h3><p class="small muted" style="margin:0 0 4px">Sisa BASTL ±${fmt(sisaHa, 1)} Ha · standar FG ${G.STD.pio}/Ha, sisipan (lokal + MPTS) ${G.STD.sis}/Ha</p>
      ${gauge('FG siap kirim', fgB, needFG, G.STD.pio, fgAll > fgB ? ` · + ${fmt(fgAll - fgB)} di sapih/besar/BST belum cukup umur → cukup ±${fmt(fgAll / G.STD.pio)} Ha bila semua naik ke BST` : '', 'var(--ok)')}
      ${gauge('Sisipan siap kirim', siB, needSI, G.STD.sis, '', `linear-gradient(90deg,var(--warn) ${siB ? (RD.lokal || 0) / siB * 100 : 0}%,var(--pend) 0)`)}
      ${fgB + siB ? `<div class="alert ${Math.abs(ratio - std) > 8 ? 'warn' : ''}" style="margin-top:8px">Komposisi BST siap kirim <b>${ratio} : ${100 - ratio}</b> (FG : sisipan), standar tanam <b>${std} : ${100 - std}</b>.${ratio < std - 8 ? ' Penyapihan sebaiknya fokus FG.' : ratio > std + 8 ? ' Penyapihan sebaiknya fokus lokal/MPTS.' : ''}</div>` : ''}</div>` : ''}
  </div>`;
}
export function renderNursery(shell) {
  autoKembali();
  const can = isRole('admin', 'nursery', 'crew');
  const ready = L.readyStock(); const beliReady = {}; S.lot.forEach(l => { if (l.sumber === 'beli' && l.jumlah > 0 && L.stage(l).ready) beliReady[l.jenis] = (beliReady[l.jenis] || 0) + l.jumlah; }); const tr = Object.values(ready).reduce((a, b) => a + b, 0);
  const due = S.lot.filter(l => l.jumlah > 0 && L.stage(l).due);
  const tot = t => S.lot.filter(l => l.jumlah > 0 && L.tahapOf(l.bedengan) === t).reduce((a, l) => a + l.jumlah, 0);
  shell('Nursery', null, `<div class="stack">
    <div class="tiles"><div class="tile"><span>Siap kirim</span><b>${fmt(tr)}</b><span>cukup umur di BST</span></div><div class="tile"><span>Penyapihan</span><b>${fmt(tot('Penyapihan'))}</b><span>bibit</span></div><div class="tile"><span>Pembesaran</span><b>${fmt(tot('Pembesaran'))}</b><span>bibit</span></div><div class="tile"><span>Pindah tahap</span><b>${due.length}</b><span>lot jatuh tempo</span></div></div>
    ${ajuanCard()}${nurseryCard('pindah')}
    ${kelompokCard()}
    ${(() => { const v = lsGet('hm-nview', 'denah'); return `<div class="row between"><div class="seg" role="group" aria-label="Tampilan" style="min-width:200px"><button type="button" data-nv="denah" class="${v === 'denah' ? 'on' : ''}" aria-pressed="${v === 'denah'}">Denah</button><button type="button" data-nv="peta" class="${v === 'peta' ? 'on' : ''}" aria-pressed="${v === 'peta'}">Peta asli</button></div>${v === 'denah' ? '<div class="row" style="gap:6px"><button class="btn ghost sm" id="dnOut" aria-label="Perkecil">−</button><button class="btn ghost sm" id="dnIn" aria-label="Perbesar">+</button></div>' : ''}</div>
    ${v === 'denah' ? `<input id="dnQ" type="search" placeholder="Cari kode bedengan atau jenis, mis. BF-03 atau sengon" value="${esc(denahQ)}" aria-label="Cari bedengan"><div class="chips" id="dnHits"></div><div class="dn-wrap" id="dnWrap"></div><p class="note" id="dnFac" style="margin:0"></p>` : '<div class="map" id="nmap"></div>'}`; })()}
    <div class="legend"><span><i class="sw" style="background:${CLC.SP}"></i>Penyapihan</span><span><i class="sw" style="background:${CLC.PB}"></i>Pembesaran</span><span><i class="sw" style="background:${CLC.BF}"></i>BST Fastgrow</span><span><i class="sw" style="background:${CLC.BL}"></i>BST Lokal</span><span><i class="sw" style="background:#E0473B;border-radius:50%"></i>Waktunya pindah</span><span><i class="sw" style="background:#FFD400;border-radius:50%"></i>Siap kirim</span><span><i class="sw" style="background:#111;border-radius:50%"></i>Aklimatisasi</span><span><b>B</b> = bibit beli</span><span><i class="sw" style="background:repeating-linear-gradient(45deg,#999 0 3px,#fff 3px 6px)"></i>Arsir = bedengan dipinjam (warna = tahap pinjaman)</span><span>Bar warna = persen isi terhadap kapasitas bedengan</span></div>
    ${aklimDue().length ? `<div class="alert warn"><b>Aklimatisasi bibit beli selesai (${aklimDue().length})</b><br>Hitung bibit yang hidup di kartu Bibit beli.</div>` : ''}
    <div class="card stack"><h2>Pengingat pindah tahap</h2>${due.length ? `<div class="list">${due.map(l => `<a class="item" href="#" data-bed="${l.bedengan}"><span class="tagid">${l.bedengan}</span><div class="grow"><b>${esc(jn(l.jenis))} · ${fmt(l.jumlah)}</b><span>ke ${L.stage(l).next === 'Pembesaran' ? 'Pembesaran' : L.stage(l).next === 'BF' ? 'BST Fastgrow' : 'BST Lokal'}</span></div></a>`).join('')}</div>` : '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
    <div class="card stack"><h2>Stok siap kirim per jenis</h2>${Object.keys(ready).length ? `<dl class="kv">${Object.entries(ready).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<dt>${esc(jn(k))}</dt><dd>${fmt(v)}${beliReady[k] ? ` <small class="muted">(beli ${fmt(beliReady[k])})</small>` : ''}</dd>`).join('')}</dl>` : '<p class="muted small" style="margin:0">Belum ada.</p>'}</div>
    ${pinjamCard()}${opnameCard()}${beliCard()}${afkirCard()}
    ${can ? '<p class="note">Tap bedengan di peta untuk mencatat lot baru, mati/afkir, atau pindah tahap.</p>' : ''}</div>`);
  $$('[data-nv]').forEach(b => b.addEventListener('click', () => { lsSet('hm-nview', b.dataset.nv); renderNursery(shell); }));
  $$('[data-kg]').forEach(r => r.addEventListener('click', () => { const k = r.dataset.kg, open = r.classList.toggle('open'); $$(`[data-kgj="${k}"]`).forEach(x => x.hidden = !open); }));
  if (lsGet('hm-nview', 'denah') === 'denah') { bindDenah(shell); $$('[data-bed]').forEach(a => { if (!a.closest('#dnWrap')) a.addEventListener('click', e => { e.preventDefault(); bedSheet(a.dataset.bed, shell); }); }); bindBeli(document.getElementById('main'), () => renderNursery(shell)); bindOpnameCard(); bindPaksa(() => renderNursery(shell)); bindAjuan(() => renderNursery(shell)); return; }
  const map = newMap($('#nmap'), { maxZoom: 23 });
  const grp = window.L.featureGroup();
  S.nursery_fitur.forEach(f => {
    if (f.layer === 'parit') window.L.geoJSON(f.geom, { style: { color: '#4F86C6', weight: 4 } }).addTo(grp);
    else if (f.layer === 'fasilitas') window.L.geoJSON(f.geom, { style: { color: '#333', weight: 1, fillColor: '#BFC4C1', fillOpacity: .9 } }).bindTooltip(esc(f.props.NAMA || ''), { direction: 'center', className: 'lbl-blok' }).addTo(grp);
  });
  S.bedengan.filter(b => b.status === 'aktif').forEach(b => {
    const f = L.fill(b.kode), cap = b.kapasitas || 1300; const isDue = L.lotsIn(b.kode).some(l => L.stage(l).due);
    window.L.geoJSON(b.geom, { style: { color: isDue ? '#E0473B' : '#222', weight: isDue ? 2.5 : .8, fillColor: CLC[b.cluster] || '#ccc', fillOpacity: f ? .35 + .6 * Math.min(1, f / cap) : .18 } })
      .bindTooltip(`${b.kode} · ${fmt(f)}`, { direction: 'center', className: 'lbl-blok' }).on('click', () => bedSheet(b.kode, shell)).addTo(grp);
  });
  grp.addTo(map);
  if (nurseryView) map.setView(nurseryView.c, nurseryView.z); else if (grp.getLayers().length) map.fitBounds(grp.getBounds(), { padding: [6, 6] });
  map.on('moveend', () => { nurseryView = { c: map.getCenter(), z: map.getZoom() }; });
  $$('[data-bed]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); bedSheet(a.dataset.bed, shell); }));
  bindBeli(document.getElementById('main'), () => renderNursery(shell)); bindOpnameCard(); bindPaksa(() => renderNursery(shell)); bindAjuan(() => renderNursery(shell));
}
function bedSheet(kode, shell) {
  const b = L.bed(kode); const ls = L.lotsIn(kode); const f = L.fill(kode), cap = b.kapasitas || 1300;
  const can = isRole('admin', 'nursery', 'crew'), gl = isRole('admin', 'nursery'); const pj = L.pinjamOf(kode);
  const hist = (S.bedengan_pinjam || []).filter(x => x.bedengan === kode).sort((a, c) => String(c.at).localeCompare(String(a.at)));
  const realRoom = jk => L.realBST(S.jenisMap[jk]?.tipe === 'pionir' ? 'BF' : 'BL').reduce((a, x) => a + Math.max(0, (x.kapasitas || 1300) - L.fill(x.kode)), 0);
  const ajB = ajuanBed(kode), pjAju = ajB.some(a => (a.jenis || []).includes('pinjam'));
  sheet(`<div class="stack"><div class="row between"><h2>${esc(kode)}</h2><span class="pill ${pj ? 's-warn' : 's-idle'}">${pj ? `Pinjam ${esc(pj.tahap)}` : esc(b.tahap) + (b.cluster === 'BF' ? ' Fastgrow' : b.cluster === 'BL' ? ' Lokal' : '')}</span></div>
    ${pj ? `<div class="alert warn">Bedengan ${esc(b.tahap)} ini <b>dipinjam sebagai ${esc(pj.tahap)}</b> sejak ${tgl(pj.mulai)} (${esc(pj.alasan || '-')}, oleh ${esc(nm(pj.oleh))}). Bibit di sini dihitung sebagai tahap ${esc(pj.tahap)}.${gl ? '' : ''}</div>${gl ? `<button class="btn ghost block" id="pjEnd">Kembalikan jadi ${esc(b.tahap)}</button>` : ''}` : pjAju ? '' : gl ? '<button class="btn ghost block" id="pjNew">Pinjam bedengan untuk tahap lain</button>' : ''}
    ${ajB.length ? `<div class="alert warn"><b>Menunggu persetujuan SPV / Suptend</b><br>${ajB.map(a => esc(a.judul)).join('<br>')}</div>` : ''}
    <div><div class="row between small"><span>Terisi</span><span class="mono">${fmt(f)} / ${fmt(cap)}${isRole('admin', 'nursery') ? ' <a href="#" id="capEd" class="small">Ubah kapasitas</a>' : ''}</span></div><div class="bar"><span style="width:${Math.min(100, f / cap * 100)}%"></span></div></div>
    ${ls.map(l => { const st = L.stage(l); return `<div class="sec"><div class="row between"><b>${esc(jn(l.jenis))}${l.sumber === 'beli' ? ' <span class="pill s-pend">Beli</span>' : l.sumber === 'tanpa_asal' ? ' <span class="pill s-idle">Tanpa asal</span>' : ''}</b>${st.aklim ? `<span class="pill s-warn">Aklimatisasi${st.left > 0 ? ' · ' + st.left + ' hari' : ' · hitung'}</span>` : st.ready ? '<span class="pill s-ok">Siap kirim</span>' : st.due ? '<span class="pill s-warn">Waktunya pindah</span>' : `<span class="pill s-idle">${st.left} hari lagi</span>`}</div><dl class="kv"><dt>Jumlah</dt><dd>${fmt(l.jumlah)}</dd>${l.sumber === 'beli' ? `<dt>Asal</dt><dd>Beli · ${esc(S.beli?.find(x => x.id === l.beli_id)?.pemasok || '')}</dd><dt>Datang</dt><dd>${tgl(l.tgl_sapih)}</dd>` : `<dt>Sapih</dt><dd>${tgl(l.tgl_sapih)}</dd>`}<dt>Masuk bedengan</dt><dd>${tgl(l.tgl_masuk)}</dd>${l.sumber === 'beli' ? '' : `<dt>Umur</dt><dd>${fmt(G.diffDays(G.today(), l.tgl_sapih) / 7, 1)} minggu</dd>`}</dl>${ajuanLot(l.id) ? '<p class="small" style="margin:0;color:var(--warn)"><b>Menunggu persetujuan.</b> Lot ini dikunci sampai pengajuan diputus.</p>' : can && !st.aklim ? `<div class="grid2"><button class="btn ghost sm" data-afk="${l.id}">Catat mati/afkir</button>${st.due ? `<button class="btn sm" data-move="${l.id}">Pindahkan</button>` : st.next && l.sumber !== 'beli' ? `<button class="btn ghost sm" data-mvpaksa="${l.id}" style="border-color:var(--warn);color:var(--warn)">Pindah paksa ke ${st.next === 'Pembesaran' ? 'Pembesaran' : 'BST'}</button>` : pj && pj.tahap === 'BST' && realRoom(l.jenis) > 0 ? `<button class="btn sm" data-mvreal="${l.id}">Pindah ke BST asli</button>` : '<span></span>'}</div>` : ''}</div>`; }).join('') || '<p class="muted small" style="margin:0">Bedengan kosong.</p>'}
    ${can && ['Pembesaran', 'BST'].includes(L.tahapOf(kode)) ? `<button class="btn block" id="fillBed">Isi bedengan ini</button>` : ''}
    ${can && ls.some(l => l.jumlah > 0 && !L.stage(l).aklim && !ajuanLot(l.id)) ? `<button class="btn ghost block" id="rapiBed">Pindah ke bedengan lain (se-cluster)</button>` : ''}
    ${can && ['Pembesaran', 'BST'].includes(L.tahapOf(kode)) ? `<button class="btn ghost block" id="taBed">Terima bibit tanpa catatan asal</button>` : ''}
    ${can && L.tahapOf(kode) === 'Penyapihan' ? `<form class="sec" id="nl"><h3>Lot baru (sapih ke polybag)</h3><div class="grid2"><label class="f" for="nlJ">Jenis<select id="nlJ">${S.jenisAktif.filter(j => j.tersedia !== false).map(j => `<option value="${j.kode}">${esc(j.nama)}</option>`).join('')}</select></label><label class="f" for="nlN">Jumlah bibit<input id="nlN" type="number" min="1" inputmode="numeric" value="${Math.max(0, Math.min(1200, cap - f))}"></label></div>${crewName()}<p class="note">Polybag kecil berkurang otomatis sesuai jumlah bibit.</p><p class="err" id="nlErr" hidden></p><button class="btn" type="submit">Tambah lot</button></form>` : ''}
    ${hist.length ? `<details class="sec"><summary class="small"><b>Riwayat pinjam bedengan (${hist.length})</b></summary><ul class="small" style="margin:6px 0 0;padding-left:18px">${hist.map(h => `<li>${tgl(h.mulai)} → ${h.selesai_at ? tgl(h.selesai_at) : 'sekarang'} · dipakai ${esc(h.tahap)} · ${esc(h.alasan || '-')} · ${esc(nm(h.oleh))}${h.selesai_at ? ` · dikembalikan ${esc(h.selesai_alasan || '')}${h.selesai_oleh ? ' oleh ' + esc(nm(h.selesai_oleh)) : ''}` : ''}</li>`).join('')}</ul></details>` : ''}
    <button class="btn ghost block" data-close>Tutup</button></div>`, (box, close) => {
    const fb = box.querySelector('#fillBed'); if (fb) fb.addEventListener('click', () => { close(); fillSheet(kode, shell); });
    const rb = box.querySelector('#rapiBed'); if (rb) rb.addEventListener('click', () => { close(); rapiSheet(kode, shell); });
    const ta = box.querySelector('#taBed'); if (ta) ta.addEventListener('click', () => { close(); tanpaAsalSheet(kode, shell); });
    const pn = box.querySelector('#pjNew'); if (pn) pn.addEventListener('click', () => { close(); pinjamSheet(b, shell); });
    const pe = box.querySelector('#pjEnd'); if (pe) pe.addEventListener('click', async () => {
      const ls2 = L.lotsIn(kode); if (!(await confirmSheet(`Kembalikan ${esc(kode)} menjadi bedengan ${esc(b.tahap)}?${ls2.length ? ` Masih ada ${fmt(L.fill(kode))} bibit di sini; tahapnya akan dihitung ulang sebagai ${esc(b.tahap)}.` : ''}`, 'Kembalikan'))) return;
      try { await upd('bedengan_pinjam', { id: pj.id }, { selesai_at: new Date().toISOString(), selesai_oleh: S.me.id, selesai_alasan: 'manual' }, { offline: false }); close(); toast(kode + ' kembali jadi ' + b.tahap + '.'); renderNursery(shell); } catch (x) { toast(x.net ? 'Butuh sinyal.' : x.message); }
    });
    box.querySelectorAll('[data-mvreal]').forEach(btn => btn.addEventListener('click', () => { close(); moveSheet(S.lot.find(x => x.id === btn.dataset.mvreal), shell, 'real'); }));
    const ce = box.querySelector('#capEd'); if (ce) ce.addEventListener('click', e => { e.preventDefault(); close(); capSheet(b, shell); });
    box.querySelectorAll('[data-afk]').forEach(btn => btn.addEventListener('click', () => { close(); afkirSheet(S.lot.find(x => x.id === btn.dataset.afk), shell); }));
    box.querySelectorAll('[data-move]').forEach(btn => btn.addEventListener('click', () => { close(); moveSheet(S.lot.find(x => x.id === btn.dataset.move), shell); }));
    box.querySelectorAll('[data-mvpaksa]').forEach(btn => btn.addEventListener('click', () => { close(); moveSheet(S.lot.find(x => x.id === btn.dataset.mvpaksa), shell, 'paksa'); }));
    const nl = box.querySelector('#nl'); if (nl) nl.addEventListener('submit', async e => {
      e.preventDefault(); const n = Number(box.querySelector('#nlN').value), j = box.querySelector('#nlJ').value, er = box.querySelector('#nlErr');
      const who = getCrew(box); if (!who) { er.textContent = 'Isi nama pencatat.'; er.hidden = false; return; }
      if (!(n > 0)) { er.textContent = 'Isi jumlah bibit.'; er.hidden = false; return; }
      if (n > cap - f) { er.textContent = `Bedengan hanya muat ${fmt(cap - f)} lagi.`; er.hidden = false; return; }
      let campur = null;
      if (ls.length && !ls.some(x => x.jenis === j)) { const empty = S.bedengan.some(x => L.tahapOf(x.kode) === 'Penyapihan' && x.status === 'aktif' && L.fill(x.kode) === 0); if (empty || f > cap / 2 || new Set(ls.map(x => x.jenis)).size >= 2) { campur = alasanCampur(box, er); if (!campur) { er.textContent = `${jn(j)} belum ada di bedengan ini. Jenis baru hanya boleh dicampur bila tidak ada bedengan kosong dan bedengan ini terisi ≤ ½. Jenis yang sudah ada di sini (${[...new Set(ls.map(x => jn(x.jenis)))].join(', ')}) boleh ditambah.` + CAMPUR_INFO; er.hidden = false; return; } } }
      const W = campur ? perekam() : langsung;
      const id = uid(); await W.ins('lot', { id, bedengan: kode, jenis: j, jumlah: n, tgl_sapih: G.today(), tgl_masuk: G.today(), created_by: S.me.id });
      await W.ins('lot_log', { lot_id: id, tipe: 'baru', n, ket: campur ? 'campur jenis: ' + campur : null, oleh: S.me.id, nama_pencatat: who });
      const pb = S.barang.find(x => x.nama === 'Polybag kecil'); if (pb && pb.stok != null) { await W.upd('barang', { nama: pb.nama }, { stok: Number(pb.stok) - n }); await W.ins('barang_tx', { barang: pb.nama, tipe: 'keluar', n, keperluan: 'Penyapihan', lokasi: 'Nursery ' + kode, oleh: S.me.id }); }
      if (campur) { await ajukan({ jenis: ['campur'], judul: `${kode}: lot baru ${jn(j)} ${fmt(n)} bibit dicampur dengan ${[...new Set(ls.map(x => jn(x.jenis)))].join(', ')}`, alasan: campur, who, bedengan: kode, rec: W }); close(); toastAju(); renderNursery(shell); return; }
      close(); toast(`Lot ${jn(j)} ${fmt(n)} bibit ditambahkan.`); renderNursery(shell);
    });
  });
}
// Bibit fisik ada di nursery tetapi tidak pernah tercatat (mis. sisa pembelian lama, sisa lapangan yang dikirim di luar aplikasi).
// Selalu diajukan ke SPV / Suptend; stok baru bertambah setelah disetujui. Lot ditandai sumber 'tanpa_asal'.
const ASAL = ['Sisa pembelian yang belum tercatat', 'Sisa dari lapangan (dikirim di luar aplikasi)', 'Lainnya'];
function tanpaAsalSheet(kode, shell) {
  if (activeOpname()) return toast('Stock opname sedang berjalan. Penambahan bibit dikunci sampai opname selesai.', 4000);
  const T = L.tahapOf(kode), cap = L.bed(kode)?.kapasitas || 1300, room = Math.max(0, cap - L.fill(kode)), ls = L.lotsIn(kode);
  sheet(`<form class="stack" id="ta"><h2>Terima bibit tanpa catatan asal · ${esc(kode)}</h2>
    <p class="small" style="margin:0">Untuk bibit yang ada secara fisik tetapi belum pernah tercatat di aplikasi. Diajukan dulu ke SPV atau Suptend; stok baru bertambah setelah disetujui.</p>
    <div class="grid2"><label class="f" for="taJ">Jenis<select id="taJ">${S.jenisAktif.map(j => `<option value="${j.kode}">${esc(j.nama)}</option>`).join('')}</select></label>
    <label class="f" for="taN">Jumlah bibit<input id="taN" type="number" min="1" inputmode="numeric"></label></div>
    <label class="f" for="taA">Kemungkinan asal<select id="taA">${ASAL.map(a => `<option>${esc(a)}</option>`).join('')}</select></label>
    <label class="f" for="taK">Keterangan <small>wajib</small><input id="taK" required placeholder="mis. sisa beli Agustus, ditemukan saat cek fisik"></label>
    ${T === 'BST' ? '<label class="row" style="gap:8px"><input type="checkbox" id="taS" checked> Bibit sudah siap tanam</label>' : ''}
    ${ls.some(x => x.jenis) ? `<p class="note" style="margin:0">Bedengan ini berisi ${esc([...new Set(ls.map(x => jn(x.jenis)))].join(', '))}. Bila jenisnya berbeda, pengajuan ini sekaligus tercatat sebagai campur jenis.</p>` : ''}
    <p class="small muted" style="margin:0">Sisa tempat di bedengan ini: ${fmt(room)} bibit.</p>${crewName()}<p class="err" id="taE" hidden></p>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Ajukan</button></div></form>`, (box, close) => {
    box.querySelector('#ta').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#taE'), j = box.querySelector('#taJ').value, n = Number(box.querySelector('#taN').value), asal = box.querySelector('#taA').value, ket = box.querySelector('#taK').value.trim(), who = getCrew(box);
      const bad = m => { er.textContent = m; er.hidden = false; };
      if (!who) return bad('Isi nama pencatat.');
      if (!(n > 0)) return bad('Isi jumlah bibit.');
      if (n > room) return bad(room ? `Bedengan hanya muat ${fmt(room)} lagi.` : 'Bedengan ini sudah penuh. Pilih bedengan lain, atau ubah kapasitasnya bila memang muat.');
      if (!ket) return bad('Isi keterangan.');
      const siap = T === 'BST' && box.querySelector('#taS')?.checked, d = G.durasiJenis(S.jenisMap[j]);
      const masuk = siap ? G.addDays(G.today(), -d.bst) : G.today(), sapih = G.addDays(masuk, -(d.sapih + d.besar));
      const campur = ls.length && !ls.some(x => x.jenis === j);
      const W = perekam(), id = uid(), alasan = `${asal}. ${ket}`;
      await W.ins('lot', { id, bedengan: kode, jenis: j, jumlah: n, tgl_sapih: sapih, tgl_masuk: masuk, sumber: 'tanpa_asal', created_by: S.me.id });
      await W.ins('lot_log', { lot_id: id, tipe: 'baru', n, ket: 'tanpa catatan asal: ' + alasan + (campur ? ' (campur jenis)' : ''), oleh: S.me.id, nama_pencatat: who });
      try { await ajukan({ jenis: ['tanpa_asal', ...(campur ? ['campur'] : [])], judul: `${kode}: terima ${jn(j)} ${fmt(n)} bibit tanpa catatan asal${campur ? ` (dicampur dengan ${[...new Set(ls.map(x => jn(x.jenis)))].join(', ')})` : ''}`, alasan, who, bedengan: kode, rec: W }); }
      catch (x) { return bad(x.message); }
      close(); toastAju(); renderNursery(shell);
    });
  });
}
// Rapikan stok: pindah bibit ke bedengan lain di cluster & tahap yang sama. Umur (tanggal masuk) tidak berubah.
function rapiSheet(kode, shell) {
  if (activeOpname()) return toast('Stock opname sedang berjalan. Pemindahan bibit dikunci sampai opname selesai.', 4000);
  const b = L.bed(kode), T = L.tahapOf(kode), pj = L.pinjamOf(kode);
  const ls = L.lotsIn(kode).filter(l => l.jumlah > 0 && !L.stage(l).aklim && !ajuanLot(l.id)).sort((a, c) => a.tgl_masuk.localeCompare(c.tgl_masuk));
  // tujuan: tahap sama; BST asli harus cluster sama (Fastgrow/Lokal), bedengan pinjaman boleh menerima
  const tuj = S.bedengan.filter(x => x.kode !== kode && x.status === 'aktif' && L.tahapOf(x.kode) === T && (T !== 'BST' || L.pinjamOf(x.kode) || pj || x.cluster === b.cluster))
    .map(x => ({ k: x.kode, room: (x.kapasitas || 1300) - L.fill(x.kode), isi: L.fill(x.kode) })).filter(x => x.room > 0)
    .sort((a, c) => (a.isi === 0 ? 0 : 1) - (c.isi === 0 ? 0 : 1) || a.k.localeCompare(c.k, undefined, { numeric: true }));
  if (!tuj.length) return toast(`Tidak ada bedengan ${T} lain${T === 'BST' ? ' di cluster yang sama' : ''} yang masih ada tempat.`, 3500);
  sheet(`<form class="stack" id="rp" novalidate><h2>Pindah dari ${esc(kode)}</h2><p class="small" style="margin:0">${esc(T)}${b.cluster === 'BF' ? ' Fastgrow' : b.cluster === 'BL' ? ' Lokal' : ''} · ${fmt(L.fill(kode))} bibit. Umur bibit <b>tidak berubah</b> (tanggal masuk tetap), jadi yang sudah siap kirim tetap siap kirim.</p>
    <label class="f" for="rpT">Bedengan tujuan<select id="rpT">${tuj.map(x => `<option value="${x.k}">${esc(x.k)} · ${x.isi ? `terisi ${fmt(x.isi)}, ` : 'kosong, '}muat ${fmt(x.room)}</option>`).join('')}</select></label>
    <p class="note" style="margin:0">Jumlah di catatan hanya perkiraan (polybag lebar × panjang). Isi jumlah <b>hasil hitung fisik</b> yang dipindah; boleh lebih dari catatan. Mati/afkir yang ditemukan saat pindah dicatat terpisah dan tidak ikut dipindah.</p>
    ${ls.map((l, i) => `<div class="sec" data-rl="${i}"><div class="row between"><b>${esc(jn(l.jenis))}</b><span class="small muted">catatan ${fmt(l.jumlah)} · masuk ${tgl(l.tgl_masuk)}</span></div>
      <div class="grid2" style="grid-template-columns:1fr 1fr 1fr"><label class="f">Dipindah<input type="number" min="0" inputmode="numeric" data-ri="${i}" aria-label="Dipindah ${esc(jn(l.jenis))}"></label><label class="f">Mati<input type="number" min="0" inputmode="numeric" data-rm="${i}" placeholder="0"></label><label class="f">Afkir<input type="number" min="0" inputmode="numeric" data-ra="${i}" placeholder="0"></label></div>
      <p class="small" data-rs="${i}" style="margin:4px 0 0"></p>
      <label style="display:flex;gap:10px;align-items:center;font-weight:600" data-rkw="${i}" hidden><input type="checkbox" data-rk="${i}" style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span data-rkt="${i}"></span></label></div>`).join('')}
    <label class="f" for="rpC" id="rpCW" hidden>Catatan selisih hitung <small>wajib</small><input id="rpC" placeholder="mis. hitungan awal perkiraan polybag lebar × panjang"></label>
    <div class="row between"><button type="button" class="btn ghost sm" id="rpAll">Isi sesuai catatan</button><b id="rpSum"></b></div>
    <p class="note" style="margin:0">Mati/afkir, selisih hitung, dan pindah paksa <b>diajukan dulu</b> ke SPV atau Suptend; stok baru berubah setelah disetujui.</p>${crewName()}<p class="err" id="rpE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Pindahkan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s), inp = [...box.querySelectorAll('[data-ri]')], room = () => tuj.find(x => x.k === q('#rpT').value).room;
    const num = el => Math.max(0, Math.round(Number(el.value)) || 0);
    const rec = i => { const l = ls[i], n = num(inp[i]), m = num(box.querySelector(`[data-rm="${i}"]`)), a = num(box.querySelector(`[data-ra="${i}"]`)), all = n + m + a, d = l.jumlah - all, kos = d > 0 && all > 0 && box.querySelector(`[data-rk="${i}"]`).checked; return { l, n, m, a, all, d, lebih: d < 0, kos }; };
    const tot = () => inp.reduce((a, x, i) => a + rec(i).n, 0);
    const show = () => {
      let sel = false;
      ls.forEach((l, i) => { const r = rec(i); box.querySelector(`[data-rs="${i}"]`).innerHTML = r.lebih ? `<b style="color:var(--warn)">Lebih ${fmt(-r.d)}</b> dari catatan ${fmt(l.jumlah)} (dicatat sebagai selisih hitung)` : r.all ? `Tersisa di ${esc(kode)} <b>${fmt(r.d)}</b>` : '';
        const kw = box.querySelector(`[data-rkw="${i}"]`); kw.hidden = !(r.d > 0 && r.all > 0); box.querySelector(`[data-rkt="${i}"]`).textContent = `Sisa ${fmt(r.d)} tidak ada fisiknya (selisih hitung, lot ini jadi 0)`;
        if (r.lebih || r.kos) sel = true; });
      q('#rpCW').hidden = !sel; q('#rpSum').textContent = `Dipindah ${fmt(tot())} · muat ${fmt(room())}`;
    };
    const fill = () => { let r = room(); inp.forEach((x, i) => { const k = Math.min(ls[i].jumlah, r); x.value = k; r -= k; }); show(); };
    fill(); q('#rpT').addEventListener('change', fill); q('#rpAll').addEventListener('click', fill); box.querySelectorAll('[data-ri],[data-rm],[data-ra],[data-rk]').forEach(x => x.addEventListener('input', show));
    q('#rp').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#rpE'), fail = m => { er.textContent = m; er.hidden = false; };
      const to = q('#rpT').value, who = getCrew(box); if (!who) return fail('Isi nama pencatat.');
      const R = ls.map((l, i) => rec(i)), cat = q('#rpC').value.trim();
      const mm = R.find(r => r.m + r.a > r.l.jumlah); if (mm) return fail(`${jn(mm.l.jenis)}: mati + afkir melebihi catatan ${fmt(mm.l.jumlah)}.`);
      if (!tot() && !R.some(r => r.m || r.a)) return fail('Isi jumlah yang dipindah.'); if (tot() > room()) return fail(`${to} hanya muat ${fmt(room())} lagi.`);
      if (R.some(r => r.lebih || r.kos) && !cat) return fail('Isi catatan selisih hitung.');
      const bt = q('button[type=submit]'); bt.disabled = true;
      const aju = R.some(r => r.m || r.a || r.lebih || r.kos), W = aju ? perekam() : langsung;
      try {
        for (const r of R) {
          const { l, n, m, a, all, lebih, kos } = r; if (!all) continue;
          if (m) await W.ins('lot_log', { lot_id: l.id, tipe: 'mati', n: m, ket: 'saat pindah ke ' + to, oleh: S.me.id, nama_pencatat: who });
          if (a) await W.ins('lot_log', { lot_id: l.id, tipe: 'afkir', n: a, ket: 'saat pindah ke ' + to, oleh: S.me.id, nama_pencatat: who });
          if (lebih) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: all - l.jumlah, ket: 'selisih hitung saat pindah (lebih): ' + cat, oleh: S.me.id, nama_pencatat: who });
          if (kos) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: -(l.jumlah - all), ket: 'selisih hitung saat pindah (kurang): ' + cat, oleh: S.me.id, nama_pencatat: who });
          if (!n) { await W.upd('lot', { id: l.id }, { jumlah: lebih || kos ? 0 : l.jumlah - all }); continue; }
          // gabung ke lot di tujuan bila jenis, tanggal masuk, tanggal sapih, dan sumbernya sama
          const same = S.lot.find(y => y.bedengan === to && y.jumlah > 0 && y.jenis === l.jenis && y.tgl_masuk === l.tgl_masuk && y.tgl_sapih === l.tgl_sapih && (y.sumber || 'mandiri') === (l.sumber || 'mandiri'));
          let tid;
          if (same) { tid = same.id; await W.upd('lot', { id: same.id }, { jumlah: same.jumlah + n }); }
          else { tid = uid(); await W.ins('lot', { id: tid, bedengan: to, jenis: l.jenis, jumlah: n, tgl_sapih: l.tgl_sapih, tgl_masuk: l.tgl_masuk, sumber: l.sumber || 'mandiri', beli_id: l.beli_id || null, created_by: S.me.id }); }
          await W.ins('lot_log', { lot_id: tid, tipe: 'pindah_masuk', n, ket: 'rapikan stok, dari ' + kode, oleh: S.me.id, nama_pencatat: who });
          await W.upd('lot', { id: l.id }, { jumlah: lebih || kos ? 0 : l.jumlah - all });
          await W.ins('lot_log', { lot_id: l.id, tipe: 'pindah_keluar', n, ket: 'rapikan stok, ke ' + to, oleh: S.me.id, nama_pencatat: who });
        }
        if (aju) { const md0 = R.reduce((s, r) => s + r.m + r.a, 0); await ajukan({ jenis: [...(md0 ? ['mati'] : []), ...(R.some(r => r.lebih || r.kos) ? ['selisih'] : [])], judul: `${kode} → ${to}: pindah ${fmt(tot())} bibit${md0 ? `, mati/afkir ${fmt(md0)}` : ''}${R.some(r => r.lebih || r.kos) ? ', selisih hitung' : ''}`, alasan: cat || null, who, bedengan: kode, rec: W }); close(); toastAju(); renderNursery(shell); return; }
        const md = R.reduce((s, r) => s + r.m + r.a, 0); close(); toast(`${fmt(tot())} bibit dipindah ${kode} → ${to}.${md ? ` Mati/afkir ${fmt(md)} tercatat.` : ''}`, 3500); renderNursery(shell);
      } catch (x) { bt.disabled = false; fail(x.message); }
    });
  });
}
function afkirSheet(l, shell) {
  if (ajuanLot(l.id)) return toast('Lot ini sedang menunggu persetujuan SPV / Suptend.', 3500);
  sheet(`<form class="stack" id="af"><h2>Mati / afkir · ${esc(l.bedengan)}</h2><p class="small" style="margin:0">${esc(jn(l.jenis))}, ${fmt(l.jumlah)} bibit</p><div class="grid2"><label class="f" for="afN">Jumlah<input id="afN" type="number" min="1" max="${l.jumlah}" inputmode="numeric"></label><label class="f" for="afT">Alasan<select id="afT"><option value="mati">Mati</option><option value="afkir">Afkir</option></select></label></div><label class="f" for="afK">Keterangan<input id="afK" placeholder="mis. busuk akar, patah, kerdil"></label><p class="note" style="margin:0">Diajukan dulu ke SPV atau Suptend; stok baru berkurang setelah disetujui.</p>${crewName()}<p class="err" id="afE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Ajukan</button></div></form>`, (box, close) => {
    box.querySelector('#af').addEventListener('submit', async e => {
      e.preventDefault(); const n = Number(box.querySelector('#afN').value), t = box.querySelector('#afT').value, who = getCrew(box), er = box.querySelector('#afE');
      if (!who) { er.textContent = 'Isi nama pencatat.'; er.hidden = false; return; }
      if (!(n > 0) || n > l.jumlah) { er.textContent = `Isi jumlah 1–${fmt(l.jumlah)}.`; er.hidden = false; return; }
      const ket = box.querySelector('#afK').value.trim(), W = perekam(); await W.upd('lot', { id: l.id }, { jumlah: l.jumlah - n }); await W.ins('lot_log', { lot_id: l.id, tipe: t, n, ket: ket || null, oleh: S.me.id, nama_pencatat: who });
      await ajukan({ jenis: ['mati'], judul: `${l.bedengan}: ${t === 'mati' ? 'mati' : 'afkir'} ${fmt(n)} ${jn(l.jenis)}`, alasan: ket || null, who, bedengan: l.bedengan, rec: W });
      close(); toastAju(); renderNursery(shell);
    });
  });
}
// bedengan pinjaman berakhir otomatis hanya bila sudah pernah diisi sejak disetujui lalu kosong lagi (bukan di hari disetujui).
// Yang belum pernah diisi tetap dipinjam sampai GL Nursery mengembalikannya.
let akBusy = false;
function autoKembali() {
  if (akBusy || !isRole('admin', 'nursery', 'crew')) return;
  const due = (S.bedengan_pinjam || []).filter(p => !p.selesai_at && p.mulai < G.today() && G.tglWIB(p.at) < G.today() && L.fill(p.bedengan) === 0 && L.pinjamDipakai(p)); if (!due.length) return;
  akBusy = true; Promise.all(due.map(p => upd('bedengan_pinjam', { id: p.id }, { selesai_at: new Date().toISOString(), selesai_alasan: 'kosong (otomatis)' }).catch(() => {}))).finally(() => { akBusy = false; });
}
function pinjamCard() {
  const act = (S.bedengan_pinjam || []).filter(p => !p.selesai_at).sort((a, b) => a.bedengan.localeCompare(b.bedengan)); if (!act.length) return '';
  const room = c => L.realBST(c).reduce((a, x) => a + Math.max(0, (x.kapasitas || 1300) - L.fill(x.kode)), 0);
  const bst = act.filter(p => p.tahap === 'BST'); const rF = room('BF'), rL = room('BL');
  const tot = act.reduce((a, p) => a + L.fill(p.bedengan), 0);
  return `<div class="card stack"><div class="row between"><h2>Bedengan dipinjam (${act.length})</h2><span class="small muted">${fmt(tot)} bibit</span></div>
    ${bst.length && (rF > 0 || rL > 0) ? `<div class="alert">BST asli ada tempat: Fastgrow ${fmt(rF)}, Lokal ${fmt(rL)} bibit. Pindahkan bibit dari bedengan pinjaman (buka bedengan → <b>Pindah ke BST asli</b>).</div>` : ''}
    <div class="list">${act.map(p => { const b = S.bedMap[p.bedengan]; return `<a class="item" href="#" data-bed="${esc(p.bedengan)}"><span class="tagid">${esc(p.bedengan)}</span><div class="grow"><b>${esc(b?.tahap || '')} → dipakai ${esc(p.tahap)}</b><span>sejak ${tgl(p.mulai)} · ${L.pinjamDipakai(p) ? fmt(L.fill(p.bedengan)) + ' bibit' : '<b>belum diisi</b>'} · ${esc(p.alasan || '')}</span></div></a>`; }).join('')}</div></div>`;
}
// Isi bedengan Pembesaran/BST hanya dari asal yang jelas: tahap sebelumnya, bedengan setahap lain, atau pembelian
function fillSheet(kode, shell) {
  if (activeOpname()) return toast('Stock opname sedang berjalan. Pemindahan bibit dikunci sampai opname selesai.', 4000);
  const b = L.bed(kode), T = L.tahapOf(kode), prev = T === 'BST' ? 'Pembesaran' : 'Penyapihan', pj = L.pinjamOf(kode);
  const cap = b.kapasitas || 1300, room = cap - L.fill(kode);
  // BST asli: Fastgrow hanya pionir, Lokal hanya lokal/MPTS; bedengan pinjaman menerima keduanya
  const tipeOk = l => T !== 'BST' || pj || (b.cluster === 'BF') === (S.jenisMap[l.jenis]?.tipe === 'pionir');
  const src = l => l.jumlah > 0 && l.bedengan !== kode && !L.stage(l).aklim && tipeOk(l) && !ajuanLot(l.id);
  const dariPrev = S.lot.filter(l => src(l) && L.tahapOf(l.bedengan) === prev).sort((a, c) => (L.stage(c).due - L.stage(a).due) || a.bedengan.localeCompare(c.bedengan));
  const dariSama = S.lot.filter(l => src(l) && L.tahapOf(l.bedengan) === T).sort((a, c) => a.bedengan.localeCompare(c.bedengan));
  const row = (l, k) => { const st = L.stage(l); return `<option value="${l.id}" data-k="${k}">${esc(l.bedengan)} · ${esc(jn(l.jenis))} · ${fmt(l.jumlah)}${k === 'prev' ? (st.due ? ' · sudah waktunya' : ` · belum waktunya (${st.left} hari lagi)`) : ` · masuk ${tgl(l.tgl_masuk)}`}</option>`; };
  let mode = dariPrev.length ? 'prev' : 'sama';
  const opts = () => (mode === 'prev' ? dariPrev : dariSama).map(l => row(l, mode)).join('');
  sheet(`<form class="stack" id="fs"><h2>Isi ${esc(kode)}</h2><p class="small" style="margin:0">${esc(T)}${pj ? ' (pinjaman)' : ''} · terisi ${fmt(L.fill(kode))} / ${fmt(cap)} · sisa tempat <b>${fmt(room)}</b></p>
    <div class="seg" role="group" aria-label="Asal bibit"><button type="button" data-m="prev" class="${mode === 'prev' ? 'on' : ''}">Dari ${prev.toLowerCase()}</button><button type="button" data-m="sama" class="${mode === 'sama' ? 'on' : ''}">Dari ${T === 'BST' ? 'BST' : 'pembesaran'} lain</button>${T === 'BST' ? '<button type="button" data-m="beli">Pembelian</button>' : ''}</div>
    <div id="fsBody"><label class="f" for="fsL">Lot asal<select id="fsL">${opts()}</select></label><p class="note" id="fsNone" hidden></p>
      <label class="f" for="fsN">Jumlah dipindah <small>hasil hitung fisik, boleh lebih dari catatan</small><input id="fsN" type="number" min="1" inputmode="numeric"></label>
      <div class="grid2"><label class="f" for="fsMt">Mati saat pindah<input id="fsMt" type="number" min="0" inputmode="numeric" placeholder="0"></label><label class="f" for="fsAf">Afkir saat pindah<input id="fsAf" type="number" min="0" inputmode="numeric" placeholder="0"></label></div>
      <label class="f" for="fsA" id="fsAW" hidden>Alasan pindah lebih awal <small>wajib · perlu persetujuan SPV atau Suptend</small><input id="fsA" placeholder="mis. bibit sudah cukup tinggi, pembesaran penuh"></label>
      <div id="fsSel" class="sec" hidden><label style="display:flex;gap:10px;align-items:center;font-weight:600" id="fsSisaW"><input type="checkbox" id="fsSisa" style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span id="fsSisaT"></span></label>
        <label class="f" for="fsC">Catatan selisih <small>wajib</small><input id="fsC" placeholder="mis. toleransi hitungan"></label></div>
      <p class="note" style="margin:0">Mati/afkir, selisih hitung, dan pindah paksa <b>diajukan dulu</b> ke SPV atau Suptend; stok baru berubah setelah disetujui.</p>${crewName()}<p class="note" id="fsInfo" style="margin:0"></p></div>
    <div id="fsBeli" hidden><p class="small" style="margin:0">Bibit beli masuk lewat kartu <b>Bibit beli</b> di halaman Nursery: terima kiriman pemasok (foto bukti), aklimatisasi ${G.RULE.aklim} hari, lalu hitung. Bedengan BST tujuan dipilih di sana.</p></div>
    <p class="err" id="fsE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit" id="fsOk">Pindahkan</button></div></form>`, (box, close) => {
    const q = s => box.querySelector(s);
    const sync = () => {
      const beli = mode === 'beli'; q('#fsBody').hidden = beli; q('#fsBeli').hidden = !beli; q('#fsOk').hidden = beli;
      if (beli) return; const list = mode === 'prev' ? dariPrev : dariSama; q('#fsNone').hidden = !!list.length; q('#fsNone').textContent = `Tidak ada lot ${mode === 'prev' ? prev.toLowerCase() : 'di bedengan ' + T + ' lain'} yang cocok untuk bedengan ini.`; q('#fsOk').disabled = !list.length;
      const l = S.lot.find(x => x.id === q('#fsL').value); if (!l) { q('#fsAW').hidden = true; q('#fsInfo').textContent = ''; return; }
      const early = mode === 'prev' && !L.stage(l).due; q('#fsAW').hidden = !early; q('#fsOk').textContent = early ? 'Ajukan izin' : 'Pindahkan';
      if (!q('#fsN').value) q('#fsN').value = Math.max(0, Math.min(l.jumlah, room));
      const n = Math.round(Number(q('#fsN').value) || 0), d = l.jumlah - n - (Math.max(0, Math.round(Number(q('#fsMt').value)) || 0)) - (Math.max(0, Math.round(Number(q('#fsAf').value)) || 0)); q('#fsSel').hidden = !(n > 0 && d !== 0); q('#fsSisaW').hidden = d <= 0;
      q('#fsSisaT').textContent = d > 0 ? `Sisa ${fmt(d)} di ${l.bedengan} tidak ada fisiknya (selisih hitung, lot asal jadi 0)` : ''; if (d < 0) q('#fsSel').querySelector('small').textContent = `wajib · fisik lebih ${fmt(-d)} dari catatan`;
      q('#fsInfo').textContent = mode === 'prev' ? `Umur ${T === 'BST' ? 'BST' : 'pembesaran'} mulai dihitung hari ini.` : `Tanggal masuk tetap ${tgl(l.tgl_masuk)}, umur tidak mundur.`;
    };
    box.querySelectorAll('[data-m]').forEach(x => x.addEventListener('click', () => { mode = x.dataset.m; box.querySelectorAll('[data-m]').forEach(y => y.classList.toggle('on', y === x)); if (mode !== 'beli') { q('#fsL').innerHTML = opts(); q('#fsN').value = ''; } sync(); }));
    q('#fsL').addEventListener('change', () => { q('#fsN').value = ''; sync(); }); q('#fsN').addEventListener('input', sync); q('#fsMt').addEventListener('input', sync); q('#fsAf').addEventListener('input', sync); sync();
    q('#fs').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#fsE'), fail = m => { er.textContent = m; er.hidden = false; };
      const l = S.lot.find(x => x.id === q('#fsL').value); if (!l) return fail('Pilih lot asal.');
      const n = Math.round(Number(q('#fsN').value)); const who = getCrew(box); if (!who) return fail('Isi nama pencatat.');
      if (!(n > 0)) return fail('Isi jumlah.'); if (n > room) return fail(`Bedengan ini hanya muat ${fmt(room)} lagi.`);
      const mt = Math.max(0, Math.round(Number(q('#fsMt').value)) || 0), af = Math.max(0, Math.round(Number(q('#fsAf').value)) || 0), all = n + mt + af;
      if (mt + af > l.jumlah) return fail(`Mati + afkir melebihi catatan ${fmt(l.jumlah)}.`);
      const lebih = all > l.jumlah, buang = all < l.jumlah && q('#fsSisa').checked, cat = q('#fsC').value.trim();
      if ((lebih || buang) && !cat) return fail(lebih ? `Fisik ${fmt(all - l.jumlah)} lebih banyak dari catatan lot asal. Isi catatan selisihnya.` : 'Isi catatan selisih untuk sisa yang tidak ada fisiknya.');
      const early = mode === 'prev' && !L.stage(l).due, alasan = q('#fsA').value.trim(); if (early && !alasan) return fail('Isi alasan memindah lebih awal.');
      let campur = null; const ls = L.lotsIn(kode); if (ls.length && !ls.some(x => x.jenis === l.jenis)) { const empty = (T === 'BST' ? L.realBST(b.cluster) : S.bedengan.filter(x => L.tahapOf(x.kode) === T)).some(x => x.status === 'aktif' && x.kode !== kode && L.fill(x.kode) === 0); if (empty || L.fill(kode) > cap / 2 || new Set(ls.map(x => x.jenis)).size >= 2) { campur = alasanCampur(box, er); if (!campur) return fail(`${jn(l.jenis)} belum ada di bedengan ini. Jenis baru hanya boleh dicampur bila tidak ada bedengan kosong dan bedengan ini terisi ≤ ½.` + CAMPUR_INFO); } }
      q('#fsOk').disabled = true;
      // pembesaran → BST sebelum waktunya: perlu izin SPV atau Suptend
      // pindah sebelum waktunya, mati/afkir, atau selisih hitung: diajukan dulu ke SPV atau Suptend
      const aju = early || mt || af || lebih || buang || campur, W = aju ? perekam() : langsung;
      try {
        const id = uid(); const ket = 'dari ' + l.bedengan + (early ? ` (lebih awal ${L.stage(l).left} hari: ${alasan})` : '');
        await W.ins('lot', { id, bedengan: kode, jenis: l.jenis, jumlah: n, tgl_sapih: l.tgl_sapih, tgl_masuk: mode === 'prev' ? G.today() : l.tgl_masuk, sumber: l.sumber || 'mandiri', beli_id: l.beli_id || null, created_by: S.me.id });
        await W.ins('lot_log', { lot_id: id, tipe: 'pindah_masuk', n, ket, oleh: S.me.id, nama_pencatat: who });
        if (mt) await W.ins('lot_log', { lot_id: l.id, tipe: 'mati', n: mt, ket: 'saat pindah ke ' + kode, oleh: S.me.id, nama_pencatat: who });
        if (af) await W.ins('lot_log', { lot_id: l.id, tipe: 'afkir', n: af, ket: 'saat pindah ke ' + kode, oleh: S.me.id, nama_pencatat: who });
        if (lebih) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: all - l.jumlah, ket: 'selisih hitung saat pindah (lebih): ' + cat, oleh: S.me.id, nama_pencatat: who });
        if (buang) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: -(l.jumlah - all), ket: 'selisih hitung saat pindah (kurang): ' + cat, oleh: S.me.id, nama_pencatat: who });
        await W.upd('lot', { id: l.id }, { jumlah: lebih || buang ? 0 : l.jumlah - all });
        await W.ins('lot_log', { lot_id: l.id, tipe: 'pindah_keluar', n, ket: 'ke ' + kode + (early ? ` (lebih awal: ${alasan})` : '') + ((lebih || buang) && cat ? ' · ' + cat : ''), oleh: S.me.id, nama_pencatat: who });
        if (aju) { await ajukan({ jenis: [...(early ? ['paksa'] : []), ...(mt || af ? ['mati'] : []), ...(lebih || buang ? ['selisih'] : []), ...(campur ? ['campur'] : [])], judul: `${l.bedengan} → ${kode}: ${fmt(n)} ${jn(l.jenis)}${campur ? ' (dicampur)' : ''}${early ? ` (${L.stage(l).left} hari lebih awal)` : ''}${mt || af ? `, mati ${fmt(mt)} afkir ${fmt(af)}` : ''}${lebih ? `, lebih ${fmt(all - l.jumlah)}` : buang ? `, kurang ${fmt(l.jumlah - all)}` : ''}`, alasan: [alasan, cat, campur && 'campur jenis: ' + campur].filter(Boolean).join(' · ') || null, who, bedengan: kode, rec: W }); close(); toastAju(); renderNursery(shell); return; }
        close(); toast(`${fmt(n)} ${jn(l.jenis)} dipindah dari ${l.bedengan} ke ${kode}.`); renderNursery(shell);
      } catch (x) { q('#fsOk').disabled = false; fail(x.message); }
    });
  });
}
// GL Nursery: pinjam bedengan untuk tahap lain (diajukan ke SPV / Suptend)
function pinjamSheet(b, shell) {
  const opts = ['Penyapihan', 'Pembesaran', 'BST'].filter(t => t !== b.tahap);
  sheet(`<form class="stack" id="pjf"><h2>Pinjam ${esc(b.kode)}</h2><p class="small" style="margin:0">Bedengan ${esc(b.tahap)} ini dipakai sementara untuk tahap lain. Diajukan dulu ke SPV atau Suptend; bedengan baru dihitung sebagai tahap pinjaman setelah disetujui.</p>
    <label class="f" for="pjT">Dipakai sebagai<select id="pjT">${opts.map(t => `<option ${t === 'BST' ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="grid2"><label class="f" for="pjM">Mulai<input id="pjM" type="date" value="${G.today()}" max="${G.today()}" required></label><label class="f" for="pjA">Alasan<input id="pjA" value="BST penuh"></label></div>
    <p class="note" style="margin:0">Bibit di bedengan ini langsung dihitung sesuai tahap pinjaman (BST: siap kirim sesuai durasi BST jenisnya setelah tanggal masuk). Saat kirim bibit, bedengan pinjaman diambil lebih dulu. Setelah diisi lalu kosong lagi, pinjaman berakhir otomatis. Bila belum pernah diisi, pinjaman tetap berlaku sampai dikembalikan.</p>
    <p class="err" id="pjE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Ajukan</button></div></form>`, (box, close) => {
    box.querySelector('#pjf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#pjE'), bt = box.querySelector('button[type=submit]'); bt.disabled = true;
      const tahap = box.querySelector('#pjT').value, mulai = box.querySelector('#pjM').value || G.today(), alasan = box.querySelector('#pjA').value.trim() || null;
      try {
        const W = perekam(); await W.ins('bedengan_pinjam', { id: uid(), bedengan: b.kode, tahap, mulai, alasan, oleh: S.me.id });
        await ajukan({ jenis: ['pinjam'], judul: `${b.kode} (${b.tahap}) dipinjam sebagai ${tahap} mulai ${tgl(mulai)}`, alasan, who: S.me.nama, bedengan: b.kode, rec: W });
        close(); toastAju(); renderNursery(shell);
      } catch (x) { bt.disabled = false; er.textContent = x.net ? 'Butuh sinyal.' : x.message; er.hidden = false; }
    });
  });
}
// GL Nursery / admin: ubah kapasitas bedengan (satu bedengan atau satu cluster sekaligus)
function capSheet(b, shell) {
  const CLN = { SP: 'Penyapihan', PB: 'Pembesaran', BF: 'BST Fastgrow', BL: 'BST Lokal' };
  const same = S.bedengan.filter(x => x.status === 'aktif' && x.cluster === b.cluster);
  sheet(`<form class="stack" id="cpf"><h2>Kapasitas ${esc(b.kode)}</h2>
    <label class="f" for="cpN">Kapasitas (bibit)<input id="cpN" type="number" min="1" max="20000" inputmode="numeric" value="${b.kapasitas || 1300}" required></label>
    <label style="display:flex;gap:10px;align-items:center;font-weight:600"><input type="checkbox" id="cpAll" style="width:22px;height:22px;min-height:0;flex:none;margin:0;padding:0"> Terapkan ke semua bedengan ${esc(CLN[b.cluster] || b.cluster)} (${same.length})</label>
    <p class="small muted" style="margin:0">Terisi sekarang ${fmt(L.fill(b.kode))} bibit. Kapasitas dipakai untuk bar persen isi, saran bedengan tujuan pindah tahap, dan batas penerimaan bibit.</p>
    <p class="err" id="cpE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    box.querySelector('#cpf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#cpE'); const n = Math.round(Number(box.querySelector('#cpN').value));
      const kode = box.querySelector('#cpAll').checked ? same.map(x => x.kode) : [b.kode];
      if (!(n >= 1 && n <= 20000)) { er.textContent = 'Kapasitas tidak valid.'; er.hidden = false; return; }
      const over = kode.filter(k => L.fill(k) > n);
      if (over.length && !(await confirmSheet(`Isi sekarang melebihi ${fmt(n)} di ${over.join(', ')}. Tetap simpan?`))) return;
      const btn = box.querySelector('button[type=submit]'); btn.disabled = true;
      try { await SB.rpc('set_kapasitas', { p_kode: kode, p_n: n }); S.bedengan.forEach(x => { if (kode.includes(x.kode)) x.kapasitas = n; }); await loadAll().catch(() => {}); close(); toast(`Kapasitas ${kode.length > 1 ? kode.length + ' bedengan' : b.kode} jadi ${fmt(n)}.`); renderNursery(shell); }
      catch (x) { btn.disabled = false; er.textContent = x.net ? 'Ubah kapasitas butuh sinyal.' : x.message; er.hidden = false; }
    });
  });
}
function moveSheet(l, shell, mode) {
  if (ajuanLot(l.id)) return toast('Lot ini sedang menunggu persetujuan SPV / Suptend.', 3500);
  if (activeOpname()) return toast('Stock opname sedang berjalan. Pindah tahap dikunci sampai opname selesai.', 4000);
  const st = L.stage(l), cl = S.jenisMap[l.jenis]?.tipe === 'pionir' ? 'BF' : 'BL';
  // bedengan tujuan yang sah: tahap berikutnya (BST sesuai golongan jenis + bedengan pinjaman BST)
  const targets = (mode === 'real' ? L.realBST(cl) : st.next === 'Pembesaran' ? S.bedengan.filter(b => L.tahapOf(b.kode) === 'Pembesaran') : [...L.realBST(st.next || cl), ...L.pinjamBST()])
    .filter(b => b.status === 'aktif' && b.kode !== l.bedengan).sort((a, b) => a.kode.localeCompare(b.kode));
  const capOf = b => b.kapasitas || 1300, roomOf = b => capOf(b) - L.fill(b.kode);
  const label = b => { const js = [...new Set(L.lotsIn(b.kode).map(x => jn(x.jenis)))]; return `${b.kode}${L.pinjamOf(b.kode) ? ' (pinjaman)' : ''} · sisa ${fmt(Math.max(0, roomOf(b)))} · ${js.length ? js.join(', ') : 'kosong'}`; };
  const opt = sel => `<option value="">— pilih bedengan —</option>${targets.map(b => `<option value="${b.kode}" ${b.kode === sel ? 'selected' : ''} ${roomOf(b) <= 0 ? 'disabled' : ''}>${esc(label(b))}</option>`).join('')}`;
  const sg = L.suggestTargets(l, mode);
  const rowH = (bed = '', n = '') => `<div class="grid2 mvrow" style="grid-template-columns:1fr 110px auto;align-items:end"><label class="f">Bedengan tujuan<select class="mvB">${opt(bed)}</select></label><label class="f">Jumlah<input class="mvN" type="number" min="1" inputmode="numeric" value="${n}"></label><button type="button" class="btn ghost sm mvDel" aria-label="Hapus baris">✕</button></div>`;
  const toLbl = mode === 'real' ? 'BST asli' : st.next === 'Pembesaran' ? 'Pembesaran' : 'BST';
  const paksa = mode === 'paksa';
  sheet(`<form class="stack" id="mv"><h2>${paksa ? 'Pindah paksa' : 'Pindah'} ke ${toLbl} · ${esc(l.bedengan)}</h2><p class="small" style="margin:0">${esc(jn(l.jenis))} <b>${fmt(l.jumlah)}</b> bibit${mode === 'real' ? ' · umur BST tetap dari tanggal masuk semula' : ''}</p>
    ${paksa ? `<div class="alert warn">Belum waktunya pindah: umur ${esc(st.tahap.toLowerCase())} kurang <b>${fmt(st.left)} hari</b>. Pemindahan <b>diajukan dulu</b> ke SPV atau Suptend dan baru berlaku setelah disetujui. Umur di ${toLbl} dihitung sejak tanggal pengajuan.</div>` : ''}
    <p class="note" style="margin:0">Pilih sendiri bedengan tujuan dan jumlahnya. Isian awal hanya saran aplikasi${sg.plan.length ? '' : ' (tidak ada saran yang muat)'}. Boleh dibagi ke beberapa bedengan; sisa yang tidak dipindah tetap di ${esc(l.bedengan)}.</p>
    <div id="mvRows">${(sg.plan.length ? sg.plan : [{ bed: '', n: '' }]).map(x => rowH(x.bed, x.n)).join('')}</div>
    <button type="button" class="btn ghost sm" id="mvAdd">+ Bedengan tujuan lain</button>
    <div class="sec"><h3 style="margin:0 0 6px">Mati / afkir saat dipindah</h3><div class="grid2"><label class="f" for="mvMati">Mati<input id="mvMati" type="number" min="0" inputmode="numeric" placeholder="0"></label><label class="f" for="mvAfk">Afkir<input id="mvAfk" type="number" min="0" inputmode="numeric" placeholder="0"></label></div><p class="note" style="margin:4px 0 0">Bibit yang mati atau diafkir saat dipindah dicatat dari ${esc(l.bedengan)} dan tidak ikut dipindah.</p></div>
    ${mode === 'paksa' ? `<label class="f" for="mvP">Catatan pindah paksa <small>wajib</small><input id="mvP" placeholder="mis. kebutuhan bibit mendesak, bedengan asal dibongkar"></label>` : ''}
    <p class="small" id="mvSum" style="margin:0"></p>
    <div id="mvSel" class="sec" hidden><label style="display:flex;gap:10px;align-items:center;font-weight:600" id="mvSisaW"><input type="checkbox" id="mvSisa" style="width:22px;height:22px;min-height:0;flex:none;margin:0"> <span id="mvSisaT"></span></label>
      <label class="f" for="mvC">Catatan selisih <small id="mvCW">wajib</small><input id="mvC" placeholder="mis. toleransi hitungan, polybag kosong"></label></div><p class="note" style="margin:0">Mati/afkir, selisih hitung, dan pindah paksa <b>diajukan dulu</b> ke SPV atau Suptend; stok baru berubah setelah disetujui.</p>${crewName()}
    <p class="err" id="mvE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit" id="mvOk">Pindahkan</button></div></form>`, (box, close) => {
    const q = x => box.querySelector(x), rows = () => [...box.querySelectorAll('.mvrow')].map(r => ({ r, bed: r.querySelector('.mvB').value, n: Math.round(Number(r.querySelector('.mvN').value) || 0) }));
    const ma = () => ({ mati: Math.max(0, Math.round(Number(q('#mvMati').value) || 0)), afk: Math.max(0, Math.round(Number(q('#mvAfk').value) || 0)) });
    const sum = () => { const t = rows().reduce((a, x) => a + x.n, 0), m = ma(), md = m.mati + m.afk, d = l.jumlah - t - md;
      q('#mvSum').innerHTML = (d >= 0 ? `Dipindah <b>${fmt(t)}</b>${md ? ` · mati ${fmt(m.mati)} · afkir ${fmt(m.afk)}` : ''} · tersisa di ${esc(l.bedengan)} <b>${fmt(d)}</b>` : `Dipindah <b>${fmt(t)}</b>${md ? ` + mati/afkir ${fmt(md)}` : ''} · <b>lebih ${fmt(-d)}</b> dari catatan ${fmt(l.jumlah)}`);
      q('#mvSel').hidden = !(d !== 0 && t > 0); q('#mvSisaW').hidden = d <= 0; q('#mvSisaT').textContent = `Sisa ${fmt(d)} bibit tidak ada fisiknya (selisih hitung, bedengan asal jadi 0)`; };
    const bind = r => { r.querySelector('.mvDel').addEventListener('click', () => { if (box.querySelectorAll('.mvrow').length > 1) r.remove(); else { r.querySelector('.mvB').value = ''; r.querySelector('.mvN').value = ''; } sum(); }); r.querySelector('.mvN').addEventListener('input', sum); r.querySelector('.mvB').addEventListener('change', () => { const b = S.bedMap[r.querySelector('.mvB').value]; const ni = r.querySelector('.mvN'); if (b && !ni.value) { const used = rows().filter(x => x.r !== r).reduce((a, x) => a + x.n, 0); ni.value = Math.max(0, Math.min(roomOf(b), l.jumlah - used)); } sum(); }); };
    box.querySelectorAll('.mvrow').forEach(bind); q('#mvMati').addEventListener('input', sum); q('#mvAfk').addEventListener('input', sum); sum();
    q('#mvAdd').addEventListener('click', () => { q('#mvRows').insertAdjacentHTML('beforeend', rowH()); bind([...box.querySelectorAll('.mvrow')].pop()); });
    q('#mv').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#mvE'), fail = m => { er.textContent = m; er.hidden = false; };
      const who = getCrew(box); if (!who) return fail('Isi nama pencatat.');
      const plan = rows().filter(x => x.bed || x.n); if (!plan.length) return fail('Pilih minimal satu bedengan tujuan.');
      if (plan.some(x => !x.bed)) return fail('Ada baris tanpa bedengan tujuan.'); if (plan.some(x => !(x.n > 0))) return fail('Ada baris tanpa jumlah.');
      const m = ma(), md = m.mati + m.afk, tot = plan.reduce((a, x) => a + x.n, 0), all = tot + md, lebih = all > l.jumlah, buang = !lebih && all < l.jumlah && q('#mvSisa').checked, cat = q('#mvC').value.trim();
      const alasanP = paksa ? q('#mvP').value.trim() : ''; if (paksa && !alasanP) return fail('Isi catatan pindah paksa.');
      if (md > l.jumlah) return fail(`Mati + afkir melebihi ${fmt(l.jumlah)} bibit di ${l.bedengan}.`);
      if ((lebih || buang) && !cat) return fail(lebih ? `Fisik ${fmt(all - l.jumlah)} lebih banyak dari catatan. Isi catatan selisihnya.` : 'Isi catatan selisih untuk sisa yang tidak ada fisiknya.');
      const per = {}; plan.forEach(x => { per[x.bed] = (per[x.bed] || 0) + x.n; }); let campur = null; const campK = [];
      for (const [k, n] of Object.entries(per)) {
        const b = S.bedMap[k]; if (n > roomOf(b)) return fail(`${k} hanya muat ${fmt(roomOf(b))} lagi.`);
        const ls = L.lotsIn(k); if (ls.length && !ls.some(x => x.jenis === l.jenis)) { const empty = targets.some(x => x.kode !== k && L.fill(x.kode) === 0 && !per[x.kode]); if (empty || L.fill(k) > capOf(b) / 2 || new Set(ls.map(x => x.jenis)).size >= 2) { campur = campur || alasanCampur(box, er); if (!campur) return fail(`${k}: ${jn(l.jenis)} belum ada di bedengan itu. Jenis baru hanya boleh dicampur bila tidak ada bedengan kosong dan bedengan terisi ≤ ½.` + CAMPUR_INFO); campK.push(k); } }
      }
      q('#mvOk').disabled = true;
      const pk = paksa ? ` (pindah paksa, ${st.left} hari lebih awal: ${alasanP})` : '';
      const aju = paksa || md || lebih || buang || campur, W = aju ? perekam() : langsung;
      try {
        // mati / afkir saat dipindah dicatat dulu di lot asal
        if (m.mati) await W.ins('lot_log', { lot_id: l.id, tipe: 'mati', n: m.mati, ket: 'saat pindah ke ' + toLbl, oleh: S.me.id, nama_pencatat: who });
        if (m.afk) await W.ins('lot_log', { lot_id: l.id, tipe: 'afkir', n: m.afk, ket: 'saat pindah ke ' + toLbl, oleh: S.me.id, nama_pencatat: who });
        for (const [k, n] of Object.entries(per)) { const id = uid(); await W.ins('lot', { id, bedengan: k, jenis: l.jenis, jumlah: n, tgl_sapih: l.tgl_sapih, tgl_masuk: mode === 'real' ? l.tgl_masuk : G.today(), sumber: l.sumber || 'mandiri', beli_id: l.beli_id || null, created_by: S.me.id }); await W.ins('lot_log', { lot_id: id, tipe: 'pindah_masuk', n, ket: 'dari ' + l.bedengan + pk, oleh: S.me.id, nama_pencatat: who }); }
        // selisih hitung dicatat di lot asal sebagai penyesuaian (bukan kesalahan)
        if (lebih) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: all - l.jumlah, ket: 'selisih hitung saat pindah (lebih): ' + cat, oleh: S.me.id, nama_pencatat: who });
        if (buang) await W.ins('lot_log', { lot_id: l.id, tipe: 'opname', n: -(l.jumlah - all), ket: 'selisih hitung saat pindah (kurang): ' + cat, oleh: S.me.id, nama_pencatat: who });
        await W.upd('lot', { id: l.id }, { jumlah: lebih || buang ? 0 : l.jumlah - all }); await W.ins('lot_log', { lot_id: l.id, tipe: 'pindah_keluar', n: tot, ket: 'ke ' + Object.keys(per).join(', ') + pk + (cat && (lebih || buang) ? ' · ' + cat : ''), oleh: S.me.id, nama_pencatat: who });
        if (aju) { await ajukan({ jenis: [...(paksa ? ['paksa'] : []), ...(md ? ['mati'] : []), ...(lebih || buang ? ['selisih'] : []), ...(campur ? ['campur'] : [])], judul: `${l.bedengan} → ${Object.keys(per).join(', ')}: ${fmt(tot)} ${jn(l.jenis)}${campur ? ` (dicampur di ${campK.join(', ')})` : ''}${paksa ? ` (pindah paksa ${st.left} hari lebih awal)` : ''}${md ? `, mati ${fmt(m.mati)} afkir ${fmt(m.afk)}` : ''}${lebih ? `, lebih ${fmt(all - l.jumlah)}` : buang ? `, kurang ${fmt(l.jumlah - all)}` : ''}`, alasan: [alasanP, cat, campur && 'campur jenis: ' + campur].filter(Boolean).join(' · ') || null, who, bedengan: l.bedengan, rec: W }); close(); toastAju(); renderNursery(shell); return; }
        close(); toast(`${fmt(tot)} bibit dipindah ke ${Object.keys(per).join(', ')}.${md ? ` Mati ${fmt(m.mati)}, afkir ${fmt(m.afk)} tercatat.` : ''}${lebih ? ` Lebih ${fmt(all - l.jumlah)} dicatat sebagai selisih.` : buang ? ` Selisih ${fmt(l.jumlah - all)} dicatat.` : ''}`, 3500); renderNursery(shell);
      } catch (x) { q('#mvOk').disabled = false; fail(x.message); }
    });
  });
}

function bindDenah(shell) {
  const wrap = $('#dnWrap'), q = $('#dnQ'), hitsEl = $('#dnHits');
  let z = Number(lsGet('hm-nzoom', '0')) || 0, first = !z;
  const draw = () => {
    const r = denahSVG(denahQ); const fit = Math.max(.25, (wrap.clientWidth - 4) / (r.w || 1));
    if (!z) z = fit * 2; z = Math.max(fit, Math.min(3, z));
    wrap.innerHTML = r.svg; const svg = wrap.querySelector('svg'); if (svg) { svg.style.width = (r.w * z) + 'px'; svg.style.height = (r.h * z) + 'px'; }
    hitsEl.innerHTML = denahQ ? (r.hits.length ? r.hits.map(k => `<button type="button" class="chip" data-go="${esc(k)}">${esc(k)}</button>`).join('') : '<span class="small muted">Tidak ditemukan.</span>') : '';
    wrap.querySelectorAll('[data-bed]').forEach(g => { const open = () => bedSheet(g.dataset.bed, shell); g.addEventListener('click', open); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }); });
    hitsEl.querySelectorAll('[data-go]').forEach(c => c.addEventListener('click', () => { const g = document.getElementById('dn-' + c.dataset.go); if (g) { g.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); g.classList.add('pulse'); setTimeout(() => g.classList.remove('pulse'), 1600); } }));
    const fl = document.getElementById('dnFac'); if (fl) fl.textContent = r.facNames ? 'Fasilitas: ' + r.facNames + ' · garis biru = parit air.' : '';
    if (first) { first = false; wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2; wrap.scrollTop = (wrap.scrollHeight - wrap.clientHeight) / 2; }
    if (denahQ && r.hits.length === 1) { const g = document.getElementById('dn-' + r.hits[0]); if (g) g.scrollIntoView({ block: 'center', inline: 'center' }); }
  };
  const zoom = k => { const cx = (wrap.scrollLeft + wrap.clientWidth / 2) / (wrap.scrollWidth || 1), cy = (wrap.scrollTop + wrap.clientHeight / 2) / (wrap.scrollHeight || 1); z *= k; lsSet('hm-nzoom', z); draw(); wrap.scrollLeft = cx * wrap.scrollWidth - wrap.clientWidth / 2; wrap.scrollTop = cy * wrap.scrollHeight - wrap.clientHeight / 2; };
  $('#dnIn').addEventListener('click', () => zoom(1.3)); $('#dnOut').addEventListener('click', () => zoom(1 / 1.3));
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { denahQ = q.value; draw(); }, 200); });
  draw();
}

// riwayat pengiriman & pengembalian, terlihat oleh semua akun (vendor hanya bloknya sendiri)
function riwayatBibit() {
  const ev = [
    ...S.kirim.filter(k => seesBlok(S.blokMap[k.blok_id])).map(k => ({ at: k.diterima_at || k.dikirim_at, t: `Kirim ${jn(k.jenis)} ${fmt(k.n)} → ${G.blokName(S.blokMap[k.blok_id])}`, s: k.status === 'diterima' ? `diterima ${nm(k.diterima_oleh)} ${tgl(k.diterima_at)} ${jam(k.diterima_at)}` : `dikirim ${nm(k.dikirim_oleh)} ${tgl(k.dikirim_at)} ${jam(k.dikirim_at)} · belum diterima`, k: k.status === 'diterima' ? 's-ok' : 's-warn' })),
    ...(S.kembali || []).filter(k => seesBlok(S.blokMap[k.blok_id])).map(k => ({ at: k.diterima_at || k.dikirim_at, t: `Kembali ${jn(k.jenis)} ${fmt(k.n)} (${k.kondisi === 'afkir' ? 'afkir' : 'sisa sehat'}) ← ${G.blokName(S.blokMap[k.blok_id])}`, s: k.status === 'diterima' ? `diterima nursery ${nm(k.diterima_oleh)} ${tgl(k.diterima_at)} ${jam(k.diterima_at)}` : `dikirim ${nm(k.dikirim_oleh)} ${tgl(k.dikirim_at)} ${jam(k.dikirim_at)} · belum diterima nursery`, k: k.status === 'diterima' ? 's-ok' : 's-warn' })),
    ...(S.tampung_log || []).filter(l => SISA_LBL[l.tipe] && (seesBlok(S.blokMap[l.blok_id]) || seesBlok(S.blokMap[l.tujuan]))).map(l => ({ at: l.at, t: sisaTeks(l), s: `dicatat ${nm(l.oleh)} ${tgl(l.at)} ${jam(l.at)}`, k: 's-ok', lbl: 'Dicatat' })),
    ...(S.kirim_mat || []).filter(k => seesBlok(S.blokMap[k.blok_id])).map(k => ({ at: k.diterima_at || k.dikirim_at, t: `Material ${k.barang} ${fmt(k.n, 1)} ${satB(k.barang)} → ${G.blokName(S.blokMap[k.blok_id])}${Number(k.sisa) ? ` (sisa kembali ${fmt(k.sisa, 1)})` : ''}`, s: k.status === 'diterima' ? `diterima ${nm(k.diterima_oleh)} ${tgl(k.diterima_at)} ${jam(k.diterima_at)}` : `dikirim ${nm(k.dikirim_oleh)} ${tgl(k.dikirim_at)} ${jam(k.dikirim_at)} · belum diterima`, k: k.status === 'diterima' ? 's-ok' : 's-warn' })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
  return `<div class="card stack"><h2>Riwayat kirim & kembali</h2>${ev.length ? `<div class="list">${ev.map(e => `<div class="item"><div class="grow"><b>${esc(e.t)}</b><span>${esc(e.s)}</span></div><span class="pill ${e.k}">${e.lbl || (e.k === 's-ok' ? 'Diterima' : 'Dalam perjalanan')}</span></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">Belum ada.</p>'}</div>`;
}
// ---------- surat jalan QR: serah terima bibit & material tanpa sinyal ----------
export function suratJalanSheet(bid) {
  const ks = S.kirim.filter(k => k.blok_id === bid && k.status === 'dikirim'), ms = (S.kirim_mat || []).filter(k => k.blok_id === bid && k.status === 'dikirim');
  if (!ks.length && !ms.length) return toast('Tidak ada kiriman yang belum diterima untuk blok ini.');
  const data = 'HMK1' + JSON.stringify({ b: bid, k: ks.map(k => [k.id, k.jenis, k.n, k.bedengan || '', k.minta_id || '', k.lot_id || '']), m: ms.map(k => [k.id, k.barang, Number(k.n), k.kel, k.periode_id || '']) });
  sheet(`<div class="stack"><h2>Surat jalan · ${esc(G.blokName(S.blokMap[bid]))}</h2><div id="sjqr" style="background:#fff;padding:12px;border-radius:12px;align-self:center"></div>
    <div class="small">${ks.map(k => `<div>• ${esc(jn(k.jenis))} ${fmt(k.n)} bibit dari ${esc(k.bedengan || '')}</div>`).join('')}${ms.map(k => `<div>• ${esc(k.barang)} ${fmt(k.n, 1)} ${esc(satB(k.barang))}</div>`).join('')}</div>
    <p class="note">Penerima (ExDAS/BUMDES/GL) membuka menu Kirim → <b>Scan QR surat jalan</b>, lalu scan kode ini. Bisa tanpa sinyal; data terkirim otomatis begitu ada sinyal.</p><button class="btn ghost block" data-close>Tutup</button></div>`, box => {
    try { new window.QRCode(box.querySelector('#sjqr'), { text: data, width: 260, height: 260, correctLevel: window.QRCode.CorrectLevel.L }); } catch (e) { box.querySelector('#sjqr').textContent = 'QR gagal dibuat: ' + e.message; }
  });
}
export async function terimaSuratJalan(text) {
  let d; try { d = JSON.parse(text.slice(4)); } catch (e) { return toast('QR surat jalan tidak terbaca.'); }
  const b = S.blokMap[d.b]; if (!b || !seesBlok(b)) return toast('Surat jalan ini bukan untuk blok pekerjaan akun Anda.');
  let nb = 0, nm2 = 0;
  for (const [id, jenis, n, bedengan, minta_id, lot_id] of d.k || []) {
    const ex = S.kirim.find(k => k.id === id); if (ex && ex.status === 'diterima') continue;
    if (!ex) S.kirim.push({ id, blok_id: d.b, jenis, n, bedengan, minta_id: minta_id || null, lot_id: lot_id || null, status: 'dikirim', dikirim_at: new Date().toISOString() });
    await upd('kirim', { id }, { status: 'diterima' }); nb += n;
  }
  S.kirim_mat = S.kirim_mat || [];
  for (const [id, barang, n, kel, periode_id] of d.m || []) {
    const ex = S.kirim_mat.find(k => k.id === id); if (ex && ex.status === 'diterima') continue;
    if (!ex) S.kirim_mat.push({ id, blok_id: d.b, barang, n, kel, periode_id: periode_id || null, status: 'dikirim', sisa: 0, dikirim_at: new Date().toISOString() });
    await upd('kirim_mat', { id }, { status: 'diterima', diterima_oleh: S.me.id, diterima_at: new Date().toISOString() }); nm2++;
  }
  toast(nb || nm2 ? `Diterima di ${G.blokName(b)}: ${nb ? fmt(nb) + ' bibit' : ''}${nb && nm2 ? ' + ' : ''}${nm2 ? nm2 + ' material' : ''}. ${navigator.onLine ? '' : 'Tersimpan di HP, terkirim saat ada sinyal.'}` : 'Kiriman di surat jalan ini sudah diterima sebelumnya.', 4500);
}
// ---------- sisa material kembali ke gudang ----------
const matBalik = k => k.status === 'diterima' && !k.sisa_at && !k.kembali_at;
// dari halaman blok: vendor / GL lapangan mengirim sisa material kembali, seperti bibit
export function kembaliMatSheet(bid, onDone) {
  const rows = (S.kirim_mat || []).filter(k => k.blok_id === bid && matBalik(k));
  if (!rows.length) return toast('Tidak ada material di lapangan untuk blok ini.');
  sheet(`<form class="stack" id="kmf"><h2>Kembalikan sisa material</h2><p class="small" style="margin:0">${esc(G.blokName(S.blokMap[bid]))} · isi sisa yang dibawa kembali ke gudang (kosongkan bila habis terpakai atau masih dipakai).</p>
    ${rows.map(k => `<label class="f">${esc(k.barang)} <small>dikirim ${fmt(k.n, 1)} ${esc(satB(k.barang))} · ${tgl(k.diterima_at)}</small><input type="number" min="0" max="${k.n}" step="any" inputmode="decimal" data-kmt="${k.id}" placeholder="sisa (${esc(satB(k.barang))})"></label>`).join('')}
    <label class="f" for="kmK">Keterangan <small>opsional</small><input id="kmK" placeholder="mis. 2 sak utuh, 1 sak sobek"></label>
    <p class="note" style="margin:0">Sisa masuk penampungan nursery dulu. Stok gudang bertambah setelah GL Nursery menimbang dan menerima.</p><p class="err" id="kmE" hidden></p>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Kirim ke gudang</button></div></form>`, (box, close) => {
    box.querySelector('#kmf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#kmE'), fail = m => { er.textContent = m; er.hidden = false; }; const out = [];
      for (const k of rows) { const v = box.querySelector(`[data-kmt="${k.id}"]`).value; if (v === '') continue; const n = Number(v); if (!(n > 0) || n > Number(k.n)) return fail(`${k.barang}: isi 0–${fmt(k.n, 1)}.`); out.push([k, n]); }
      if (!out.length) return fail('Isi jumlah sisa minimal satu material.');
      const ket = box.querySelector('#kmK').value.trim() || null;
      try { for (const [k, n] of out) await upd('kirim_mat', { id: k.id }, { kembali: n, kembali_oleh: S.me.id, kembali_at: new Date().toISOString(), kembali_ket: ket });
        notify(S.profiles.filter(x => x.role === 'nursery' && x.aktif !== false).map(x => x.id), 'Sisa material kembali', `${G.blokName(S.blokMap[bid])}: ${out.map(([k, n]) => `${k.barang} ${fmt(n, 1)} ${satB(k.barang)}`).join(', ')}`, '#tampung');
        close(); toast('Sisa material dikirim, menunggu diterima nursery.'); onDone && onDone(); } catch (x) { fail(x.message); }
    });
  });
}
// GL Nursery menimbang & menerima sisa: stok gudang bertambah
function sisaMatSheet(k, rerender) {
  const sat = satB(k.barang), pre = k.kembali_at ? Number(k.kembali) : 0;
  sheet(`<form class="stack" id="msf"><h2>Sisa ${esc(k.barang)}</h2><p class="small" style="margin:0">Dikirim ${fmt(k.n, 1)} ${esc(sat)} ke ${esc(G.blokName(S.blokMap[k.blok_id]))}.${k.kembali_at ? ` Dikembalikan ${fmt(k.kembali, 1)} ${esc(sat)} oleh ${esc(nm(k.kembali_oleh))} ${tgl(k.kembali_at)}${k.kembali_ket ? ' · ' + esc(k.kembali_ket) : ''}.` : ''} Isi hasil timbang sisa (0 bila habis terpakai).</p><label class="f" for="msN">Sisa ditimbang (${esc(sat)})<input id="msN" type="number" min="0" max="${k.n}" step="any" inputmode="decimal" value="${pre}"></label><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Terima ke gudang</button></div></form>`, (box, close) => {
    box.querySelector('#msf').addEventListener('submit', async e => {
      e.preventDefault(); const n = Number(box.querySelector('#msN').value); if (!(n >= 0) || n > Number(k.n)) return toast(`Isi 0–${fmt(k.n, 1)}.`);
      await upd('kirim_mat', { id: k.id }, { sisa: n, sisa_oleh: S.me.id, sisa_at: new Date().toISOString() });
      if (n > 0) { const bg = S.barang.find(z => z.nama === k.barang); await upd('barang', { nama: k.barang }, { stok: Number(bg?.stok || 0) + n }); await ins('barang_tx', { barang: k.barang, tipe: 'masuk', n, keperluan: 'Sisa dari lapangan', lokasi: G.blokName(S.blokMap[k.blok_id]), oleh: S.me.id }); }
      close(); toast(n > 0 ? `Sisa ${fmt(n, 1)} ${sat} masuk gudang.` : 'Tercatat habis terpakai.'); rerender();
    });
  });
}
function matBalikCard(nurs) {
  const r = (S.kirim_mat || []).filter(k => k.kembali_at && !k.sisa_at && seesBlok(S.blokMap[k.blok_id]));
  return `<div class="card stack"><h2>Sisa material dari lapangan (${r.length})</h2>${r.map(k => `<div class="sec"><div class="row between"><b>${esc(k.barang)}</b><span class="mono">${fmt(k.kembali, 1)} ${esc(satB(k.barang))}</span></div><p class="small" style="margin:0">dari ${esc(G.blokName(S.blokMap[k.blok_id]))} · ${tgl(k.kembali_at)} · oleh ${esc(nm(k.kembali_oleh))}${k.kembali_ket ? ' · ' + esc(k.kembali_ket) : ''}</p>${nurs ? `<button class="btn sm" data-ms="${k.id}">Timbang & terima ke gudang</button>` : '<span class="small muted">menunggu nursery</span>'}</div>`).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>`;
}
// ---------- material ke lapangan ----------
const satB = nama => S.barang.find(x => x.nama === nama)?.satuan || '';
function matSection() {
  const nurs = isRole('admin', 'nursery', 'crew');
  const dem = L.matDemand().filter(x => seesBlok(x.b));
  const jalan = (S.kirim_mat || []).filter(k => k.status === 'dikirim' && seesBlok(S.blokMap[k.blok_id]));
  const sisaOk = (S.kirim_mat || []).filter(k => k.status === 'diterima' && seesBlok(S.blokMap[k.blok_id]) && !k.sisa_at);
  return `<div class="card stack"><h2>Permintaan material (${dem.filter(x => x.kurang > 0).length})</h2>
    ${dem.map(x => { const opts = S.barang.filter(bg => bg.aktif !== false && x.match(bg)); const key = x.p.id + '-' + x.kel;
      return `<div class="sec"><div class="row between"><b>${esc(G.blokName(x.b))} · ${esc(x.lbl)}</b><span class="small ${x.kurang > 0 ? '' : 'muted'}">${fmt(x.sent, 1)} / ${fmt(x.need, x.sat === "kg" ? 1 : 0)} ${x.sat}${x.kurang > 0 ? ' · kurang ' + fmt(x.kurang, 1) : ' · cukup'}</span></div>
      <p class="small muted" style="margin:0">${esc(G.TIPE_LBL[x.p.tipe])}${x.p.tipe === 'rotasi' ? ' ' + x.p.nomor : ''} · ${fmt(x.b.ha, 2)} Ha</p>
      ${nurs && x.kurang > 0 ? (opts.length ? `<div class="row" style="flex-wrap:nowrap"><select id="mb-${key}" aria-label="Barang">${opts.map(bg => `<option value="${esc(bg.nama)}">${esc(bg.nama)} (stok ${bg.stok == null ? '–' : fmt(bg.stok, 1)} ${esc(bg.satuan)})</option>`).join('')}</select><input type="number" min="0" step="any" inputmode="decimal" id="mn-${key}" value="${x.kurang ? +(x.kurang / L.unitK(opts[0].satuan, x.sat)).toFixed(2) : ''}" style="width:96px" aria-label="Jumlah"><button class="btn sm" data-mm="${key}">Kirim</button></div>` : `<p class="err" style="margin:0">Belum ada barang ${x.kel === 'lcc' ? 'berkategori LCC' : 'yang cocok'} di master gudang.</p>`) : ''}</div>`; }).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}
    <p class="note">Otomatis: petak BASTL mulai penanaman → pupuk kandang ${G.STD.koheKg} kg/pohon, NPK ${G.STD.npkG} g/pohon & LCC ${G.STD.lcc} kg/Ha; retensi ExDAS tanpa pupuk (hanya sulam); rotasi perawatan BUMDES → sesuai paket pekerjaan: NPK ${G.STD.npkRawatG} g/pohon, Round Up ${G.STD.roundup} L/Ha bila ada penyemprotan, untuk seluruh luas. Stok gudang berkurang saat dikirim.</p></div>
    <div class="card stack"><h2>Material dalam pengiriman (${jalan.length})</h2>${jalan.map(k => `<div class="row between"><span class="small"><b>${esc(k.barang)} ${fmt(k.n, 1)} ${esc(satB(k.barang))}</b> → ${esc(G.blokName(S.blokMap[k.blok_id]))}</span>${isRole('admin', 'owner', 'exdas', 'bumdes') ? `<button class="btn sm" data-mt="${k.id}">Terima</button>` : '<span class="small muted">menunggu lapangan</span>'}</div>`).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
    ${nurs && sisaOk.length ? `<div class="card stack"><h2>Sisa material kembali ke gudang</h2><p class="note" style="margin:0">Timbang sisa yang dibawa kembali dari lapangan, lalu catat. Stok gudang bertambah sesuai sisa.</p>${sisaOk.map(k => `<div class="row between"><span class="small"><b>${esc(k.barang)}</b> ${fmt(k.n, 1)} ${esc(satB(k.barang))} · ${esc(G.blokName(S.blokMap[k.blok_id]))} · diterima ${tgl(k.diterima_at)}${k.kembali_at ? ` · <b>dikembalikan ${fmt(k.kembali, 1)}</b>` : ''}</span><button class="btn ghost sm" data-ms="${k.id}">${k.kembali_at ? 'Timbang & terima' : 'Catat sisa'}</button></div>`).join('')}</div>` : ''}`;
}
function bindMat(rerender) {
  $$('[data-mm]').forEach(b => b.addEventListener('click', async () => {
    const key = b.dataset.mm, x = L.matDemand().find(d => d.p.id + '-' + d.kel === key); if (!x) return;
    const nama = $('#mb-' + CSS.escape(key)).value, n = Number($('#mn-' + CSS.escape(key)).value); const bg = S.barang.find(z => z.nama === nama);
    if (!(n > 0)) return toast('Isi jumlah.');
    if (bg.stok == null) return toast(`Stok ${nama} belum valid. Lakukan opname di Gudang dulu.`, 4000);
    if (n > Number(bg.stok)) return toast(`Stok ${nama} hanya ${fmt(bg.stok, 1)} ${bg.satuan}.`);
    b.disabled = true;
    await ins('kirim_mat', { id: uid(), periode_id: x.p.id, blok_id: x.b.id, kel: x.kel, barang: nama, n, dikirim_oleh: S.me.id });
    await upd('barang', { nama }, { stok: Number(bg.stok) - n });
    await ins('barang_tx', { barang: nama, tipe: 'keluar', n, keperluan: x.kel === 'npk' ? 'Pemupukan' : 'Penanaman', lokasi: G.blokName(x.b), oleh: S.me.id });
    toast(`${nama} ${fmt(n, 1)} ${bg.satuan} dikirim ke ${G.blokName(x.b)}.`); rerender();
  }));
  $$('[data-mt]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; await upd('kirim_mat', { id: b.dataset.mt }, { status: 'diterima', diterima_oleh: S.me.id, diterima_at: new Date().toISOString() }); toast('Material diterima di lapangan.'); rerender(); }));
  $$('[data-ms]').forEach(b => b.addEventListener('click', () => sisaMatSheet(S.kirim_mat.find(x => x.id === b.dataset.ms), rerender)));
}
// ---------- kirim bibit ----------
// nursery memilih bedengan BST asal; saran awal = lot yang paling lama mengendap
function sendFromStock(blok_id, minta_id, jk, n) {
  if (activeOpname()) { toast('Stock opname sedang berjalan. Kirim bibit dikunci sampai opname selesai.', 4000); return Promise.resolve(false); }
  const lots = L.readyLots(jk); const avail = lots.reduce((a, l) => a + l.jumlah, 0);
  const muda = S.lot.filter(l => l.jenis === jk && l.jumlah > 0 && L.stage(l).tahap === 'BST' && !L.stage(l).ready);
  const bs = belumSiapN(jk);
  if (!avail && !bs) { toast(`Stok ${jn(jk)} di BST dan Pembesaran kosong.`); return Promise.resolve(false); }
  // satu baris per bedengan: lot-lot dalam bedengan yang sama digabung, pengambilan dari lot paling lama dulu
  const grp = []; lots.forEach(l => { let g = grp.find(x => x.bed === l.bedengan); if (!g) grp.push(g = { bed: l.bedengan, lots: [], n: 0 }); g.lots.push(l); g.n += l.jumlah; });
  grp.forEach(g => { g.lots.sort((a, b) => a.tgl_masuk.localeCompare(b.tgl_masuk)); const d = g.lots.map(l => G.diffDays(G.today(), l.tgl_masuk)); g.hari = Math.min(...d) === Math.max(...d) ? fmt(d[0]) : `${fmt(Math.min(...d))}–${fmt(Math.max(...d))}`; g.beli = g.lots.some(l => l.sumber === 'beli'); });
  let left = Math.min(n, avail); const sug = grp.map(g => { const k = Math.min(g.n, left); left -= k; return k; });
  return new Promise(res => {
    let done = false;
    const close = sheet(`<form class="stack" id="sf" novalidate><h2>Kirim ${esc(jn(jk))} → ${esc(G.blokName(S.blokMap[blok_id]))}</h2><p class="small" style="margin:0">Pilih bedengan BST asal dan jumlah dari tiap bedengan. Saran awal: bedengan yang paling lama mengendap.</p>
      <div class="list">${grp.map((g, i) => `<div class="item"><div class="grow"><b>${esc(g.bed)}</b><span>${fmt(g.n)} siap · ${g.hari} hari di BST${g.lots.length > 1 ? ` · ${g.lots.length} lot` : ''}${g.beli ? ' · bibit beli' : ''}</span></div><input type="number" min="0" max="${g.n}" inputmode="numeric" data-li="${i}" value="${sug[i] || 0}" style="width:96px" aria-label="Jumlah dari ${esc(g.bed)}"></div>`).join('')}${muda.map(l => { const st = L.stage(l); return `<div class="item" style="opacity:.55"><div class="grow"><b>${esc(l.bedengan)}</b><span>${fmt(l.jumlah)} belum siap · ${st.aklim ? 'aklimatisasi' : fmt(G.diffDays(G.today(), l.tgl_masuk)) + ' hari di BST'} · siap ${tgl(G.addDays(G.today(), Math.max(0, st.left || 0)))}</span></div></div>`; }).join('')}</div>
      ${lots.length ? '' : `<p class="small" style="margin:0">Belum ada ${esc(jn(jk))} yang siap kirim.</p>`}
      <div class="row between"><span class="small">Diminta ${fmt(n)}</span><b id="sfT"></b></div><p class="err" id="sfE" hidden></p>
      ${bs ? `<button type="button" class="btn ghost block" id="sfPk">Kirim bibit belum siap (${fmt(bs)}) · perlu izin SPV/Suptend</button>` : ''}
      <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Kirim</button></div></form>`, (box, cl) => {
      const ins_ = [...box.querySelectorAll('[data-li]')], tot = () => ins_.reduce((a, x) => a + (Number(x.value) || 0), 0);
      const show = () => { box.querySelector('#sfT').textContent = 'Total dikirim ' + fmt(tot()); }; ins_.forEach(x => x.addEventListener('input', show)); show();
      box.querySelector('#sfPk')?.addEventListener('click', () => { cl(); ajukanKirim({ blok_id, minta_id, jk, n: Math.max(1, n - tot()) }, () => { done = true; res(true); }); });
      box.querySelector('#sf').addEventListener('submit', async e => {
        e.preventDefault(); const er = box.querySelector('#sfE');
        const bad = ins_.find(x => !(Number(x.value) >= 0) || Number(x.value) > grp[+x.dataset.li].n);
        if (bad) { er.textContent = `${grp[+bad.dataset.li].bed} hanya ${fmt(grp[+bad.dataset.li].n)} siap kirim.`; er.hidden = false; return; }
        if (!tot()) { er.textContent = 'Isi jumlah dari minimal satu bedengan.'; er.hidden = false; return; }
        const sb = box.querySelector('button[type=submit]'); sb.disabled = true;
        for (const x of ins_) {
          let rest = Math.round(Number(x.value) || 0); if (!rest) continue;
          for (const l of grp[+x.dataset.li].lots) {
            const k = Math.min(rest, l.jumlah); if (!k) continue; rest -= k;
            await upd('lot', { id: l.id }, { jumlah: l.jumlah - k });
            await ins('lot_log', { lot_id: l.id, tipe: 'kirim', n: k, ket: 'ke ' + G.blokName(S.blokMap[blok_id]), oleh: S.me.id, nama_pencatat: S.me.nama });
            await ins('kirim', { id: uid(), blok_id, minta_id, jenis: jk, n: k, lot_id: l.id, bedengan: l.bedengan, dikirim_oleh: S.me.id });
            if (!rest) break;
          }
        }
        done = true; toast(`${fmt(tot())} ${jn(jk)} dikirim dari ${ins_.filter(x => Number(x.value) > 0).map(x => grp[+x.dataset.li].bed).join(', ')}.`); cl(); res(true);
      });
    });
    const iv = setInterval(() => { if (!document.getElementById('sf')) { clearInterval(iv); if (!done) res(false); } }, 400);
  });
}
export function renderKirim(shell) {
  const nurs = isRole('admin', 'nursery');
  const ready = L.readyStock(), BI = L.bstInfo();
  const ALL = { ...ready }; Object.keys(BI).forEach(k => { ALL[k] = ALL[k] || 0; }); S.lot.forEach(l => { if (l.jumlah > 0 && L.tahapOf(l.bedengan) === 'Pembesaran') ALL[l.jenis] = ALL[l.jenis] || 0; });
  const opts = tipe => Object.entries(ALL).filter(([k]) => tipe == null || (tipe === 'pio') === (S.jenisMap[k]?.tipe === 'pionir')).sort((a, b) => b[1] - a[1]);
  const sel = (id, tipe) => { const o = opts(tipe); return o.length ? `<select id="${id}" aria-label="Jenis">${o.map(([k, v]) => `<option value="${k}">${esc(jn(k))} (${fmt(v)} siap${belumSiapN(k) ? ' · ' + fmt(belumSiapN(k)) + ' belum' : ''})</option>`).join('')}</select>` : '<span class="err">Stok siap kirim kosong</span>'; };
  const belum = Object.entries(BI).filter(([, x]) => x.muda + x.aklim > 0).sort((a, b) => (b[1].muda + b[1].aklim) - (a[1].muda + a[1].aklim));
  const stokCard = `<div class="card stack"><h2>Stok BST per jenis</h2><div class="tbl"><table><thead><tr><th>Jenis</th><th class="r">BST</th><th class="r">Siap</th><th class="r">Belum</th><th>Tgl siap</th></tr></thead><tbody>${Object.entries(BI).sort((a, b) => (b[1].siap + b[1].muda + b[1].aklim) - (a[1].siap + a[1].muda + a[1].aklim)).map(([k, x]) => `<tr><td>${esc(jn(k))}</td><td class="r">${fmt(x.siap + x.muda + x.aklim)}</td><td class="r"><b>${fmt(x.siap)}</b></td><td class="r">${x.muda + x.aklim ? fmt(x.muda + x.aklim) + (x.aklim ? ` <small class="muted">(${fmt(x.aklim)} aklim.)</small>` : '') : '–'}</td><td>${x.next ? tgl(x.next) : '–'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">BST kosong.</td></tr>'}</tbody></table></div><p class="note" style="margin:0">Yang bisa dikirim hanya bibit yang sudah cukup umur di BST (bibit beli: setelah aklimatisasi dan dihitung hidupnya). Bibit di penyapihan dan pembesaran belum bisa dikirim.</p></div>`;
  const tanam = L.tanamDemand().filter(m => seesBlok(S.blokMap[m.blok_id]));
  const mintaSul = L.tanamDemand('sulam').filter(m => seesBlok(S.blokMap[m.blok_id]));
  const mintaHtml = tanam => tanam.map(m => { const b = S.blokMap[m.blok_id]; const row = (lbl, t, need, got) => `<div class="sec"><div class="row between"><b>${lbl}</b><span class="small">${fmt(got)} / ${fmt(need)} ${got > need ? '· lebih ' + fmt(got - need) : got < need ? '· kurang ' + fmt(need - got) : ''}</span></div>${nurs ? `<div class="row" style="flex-wrap:nowrap">${sel(`mj-${m.id}-${t}`, t)}<input type="number" min="1" inputmode="numeric" id="mn-${m.id}-${t}" value="${Math.max(0, need - got) || ''}" style="width:96px" aria-label="Jumlah"><button class="btn sm" data-mk="${m.id}" data-t="${t}">Kirim</button></div>` : ''}</div>`;
        return `<div class="card tight"><div class="row between"><b>${esc(G.blokName(b))} · ${fmt(b.ha, 2)} Ha</b><span class="small muted">${tgl(m.created_at)}</span></div>${row('FG', 'pio', m.pio, m.sent.pio - m.kembali.pio)}${row('Sisipan', 'sis', m.sis, m.sent.sis - m.kembali.sis)}${m.kembali.pio + m.kembali.sis ? `<p class="note" style="margin:0">Sudah dikurangi ${fmt(m.kembali.pio + m.kembali.sis)} bibit yang dikembalikan atau afkir di lapangan.</p>` : ''}</div>`; }).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>';
  const sul = L.sulamDemand().filter(o => seesBlok(S.blokMap[o.blok_id]));
  const sent = S.kirim.filter(k => k.status === 'dikirim' && seesBlok(S.blokMap[k.blok_id]));
  const hourWIB = new Date(Date.now() + 7 * 3600e3).getUTCHours();
  shell('Kirim bibit & material', null, `<div class="stack">
    ${nurseryCard('kirim')}
    ${ksKirimCard()}
    ${nurs ? stokCard : ''}
    ${nurs ? `<div class="alert">${hourWIB >= 18 ? 'Ringkasan permintaan hari ini sudah terkirim pukul 18.00 WIB.' : 'Ringkasan permintaan sulam dikumpulkan sepanjang hari dan dikirim pukul 18.00 WIB.'}</div>` : ''}
    <div class="card stack"><h2>Permintaan penanaman BASTL (${tanam.length})</h2>
      ${tanam.map(m => { const b = S.blokMap[m.blok_id]; const row = (lbl, t, need, got) => `<div class="sec"><div class="row between"><b>${lbl}</b><span class="small">${fmt(got)} / ${fmt(need)} ${got > need ? '· lebih ' + fmt(got - need) : got < need ? '· kurang ' + fmt(need - got) : ''}</span></div>${nurs ? `<div class="row" style="flex-wrap:nowrap">${sel(`mj-${m.id}-${t}`, t)}<input type="number" min="1" inputmode="numeric" id="mn-${m.id}-${t}" value="${Math.max(0, need - got) || ''}" style="width:96px" aria-label="Jumlah"><button class="btn sm" data-mk="${m.id}" data-t="${t}">Kirim</button></div>` : ''}</div>`;
        return `<div class="card tight"><div class="row between"><b>${esc(G.blokName(b))} · ${fmt(b.ha, 2)} Ha</b><span class="small muted">${tgl(m.created_at)}</span></div>${row('FG', 'pio', m.pio, m.sent.pio - m.kembali.pio)}${row('Sisipan', 'sis', m.sis, m.sent.sis - m.kembali.sis)}${m.kembali.pio + m.kembali.sis ? `<p class="note" style="margin:0">Sudah dikurangi ${fmt(m.kembali.pio + m.kembali.sis)} bibit yang dikembalikan atau afkir di lapangan.</p>` : ''}</div>`; }).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}
      <p class="note">Boleh dikirim bertahap, kurang, atau lebih. Setelah menekan Kirim, pilih bedengan BST asal (saran awal: yang paling lama mengendap).</p></div>
    <div class="card stack"><h2>Permintaan sulam perawatan BUMDES (${mintaSul.length})</h2>
      ${mintaHtml(mintaSul)}
      <p class="note">Jumlah fast growing (FG) dan lokal diisi sendiri oleh BUMDES di halaman blok. Boleh dikirim bertahap, kurang, atau lebih.</p></div>
    <div class="card stack"><h2>Permintaan sulam (${sul.length} blok)</h2>
      ${sul.map(o => { const b = S.blokMap[o.blok_id];
        const row = (t, lbl) => { const g = o.grup[t]; if (!g.mati) return '';
          return `<div class="sec"><div class="row between"><b>${lbl}</b><span class="pill ${g.kurang ? 's-warn' : 's-ok'}">${g.kurang ? 'kirim ' + fmt(g.kurang) : 'cukup'}</span></div>
            <p class="small" style="margin:2px 0">Mati <b>${fmt(g.mati)}</b> · tersedia di penampungan/pengiriman ${fmt(g.tersedia)}</p>
            <div class="chips">${Object.entries(g.jenis).sort((a, c) => c[1] - a[1]).map(([k, v]) => `<span class="chip">${esc(k === '?' ? 'jenis belum tercatat' : jn(k))} ${v}</span>`).join('')}</div>
            ${nurs && t !== 'x' ? `<div class="row" style="flex-wrap:nowrap;margin-top:6px">${sel(`sj-${o.blok_id}-${t}`, t)}<input type="number" min="1" inputmode="numeric" id="sn-${o.blok_id}-${t}" value="${g.kurang || ''}" style="width:96px" aria-label="Jumlah"><button class="btn sm" data-sk="${esc(o.blok_id)}" data-t="${t}">Kirim</button></div>` : ''}</div>`; };
        return `<div class="card tight stack"><div class="row between"><b>${esc(G.blokName(b))}</b><span class="small muted">${o.total} tag perlu disulam</span></div>
          ${row('pio', 'Fast Growing (FG)')}${row('sis', 'Lokal')}${row('x', 'Jenis belum tercatat (pakai FG atau lokal)')}
          ${nurs && o.grup.x.mati ? `<div class="row" style="flex-wrap:nowrap">${sel(`sj-${o.blok_id}-all`)}<input type="number" min="1" inputmode="numeric" id="sn-${o.blok_id}-all" value="${o.grup.x.kurang || ''}" style="width:96px" aria-label="Jumlah"><button class="btn sm" data-sk="${esc(o.blok_id)}" data-t="all">Kirim</button></div>` : ''}</div>`; }).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}
      <p class="note">Dipisah per blok menjadi Fast Growing (FG) dan lokal sesuai jenis yang mati. Orang lapangan menentukan jenis yang dipakai; saat scan sulam, aplikasi hanya menawarkan jenis yang cocok untuk titik itu.</p></div>
    ${isRole('admin', 'owner', 'exdas', 'bumdes') ? '<button class="btn block" id="sjScan">Scan QR surat jalan (terima bibit & material)</button>' : ''}
    ${nurs && [...new Set([...sent.map(k => k.blok_id), ...(S.kirim_mat || []).filter(k => k.status === 'dikirim').map(k => k.blok_id)])].length ? `<div class="card stack"><h2>Surat jalan QR</h2><p class="note" style="margin:0">Tunjukkan QR saat serah terima. Penerima cukup scan, tanpa perlu sinyal.</p><div class="chips">${[...new Set([...sent.map(k => k.blok_id), ...(S.kirim_mat || []).filter(k => k.status === 'dikirim').map(k => k.blok_id)])].map(bid => `<button type="button" class="chip" data-sj="${esc(bid)}">QR ${esc(G.blokName(S.blokMap[bid]))}</button>`).join('')}</div></div>` : ''}
    <div class="card stack"><h2>Dalam pengiriman (${sent.length})</h2>${sent.length ? `<div class="tbl"><table><thead><tr><th>Blok</th><th>Jenis</th><th class="r">Jml</th><th>Dari</th><th></th></tr></thead><tbody>${sent.map(k => `<tr><td>${esc(G.blokName(S.blokMap[k.blok_id]))}</td><td>${esc(jn(k.jenis))}</td><td class="r">${fmt(k.n)}</td><td>${esc(k.bedengan || '')}</td><td>${isRole('admin', 'owner', 'exdas', 'bumdes') ? `<button class="btn sm" data-tr="${k.id}">Terima</button>` : '<span class="small muted">menunggu</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small" style="margin:0">Tidak ada.</p>'}<p class="note">Serah terima di aplikasi: nursery menekan Kirim, lapangan menekan Terima.</p></div>
    ${matSection()}${riwayatBibit()}</div>`);
  bindMat(() => renderKirim(shell));
  $$('[data-sj]').forEach(b => b.addEventListener('click', () => suratJalanSheet(b.dataset.sj)));
  const sjs = $('#sjScan'); if (sjs) sjs.addEventListener('click', async () => { const t = await scanQR('Scan QR surat jalan dari HP nursery'); if (!t) return; if (!t.startsWith('HMK1')) return toast('Ini bukan QR surat jalan.'); await terimaSuratJalan(t); renderKirim(shell); });
  bindPaksa(() => renderKirim(shell)); bindKS(() => renderKirim(shell));
  $$('[data-mk]').forEach(b => b.addEventListener('click', async () => { const m = S.minta.find(x => x.id === b.dataset.mk), t = b.dataset.t; const s = $(`#mj-${m.id}-${t}`); if (!s) return; const n = Number($(`#mn-${m.id}-${t}`).value); if (!(n > 0)) return toast('Isi jumlah.'); b.disabled = true; if (await sendFromStock(m.blok_id, m.id, s.value, n)) renderKirim(shell); b.disabled = false; }));
  $$('[data-sk]').forEach(b => b.addEventListener('click', async () => { const bid = b.dataset.sk, t = b.dataset.t; const s = $(`#sj-${CSS.escape(bid)}-${t}`); if (!s) return; const n = Number($(`#sn-${CSS.escape(bid)}-${t}`).value); if (!(n > 0)) return toast('Isi jumlah.'); b.disabled = true; if (await sendFromStock(bid, null, s.value, n)) renderKirim(shell); b.disabled = false; }));
  $$('[data-tr]').forEach(b => b.addEventListener('click', async () => { await upd('kirim', { id: b.dataset.tr }, { status: 'diterima' }); toast('Bibit diterima di lapangan.'); renderKirim(shell); }));
}

// ---------- penampungan: bibit kembali dari lapangan ----------
const kLogs = k => (S.kembali_log || []).filter(x => x.kembali_id === k.id);
const kSisa = k => k.n - kLogs(k).reduce((a, x) => a + x.n, 0);
const bstFor = jk => { const c = S.jenisMap[jk]?.tipe === 'pionir' ? 'BF' : 'BL', ok = x => L.fill(x.kode) < (x.kapasitas || 1300); return [...L.realBST(c).filter(ok), ...L.realBST(c === 'BF' ? 'BL' : 'BF').filter(ok), ...L.pinjamBST().filter(ok)]; };
const roomOf = k => (S.bedMap[k]?.kapasitas || 1300) - L.fill(k);
// sisa hari pengembalian setelah blok closing (null bila blok masih berjalan)
export function kembaliDue(bid) { const p = L.aktif(bid), last = L.periodes(bid).filter(x => x.status === 'selesai').pop(); return !p && last ? 3 - G.diffDays(G.today(), G.tglWIB(last.approved_at)) : null; }

// sisa bibit yang tidak kembali ke nursery
export const SISA_LBL = { pindah: 'Ditanam di blok lain', mati: 'Mati / rusak di lapangan', lain: 'Sebab lain' };
export const sisaTeks = l => `${SISA_LBL[l.tipe]} ${jn(l.jenis)} ${fmt(l.n)}: ${G.blokName(S.blokMap[l.blok_id])}${l.tipe === 'pindah' ? ' → ' + G.blokName(S.blokMap[l.tujuan]) : ''} · ${l.ket || ''}`;

// dipanggil dari detail blok: vendor/GL mencatat sisa bibit (kembali sehat/afkir, dipakai di blok lain, mati, atau sebab lain)
export function kembaliSheet(bid, onDone) {
  const st = L.stokTampung(bid); const ks = Object.keys(st);
  if (!ks.length) return toast('Tidak ada bibit di lapangan untuk blok ini.');
  const tujuan = S.blok.filter(b => b.id !== bid && seesBlok(b) && ['pelaksanaan', 'sulam_gl'].includes(L.aktif(b.id)?.status)).sort((a, b) => G.blokName(a).localeCompare(G.blokName(b)));
  const kol = [['sehat', 'Kembali ke nursery: sehat'], ['afkir', 'Kembali ke nursery: afkir'], ['pindah', SISA_LBL.pindah], ['mati', SISA_LBL.mati], ['lain', SISA_LBL.lain]];
  sheet(`<form class="stack" id="kf"><h2>Sisa bibit di lapangan</h2><p class="small" style="margin:0">${esc(G.blokName(S.blokMap[bid]))} · isi sesuai kenyataan. Yang masih akan ditanam di sini biarkan 0.</p>
    ${ks.map(k => `<div class="sec"><div class="row between"><b>${esc(jn(k))}</b><span class="small muted">di lapangan ${fmt(st[k])}</span></div><div class="grid2">${kol.map(([c, t]) => `<label class="f">${t}<input type="number" min="0" max="${st[k]}" inputmode="numeric" data-k="${k}" data-c="${c}" placeholder="0"></label>`).join('')}</div></div>`).join('')}
    <label class="f">Blok tujuan <small>bila ada yang ditanam di blok lain</small><select id="kfT"><option value="">– pilih blok –</option>${tujuan.map(b => `<option value="${esc(b.id)}">${esc(G.blokName(b))}</option>`).join('')}</select></label>
    <label class="f">Keterangan <small>wajib bila tidak kembali ke nursery</small><input id="kfK" placeholder="mis. ditanam di ALF-05 tanggal 30 Des"></label>
    <p class="note">Yang kembali ke nursery diterima dulu oleh tim nursery. Yang tidak kembali langsung mengurangi stok blok ini dan dilaporkan ke SPV / Suptend (butuh sinyal).</p><p class="err" id="kfE" hidden></p>
    <div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    box.querySelector('#kf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#kfE'), bt = box.querySelector('[type=submit]'), fail = m => { er.textContent = m; er.hidden = false; };
      const tj = box.querySelector('#kfT').value, ket = box.querySelector('#kfK').value.trim(), rows = [], lain = [];
      for (const k of ks) {
        const v = {}; kol.forEach(([c]) => { v[c] = Number(box.querySelector(`[data-k="${k}"][data-c="${c}"]`).value) || 0; });
        const tot = kol.reduce((a, [c]) => a + v[c], 0);
        if (Object.values(v).some(n => n < 0 || !Number.isInteger(n)) || tot > st[k]) return fail(`${jn(k)}: jumlah seluruhnya maksimal ${fmt(st[k])}.`);
        const src = S.kirim.filter(x => x.blok_id === bid && x.jenis === k).pop();
        ['sehat', 'afkir'].forEach(c => { if (v[c]) rows.push({ id: uid(), blok_id: bid, jenis: k, n: v[c], kondisi: c, lot_src: src?.lot_id || null, dikirim_oleh: S.me.id }); });
        ['pindah', 'mati', 'lain'].forEach(c => { if (v[c]) lain.push({ blok_id: bid, jenis: k, tipe: c, n: v[c], tujuan: c === 'pindah' ? tj : null, ket, oleh: S.me.id }); });
      }
      if (!rows.length && !lain.length) return fail('Isi jumlahnya.');
      if (lain.some(l => l.tipe === 'pindah') && !tj) return fail('Pilih blok tujuan.');
      if (lain.length && !ket) return fail('Isi keterangan.');
      if (lain.length && !navigator.onLine) return fail('Bibit yang tidak kembali ke nursery hanya bisa dicatat saat ada sinyal.');
      bt.disabled = true;
      try {
        if (lain.length) {
          await ins('tampung_log', lain, { offline: false });
          await notify(S.profiles.filter(x => x.aktif !== false && ['spv', 'suptend', 'admin', 'nursery'].includes(x.role)).map(x => x.id), `Sisa bibit tidak kembali: ${G.blokName(S.blokMap[bid])}`, lain.map(sisaTeks).join('; '), '#blok/' + bid);
        }
        if (rows.length) await ins('kembali', rows);
        close(); toast(rows.length ? `Tersimpan. ${fmt(rows.reduce((a, r) => a + r.n, 0))} bibit dikirim kembali, menunggu diterima nursery.` : 'Tersimpan.', 3500); onDone && onDone();
      } catch (x) { bt.disabled = false; fail(x.net ? 'Butuh sinyal.' : (x.body?.message || x.message)); }
    });
  });
}
async function toBST(k, n, bed, who, tipe) {
  const sl = S.lot.find(l => l.id === k.lot_src);
  const same = S.lot.find(l => l.bedengan === bed && l.jenis === k.jenis && sl && l.tgl_sapih === sl.tgl_sapih && (l.beli_id || null) === (sl.beli_id || null) && !l.aklim_sampai);
  let lotId;
  if (same) { lotId = same.id; await upd('lot', { id: same.id }, { jumlah: same.jumlah + n }); }
  else { lotId = uid(); await ins('lot', { id: lotId, bedengan: bed, jenis: k.jenis, jumlah: n, tgl_sapih: sl?.tgl_sapih || G.addDays(G.today(), -84), tgl_masuk: sl?.tgl_masuk || G.addDays(G.today(), -14), sumber: sl?.sumber || 'mandiri', beli_id: sl?.beli_id || null, created_by: S.me.id }); }
  await ins('lot_log', { lot_id: lotId, tipe: tipe === 'afkir' ? 'pulih' : 'kembali', n, ket: (tipe === 'afkir' ? 'afkir pulih dari ' : 'sisa dari ') + G.blokName(S.blokMap[k.blok_id]), oleh: S.me.id, nama_pencatat: who });
  await ins('kembali_log', { kembali_id: k.id, tipe: 'masuk_bst', n, bedengan: bed, lot_id: lotId, oleh: S.me.id, nama_pencatat: who });
}
function procSheet(k, act, shell) {
  const max = kSisa(k), beds = bstFor(k.jenis), src = S.kirim.find(x => x.lot_id === k.lot_src);
  const title = act === 'mati' ? (k.kondisi === 'sehat' ? 'Mati / afkir saat diperiksa' : 'Afkir mati / dibuang') : k.kondisi === 'sehat' ? 'Setujui masuk bedengan BST' : 'Afkir pulih → BST';
  const bedRow = (sel, n) => `<div class="row pfrow" style="flex-wrap:nowrap;gap:6px"><select class="pfB" aria-label="Bedengan tujuan">${beds.map(x => `<option value="${x.kode}" ${x.kode === sel ? 'selected' : ''}>${x.kode} · muat ${fmt(roomOf(x.kode))}${L.lotsIn(x.kode).some(l => l.jenis === k.jenis) ? ' · jenis sama' : L.fill(x.kode) ? '' : ' · kosong'}</option>`).join('')}</select><input class="pfN" type="number" min="0" inputmode="numeric" value="${n}" style="width:90px" aria-label="Jumlah"></div>`;
  const first = beds.find(x => x.kode === src?.bedengan) || beds.find(x => L.lotsIn(x.kode).some(l => l.jenis === k.jenis)) || beds[0];
  sheet(`<form class="stack" id="pf"><h2>${title}</h2><p class="small" style="margin:0">${esc(jn(k.jenis))} dari ${esc(G.blokName(S.blokMap[k.blok_id]))} · tersisa ${fmt(max)}</p>
    ${act === 'mati' ? `<label class="f" for="pfN">Jumlah<input id="pfN" type="number" min="1" max="${max}" inputmode="numeric" value="${max}"></label>` : beds.length ? `<div class="stack" style="gap:6px"><span class="small"><b>Bedengan BST tujuan</b> · boleh dibagi ke beberapa bedengan</span><div id="pfRows">${bedRow(first?.kode, Math.min(max, first ? roomOf(first.kode) : max))}</div><button type="button" class="btn ghost sm" id="pfAdd">+ Bedengan lain</button><div class="small" id="pfT"></div></div>` : '<p class="err">Tidak ada bedengan BST yang muat.</p>'}
    ${crewName()}<p class="err" id="pfE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const rows = () => [...box.querySelectorAll('.pfrow')].map(r => ({ bed: r.querySelector('.pfB').value, n: Number(r.querySelector('.pfN').value) || 0 }));
    const show = () => { const t = box.querySelector('#pfT'); if (t) t.textContent = `Total ${fmt(rows().reduce((a, r) => a + r.n, 0))} dari ${fmt(max)}`; };
    box.addEventListener('input', show); show();
    const add = box.querySelector('#pfAdd'); if (add) add.addEventListener('click', () => { const used = rows().reduce((a, r) => a + r.n, 0); const nx = beds.find(x => !rows().some(r => r.bed === x.kode)); box.querySelector('#pfRows').insertAdjacentHTML('beforeend', bedRow(nx?.kode, Math.max(0, max - used))); show(); });
    box.querySelector('#pf').addEventListener('submit', async e => {
      e.preventDefault(); const er = box.querySelector('#pfE'), who = getCrew(box); const fail = m => { er.textContent = m; er.hidden = false; };
      if (!who) return fail('Isi nama pencatat.');
      if (act === 'mati') { const n = Number(box.querySelector('#pfN').value); if (!(n > 0) || n > max) return fail(`Isi jumlah 1–${fmt(max)}.`); await ins('kembali_log', { kembali_id: k.id, tipe: 'mati', n, oleh: S.me.id, nama_pencatat: who }); toast(`${fmt(n)} bibit mati / afkir tercatat. Sisa ${fmt(max - n)}.`); close(); return renderTampung(shell); }
      const rs = rows().filter(r => r.n > 0); const tot = rs.reduce((a, r) => a + r.n, 0);
      if (!rs.length) return fail('Isi jumlah untuk minimal satu bedengan.');
      if (tot > max) return fail(`Total ${fmt(tot)} melebihi sisa ${fmt(max)}.`);
      const per = {}; rs.forEach(r => per[r.bed] = (per[r.bed] || 0) + r.n);
      for (const [bed, n] of Object.entries(per)) if (n > roomOf(bed)) return fail(`${bed} hanya muat ${fmt(roomOf(bed))} lagi.`);
      box.querySelector('button[type=submit]').disabled = true;
      for (const [bed, n] of Object.entries(per)) await toBST(k, n, bed, who, k.kondisi);
      toast(`${fmt(tot)} ${jn(k.jenis)} masuk ${Object.keys(per).join(', ')}.`); close(); renderTampung(shell);
    });
  });
}
export function renderTampung(shell) {
  const nurs = isRole('admin', 'nursery'), care = isRole('admin', 'nursery', 'crew');
  const mine = (S.kembali || []).filter(k => seesBlok(S.blokMap[k.blok_id]));
  const jalan = mine.filter(k => k.status === 'dikirim');
  const sehat = mine.filter(k => k.status === 'diterima' && k.kondisi === 'sehat' && kSisa(k) > 0);
  const afkir = mine.filter(k => k.status === 'diterima' && k.kondisi === 'afkir' && kSisa(k) > 0);
  const lap = S.blok.filter(b => seesBlok(b) && b.layer !== 'berhasil').map(b => ({ b, st: L.stokTampung(b.id), due: kembaliDue(b.id) })).filter(x => Object.keys(x.st).length);
  const row = (k, btns) => `<div class="sec"><div class="row between"><b>${esc(jn(k.jenis))}</b><span class="mono">${fmt(kSisa(k))} bibit</span></div><p class="small" style="margin:0">dari ${esc(G.blokName(S.blokMap[k.blok_id]))} · ${tgl(k.diterima_at || k.dikirim_at)} · oleh ${esc(nm(k.dikirim_oleh))}</p>${btns}</div>`;
  shell('Penampungan', 'Bibit kembali dari lapangan', `<div class="stack">
    <div class="card stack"><h2>Dalam perjalanan kembali (${jalan.length})</h2>${jalan.map(k => `<div class="row between"><span class="small"><b>${esc(jn(k.jenis))} ${fmt(k.n)}</b> · ${k.kondisi === 'afkir' ? 'afkir' : 'sisa sehat'} · dari ${esc(G.blokName(S.blokMap[k.blok_id]))}</span>${nurs ? `<button class="btn sm" data-kt="${k.id}">Terima</button>` : '<span class="small muted">menunggu nursery</span>'}</div>`).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
    <div class="card stack"><h2>Sisa sehat · menunggu persetujuan GL Nursery (${sehat.length})</h2>${sehat.map(k => row(k, nurs ? `<div class="grid2"><button class="btn ghost sm" data-km="${k.id}">Mati / afkir, dibuang</button><button class="btn sm" data-ks="${k.id}">Setujui → bedengan BST</button></div>` : '')).join('')}${sehat.length && nurs ? '<p class="note" style="margin:0">Bila sebagian bibit ternyata mati saat diperiksa (mis. kembali 100, hidup 60), catat dulu yang mati lewat <b>Mati / afkir, dibuang</b>, lalu setujui sisanya ke bedengan BST.</p>' : ''}${sehat.length ? '' : '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
    <div class="card stack"><h2>Afkir dari lapangan · dirawat (${afkir.length})</h2>${afkir.map(k => row(k, care ? `<div class="grid2"><button class="btn ghost sm" data-km="${k.id}">Mati, dibuang</button><button class="btn sm" data-kp="${k.id}">Pulih → BST</button></div>` : '')).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
    ${matBalikCard(nurs)}
    ${afkirCard()}
    ${lap.length ? `<div class="card stack"><h2>Masih di lapangan (${lap.length} blok)</h2><div class="alert warn">Sebelum stock opname bulanan, semua bibit di lapangan harus sudah kembali ke nursery. Setelah blok closing, sisa dikembalikan ≤ 3 hari.</div><div class="list">${lap.map(x => `<a class="item" href="#blok/${encodeURIComponent(x.b.id)}"><div class="grow"><b>${esc(G.blokName(x.b))}</b><span>${Object.entries(x.st).map(([k, v]) => esc(jn(k)) + ' ' + fmt(v)).join(' · ')}</span></div>${x.due != null ? `<span class="pill ${x.due < 0 ? 's-bad' : 's-warn'}">${x.due < 0 ? 'Lewat ' + (-x.due) + ' hari' : 'Kembalikan ≤ ' + x.due + ' hari'}</span>` : '<span class="pill s-pend">Berjalan</span>'}</a>`).join('')}</div><p class="note">Pengembalian dicatat oleh vendor atau GL dari halaman blok (tombol Kembalikan ke nursery).</p></div>` : ''}
  </div>`);
  bindBeli(document.getElementById('main'), () => renderTampung(shell));
  $$('[data-kt]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; await upd('kembali', { id: b.dataset.kt }, { status: 'diterima', diterima_oleh: S.me.id, diterima_at: new Date().toISOString() }); toast('Diterima di penampungan.'); renderTampung(shell); }));
  const find = id => S.kembali.find(x => x.id === id);
  $$('[data-ks]').forEach(b => b.addEventListener('click', () => procSheet(find(b.dataset.ks), 'bst', shell)));
  $$('[data-kp]').forEach(b => b.addEventListener('click', () => procSheet(find(b.dataset.kp), 'bst', shell)));
  $$('[data-km]').forEach(b => b.addEventListener('click', () => procSheet(find(b.dataset.km), 'mati', shell)));
  $$('[data-ms]').forEach(b => b.addEventListener('click', () => sisaMatSheet(S.kirim_mat.find(x => x.id === b.dataset.ms), () => renderTampung(shell))));
}
function qtySheet(title, max, extra, onOk) {
  sheet(`<form class="stack" id="qf"><h2>${esc(title)}</h2><label class="f" for="qN">Jumlah <small>maks ${fmt(max)}</small><input id="qN" type="number" min="1" max="${max}" inputmode="numeric" value="${max}"></label>${extra || ''}<p class="note">Dikonfirmasi bersama orang nursery dan orang lapangan.</p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    box.querySelector('#qf').addEventListener('submit', async e => { e.preventDefault(); const n = Number(box.querySelector('#qN').value); if (!(n > 0) || n > max) return toast(`Isi jumlah 1–${fmt(max)}.`); await onOk(n, box); close(); });
  });
}

// ---------- gudang ----------
let gTab = 'material', gQ = '';
const KEP = ['Pemupukan', 'Penyemprotan', 'Penanaman', 'Penyulaman', 'Pengisian polybag', 'Penyapihan', 'Spraying fungisida', 'Spraying insektisida', 'Improvement', 'Lainnya'];
const LOK = ['Nursery', 'Highwall', 'Enviro', 'Area improvement', 'Area keterlanjuran', 'Setpond', 'Pembuangan'];
const grp = (list, row) => { const g = {}; list.forEach(x => { const k = x.kategori || 'Tanpa kategori'; (g[k] = g[k] || []).push(x); }); return Object.keys(g).sort().map(k => `<h3 style="margin:12px 0 4px">${esc(k)} (${g[k].length})</h3><div class="list">${g[k].map(row).join('')}</div>`).join('') || '<p class="muted">Tidak ada.</p>'; };
// Penerimaan barang: satu surat jalan / PO untuk banyak barang, satu foto bukti; barang baru bisa langsung ditambahkan
function terimaBarangSheet(shell) {
  const can = isRole('admin', 'nursery'); const names = S.barang.filter(m => m.aktif !== false).map(m => m.nama).sort();
  const cats = [...new Set(S.barang.map(m => m.kategori).filter(Boolean))].sort();
  const row = () => `<div class="sec tbrow stack" style="gap:6px"><div class="grid2" style="grid-template-columns:1fr 100px auto;align-items:end"><label class="f">Barang<input class="tbB" list="dlBrg" placeholder="ketik nama barang"></label><label class="f">Jumlah<input class="tbN" type="number" min="0" step="any" inputmode="decimal"></label><button type="button" class="btn ghost sm tbDel" aria-label="Hapus">✕</button></div>
    <p class="small tbInfo" style="margin:0"></p><div class="grid2 tbNew" hidden><label class="f">Kategori<input class="tbK" list="dlKat"></label><label class="f">Satuan<input class="tbS" list="dlSat" placeholder="kg, roll, lembar"></label></div></div>`;
  sheet(`<form class="stack" id="tb"><h2>Penerimaan barang</h2>
    <div class="grid2"><label class="f" for="tbV">Pemasok<input id="tbV" placeholder="nama toko / vendor"></label><label class="f" for="tbD">No. surat jalan / PO<input id="tbD" placeholder="mis. SJ-0123"></label></div>
    <button type="button" class="btn ghost block" id="tbF">Foto bukti (surat jalan / DO / PO)</button><p class="note" id="tbFs" style="margin:0">Belum ada bukti.</p>
    <datalist id="dlBrg">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="dlKat">${cats.map(n => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="dlSat">${['kg', 'gram', 'sak', 'liter', 'ml', 'pcs', 'roll', 'lembar', 'meter', 'botol', 'pak', 'dus', 'karung', 'unit'].map(n => `<option value="${n}">`).join('')}</datalist>
    <div id="tbRows">${row()}</div><button type="button" class="btn ghost sm" id="tbAdd">+ Barang lain</button>
    ${crewName()}<p class="err" id="tbE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit" id="tbOk">Simpan semua</button></div></form>`, (box, close) => {
    const q = x => box.querySelector(x); let bukti = null;
    const find = n => S.barang.find(m => m.nama.toLowerCase() === String(n).trim().toLowerCase());
    const bind = r => { const upd1 = () => { const nm1 = r.querySelector('.tbB').value.trim(), m = find(nm1), info = r.querySelector('.tbInfo'); r.querySelector('.tbNew').hidden = !nm1 || !!m;
        info.innerHTML = !nm1 ? '' : m ? `Stok sekarang ${m.stok == null ? 'belum dihitung' : fmt(m.stok, 2)} ${esc(m.satuan || '')} · masuk dalam satuan <b>${esc(m.satuan || '-')}</b>` : can ? '<b>Barang baru</b>: isi kategori dan satuan, otomatis ditambahkan ke daftar.' : '<b style="color:var(--bad)">Barang belum terdaftar.</b> Barang baru hanya bisa ditambah GL Nursery.'; };
      r.querySelector('.tbB').addEventListener('input', upd1); r.querySelector('.tbDel').addEventListener('click', () => { if (box.querySelectorAll('.tbrow').length > 1) r.remove(); else { r.querySelectorAll('input').forEach(x => x.value = ''); upd1(); } }); };
    box.querySelectorAll('.tbrow').forEach(bind);
    q('#tbAdd').addEventListener('click', () => { q('#tbRows').insertAdjacentHTML('beforeend', row()); bind([...box.querySelectorAll('.tbrow')].pop()); [...box.querySelectorAll('.tbB')].pop().focus(); });
    q('#tbF').addEventListener('click', async () => { const f = await pickPhoto({ gallery: true, title: 'Foto bukti penerimaan barang' }); if (!f) return; q('#tbFs').textContent = 'Mengunggah…'; try { const path = `bukti/terima-${Date.now()}.jpg`; await SB.upload('scan', path, f); bukti = path; q('#tbFs').textContent = 'Bukti terunggah.'; } catch (e) { bukti = null; q('#tbFs').textContent = e.net ? 'Gagal unggah: tidak ada sinyal.' : 'Gagal unggah: ' + e.message; } });
    q('#tb').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#tbE'), fail = m => { er.textContent = m; er.hidden = false; };
      const who = getCrew(box); if (!who) return fail('Isi nama pencatat.');
      const vend = q('#tbV').value.trim(), doc = q('#tbD').value.trim(); if (!vend && !doc) return fail('Isi pemasok atau nomor surat jalan / PO.');
      if (!bukti) return fail('Lampirkan foto bukti (surat jalan / DO / PO).');
      const items = {}, baru = {};
      for (const r of box.querySelectorAll('.tbrow')) {
        const nm1 = r.querySelector('.tbB').value.trim(), n = Number(r.querySelector('.tbN').value); if (!nm1 && !r.querySelector('.tbN').value) continue;
        if (!nm1) return fail('Ada baris tanpa nama barang.'); if (!(n > 0)) return fail(`Isi jumlah ${nm1}.`);
        const m = find(nm1);
        if (!m) { if (!can) return fail(`${nm1} belum terdaftar. Minta GL Nursery menambahkannya.`); const kat = r.querySelector('.tbK').value.trim(), sat = r.querySelector('.tbS').value.trim(); if (!kat || !sat) return fail(`Isi kategori dan satuan untuk barang baru ${nm1}.`); baru[nm1.toLowerCase()] = { nama: nm1.replace(/^./, c => c.toUpperCase()), kategori: kat, satuan: sat }; }
        const key = (m ? m.nama : nm1).toLowerCase(); items[key] = { nama: m ? m.nama : baru[nm1.toLowerCase()].nama, n: (items[key]?.n || 0) + n };
      }
      const list = Object.values(items); if (!list.length) return fail('Isi minimal satu barang.');
      q('#tbOk').disabled = true; const ket = ['Penerimaan', doc, vend].filter(Boolean).join(' · ') + ' · ' + who;
      try {
        for (const b of Object.values(baru)) await ins('barang', { nama: b.nama, kategori: b.kategori, satuan: b.satuan, minimum: null, stok: null, aktif: true }, { offline: false });
        for (const it of list) { const m = find(it.nama); await ins('barang_tx', { barang: it.nama, tipe: 'masuk', n: it.n, keperluan: ket, lokasi: 'Gudang', bukti, oleh: S.me.id }); await upd('barang', { nama: it.nama }, { stok: Number(m?.stok || 0) + it.n }); }
        close(); toast(`${list.length} barang diterima${Object.keys(baru).length ? `, ${Object.keys(baru).length} barang baru ditambahkan` : ''}.`, 3500); renderGudang(shell);
      } catch (x) { q('#tbOk').disabled = false; fail(x.net ? 'Butuh sinyal untuk menambah barang baru.' : x.message); }
    });
  });
}
let gKond = 'semua';
// kondisi alat: tandai rusak, sudah diperbaiki, dibuang (afkir), hilang — semua tercatat di riwayat alat
function kondisiSheet(a, shell) {
  const rs = Number(a.rusak) || 0, stok = Number(a.stok) || 0, dip = S.pinjam.filter(p => !p.kembali_at && p.alat_id === a.id).length, baikSisa = stok - rs - dip;
  const T = { rusak: ['Tandai rusak', baikSisa, 'unit baik di gudang'], baik: ['Sudah diperbaiki', rs, 'unit rusak'], buang: ['Dibuang / afkir', rs, 'unit rusak'], hilang: ['Hilang', baikSisa, 'unit baik di gudang'] };
  const log = (S.alat_log || []).filter(x => x.alat_id === a.id).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 10);
  let t = baikSisa > 0 ? 'rusak' : 'baik';
  sheet(`<form class="stack" id="ak"><h2>${esc(a.nama)}</h2><p class="small" style="margin:0">Stok ${fmt(stok)} ${esc(a.satuan || '')} · baik ${fmt(stok - rs)} · rusak ${fmt(rs)}${dip ? ' · dipinjam ' + dip : ''}</p>
    <div class="seg" style="flex-wrap:wrap">${Object.entries(T).map(([k, v]) => `<button type="button" data-t="${k}" class="${k === t ? 'on' : ''}" ${v[1] > 0 ? '' : 'disabled'}>${v[0]}</button>`).join('')}</div>
    <label class="f" for="akN">Jumlah <small id="akM"></small><input id="akN" type="number" min="1" inputmode="numeric" value="1"></label>
    <label class="f" for="akK">Keterangan <small>wajib</small><input id="akK" placeholder="mis. gagang patah, mesin mati, dibuang ke TPS"></label>${crewName()}
    ${log.length ? `<details class="sec"><summary class="small"><b>Riwayat kondisi (${log.length})</b></summary><ul class="small" style="margin:6px 0 0;padding-left:18px">${log.map(x => `<li>${tgl(x.at)} · ${esc(T[x.tipe]?.[0] || x.tipe)} ${fmt(x.n)} · ${esc(x.ket || '')} · ${esc(x.nama_pencatat || nm(x.oleh))}</li>`).join('')}</ul></details>` : ''}
    <p class="err" id="akE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
    const q = x => box.querySelector(x); const sync = () => { q('#akM').textContent = `maks ${fmt(T[t][1])} ${T[t][2]}`; };
    box.querySelectorAll('[data-t]').forEach(x => x.addEventListener('click', () => { t = x.dataset.t; box.querySelectorAll('[data-t]').forEach(y => y.classList.toggle('on', y === x)); sync(); })); sync();
    q('#ak').addEventListener('submit', async e => {
      e.preventDefault(); const er = q('#akE'), fail = m => { er.textContent = m; er.hidden = false; };
      const n = Math.round(Number(q('#akN').value)), ket = q('#akK').value.trim(), who = getCrew(box);
      if (!who) return fail('Isi nama pencatat.'); if (!(n > 0)) return fail('Isi jumlah.'); if (n > T[t][1]) return fail(`Maksimal ${fmt(T[t][1])} ${T[t][2]}.`); if (!ket) return fail('Isi keterangan.');
      const patch = t === 'rusak' ? { rusak: rs + n } : t === 'baik' ? { rusak: rs - n } : t === 'buang' ? { rusak: rs - n, stok: stok - n } : { stok: stok - n };
      try { await upd('alat', { id: a.id }, patch, { offline: false }); await ins('alat_log', { alat_id: a.id, tipe: t, n, ket, oleh: S.me.id, nama_pencatat: who }); close(); toast(`${a.nama}: ${T[t][0].toLowerCase()} ${fmt(n)}.`); renderGudang(shell); }
      catch (x) { fail(x.net ? 'Butuh sinyal.' : x.message); }
    });
  });
}
export function renderGudang(shell) {
  const can = isRole('admin', 'nursery', 'crew');
  const st = m => m.stok == null ? ['s-idle', 'Perlu opname'] : Number(m.stok) < Number(m.minimum) ? ['s-warn', 'Di bawah minimum'] : ['s-ok', 'Aman'];
  const dip = S.pinjam.filter(p => !p.kembali_at);
  const alat = S.alat.filter(a => a.aktif !== false && (!gQ || a.nama.toLowerCase().includes(gQ.toLowerCase())));
  shell('Gudang', null, `<div class="stack">
    <div class="seg"><button data-g="material" class="${gTab === 'material' ? 'on' : ''}">Habis pakai</button><button data-g="alat" class="${gTab === 'alat' ? 'on' : ''}">Alat dipinjam</button></div>
    ${gTab === 'material' ? `<input id="gq" placeholder="Cari barang" value="${esc(gQ)}" aria-label="Cari barang">${isRole('admin', 'nursery', 'crew') ? '<button class="btn block" id="gTrm">Penerimaan barang (satu surat jalan, banyak barang)</button>' : ''}${isRole('admin', 'nursery') ? `<button class="btn ghost block" id="gNew">+ Tambah barang baru${gQ && !S.barang.some(m => m.nama.toLowerCase().includes(gQ.toLowerCase())) ? ` "${esc(gQ)}"` : ''}</button>` : ''}${grp(S.barang.filter(m => m.aktif !== false && (!gQ || (m.nama + ' ' + (m.kategori || '')).toLowerCase().includes(gQ.toLowerCase()))), m => { const [c, t] = st(m); return `<div class="item"><div class="grow"><b>${esc(m.nama)}</b><span>${m.stok == null ? '–' : fmt(m.stok, Number(m.stok) % 1 ? 2 : 0)} ${esc(m.satuan)} · min ${fmt(m.minimum)} ${esc(m.satuan)}</span></div><span class="pill ${c}">${t}</span>${can ? `<button class="btn ghost sm" data-bx="${esc(m.nama)}">Catat</button>` : ''}</div>`; })}<p class="note">Stok dihitung dari masuk − keluar. Item "Perlu opname" menunggu hitung fisik. Kohe 25 kg/sak, arang sekam 25 kg/sak.</p>`
      : `<input id="gq" placeholder="Cari alat" value="${esc(gQ)}" aria-label="Cari alat">
        <div class="seg" role="group" aria-label="Kondisi"><button data-kf="semua" class="${gKond === 'semua' ? 'on' : ''}">Semua</button><button data-kf="baik" class="${gKond === 'baik' ? 'on' : ''}">Baik</button><button data-kf="rusak" class="${gKond === 'rusak' ? 'on' : ''}">Rusak (${S.alat.filter(a => a.aktif !== false && Number(a.rusak) > 0).length})</button></div>
        <div class="card stack"><h2>Sedang dipinjam (${dip.length})</h2>${dip.map(p => `<div class="item"><div class="grow"><b>${esc(S.alat.find(a => a.id === p.alat_id)?.nama)}</b><span>${esc(p.peminjam)} · ${esc(p.ket)} · ${tgl(p.at)}${p.oleh !== S.me.id ? ' · dicatat ' + esc(nm(p.oleh)) : ''}</span></div>${isRole('viewer') ? '' : `<button class="btn sm" data-kb="${p.id}">Kembali</button>`}</div>`).join('') || '<p class="muted small" style="margin:0">Tidak ada.</p>'}</div>
        ${grp(alat.filter(a => gKond === 'semua' || (gKond === 'rusak' ? Number(a.rusak) > 0 : (Number(a.stok) || 0) - (Number(a.rusak) || 0) > 0)), a => { const n = dip.filter(p => p.alat_id === a.id).length, rs = Number(a.rusak) || 0, baik = (Number(a.stok) || 0) - rs, avail = baik - n; return `<div class="item"><div class="grow"><b>${esc(a.nama)}</b><span>${esc(a.kategori || '')} · stok ${a.stok ?? '–'} ${esc(a.satuan || '')} · <b style="color:var(--ok)">baik ${fmt(baik)}</b>${rs ? ` · <b style="color:var(--bad)">rusak ${fmt(rs)}</b>` : ''}${n ? ' · dipinjam ' + n : ''}${a.ket ? ' · ' + esc(a.ket) : ''}</span></div>${isRole('viewer') ? '' : `<div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn ghost sm" data-ak="${a.id}">Kondisi</button><button class="btn ghost sm" data-pj="${a.id}" ${avail > 0 ? '' : 'disabled'}>Pinjam</button></div>`}</div>`; })}`}</div>`);
  $$('[data-g]').forEach(b => b.addEventListener('click', () => { gTab = b.dataset.g; renderGudang(shell); }));
  $$('[data-kf]').forEach(b => b.addEventListener('click', () => { gKond = b.dataset.kf; renderGudang(shell); }));
  $$('[data-ak]').forEach(b => b.addEventListener('click', () => kondisiSheet(S.alat.find(x => x.id === +b.dataset.ak), shell)));
  const q = $('#gq'); if (q) q.addEventListener('change', e => { gQ = e.target.value; renderGudang(shell); });
  const gt = $('#gTrm'); if (gt) gt.addEventListener('click', () => terimaBarangSheet(shell));
  const gn = $('#gNew'); if (gn) gn.addEventListener('click', async () => { const { barangSheet } = await import('./master.js'); const exists = gQ && S.barang.some(m => m.nama.toLowerCase().includes(gQ.toLowerCase())); barangSheet(null, shell, { nama: exists ? '' : gQ.trim().replace(/^./, c => c.toUpperCase()), after: n => { gQ = n; renderGudang(shell); } }); });
  $$('[data-pj]').forEach(b => b.addEventListener('click', () => {
    const a = S.alat.find(x => x.id === +b.dataset.pj);
    sheet(`<form class="stack" id="pj"><h2>Pinjam ${esc(a.nama)}</h2><label class="f" for="pjN">Nama peminjam<input id="pjN" value="${isRole('crew') ? '' : esc(S.me.nama)}" required></label><label class="f" for="pjK">Keterangan pemakaian<input id="pjK" required placeholder="mis. penyiangan HRP-10"></label><p class="note">Dicatat oleh akun ${esc(S.me.nama)}.</p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Pinjam</button></div></form>`, (box, close) => {
      box.querySelector('#pj').addEventListener('submit', async e => { e.preventDefault(); const n = box.querySelector('#pjN').value.trim(), k = box.querySelector('#pjK').value.trim(); if (!n || !k) return toast('Isi nama peminjam dan keterangan.'); await ins('pinjam', { id: uid(), alat_id: a.id, peminjam: n, ket: k, oleh: S.me.id }); close(); toast(`${a.nama} dipinjam ${n}.`); renderGudang(shell); });
    });
  }));
  $$('[data-kb]').forEach(b => b.addEventListener('click', () => {
    sheet(`<div class="stack"><h2>Pengembalian alat</h2><label class="f" for="kd">Kondisi<select id="kd"><option>Baik</option><option>Rusak</option><option>Hilang</option></select></label><div class="grid2"><button class="btn ghost" data-close>Batal</button><button class="btn" id="kdOk">Simpan</button></div></div>`, (box, close) => {
      box.querySelector('#kdOk').addEventListener('click', async () => {
        const kd = box.querySelector('#kd').value, pj = S.pinjam.find(x => x.id === b.dataset.kb), a = S.alat.find(x => x.id === pj?.alat_id);
        await upd('pinjam', { id: b.dataset.kb }, { kembali_at: new Date().toISOString(), kondisi: kd });
        if (a && kd === 'Rusak') { await upd('alat', { id: a.id }, { rusak: (Number(a.rusak) || 0) + 1 }); await ins('alat_log', { alat_id: a.id, tipe: 'rusak', n: 1, ket: `kembali rusak dari ${pj.peminjam}`, oleh: S.me.id }).catch(() => {}); }
        if (a && kd === 'Hilang') { await upd('alat', { id: a.id }, { stok: Math.max(0, (Number(a.stok) || 0) - 1) }); await ins('alat_log', { alat_id: a.id, tipe: 'hilang', n: 1, ket: `hilang saat dipinjam ${pj.peminjam}`, oleh: S.me.id }).catch(() => {}); }
        close(); toast(kd === 'Baik' ? 'Alat kembali.' : kd === 'Rusak' ? 'Alat kembali, tercatat rusak.' : 'Tercatat hilang, stok dikurangi 1.'); renderGudang(shell);
      });
    });
  }));
  $$('[data-bx]').forEach(b => b.addEventListener('click', () => {
    const m = S.barang.find(x => x.nama === b.dataset.bx);
    const lok = [...S.blok.filter(x => x.layer !== 'berhasil' && x.nama).map(x => x.nama), ...LOK];
    sheet(`<form class="stack" id="bx"><div class="row between"><h2>${esc(m.nama)}</h2>${isRole('admin', 'nursery') ? '<button type="button" class="btn ghost sm" id="bxEd">Ubah nama / satuan</button>' : ''}</div><div class="seg"><button type="button" class="on" data-t="keluar">Keluar</button><button type="button" data-t="masuk">Masuk</button><button type="button" data-t="opname">Opname</button></div>
      <label class="f" for="bxN"><span id="bxL">Jumlah (${esc(m.satuan)})</span><input id="bxN" type="number" min="0" step="any" inputmode="decimal"></label>
      <div id="bxK"><div class="grid2"><label class="f" for="bxP">Keperluan<select id="bxP">${KEP.map(k => `<option>${k}</option>`).join('')}</select></label><label class="f" for="bxO">Lokasi<select id="bxO">${lok.map(k => `<option>${esc(k)}</option>`).join('')}</select></label></div></div>
      <div id="bxM" hidden><button type="button" class="btn ghost block" id="bxF">Foto bukti (PO / surat jalan / DO)</button><p class="note" id="bxFs">Belum ada bukti.</p></div>
      <p class="err" id="bxE" hidden></p><div class="grid2"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">Simpan</button></div></form>`, (box, close) => {
      let tipe = 'keluar', bukti = null;
      const be = box.querySelector('#bxEd'); if (be) be.addEventListener('click', async () => { close(); const { barangSheet } = await import('./master.js'); barangSheet(m, shell, { after: n => { gQ = n; renderGudang(shell); } }); });
      box.querySelectorAll('[data-t]').forEach(x => x.addEventListener('click', () => { tipe = x.dataset.t; box.querySelectorAll('[data-t]').forEach(y => y.classList.toggle('on', y === x)); box.querySelector('#bxK').hidden = tipe !== 'keluar'; box.querySelector('#bxM').hidden = tipe !== 'masuk'; box.querySelector('#bxL').textContent = tipe === 'opname' ? `Hasil hitung fisik (${m.satuan})` : `Jumlah (${m.satuan})`; }));
      box.querySelector('#bxF').addEventListener('click', async () => { const f = await pickPhoto({ gallery: true, title: 'Foto bukti barang masuk' }); if (!f) return; try { bukti = `bukti/${Date.now()}.jpg`; await SB.upload('scan', bukti, f); box.querySelector('#bxFs').textContent = 'Bukti terunggah.'; } catch (e) { bukti = null; toast(e.message); } });
      box.querySelector('#bx').addEventListener('submit', async e => {
        e.preventDefault(); const n = Number(box.querySelector('#bxN').value), er = box.querySelector('#bxE');
        if (!(n >= 0) || box.querySelector('#bxN').value === '' || (tipe !== 'opname' && n <= 0)) { er.textContent = 'Isi jumlah.'; er.hidden = false; return; }
        if (tipe === 'keluar' && m.stok == null) { er.textContent = 'Stok belum valid. Lakukan opname dulu.'; er.hidden = false; return; }
        if (tipe === 'keluar' && n > Number(m.stok)) { er.textContent = `Stok hanya ${fmt(m.stok, 2)}.`; er.hidden = false; return; }
        if (tipe === 'masuk' && !bukti) { er.textContent = 'Lampirkan foto bukti barang masuk.'; er.hidden = false; return; }
        const stok = tipe === 'opname' ? n : Number(m.stok || 0) + (tipe === 'masuk' ? n : -n);
        await ins('barang_tx', { barang: m.nama, tipe, n: tipe === 'opname' ? n - Number(m.stok || 0) : n, keperluan: tipe === 'keluar' ? box.querySelector('#bxP').value : tipe === 'opname' ? 'Penyesuaian opname' : 'Barang masuk', lokasi: tipe === 'keluar' ? box.querySelector('#bxO').value : 'Gudang', bukti, oleh: S.me.id });
        await upd('barang', { nama: m.nama }, { stok });
        // material pekerjaan (NPK / pupuk kandang / LCC) yang dikeluarkan ke blok aktif ikut tercatat sebagai kiriman, agar bisa diterima GL / vendor
        let ke = null; if (tipe === 'keluar') { const lk = box.querySelector('#bxO').value; ke = L.matDemand().find(d => d.b.nama === lk && d.match(m)); if (ke) await ins('kirim_mat', { id: uid(), periode_id: ke.p.id, blok_id: ke.b.id, kel: ke.kel, barang: m.nama, n, dikirim_oleh: S.me.id }); }
        close(); toast(ke ? `Tersimpan. ${m.nama} ${fmt(n, 1)} ${m.satuan} juga tercatat dikirim ke ${G.blokName(ke.b)} — menunggu diterima di lapangan.` : 'Tersimpan.', ke ? 4500 : 2500); renderGudang(shell);
      });
    });
  }));
}
