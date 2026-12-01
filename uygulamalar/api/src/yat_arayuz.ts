import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, ekleSorgusu, guncelleSorgusu, SIMDI, type Alanlar } from './yazim.js';

/**
 * YG-1143: müşteri ana kaydının (taraf) sahibi yat modülüdür. Diğer modüller ana kayıt açmak, alanlarını yazmak ve KVKK imhası için
 * yalnız bu işlevleri kullanır. Dosya tarafı eklenirken ana kayıt veri tabanı tetikleyicisiyle (0541) kendiliğinden bulunur veya açılır.
 */
export { BUGUN, SIMDI };
type Db = Pool | PoolClient;
const KORUNAN = new Set(['kimlik', 'taraf_no', 'olusturan_ref', 'olusturma_zamani']);

export async function tarafGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar, donus?: string[]): Promise<QueryResult> {
  const q = guncelleSorgusu('taraf', kosul, alanlar, { donus, korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Yeni ana kayıt açılır (taraf numarası çağıran tarafından sayaçtan alınır); kimlik döner. */
export async function tarafOlustur(db: Db, alanlar: Alanlar): Promise<{ kimlik: string }> {
  const q = ekleSorgusu('taraf', alanlar);
  return (await db.query(q.sql, q.p)).rows[0];
}

/** KVKK: dosyanın gerçek kişi tarafları, başka imha edilmemiş dosyada kullanılmıyorsa kimlik bilgilerinden arındırılır. */
export async function dosyaTaraflariniImhaEt(db: Db, dosya: string, metin: string): Promise<void> {
  await db.query(`UPDATE taraf t SET unvan_ad_soyad = $2, telefon = NULL, eposta = NULL, adres = NULL, tckn = NULL WHERE t.kisi_turu = 'Gerçek kişi' AND t.kimlik IN (SELECT taraf_ref FROM dosya_tarafi WHERE dosya_ref = $1::uuid) AND NOT EXISTS (SELECT 1 FROM dosya_tarafi x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.taraf_ref = t.kimlik AND d.kimlik <> $1::uuid AND d.imha_zamani IS NULL)`, [dosya, metin]);
}
