import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, esit, guncelleSorgusu, koru, SIMDI, silSorgusu, type Alanlar } from './yazim.js';

/** YG-1143: kalite modülünün sahibi olduğu tablolara diğer modüller yalnız bu işlevlerle yazar. */
export { BUGUN, esit, koru, SIMDI };
type YazDb = Pick<Pool | PoolClient, 'query'>;

/** kok_neden_analizi: yeni kayıt (YG-1143). */
export function kokNedenAnaliziKayitEkle(db: YazDb, alanlar: Alanlar, donus: string[] = [], s: { catismadaGec?: boolean } = {}): Promise<QueryResult> { const q = ekleSorgusu('kok_neden_analizi', alanlar, donus, { ...s, kimlikVerilebilir: true }); return db.query(q.sql, q.p); }
/** olcum_cihazi: koşulu sağlayan kayıtların alanlarını yazar (YG-1143). */
export function olcumCihaziKayitGuncelle(db: YazDb, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> { const q = guncelleSorgusu('olcum_cihazi', kosul, alanlar, { donus }); return db.query(q.sql, q.p); }

/** firma modülünün işlemi; SQL sabittir (YG-1143). */
export function kabulKaydiEkleFirma(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`INSERT INTO kabul_kaydi (dosya_ref, is_emri_ref, kabul_turu, garanti_baslangic, garanti_kaynagi, kaydeden_ref) VALUES ($1,$2,$3,(now() AT TIME ZONE 'Europe/Istanbul')::date,$4,$5)`, p); }
/** is modülünün işlemi; SQL sabittir (YG-1143). */
export function uygunsuzlukGuncelleDirektorSorumluBirim(db: YazDb, p: unknown[]): Promise<QueryResult> { return db.query(`UPDATE uygunsuzluk SET direktor_sorumlu_birim = $2, direktor_hedef_tarihi = $3, direktor_karar_notu = $4, direktor_karar_ref = $5, direktor_karar_zamani = now(), hedef_zamani = ($3::date + time '18:00') AT TIME ZONE 'Europe/Istanbul'
      WHERE kimlik = $1 AND (sinif = 'Kritik' OR emniyet_isareti) AND statu NOT IN ('Kapalı', 'Geçersiz') RETURNING uygunsuzluk_no, dosya_ref`, p); }
