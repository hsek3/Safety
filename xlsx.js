/* Pembuat .xlsx ringan tanpa pustaka luar: judul, tabel berbingkai, filter, freeze header, foto. */
const Xlsx = (() => {
  const enc = new TextEncoder();
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  function zip(files) {
    const parts = [], dir = []; let off = 0;
    const head = a => { const v = new DataView(new ArrayBuffer(a.reduce((s, x) => s + x[0], 0))); let p = 0; a.forEach(([n, val]) => { n === 2 ? v.setUint16(p, val, true) : v.setUint32(p, val, true); p += n; }); return new Uint8Array(v.buffer); };
    files.forEach(([name, data]) => {
      const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data, c = crc(d);
      const common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
      parts.push(head([[4, 0x04034b50], ...common]), n, d);
      dir.push(head([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), n);
      off += 30 + n.length + d.length;
    });
    const size = dir.reduce((s, x) => s + x.length, 0);
    parts.push(...dir, head([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, off], [2, 0]]));
    return parts;
  }
  const x = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = list => XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('') + '</Relationships>';
  /* Gaya sel dibuat sesuai pemakaian: {font, sz, b, color, fill, h, v, border} */
  function styleBook() {
    const fonts = ['<font><sz val="10"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const xfs = ['<xf/>'], seen = new Map();
    const add = (list, item) => { const i = list.indexOf(item); return i >= 0 ? i : list.push(item) - 1; };
    return {
      id(s) {
        const key = JSON.stringify(s);
        if (!seen.has(key)) {
          const f = add(fonts, `<font>${s.b ? '<b/>' : ''}<sz val="${s.sz || 10}"/>${s.color ? `<color rgb="FF${s.color}"/>` : ''}<name val="${s.font || 'Calibri'}"/></font>`);
          const fl = s.fill ? add(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/></patternFill></fill>`) : 0;
          seen.set(key, xfs.push(`<xf fontId="${f}" fillId="${fl}" borderId="${s.border ? 1 : 0}" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.h || 'general'}" vertical="${s.v || 'center'}" wrapText="1"/></xf>`) - 1);
        }
        return seen.get(key);
      },
      xml: () => XML + `<styleSheet ${NS}><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs></styleSheet>`
    };
  }
  /* Ukuran asli JPEG agar foto tidak gepeng. */
  function jpegSize(b) {
    for (let i = 2; i < b.length - 8;) {
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xc3) return { h: b[i + 5] * 256 + b[i + 6], w: b[i + 7] * 256 + b[i + 8] };
      i += 2 + b[i + 2] * 256 + b[i + 3];
    }
    return { w: 1, h: 1 };
  }
  const px = w => Math.round(w * 7 + 5);

  /* sheets: [{name, widths, landscape, headerRow, rows:[{ht, cells:[{c, v, s, span, rspan, img}]}]}] */
  function build(sheets) {
    const files = [], wb = [], wbRels = [], types = [], styles = styleBook(); let media = 0;
    sheets.forEach((s, si) => {
      const n = si + 1, anchors = [], pics = [], merges = [];
      const data = s.rows.map((row, i) => {
        const r = i + 1; let photoHt = 0;
        const cells = row.cells.map(k => {
          const span = k.span || 1, rspan = k.rspan || 1, st = styles.id(k.s || {}), ref = col(k.c) + r;
          if (span > 1 || rspan > 1) merges.push(`${ref}:${col(k.c + span - 1)}${r + rspan - 1}`);
          if (k.img && k.img.length) {
            const width = s.widths.slice(k.c, k.c + span).reduce((a, w) => a + px(w), 0);
            const box = Math.min(Math.floor(width / k.img.length) - 8, 220);
            k.img.forEach((url, j) => {
              const bytes = Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0)), d = jpegSize(bytes);
              const ratio = Math.min(box / d.w, box / d.h), w = Math.round(d.w * ratio), h = Math.round(d.h * ratio);
              media++; photoHt = Math.max(photoHt, h + 10);
              files.push([`xl/media/image${media}.jpg`, bytes]);
              pics.push(['image', `../media/image${media}.jpg`]);
              // cari kolom tempat foto dimulai
              let c = k.c, off = 4 + j * (box + 8);
              while (off >= px(s.widths[c]) && c < k.c + span - 1) off -= px(s.widths[c++]);
              anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>${off * 9525}</xdr:colOff><xdr:row>${r - 1}</xdr:row><xdr:rowOff>47625</xdr:rowOff></xdr:from><xdr:ext cx="${w * 9525}" cy="${h * 9525}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${pics.length}" name="Foto ${pics.length}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${pics.length}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
            });
          }
          let out = typeof k.v === 'number' ? `<c r="${ref}" s="${st}"><v>${k.v}</v></c>`
            : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(k.v == null ? '' : k.v)}</t></is></c>`;
          // sel gabungan tetap diberi bingkai
          for (let j = 1; j < span; j++) out += `<c r="${col(k.c + j)}${r}" s="${st}"/>`;
          return { c: k.c, out };
        });
        // bagian bawah gabungan vertikal
        s.rows.slice(0, i).forEach((prev, pi) => prev.cells.forEach(k => { if (k.rspan > i - pi) cells.push({ c: k.c, out: `<c r="${col(k.c)}${r}" s="${styles.id(k.s || {})}"/>` }); }));
        const ht = Math.max(row.ht || 0, photoHt * 0.75);
        return `<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells.sort((a, b) => a.c - b.c).map(c => c.out).join('')}</row>`;
      }).join('');
      const name = x(s.name.replace(/[\\\/?*\[\]:]/g, '-').slice(0, 31)), hr = s.headerRow;
      files.push([`xl/worksheets/sheet${n}.xml`, XML + `<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="${hr}" topLeftCell="A${hr + 1}" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0" footer="0"/><pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToHeight="0"/>${anchors.length ? '<drawing r:id="rId1"/>' : ''}</worksheet>`]);
      if (anchors.length) {
        files.push([`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['drawing', `../drawings/drawing${n}.xml`]])]);
        files.push([`xl/drawings/drawing${n}.xml`, XML + `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${anchors.join('')}</xdr:wsDr>`]);
        files.push([`xl/drawings/_rels/drawing${n}.xml.rels`, rels(pics)]);
        types.push(`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      }
      wb.push(`<sheet name="${name}" sheetId="${n}" r:id="rId${n}"/>`);
      wbRels.push(['worksheet', `worksheets/sheet${n}.xml`]);
      types.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    });
    wbRels.push(['styles', 'styles.xml']);
    files.push(['xl/styles.xml', styles.xml()],
      ['xl/workbook.xml', XML + `<workbook ${NS}><sheets>${wb.join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', rels(wbRels)],
      ['_rels/.rels', rels([['officeDocument', 'xl/workbook.xml']])],
      ['[Content_Types].xml', XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${types.join('')}</Types>`]);
    return new Blob(zip(files), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  return { build };
})();
