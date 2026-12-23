/** Akses data generik, CRUD, master data, dan penyiapan spreadsheet. */
function UserError(msg, code) { var e = new Error(msg); e.userError = true; e.code = code || 'INVALID'; return e; }

function headers_(sk) {
  var h = sk.cols.map(function (c) { return c[1]; }).concat(META.map(function (m) { return m[1]; }));
  return sk.no ? ['No'].concat(h) : h;
}
function fields_(sk) {
  var f = sk.cols.map(function (c) { return c[0]; }).concat(META.map(function (m) { return m[0]; }));
  return sk.no ? ['no'].concat(f) : f;
}
function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) throw new Error('Sheet "' + name + '" tidak ada. Jalankan setupAwal().');
  return s;
}
/** Cegah formula injection dari input pengguna. */
function aman_(v) { return (typeof v === 'string' && /^[=+\-@']/.test(v)) ? "'" + v : v; }

function fmtDate_(v, tz) {
  return (v instanceof Date) ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '');
}
function parseDate_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) throw UserError('Format tanggal tidak valid.');
  var d = Utilities.parseDate(s + ' 00:00', tz_(), 'yyyy-MM-dd HH:mm');
  if (Utilities.formatDate(d, tz_(), 'yyyy-MM-dd') !== s) throw UserError('Tanggal tidak valid.');
  return d;
}

function readAll_(key) {
  var sk = SKEMA[key], sh = sheet_(sk.sheet), last = sh.getLastRow(), f = fields_(sk), tz = tz_();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, f.length).getValues().map(function (row, i) {
    var o = { _row: i + 2 };
    f.forEach(function (name, j) { o[name] = row[j]; });
    o.tanggal = fmtDate_(o.tanggal, tz);
    ['dibuat', 'diubah'].forEach(function (k) { if (o[k] instanceof Date) o[k] = o[k].toISOString(); });
    return o;
  }).filter(function (o) { return o.id; });
}
function findById_(key, id) {
  var all = readAll_(key);
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}

