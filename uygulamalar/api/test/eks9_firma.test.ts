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
    expect(r.statusCode, r.body).toBe(200); expect(r.json().durum).toBe('Geçici Askıda');
    expect(await firmaya('Geçici Askı')).toBe(1); // BLD-106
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
  // DNT-172: teyit edilmeyen acil askıdan sonra açık işlerin askı kararı kartları kapanır ve karar verilemez (Aktif iş "firma geçici askıda" gerekçesiyle durdurulamaz); yeni askıda kart yeniden açılır.
  it('DNT-172: askı kalkınca iş kararı kartı kapanır, karar verilemez; yeni askıda yeniden açılır', async () => {
    const f = await firma(); const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON72`, d.kimlik, f, o.K.ds])).rows[0].kimlik as string;
    expect((await askiya(f)).statusCode).toBe(200);
    const a = (await o.sup.query(`SELECT kimlik FROM aski_is_karari WHERE is_emri_ref = $1 AND karar IS NULL`, [e])).rows[0].kimlik as string;
    const acikKart = async () => (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Geçici Askı İş Kararı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [a])).rows[0].n as number;
    expect(await acikKart()).toBe(1);
    expect((await o.karar((await o.kart(TUR, f)).kimlik, 'spi', 'Reddet', 'Risk yok')).statusCode).toBe(200);
    expect(await ag(f)).toBe('Aktif');
    expect(await acikKart()).toBe(0);
    expect((await o.ist('GET', '/api/aski/acik-isler', await o.gir('spi'))).json().map((x: { kimlik: string }) => x.kimlik)).not.toContain(a);
    expect((await o.ist('POST', `/api/aski-karari/${a}`, await o.gir('ds'), { karar: 'Güvenli Durdurma', gerekce: 'Askı' })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [e])).rows[0].statu).toBe('Aktif');
    const r = await askiya(f, 'pyu', 'Yeniden risk'); expect(r.statusCode, r.body).toBe(200);
    expect(await acikKart()).toBe(1); // aynı karar kaydı, kart yeniden açık
    expect((await o.ist('POST', `/api/aski-karari/${a}`, await o.gir('ds'), { karar: 'Ek Gözetim' })).statusCode).toBe(200);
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

// EKS9-T5/T6 (CEO 21.12.2026): Direktör yalnız kararını bekleyen konuyu görür; görüşleri Uzman ister; branş yetkinliğini Uzman önerir, Direktör onaylar.
const BRANS = 'Branş Yetkinliği Onayı';
const brans = async (f: string) => (await o.sup.query(`SELECT yetkinlik_seviyesi, kisit_istisna FROM brans_yetkinligi WHERE kurulus_ref = $1 AND ana_brans = 'KOMPOZIT-01'`, [f])).rows;
const oner = async (f: string, k = 'pyu', ek: Record<string, unknown> = {}) => o.ist('POST', `/api/firma/${f}/brans-onerisi`, await o.gir(k), { brans: 'KOMPOZIT-01', deneyim: 12, belgeli: true, uretici: true, muhendislik: true, kisit: 'Teak döşeme hariç', ...ek });

describe('EKS9-T6: branş yetkinliği önerisi', () => {
  it('Uzman doğrudan kaydedemez; öneri ölçüt tavanını aşamaz; öneri Direktöre onay kartı açar; Direktör onaylayınca yetkinlik yazılır', async () => {
    const f = await firma();
    expect((await o.ist('POST', `/api/firma/${f}/brans`, await o.gir('pyu'), { brans: 'KOMPOZIT-01' })).statusCode).toBe(403);
    const t = await oner(f, 'pyu', { seviye: 'Y3' }); expect(t.statusCode).toBe(409); expect(t.json().hata).toContain('Y1');
    expect((await oner(f, 'pyu', { brans: 'Kompozit' })).statusCode).toBe(400);
    expect((await oner(f, 'spi')).statusCode).toBe(403);
    const r = await oner(f); expect(r.statusCode, r.body).toBe(200); expect(r.json().seviye).toBe('Y1');
    expect((await oner(f)).statusCode).toBe(409); // aynı branşta bekleyen öneri
    const k = await o.kart(BRANS, r.json().kimlik);
    expect(k).toMatchObject({ kategori: 'onay', durum: 'Bekliyor', hazirlayan_ref: o.K.pyu });
    expect(k.zincir).toEqual([await rolId('Strateji ve Paydaş İlişkileri Direktörü')]);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K.spi, k.kimlik])).rowCount).toBe(1);
    expect((await o.ist('GET', `/api/firma/${f}/brans-onerileri`, await o.gir('spi'))).json()).toHaveLength(1);
    expect(await brans(f)).toEqual([]);
    expect((await o.karar(k.kimlik, 'pyu', 'Onayla')).statusCode).toBe(403); // görev ayrılığı
    expect((await o.karar(k.kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect(await brans(f)).toEqual([{ yetkinlik_seviyesi: 'Y1', kisit_istisna: 'Teak döşeme hariç' }]);
    expect((await o.sup.query(`SELECT durum, karar_veren_ref FROM brans_yetkinlik_onerisi WHERE kimlik = $1`, [r.json().kimlik])).rows[0]).toEqual({ durum: 'Onaylandı', karar_veren_ref: o.K.spi });
    expect((await o.ist('GET', `/api/firma/${f}/brans-onerileri`, await o.gir('pyu'))).json()).toEqual([]);
  });
  it('Reddet: yetkinlik yazılmaz; onayda ölçüt tavanı yeniden denetlenir', async () => {
    const f = await firma(); const r = await oner(f); expect(r.statusCode, r.body).toBe(200);
    expect((await o.karar((await o.kart(BRANS, r.json().kimlik)).kimlik, 'spi', 'Reddet', 'Belge yetersiz')).statusCode).toBe(200);
    expect(await brans(f)).toEqual([]);
    expect((await o.sup.query(`SELECT durum FROM brans_yetkinlik_onerisi WHERE kimlik = $1`, [r.json().kimlik])).rows[0].durum).toBe('Reddedildi');
    const r2 = await oner(f); expect(r2.statusCode, r2.body).toBe(200); // reddedilen öneri yenisini engellemez
    await o.sup.query(`UPDATE brans_yetkinlik_onerisi SET yetkinlik_seviyesi = 'Y4' WHERE kimlik = $1`, [r2.json().kimlik]);
    const k2 = await o.kart(BRANS, r2.json().kimlik);
    const red = await o.karar(k2.kimlik, 'spi', 'Onayla'); expect(red.statusCode).toBe(409); expect(red.json().hata).toContain('Y1');
    expect(await brans(f)).toEqual([]);
    expect((await o.kart(BRANS, r2.json().kimlik)).durum).toBe('Bekliyor');
  });
  it('Direktör doğrudan kaydetmeye devam eder', async () => {
    const f = await firma();
    const r = await o.ist('POST', `/api/firma/${f}/brans`, await o.gir('spi'), { brans: 'KOMPOZIT-01', deneyim: 12 }); expect(r.statusCode, r.body).toBe(200);
    expect((await brans(f))[0].yetkinlik_seviyesi).toBe('Y1');
  });
  it('görev ayrılığı: Direktör makamı yalnız önerende ise (ikiz görev) onay Genel Müdür Yardımcısına gider', async () => {
    const spiRol = await rolId('Strateji ve Paydaş İlişkileri Direktörü');
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [o.K.ikz, spiRol]); // önceki testte açılıp kapatılmış olabilir
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ikz, spiRol]);
    const digerleri = (await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE rol_ref = $1 AND kullanici_ref <> $2 AND atama_durumu = 'Aktif' RETURNING kimlik`, [spiRol, o.K.ikz])).rows.map((x) => x.kimlik as string);
    try {
      const f = await firma(); const r = await oner(f, 'ikz'); expect(r.statusCode, r.body).toBe(200);
      const k = await o.kart(BRANS, r.json().kimlik);
      expect(k.zincir).toEqual([await rolId('Genel Müdür Yardımcısı')]);
      expect((await o.karar(k.kimlik, 'ikz', 'Onayla')).statusCode).toBe(403);
      expect((await o.karar(k.kimlik, 'gmy', 'Onayla')).statusCode).toBe(200);
      expect((await brans(f))[0].yetkinlik_seviyesi).toBe('Y1');
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kimlik = ANY($1::uuid[])`, [digerleri]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ikz, spiRol]);
    }
  });
});

describe('EKS9-T5: Direktörün firma ekranı', () => {
  it('bekleyen statü önerisi firma ayrıntısında özet, gerekçe ve hazırlayan rolüyle döner; kişi adı dönmez; karardan sonra düşer', async () => {
    const f = await firma(); const spi = await o.gir('spi'); const oz = async () => (await o.ist('GET', `/api/firma/${f}/ozet`, spi)).json();
    expect((await oz()).bekleyenOneri).toBeNull();
    expect((await o.ist('POST', `/api/firma/${f}/statu-onerisi`, await o.gir('pyu'), { risk: 'Yakın İzleme', gerekce: 'Karne düşük' })).statusCode).toBe(200);
    const v = await oz();
    expect(v.bekleyenOneri).toMatchObject({ oneri: { asama: null, ag: null, risk: 'Yakın İzleme' }, gerekce: 'Karne düşük', hazirlayanRol: 'Paydaş Yönetimi Uzmanı', kararMakami: 'Strateji ve Paydaş İlişkileri Direktörü', kendiOnerisi: false });
    expect(JSON.stringify(v.bekleyenOneri)).not.toContain('Deneme');
    expect((await o.ist('GET', `/api/firma/${f}/ozet`, await o.gir('pyu'))).json().bekleyenOneri.kendiOnerisi).toBe(true);
    expect((await o.ist('POST', `/api/firma/${f}/statu`, spi, { risk: 'Yakın İzleme', gerekce: 'Öneri yerinde' })).statusCode).toBe(200);
    expect((await oz()).bekleyenOneri).toBeNull();
  });
  it('görüşleri öneriyi hazırlayan Uzman ister; Direktör görüş isteyemez', async () => {
    const f = await firma('İncelemede', 'Aktif');
    expect((await o.ist('POST', `/api/firma/${f}/hukuk-gorusu`, await o.gir('spi'), { oneri: 'Reddedildi' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/firma/${f}/birim-gorusu`, await o.gir('spi'), { birim: 'İSG' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/firma/${f}/hukuk-gorusu`, await o.gir('pyu'), { oneri: 'Reddedildi' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/firma/${f}/birim-gorusu`, await o.gir('pyu'), { birim: 'İSG' })).statusCode).toBe(200);
  });
});

