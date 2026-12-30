import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blurCozumle, esitlikAnahtari } from '../../web/src/secimKutusu.js';

/** ARM-1 (CEO 30.12.2026): listeden seçilen arama kutusundan seçimsiz çıkışta (odak kaybı, Esc) ne olacağı. */
const ad = (x: string) => x;
const MARKALAR = ['Beneteau', 'Bavaria', 'Azimut', 'İstanbul Tersanesi', 'Jeanneau'];

describe('ARM-1 seçim kutusu çıkış çözümü', () => {
  it('Türkçe ve büyük-küçük harf farkı gözetmeden karşılaştırır', () => {
    expect(esitlikAnahtari('  İSTANBUL   tersanesi ')).toBe(esitlikAnahtari('istanbul Tersanesi'));
    expect(esitlikAnahtari('Işık')).toBe(esitlikAnahtari('isik'));
  });
  it('tek tam eşleşme kendiliğinden seçilir ve metin seçeneğin yazımına döner', () => {
    expect(blurCozumle('beneteau', MARKALAR, ad, '')).toEqual({ metin: 'Beneteau', secim: 'Beneteau', degisti: true });
    expect(blurCozumle('istanbul tersanesı', MARKALAR, ad, 'Azimut').secim).toBe('İstanbul Tersanesi');
  });
  it('kısmi metin seçilmez; önceki geçerli değer geri gelir', () => {
    expect(blurCozumle('Bene', MARKALAR, ad, 'Azimut')).toEqual({ metin: 'Azimut', secim: null, degisti: false });
  });
  it('önceki değer yoksa yazılan metin temizlenir', () => {
    expect(blurCozumle('Bene', MARKALAR, ad, '')).toEqual({ metin: '', secim: null, degisti: false });
    expect(blurCozumle('Bilinmeyen Marka', [], ad, '')).toEqual({ metin: '', secim: null, degisti: false });
  });
  it('iki farklı tam eşleşme varsa seçilmez', () => {
    expect(blurCozumle('Ada', ['ADA', 'Adá'], ad, '').secim).toBeNull();
  });
  it('aynı yazımlı yinelenen seçenek tek eşleşme sayılır', () => {
    expect(blurCozumle('ada', ['Ada', 'Ada'], ad, '').secim).toBe('Ada');
  });
  it('boş metin seçimi temizler; önceki değerle aynı metin değeri korur', () => {
    expect(blurCozumle('  ', MARKALAR, ad, 'Azimut')).toEqual({ metin: '', secim: null, degisti: true });
    expect(blurCozumle('azimut', MARKALAR, ad, 'Azimut')).toEqual({ metin: 'Azimut', secim: null, degisti: false });
  });
  it('nesne seçeneklerde ad işleviyle çalışır', () => {
    const l = [{ kod: 'K1', islem: 'Pervane Sökümü' }, { kod: 'K2', islem: 'Pervane Takımı' }];
    expect(blurCozumle('pervane sökümü', l, (x) => x.islem, '').secim?.kod).toBe('K1');
  });
});

describe('ARM-1 kalanı: ortak davranışa geçen kutular', () => {
  const oku = (f: string) => readFileSync(join(import.meta.dirname, '..', '..', 'web', 'src', f), 'utf8');
  it('firma ve kişi seçicileri (ZenginSecim): seçimsiz kapanışta metin kalmaz, tek tam eşleşme seçilir, ok tuşları ve Enter', () => {
    const z = oku('ZenginSecim.tsx');
    expect(z).toContain("esitlikAnahtari(x.ad) === a");
    expect(z).toContain("setAcik(false); setQ(''); setEtkin(-1);");
    expect(z).toMatch(/e\.key === 'ArrowDown'/); expect(z).toMatch(/e\.key === 'Enter'/);
  });
  it('Bölge Kodu, Birim, Sicil Belge Türü ve Kartela araması ortak kutuda; datalist kalmadı', () => {
    expect(oku('Ticari.tsx')).toContain('<ListeKutusu id="c-bk"'); expect(oku('Ticari.tsx')).toContain('<ListeKutusu id="c-r"');
    expect(oku('Sicil.tsx')).toContain('<ListeKutusu id="fs-b"');
    expect(oku('KartelaArama.tsx')).toContain('useSecimKutusu<Kalem>');
    for (const f of ['Ticari.tsx', 'Sicil.tsx', 'KartelaArama.tsx']) expect(oku(f)).not.toContain('<datalist');
  });
});
