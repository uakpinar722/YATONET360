import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORM_HEDEFI, TUM_FORM_KODLARI } from '../src/zorunlu_form.js';

/**
 * BLG-1 (CEO 29.12.2026): "Bölüme Git" hiçbir zaman sessiz kalmaz. Dosya sayfasının aşama bölümleri ve "Form Bekleniyor" satırlarının hedefleri web'de gerçekten
 * bulunan bir bölüm başlığına (Blok baslik, Bolum b, açılır kutu başlığı) karşılık gelmelidir; her zorunlu form kodunun hedefi tanımlıdır.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const DOSYALAR = readdirSync(WEB).filter((f) => f.endsWith('.tsx') && f !== 'BolumAciklama.tsx').map((f) => readFileSync(join(WEB, f), 'utf8'));
const kacis = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Bölüm başlığı olarak kullanılıyor mu (Blok baslik, Bolum b, anahtar, açılır kutu başlığı veya koşullu başlık metni). */
const bolumVar = (ad: string) => {
  const k = kacis(ad);
  const desen = new RegExp(`baslik="${k}"|\\bb="${k}"|anahtar="${k}"|>${k}</|'${k}' :|: '${k}'`);
  return DOSYALAR.some((s) => desen.test(s));
};

describe('Bölüme Git hedefleri (BLG-1)', () => {
  it('her aşama bölümü (ASAMA_BLOKLARI) web\'de var olan bir bölüm başlığına karşılık gelir', () => {
    const dosya = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    const govde = dosya.slice(dosya.indexOf('const ASAMA_BLOKLARI'), dosya.indexOf('};', dosya.indexOf('const ASAMA_BLOKLARI')));
    const adlar = [...new Set([...govde.matchAll(/\[([^\]]*)\]/g)].flatMap((m) => [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!)))];
    expect(adlar.length).toBeGreaterThan(10);
    expect(adlar.filter((a) => !bolumVar(a))).toEqual([]);
  });
  it('her zorunlu, koşullu, branş ve hakediş form kodunun hedefi tanımlıdır; bölüm hedefi web\'de vardır, dış tarafa giden hedefte yer yazılıdır', () => {
    const kodlar = [...new Set(TUM_FORM_KODLARI())];
    expect(kodlar.length).toBeGreaterThan(30);
    expect(kodlar.filter((k) => !FORM_HEDEFI[k])).toEqual([]);
    expect(kodlar.filter((k) => FORM_HEDEFI[k]?.bolum && !bolumVar(FORM_HEDEFI[k]!.bolum!))).toEqual([]);
    expect(kodlar.filter((k) => FORM_HEDEFI[k]?.dis && !FORM_HEDEFI[k]!.yer)).toEqual([]);
  });
  it('BLG-5 (CEO 31.12.2026): İlerleme Kaydı çözüm ortağının formudur; ticari özetteki aynı adlı başlıklar Bölüme Git hedefini kapmaz', () => {
    expect(FORM_HEDEFI['RP-RAP-001']).toMatchObject({ dis: 'Çözüm Ortağı' }); expect(FORM_HEDEFI['RP-RAP-001']?.bolum).toBeUndefined();
    const ticari = readFileSync(join(WEB, 'Ticari.tsx'), 'utf8');
    for (const b of ['Teklifler', 'İş Emirleri', 'Hakedişler', 'Proforma ve Faturalar', 'Teknik Raporlar']) expect(ticari).toContain(`<Bolum b="${b}" veriAnahtari="Ticari Özet: ${b}" />`);
    expect(readFileSync(join(WEB, 'BolumAciklama.tsx'), 'utf8')).toContain('data-bolum={veriAnahtari ?? b}');
  });
});
