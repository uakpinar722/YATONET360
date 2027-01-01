import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO 30.11.2026 kararları: YAP-2 (onay yetkisi kullanıcı niteliği), TN-29 (bilgi sınıfı politikası), YG-099 (gümrük müşaviri talimatı), TN-27 (teknik ret / ticari kayıp), KS-1.
const KADRO = { cg: 'CEO', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', ds: 'Dosya Sorumlusu', bim: 'Bilgi İşlem Uzmanı', opm: 'Operasyon Müdürü', oy: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_karar_1130', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('YAP-2: onay makamı kullanıcı niteliği (YG-164)', () => {
  it('limit kişi kaydından okunur; kayıt yoksa rol parametresi; yalnız CEO gerekçeyle tanımlar', async () => {
    const { sonMakam } = await import('../src/teklif.js');
    expect(await sonMakam(o.db, 6000)).toBe('Genel Müdür Yardımcısı'); // TİD parametresi 5.000,00 EUR
    const tid = await o.gir('tid'); const ceo = await o.gir('cg');
    const kendi = (await o.ist('GET', '/api/onay-yetkisi', tid)).json(); expect(kendi.duzenler).toBe(false);
    expect(kendi.satirlar[0].nitelik.find((n: { rol: string }) => n.rol === 'Ticari İşler Direktörü')).toMatchObject({ limitEur: 5000, kaynak: 'Rol Parametresi' });
    expect((await o.ist('POST', '/api/onay-yetkisi', tid, { kullanici: o.K.tid, rol: 'Ticari İşler Direktörü', limitEur: 7000, gerekce: 'Görev dağılımı kararı gereği' })).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.tid, rol: 'Ticari İşler Direktörü', limitEur: 7000 })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.ds, rol: 'Ticari İşler Direktörü', limitEur: 7000, gerekce: 'Görev dağılımı kararı gereği' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.tid, rol: 'Ticari İşler Direktörü', limitEur: 999999, gerekce: 'Görev dağılımı kararı gereği' })).json().hata).toContain('aşamaz');
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.tid, rol: 'Ticari İşler Direktörü', limitEur: 7000, gerekce: 'Yetki devri kararı' })).statusCode).toBe(200);
    expect(await sonMakam(o.db, 6000)).toBe('Ticari İşler Direktörü');
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.tid, rol: 'Ticari İşler Direktörü', limitEur: 5500, gerekce: 'Yeniden düzenleme' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, count(*)::int n FROM onay_yetkisi WHERE kullanici_ref = $1 GROUP BY durum ORDER BY durum`, [o.K.tid])).rows).toEqual([{ durum: 'Geçmiş', n: 1 }, { durum: 'Yürürlükte', n: 1 }]);
    expect(await sonMakam(o.db, 6000)).toBe('Genel Müdür Yardımcısı');
    // DNT-34: GMY limiti yürürlükteki TİD limitinin (5.500,00) altına indirilemez.
    expect((await o.ist('POST', '/api/onay-yetkisi', ceo, { kullanici: o.K.gmy, rol: 'Genel Müdür Yardımcısı', limitEur: 5000, gerekce: 'Görev dağılımı kararı gereği' })).json().hata).toContain('altında olamaz');
    const ceoGor = (await o.ist('GET', '/api/onay-yetkisi', ceo)).json(); expect(ceoGor.duzenler).toBe(true);
    expect(ceoGor.makamlar.find((m: { rol: string }) => m.rol === 'CEO').limitEur).toBeNull();
    const dsN = (await o.ist('GET', '/api/onay-yetkisi', await o.gir('ds'))).json().satirlar[0].nitelik[0]; expect(dsN.kaynak).toBe('Parasal Yetki Yok');
  });
});

describe('TN-29: bilgi sınıfı politikası (YG-1176)', () => {
  it('dört sınıfın davranışı tek tablodan; kayıt türleri sınıflanır; Kritik bağlantıyla paylaşılmaz', async () => {
    const { paylasimHatasi, kayitSinifi } = await import('../src/bilgi_sinifi.js');
    expect(paylasimHatasi('Kritik', 1, 'Görüntüle')).toContain('Kritik');
    expect(paylasimHatasi('Gizli', 31, 'İndir')).toContain('30 gün'); expect(paylasimHatasi('Gizli', 7, 'İndir')).toBeNull();
    expect(kayitSinifi('veri_ihlali', 'IHL-10', 'Açık Eşleme')).toBe('Kritik'); expect(kayitSinifi('dosya', 'OPS-5', 'Açık Eşleme')).toBe('Gizli'); expect(kayitSinifi('resmi_tatil', null, 'Tanım Verisi')).toBe('Kurumsal');
    expect((await o.ist('GET', '/api/bilgi-sinifi/politika')).statusCode).toBeGreaterThanOrEqual(400);
    const r = (await o.ist('GET', '/api/bilgi-sinifi/politika', await o.gir('bim'))).json();
    expect(r.politika.map((p: { sinif: string }) => p.sinif)).toEqual(['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik']);
    expect(r.politika.find((p: { sinif: string }) => p.sinif === 'Kritik').sifreleme).toContain('AES-256-GCM');
    expect(r.sayim['Kamuya Açık']).toBe(0); expect(r.sayim.Gizli).toBeGreaterThan(0); expect(r.kayitlar.some((k: { sinif: string }) => k.sinif === 'Kritik')).toBe(true);
  });
});

describe('YG-099: gümrük müşaviri talimatı (BLD-109)', () => {
  it('yalnız yabancı bayrakta; önizleme dosyadan doldurulur; gönderim kaydı tutulur ve görev kapanır', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    const yt = (await o.sup.query(`SELECT yat_ref FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].yat_ref;
    await o.sup.query(`UPDATE yat SET bayrak = 'Türkiye' WHERE kimlik = $1`, [yt]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, {})).json().metin).toBeNull();
    await o.sup.query(`UPDATE yat SET bayrak = 'Malta', yabanci_yat_belge_gecerlilik = '2099-01-01', turkiye_kalis_bitis = '2030-06-30' WHERE kimlik = $1`, [yt]);
    const on = (await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, { ad: 'Müşavir Deneme' })).json().metin as string;
    expect(on).toContain('Malta'); expect(on).toContain('Yabancı Yat Belgesi'); expect(on).toContain('30.06.2030'); expect(on).toContain(d.dosyaNo); expect(on).not.toMatch(/\[[^\]]+\]/);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, { dil: 'en' })).json().metin).toContain('customs brokerage');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri`, ds, { ad: 'Müşavir Deneme' })).statusCode).toBe(400);
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Gümrük Müşaviri Görevlendirme', 'gorev', 'Deneme', 'Bekliyor', 'Dosya', $1, $2)`, [d.kimlik, o.K.ds]); // DNT-23: sahipsiz kart eklenemiyordu, kapanış kontrolü boşa geçiyordu
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri`, ds, { ad: 'Müşavir Deneme', eposta: 'musavir@ornek.com' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM gonderim WHERE olay_anahtari LIKE $1`, [`bld109:${r.json().kimlik}%`])).rows[0].n).toBeGreaterThan(0);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/gumruk-musaviri`, ds)).json()[0]).toMatchObject({ musavir_adi: 'Müşavir Deneme', eposta: 'musavir@ornek.com' });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Gümrük Müşaviri Görevlendirme' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d.kimlik])).rows[0].n).toBe(0);
  });
});

describe('TN-27 ve KS-1', () => {
  it('teknik ret ve ticari kayıp ayrı sayılır; ücret bandı toplantısı tutarsız gösterilir', async () => {
    const d = await o.dosyaAc();
    const ekle = (muhatap: string, karar: string | null, statu: string) => o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, hazirlayan_ref, statu, gonderim_zamani, karar, karar_zamani, onay_limit_tutari_eur) VALUES ($1,$2,$3,20,$4,$5,'2026-10-02',$6,'2026-10-10',1000)`, [`T-TN27-${Math.random()}`, d.kimlik, muhatap, o.K.ds, statu, karar]);
    await ekle('Sigorta Şirketi', 'Ret', 'Karar'); await ekle('Sigorta Şirketi', 'Kısmi Onay', 'Karar'); await ekle('Yat Sahibi', 'Ret', 'Karar'); await ekle('Kurumsal Müşteri', null, 'Süresi Doldu');
    const v = (await o.ist('GET', '/api/ticari/gostergeler?donem=2026-10', await o.gir('tid'))).json();
    expect(v.teknikRet).toEqual({ adet: 1, kismiOnay: 1, tutarEur: 1000 }); expect(v.ticariKayip).toEqual({ adet: 2, tutarEur: 2000 });
    expect(Object.keys(v.ucretBandi)).toEqual(['sonGozdenGecirme', 'bantSayisi', 'buYilYapildi', 'durum']); expect(JSON.stringify(v.ucretBandi)).not.toMatch(/alt_tl|ust_tl/);
  });
  it('KS-1: yürürlükteki karne parametresinde Koşullu Kabul 80', async () => {
    expect((await o.sup.query(`SELECT deger->>'kosullu_kabul' k FROM karne_parametresi WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`)).rows[0].k).toBe('80');
  });
});

