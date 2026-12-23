'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 12));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const tgl = s => s ? s.split('-').reverse().join('/') : '';
const badge = s => `<span class="badge b-${esc(s)}">${esc(s)}</span>`;
const icon = n => `<span class="ic"><img src="https://unpkg.com/lucide-static@latest/icons/${n}.svg" alt="" crossorigin="anonymous"></span>`;

const MENU = [
  ['dashboard', 'DASHBOARD', 'layout-dashboard'], ['temuan', 'REKAP TEMUAN', 'clipboard-list'],
  ['manpower', 'MANPOWER & POSISI KERJA', 'users'], ['patrol', 'FORM PATROL', 'shield-check'],
  ['aktivitas', 'AKTIVITAS HARIAN', 'calendar-check'], ['sakit', 'DATA KARYAWAN SAKIT', 'heart-pulse'],
  ['talk', 'SAFETY TALK', 'megaphone']
];
let user = null, M = null, dirty = false, lastHash = '';
const canWrite = () => user.role !== 'VIEWER';
const menus = () => MENU.filter(m => m[0] !== 'sakit' || user.sakit);

/* ---------- UI dasar ---------- */
function toast(msg, bad) {
  $('#toast').innerHTML = `<div class="${bad ? 'bad' : ''}">${esc(msg)}</div>`;
  clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').innerHTML = '', bad ? 6000 : 3000);
}
function loading(text) { $('#loading').hidden = !text; if (text) $('#loadingText').textContent = text; }
function sync(text, cls) { const s = $('#sync'); s.textContent = text; s.className = 'pill ' + (cls || ''); }
function conn() { const on = navigator.onLine, c = $('#conn'); c.textContent = on ? 'Online' : 'Offline'; c.className = 'pill ' + (on ? '' : 'bad'); }
addEventListener('online', conn); addEventListener('offline', conn);

async function api(action, data, text) {
  loading(text || 'Memuat…');
  try { return await Api.call(action, data); }
  catch (e) { if (e.code === 'AUTH' && action !== 'login') logout(); toast(e.message, true); throw e; }
  finally { loading(); }
}
async function kirim(action, data) {
  sync('Mengunggah…');
  try {
    const r = await api(action, data, 'Mengunggah & menyimpan…');
    sync('Tersimpan ' + new Date().toTimeString().slice(0, 5), 'ok');
    dirty = false;
    return r;
  } catch (e) { sync('Belum tersimpan', 'bad'); throw e; }
}
function modal(html) {
  const m = $('#modal'); m.hidden = false;
  m.innerHTML = `<div><button class="sec full" data-close>Tutup</button>${html}</div>`;
  $('[data-close]', m).onclick = closeModal;
  return m.firstElementChild;
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; dirty = false; }

/* ---------- Kompres foto ---------- */
const MAX_SIDE = 1280, TARGET = 300 * 1024;
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';
const bytesOf = url => Math.floor((url.length - url.indexOf(',') - 1) * 3 / 4);
async function compress(file) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { throw new Error('Berkas ini tidak bisa dibaca sebagai foto.'); }
  let scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height)), url;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  for (;;) {
    c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.78, 0.7, 0.62, 0.55]) {
      url = c.toDataURL('image/jpeg', q);
      if (bytesOf(url) <= TARGET) { img.close(); return url; }
    }
    scale *= 0.85;
  }
}

const fotoCache = new Map();
async function getFoto(url) {
  if (!fotoCache.has(url)) fotoCache.set(url, (await Api.call('getFoto', { url })).data);
  return fotoCache.get(url);
}
const urls = v => String(v || '').split('\n').filter(Boolean);

/* Komponen foto: kamera atau galeri, preview, ukuran sebelum/sesudah. */
function photoBox(el, label, max, existing = []) {
  const state = { keep: existing.slice(), baru: [], busy: false, changed: false };
  el.className = 'photo';
  el.innerHTML = `<label>${esc(label)}</label><div class="row"><button type="button" class="sec" data-cam>📷 Kamera</button><button type="button" class="sec" data-gal>🖼 Galeri</button></div>
    <input type="file" accept="image/*" capture="environment" hidden><input type="file" accept="image/*" ${max > 1 ? 'multiple' : ''} hidden><div class="thumbs"></div>`;
  const [cam, gal] = el.querySelectorAll('input'), box = $('.thumbs', el);
  $('[data-cam]', el).onclick = () => cam.click(); $('[data-gal]', el).onclick = () => gal.click();
  function draw() {
    box.innerHTML = '';
    [...state.keep.map(u => ({ old: u })), ...state.baru].forEach(p => {
      const d = document.createElement('div'); d.className = 'thumb';
      d.innerHTML = `<img alt="Preview ${esc(label)}"><button type="button" aria-label="Hapus foto">✕</button><span>${p.old ? 'Tersimpan' : kb(p.before) + ' → ' + kb(p.after)}</span>`;
      if (p.old) getFoto(p.old).then(src => $('img', d).src = src).catch(() => {}); else $('img', d).src = p.url;
      $('button', d).onclick = () => {
        if (!confirm('Hapus foto ini?')) return;
        p.old ? state.keep.splice(state.keep.indexOf(p.old), 1) : state.baru.splice(state.baru.indexOf(p), 1);
        state.changed = dirty = true; draw();
      };
      box.appendChild(d);
    });
  }
  cam.onchange = gal.onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    state.busy = true; loading('Mengompres foto…');
    try {
      for (const f of files) {
        if (max === 1) { state.keep = []; state.baru = []; }
        if (state.keep.length + state.baru.length >= max) { toast(`Maksimal ${max} foto.`, true); break; }
        const url = await compress(f);
        state.baru.push({ url, before: f.size, after: bytesOf(url) });
        state.changed = dirty = true;
      }
    } catch (err) { toast(err.message, true); }
    state.busy = false; loading(); draw();
  };
  draw();
  return { state, apply(data, name) { if (state.changed) { data[name] = state.keep; data[name + 'Baru'] = state.baru.map(p => p.url); } } };
}

