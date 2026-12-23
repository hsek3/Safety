/** Foto disimpan privat di Drive; aplikasi mengambilnya lewat API setelah login. */
var MAKS_FOTO = 400 * 1024;

function uploadFoto(dataUrl, prefix) {
  var m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl));
  if (!m) throw UserError('Foto harus JPEG hasil kompresi aplikasi.');
  var bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > MAKS_FOTO) throw UserError('Ukuran foto melebihi batas. Ambil ulang foto.');
  if ((bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216) throw UserError('Berkas foto rusak.');
  var name = (prefix || 'foto') + '-' + Utilities.getUuid() + '.jpg';
  return DriveApp.getFolderById(prop_('DRIVE_FOLDER_ID'))
    .createFile(Utilities.newBlob(bytes, 'image/jpeg', name)).getUrl();
}
function fileId_(url) { var m = /[-\w]{20,}/.exec(String(url)); return m ? m[0] : ''; }
function trash_(urls) {
  urls.forEach(function (u) { try { DriveApp.getFileById(fileId_(u)).setTrashed(true); } catch (e) {} });
}
/** Hanya berkas di folder aplikasi yang boleh dibaca. */
function getFoto(d) {
  var id = fileId_(d.url);
  if (!id) throw UserError('Foto tidak ditemukan.', 'NOT_FOUND');
  var file = DriveApp.getFileById(id), parents = file.getParents(), folder = prop_('DRIVE_FOLDER_ID');
  while (parents.hasNext()) {
    if (parents.next().getId() === folder)
      return { data: 'data:image/jpeg;base64,' + Utilities.base64Encode(file.getBlob().getBytes()) };
  }
  throw UserError('Foto tidak ditemukan.', 'NOT_FOUND');
}
