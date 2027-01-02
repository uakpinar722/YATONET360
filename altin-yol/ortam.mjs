// ALTIN YOL takımının ortak ayarları. Demo ortamı (web 5173, API 3001, yatonet360) burada hiçbir zaman kullanılmaz.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TAKIM = dirname(fileURLToPath(import.meta.url));
export const KOK_DIZIN = join(TAKIM, '..');
/** Takımın kendi veri tabanı. Yalnız bu ad kurulur ve yeniden kurulurken kaldırılır; başka veri tabanına ve şablona dokunulmaz. */
export const VT = 'yatonet360_altinyol';
export const VT_DESENI = /^yatonet360_altinyol$/;
export const API_PORT = 3012;
export const WEB_PORT = 5175;
export const WEB = `http://127.0.0.1:${WEB_PORT}`;
/** Yalnız bu yerel deneme sunucusunun deneme giriş kodu (gizli değil; gerçek ortamda deneme girişi kapalıdır). */
export const DENEME_KODU = 'ALTIN-YOL-DENEME';
/** Yalnız bu test veri tabanında kullanılan şifreleme anahtarı (gerçek anahtar kullanılmaz). */
export const ANAHTAR = 'ab'.repeat(32);
export const CALISMA = join(TAKIM, '.calisma'); // günlükler, belge deposu, tohum özeti (git dışı)
export const SONUC = join(KOK_DIZIN, 'test-sonuc'); // rapor ve ekran görüntüleri (git dışı)

if (API_PORT === 3001 || WEB_PORT === 5173 || VT === 'yatonet360') throw new Error('ALTIN YOL demo ortamında çalışmaz');