/* ---------- Definisi form ---------- */
const F = (name, label, type, opt = {}) => ({ name, label, type, ...opt });
const DEF = {
  temuan: { judul: 'REKAP TEMUAN', save: 'saveTemuan', fields: () => [
    F('tanggal', 'Tanggal', 'date', { req: 1, def: today() }), F('kategori', 'Kategori', 'select', { req: 1, options: M.kategori }),
    F('divisi', 'Divisi', 'select', { req: 1, options: M.divisi }), F('area', 'Area / Lokasi', 'list', { req: 1, options: M.area }),
    F('temuan', 'Temuan / Kondisi', 'textarea', { req: 1 }), F('bahaya', 'Potensi Bahaya', 'textarea'),
    F('tindakan', 'Tindakan Perbaikan / Rekomendasi', 'textarea'), F('pic', 'Team Leader / PIC', 'list', { options: M.leader }),
    F('status', 'Status / Progress', 'select', { req: 1, options: M.status, def: 'Open' }),
    F('fotoBefore', 'Foto Before', 'photo', { max: 1 }), F('fotoAfter', 'Foto After', 'photo', { max: 1 })] },
  aktivitas: { judul: 'LOG AKTIVITAS HARIAN TIM K3 & OPERASIONAL', save: 'saveAktivitas', fields: () => [
    F('tanggal', 'Tanggal', 'date', { req: 1, def: today() }), F('jam', 'Jam Kerja', 'range', { req: 1 }),
    F('aktivitas', 'Aktivitas Utama', 'list', { req: 1, options: M.jenis }), F('area', 'Area / Fokus', 'textarea'),
    F('output', 'Output / Bukti Kegiatan', 'textarea'), F('dokumentasi', 'Dokumentasi', 'photo', { max: 4 }),
    F('status', 'Status', 'select', { req: 1, options: M.statusAktivitas, def: 'Selesai' })] },
  sakit: { judul: 'DATA KARYAWAN SAKIT / OBSERVASI KLINIK', save: 'saveKaryawanSakit', fields: () => [
    F('tanggal', 'Hari / Tanggal', 'date', { req: 1, def: today() }), F('jam', 'Jam', 'time', { req: 1, def: new Date().toTimeString().slice(0, 5) }),
    F('nama', 'Nama Karyawan', 'text', { req: 1 }), F('bagian', 'Bagian / Dept', 'select', { req: 1, options: M.bagian }),
    F('pt', 'PT / Company', 'list', { options: M.pt }), F('tensi', 'Tensi (TD)', 'text', { placeholder: '120/80' }),
    F('keluhan', 'Keluhan / Diagnosa', 'textarea', { req: 1 }), F('status', 'Status Akhir', 'select', { req: 1, options: M.statusAkhir })] },
  talk: { judul: 'REKAPITULASI PELAKSANAAN SAFETY TALK / BRIEFING K3', save: 'saveSafetyTalk', fields: () => [
    F('tanggal', 'Tanggal', 'date', { req: 1, def: today() }), F('bagian', 'Bagian / Dept', 'select', { req: 1, options: M.bagian }),
    F('shift', 'Shift', 'select', { req: 1, options: M.shift }), F('materi', 'Materi Pembahasan / Edukasi K3', 'textarea', { req: 1 }),
    F('dokumentasi', 'Dokumentasi', 'photo', { max: 4 })] }
};
const SAVE_KATEGORI = 'saveManpower';