function writeRow_(key, rowNum, obj) {
  var sk = SKEMA[key], sh = sheet_(sk.sheet), f = fields_(sk);
  var values = f.map(function (name) {
    if (name === 'no') return '=ROW()-1';
    if (name === 'tanggal') return parseDate_(obj.tanggal);
    if (name === 'dibuat' || name === 'diubah') return obj[name] ? new Date(obj[name]) : '';
    return aman_(obj[name] === undefined || obj[name] === null ? '' : obj[name]);
  });
  var formats = f.map(function (name) {
    if (name === 'no') return '0';
    if (name === 'tanggal') return 'dd/MM/yyyy';
    if (name === 'dibuat' || name === 'diubah') return 'dd/MM/yyyy HH:mm';
    return '@';
  });
  if (rowNum > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
  var rg = sh.getRange(rowNum, 1, 1, f.length);
  rg.setNumberFormats([formats]);
  rg.setValues([values]);
}
function append_(key, obj) { writeRow_(key, Math.max(sheet_(SKEMA[key].sheet).getLastRow() + 1, 2), obj); }

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw UserError('Server sedang sibuk. Coba simpan lagi.', 'BUSY');
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

function validate_(key, data) {
  var out = {};
  SKEMA[key].cols.forEach(function (c) {
    var name = c[0], label = c[1], type = c[2];
    if (type === 'photo' || type === 'photos') return;
    var v = String(data[name] === undefined || data[name] === null ? '' : data[name]).trim();
    if (c[3] && !v) throw UserError(label + ' wajib diisi.');
    if (v.length > (type === 'long' ? 3000 : 200)) throw UserError(label + ' terlalu panjang.');
    out[name] = v;
  });
  if (out.tanggal !== undefined) parseDate_(out.tanggal);
  if (key === 'temuan') {
    if (!KATEGORI.some(function (k) { return k.nama === out.kategori; })) throw UserError('Kategori tidak dikenal.');
    if (STATUS_TEMUAN.indexOf(out.status) < 0) throw UserError('Status tidak valid.');
  }
  if (key === 'sakit') {
    if (STATUS_AKHIR.indexOf(out.status) < 0) throw UserError('Status Akhir tidak valid.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(out.jam)) throw UserError('Jam harus HH:MM.');
  }
  if (key === 'aktivitas') {
    if (STATUS_AKTIVITAS.indexOf(out.status) < 0) throw UserError('Status tidak valid.');
    if (!/^([01]\d|2[0-3]):[0-5]\d - ([01]\d|2[0-3]):[0-5]\d$/.test(out.jam)) throw UserError('Jam Kerja harus HH:MM - HH:MM.');
  }
  return out;
}

function checkId_(id) {
  if (!/^[A-Za-z0-9\-]{8,60}$/.test(String(id || ''))) throw UserError('ID transaksi tidak valid.');
  return String(id);
}

/** Unggah foto baru dan gabungkan dengan URL yang dipertahankan. */
function photoFields_(key, data, old, created) {
  var out = {};
  SKEMA[key].cols.forEach(function (c) {
    var name = c[0], type = c[2];
    if (type !== 'photo' && type !== 'photos') return;
    var prev = String((old && old[name]) || '').split('\n').filter(String);
    var keep = data[name] === undefined ? prev
      : [].concat(data[name] || []).filter(function (u) { return prev.indexOf(u) >= 0; });
    var baru = [].concat(data[name + 'Baru'] || []).filter(String);
    var max = type === 'photo' ? 1 : 4;
    if (type === 'photo' && baru.length) keep = [];
    if (keep.length + baru.length > max) throw UserError(c[1] + ': maksimal ' + max + ' foto.');
    baru.forEach(function (b64) { var url = uploadFoto(b64, key + '-' + name); created.push(url); keep.push(url); });
    out[name] = keep.join('\n');
  });
  return out;
}

/** Simpan data baru. Idempoten: ID yang sama tidak akan tersimpan dua kali. */
function create_(key, data, user) {
  var id = checkId_(data.id), rec = validate_(key, data);
  if (findById_(key, id)) return { id: id, duplikat: true };
  var created = [];
  try {
    var photos = photoFields_(key, data, null, created);
    return withLock_(function () {
      if (findById_(key, id)) { trash_(created); return { id: id, duplikat: true }; }
      Object.keys(photos).forEach(function (k) { rec[k] = photos[k]; });
      rec.id = id; rec.olehUser = user.u; rec.olehNama = user.nama; rec.dibuat = new Date().toISOString();
      append_(key, rec);
      log_(user, 'TAMBAH', SKEMA[key].sheet, id, '');
      return { id: id };
    });
  } catch (e) { trash_(created); throw e; }
}

function bolehUbah_(key, old, user) { return user.role === 'ADMIN' || old.olehUser === user.u; }

function update_(key, data, user) {
  var id = checkId_(data.id), old = findById_(key, id);
  if (!old) throw UserError('Data tidak ditemukan.', 'NOT_FOUND');
  // Petugas lain boleh menindaklanjuti temuan: hanya status, tindakan, dan foto After.
  var tindakLanjut = key === 'temuan' && !bolehUbah_(key, old, user);
  if (tindakLanjut) {
    var d = { id: id };
    SKEMA.temuan.cols.forEach(function (c) { if (c[2] !== 'photo') d[c[0]] = old[c[0]]; });
    ['status', 'tindakan', 'fotoAfter', 'fotoAfterBaru'].forEach(function (k) { if (data[k] !== undefined) d[k] = data[k]; });
    data = d;
  } else if (!bolehUbah_(key, old, user)) {
    throw UserError('Anda hanya boleh mengubah data yang Anda input.', 'FORBIDDEN');
  }
  var rec = validate_(key, data), created = [];
  try {
    var photos = photoFields_(key, data, old, created);
    return withLock_(function () {
      var cur = findById_(key, id);
      if (!cur) throw UserError('Data sudah dihapus.', 'NOT_FOUND');
      if (String(cur.diubah || '') !== String(data.versi === undefined ? cur.diubah || '' : data.versi))
        throw UserError('Data sudah diubah petugas lain. Muat ulang lalu ulangi.', 'CONFLICT');
      Object.keys(rec).forEach(function (k) { cur[k] = rec[k]; });
      Object.keys(photos).forEach(function (k) { cur[k] = photos[k]; });
      cur.diubah = new Date().toISOString();
      writeRow_(key, cur._row, cur);
      log_(user, 'UBAH', SKEMA[key].sheet, id, '');
      return { id: id };
    });
  } catch (e) { trash_(created); throw e; }
}

function delete_(key, id, user) {
  if (user.role !== 'ADMIN') throw UserError('Hanya Admin yang boleh menghapus.', 'FORBIDDEN');
  return withLock_(function () {
    var cur = findById_(key, checkId_(id));
    if (!cur) throw UserError('Data tidak ditemukan.', 'NOT_FOUND');
    // Salinan data disimpan di log untuk pemulihan, kecuali data kesehatan.
    log_(user, 'HAPUS', SKEMA[key].sheet, id, key === 'sakit' ? '' : JSON.stringify(cur));
    sheet_(SKEMA[key].sheet).deleteRow(cur._row);
    return { id: id };
  });
}

function saveTemuan(d, u)       { return create_('temuan', d, u); }
function updateTemuan(d, u)     { return update_('temuan', d, u); }
function saveKategori_(i, d, u) { d.kategori = KATEGORI[i].nama; return create_('temuan', d, u); }
function saveManpower(d, u)     { return saveKategori_(0, d, u); }
function saveMesin(d, u)        { return saveKategori_(1, d, u); }
function saveMaterial(d, u)     { return saveKategori_(2, d, u); }
function saveLingkungan(d, u)   { return saveKategori_(3, d, u); }
function saveK3(d, u)           { return saveKategori_(4, d, u); }
function saveForklift(d, u)     { return saveKategori_(5, d, u); }
function saveAktivitas(d, u)    { return create_('aktivitas', d, u); }
function saveKaryawanSakit(d, u){ return create_('sakit', d, u); }
function saveSafetyTalk(d, u)   { return create_('talk', d, u); }

/**
 * Form Patrol: {id, tanggal, items:[{key, hasil:'OK'|'Temuan', ...}]}.
 * Setiap item dicatat di FORM PATROL; item "Temuan" juga masuk REKAP TEMUAN.
 */
function savePatrol(d, u) {
  var idPatrol = checkId_(d.id);
  parseDate_(d.tanggal);
  if (!d.items || !d.items.length || d.items.length > 30) throw UserError('Tandai minimal satu kategori.');
  var siap = d.items.map(function (it, i) {
    var k = KATEGORI.filter(function (x) { return x.key === it.key; })[0];
    if (!k) throw UserError('Kategori tidak dikenal.');
    if (it.hasil !== 'OK' && it.hasil !== 'Temuan') throw UserError('Hasil pemeriksaan tidak valid.');
    var row = { id: idPatrol + '-' + i, idPatrol: idPatrol, tanggal: d.tanggal, kategori: k.form, poin: k.poin,
                hasil: it.hasil, temuan: '', bahaya: '', tindakan: '', pic: String(it.pic || ''), idTemuan: '' };
    var t = null;
    if (it.hasil === 'Temuan') {
      var data = { id: idPatrol + '-T' + i, tanggal: d.tanggal, kategori: k.nama, divisi: it.divisi, area: it.area,
                   temuan: it.temuan, bahaya: it.bahaya, tindakan: it.tindakan, pic: it.pic, status: it.status || 'Open' };
      t = { data: data, rec: validate_('temuan', data), src: it };
      row.temuan = t.rec.temuan + ' (' + t.rec.divisi + ' - ' + t.rec.area + ')';
      row.bahaya = t.rec.bahaya; row.tindakan = t.rec.tindakan; row.idTemuan = data.id;
    }
    return { row: row, t: t };
  });
  if (findById_('patrol', siap[0].row.id)) return { id: idPatrol, duplikat: true };
  var created = [];
  try {
    siap.forEach(function (s) { if (s.t) s.t.photos = photoFields_('temuan', s.t.src, null, created); });
    return withLock_(function () {
      if (findById_('patrol', siap[0].row.id)) { trash_(created); return { id: idPatrol, duplikat: true }; }
      var now = new Date().toISOString(), jumlah = 0;
      siap.forEach(function (s) {
        if (s.t && !findById_('temuan', s.t.data.id)) {
          var r = s.t.rec;
          Object.keys(s.t.photos).forEach(function (k) { r[k] = s.t.photos[k]; });
          r.id = s.t.data.id; r.olehUser = u.u; r.olehNama = u.nama; r.dibuat = now;
          append_('temuan', r); jumlah++;
        }
        s.row.olehUser = u.u; s.row.olehNama = u.nama; s.row.dibuat = now;
        append_('patrol', s.row);
      });
      log_(u, 'PATROL', 'FORM PATROL', idPatrol, jumlah + ' temuan');
      return { id: idPatrol, temuan: jumlah };
    });
  } catch (e) { trash_(created); throw e; }
}

function inPeriod_(o, p) { return (!p.dari || o.tanggal >= p.dari) && (!p.sampai || o.tanggal <= p.sampai); }

/** Daftar data dengan filter periode, kategori, divisi, status, bagian, shift, pencarian. */
function getRiwayat(p, user) {
  var key = p.jenis;
  if (!SKEMA[key]) throw UserError('Jenis data tidak dikenal.');
  if (key === 'sakit' && !user.sakit) throw UserError('Anda tidak berwenang melihat data karyawan sakit.', 'FORBIDDEN');
  var q = String(p.q || '').toLowerCase();
  var rows = readAll_(key).filter(function (o) {
    if (!inPeriod_(o, p)) return false;
    if (['kategori', 'divisi', 'status', 'bagian', 'shift'].some(function (k) { return p[k] && String(o[k]) !== p[k]; })) return false;
    if (p.id && o.id !== p.id) return false;
    if (q && !SKEMA[key].cols.some(function (c) { return String(o[c[0]]).toLowerCase().indexOf(q) >= 0; })) return false;
    return true;
  });
  rows.sort(function (a, b) {
    var x = a.tanggal + (a.jam || '') + a.dibuat, y = b.tanggal + (b.jam || '') + b.dibuat;
    return x < y ? 1 : x > y ? -1 : 0;
  });
  var total = rows.length, offset = Number(p.offset) || 0, limit = Math.min(Number(p.limit) || 50, 2000);
  rows = rows.slice(offset, offset + limit).map(function (o) {
    o.bisaUbah = user.role !== 'VIEWER' && bolehUbah_(key, o, user);
    o.bisaHapus = user.role === 'ADMIN';
    delete o._row;
    return o;
  });
  return { rows: rows, total: total };
}
function getDataTemuan(p, user) { p.jenis = 'temuan'; return getRiwayat(p, user); }

function getMasterData() {
  var sh = sheet_('MASTER DATA'), last = sh.getLastRow(), out = {};
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, MASTER.length).getDisplayValues() : [];
  MASTER.forEach(function (m, j) { out[m[0]] = vals.map(function (r) { return r[j]; }).filter(String); });
  out.kategori = KATEGORI.map(function (k) { return k.nama; });
  out.status = STATUS_TEMUAN;
  out.statusAkhir = STATUS_AKHIR;
  out.statusAktivitas = STATUS_AKTIVITAS;
  out.patrol = KATEGORI.map(function (k) { return { key:k.key, nama:k.nama, form:k.form, poin:k.poin, dipantau:k.dipantau, judul:k.judul }; });
  return out;
}

function saveMaster(d, user) {
  if (user.role !== 'ADMIN') throw UserError('Khusus Admin.', 'FORBIDDEN');
  var col = MASTER.map(function (m) { return m[0]; }).indexOf(d.list);
  if (col < 0 || d.list === 'kategori' || d.list === 'status') throw UserError('Daftar ini tidak bisa diubah.');
  var seen = {}, items = [].concat(d.items || []).map(function (s) { return String(s).trim().slice(0, 100); })
    .filter(function (s) { if (!s || seen[s]) return false; seen[s] = 1; return true; });
  return withLock_(function () {
    var sh = sheet_('MASTER DATA'), n = Math.max(sh.getLastRow() - 1, items.length, 1);
    if (n + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), n);
    var vals = [];
    for (var i = 0; i < n; i++) vals.push([aman_(items[i] || '')]);
    var rg = sh.getRange(2, col + 1, n, 1);
    rg.setNumberFormats(vals.map(function () { return ['@']; }));
    rg.setValues(vals);
    log_(user, 'MASTER', 'MASTER DATA', d.list, '');
    return { items: items };
  });
}

