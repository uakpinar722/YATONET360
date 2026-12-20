// EKS-9 (CEO 19.12.2026): Strateji ve Paydaş İlişkileri Direktörü Firma Sicilini görür; Paydaş Yönetimi Uzmanı acil güvenlikte geçici askıyı derhâl uygular, Direktör teyit eder.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { pyu: 'Paydaş Yönetimi Uzmanı', ikz: 'Paydaş Yönetimi Uzmanı', spi: 'Strateji ve Paydaş İlişkileri Direktörü', gmy: 'Genel Müdür Yardımcısı', ds: 'Dosya Sorumlusu' };
let o: Ortam; let say = 0;
const firma = async (asama = 'Onaylı', ag = 'Aktif') => (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, ag_statusu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3,$4,$5) RETURNING kimlik`, [`S-EKS9-${++say}`, `EKS9 Firma ${say}`, asama, ag, o.K.ds])).rows[0].kimlik as string;
const ag = async (f: string) => (await o.sup.query(`SELECT ag_statusu FROM kurulus WHERE kimlik = $1`, [f])).rows[0].ag_statusu as string;
const rolId = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const askiya = async (f: string, k = 'pyu', gerekce: string | null = 'Sahada yangın riski') => o.ist('POST', `/api/firma/${f}/acil-gecici-aski`, await o.gir(k), gerekce === null ? {} : { gerekce });
const TUR = 'Acil Geçici Askı Teyidi';

beforeAll(async () => { o = await ortamKur('yatonet360_test_eks9', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('EKS-9 A: Direktör Firma Sicilini görür', () => {
  it('Strateji ve Paydaş İlişkileri Direktörü listeyi ve firma ayrıntısını okur; ilgisiz rol okuyamaz', async () => {
    const f = await firma(); const spi = await o.gir('spi');
    const l = await o.ist('GET', '/api/firma/sicil', spi); expect(l.statusCode, l.body).toBe(200);
    expect(l.json().some((x: { kimlik: string }) => x.kimlik === f)).toBe(true);
    for (const u of ['ozet', 'birim-gorusleri', 'karne', 'branslar', 'karar-onerisi']) expect((await o.ist('GET', `/api/firma/${f}/${u}`, spi)).statusCode, u).toBe(200);
    expect((await o.ist('GET', '/api/firma/sicil', await o.gir('ds'))).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/firma', spi, { unvan: 'Direktör Kaydı', rol: 'Çözüm Ortağı' })).statusCode).toBe(403); // kayıt uçları firma.kayit ile kalır
  });
});

describe('EKS-9 B: Acil Güvenlik: Geçici Askıya Al', () => {
  it('Uzman geçici askıyı statü ucundan veremez (boşluk); gerekçe zorunlu; uygun olmayan statüde 409; Direktör acil ucu kullanamaz', async () => {
    const f = await firma();
    expect((await o.ist('POST', `/api/firma/${f}/statu`, await o.gir('pyu'), { ag: 'Geçici Askıda', gerekce: 'G' })).statusCode).toBe(403);
    expect((await askiya(f, 'pyu', null)).statusCode).toBe(400);
    expect((await askiya(f, 'pyu', '  ')).statusCode).toBe(400);
    expect((await askiya(await firma('Onaylı', 'Pasif'))).statusCode).toBe(409);
    expect((await askiya(await firma('İncelemede', 'Aktif'))).statusCode).toBe(409);
    expect((await askiya(await firma('Onaylı', 'Askıda'))).statusCode).toBe(409);
    expect((await askiya(f, 'spi')).statusCode).toBe(403);
    expect(await ag(f)).toBe('Aktif');
  });
  it('derhâl Geçici Askıda; Direktöre Kritik teyit kartı (1 iş günü); ikinci deneme 409; Reddet önceki statüye döndürür', async () => {
    const f = await firma('Koşullu Onaylı', 'Kısıtlı');
    const fk = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('Dış Kullanıcı','İş Birliği Firması','Firma Yetkilisi EKS9','fy-eks9@deneme.yatonet.local','fy-eks9@deneme.yatonet.local','x','Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2)`, [f, fk]);
    const firmaya = async (b: string) => (await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE $2`, [fk, `%${b}`])).rowCount;
    const r = await askiya(f);
    expect(await firmaya('Geçici Askı')).toBe(1); // BLD-106 expect(r.statusCode, r.body).toBe(200); expect(r.json().durum).toBe('Geçici Askıda');
    expect(await ag(f)).toBe('Geçici Askıda');
    const k = await o.kart(TUR, f);
    expect(k).toMatchObject({ kategori: 'onay', oncelik: 'Kritik', durum: 'Bekliyor', hazirlayan_ref: o.K.pyu });
    expect(k.zincir).toEqual([await rolId('Strateji ve Paydaş İlişkileri Direktörü')]);
    expect(+new Date(k.son_zaman)).toBeGreaterThan(Date.now());
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K.spi, k.kimlik])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT eski_deger->>'ag' ag FROM denetim_izi WHERE eylem = 'Acil Güvenlik: Geçici Askı' AND nesne_kimligi = $1`, [f])).rows[0].ag).toBe('Kısıtlı');
    expect((await askiya(f)).statusCode).toBe(409);
    expect((await o.karar(k.kimlik, 'pyu', 'Onayla')).statusCode).toBe(403); // görev ayrılığı
    expect((await o.karar(k.kimlik, 'spi', 'Reddet', 'Risk giderilmiş')).statusCode).toBe(200);
    expect(await ag(f)).toBe('Kısıtlı');
    expect(await firmaya('Statü Kararı')).toBe(1); // BLD-105
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Acil Geçici Askı Teyit Edilmedi' AND nesne_kimligi = $1`, [f])).rowCount).toBe(1);
  });
  it('Onayla: askı sürer', async () => {
    const f = await firma();
    expect((await askiya(f)).statusCode).toBe(200);
    const k = await o.kart(TUR, f);
    expect((await o.karar(k.kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect(await ag(f)).toBe('Geçici Askıda');
  });
  it('görev ayrılığı: Direktör makamı yalnız uygulayan kişideyse (ikiz görev) teyit Genel Müdür Yardımcısına gider', async () => {
    const spiRol = await rolId('Strateji ve Paydaş İlişkileri Direktörü');
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [o.K.ikz, spiRol]);
    const digerleri = (await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE rol_ref = $1 AND kullanici_ref <> $2 AND atama_durumu = 'Aktif' RETURNING kimlik`, [spiRol, o.K.ikz])).rows.map((x) => x.kimlik as string);
    try {
      const f = await firma();
      expect((await askiya(f, 'ikz')).statusCode).toBe(200);
      const k = await o.kart(TUR, f);
      expect(k.zincir).toEqual([await rolId('Genel Müdür Yardımcısı')]);
      expect(k.ayrik_kullanicilar).toContain(o.K.ikz);
      expect((await o.karar(k.kimlik, 'ikz', 'Onayla')).statusCode).toBe(403);
      expect((await o.karar(k.kimlik, 'gmy', 'Reddet', 'Gerek yok')).statusCode).toBe(200);
      expect(await ag(f)).toBe('Aktif');
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kimlik = ANY($1::uuid[])`, [digerleri]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ikz, spiRol]);
    }
  });
});
