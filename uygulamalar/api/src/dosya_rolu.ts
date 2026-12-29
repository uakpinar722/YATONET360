import type { Pool, PoolClient } from 'pg';
import { onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YDG-2 ve İSE-1 (CEO 29.12.2026): dosyaya özel rol yetkisi. Kişi rolü taşır sayılır: dosyaya o rolle atanmışsa (dosya_ekibi_atamasi) veya rolü yürürlükteki
 * ikiz görev / geçici vekil atamasıyla (rol_atamasi) ya da vekâletle (vekalet; yalnız hazırlık vekâleti hariç) tutuyorsa. Önizleme hesapları sayılmaz.
 */
export async function dosyaRolunuTasir(db: Db, dosya: string, kullanici: string, rol: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = $3 AND bitis_zamani IS NULL
    UNION ALL SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $2 AND x.rol_adi = $3 AND a.atama_turu IN ('İkiz Görev', 'Geçici Vekil') AND a.atama_durumu = 'Aktif'
      AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND ${onizlemeDegil('a.kullanici_ref')}
    UNION ALL SELECT 1 FROM vekalet v JOIN rol x ON x.kimlik = v.rol_ref WHERE v.vekil_ref = $2 AND x.rol_adi = $3 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date
    LIMIT 1`, [dosya, kullanici, rol])).rowCount);
}

/** Dosyaya o rolle atanmış güncel kişi (en son atanan). */
export async function dosyaRolKisisi(db: Db, dosya: string, rol: string): Promise<string | undefined> {
  return (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya, rol])).rows[0]?.kullanici_ref as string | undefined;
}

/** İSE-1 (CEO 29.12.2026, YG-435 yerine): bütün iş emri türlerini (KN, ON, EK, PH, GR) dosyanın Teknik Müdürü çıkarır. Acil iş emri (AC) değişmedi. */
export const IS_EMRI_ROLU = 'Teknik Müdür';