describe('CEO 30.11.2026 ikinci parti: tam işlem kataloğu, ölçüm kapsamı, şirket bilgileri', () => {
  it('TN-20: LGM-2026-013 tam katalog yüklüdür (63 / 351 / 1.297 / 5.018), dalgıçlık alt branşı dahil; işlem araması üst branşları döner', async () => {
    const s = Object.fromEntries((await o.sup.query(`SELECT duzey, count(*)::int n FROM brans_kodu GROUP BY duzey`)).rows.map((r) => [r.duzey, r.n]));
    expect(s).toEqual({ 'Ana Branş': 63, 'Alt Branş': 351, 'Tali Branş': 1297, İşlem: 5018 });
    expect((await o.sup.query(`SELECT count(*)::int n FROM brans_kodu WHERE kod LIKE 'KURTARMA-01.06.%' AND duzey = 'İşlem'`)).rows[0].n).toBe(12);
    const ds = await o.gir('ds');
    const l = (await o.ist('GET', `/api/islem-katalogu/secim?q=${encodeURIComponent('sualtı')}`, ds)).json() as { kod: string; ana_kod: string; alt_kod: string; tali_kod: string }[];
    const d = l.find((x) => x.kod.startsWith('KURTARMA-01.06')); expect(d).toBeDefined(); expect(d).toMatchObject({ ana_kod: 'KURTARMA-01', alt_kod: 'KURTARMA-01.06' });
    expect((await o.ist('GET', `/api/islem-katalogu/secim?ust=KURTARMA-01.06.01`, ds)).json().map((x: { kod: string }) => x.kod)).toEqual(['KURTARMA-01.06.01-I01', 'KURTARMA-01.06.01-I02', 'KURTARMA-01.06.01-I03']);
    expect((await o.ist('GET', `/api/islem-katalogu/cocuk`, ds)).json()).toHaveLength(63);
  });
  it('TN-18: ölçülemeyen göstergeler canlı listelenir; yetkisize kapalı', async () => {
    expect((await o.ist('GET', '/api/personel-karne/olcum-kapsami', await o.gir('ds'))).statusCode).toBe(404);
    const v = (await o.ist('GET', '/api/personel-karne/olcum-kapsami', await o.gir('cg'))).json();
    expect(v.toplam).toBeGreaterThan(200); expect(v.olculen + v.olculemeyen.length).toBe(v.toplam); expect(v.olculemeyen.length).toBeGreaterThan(0);
  });
  it('TN-23, YG-1567, VSH-1: Destek Hattını sahibi birim (Teknik ve Operasyon Direktörlüğü; ORG-B1) girer, CEO ve diğer birimler yalnız görür; girilmeden M8 ve düğme çıkmaz', async () => {
    await o.sup.query(`DELETE FROM sirket_bilgisi WHERE anahtar = 'destek_hatti'`);
    expect((await o.ist('GET', '/api/destek-hatti')).json()).toMatchObject({ telefon: null });
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const { dosyaBilgi, iletisim } = await import('../src/belge_uret.js'); const { matbuYukle } = await import('../src/matbu.js'); await matbuYukle(o.db);
    expect(await iletisim(o.db, await dosyaBilgi(o.db, d.kimlik, ''), 'tr')).toEqual([]);
    expect((await o.ist('POST', '/api/sirket-bilgisi', await o.gir('bim'), { anahtar: 'destek_hatti', deger: '+90 555 000 00 00' })).statusCode).toBe(403); // başka birim
    expect((await o.ist('POST', '/api/sirket-bilgisi', await o.gir('cg'), { anahtar: 'destek_hatti', deger: '+90 555 000 00 00' })).statusCode).toBe(403); // CEO-1
    const ca = (await o.ist('GET', '/api/sirket-bilgisi', await o.gir('cg'))).json(); expect(ca.duzenler).toBe(false); expect(ca.alanlar.find((x: { anahtar: string }) => x.anahtar === 'destek_hatti').sahip).toBe('Teknik ve Operasyon Direktörlüğü');
    const cg = await o.gir('opm');
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'destek_hatti', deger: 'abc' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'yok', deger: '1' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'destek_hatti', deger: '+90 555 000 00 00' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/destek-hatti')).json()).toMatchObject({ telefon: '+90 555 000 00 00' });
    const m8 = await iletisim(o.db, await dosyaBilgi(o.db, d.kimlik, ''), 'tr'); expect(m8[0]).toContain('7/24 Destek Hattımıza +90 555 000 00 00');
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Şirket Bilgisi Güncellendi'`)).rows[0].n).toBeGreaterThan(0);
  });
});

