// TSL-1 A (CEO 02.01.2027, karar 118): teslim belgesi üç denemede üretilemezse yat sahibi yine onay verebilir; Dosya Sorumlusuna "Belge Üretim Hatası" kartı düşer.
// Bugünkü davranış doğrudur; bu test onu güvenceye alır (Y-01, K38). Belge üretimi, nesnesi olmayan (bozuk) bir teslim kaydıyla bilerek başarısız kılınır.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ozet, rastgeleBelirtec } from '../src/kripto.js';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k39_tsl1', { ds: 'Dosya Sorumlusu' }); });
afterAll(async () => { await o?.kapat(); });

describe('TSL-1 teslim belgesi üretilemezse onay kilitlenmez', () => {
  it('üç başarısız denemede Dosya Sorumlusuna kart düşer; onay ekranında belge "hazırlanıyor" sayılmaz, yat sahibi kodla onay verir', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    // Bozuk nesneli teslim tutanağı kuyrukta: her deneme hata verir.
    await o.sup.query(`INSERT INTO belge_uretim (tur, nesne, dosya_ref) VALUES ('Teslim Tutanağı', '00000000-0000-0000-0000-000000000000', $1)`, [d.kimlik]);
    const { belgeKuyruguIsle } = await import('../src/belge_uret.js');
    for (let n = 0; n < 3; n++) await belgeKuyruguIsle({ db: o.db, webAdresi: 'http://x' } as never, 5, { dosya: d.kimlik, turler: ['Teslim Tutanağı'] });
    expect((await o.sup.query(`SELECT durum, deneme FROM belge_uretim WHERE dosya_ref = $1 AND tur = 'Teslim Tutanağı'`, [d.kimlik])).rows[0]).toMatchObject({ durum: 'Başarısız', deneme: 3 });
    const kart = (await o.sup.query(`SELECT sahip_kullanici_ref, durum FROM is_karti WHERE tur = 'Belge Üretim Hatası' AND baslik LIKE $1`, [`${d.dosyaNo}%`])).rows[0];
    expect(kart).toMatchObject({ sahip_kullanici_ref: o.K.ds, durum: 'Bekliyor' });
    // Teslim onayı (metinde Teslim Tutanağı geçer). ONY-05 biçiminde kurulur: ONY-27'nin teslim kaydını yeniden kuyruğa alma yolu bu testin konusu değildir.
    const bel = rastgeleBelirtec();
    await o.sup.query(`INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, dil, kutular, belge_adi, alici_ad, telefon, belirtec_ozeti, durum, son_gecerlilik) VALUES ($1,'ONY-05','Teslim','Teslim Tutanağı ekte sunulmuştur.','Onaylıyorum','tr','[]','Teslim Tutanağı','Deneme Yat Sahibi','+905550001111',$2,'Bekliyor',now() + interval '2 days')`, [d.kimlik, ozet(bel)]);
    const g = (await o.ist('GET', `/api/onay/${bel}`)).json();
    expect(g.belgeler).toEqual([{ ad: 'Teslim Tutanağı', hazir: false, hazirlaniyor: false }]);
    // Ekran düğmeyi yalnız belge gerçekten üretimdeyken bekletir (hazırlanıyor); üretilemeyen belge onayı kilitlemez.
    const w = readFileSync(join(__dirname, '..', '..', 'web', 'src', 'Portal.tsx'), 'utf8');
    expect(w).toContain('disabled={!tumKutu || kod.length !== 6 || hazirlanan.length > 0}');
    expect((await o.ist('POST', `/api/onay/${bel}/kod`, undefined, { kanal: 'SMS' })).statusCode).toBe(200);
    const kod = o.sms.gidenler.at(-1)!.metin.match(/\d{6}/)![0];
    const k = await o.ist('POST', `/api/onay/${bel}/karar`, undefined, { karar: 'Onayla', kod, kutular: {} });
    expect(k.statusCode, k.body).toBe(200); expect(k.json().durum).toBe('Onaylandı');
  });
});
