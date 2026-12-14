import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { istanbulBugun } from '../src/yat.js';
import { ana, ortamKur, PAROLA, type Ortam } from './yardimci.js';

// DNT-94: pg DATE sütununu sürecin yerel gece yarısına çevirir; süreç Europe/Istanbul'da çalışırken
// toISOString() bir önceki günü verir (erişim son gününde giriş reddi, ekstrede tarihler bir gün geri).
// Kod UTC süreç varsayar (İstanbul için +3 saat açıkça eklenir); süreç saat dilimi UTC'ye sabitlenir.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_saat', { ds: 'Dosya Sorumlusu', mpm: 'Müşteri ve Paydaş İlişkileri Müdürü', btm: 'Bilgi İşlem Müdürü' }); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('süreç saat dilimi (DNT-94)', () => {
  it('süreç UTC, veritabanı oturumu İstanbul çalışır', async () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(0);
    expect((await o.db.query(`SHOW TimeZone`)).rows[0].TimeZone).toBe('Europe/Istanbul');
    expect((await o.db.query(`SELECT current_date::text d`)).rows[0].d).toBe(istanbulBugun());
    // JS Date parametresi DATE'e kaymadan yazılır; zaman damgasının günü İstanbul'a göre alınır.
    expect((await o.db.query(`SELECT $1::date::text d`, [new Date(Date.UTC(2025, 4, 31, 21))])).rows[0].d).toBe('2025-05-31');
    expect((await o.db.query(`SELECT ($1::timestamptz AT TIME ZONE 'Europe/Istanbul')::date::text d`, [new Date(Date.UTC(2025, 4, 31, 21))])).rows[0].d).toBe('2025-06-01');
  });

  it('erişim bitiş günü içinde giriş yapılır', async () => {
    await o.sup.query(`UPDATE kullanici_hesabi SET erisim_bitis = (now() AT TIME ZONE 'Europe/Istanbul')::date WHERE kimlik = $1`, [o.K.ds]);
    const ep = (await o.sup.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.ds])).rows[0].e_posta;
    const r = await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: PAROLA } });
    expect(r.statusCode, r.body).toBe(200);
  });
});

// İstanbul 15.06.2026 01.30 = UTC 14.06.2026 22.30: 'bugün' UTC ile alınırsa bir gün geri kalır.
describe('bugün İstanbul günüyle (DNT-94)', () => {
  afterEach(() => { vi.useRealTimers(); });
  const gece = () => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-06-14T22:30:00Z')); };
  it('bugün gerçekleşen görüşme gece yarısından sonra da kaydedilir', async () => {
    const c = await o.gir('mpm'); gece();
    const r = await o.ist('POST', '/api/satis-gorusmesi', c, { tarih: '2026-06-15', kurum: 'A Sigorta', kurumTuru: 'Sigorta Şirketi', tur: 'Telefon', sonuc: 'Tanışma' });
    expect(r.statusCode, r.body).toBe(200);
  });
  it('dünün plan tarihi gece yarısından sonra reddedilir', async () => {
    const c = await o.gir('btm'); gece();
    const r = await o.ist('POST', '/api/sureklilik-testi', c, { ad: 'Yedekten dönüş', senaryo: 'Sunucu kaybı', planTarihi: '2026-06-14' });
    expect(r.statusCode).toBe(400);
    expect(r.json().hata).toContain('plan tarihi');
  });
});

// DNT-95: saklama başlangıcı kapanış anının UTC gününden alınıyordu; 1 Ocak 00.00–03.00 (İstanbul) arası kapanan
// dosyanın mali belgesi önceki yıla sayılıp bir yıl erken imha listesine giriyordu.
describe('saklama başlangıcı İstanbul günüyle (DNT-95)', () => {
  it('yılbaşı gecesi kapanan dosyanın proforması kapanış yılının sonundan 10 yıl saklanır', async () => {
    const { kvkkIsle } = await import('../src/kvkk.js');
    const d = await o.dosyaAc({}, {});
    await o.sup.query(`UPDATE dosya SET kapanis_zamani = '2020-12-31T22:30:00Z', statu = 'Kapalı', kapanma_nedeni = 'Tamamlandı' WHERE kimlik = $1`, [d.kimlik]);
    const b = async (tur: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,$2,'Gizli','Dosya',$3,'Sistem',current_date,$4) RETURNING kimlik`, [`${tur}-${d.kimlik}`, tur, d.kimlik, o.K.ds])).rows[0].kimlik as string;
    const pr = await b('Proforma'); const ra = await b('Teknik Rapor'); await kvkkIsle(o.db);
    const s = async (id: string) => (await o.sup.query(`SELECT saklama_bitis::text s FROM belge WHERE kimlik = $1`, [id])).rows[0].s as string;
    expect(await s(pr)).toContain('2031-12-31');
    expect(await s(ra)).toContain('2026-01-01');
  });
});

// DNT-96: zamanlayıcı ve hesaplar anı ($n::date) gönderiyordu; PG metnin tarih kısmını (UTC günü) aldığından gece bir gün geri kalıyordu.
describe('an parametresi İstanbul günüyle (DNT-96)', () => {
  it('gece 01.30 kur sorgusu o günün kurunu verir', async () => {
    const { kurGetir } = await import('../src/doviz.js');
    await o.sup.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak) VALUES ('2026-06-14','USD',38.1,'Elle'), ('2026-06-15','USD',38.2,'Elle') ON CONFLICT DO NOTHING`);
    expect((await kurGetir(o.db, 'USD', new Date('2026-06-14T22:30:00Z')))?.tarih).toBe('2026-06-15');
  });
});

// DNT-97: numara serilerinin yılı UTC'den alınıyordu; 1 Ocak 00.00–03.00 (İstanbul) arası verilen numara önceki yıla düşüyordu.
describe('numara yılı İstanbul takvimiyle (DNT-97)', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('yılbaşı gecesi verilen tedarikçi ve gelen talep numarası yeni yılın serisindendir', async () => {
    const yilbasi = new Date('2026-12-31T22:30:00Z');
    const { kanaldanGelenTalep } = await import('../src/gelen_talep.js');
    expect((await kanaldanGelenTalep(o.db, { kanal: 'Telefon', telefon: '+905550000001', adSoyad: 'Deneme', mesaj: 'Bilgi' }, yilbasi)).talepNo).toMatch(/^GT-2027-/);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(yilbasi);
    const { disNumara } = await import('../src/sure.js');
    expect(await disNumara(o.db, 'SP')).toMatch(/^SP-2027-/);
  });
});
