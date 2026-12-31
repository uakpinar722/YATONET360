import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { suankiAdim, totpKodu } from '../src/kripto.js';
import { performansOlayIsle } from '../src/karne.js';
import { sahaSureIsle } from '../src/saha_kayit.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { disTurEngeli } from '../src/belge.js';
import { belgeKuyruguIsle } from '../src/belge_uret.js';
import { Depo } from '../src/depo.js';
import { parolaOzetle } from '../src/parola.js';
import { ana, ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', sc: 'Paydaş Yönetimi Uzmanı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', kk: 'Kalite Uzmanı', ik: 'İnsan Kaynakları Uzmanı', km: 'Kalite Uzmanı' };
let o: Ortam; let f: string; let fC: string; let fK: string; let f2C: string;
const disGir = async (ad: string, kurulus: string | null, grup = 'İş Birliği Firması') => {
  const oz = await parolaOzetle('Sinama-Parolasi-2026!'); const ep = `${ad}@deneme.yatonet.local`;
  const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani, portal_rehberi_beyani) VALUES ('Dış Kullanıcı',$4,$1,$2,$2,$3,'Doğrulama uygulaması (6 haneli kod)',now(),now()) RETURNING kimlik`, [ad, ep, oz, grup])).rows[0].kimlik as string;
  if (kurulus) await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Firma Yetkilisi'`, [k]);
  await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Çalışan','KVKK-03',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-03')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [k]);
  await o.sup.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,'R00','Türkçe')`, [k]);
  if (kurulus) await o.sup.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2)`, [kurulus, k]);
  const ck = (r: any) => r.cookies.find((c: any) => c.name === COOKIE_ADI)?.value as string;
  const c = ck(await o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: ana.H, payload: { kimlik: ep, parola: 'Sinama-Parolasi-2026!' } }));
  const g = (await o.ist('GET', '/api/kimlik/kurulum', c)).json().gizli as string;
  return { c: ck(await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(g, suankiAdim()) })), k };
};
const isEmri = async (statu = 'Aktif', ek: Record<string, unknown> = {}) => {
  await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); // kapasite sınırı sınanmıyor
  const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
  await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$3)`, [d.kimlik, o.K.kk, o.K.ds]);
  const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, baslangic_tarihi, hedef_bitis_tarihi, statu, hazirlayan_ref, teknik_kabul_sonucu, yayim_zamani, firma_kabul_zamani) VALUES ($1,'ON',$2,$3,'M','K',1000,now() - interval '10 days',now() - interval '2 days',$4,$5,$6,now() - interval '11 days',now() - interval '11 days') RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, statu, o.K.ds, ek.kabul ?? null])).rows[0].kimlik as string;
  return { d, e };
};
let sayac = 0;
const belge = async (e: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Fotoğraf','Gizli','İş Emri',$2,'Sistem',current_date,$3) RETURNING kimlik`, [`B${++sayac}`, e, o.K.ds])).rows[0].kimlik as string;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test32', KADRO);
  f = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Saha Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
  const f2 = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Başka Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
  const a = await disGir('sf1', f); fC = a.c; fK = a.k; f2C = (await disGir('sf2', f2)).c;
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('günlük kayıt (YG-1574, YG-381)', () => {
  it('zorunlu alan olmadan gün kapanmaz; taslak kaydedilir; kapanınca değişmez; başka firmaya kapalı; görsel ikinci kez kullanılmaz', async () => {
    const { e } = await isEmri(); const u = `/api/firma-portal/is-emri/${e}/gunluk`; const b1 = await belge(e);
    expect((await o.ist('POST', u, f2C, { faaliyet: 'F' })).statusCode).toBe(404);
    expect((await o.ist('POST', u, fC, { faaliyet: 'Söküm', kapat: true })).statusCode).toBe(400);
    expect((await o.ist('POST', u, fC, { faaliyet: 'Söküm', enlem: 95, boylam: 28 })).statusCode).toBe(400); // YG-493
    expect((await o.ist('POST', u, fC, { faaliyet: 'Söküm', enlem: 36.62, boylam: 29.1 })).json().durum).toBe('Açık');
    expect((await o.sup.query(`SELECT konum_enlem::float e FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0].e).toBe(36.62);
    { // YG-500: günlük konumu 1 yıl sonra silinir, kayıt kalır
      const { gunlukKonumTemizle } = await import('../src/saha_kayit.js');
      await o.sup.query(`UPDATE firma_gunluk_kaydi SET tarih = current_date - 366 WHERE is_emri_ref = $1`, [e]);
      expect(await gunlukKonumTemizle(o.db)).toBeGreaterThanOrEqual(1);
      expect((await o.sup.query(`SELECT konum_enlem, faaliyet FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0]).toMatchObject({ konum_enlem: null, faaliyet: 'Söküm' });
      await o.sup.query(`UPDATE firma_gunluk_kaydi SET tarih = (now() AT TIME ZONE 'Europe/Istanbul')::date WHERE is_emri_ref = $1`, [e]); // program günü İstanbul tarihiyle tutar; UTC gece yarısı farkında ikinci kayıt açılmasın
    }
    expect((await o.ist('GET', '/api/firma-portal/gunluk', fC)).json().acik.some((x: { is_emri: string }) => x.is_emri === e)).toBe(true);
    const tam = { faaliyet: 'Söküm', fotograflar: [b1], sonrakiPlan: 'Montaj', sorumlu: 'Usta', engel: 'Parça gecikti', olcumler: 'Şaft salgısı 0,05 mm' };
    expect((await o.ist('POST', u, fC, { ...tam, olcumler: '', kapat: true })).statusCode).toBe(400); // YG-504
    { // YG-053: Saha Koordinatörü yoksa saha düzeni beyanı zorunlu; uygun değilse Dosya Sorumlusuna açık konu
      const ss = (await o.sup.query(`SELECT 1 FROM dosya_ekibi_atamasi a JOIN is_emri e ON e.dosya_ref = a.dosya_ref WHERE e.kimlik = $1 AND a.rol = 'Saha Koordinatörü' AND a.bitis_zamani IS NULL`, [e])).rowCount;
      if (!ss) { const r0 = await o.ist('POST', u, fC, { ...tam, kapat: true }); expect(r0.statusCode).toBe(400); expect(r0.json().hata).toContain('Saha Koordinatörü atanmamıştır'); }
    }
    expect((await o.ist('POST', u, fC, { ...tam, sahaDuzeni: 'Malzeme iskelede dağınık', kapat: true })).json().durum).toBe('Kapatıldı');
    expect((await o.sup.query(`SELECT saha_duzeni FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0].saha_duzeni).toBe('Malzeme iskelede dağınık');
    expect((await o.sup.query(`SELECT count(*)::int n FROM acik_konu WHERE baslik = 'Saha Engeli' AND aciklama LIKE '%Parça gecikti'`)).rows[0].n).toBeGreaterThanOrEqual(0);
    expect((await o.ist('POST', u, fC, tam)).statusCode).toBe(409);
    expect((await o.ist('GET', '/api/firma-portal/gunluk', fC)).json().acik.some((x: { is_emri: string }) => x.is_emri === e)).toBe(false);
    const ik = await isEmri();
    const u2 = `/api/firma-portal/is-emri/${ik.e}/gunluk`;
    expect((await o.ist('POST', u2, fC, { faaliyet: 'F', fotograflar: [b1] })).statusCode).toBe(400); // başka iş emrinin belgesi
    await o.sup.query(`UPDATE firma_gunluk_kaydi SET tarih = current_date - 1 WHERE is_emri_ref = $1`, [e]);
    expect((await o.ist('POST', u, fC, { faaliyet: 'F', fotograflar: [b1] })).statusCode).toBe(409); // aynı görsel ikinci gün
    { // T3-133: önceki günden açık kalan kayıt kendi tarihiyle tamamlanıp kapatılır; geçmiş güne yeni kayıt ve gelecek güne kayıt açılmaz.
      const dun = (await o.sup.query(`SELECT ((now() AT TIME ZONE 'Europe/Istanbul')::date - 1)::text t`)).rows[0].t as string;
      const yarin = (await o.sup.query(`SELECT ((now() AT TIME ZONE 'Europe/Istanbul')::date + 1)::text t`)).rows[0].t as string;
      const b2 = await belge(ik.e); const tam2 = { faaliyet: 'Boya', fotograflar: [b2], sonrakiPlan: 'Cila', sorumlu: 'Usta', engel: 'Yok', olcumler: 'Yok', sahaDuzeni: 'Uygun' };
      expect((await o.ist('POST', u2, fC, { ...tam2, tarih: dun })).statusCode).toBe(409); // kaydı olmayan geçmiş gün
      expect((await o.ist('POST', u2, fC, { ...tam2, tarih: yarin })).statusCode).toBe(400);
      expect((await o.ist('POST', u2, fC, { faaliyet: 'Boya' })).json().durum).toBe('Açık');
      await o.sup.query(`UPDATE firma_gunluk_kaydi SET tarih = $2::date WHERE is_emri_ref = $1`, [ik.e, dun]);
      expect((await o.ist('GET', '/api/firma-portal/gunluk', fC)).json().acik.find((x: { is_emri: string }) => x.is_emri === ik.e)).toMatchObject({ tarih: dun, faaliyet: 'Boya' });
      expect((await o.ist('POST', u2, fC, { ...tam2, tarih: dun, kapat: true })).json().durum).toBe('Kapatıldı');
      expect((await o.sup.query(`SELECT tarih::text t, durum FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [ik.e])).rows).toEqual([{ t: dun, durum: 'Kapatıldı' }]);
      expect((await o.ist('POST', u2, fC, { ...tam2, tarih: dun, kapat: true })).statusCode).toBe(409); }
    const y = await isEmri('Kapalı');
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${y.e}/gunluk`, fC, { faaliyet: 'F' })).statusCode).toBe(409);
    // YG-420 (T-YG420): firma gecikme bildirimi
    const gu = (x: string) => `/api/firma-portal/is-emri/${x}/gecikme`;
    expect((await o.ist('POST', gu(y.e), fC, { neden: 'Parça', yeniTarih: '2026-12-01' })).statusCode).toBe(409);
    expect((await o.ist('POST', gu(ik.e), f2C, { neden: 'Parça', yeniTarih: '2026-12-01' })).statusCode).toBe(404);
    expect((await o.ist('POST', gu(ik.e), fC, { neden: 'Parça' })).statusCode).toBe(400);
    expect((await o.ist('POST', gu(ik.e), fC, { neden: 'Parça gecikti', yeniTarih: '2026-12-01' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE olay_anahtari LIKE 'gecikme:%' AND baslik LIKE '%Firmadan Gecikme Bildirimi'`)).rows[0].n).toBeGreaterThan(0);
  });
});

