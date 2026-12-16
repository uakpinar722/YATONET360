import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CEO 16.12.2026: programın hiçbir yerinde renksiz düğme kalmaz. Yazısı sabit olan btn2 düğmesi anlamına göre renk sınıfı taşır
 * (birincil lacivert, evet yeşil, ertele turuncu, hayir kırmızı); gezinme düğmeleri (Vazgeç, Geri, Kapat…) temel açık lacivert tondadır.
 * Yazısı değişken olan düğmeler dugmeRenk() ile renklenir.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const RENKLI = /\b(evet|hayir|ertele|git|btn-olumlu|btn-olumsuz|birincil|uyar)\b|dugmeRenk\(/;
const NOTR = /^(Vazgeç|Geri|Önceki|Atla|Kapat|Temizle|Seçimi Temizle|İşaretleri Temizle|Ayrıntı|Ayrıntıyı Gör|Devam|Giriş|Çıkış|Sıfırla|Senaryolara Dön|Oturumlara Dön|Hatırlatma Ayarları|Kuralları Göster)$/u;

describe('Düğme renkleri', () => {
  it('yazısı sabit veya değişken btn2 düğmeleri renk sınıfı taşır', () => {
    const eksik: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      for (const m of t.matchAll(/<button((?:=>|[^>])*?)className=(?:"(btn2[^"]*)"|\{`(btn2[^`]*)`\})((?:=>|[^>])*?)>([^<]+)<\/button>/g)) {
        const sinif = m[2] ?? m[3] ?? ''; const metin = m[5]!.trim();
        if (RENKLI.test(sinif) || NOTR.test(metin)) continue;
        if (/^\{[A-Za-z_][\w.]*\}$/.test(metin) || /^[^{}]+$/.test(metin)) eksik.push(`${f}: ${metin}`);
      }
    }
    expect(eksik).toEqual([]);
  });

  it('temel düğme tonu renklidir (beyaz/krem değil)', () => {
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    const son = [...css.matchAll(/^\.btn2 \{([^}]*)\}/gm)].map((m) => m[1]!).filter((x) => x.includes('background')).pop()!;
    expect(son).toMatch(/background: linear-gradient\(180deg, #EEF3FA, #DCE5F1\)/);
  });
});
