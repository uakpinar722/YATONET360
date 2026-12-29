import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

/**
 * YG-1224: her kayıt türü (tablo) saklama planındaki bir gruba bağlanır; aynı dosyadaki farklı kayıt türü kendi grubunun süresini taşır
 * (ör. dosyadaki fatura MAL-10, keşif kaydı OPS-5). Süre ve başlangıç olayı saklama planından okunur; burada süre tanımlanmaz.
 * Kurallar sırayla uygulanır: açık eşleme, ad örüntüsü, bağ sütunu. Kişisel veri taşımayan tanım tabloları süreye tabi değildir.
 * Hiçbir kurala uymayan ve kişisel veri taşıyan tablo "Karar Bekliyor" olarak listelenir.
 */
const ACIK: Record<string, string> = {
  yz_oneri_duzeltme: 'OPS-5', gelen_ileti: 'OPS-5', gelen_eposta: 'OPS-5', paydas_kaydi: 'ILS-5', numara_dogrulama: 'OPS-5', whatsapp_sablonu: 'DST-5', aylik_mutabakat: 'MAL-10', santral_dahili: 'HSP', santral_cagri: 'OPS-5', duyuru_seridi: 'DST-5', sesli_arama: 'LOG-2', ihbar_taslagi: 'OPS-5', eposta_sablon_kurali: 'DST-5', akilli_baglanti: 'HSP', // 0553, 0555: Alan Sözlüğü saklama sütunu; 0559 gelen ileti dosya kaydıyla, akıllı bağlantı hesapla
  dosya: 'OPS-5', yat: 'OPS-5', taraf: 'OPS-5', kurulus: 'ILS-5', kullanici_hesabi: 'HSP', acik_riza: 'RIZA', olay_kaydi: 'DST-5', veri_ihlali: 'IHL-10', veri_ihlali_surumu: 'IHL-10',
  erisim_inceleme: 'ERS-2', erisim_inceleme_kalemi: 'ERS-2', destek_talebi: 'DST-5', nobet_cizelgesi: 'DST-5', toplanti: 'DST-5', personel_karti: 'OZL-10', denetim_izi: 'LOG-2', konum_kaydi: 'KON-1', acil_konum: 'KON-1',
  goruntuleme_izi: 'LOG-2', imha_listesi: 'IMH-3', imha_kalemi: 'IMH-3', bildirim: 'ERS-2', talimat_mahsubu: 'MAL-10', tedarik_siparisi_kalemi: 'OPS-5', tedarik_sevki: 'OPS-5', malzeme_giris_kabulu: 'OPS-5', gelen_talep: 'OPS-5',
  yatonet_onay_kaydi: 'OPS-5', dosya_taraf_gorevi: 'OPS-5', sigorta_gorevlendirme: 'OPS-5', sigorta_kullanici: 'HSP', iletisim_bilgisi: 'ILS-5', ana_iletisim_gecmisi: 'ILS-5', dis_ayrilis_bildirimi: 'OZL-10', osgb_yazisma: 'OZL-10',
  lgm_banka_hesabi: 'MAL-10', rol_devri: 'ERS-2', ikiz_gorev_plani: 'ERS-2', idari_talep: 'MAL-10', firma_fiyat_talebi: 'OPS-5', seyahat_talebi: 'MAL-10', seyahat_rezervasyonu: 'MAL-10', seyahat_masrafi: 'MAL-10', idari_tedarikci: 'ILS-5', banka_ekstresi: 'MAL-10', banka_hareketi: 'MAL-10', yaptirim_taramasi: 'OPS-5', sigorta_vergi_profili: 'MAL-10', sigorta_kesif_bedeli: 'MAL-10', sigorta_mutabakat_raporu: 'MAL-10', talimat: 'OPS-5',
};
/**
 * TN-28 (CEO 30.11.2026, öneri kabul): kurumsal yönetim, kalite, iç denetim, yetki ve varlık kayıtları mevcut saklama gruplarına bağlanır; yeni süre tanımlanmaz.
 * Kalite ve iç denetim, kök neden, düzeltici faaliyet, risk kabulü, gözden geçirme, değişiklik ve test kayıtları DST-5; yetki ve rol talepleri ERS-2;
 * demirbaş, BT varlığı, sayım ve sarf hareketleri MAL-10; bölge katsayısı talebi TIC-10; ağ geliştirme ve ikinci kaynak planı ILS-5; muadil parça gözden geçirmesi OPS-5.
 */