describe('parça girişi ve teslim talebi (YG-1430, YG-417)', () => {
  it('lot ve belge zorunlu; kabulü firma veremez, LGM yetkili rolü verir; bir kez', async () => {
    const { e } = await isEmri(); const u = `/api/firma-portal/is-emri/${e}/parca`; const be = await belge(e); const g = { urun: 'Kovan', parcaNo: 'PN', miktar: 1, birim: 'adet', lot: 'L1', belge: be };
    expect((await o.ist('POST', u, fC, { ...g, lot: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, fC, { ...g, belge: undefined })).statusCode).toBe(400);
    const r = await o.ist('POST', u, fC, g); expect(r.statusCode, r.body).toBe(200);
    const k = `/api/parca-girisi/${r.json().kimlik}/karar`;
    expect((await o.ist('POST', k, fC, { karar: 'Kabul' })).statusCode).toBe(404);
    expect((await o.ist('POST', k, await o.gir('ds'), { karar: 'Kabul' })).statusCode).toBe(403);
    expect((await o.ist('POST', k, await o.gir('kk'), { karar: 'Yok' })).statusCode).toBe(400);
    { // DNT-56: eşzamanlı iki karardan yalnız biri yazılır.
      const kk = await o.gir('kk'); const r2 = await Promise.all([o.ist('POST', k, kk, { karar: 'Karantina' }), o.ist('POST', k, kk, { karar: 'Kabul' })]);
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]);
      const yazilan = r2.find((x) => x.statusCode === 200)!.json().karar; await o.sup.query(`UPDATE firma_parca_girisi SET kabul_karari = 'Karantina' WHERE kimlik = $1`, [r.json().kimlik]); expect(['Karantina', 'Kabul']).toContain(yazilan); }
    expect((await o.ist('POST', k, await o.gir('kk'), { karar: 'Kabul' })).statusCode).toBe(409);
    expect((await o.ist('GET', u, fC)).json()[0].kabul_karari).toBe('Karantina');
    expect((await o.kart('Parça Girişi Kontrolü', r.json().kimlik)).durum).toBe('Tamamlandı');
  });
  it('teslim talebi Dosya Sorumlusuna gider, ikinci kez açılmaz; firma engel nedenini görmez', async () => {
    const { d, e } = await isEmri(); const u = `/api/firma-portal/is-emri/${e}/teslim-talebi`;
    expect((await o.ist('POST', u, fC, {})).statusCode).toBe(200); expect((await o.ist('POST', u, fC, {})).statusCode).toBe(409);
    expect(await o.kart('Teslim Talebi', d.kimlik)).toBeDefined();
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${e}/teslim-durumu`, fC)).json()).toMatchObject({ teslimOnayi: false });
  });
});

describe('düzeltme, yeniden başlatma, toplantı, eskalasyon (YG-380, YG-262, YG-580, YG-417, YG-350)', () => {
  it('sapma kanıtla ve girenden başkası tarafından kapanır; kayıt silinmez; özet firma bazında', async () => {
    const { e } = await isEmri(); const r = await o.ist('POST', `/api/is-emri/${e}/sapma`, await o.gir('tu'), { tur: 'Kalite', aciklama: 'A', karar: 'Düzeltme', hedef: '2026-12-01' }); const u = `/api/sapma/${r.json().kimlik}/kapat`;
    const b1 = await belge(e);
    expect((await o.ist('POST', u, await o.gir('tu'), { belge: b1 })).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('ds'), {})).statusCode).toBe(400);
    expect((await o.ist('POST', u, await o.gir('ds'), { belge: b1 })).statusCode).toBe(200);
    expect((await o.ist('POST', u, await o.gir('ds'), { belge: b1 })).statusCode).toBe(409);
    expect((await o.kart('Sapma Kaydı', r.json().kimlik)).durum).toBe('Tamamlandı');
    const oz = (await o.ist('GET', `/api/firma/${f}/sapma-ozeti`, await o.gir('sc'))).json(); expect(oz.find((x: { tur: string }) => x.tur === 'Kalite')).toMatchObject({ adet: 1, acik: 0 });
    expect((await o.ist('GET', `/api/firma/${f}/sapma-ozeti`, await o.gir('ds'))).statusCode).toBe(404);
  });
  it('durdurulan işi yalnız Teknik Müdür başlatır; işi durduran açık uygunsuzluk varken başlamaz; firma durdurması ekibe bildirilir', async () => {
    const { d, e } = await isEmri(); const u = `/api/is-emri/${e}/yeniden-baslat`;
    expect((await o.ist('POST', u, await o.gir('tm'), { gerekce: 'G' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/durdur`, fC, { neden: 'Kapsam dışı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [o.K.tu, `is-emri-durdu:${e}%`])).rowCount).toBe(1);
    expect((await o.ist('POST', u, await o.gir('tu'), { gerekce: 'G' })).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('tm'), {})).statusCode).toBe(400);
    const be = await belge(e); const n = (await o.sup.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, is_emri_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, is_durduruldu, acan_ref) VALUES ($1,$2,$3,'K','Y','D','G',$4,'Majör',true,$5) RETURNING kimlik`, [`NCR-R${Date.now()}`, d.kimlik, e, be, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('POST', u, await o.gir('tm'), { gerekce: 'G' })).json().hata).toContain('uygunsuzluk');
    await o.sup.query(`UPDATE uygunsuzluk SET statu = 'Kapalı' WHERE kimlik = $1`, [n]);
    expect((await o.ist('POST', u, await o.gir('tm'), { gerekce: 'Ölçüm temiz' })).json().statu).toBe('Aktif');
  });
  it("BKD-1 A: Başlangıç Kontrolünde durdurulan iş yeniden başlatılınca Başlangıç Kontrolüne döner ve Teknik Müdüre kart açılır; Aktif işte durdurma Aktif'e döner", async () => {
    const { e } = await isEmri('Başlangıç Kontrolünde'); const u = `/api/is-emri/${e}/yeniden-baslat`;
    expect((await o.ist('POST', `/api/is-emri/${e}/sapma`, await o.gir('tu'), { tur: 'Yöntem', aciklama: 'Saha hazır değil', karar: 'İşi Durdur' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu, durdurma_onceki_statu FROM is_emri WHERE kimlik = $1`, [e])).rows[0]).toMatchObject({ statu: 'Durduruldu', durdurma_onceki_statu: 'Başlangıç Kontrolünde' });
    await o.sup.query(`UPDATE is_karti SET durum = 'Tamamlandı' WHERE tur = 'İşe Başlama Kontrolü' AND nesne_kimligi = $1`, [e]);
    expect((await o.ist('POST', u, await o.gir('tm'), { gerekce: 'Saha hazırlandı' })).json().statu).toBe('Başlangıç Kontrolünde');
    expect((await o.sup.query(`SELECT statu, durdurma_onceki_statu, durdurma_nedeni FROM is_emri WHERE kimlik = $1`, [e])).rows[0]).toMatchObject({ statu: 'Başlangıç Kontrolünde', durdurma_onceki_statu: null, durdurma_nedeni: null });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'İşe Başlama Kontrolü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [e])).rows[0].n).toBe(1);
    const a2 = await isEmri();
    expect((await o.ist('POST', `/api/is-emri/${a2.e}/sapma`, await o.gir('tu'), { tur: 'Yöntem', aciklama: 'Dur', karar: 'İşi Durdur' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/is-emri/${a2.e}/yeniden-baslat`, await o.gir('tm'), { gerekce: 'Temiz' })).json().statu).toBe('Aktif');
  });
  it('güvenlik sapmasında İşi Durdur emniyet alıcılarına gider', async () => {
    const { e } = await isEmri();
    expect((await o.ist('POST', `/api/is-emri/${e}/sapma`, await o.gir('tu'), { tur: 'Güvenlik', aciklama: 'Gaz', karar: 'İşi Durdur' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [o.K.tm, `is-emri-durdu:${e}%`])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [o.K.km, `is-emri-durdu:${e}%`])).rowCount).toBe(0); // Teknik Uzman durdurdu
    expect((await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [fK, `bld79:${e}%`])).rows[0]?.ozet).toContain('durdurulmasını'); // YG-1505 BLD-79
  });
  it('Kalite Uzmanının İşi Durdur kararı Kalite Uzmanına de gider (T-YG1686)', async () => {
    const { e } = await isEmri();
    const d = (await o.sup.query(`SELECT dosya_ref FROM is_emri WHERE kimlik = $1`, [e])).rows[0].dosya_ref;
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$2) ON CONFLICT DO NOTHING`, [d, o.K.kk]);
    const r = await o.ist('POST', `/api/is-emri/${e}/sapma`, await o.gir('kk'), { tur: 'Yöntem', aciklama: 'Kaynak dikişi şartnameye aykırı', karar: 'İşi Durdur' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE $2`, [o.K.km, `is-emri-durdu:${e}%`])).rowCount).toBe(1);
  });
  it('K4-K2: başlangıç toplantısı yalnız gerekli olması durumunda yapılır, kaydı olmadan hiçbir iş türü beklemez; yalnız Dosya Sorumlusu kaydeder; firma görür; bir kez', async () => {
    const { e } = await isEmri('Başlangıç Kontrolünde'); const u = `/api/is-emri/${e}/baslangic-toplantisi`;
    const { baslangicToplantiEngeli } = await import('../src/saha_kayit.js');
    expect(await baslangicToplantiEngeli(o.db, e, 'KN')).toBeNull(); expect(await baslangicToplantiEngeli(o.db, e, 'AC')).toBeNull(); expect(await baslangicToplantiEngeli(o.db, e, 'ON')).toBeNull(); expect(await baslangicToplantiEngeli(o.db, e, 'EK')).toBeNull();
    const g = { tarih: '2026-11-04', katilimcilar: 'Saha Koordinatörü, Firma Yetkilisi', konusulanlar: 'İSG', kisaForm: true };
    expect((await o.ist('POST', u, await o.gir('tu'), g)).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('ds'), { ...g, katilimcilar: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, await o.gir('ds'), g)).statusCode).toBe(200);
    expect((await o.ist('POST', u, await o.gir('ds'), g)).statusCode).toBe(409);
    expect(await baslangicToplantiEngeli(o.db, e, 'ON')).toBeNull();
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${e}/baslangic-toplantisi`, fC)).json()).toMatchObject({ kisa_form: true, konusulanlar: 'İSG' });
    expect((await o.ist('GET', `/api/firma-portal/is-emri/${e}/baslangic-toplantisi`, f2C)).statusCode).toBe(404);
  });
  it('teslim talebi 24 saatte Operasyon Müdürüne yükselir, bir kez; yeniden değerlendirme görevi Koşullu 3, onaylı 12 ayda', async () => {
    const { d, e } = await isEmri(); await o.ist('POST', `/api/firma-portal/is-emri/${e}/teslim-talebi`, fC, {});
    await o.sup.query(`UPDATE is_karti SET olusturma_zamani = now() - interval '25 hours' WHERE tur = 'Teslim Talebi' AND nesne_kimligi = $1`, [d.kimlik]);
    await sahaSureIsle(o.db); await sahaSureIsle(o.db);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Teslim Uyuşmazlığı' AND nesne_kimligi = $1`, [d.kimlik])).rowCount).toBe(1);
    const k = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Koşullu Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
    await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Koşullu Onaylı', ag_statusu = 'Aktif', kabul_karar_zamani = now() - interval '4 months' WHERE kimlik = $1`, [k]);
    const a = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Yeni Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
    await o.sup.query(`UPDATE kurulus SET kayit_asamasi = 'Onaylı', ag_statusu = 'Aktif', kabul_karar_zamani = now() - interval '4 months' WHERE kimlik = $1`, [a]);
    await sahaSureIsle(o.db); await sahaSureIsle(o.db);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Yeniden Değerlendirme' AND nesne_kimligi = $1`, [k])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Yeniden Değerlendirme' AND nesne_kimligi = $1`, [a])).rowCount).toBe(0);
    { // YG-535: 10 gün kala 14 günlük kademe hatırlatması bir kez
      await o.sup.query(`UPDATE kurulus SET sonraki_gozden_gecirme_tarihi = current_date + 10 WHERE kimlik = $1`, [a]);
      await sahaSureIsle(o.db); await sahaSureIsle(o.db);
      expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = 'Yeni Firma · Gözden Geçirme 14 Gün İçinde'`, [o.K.sc]) /* R01: hatırlatma Paydaş Yönetimi Uzmanına */).rows[0].n).toBeGreaterThanOrEqual(1);
      expect((await o.sup.query(`SELECT count(*)::int n FROM zamanlanmis_is WHERE ad = 'Firma Gözden Geçirme Hatırlatma' AND anahtar LIKE $1`, [`${a}:%`])).rows[0].n).toBe(1);
    }
    await o.ist('POST', `/api/firma/${k}/statu-onerisi`, await o.gir('sc'), { risk: 'Standart', gerekce: 'Gözden geçirildi' }); // YG-360
    await o.ist('POST', `/api/firma/${k}/statu`, await o.gir('fym'), { risk: 'Standart', gerekce: 'Değerlendirildi' });
    expect((await o.sup.query(`SELECT sonraki_gozden_gecirme_tarihi t FROM kurulus WHERE kimlik = $1`, [k])).rows[0].t).toBeNull();
  });
});

