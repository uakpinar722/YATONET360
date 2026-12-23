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