describe('YG-045: hedef süre atama anından', () => {
  it('devirde süre yeni kişinin atama anından aynı uzunlukla başlar; Kritikte kaymaz; kimlik birleştirmede değişmez', async () => {
    const { kartAc, kartDevret } = await import('../src/is_motoru.js');
    const once = new Date(Date.now() - 3 * 3_600_000);
    const k = await kartAc(o.db, { tur: 'Deneme Görevi', kategori: 'gorev', baslik: 'Devir', sahipKullanici: o.K.ds, sonZaman: new Date(once.getTime() + 2 * 3_600_000), simdi: once });
    const kr = await kartAc(o.db, { tur: 'Deneme Görevi', kategori: 'gorev', baslik: 'Kritik', oncelik: 'Kritik', sahipKullanici: o.K.ds, sonZaman: new Date(once.getTime() + 2 * 3_600_000), simdi: once });
    const s0 = (await o.sup.query(`SELECT son_zaman, atama_zamani FROM is_karti WHERE kimlik = $1`, [kr])).rows[0];
    expect(await kartDevret(o.db, { kartlar: [k, kr], yeniSahip: o.K.tid!, sureYeniden: true })).toHaveLength(2);
    const r = (await o.sup.query(`SELECT son_zaman, atama_zamani, sahip_kullanici_ref FROM is_karti WHERE kimlik = $1`, [k])).rows[0];
    expect(r.sahip_kullanici_ref).toBe(o.K.tid);
    expect(Math.abs(new Date(r.son_zaman).getTime() - new Date(r.atama_zamani).getTime() - 2 * 3_600_000)).toBeLessThan(1000);
    expect(new Date(r.son_zaman).getTime()).toBeGreaterThan(Date.now() + 3_600_000);
    expect(new Date((await o.sup.query(`SELECT son_zaman FROM is_karti WHERE kimlik = $1`, [kr])).rows[0].son_zaman).getTime()).toBe(new Date(s0.son_zaman).getTime());
    const s1 = (await o.sup.query(`SELECT son_zaman FROM is_karti WHERE kimlik = $1`, [k])).rows[0].son_zaman;
    await kartDevret(o.db, { eskiSahip: o.K.tid!, yeniSahip: o.K.gmy!, sureYeniden: false });
    expect(new Date((await o.sup.query(`SELECT son_zaman FROM is_karti WHERE kimlik = $1`, [k])).rows[0].son_zaman).getTime()).toBe(new Date(s1).getTime());
  });
});