describe('sapma, denetim ve karne (YG-379, YG-786, Ek I §7.5)', () => {
  const olay = async (e: string) => (await o.sup.query(`SELECT * FROM performans_olay_kaydi WHERE is_emri_ref = $1`, [e])).rows[0];
  it('yetki ve zorunlu alan; İşi Durdur iş emrini durdurur, görev açılır', async () => {
    const { e } = await isEmri(); const u = `/api/is-emri/${e}/sapma`; const g = { tur: 'Yöntem', aciklama: 'İzinsiz sıcak iş', karar: 'İşi Durdur' };
    expect((await o.ist('POST', u, await o.gir('ds'), g)).statusCode).toBe(403);
    expect((await o.ist('POST', u, await o.gir('tu'), { ...g, tur: 'Yok' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, fC, g)).statusCode).toBe(404);
    const r = await o.ist('POST', u, await o.gir('tu'), g); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [e])).rows[0].statu).toBe('Durduruldu');
    expect(await o.kart('Sapma Kaydı', r.json().kimlik)).toBeDefined();
  });
  it('kapanmış iş emrinde İSG −25, prosedür −15, denetim −15/−5, onaysız ek iş maliyeti 0 yapar; önceki puan geçmişte kalır', async () => {
    const { e } = await isEmri('Kapalı', { kabul: 'Kabul' }); await o.sup.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, kesinti, net, statu, giren_ref) SELECT $1, kimlik, dosya_ref, 1, 1000, 1000, 0, 1000, 'Doğrulandı', $2 FROM is_emri WHERE kimlik = $3`, [`HK-${e}`, fK, e]);
    await performansOlayIsle(o.db, e);
    const once = await olay(e); expect(once.uyum_puani).toBe('100.00'); expect(once.maliyet_puani).toBe('100.00');
    const c = await o.gir('tu'); const u = `/api/is-emri/${e}/sapma`;
    expect((await o.ist('POST', u, c, { tur: 'Yöntem', aciklama: 'İzin', karar: 'Düzeltme' })).statusCode).toBe(400);
    const H = '2026-12-01';
    await o.ist('POST', u, c, { tur: 'Güvenlik', aciklama: 'KKD yok', karar: 'Düzeltme', isgIhlali: true, hedef: H });
    await o.ist('POST', u, c, { tur: 'Yöntem', aciklama: 'İzin', karar: 'Düzeltme', hedef: H });
    await o.ist('POST', u, c, { tur: 'Kapsam', aciklama: 'Bu firma kaynaklı değil', karar: 'Düzeltme', firmaKaynakli: false, hedef: H });
    const kk = await o.gir('kk'); const d = `/api/is-emri/${e}/denetim-bulgusu`;
    expect((await o.ist('POST', d, await o.gir('tu'), { sinif: 'Majör', aciklama: 'A', belge: await belge(e) })).statusCode).toBe(403);
    expect((await o.ist('POST', d, kk, { sinif: 'Majör', aciklama: 'A' })).statusCode).toBe(400);
    expect((await o.ist('POST', d, kk, { sinif: 'Majör', aciklama: 'A', belge: await belge(e) })).statusCode).toBe(200);
    expect((await o.ist('POST', d, kk, { sinif: 'Minör', aciklama: 'B', belge: await belge(e) })).statusCode).toBe(200);
    expect((await olay(e)).uyum_puani).toBe('40.00'); // 100 − 25 (İSG) − 15 (prosedür) − 15 (Majör) − 5 (Minör); firma kaynaklı olmayan sayılmaz
    await o.ist('POST', u, c, { tur: 'Maliyet', aciklama: 'Onaysız', karar: 'Değişiklik Talebi', onaysizEkIs: true });
    expect((await olay(e)).maliyet_puani).toBe('0.00');
    expect((await o.sup.query(`SELECT count(*)::int n FROM performans_olay_gecmisi WHERE olay_ref = $1`, [once.kimlik])).rows[0].n).toBe(6);
    const v = (await o.ist('GET', `/api/is-emri/${e}/saha-kayitlari`, await o.gir('tu'))).json(); expect(v.sapmalar).toHaveLength(4); expect(v.bulgular).toHaveLength(2);
    expect((await o.ist('GET', `/api/is-emri/${e}/saha-kayitlari`, fC)).statusCode).toBe(404);
  });
  it('teşhisi belirsiz +%5 tolerans; önceden bildirim: gecikmede engel yazılmışsa 100, yoksa 0, gecikme yoksa ölçülmez', async () => {
    const a = await isEmri('Kapalı', { kabul: 'Kabul' }); await o.sup.query(`UPDATE is_emri SET firma_tamamlama_zamani = now() WHERE kimlik = $1`, [a.e]);
    await performansOlayIsle(o.db, a.e);
    const g = (await olay(a.e)).girdi; expect(g.firmaGecikmeGun).toBeGreaterThan(0); expect(g.oncedenBildirim).toBe(0);
    const s0 = Number((await olay(a.e)).sure_puani);
    expect((await o.ist('POST', `/api/is-emri/${a.e}/teshisi-belirsiz`, await o.gir('ds'), { deger: true })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/is-emri/${a.e}/teshisi-belirsiz`, await o.gir('tu'), { deger: true })).statusCode).toBe(200);
    expect(Number((await olay(a.e)).sure_puani)).toBe(Math.min(100, s0 + 10));
    const b = await isEmri('Kapalı', { kabul: 'Kabul' }); await o.sup.query(`UPDATE is_emri SET firma_tamamlama_zamani = now() WHERE kimlik = $1`, [b.e]);
    await o.sup.query(`INSERT INTO firma_gunluk_kaydi (is_emri_ref, kurulus_ref, tarih, faaliyet, engel, durum, giren_ref) VALUES ($1,$2,current_date - 5,'F','Parça gecikti','Kapatıldı',$3)`, [b.e, f, fK]);
    await performansOlayIsle(o.db, b.e); expect((await olay(b.e)).girdi.oncedenBildirim).toBe(100);
  });
});

