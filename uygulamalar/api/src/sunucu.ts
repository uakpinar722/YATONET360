import './saat_dilimi.js'; // DNT-94: ilk satırda kalmalı
import { rotaYollari } from './rota.js';
import { denemeGirisYollari, rolOnizlemeYollari } from './kimlik_deneme.js';
import { denemeSenaryoYollari } from './kimlik_deneme_senaryo.js';
import { faturasizYollari } from './faturasiz.js';
import { icKayitYollari } from './ic_kayit.js';
import { yapayZekaYollari } from './yapay_zeka.js';
import { operasyonHaritasiYollari } from './operasyon_haritasi.js';
import { yaptirimYollari } from './yaptirim.js';
import { bankaYollari } from './banka.js';
import { webhookYollari } from './webhook.js';
import { gelenIletiYollari } from './gelen_ileti.js';
import { gelenEpostaYollari } from './gelen_eposta.js';
import { paydasYollari } from './paydas.js';
import { onMuhasebeYollari } from './on_muhasebe.js';
import { whatsappSablonYollari } from './whatsapp_gonderici.js';
import { numaraDogrulamaYollari } from './numara_dogrulama.js';
import { akilliBaglantiYollari } from './akilli_baglanti.js';
import { sesKaydiYollari } from './ses_kaydi.js';
import { santralYollari } from './santral.js';
import { seritYollari } from './serit.js';
import { pazarlamaIletisiYollari } from './pazarlama.js';
import { kesintiKaydiYollari } from './kesinti_kaydi.js';
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import { belgeYollari } from './belge.js';
import { erisimYollari } from './erisim.js';
import { hesabimYollari } from './hesabim.js';
import { vekaletYollari } from './vekalet.js';
import { hesapKurtarmaYollari } from './hesap_kurtarma.js';
import { dosyaYollari } from './dosya.js';
import { ihbarYollari } from './ihbar.js';
import { iletisimYollari } from './iletisim.js';
import { yatYollari } from './yat.js';
import { ilkGirisYollari } from './ilk_giris.js';
import { isYollari } from './is_motoru.js';
import { isGonderimYollari } from './is_gonderim.js';
import { kimlikYollari, type Baglam } from './kimlik.js';
import { onayYollari } from './onay.js';
import { portalYollari } from './portal.js';
import { acilYollari } from './acil.js';
import { firmaYollari } from './firma.js';
import { ticariYollari } from './ticari.js';
import { ticariBaglantiYollari } from './ticari_baglanti.js';
import { guvenlikAjanYollari } from './guvenlik_ajan.js';
import { yedekAjanYollari } from './yedek_ajan.js';
import { belgeImzaYollari } from './belge_imza.js';
import { konumYollari } from './ana_konum.js';
import { sahaSorumlusuYollari } from './saha_sorumlusu.js';
import { ceoYazismaYollari } from './ceo_yazisma.js';
import { ticariEkranYollari } from './ticari_ekran.js';
import { firmaEk1Yollari } from './firma_ek1.js';
import { sahaDogrulamaYollari } from './saha_dogrulama.js';
import { saklamaKapsamiYollari } from './saklama_kapsami.js';
import { bilgiSinifiYollari } from './bilgi_sinifi.js';
import { onayYetkisiYollari } from './onay_yetkisi.js';
import { sirketBilgisiYollari } from './sirket_bilgisi.js';
import { kayitPdfYollari } from './kayit_pdf.js';
import { kaliteYollari } from './kalite.js';
import { kaliteDisiplinYollari } from './kalite_disiplin.js';
import { kaliteOrtakYollari } from './kalite_ortak.js';
import { acilFiyatYollari } from './acil_fiyat.js';
import { tedarikGostergeYollari } from './tedarik_gosterge.js';
import { hukukiMetinYollari } from './hukuki_metin.js';
import { sigortaPanelYollari } from './sigorta_panel.js';
import { riskKaliteYollari } from './risk_kalite.js';
import { icDenetciYollari } from './ic_denetci.js';
import { tedarikYollari } from './tedarik.js';
import { yatDegeriYollari } from './yat_degeri.js';
import { sigortaGonderimYollari } from './sigorta_gonderim.js';
import { tesisTedarikciYollari } from './portallar.js';
import { raporYollari } from './rapor.js';
import { sigortaYollari } from './sigorta.js';
import { eksperYollari } from './eksper.js';
import { yardimYollari } from './yardim.js';
import { sigortaEk2Yollari } from './sigorta_ek2.js';
import { kurumHesapYollari } from './kurum_hesap.js';
import { karneYollari } from './karne.js';
import { sahaKayitYollari } from './saha_kayit.js';
import { kurumsalYollari } from './kurumsal.js';
import { odemeYollari } from './odeme.js';
import { vergiYollari } from './vergi.js';
import { alacakYollari } from './alacak.js';
import { acilEkYollari } from './acil_ek.js';
import { onayEkYollari } from './onay_ek.js';
import { teslimEkYollari } from './teslim_ek.js';
import { firmaEkYollari } from './firma_ek.js';
import { ikYollari } from './ik.js';
import { ikPlanYollari } from './ik_plan.js';
import { yetkiMatrisiYollari } from './yetki_matrisi.js';
import { rolTanimiYollari } from './rol_tanimi.js';
import { bolgeKatsayisiYollari } from './bolge_katsayisi.js';
import { yatTakvimYollari } from './yat_takvim.js';
import { aydinlatmaAcikYollari } from './aydinlatma_acik.js';
import { arayuzMetniYollari } from './arayuz_metni.js';
import { isEmriBagYollari } from './is_emri_bag.js';
import { sigortaTutarYollari } from './sigorta_tutar.js';
import { kapasiteIstisnasiYollari } from './kapasite_istisnasi.js';
import { egitimYollari } from './egitim.js';
import { imzaBeyaniYollari } from './imza_beyani.js';
import { islakKabulYollari } from './islak_kabul.js';
import { yatEkipmanYollari } from './yat_ekipman.js';
import { nedenMetniYollari } from './neden_metni.js';
import { yaziliIhtarYollari } from './yazili_ihtar.js';
import { yetkiliMalikYollari } from './yetkili_malik.js';
import { maliKontrolYollari } from './mali_kontrol.js';
import { garantiMaliYollari } from './garanti_mali.js';
import { katalogAdFarkiYollari } from './katalog_ad_farki.js';
import { yedieminYollari } from './yediemin.js';
import { mobilYollari } from './mobil.js';
import { kvkkYollari } from './kvkk.js';
import { yetkiEkYollari } from './yetki_ek.js';
import { guvenlikYollari } from './guvenlik.js';
import { yedekYollari } from './yedek.js';
import { istekBaglami } from './denetim.js';
import { alanYollari } from './alan.js';
import { uyumYollari } from './uyum.js';
import { kalanYollari } from './kalan.js';
import { teyitYollari } from './teyit.js';
import { firmaTesisYollari } from './firma_tesis.js';
import { destekYollari } from './destek.js';
import { yatGecmisYollari } from './yat_gecmis.js';
import { kilometreYollari } from './kilometre.js';
import { kislikYollari } from './kislik.js';
import { ertelenenYollari } from './ertelenen.js';
import { tutanakEkYollari } from './tutanak_ek.js';
import { resmiOnayYollari } from './resmi_onay.js';
import { ticariAtamaYollari } from './ticari_atama.js';
import { kesifTalebiYollari } from './kesif_talebi.js';
import { prosesYollari } from './proses.js';
import { yontemRaporuYollari } from './yontem_raporu.js';
import { riskRezerviYollari } from './risk_rezervi.js';
import { teslimSureYollari } from './teslim_sure.js';
import { topluOdemeYollari } from './toplu_odeme.js';
import { sigortaFarkYollari } from './sigorta_fark.js';
import { baglamaNoktasiYollari } from './baglama_noktasi.js';
import { anaVeriYollari } from './ana_veri.js';
import { menfaatMasrafYollari } from './menfaat_masraf.js';
import { idariTalepYollari } from './idari_talep.js';
import { seyahatYollari } from './seyahat.js';
import { personelEkYollari } from './personel_ek.js';
import { firmaPoliceYollari } from './firma_police.js';
import { personelKarneYollari } from './personel_karne.js';
import { zorlukYollari } from './zorluk.js';
import { memnuniyetYollari } from './memnuniyet.js';
import { kapanisEkYollari } from './kapanis_ek.js';
import { akademiYollari } from './akademi.js';
import { guvenlikIzlemeYollari } from './guvenlik_izleme.js';
import { veriSozluguYollari } from './veri_sozlugu.js';
import { problemYollari } from './problem.js';
import { arsivFirmaYollari } from './arsiv_firma.js';
import { onDegerlendirmeYollari } from './on_degerlendirme.js';
import { kurtarmaSonucYollari } from './kurtarma_sonuc.js';
import { kurtarmaMaliYollari } from './kurtarma_mali.js';
import { kayitBirlestirmeYollari } from './kayit_birlestirme.js';
import { hesapBirlestirmeYollari } from './hesap_birlestirme.js';
import { kararKontrolYollari } from './karar_kontrol.js';
import { pazarlamaYollari, sigortaKurumYollari } from './sigorta_kurum.js';
import { erisimIncelemeYollari } from './erisim_inceleme.js';
import { etikDenetimYollari } from './etik_denetim.js';
import { gorevErtelemeYollari } from './gorev_erteleme.js';
import { beklemeMuhafazaYollari } from './bekleme_muhafaza.js';
import { durumBoyutlariYollari } from './durum_boyutlari.js';
import { onayKaydiYollari } from './onay_kaydi.js';
import { ucretBandiYollari } from './ucret_bandi.js';
import { kurumTalebiYollari } from './kurum_talebi.js';
import { gelenTalepYollari } from './gelen_talep.js';
import { tedarikDagitimYollari } from './tedarik_dagitim.js';
import { isgEkYollari } from './isg_ek.js';
import { ozDenetimYollari } from './oz_denetim.js';
import { kilitRolYollari } from './kilit_rol.js';
import { ikizGorevYollari } from './ikiz_gorev.js';
import { icDenetimEkYollari } from './ic_denetim_ek.js';
import { uyumTaramaYollari } from './uyum_tarama.js';
import { sosyalMedyaYollari } from './sosyal_medya.js';
import './silsile.js'; // YG-1555 açılış kancası
import { sigortaSirketiYollari } from './sigorta_sirketi.js';
import { disaAktarimYollari } from './disa_aktarim.js';
import { ilkKapsamYollari } from './ilk_kapsam.js';
import { kritikBulguYollari } from './kritik_bulgu.js';
import { geriYuklemeYollari } from './geri_yukleme.js';
import { ikEpostaYollari } from './ik_eposta.js';
import { varlikYollari } from './varlik.js';
import { randevuYollari } from './randevu.js';
import { iletisimBilgisiYollari } from './iletisim_bilgisi.js';
import { zamanlayiciYollari } from './zamanlayici.js';
import { sahiplikYollari } from './sahiplik.js';
import { firmaIslevKancasi, firmaIslevYollari } from './firma_islev.js';
import { aramaSuzgeciKancasi } from './arama_suzgeci.js';
import { markaModelYollari } from './marka_model.js';
import { yonetimRaporuYollari } from './yonetim_raporu.js';
import { nakitKarlilikYollari } from './nakit_karlilik.js';
import { yonetimPanosuYollari } from './yonetim_panosu.js';
import { icIlerlemeYollari } from './ic_ilerleme.js';
import { kurumsalRaporYollari } from './kurumsal_rapor.js';
import { entegrasyonYollari } from './entegrasyon.js';
import { entegrasyonUzlastirmaYollari } from './entegrasyon_uzlastirma.js';
import { kartelaNormYollari } from './kartela_norm.js';
import { topluDuzeltmeYollari } from './toplu_duzeltme.js';
import { kesintiYollari } from './kesinti.js';
import { firmaHaritasiYollari } from './firma_haritasi.js';
import { gocYollari } from './goc.js';
import { gostergeYollari } from './gosterge.js';
import { raporBelgeYollari } from './rapor_belge.js';
import { idariEkYollari } from './idari_ek.js';
import { brokerYollari } from './broker.js';
import { surumHizmetYollari } from './surum_hizmet.js';
import { durumSozluguYollari } from './durum_sozlugu.js';
import { isGorunumuYollari } from './is_gorunumu.js';
import { yonetimEkYollari } from './yonetim_ek.js';
import { raporKataloguYollari } from './rapor_katalogu.js';
import { analizYollari } from './analiz.js';
import { masterPlanYollari } from './master_plan.js';
import { sigortaPerformansYollari } from './sigorta_performans.js';
import { yonetimTakipYollari } from './yonetim_takip.js';
import { olcumKur, sistemIzlemeYollari } from './sistem_izleme.js';
import { kapasiteYollari } from './kapasite.js';
import { ozelGunYollari } from './ozel_gun.js';
import { dovizYollari } from './doviz.js';
import { odemeTakvimiYollari } from './odeme_takvimi.js';
import { entegrasyonEnvanterYollari } from './entegrasyon_envanter.js';
import { veriKalitesiYollari } from './veri_kalitesi.js';
import { sureklilikOrtamYollari } from './sureklilik_ortam.js';
import { isletmeGideriYollari } from './isletme_gideri.js';
import { anaVeriEkYollari } from './ana_veri_ek.js';
import { islemKataloguYollari } from './islem_katalogu.js';
import { modulKataloguYollari } from './modul_katalogu.js';
import { isKuraliYollari } from './is_kurali.js';
import { hatirlatmaEkYollari } from './hatirlatma_ek.js';
import { gorselGizlilikYollari } from './gorsel_gizlilik.js';
import { formKataloguYollari } from './form_katalogu.js';
import { teklifMaddeYollari } from './teklif_madde.js';
import { calismaBelgesiYollari } from './calisma_belgesi.js';
import { genelFormYollari } from './genel_form.js';
import { teknikCizimYollari } from './teknik_cizim.js';
import { dosyaYazismaYollari } from './dosya_yazisma.js';
import { whatsappAktarimYollari } from './whatsapp_aktarim.js';
import { apiSurumYollari, GUNCEL_SURUM, surumYolu } from './api_surum.js';
import { kurtarmaEk1Yollari } from './kurtarma_ek1.js';
import { lehtarMuvafakatYollari } from './lehtar_muvafakat.js';
import { garantiYanitYollari } from './garanti_yanit.js';
import { kontrolListesiYollari } from './kontrol_listesi.js';
import { belgeOnceligiYollari } from './belge_onceligi.js';
import { kapsamToplantisiYollari } from './kapsam_toplantisi.js';
import { acilDegerlendirmeYollari } from './acil_degerlendirme.js';
import { sablonSurumYollari } from './sablon_surum.js';
import { sozlesmeTakipYollari } from './sozlesme_takip.js';
import { belgeKuralYollari } from './belge_kural.js';
import { garantiBelgesiYollari } from './garanti_belgesi.js';
import './belge_bag_ek.js'; // YG-606: Yat, Taraf ve Ödeme bağları
import { butceYollari } from './butce.js';
import { kritikAnahtari } from './depo.js';
import { sahaYollari } from './saha.js';
import { teklifYollari } from './teklif.js';
import { kesifPaketiYollari } from './teklif_kesif.js';
import { kartelaOneriYollari } from './kartela_oneri.js'; // FKL-K6
import { ilIlceYollari } from './il_ilce.js';
import { onarimTaslagiYollari } from './firma_onarim.js';
import { teknikKabulYollari } from './teknik_kabul.js';
import { kapanisOzetiYollari } from './kapanis_ozeti.js';
import { toplantiYollari } from './toplanti.js';
import { yetkiYollari } from './yetki.js';

