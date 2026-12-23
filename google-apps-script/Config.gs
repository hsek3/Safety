/** SAFETY PATROL - konfigurasi. ID disimpan di Script Properties, bukan di kode. */
var KATEGORI = [
  { key:'manpower',   nama:'Manpower & Posisi Kerja',  sheet:'Manpower&Posisi kerja',
    judul:'FORM PATROL K3 MANPOWER & POSISI KERJA', form:'MANPOWER / POSISI KERJA',
    dipantau:'Posisi tubuh aman atau tidak, Tangan/kaki terlalu dekat dengan sumber bahaya atau tidak, Berdiri di area material bisa jatuh atau tidak, APD digunakan dengan benar, Ada Perilaku Unsafe atau tidak.',
    poin:'Posisi kerja aman, penggunaan APD standar, posisi tangan/kaki dari sumber bahaya, ergonomic, perilaku selamat.' },
  { key:'mesin',      nama:'Mesin & Peralatan',        sheet:'Mesin&peralatan',
    judul:'FORM PATROL K3 MESIN & PERALATAN', form:'MESIN & PERALATAN',
    dipantau:'Cover/guard lengkap, Cover tidak rusak, Bagian berputar terlindungi, Gergaji/cutting area terlindungi, Emergency stop tersedia, Sensor/interlock aman, Tidak ada safety device yang dilepas/bypass, Kabel dan panel listrik aman, Mesin tidak mengeluarkan kondisi abnormal.',
    poin:'Cover/guard lengkap, cutting point terlindungi, emergency stop berfungsi, cabling & panel aman, sensor aktif.' },
  { key:'material',   nama:'Material & Penyimpanan',   sheet:'Bahan&penyimpanan',
    judul:'FORM PATROL K3 BAHAN/MATERIAL & PENYIMPANAN', form:'MATERIAL & PENYIMPANAN',
    dipantau:'Tumpukkan bahan/material tidak miring, Tidak berpotensi roboh, Stopper tersedia, Bahan/material tidak menghalangi jalan dan keluar garis pembatas.',
    poin:'Kestabilan tumpukan material/plywood, penggunaan stopper, rak aman, jalur kerja tidak terhalang material.' },
  { key:'lingkungan', nama:'Lingkungan Kerja',         sheet:'Lingkungan kerja',
    judul:'FORM PATROL K3 LINGKUNGAN KERJA', form:'LINGKUNGAN KERJA / 5S',
    dipantau:'Serbuk/debu, Potongan kayu, Kabel, Lantai licin, Pencahayaan, Ventilasi, Jalur kerja, Jalur evakuasi, Area sekitar mesin, Barang menghalangi akses, Kebersihan area kerja dan lingkungan kerja.',
    poin:'Kebersihan serbuk/debu, ceceran oli/air, pencahayaan, ventilasi udara, kerapian jalur pejalan kaki.' },
  { key:'k3',         nama:'K3 & Proteksi Kebakaran',  sheet:'K3&proteksi kebak',
    judul:'FORM PATROL K3 & PROTEKSI KEBAKARAN', form:'K3 & PROTEKSI KEBAKARAN',
    dipantau:'APAR, Hydrant, Emergency exit, Jalur Evakuasi, Panel listrik, Signage, Sumber api/panas, Potensi Kebakaran, Kondisi emergency equipment.',
    poin:'Akses APAR & Hydrant bebas tumpukan, jalur evakuasi clear, kondisi saklar/panel listrik, potensi panas/api.' },
  { key:'forklift',   nama:'Forklift',                 sheet:'Forklift',
    judul:'FORM PATROL K3 FORKLIFT', form:'FORKLIFT / HANDLING',
    dipantau:'Jalur forklift, Posisi forklift terhadap manpower, Beban forklift, Kondisi pallet, Kecepatan, Klakson di persimpangan, Kondisi saat mundur, Blind spot.',
    poin:'Kecepatan aman, klakson persimpangan, kondisi blind spot (convex mirror), kelayakan pallet, posisi saat mundur.' }
];
var STATUS_TEMUAN = ['Open', 'Progress', 'OK'];
var STATUS_AKHIR = ['Kembali Bekerja', 'Istirahat', 'Pulang', 'Rujukan'];
var STATUS_AKTIVITAS = ['Selesai', 'Progress'];
var ROLES = ['ADMIN', 'PETUGAS', 'VIEWER'];

