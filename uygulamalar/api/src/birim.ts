/**
 * ORG-B1 A (CEO 24.12.2026): birim yalnız direktörlüklerden oluşur. Operasyon Müdürü, Dosya Sorumlusu, Teknik Müdür, Teknik Uzman ve Saha Koordinatörü
 * Teknik ve Operasyon Direktörlüğü birimindedir; "Operasyon Müdürlüğü" ve "Teknik Müdürlük" birim değildir. CEO, CEO Asistanı ve Genel Müdür Yardımcısı
 * Üst Yönetimdedir ve bütçe ile giderde kendi adlarıyla yer alır. Rol adları değişmez.
 * Eskiden müdürlüğe göre ayrılan davranışlar (amir, e-posta kutusu, firma adı görünürlüğü) rol listeleriyle korunur.
 */
export const TOD_BIRIMI = 'Teknik ve Operasyon Direktörlüğü';
export const TICARI_BIRIMI = 'Ticari İşler Direktörlüğü';
export const HRU_BIRIMI = 'Hukuk, Risk ve Uyum Direktörlüğü';
export const SPI_BIRIMI = 'Strateji ve Paydaş İlişkileri Direktörlüğü';
export const DIREKTORLUKLER = [TICARI_BIRIMI, HRU_BIRIMI, SPI_BIRIMI, TOD_BIRIMI] as const;
/** Operasyon Müdürünün ekibi (eski Operasyon Müdürlüğü rolleri). */
export const OPERASYON_EKIBI = ['Operasyon Müdürü', 'Dosya Sorumlusu'];
/** Teknik Müdürün ekibi (eski Teknik Müdürlük rolleri). */
export const TEKNIK_EKIBI = ['Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü'];
/** Ekip üyesinin amiri olan Müdür (onay makamı). */
export const EKIP_MUDURU: Record<string, string> = { 'Dosya Sorumlusu': 'Operasyon Müdürü', 'Teknik Uzman': 'Teknik Müdür', 'Saha Koordinatörü': 'Teknik Müdür' };

/** Bütçe ve giderde kullanılan birim adı: direktörlük; Üst Yönetim rollerinde rolün kendi adı (CEO, Genel Müdür Yardımcısı). */
export const butceBirimi = (r: { rol_adi: string; rol_sahibi_birim: string }) => (r.rol_sahibi_birim === 'Üst Yönetim' ? r.rol_adi : r.rol_sahibi_birim);
/** butceBirimi'nin SQL karşılığı; takma ad rol tablosunundur. */
export const butceBirimiSql = (t: string) => `CASE WHEN ${t}.rol_sahibi_birim = 'Üst Yönetim' THEN ${t}.rol_adi ELSE ${t}.rol_sahibi_birim END`;