const KURUMSAL: Record<string, string> = Object.fromEntries([
  ...['ic_denetim', 'ic_denetim_bulgu', 'ic_denetim_bulgu_takip', 'ic_denetim_kanit', 'ic_denetim_kanit_talebi', 'ic_denetim_plani', 'duzeltici_faaliyet', 'kok_neden_analizi', 'kapsamli_kok_neden', 'risk_kabulu',
    'kalite_yonetim_gozden_gecirme', 'kritik_bulgu_bildirimi', 'sistem_bulgusu', 'oz_denetim_calismasi', 'resmi_gazete_tarama', 'periyodik_sonuc', 'olaganustu_donem', 'olaganustu_onerisi', 'rapor_yayini',
    'karne_donem_kapanis', 'karne_agirlik_onerisi', 'durum_sozlugu_onerisi', 'degisiklik_bileti', 'test_hatasi', 'deneme_sorunu', 'test_kosusu', 'toplu_aktarim', 'ozel_arac_onayi', 'uyum_gorevi'].map((x) => [x, 'DST-5']),
  ...['kilit_rol_talebi', 'rol_tanimi_talebi', 'yetki_matrisi_talebi', 'yetki_yenileme'].map((x) => [x, 'ERS-2']),
  ['belge_imza_talebi', 'SOZ-10'], ['belge_imza_dogrulama', 'SOZ-10'], ['saha_koordinasyon_kaydi', 'OPS-5'], ['ceo_yazisma', 'DST-5'],
  ...['bt_varligi', 'varlik', 'varlik_hareketi', 'varlik_sayim', 'varlik_mdm_komutu', 'sarf_hareket', 'tedarik_dagitim'].map((x) => [x, 'MAL-10']),
  ['brans_yetkinlik_onerisi', 'ILS-5'], // EKS9-T6: branş yetkinliği önerisi, bağlı olduğu firma kaydıyla aynı süreyi taşır
  ['eposta_hesap_atamasi', 'HSP'], // YG-3045: e-posta hesabı–kişi atama geçmişi, kullanıcı hesabıyla aynı süreyi taşır (kayıt izi kişiye bağlanır)
  ['ortak_karar', 'OPS-5'], // EKS-8: ortak karar, bağlı olduğu dosyadaki kontrol noktası ve uygunsuzlukla aynı süreyi taşır
  ['bolge_katsayisi_talebi', 'TIC-10'], ['onay_yetkisi', 'ERS-2'], ['ag_gelistirme_onerisi', 'ILS-5'], ['ikinci_kaynak_plani', 'ILS-5'], ['muadil_gozden_gecirme', 'OPS-5'],
]);
/** Tanım ve yapılandırma tabloları: kişiye bağ yalnız düzenleyen/onaylayan izidir; kayıt yürürlükte kaldıkça tutulur, saklama süresine tabi değildir. */
const TANIM = new Set(['akademi_ders', 'gecis_ucreti', 'api_surumu', 'alternatif_form_blogu', 'arayuz_metni', 'baglama_noktasi', 'belge_turu_kurali', 'brans_kodu', 'doviz_kuru', 'durum_sozlugu', 'duyuru', 'faiz_orani', 'form_katalogu', 'gorev_turu_esigi', 'gosterge_hedefi',
  'gozden_gecirme_sorusu', 'hukuki_metin', 'islem_es_anlami', 'kalite_kurali', 'karne_parametresi', 'kartela_surumu', 'katalog_ad_farki', 'kayit_kodu', 'kisisel_veri_envanteri', 'kontrol_listesi_maddesi', 'marka_model_aktarimi', 'modul_sahipligi',
  'neden_metni', 'olcum_cihazi', 'onayli_parca', 'rapor_tanimi', 'resmi_bildirim_suresi', 'resmi_tatil', 'sablon_metni', 'saglayici_matrisi', 'test_senaryosu', 'uyum_kurali_bagi', 'veri_kumesi', 'yardim_icerigi', 'yat_marka_model', 'yazilim_surumu',
  'hizmet_cikisi', 'master_plan_karti', 'dosya_iliskisi', 'dosya_siniri_onerisi', 'izin_tanimi', 'yaptirim_listesi_yukleme', 'yaptirim_listesi_kaydi']);
