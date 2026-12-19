import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ekRolDenetle } from '../src/firma.js';
import { tesisBilgisiHatasi } from '../src/firma_tesis.js';
import { ortamKur, type Ortam } from './yardimci.js';

// KYR-1 (CEO 15.12.2026): bir firma birden çok kayıt rolü taşır; rol denetimleri ana + ek rollere bakar.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_kyr1', { sc: 'Paydaş Yönetimi Uzmanı', tu: 'Teknik Uzman', ds: 'Dosya Sorumlusu' }); }, 180_000);
afterAll(async () => { await o.kapat(); });

describe('Çoklu kayıt rolü (KYR-1)', () => {
  it('ek rol doğrulaması: geçerli, ana rolden farklı, sıralı', () => {
    expect(ekRolDenetle('Çözüm Ortağı', undefined)).toEqual([]);
    expect(ekRolDenetle('Çözüm Ortağı', ['Tesis', 'Tedarikçi'])).toEqual(['Tedarikçi', 'Tesis']);
    expect(ekRolDenetle('Çözüm Ortağı', ['Çözüm Ortağı'])).toBeNull();
    expect(ekRolDenetle('Tesis', ['Broker'])).toBeNull();
    expect(ekRolDenetle('Tesis', 'Tedarikçi')).toBeNull();
  });

  it('kayıtta ek rol verilir, sonradan güncellenir; liste ve rol denetimleri ek rolü görür; yalnız sicil yetkilisi', async () => {
    const sc = await o.gir('sc');
    const r = await o.ist('POST', '/api/firma', sc, { unvan: 'Çoklu Rol Deneme Ltd', rol: 'Çözüm Ortağı', ekRoller: ['Tedarikçi'] }); expect(r.statusCode, r.body).toBe(200);
    const id = r.json().kimlik as string;
    expect((await o.sup.query(`SELECT kayit_rolleri FROM kurulus WHERE kimlik = $1`, [id])).rows[0].kayit_rolleri).toEqual(['Çözüm Ortağı', 'Tedarikçi']);
    expect((await o.ist('POST', '/api/firma', sc, { unvan: 'Hatalı Rol Ltd', rol: 'Tesis', ekRoller: ['Tesis'] })).statusCode).toBe(400);
    const sicil = (await o.ist('GET', '/api/firma/sicil', sc)).json() as { kimlik: string; kayit_rolleri: string[] }[];
    expect(sicil.find((x) => x.kimlik === id)?.kayit_rolleri).toEqual(['Çözüm Ortağı', 'Tedarikçi']);
    expect((await o.ist('POST', `/api/firma/${id}/kayit-rolleri`, await o.gir('tu'), { ekRoller: ['Tesis'] })).statusCode).toBe(403);
    const g = await o.ist('POST', `/api/firma/${id}/kayit-rolleri`, sc, { ekRoller: ['Tesis'] }); expect(g.statusCode, g.body).toBe(200);
    expect(g.json().kayitRolleri).toEqual(['Çözüm Ortağı', 'Tesis']);
    expect((await o.sup.query(`SELECT count(*)::int n FROM firma_tesisi WHERE kurulus_ref = $1`, [id])).rows[0].n).toBeGreaterThan(0);
    expect((await o.sup.query(`SELECT 1 FROM kurulus WHERE kimlik = $1 AND 'Tesis' = ANY (kayit_rolleri) AND NOT ('Tedarikçi' = ANY (kayit_rolleri))`, [id])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Firma Kayıt Rolleri Güncellendi' AND nesne_kimligi = $1`, [id])).rowCount).toBe(1);
    await expect(o.sup.query(`UPDATE kurulus SET ek_kayit_rolleri = '{Çözüm Ortağı}' WHERE kimlik = $1`, [id])).rejects.toThrow();
  });

  it('DNT-109: Tesis ek rolündeki firmada da malik/işletmeci ve azami boy zorunludur', async () => {
    const sc = await o.gir('sc');
    const id = (await o.ist('POST', '/api/firma', sc, { unvan: 'Ek Tesis Rollü Ltd', rol: 'Çözüm Ortağı', ekRoller: ['Tesis'] })).json().kimlik as string;
    const il = (await o.sup.query(`SELECT il, ilce FROM bolge_eslesme LIMIT 1`)).rows[0] ?? { il: 'Muğla', ilce: 'Bodrum' };
    const g = { yerlesim: 'Merkez', konumTuru: (await o.sup.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_KONUM_TURU' ORDER BY sira LIMIT 1`)).rows[0].deger, mahalle: 'Merkez', adres: 'Liman Cad. 1', il: il.il, ilce: il.ilce };
    expect(await tesisBilgisiHatasi(o.sup as never, id, g)).toMatch(/malik\/işletmeci/);
    expect(await tesisBilgisiHatasi(o.sup as never, id, { ...g, malikIsletmeci: 'Ek Tesis Rollü Ltd', azamiBoy: 40 })).toBeNull();
  });

  it('DNT-Ö2: ek rol, o role bağlı açık iş varken kaldırılamaz', async () => {
    const sc = await o.gir('sc');
    const id = (await o.ist('POST', '/api/firma', sc, { unvan: 'Açık İşli Tedarikçi Ltd', rol: 'Çözüm Ortağı', ekRoller: ['Tedarikçi'] })).json().kimlik as string;
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO tedarikci_teklif_talebi (talep_no, dosya_ref, kurulus_ref, son_zaman, olusturan_ref) VALUES ('DNT-O2-1', $1, $2, now() + interval '2 days', $3)`, [d.kimlik, id, o.K.ds]);
    const r = await o.ist('POST', `/api/firma/${id}/kayit-rolleri`, sc, { ekRoller: [] }); expect(r.statusCode, r.body).toBe(409);
    expect(r.json().hata).toMatch(/Tedarikçi rolü kaldırılamaz/);
    await o.sup.query(`UPDATE tedarikci_teklif_talebi SET durum = 'Süresi Doldu' WHERE kurulus_ref = $1`, [id]);
    expect((await o.ist('POST', `/api/firma/${id}/kayit-rolleri`, sc, { ekRoller: [] })).statusCode).toBe(200);
  });
});