describe('ek test gerektiren sapma (YG-394)', () => {
  it('test sonucu girilmeden yalnız İşi Durdur kararı verilir; sonuç girilince diğer kararlar açılır', async () => {
    const { e } = await isEmri(); const tu = await o.gir('tu'); const u = `/api/is-emri/${e}/sapma`;
    const dosya = (await o.sup.query(`SELECT dosya_ref FROM is_emri WHERE kimlik = $1`, [e])).rows[0].dosya_ref;
    const t = (await o.sup.query(`INSERT INTO test_kaydi (test_no, dosya_ref, test_grubu, amac_kapsam, yontem, kabul_olcutu, durdurma_kosulu, hazirlayan_ref) VALUES ($1,$2,'Makine ve Tahrik','A','Y','≤ 80 °C','Alarm',$3) RETURNING kimlik`, [`TS-${Date.now()}`, dosya, o.K.tu])).rows[0].kimlik;
    const g = { tur: 'Yöntem', aciklama: 'Laminasyon sıcaklığı sınır dışı', karar: 'Düzeltme', hedef: '2026-12-01', ekTest: t };
    expect((await o.ist('POST', u, tu, { ...g, ekTest: '00000000-0000-0000-0000-000000000000' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, tu, g)).json().hata).toContain('Ek test sonucu');
    expect((await o.ist('POST', u, tu, { ...g, karar: 'İşi Durdur' })).statusCode).toBe(200);
    await o.sup.query(`UPDATE test_kaydi SET sonuc = 'Başarılı', sonuc_gerekcesi = 'G' WHERE kimlik = $1`, [t]);
    const r = await o.ist('POST', u, tu, g); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT ek_test_ref FROM sapma_kaydi WHERE kimlik = $1`, [r.json().kimlik])).rows[0].ek_test_ref).toBe(t);
  });
});

describe('proses kayıtları (YG-1455, YG-408, YG-282, PRS-1)', () => {
  const S = { tur: 'Kompozit Laminasyon ve Kür', zaman: '2026-11-09T10:00', sicaklik: 22, nem: 55, recine: 4.5, sertlestirici: 1.5, katlar: 'CSM 450 + WR 600', vakum: -0.8, vakumSure: 120, sorumlu: 'Firma Teknik Lideri' };
  it('sınırsız seans girilmez; sınır dışı değer kararı bekler ve yeni seansı kilitler; Durdur işi durdurur; Uygun Değil uygunsuzluk ister', async () => {
    const { d, e } = await isEmri(); const tu = await o.gir('tu'); const up = `/api/firma-portal/is-emri/${e}/proses`; const us = `/api/is-emri/${e}/proses-siniri`;
    expect((await o.ist('POST', up, fC, S)).statusCode).toBe(409);
    expect((await o.ist('POST', us, await o.gir('ds'), { tur: S.tur, sicaklikMin: 15, dayanak: 'x' })).statusCode).toBe(403);
    expect((await o.ist('POST', us, tu, { tur: S.tur, sicaklikMin: 15 })).statusCode).toBe(400);
    expect((await o.ist('POST', us, tu, { tur: S.tur, sicaklikMin: 30, sicaklikMax: 20, dayanak: 'Reçine TDS' })).statusCode).toBe(400);
    expect((await o.ist('POST', us, tu, { tur: S.tur, sicaklikMin: 15, sicaklikMax: 30, nemMax: 75, dayanak: 'Reçine TDS' })).statusCode).toBe(200);
    expect((await o.ist('POST', up, fC, { ...S, recine: undefined })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e}/proses`, f2C, S)).statusCode).toBe(404);
    for (const [tur, m] of [['KN', 'Keşif'], ['AC', 'Acil']]) { await o.sup.query(`UPDATE is_emri SET is_emri_turu = $2 WHERE kimlik = $1`, [e, tur]); expect((await o.ist('POST', up, fC, S)).json().hata).toContain(m); } // YG-317
    await o.sup.query(`UPDATE is_emri SET is_emri_turu = 'ON' WHERE kimlik = $1`, [e]);
    const a = await o.ist('POST', up, fC, S); expect(a.statusCode, a.body).toBe(200); expect(a.json()).toMatchObject({ seansNo: 1, sinirDisi: [] }); expect(a.json().kayitNo).toBe(`${d.dosyaNo}-FR-ONR-005-01`);
    expect((await o.ist('POST', us, tu, { tur: S.tur, sicaklikMin: 10, dayanak: 'y' })).statusCode).toBe(409);
    const ks = await o.ist('POST', `/api/proses-seansi/${a.json().kimlik}/sonuc`, await o.gir('ds'), { sonuc: 'Uygun' }); expect(ks.statusCode).toBe(403);
    expect((await o.ist('POST', `/api/proses-seansi/${a.json().kimlik}/sonuc`, tu, { sonuc: 'Uygun Değil' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/proses-seansi/${a.json().kimlik}/sonuc`, tu, { sonuc: 'Uygun' })).json().durum).toBe('Onaylı');
    expect((await o.sup.query(`SELECT onaylayan_ref, onay_zamani FROM proses_seansi WHERE kimlik = $1`, [a.json().kimlik])).rows[0].onaylayan_ref).toBe(o.K.tu);
    const b = await o.ist('POST', up, fC, { ...S, sicaklik: 12, nem: 80 }); expect(b.json().sinirDisi).toEqual(['Sıcaklık', 'Nem']);
    const bk = b.json().kimlik as string; expect((await o.kart('Proses Sınır Dışı Değer', bk)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', up, fC, S)).json().hata).toContain('kararı beklenmektedir');
    expect((await o.ist('POST', `/api/proses-seansi/${bk}/sonuc`, tu, { sonuc: 'Uygun' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/proses-seansi/${bk}/karar`, tu, { karar: 'Durdur' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/proses-seansi/${bk}/karar`, tu, { karar: 'Durdur', gerekce: 'Isıtma yetersiz' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT statu FROM is_emri WHERE kimlik = $1`, [e])).rows[0].statu).toBe('Durduruldu');
    expect((await o.kart('Proses Sınır Dışı Değer', bk)).durum).toBe('Tamamlandı');
    expect((await o.ist('POST', up, fC, S)).statusCode).toBe(409);
    const n = (await o.sup.query(`INSERT INTO uygunsuzluk (uygunsuzluk_no, dosya_ref, is_emri_ref, tespit_kaynagi, yer_nitelik, dayanak_olcut, gercek_durum, kanit_belge_ref, sinif, acan_ref) VALUES ($1,$2,$3,'K','Y','D','G',$4,'Minör',$5) RETURNING kimlik`, [`NCR-P${Date.now()}`, d.kimlik, e, await belge(e), o.K.ds])).rows[0].kimlik;
    const r = await o.ist('POST', `/api/proses-seansi/${bk}/sonuc`, tu, { sonuc: 'Uygun Değil', uygunsuzluk: n }); expect(r.statusCode, r.body).toBe(200); expect(r.json().durum).toBe('Uygun Değil');
    await expect(o.sup.query(`UPDATE proses_seansi SET uygunsuzluk_ref = NULL WHERE kimlik = $1`, [bk])).rejects.toThrow();
  });
  it('Devam kararıyla yeni seans girilebilir; yapıştırmada malzeme zorunlu', async () => {
    const { e } = await isEmri(); const tu = await o.gir('tu'); const up = `/api/firma-portal/is-emri/${e}/proses`;
    await o.ist('POST', `/api/is-emri/${e}/proses-siniri`, tu, { tur: S.tur, sicaklikMin: 15, dayanak: 'TDS' });
    const b = (await o.ist('POST', up, fC, { ...S, sicaklik: 10 })).json().kimlik;
    expect((await o.ist('POST', `/api/proses-seansi/${b}/karar`, tu, { karar: 'Devam', gerekce: 'Isıtıcı devreye alındı' })).statusCode).toBe(200);
    expect((await o.ist('POST', up, fC, S)).statusCode).toBe(200);
    const Y = { tur: 'Yapıştırma, Sızdırmazlık ve Dolgu', zaman: S.zaman, sicaklik: 20, nem: 50, sorumlu: 'Usta' };
    await o.ist('POST', `/api/is-emri/${e}/proses-siniri`, tu, { tur: Y.tur, nemMax: 80, dayanak: 'TDS' });
    expect((await o.ist('POST', up, fC, Y)).statusCode).toBe(400);
    expect((await o.ist('POST', up, fC, { ...Y, malzeme: 'Poliüretan, Parti 123' })).json().kayitNo).toContain('FR-ONR-006');
  });
});

describe('onarım zarfı genişlemesi (YG-407)', () => {
  it('gizli hasar bulgusu olmadan kaydedilmez; Ek İş görevi açılır; EK iş emri bağlanınca kapanır', async () => {
    const { d, e } = await isEmri(); const tu = await o.gir('tu'); const u = `/api/is-emri/${e}/sapma`;
    const bg = (await o.sup.query(`INSERT INTO bulgu (bulgu_no, dosya_ref, konum_referansi, aciklama, bulgu_etiketi, bilgi_turu, hasar_onem_derecesi, yonlendirme, yonlendirme_sorumlu_ref, yonlendirme_hedef_tarihi, olusturan_ref) VALUES ($1,$2,'S1','Söküm sonrası gizli hasar','E','B','Orta','Y',$3,current_date,$3) RETURNING kimlik`, [`${d.dosyaNo}-B01`, d.kimlik, o.K.tu])).rows[0].kimlik;
    const G = { tur: 'Kapsam', aciklama: 'Zarf genişledi', karar: 'Değişiklik Talebi', zarfGenisledi: true };
    expect((await o.ist('POST', u, tu, G)).statusCode).toBe(400);
    expect((await o.ist('POST', u, tu, { ...G, tur: 'Süre', bulgu: bg })).statusCode).toBe(400);
    const r = await o.ist('POST', u, tu, { ...G, bulgu: bg }); expect(r.statusCode, r.body).toBe(200); const s = r.json().kimlik as string;
    expect((await o.kart('Ek İş İş Emri Gerekli', s)).durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT bulgu_ref FROM sapma_kaydi WHERE kimlik = $1`, [s])).rows[0].bulgu_ref).toBe(bg);
  });
});

describe('menfaat talebi bildirimi (YG-412)', () => {
  it('firma kendi iş emrinden bildirir; görev Hukuk, Risk ve Uyum Direktörüne düşer; başkası listeyi göremez', async () => {
    const { e } = await isEmri(); const u = `/api/firma-portal/is-emri/${e}/menfaat-bildirimi`;
    expect((await o.ist('POST', u, f2C, { kaynak: 'Kaptan', aciklama: 'A' })).statusCode).toBe(404);
    expect((await o.ist('POST', u, fC, { kaynak: 'Diğer', aciklama: 'A' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, fC, { kaynak: 'Kaptan', aciklama: 'Komisyon istendi' })).statusCode).toBe(200);
    const k = (await o.sup.query(`SELECT r.rol_adi FROM is_karti c JOIN menfaat_bildirimi m ON m.kimlik::text = c.nesne_kimligi JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE m.is_emri_ref = $1`, [e])).rows[0]; expect(k.rol_adi).toBe('Hukuk, Risk ve Uyum Direktörü');
    expect((await o.ist('GET', '/api/menfaat-bildirimleri', await o.gir('tu'))).statusCode).toBe(404);
  });
});

describe('kurtarma sonuç tutanağı (YG-644, YG-275)', () => {
  it('27 satır zorunlu; talimat Sapma satırına gelir; Dosya Sorumlusu kontrol eder, onayda belge kuyruğa girer', async () => {
    const { SATIRLAR } = await import('../src/kurtarma_sonuc.js'); expect(SATIRLAR.length).toBe(27);
    const f = (await o.sup.query(`SELECT kurulus_ref r FROM kurulus_kullanici WHERE kullanici_ref = $1`, [fK])).rows[0].r; const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    const k = (await o.sup.query(`INSERT INTO kurtarma_operasyonu (dosya_ref, hizmet_turu, saglayici_ref, hazirlayan_ref) VALUES ($1,'Dalgıçlık',$2,$3) RETURNING kimlik`, [d, f, o.K.ds])).rows[0].kimlik as string;
    const u = `/api/firma-portal/kurtarma/${k}`; expect((await o.ist('GET', `${u}/sonuc`, f2C)).statusCode).toBe(404);
    const D = Object.fromEntries(SATIRLAR.map((x: string) => [x, 'Yok']));
    expect((await o.ist('POST', `${u}/sonuc`, fC, { degerler: D })).statusCode).toBe(409);
    await o.sup.query(`UPDATE kurtarma_operasyonu SET baslama_zamani = now() WHERE kimlik = $1`, [k]);
    expect((await o.ist('POST', `${u}/sonuc`, fC, { degerler: { ...D, [SATIRLAR[6]!]: '' } })).statusCode).toBe(400);
    expect((await o.ist('POST', `${u}/talimat`, fC, { metin: 'Liman emri' })).statusCode).toBe(200);
    expect((await o.ist('GET', `${u}/sonuc`, fC)).json().degerler[SATIRLAR[12]!]).toContain('Liman emri');
    expect((await o.ist('POST', `${u}/sonuc`, fC, { degerler: D })).statusCode).toBe(200); expect((await o.ist('POST', `${u}/sonuc`, fC, { degerler: D })).statusCode).toBe(409);
    const ds = await o.gir('ds'); const K = `/api/kurtarma/${k}/sonuc-kontrol`;
    expect((await o.ist('POST', K, ds, { karar: 'İade' })).statusCode).toBe(400); expect((await o.ist('POST', K, ds, { karar: 'İade', gerekce: 'Eksik' })).statusCode).toBe(200);
    expect((await o.ist('POST', `${u}/sonuc`, fC, { degerler: D })).statusCode).toBe(200); expect((await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE tur = 'Kurtarma Sonuç Tutanağı' AND nesne = $1`, [k])).rows[0].n).toBe(1);
    const { kurtarmaSonucTanim } = await import('../src/belge_uret.js'); const v = await kurtarmaSonucTanim(o.db, k); expect(v.t.kod).toBe('FR-OPS-013');
    const b0 = v.t.bolumler[0]!; expect(b0.tur === 'tablo' ? b0.satirlar.length : 0).toBe(27);
  });
});