describe('YG-1588: Teknik Müdür ekranında yöntem raporu ve muadil parça bölümleri', () => {
  it('onay bekleyen rapor ve listede olmayan muadil parça ayrı bölümde döner; yalnız Teknik Müdür görür', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO yontem_raporu (rapor_no, dosya_ref, kapsam, malzeme_tablosu, uygulama_sirasi, durum, hazirlayan_ref, muadil_parcalar) VALUES ($1,$2,'Kapsam','Malzeme','Sıra','Onayda',$3,ARRAY['MP-1130-X'])`, [`YR-${Date.now()}`, d.kimlik, o.K.tu]);
    const v = (await o.ist('GET', '/api/teknik-pano', await o.gir('tm'))).json();
    expect(v.yontem.some((r: { dosya_no: string }) => r.dosya_no === d.dosyaNo)).toBe(true);
    expect(v.muadil.find((x: { muadil: string }) => x.muadil === 'MP-1130-X')).toMatchObject({ listede: false });
    expect((await o.ist('POST', '/api/onayli-parca', await o.gir('tm'), { orijinal: 'OP-1130', muadil: 'MP-1130-X', dayanak: 'Klas Onayı' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/teknik-pano', await o.gir('tm'))).json().muadil.find((x: { muadil: string }) => x.muadil === 'MP-1130-X').listede).toBe(true);
    expect((await o.ist('GET', '/api/teknik-pano', await o.gir('tu'))).json().yontem ?? []).toEqual([]); // R01: Teknik Yönetici kalktı (ty de Teknik Müdür); Teknik Müdür olmayan rol görmez
  });
});

describe('YG-665, YG-667: kendi kayıt tablosu olan Ek II formlarının PDF çıktısı', () => {
  it('kayıt tablosu katalogdan bulunur; dosya erişimi olan LGM personeli kutu düzeninde PDF indirir; sistem alanları basılmaz', async () => {
    const { formTablosu, kayitPdfTanimi } = await import('../src/kayit_pdf.js');
    expect((await formTablosu(o.db, 'FR-UYG-007'))?.tablo).toBe('acik_konu'); expect((await formTablosu(o.db, 'KL-TEK-002'))?.tablo).toBe('kontrol_listesi_kaydi');
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const k = (await o.sup.query(`INSERT INTO acik_konu (konu_no, dosya_ref, baslik, sahip_ref, hedef_tarih, olusturan_ref) VALUES ($1,$2,'Pervane balans kontrolü',$3,'2026-12-15',$3) RETURNING kimlik`, [`AK-${Date.now()}`, d.kimlik, o.K.ds])).rows[0].kimlik as string;
    const t = (await kayitPdfTanimi(o.db, 'FR-UYG-007', k))!.t;
    expect(t.dosyaNo).toBe(d.dosyaNo); expect(t.icKayit).toBe(true);
    const al = (t.bolumler[0] as { alanlar: { et: string; deger: string }[] }).alanlar;
    expect(al.some((a) => a.deger === 'Pervane balans kontrolü')).toBe(true); expect(al.some((a) => a.deger === '15.12.2026')).toBe(true);
    expect(al.some((a) => a.deger === k || a.deger === d.kimlik || a.deger === o.K.ds)).toBe(false);
    const r = await o.ist('GET', `/api/form-pdf/FR-UYG-007/${k}`, await o.gir('ds')); expect(r.statusCode).toBe(200); expect(r.headers['content-type']).toContain('application/pdf');
    expect((await o.ist('GET', `/api/form-pdf/FR-UYG-007/${k}`, await o.gir('bim'))).statusCode).toBe(404); // dosyaya erişimi yok
    expect((await o.ist('GET', `/api/form-pdf/YOK/${k}`, await o.gir('ds'))).statusCode).toBe(404);
  });
});

describe('YG-1161: dosya içi erişim düzeyi', () => {
  it('Kritik düzeyde tüm dosya yetkisi tek başına açmaz; ekip, CEO ve GMY görür; düzeyi yalnız Operasyon Müdürü, GMY veya CEO gerekçeyle değiştirir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const tid = await o.gir('tid'); const opm = await o.gir('opm');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, tid)).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/erisim-seviyesi`, tid, { seviye: 'Kritik (erişim grubu)', gerekce: 'Hassas dosya' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/erisim-seviyesi`, opm, { seviye: 'Kritik (erişim grubu)' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/erisim-seviyesi`, opm, { seviye: 'Kritik (erişim grubu)', gerekce: 'Hassas dosya' })).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, tid)).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/dosya?kapsam=tum', tid)).json().some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(false);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('gmy'))).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).statusCode).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/erisim-seviyesi`, await o.gir('cg'))).json()).toMatchObject({ seviye: 'Kritik (erişim grubu)', duzenler: true });
  });
});