function log_(user, aksi, sheet, id, ket) {
  var sh = ss_().getSheetByName('LOG AKTIVITAS');
  if (sh) sh.appendRow([new Date(), aman_(user.u), user.role, aksi, sheet, id, aman_(String(ket).slice(0, 40000))]);
}

/* ---------- Penyiapan spreadsheet (jalankan sekali dari editor) ---------- */
function setupSheet_(ss, name, headers, headerRow) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var r = headerRow || 1;
  sh.getRange(r, 1, 1, headers.length).setValues([headers])
    .setBackground('#0b2154').setFontColor('#ffffff').setFontWeight('bold').setWrap(true).setVerticalAlignment('middle');
  sh.setFrozenRows(r);
  var body = sh.getRange(r, 1, sh.getMaxRows() - r + 1, headers.length);
  body.setBorder(true, true, true, true, true, true);
  if (!sh.getBandings().length) sh.getRange(r + 1, 1, sh.getMaxRows() - r, headers.length)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  if (!sh.getFilter()) body.createFilter();
  return sh;
}

function setupAwal() {
  prop_('DRIVE_FOLDER_ID');
  var ss = ss_(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());

  var dash = ss.getSheetByName('DASHBOARD') || ss.insertSheet('DASHBOARD', 0);
  var t = SKEMA.temuan;
  setupSheet_(ss, t.sheet, headers_(t)).setColumnWidths(1, 11, 160).getRange('A:A').setNumberFormat('dd/MM/yyyy');

  // Sheet per kategori: tampilan otomatis dari REKAP TEMUAN (satu sumber data).
  var head = ['No','Tanggal','Bagian','Temuan','Potensi Bahaya','Tindakan Perbaikkan','Foto Before','Foto After','Status'];
  KATEGORI.forEach(function (k) {
    var sh = setupSheet_(ss, k.sheet, head, 5);
    sh.getRange('A1').setValue(k.judul).setFontWeight('bold').setFontSize(14);
    sh.getRange('A3:B3').merge().setValue('Yang Dipantau').setFontWeight('bold');
    sh.getRange('C3:I3').merge().setValue(k.dipantau).setWrap(true);
    sh.getRange('B6').setFormula('=IFERROR(QUERY(\'REKAP TEMUAN\'!A2:K, "select A,C,E,F,G,J,K,I where B = \'' + k.nama + '\' order by A", 0), "")');
    sh.getRange('A6').setFormula('=ARRAYFORMULA(IF(B6:B="","",ROW(B6:B)-5))');
    sh.getRange('B6:B').setNumberFormat('dd/MM/yyyy');
    sh.setColumnWidths(3, 6, 180);
  });

  ['patrol','aktivitas','sakit','talk'].forEach(function (key) {
    var sk = SKEMA[key], sh = setupSheet_(ss, sk.sheet, headers_(sk));
    sh.setColumnWidths(1, headers_(sk).length, 140);
    sh.getRange(2, sk.no ? 2 : 1, sh.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy');
  });

  var m = setupSheet_(ss, 'MASTER DATA', MASTER.map(function (x) { return x[1]; }));
  if (m.getLastRow() < 2) {
    var seed = MASTER_AWAL;
    seed.kategori = KATEGORI.map(function (k) { return k.nama; });
    seed.status = STATUS_TEMUAN;
    MASTER.forEach(function (x, j) {
      var v = seed[x[0]] || [];
      if (v.length) m.getRange(2, j + 1, v.length, 1).setValues(v.map(function (s) { return [s]; }));
    });
  }
  setupSheet_(ss, 'LOG AKTIVITAS', ['Timestamp','Username','Role','Aksi','Sheet','ID','Keterangan'])
    .getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
  setupDashboardSheet_(dash);
  setupPengguna_(ss);
}
