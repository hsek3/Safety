/** Titik masuk Web App. Semua permintaan data lewat POST (text/plain) agar token tidak ada di URL. */
function doGet() { return json_({ ok:true, data:{ app:'SAFETY PATROL', status:'aktif' } }); }

var BACA = ['getDashboard','getDataTemuan','getRiwayat','getMasterData','getFoto','me','changePassword'];
var API = {
  me:function (d, u) { return u; },
  getDashboard:getDashboard, getDataTemuan:getDataTemuan, getRiwayat:getRiwayat,
  getMasterData:getMasterData, getFoto:getFoto, changePassword:changePassword,
  saveTemuan:saveTemuan, updateTemuan:updateTemuan, savePatrol:savePatrol,
  saveManpower:saveManpower, saveMesin:saveMesin, saveLingkungan:saveLingkungan,
  saveMaterial:saveMaterial, saveForklift:saveForklift, saveK3:saveK3,
  saveAktivitas:saveAktivitas, saveKaryawanSakit:saveKaryawanSakit, saveSafetyTalk:saveSafetyTalk,
  updateData:function (d, u) {
    if (['temuan','aktivitas','sakit','talk'].indexOf(d.jenis) < 0) throw UserError('Jenis data tidak dikenal.');
    return update_(d.jenis, d.data, u);
  },
  deleteData:function (d, u) {
    if (['temuan','aktivitas','sakit','talk'].indexOf(d.jenis) < 0) throw UserError('Jenis data tidak dikenal.');
    if (d.jenis === 'sakit' && !u.sakit) throw UserError('Tidak berwenang.', 'FORBIDDEN');
    return delete_(d.jenis, d.id, u);
  },
  saveMaster:saveMaster, listUsers:listUsers, saveUser:saveUser
};

function handle_(req) {
  if (req.action === 'login') return login_(req.data || {});
  var user = auth_(req.token), d = req.data || {}, a = req.action;
  if (!Object.prototype.hasOwnProperty.call(API, a)) throw UserError('Aksi tidak dikenal.');
  if (user.role === 'VIEWER' && BACA.indexOf(a) < 0) throw UserError('Akun Viewer hanya bisa melihat.', 'FORBIDDEN');
  var sakit = a === 'saveKaryawanSakit' || (a === 'updateData' && d.jenis === 'sakit');
  if (sakit && !user.sakit) throw UserError('Anda tidak berwenang atas data karyawan sakit.', 'FORBIDDEN');
  return API[a](d, user);
}

function doPost(e) {
  try {
    return json_({ ok:true, data:handle_(JSON.parse(e.postData.contents)) });
  } catch (err) {
    if (err.userError) return json_({ ok:false, code:err.code, error:err.message });
    console.error(err.stack || err);
    return json_({ ok:false, code:'SERVER', error:'Terjadi kesalahan server. Cek menu Executions di Apps Script.' });
  }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