// EKS9-K1/K2/K3 (CEO 21.12.2026): statü önerisinin kararı kartta verilir (ikiz görevde Genel Müdür Yardımcısı); Uzman ve Direktör ikizi branş yetkinliğini doğrudan kaydedemez;
// ağa kabul kararı yalnız Firma Karar Önerisi kartından verilir.
const STATU = 'Firma Statü Önerisi';
const risk = async (f: string) => (await o.sup.query(`SELECT risk_derecesi FROM kurulus WHERE kimlik = $1`, [f])).rows[0].risk_derecesi as string | null;
/** ikz kişisine Strateji ve Paydaş İlişkileri Direktörü görevi (ikiz görev) verilir ve makamın diğer sahipleri geçici kapatılır; iş bitince geri alınır. */
const ikizle = async (f: () => Promise<void>) => {
  const spiRol = await rolId('Strateji ve Paydaş İlişkileri Direktörü');
  await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [o.K.ikz, spiRol]);
  await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ikz, spiRol]);
  const digerleri = (await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE rol_ref = $1 AND kullanici_ref <> $2 AND atama_durumu = 'Aktif' RETURNING kimlik`, [spiRol, o.K.ikz])).rows.map((x) => x.kimlik as string);
  try { await f(); } finally {
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kimlik = ANY($1::uuid[])`, [digerleri]);
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ikz, spiRol]);
  }
};

