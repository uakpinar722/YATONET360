import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * TBL-5 (CEO 30.12.2026, #5): "sütunlar makul dağılmalı, başlık-hücre hizası aynı". Bir sütunun başlığı (th) ile ilk satır hücresi (td) aynı hiza
 * sınıfını taşır: tutar (sağa) ↔ tutar, sayı (ortalı) ↔ sayı. Kısa sayı sütunu (gün, adet, miktar, oran) tutar sınıfıyla sağa yaslanmaz.
 * Statik denetim en iyi çabadır: koşullu sütunlu ya da başlığı .map ile üretilen tablolar atlanır.
 */
const W = join(import.meta.dirname, '..', '..', 'web', 'src');
const sinif = (tag: string) => { const m = /className="([^"]*)"/.exec(tag); return m ? m[1]!.split(/\s+/) : /className=\{/.test(tag) ? ['?'] : []; };
function hucreler(s: string, bas: number, et: string) {
  const out: { i: number; tag: string }[] = []; const son = s.indexOf('</tr>', bas); if (son < 0) return null; let i = bas;
  while (i < son) { const j = s.indexOf(`<${et}`, i); if (j < 0 || j >= son) break; const c = s[j + et.length + 1]; if (c !== ' ' && c !== '>' && c !== '/') { i = j + 1; continue; } const k = s.indexOf('>', j); out.push({ i: j, tag: s.slice(j, k + 1) }); i = k + 1; }
  return out;
}
const SAYI_ET = /(Gün|Adet|Sayı|Sayısı|Kişi|Miktar|Oran)/; const PARA_ET = /(EUR|TL|Tutar|Bedel|Ücret|Maliyet|Fiyat|Bakiye|Toplam|Prim|Gider|Net|Brüt|KDV|Limit|Değer)/;

describe('TBL-5: başlık ve hücre hizası', () => {
  it('th.tutar ↔ td.tutar ve th.sayi ↔ td.sayi eşleşir; sayı sütunu tutar sınıfı taşımaz', () => {
    const ihlal: string[] = [];
    for (const f of readdirSync(W).filter((x) => x.endsWith('.tsx'))) {
      const s = readFileSync(join(W, f), 'utf8'); let a = 0;
      while ((a = s.indexOf('<thead>', a)) >= 0) {
        const tb = s.indexOf('</thead>', a); const th = hucreler(s, a, 'th'); const thead = s.slice(a, tb); a = tb + 1;
        if (!th || tb < 0) continue;
        const body = s.indexOf('<tbody', tb); if (body < 0 || body - tb > 400) continue;
        const tr = s.indexOf('<tr', body); const td = tr < 0 ? null : hucreler(s, tr, 'td'); if (!td) continue;
        const satir = s.slice(tr, s.indexOf('</tr>', tr));
        if (/\{[^}]*&&\s*<th/.test(thead) || /\.map\(/.test(thead) || /\{[^}]*&&\s*<td/.test(satir) || th.length !== td.length) continue;
        th.forEach((h, n) => {
          const hs = sinif(h.tag), ds = sinif(td[n]!.tag); if (hs.includes('?') || ds.includes('?')) return;
          const et = h.tag.endsWith('/>') ? '' : s.slice(h.i + h.tag.length, s.indexOf('</th>', h.i)).replace(/<[^>]*>/g, '').trim();
          for (const k of ['tutar', 'sayi']) if (hs.includes(k) !== ds.includes(k)) ihlal.push(`${f}: "${et}" th(${hs.join(' ')}) ≠ td(${ds.join(' ')})`);
          if (hs.includes('tutar') && SAYI_ET.test(et) && !PARA_ET.test(et)) ihlal.push(`${f}: "${et}" sayı sütunu tutar (sağa) yerine sayi (ortalı) olmalı`);
        });
      }
    }
    expect(ihlal).toEqual([]);
  });

  it('CSS: sayı ortalı, dengeli tabloda tutar sağda, işlem düğmesi sağda; dengeli sabit düzende', () => {
    const c = readFileSync(join(W, 'stil_kabuk.css'), 'utf8');
    expect(c).toMatch(/table th\.sayi, table td\.sayi[^{]*\{ text-align: center;/);
    expect(c).toMatch(/table\.dengeli > thead > tr > th\.tutar, table\.dengeli > tbody > tr > td\.tutar \{ text-align: right; \}/);
    expect(c).toMatch(/\.tablo table td\[data-ad="İşlem"\][^{]*\{ text-align: right; \}/);
    expect(c).toMatch(/\.tablo table:is\([^)]*\.dengeli\) \{ table-layout: fixed !important; \}/);
  });
});
