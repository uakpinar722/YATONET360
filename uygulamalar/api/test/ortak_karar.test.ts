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
  await o.agaKabul(firma);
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
      expect(+new Date(kart.son_zaman)).toBeGreaterThan(Date.now() + 47 * 3_600_000); // EKS8-T6: 2 iş günü
      expect(+new Date(kart.son_zaman)).toBeLessThan(Date.now() + 6 * 86_400_000);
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
  it('EKS8-T7: onaya gönderen Direktör kendi makamında karar veremez; makamın kararı GMY kartına geçer, GMY kararı Direktör makamı adına yazılır', async () => {
    const d = await dosya(); const ou = (id: string) => `/api/kontrol-noktasi/${id}`;
    const kkRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [o.K.hru, kkRol]); // Direktörün ikiz görevi
    const rol = async (r: string) => (await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [r])).rows[0].rol_adi;
    try {
      // 1) Teknik Müdür Serbest Bırak, GMY Direktör makamı adına Onayla → nokta serbest
      const a = await aNoktasi(d);
      expect((await o.ist('POST', `${ou(a.id)}/onaya-gonder`, await o.gir('hru'), { sonuc: 'Uygun', kanit: a.kanit })).statusCode).toBe(200);
      const kart = await o.kart('A Sınıfı Serbest Bırakma Direktör Makamı Kararı', a.id);
      expect(await rol(kart.zincir[0])).toBe('Genel Müdür Yardımcısı');
      expect(kart.ayrik_kullanicilar).toContain(o.K.hru); expect(+new Date(kart.son_zaman)).toBeGreaterThan(Date.now());
      expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE eylem = 'Görev Ayrılığı: Direktör Makamı Kararı Üst Makama Geçti' AND nesne_kimligi = $1`, [a.id])).rowCount).toBe(1);
      expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND is_ref = $2`, [o.K.gmyx, kart.kimlik])).rowCount).toBe(1);
      const r403 = await o.ist('POST', `${ou(a.id)}/serbest-birak`, await o.gir('hru'), {});
      expect(r403.statusCode).toBe(403); expect(r403.json().hata).toContain('Genel Müdür Yardımcısı makamına geçti');
      expect((await o.ist('POST', `${ou(a.id)}/iade`, await o.gir('hru'), { gerekce: 'G' })).statusCode).toBe(403);
      expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'A Sınıfı Serbest Bırakma Direktör Makamı Kararı' AND nesne_kimligi = $1`, [a.id])).rowCount).toBe(1); // tekrar açılmaz
      const t = await liste('ty', a.id);
      expect(t!.ortakKarar.makamlar[1]).toMatchObject({ makam: 'Hukuk, Risk ve Uyum Direktörü', durum: 'Bekliyor', adina: 'Genel Müdür Yardımcısı' });
      expect(t!.ortakKarar.sira).toEqual(['Teknik Müdür', 'Genel Müdür Yardımcısı']);
      expect((await liste('hru', a.id))!.siraBende).toBe(false);
      expect((await o.ist('POST', `${ou(a.id)}/serbest-birak`, await o.gir('ty'), {})).json()).toMatchObject({ serbest: false });
      expect((await o.karar(kart.kimlik, 'hru', 'Onayla')).statusCode).toBe(403);
      const g = await o.karar(kart.kimlik, 'gmyx', 'Onayla'); expect(g.statusCode, g.body).toBe(200);
      expect((await o.sup.query(`SELECT serbest_birakma_zamani IS NOT NULL s FROM kontrol_noktasi WHERE kimlik = $1`, [a.id])).rows[0].s).toBe(true);
      expect((await o.sup.query(`SELECT makam, karar, vekaleten, yapan_ref FROM ortak_karar WHERE nesne_ref = $1 AND makam <> 'Teknik Müdür'`, [a.id])).rows).toEqual([{ makam: 'Hukuk, Risk ve Uyum Direktörü', karar: 'Onayladı', vekaleten: true, yapan_ref: o.K.gmyx }]);
      const ok = (await o.ist('GET', `/api/ortak-karar/${a.id}`, await o.gir('ty'))).json().durum;
      expect(ok.sonuc).toBe('Anlaşıldı'); expect(ok.makamlar[1]).toMatchObject({ durum: 'Onayladı', adina: 'Genel Müdür Yardımcısı' });
      // 2) Teknik Müdür Serbest Bırak, GMY Direktör makamı adına reddeder → makamlar ayrışır; GMY karar verdiği için anlaşmazlık kartı CEO'ya çıkar
      const b2 = await aNoktasi(d);
      await o.ist('POST', `${ou(b2.id)}/onaya-gonder`, await o.gir('hru'), { sonuc: 'Uygun', kanit: b2.kanit });
      await o.ist('POST', `${ou(b2.id)}/serbest-birak`, await o.gir('ty'), {});
      const k2 = await o.kart('A Sınıfı Serbest Bırakma Direktör Makamı Kararı', b2.id);
      expect(k2.ayrik_kullanicilar).toEqual(expect.arrayContaining([o.K.hru, o.K.ty])); // Teknik Müdür kararından sonra kart güncellenir
      expect((await o.karar(k2.kimlik, 'gmyx', 'Reddet', 'Kanıt eksik')).statusCode).toBe(200);
      const an = await o.kart('A Sınıfı Serbest Bırakma Anlaşmazlığı', b2.id);
      expect(await rol(an.zincir[0])).toBe('CEO');
      expect((await o.sup.query(`SELECT karar, vekaleten FROM ortak_karar WHERE nesne_ref = $1 AND makam = 'Hukuk, Risk ve Uyum Direktörü'`, [b2.id])).rows[0]).toEqual({ karar: 'İade Etti', vekaleten: true });
      // 3) Teknik Müdür karar vermeden GMY reddederse nokta Kalite Uzmanına döner
      const c3 = await aNoktasi(d);
      await o.ist('POST', `${ou(c3.id)}/onaya-gonder`, await o.gir('hru'), { sonuc: 'Uygun', kanit: c3.kanit });
      const k3 = await o.kart('A Sınıfı Serbest Bırakma Direktör Makamı Kararı', c3.id);
      expect((await o.karar(k3.kimlik, 'gmyx', 'Reddet', 'Ölçüm tekrar')).statusCode).toBe(200);
      const n3 = (await o.sup.query(`SELECT onaya_gonderme_zamani IS NULL d, iade_gerekcesi FROM kontrol_noktasi WHERE kimlik = $1`, [c3.id])).rows[0];
      expect(n3.d).toBe(true); expect(n3.iade_gerekcesi).toContain('Genel Müdür Yardımcısı Kararıyla');
      // 4) Teknik Müdür iade ederse nokta Kalite Uzmanına döner ve açık devir kartı kapanır
      const d4 = await aNoktasi(d);
      await o.ist('POST', `${ou(d4.id)}/onaya-gonder`, await o.gir('hru'), { sonuc: 'Uygun', kanit: d4.kanit });
      expect((await o.ist('POST', `${ou(d4.id)}/iade`, await o.gir('ty'), { gerekce: 'Eksik' })).json()).toMatchObject({ iade: true });
      expect((await o.kart('A Sınıfı Serbest Bırakma Direktör Makamı Kararı', d4.id)).durum).toBe('Tamamlandı');
    } finally {
      await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı' WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.hru, kkRol]);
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
      expect(Math.abs(+new Date(kart.son_zaman) - (Date.now() + 24 * 3_600_000))).toBeLessThan(5 * 60_000); // EKS8-T6: 24 saat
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

describe('KAT4-T1 (CEO 21.12.2026): KLT-2 iki kuraldır', () => {
  const HRU = 'Hukuk, Risk ve Uyum Direktörü';
  const izin = (n: string) => o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref, yalniz_hazirlik) SELECT $1, $2, $3, kimlik, 'İzin', 'Açık işler', current_date, current_date + 3, $2, true FROM rol WHERE rol_adi = $4`, [n, o.K.hru, o.K.kk, HRU]);
  const izinBitir = (n: string) => o.sup.query(`UPDATE vekalet SET baslangic_tarihi = current_date - 5, bitis_tarihi = current_date - 1 WHERE kimlik = $1`, [n]);
  it('(a) Direktör yokken Kritik uygunsuzlukta Direktör makamının kararını Genel Müdür Yardımcısı verir; Direktör görevdeyken veremez', async () => {
    const d = await dosya(); const id = await ncr(d); const u = `/api/uygunsuzluk/${id}`;
    expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('gmyx'), { karar: 'Düzeltme' })).statusCode).toBe(403);
    expect((await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('gmyx'))).json()).toEqual([]); // DNT-12: Direktör görevdeyken GMY'nin bölümü boş (404 değil)
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kalite`, await o.gir('gmyx'))).json().direktorYerine).toBe(false);
    await izin('VKL-2026-97001');
    try {
      expect((await o.ist('GET', `/api/dosya/${d.kimlik}/kalite`, await o.gir('gmyx'))).json().direktorYerine).toBe(true);
      expect((await o.ist('GET', '/api/kalite/kritik-uygunsuzluklar', await o.gir('gmyx'))).json().find((x: { kimlik: string }) => x.kimlik === id)).toMatchObject({ siraBende: true });
      expect((await o.ist('POST', `${u}/tasarruf`, await o.gir('kk'), { karar: 'Düzeltme' })).statusCode).toBe(403); // vekil (hazırlık) karar vermez
      const r = await o.ist('POST', `${u}/tasarruf`, await o.gir('gmyx'), { karar: 'Düzeltme' }); expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ ortakKarar: 'Teknik Müdür onayı bekleniyor', vekaleten: true });
      expect((await o.sup.query(`SELECT makam, vekaleten, yapan_ref FROM ortak_karar WHERE nesne_ref = $1`, [id])).rows).toEqual([{ makam: HRU, vekaleten: true, yapan_ref: o.K.gmyx }]);
      expect((await o.ist('POST', `${u}/ortak-karar`, await o.gir('ty'), { karar: 'Onayla' })).json()).toMatchObject({ sonuc: 'Anlaşıldı', tasarruf: 'Düzeltme' });
    } finally { await izinBitir('VKL-2026-97001'); }
    const id2 = await ncr(d);
    expect((await o.ist('POST', `/api/uygunsuzluk/${id2}/tasarruf`, await o.gir('gmyx'), { karar: 'Düzeltme' })).statusCode).toBe(403); // Direktör döndü
  });
  it('(a) Direktör yokken A sınıfı serbest bırakmada Direktör makamının kararını Genel Müdür Yardımcısı verir (vekâleten)', async () => {
    const d = await dosya(); const { id, kanit } = await aNoktasi(d); const ou = `/api/kontrol-noktasi/${id}`;
    expect((await o.ist('POST', `${ou}/onaya-gonder`, await o.gir('kk'), { sonuc: 'Uygun', kanit })).statusCode).toBe(200);
    expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('gmyx'), {})).statusCode).toBe(403);
    await izin('VKL-2026-97002');
    try {
      expect((await liste('gmyx', id))!.siraBende).toBe(true);
      expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('gmyx'), {})).json()).toMatchObject({ serbest: false });
      expect((await o.ist('POST', `${ou}/serbest-birak`, await o.gir('ty'), {})).json()).toMatchObject({ serbest: true });
      expect((await o.sup.query(`SELECT makam, vekaleten FROM ortak_karar WHERE nesne_ref = $1 ORDER BY zaman`, [id])).rows).toEqual([{ makam: HRU, vekaleten: true }, { makam: 'Teknik Müdür', vekaleten: false }]);
    } finally { await izinBitir('VKL-2026-97002'); }
  });
  it('(b) görevde Kalite Uzmanı yokken Kalite Uzmanının tasarrufunu Direktör bağımsızlık teyidiyle vekâleten verir', async () => {
    const d = await dosya();
    const r0 = await o.ist('POST', `/api/dosya/${d.kimlik}/uygunsuzluk`, await o.gir('kk'), { kaynak: 'Ara kontrol', yer: 'Y', olcut: `Ö${Math.random()}`, durum: 'Çatlak', belge: await o.belge(d.kimlik, 'ds'), sinif: 'Majör' }); expect(r0.statusCode, r0.body).toBe(200);
    const u = `/api/uygunsuzluk/${r0.json().kimlik}/tasarruf`;
    expect((await o.ist('POST', u, await o.gir('hru'), { karar: 'Düzeltme' })).json()).toMatchObject({ vekaleten: false }); // Uzman görevdeyken Direktör de verir (R01)
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Askıda' WHERE rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı') AND atama_durumu = 'Aktif'`);
    try {
      const r1 = await o.ist('POST', u, await o.gir('hru'), { karar: 'Düzeltme' }); expect(r1.statusCode).toBe(400); expect(r1.json().hata).toContain('bağımsızlık teyidi');
      expect((await o.ist('POST', u, await o.gir('hru'), { karar: 'Düzeltme', bagimsizlikTeyidi: true })).json()).toMatchObject({ statu: 'İşlemde', vekaleten: true });
      expect((await o.ist('POST', u, await o.gir('gmyx'), { karar: 'Düzeltme' })).statusCode).toBe(403); // Direktör görevde: Genel Müdür Yardımcısı vermez
    } finally { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif' WHERE rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı') AND atama_durumu = 'Askıda'`); }
  });
});
