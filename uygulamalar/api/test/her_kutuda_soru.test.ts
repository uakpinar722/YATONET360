import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** CEO 14.12.2026: programdaki her bölüm kutusunda, kutunun ne olduğunu ve içinde ne yapılacağını açan "?" düğmesi bulunur. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const dosyalar = readdirSync(WEB).filter((f) => f.endsWith('.tsx'));
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sozlukKaynak = oku('BolumAciklama.tsx');
const govde = sozlukKaynak.slice(sozlukKaynak.indexOf('export const BOLUM_ACIKLAMA'), sozlukKaynak.indexOf('\n};'));
const ANAHTAR = new Set([...govde.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)].map((m) => JSON.parse(`"${m[1]}"`) as string));

/** b={…} ifadesindeki koşullu başlıklar (x ? 'A' : 'B'); karşılaştırılan değerler değil, yalnız seçenekler alınır. */
const kosulluAnahtarlar = (ifade: string) => [...ifade.matchAll(/[?:]\s*'([^']+)'/g)].map((m) => m[1]!);
const ifadeOku = (s: string, bas: number) => { let i = bas, d = 1; while (d && i < s.length) { if (s[i] === '{') d++; else if (s[i] === '}') d--; i++; } return s.slice(bas, i - 1); };

describe('her kutuda ? açıklaması', () => {
  it('sözlük okunur', () => { expect(ANAHTAR.size).toBeGreaterThan(500); });

  it('bölüm başlıkları Bolum bileşeniyle yazılır; ham "bolum" div başlığı kalmaz', () => {
    const ihlal: string[] = [];
    for (const f of dosyalar.filter((x) => x !== 'BolumAciklama.tsx')) {
      const s = oku(f);
      for (const m of s.matchAll(/className="bolum(?:"| [^"]*")/g)) ihlal.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
    }
    expect(ihlal).toEqual([]);
  });

  it('her Bolum, Talimat ve Blok başlığının açıklaması sözlükte vardır', () => {
    const eksik: string[] = [];
    const bak = (k: string, f: string) => { if (!ANAHTAR.has(k)) eksik.push(`${f}: ${k}`); };
    for (const f of dosyalar) {
      const s = oku(f);
      for (const m of s.matchAll(/<(?:Bolum|Talimat) b="([^"]+)"/g)) bak(m[1]!, f);
      for (const m of s.matchAll(/<(?:Bolum|Talimat) b=\{/g)) { const ifade = ifadeOku(s, m.index! + m[0].length); if (!ifade.includes('`')) kosulluAnahtarlar(ifade).forEach((k) => bak(k, f)); }
      // EKS-3: Blok ortak bileşendir (SiradakiAdim.tsx); anahtar verilmişse sözlük anahtarı odur. Konu sayfası bölümleri ({ b: '…' }) de denetlenir.
      if (s.includes('<KonuSayfasi')) for (const m of s.matchAll(/\{ b: '([^']+)', el:/g)) bak(m[1]!, f);
      if (/const Blok = [^\n]*<Bolum b=\{baslik\}/.test(s) || /import \{[^}]*\bBlok\b[^}]*\} from '\.\/SiradakiAdim'/.test(s)) {
        for (const m of s.matchAll(/<Blok anahtar="([^"]+)"/g)) bak(m[1]!, f);
        for (const m of s.matchAll(/<Blok baslik="([^"]+)"/g)) bak(m[1]!, f);
        for (const m of s.matchAll(/<Blok baslik=\{/g)) kosulluAnahtarlar(ifadeOku(s, m.index! + m[0].length)).forEach((k) => bak(k, f));
      }
    }
    // Şablonla kurulan anahtarlar (Belge Önceliği, Firma Ana Kaydı, Yardım) sabit listeyle denetlenir.
    for (const k of ['Belge Önceliği · Müşteri tarafı', 'Belge Önceliği · Çözüm Ortağı tarafı', 'Firma Ana Kaydı · Sözleşmeler', 'Firma Ana Kaydı · Branş Yetkinlikleri', 'Firma Ana Kaydı · Belgeler', 'Firma Ana Kaydı · Tesisler', 'Firma Ana Kaydı · Kapasite', 'Yardım · Video', 'Yardım · Sıkça Sorulan Soru', 'Yardım · Kılavuz']) bak(k, 'şablon');
    expect(eksik).toEqual([]);
  });
});