/** Skema sheet. [field, header, tipe, wajib]. Tipe: date|time|text|long|photo|photos|enum */
var SKEMA = {
  temuan: { sheet:'REKAP TEMUAN', no:false, cols:[
    ['tanggal','Tanggal','date',1], ['kategori','Kategori','enum',1], ['divisi','Divisi','text',1],
    ['area','Area / Lokasi','text',1], ['temuan','Temuan / Kondisi','long',1], ['bahaya','Potensi Bahaya','long',0],
    ['tindakan','Tindakan Perbaikan / Rekomendasi','long',0], ['pic','Team Leader / PIC','text',0],
    ['status','Status / Progress','enum',1], ['fotoBefore','Foto Before','photo',0], ['fotoAfter','Foto After','photo',0] ] },
  aktivitas: { sheet:'AKTIVITAS HARIAN', no:false, cols:[
    ['tanggal','Tanggal','date',1], ['jam','Jam Kerja','time',1], ['aktivitas','Aktivitas Utama','text',1],
    ['area','Area / Fokus','long',0], ['output','Output / Bukti Kegiatan','long',0],
    ['dokumentasi','Dokumentasi','photos',0], ['status','Status','enum',1] ] },
  sakit: { sheet:'DATA KARYAWAN SAKIT', no:true, cols:[
    ['tanggal','Hari / Tanggal','date',1], ['jam','Jam','time',1], ['nama','Nama Karyawan','text',1],
    ['bagian','Bagian / Dept','text',1], ['pt','PT / Company','text',0], ['tensi','Tensi (TD)','time',0],
    ['keluhan','Keluhan / Diagnosa','long',1], ['status','Status Akhir','enum',1] ] },
  talk: { sheet:'SAFETY TALK', no:true, cols:[
    ['tanggal','Tanggal','date',1], ['bagian','Bagian / Dept','text',1], ['shift','Shift','text',1],
    ['materi','Materi Pembahasan / Edukasi K3','long',1], ['dokumentasi','Dokumentasi','photos',0] ] },
  patrol: { sheet:'FORM PATROL', no:true, cols:[
    ['tanggal','Tanggal','date',1], ['kategori','Kategori Pengamatan','text',1], ['poin','Poin Yang Dipantau / Standar Safety','long',0],
    ['temuan','Temuan / Lokasi','long',0], ['bahaya','Potensi Bahaya','long',0], ['tindakan','Tindakan / Rekomendasi','long',0],
    ['pic','PIC / Team Leader','text',0], ['hasil','Hasil','text',1], ['idPatrol','ID Patroli','text',1], ['idTemuan','ID Temuan','text',0] ] }
};
/** Kolom teknis di belakang setiap sheet data. */
var META = [['id','ID'], ['olehUser','Username'], ['olehNama','Petugas'], ['dibuat','Timestamp'], ['diubah','Diubah']];

var MASTER = [['petugas','Nama Petugas'], ['leader','Nama Team Leader'], ['divisi','Divisi'], ['bagian','Bagian'],
  ['area','Area Kerja'], ['shift','Shift'], ['kategori','Kategori Patrol'], ['jenis','Jenis Aktivitas'],
  ['status','Status Temuan'], ['pt','PT / Company']];
/** Nilai awal diambil dari contoh laporan. Nama orang dan PT diisi Admin lewat aplikasi. */
var MASTER_AWAL = {
  divisi:['Lumber','Wrapping','Furniture','Moulding','Sawmill','Makura','Defect','Export','Palet','QC'],
  bagian:['Lumber','Wrapping','Furniture','Moulding','Sawmill','Makura','Defect','Export','Palet','QC'],
  area:['Heian','Toilet','Packing','Palet','Grecon','Rumah PMK','Limbah B3','Barat Boiler','Belakang Gudang 3','Workshop Mekanik','Kantor'],
  shift:['1','2','3'],
  jenis:['Safety Patrol','Rekap Laporan','Scan Perizinan','Cek Alkohol','Pendampingan Mekanik','Pemantauan Vendor','Pendampingan Vendor','Merapikan Dokumen','Penanganan Kecelakaan Kerja']
};

function prop_(k) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  if (!v) throw new Error('Script Property "' + k + '" belum diisi.');
  return v;
}
function ss_() { return SpreadsheetApp.openById(prop_('SPREADSHEET_ID')); }
function tz_() { return ss_().getSpreadsheetTimeZone(); }
