import './saat_dilimi.js'; // DNT-94: ilk satırda kalmalı
import { sozlesmeYenilemeIsle } from './sozlesme_takip.js';
import pg from 'pg';
import { ortamOku } from './ayarlar.js';
import { belgeYururlukIsle } from './belge.js';
import { kuyrukIsle, onayHatirlat } from './bildirim.js';
import { DenemeKutusu, denemeEpostaKutusu, httpSmsGondericisi, netgsmSmsGondericisi, smtpGondericisi } from './sms.js';
import { beklemedeIsle, sureIsle } from './dosya.js';
import { acilIsle } from './acil.js';
import { geciciIthalatHatirlat, musaitlikHatirlat, nobetCagriIsle } from './acil_ek.js';
import { mutabakatIsle } from './onay_ek.js';
import { teslimIsle, teslimOnayOnarimi } from './teslim_ek.js';
import { geciciOnarimIsle, kapsamaRaporIsle, sicilBelgeSureIsle } from './firma_ek.js';
import { kurtarmaOnayHatirlat } from './kurtarma_hatir.js';
import { firmaRaporSureIsle } from './firma_rapor_sure.js';
import { sokulenParcaIsle } from './sokulen_parca.js';
import { cihazKontrolGorevi, destekAylikIstatistik, destekSureIsle } from './destek.js';
import { kilometreIsle } from './kilometre.js';
import { kislikIsle } from './kislik.js';
import { butceIzle } from './risk_rezervi.js';
import { teslimSureIsle } from './teslim_sure.js';
import { tesisTeyitIsle } from './baglama_noktasi.js';
import { fisAsliHatirlat } from './menfaat_masraf.js';
import { ceoMasrafRaporIsle } from './idari_talep.js';
import { policeGozdenGecirIsle } from './firma_police.js';
import { karneKapanisGorevi, puantajGorevi } from './personel_karne.js';
import { masrafTaslakHatirlat } from './ticari.js';
import { isgAylikRapor } from './isg_ek.js';
import { anketGonder } from './memnuniyet.js';
import { kapanisSonrasiIsle } from './kapanis_ek.js';
import { denemeIsle } from './akademi.js';
import { guvenlikTara } from './guvenlik_izleme.js';
import { bulguIstisnaIsle } from './problem.js';
import { sigortaPortalFaturaGorevi, sigortaPortalGorevi } from './sigorta_kurum.js';
import { kararGecikmeHatirlat } from './toplanti_takip.js';
import { disHesapPasifIsle, erisimEskalasyon, erisimIncelemeAc } from './erisim_inceleme.js';
import { gorevUstKademe } from './gorev_erteleme.js';
import { denetimPlaniGorevi } from './ic_denetim_ek.js';
import { uyumTaramaGorevi } from './uyum_tarama.js';
import { sosyalMedyaIsle } from './sosyal_medya.js';
import { sigortaListesiGorevi } from './sigorta_sirketi.js';
import { katkiIzle } from './katki_uyari.js';
import { usulsuzlukTara } from './usulsuzluk.js';
import { yonetimRaporuIsle } from './yonetim_raporu.js';
import { butceSapmaIsle } from './yonetim_takip.js';
import { kartelaEksperRaporuIsle, proformaSureIsle, riskUyariIsle } from './ticari.js';
import { idariUyariIsle } from './idari_ek.js';
import { yetkiSureUyari } from './broker.js';
import { disHizmetIsle } from './surum_hizmet.js';
import { yonetimEkIsle } from './yonetim_ek.js';
import { raporKatalogIsle } from './rapor_katalogu.js';
import { sigortaPerformansIsle } from './sigorta_performans.js';
import { olcumYaz } from './sistem_izleme.js';
import { envanterIsle } from './entegrasyon_envanter.js';
import { kaliteKontrolIsle } from './veri_kalitesi.js';
import { altOrtamIsle } from './sureklilik_ortam.js';
import { tavanDegerlendirmeIsle } from './isletme_gideri.js';
import { ilerlemeOzetiIsle, karadaHatirlatIsle } from './hatirlatma_ek.js';
import { icIlerlemeGorevi } from './ic_ilerleme.js';
import { kurumsalRaporIsle } from './kurumsal_rapor.js';
import { bolgeTuret } from './ana_veri.js';
import { personelDurumIsle } from './ik.js';
import { konumTemizle } from './mobil.js';
import { gunlukKonumTemizle } from './saha_kayit.js';
import { kvkkIsle } from './kvkk.js';
import { yetkiIsle } from './yetki_ek.js';
import { olayIsle } from './guvenlik.js';
import { uyumIsle } from './uyum.js';
import { caymaSureIsle, gorevAyriligiIsle, sozlesmeSureIsle } from './kalan.js';
import { butceDonemiIsle } from './butce.js';
import { saglikIzle, yedekIsle } from './yedek.js';
import { join } from 'node:path';
import { KOK } from './ayarlar.js';
import { sigortaSureIsle } from './sigorta.js';
import { teklifSureIsle } from './teklif.js';
import { alacakIsle } from './ticari.js';
import { kaliteSureIsle } from './kalite.js';
import { tedarikSureIsle } from './tedarik.js';
import { gorevSureIsle, izlemeOzetiGonder, onaySureIsle } from './onay_sure.js';
import { ynt3BosKartlariKapat } from './yontem_raporu.js';
import { markaModelTopluOnayIsle } from './yat.js';
import { belgeKuyruguIsle } from './belge_uret.js';
import { karantinaIsle } from './belge_kural.js';
import { karneAylikIsle } from './karne.js';
import { sahaSureIsle } from './saha_kayit.js';
import { periyodikIsle, toplantiHatirlat } from './toplanti.js';
import { sunucuKur } from './sunucu.js';
import { tcmbKurIsle } from './doviz.js';
import { odemeTakvimiUyariIsle } from './odeme_takvimi.js';
import { sikayetHaftalikIsle } from './garanti_yanit.js';
import { aylikKaliteGostergeleri, kaliteKontrolListesiAylik, kaliteKontrolorAylikRapor, kritikCihazAraDogrulamaTakvimi, sahaGeriBildirimiYillik, teknikOrneklemAylik } from './kalite_disiplin.js';
import { muadilGozdenGecirmeGorevi, tedarikAylikYonetimRaporu, tedarikciAylikPerformans, tedarikciKarneUyarisi } from './tedarik_gosterge.js';
import { ucAylikMaliKontrol } from './ic_denetci.js';
import { sahaSorumlusuIhtiyacIsle } from './dosya.js';
import { acikKonuGecikmeIsle } from './dosya.js';

