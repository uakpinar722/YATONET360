/**
 * RL-1 (CEO 16.12.2026): deneme ortamında her etkin LGM iç rolü için tek rollü önizleme hesabı (rol-<rol>@deneme.yatonet.local).
 * Atama türü İkiz Görev: ikiz görev planındaki asıl ve vekil atamalarını kapatmaz (rol_ikiz_devri yalnız Olağan/Asıl atamada çalışır).
 * R01 (CEO 19.12.2026): her etkin rol için tam bir önizleme hesabı kalır (22 rol). Rol adından türeyen hesap etkin tutulur, adı ve tek rolü düzeltilir;
 * kapanan rollerden kalan veya aynı role inen diğer rol- hesapları silinmez, kapatılır (hesap Kapalı, etkin atamaları Kapalı).
 * Yalnız --deneme ile ve üretim dışı ortamda çalışır; veritabanında deneme hesabı yoksa durur. Yeniden çalıştırılabilir; kurulum deneme ortamında da çağırır.
 * Kullanım: npx tsx araclar/deneme_rol_hesaplari.ts --deneme
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { parolaOzetle } from '../src/parola.js';
import { dogrudanCalisiyor } from './dogrudan.js';

const ALAN = '@deneme.yatonet.local';
const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
/** Rol adından önizleme hesabının e-postası (rol-<kısa ad>@deneme.yatonet.local). */
export const onizlemeEpostasi = (r: string) => `rol-${r.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => TR[h]!).replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}${ALAN}`;

type Istemci = pg.Client | pg.PoolClient;

/** Önizleme hesaplarını etkin rollerle eşler: rol başına bir hesap, fazlası kapatılır. Deneme hesabı (şablon) yoksa null döner. */
export async function onizlemeHesaplari(c: Istemci): Promise<{ yeni: number; duzeltilen: number; kapatilan: number; rol: number } | null> {
  const sablon = (await c.query(`SELECT * FROM kullanici_hesabi WHERE e_posta = 'sicil@deneme.yatonet.local' AND kullanici_grubu = 'LGM İç Rolü'`)).rows[0];
  if (!sablon) return null;
  const kol = (await c.query(`SELECT column_name, is_generated, column_default FROM information_schema.columns WHERE table_name = 'kullanici_hesabi'`)).rows as { column_name: string; is_generated: string; column_default: string | null }[];
  const roller = (await c.query(`SELECT kimlik, rol_adi FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif' ORDER BY rol_adi`)).rows as { kimlik: string; rol_adi: string }[];
  let yeni = 0, duzeltilen = 0;
  const tutulan: string[] = [];
  for (const r of roller) {
    const eposta = onizlemeEpostasi(r.rol_adi); const ad = `Önizleme · ${r.rol_adi}`;
    let degisti = false, acildi = false;
    let h = (await c.query(`SELECT kimlik, ad_soyad, hesap_durumu FROM kullanici_hesabi WHERE e_posta = $1`, [eposta])).rows[0] as { kimlik: string; ad_soyad: string; hesap_durumu: string } | undefined;
    if (!h) {
      const ust: Record<string, unknown> = { e_posta: eposta, kullanici_adi: eposta, ad_soyad: ad, cep_telefonu: null, parola_ozeti: await parolaOzetle(randomBytes(18).toString('base64url')),
        totp_gizli_sifreli: null, totp_son_adim: 0, son_giris_zamani: null, basarisiz_giris_sayisi: 0, kilit_bitis_zamani: null, hesap_durumu: 'Aktif' };
      const adlar: string[] = [], degerler: unknown[] = [];
      for (const k of kol) {
        if (k.is_generated === 'ALWAYS' || k.column_name === 'kimlik' || k.column_default?.startsWith('nextval')) continue;
        let v = k.column_name in ust ? ust[k.column_name] : sablon[k.column_name]; if (v === undefined) continue;
        if (v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && !Buffer.isBuffer(v)) v = JSON.stringify(v);
        adlar.push(k.column_name); degerler.push(v);
      }
      const kimlik = (await c.query(`INSERT INTO kullanici_hesabi (${adlar.join(',')}) VALUES (${adlar.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING kimlik`, degerler)).rows[0].kimlik as string;
      // İlk giriş adımları: şablon hesabın aydınlatma kayıtları önizleme hesabına da yazılır (önizleme doğrudan rol ekranını açsın).
      await c.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT $1, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali FROM aydinlatma_kaydi WHERE ilgili_kisi_ref = $2`, [kimlik, sablon.kimlik]).catch(() => undefined);
      h = { kimlik, ad_soyad: ad, hesap_durumu: 'Aktif' }; yeni++; acildi = true;
    } else if (h.ad_soyad !== ad || h.hesap_durumu !== 'Aktif') {
      await c.query(`UPDATE kullanici_hesabi SET ad_soyad = $2, hesap_durumu = 'Aktif' WHERE kimlik = $1`, [h.kimlik, ad]); degisti = true;
    }
    tutulan.push(h.kimlik);
    // Hesabın tek rolü bu roldür: başka roldeki etkin atamaları kapanır, bu rolde etkin İkiz Görev ataması yoksa açılır.
    const kapanan = (await c.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(baslangic_tarihi, current_date) WHERE kullanici_ref = $1 AND rol_ref <> $2 AND atama_durumu IN ('Aktif', 'Askıda')`, [h.kimlik, r.kimlik])).rowCount ?? 0;
    const var_ = (await c.query(`SELECT 1 FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2 AND atama_durumu = 'Aktif'`, [h.kimlik, r.kimlik])).rowCount;
    if (!var_) await c.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_durumu, atama_turu) VALUES ($1, $2, 'Aktif', 'İkiz Görev')
        ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif', bitis_tarihi = NULL, atama_turu = 'İkiz Görev'`, [h.kimlik, r.kimlik]);
    if (!acildi && (degisti || kapanan || !var_)) duzeltilen++;
  }
  // Fazla önizleme hesapları kapatılır (silinmez).
  const fazla = (await c.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Kapalı' WHERE e_posta LIKE 'rol-%' || $1 AND hesap_durumu <> 'Kapalı' AND NOT (kimlik = ANY($2::text[])) RETURNING kimlik`, [ALAN, tutulan])).rows.map((x) => x.kimlik as string);
  await c.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(baslangic_tarihi, current_date) WHERE atama_durumu IN ('Aktif', 'Askıda')
      AND kullanici_ref IN (SELECT kimlik FROM kullanici_hesabi WHERE e_posta LIKE 'rol-%' || $1 AND hesap_durumu = 'Kapalı')`, [ALAN]);
  return { yeni, duzeltilen, kapatilan: fazla.length, rol: roller.length };
}

if (dogrudanCalisiyor(import.meta.url)) {
  const e = ortamOku();
  if (!process.argv.includes('--deneme') || e.YATONET_ORTAM === 'uretim' || process.env.YATONET_ORTAM === 'uretim') { console.error('Yalnız deneme ortamında --deneme ile çalışır.'); process.exit(1); }
  const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'yatonet360' });
  await c.connect();
  const s = await onizlemeHesaplari(c);
  if (!s) { console.error('Veritabanında deneme hesabı yok; bu bir deneme veritabanı değil. Çalışma durduruldu.'); await c.end(); process.exit(1); }
  console.log(`Önizleme hesabı: ${s.yeni} yeni, ${s.duzeltilen} düzeltilen, ${s.kapatilan} kapatılan, ${s.rol} rol.`);
  await c.end();
}