let fieldSeq = 0;
function fieldHtml(f, v) {
  const id = 'f' + (++fieldSeq), req = f.req ? 'required' : '', star = f.req ? ' *' : '';
  if (f.type === 'photo') return `<div data-photo="${f.name}"></div>`;
  const lab = `<label for="${id}">${esc(f.label)}${star}</label>`;
  if (f.type === 'select') {
    const opts = f.options.includes(v) || !v ? f.options : [v, ...f.options];
    return lab + `<select id="${id}" name="${f.name}" ${req}><option value="">– pilih –</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  }
  if (f.type === 'textarea') return lab + `<textarea id="${id}" name="${f.name}" maxlength="3000" ${req}>${esc(v)}</textarea>`;
  if (f.type === 'list') return lab + `<input id="${id}" name="${f.name}" list="${id}l" value="${esc(v)}" maxlength="200" autocomplete="off" ${req}><datalist id="${id}l">${f.options.map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
  if (f.type === 'range') {
    const [a, b] = String(v || '').split(' - ');
    return `<label>${esc(f.label)}${star} (HH:MM - HH:MM)</label><div class="row"><input type="time" name="${f.name}_a" value="${esc(a)}" aria-label="Jam mulai" ${req}><input type="time" name="${f.name}_b" value="${esc(b)}" aria-label="Jam selesai" ${req}></div>`;
  }
  return lab + `<input id="${id}" type="${f.type}" name="${f.name}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" maxlength="200" ${req}>`;
}

/* Form tambah / ubah. ID transaksi tetap sama saat simpan ulang sehingga tidak dobel. */
function openForm(key, { row, preset = {}, fields, action, done } = {}) {
  fields = fields || DEF[key].fields();
  let id = row ? row.id : uid();
  const box = modal(`<h1>${row ? 'Ubah' : 'Tambah'} – ${esc(DEF[key].judul)}</h1><form class="card">${fields.map(f => fieldHtml(f, row ? row[f.name] : preset[f.name] || f.def || '')).join('')}<button class="full">Simpan</button></form>`);
  const form = $('form', box), photos = {};
  fields.filter(f => f.type === 'photo').forEach(f => photos[f.name] = photoBox($(`[data-photo="${f.name}"]`, form), f.label, f.max, row ? urls(row[f.name]) : []));
  form.oninput = () => dirty = true;
  form.onsubmit = async e => {
    e.preventDefault();
    if (Object.values(photos).some(p => p.state.busy)) return toast('Tunggu kompresi foto selesai.', true);
    const data = { id };
    fields.forEach(f => {
      if (f.type === 'photo') photos[f.name].apply(data, f.name);
      else if (f.type === 'range') data[f.name] = `${form.elements[f.name + '_a'].value} - ${form.elements[f.name + '_b'].value}`;
      else data[f.name] = form.elements[f.name].value.trim();
    });
    const btn = $('button.full', form); btn.disabled = true;
    try {
      if (row) { data.versi = row.diubah || ''; await kirim('updateData', { jenis: key, data }); }
      else await kirim(action || DEF[key].save, data);
      toast('Data tersimpan.'); closeModal(); done && done(data);
    } catch (err) { btn.disabled = false; }
  };
}

/* ---------- Kolom laporan (mengikuti susunan Excel) ---------- */
const C = (h, k, w, t) => ({ h, k, w, t });
const no = C('No', '#', 5);
const KOLOM = {
  temuan: [C('Tanggal', 'tanggal', 12, 'date'), C('Kategori', 'kategori', 22), C('Divisi', 'divisi', 12), C('Area / Lokasi', 'area', 16),
    C('Temuan / Kondisi', 'temuan', 40), C('Potensi Bahaya', 'bahaya', 34), C('Tindakan Perbaikan / Rekomendasi', 'tindakan', 34),
    C('Team Leader / PIC', 'pic', 14), C('Status / Progress', 'status', 11)],
  kategori: [no, C('Tanggal', 'tanggal', 12, 'date'), C('Bagian', 'divisi', 12), C('Temuan', 'temuan', 34), C('Potensi Bahaya', 'bahaya', 30),
    C('Tindakan Perbaikkan', 'tindakan', 30), C('Before', 'fotoBefore', 14, 'photo'), C('After', 'fotoAfter', 14, 'photo'), C('Status', 'status', 10)],
  patrol: [no, C('Kategori Pengamatan', 'kategori', 24), C('Poin Yang Dipantau / Standar Safety', 'poin', 40), C('Temuan / Lokasi', 'temuanLok', 30),
    C('Potensi Bahaya', 'bahaya', 26), C('Tindakan / Rekomendasi', 'tindakan', 28), C('PIC / Team Leader', 'pic', 14)],
  aktivitas: [C('Tanggal', 'tanggal', 12, 'date'), C('Jam Kerja', 'jam', 14), C('Aktivitas Utama', 'aktivitas', 26), C('Area / Fokus', 'area', 30),
    C('Output / Bukti Kegiatan', 'output', 45), C('Dokumentasi', 'dokumentasi', 48, 'photo'), C('Status', 'status', 10)],
  sakit: [no, C('Hari / Tanggal', 'tanggal', 20, 'hari'), C('Jam', 'jam', 8), C('Nama Karyawan', 'nama', 22), C('Bagian / Dept', 'bagian', 14),
    C('PT / Company', 'pt', 14), C('Tensi (TD)', 'tensi', 10), C('Keluhan / Diagnosa', 'keluhan', 36), C('Status Akhir', 'status', 16)],
  talk: [no, C('Tanggal', 'tanggal', 12, 'date'), C('Bagian / Dept', 'bagian', 16), C('Shift', 'shift', 8),
    C('Materi Pembahasan / Edukasi K3', 'materi', 60), C('Dokumentasi', 'dokumentasi', 48, 'photo')]
};
const hari = s => ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date(s + 'T12:00').getDay()] + ', ' + tgl(s);
const cellVal = (c, r, i) => c.k === '#' ? i + 1 : c.t === 'date' ? tgl(r[c.k]) : c.t === 'hari' ? hari(r[c.k]) : r[c.k] ?? '';
function tableHtml(cols, rows) {
  return `<table><thead><tr>${cols.map(c => `<th>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) =>
    `<tr>${cols.map(c => c.t === 'photo' ? `<td>${urls(r[c.k]).map(u => `<img data-foto="${esc(u)}" alt="${esc(c.h)}">`).join('')}</td>` : `<td>${esc(cellVal(c, r, i))}</td>`).join('')}</tr>`).join('') ||
    `<tr><td colspan="${cols.length}">Tidak ada data pada periode ini.</td></tr>`}</tbody></table>`;
}
async function loadImages(el) {
  const imgs = [...el.querySelectorAll('img[data-foto]')];
  for (const img of imgs) {
    try { img.src = await getFoto(img.dataset.foto); await img.decode(); } catch (e) { img.alt = 'Foto gagal dimuat'; }
  }
}

/* ---------- Periode ---------- */
const PERIODE = [['hari', 'Hari Ini'], ['minggu', 'Minggu Ini'], ['bulan', 'Bulan Ini'], ['pilih', 'Pilih Periode'], ['semua', 'Semua']];
function range(p) {
  const d = new Date();
  if (p === 'hari') return { dari: today(), sampai: today() };
  if (p === 'minggu') {
    const a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
    return { dari: iso(a), sampai: iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6)) };
  }
  if (p === 'bulan') return { dari: iso(new Date(d.getFullYear(), d.getMonth(), 1)), sampai: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
  return { dari: '', sampai: '' };
}
function periodBox(el, initial, onChange, all = true) {
  let cur = initial, val = range(initial);
  el.innerHTML = `<div class="chips">${PERIODE.filter(p => all || p[0] !== 'semua').map(p => `<button type="button" class="sec" data-p="${p[0]}">${p[1]}</button>`).join('')}</div>
    <div class="row" data-custom hidden><div><label>Dari</label><input type="date" data-d></div><div><label>Sampai</label><input type="date" data-s></div></div>`;
  const mark = () => { el.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === cur)); $('[data-custom]', el).hidden = cur !== 'pilih'; };
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    cur = b.dataset.p; mark();
    if (cur === 'pilih') { $('[data-d]', el).value = val.dari || today(); $('[data-s]', el).value = val.sampai || today(); val = { dari: $('[data-d]', el).value, sampai: $('[data-s]', el).value }; }
    else val = range(cur);
    onChange(val);
  });
  el.querySelectorAll('input').forEach(i => i.onchange = () => { val = { dari: $('[data-d]', el).value, sampai: $('[data-s]', el).value }; onChange(val); });
  mark();
  return () => val;
}

/* ---------- Halaman ---------- */
const PAGES = {};
PAGES.home = async app => {
  app.innerHTML = `<p class="muted">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${esc(user.nama)} (${esc(user.role)})</p>
    <h2>Ringkasan Bulan Ini</h2><div class="stats" id="ringkas"><div class="stat"><b>…</b></div></div>
    <div class="menu">${menus().map(m => `<a href="#/${m[0]}">${icon(m[2])}${esc(m[1])}</a>`).join('')}</div>
    <button class="sec full" data-lap>📄 Laporan & Export</button>`;
  const d = await Api.call('getDashboard', range('bulan')).catch(e => { toast(e.message, true); return null; });
  const el = $('#ringkas'); if (!el) return;
  el.innerHTML = d ? [['Total Temuan', d.total], ['Selesai (OK)', d.ok], ['Open + Progress', d.open + d.progress]].map(s => `<div class="stat"><b>${s[1]}</b><span>${s[0]}</span></div>`).join('') : '<p class="muted">Ringkasan belum bisa dimuat.</p>';
};

PAGES.dashboard = async app => {
  app.innerHTML = `<h1>DASHBOARD REKAPITULASI K3 & PATROL OPERASIONAL</h1><div id="per"></div><div id="isi"></div>`;
  let seq = 0;
  const load = async p => {
    const n = ++seq, d = await api('getDashboard', p), el = $('#isi');
    if (!el || n !== seq) return;
    const pct = v => v == null ? '–' : v + '%', max = Math.max(1, ...d.grafik.map(g => g.jumlah));
    el.innerHTML = `<p class="muted">Periode Laporan: ${p.dari ? tgl(p.dari) + ' s.d. ' + tgl(p.sampai) : 'Semua data'}</p>
      <div class="stats">${[['Total Temuan', d.total], ['Selesai (OK)', d.ok], ['Open', d.open], ['Progress', d.progress], ['% Selesai', pct(d.persen)], ['Total Patroli', d.patroli], ['Aktivitas Harian', d.aktivitas], ['Karyawan Sakit', d.sakit == null ? '🔒' : d.sakit], ['Safety Talk', d.talk]]
        .map(s => `<div class="stat"><b>${s[1]}</b><span>${s[0]}</span></div>`).join('')}</div>
      <h2>Rekap per Kategori Patrol</h2><div class="scroll"><table style="min-width:0"><tr><th>No</th><th>Kategori Patrol</th><th>Total Temuan</th><th>Selesai (OK)</th><th>Proses / PR</th><th>% Completion</th></tr>
      ${d.kategori.map((k, i) => `<tr><td>${i + 1}</td><td>${esc(k.nama)}</td><td>${k.total}</td><td>${k.ok}</td><td>${k.total - k.ok}</td><td>${pct(k.persen)}</td></tr>`).join('')}
      <tr><th colspan="2">TOTAL</th><th>${d.total}</th><th>${d.ok}</th><th>${d.total - d.ok}</th><th>${pct(d.persen)}</th></tr></table></div>
      <h2>Grafik Temuan per Tanggal</h2><div class="card">${d.grafik.length ? `<div class="bars">${d.grafik.map(g => `<div title="${tgl(g.tanggal)}: ${g.jumlah}">${g.jumlah}<i style="height:${g.jumlah / max * 75}%"></i>${tgl(g.tanggal).slice(0, 5)}</div>`).join('')}</div>` : '<span class="muted">Belum ada temuan pada periode ini.</span>'}</div>
      <h2>Aktivitas Harian Terbaru</h2><div class="card">${d.aktivitasTerbaru.map(a => `<p>${tgl(a.tanggal)} ${esc(a.jam)} — ${esc(a.aktivitas)} ${badge(a.status)}</p>`).join('') || '<span class="muted">Belum ada aktivitas.</span>'}</div>
      <button class="full" data-lap>📄 Laporan & Export</button>`;
  };
  load(periodBox($('#per'), 'bulan', p => load(p).catch(() => {}), false)());
};

addEventListener('click', e => { if (e.target.closest('[data-lap]')) location.hash = '#/laporan'; });

function cardHtml(key, r) {
  const t = {
    temuan: () => [`${tgl(r.tanggal)} · ${r.kategori}`, `${r.divisi} – ${r.area}`, r.temuan],
    aktivitas: () => [`${tgl(r.tanggal)} · ${r.jam}`, r.aktivitas, r.output],
    sakit: () => [`${tgl(r.tanggal)} · ${r.jam}`, `${r.nama} – ${r.bagian}`, r.keluhan],
    talk: () => [`${tgl(r.tanggal)} · Shift ${r.shift}`, r.bagian, r.materi]
  }[key]();
  return `<div class="card item" data-id="${esc(r.id)}" tabindex="0"><div class="top"><span class="muted">${esc(t[0])}</span>${r.status ? badge(r.status) : ''}</div><b>${esc(t[1])}</b><p>${esc(String(t[2] || '').slice(0, 140))}</p></div>`;
}

function detail(key, r, reload, fields) {
  const defs = fields || DEF[key].fields();
  const box = modal(`<h1>Detail</h1><div class="card">${defs.map(f => f.type === 'photo'
    ? `<label>${esc(f.label)}</label>${urls(r[f.name]).map(u => `<img class="big" data-foto="${esc(u)}" alt="${esc(f.label)}">`).join('') || '<span class="muted">Belum ada foto</span>'}`
    : `<label>${esc(f.label)}</label><div style="white-space:pre-line">${esc(f.type === 'date' ? tgl(r[f.name]) : r[f.name] || '–')}</div>`).join('')}
    <p class="muted">Diinput oleh ${esc(r.olehNama)}</p></div><div class="row" data-aksi></div>`);
  loadImages(box);
  const aksi = $('[data-aksi]', box);
  const tombol = (text, cls, fn) => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.onclick = fn; aksi.appendChild(b); };
  if (r.bisaUbah) tombol('Ubah', '', () => openForm(key, { row: r, fields: defs, done: reload }));
  else if (key === 'temuan' && canWrite()) tombol('Tindak Lanjut', '', () => openForm(key, { row: r, fields: defs.filter(f => ['tindakan', 'status', 'fotoAfter'].includes(f.name)), done: reload }));
  if (r.bisaHapus) tombol('Hapus', 'danger', async () => {
    if (!confirm('Hapus data ini? Tindakan ini tidak bisa dibatalkan dari aplikasi.')) return;
    await kirim('deleteData', { jenis: key, id: r.id }); toast('Data dihapus.'); closeModal(); reload();
  });
}

/* Daftar dengan cari, filter, periode, tampilan tabel, dan muat lagi. */
function listPage(app, key, { judul, info = '', filters = [], preset = {}, addAction, addFields, extra, periode = 'bulan', kolom } = {}) {
  app.innerHTML = `<h1>${esc(judul || DEF[key].judul)}</h1>${info}
    ${canWrite() ? '<button class="full" data-add>＋ Tambah</button>' : ''}<div id="per"></div>
    <input type="search" placeholder="Cari data…" aria-label="Cari data" data-q>
    <div class="row">${filters.map(f => `<select data-f="${f[0]}" aria-label="${f[1]}"><option value="">Semua ${f[1]}</option>${f[2].map(o => `<option>${esc(o)}</option>`).join('')}</select>`).join('')}</div>
    <div id="extra"></div><div class="row"><span class="muted" data-total></span><button type="button" class="sec" data-view>Tampilan tabel</button></div>
    <div data-list></div><button class="sec full" data-more hidden>Muat lagi</button>`;
  let rows = [], total = 0, table = false, seq = 0, per;
  const query = offset => {
    const p = { jenis: key, offset, limit: 50, q: $('[data-q]', app).value, ...per(), ...preset };
    app.querySelectorAll('[data-f]').forEach(s => { if (s.value) p[s.dataset.f] = s.value; });
    return p;
  };
  const draw = () => {
    const el = $('[data-list]', app);
    el.className = table ? 'scroll' : 'list';
    el.innerHTML = table ? tableHtml(kolom || KOLOM[key], rows) : rows.map(r => cardHtml(key, r)).join('') || '<p class="muted">Belum ada data.</p>';
    if (table) loadImages(el);
    else el.querySelectorAll('[data-id]').forEach(c => c.onclick = () => detail(key, rows.find(r => r.id === c.dataset.id), load));
    $('[data-total]', app).textContent = `${total} data`;
    $('[data-more]', app).hidden = rows.length >= total;
    extra && extra($('#extra', app), rows, total);
  };
  async function load(more) {
    const n = ++seq, d = await api('getRiwayat', query(more === true ? rows.length : 0));
    if (n !== seq || !app.isConnected || !$('[data-list]', app)) return;
    rows = more === true ? rows.concat(d.rows) : d.rows; total = d.total; draw();
  }
  per = periodBox($('#per', app), periode, () => load().catch(() => {}));
  let timer;
  $('[data-q]', app).oninput = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(() => {}), 500); };
  app.querySelectorAll('[data-f]').forEach(s => s.onchange = () => load().catch(() => {}));
  $('[data-more]', app).onclick = () => load(true);
  $('[data-view]', app).onclick = e => { table = !table; e.target.textContent = table ? 'Tampilan kartu' : 'Tampilan tabel'; draw(); };
  const add = $('[data-add]', app);
  if (add) add.onclick = () => openForm(key, { action: addAction, preset, fields: addFields && addFields(), done: load });
  load().catch(() => {});
}

PAGES.temuan = app => listPage(app, 'temuan', { filters: [['kategori', 'Kategori', M.kategori], ['divisi', 'Divisi', M.divisi], ['status', 'Status', M.status]] });
PAGES.manpower = app => {
  const k = M.patrol[0];
  listPage(app, 'temuan', {
    judul: k.judul, info: `<div class="card"><b>Yang Dipantau</b><br>${esc(k.dipantau)}</div>`, preset: { kategori: k.nama },
    addAction: SAVE_KATEGORI, kolom: KOLOM.kategori, filters: [['status', 'Status', ['OK', 'Progress', 'Open']]], periode: 'semua',
    addFields: () => DEF.temuan.fields().filter(f => f.name !== 'kategori').map(f => f.name === 'status' ? { ...f, options: ['OK', 'Progress'], def: 'Progress' } : f.name === 'divisi' ? { ...f, label: 'Bagian' } : f)
  });
};
PAGES.aktivitas = app => listPage(app, 'aktivitas', {
  extra: (el, rows, total) => {
    const n = {}; rows.forEach(r => n[r.tanggal] = (n[r.tanggal] || 0) + 1);
    el.innerHTML = rows.length ? `<div class="card"><b>Rekap Kegiatan Harian</b>${Object.keys(n).map(d => `<div>${tgl(d)}: ${n[d]} aktivitas</div>`).join('')}${rows.length < total ? '<div class="muted">Dari data yang sudah dimuat.</div>' : ''}</div>` : '';
  }
});
PAGES.sakit = app => {
  if (!user.sakit) return app.innerHTML = '<p class="card">Anda tidak berwenang membuka data ini.</p>';
  listPage(app, 'sakit', { info: '<p class="muted">🔒 Informasi pribadi. Jangan dibagikan di luar petugas berwenang.</p>', filters: [['status', 'Status Akhir', M.statusAkhir]] });
};
PAGES.talk = app => listPage(app, 'talk', {
  filters: [['bagian', 'Bagian', M.bagian], ['shift', 'Shift', M.shift]],
  extra: (el, rows, total) => el.innerHTML = `<div class="stats"><div class="stat"><b>${total}</b><span>Jumlah Kegiatan</span></div></div>`
});

PAGES.patrol = app => {
  if (!canWrite()) {
    app.innerHTML = '<h1>FORM PATROL K3</h1><p class="card">Akun Viewer hanya bisa melihat. Buka <a href="#/laporan">Laporan</a> untuk hasil patrol.</p>'; return;
  }
  let idPatrol = uid();
  const items = {};
  app.innerHTML = `<h1>FORM PATROL K3</h1><label>Tanggal</label><input type="date" data-tgl value="${today()}" required>
    <label>Kategori Pengamatan</label><div class="chips"><button type="button" class="sec on" data-k="">Semua</button>${M.patrol.map(k => `<button type="button" class="sec" data-k="${k.key}">${esc(k.form)}</button>`).join('')}</div>
    <p class="muted">Tekan OK bila aman. Isian hanya muncul bila ada temuan.</p>
    ${M.patrol.map((k, i) => `<div class="card" data-card="${k.key}"><b>${i + 1}. ${esc(k.form)}</b><p class="muted">${esc(k.poin)}</p>
      <div class="seg"><button type="button" class="sec ok" data-h="OK">✓ OK</button><button type="button" class="sec no" data-h="Temuan">⚠ Ada Temuan</button></div><form hidden></form></div>`).join('')}
    <button type="button" class="full" data-save>Simpan</button>`;
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    app.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b));
    app.querySelectorAll('[data-card]').forEach(c => c.hidden = !!b.dataset.k && c.dataset.card !== b.dataset.k);
  });
  const names = ['divisi', 'area', 'temuan', 'bahaya', 'tindakan', 'pic', 'status'];
  app.querySelectorAll('[data-card]').forEach(card => {
    const key = card.dataset.card, form = $('form', card);
    form.onsubmit = e => e.preventDefault();
    card.querySelectorAll('[data-h]').forEach(b => b.onclick = () => {
      const off = items[key] && items[key].hasil === b.dataset.h;
      card.querySelectorAll('[data-h]').forEach(x => x.classList.toggle('on', !off && x === b));
      if (off) delete items[key]; else items[key] = { ...(items[key] || {}), hasil: b.dataset.h };
      dirty = Object.keys(items).length > 0;
      form.hidden = off || b.dataset.h !== 'Temuan';
      if (!form.hidden && !form.firstChild) {
        form.innerHTML = DEF.temuan.fields().filter(f => names.includes(f.name)).map(f => fieldHtml(f, f.def || '')).join('') + '<div data-photo></div>';
        items[key].photo = photoBox($('[data-photo]', form), 'Foto Before (kondisi tidak aman)', 1);
      }
    });
  });
  $('[data-save]', app).onclick = async e => {
    const data = { id: idPatrol, tanggal: $('[data-tgl]', app).value, items: [] };
    if (!data.tanggal) return toast('Pilih tanggal.', true);
    for (const k of M.patrol) {
      const it = items[k.key]; if (!it) continue;
      const out = { key: k.key, hasil: it.hasil };
      if (it.hasil === 'Temuan') {
        const card = $(`[data-card="${k.key}"]`, app), form = $('form', card);
        card.hidden = false;
        if (!form.reportValidity()) return;
        if (it.photo.state.busy) return toast('Tunggu kompresi foto selesai.', true);
        names.forEach(n => out[n] = form.elements[n].value.trim());
        it.photo.apply(out, 'fotoBefore');
      }
      data.items.push(out);
    }
    if (!data.items.length) return toast('Tandai minimal satu kategori.', true);
    e.target.disabled = true;
    try {
      const r = await kirim('savePatrol', data);
      toast(r.temuan ? `Tersimpan. ${r.temuan} temuan masuk REKAP TEMUAN.` : 'Pemeriksaan tersimpan.');
      PAGES.patrol(app);
    } catch (err) { e.target.disabled = false; }
  };
};

/* ---------- Laporan & export ---------- */
const JENIS = { dashboard: 'Dashboard / Status Penyelesaian', temuan: 'Rekap Temuan', kategori: 'Form Patrol per Kategori', patrol: 'Form Patrol K3',
  aktivitas: 'Log Aktivitas Harian', sakit: 'Data Karyawan Sakit', talk: 'Safety Talk' };
async function allRows(p) {
  let rows = [], total = 1;
  while (rows.length < total) {
    const d = await Api.call('getRiwayat', { ...p, offset: rows.length, limit: 2000 });
    rows = rows.concat(d.rows); total = d.total; if (!d.rows.length) break;
  }
  return rows.reverse();
}
/* Tata letak disalin dari Form Patrol November 2026.xlsx: lebar kolom, font, warna header. */
const BULAN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const bulanDari = o => o.dari && o.sampai && o.dari.slice(0, 7) === o.sampai.slice(0, 7) ? `BULAN ${BULAN[+o.dari.slice(5, 7) - 1]} ${o.dari.slice(0, 4)}` : '';
const LABEL_DASH = { 'Material & Penyimpanan': 'Bahan & Penyimpanan', 'Forklift': 'Forklift / Material Handling' };
const TEMA = {
  temuan: { font: 'Segoe UI', body: 'Cambria', head: 'BFBFBF', headColor: 'FFFFFF', titleSz: 14, widths: [9.9, 22.6, 10.6, 12.6, 55.1, 74.9, 48.1, 17.4, 16.1, 18, 18], landscape: true },
  kategori: { font: 'Arial', head: '1F4E78', headColor: 'FFFFFF', titleFill: '1F4E78', titleColor: 'FFFFFF', titleSz: 16 },
  manpower: { font: 'Arial', head: 'D9D9D9', titleSz: 16 },
  patrol: { font: 'Segoe UI', titleSz: 14, widths: [3.6, 23.7, 43.7, 15.9, 14.6, 23.3, 17.4], landscape: true },
  aktivitas: { font: 'Segoe UI', body: 'Cambria', titleSz: 14, headSz: 12 },
  sakit: { font: 'Segoe UI', head: 'BFBFBF', headColor: 'FFFFFF', titleSz: 14, widths: [3.6, 22, 17, 17, 17, 16, 14, 45, 26], landscape: true },
  talk: { font: 'Segoe UI', head: 'A6A6A6', headColor: 'FFFFFF', titleSz: 14, widths: [3.6, 14, 24, 12, 50, 45], rowHt: 80 }
};
const LEBAR_KATEGORI = {
  manpower: [5.1, 16.7, 16.7, 32.6, 32.6, 32.6, 17.6, 17.6, 17.6, 17.6, 11.6],
  mesin: [5.1, 16.7, 16.7, 32.6, 32.6, 32.6, 17.6, 17.6, 17.6, 17.6, 14.1],
  material: [5.1, 16.7, 16.7, 32.6, 37.9, 34.4, 17.6, 17.6, 17.6, 17.6, 11.6],
  lingkungan: [5.1, 16.7, 16.7, 32.6, 29.4, 30, 17.6, 17.1, 17.6, 17.6, 34.6],
  k3: [5.1, 16.7, 16.7, 32.6, 32.6, 32.6, 16.1, 17.6, 17.6, 17.6, 36.4],
  forklift: [5.1, 16.7, 16.7, 32.6, 32.6, 32.6, 17.6, 28.3, 17.6, 17.6, 11.6]
};

async function buildReport(o) {
  const periode = o.dari || o.sampai ? `Periode Laporan: ${tgl(o.dari) || 'awal'} s.d. ${tgl(o.sampai) || 'sekarang'}` : 'Periode Laporan: Semua data';
  const saring = [periode, o.divisi && 'Divisi: ' + o.divisi, o.status && 'Status: ' + o.status].filter(Boolean).join('   ');
  const base = { dari: o.dari, sampai: o.sampai }, temuanQ = { jenis: 'temuan', ...base, divisi: o.divisi, status: o.status };
  const rep = (jenis, title, name, cols, rows, more = {}) => ({ jenis, title, name, cols, rows, tema: TEMA[jenis], info: saring, ...more });
  if (o.jenis === 'dashboard') {
    const d = await Api.call('getDashboard', base);
    return [{ jenis: 'dashboard', title: 'DASHBOARD REKAPITULASI K3 & PATROL OPERASIONAL', name: 'DASHBOARD', info: periode, d }];
  }
  if (o.jenis === 'temuan') {
    const rows = await allRows({ ...temuanQ, kategori: o.kategori });
    rows.forEach(r => { if (r.status === 'OK') r.status = 'Ok'; });
    const cols = o.foto ? [...KOLOM.temuan, C('Before', 'fotoBefore', 18, 'photo'), C('After', 'fotoAfter', 18, 'photo')] : KOLOM.temuan;
    return [rep('temuan', `REKAPITULASI TEMUAN SAFETY PATROL ${bulanDari(o)}`.trim(), 'REKAP TEMUAN', cols, rows, { info: saring + (o.kategori ? '   Kategori: ' + o.kategori : '') })];
  }
  if (o.jenis === 'kategori') {
    const rows = await allRows(temuanQ);
    return M.patrol.filter(k => !o.kategori || k.nama === o.kategori).map(k => {
      const cols = KOLOM.kategori.map(c => c.t === 'photo' ? { ...c, span: 2 } : c);
      const jenis = k.key === 'manpower' ? 'manpower' : 'kategori';
      return rep(jenis, k.judul, k.nama, cols, rows.filter(r => r.kategori === k.nama),
        { dipantau: k.dipantau, tema: { ...TEMA[jenis], widths: LEBAR_KATEGORI[k.key] }, tanpaFoto: !o.foto });
    });
  }
  if (o.jenis === 'patrol') {
    const groups = {};
    (await allRows({ jenis: 'patrol', ...base })).forEach(r => (groups[r.idPatrol] = groups[r.idPatrol] || []).push(r));
    const form = g => M.patrol.map(k => {
      const r = g.find(x => x.kategori === k.form) || {};
      return { kategori: k.form, poin: k.poin, temuanLok: r.hasil === 'OK' ? 'OK' : r.temuan || '', bahaya: r.bahaya || '', tindakan: r.tindakan || '', pic: r.pic || '' };
    });
    const list = Object.values(groups).map((g, i) => rep('patrol', 'FORM PATROL K3', `${i + 1} ${g[0].tanggal}`, KOLOM.patrol, form(g), { info: `Tanggal : ${tgl(g[0].tanggal)}     Petugas : ${g[0].olehNama}` }));
    return list.length ? list : [rep('patrol', 'FORM PATROL K3', 'FORM PATROL', KOLOM.patrol, form([]), { info: 'Tanggal :' })];
  }
  const rows = await allRows({ jenis: o.jenis, ...base, bagian: o.divisi, status: o.status });
  if (o.jenis === 'aktivitas') {
    rows.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    const cols = KOLOM.aktivitas.map(c => c.k === 'output' ? { ...c, bullet: true } : c.t === 'photo' ? { ...c, span: 3 } : c);
    return [rep('aktivitas', DEF.aktivitas.judul, 'AKTIVITAS HARIAN', cols, rows, { tema: { ...TEMA.aktivitas, widths: [14, 17, 39, 34, 2.6, 42, 17.6, 17.6, 17.6, 12] }, tanpaFoto: !o.foto })];
  }
  const judul = o.jenis === 'sakit' ? `${DEF.sakit.judul} ${bulanDari(o)}`.trim() : DEF[o.jenis].judul;
  return [rep(o.jenis, judul, o.jenis === 'sakit' ? 'DATA KARYAWAN SAKIT' : 'SAFETY TALK', KOLOM[o.jenis], rows, { tanpaFoto: !o.foto })];
}

/* Tata letak dashboard: 4 kotak ringkasan lalu tabel kategori, seperti Excel. */
function dashData(d) {
  const pct = v => v == null ? '-' : v.toFixed(1) + '%';
  return {
    kpi: [['TOTAL TEMUAN', d.total], ['STATUS SELESAI (OK)', d.ok], ['STATUS OPEN / PROSES', d.total - d.ok], ['% SELESAI', pct(d.persen)]],
    head: ['No', 'Kategori Patrol', 'Total Temuan', 'Selesai (OK)', 'Proses / PR', '% Completion'],
    rows: d.kategori.map((k, i) => [i + 1, LABEL_DASH[k.nama] || k.nama, k.total, k.ok, k.total - k.ok, pct(k.persen)]),
    total: ['TOTAL', d.total, d.ok, d.total - d.ok, pct(d.persen)]
  };
}

function reportHtml(reps) {
  return reps.map((r, i) => {
    let body;
    if (r.jenis === 'dashboard') {
      const x = dashData(r.d), tr = (a, t = 'td') => `<tr>${a.map((v, j) => `<${t}${a.length === 5 && j === 0 ? ' colspan="2"' : ''}>${esc(v)}</${t}>`).join('')}</tr>`;
      body = `<div class="kpi">${x.kpi.map(k => `<div><span>${k[0]}</span><b>${k[1]}</b></div>`).join('')}</div><div class="scroll"><table>${tr(x.head, 'th')}${x.rows.map(a => tr(a)).join('')}${tr(x.total)}</table></div>`;
    } else {
      const cols = r.tanpaFoto ? r.cols.map(c => c.t === 'photo' ? { ...c, k: '_' } : c) : r.cols;
      body = `<div class="scroll">${tableHtml(cols, r.rows)}</div>`;
    }
    const t = r.tema || TEMA.temuan;
    return `<section class="rep r-${r.jenis}" data-head="${t.head || 'FFFFFF'}" ${i ? 'style="break-before:page"' : ''}><h1>${esc(r.title)}</h1><div>${esc(r.info)}</div>${r.dipantau ? `<p><b>Yang Dipantau:</b> ${esc(r.dipantau)}</p>` : ''}${body}</section>`;
  }).join('');
}

const tglPendek = s => `${+s.slice(8)}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+s.slice(5, 7) - 1]}-${s.slice(2, 4)}`;
const thin = (tema, extra) => ({ font: tema.body || tema.font, sz: 10, border: true, v: 'center', ...extra });
const rowOf = (...cells) => ({ cells });

function dashSheet(r) {
  const x = dashData(r.d), f = 'Segoe UI', center = { font: f, h: 'center', border: true };
  const lab = { ...center, sz: 9, b: true, color: '475569', fill: 'E2E8F0' }, val = { ...center, sz: 18, b: true, color: '1E3A8A', fill: 'EFF6FF' };
  const head = { ...center, sz: 10, b: true, color: 'FFFFFF', fill: 'BFBFBF' }, cell = { ...center, sz: 9 };
  const kpi = (s, i) => x.kpi.map((k, j) => ({ c: [0, 2, 4, 6][j], span: j === 3 ? 1 : 2, v: k[i], s }));
  return { name: r.name, widths: [8, 30, 16, 16, 16, 16, 16], headerRow: 7, rows: [
    { ht: 40, cells: [{ c: 0, span: 7, v: r.title, s: { font: f, sz: 14, b: true, h: 'center', fill: 'DDD9C4' } }] },
    rowOf({ c: 0, span: 7, v: r.info, s: { font: f, b: true } }), rowOf(),
    { ht: 20, cells: kpi(lab, 0) }, { ht: 35, cells: kpi(val, 1) }, rowOf(),
    { ht: 28, cells: x.head.map((v, c) => ({ c, v, s: head })) },
    ...x.rows.map(a => ({ ht: 22, cells: a.map((v, c) => ({ c, v, s: c === 1 ? { ...cell, h: 'left' } : cell })) })),
    { ht: 22, cells: x.total.map((v, i) => ({ c: i ? i + 1 : 0, span: i ? 1 : 2, v, s: { ...cell, b: true } })) }
  ] };
}

async function tableSheet(r) {
  const t = r.tema, cols = r.cols, rows = [];
  // posisi kolom; Output punya kolom "-" tersendiri, foto bisa melebar beberapa kolom
  let pos = 0;
  const at = cols.map(c => { const start = pos; pos += c.bullet ? 2 : c.span || 1; return start; });
  const widths = t.widths ? t.widths.slice(0, pos) : cols.map(c => c.w);
  const width = c => (c.bullet ? 2 : c.span || 1);
  const title = { font: t.font, sz: t.titleSz, b: true, h: 'center', fill: t.titleFill, color: t.titleColor };
  const head = { font: t.font, sz: t.headSz || 10, b: true, h: 'center', border: true, fill: t.head, color: t.headColor };
  const info = { font: t.font, sz: 10, b: true };
  rows.push({ ht: 32, cells: [{ c: 0, span: pos, v: r.title, s: title }] });
  rows.push({ cells: [{ c: 0, span: pos, v: r.info, s: info }] });
  if (r.dipantau) {
    rows.push({ ht: 52, cells: [{ c: 0, span: 2, v: 'Yang Dipantau', s: head }, { c: 2, span: pos - 2, v: r.dipantau, s: { font: t.font, sz: 12, b: true, border: true } }] });
    rows.push(rowOf());
  }
  rows.push({ ht: 30, cells: cols.map((c, j) => ({ c: at[j], span: width(c), v: c.h, s: head })) });
  const headerRow = rows.length;
  for (let i = 0; i < r.rows.length; i++) {
    const rec = r.rows[i], cells = [];
    for (let j = 0; j < cols.length; j++) {
      const c = cols[j], s = thin(t, { h: ['long', 'output', 'temuan', 'bahaya', 'tindakan', 'keluhan', 'materi', 'area', 'poin'].includes(c.k) ? 'left' : 'center' });
      if (c.t === 'photo') {
        const img = [];
        if (!r.tanpaFoto) for (const u of urls(rec[c.k])) img.push(await getFoto(u));
        cells.push({ c: at[j], span: width(c), v: '', s, img });
      } else if (c.bullet) {
        const lines = String(rec[c.k] || '').split('\n').filter(Boolean);
        cells.push({ c: at[j], v: lines.map(() => '-').join('\n'), s: { ...s, v: 'top' } }, { c: at[j] + 1, v: lines.join('\n'), s: { ...s, h: 'left', v: 'top' } });
      } else if (r.jenis === 'aktivitas' && c.k === 'tanggal') {
        // satu sel tanggal untuk semua aktivitas di hari yang sama
        if (i && r.rows[i - 1].tanggal === rec.tanggal) continue;
        let n = 1; while (r.rows[i + n] && r.rows[i + n].tanggal === rec.tanggal) n++;
        cells.push({ c: at[j], rspan: n, v: cellVal(c, rec, i), s });
      } else cells.push({ c: at[j], span: width(c), v: c.t === 'date' && ['temuan', 'kategori', 'manpower'].includes(r.jenis) ? tglPendek(rec[c.k]) : cellVal(c, rec, i), s });
    }
    const lines = Math.max(2, ...cols.map((c, j) => c.t === 'photo' ? 0 : String(rec[c.k] || '').split('\n')
      .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / (widths[at[j] + (c.bullet ? 1 : 0)] * 0.95))), 0)));
    rows.push({ ht: Math.max(t.rowHt || 0, lines * 14), cells });
  }
  return { name: r.name, widths, landscape: t.landscape, headerRow, rows };
}
async function xlsxReport(reps) {
  const sheets = [];
  for (const r of reps) sheets.push(r.jenis === 'dashboard' ? dashSheet(r) : await tableSheet(r));
  return Xlsx.build(sheets);
}

PAGES.laporan = app => {
  const jenis = Object.entries(JENIS).filter(j => j[0] !== 'sakit' || user.sakit);
  const sel = (n, label, opts) => `<div><label>${label}</label><select data-o="${n}"><option value="">Semua</option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select></div>`;
  app.innerHTML = `<h1>Laporan & Export</h1><label>Jenis laporan</label><select data-o="jenis">${jenis.map(j => `<option value="${j[0]}">${j[1]}</option>`).join('')}</select><div id="per"></div>
    <div class="row" data-ft>${sel('kategori', 'Kategori', M.kategori)}${sel('divisi', 'Divisi', M.divisi)}${sel('status', 'Status', M.status)}</div>
    <label><input type="checkbox" data-o="foto" checked style="width:auto;min-height:0"> Sertakan dokumentasi foto</label>
    <button class="full" data-act="lihat">Tampilkan</button><div class="row"><button class="sec full" data-act="xlsx">Export Excel</button><button class="sec full" data-act="print">Print / Export PDF</button></div>
    <p class="muted">Untuk PDF, pilih “Simpan sebagai PDF” pada dialog cetak.</p><div id="hasil"></div>`;
  const per = periodBox($('#per'), 'bulan', () => $('#hasil').innerHTML = '');
  const opt = () => {
    const o = { ...per() };
    app.querySelectorAll('[data-o]').forEach(s => o[s.dataset.o] = s.type === 'checkbox' ? s.checked : s.value);
    const t = ['temuan', 'kategori'].includes(o.jenis);
    if (!t) o.kategori = o.divisi = o.status = '';
    return o;
  };
  $('[data-o="jenis"]').onchange = e => { $('[data-ft]').hidden = !['temuan', 'kategori'].includes(e.target.value); $('#hasil').innerHTML = ''; };
  $('[data-ft]').hidden = false;
  $('[data-o="jenis"]').value = 'temuan';
  app.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const o = opt(), act = b.dataset.act;
    loading('Menyiapkan laporan…');
    try {
      const reps = await buildReport(o);
      if (act === 'xlsx') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await xlsxReport(reps));
        a.download = `Safety Patrol ${o.jenis} ${o.dari || 'semua'} ${o.sampai || ''}`.trim() + '.xlsx';
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        toast('File Excel dibuat.');
      } else {
        const el = act === 'print' ? $('#print') : $('#hasil');
        el.innerHTML = reportHtml(reps);
        el.querySelectorAll('[data-head]').forEach(s => s.querySelectorAll('th').forEach(th => {
          th.style.background = '#' + s.dataset.head;
          th.style.color = ['1F4E78', 'BFBFBF', 'A6A6A6'].includes(s.dataset.head) ? '#fff' : '#000';
        }));
        await loadImages(el);
        if (act === 'print') { loading(); window.print(); }
      }
    } catch (e) { toast(e.message, true); }
    loading();
  });
};

PAGES.akun = async app => {
  const admin = user.role === 'ADMIN';
  const lists = [['petugas', 'Nama Petugas'], ['leader', 'Nama Team Leader'], ['divisi', 'Divisi'], ['bagian', 'Bagian'], ['area', 'Area Kerja'], ['shift', 'Shift'], ['jenis', 'Jenis Aktivitas'], ['pt', 'PT / Company']];
  app.innerHTML = `<h1>Akun & Pengaturan</h1><div class="card"><b>${esc(user.nama)}</b> · ${esc(user.role)}<button class="sec full" data-out>Keluar</button></div>
    <form class="card" data-pw><b>Ganti Password</b><label>Password lama</label><input type="password" name="lama" required autocomplete="current-password"><label>Password baru (min. 8)</label><input type="password" name="baru" minlength="8" required autocomplete="new-password"><button class="full">Simpan Password</button></form>
    ${admin ? `<div class="card"><b>Master Data</b><p class="muted">Satu nama per baris. Kategori patrol dan status temuan tetap sesuai format Excel.</p><select data-list>${lists.map(l => `<option value="${l[0]}">${l[1]}</option>`).join('')}</select><textarea data-items rows="8" style="margin-top:8px"></textarea><button class="full" data-master>Simpan Master Data</button></div>
    <div class="card"><b>Pengguna</b><div data-users></div><form data-user><label>Username</label><input name="username" required autocomplete="off"><label>Nama</label><input name="nama" required><label>Role</label><select name="role"><option>PETUGAS</option><option>VIEWER</option><option>ADMIN</option></select>
    <label>Password (kosongkan bila tidak diubah)</label><input name="password" type="password" minlength="8" autocomplete="new-password"><label><input type="checkbox" name="sakit" style="width:auto;min-height:0"> Boleh akses data karyawan sakit</label><label><input type="checkbox" name="aktif" checked style="width:auto;min-height:0"> Akun aktif</label><button class="full">Simpan Pengguna</button></form></div>` : ''}`;
  $('[data-out]').onclick = logout;
  $('[data-pw]').onsubmit = async e => {
    e.preventDefault(); const f = e.target.elements;
    await api('changePassword', { lama: f.lama.value, baru: f.baru.value }, 'Menyimpan…');
    toast('Password diganti. Silakan masuk lagi.'); logout();
  };
  if (!admin) return;
  const list = $('[data-list]'), items = $('[data-items]');
  const fill = () => items.value = (M[list.value] || []).join('\n');
  list.onchange = fill; fill();
  $('[data-master]').onclick = async () => {
    const r = await api('saveMaster', { list: list.value, items: items.value.split('\n') }, 'Menyimpan…');
    M[list.value] = r.items; fill(); toast('Master data tersimpan.');
  };
  const form = $('[data-user]');
  const loadUsers = async () => {
    const us = await api('listUsers'), el = $('[data-users]'); if (!el) return;
    el.innerHTML = us.map((u, i) => `<button type="button" class="sec full" data-i="${i}">${esc(u.u)} · ${esc(u.role)}${u.aktif ? '' : ' (nonaktif)'}</button>`).join('');
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const u = us[b.dataset.i], f = form.elements;
      f.username.value = u.u; f.nama.value = u.nama; f.role.value = u.role; f.sakit.checked = u.sakit; f.aktif.checked = u.aktif; f.password.value = '';
    });
  };
  form.onsubmit = async e => {
    e.preventDefault(); const f = form.elements;
    await api('saveUser', { username: f.username.value, nama: f.nama.value, role: f.role.value, password: f.password.value, sakit: f.sakit.checked, aktif: f.aktif.checked }, 'Menyimpan…');
    toast('Pengguna tersimpan.'); form.reset(); loadUsers();
  };
  loadUsers().catch(() => {});
};

/* ---------- Login & router ---------- */
function loginPage() {
  document.body.classList.remove('in');
  $('#akun').hidden = true; $('#side').innerHTML = '';
  const app = $('#app');
  if (!window.CONFIG.API_URL) { app.innerHTML = '<div class="card">Aplikasi belum dikonfigurasi. Isi <b>API_URL</b> di file config.js (lihat README).</div>'; return; }
  app.innerHTML = `<div class="login"><img src="assets/images/logo.png" alt="Logo Safety Patrol"><h1>SAFETY PATROL</h1><p class="muted">Monitoring • Inspection • Reporting</p>
    <form class="card"><label>Username</label><input name="u" autocomplete="username" autocapitalize="none" required><label>Password</label><input name="p" type="password" autocomplete="current-password" required><button class="full">Masuk</button></form></div>`;
  $('form', app).onsubmit = async e => {
    e.preventDefault(); const f = e.target.elements;
    const r = await api('login', { username: f.u.value, password: f.p.value }, 'Memeriksa…');
    Api.setToken(r.token); start();
  };
}
function logout() { Api.setToken(''); user = M = null; dirty = false; closeModal(); fotoCache.clear(); $('#print').innerHTML = ''; sync(''); loginPage(); }
async function route() {
  if (!user) return;
  if (dirty && !confirm('Isian belum disimpan. Tinggalkan halaman?')) { history.replaceState(null, '', lastHash || '#/home'); return; }
  closeModal(); lastHash = location.hash;
  const page = location.hash.slice(2) || 'home';
  const old = $('#app'), app = old.cloneNode(false); old.replaceWith(app);
  app.innerHTML = '';
  $('#side').innerHTML = [['home', 'BERANDA', 'house'], ...menus(), ['laporan', 'LAPORAN & EXPORT', 'file-text']].map(m => `<a href="#/${m[0]}" class="${m[0] === page ? 'on' : ''}">${icon(m[2])}${esc(m[1])}</a>`).join('');
  scrollTo(0, 0);
  try { await (PAGES[page] || PAGES.home)(app); } catch (e) { console.error(e); }
}
async function start() {
  conn();
  if (!Api.token || !window.CONFIG.API_URL) return loginPage();
  try { [user, M] = await Promise.all([api('me'), api('getMasterData')]); }
  catch (e) {
    if (e.code !== 'AUTH') $('#app').innerHTML = `<div class="card">${esc(e.message)}<button class="full" data-retry>Coba lagi</button></div>`, $('[data-retry]').onclick = () => location.reload();
    return;
  }
  document.body.classList.add('in'); $('#akun').hidden = false;
  route();
}
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
start();
