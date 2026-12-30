import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dugmeRenk, IKINCIL_DUGME } from '../../web/src/dugmeRenk.js';

/**
 * CEO 16.12.2026: programın hiçbir yerinde renksiz düğme kalmaz. Yazısı sabit olan btn2 düğmesi anlamına göre renk sınıfı taşır
 * (birincil lacivert, evet yeşil, ertele turuncu, hayir kırmızı); gezinme düğmeleri (Vazgeç, Geri, Kapat…) temel açık lacivert tondadır.
 * Yazısı değişken olan düğmeler dugmeRenk() ile renklenir.
 */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const RENKLI = /\b(gezinme|evet|hayir|ertele|git|btn-olumlu|btn-olumsuz|birincil|uyar)\b|dugmeRenk\(/;
const NOTR = /^(?:← )?(Vazgeç|Geri|Önceki|Atla|Kapat|Temizle|Seçimi Temizle|İşaretleri Temizle|Ayrıntı|Ayrıntıyı Gör|Devam|Giriş|Çıkış|Sıfırla|Senaryolara Dön|Oturumlara Dön|Hatırlatma Ayarları|Kuralları Göster)$/u;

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

  it('BTN-2: yaygın düğme yazılarının rengi kararlara uyar', () => {
    const B: [string, string][] = [['Kaydet', 'birincil'], ['Gönder', 'birincil'], ['Onaya Gönder', 'birincil'], ['Kontrol Ettim, Onaya Gönder', 'birincil'], ['Oluştur', 'birincil'],
      ['Onayla', 'evet'], ['Kabul Et', 'evet'], ['Teyit Et', 'evet'], ['Reddet', 'hayir'], ['İptal Et', 'hayir'],
      ['Ertele', 'ertele'], ['Geri Gönder', 'ertele'], ['Düzenlemeye Dön', 'ertele'], ['Vazgeç', ''], ['Geri', ''], ['Kapat', '']];
    expect(B.filter(([m, r]) => dugmeRenk(m) !== r).map(([m, r]) => `${m}: ${dugmeRenk(m)} (beklenen ${r || 'temel'})`)).toEqual([]);
  });

  it('BTN-2: kapalı düğme rengini korur (düz gri zemin yok), imleç izin yok', () => {
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    const kapali = [...css.matchAll(/([^{}]*:disabled[^{}]*){([^}]*)}/g)].filter((m) => /.btn2?|button/.test(m[1]!) && !/:not(:disabled)/.test(m[1]!));
    expect(kapali.length).toBeGreaterThan(0);
    expect(kapali.filter((m) => /background|grayscale|#(ccc|ddd|9e9e9e|bdbdbd)/i.test(m[2]!)).map((m) => m[1]!.trim())).toEqual([]);
    expect(css).toMatch(/.btn:disabled, .btn2:disabled { opacity: .5; filter: none; cursor: not-allowed;/);
    expect(css).not.toMatch(/button:disabled { pointer-events: none; }/);
  });

  it('BTN-1: altı çizili işlem bağlantısı kalmaz (button.lnk yalnız simge düğmesinde); belge bağlantıları <a> olarak kalabilir', () => {
    const kalan: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      for (const m of t.matchAll(/<button(?:=>|[^>])*?className="lnk[^"]*"(?:=>|[^>])*?>([^<]*)</g)) if (m[1]!.trim() !== '×') kalan.push(`${f}: ${m[1]!.trim()}`);
    }
    expect(kalan).toEqual([]);
  });

  it('BTN-3: ikincil yazılı dolu düğmeler çerçevelidir; düğme grubunda en çok bir dolu ana işlem bulunur', () => {
    const DOLU = /\b(birincil|evet|hayir|ertele|git|btn-olumlu|btn-olumsuz)\b|dugmeRenk\(/;
    const ikincil: string[] = []; const cokDolu: string[] = [];
    for (const f of readdirSync(WEB).filter((x) => x.endsWith('.tsx'))) {
      const t = readFileSync(join(WEB, f), 'utf8');
      for (const m of t.matchAll(/<button((?:=>|[^>])*?)className=(?:"(btn2[^"]*)"|\{`(btn2[^`]*)`\})((?:=>|[^>])*?)>([^<{]+)<\/button>/g)) {
        const s = m[2] ?? m[3] ?? '';
        if (IKINCIL_DUGME.test(m[5]!.trim()) && DOLU.test(s) && !/\bcerceve\b/.test(s)) ikincil.push(`${f}: ${m[5]!.trim()}`);
      }
      // En iyi çaba: aynı düğme grubunda (dugmeler, mk-dugmeler, kart-eylem) birden çok dolu düğme olmaz; seçenekli kararlarda diğerleri çerçevelidir.
      for (const m of t.matchAll(/<div className="(?:dugmeler|mk-dugmeler|kart-eylem)[^"]*">((?:(?!<div|<\/div>)[\s\S])*)<\/div>/g)) {
        const dolu = [...m[1]!.matchAll(/<button((?:=>|[^>])*?)>([^<]*)</g)].filter((b) => /btn2/.test(b[1]!) && DOLU.test(b[1]!) && !/\bcerceve\b/.test(b[1]!));
        if (dolu.length > 1) cokDolu.push(`${f}: ${dolu.map((b) => b[2]!.trim().slice(-30)).join(' | ')}`);
      }
    }
    expect(ikincil).toEqual([]);
    expect(cokDolu).toEqual([]);
    const css = readFileSync(join(WEB, 'stil_kabuk.css'), 'utf8');
    for (const r of ['birincil', 'evet', 'ertele', 'hayir']) expect(css).toMatch(new RegExp(`\\.btn2\\.${r}\\.cerceve[ ,]`));
    // BTN-4 B: ikincil katman yumuşak dolgu (açık ton zemin, koyu ton yazı), beyaz çerçeveli değil
    expect(css).toContain('.btn2.evet.cerceve, .btn2.btn-olumlu.cerceve { background: #E3F2E8; color: #1A5C32;');
    expect(css).toContain('.btn2.ertele.cerceve { background: #FCEBD2; color: #7A4A0C;');
    expect(css).toContain('.btn2.cerceve:focus-visible');
    expect(css).not.toContain('.btn2.cerceve { background: #fff;');
  });
});
