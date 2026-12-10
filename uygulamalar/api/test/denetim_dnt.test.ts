import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sayiOku } from '../../web/src/bicim.js';
import { isEmriBelgesiMi } from '../src/belge.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT (CEO 09.12.2026, kod denetimi): denetimde bulunan açıkların ve eksiklerin kalıcı sınamaları.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', oy: 'Operasyon Yöneticisi', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dnt', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('DNT-13 sayı girişi', () => {
  it('Türkçe biçim, binlik ayıracı ve ondalık nokta doğru okunur', () => {
    expect(sayiOku('1.234,56')).toBe(1234.56); expect(sayiOku('4.000')).toBe(4000); expect(sayiOku('12.5')).toBe(12.5);
    expect(sayiOku('0.125')).toBe(0.125); expect(sayiOku('35.123', false)).toBe(35.123); expect(sayiOku(' 1 500,5 ')).toBe(1500.5);
    expect(sayiOku('')).toBeNaN(); expect(sayiOku(7)).toBe(7); expect(sayiOku('-2.500')).toBe(-2500);
  });
});

describe('DNT-12 sağlık ve güvenlik üst bilgileri', () => {
  it('hazırlık yoklaması veritabanına ulaşır; yanıtlar güvenlik üst bilgisi taşır', async () => {
    const r = await o.s.inject({ method: 'GET', url: '/saglik/hazir' });
    expect(r.statusCode).toBe(200); expect(r.json().durum).toBe('hazır');
    expect(r.headers['x-content-type-options']).toBe('nosniff'); expect(r.headers['x-frame-options']).toBe('SAMEORIGIN'); expect(r.headers['referrer-policy']).toBe('same-origin');
  });
});

describe('DNT-9 oturumsuz SMS kodu sınırı', () => {
  it('aynı adresten saatte 10 kod; kayıtlı olmayan numara kayıtlı numarayla aynı yanıtı alır', async () => {
    await o.sup.query(`DELETE FROM denetim_izi WHERE eylem = 'SMS Kodu İsteği'`).catch(() => undefined);
    const tel = (n: number) => `+9055512${String(n).padStart(5, '0')}`;
    const yanit = await o.ist('POST', '/api/kimlik/telefon', undefined, { telefon: tel(99999) });
    expect(yanit.json()).toMatchObject({ asama: 'kod', smsAcik: true, kanal: 'SMS' });
    for (let n = 0; n < 9; n++) expect((await o.ist('POST', '/api/kayit/kod', undefined, { telefon: tel(n) })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/kayit/kod', undefined, { telefon: tel(50) })).statusCode).toBe(429);
  });
});

describe('DNT-10 bağlantı güvenliği', () => {
  it('toplantı ve mağaza bağlantısı yalnız https olabilir', async () => {
    const k = (await o.sup.query(`SELECT conname FROM pg_constraint WHERE conname IN ('toplanti_gorusme_baglantisi_https', 'mobil_surum_magaza_https') ORDER BY 1`)).rows.map((r) => r.conname);
    expect(k).toEqual(['mobil_surum_magaza_https', 'toplanti_gorusme_baglantisi_https']);
    await expect(o.sup.query(`UPDATE mobil_surum SET magaza_baglantisi = 'javascript:alert(1)'`)).rejects.toThrow(/mobil_surum_magaza_https/);
  });
});

describe('DNT-11 kanıt belgesi', () => {
  it('başka dosyanın belgesi iş emri kanıtı sayılmaz', async () => {
    const a = await o.dosyaAc(); const b = await o.dosyaAc(); await o.ekipKur(a.kimlik); await o.ekipKur(b.kimlik);
    const ba = await o.belge(a.kimlik, 'ds'); const bb = await o.belge(b.kimlik, 'ds');
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu) VALUES ('DNT-11', 'Denetim Tersanesi', 'Çözüm Ortağı') RETURNING kimlik`)).rows[0].kimlik;
    const ie = (await o.sup.query(`INSERT INTO is_emri (dosya_ref, kurulus_ref, is_emri_no, is_emri_turu, uygulama_yeri, kapsam, hazirlayan_ref) VALUES ($1,$2,$3,'ON','Tersane','Onarım',$4) RETURNING kimlik`, [a.kimlik, f, `${a.dosyaNo}-ON99`, o.K.ds])).rows[0].kimlik;
    expect(await isEmriBelgesiMi(o.db, ba, ie)).toBe(true);
    expect(await isEmriBelgesiMi(o.db, bb, ie)).toBe(false);
    expect(await isEmriBelgesiMi(o.db, 'bozuk', ie)).toBe(false);
  });
});

describe('DNT-8 ilişki indeksleri', () => {
  it('ana kayıtlara bağlanan her yabancı anahtar indekslidir (yeni tablo eklenince de)', async () => {
    const eksik = (await o.sup.query(`SELECT c.conrelid::regclass::text || '.' || a.attname k FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 1 AND c.confrelid::regclass::text IN ('dosya', 'is_emri', 'fiyat_teklifi', 'kurulus', 'musteri_faturasi', 'talep', 'yat')
        AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])`)).rows.map((r) => r.k);
    expect(eksik, 'Yeni göçte bu sütunlara indeks ekleyiniz').toEqual([]);
  });
});
