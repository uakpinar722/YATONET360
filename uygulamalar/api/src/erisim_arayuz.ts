import type { Pool, PoolClient, QueryResult } from 'pg';
import { BUGUN, guncelleSorgusu, type Alanlar } from './yazim.js';

/**
 * YG-1143: rol atamasının sahibi erişim modülüdür. Diğer modüller rol atamak, atamayı kapatmak, askıya almak, süresini uzatmak
 * ve kilit rol atamasını işlemek için yalnız bu işlevleri kullanır.
 */
export { BUGUN };
type Db = Pick<Pool | PoolClient, 'query'>;
const KORUNAN = new Set(['kimlik', 'rol_ref', 'olusturma_zamani']);

/** Rol kimliğiyle atama (portal kullanıcısı vb.). */
export async function rolAta(db: Db, kullanici: string, rol: string): Promise<void> {
  await db.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1,$2)`, [kullanici, rol]);
}

/** Rol adıyla atama; rol bulunamazsa 0 döner. */
export async function rolAtaAdla(db: Db, kullanici: string, rolAdi: string): Promise<number> {
  return (await db.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [kullanici, rolAdi])).rowCount ?? 0;
}

export async function rolAtamasiGuncelle(db: Db, kosul: Alanlar, alanlar: Alanlar): Promise<QueryResult> {
  const q = guncelleSorgusu('rol_atamasi', kosul, alanlar, { korunan: KORUNAN });
  return db.query(q.sql, q.p);
}

/** Kilit rol: aynı gün açılmış atama varsa yeniden etkinleşir; onaylayan verilirse yazılır. Atama kimliği döner. */
export async function kilitRolAta(db: Db, g: { kullanici: string; rol: string; atayan: string | null; onaylayan?: string | null }): Promise<string> {
  if (g.onaylayan === undefined) return (await db.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atayan_ref) VALUES ($1,$2,$3) ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif', bitis_tarihi = NULL RETURNING kimlik`, [g.kullanici, g.rol, g.atayan])).rows[0].kimlik;
  return (await db.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atayan_ref, onaylayan_ref) VALUES ($1,$2,$3,$4) ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif', bitis_tarihi = NULL, onaylayan_ref = EXCLUDED.onaylayan_ref RETURNING kimlik`, [g.kullanici, g.rol, g.atayan, g.onaylayan])).rows[0].kimlik;
}

/** ROL-1: kişinin kendi rolü "Asıl" işaretlenir (asıl rol önce gelir; işaretleme devir başlatmaz). */
export async function asilRolIsaretle(db: Db, kimlik: string): Promise<void> {
  await db.query(`UPDATE rol_atamasi SET atama_turu = 'Asıl' WHERE kimlik = $1 AND atama_turu <> 'Asıl'`, [kimlik]);
}

/** ROL-1: ikiz görev / geçici vekil ataması; rolün asıl sahibi atanınca veritabanı tetikleyicisi kapatır (0611). */
export async function ikizRolAta(db: Db, g: { kullanici: string; rol: string; atayan: string | null; tur: 'Geçici Vekil' | 'İkiz Görev'; bagli: string[] }): Promise<void> {
  await db.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atayan_ref, atama_turu, bagli_roller) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif', bitis_tarihi = NULL, atama_turu = EXCLUDED.atama_turu, bagli_roller = EXCLUDED.bagli_roller`, [g.kullanici, g.rol, g.atayan, g.tur, g.bagli]);
}

/** Var olan atamaya onaylayan yazılır; atayanla aynı kişi onaylayamaz (görev ayrılığı). */
export async function rolAtamasiOnayla(db: Db, kimlik: string, onaylayan: string): Promise<void> {
  await db.query(`UPDATE rol_atamasi SET onaylayan_ref = $2 WHERE kimlik = $1 AND (atayan_ref IS NULL OR atayan_ref <> $2)`, [kimlik, onaylayan]);
}