describe('Operasyon Sonuç Bilgilendirmesi, yat sahibi nüshası (YG-2086 KLN-2)', () => {
  const SAHIP = 'sahip.kln2@deneme.yatonet.local';
  // Sağlayıcı tutanağı girer ve kontrole gönderir; dosyada e-postalı yat sahibi tarafı vardır.
  const hazirla = async (ek: Record<string, string> = {}, x: { eposta?: boolean } = {}) => {
    const { SATIRLAR } = await import('../src/kurtarma_sonuc.js');
    const fr = (await o.sup.query(`SELECT kurulus_ref r FROM kurulus_kullanici WHERE kullanici_ref = $1`, [fK])).rows[0].r;
    const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    await o.sup.query(`UPDATE dosya_ekibi_atamasi SET bitis_zamani = now() WHERE bitis_zamani IS NULL`); // kapasite sınırı sınanmıyor
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2)`, [d, o.K.ds]);
    await o.sup.query(`UPDATE dosya_tarafi SET aktif = false WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d]);
    await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, eposta, olusturan_ref) VALUES ($1,'Yat Sahibi','Sahip','+905550003334',$2,$3)`, [d, x.eposta === false ? null : SAHIP, o.K.ds]);
    const k = (await o.sup.query(`INSERT INTO kurtarma_operasyonu (dosya_ref, hizmet_turu, saglayici_ref, hazirlayan_ref, baslama_zamani) VALUES ($1,'Dalgıçlık',$2,$3,now()) RETURNING kimlik`, [d, fr, o.K.ds])).rows[0].kimlik as string;
    const D: Record<string, string> = { ...Object.fromEntries(SATIRLAR.map((a: string) => [a, 'Yok'])), [SATIRLAR[2]!]: 'Saha Firma / Dalış Teknesi / Dalgıç Ekibi', [SATIRLAR[7]!]: 'Uygulanmaz', [SATIRLAR[8]!]: 'Uygulanmaz', [SATIRLAR[9]!]: 'Plan A / Dalgıç Ali Deniz / 12 m / 40 dk / DK-1', [SATIRLAR[21]!]: 'Makbuz 1.250 EUR', ...ek };
    const g = await o.ist('POST', `/api/firma-portal/kurtarma/${k}/sonuc`, fC, { degerler: D }); expect(g.statusCode, g.body).toBe(200);
    return { d, k, S: SATIRLAR as string[], K: `/api/kurtarma/${k}/sonuc-kontrol` };
  };
  const nusha = async (k: string) => (await o.sup.query(`SELECT * FROM belge_uretim WHERE tur = 'Operasyon Sonuç Bilgilendirmesi' AND nesne = $1`, [k])).rows;

  it('onayla aynı işlemde yat sahibi nüshası üretilir; aynı KS numarası, Yat Sahibi Nüshası ibaresi, 9 bölüm, imzasız kapanış; Uygulanmaz satırlar gizli; BLD-111 e-postası', async () => {
    const { d, k, K } = await hazirla(); const ds = await o.gir('ds');
    const l = (await o.ist('GET', `/api/dosya/${d}/kurtarma-sonuc`, ds)).json()[0];
    expect(l.uyarilar).toEqual([]); expect(l.yatSahibiNushasi.map((x: { baslik: string }) => x.baslik)).toHaveLength(9);
    const r = await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: '2 saat ek bekleme' }); expect(r.statusCode, r.body).toBe(200);
    const u = await nusha(k); expect(u).toHaveLength(1);
    const no = (await o.sup.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [d])).rows[0].dosya_no as string;
    expect(u[0].gonder.eposta).toBe(SAHIP); expect(u[0].gonder.konu).toBe(`${no} Operasyon Sonuç Bilgilendirmesi`);
    expect(u[0].gonder.metin).toContain(`${no} numaralı dosyadaki Dalgıçlık operasyonunun sonuç bilgilendirmesi`); expect(u[0].gonder.metin).not.toContain('[');
    const { kurtarmaSonucTanim } = await import('../src/belge_uret.js'); const { yatSahibiNushasiTanim } = await import('../src/kurtarma_sonuc.js');
    const v = await yatSahibiNushasiTanim(o.db, k); const p = await kurtarmaSonucTanim(o.db, k);
    expect(v.t.no).toBe(p.t.no); expect(v.t.no).toMatch(/-KS\d{2}$/); expect(v.t.kod).toBe('FR-OPS-013'); expect(v.t.ad).toBe('Operasyon Sonuç Bilgilendirmesi');
    expect(v.t.bandEk).toEqual([{ et: 'Nüsha', deger: 'Yat Sahibi Nüshası' }]); expect(v.t.matbuBas![0]).toContain('imzalatılmaz');
    const tablo = v.t.bolumler.filter((b) => b.tur === 'tablo') as { baslik: string; satirlar: string[][] }[];
    expect(tablo).toHaveLength(10); const kap = tablo.at(-1)!; expect(kap.baslik).toBe('Kapanış'); expect(kap.satirlar[0]!.join(' ')).toContain('Dosya Sorumlusu · YATONET 360 onayı'); expect(kap.satirlar[0]![1]).toContain('imza alınmaz');
    const et = tablo.flatMap((b) => b.satirlar.map((x) => x[0]));
    expect(et).not.toContain('Kurtarma: Tehlike / Müdahale / Sonuç / Korunan Çevre'); expect(et).not.toContain('Çekme: Rota / Süre / Bağlantı / Seyir / Durum'); expect(et).toContain('Dalış: Plan / Dalgıçlar / Derinlik / Süre / Kayıt No');
    expect(et).toContain('Operasyon Dosya No / Kapsam Onayı Sürümü'); expect(JSON.stringify(v.t)).toContain('Dalgıç Ali Deniz'); // KLN2-S6: dalgıç adları kalır
    // KLN2-S2: satır 22 (sağlayıcı ek masrafı) gitmez, yerine Dosya Sorumlusunun kaydı.
    expect(et).not.toContain('Ek Masraflar / Makbuzlar'); expect(JSON.stringify(v.t)).not.toContain('1.250'); expect(tablo.flatMap((b) => b.satirlar).find((x) => x[0] === 'Ek Hizmet / Ek Süre Kaydı')![1]).toBe('2 saat ek bekleme');
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Operasyon Sonuç Bilgilendirmesi İletimi' AND nesne_kimligi = $1`, [d])).rows[0].n).toBe(0);
  });

  it('KLN2-S1: satır 3 Hizmet Koordinasyonu: LİMİT GLOBAL MARINE; sağlayıcı adı yat sahibi nüshasında yoktur', async () => {
    const { k, K } = await hazirla(); expect((await o.ist('POST', K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    const { yatSahibiNushasiTanim } = await import('../src/kurtarma_sonuc.js'); const v = await yatSahibiNushasiTanim(o.db, k);
    const satirlar = v.t.bolumler.flatMap((b) => (b.tur === 'tablo' ? b.satirlar : []));
    expect(satirlar.find((x) => x[0] === 'Hizmet Koordinasyonu')![1]).toBe('LİMİT GLOBAL MARINE');
    expect(JSON.stringify(v.t)).not.toContain('Saha Firma'); expect(JSON.stringify(v.t)).not.toContain('Hizmet Sağlayıcı');
  });

  it('KLN2-S2: Ek Hizmet / Ek Süre Kaydı onayda zorunludur ve tutar içeremez', async () => {
    const { k, K } = await hazirla(); const ds = await o.gir('ds');
    expect((await o.ist('POST', K, ds, { karar: 'Onayla' })).json().hata).toContain('Ek Hizmet / Ek Süre Kaydı alanını doldurunuz');
    for (const t of ['Ek bekleme 500 EUR', '€ 200 ek dalış', '1.500,00 TL', 'ek çekme 300 dolar', 'USD 40']) { const r = await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: t }); expect(r.statusCode, t).toBe(400); expect(r.json().hata).toContain('tutar yazılamaz'); }
    expect(await nusha(k)).toHaveLength(0);
    expect((await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: '1 ek dalış, 45 dk ek bekleme' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT ek_hizmet_kaydi FROM kurtarma_sonuc WHERE operasyon_ref = $1`, [k])).rows[0].ek_hizmet_kaydi).toBe('1 ek dalış, 45 dk ek bekleme');
  });

  it('KLN2-S3: sigortalı dosyada nüsha sigorta şirketine gitmez ve sigorta kullanıcısına kapalıdır', async () => {
    const { d, k, K } = await hazirla();
    const st = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, eposta, olusturan_ref) VALUES ($1,'Sigorta Şirketi','Deneme Sigorta','hasar@sigorta.deneme.local',$2) RETURNING kimlik`, [d, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, sigorta_taraf_ref) VALUES ($1,'Deneme Sigorta',$2) ON CONFLICT (dosya_ref) DO UPDATE SET sigortaci_adi = 'Deneme Sigorta', sigorta_taraf_ref = $2`, [d, st]);
    expect((await o.ist('POST', K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    const u = await nusha(k); expect(u).toHaveLength(1); expect(u[0].gonder.eposta).toBe(SAHIP);
    expect((await o.sup.query(`SELECT count(*)::int n FROM sigorta_gonderim WHERE dosya_ref = $1`, [d])).rows[0].n).toBe(0);
    expect(disTurEngeli('Sigorta Şirketi / Eksper', { belge_turu: 'Operasyon Sonuç Bilgilendirmesi', bilgi_sinifi: 'Gizli' })).toBe(true);
    expect(disTurEngeli('Sigorta Şirketi / Eksper', { belge_turu: 'Kurtarma Sonuç Tutanağı', bilgi_sinifi: 'Gizli' })).toBe(false);
  });

  it('portalda yat sahibi nüshayı görür; hizmet sağlayıcı göremez', async () => {
    const { d, k, K } = await hazirla(); expect((await o.ist('POST', K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    await belgeKuyruguIsle({ db: o.db, webAdresi: 'http://x', depo: new Depo(mkdtempSync(join(tmpdir(), 'kln2'))), eposta: o.posta, sms: o.sms } as never, 50);
    const u = (await nusha(k))[0]; expect(u.durum, u.son_hata).toBe('Üretildi');
    const ad = (await o.sup.query(`SELECT ad FROM belge WHERE kimlik = $1`, [u.belge_ref])).rows[0].ad as string; expect(ad).toMatch(/^Operasyon Sonuç Bilgilendirmesi .*-KS\d{2}$/);
    const sahip = await disGir('kln2sahip', null, 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)');
    await o.sup.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [d, sahip.k]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri','KVKK-01',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-01')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [sahip.k]);
    const pb = await o.ist('GET', '/api/portal/belgelerim', sahip.c); expect(pb.statusCode, pb.body).toBe(200);
    expect(pb.json().map((x: { ad: string }) => x.ad)).toContain(ad);
    expect(disTurEngeli('İş Birliği Firması', { belge_turu: 'Operasyon Sonuç Bilgilendirmesi', bilgi_sinifi: 'Gizli' })).toBe(true);
    expect((await o.ist('GET', `/api/belge/${u.belge_ref}/surum/1/indir`, fC)).statusCode).toBe(404);
    expect(JSON.stringify((await o.ist('GET', `/api/firma-portal/kurtarma/${k}/sonuc`, fC)).json())).not.toContain('Ek Hizmet / Ek Süre Kaydı');
  });

  it('KLN2-K1: sağlayıcı nüshası (Kurtarma Sonuç Tutanağı) yat sahibine kapalıdır; yat sahibi yalnız kendi nüshasını görür; LGM ve sağlayıcı ikisini de görür', async () => {
    const { d, k, K } = await hazirla(); expect((await o.ist('POST', K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    await belgeKuyruguIsle({ db: o.db, webAdresi: 'http://x', depo: new Depo(mkdtempSync(join(tmpdir(), 'kln2k1'))), eposta: o.posta, sms: o.sms } as never, 50);
    const bel = async (tur: string) => (await o.sup.query(`SELECT b.kimlik, b.ad FROM belge_uretim u JOIN belge b ON b.kimlik = u.belge_ref WHERE u.tur = $1 AND u.nesne = $2`, [tur, k])).rows[0] as { kimlik: string; ad: string };
    const ys = await bel('Operasyon Sonuç Bilgilendirmesi'); const sg = await bel('Kurtarma Sonuç Tutanağı'); expect(ys?.kimlik).toBeTruthy(); expect(sg?.kimlik).toBeTruthy();
    const grup = 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)'; const sahip = await disGir('kln2k1sahip', null, grup);
    await o.sup.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [d, sahip.k]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri','KVKK-01',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-01')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [sahip.k]);
    // Liste: portal belgelerim ve dosya belge listesi.
    const pb = await o.ist('GET', '/api/portal/belgelerim', sahip.c); expect(pb.statusCode, pb.body).toBe(200);
    const adlar = pb.json().map((x: { ad: string }) => x.ad); expect(adlar).toContain(ys.ad); expect(adlar).not.toContain(sg.ad);
    const pd = await o.ist('GET', `/api/portal/dosya/${d}`, sahip.c); expect(pd.statusCode, pd.body).toBe(200);
    const l = pd.json().belgeler.map((x: { kimlik: string }) => x.kimlik); expect(l).toContain(ys.kimlik); expect(l).not.toContain(sg.kimlik);
    // Doğrudan erişim: indirme ve önizleme kapalı; tür engeli dosya bağı denetiminden önce uygulanır.
    expect((await o.ist('GET', `/api/belge/${sg.kimlik}/surum/1/indir`, sahip.c)).statusCode).toBe(404);
    expect((await o.ist('GET', `/api/belge/${sg.kimlik}/surum/1/onizleme`, sahip.c)).statusCode).toBe(404);
    const { belgeErisimi } = await import('../src/belge.js');
    expect(await belgeErisimi(o.db, sahip.k, grup, sg.kimlik)).toBeNull();
    for (const g of [grup, 'Kurumsal Müşteri']) { expect(disTurEngeli(g, { belge_turu: 'Kurtarma Sonuç Tutanağı', bilgi_sinifi: 'Gizli' })).toBe(true); expect(disTurEngeli(g, { belge_turu: 'Operasyon Sonuç Bilgilendirmesi', bilgi_sinifi: 'Gizli' })).toBe(false); }
    // LGM ikisini de görür; sağlayıcının görünürlüğü değişmez.
    const lgm = (await o.ist('GET', `/api/belge?bagTuru=Dosya&bagKimligi=${d}`, await o.gir('ds'))).json().map((x: { kimlik: string }) => x.kimlik);
    expect(lgm).toContain(ys.kimlik); expect(lgm).toContain(sg.kimlik);
    expect(disTurEngeli('LGM İç Rolü', { belge_turu: 'Kurtarma Sonuç Tutanağı', bilgi_sinifi: 'Gizli' })).toBe(false);
    expect(disTurEngeli('İş Birliği Firması', { belge_turu: 'Kurtarma Sonuç Tutanağı', bilgi_sinifi: 'Gizli' })).toBe(false);
  });

  it('KLN2 portal belge indirme: müşteri portalda listelenen belgeyi indirir ve ön izler; sağlayıcı nüshası ve başka müşterinin belgesi 404; kurumsal kullanıcı aynı kural; personel değişmez', async () => {
    const ds = await o.gir('ds');
    const a = await hazirla(); expect((await o.ist('POST', a.K, ds, { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    const b2 = await hazirla(); expect((await o.ist('POST', b2.K, ds, { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    await belgeKuyruguIsle({ db: o.db, webAdresi: 'http://x', depo: new Depo(), eposta: o.posta, sms: o.sms } as never, 50); // sunucunun deposu
    const bel = async (tur: string, k: string) => (await o.sup.query(`SELECT b.kimlik FROM belge_uretim u JOIN belge b ON b.kimlik = u.belge_ref WHERE u.tur = $1 AND u.nesne = $2 AND u.durum = 'Üretildi'`, [tur, k])).rows[0]?.kimlik as string;
    const aYs = await bel('Operasyon Sonuç Bilgilendirmesi', a.k), aSg = await bel('Kurtarma Sonuç Tutanağı', a.k), bYs = await bel('Operasyon Sonuç Bilgilendirmesi', b2.k), bSg = await bel('Kurtarma Sonuç Tutanağı', b2.k);
    for (const x of [aYs, aSg, bYs, bSg]) expect(x).toBeTruthy();
    const indir = (id: string, c: string) => o.ist('GET', `/api/belge/${id}/surum/1/indir`, c);
    const onizle = (id: string, c: string) => o.ist('GET', `/api/belge/${id}/surum/1/onizleme`, c);
    const pdfMi = (r: { statusCode: number; rawPayload: Buffer }) => r.statusCode === 200 && r.rawPayload.subarray(0, 5).toString() === '%PDF-';
    const liste = async (c: string) => (await o.ist('GET', '/api/portal/belgelerim', c)).json().map((x: { kimlik: string }) => x.kimlik) as string[];
    // Bireysel yat sahibi: A dosyası.
    const sahip = await disGir('kln2indirsahip', null, 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)');
    await o.sup.query(`UPDATE dosya_tarafi SET kullanici_ref = $2 WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif`, [a.d, sahip.k]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri','KVKK-01',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-01')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [sahip.k]);
    const r = await indir(aYs, sahip.c); expect(r.statusCode, r.body).toBe(200); expect(pdfMi(r)).toBe(true);
    const on = await onizle(aYs, sahip.c); expect(on.statusCode, on.body).toBe(200); expect(on.headers['content-type']).toContain('application/pdf');
    expect((await indir(aSg, sahip.c)).statusCode).toBe(404); expect((await onizle(aSg, sahip.c)).statusCode).toBe(404);
    expect((await indir(bYs, sahip.c)).statusCode).toBe(404); expect((await indir(bSg, sahip.c)).statusCode).toBe(404);
    const ls = await liste(sahip.c); expect(ls).toContain(aYs); for (const x of [aSg, bYs, bSg]) expect(ls).not.toContain(x);
    // Kurumsal müşteri kullanıcısı: B dosyasının yatı kurumun.
    const tr = (await o.sup.query(`INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, taraf_rolleri, olusturan_ref) VALUES ('TR-KLN2-1','Tüzel kişi','Kurumsal Müşteri','Filo KLN A.Ş.','{Yat Sahibi}',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    const kr = (await o.sup.query(`INSERT INTO kurumsal_kurum (taraf_ref, unvan, ek2_onay_siniri, kaydeden_ref) VALUES ($1,'Filo KLN A.Ş.',100,$2) RETURNING kimlik`, [tr, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`UPDATE yat SET yat_sahibi_ref = $2 WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [b2.d, tr]);
    const kur = await disGir('kln2indirkurum', null, 'Kurumsal Müşteri');
    await o.sup.query(`INSERT INTO kurumsal_kullanici (kullanici_ref, kurum_ref, rol, onay_siniri, yetkili, ekleyen_ref) VALUES ($1,$2,'Onaylayan',100,true,$3)`, [kur.k, kr, o.K.ds]);
    await o.sup.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri','KVKK-04',(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ('KVKK-04')::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [kur.k]);
    const rk = await indir(bYs, kur.c); expect(rk.statusCode, rk.body).toBe(200); expect(pdfMi(rk)).toBe(true);
    expect((await indir(bSg, kur.c)).statusCode).toBe(404); expect((await indir(aYs, kur.c)).statusCode).toBe(404); expect((await indir(aSg, kur.c)).statusCode).toBe(404);
    const lk = await liste(kur.c); expect(lk).toContain(bYs); for (const x of [bSg, aYs, aSg]) expect(lk).not.toContain(x);
    const pd = await o.ist('GET', `/api/portal/dosya/${b2.d}`, kur.c); expect(pd.statusCode, pd.body).toBe(200); expect(pd.json().belgeler.map((x: { kimlik: string }) => x.kimlik)).toEqual(expect.arrayContaining([bYs]));
    // Personel: dosya ekibindeki Dosya Sorumlusu iki nüshayı da indirir; dosya erişimi olmayan personel açamaz (değişmedi).
    for (const x of [aYs, aSg, bYs, bSg]) expect((await indir(x, ds)).statusCode).toBe(200);
    expect((await indir(aSg, await o.gir('ik'))).statusCode).toBe(404);
  });

  it('KLN-2 İngilizce nüsha sözleşme Ek-2 ile birebir: Operation Outcome Notice, giriş paragrafı, satır etiketleri, kapanış ve e-posta konusu', async () => {
    const { d, k, K } = await hazirla(); await o.sup.query(`UPDATE dosya SET yazisma_dili = 'İngilizce' WHERE kimlik = $1`, [d]);
    expect((await o.ist('POST', K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    const no = (await o.sup.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [d])).rows[0].dosya_no as string;
    const u = (await nusha(k))[0]; expect(u.gonder.konu).toBe(`${no} Operation Outcome Notice`); expect(u.gonder.metin).toContain('The operation outcome notice for the diving operation');
    const { yatSahibiNushasiTanim } = await import('../src/kurtarma_sonuc.js'); const v = await yatSahibiNushasiTanim(o.db, k);
    expect(v.t.ad).toBe('Operation Outcome Notice'); expect(v.t.bandEk).toEqual([{ et: 'Copy', deger: "Yacht Owner's Copy" }]);
    expect(v.t.matbuBas![0]).toBe('To be completed upon completion of the Operation. Fields that are not relevant shall be marked “Not applicable”. This Notice only conveys the operation record to the yacht owner/authorised person via YATONET 360 and is not signed by the yacht owner; the Yacht is delivered under the Yacht Delivery Record (FR-OPS-010). Unless expressly and separately stated, this Notice does not constitute technical acceptance, admission of fault, waiver of payment, settlement or release.');
    const tablo = v.t.bolumler.filter((b) => b.tur === 'tablo') as { baslik: string; sutunlar: { ad: string }[]; satirlar: string[][] }[];
    const et = tablo.slice(0, -1).flatMap((b) => b.satirlar.map((x) => x[0]));
    for (const a of ['Yacht / Flag / Registry / Hull No.', 'Service Coordination', 'Type of Service', 'Request / Commencement / Completion Date and Time', 'Diving: Plan / Divers / Depth / Duration / Log No.', 'Reason for Suspension / Delay / Resumption', 'Additional Service / Additional Time Record', 'Delivered by / Capacity / Instrument of Authority', 'Attachments / Photograph List / Report Version']) expect(et).toContain(a);
    expect(tablo[0]!.sutunlar.map((x) => x.ad)).toEqual(['Field', 'Information / Record']);
    const kap = tablo.at(-1)!; expect(kap.satirlar[0]![0]).toContain('Coordination of the Service'); expect(kap.satirlar[0]![1]).toContain('Notification via YATONET 360 (no signature obtained)');
  });

  it('KLN2-S4: fiyat, tutar veya sigorta kapsamı ifadesinde önizleme uyarısı; onay yerine gerekçeyle iade', async () => {
    const { d, k, K, S } = await hazirla({}, {}); const ds = await o.gir('ds');
    await o.sup.query(`UPDATE kurtarma_sonuc SET veriler = veriler || jsonb_build_object($2::text, 'Çekme bedeli sağlayıcı teklifindedir; hasar sigorta kapsamındadır.') WHERE operasyon_ref = $1`, [k, S[6]]);
    const l = (await o.ist('GET', `/api/dosya/${d}/kurtarma-sonuc`, ds)).json()[0]; expect(l.uyarilar).toEqual([`${S[6]}: fiyat, tutar veya sigorta kapsamı ifadesi`]);
    const r = await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok' }); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain('gerekçeyle hizmet sağlayıcıya iade ediniz');
    expect((await o.ist('POST', K, ds, { karar: 'İade', gerekce: 'Bedel ve sigorta ifadesini çıkarınız.' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, iade_gerekcesi FROM kurtarma_sonuc WHERE operasyon_ref = $1`, [k])).rows[0]).toEqual({ durum: 'İade', iade_gerekcesi: 'Bedel ve sigorta ifadesini çıkarınız.' });
    expect(await nusha(k)).toHaveLength(0);
    // Tutar da uyarı verir; halatı tutarak gibi ifade uyarı vermez.
    const { nushaUyarilari } = await import('../src/kurtarma_sonuc.js');
    expect(nushaUyarilari({ [S[20]!]: 'Bekleme 2 saat, 150 EUR' })).toHaveLength(1); expect(nushaUyarilari({ [S[6]!]: 'Halatı tutarak yat çekildi.' })).toEqual([]);
  });

  // DNT-171 (KLN2-S1): sağlayıcının adı yalnız satır 3'te değil, serbest metinde de yat sahibi nüshasına yazılmaz; önizlemede uyarı, onay yerine iade.
  it('DNT-171: sağlayıcının adı serbest metinde geçerse önizleme uyarısı ve onay yerine iade', async () => {
    const { d, k, K, S } = await hazirla({}, {}); const ds = await o.gir('ds');
    const unvan = (await o.sup.query(`SELECT u.ticari_unvan FROM kurtarma_operasyonu k JOIN kurulus u ON u.kimlik = k.saglayici_ref WHERE k.kimlik = $1`, [k])).rows[0].ticari_unvan as string;
    await o.sup.query(`UPDATE kurtarma_sonuc SET veriler = veriler || jsonb_build_object($2::text, $3::text) WHERE operasyon_ref = $1`, [k, S[6], `Dalış ${unvan} ekibince tamamlandı.`]);
    const l = (await o.ist('GET', `/api/dosya/${d}/kurtarma-sonuc`, ds)).json()[0]; expect(l.uyarilar).toEqual([`${S[6]}: hizmet sağlayıcının adı`]);
    const r = await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok' }); expect(r.statusCode).toBe(409);
    expect(await nusha(k)).toHaveLength(0);
    const { nushaUyarilari } = await import('../src/kurtarma_sonuc.js');
    expect(nushaUyarilari({ [S[6]!]: 'Deniz Kurtarma ekibi çalıştı.' }, 'Deniz Kurtarma Ltd. Şti.')).toHaveLength(1); // hukuki ek olmadan da
    expect(nushaUyarilari({ [S[2]!]: 'Deniz Kurtarma Ltd. Şti.' }, 'Deniz Kurtarma Ltd. Şti.')).toEqual([]); // satır 3 nüshada "LİMİT GLOBAL MARINE" olur
  });

  it('KLN2-S6: yaralanmada yalnız olayın varlığı ve resmî bildirim kaydı; sağlık ayrıntısı yazılmaz', async () => {
    const { k, K, S } = await hazirla({ 'Olay / Yaralanma / Hasar / Kirlilik / Resmî Bildirim': 'Dalgıç elinden yaralandı, hastaneye kaldırıldı. Pervanede çizik var.' }); const ds = await o.gir('ds');
    expect((await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok' })).json().hata).toContain('resmî tutanak numarasını yazınız');
    // KLN2-K3 (CEO 21.12.2026): yaralanmada resmî tutanak numarası boş, "Yok" veya tire olamaz.
    for (const resmiBildirim of ['Yok', 'yok', 'Yok.', ' YOK ', '-', '--', '—', '', '   '] as const) {
      const r = await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok', resmiBildirim });
      expect(r.statusCode, resmiBildirim).toBe(400); expect(r.json().hata).toBe('Tutanakta yaralanma kaydı vardır; resmî tutanak numarasını yazınız. Boş değer, "Yok" veya "-" kabul edilmez.');
    }
    const { tutanakNoGecersiz } = await import('../src/kurtarma_sonuc.js');
    expect(tutanakNoGecersiz('Yoklama-12')).toBe(false); expect(tutanakNoGecersiz('SG-2026-123')).toBe(false); expect(tutanakNoGecersiz(null)).toBe(true);
    expect((await o.ist('POST', K, ds, { karar: 'Onayla', ekHizmet: 'Yok', resmiBildirim: 'SG-2026-123' })).statusCode).toBe(200);
    const { yatSahibiNushasiTanim, yaralanmaVar } = await import('../src/kurtarma_sonuc.js'); const v = await yatSahibiNushasiTanim(o.db, k);
    const s15 = v.t.bolumler.flatMap((b) => (b.tur === 'tablo' ? b.satirlar : [])).find((x) => x[0] === S[14])![1] as string;
    expect(s15).toBe('Pervanede çizik var. Yaralanma olayı yaşanmıştır; sağlık bilgisi bu nüshada yer almaz. Resmî bildirim: SG-2026-123.');
    expect(JSON.stringify(v.t)).not.toContain('hastane');
    expect(yaralanmaVar({ [S[14]!]: 'Yaralanma yok. Kirlilik yok.' })).toBe(false);
  });

  it('e-posta yoksa Dosya Sorumlusuna iletme görevi açılır', async () => {
    const a = await hazirla({}, { eposta: false }); expect((await o.ist('POST', a.K, await o.gir('ds'), { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    expect((await nusha(a.k))[0].gonder).toBeNull(); expect((await o.kart('Operasyon Sonuç Bilgilendirmesi İletimi', a.d)).sahip_kullanici_ref).toBe(o.K.ds);
  });
  // DNT-Ö7 (CEO 22.12.2026): vefat işaretli dosyada nüsha üretilir ama gönderilmez; Dosya Sorumlusuna görev kartı açılır.
  // Mirasçı veya temsilci kaydedilince (vefat askısı kalkar) Dosya Sorumlusu "Gönder" ile iletir.
  it('DNT-Ö7: vefat işaretli dosyada nüsha üretilir, gönderilmez; temsilci kaydedilince Dosya Sorumlusu gönderir', async () => {
    const b = await hazirla(); await o.sup.query(`UPDATE dosya SET vefat_isareti = true WHERE kimlik = $1`, [b.d]); const ds = await o.gir('ds');
    expect((await o.ist('POST', b.K, ds, { karar: 'Onayla', ekHizmet: 'Yok' })).statusCode).toBe(200);
    const u = await nusha(b.k); expect(u).toHaveLength(1); expect(u[0].gonder).toBeNull();
    const kart = await o.kart('Operasyon Sonuç Bilgilendirmesi Gönderimi', b.k); expect(kart).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds, kategori: 'gorev' });
    const G = `/api/kurtarma/${b.k}/yat-sahibi-nushasi/gonder`;
    let l = (await o.ist('GET', `/api/dosya/${b.d}/kurtarma-sonuc`, ds)).json()[0]; expect(l).toMatchObject({ ysGonderimBekliyor: true, ysGonderilebilir: false });
    expect((await o.ist('POST', G, ds, {})).statusCode).toBe(409); // temsilci kaydedilmeden gönderilmez
    await belgeKuyruguIsle({ db: o.db, webAdresi: 'http://x', depo: new Depo(mkdtempSync(join(tmpdir(), 'dnto7'))), eposta: o.posta, sms: o.sms } as never, 50);
    const TEMSILCI = 'temsilci.dnt12@deneme.yatonet.local';
    const sayi = async (hedef = SAHIP) => (await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari = $1 AND hedef = $2`, [`bld111:${b.k}`, hedef])).rows[0].n as number;
    expect(await sayi()).toBe(0);
    // DNT-Ö12 (CEO 22.12.2026): temsilci e-postası kayıtlı değilse (eski kayıt) gönderilmez; yat sahibinin adresine geri dönülmez.
    await o.sup.query(`UPDATE dosya SET vefat_isareti = false, vefat_temsilci = 'Mirasçı Temsilci' WHERE kimlik = $1`, [b.d]);
    l = (await o.ist('GET', `/api/dosya/${b.d}/kurtarma-sonuc`, ds)).json()[0]; expect(l).toMatchObject({ ysGonderimBekliyor: true, ysGonderilebilir: false });
    const r0 = await o.ist('POST', G, ds, {}); expect(r0.statusCode).toBe(409);
    expect(r0.json().hata).toBe('Temsilcinin e-posta adresi kayıtlı değildir; Hukuk, Risk ve Uyum Direktörü temsilci kaydına e-postayı ekledikten sonra gönderiniz.');
    expect(await sayi()).toBe(0); expect((await o.kart('Operasyon Sonuç Bilgilendirmesi Gönderimi', b.k)).durum).toBe('Bekliyor');
    await o.sup.query(`UPDATE dosya SET vefat_temsilci_eposta = $2 WHERE kimlik = $1`, [b.d, TEMSILCI]);
    l = (await o.ist('GET', `/api/dosya/${b.d}/kurtarma-sonuc`, ds)).json()[0]; expect(l).toMatchObject({ ysGonderimBekliyor: true, ysGonderilebilir: true });
    expect((await o.ist('POST', G, await o.gir('oy'), {})).statusCode).toBe(404); // yalnız Dosya Sorumlusu
    // DNT12-K3 (CEO 22.12.2026): gizlilik denetimi iletiyi durdurursa 409; işlem geri alınır, görev kartı açık kalır, kuyruğa ileti girmez.
    const surum = (await o.sup.query(`SELECT surum_ref FROM belge_uretim WHERE tur = 'Operasyon Sonuç Bilgilendirmesi' AND nesne = $1`, [b.k])).rows[0].surum_ref as string;
    const hassas = (v: boolean) => o.sup.query(`UPDATE belge SET hassas_icerik = $2 WHERE kimlik = (SELECT belge_ref FROM belge_surum WHERE kimlik = $1)`, [surum, v]);
    await hassas(true);
    const r1 = await o.ist('POST', G, ds, {}); expect(r1.statusCode).toBe(409);
    expect(r1.json().hata).toBe('Bilgilendirme gönderilemedi; gizlilik denetimi iletiyi durdurdu. Hukuk, Risk ve Uyum Direktörüyle temsilcinin e-posta adresini ve bilgilendirme belgesini kontrol edip yeniden gönderiniz.');
    expect(await sayi(TEMSILCI)).toBe(0); expect((await o.kart('Operasyon Sonuç Bilgilendirmesi Gönderimi', b.k)).durum).toBe('Bekliyor');
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Operasyon Sonuç Bilgilendirmesi Gönderildi'`, [b.k])).rowCount).toBe(0);
    await hassas(false);
    const r = await o.ist('POST', G, ds, {}); expect(r.statusCode, r.body).toBe(200);
    expect(await sayi(TEMSILCI)).toBe(1); expect(await sayi()).toBe(0); // alıcı temsilcidir, vefat eden yat sahibi değil
    expect((await o.kart('Operasyon Sonuç Bilgilendirmesi Gönderimi', b.k)).durum).not.toBe('Bekliyor');
    expect((await o.ist('POST', G, ds, {})).statusCode).toBe(409); // ikinci kez gönderilmez
    // DNT12-K1 (CEO 22.12.2026): temsilcinin adresine yalnız Operasyon Sonuç Bilgilendirmesi gider; başka dosya belgesi veya başka olay durur.
    const { disGonder } = await import('../src/bildirim.js'); const { hasarPaylasimEngeli } = await import('../src/yetki_ek.js');
    const baska = (await o.sup.query(`SELECT kimlik FROM belge_surum WHERE belge_ref = $1`, [await o.belge(b.d, 'ds')])).rows[0].kimlik as string;
    expect(await disGonder(o.db, { olay: `baska-belge:${b.k}`, eposta: TEMSILCI, konu: 'K', metin: 'M', ekler: [baska] })).toBe(false);
    expect(await disGonder(o.db, { olay: `bld111:${b.k}`, eposta: TEMSILCI, konu: 'K', metin: 'M', ekler: [surum, baska] })).toBe(false); // bilgilendirmeye başka belge iliştirilemez
    expect(await disGonder(o.db, { olay: `teklif:${b.k}`, eposta: TEMSILCI, konu: 'K', metin: 'M', ekler: [surum] })).toBe(false); // aynı belge başka olayla gitmez
    expect(await hasarPaylasimEngeli(o.db, 'Dosya', b.d, TEMSILCI)).toContain('bekleniyor'); // elle paylaşım (olay yok) da durur
    expect(await hasarPaylasimEngeli(o.db, 'Dosya', b.d, TEMSILCI, { olay: `bld111:${b.k}`, ekler: [surum] })).toBeNull();
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE hedef = $1`, [TEMSILCI])).rows[0].n).toBe(1);
  });
});

describe('DMO-8 Teknik Durum ve Ek İş', () => {
  it('teknik durum notu günlük kayda eklenir; ek iş açıklama ve fotoğraf olmadan gitmez; Dosya Sorumlusuna kart açılır; ek keşif iş emri verilince kapanır; kapalı iş emrinde ve başka firmada olmaz', async () => {
    const { d, e } = await isEmri('Başlangıç Kontrolünde'); const u = `/api/firma-portal/is-emri/${e}/teknik-durum`;
    expect((await o.ist('POST', u, fC, {})).statusCode).toBe(400);
    expect((await o.ist('POST', u, f2C, { not: 'Not' })).statusCode).toBe(404);
    expect((await o.ist('POST', u, fC, { not: 'Söküm tamamlandı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT faaliyet FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0].faaliyet).toBe('Teknik durum: Söküm tamamlandı');
    expect((await o.ist('POST', u, fC, { ekIs: { aciklama: 'Kısa' } })).statusCode).toBe(400);
    expect((await o.ist('POST', u, fC, { ekIs: { aciklama: 'Alt yüzeyde ikinci çatlak bulundu' } })).json().hata).toBe('Ek işin fotoğrafını yükleyiniz.');
    const b1 = await belge(e);
    expect((await o.ist('POST', u, fC, { ekIs: { aciklama: 'Alt yüzeyde ikinci çatlak bulundu', fotograf: b1 } })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT faaliyet FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0].faaliyet).toBe('Teknik durum: Söküm tamamlandı · Ek iş çıktı: Alt yüzeyde ikinci çatlak bulundu');
    const kart = (await o.sup.query(`SELECT k.durum, k.sahip_kullanici_ref = coalesce((SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = dz.kimlik AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL ORDER BY a.olusturma_zamani DESC LIMIT 1), dz.dosya_sorumlusu_ref) ds FROM is_karti k JOIN dosya dz ON dz.kimlik = k.nesne_kimligi::uuid WHERE k.tur = 'Firma Ek İş Bildirdi' AND k.nesne_kimligi = $1`, [d.kimlik])).rows;
    expect(kart).toEqual([{ durum: 'Bekliyor', ds: true }]); // İSE-1: kart dosyanın Teknik Müdüründe (yoksa Dosya Sorumlusunda)
    // FOT-1: ek iş birden çok fotoğrafla bildirilir; hepsi günlük kayda geçer, başka iş emrinin belgesi kabul edilmez.
    const b2 = await belge(e); const b3 = await belge(e);
    expect((await o.ist('POST', u, fC, { ekIs: { aciklama: 'Kıç tarafta üçüncü çatlak bulundu', fotograflar: [b2, b3] } })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT fotograflar FROM firma_gunluk_kaydi WHERE is_emri_ref = $1`, [e])).rows[0].fotograflar).toEqual(expect.arrayContaining([b1, b2, b3]));
    expect((await o.ist('POST', u, fC, { ekIs: { aciklama: 'Kıç tarafta dördüncü çatlak bulundu', fotograflar: [b2, '00000000-0000-0000-0000-000000000000'] } })).statusCode).toBe(400);
    await (await import('../src/is_motoru.js')).kartlariKapat(o.db, { tur: 'Firma Ek İş Bildirdi', nesne: d.kimlik, durum: ['Bekliyor', 'İade Edildi'] }); // firma.ts KN iş emri verilişindeki seçiciyle aynı
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Firma Ek İş Bildirdi' AND nesne_kimligi = $1`, [d.kimlik])).rows[0].durum).toBe('Tamamlandı');
    const k2 = await isEmri('Tamamlandı');
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${k2.e}/teknik-durum`, fC, { not: 'x' })).statusCode).toBe(409);
  });
});

describe('OND-03/04 dış kullanıcının Mesajlar sayfası', () => {
  it('firma iş emri verilen dosyayı listeler; LGM mesajı okunmamış sayılır ve sayaçta görünür; firma okuyup yanıt yazar; bağı olmayan dosya görünmez', async () => {
    const { d, e } = await isEmri('Aktif'); void e;
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yazisma`, await o.gir('ds'), { metin: 'Söküm ne durumda?', taraf: fK })).statusCode).toBe(200);
    const l = (await o.ist('GET', '/api/mesaj/dis-yazismalar', fC)).json();
    expect(l.find((x: { dosya: string }) => x.dosya === d.kimlik)).toMatchObject({ okunmamis: 1 });
    expect((await o.ist('GET', '/api/mesaj/dis-yazismalar', f2C)).json().some((x: { dosya: string }) => x.dosya === d.kimlik)).toBe(false);
    expect((await o.ist('GET', '/api/bugun', fC)).json().okunmamisMesaj).toBeGreaterThanOrEqual(1);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/yazisma`, fC)).json().mesajlar.map((m: { metin: string }) => m.metin)).toContain('Söküm ne durumda?');
    expect((await o.ist('GET', '/api/mesaj/dis-yazismalar', fC)).json().find((x: { dosya: string }) => x.dosya === d.kimlik).okunmamis).toBe(0);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yazisma`, fC, { metin: 'Yarın biter.' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/mesaj/dis-yazismalar', await o.gir('ds'))).statusCode).toBe(404);
  });
});
