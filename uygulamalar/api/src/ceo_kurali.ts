import type { FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;

/** CEO-1 (CEO 14.12.2026): CEO kişisel/operasyonel giriş formu doldurmaz; onaylar, izler, karar verir. */
export const CEO_GIRIS_YOK = 'CEO kayıt girişi yapmaz; bu kayıt CEO adına CEO Asistanı tarafından girilir.';

const rolVar = async (db: Db, k: string, rol: string) => Boolean((await db.query(
  `SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, rol])).rowCount);

export const ceoMu = (db: Db, k: string) => rolVar(db, k, 'CEO');

/** CEO giriş yapamaz: CEO ise 403 yanıtını yazar ve true döner. */
export async function ceoGirisEngeli(db: Db, k: string, y: FastifyReply): Promise<boolean> {
  if (!(await ceoMu(db, k))) return false;
  y.code(403).send({ hata: CEO_GIRIS_YOK }); return true;
}

/**
 * Kaydın sahibi: CEO Asistanı `adina: 'CEO'` ile gönderirse CEO, aksi hâlde oturum sahibi. CEO kendisi giremez.
 * Dönen `ceoAdina` true ise kayıt CEO'nundur ve onaya gitmez (YDG-1); girişi yapan işlem izinde aktördür.
 */
export async function kayitSahibi(db: Db, k: string, adina: unknown, y: FastifyReply): Promise<{ kisi: string; ceoAdina: boolean } | null> {
  if (await ceoGirisEngeli(db, k, y)) return null;
  if (adina === undefined || adina === null || adina === '') return { kisi: k, ceoAdina: false };
  if (adina !== 'CEO' || !(await rolVar(db, k, 'CEO Asistanı'))) { y.code(403).send({ hata: 'CEO adına kaydı yalnız CEO Asistanı girer.' }); return null; }
  const ceo = (await db.query(`SELECT a.kullanici_ref k FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
    WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND h.hesap_durumu = 'Aktif' ORDER BY (a.atama_turu NOT IN ('Asıl', 'Olağan')), a.baslangic_tarihi LIMIT 1`)).rows[0]?.k as string | undefined;
  if (!ceo) { y.code(409).send({ hata: 'Etkin CEO hesabı bulunamadı.' }); return null; }
  return { kisi: ceo, ceoAdina: true };
}
