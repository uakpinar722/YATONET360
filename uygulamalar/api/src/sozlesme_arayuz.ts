import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: sozlesme modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** sozlesme_kaydi: yeni kayıt (YG-1143). */
export function sozlesmeKaydiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('sozlesme_kaydi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** sozlesme_kaydi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function sozlesmeKaydiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('sozlesme_kaydi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** teklif modülünün işlemi; SQL sabittir (YG-1143). */
export function sozlesmeKaydiEkleTeklif(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO sozlesme_kaydi (taraf_ref, sozlesme_turu, sozlesme_sahibi_rolu, yururluk, durum, kurumsal_kanal, teklif_ref, kaydeden_ref, ozel_hukum) VALUES ($1,'Yat Onarım','Operasyon Müdürü',(now() AT TIME ZONE 'Europe/Istanbul')::date,$5,$2,$3,$4,$6) ON CONFLICT (teklif_ref) WHERE teklif_ref IS NOT NULL DO NOTHING RETURNING kimlik, sozlesme_no`, p); }
