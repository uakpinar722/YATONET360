import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIGER_TAHRIK, tahrikEksik, tahrikEslestir, tahrikGoster } from '../../web/src/tahrik.js';
import { ilkHarfBuyuk } from '../../web/src/Yazim.js';

/** THR-1 (CEO 30.12.2026): tahrik türü listesi (LST_TAHRIK_TURU), kayıtlı değerin eşlenmesi ve teklif kapısındaki eksik kuralı. */
const KOK = join(import.meta.dirname, '..', '..', '..');
const liste = readFileSync(join(KOK, 'veri', 'deger_listeleri.tsv'), 'utf8').split('\n').map((l) => l.split('\t')).filter((x) => x[0] === 'LST_TAHRIK_TURU');

describe('THR-1 tahrik türü', () => {
  it('değer listesi CEO onaylı on değeri sırasıyla taşır', () => {
    expect(liste.map((x) => x[1])).toEqual(['İçten motorlu, şaftlı', 'İçten-dıştan motorlu (Z tahrik)', 'Saildrive', 'Pod tahrik (IPS / Zeus vb.)', 'Dıştan takma motor', 'Su jeti', 'Elektrikli / Hibrit', 'Yelken (motorsuz)', 'Bilinmiyor', 'Diğer']);
    expect(liste.map((x) => x[4])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(liste.every((x) => x[3] === 'CEO onayı 30.12.2026 (THR-1)')).toBe(true);
  });
  it('kayıtlı değer listedekiyle harf farkı gözetmeden eşlenir; listede yoksa Diğer ve metni korunur', () => {
    const l = liste.map((x) => x[1]!);
    expect(tahrikEslestir('saildrive', l)).toEqual({ secim: 'Saildrive', metin: '' });
    expect(tahrikEslestir('DIŞTAN TAKMA MOTOR', l)).toEqual({ secim: 'Dıştan takma motor', metin: '' });
    expect(tahrikEslestir('diesel', l)).toEqual({ secim: DIGER_TAHRIK, metin: 'diesel' });
    expect(tahrikEslestir('  ', l)).toEqual({ secim: '', metin: '' });
  });
  it('boş ve Bilinmiyor eksik sayılır (gövde Bilinmiyor ile aynı); api yatEksikleri de aynı kuralı uygular', () => {
    expect(tahrikEksik(null)).toBe(true); expect(tahrikEksik(' bilinmiyor ')).toBe(true); expect(tahrikEksik('Saildrive')).toBe(false); expect(tahrikEksik('diesel')).toBe(false);
    const src = readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'dosya.ts'), 'utf8');
    expect(src).toMatch(/y\.tahrik_turu\.trim\(\)\.toLocaleLowerCase\('tr'\) === 'bilinmiyor'\) && 'tahrik'/);
  });
  it('BHB-1 (CEO 31.12.2026): değerin ilk harfi Türkçe kurala göre büyür; e-posta, kod ve dosya no değişmez; İngilizce eski tahrik değeri Türkçe gösterilir', () => {
    expect(ilkHarfBuyuk('diesel')).toBe('Diesel'); expect(ilkHarfBuyuk('içten takma dizel')).toBe('İçten takma dizel'); expect(ilkHarfBuyuk('ıslak alan')).toBe('Islak alan');
    expect(ilkHarfBuyuk('azami güç 120 HP · şaft Simple L')).toBe('Azami güç 120 HP · şaft Simple L');
    for (const x of ['eksper@deneme.yatonet.local', 'www.limitglobal.com', 'lgm-2026-12-0168', 'fr-ops-009', '12 m', 'Fiber', '']) expect(ilkHarfBuyuk(x)).toBe(x);
    expect(tahrikGoster('diesel')).toBe('Dizel'); expect(tahrikGoster(' Diesel ')).toBe('Dizel'); expect(tahrikGoster('Saildrive')).toBe('Saildrive'); expect(tahrikGoster(null)).toBe('');
  });
});