describe('EKS9-K1: statü önerisinin kararı kartta', () => {
  it('öneri Direktöre onay kartı açar; Direktör kartta onaylayınca öneri uygulanır; Uzman kendi önerisine karar veremez', async () => {
    const f = await firma();
    expect((await o.ist('POST', `/api/firma/${f}/statu-onerisi`, await o.gir('pyu'), { risk: 'Yakın İzleme', gerekce: 'Karne düşük' })).statusCode).toBe(200);
    const k = await o.kart(STATU, f);
    expect(k).toMatchObject({ kategori: 'onay', durum: 'Bekliyor', hazirlayan_ref: o.K.pyu });
    expect(k.zincir).toEqual([await rolId('Strateji ve Paydaş İlişkileri Direktörü')]);
    expect((await o.karar(k.kimlik, 'pyu', 'Onayla')).statusCode).toBe(403);
    const r = await o.karar(k.kimlik, 'spi', 'Onayla'); expect(r.statusCode, r.body).toBe(200);
    expect(await risk(f)).toBe('Yakın İzleme');
    expect((await o.kart(STATU, f)).durum).toBe('Onaylandı');
    expect((await o.sup.query(`SELECT aktor_ref FROM denetim_izi WHERE eylem = 'Firma Statü Kararı' AND nesne_kimligi = $1`, [f])).rows).toEqual([{ aktor_ref: o.K.spi }]);
  });
  it('ikiz görevde (Uzman aynı zamanda Direktör) kart Genel Müdür Yardımcısına gider; GMY kartta karar verir, hazırlayan veremez', async () => {
    await ikizle(async () => {
      const f = await firma();
      expect((await o.ist('POST', `/api/firma/${f}/statu-onerisi`, await o.gir('ikz'), { risk: 'Tercihli', gerekce: 'Karne yüksek' })).statusCode).toBe(200);
      const k = await o.kart(STATU, f);
      expect(k.zincir).toEqual([await rolId('Genel Müdür Yardımcısı')]);
      expect(k.ayrik_kullanicilar).toContain(o.K.ikz);
      expect((await o.karar(k.kimlik, 'ikz', 'Onayla')).statusCode).toBe(403);
      const ekran = await o.ist('POST', `/api/firma/${f}/statu`, await o.gir('ikz'), { risk: 'Tercihli', gerekce: 'Kendi önerim' });
      expect(ekran.statusCode).toBe(403); expect(ekran.json().hata).toContain('Görev ayrılığı');
      expect((await o.ist('GET', `/api/firma/${f}/ozet`, await o.gir('ikz'))).json().bekleyenOneri).toMatchObject({ kendiOnerisi: true, kararMakami: 'Genel Müdür Yardımcısı' });
      const r = await o.karar(k.kimlik, 'gmy', 'Onayla'); expect(r.statusCode, r.body).toBe(200);
      expect(await risk(f)).toBe('Tercihli');
      expect((await o.ist('GET', `/api/firma/${f}/ozet`, await o.gir('ikz'))).json().bekleyenOneri).toBeNull();
    });
  });
  it('Reddet: statü değişmez; kuralı karşılamayan öneri kartta onaylanamaz ve kart bekler (kanıtsız yükseltme)', async () => {
    const f = await firma();
    expect((await o.ist('POST', `/api/firma/${f}/statu-onerisi`, await o.gir('pyu'), { risk: 'Yakın İzleme', gerekce: 'G' })).statusCode).toBe(200);
    expect((await o.karar((await o.kart(STATU, f)).kimlik, 'spi', 'Reddet', 'Gerek yok')).statusCode).toBe(200);
    expect(await risk(f)).not.toBe('Yakın İzleme');
    const g = await firma('Onaylı', 'Kısıtlı');
    expect((await o.ist('POST', `/api/firma/${g}/statu-onerisi`, await o.gir('pyu'), { ag: 'Aktif', gerekce: 'İyileşti' })).statusCode).toBe(200);
    const k = await o.kart(STATU, g);
    const r = await o.karar(k.kimlik, 'spi', 'Onayla'); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('iyileştirme kanıtı');
    expect(await ag(g)).toBe('Kısıtlı');
    expect((await o.kart(STATU, g)).durum).toBe('Bekliyor');
  });
});

