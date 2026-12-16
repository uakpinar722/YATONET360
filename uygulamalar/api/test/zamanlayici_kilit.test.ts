import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isZamanlayici, turKirasiSn } from '../src/zamanlayici.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-110: zamanlanmış iş turu veritabanında sahiplenilir; iki program süreci aynı işi aynı anda çalıştırmaz.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dnt110', {}); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('Zamanlanmış iş süreçler arası kilidi (DNT-110)', () => {
  it('ikinci süreç çalışan turu çakışma sayar; tur bitince ya da kira dolunca yeniden alınır; hata kilidi açık bırakmaz', async () => {
    const a = isZamanlayici(o.db, () => {}); const b = isZamanlayici(o.db, () => {});
    let bitir: () => void = () => {}; let basladi = false; let ikinciCalisti = false;
    const uzun = a.tur('Kilit İşi', 'deneme', 60_000, () => [new Promise<void>((r) => { bitir = r; basladi = true; })]);
    while (!basladi) await new Promise((r) => setTimeout(r, 10));
    expect(await b.tur('Kilit İşi', 'deneme', 60_000, () => { ikinciCalisti = true; return [Promise.resolve()]; })).toBe('Çakışma');
    expect(ikinciCalisti).toBe(false);
    bitir(); expect(await uzun).toBe('Tamamlandı');
    expect(await b.tur('Kilit İşi', 'deneme', 60_000, () => { ikinciCalisti = true; return [Promise.resolve()]; })).toBe('Tamamlandı');
    expect(ikinciCalisti).toBe(true);
    expect((await o.sup.query(`SELECT cakisma_sayisi FROM zamanlanmis_is_durumu WHERE ad = 'Kilit İşi'`)).rows[0].cakisma_sayisi).toBe(1);
    // Çöken süreç: başlamış, bitmemiş tur kira süresinden sonra başka süreçten alınır.
    await o.sup.query(`UPDATE zamanlanmis_is_durumu SET son_baslangic = now() - make_interval(secs => $1 + 60), son_bitis = now() - make_interval(secs => $1 + 120) WHERE ad = 'Kilit İşi'`, [turKirasiSn(60_000)]);
    expect(await a.tur('Kilit İşi', 'deneme', 60_000, () => [Promise.resolve()])).toBe('Tamamlandı');
    await o.sup.query(`UPDATE zamanlanmis_is_durumu SET son_baslangic = now(), son_bitis = now() - interval '1 minute' WHERE ad = 'Kilit İşi'`);
    expect(await a.tur('Kilit İşi', 'deneme', 60_000, () => [Promise.resolve()])).toBe('Çakışma');
  });
});