export async function sunucuKur(b: Baglam) {
  // YG-524: üretim dışı ortamda gerçek sağlayıcı yalnız test alıcısına gönderir; diğer iletiler deneme kutusuna yönlenir.
  { const k = await import('./dis_koruma.js'); b = { ...b, sms: k.smsKoru(b.sms), eposta: k.epostaKoru(b.eposta) }; }
  // YG-1398: eğitim ortamında yalnız deneme kutusu kullanılır; gerçek SMS/e-posta sağlayıcısıyla eğitim sunucusu açılmaz.
  if ((await import('./egitim.js')).egitimOrtami() && (!(b.sms instanceof (await import('./sms.js')).DenemeKutusu))) throw new Error('Eğitim ortamı gerçek ileti sağlayıcısıyla başlatılamaz.');
  // YG-1146: her istek ilişki kimliğiyle izlenir. YG-1147: istek gövdesi günlüğe yazılmaz.
  const s = Fastify({ logger: process.env.VITEST ? false : { level: 'info', serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0] }) } }, genReqId: () => randomUUID(), bodyLimit: 64 * 1024, rewriteUrl: (r) => surumYolu(r.url ?? '/') }); // YG-1302: /api/v1 → güncel sürüm
  await s.register(cookie);
  kritikAnahtari(b.anahtar); // DEP-1a
  await (await import('./ayarlar.js')).kuralYukle(b.db).catch(() => undefined); // YG-1712, YG-1713
  await (await import('./pdf.js')).sirketAltBilgisiYukle(b.db).catch(() => undefined); // YG-1750
  s.addHook('onClose', async () => { (await import('./ic_cagri.js')).icCagriSil(b.db); }); // U2-007 (K37): kapanan sunucu örneğinin iç çağrı kaydı silinir
  s.addHook('onRequest', (i, _y, done) => { const st = { iliski: i.id, acilanKartlar: [] as string[], disAlicilar: [] as { kullanici: string; baslik: string }[], havuz: b.db as object }; i.isGonderimi = st; istekBaglami.run(st, done); }); // YG-1183, YG-1146; SDL-3: işin kime gittiği istek içinde toplanır
  s.addHook('onSend', async (i, y) => { y.header('X-Iliski-Kimligi', i.id); y.header('X-API-Surum', String(GUNCEL_SURUM)); });
  firmaIslevKancasi(s, b); // YG-994: rotalar kaydedilmeden önce
  aramaSuzgeciKancasi(s); // YG-1162
  (await import('./ortak_hizmet.js')).ortakHizmetKancasi(s); // YG-1142
  (await import('./mobil.js')).konumIziKancasi(s, b.db); // YG-1022
  (await import('./anlamsiz_metin.js')).anlamsizMetinKancasi(s); // YG-1375
  (await import('./belge_ilgi.js')).belgeIlgiKancasi(s, b.db); // YG-1375: ilgisiz belge
  (await import('./serbest_metin.js')).serbestMetinKancasi(s); // YG-1179
  olcumKur(s); // YG-778
  // Çerez SameSite=Strict; ek olarak durum değiştiren istek bu üst bilgiyi taşımalıdır.
  s.addHook('onRequest', async (i, y) => {
    if (i.method === 'OPTIONS' && i.url === '/api/iletisim/gelen-talep') return; // YG-1543: web sitesi formunun ön kontrol isteği (köken gelen_talep.ts'de denetlenir)
    if (i.method !== 'GET' && i.method !== 'HEAD' && i.headers['x-yatonet'] !== '1' && !i.url.startsWith('/api/webhook/')) return y.code(403).send({ hata: 'Geçersiz istek.' }); // YG-1314: webhook imzayla doğrulanır
  });
  // YON-1 (CEO 31.12.2026): 4xx engel iletisine yönlendirme (islem, hedef) eklenir; uç kendisi verdiyse dokunulmaz (engel_yonu.ts).
  s.addHook('onSend', async (i, y, govde) => {
    if (y.statusCode < 400 || y.statusCode >= 500 || typeof govde !== 'string' || !String(y.getHeader('content-type') ?? '').includes('json')) return govde;
    try { const j = JSON.parse(govde) as { hata?: unknown; hedef?: unknown }; if (typeof j.hata !== 'string' || j.hedef) return govde;
      const { engelYonu } = await import('./engel_yonu.js'); const yon = engelYonu(j.hata, i.url); return yon ? JSON.stringify({ ...j, ...yon }) : govde; } catch { return govde; }
  });
  // SDL-3 (CEO 31.12.2026): istekte açılan iş kartları ve dış kullanıcıya giden işler başarılı yanıta gonderildi alanıyla eklenir (is_gonderim.ts).
  (await import('./is_gonderim.js')).isGonderimKancasi(s, b.db);
  // DNT-12: güvenlik üst bilgileri her yanıtta; modülün koyduğu değer (ör. belge önizlemesindeki CSP) korunur. HSTS yalnız https ortamında.
  s.addHook('onSend', async (_i, y, govde) => {
    if (!y.hasHeader('x-content-type-options')) y.header('x-content-type-options', 'nosniff');
    if (!y.hasHeader('x-frame-options')) y.header('x-frame-options', 'SAMEORIGIN');
    if (!y.hasHeader('referrer-policy')) y.header('referrer-policy', 'same-origin');
    if (b.guvenliCerez && !y.hasHeader('strict-transport-security')) y.header('strict-transport-security', 'max-age=31536000; includeSubDomains');
    return govde;
  });
  s.setErrorHandler((e: Error, i, y) => {
    // DNT-2: bozuk kimlik, tarih ya da sayı (22xxx) ve kural ihlali (23xxx) kullanıcı girdisidir; sunucu arızası gibi 500 dönmez.
    const pg = (e as { code?: string }).code ?? '';
    if (/^22(P02|007|008|003|001)$/.test(pg)) { i.log.warn({ hata: e.message, iliski: i.id }); return y.code(400).send({ hata: 'Girilen bilgi biçimi geçersizdir; kontrol etmenizi rica ederiz.', iliski: i.id }); }
    if (pg === '23505') { i.log.warn({ hata: e.message, iliski: i.id }); return y.code(409).send({ hata: 'Bu kayıt zaten vardır.', iliski: i.id }); }
    // DNT-51: metin beklenen alana sayı, dizi veya nesne gönderilmesi ("x.trim is not a function") ve dizi beklenen alana metin gönderilmesi ("x.some is not a function", DNT-90) ya da sayı/nesne ("number 5 is not iterable", DNT-91) kullanıcı girdisidir; 500 değil 400 döner. Diğer TypeError'lar sunucu hatası kalır.
    if (e instanceof TypeError && (/\.(trim|trimStart|trimEnd|toLowerCase|toUpperCase|toLocaleLowerCase|toLocaleUpperCase|normalize|split|startsWith|endsWith|replace|replaceAll|padStart|match|includes|slice|some|every|map|filter|forEach|reduce|find|findIndex|flatMap|join) is not a function( or its return value is not iterable)?$/.test(e.message) || /^((number|boolean|string) .+|object) is not iterable \(cannot read property Symbol\(Symbol\.iterator\)\)$/.test(e.message))) { i.log.warn({ hata: e.message, iliski: i.id }); return y.code(400).send({ hata: 'Girilen bilgi biçimi geçersizdir; kontrol etmenizi rica ederiz.', iliski: i.id }); }
    // DNT-90: geçersiz tarih girdisi ("Invalid time value", toISOString) kullanıcı girdisidir; 500 değil 400 döner.
    if (e instanceof RangeError && e.message === 'Invalid time value') { i.log.warn({ hata: e.message, iliski: i.id }); return y.code(400).send({ hata: 'Girilen tarih geçersizdir; kontrol etmenizi rica ederiz.', iliski: i.id }); }
    if (/^23(503|514|502)$/.test(pg)) { i.log.warn({ hata: e.message, iliski: i.id }); return y.code(400).send({ hata: 'Girilen bilgiler kurala uymuyor; kontrol etmenizi rica ederiz.', iliski: i.id }); }
    i.log.error({ hata: e.message, iliski: i.id });
    if (process.env.HATA_GOSTER) console.error('HATA', e.message);
    const kod = (e as { statusCode?: number }).statusCode;
    // Modüllerin iş kuralı hatası kullanıcıya kendi cümlesiyle gider; çerçeve ve sunucu hatası genel metinle (YG-1147).
    const isKurali = kod && kod < 500 && !(e as { code?: string }).code;
    return y.code(kod && kod < 500 ? kod : 500).send({ hata: isKurali ? e.message : 'İşlem tamamlanamadı; yeniden deneyiniz.', iliski: i.id });
  });
  s.get('/saglik', async () => ({ durum: 'çalışıyor' }));
  // DNT-12: hazırlık yoklaması veritabanına ulaşır; izleme ve yük dengeleyici veritabanı kopukken sunucuyu hazır saymaz.
  s.get('/saglik/hazir', async (_i, y) => { try { await b.db.query('SELECT 1'); return { durum: 'hazır' }; } catch { return y.code(503).send({ durum: 'veritabanına ulaşılamıyor' }); } });
  // YG-491 (RHB-01, CEO 17.11.2026): oturumsuz kurulum rehberi; [web adresi] uygulamanın adresiyle doldurulur. Yardım satırı (CEO 07.12.2026): program soruları portal@; telefon kurumsal numara (DSH-1, CEO 11.12.2026: 7/24 Destek Hattı yalnız acil ihbarda); şirket bilgisi girilmemişse satır çıkmaz.
  s.get('/api/kurulum-rehberi', async (i) => {
    const { readFileSync } = await import('node:fs'); const { join, resolve, dirname } = await import('node:path'); const { fileURLToPath } = await import('node:url'); const KOK_R = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
    const r = JSON.parse(readFileSync(join(KOK_R, 'veri', 'sablon', 'kurulum_rehberi.json'), 'utf8')) as Record<string, { baslik: string; adimlar: string[]; web: string; yardim: string; guvenlik: string }>;
    const dil = (i.query as { dil?: string }).dil === 'en' ? 'en' : 'tr'; const x = r[dil]!;
    const sb = new Map((await b.db.query(`SELECT anahtar, deger FROM sirket_bilgisi WHERE anahtar IN ('genel_telefon', 'portal_eposta')`)).rows.map((r) => [r.anahtar as string, r.deger as string]));
    const iletisim = [sb.get('genel_telefon'), sb.get('portal_eposta')].filter(Boolean).join(' / ');
    return { baslik: x.baslik, adimlar: x.adimlar, web: x.web.replace(/\[(web adresi|web address)\]/, b.webAdresi), guvenlik: x.guvenlik, yardim: iletisim ? x.yardim.replace(/\[[^\]]+\]/, iletisim) : null };
  });
  await s.register(async (a) => { ilIlceYollari(a); sigortaEk2Yollari(a, b); konumYollari(a, b); rotaYollari(a, b); denemeGirisYollari(a, b); rolOnizlemeYollari(a, b); denemeSenaryoYollari(a, b); santralYollari(a, b); seritYollari(a, b); pazarlamaIletisiYollari(a, b); kesintiKaydiYollari(a, b); hesapBirlestirmeYollari(a, b); kararKontrolYollari(a, b); lehtarMuvafakatYollari(a, b); garantiYanitYollari(a, b); kontrolListesiYollari(a, b); kurumHesapYollari(a, b); karneYollari(a, b); sahaKayitYollari(a, b); kurumsalYollari(a, b); odemeYollari(a, b); vergiYollari(a, b); alacakYollari(a, b); acilEkYollari(a, b); onayEkYollari(a, b); teslimEkYollari(a, b); firmaEkYollari(a, b); ikYollari(a, b); ikPlanYollari(a, b); yetkiMatrisiYollari(a, b); rolTanimiYollari(a, b); bolgeKatsayisiYollari(a, b); yatTakvimYollari(a, b); aydinlatmaAcikYollari(a, b); arayuzMetniYollari(a, b); isEmriBagYollari(a, b); sigortaTutarYollari(a, b); kapasiteIstisnasiYollari(a, b); egitimYollari(a, b); imzaBeyaniYollari(a, b); islakKabulYollari(a, b); yatEkipmanYollari(a, b); nedenMetniYollari(a, b); yaziliIhtarYollari(a, b); yetkiliMalikYollari(a, b); maliKontrolYollari(a, b); garantiMaliYollari(a, b); katalogAdFarkiYollari(a, b); yedieminYollari(a, b); mobilYollari(a, b); kvkkYollari(a, b); yetkiEkYollari(a, b); guvenlikYollari(a, b); yedekYollari(a, b); alanYollari(a, b); uyumYollari(a, b); kalanYollari(a, b); butceYollari(a, b); teyitYollari(a, b); firmaTesisYollari(a, b); destekYollari(a, b); yatGecmisYollari(a, b); kilometreYollari(a, b); kislikYollari(a, b); ertelenenYollari(a, b); tutanakEkYollari(a, b); resmiOnayYollari(a, b); ticariAtamaYollari(a, b); kesifTalebiYollari(a, b); prosesYollari(a, b); yontemRaporuYollari(a, b); riskRezerviYollari(a, b); teslimSureYollari(a, b); topluOdemeYollari(a, b); sigortaFarkYollari(a, b); baglamaNoktasiYollari(a, b); anaVeriYollari(a, b); menfaatMasrafYollari(a, b); idariTalepYollari(a, b); seyahatYollari(a, b); firmaPoliceYollari(a, b); personelKarneYollari(a, b); zorlukYollari(a, b); memnuniyetYollari(a, b); kapanisEkYollari(a, b); akademiYollari(a, b); guvenlikIzlemeYollari(a, b); veriSozluguYollari(a, b); problemYollari(a, b); arsivFirmaYollari(a, b); onDegerlendirmeYollari(a, b); kurtarmaSonucYollari(a, b); kurtarmaMaliYollari(a, b); kayitBirlestirmeYollari(a, b); sigortaKurumYollari(a, b); pazarlamaYollari(a, b); erisimIncelemeYollari(a, b); etikDenetimYollari(a, b); gorevErtelemeYollari(a, b); beklemeMuhafazaYollari(a, b); durumBoyutlariYollari(a, b); onayKaydiYollari(a, b); ucretBandiYollari(a, b); kurumTalebiYollari(a, b); gelenTalepYollari(a, b); tedarikDagitimYollari(a, b); isgEkYollari(a, b); ozDenetimYollari(a, b); kilitRolYollari(a, b); ikizGorevYollari(a, b); icDenetimEkYollari(a, b); uyumTaramaYollari(a, b); sosyalMedyaYollari(a, b); sigortaSirketiYollari(a, b); disaAktarimYollari(a, b); ilkKapsamYollari(a, b); kritikBulguYollari(a, b); geriYuklemeYollari(a, b); ikEpostaYollari(a, b); varlikYollari(a, b); randevuYollari(a, b); iletisimBilgisiYollari(a, b); zamanlayiciYollari(a, b); sahiplikYollari(a, b); firmaIslevYollari(a, b); markaModelYollari(a, b); yonetimRaporuYollari(a, b); nakitKarlilikYollari(a, b); yonetimPanosuYollari(a, b); icIlerlemeYollari(a, b); kurumsalRaporYollari(a, b); entegrasyonYollari(a, b); webhookYollari(a, b); gelenIletiYollari(a, b); gelenEpostaYollari(a, b); paydasYollari(a, b); onMuhasebeYollari(a, b); whatsappSablonYollari(a, b); numaraDogrulamaYollari(a, b); akilliBaglantiYollari(a, b); sesKaydiYollari(a, b); bankaYollari(a, b); yaptirimYollari(a, b); faturasizYollari(a, b); icKayitYollari(a, b); yapayZekaYollari(a, b); operasyonHaritasiYollari(a, b); entegrasyonUzlastirmaYollari(a, b); kartelaNormYollari(a, b); topluDuzeltmeYollari(a, b); kesintiYollari(a, b); firmaHaritasiYollari(a, b); gocYollari(a, b); gostergeYollari(a, b); raporBelgeYollari(a, b); idariEkYollari(a, b); brokerYollari(a, b); surumHizmetYollari(a, b); durumSozluguYollari(a, b); isGorunumuYollari(a, b); yonetimEkYollari(a, b); ticariEkranYollari(a, b); firmaEk1Yollari(a, b); sahaDogrulamaYollari(a, b); saklamaKapsamiYollari(a, b); bilgiSinifiYollari(a, b); onayYetkisiYollari(a, b); sirketBilgisiYollari(a, b); kayitPdfYollari(a, b); raporKataloguYollari(a, b); analizYollari(a, b); masterPlanYollari(a, b); sigortaPerformansYollari(a, b); yonetimTakipYollari(a, b); sistemIzlemeYollari(a, b); kapasiteYollari(a, b); ozelGunYollari(a, b); dovizYollari(a, b); odemeTakvimiYollari(a, b); entegrasyonEnvanterYollari(a, b); veriKalitesiYollari(a, b); sureklilikOrtamYollari(a, b); isletmeGideriYollari(a, b); anaVeriEkYollari(a, b); islemKataloguYollari(a, b); modulKataloguYollari(a, b); isKuraliYollari(a, b); hatirlatmaEkYollari(a, b); gorselGizlilikYollari(a, b); formKataloguYollari(a, b); teklifMaddeYollari(a, b); calismaBelgesiYollari(a, b); genelFormYollari(a, b); teknikCizimYollari(a, b); dosyaYazismaYollari(a, b); whatsappAktarimYollari(a, b); apiSurumYollari(a, b); kurtarmaEk1Yollari(a, b); belgeOnceligiYollari(a, b); kapsamToplantisiYollari(a, b); acilDegerlendirmeYollari(a, b); sablonSurumYollari(a, b); sozlesmeTakipYollari(a, b); belgeKuralYollari(a, b); garantiBelgesiYollari(a, b); personelEkYollari(a, b); kimlikYollari(a, b); ilkGirisYollari(a, b); hesabimYollari(a, b); yetkiYollari(a, b); isYollari(a, b); isGonderimYollari(a, b); erisimYollari(a, b); hesapKurtarmaYollari(a, b); vekaletYollari(a, b); iletisimYollari(a, b); belgeYollari(a, b); toplantiYollari(a, b); yatYollari(a, b); ihbarYollari(a, b); dosyaYollari(a, b); onayYollari(a, b); portalYollari(a, b); sahaYollari(a, b); teklifYollari(a, b); kesifPaketiYollari(a, b); kartelaOneriYollari(a, b); onarimTaslagiYollari(a, b); teknikKabulYollari(a, b); kapanisOzetiYollari(a, b); firmaYollari(a, b); acilYollari(a, b); sigortaYollari(a, b); eksperYollari(a, b); yardimYollari(a, b); ticariYollari(a, b); ticariBaglantiYollari(a, b); guvenlikAjanYollari(a, b); yedekAjanYollari(a, b); belgeImzaYollari(a, b); sahaSorumlusuYollari(a, b); ceoYazismaYollari(a, b); kaliteYollari(a, b); kaliteOrtakYollari(a, b); kaliteDisiplinYollari(a, b); acilFiyatYollari(a, b); tedarikGostergeYollari(a, b); hukukiMetinYollari(a, b); sigortaPanelYollari(a, b); riskKaliteYollari(a, b); icDenetciYollari(a, b); tedarikYollari(a, b); yatDegeriYollari(a, b); sigortaGonderimYollari(a, b); tesisTedarikciYollari(a, b); raporYollari(a, b); }, { prefix: '/api' });
  return s;
}