describe('EKS9-K2: Uzman ve Direktör ikizi branş yetkinliğini doğrudan kaydedemez', () => {
  it('doğrudan kayıt 403 ve "Onaya Gönder" yönlendirmesi; öneri yolu açık', async () => {
    await ikizle(async () => {
      const f = await firma();
      const r = await o.ist('POST', `/api/firma/${f}/brans`, await o.gir('ikz'), { brans: 'KOMPOZIT-01', deneyim: 12 });
      expect(r.statusCode).toBe(403); expect(r.json().hata).toContain('Onaya Gönder');
      expect(await brans(f)).toEqual([]);
      expect((await oner(f, 'ikz')).statusCode).toBe(200);
    });
  });
});

describe('EKS9-K3: ağa kabul yalnız Firma Karar Önerisi kartından', () => {
  // Kart onayı firma ekranından kaldırılan düğmelerle aynı sonucu verir: Onaylı kabulde firma Aktif ve BLD-104; Koşullu Onaylıda BLD-104K; Reddedildide BLD-104R.
  const portalli = async (asama = 'İncelemede') => {
    const f = await firma(asama, 'Pasif');
    const fk = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('Dış Kullanıcı','İş Birliği Firması','Firma Yetkilisi K3',$1,$1,'x','Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`, [`fy-k3-${say}@deneme.yatonet.local`])).rows[0].kimlik as string;
    await o.sup.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2)`, [f, fk]);
    return { f, bildirimi: async (b: string) => (await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE $2`, [fk, `%${b}`])).rows as { ozet: string }[] };
  };
  const durumu = async (f: string) => (await o.sup.query(`SELECT kayit_asamasi, ag_statusu FROM kurulus WHERE kimlik = $1`, [f])).rows[0];
  const hukuk = (f: string, oneri: string) => o.sup.query(`INSERT INTO firma_hukuk_gorusu (kurulus_ref, oneri, isteyen_ref, durum, gorus) VALUES ($1,$2,$3,'Verildi','Uygun')`, [f, oneri, o.K.pyu]);
  const puan = [{ baslik: 'Teknik Yetkinlik', puan: 4, kanit: 'Saha incelemesi' }];
  it('karar önerisi onaydayken statü ucundan kabul edilemez; statü önerisiyle ağa kabul önerilemez; kart onayı firmayı Aktif yapar ve BLD-104 gider', async () => {
    const { f, bildirimi } = await portalli(); const spi = await o.gir('spi');
    const so = await o.ist('POST', `/api/firma/${f}/statu-onerisi`, await o.gir('pyu'), { asama: 'Onaylı', gerekce: 'Belgeler tam' });
    expect(so.statusCode).toBe(409); expect(so.json().hata).toContain('Firma Karar Önerisi');
    for (const asama of ['Onaylı', 'Koşullu Onaylı', 'Reddedildi']) { // YG-3048: karar önerisi yokken de statü ucundan kabul veya ret verilmez
      const d0 = await o.ist('POST', `/api/firma/${f}/statu`, spi, { asama, ag: asama === 'Onaylı' ? 'Aktif' : undefined, gerekce: 'Doğrudan', kosulSonTarih: '2099-01-01' });
      expect(d0.statusCode).toBe(409); expect(d0.json().hata).toContain('karar kartından');
    }
    const r = await o.ist('POST', `/api/firma/${f}/karar-onerisi`, await o.gir('pyu'), { oneri: 'Onaylı', kapsama: 'Bölge', gerekce: 'Belgeler tam', puanlar: puan, branslar: ['HASAR-01'] });
    expect(r.statusCode, r.body).toBe(200);
    const d = await o.ist('POST', `/api/firma/${f}/statu`, spi, { asama: 'Onaylı', ag: 'Aktif', gerekce: 'Doğrudan' });
    expect(d.statusCode).toBe(409); expect(d.json().hata).toContain('karar kartından');
    expect(await durumu(f)).toEqual({ kayit_asamasi: 'İncelemede', ag_statusu: 'Pasif' });
    expect((await o.karar((await o.kart('Firma Karar Önerisi', r.json().kimlik)).kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect(await durumu(f)).toEqual({ kayit_asamasi: 'Onaylı', ag_statusu: 'Aktif' });
    expect(await bildirimi('Ağa Kabul')).toHaveLength(1); // BLD-104
    expect((await o.sup.query(`SELECT aktor_ref FROM denetim_izi WHERE eylem = 'Firma Statü Kararı' AND nesne_kimligi = $1`, [f])).rows).toEqual([{ aktor_ref: o.K.spi }]);
  });
  it('Koşullu Onaylı önerisi koşul son tarihi ister; kart onayı BLD-104K gönderir, firma Aktif olmaz', async () => {
    const { f, bildirimi } = await portalli(); await hukuk(f, 'Koşullu Onaylı');
    const U = `/api/firma/${f}/karar-onerisi`; const g = { oneri: 'Koşullu Onaylı', kapsama: 'Bölge', gerekce: 'Tesis belgesi eksik', puanlar: puan, branslar: ['HASAR-01'] };
    expect((await o.ist('POST', U, await o.gir('pyu'), g)).statusCode).toBe(400);
    const r = await o.ist('POST', U, await o.gir('pyu'), { ...g, kosulSonTarih: '2099-03-01' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.karar((await o.kart('Firma Karar Önerisi', r.json().kimlik)).kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect(await durumu(f)).toEqual({ kayit_asamasi: 'Koşullu Onaylı', ag_statusu: 'Pasif' });
    expect(await bildirimi('Ağa Koşullu Kabul')).toHaveLength(1); // BLD-104K
    expect((await o.sup.query(`SELECT durum FROM firma_hukuk_gorusu WHERE kurulus_ref = $1`, [f])).rows[0].durum).toBe('Kullanıldı');
  });
  it('Reddedildi önerisinin kart onayı başvuruyu reddeder ve BLD-104R gönderir; kartta Reddet başvuruyu İncelemede bırakır', async () => {
    const { f, bildirimi } = await portalli(); await hukuk(f, 'Reddedildi');
    const r = await o.ist('POST', `/api/firma/${f}/karar-onerisi`, await o.gir('pyu'), { oneri: 'Reddedildi', gerekce: 'Belgeler sahte', puanlar: [] }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.karar((await o.kart('Firma Karar Önerisi', r.json().kimlik)).kimlik, 'spi', 'Onayla')).statusCode).toBe(200);
    expect((await durumu(f)).kayit_asamasi).toBe('Reddedildi');
    expect(await bildirimi('Başvuru Sonucu')).toHaveLength(1); // BLD-104R
    const g = await portalli();
    const r2 = await o.ist('POST', `/api/firma/${g.f}/karar-onerisi`, await o.gir('pyu'), { oneri: 'Onaylı', kapsama: 'Bölge', gerekce: 'Belgeler tam', puanlar: puan, branslar: ['HASAR-01'] }); expect(r2.statusCode, r2.body).toBe(200);
    expect((await o.karar((await o.kart('Firma Karar Önerisi', r2.json().kimlik)).kimlik, 'spi', 'Reddet', 'Saha incelemesi yetersiz')).statusCode).toBe(200);
    expect(await durumu(g.f)).toEqual({ kayit_asamasi: 'İncelemede', ag_statusu: 'Pasif' });
    expect(await g.bildirimi('Başvuru Sonucu')).toEqual([]);
  });
});
