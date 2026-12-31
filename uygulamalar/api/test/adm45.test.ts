import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gunAy } from '../src/metin.js';
import { ortamKur, type Ortam } from './yardimci.js';

/**
 * ADM-4 A ve ADM-5 A (CEO 27.12.2026):
 * (a) ADM-5: onay belgesinin sigortaya gönderimi yalnız onayı dosyanın eksperi verdiyse çıkar; teklifi sigorta şirketi kendisi onayladıysa (portal veya yazılı onay)
 *     gönderim ve Dış Gönderim Teyidi kartı hiç açılmaz.
 * (b) ADM-4: iş başlayınca sigortaya ayrı teslim tarihi gönderimi (kartı) açılmaz; iş başladıktan sonraki ilk İlerleme Özetinin sigorta metninde
 *     "Öngörülen teslim tarihi: GG.AA.YYYY" yazar ve aynı çift teyitte gider. Sonraki özetlerde bu satır tekrar etmez.
 * (c) Kurulum eşitlemesi: bekleyen eski teslim tarihi gönderimleri ve sigorta onaylı dosyadaki onay belgesi gönderimleri silinmeden İptal, kartı Yerine Geçti.
 */
const KADRO = { ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', fym: 'Strateji ve Paydaş İlişkileri Direktörü', sc: 'Paydaş Yönetimi Uzmanı' };
const SIGORTA_EP = 'hasar.adm45@sg-sigorta.com.tr';
const ONAY_BELGESI = 'Sigorta Onay Belgesi E-postası';
let o: Ortam; let firma: string; let say = 0;

const sigortaliDosya = async (hasarNo: string) => {
  const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo, yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
  await o.ekipKur(d.kimlik);
  const r = await o.ist('POST', `/api/dosya/${d.kimlik}/sigorta-eposta`, await o.gir('ds'), { eposta: SIGORTA_EP });
  expect(r.statusCode, r.body).toBe(200);
  return d;
};
const teklif = async (d: { kimlik: string; dosyaNo: string }, statu = 'Gönderildi') => {
  const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, sigorta_karar_son, gonderim_zamani, gecerlilik_bitis_tarihi, bildirilen_sure_gun) VALUES ($1,$2,'Sigorta Şirketi',20,$4,150,180,150,$3,now() + interval '5 days',now(),current_date + 30,10) RETURNING kimlik`, [`${d.dosyaNo}-TK${++say}`, d.kimlik, o.K.ts, statu])).rows[0].kimlik as string;
  await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_maliyet_eur, birim_satis_fiyati_eur, tutar_eur) VALUES ($1,1,'Boya','Onarım','İşçilik',1,'saat',115.38,150,150)`, [t]);
  return t;
};
const gonderimler = async (tur: string, dosya: string) => (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE tur = $1 AND dosya_ref = $2 ORDER BY olusturma_zamani`, [tur, dosya])).rows;
const teyitKarti = async (gonderim: string) => (await o.sup.query(`SELECT * FROM is_karti WHERE tur = 'Dış Gönderim Teyidi' AND nesne_kimligi = $1`, [gonderim])).rows;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_adm45', KADRO);
  await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
  await o.sup.query(`INSERT INTO sigorta_kullanici VALUES ($1,'SG')`, [o.K.sc]);
  firma = (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'ADM45 Tersane A.Ş.', rol: 'Çözüm Ortağı' })).json().kimlik;
  await o.agaKabul(firma, { risk: 'Standart', gerekce: 'Belgeler tamam' });
}, 180_000);
afterAll(async () => { await o.kapat(); });

describe('ADM-5 A: onay belgesi gönderimi yalnız eksper onayında', () => {
  it('eksperin yazılı onayında onay belgesi sigortaya Dış Gönderim Teyidi kartıyla hazırlanır', async () => {
    const d = await sigortaliDosya('H-ADM5-E'); const t = await teklif(d);
    const belge = await o.belge(d.kimlik, 'ds', 'Eksper Onay Yazısı');
    const r = await o.ist('POST', `/api/teklif/${t}/sigorta-karar`, await o.gir('ds'), { taraf: 'Eksper', karar: 'Tam Onay', kanal: 'KEP', yetkili: 'ADM5 Eksper', belge });
    expect(r.statusCode, r.body).toBe(200);
    const g = await gonderimler(ONAY_BELGESI, d.kimlik);
    expect(g.length).toBe(1); expect(g[0]).toMatchObject({ durum: 'Teyit Bekliyor', alici: SIGORTA_EP });
    expect((await teyitKarti(g[0].kimlik))[0]).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds });
  });

  it('sigorta şirketinin yazılı onayında onay belgesi gönderimi ve kartı açılmaz; akış devam eder', async () => {
    const d = await sigortaliDosya('H-ADM5-S'); const t = await teklif(d);
    const belge = await o.belge(d.kimlik, 'ds', 'Sigorta Onay Yazısı');
    const r = await o.ist('POST', `/api/teklif/${t}/sigorta-karar`, await o.gir('ds'), { taraf: 'Sigorta Şirketi', karar: 'Tam Onay', kanal: 'KEP', yetkili: 'SG Hasar Müdürü', belge });
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT statu, karar FROM fiyat_teklifi WHERE kimlik = $1`, [t])).rows[0]).toEqual({ statu: 'Karar', karar: 'Tam Onay' });
    expect(await gonderimler(ONAY_BELGESI, d.kimlik)).toEqual([]);
    // Onay belgesi dosyada yine üretilir (dosya kaydı); yalnız sigortaya gönderimi yoktur.
    expect((await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE tur = 'Sigorta Onay Belgesi' AND dosya_ref = $1`, [d.kimlik])).rows[0].n).toBe(1);
  });

  it('sigorta kullanıcısının portal onayında onay belgesi gönderimi açılmaz', async () => {
    const d = await sigortaliDosya('H-ADM5-P'); const t = await teklif(d);
    const r = await o.ist('POST', `/api/sigorta/teklif/${t}/karar`, await o.gir('sc'), { siralar: [1] });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().onaylayan).toBe('Sigorta Şirketi');
    expect(await gonderimler(ONAY_BELGESI, d.kimlik)).toEqual([]);
  });
});

describe('ADM-4 A: teslim tarihi ilk İlerleme Özetiyle', () => {
  const S: { dosya?: string; dosyaNo?: string; teslim?: string } = {};
  it('iş başlayınca ayrı teslim tarihi gönderimi ve kartı açılmaz; yat sahibine İşe Başlandı gider, ilk ilerleme özeti görevi açılmaz (SDL-K14)', async () => {
    const d = await sigortaliDosya('H-ADM4'); S.dosya = d.kimlik; S.dosyaNo = d.dosyaNo;
    expect((await o.sup.query(`SELECT dosya_niteligi FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].dosya_niteligi).toBe('Sigorta bağlantılı');
    const t = await teklif(d, 'Karar');
    await o.sup.query(`INSERT INTO kalite_plani (dosya_ref, surum, kabul_sinifi, ozet, durum, hazirlayan_ref) VALUES ($1,0,'C','Ö','Onaylı',$2)`, [d.kimlik, o.K.tu]);
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, teklif_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,$4,'Göcek','Onarım',100,'Başlangıç Kontrolünde',$5) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, t, firma, o.K.oy])).rows[0].kimlik;
    const r = await o.ist('POST', `/api/is-emri/${e}/baslangic`, await o.gir('ty'), { sonuc: 'Koşullu Başlanabilir', onKosul: [], gerekce: 'Deneme: ön koşullar sahada sağlandı' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().statu).toBe('Aktif');
    S.teslim = (await o.sup.query(`SELECT tahmini_teslim_tarihi::text t FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].t;
    expect(S.teslim).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await gonderimler('BLD-02', d.kimlik)).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Dış Gönderim Teyidi' AND baslik LIKE $1`, [`${d.dosyaNo} Teslim Tarihi%`])).rows[0].n).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Doğan Görev' AND baslik = $1 AND durum = 'Bekliyor'`, [`${d.dosyaNo} · Müşteri İlerleme Özetini Gönder`])).rows[0].n).toBe(0); // SDL-K14: ilerleme özeti görevi kart olarak açılmaz; özeti program gönderir
  });

  it('ilk İlerleme Özetinin sigorta metninde öngörülen teslim tarihi yazar; çift teyitle gider; sonraki özette tekrar etmez', async () => {
    const ds = await o.gir('ds');
    const r = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, ds, { sonrakiAdim: 'Laminasyon sürüyor.' });
    expect(r.statusCode, r.body).toBe(200); expect(r.json().gonderim).toBeTruthy();
    const g = (await o.sup.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1`, [r.json().gonderim])).rows[0];
    expect(g.metin).toContain(`Öngörülen teslim tarihi: ${gunAy(S.teslim!)}`);
    expect(g.metin).not.toContain('Tahmini teslim:');
    expect(g.veri.ongorulenTeslim).toBe(S.teslim);
    // SDL-K1 (CEO 31.12.2026): şablon özet çift teyitsiz kendiliğinden gider; teyit kartı açılmaz.
    expect(await teyitKarti(g.kimlik)).toHaveLength(0);
    expect((await o.sup.query(`SELECT durum, otomatik FROM sigorta_gonderim WHERE kimlik = $1`, [g.kimlik])).rows[0]).toMatchObject({ durum: 'Gönderildi', otomatik: true });
    // Aynı gün ikinci özet: belge adı günlüktür (RAP006-YYYYMMDD); önceki günün özeti gibi davranması için ilk belgenin adı değiştirilir.
    await o.sup.query("UPDATE belge SET ad = ad || ' (önceki)' WHERE bag_turu = 'Dosya' AND bag_kimligi::text = $1 AND ad LIKE '%RAP006%'", [S.dosya]);
    const r2 = await o.ist('POST', `/api/dosya/${S.dosya}/ilerleme-ozeti`, ds, { sonrakiAdim: 'Jelkot uygulanıyor.' });
    expect(r2.statusCode, r2.body).toBe(200);
    const m2 = (await o.sup.query(`SELECT metin FROM sigorta_gonderim WHERE kimlik = $1`, [r2.json().gonderim])).rows[0].metin as string;
    expect(m2).toContain(`Tahmini teslim: ${gunAy(S.teslim!)}`); expect(m2).not.toContain('Öngörülen teslim tarihi');
  });
});

describe('kurulum eşitlemesi (ADM-4 A, ADM-5 A)', () => {
  it('bekleyen eski teslim tarihi gönderimi ve sigorta onaylı dosyadaki onay belgesi gönderimi silinmeden İptal, kartı Yerine Geçti; tekrar çalışınca 0', async () => {
    const d = await sigortaliDosya('H-ADM45-K');
    const c = await o.db.connect();
    try {
      const { sigortayaTarihBildir } = await import('../src/teslim_sure.js');
      await sigortayaTarihBildir(c, d.kimlik, '2027-01-20', new Date(), 'http://x', o.K.ds!); // eski akışın bıraktığı kayıt
      const t = await teklif(d);
      const so = (await c.query(`INSERT INTO sigorta_onayi (dosya_ref, teklif_ref, karar, onaylanan_tutar_eur, onay_kanali, onay_tarihi, onaylayan_yetkili, kaydi_yapan_ref, onaylayan_taraf) VALUES ($1,$2,'Tam Onay',150,'KEP',now(),'SG',$3,'Sigorta Şirketi') RETURNING kimlik`, [d.kimlik, t, o.K.ds])).rows[0].kimlik;
      const { sigortayaHazirla, adm45GonderimleriniEsitle } = await import('../src/sigorta_gonderim.js');
      const og = await sigortayaHazirla(c, { dosya: d.kimlik, tur: ONAY_BELGESI, nesne: so, alici: SIGORTA_EP, konu: `${d.dosyaNo} · Sigorta Onay Belgesi`, metin: 'Eski' });
      const tg = (await gonderimler('BLD-02', d.kimlik))[0];
      // SDL-K1: bu yazılar artık kendiliğinden gider; eşitlemenin hedefi olan eski akış kaydı (bekleyen gönderim ve teyit kartı) elle kurulur.
      for (const id of [tg.kimlik, og]) {
        await c.query(`UPDATE sigorta_gonderim SET durum = 'Teyit Bekliyor', otomatik = false WHERE kimlik = $1`, [id]);
        if (!(await teyitKarti(id)).length) await c.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Dış Gönderim Teyidi', 'islem', 'Eski', 'Bekliyor', 'Sigorta Gönderimi', $1, $2)`, [id, o.K.ds]);
        else await c.query(`UPDATE is_karti SET durum = 'Bekliyor' WHERE tur = 'Dış Gönderim Teyidi' AND nesne_kimligi = $1`, [id]);
      }
      expect(tg).toBeTruthy(); expect((await teyitKarti(tg.kimlik))[0].durum).toBe('Bekliyor');
      const r = await adm45GonderimleriniEsitle(c);
      expect(r.teslimTarihi).toBeGreaterThanOrEqual(1); expect(r.onayBelgesi).toBeGreaterThanOrEqual(1);
      for (const id of [tg.kimlik, og]) {
        expect((await o.sup.query(`SELECT durum FROM sigorta_gonderim WHERE kimlik = $1`, [id])).rows[0].durum).toBe('İptal');
        expect((await teyitKarti(id))[0].durum).toBe('Yerine Geçti');
      }
      expect(await adm45GonderimleriniEsitle(c)).toEqual({ teslimTarihi: 0, onayBelgesi: 0 });
      // Eksper onaylı dosyadaki onay belgesi gönderimine dokunulmaz.
      expect((await o.sup.query(`SELECT count(*)::int n FROM sigorta_gonderim g JOIN sigorta_onayi s ON s.kimlik::text = g.nesne_kimligi WHERE g.tur = $1 AND g.durum = 'İptal' AND s.onaylayan_taraf = 'Eksper'`, [ONAY_BELGESI])).rows[0].n).toBe(0);
    } finally { c.release(); }
  });
});

