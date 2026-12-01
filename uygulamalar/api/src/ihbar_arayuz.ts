import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: ihbar modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** talep: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function talepKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('talep', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** Alt dosya açılışında ana dosyanın talebi yeni numarayla kopyalanır (kimlik, numara, dosya bağı, statü ve zamanlar hariç tüm sütunlar); yeni talep kimliği döner. */
export async function talepKopyala(db: YazDb, yeniNo: string, kaynak: string): Promise<string> {
  const kol = (await db.query(`SELECT string_agg(column_name, ', ' ORDER BY ordinal_position) k FROM information_schema.columns WHERE table_name = 'talep' AND table_schema = 'public' AND is_generated = 'NEVER' AND column_name NOT IN ('kimlik', 'talep_no', 'dosya_ref', 'statu', 'olusturma_zamani', 'guncelleme_zamani')`)).rows[0].k as string;
  if (!/^[a-z_, ]+$/.test(kol)) throw new Error('Talep sütunları okunamadı.');
  return (await db.query(`INSERT INTO talep (talep_no, statu, ${kol}) SELECT $1, 'Dosyaya Dönüştü', ${kol} FROM talep WHERE kimlik = $2 RETURNING kimlik`, [yeniNo, kaynak])).rows[0].kimlik as string;
}
