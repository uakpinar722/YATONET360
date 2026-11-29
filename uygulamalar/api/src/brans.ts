import type { Pool, PoolClient } from 'pg';

/**
 * YG-664, YG-659: ana branş tek sınıflandırmadan (LST_ANA_BRANS kodu, ör. KESIF-01) gelir; keşif bulgusu, ilk kapsam, firma yetkinliği, iş emri ve acil
 * çağrı aynı kodu kullanır. Kartela ve işlem kataloğunda işlem kodu bu ana branş koduyla başlar (KESIF-01.03.01-01); gerçekleşme kapsam satırının kartela
 * koduyla, raporlama dosya ve iş emrinin ana branş koduyla bu sınıflandırmaya bağlanır.
 */
export async function bransHatasi(db: Pool | PoolClient, kod: string | null | undefined): Promise<string | null> {
  if (kod === null || kod === undefined || kod === '') return null;
  return (await db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_ANA_BRANS' AND deger = $1`, [kod])).rowCount ? null : 'Branşı ana branş listesinden seçiniz.';
}
/** İşlem kodunun ana branşı (kartela kodu öneki). */
export const islemBransi = (kartelaKodu: string) => kartelaKodu.split('.')[0]!;
