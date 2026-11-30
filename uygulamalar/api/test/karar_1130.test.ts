import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// CEO 30.11.2026 kararları: YAP-2 (onay yetkisi kullanıcı niteliği), TN-29 (bilgi sınıfı politikası), YG-099 (gümrük müşaviri talimatı), TN-27 (teknik ret / ticari kayıp), KS-1.
const KADRO = { cg: 'CEO', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', ds: 'Dosya Sorumlusu', bim: 'Bilgi İşlem Müdürü', opm: 'Operasyon Müdürü', oy: 'Operasyon Yöneticisi', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür' };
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
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, {})).statusCode).toBe(409);
    await o.sup.query(`UPDATE yat SET bayrak = 'Malta', yabanci_yat_belge_gecerlilik = '2099-01-01', turkiye_kalis_bitis = '2030-06-30' WHERE kimlik = $1`, [yt]);
    const on = (await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, { ad: 'Müşavir Deneme' })).json().metin as string;
    expect(on).toContain('Malta'); expect(on).toContain('Yabancı Yat Belgesi'); expect(on).toContain('30.06.2030'); expect(on).toContain(d.dosyaNo); expect(on).not.toMatch(/\[[^\]]+\]/);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri/onizleme`, ds, { dil: 'en' })).json().metin).toContain('customs brokerage');
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/gumruk-musaviri`, ds, { ad: 'Müşavir Deneme' })).statusCode).toBe(400);
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, nesne_turu, nesne_kimligi) VALUES ('Gümrük Müşaviri Görevlendirme', 'gorev', 'Deneme', 'Bekliyor', 'Dosya', $1)`, [d.kimlik]).catch(() => undefined);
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
  it('TN-23, YG-1567: Destek Hattı yalnız CEO girer; girilmeden M8 ve düğme çıkmaz, girilince çıkar', async () => {
    await o.sup.query(`DELETE FROM sirket_bilgisi WHERE anahtar = 'destek_hatti'`);
    expect((await o.ist('GET', '/api/destek-hatti')).json()).toEqual({ telefon: null });
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const { dosyaBilgi, iletisim } = await import('../src/belge_uret.js'); const { matbuYukle } = await import('../src/matbu.js'); await matbuYukle(o.db);
    expect(await iletisim(o.db, await dosyaBilgi(o.db, d.kimlik, ''), 'tr')).toEqual([]);
    expect((await o.ist('POST', '/api/sirket-bilgisi', await o.gir('ds'), { anahtar: 'destek_hatti', deger: '+90 555 000 00 00' })).statusCode).toBe(404);
    const cg = await o.gir('cg');
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'destek_hatti', deger: 'abc' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'yok', deger: '1' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/sirket-bilgisi', cg, { anahtar: 'destek_hatti', deger: '+90 555 000 00 00' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/destek-hatti')).json()).toEqual({ telefon: '+90 555 000 00 00' });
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
    expect((await o.ist('GET', '/api/teknik-pano', await o.gir('ty'))).json().yontem).toEqual([]);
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
