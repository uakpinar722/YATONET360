import type { Pool } from 'pg';

export type PersonelSecenegi = { kimlik: string; ad_soyad: string; roller: string[] };

/**
 * EKS4-T3 (CEO 20.12.2026): sistem kodu yazdırılan alanların yerine seçim kutusu. Etkin LGM iç personeli ad soyadı ve etkin rolleriyle listelenir;
 * yalnız okuma yapar. Çağıran uç, formun kayıt ucundaki yetki denetimini aynen uygular; bu işlev yetki vermez.
 */
export async function icPersonelSecenekleri(db: Pool): Promise<PersonelSecenegi[]> {
  return (await db.query(`SELECT h.kimlik, h.ad_soyad, coalesce(array_agg(DISTINCT r.rol_adi ORDER BY r.rol_adi) FILTER (WHERE r.rol_adi IS NOT NULL), '{}') roller
      FROM kullanici_hesabi h LEFT JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' LEFT JOIN rol r ON r.kimlik = a.rol_ref
     WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' GROUP BY h.kimlik, h.ad_soyad ORDER BY h.ad_soyad`)).rows;
}
