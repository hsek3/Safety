/** Login, token bertanda tangan, dan pengelolaan pengguna. */
var PENGGUNA_HEAD = ['Username','Nama','Role','Akses Data Sakit','Aktif','Salt','Hash','Versi'];

function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function hash_(password, salt) {
  var h = salt + password;
  for (var i = 0; i < 300; i++) h = hex_(Utilities.computeHmacSha256Signature(h, salt));
  return h;
}
function users_() {
  var sh = sheet_('PENGGUNA'), last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, PENGGUNA_HEAD.length).getValues().map(function (r, i) {
    return { row:i + 2, u:String(r[0]), nama:String(r[1]), role:String(r[2]), sakit:String(r[3]) === 'YA',
             aktif:String(r[4]) === 'YA', salt:String(r[5]), hash:String(r[6]), v:String(r[7]) };
  });
}
function findUser_(u) {
  u = String(u || '').trim().toLowerCase();
  return users_().filter(function (x) { return x.u === u; })[0];
}
function pub_(x) { return { u:x.u, nama:x.nama, role:x.role, sakit:x.sakit }; }

function sign_(payload) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(payload, prop_('SECRET')));
}
function login_(d) {
  var name = String(d.username || '').trim().toLowerCase().slice(0, 40);
  var cache = CacheService.getScriptCache(), key = 'gagal:' + name, gagal = Number(cache.get(key) || 0);
  if (gagal >= 5) throw UserError('Terlalu banyak percobaan. Tunggu 15 menit.', 'LOCKED');
  var x = findUser_(name);
  if (!x || !x.aktif || hash_(String(d.password || ''), x.salt) !== x.hash) {
    cache.put(key, String(gagal + 1), 900);
    throw UserError('Username atau password salah.', 'AUTH');
  }
  cache.remove(key);
  var payload = Utilities.base64EncodeWebSafe(JSON.stringify({ u:x.u, v:x.v, exp:Date.now() + 12 * 3600 * 1000 }));
  return { token: payload + '.' + sign_(payload), user: pub_(x) };
}
/** Role dibaca ulang dari sheet pada setiap permintaan. */
function auth_(token) {
  var p = String(token || '').split('.');
  if (p.length !== 2 || sign_(p[0]) !== p[1]) throw UserError('Silakan masuk kembali.', 'AUTH');
  var d = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  var x = findUser_(d.u);
  if (d.exp < Date.now() || !x || !x.aktif || x.v !== d.v) throw UserError('Sesi berakhir. Silakan masuk kembali.', 'AUTH');
  return pub_(x);
}

function writeUser_(row, x) {
  var rg = sheet_('PENGGUNA').getRange(row, 1, 1, PENGGUNA_HEAD.length);
  rg.setNumberFormats([PENGGUNA_HEAD.map(function () { return '@'; })]);
  rg.setValues([[x.u, aman_(x.nama), x.role, x.sakit ? 'YA' : 'TIDAK', x.aktif ? 'YA' : 'TIDAK', x.salt, x.hash, x.v]]);
}
function setPassword_(x, pw) {
  if (String(pw).length < 8) throw UserError('Password minimal 8 karakter.');
  x.salt = Utilities.getUuid(); x.hash = hash_(String(pw), x.salt); x.v = Utilities.getUuid().slice(0, 8);
}

function listUsers(d, me) {
  if (me.role !== 'ADMIN') throw UserError('Khusus Admin.', 'FORBIDDEN');
  return users_().map(function (x) { var o = pub_(x); o.aktif = x.aktif; return o; });
}
function saveUser(d, me) {
  if (me.role !== 'ADMIN') throw UserError('Khusus Admin.', 'FORBIDDEN');
  var u = String(d.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._]{3,40}$/.test(u)) throw UserError('Username 3-40 karakter: huruf, angka, titik, garis bawah.');
  if (ROLES.indexOf(d.role) < 0) throw UserError('Role tidak valid.');
  return withLock_(function () {
    var x = findUser_(u), row = x ? x.row : sheet_('PENGGUNA').getLastRow() + 1;
    if (!x && !d.password) throw UserError('Password wajib untuk pengguna baru.');
    if (u === me.u && (d.role !== 'ADMIN' || d.aktif === false)) throw UserError('Anda tidak bisa menurunkan akses akun sendiri.');
    x = x || { u:u };
    x.nama = String(d.nama || u).trim().slice(0, 80); x.role = d.role;
    x.sakit = !!d.sakit && d.role !== 'VIEWER'; x.aktif = d.aktif !== false;
    if (d.password) setPassword_(x, d.password);
    writeUser_(row, x);
    log_(me, 'PENGGUNA', 'PENGGUNA', u, x.role);
    return { u:u };
  });
}
function changePassword(d, me) {
  return withLock_(function () {
    var x = findUser_(me.u);
    if (hash_(String(d.lama || ''), x.salt) !== x.hash) throw UserError('Password lama salah.');
    setPassword_(x, d.baru);
    writeUser_(x.row, x);
    return {};
  });
}

/** Membuat admin pertama. Password acak tampil di log eksekusi. */
function setupPengguna_(ss) {
  var sh = setupSheet_(ss, 'PENGGUNA', PENGGUNA_HEAD);
  sh.hideColumns(6, 3);
  if (users_().length) return;
  var pw = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  var x = { u:'admin', nama:'Administrator', role:'ADMIN', sakit:true, aktif:true };
  setPassword_(x, pw);
  writeUser_(2, x);
  Logger.log('AKUN ADMIN DIBUAT. username: admin  password: ' + pw + '  (segera ganti di aplikasi)');
}
