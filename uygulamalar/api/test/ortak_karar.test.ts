import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * EKS-8 (CEO 19.12.2026, KLT-1): A sınıfı serbest bırakma ve Kritik / Emniyet işaretli uygunsuzluk kararı Teknik Müdür ile Hukuk, Risk ve Uyum Direktörünün
 * ortak kararıdır; iki makamın durumu kartta görünür, makamlar ayrışırsa Genel Müdür Yardımcısına karar kartı açılır.
 */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', kk: 'Kalite Uzmanı', hru: 'Hukuk, Risk ve Uyum Direktörü', gmyx: 'Genel Müdür Yardımcısı', ceox: 'CEO', sc: 'Paydaş Yönetimi Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü' };
let o: Ortam; let firma: string;
let ieSay = 10;
const dosya = async () => { await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$3)`, [d.kimlik, o.K.kk, o.K.opm]); return d; };
const aNoktasi = async (d: { kimlik: string; dosyaNo: string }) => {
  const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref, kabul_sinifi) VALUES ($1,'ON',$2,$3,'Y','K',1000,'Aktif',$4,'A') RETURNING kimlik`, [`${d.dosyaNo}-ON${++ieSay}`, d.kimlik, firma, o.K.oy])).rows[0].kimlik as string;
  const r = await o.ist('POST', `/api/is-emri/${e}/kontrol-noktasi`, await o.gir('tu'), { tur: 'Belge İnceleme', ozellik: 'Şaft hizası', olcut: 'Sapma en çok 0,05 mm', zaman: new Date(Date.now() + 3_600_000).toISOString() });
  expect(r.statusCode, r.body).toBe(200); return { id: r.json().kimlik as string, kanit: await o.belge(d.kimlik, 'ds') };
};
type Kayit = { kimlik: string; siraBende: boolean; gonderen: string; ortakKarar: { sonuc: string; sira: string[]; makamlar: { makam: string; durum: string; zaman: string | null; sira: boolean }[]; ust: { makam: string; durum: string } | null } };
const liste = async (k: string, id: string) => ((await o.ist('GET', '/api/serbest-birakma-onaylari', await o.gir(k))).json().kayitlar as Kayit[] | undefined)?.find((x) => x.kimlik === id);
const ncr = async (d: { kimlik: string }) => { const r = await o.ist('POST', `/api/dosya/${d.kimlik}/uygunsuzluk`, await o.gir('kk'), { kaynak: 'Ara kontrol', yer: 'Y', olcut: `Ö${Math.random()}`, durum: 'Sızıntı', belge: await o.belge(d.kimlik, 'ds'), sinif: 'Kritik', emniyet: true }); expect(r.statusCode, r.body).toBe(200); return r.json().kimlik as string; };

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_ortak_karar', KADRO);
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Ortak Karar Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.ist('POST', `/api/firma/${firma}/statu`, await o.gir('fym'), { asama: 'İncelemede', gerekce: 'Belge doğrulaması' }); await o.ist('POST', `/api/firma/${firma}/statu`, await o.gir('fym'), { asama: 'Onaylı', ag: 'Aktif', gerekce: 'G' });
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('A sınıfı ortak karar kartı (KLT-1)', () => {
  it('iki makamın durumu, rolü ve zamanı görünür; kararını veren makamın kartında düğme çıkmaz (409 giderildi)', async () => {
    const d = await dosya(); const { id, kanit } = await aNoktasi(d); const ou = `/api/kontrol-noktasi/${id}`;
    expect((await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit })).statusCode).toBe(200);
    let t = await liste('ty', id);
    expect(t).toMatchObject({ siraBende: true, gonderen: 'Kalite Uzmanı', ortakKarar: { sonuc: 'Bekliyor', sira: ['Teknik Müdür', 'Hukuk, Risk ve Uyum Direktörü'] } });
    expect(t!.ortakKarar.makamlar.map((m) => [m.makam, m.durum])).toEqual([['Teknik Müdür', 'Bekliyor'], ['Hukuk, Risk ve Uyum Direktörü', 'Bekliyor']]);
    expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('ty'), {})).json()).toMatchObject({ serbest: false });
    // Kök neden: önceden liste kararını vermiş makama da "Onayınızı Bekliyor" gönderiyordu; ekrandaki Serbest Bırak ikinci basışta 409 dönüyordu.
    t = await liste('ty', id);
    expect(t!.siraBende).toBe(false);
    expect(t!.ortakKarar.makamlar[0]).toMatchObject({ makam: 'Teknik Müdür', durum: 'Onayladı', sira: false }); expect(t!.ortakKarar.makamlar[0]!.zaman).toBeTruthy();
    expect(t!.ortakKarar.makamlar[1]).toMatchObject({ makam: 'Hukuk, Risk ve Uyum Direktörü', durum: 'Bekliyor', sira: true });
    expect(JSON.stringify(t)).not.toMatch(/KUL-|yapan_ref|ad_soyad/); // kişi bilgisi gönderilmez; rol yazılır
    expect((await liste('hru', id))!.siraBende).toBe(true);
    expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('ty'), {})).statusCode).toBe(409); // sunucu kuralı aynı: aynı makam ikinci kez karar vermez
    expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('hru'), {})).json()).toMatchObject({ serbest: true });
    const k = (await o.ist('GET', `/api/dosya/${d.kimlik}/kalite`, await o.gir('ty'))).json().kontrolNoktalari.find((x: { kimlik: string }) => x.kimlik === id);
    expect(k.ortakKarar).toMatchObject({ sonuc: 'Anlaşıldı' });
    expect((await o.sup.query(`SELECT makam, karar FROM ortak_karar WHERE nesne_ref = $1 ORDER BY zaman`, [id])).rows).toEqual([{ makam: 'Teknik Müdür', karar: 'Onayladı' }, { makam: 'Hukuk, Risk ve Uyum Direktörü', karar: 'Onayladı' }]);
  });
  it('bir makam iade eder, diğeri karar vermediyse nokta eskisi gibi Kalite Uzmanına döner; yeniden gönderim yeni turdur', async () => {
    const d = await dosya(); const { id, kanit } = await aNoktasi(d); const ou = `/api/kontrol-noktasi/${id}`;
    await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit });
    expect((await o.ist('POST', `${ou}/iade`, await o.gir('hru'), { gerekce: 'Kanıt okunmuyor' })).json()).toMatchObject({ iade: true });
    expect(await liste('ty', id)).toBeUndefined();
    expect((await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT onay_turu FROM kontrol_noktasi WHERE kimlik = $1`, [id])).rows[0].onay_turu).toBe(2);
    expect((await liste('hru', id))!.ortakKarar.makamlar.every((m) => m.durum === 'Bekliyor')).toBe(true);
  });
});

describe('anlaşmazlıkta Genel Müdür Yardımcısına kart (KLT-1)', () => {
  it('A sınıfı: Teknik Müdür Serbest Bırak, Direktör iade → GMY kartı; GMY onaylarsa serbest, reddederse Kalite Uzmanına döner', async () => {
    const d = await dosya();
    for (const [karar, beklenen] of [['Onayla', true], ['Reddet', false]] as const) {
      const { id, kanit } = await aNoktasi(d); const ou = `/api/kontrol-noktasi/${id}`;
      await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit });
      await o.ist('POST', `${ou}/serbest-birak`, await o.gir('ty'), {});
      const r = await o.ist('POST', `${ou}/iade`, await o.gir('hru'), { gerekce: 'Kalibrasyon tarihi okunmuyor' });
      expect(r.json()).toMatchObject({ iade: false, anlasmazlik: true });
      const kart = await o.kart('A Sınıfı Serbest Bırakma Anlaşmazlığı', id);
      expect((await o.sup.query(`SELECT r.rol_adi FROM rol r WHERE r.kimlik = $1`, [kart.zincir[0]])).rows[0].rol_adi).toBe('Genel Müdür Yardımcısı');
      expect(kart.ayrik_kullanicilar).toEqual(expect.arrayContaining([o.K.kk, o.K.ty, o.K.hru])); // görev ayrılığı
      expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'A Sınıfı Serbest Bırakmada Anlaşmazlık' AND nesne_kimligi = $1`, [id])).rowCount).toBe(1);
      expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Genel Müdür Yardımcısında%'`, [o.K.kk])).rowCount).toBeGreaterThan(0);
      expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K.gmyx, kart.kimlik])).rowCount).toBe(1);
      expect((await liste('ty', id))!.ortakKarar).toMatchObject({ sonuc: 'Üst Makamda', sira: ['Genel Müdür Yardımcısı'] });
      expect((await liste('hru', id))!.siraBende).toBe(false);
      expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('hru'), {})).statusCode).toBe(409);
      expect((await o.ist('POST', `${ou}/iade`, await o.gir('tm'), { gerekce: 'G' })).statusCode).toBe(409);
      expect((await o.karar(kart.kimlik, 'ty', 'Onayla')).statusCode).toBe(403);
      const g = await o.karar(kart.kimlik, 'gmyx', karar, karar === 'Reddet' ? 'Ölçümü yeniden yapınız' : undefined); expect(g.statusCode, g.body).toBe(200);
      const n = (await o.sup.query(`SELECT serbest_birakma_zamani IS NOT NULL s, onaya_gonderme_zamani IS NULL d, iade_gerekcesi FROM kontrol_noktasi WHERE kimlik = $1`, [id])).rows[0];
      expect(n.s).toBe(beklenen);
      if (!beklenen) { expect(n.d).toBe(true); expect(n.iade_gerekcesi).toContain('Genel Müdür Yardımcısı'); }
      expect((await o.sup.query(`SELECT karar FROM ortak_karar WHERE nesne_ref = $1 AND makam = 'Genel Müdür Yardımcısı'`, [id])).rows[0].karar).toBe(beklenen ? 'Onayladı' : 'Reddetti');
      expect((await o.ist('GET', `/api/ortak-karar/${id}`, await o.gir('gmyx'))).json().durum.sonuc).toBe(beklenen ? 'Üst Makam Onayladı' : 'Üst Makam Reddetti');
    }
  });
  it('EKS6-T1 ve görev ayrılığı: GMY karar verenlerden biriyse kart CEO\'ya çıkar; son makam uzman olmaz', async () => {
    const d = await dosya(); const { id, kanit } = await aNoktasi(d); const ou = `/api/kontrol-noktasi/${id}`;
    const gmyRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [o.K.ty, gmyRol]);
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Askıda' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.gmyx, gmyRol]);
    try {
      await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit });
      await o.ist('POST', `${ou}/serbest-birak`, await o.gir('ty'), {});
      await o.ist('POST', `${ou}/iade`, await o.gir('hru'), { gerekce: 'G' });
      const kart = await o.kart('A Sınıfı Serbest Bırakma Anlaşmazlığı', id);
      const z = (await o.sup.query(`SELECT array_agg(r.rol_adi ORDER BY u.n) a FROM unnest($1::text[]) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol`, [kart.zincir])).rows[0].a;
      expect(z).toEqual(['CEO']);
      expect((await o.sup.query(`SELECT r.kademe FROM rol r WHERE r.kimlik = $1`, [kart.zincir.at(-1)])).rows[0].kademe).not.toBe('Uzman');
      expect((await o.karar(kart.kimlik, 'ty', 'Onayla')).statusCode).toBe(403);
      expect((await o.karar(kart.kimlik, 'ceox', 'Onayla')).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT makam FROM ortak_karar WHERE nesne_ref = $1 AND makam = 'CEO'`, [id])).rowCount).toBe(1);
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.gmyx, gmyRol]);
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.ty, gmyRol]);
    }
  });
});

describe('Kritik uygunsuzlukta ortak karar (KLT-1)', () => {
  it('Direktör önerir, Teknik Müdür onaylayınca karar kayda işlenir; kartta iki makam görünür', async () => {
    const d = await dosya(); const id = await ncr(d); const u = `/api/uygunsuzluk/${id}`;
    expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Onayla' })).statusCode).toBe(409); // öneri yok
    expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('kk'), { karar: 'Düzeltme' })).statusCode).toBe(403); // yetki kuralı aynı
    expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('hru'), { karar: 'Düzeltme' })).json()).toMatchObject({ ortakKarar: 'Teknik Müdür onayı bekleniyor' });
    expect((await o.sup.query(`SELECT tasarruf_karari, statu FROM uygunsuzluk WHERE kimlik = $1`, [id])).rows[0]).toEqual({ tasarruf_karari: null, statu: 'Açık' });
    expect((await o.ist('POST', `${u}/kapat`, await o.gir('hru'), { sonuc: 'Uygun', kanit: await o.belge(d.kimlik, 'ds') })).json().hata).toContain('Teknik tasarruf');
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Onayınızı Bekliyor%'`, [o.K.ty])).rowCount).toBeGreaterThan(0);
    const tl = (await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('ty'))).json().find((x: { kimlik: string }) => x.kimlik === id);
    expect(tl).toMatchObject({ siraBende: true, ortakKarar: { sirali: true, sira: ['Teknik Müdür'] } });
    expect(tl.ortakKarar.makamlar[0]).toMatchObject({ makam: 'Hukuk, Risk ve Uyum Direktörü', durum: 'Onayladı', onerilen: 'Düzeltme' });
    expect((await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('hru'))).json().find((x: { kimlik: string }) => x.kimlik === id).siraBende).toBe(false);
    expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('kk'), { karar: 'Onayla' })).statusCode).toBe(403);
    expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Reddet' })).statusCode).toBe(400);
    expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Onayla' })).json()).toMatchObject({ sonuc: 'Anlaşıldı', tasarruf: 'Düzeltme' });
    expect((await o.sup.query(`SELECT tasarruf_karari, statu FROM uygunsuzluk WHERE kimlik = $1`, [id])).rows[0]).toEqual({ tasarruf_karari: 'Düzeltme', statu: 'İşlemde' });
    expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('tm'), { karar: 'Onayla' })).statusCode).toBe(409);
    const k = (await o.ist('GET', `/api/dosya/${d.kimlik}/kalite`, await o.gir('ty'))).json().uygunsuzluklar.find((x: { kimlik: string }) => x.kimlik === id);
    expect(k.ortakKarar).toMatchObject({ sonuc: 'Anlaşıldı' });
  });
  it('Teknik Müdür reddederse GMY kartı açılır; GMY onayı öneriyi uygular, reddi yeni öneri ister', async () => {
    const d = await dosya();
    for (const karar of ['Onayla', 'Reddet'] as const) {
      const id = await ncr(d); const u = `/api/uygunsuzluk/${id}`;
      await o.ist('POST', `${u}/tasarruf`, await o.gir('hru'), { karar: 'Ayırma/Karantina' });
      expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Reddet', gerekce: 'Conta değişimi yeterli' })).json()).toMatchObject({ sonuc: 'Üst Makamda' });
      const kart = await o.kart('Kritik Uygunsuzluk Kararı Anlaşmazlığı', id);
      expect(kart.ayrik_kullanicilar).toEqual(expect.arrayContaining([o.K.ty, o.K.hru]));
      expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Kritik Uygunsuzluk Kararında Anlaşmazlık' AND nesne_kimligi = $1`, [id])).rowCount).toBe(1);
      expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('hru'), { karar: 'Düzeltme' })).statusCode).toBe(409); // üst makam beklenirken yeni öneri yok
      expect((await o.karar(kart.kimlik, 'gmyx', karar, karar === 'Reddet' ? 'Teknik Müdüre katılıyorum' : undefined)).statusCode).toBe(200);
      const n = (await o.sup.query(`SELECT tasarruf_karari FROM uygunsuzluk WHERE kimlik = $1`, [id])).rows[0];
      expect(n.tasarruf_karari).toBe(karar === 'Onayla' ? 'Ayırma/Karantina' : null);
      if (karar === 'Reddet') {
        expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('hru'), { karar: 'Düzeltme' })).statusCode).toBe(200);
        expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Onayla' })).json().sonuc).toBe('Anlaşıldı');
        expect((await o.sup.query(`SELECT tasarruf_karari, ortak_karar_turu FROM uygunsuzluk WHERE kimlik = $1`, [id])).rows[0]).toEqual({ tasarruf_karari: 'Düzeltme', ortak_karar_turu: 2 });
      }
    }
  });
  it('Teknik Müdür ekranındaki Kritik uygunsuzluk listesi yalnız ilgili rollere açıktır', async () => {
    expect((await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('tu'))).statusCode).toBe(404);
  });
});
