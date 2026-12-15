import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CILT_TABLOLARI } from '../araclar/kurulum.js';
import { ciltTemizle } from '../araclar/cilt_temizle.js';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO 15.12.2026: programın hiçbir yerinde ciltlere atıf yapılmaz (ekran, ders, senaryo, görev tanımı, sözlük, şablon ve tanım tabloları).
const KOK = join(__dirname, '..', '..', '..');
const CILT = /Cilt [IVX]+\b/;
const yorumsuz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/(?<![:'"`\w])\/\/ .*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_cilt', {}); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('cilt atfı yok', () => {
  it('temizleme kuralı: yalnız atıftan oluşan parantez kalkar, açıklama kalır', () => {
    expect(ciltTemizle('Vekili: GMY (Cilt II §7.9); vekâlet en fazla 30 gün.')).toBe('Vekili: GMY; vekâlet en fazla 30 gün.');
    expect(ciltTemizle('≥ %90 (bütçe sapması hedefi ±%5, Cilt VI §9.2)')).toBe('≥ %90 (bütçe sapması hedefi ±%5)');
    expect(ciltTemizle('Acil ödeme istisnası en çok 5.000,00 EUR (Cilt VI §7.6).')).toBe('Acil ödeme istisnası en çok 5.000,00 EUR.');
    expect(ciltTemizle('Ek II ¶3820; Cilt III ¶218, ¶502')).toBe('Ek II ¶3820');
  });
  it('veri dosyalarında cilt atfı yoktur', () => {
    const dosyalar = [...readdirSync(join(KOK, 'veri')).filter((f) => /\.(tsv|json)$/.test(f)).map((f) => join('veri', f)), ...readdirSync(join(KOK, 'veri', 'sablon')).filter((f) => /\.(tsv|json)$/.test(f)).map((f) => join('veri', 'sablon', f))];
    expect(dosyalar.filter((f) => CILT.test(readFileSync(join(KOK, f), 'utf8')))).toEqual([]);
  });
  it('REF-1A: ekranda görünen veri metinlerinde karar, gereksinim, varsayım ve CEO kararı atfı yoktur (kod ve kaynak iz alanları hariç)', () => {
    const REF = /(?:^|[\s(;,])(?:K|YG|V)-\d+\b|CEO kararı(?![a-zçğıöşü])|CEO karar kaydı/; // "CEO kararıyla" gibi cümle içi kullanım atıf değildir
    const KIMLIK = /^(?:(?:FR|RP)-[A-Z]+-\d+|(?:K|YG|V)-\d+[a-z]?|TPL-\d+)$/;
    const bulunan: string[] = [];
    const gez = (o: unknown, yer: string): void => { if (typeof o === 'string') { if (REF.test(o) && bulunan.length < 5) bulunan.push(`${yer}: ${o.slice(0, 80)}`); } else if (Array.isArray(o)) o.forEach((x) => gez(x, yer)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['kod', 'kaynak', 'kaynaklar'].includes(k)) gez(v, yer); };
    for (const f of ['rol_gorev_tanimlari', 'egitim_senaryolari', 'akademi_dersleri']) gez(JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', `${f}.json`), 'utf8')), f);
    for (const f of ['veri/uyum_kurallari.tsv', 'veri/form_katalogu.tsv', 'veri/sablon/bildirim_katalog.tsv']) for (const l of readFileSync(join(KOK, f), 'utf8').split(/\r?\n/)) for (const h of l.split('\t')) if (!KIMLIK.test(h.trim()) && REF.test(h) && bulunan.length < 5) bulunan.push(`${f}: ${h.slice(0, 80)}`);
    expect(bulunan).toEqual([]);
  });
  it('ekran ve sunucu metinlerinde (yorum dışında) cilt atfı yoktur', () => {
    const tara = (klasor: string) => readdirSync(join(KOK, klasor)).filter((f) => /\.tsx?$/.test(f)).filter((f) => CILT.test(yorumsuz(readFileSync(join(KOK, klasor, f), 'utf8')))).map((f) => `${klasor}/${f}`);
    expect([...tara('uygulamalar/web/src'), ...tara('uygulamalar/api/src')]).toEqual([]);
  });
  it('kurulumdan sonra tanım tablolarında cilt atfı kalmaz', async () => {
    const kalan: string[] = [];
    for (const [t, sutunlar] of CILT_TABLOLARI) for (const k of sutunlar) if ((await o.sup.query(`SELECT 1 FROM "${t}" WHERE "${k}" ~ 'Cilt [IVX]+' LIMIT 1`)).rowCount) kalan.push(`${t}.${k}`);
    expect(kalan).toEqual([]);
  });
});