const e = ortamOku();
{ const k = await (await import('./ayarlar.js')).kasaYukle(e); if (k) { Object.assign(e, ortamOku()); console.log(`Güvenli kasadan ${k.adet} değer okundu (sürüm ${k.surum}).`); } } // YG-1121
process.env.YATONET_ORTAM = e.YATONET_ORTAM ?? 'gelistirme';
if (e.DENEME_GIRIS_KODU && process.env.YATONET_ORTAM !== 'uretim') process.env.DENEME_GIRIS_KODU = e.DENEME_GIRIS_KODU; // DGR-1: yalnız deneme ortamında
if (e.ANTHROPIC_API_KEY) process.env.ANTHROPIC_API_KEY = e.ANTHROPIC_API_KEY; if (e.YZ_EGITIM_DISI_TEYIT) process.env.YZ_EGITIM_DISI_TEYIT = e.YZ_EGITIM_DISI_TEYIT; /* YG-1090 */ // KR-15: yapay zekâ sağlayıcısı (yapay_zeka.ts); anahtar yalnız .env.local'de // YG-1398: dış ileti engeli .env.local'deki ortam değerini de görür
if (e.YATONET_ORTAM === 'egitim') (await import('./egitim.js')).egitimCanliBagla(new pg.Pool({ host: 'localhost', port: 5432, user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: 'yatonet360', max: 2 })); // V-1109: yalnız egitim_basarisi yazılır
const db = new pg.Pool({ host: 'localhost', port: 5432, user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: e.YATONET_ORTAM === 'egitim' ? 'yatonet360_egitim' : 'yatonet360', max: Number(e.YATONET_DB_HAVUZ) > 0 ? Number(e.YATONET_DB_HAVUZ) : 10 }); // YG-1398: eğitim ortamı ayrı veritabanında; TST-1: bağlantı havuzu ortam dosyasından (varsayılan 10; yük testinde 20 iyileştirmedi, darboğaz tek süreç işlemcisi)
// YG-1118: başka ortamın veritabanına, başka anahtarla veya üretimde deneme hesabıyla açılmaz.
if ((await (await import('./ortam_ayrimi.js')).veritabaniHazirBekle(() => import('./ortam_ayrimi.js').then((m) => m.ortamDenetle(db, process.env.YATONET_ORTAM, e.YATONET_SIFRELEME_ANAHTARI!)))) === 'Etiketsiz') console.warn('Uyarı: veritabanında ortam etiketi yok; kurulumu çalıştırınız (npm run kurulum).');
const epostaGonderici = smtpGondericisi(e) ?? denemeEpostaKutusu();
const smsGonderici = (await import('./dis_koruma.js')).smsKoru(netgsmSmsGondericisi(e) ?? httpSmsGondericisi(e) ?? new DenemeKutusu()); // YG-1006: NetGSM (NETGSM_API_ANAHTARI, SMS_BASLIK), yoksa genel HTTP operatörü
const whatsappGonderici = (await import('./whatsapp_gonderici.js')).metaWhatsappGondericisi(e); // YG-1330: WHATSAPP_TELEFON_KIMLIGI ve WHATSAPP_ERISIM_JETONU tanımlıysa Meta resmî API // YG-1538: SMTP tanımlıysa operasyon@ adresinden gerçek gönderim
const s = await sunucuKur({ db, sms: smsGonderici, eposta: epostaGonderici, tarayici: (await import('./nesne_depo.js')).clamavTarayicisi(e) ?? undefined /* YG-602: CLAMAV_ADRESI */, anahtar: e.YATONET_SIFRELEME_ANAHTARI!, guvenliCerez: e.YATONET_ORTAM === 'uretim', webAdresi: e.WEB_ADRESI || 'http://127.0.0.1:5173' /* DNM-2: deneme tüneli veya sunucu alan adı .env.local WEB_ADRESI ile */ });
await s.listen({ host: '127.0.0.1', port: 3001 });
// YG-523: zamanlanmış işler; hata bir sonraki turu durdurmaz.
const baglam = { db, whatsapp: whatsappGonderici, sms: smsGonderici, eposta: (await import('./dis_koruma.js')).epostaKoru(epostaGonderici), anahtar: e.YATONET_SIFRELEME_ANAHTARI!, guvenliCerez: false, webAdresi: e.WEB_ADRESI || 'http://127.0.0.1:5173' /* DNM-2: deneme tüneli veya sunucu alan adı .env.local WEB_ADRESI ile */ };
import { sicilKaliteAylik } from './firma_ek.js';
import { beklemeMuhafazaIsle } from './bekleme_muhafaza.js';
import { tesisTalepIsle } from './portallar.js';
import { hizmetHesabiIsle, isZamanlayici, zamanlanmisIsDenetimi } from './zamanlayici.js';
// YG-1316: her grup tekil çalışır; çakışma, gecikme ve hata kaydedilir, denetim Bilgi İşlem Uzmanına uyarı açar.
const { zamanla } = isZamanlayici(db, (m) => s.log.error(m));
zamanla('Zamanlanmış İş Denetimi', 'zamanlanmış iş gecikme ve çakışma uyarıları', 300_000, () => [zamanlanmisIsDenetimi(db)]);
zamanla('Hizmet Hesabı Denetimi', 'kullanılmayan hizmet hesaplarının askıya alınması', 3_600_000, () => [hizmetHesabiIsle(db)]); // YG-1000
zamanla('Sertifika Süresi', 'süresi dolacak dış sertifika hatırlatması', 3_600_000, () => [import('./akademi.js').then((m) => m.sertifikaSureIsle(db))]); // YG-936
zamanla('Entegrasyon Anahtarı Süresi', 'süresi dolacak entegrasyon anahtarlarının yenileme görevi', 3_600_000, () => [import('./api_surum.js').then((m) => m.anahtarSureIsle(db))]); // YG-1303
zamanla('Bildirim Kuyruğu', 'giden e-posta, SMS ve WhatsApp bildirimleri', 30_000, () => [kuyrukIsle(baglam)]);
zamanla('WhatsApp Şablon İncelemesi', 'iç onaylı WhatsApp şablonlarının Meta incelemesine gönderimi ve sonucu', 900_000, () => [import('./whatsapp_gonderici.js').then((m) => m.metaSablonIsle(db, e))]); // YG-571
zamanla('Nesne Depolama Eşitleme', 'belgelerin nesne depolamaya eşitlenmesi', 3_600_000, () => [import('./nesne_depo.js').then(async (m) => m.depoEsitle(db, e, new (await import('./depo.js')).Depo().kok))]); // YG-1270
zamanla('Bütçe Kapanış Görüntüsü', 'kapanan dosyaların bütçe görüntüsünün yazılması', 3_600_000, () => [import('./risk_rezervi.js').then((m) => m.butceKapanisIsle(db))]); // KR-16, YG-961
zamanla('Piyasa Bilgi Kuru', 'piyasa bilgi kurunun (EUR, USD, GBP) alınması', 900_000, () => [import('./doviz.js').then((m) => m.piyasaKurIsle(db, e))]); // YG-1324
const anlik = (await import('./mobil.js')).anlikGondericisi(e); // YG-508: FCM_* veya APNS_* tanımlıysa
zamanla('Mobil Anlık Bildirim', 'sistem içi bildirimlerin etkin mobil cihazlara anlık bildirimi', 30_000, () => [import('./mobil.js').then((m) => m.anlikBildirimIsle(db, anlik))]);
zamanla('İYS Bildirimi', 'ticari elektronik ileti onay ve geri almalarının İYS bildirimi', 600_000, () => [import('./hesabim.js').then((m) => m.iysBildirimIsle(db, e))]); // YG-1208, YG-1211, YG-1329
zamanla('Onay Hatırlatmaları', 'bekleyen onay hatırlatmaları', 300_000, () => [onayHatirlat(db), import('./ihbar.js').then((m) => m.doganGorevIsle(db)), import('./zorluk.js').then((m) => m.zorlukGoreviIsle(db))]); // YG-1588: zorluk katsayısı görevi // YG-1465: doğan görev yarı süre ve dolum uyarısı
zamanla('İhbar ve Hasar Kart Eşitleme', 'açılış bekleyen ihbarların açılış kartı ve hasar dosyası kart izin listesi', 300_000, () => [import('./ihbar.js').then((m) => m.ihbarAcilisKartlariTamamla(db)), import('./is_motoru.js').then((m) => m.hasarIzinListesiUygula(db)), import('./is_motoru.js').then((m) => m.eskiKuralKartlariKapat(db))]); // K33 (uygulayıcı bildirimi 01.01.2027)
zamanla('Sistem Ölçümleri', 'sistem izleme ölçümleri ve kapasite uyarıları', 60_000, () => [olcumYaz(db)]);
zamanla('Toplantı Hatırlatmaları', 'toplantı hatırlatmaları', 60_000, () => [toplantiHatirlat(db)]);
zamanla('Saatlik Süreç Kontrolleri', 'muhafaza, periyodik iş, mutabakat, teslim, geçici onarım, personel durumu, masraf, İSG raporu, KVKK, yetki, güvenlik olayı, uyum, cayma ve görev ayrılığı görevleri', 3_600_000, () => [beklemeMuhafazaIsle(db, new Date(), baglam.webAdresi), periyodikIsle(db), mutabakatIsle(db), teslimIsle(db), geciciOnarimIsle(db), personelDurumIsle(db), import('./ikiz_gorev.js').then((m) => m.rolDevriIsle(db)), masrafTaslakHatirlat(db), isgAylikRapor(db), konumTemizle(db), gunlukKonumTemizle(db), kvkkIsle(db), yetkiIsle(db), olayIsle(db), uyumIsle(db), caymaSureIsle(db), gorevAyriligiIsle(db), tesisTalepIsle(db)]);
// YG-1274: yedek ve YG-1186: sağlık izleme
const YEDEK = { veritabani: 'yatonet360', superParola: e.POSTGRES_SUPER_PAROLA!, anahtar: e.YATONET_SIFRELEME_ANAHTARI!, klasor: e.YATONET_YEDEK_KLASORU || join(KOK, '.yedek'), ikinciKlasor: e.YATONET_YEDEK_IKINCI || undefined, depoKok: e.YATONET_DEPO || join(KOK, '.veri', 'belgeler') };
zamanla('Yedek ve Sağlık İzleme', 'gece yedeği ve sistem sağlık uyarıları', 1_800_000, () => [saglikIzle(db, YEDEK.klasor), yedekIsle(db, YEDEK)]);
zamanla('Belge ve Bütçe Dönemi', 'belge yürürlük, bütçe dönemi, müsaitlik ve geçici ithalat hatırlatmaları', 3_600_000, () => [belgeYururlukIsle(db), butceDonemiIsle(db), musaitlikHatirlat(db), geciciIthalatHatirlat(db)]);
zamanla('Dosya Süreleri', 'dosya süre uyarıları ve eskalasyonları', 60_000, () => [sureIsle(db), import('./dosya.js').then((m) => m.sahaSorumlusuIkazIsle(db))]); // SSU-1
// YG-1652: sistem öz denetimi; sıklık gününde 02:00'de.
zamanla('Sistem Öz Denetimi', 'sistem öz denetim raporu', 3_600_000, () => [import('./oz_denetim.js').then((m) => m.ozDenetimZamanla(db))]);
zamanla('Neden? Metni Görevleri', 'öncelikli onay işleri için Neden? metni hazırlık görevleri (HG-2)', 3_600_000, () => [import('./neden_metni.js').then((m) => m.nedenGorevleriAc(db))]);
zamanla('Ana Veri Etkisi', 'ana veri değişikliği görevleri', 3_600_000, () => [import('./ana_veri_etki.js').then((m) => m.anaVeriEtkiIsle(db))]); // YG-1240
zamanla('Beklemedeki Dosyalar', 'beklemedeki dosya ve belge süresi görevleri', 3_600_000, () => [beklemedeIsle(db), import('./dosya.js').then((m) => m.belgeSuresiIsle(db))]); // YG-1440
zamanla('Teklif ve Sözleşme Süreleri', 'teklif geçerlilik ve sözleşme süre uyarıları', 3_600_000, () => [teklifSureIsle(db), sozlesmeSureIsle(db)]); // YG-147
void import('./uyum.js').then(async (u) => { await u.uyumFaturaKartlariniBirlestir(db); await u.uyumEskiFaturaGorevleriniKapat(db); await u.uyumKdvGorevleriniKapat(db); }).catch((h) => s.log.error(h.message)); // K40 (U5): UYM-1/UYM-2 birleştirme açılışta bir kez; saatlik tur ilk kez bir saat sonra çalışır. K41 UYM-Ö2: eski MUM-009 görevleri de açılışta kapanır
tcmbKurIsle(db).catch((h) => s.log.error(h.message)); zamanla('Kur ve Ödeme Takvimi', 'TCMB kuru, ödeme takvimi uyarıları, haftalık şikâyet raporu, saha sorumlusu ihtiyacı ve açık konu gecikmesi', 3_600_000, () => [tcmbKurIsle(db), odemeTakvimiUyariIsle(db), sikayetHaftalikIsle(db), sahaSorumlusuIhtiyacIsle(db), acikKonuGecikmeIsle(db)]); // YG-1356: TCMB günlük kur; YG-918 ödeme takvimi uyarısı
zamanla('Alacak, Kalite ve Tedarik Süreleri', 'alacak adımları, kalite ve tedarik süre uyarıları', 3_600_000, () => [alacakIsle(db), kaliteSureIsle(db), tedarikSureIsle(db)]);
zamanla('Onay ve Görev Süreleri', 'onay ve görev süre uyarıları, belge üretim kuyruğu ve karantina', 60_000, () => [onaySureIsle(db), gorevSureIsle(db), izlemeOzetiGonder(db), markaModelTopluOnayIsle(db) /* SDL-M6 */, ynt3BosKartlariKapat(db) /* YNT-3: kutu işaretlenmemiş dosyada kalan Hazırla görevi kapanır */, teslimOnayOnarimi(db) /* Y-01 (K38): teslim onayında takılı kalan dosyalar */, belgeKuyruguIsle(baglam), karantinaIsle(baglam)]);
zamanla('Numara Güncelliği', 'dosya tarafı telefon doğrulamasının 12 aylık güncellik süresi', 24 * 3_600_000, () => [import('./numara_dogrulama.js').then((m) => m.numaraGuncellikIsle(db))]); // YG-517
zamanla('Kurumsal E-posta', 'kurumsal kutuların eşitlenmesi ve aktarılmamış e-posta uyarısı', 60_000, () => [import('./gelen_eposta.js').then((m) => m.epostaEsitle(db)), import('./gelen_eposta.js').then((m) => m.aktarilmamisEpostaUyar(db))]); // YG-1538, YG-568
zamanla('WhatsApp Aktarım Süresi', 'dosyaya aktarılmamış WhatsApp iletisi uyarısı', 60_000, () => [import('./gelen_ileti.js').then((m) => m.aktarilmamisIletiUyar(db))]); // YG-012
zamanla('Dönemsel Görevler', 'sigorta, karne, kışlık, bütçe, teslim, anket, güvenlik taraması, erişim incelemesi, rapor ve diğer dönemsel görevler', 3_600_000, () => [sigortaSureIsle(db), karneAylikIsle(db), sokulenParcaIsle(db), kilometreIsle(db), kislikIsle(db), butceIzle(db), teslimSureIsle(db), tesisTeyitIsle(db), fisAsliHatirlat(db), ceoMasrafRaporIsle(db), policeGozdenGecirIsle(db), karneKapanisGorevi(db), puantajGorevi(db), anketGonder(db, baglam.webAdresi), kapanisSonrasiIsle(db, baglam.webAdresi), denemeIsle(db), guvenlikTara(db), bulguIstisnaIsle(db), sigortaPortalGorevi(db), sigortaPortalFaturaGorevi(db), kararGecikmeHatirlat(db), erisimIncelemeAc(db), erisimEskalasyon(db), disHesapPasifIsle(db), gorevUstKademe(db), denetimPlaniGorevi(db), uyumTaramaGorevi(db), sosyalMedyaIsle(db), sigortaListesiGorevi(db), katkiIzle(db), usulsuzlukTara(db), yonetimRaporuIsle(db), idariUyariIsle(db), yetkiSureUyari(db), disHizmetIsle(db), yonetimEkIsle(db), raporKatalogIsle(db), sigortaPerformansIsle(db), envanterIsle(db), kaliteKontrolIsle(db), altOrtamIsle(db), tavanDegerlendirmeIsle(db), ilerlemeOzetiIsle(db), karadaHatirlatIsle(db), sozlesmeYenilemeIsle(db), icIlerlemeGorevi(db), kurumsalRaporIsle(db), bolgeTuret(db), kapsamaRaporIsle(db), sahaSureIsle(db), butceSapmaIsle(db), proformaSureIsle(db), sicilBelgeSureIsle(db), riskUyariIsle(db), kartelaEksperRaporuIsle(db), import('./banka.js').then((m) => m.bankaAySonuIsle(db)), import('./yaptirim.js').then((m) => m.yaptirimTaramaIsle(db)), import('./faturasiz.js').then((m) => m.faturasizIsIsle(db))]); // YG-1482 // YG-905: ay sonu eşleşmeyen banka hareketleri
zamanla('Kalite ve Destek Raporları', 'acil müdahale, sicil kalitesi, kurtarma, destek, kalite raporları, tedarikçi performansı ve nöbet çağrıları', 60_000, () => [acilIsle(db), sicilKaliteAylik(db), kurtarmaOnayHatirlat(db), destekSureIsle(db), destekAylikIstatistik(db), kaliteKontrolListesiAylik(db) /* SDL-M9 */, kaliteKontrolorAylikRapor(db), sahaGeriBildirimiYillik(db), teknikOrneklemAylik(db), kritikCihazAraDogrulamaTakvimi(db), aylikKaliteGostergeleri(db), tedarikciAylikPerformans(db), tedarikAylikYonetimRaporu(db), tedarikciKarneUyarisi(db), muadilGozdenGecirmeGorevi(db), ucAylikMaliKontrol(db), cihazKontrolGorevi(db), firmaRaporSureIsle(db), nobetCagriIsle(db)]);
