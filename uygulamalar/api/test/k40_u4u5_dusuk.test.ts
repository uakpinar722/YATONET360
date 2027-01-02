// K40: U4 ve U5'ten kalan düşük maddeler.
// U5-Y05 arama arşivi kapsar; U4-Y10 kart metni düğme adıyla; U4-Y11 gerekçe boşken Koşullu Başlanabilir kapalı; U4-Y13 eksi miktarın nedeni alan yanında;
// U5-Y10 çözüm ortağı dili; U4-Y08 bildirimdeki onay kartı onaya götürür; U4-Y06 ticari kayıttan sonra özet yenilenir; U4-Y07 fatura işi ana kartta;
// U5-Y06 geçmiş keşif tarihi seçilemez; U5-Y07 kısaltma noktası; U5-Y08 kapanmış dosyada tahmini teslim yok; U2-011 telefonda üst bölümler sıkışır.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cumleler } from '../../web/src/metinSatir.js';
import { ortamKur, type Ortam } from './yardimci.js';

const W = (d: string) => readFileSync(join(__dirname, '..', '..', 'web', 'src', d), 'utf8');
const A = (d: string) => readFileSync(join(__dirname, '..', 'src', d), 'utf8');
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k40_dusuk', { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', oy: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', ty: 'Teknik Müdür' }); }, 240_000);
afterAll(async () => { await o?.kapat(); });

describe('U5-Y05 kapanmış dosya araması', () => {
  it('arşivdeki dosya aramada "arsivde" işaretiyle çıkar; aramasız listede çıkmaz; arşiv listesinde görünür', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    expect(((await o.ist('GET', `/api/dosya?kapsam=benim&ara=${encodeURIComponent(d.dosyaNo)}`, ds)).json() as { kimlik: string }[]).some((x) => x.kimlik === d.kimlik)).toBe(true);
    await o.sup.query(`UPDATE dosya SET arsiv_zamani = now() WHERE kimlik = $1`, [d.kimlik]);
    const ara = (await o.ist('GET', `/api/dosya?kapsam=benim&ara=${encodeURIComponent(d.dosyaNo)}`, ds)).json() as { kimlik: string; arsivde: boolean }[];
    expect(ara.find((x) => x.kimlik === d.kimlik)?.arsivde).toBe(true);
    expect(((await o.ist('GET', '/api/dosya?kapsam=benim', ds)).json() as { kimlik: string }[]).some((x) => x.kimlik === d.kimlik)).toBe(false);
    expect(((await o.ist('GET', '/api/dosya?arsiv=1', ds)).json() as { kimlik: string }[]).some((x) => x.kimlik === d.kimlik)).toBe(true);
  });
  it('ekranda "Kapalı · Tamamlandı" ve arşiv satırında Aç', () => {
    expect(W('Dosya.tsx')).toContain("d.statu === 'Kapalı' ? 'Kapalı · Tamamlandı'");
    expect(W('ArsivFirma.tsx')).toContain("new CustomEvent('dosya-git', { detail: x.dosya_no })");
  });
});

describe('U4 ve U5 düşük maddeler (ekran)', () => {
  it('U4-Y10 kart metni düğme adıyla', () => {
    for (const s of [A('is_motoru.ts'), W('Bugun.tsx')]) { expect(s).not.toContain('İşe Git ile'); expect(s).toContain('Faturaya Git ile Ödeme ve Fatura bölümünü açınız.'); expect(s).toContain('Ödemeye Git ile ödemeyi açınız.'); }
  });
  it('U4-Y11, U4-Y13, U5-Y10, U4-Y08, U4-Y06, U4-Y07, U5-Y06, U5-Y08', () => {
    const t = W('Ticari.tsx');
    expect(t).toContain("disabled={!g.trim()} title={g.trim() ? undefined : 'Koşullu Başlanabilir için sapma gerekçesini yazınız.'}");
    expect(W('KesifPaketi.tsx')).toContain("const MIKTAR_NOTU = 'Miktar sıfırdan büyük olmalıdır; lütfen düzeltiniz.';");
    expect(W('IsGonderim.tsx')).toContain("'İşleminiz LGM’ye iletildi; teşekkür ederiz.'");
    expect(W('Bugun.tsx')).toContain('onClick={() => disAc({ onay: b.onay_ref! })}>İncele ve Onayla</button>');
    expect(A('is_motoru.ts')).toContain("n.olay_anahtari LIKE 'onay-bag:%'");
    expect(t).toContain("window.dispatchEvent(new CustomEvent('dosya-ticari-degisti', { detail: id }))");
    expect(W('Dosya.tsx')).toContain("window.addEventListener('dosya-ticari-degisti', f)");
    expect(t).toContain("const sira = (x: DisIs) => (x.acil ? 0 : /fatura/i.test(x.beklenen) ? 1 : x.anahtar.startsWith('ie-') ? 2");
    expect(t).toContain('<input id="f-kz" required type="datetime-local" min={');
    expect(t).toContain("d.tahminiTeslim && !/Kapand|Teslim Edildi/i.test(d.durum)");
    expect(W('stil_kabuk.css')).toContain('details.duyuru:not([open]) > summary > .not { display: none; }');
  });
  it('U5-Y07 kısaltma noktası cümle sonu sayılmaz', () => {
    expect(cumleler('Kart açıldı. Yasal fatura düzenleme süresi (VUK md. 231/5): son gün 09.01.2027. Fatura PDF kanıttır.').length).toBe(3);
  });
});
