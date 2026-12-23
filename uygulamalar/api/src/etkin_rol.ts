/**
 * DNT12-K3 (CEO 23.12.2026, A): API'deki rol adı denetimlerinde bugün yürürlükte olan rol vekâleti, o rolü taşımak sayılır (web ekranı gibi; izinler zaten etkinRoller ile vekâleti sayar).
 * Rol denetimi yapan sorgular "rol_atamasi a" yerine "${ETKIN_ROL_ATAMASI} a" okur: asıl atamalar ile vekilin (vekil_ref) yürürlükteki vekâletleri (atama_durumu 'Aktif').
 * YG-1058: yalnız hazırlık vekâleti sayılmaz; o sürede makamın kararları Genel Müdür Yardımcısına düşer.
 * Görev ayrılığı kişi düzeyinde (hazırlayan, karar veren, ayrık kullanıcı) ve onay motorunda (makam.ts, is_motoru.ts) ayrıca uygulanır; vekil kendi hazırladığı işi onaylayamaz.
 * DNT14-1: asıl atama, web ekranının rol listesi (yetki.ts kullaniciRolleri) ile aynı süzgeçten geçer: tarih aralığında (YG-1008: süresi biten atama yetki vermez) ve rolü Aktif.
 *   Vekâlet kısmı Bugün verisindeki vekâlet listesiyle aynıdır; web, yalnız hazırlık vekâletini rol saymaz (menuKurgusu.ts vekaletRolAdlari). Böylece ekranda görünen kutu API'de 404 vermez.
 * Kişinin kendi atama kaydına bakan sorgular (rol atama ve ikiz görev kuralları, eğitim ve oryantasyon, çalışma belgesi, karne, ayrılış devri, asıl rol seçimi) rol_atamasi'nı doğrudan okur.
 */
export const ETKIN_ROL_ATAMASI = `(SELECT kullanici_ref, rol_ref, atama_durumu FROM rol_atamasi WHERE baslangic_tarihi <= current_date AND (bitis_tarihi IS NULL OR bitis_tarihi >= current_date) AND rol_ref IN (SELECT kimlik FROM rol WHERE rol_durumu = 'Aktif') UNION ALL SELECT vekil_ref, rol_ref, 'Aktif' FROM vekalet WHERE durum = 'Aktif' AND NOT yalniz_hazirlik AND baslangic_tarihi <= current_date AND bitis_tarihi >= current_date)`;

/**
 * DNT-20a (R01 §9, CEO 19.12.2026): "Rolü Önizle" hesapları (RL-1; araclar/deneme_rol_hesaplari.ts, rol-<rol>@deneme.yatonet.local, atama türü İkiz Görev)
 * yalnız rol ekranını görmek içindir; hiçbir yönlendirme, onay, alıcı, aday ve atama sahibi sorgusunda rol sahibi sayılmaz. Aksi hâlde görev ayrılığı
 * (zinciriDuzelt) hazırlayanı makamın tek gerçek sahibi olarak göremez, kart önizleme hesabını bekler ve §9 üst makama çıkışı hiç olmaz.
 * Veritabanında önizleme hesabını gösteren ayrı bir sütun yoktur; işaret e-posta kalıbıdır (yalnız deneme ortamında bulunur; üretimde deneme hesabı kurulamaz, ortam_ayrimi.ts).
 * Önizleme hesabının kendi rol denetimleri (ekran ve izinler: ETKIN_ROL_ATAMASI ile a.kullanici_ref = oturum, makam.ts rolSahibiMi) bu süzgeçten geçmez; hesap girer ve rolünün ekranlarını görür.
 */
export const ONIZLEME_EPOSTA_KALIBI = 'rol-%@deneme.yatonet.local';
/** Önizleme hesabı mı (e-posta kalıbı; JS tarafı). */
export const onizlemeHesabiMi = (eposta: string | null | undefined) => /^rol-.*@deneme\.yatonet\.local$/i.test(String(eposta ?? ''));
/** SQL koşulu: verilen kullanıcı kimliği ifadesi önizleme hesabı değildir. Ör. `AND ${onizlemeDegil('a.kullanici_ref')}`. */
export const onizlemeDegil = (ref: string) => `${ref} NOT IN (SELECT oz.kimlik FROM kullanici_hesabi oz WHERE lower(oz.e_posta) LIKE '${ONIZLEME_EPOSTA_KALIBI}')`;
/** ETKIN_ROL_ATAMASI'nın rol sahibi (alıcı, aday, yönlendirme) sorgularında kullanılan biçimi: önizleme hesapları çıkarılmıştır. */
export const ROL_SAHIBI_ATAMASI = `(SELECT ea.kullanici_ref, ea.rol_ref, ea.atama_durumu FROM ${ETKIN_ROL_ATAMASI} ea WHERE ${onizlemeDegil('ea.kullanici_ref')})`;