describe('YG-1349: modül kataloğu', () => {
  it('on altı modül sırayla; hedef sayfa ve bölümler ekranda gerçekten var; rol ve izinle süzülür', async () => {
    const { readdirSync, readFileSync } = await import('node:fs'); const { join } = await import('node:path');
    const { MODUL_KATALOGU, kullaniciKatalogu } = await import('../src/modul_katalogu.js');
    expect(MODUL_KATALOGU.map((m) => m.ad)).toEqual(['Ana Sayfa', 'İhbar ve Dosya', 'Keşif', 'Fiyat Teklifi', 'Onay', 'İş Emri ve Firma Portalı', 'Mobil Saha', 'Kalite Test ve Kabul', 'Fatura ve Tahsilat', 'Firma Sicili ve Harita', 'Toplantılar', 'Akademi ve Karne', 'Masraf', 'İzin', 'Duyurular', 'Raporlar ve Yönetim']);
    const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
    const kaynak = readdirSync(WEB).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(join(WEB, f), 'utf8')).join('\n');
    const panel = readFileSync(join(WEB, 'Panel.tsx'), 'utf8');
    for (const m of MODUL_KATALOGU) {
      for (const h of m.hedefler) {
        expect(panel, `${m.ad} → ${h.sayfa}`).toMatch(new RegExp(`\n    ${h.sayfa}: `));
        if (h.bolum) expect(kaynak.includes(`className="bolum">${h.bolum}`) || kaynak.includes(`<Bolum b="${h.bolum}"`) || kaynak.includes(`<summary>${h.bolum}`) || kaynak.includes(`<span className="oz-bas">${h.bolum}</span>`) || kaynak.includes(`baslik="${h.bolum}"`) || kaynak.includes(`: '${h.bolum}'`), `${m.ad} → ${h.bolum}`).toBe(true);
      }
      for (const d of m.dosyaIci ?? []) expect(kaynak.includes(`className="bolum">${d}`) || kaynak.includes(`<Bolum b="${d}"`) || kaynak.includes(`baslik="${d}"`), `${m.ad} → dosya içi ${d}`).toBe(true);
    }
    const ds = kullaniciKatalogu(['Dosya Sorumlusu'], ['firma.kayit']);
    expect(ds.find((m) => m.kod === 'M09')!.hedefler.map((h) => h.sayfa)).toEqual(['dosya']);
    expect(ds.find((m) => m.kod === 'M10')!.hedefler.map((h) => h.sayfa)).toEqual(['sicil', 'idari']);
    expect(kullaniciKatalogu(['Dosya Sorumlusu'], []).find((m) => m.kod === 'M10')!.hedefler.map((h) => h.sayfa)).toEqual(['idari']);
    expect(ds.find((m) => m.kod === 'M07')).toMatchObject({ mobil: true, erisim: true, hedefler: [] });
    const ceo = (await o.ist('GET', '/api/modul-katalogu', await o.gir('cg'))).json();
    expect(ceo.kaynak).toBeUndefined(); // CEO 15.12.2026: ekranda cilt atfı yok
    expect(ceo.moduller).toHaveLength(16); expect(ceo.moduller.every((m: { erisim: boolean }) => m.erisim)).toBe(true);
    expect(ceo.moduller.find((m: { kod: string }) => m.kod === 'M16').hedefler[0]).toEqual({ sayfa: 'ticgosterge', ad: 'Göstergeler ve Bütçe', bolum: null });
    const dsK = (await o.ist('GET', '/api/modul-katalogu', await o.gir('ds'))).json();
    expect(dsK.moduller.find((m: { kod: string }) => m.kod === 'M16').hedefler.some((h: { sayfa: string }) => h.sayfa === 'ticgosterge')).toBe(false);
    expect((await o.ist('GET', '/api/modul-katalogu')).statusCode).toBeGreaterThanOrEqual(400);
  });
});

