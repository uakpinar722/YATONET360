import { zip } from './docx.js';

const kac = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const sutun = (n: number) => { let s = ''; for (let k = n + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s; return s; };

/**
 * Tek sayfalı Excel (.xlsx) dosyası; ilk satır kalın başlık, metinler satır içi dizgedir, sayılar sayı olarak yazılır.
 * DSY-1 (CEO 01.01.2027, K26): kurumsal görünüm; Calibri 10, başlık satırı lacivert kalın yazı, açık bronz zemin (#F0E4D4) ve bronz alt çizgi,
 * başlık dondurulmuş ve süzgeçli, sütun genişliği içeriğe göre (10–60 karakter), ondalıklı sayılar binlik ayraçlı iki ondalık.
 */
export function xlsxUret(sayfa: string, basliklar: string[], satirlar: (string | number | null)[][]): Buffer {
  const hucre = (v: string | number | null, r: number, c: number, s = 0) => {
    const ref = `${sutun(c)}${r}`;
    if (v === null || v === '') return '';
    if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${s || (Number.isInteger(v) ? 0 : 2)}"><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${kac(String(v))}</t></is></c>`;
  };
  const rows = [basliklar.map((b, c) => hucre(b, 1, c, 1)).join(''), ...satirlar.map((r, i) => r.map((v, c) => hucre(v, i + 2, c)).join(''))].map((x, i) => `<row r="${i + 1}">${x}</row>`).join('');
  const uzun = basliklar.map((b, c) => Math.min(60, satirlar.reduce((m, r) => Math.max(m, String(r[c] ?? '').length + 1), Math.max(10, b.length + 2))));
  const genislik = basliklar.length ? `<cols>${uzun.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const x = (s: string) => Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${s}`, 'utf8');
  return zip([
    { ad: '[Content_Types].xml', veri: x('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>') },
    { ad: '_rels/.rels', veri: x('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { ad: 'xl/workbook.xml', veri: x(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${kac(sayfa.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { ad: 'xl/_rels/workbook.xml.rels', veri: x('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
    { ad: 'xl/styles.xml', veri: x('<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><color rgb="FF262626"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF162442"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0E4D4"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="medium"><color rgb="FFA6743E"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf fontId="0"/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>') },
    { ad: 'xl/worksheets/sheet1.xml', veri: x(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${genislik}<sheetData>${rows}</sheetData>${basliklar.length ? `<autoFilter ref="A1:${sutun(basliklar.length - 1)}${satirlar.length + 1}"/>` : ''}</worksheet>`) },
  ]);
}
