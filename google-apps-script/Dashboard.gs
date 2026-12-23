/** Ringkasan dashboard untuk aplikasi dan sheet DASHBOARD. */
function getDashboard(p, user) {
  var t = readAll_('temuan').filter(function (o) { return inPeriod_(o, p); });
  function hit(list, s) { return list.filter(function (o) { return o.status === s; }).length; }
  function ringkas(list) {
    var ok = hit(list, 'OK');
    return { total:list.length, ok:ok, open:hit(list, 'Open'), progress:hit(list, 'Progress'),
             persen: list.length ? Math.round(ok * 1000 / list.length) / 10 : null };
  }
  var out = ringkas(t);
  out.kategori = KATEGORI.map(function (k) {
    var r = ringkas(t.filter(function (o) { return o.kategori === k.nama; })); r.nama = k.nama; return r;
  });
  var perTgl = {};
  t.forEach(function (o) { perTgl[o.tanggal] = (perTgl[o.tanggal] || 0) + 1; });
  out.grafik = Object.keys(perTgl).sort().map(function (d) { return { tanggal:d, jumlah:perTgl[d] }; });
  var patrol = {};
  readAll_('patrol').forEach(function (o) { if (inPeriod_(o, p)) patrol[o.idPatrol] = 1; });
  out.patroli = Object.keys(patrol).length;
  var akt = readAll_('aktivitas').filter(function (o) { return inPeriod_(o, p); });
  out.aktivitas = akt.length;
  out.aktivitasTerbaru = akt.sort(function (a, b) { return (a.tanggal + a.jam) < (b.tanggal + b.jam) ? 1 : -1; })
    .slice(0, 5).map(function (o) { return { tanggal:o.tanggal, jam:o.jam, aktivitas:o.aktivitas, status:o.status }; });
  out.sakit = user.sakit ? readAll_('sakit').filter(function (o) { return inPeriod_(o, p); }).length : null;
  out.talk = readAll_('talk').filter(function (o) { return inPeriod_(o, p); }).length;
  return out;
}

/** Sheet DASHBOARD berformula, tata letak seperti Excel. Periode (opsional) di J4 dan J5. */
function setupDashboardSheet_(sh) {
  function kotak(a1) { return sh.getRange(a1).setBorder(true, true, true, true, true, true).setHorizontalAlignment('center'); }
  sh.getRange('A1:G1').merge().setValue('DASHBOARD REKAPITULASI K3 & PATROL OPERASIONAL')
    .setFontWeight('bold').setFontSize(14).setHorizontalAlignment('center').setBackground('#ddd9c4');
  sh.getRange('A2').setFormula('="Periode Laporan: "&IF(AND(J4="",J5=""),"Semua data",TEXT(J4,"dd/MM/yyyy")&" s.d. "&TEXT(J5,"dd/MM/yyyy"))');
  sh.getRange('I4').setValue('Periode dari');
  sh.getRange('I5').setValue('sampai');
  sh.getRange('J4:J5').setNumberFormat('dd/MM/yyyy').setBorder(true, true, true, true, true, true);
  [['A', 'B', 'TOTAL TEMUAN', '=C14'], ['C', 'D', 'STATUS SELESAI (OK)', '=D14'],
   ['E', 'F', 'STATUS OPEN / PROSES', '=E14'], ['G', 'G', '% SELESAI', '=F14']].forEach(function (k) {
    sh.getRange(k[0] + '4:' + k[1] + '4').merge().setValue(k[2]);
    sh.getRange(k[0] + '5:' + k[1] + '5').merge().setFormula(k[3]);
  });
  sh.getRange('G5').setNumberFormat('0.0%');
  kotak('A4:G4').setFontWeight('bold').setBackground('#e2e8f0');
  kotak('A5:G5').setFontWeight('bold').setFontSize(18).setFontColor('#1e3a8a').setBackground('#eff6ff');
  var R = "'REKAP TEMUAN'!";
  var per = R + '$A$2:$A,">="&IF($J$4="",0,$J$4),' + R + '$A$2:$A,"<="&IF($J$5="",99999,$J$5)';
  var label = { 'Material & Penyimpanan':'Bahan & Penyimpanan', 'Forklift':'Forklift / Material Handling' };
  sh.getRange('A7:F7').setValues([['No','Kategori Patrol','Total Temuan','Selesai (OK)','Proses / PR','% Completion']])
    .setFontWeight('bold').setBackground('#0b2154').setFontColor('#ffffff');
  KATEGORI.forEach(function (k, i) {
    var r = 8 + i, nama = '"' + k.nama + '"';
    sh.getRange(r, 1, 1, 2).setValues([[i + 1, label[k.nama] || k.nama]]);
    sh.getRange(r, 3).setFormula('=COUNTIFS(' + R + '$B$2:$B,' + nama + ',' + per + ')');
    sh.getRange(r, 4).setFormula('=COUNTIFS(' + R + '$B$2:$B,' + nama + ',' + R + '$I$2:$I,"OK",' + per + ')');
    sh.getRange(r, 5).setFormula('=C' + r + '-D' + r);
    sh.getRange(r, 6).setFormula('=IF(C' + r + '=0,"-",D' + r + '/C' + r + ')').setNumberFormat('0.0%');
  });
  sh.getRange('A14:B14').merge().setValue('TOTAL');
  sh.getRange('C14').setFormula('=SUM(C8:C13)');
  sh.getRange('D14').setFormula('=SUM(D8:D13)');
  sh.getRange('E14').setFormula('=SUM(E8:E13)');
  sh.getRange('F14').setFormula('=IF(C14=0,"-",D14/C14)').setNumberFormat('0.0%');
  sh.getRange('A14:F14').setFontWeight('bold');
  kotak('A7:F14');
  var extra = [['Temuan Open', '=COUNTIFS(' + R + '$I$2:$I,"Open",' + per + ')'],
    ['Temuan Progress', '=COUNTIFS(' + R + '$I$2:$I,"Progress",' + per + ')'],
    ['Total Patroli', "=IFERROR(COUNTUNIQUE(FILTER('FORM PATROL'!J2:J,'FORM PATROL'!J2:J<>\"\",'FORM PATROL'!B2:B>=IF(J4=\"\",0,J4),'FORM PATROL'!B2:B<=IF(J5=\"\",99999,J5))),0)"],
    ['Aktivitas Harian', "=COUNTIFS('AKTIVITAS HARIAN'!A2:A,\">=\"&IF(J4=\"\",0,J4),'AKTIVITAS HARIAN'!A2:A,\"<=\"&IF(J5=\"\",99999,J5))"],
    ['Karyawan Sakit', "=COUNTIFS('DATA KARYAWAN SAKIT'!B2:B,\">=\"&IF(J4=\"\",0,J4),'DATA KARYAWAN SAKIT'!B2:B,\"<=\"&IF(J5=\"\",99999,J5))"],
    ['Safety Talk', "=COUNTIFS('SAFETY TALK'!B2:B,\">=\"&IF(J4=\"\",0,J4),'SAFETY TALK'!B2:B,\"<=\"&IF(J5=\"\",99999,J5))"]];
  extra.forEach(function (e, i) { sh.getRange(16 + i, 2).setValue(e[0]); sh.getRange(16 + i, 3).setFormula(e[1]); });
  sh.getRange('B16:C21').setBorder(true, true, true, true, true, true);
  sh.setColumnWidth(1, 60); sh.setColumnWidth(2, 220); sh.setColumnWidths(3, 5, 115); sh.setColumnWidth(9, 100);
}
