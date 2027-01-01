/**
 * K28 (CEO 01.01.2027, S2-BK-1, S2-BK-2): deneme ortamındaki dış kullanıcı deneme hesaplarının düzeltmesi. Göç değil, deneme verisi aracıdır;
 * yalnız @deneme.yatonet.local hesaplarına dokunur, hiçbir kayıt silmez.
 * 1) acente@: hesap Kapalı ve Bireysel Müşteri grubundaydı (deneme girişi 404). Broker grubuna alınır, açılır ve "Broker, Acente, Yat Brokeri, Kaptan" rolü verilir.
 * 2) kurumsal@: Kullanım Koşulları ekranında kalıyordu. Yürürlükteki PRT-01 sürümü kabul edilmiş sayılır.
 * Her iki hesapta grubun yürürlükteki aydınlatma metni (KVKK-04) de okundu sayılır; böylece ilk giriş adımları (koşullar, aydınlatma) doğrudan ana ekrana geçer.
 * Yalnız --deneme ile ve üretim dışı ortamda çalışır; veritabanında iki deneme hesabı yoksa durur. Yeniden çalıştırılabilir (ikinci çalıştırmada değişiklik olmaz).
 * Kullanım (uygulamalar/api içinde): npx tsx araclar/deneme_dis_hesaplari.ts --deneme
 */
import pg from 'pg';
import { ortamOku } from '../src/ayarlar.js';
import { aydinlatmaKodu } from '../src/adimlar.js';
import { dogrudanCalisiyor } from './dogrudan.js';

const ACENTE = 'acente@deneme.yatonet.local';
const KURUMSAL = 'kurumsal@deneme.yatonet.local';
const BROKER = 'Broker, Acente, Yat Brokeri, Kaptan';
type Istemci = pg.Client | pg.PoolClient;

const sonSurum = async (c: Istemci, kod: string) => (await c.query(`SELECT surum FROM hukuki_metin WHERE kod = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [kod])).rows[0]?.surum as string | undefined;

/** İlk giriş adımlarından Kullanım Koşulları ve Aydınlatma, yürürlükteki sürümle tamamlanmış sayılır. Eklenen kayıt sayısını döner. */
async function ilkAdimlar(c: Istemci, kimlik: string, grup: string, dil: string): Promise<number> {
  let n = 0;
  const prt = await sonSurum(c, 'PRT-01');
  if (prt && !(await c.query(`SELECT 1 FROM kullanim_kosullari_kabulu WHERE kullanici_ref = $1 AND prt_surumu = $2`, [kimlik, prt])).rowCount) {
    await c.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1, $2, $3)`, [kimlik, prt, dil]); n++;
  }
  const kod = aydinlatmaKodu(grup); const s = await sonSurum(c, kod);
  if (s && !(await c.query(`SELECT 1 FROM aydinlatma_kaydi WHERE ilgili_kisi_ref = $1 AND aydinlatma_metni = $2 AND metin_surumu = $3`, [kimlik, kod, s])).rowCount) {
    // ilk_giris.ts ile aynı ilgili kişi grubu eşlemesi
    const ilgili = grup.startsWith('Bireysel') ? 'Müşteri' : 'İş ortağı (İş Birliği Firması, sigorta brokeri, sigorta acentesi)';
    await c.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali, onay_adimi, islem_amaci) VALUES ($1, $2, $3, $4, $5, 'Web', 'İlk Giriş', 'YATONET 360 kullanımı')`, [kimlik, ilgili, kod, s, dil]); n++;
  }
  return n;
}

/** İki deneme hesabını düzeltir. Hesaplardan biri yoksa (deneme veritabanı değil) null döner. */
export async function disDenemeHesaplari(c: Istemci): Promise<{ acente: string[]; kurumsal: string[] } | null> {
  const h = (await c.query(`SELECT kimlik, e_posta, kullanici_grubu, hesap_durumu, coalesce(tercih_dili, 'Türkçe') dil FROM kullanici_hesabi WHERE lower(e_posta) = ANY($1)`, [[ACENTE, KURUMSAL]])).rows as { kimlik: string; e_posta: string; kullanici_grubu: string; hesap_durumu: string; dil: string }[];
  const a = h.find((x) => x.e_posta.toLowerCase() === ACENTE); const k = h.find((x) => x.e_posta.toLowerCase() === KURUMSAL);
  if (!a || !k) return null;
  const rapor = { acente: [] as string[], kurumsal: [] as string[] };
  // 1) acente@: grup, durum ve rol
  if (a.kullanici_grubu !== BROKER || a.hesap_durumu !== 'Aktif') {
    await c.query(`UPDATE kullanici_hesabi SET kullanici_grubu = $2, hesap_durumu = 'Aktif', kapanma_zamani = NULL WHERE kimlik = $1`, [a.kimlik, BROKER]);
    rapor.acente.push('grup Broker, hesap Aktif');
  }
  const rol = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1 AND rol_durumu = 'Aktif'`, [BROKER])).rows[0]?.kimlik as string | undefined;
  if (rol && !(await c.query(`SELECT 1 FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2 AND atama_durumu = 'Aktif'`, [a.kimlik, rol])).rowCount) {
    await c.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_durumu) VALUES ($1, $2, 'Aktif')
        ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET atama_durumu = 'Aktif', bitis_tarihi = NULL`, [a.kimlik, rol]);
    rapor.acente.push('rol verildi');
  }
  const na = await ilkAdimlar(c, a.kimlik, BROKER, a.dil); if (na) rapor.acente.push(`${na} ilk giriş kaydı`);
  // 2) kurumsal@: koşullar ve aydınlatma
  const nk = await ilkAdimlar(c, k.kimlik, k.kullanici_grubu, k.dil); if (nk) rapor.kurumsal.push(`${nk} ilk giriş kaydı`);
  return rapor;
}

if (dogrudanCalisiyor(import.meta.url)) {
  const e = ortamOku();
  if (!process.argv.includes('--deneme') || e.YATONET_ORTAM === 'uretim' || process.env.YATONET_ORTAM === 'uretim') { console.error('Yalnız deneme ortamında --deneme ile çalışır.'); process.exit(1); }
  const c = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'yatonet360' });
  await c.connect();
  try {
    await c.query('BEGIN');
    const r = await disDenemeHesaplari(c);
    if (!r) { await c.query('ROLLBACK'); console.error('Veritabanında acente@ veya kurumsal@ deneme hesabı yok; bu bir deneme veritabanı değil. Çalışma durduruldu.'); process.exitCode = 1; }
    else { await c.query('COMMIT'); console.log(`acente@: ${r.acente.join(', ') || 'değişiklik yok'} · kurumsal@: ${r.kurumsal.join(', ') || 'değişiklik yok'}`); }
  } catch (x) { await c.query('ROLLBACK').catch(() => {}); console.error('Hata, değişiklik geri alındı:', (x as Error).message); process.exitCode = 1; }
  finally { await c.end(); }
}