describe('T3-134: adressiz sigorta, Teknik Müdür ve Dosya Sorumlusu değişimi', () => {
  it('sigorta adresi yokken eksper onayında onay belgesi yalnız portala hazırlanır, adres görevi açılır; Dosya Sorumlusu değişince teyit kartı ve görev yeniye geçer', async () => {
    const d = await o.dosyaAc({ sigortaci: 'SG', hasarNo: 'H-T3134', yetkiDurumu: 'Doğrulandı' }, { musteriTuru: 'Sigorta Şirketi' });
    await o.ekipKur(d.kimlik); const t = await teklif(d);
    const belge = await o.belge(d.kimlik, 'ds', 'Eksper Onay Yazısı');
    const r = await o.ist('POST', `/api/teklif/${t}/sigorta-karar`, await o.gir('ds'), { taraf: 'Eksper', karar: 'Tam Onay', kanal: 'KEP', yetkili: 'T3134 Eksper', belge });
    expect(r.statusCode, r.body).toBe(200);
    const g = await gonderimler(ONAY_BELGESI, d.kimlik);
    expect(g.length).toBe(1); expect(g[0]).toMatchObject({ durum: 'Teyit Bekliyor', alici: null });
    expect((await teyitKarti(g[0].kimlik))[0]).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds });
    const adres = async () => (await o.sup.query(`SELECT sahip_kullanici_ref, durum FROM is_karti WHERE tur = 'Sigorta Adresi Bekleniyor' AND nesne_kimligi = $1`, [d.kimlik])).rows;
    expect(await adres()).toEqual([{ sahip_kullanici_ref: o.K.ds, durum: 'Bekliyor' }]);
    await o.sup.query(`UPDATE sigorta_gonderim SET durum = 'Birinci Teyit', birinci_teyit_ref = $2, birinci_teyit_zamani = now() WHERE kimlik = $1`, [g[0].kimlik, o.K.ds]);
    const a = await o.ata(d.kimlik, 'ds2', 'Dosya Sorumlusu', 'opm', { devirNotu: 'Devir' }); expect(a.statusCode, a.body).toBe(200);
    expect((await teyitKarti(g[0].kimlik))[0]).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.ds2 });
    expect((await gonderimler(ONAY_BELGESI, d.kimlik))[0]).toMatchObject({ durum: 'Teyit Bekliyor', birinci_teyit_ref: null });
    expect(await adres()).toEqual([{ sahip_kullanici_ref: o.K.ds2, durum: 'Bekliyor' }]);
  });

  it('Teknik Müdür değişince eski Teknik Müdürde kalan iş emri kartları yeni Teknik Müdüre geçer', async () => {
    const d = await sigortaliDosya('H-T3134-TM');
    const k1 = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, sahip_kullanici_ref, nesne_turu, nesne_kimligi) VALUES ('Firma Ek İş Bildirdi','gorev','T3-134 A',$1,'Dosya',$2) RETURNING kimlik`, [o.K.ty, d.kimlik])).rows[0].kimlik;
    const a = await o.ata(d.kimlik, 'tm', 'Teknik Müdür', 'ty', { devirNotu: 'Devir' }); expect(a.statusCode, a.body).toBe(200);
    expect((await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE kimlik = $1`, [k1])).rows[0].sahip_kullanici_ref).toBe(o.K.tm);
  });
});
