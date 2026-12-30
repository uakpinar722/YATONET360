import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { yabanciBayrakliMi } from '../src/bayrak.js';
import { ilBul, ilIlce, trAnahtar } from '../src/il_ilce.js';

/**
 * LST-1 (CEO 30.12.2026, K1–K5): ülke listesi (LST_ULKE: ISO 3166-1'in 249 kodu + KKTC ve Kosova "ISO dışı"), il listesi (LST_IL, 81) ve ile bağlı ilçe dosyası
 * (veri/il_ilce.tsv, 973). Kıbrıs "Güney Kıbrıs Rum Yönetimi (GKRY)"; adı farklı 13 devlette Dışişleri kısa adı; il ve ilçe Türkçe ilk harf büyük.
 * Eski serbest metin değerler Türkçe harf duyarsız eşleşir; Türkiye bayrağı yabancı sayılmaz.
 */
const KOK = join(import.meta.dirname, '..', '..', '..');
const dl = readFileSync(join(KOK, 'veri', 'deger_listeleri.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const liste = (k: string) => dl.filter((r) => r[0] === k);

describe('LST-1: resmî ülke, il ve ilçe listeleri', () => {
  it('sayılar: 249 + 2 ülke, 81 il, 973 ilçe; her satırın kaynağı yazılı; sıra benzersiz', () => {
    const u = liste('LST_ULKE'); expect(u).toHaveLength(251);
    expect(u.filter((r) => r[2] === 'ISO dışı').map((r) => r[1]).sort()).toEqual(['Kosova', 'Kuzey Kıbrıs Türk Cumhuriyeti (KKTC)']);
    expect(liste('LST_IL')).toHaveLength(81);
    for (const r of [...u, ...liste('LST_IL')]) { expect(r[3], r[1]).toBeTruthy(); expect(r).toHaveLength(5); }
    expect(new Set(u.map((r) => r[4])).size).toBe(251);
    const v = ilIlce(); expect(v.iller).toHaveLength(81); expect([...v.ilceler.values()].reduce((a, l) => a + l.length, 0)).toBe(973);
    expect(v.iller).toEqual(liste('LST_IL').map((r) => r[1]));
  });
  it('K1, K3: GKRY ve Dışişleri adları; CLDR adı kalmaz', () => {
    const ad = new Set(liste('LST_ULKE').map((r) => r[1]));
    for (const x of ['Güney Kıbrıs Rum Yönetimi (GKRY)', 'Türkiye', 'Filistin', 'Kongo', 'Kongo Demokratik Cumhuriyeti', 'Kotdivuar', 'Bosna Hersek', 'Doğu Timor', 'Myanmar', 'Malta', 'Cayman Adaları']) expect(ad.has(x), x).toBe(true);
    for (const x of ['Kıbrıs', 'Filistin Bölgeleri', 'Kongo - Brazavil', 'Côte d’Ivoire', 'Bosna-Hersek', 'Myanmar (Burma)']) expect(ad.has(x), x).toBe(false);
  });
  it('K4, K5: il ve ilçe Türkçe ilk harf büyük; ilçe ile bağlı, aynı ad başka ilde olabilir', () => {
    const v = ilIlce();
    expect(v.iller).toContain('İstanbul'); expect(v.iller).toContain('Afyonkarahisar');
    expect(v.ilceler.get('İzmir')).toContain('Kemalpaşa'); expect(v.ilceler.get('Artvin')).toContain('Kemalpaşa'); expect(v.ilceler.get('Samsun')).toContain('19 Mayıs');
    expect(v.ilceler.get('İstanbul')).toHaveLength(39); expect(v.ilceler.get('Muğla')).toHaveLength(13);
    for (const [il, l] of v.ilceler) for (const x of [il, ...l]) expect(x, x).toBe(x.trim().split(' ').map((k) => k.charAt(0).toLocaleUpperCase('tr') + k.slice(1).toLocaleLowerCase('tr')).join(' '));
  });
  it('eşleme: eski serbest metin Türkçe harf duyarsız eşleşir; bilinmeyen eşleşmez; Türkiye bayrağı yabancı değil', () => {
    expect(ilBul('İSTANBUL')).toBe('İstanbul'); expect(ilBul('istanbul')).toBe('İstanbul'); expect(ilBul(' izmir ')).toBe('İzmir'); expect(ilBul('MUĞLA')).toBe('Muğla');
    expect(ilBul('Londra')).toBeNull(); expect(ilBul('')).toBeNull();
    expect(trAnahtar('Kemalpaşa')).toBe(trAnahtar('KEMALPAŞA'));
    const ulke = liste('LST_ULKE').map((r) => r[1]!);
    expect(ulke.find((x) => trAnahtar(x) === trAnahtar('TÜRKİYE'))).toBe('Türkiye'); expect(ulke.find((x) => trAnahtar(x) === trAnahtar('malta'))).toBe('Malta');
    expect(yabanciBayrakliMi('Türkiye')).toBe(false); expect(yabanciBayrakliMi('Malta')).toBe(true); expect(yabanciBayrakliMi('Kuzey Kıbrıs Türk Cumhuriyeti (KKTC)')).toBe(true);
  });
});
