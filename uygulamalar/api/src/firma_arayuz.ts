import type { Pool, PoolClient, QueryResult } from 'pg';
import { ekleSorgusu, guncelleSorgusu, koru, SIMDI, type Alanlar } from './yazim.js';

/**
 * YG-1143: kuruluş (iş birliği firması, tedarikçi, kurum) kaydının sahibi firma modülüdür. Diğer modüller kuruluş kaydını açmak ve alanlarını
 * yazmak için yalnız bu işlevleri kullanır.
 */
export { koru, SIMDI };
type Db = Pool | PoolClient;

const KORUNAN = new Set(['kimlik', 'sicil_no', 'olusturan_ref', 'olusturma_zamani']);

/** Koşulu sağlayan kuruluşların alanlarını yazar (koşul çoğunlukla { kimlik }); koru(v) boş değerde mevcut alanı korur. */
export async function kurulusGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('kurulus', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni kuruluş kaydı açar (ana veri aktarımı); kimlik döner. */
export async function kurulusOlustur(db: Db, alanlar: Alanlar): Promise<{ kimlik: string }> {
  const q = ekleSorgusu('kurulus', alanlar);
  return (await db.query(q.sql, q.p)).rows[0];
}

/** Firmayla temas kaydedildi: son temas bugündür; aydınlatma zamanı ilk temasta yazılır. */
export async function kurulusTemasKaydet(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE kurulus SET son_temas_tarihi = current_date, aydinlatma_zamani = coalesce(aydinlatma_zamani, now()) WHERE kimlik = $1`, [kimlik]);
}

/** Onaylı ve aktif firmalarda boş kalan sonraki gözden geçirme tarihi son statü kararından (koşullu onaylıda 3, diğerinde 12 ay) kurulur. */
export async function gozdenGecirmeTarihleriniKur(db: Db): Promise<void> {
  await db.query(`UPDATE kurulus SET sonraki_gozden_gecirme_tarihi = (coalesce(son_statu_karar_zamani, kabul_karar_zamani, olusturma_zamani) + CASE WHEN kayit_asamasi = 'Koşullu Onaylı' THEN interval '3 months' ELSE interval '12 months' END)::date WHERE sonraki_gozden_gecirme_tarihi IS NULL AND kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND ag_statusu = 'Aktif'`);
}
