import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: ticari modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** izin_talebi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function izinTalebiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('izin_talebi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** musteri_faturasi: yeni kayıt (YG-1143). */
export function musteriFaturasiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('musteri_faturasi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** musteri_faturasi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function musteriFaturasiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('musteri_faturasi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
/** odeme_talebi: yeni kayıt (YG-1143). */
export function odemeTalebiKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('odeme_talebi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** personel_masraf_fisi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function personelMasrafFisiKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('personel_masraf_fisi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }
