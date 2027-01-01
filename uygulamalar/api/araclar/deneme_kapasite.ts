/**
 * K35 (KPS-1): deneme ortamında Teknik Uzman kapasite sınırı yükseltilir. Demoda tek Teknik Uzman deneme hesabı var; açık deneme dosyaları
 * zorluk toplamını 15'e doldurunca Dosyayı Aç formu kilitleniyordu. Göç değil, deneme verisi aracıdır: yalnız sistem_parametresi'ndeki
 * kapasite_tu satırını 60 yapar; hiçbir dosyayı kapatmaz, hiçbir kayıt silmez. Canlıda değer 15 kalır (0727).
 * Yalnız --deneme ile ve üretim dışı ortamda çalışır; veritabanında tod@deneme.yatonet.local hesabı yoksa durur. Yeniden çalıştırılabilir.
 * Kullanım (uygulamalar/api içinde): npx tsx araclar/deneme_kapasite.ts --deneme
 */
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { dogrudanCalisiyor } from './dogrudan.js';

const DENEME_TU = 'tod@deneme.yatonet.local';
export const DENEME_KAPASITE_TU = 60;
type Istemci = pg.Client | pg.PoolClient;

/** kapasite_tu satırını deneme değerine getirir. Deneme veritabanı değilse null, değişiklik yoksa 'değişiklik yok' döner. */
export async function denemeKapasite(c: Istemci): Promise<string | null> {
  if (!(await c.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta) = $1`, [DENEME_TU])).rowCount) return null;
  const once = (await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'kapasite_tu'`)).rows[0]?.deger as string | undefined;
  if (once !== undefined && Number(once) === DENEME_KAPASITE_TU) return 'değişiklik yok';
  await c.query(`INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES ('kapasite_tu', $1, 'KPS-1: Teknik Uzman ve Sorumlu Teknik Uzman (Koordinatör) kapasite sınırı (deneme ortamı değeri)')
      ON CONFLICT (kod) DO UPDATE SET deger = EXCLUDED.deger`, [DENEME_KAPASITE_TU]);
  return `kapasite_tu ${once ?? 'yok'} → ${DENEME_KAPASITE_TU}`;
}

if (dogrudanCalisiyor(import.meta.url)) {
  const e = ortamOku();
  if (!process.argv.includes('--deneme') || e.YATONET_ORTAM === 'uretim' || process.env.YATONET_ORTAM === 'uretim') { console.error('Yalnız deneme ortamında --deneme ile çalışır.'); process.exit(1); }
  const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'yatonet360' });
  await c.connect();
  try {
    await c.query('BEGIN');
    const r = await denemeKapasite(c);
    if (!r) { await c.query('ROLLBACK'); console.error('Veritabanında tod@ deneme hesabı yok; bu bir deneme veritabanı değil. Çalışma durduruldu.'); process.exitCode = 1; }
    else { await c.query('COMMIT'); console.log(r); }
  } catch (x) { await c.query('ROLLBACK').catch(() => {}); console.error('Hata, değişiklik geri alındı:', (x as Error).message); process.exitCode = 1; }
  finally { await c.end(); }
}
