import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * YG-1143 (kısmen): modüller arası yazma sınırı. Modül, kaynak dosya adının ilk parçasıdır (firma, firma_ek, firma_police → firma).
 * Bugünkü çapraz yazmalar modul_siniri.json'da dondurulmuştur; listede olmayan bir modülün başka modül tablosuna yeni doğrudan yazması
 * testi kırar. Yeni iş, tablonun sahibi modülün dışa açtığı işlevle (ör. kartAc, kapanisKaydet, bildir) yapılmalıdır.
 */
const KAYNAK = join(import.meta.dirname, '..', 'src');
const DONUK = join(import.meta.dirname, 'modul_siniri.json');

export function yazmalar(): Record<string, string[]> {
  const m: Record<string, Set<string>> = {};
  for (const f of readdirSync(KAYNAK).filter((x) => x.endsWith('.ts'))) {
    const modul = f.replace(/\.ts$/, '').split('_')[0]!;
    for (const [, t] of readFileSync(join(KAYNAK, f), 'utf8').matchAll(/(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g)) {
      if (t === 'set') continue;
      (m[t!] ??= new Set()).add(modul);
    }
  }
  return Object.fromEntries(Object.entries(m).filter(([, s]) => s.size > 1).map(([t, s]) => [t, [...s].sort()] as const).sort((x, y) => x[0].localeCompare(y[0])));
}

const donukSayisi = () => JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>;

describe('modül sınırı (YG-1143)', () => {
  it('dondurulmuş liste dışında yeni çapraz modül yazması yok', () => {
    const donuk = JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>;
    const yeni = Object.entries(yazmalar()).flatMap(([t, l]) => l.filter((m) => !(donuk[t] ?? []).includes(m)).map((m) => `${m} → ${t}`));
    expect(yeni, 'Başka modülün tablosuna doğrudan yazma eklendi; sahibi modülün işlevini kullanınız').toEqual([]);
  });
  it('YAP-1: dondurulmuş liste yalnız küçülür; taşınan yazma listeden çıkarılmadıkça test kırılır', () => {
    const donuk = JSON.parse(readFileSync(DONUK, 'utf8')) as Record<string, string[]>; const simdi = yazmalar();
    const eskimis = Object.entries(donuk).flatMap(([t, l]) => l.filter((m) => !(simdi[t] ?? []).includes(m)).map((m) => `${m} → ${t}`));
    expect(eskimis, 'Çapraz yazma sahibi modüle taşındı; modul_siniri.json listesinden çıkarınız').toEqual([]);
  });
  it('YAP-1: arayüz dosyalarının dışa açtığı her işlev sürümlü sözleşmede ilan edilmiştir', async () => {
    const { MODUL_ARAYUZU } = await import('../src/modul_arayuzu.js'); const ilan = new Set(MODUL_ARAYUZU.flatMap((a) => a.islevler));
    const eksik = readdirSync(KAYNAK).filter((f) => f.endsWith('_arayuz.ts')).flatMap((f) => [...readFileSync(join(KAYNAK, f), 'utf8').matchAll(/export (?:async )?function (\w+)/g)].map((m) => `${f}: ${m[1]}`).filter((x) => !ilan.has(x.split(': ')[1]!)));
    expect(eksik).toEqual([]);
  });
  it('YAP-1: ortak yazım kurucusunu (yazim.ts) yalnız tablo sahibi modülün arayüz dosyası kullanır', () => {
    const kullanan = readdirSync(KAYNAK).filter((f) => f.endsWith('.ts') && /from '\.\/yazim\.js'/.test(readFileSync(join(KAYNAK, f), 'utf8')));
    expect(kullanan.filter((f) => !f.endsWith('_arayuz.ts'))).toEqual([]);
  });
  it('YAP-1: sürümlü arayüz sözleşmesindeki işlevler sahibi modülden dışa açılır', async () => {
    const { ARAYUZ_SURUMU, MODUL_ARAYUZU } = await import('../src/modul_arayuzu.js');
    expect(ARAYUZ_SURUMU).toMatch(/^\d+\.\d+$/);
    for (const a of MODUL_ARAYUZU) { const k = readFileSync(join(KAYNAK, a.dosya), 'utf8'); for (const f of a.islevler) expect(k, `${a.dosya} ${f}`).toMatch(new RegExp(`export (async )?function ${f}\\b`)); }
    // YAP-1: iş kartı (65 → 38 → 0 yabancı modül), dosya ve dosya alt tabloları artık yalnız sahibi modülden yazılır.
    for (const t of ['is_karti', 'dosya', 'dosya_tarafi', 'dosya_ekibi_atamasi', 'dosya_statu_gecmisi', 'dosya_sigorta_kaydi', 'dosya_sure', 'kurulus', 'belge', 'belge_surum', 'onay_talebi', 'kullanici_hesabi', 'oturum', 'is_emri', 'paylasim_baglantisi', 'taraf', 'rol_atamasi']) expect(donukSayisi()[t], t).toBeUndefined();
    expect(yazmalar(), 'YAP-1 tamam: hiçbir modül başka modülün tablosuna doğrudan yazmaz').toEqual({});
    expect(donukSayisi()).toEqual({});
  });
});

describe('TT-1b: test veri tabanı temizliği', () => {
  it('yalnız yatonet360_test ile başlayan veri tabanları kaldırılır; geliştirme veri tabanı ve postgres korunur', async () => {
    const { TEST_VT } = await import('./vt_temizlik.js');
    for (const ad of ['yatonet360_test', 'yatonet360_test51y', 'yatonet360_test121oz', 'yatonet360_test_goc_sozlesmesi']) expect(TEST_VT.test(ad), ad).toBe(true);
    for (const ad of ['yatonet360', 'postgres', 'template1', 'yatonet360_canli', 'yatonet360_test; DROP']) expect(TEST_VT.test(ad), ad).toBe(false);
  });
  it('HZ test şablonu: şablon adı test veri tabanı sayılmaz; şablon temizliği yalnız şablon adlarını seçer', async () => {
    const { TEST_VT, TEST_SABLON } = await import('./vt_temizlik.js');
    const s = 'yatonet360_sablon_0123456789abcdef_20261222_y';
    expect(TEST_VT.test(s)).toBe(false); expect(TEST_SABLON.test(s)).toBe(true); expect(TEST_SABLON.test(s + 'k')).toBe(true);
    for (const ad of ['yatonet360', 'yatonet360_egitim', 'yatonet360_ozdenetim', 'yatonet360_test5', 'yatonet360_sablon_x; DROP']) expect(TEST_SABLON.test(ad), ad).toBe(false);
  });
});
