// ALTIN YOL API sunucusu: yalnız takımın veri tabanı (ortam.mjs VT), yalnız 127.0.0.1:API_PORT. Demo veri tabanına ve 3001'e bağlanmaz.
// İletiler gerçek kişiye gitmez: SMS bellekte kalır, e-posta deneme kutusu dosyasına yazılır (ekrandaki Deneme Senaryoları → Giden İletiler buradan okur).
// Hasar akışının zamanlanmış işleri (bildirim kuyruğu, belge üretimi, teslim onarımı, kapanış sonrası, zorluk ve saha görevleri) kısa aralıkla çalışır.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ANAHTAR, API_PORT, CALISMA, DENEME_KODU, VT, VT_DESENI, WEB } from './ortam.mjs';

if (!VT_DESENI.test(VT)) throw new Error('sunucu yalnız takımın veri tabanına bağlanır');
mkdirSync(join(CALISMA, 'belgeler'), { recursive: true });
process.env.YATONET_DEPO = join(CALISMA, 'belgeler');
process.env.YATONET_ORTAM = 'gelistirme';
process.env.DENEME_GIRIS_KODU = DENEME_KODU;
for (const k of ['NETGSM_API_ANAHTARI', 'NETGSM_KULLANICI', 'NETGSM_SIFRE', 'EPOSTA_SMTP_SUNUCU', 'ANTHROPIC_API_KEY', 'WHATSAPP_ERISIM_JETONU']) delete process.env[k];

await import('../uygulamalar/api/src/saat_dilimi.ts');
const pg = (await import('pg')).default;
const { ortamOku } = await import('../uygulamalar/api/src/ayarlar.ts');
const { DenemeKutusu, denemeEpostaKutusu } = await import('../uygulamalar/api/src/sms.ts');
const { sunucuKur } = await import('../uygulamalar/api/src/sunucu.ts');
const { kuyrukIsle } = await import('../uygulamalar/api/src/bildirim.ts');
const { belgeKuyruguIsle } = await import('../uygulamalar/api/src/belge_uret.ts');
const { kapanisSonrasiIsle } = await import('../uygulamalar/api/src/kapanis_ek.ts');
const { teslimOnayOnarimi } = await import('../uygulamalar/api/src/teslim_ek.ts');
const { zorlukGoreviIsle } = await import('../uygulamalar/api/src/zorluk.ts');
const { sahaSorumlusuIhtiyacIsle } = await import('../uygulamalar/api/src/dosya.ts');

const e = ortamOku();
const db = new pg.Pool({ host: 'localhost', port: 5432, user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT, max: 10 });
db.on('error', (h) => console.error('veri tabanı bağlantısı:', h.message)); // boşta kopan bağlantı süreci düşürmesin
const sms = new DenemeKutusu(null);
const eposta = denemeEpostaKutusu(); // <kök>/.araclar/eposta_kutusu.txt (git dışı)
const baglam = { db, sms, eposta, anahtar: ANAHTAR, guvenliCerez: false, webAdresi: WEB };
const s = await sunucuKur(baglam);
await s.listen({ host: '127.0.0.1', port: API_PORT });
console.log(`ALTIN YOL API hazır: ${VT} @ ${API_PORT}`);
let calisiyor = false;
setInterval(async () => {
  if (calisiyor) return; calisiyor = true;
  for (const [ad, f] of [['kuyruk', () => kuyrukIsle(baglam as never)], ['belge', () => belgeKuyruguIsle(baglam as never)], ['teslim', () => teslimOnayOnarimi(db)], ['kapanış', () => kapanisSonrasiIsle(db, WEB)], ['zorluk', () => zorlukGoreviIsle(db)], ['saha', () => sahaSorumlusuIhtiyacIsle(db)]] as const) {
    try { await f(); } catch (h) { console.error(`zamanlanmış iş (${ad}):`, (h as Error).message); }
  }
  calisiyor = false;
}, 10_000);