describe('YG-1366: iş kuralları katmanı', () => {
  it('durum geçişi, Beklemede sayacı, onay limiti ve eskalasyon tek katmandan; dosya statüsü sözlük dışına geçemez', async () => {
    const k = await import('../src/is_kurali.js');
    expect((await k.gecisDenetle(o.db, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı' })).izinli).toBe(false);
    const kap = await k.gecisDenetle(o.db, { kayitTuru: 'dosya', eski: 'Kapalı', yeni: 'Aktif' });
    expect(kap.izinli).toBe(true);
    expect((await k.gecisDenetle(o.db, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Kontrollü Askıda' })).hatalar[0]).toContain('açıklama zorunludur');
    const uy = await k.gecisDenetle(o.db, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Kontrollü Askıda', aciklama: 'Müşteri talebi', kullanici: o.K.ds! });
    expect(uy).toMatchObject({ izinli: true, yetkiliRol: 'Operasyon Müdürü' }); expect(uy.uyarilar[0]).toContain('Operasyon Müdürü');
    expect((await k.gecisDenetle(o.db, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Aktif' })).izinli).toBe(true);
    expect((await k.gecisDenetle(o.db, { kayitTuru: 'olmayan_tur', eski: 'A', yeni: 'B' })).uyarilar[0]).toContain('tanımlı değildir');
    await expect(k.gecisZorla(o.db, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı' })).rejects.toMatchObject({ statusCode: 409, name: 'KuralHatasi' });
    const d = await o.dosyaAc(); const { statuYaz } = await import('../src/dosya.js');
    const once = (await o.sup.query(`SELECT statu, asama FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    await expect(statuYaz(o.db, { kimlik: d.kimlik, statu: once.statu, asama: once.asama }, { statu: 'Teknik Kapalı', asama: once.asama }, 'Deneme', o.K.opm!)).rejects.toThrow('izinli değildir');
    expect((await o.sup.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].statu).toBe(once.statu);
    expect(k.beklemedeSayacDurur({ neden: 'Bilgi', nedenAciklamasi: 'sayaç işler' })).toBe(false);
    expect(k.beklemedeSayacDurur({ neden: 'Eksper', nedenAciklamasi: 'sayaç durur' })).toBe(true);
    expect(k.beklemedeSayacDurur({ neden: 'Eksper', nedenAciklamasi: 'sayaç durur', isEmri: true })).toBe(false);
    expect(k.beklemedeSayacDurur({ neden: 'Parça', nedenAciklamasi: 'sayaç yalnız tedarikçi kaynaklı gecikmede durur' })).toBe(false);
    expect(k.beklemedeSayacDurur({ neden: 'Parça', nedenAciklamasi: 'sayaç yalnız tedarikçi kaynaklı gecikmede durur', tedarikciKaynakli: true })).toBe(true);
    expect(await k.limitDenetle(o.db, o.K.tid!, 3000)).toMatchObject({ yeterli: true, rol: 'Ticari İşler Direktörü' });
    expect(await k.limitDenetle(o.db, o.K.tid!, 50_000_000)).toMatchObject({ yeterli: false, makam: 'CEO' });
    expect(await k.limitDenetle(o.db, o.K.cg!, 50_000_000)).toMatchObject({ yeterli: true, limitEur: null });
    expect(await k.limitDenetle(o.db, o.K.ds!, 10)).toMatchObject({ yeterli: false, makam: 'Ticari İşler Direktörü' });
    const normal = (await k.eskalasyonPlani(o.db)).find((x) => x.oncelik === 'Normal')!;
    expect(normal.adimlar).toEqual([{ adim: 'Uyarı', dakika: normal.onaySuresiDk - 30 }, { adim: 'Süre Doldu', dakika: normal.onaySuresiDk }, { adim: 'Üst Kademeye Geçti', dakika: normal.onaySuresiDk + 60 }]);
    const ds = await o.gir('ds');
    const r = (await o.ist('GET', '/api/is-kurali/dosya', ds)).json();
    expect(r.durumlar.find((x: { durum: string }) => x.durum === 'Aktif').izinliGecisler).toContain('Kontrollü Askıda');
    expect(r.beklemede.find((x: { neden: string }) => x.neden === 'Bilgi').sayac).toBe('İşler');
    expect(r.limitler.map((x: { makam: string }) => x.makam)).toEqual(['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO']);
    expect((await o.ist('GET', '/api/is-kurali/olmayan_tur', ds)).statusCode).toBe(404);
    const dn = (await o.ist('POST', '/api/is-kurali/denetle', ds, { kayitTuru: 'dosya', eski: 'Aktif', yeni: 'Onaylandı', tutarEur: 100 })).json();
    expect(dn.izinli).toBe(false); expect(dn.limit).toMatchObject({ yeterli: false });
    expect((await o.ist('POST', '/api/is-kurali/denetle', ds, { kayitTuru: 'dosya' })).statusCode).toBe(400);
  });
});

describe('YG-537: hedef süre, duraklama, uyarı, eskalasyon ve vekâlet tek kuralda', () => {
  it('türe özgü eşik yoksa öncelik parametresi; eşik girilince tür kuralı; mesleki karar üst kademeye geçmez', async () => {
    const { isTuruKurali } = await import('../src/is_kurali.js');
    const n = await isTuruKurali(o.db, 'Fiyat Teklifi Onayı', 'Yüksek');
    expect(n.kaynak).toBe('Öncelik Parametresi'); expect(n.onay.hedefSureDk).toBe(120);
    expect(n.onay.adimlar.map((a) => [a.adim, a.dakika])).toEqual([['Uyarı', 90], ['Süre Doldu', 120], ['Üst Kademeye Geçti', 180]]);
    expect(n.gorev.eskalasyonSaat).toBe(24); expect(n.duraklama.nedenler.length).toBeGreaterThan(0); expect(n.vekalet).toContain('vekile');
    expect((await isTuruKurali(o.db, 'Kalite Planı', 'Kritik')).onay.adimlar.map((a) => [a.adim, a.dakika])).toEqual([['Uyarı', 20], ['Süre Doldu', 30], ['Yeniden Uyarı', 90]]);
    await o.sup.query(`INSERT INTO gorev_turu_esigi (tur, onay_sure_dk, uyari_once_dk, eskalasyon_saat, gerekce, guncelleyen_ref) VALUES ('YG537 Deneme', 600, 60, 48, 'Deneme eşiği', $1) ON CONFLICT (tur) DO NOTHING`, [o.K.cg!]);
    const e = await isTuruKurali(o.db, 'YG537 Deneme');
    expect(e).toMatchObject({ kaynak: 'Görev Türü Eşiği', esikGerekcesi: 'Deneme eşiği', onay: { hedefSureDk: 600, uyariOnceDk: 60 }, gorev: { eskalasyonSaat: 48 } });
    const ds = await o.gir('ds');
    expect((await o.ist('GET', '/api/is-kurali/is-turu/YG537%20Deneme?oncelik=Kritik', ds)).json().onay.hedefSureDk).toBe(600);
    expect((await o.ist('GET', '/api/is-kurali/is-turu/Deneme?oncelik=Acil', ds)).statusCode).toBe(400);
    expect((await o.ist('GET', '/api/is-kurali/dosya', ds)).statusCode).toBe(200);
  });
});

describe('YG-960, YG-961: kayıtlardan ölçülen ek karne göstergeleri', () => {
  it('Resmî Gazete haftalık tarama sürekliliği ve idari talep karşılama süresi kayıtlardan hesaplanır', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const { olculebilir } = await import('../src/personel_karne.js');
    for (const [r, g] of [['Hukuk, Risk ve Uyum Direktörü', 'KVKK başvuru yanıt süresi'], ['Paydaş Yönetimi Uzmanı', 'Belge güncelliği'], ['Teknik Uzman', 'Keşif raporu süresi'], ['Ticari İşler Direktörü', 'Teklif dönüşüm oranı']] as const) expect(olculebilir(r, g), `${r} · ${g}`).toBe(true);
    await o.sup.query(`INSERT INTO resmi_gazete_tarama (donem, tarama_zamani, tarayan_ref) VALUES ('2025-W10', '2025-03-07 10:00+03', $1), ('2025-W11', NULL, NULL)`, [o.K.cg!]);
    expect((await o.db.query(E['Hukuk ve Uyum Uzmanı']!['Resmî Gazete tarama sürekliliği']!.sql, [o.K.cg!, '2025-03'])).rows[0]).toMatchObject({ payda: '2', pay: '1' });
    await o.sup.query(`INSERT INTO idari_talep (talep_no, talep_eden_ref, konu, gerekce, olusturma_zamani, teslim_zamani) VALUES ('IDT-YG960-1', $1, 'Deneme', 'Deneme', '2025-03-03 09:00+03', '2025-03-07 16:00+03'), ('IDT-YG960-2', $1, 'Deneme', 'Deneme', '2025-03-03 09:00+03', '2025-03-14 16:00+03'), ('IDT-YG960-3', $1, 'Deneme', 'Deneme', '2025-03-04 09:00+03', NULL)`, [o.K.ds!]);
    expect((await o.db.query(E['İdari İşler Uzmanı']!['İdari talep karşılama süresi']!.sql, [o.K.cg!, '2025-03'])).rows[0]).toMatchObject({ payda: '3', pay: '1' });
  });
});

describe('YG-1241: tek müşteri ana kaydı', () => {
  it('dosya tarafı ana kayda kendiliğinden bağlanır; aynı kişi tekrar açılmaz; sigorta şirketi tüzel kayıttır; teklif ve fatura muhatabı ana kayda bağlanır', async () => {
    const d1 = await o.dosyaAc(); const d2 = await o.dosyaAc();
    expect((await o.sup.query(`SELECT count(*)::int n FROM dosya_tarafi WHERE taraf_ref IS NULL`)).rows[0].n).toBe(0);
    const ekle = async (d: string, rol: string, ad: string, tel: string | null, unvan: string | null = null) => (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, telefon, kurulus_unvani) VALUES ($1,$2,$3,$4,$5) RETURNING taraf_ref`, [d, rol, ad, tel, unvan])).rows[0].taraf_ref as string;
    const k1 = await ekle(d1.kimlik, 'Kaptan', 'Kaptan Yg Bin', '+90 532 111 22 33'); const k2 = await ekle(d2.kimlik, 'Kaptan', 'KAPTAN YG BİN', '0532 111 22 33');
    expect(k2).toBe(k1);
    expect(await ekle(d2.kimlik, 'Kaptan', 'Başka Kaptan', '0532 111 22 33')).not.toBe(k1); // telefon aynı, ad farklı: ayrı kişi
    const s1 = await ekle(d1.kimlik, 'Sigorta Şirketi', 'Hasar Yetkilisi', null, 'YG1241 Sigorta A.Ş.'); const s2 = await ekle(d2.kimlik, 'Sigorta Şirketi', 'YG1241 SİGORTA A.Ş.', null);
    expect(s2).toBe(s1);
    expect((await o.sup.query(`SELECT kisi_turu, musteri_turu, taraf_rolleri, telefon FROM taraf WHERE kimlik = $1`, [s1])).rows[0]).toMatchObject({ kisi_turu: 'Tüzel kişi', musteri_turu: 'Sigorta Şirketi', taraf_rolleri: ['Sigorta Şirketi'], telefon: null });
    expect((await o.sup.query(`SELECT muhatap_taraf($1, 'Sigorta Şirketi') s, muhatap_taraf($1, 'Yat Sahibi') y, (SELECT y.yat_sahibi_ref FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1) beklenen`, [d1.kimlik])).rows[0]).toMatchObject({ s: s1 });
    const ys = (await o.sup.query(`SELECT muhatap_taraf($1, 'Yat Sahibi') y, (SELECT t.taraf_ref FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif LIMIT 1) t, (SELECT y.yat_sahibi_ref FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1) s`, [d1.kimlik])).rows[0];
    expect(ys.y).toBe(ys.t ?? ys.s);
    await expect(o.sup.query(`UPDATE dosya_tarafi SET taraf_ref = NULL WHERE dosya_ref = $1`, [d1.kimlik])).rejects.toThrow();
    const r = (await o.ist('GET', `/api/dosya/${d2.kimlik}`, await o.gir('cg'))).json();
    expect(r.taraflar.find((t: { kisi_adi_soyadi: string }) => t.kisi_adi_soyadi === 'KAPTAN YG BİN').diger_dosya).toBe(1);
  });
});

describe('YG-1143: iş kartı ve dosya yazmaları sahibi modülün arayüzünden', () => {
  it('kart seçimi boşsa reddedilir; seçimle kapatma ve güncelleme yalnız seçilen kartlara dokunur', async () => {
    const db = o.sup as never;
    const { kartAc, kartlariKapat, kartGuncelle, kartSecimKosulu } = await import('../src/is_motoru.js');
    expect(() => kartSecimKosulu({}, [])).toThrow(/boş/);
    const nesne = `yg1143-${Date.now()}`; const rol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0].kimlik;
    const a = await kartAc(db, { tur: 'YG1143 Deneme', kategori: 'islem', baslik: 'A', sahipRol: rol, nesneTuru: 'Deneme', nesneKimligi: nesne });
    const b = await kartAc(db, { tur: 'YG1143 Deneme', kategori: 'islem', baslik: 'B', sahipRol: rol, nesneTuru: 'Deneme', nesneKimligi: `${nesne}-2` });
    expect(await kartGuncelle(db, { tur: 'YG1143 Deneme', nesne, durum: ['Bekliyor'] }, { oncelik: 'Yüksek', ozetEk: ' ek' })).toBe(1);
    expect(await kartlariKapat(db, { tur: 'YG1143 Deneme', nesneBenzer: `${nesne}%`, baslikBenzer: 'A' }, 'Geri Çekildi')).toBe(1);
    const r = (await o.sup.query(`SELECT kimlik, durum, oncelik, ozet, kapanma_zamani IS NOT NULL kapali FROM is_karti WHERE kimlik = ANY($1::uuid[]) ORDER BY baslik`, [[a, b]])).rows;
    expect(r).toMatchObject([{ durum: 'Geri Çekildi', oncelik: 'Yüksek', ozet: ' ek', kapali: true }, { durum: 'Bekliyor', oncelik: 'Normal', kapali: false }]);
  });
  it('dosya alanı arayüzle yazılır; korunan alan ve koşulsuz alt kayıt güncellemesi reddedilir; koşul sağlanmazsa yazılmaz', async () => {
    const db = o.sup as never;
    const { dosyaAlanYaz, ekipAtamasiGuncelle, SIMDI } = await import('../src/dosya_arayuz.js');
    const d = await o.dosyaAc();
    await expect(dosyaAlanYaz(db, d.kimlik, { dosya_no: 'X' })).rejects.toThrow(/yazılamaz/);
    await expect(dosyaAlanYaz(db, d.kimlik, { 'yat_karada = true; --': true })).rejects.toThrow(/yazılamaz/);
    await expect(ekipAtamasiGuncelle(db, {}, { bitis_zamani: SIMDI })).rejects.toThrow(/zorunludur/);
    expect((await dosyaAlanYaz(db, d.kimlik, { vefat_temsilci: 'Deneme' }, { kosul: { vefat_isareti: true } })).rowCount).toBe(0);
    const r = await dosyaAlanYaz(db, d.kimlik, { yat_karada: true, guncelleme_zamani: SIMDI }, { donus: ['dosya_no', 'yat_karada'] });
    expect(r.rows[0]).toMatchObject({ dosya_no: d.dosyaNo, yat_karada: true });
  });
});