/** Belge, belge sürümü ve erişim grubu belge türünün saklama grubunu taşır (kvkk.ts saklamaGrubu). */
const BELGE = new Set(['belge', 'belge_surum', 'belge_erisim_grubu', 'paylasim_baglantisi']);
const ORUNTU: [RegExp, string][] = [
  [/^(ilgili_kisi_basvurusu|aydinlatma_kaydi|kullanim_kosullari_kabulu|pazarlama)/, 'RIZA'],
  [/^(personel_|izin_|puantaj|egitim_|akademi_beyan|disiplin|saglik_gozetimi|istifa|deneme_degerlendirme|ayrilis|yurtdisi_gorev|ucret_teklifi|ucret_bandi|ik_)/, 'OZL-10'],
  [/(fatura|odeme|hakedis|tahsilat|masraf|kdv|hesap_hareketi|genel_gider|butce|nakit|kesinti|mahsup|ihtar|alacak|muhasebe|cari|yatonet_gideri|bilanco)/, 'MAL-10'],
  [/(sozlesme|_ek2|ek2_)/, 'SOZ-10'],
  [/(teklif|satis_|kartela_fiyat)/, 'TIC-10'],
  [/^(hesap_|kurum_|kurumsal_|firma_|sigorta_|yat_yetkilisi|sahiplik_devri|tesis_)/, 'ILS-5'],
  [/^(eksper_|garanti_|sikayet_|kurtarma_|teknik_cizim|proses_|is_karti)/, 'OPS-5'],
  [/^(oturum|guvenlik_|sms_kodu|parola_|hesap_kurtarma|eposta_degisikligi|telefon_degisikligi|destek_erisim|kir_cam|islem_anahtari|davet|mobil_|parcali_yukleme|cihaz_kaydi|guvenilir_cihaz|istek_olcumu|denetim_izi|geri_yukleme|goc_|gonderim_yeniden|entegrasyon_|disa_aktarim|kayit_degisikligi|kayit_birlestirme|parametre_gecmisi|toplu_duzeltme|hizmet_hesabi|hizmet_seviyesi|uretim_izleme|yayin_seti|rapor_dagitim|yedek_|alt_ortam|arka_plan|zamanlanmis_is|sistem_nabzi|calisma_nabzi)/, 'LOG-2'],
  [/^(bildirim|duyuru_okuma|erisim_|rol_atamasi|vekalet|dis_erisim)/, 'ERS-2'],
  [/^(destek_|olay_|nobet_|toplanti_|problem_|sureklilik_|ic_mesaj)/, 'DST-5'],
  [/^(konum|acil_konum)/, 'KON-1'],
  [/^imha_/, 'IMH-3'],
];
/** Kişisel veri işareti: ad, telefon, e-posta, kimlik numarası, adres sütunu (kullanıcı bağı ayrıca yabancı anahtardan okunur). */
export const KISISEL = /(^|_)(ad_soyad|adi_soyadi|telefon|eposta|e_posta|tckn|kimlik_no|pasaport|adres|kisi_adi)$/;

export type Kapsam = { tablo: string; grup: string | null; dayanak: 'Açık Eşleme' | 'Belge Türüne Göre' | 'Ad Örüntüsü' | 'Dosyaya Bağlı' | 'Kuruluşa Bağlı' | 'Tanım Verisi' | 'Karar Bekliyor' };

export async function saklamaKapsami(db: Pool): Promise<Kapsam[]> {
  // Katalog doğrudan okunur (information_schema görünümleri çok tablolu şemada yavaştır); sonuç aynıdır: şemadaki temel tablolar ve sütunları.
  const r = (await db.query(`SELECT c.relname::text tablo, array_agg(a.attname::text ORDER BY a.attnum) sutunlar FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> 'sema_gocu' GROUP BY c.relname ORDER BY c.relname`)).rows as { tablo: string; sutunlar: string[] }[];
  const kisiBagi = new Set((await db.query(`SELECT DISTINCT k.conrelid::regclass::text t FROM pg_constraint k WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace
    AND k.confrelid IN ('kullanici_hesabi'::regclass, 'taraf'::regclass, 'dosya_tarafi'::regclass)`)).rows.map((x) => x.t as string));
  return r.map(({ tablo, sutunlar }): Kapsam => {
    if (BELGE.has(tablo)) return { tablo, grup: null, dayanak: 'Belge Türüne Göre' };
    if (TANIM.has(tablo)) return { tablo, grup: null, dayanak: 'Tanım Verisi' };
    if (ACIK[tablo] || KURUMSAL[tablo]) return { tablo, grup: ACIK[tablo] ?? KURUMSAL[tablo]!, dayanak: 'Açık Eşleme' };
    const o = ORUNTU.find(([re]) => re.test(tablo)); if (o) return { tablo, grup: o[1], dayanak: 'Ad Örüntüsü' };
    if (sutunlar.some((s) => ['dosya_ref', 'is_emri_ref', 'yat_ref'].includes(s))) return { tablo, grup: 'OPS-5', dayanak: 'Dosyaya Bağlı' };
    if (sutunlar.some((s) => ['kurulus_ref', 'kurum_ref'].includes(s))) return { tablo, grup: 'ILS-5', dayanak: 'Kuruluşa Bağlı' };
    if (!kisiBagi.has(tablo) && !sutunlar.some((s) => KISISEL.test(s))) return { tablo, grup: null, dayanak: 'Tanım Verisi' };
    return { tablo, grup: null, dayanak: 'Karar Bekliyor' };
  });
}

export function saklamaKapsamiYollari(s: FastifyInstance, b: Baglam) {
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/kvkk/saklama-kapsami', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const l = await saklamaKapsami(b.db);
    const ozet: Record<string, number> = {}; for (const x of l) ozet[x.dayanak] = (ozet[x.dayanak] ?? 0) + 1;
    return { ozet, kayitlar: l };
  });
}
