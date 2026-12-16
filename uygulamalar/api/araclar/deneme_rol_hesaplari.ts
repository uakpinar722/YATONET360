/**
 * RL-1 (CEO 16.12.2026): deneme ortamında her etkin LGM iç rolü için tek rollü önizleme hesabı (rol-<rol>@deneme.yatonet.local).
 * Atama türü İkiz Görev: ikiz görev planındaki asıl ve vekil atamalarını kapatmaz (rol_ikiz_devri yalnız Olağan/Asıl atamada çalışır).
 * Yalnız --deneme ile ve üretim dışı ortamda çalışır; veritabanında deneme hesabı yoksa durur. Var olan önizleme hesabına dokunmaz (yeniden çalıştırılabilir).
 * Kullanım: npx tsx araclar/deneme_rol_hesaplari.ts --deneme
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { parolaOzetle } from '../src/parola.js';

const e = ortamOku();
if (!process.argv.includes('--deneme') || e.YATONET_ORTAM === 'uretim' || process.env.YATONET_ORTAM === 'uretim') { console.error('Yalnız deneme ortamında --deneme ile çalışır.'); process.exit(1); }
const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'yatonet360' });
await c.connect();
const sablon = (await c.query(`SELECT * FROM kullanici_hesabi WHERE e_posta = 'sicil@deneme.yatonet.local' AND kullanici_grubu = 'LGM İç Rolü'`)).rows[0];
if (!sablon) { console.error('Veritabanında deneme hesabı yok; bu bir deneme veritabanı değil. Çalışma durduruldu.'); await c.end(); process.exit(1); }
const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const kisa = (r: string) => r.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => TR[h]!).replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const kol = (await c.query(`SELECT column_name, is_generated, column_default FROM information_schema.columns WHERE table_name = 'kullanici_hesabi'`)).rows as { column_name: string; is_generated: string; column_default: string | null }[];
const roller = (await c.query(`SELECT kimlik, rol_adi FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif' ORDER BY rol_adi`)).rows as { kimlik: string; rol_adi: string }[];
let yeni = 0;
for (const r of roller) {
  const eposta = `rol-${kisa(r.rol_adi)}@deneme.yatonet.local`;
  if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = $1`, [eposta])).rowCount) continue;
  const ust: Record<string, unknown> = { e_posta: eposta, kullanici_adi: eposta, ad_soyad: `Önizleme · ${r.rol_adi}`, cep_telefonu: null, parola_ozeti: await parolaOzetle(randomBytes(18).toString('base64url')),
    totp_gizli_sifreli: null, totp_son_adim: 0, son_giris_zamani: null, basarisiz_giris_sayisi: 0, kilit_bitis_zamani: null, hesap_durumu: 'Aktif' };
  const ad: string[] = [], de: unknown[] = [];
  for (const k of kol) {
    if (k.is_generated === 'ALWAYS' || k.column_name === 'kimlik' || k.column_default?.startsWith('nextval')) continue;
    let v = k.column_name in ust ? ust[k.column_name] : sablon[k.column_name]; if (v === undefined) continue;
    if (v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && !Buffer.isBuffer(v)) v = JSON.stringify(v);
    ad.push(k.column_name); de.push(v);
  }
  const h = (await c.query(`INSERT INTO kullanici_hesabi (${ad.join(',')}) VALUES (${ad.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING kimlik`, de)).rows[0].kimlik as string;
  await c.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_durumu, atama_turu) VALUES ($1, $2, 'Aktif', 'İkiz Görev')`, [h, r.kimlik]);
  // İlk giriş adımları: şablon hesabın aydınlatma ve onay kayıtları önizleme hesabına da yazılır (önizleme doğrudan rol ekranını açsın).
  await c.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT $1, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali FROM aydinlatma_kaydi WHERE ilgili_kisi_ref = $2`, [h, sablon.kimlik]).catch(() => undefined);
  yeni++;
}
console.log(`Önizleme hesabı: ${yeni} yeni, ${roller.length} rol.`);
await c.end();
