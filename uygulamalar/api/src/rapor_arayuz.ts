import type { Pool, PoolClient, QueryResult } from 'pg';
import { ekleSorgusu, esit, guncelleSorgusu, SIMDI, type Alanlar } from './yazim.js';

/** YG-1143: rapor modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
type YazDb = Pick<Pool | PoolClient, 'query'>;
export { esit, SIMDI };

/** kart_onerisi: yeni kayıt (YG-1143; FKL-K6 ortak onayında kartela modülü kullanır). */
export function kartOnerisiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = ['kimlik']): Promise<QueryResult> { const q = ekleSorgusu('kart_onerisi', alanlar, donus); return db.query(q.sql, q.p); }
/** kart_onerisi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143; FKL-K6). */
export function kartOnerisiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('kart_onerisi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** katalog_gelistirme_kaydi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143; FKL-K6 öneri, maliyet ve karar). */
export function katalogGelistirmeKaydiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('katalog_gelistirme_kaydi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** teklif modülünün işlemi; SQL sabittir (YG-1143). */
export function katalogGelistirmeKaydiEkleTeklif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO katalog_gelistirme_kaydi (dosya_ref, kapsam_satiri_ref, anahtar, aciklama, birim) VALUES ($1,$2,lower(btrim($3)),btrim($3),$4) ON CONFLICT (dosya_ref, anahtar) DO NOTHING`, p); }
/**
 * teklif modülünün işlemi; SQL sabittir (YG-1143). F2a (CEO 25.12.2026): keşif paketinin firma teknik raporu; iade sonrası yeniden gönderimde aynı iş emrinin raporu
 * yeni değerlerle yazılır (rapor numarası korunur, LGM incelemesi sıfırlanır). Parametreler: rapor_no, dosya, iş emri, kuruluş, inceleme tarihi, bulgular, önerilen işlemler,
 * tahmini süre, firma değerlendirmesi, giren, resmî onay, fotoğraflar. yeni: ilk kayıt mı.
 */
export function firmaTeknikRaporuYazKesif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO firma_teknik_raporu (rapor_no, dosya_ref, is_emri_ref, kurulus_ref, inceleme_tarihi, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi, giren_ref, resmi_onay_gerekir, fotograflar, miktarlar) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'[]')
      ON CONFLICT (is_emri_ref) DO UPDATE SET inceleme_tarihi = EXCLUDED.inceleme_tarihi, bulgular = EXCLUDED.bulgular, onerilen_islemler = EXCLUDED.onerilen_islemler, malzeme_ihtiyaci = NULL, tahmini_sure_gun = EXCLUDED.tahmini_sure_gun, firma_degerlendirmesi = EXCLUDED.firma_degerlendirmesi,
        giren_ref = EXCLUDED.giren_ref, resmi_onay_gerekir = EXCLUDED.resmi_onay_gerekir, fotograflar = EXCLUDED.fotograflar, miktarlar = '[]', firma_onayi = now(), lgm_inceleyen_ref = NULL, lgm_inceleme_zamani = NULL
      RETURNING kimlik, rapor_no, (xmax = 0) AS yeni`, p); }
/** teklif modülünün işlemi; SQL sabittir (YG-1143). F2a: ortak onayı veren LGM incelemesi firma raporuna yazılır. */
export function firmaTeknikRaporuIncelendiKesif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE firma_teknik_raporu SET lgm_inceleyen_ref = $2, lgm_inceleme_zamani = now() WHERE kimlik = $1`, p); }
/**
 * teklif modülünün işlemi; SQL sabittir (YG-1143). F2a: keşif paketinin ortak onayıyla LGM Teknik Raporu onaylı oluşur (Operasyon Müdürü ve Teknik Müdür birlikte kontrol etmiştir).
 * Parametreler: rapor_no, tür, ana rapor, dosya, dayanak firma raporu, kapsam, incelenen alan, saha koşulları, yöntem, bulgular, açık sorular, analiz, öneriler, uzmanlık sınırı, dil, hazırlayan.
 */
export function teknikRaporEkleKesif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO teknik_rapor (rapor_no, rapor_turu, ana_rapor_ref, dosya_ref, dayanak_firma_raporu_ref, kapsam, incelenen_alan, saha_kosullari, yontem_olcut, bulgular, acik_sorular, analiz_risk, oneriler, uzmanlik_siniri, rapor_dili, hazirlayan_ref, durum) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'Onaylı') RETURNING kimlik`, p); }
