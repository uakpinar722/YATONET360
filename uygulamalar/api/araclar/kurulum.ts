// Geliştirme ortamını kurar: gizli değerler, veritabanı, göçler, başlangıç verisi, deneme hesapları. Tekrar çalıştırılabilir.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { ENV_YOLU, KOK, ortamOku } from '../src/ayarlar.js';
import { parolaOzetle } from '../src/parola.js';
import { dagitimKaydet, dagitimOnKontrol } from '../src/ortam_ayrimi.js';
import { atifTemizle } from './cilt_temizle.js';
import { onizlemeHesaplari } from './deneme_rol_hesaplari.js';
import { dogrudanCalisiyor } from './dogrudan.js';
/** Cilt atfı temizlenen tanım tabloları ve metin sütunları (kayıt ve iz tablolarına dokunulmaz). */
export const CILT_TABLOLARI: [string, string[]][] = [['karne_gosterge', ['hesap', 'veri_kaynagi', 'hedef']], ['rapor_tanimi', ['amac', 'kaynak']], ['uyum_kurali', ['belge', 'not_metni']], ['kurtarma_hedefi', ['kaynak']], ['form_katalogu', ['dayanak']], ['deger_listesi', ['kaynak', 'aciklama']], ['sablon_metni', ['dogan_gorev', 'yerlesim']]];

export const AYRICALIKLI = new Set(['Bilgi İşlem Uzmanı']);

/** DNT-199 (YG-3131): metin kütüphanesinin sahibi. Firma, sicil, çözüm ortağı veya paydaş konusu Strateji ve Paydaş İlişkileri Direktörü; bilgi işlem, güvenlik ya da ipucu yoksa
 *  Ticari İşler Direktörü. Bağlam kod ve başlıktır (parantez içindeki açıklama hariç); göç 0657 mevcut metinlere aynı kuralı uygular. */
export function sablonSahibi(kod: string, baslik: string | null): string {
  return /(firma|çözüm ortağ|çözüm ortak|sicil|paydaş)/i.test(`${kod} ${(baslik ?? '').replace(/\s*\(.*$/, '')}`) ? 'Strateji ve Paydaş İlişkileri Direktörü' : 'Ticari İşler Direktörü';
}

/** R01 (CEO 19.12.2026): kademe adları onayMakami (makam.ts) ile uyumludur; Uzmanın makamı aynı birimdeki Müdür, yoksa Direktördür. */
export function kademeBul(ad: string) {
  if (['CEO', 'CEO Asistanı', 'Genel Müdür Yardımcısı'].includes(ad)) return ad;
  if (ad.endsWith('Direktörü')) return 'Direktör';
  if (['Operasyon Müdürü', 'Teknik Müdür'].includes(ad)) return 'Müdür';
  if (['Dosya Sorumlusu', 'Teknik Uzman', 'Saha Koordinatörü'].includes(ad)) return 'Uygulama';
  if (ad.endsWith('Uzmanı')) return 'Uzman';
  return 'Sorumlu';
}

const DIS_ROLLER: [string, string, string][] = [ // YG-1030, YG-1025
  ['Firma Yetkilisi', 'Dış Kullanıcı', 'İş Birliği Firması'],
  ['Müşteri Portal Kullanıcısı', 'Dış Kullanıcı', 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)'],
  ['Kurumsal Müşteri Kullanıcısı', 'Dış Kullanıcı', 'Kurumsal Müşteri'],
  ['Sigorta Şirketi Kullanıcısı', 'Dış Kullanıcı', 'Sigorta Şirketi / Eksper'],
  ['Broker, Acente, Yat Brokeri, Kaptan', 'Dış Kullanıcı', 'Broker, Acente, Yat Brokeri, Kaptan'],
  ['Tesis Yetkilisi', 'Dış Kullanıcı', 'Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)'],
  ['Tedarikçi Kullanıcısı', 'Dış Kullanıcı', 'Tedarikçi'],
  ['Muhasebe Hizmeti', 'Dış Kullanıcı', 'Muhasebe Hizmeti'],
];

// Yetki matrisinin başlangıcı. İzinler modüller yazıldıkça eklenir (YG-996).
export const IZINLER: [string, string][] = [
  ['Bilgi İşlem Uzmanı', 'rol_katalogu.duzenle'], // YG-1007
  ['Bilgi İşlem Uzmanı', 'rol_katalogu.goruntule'], ['Ticari İşler Direktörü', 'rol_katalogu.goruntule'],
  ['Bilgi İşlem Uzmanı', 'erisim.uygula'], // A33-2
  ['Bilgi İşlem Uzmanı', 'hesap_kurtarma.ac'], // A32-3
  // Dosya modülü: ihbarı Operasyon kadrosu kaydeder; ekip atamaları YG-047, YG-048; dosya.tum yönetim görünümü.
  ...['Dosya Sorumlusu', 'Operasyon Müdürü', 'Müşteri ve Paydaş Gelişim Uzmanı'].map((r) => [r, 'ihbar.kaydet'] as [string, string]),
  // R01: birden çok uzman olduğunda dosya ataması bağlı Direktördedir (Operasyon/Teknik'te Müdür).
  ['Operasyon Müdürü', 'dosya.ata.operasyon'], ['Teknik Müdür', 'dosya.ata.teknik'], ['Hukuk, Risk ve Uyum Direktörü', 'dosya.ata.kalite'], ['Teknik ve Operasyon Direktörü', 'dosya.ata.tedarik'],
  ['Operasyon Müdürü', 'dosya.statu'],
  ...['CEO', 'Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', 'Operasyon Müdürü', 'Teknik Müdür', 'Müşteri ve Paydaş Gelişim Uzmanı', 'Risk Uzmanı', 'Muhasebe ve Finans Uzmanı', 'Kalite Uzmanı', 'Tedarik Uzmanı'].map((r) => [r, 'dosya.tum'] as [string, string]),
  ...['Dosya Sorumlusu', 'Teknik Uzman', 'Teknik Müdür', 'Operasyon Müdürü'].map((r) => [r, 'yat.duzelt'] as [string, string]),
  ['Operasyon Müdürü', 'nobet.hazirla'],
  // R01: firma kaydını Paydaş Yönetimi Uzmanı yapar; onay/statü kararı Strateji ve Paydaş İlişkileri Direktöründedir.
  ['Paydaş Yönetimi Uzmanı', 'firma.kayit'], ['Strateji ve Paydaş İlişkileri Direktörü', 'firma.onay'],
  ['Risk Uzmanı', 'denetim_izi.goruntule'], ['Bilgi İşlem Uzmanı', 'denetim_izi.goruntule'],
];

/**
 * YG-1123: göçün doğrulama sorguları (gocler/dogrula/<göç>) aynı işlem içinde çalışır; her sorgu "tamam" sütununda true döndürmelidir,
 * aksi halde göç geri alınır. Geri dönüş betiği gocler/geri/<göç> içindedir (araclar/geri_al.ts).
 */
export async function gocDogrula(c: pg.Client, klasor: string, f: string) {
  const d = join(klasor, 'dogrula', f); if (!existsSync(d)) return;
  let r: pg.QueryResult | pg.QueryResult[];
  try { r = await c.query(readFileSync(d, 'utf8')) as unknown as pg.QueryResult | pg.QueryResult[]; } catch (e) { throw new Error(`Göç doğrulaması başarısız: ${f} · ${(e as Error).message}`); }
  for (const x of Array.isArray(r) ? r : [r]) {
    if (!x.rows) continue;
    for (const s of x.rows) if (s.tamam !== true) throw new Error(`Göç doğrulaması başarısız: ${f} · ${s.ad ?? JSON.stringify(s)}`);
  }
}

type KurulumAyari = { superParola: string; uygulamaParola: string; denemeHesap: boolean; dagitim?: { ortam: string | undefined; anahtar: string; bilet?: string } };

/** Uygulama rolü küme düzeyindedir (veri tabanıyla kopyalanmaz); her kurulumda parola eşitlenir. */
async function uygulamaRolu(a: pg.Client, uygulamaParola: string) {
  const rol = await a.query(`SELECT 1 FROM pg_roles WHERE rolname = 'yatonet_uygulama'`);
  const parola = `'${uygulamaParola.replace(/'/g, "''")}'`;
  await a.query(rol.rowCount ? `ALTER ROLE yatonet_uygulama LOGIN PASSWORD ${parola}` : `CREATE ROLE yatonet_uygulama LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${parola}`);
}

/**
 * HZ test şablonu (CEO 22.12.2026): testlerde her dosya kendi veri tabanını kurar; göçler ve başlangıç verisi bir kez şablon veri tabanına kurulur,
 * sonraki her test veri tabanı CREATE DATABASE ... TEMPLATE ile kopyalanır. Yalnız test ortamında (vitest veya YATONET_ORTAM=test) ve yatonet360_test
 * adlı, henüz olmayan veri tabanında kullanılır; dağıtım kaydı istenen kurulum (npm run kurulum) eskisi gibi tam kurulur. YATONET_TEST_SABLON=0 kapatır.
 * Şablon adı içerik özetini (göçler, veri/, kurulum betiği, PostgreSQL sürümü), veri tabanı günü (current_date) ve seçenekleri taşır; içerik veya gün
 * değişince yeni şablon kurulur, eskisini test/vt_temizlik.ts kaldırır.
 */
export const SABLON_ONEK = 'yatonet360_sablon_';
const SABLON_KILIDI = 736_051_222; // pg_advisory_lock anahtarı: aynı sunucuda şablonu kuran/kopyalayan süreçler sıraya girer
let icerikOzetiBellek: string | null = null;
export function sablonIcerikOzeti() {
  if (icerikOzetiBellek) return icerikOzetiBellek;
  const h = createHash('sha256');
  const gez = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))) { const y = join(d, f.name); if (f.isDirectory()) gez(y); else if (f.isFile()) { h.update(y.slice(KOK.length).replace(/\\/g, '/') + '\0'); h.update(readFileSync(y)); h.update('\0'); } } };
  gez(join(KOK, 'veritabani', 'gocler')); gez(join(KOK, 'veri'));
  for (const f of ['kurulum.ts', 'cilt_temizle.ts']) { h.update(f + '\0'); h.update(readFileSync(join(KOK, 'uygulamalar', 'api', 'araclar', f))); }
  return (icerikOzetiBellek = h.digest('hex').slice(0, 16));
}
/** Geçerli şablonların ortak öneki (içerik özeti, sunucu sürümü ve veri tabanı günü); seçenek eki sonra gelir. */
export async function sablonGecerliOnek(a: pg.Client) {
  const r = (await a.query(`SELECT current_setting('server_version_num') s, to_char(current_date, 'YYYYMMDD') g`)).rows[0];
  return `${SABLON_ONEK}${createHash('sha256').update(sablonIcerikOzeti() + r.s).digest('hex').slice(0, 16)}_${r.g}_`;
}
function sablonKullanilir(ad: string, ayar: KurulumAyari) {
  if (ayar.dagitim || process.env.YATONET_TEST_SABLON === '0' || !/^yatonet360_test[a-z0-9_]*$/.test(ad)) return false;
  return process.env.VITEST === 'true' || ortamOku().YATONET_ORTAM === 'test';
}
/** Şablona bağlantı açıkken PostgreSQL kopyalamayı ve yeniden adlandırmayı reddeder (55006); kalan bağlantı kapatılıp yeniden denenir. */
async function baglantisiz(a: pg.Client, vt: string, sql: string) {
  for (let i = 0; ; i++) {
    try { await a.query(sql); return; } catch (e) {
      if ((e as { code?: string }).code !== '55006' || i >= 5) throw e;
      await a.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [vt]);
      await new Promise((r) => setTimeout(r, 200 * (i + 1)));
    }
  }
}
async function sablondanKur(ad: string, ayar: KurulumAyari, a: pg.Client, bag: (d: string) => pg.Client) {
  const sablon = (await sablonGecerliOnek(a)) + (ayar.denemeHesap ? 'd' : 'y');
  await a.query(`SELECT pg_advisory_lock($1)`, [SABLON_KILIDI]);
  try {
    if (!(await a.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [sablon])).rowCount) {
      // Yarım kalmış kurulum şablon sayılmaz: önce geçici adla kurulur, bağlantı kapanınca yeniden adlandırılır.
      const gecici = sablon + 'k';
      const t0 = Date.now(); console.log('test şablonu kuruluyor:', sablon);
      await a.query(`DROP DATABASE IF EXISTS "${gecici}" WITH (FORCE)`);
      await a.query(`CREATE DATABASE "${gecici}"`);
      const c = await kurVeritabaniTam(gecici, ayar, bag); await c.end();
      await baglantisiz(a, gecici, `ALTER DATABASE "${gecici}" RENAME TO "${sablon}"`);
      console.log(`test şablonu kuruldu: ${sablon} (${Math.round((Date.now() - t0) / 1000)} sn)`);
    }
    await baglantisiz(a, sablon, `CREATE DATABASE "${ad}" TEMPLATE "${sablon}"`);
  } finally { await a.query(`SELECT pg_advisory_unlock($1)`, [SABLON_KILIDI]); }
  const c = bag(ad); await c.connect();
  return c;
}

export async function kurVeritabani(ad: string, ayar: KurulumAyari) {
  const bag = (database: string) => new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: ayar.superParola, database });
  const a = bag('postgres'); await a.connect();
  try {
    await uygulamaRolu(a, ayar.uygulamaParola);
    if ((await a.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [ad])).rowCount) return await kurVeritabaniTam(ad, ayar, bag);
    if (sablonKullanilir(ad, ayar)) return await sablondanKur(ad, ayar, a, bag);
    await a.query(`CREATE DATABASE "${ad}"`);
  } finally { await a.end(); }
  return kurVeritabaniTam(ad, ayar, bag);
}

/** Veri tabanı var olmalıdır; göçler ve başlangıç verisi tekrar çalıştırılabilir biçimde uygulanır. */
async function kurVeritabaniTam(ad: string, ayar: KurulumAyari, bag: (d: string) => pg.Client) {
  const c = bag(ad); await c.connect();
  await c.query(`CREATE TABLE IF NOT EXISTS sema_gocu (dosya text PRIMARY KEY, uygulama_zamani timestamptz NOT NULL DEFAULT now())`);
  const klasor = join(KOK, 'veritabani', 'gocler');
  const bekleyen = []; for (const f of readdirSync(klasor).filter((x) => x.endsWith('.sql')).sort()) if (!(await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = $1`, [f])).rowCount) bekleyen.push(f);
  // YG-1118: ortam etiketi, anahtar ve üretimde onaylı değişiklik bileti denetimi göçlerden önce yapılır.
  const dagitim = ayar.dagitim ? await dagitimOnKontrol(c, { ...ayar.dagitim, bekleyenGoc: bekleyen.length, denemeHesap: ayar.denemeHesap }) : null;
  for (const f of bekleyen) {
    await c.query('BEGIN');
    try { await c.query(readFileSync(join(klasor, f), 'utf8')); await gocDogrula(c, klasor, f); await c.query(`INSERT INTO sema_gocu (dosya) VALUES ($1)`, [f]); await c.query('COMMIT'); console.log('göç uygulandı:', f); }
    catch (e) { await c.query('ROLLBACK'); throw e; }
  }
  if (dagitim) await dagitimKaydet(c, dagitim, ayar.dagitim!.anahtar, bekleyen.length);
  // Değer listeleri (YG-1124)
  const dl = readFileSync(join(KOK, 'veri', 'deger_listeleri.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
  await c.query('BEGIN');
  for (const d of dl) await c.query(`INSERT INTO deger_listesi VALUES ($1,$2,$3,$4,$5) ON CONFLICT (liste_kodu, deger) DO UPDATE SET aciklama = EXCLUDED.aciklama, kaynak = EXCLUDED.kaynak, sira = EXCLUDED.sira`, [d[0], d[1], d[2] || null, d[3] || null, Number(d[4])]);
  console.log(`değer listeleri: ${dl.length} satır (LST-1: ülke ${dl.filter((d) => d[0] === 'LST_ULKE').length}, il ${dl.filter((d) => d[0] === 'LST_IL').length}; ilçe veri/il_ilce.tsv dosyasından okunur)`);
  // Roller
  const ic = readFileSync(join(KOK, 'veri', 'roller.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t') as [string, string]);
  let n = 0;
  for (const [adi, birim] of ic) await c.query(`INSERT INTO rol (kimlik, rol_adi, rol_sahibi_birim, kademe, kullanici_gruplari, ayricalikli_rol, katalog_rolu) VALUES ($1,$2,$3,$4,'LGM İç Rolü',$5,true) ON CONFLICT (rol_adi) DO UPDATE SET rol_sahibi_birim = EXCLUDED.rol_sahibi_birim, kademe = EXCLUDED.kademe, katalog_rolu = true`, [`ROL-${String(++n).padStart(3, '0')}`, adi, birim, kademeBul(adi), AYRICALIKLI.has(adi)]);
  for (const [adi, birim, grup] of DIS_ROLLER) await c.query(`INSERT INTO rol (kimlik, rol_adi, rol_sahibi_birim, kademe, kullanici_gruplari, katalog_rolu) VALUES ($1,$2,$3,'Dış Kullanıcı',$4,true) ON CONFLICT (rol_adi) DO UPDATE SET katalog_rolu = true`, [`ROL-${String(++n).padStart(3, '0')}`, adi, birim, grup]);
  // YG-996: onaylı talep ile matristen kaldırılan izin kurulumda geri eklenmez.
  for (const [adi, izin] of IZINLER) await c.query(`INSERT INTO rol_izni SELECT kimlik, $2 FROM rol r WHERE rol_adi = $1 AND NOT EXISTS (SELECT 1 FROM rol_izni_kaldirilan x WHERE x.rol_ref = r.kimlik AND x.izin = $2) ON CONFLICT DO NOTHING`, [adi, izin]);
  // Hukuki metinler (R\KVKK onaylı belgelerden aktarılır)
  const mk = join(KOK, 'veri', 'metinler');
  for (const f of readdirSync(mk).filter((x) => x.endsWith('.json'))) {
    const m = JSON.parse(readFileSync(join(mk, f), 'utf8'));
    await c.query(`INSERT INTO hukuki_metin (kod, dil, surum, baslik, govde, degisiklik_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (kod, dil, surum) DO UPDATE SET baslik = EXCLUDED.baslik, govde = EXCLUDED.govde, degisiklik_gerekcesi = coalesce(EXCLUDED.degisiklik_gerekcesi, hukuki_metin.degisiklik_gerekcesi)`, [m.kod, m.dil, m.surum, m.baslik, JSON.stringify(m.govde), m.degisiklik_gerekcesi ?? null]);
    // KVK-T1: dosyadaki sürüm yürürlüğe girince aynı metnin eski yürürlükteki sürümü "Yerine Geçti" olur (hukuki metin onayındaki düzen).
    await c.query(`UPDATE hukuki_metin SET durum = 'Yerine Geçti' WHERE kod = $1 AND dil = $2 AND surum < $3 AND durum = 'Yürürlükte'`, [m.kod, m.dil, m.surum]);
  }
  // Yat Marka-Model Ana Verisi LGM-2026-012 (YG-1527). Toplu yüklenir; yalnız ilk kurulumda.
  if (!(await c.query(`SELECT 1 FROM yat_marka_model LIMIT 1`)).rowCount) {
    const mm = readFileSync(join(KOK, 'veri', 'yat_marka_model.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
    const sayi = (s: string | undefined) => { const n = Number((s ?? '').replace(/\./g, '').replace(',', '.')); return s && Number.isFinite(n) && n > 0 ? n : null; };
    const sutun = (f: (r: string[]) => unknown) => mm.map(f);
    await c.query(
      `INSERT INTO yat_marka_model (marka_kodu, marka, model, turkiye_kaynakli, katalog_seri, katalog_no, tekne_turu, boy_m, govde_malzemesi, tahrik_turu, fotograf, teknik_veri, durum)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::boolean[], $5::int[], $6::text[], $7::text[], $8::numeric[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[])`,
      [sutun((r) => r[0]), sutun((r) => r[1]), sutun((r) => r[2]), sutun((r) => r[3] === 'Evet'), sutun((r) => (r[4] && /^\d+$/.test(r[4]) ? Number(r[4]) : null)), sutun((r) => r[5] || null), sutun((r) => r[6] || null), sutun((r) => { const v = sayi(r[7]); return v !== null && v < 10000 ? v : null; }), sutun((r) => (['Fiber', 'Ahşap', 'Çelik', 'Alüminyum'].includes(r[8] ?? '') ? r[8] : null)), sutun((r) => r[9] || null), sutun((r) => r[10] || null), sutun((r) => r[11] || null), sutun((r) => r[12] || null)]);
  }
  // YMM-K1 (CEO 24.12.2026): kurulu sistemde boy ve durum kaynak dosyayla eşitlenir (yanlış girilmiş genişlik değerleri boşaltıldı).
  // Katalogdan kopyalanmış ve kaynağı girilmemiş yat boyu da eski katalog değeriyle aynıysa boşaltılır; boy yeniden istenir.
  {
    const mm = readFileSync(join(KOK, 'veri', 'yat_marka_model.tsv'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));
    const boy = mm.map((r) => { const n = Number((r[7] ?? '').replace(',', '.')); return r[7] && Number.isFinite(n) && n > 0 && n < 10000 ? n : null; });
    const g = [mm.map((r) => r[1]), mm.map((r) => r[2]), boy, mm.map((r) => r[12] || null)];
    await c.query(`UPDATE yat y SET tam_boy_m = NULL, boy_kaynagi = NULL FROM yat_marka_model m JOIN unnest($1::text[], $2::text[], $3::numeric[]) t(marka, model, boy) ON t.marka = m.marka AND t.model = m.model
      WHERE y.marka_model_ref = m.kimlik AND t.boy IS NULL AND m.boy_m IS NOT NULL AND y.tam_boy_m = m.boy_m AND (y.boy_kaynagi IS NULL OR y.boy_kaynagi = 'Ana veri (katalog)')`, g.slice(0, 3));
    await c.query(`UPDATE yat_marka_model m SET boy_m = t.boy, durum = coalesce(t.durum, m.durum) FROM unnest($1::text[], $2::text[], $3::numeric[], $4::text[]) t(marka, model, boy, durum)
      WHERE t.marka = m.marka AND t.model = m.model AND (m.boy_m IS DISTINCT FROM t.boy OR m.durum IS DISTINCT FROM coalesce(t.durum, m.durum))`, g);
  }
  // YMM-K2 A (CEO 24.12.2026): kaynakla doğrulama dosyası (marka, model, dogrulama, boy_m, kaynak_url, not). Satır (marka, model) ile eşleşir; dogrulama, kaynak_url
  // ve doluysa boy_m güncellenir. dogrulama = 'Yeni' olan satır katalogda yoksa Doğrulandı olarak eklenir. Dosyada olmayan satır Doğrulanmadı kalır (seçim listesinde görünmez, silinmez).
  {
    const dv = readFileSync(join(KOK, 'veri', 'yat_marka_model_dogrulama.tsv'), 'utf8').split(/\r?\n/).slice(1).filter((l) => l.trim()).map((l) => l.split('\t').map((x) => x.trim()));
    const boyu = (s: string | undefined) => { const n = Number((s ?? '').replace(',', '.')); return s && Number.isFinite(n) && n > 0 && n < 10000 ? n : null; };
    const gecerli = dv.filter((r) => r[0] && r[1] && ['Doğrulandı', 'Doğrulanmadı', 'Bulunamadı', 'Yeni'].includes(r[2] ?? ''));
    if (gecerli.length) {
      const yeni = gecerli.filter((r) => r[2] === 'Yeni');
      for (const r of yeni) {
        const kod = (await c.query(`SELECT marka_kodu FROM yat_marka_model WHERE tr_norm(marka) = tr_norm($1) LIMIT 1`, [r[0]])).rows[0]?.marka_kodu
          ?? `MRK-${String(Number((await c.query(`SELECT coalesce(max(substring(marka_kodu from 5)::int), 0) n FROM yat_marka_model WHERE marka_kodu ~ '^MRK-[0-9]+$'`)).rows[0].n) + 1).padStart(4, '0')}`;
        await c.query(`INSERT INTO yat_marka_model (marka_kodu, marka, model, boy_m, dogrulama, kaynak_url, kaynak) VALUES ($1,$2,$3,$4,'Doğrulandı',$5,'YMM-K2 doğrulama') ON CONFLICT DO NOTHING`, [kod, r[0], r[1], boyu(r[3]), r[4] || null]);
      }
      await c.query(`UPDATE yat_marka_model m SET dogrulama = t.d, kaynak_url = coalesce(t.u, m.kaynak_url), boy_m = CASE WHEN t.d = 'Doğrulandı' THEN t.b ELSE m.boy_m END /* YMM-K2: doğrulanan modelde yalnız kaynaktaki boy kalır */, guncelleme_zamani = now()
        FROM unnest($1::text[], $2::text[], $3::text[], $4::numeric[], $5::text[]) t(marka, model, d, b, u)
        WHERE lower(m.marka) = lower(t.marka) AND lower(m.model) = lower(t.model) AND (m.dogrulama IS DISTINCT FROM t.d OR m.kaynak_url IS DISTINCT FROM coalesce(t.u, m.kaynak_url) OR m.boy_m IS DISTINCT FROM CASE WHEN t.d = 'Doğrulandı' THEN t.b ELSE m.boy_m END)`,
        [gecerli.map((r) => r[0]), gecerli.map((r) => r[1]), gecerli.map((r) => (r[2] === 'Yeni' ? 'Doğrulandı' : r[2])), gecerli.map((r) => boyu(r[3])), gecerli.map((r) => r[4] || null)]);
    }
  }
  // Kartela: CEO'nun Excel çalışması bitene kadar 2026.2 Taslak olarak yüklenir (KRT-8 sonrası Yürürlükte).
  // KRT-8: kurulu sistemde sürüm ve maliyetler kaynak dosyayla eşitlenir; kart önerisiyle eklenen kalemlere dokunulmaz.
  if ((await c.query(`SELECT 1 FROM kartela_surumu LIMIT 1`)).rowCount) {
    await c.query(`UPDATE kartela_surumu SET durum = 'Yürürlükte', yururluk = '2027-01-01' WHERE surum = '2026.2'`);
    const kl = readFileSync(join(KOK, 'veri', 'kartela_2026_2.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
    await c.query(`UPDATE kartela_kalemi k SET maliyet_eur = t.m, birim = t.b, islem = t.i FROM unnest($1::text[], $2::numeric[], $3::text[], $4::text[]) t(a, m, b, i) WHERE k.kod = t.a AND k.surum = '2026.2' AND (k.maliyet_eur <> t.m OR k.birim <> t.b OR k.islem <> t.i)`, [kl.map((r) => r[0]), kl.map((r) => r[6]), kl.map((r) => r[5]), kl.map((r) => r[4])]); // FKL-K3: işlem adları da kaynakla eşitlenir
    await c.query(`DELETE FROM kartela_kalemi WHERE surum = '2026.2' AND kod NOT LIKE 'KO-%' AND NOT kod = ANY($1)`, [kl.map((r) => r[0])]); // KRT-10
  }
  if (!(await c.query(`SELECT 1 FROM kartela_surumu LIMIT 1`)).rowCount) {
    await c.query(`INSERT INTO kartela_surumu VALUES ('2026.2', 'Yürürlükte', '2027-01-01')`); // KRT-8
    const kl = readFileSync(join(KOK, 'veri', 'kartela_2026_2.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
    await c.query(`INSERT INTO kartela_kalemi SELECT a, '2026.2', b, d, e, f, g, h FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[]) t(a, b, d, e, f, g, h)`, [kl.map((r) => r[0]), kl.map((r) => r[1]), kl.map((r) => r[2]), kl.map((r) => r[3]), kl.map((r) => r[4]), kl.map((r) => r[5]), kl.map((r) => Number(r[6]))]);
    const by = readFileSync(join(KOK, 'veri', 'kartela_birlikte_yazilmaz.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
    for (const r of by) await c.query(`INSERT INTO kartela_birlikte_yazilmaz VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [r[0], r[1]!.split(" ").filter(Boolean), r[2]]);
  }
  // TN-20, YG-1414 (CEO 30.11.2026): LGM-2026-013 tam işlem kataloğu (63 ana, 351 alt, 1.297 tali, 5.018 işlem; KURTARMA-01.06 dahil) veri/islem_katalogu.tsv'den
  // tek sorguyla yüklenir; var olan veya program içinden kaldırılmış koda dokunulmaz (kod birincil anahtar).
  { const ik = readFileSync(join(KOK, 'veri', 'islem_katalogu.tsv'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));
    await c.query(`INSERT INTO brans_kodu (kod, duzey, ad, ust_kod) SELECT a, b, d, nullif(e, '') FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) t(a, b, d, e) ON CONFLICT (kod) DO NOTHING`, [ik.map((r) => r[0]), ik.map((r) => r[1]), ik.map((r) => r[2]), ik.map((r) => r[3] ?? '')]); }
  // KLS-1: ilk resmî / klas onayı etiket seti bir kez uygulanır; sonrasını Teknik Müdür yönetir.
  if (!(await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'kls1_resmi_onay_etiketi'`)).rowCount) {
    const br = readFileSync(join(KOK, 'veri', 'kartela_resmi_onay_branslari.tsv'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
    for (const x of br) if (!(await c.query(`SELECT 1 FROM kartela_kalemi WHERE ana_brans = $1 LIMIT 1`, [x])).rowCount) throw new Error(`KLS-1: kartelada olmayan branş: ${x}`);
    await c.query(`UPDATE kartela_kalemi SET resmi_onay_gerekebilir = true WHERE ana_brans = ANY($1::text[])`, [br]);
    await c.query(`INSERT INTO sema_gocu (dosya) VALUES ('kls1_resmi_onay_etiketi')`);
  }
  // KLS-2: şanzıman, şaft ve pervane branşı etiket setine eklenir (bir kez).
  if (!(await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'kls2_resmi_onay_etiketi'`)).rowCount) {
    await c.query(`UPDATE kartela_kalemi SET resmi_onay_gerekebilir = true WHERE ana_brans = 'Şanzıman, şaft ve pervane sistemi'`);
    await c.query(`INSERT INTO sema_gocu (dosya) VALUES ('kls2_resmi_onay_etiketi')`);
  }
  await ack5KartelaIzinIsareti(c); // F5/AÇ-K5 (CEO 27.12.2026): mevcut kartela kalemleri bir kez "İzin Gerektirir" olarak işaretlenir
  // Onaylı metin kütüphanesi (YG-600, YG-626, YG-692). Kaynak: YATONET 360 KAYNAK\sablon.
  const tsv = (d: string) => readFileSync(join(KOK, 'veri', 'sablon', d), 'utf8').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split('\t'));
  const metin = async (kod: string, dil: string, tur: string, baslik: string | null, m: string | undefined) => {
    if (!m) return;
    const son = (await c.query(`SELECT surum, metin, baslik, durum, hazirlayan_ref FROM sablon_metni WHERE kod = $1 AND dil = $2 ORDER BY surum DESC LIMIT 1`, [kod, dil])).rows[0];
    if (!son) { await c.query(`INSERT INTO sablon_metni (kod, dil, tur, baslik, metin, onay_dayanagi, yayim_zamani, sahip_rol) VALUES ($1,$2,$3,$4,$5,'CEO onaylı metin kütüphanesi (kurulum)',now(),$6)`, [kod, dil, tur, baslik, m, sablonSahibi(kod, baslik)]); return; }
    // YG-600: uygulama içinden yönetilen metne kurulum dokunmaz; katalogdaki değişiklik yeni sürüm olur, eski sürüm Yerine Geçti.
    if (son.hazirlayan_ref || son.durum !== 'Yürürlükte') return;
    if (son.metin === m && son.baslik === baslik) return;
    if (son.metin === m) { await c.query(`UPDATE sablon_metni SET baslik = $4 WHERE kod = $1 AND dil = $2 AND surum = $3`, [kod, dil, son.surum, baslik]); return; }
    await c.query(`UPDATE sablon_metni SET durum = 'Yerine Geçti' WHERE kod = $1 AND dil = $2 AND surum = $3`, [kod, dil, son.surum]);
    await c.query(`INSERT INTO sablon_metni (kod, dil, surum, tur, baslik, metin, onay_dayanagi, degisiklik_gerekcesi, yayim_zamani, sahip_rol) VALUES ($1,$2,$3,$4,$5,$6,'CEO onaylı metin kütüphanesi (kurulum)','Katalog güncellemesi',now(),$7)`, [kod, dil, `R${String(Number(String(son.surum).replace(/\D/g, '')) + 1).padStart(2, '0')}`, tur, baslik, m, sablonSahibi(kod, baslik)]);
  };
  for (const [kod, tr, en] of tsv('matbu_M1_M10.tsv')) { await metin(kod!, 'tr', 'Matbu', null, tr); await metin(kod!, 'en', 'Matbu', null, en); }
  // MB-2 (CEO 30.11.2026, öneri kabul): kamera ve konum izni aydınlatma metinleri; izin istenmeden önce gösterilir.
  for (const [kod, bt, mt, be, me] of tsv('izin_aydinlatma.tsv')) { await metin(kod!, 'tr', 'Aydınlatma', bt ?? null, mt); await metin(kod!, 'en', 'Aydınlatma', be ?? null, me); }
  for (const r of tsv('bildirim_katalog.tsv')) {
    await metin(r[0]!, 'tr', 'Bildirim', `${r[1]} · ${r[2]}`, r[4]); await metin(r[0]!, 'en', 'Bildirim', `${r[1]} · ${r[2]}`, r[5]);
    const dg = r[7]?.trim(); await c.query(`UPDATE sablon_metni SET dogan_gorev = $2 WHERE kod = $1 AND dil = 'tr'`, [r[0], dg && !/^[—-]$/.test(dg) ? dg : null]); // YG-1465: katalogdaki doğan görev
    await c.query(`UPDATE sablon_metni SET yerlesim = $2 WHERE kod = $1`, [r[0], r[6]?.trim() || null]); // YG-692: matbu yerleşim
  }
  // YG-1545: Mevzuat Uyum Matrisi kuralları. YG-1551: dosyadan yalnız ilk kurulumda alınır; sonrası program içinden yönetilir, mevcut kural değiştirilmez.
  const OLAY: [RegExp, string][] = [[/İşe alım/, 'personel_kaydi'], [/Dalış/, 'is_emri_dalis'], [/Sıcak iş/, 'is_emri_sicak'], [/Liman sahasında/, 'is_emri_sicak'], [/ağa kabul/, 'firma_kabulu'], [/Sözleşme/, 'sozlesme'], [/[Ff]atura/, 'fatura'], [/Hizmet tamamlanması/, 'teslim'], [/Site\/portal yayını/, 'yayin']];
  for (const l of readFileSync(join(KOK, 'veri', 'uyum_kurallari.tsv'), 'utf8').split(/\r?\n/).filter(Boolean)) {
    const r = l.split('\t'); const olay = OLAY.find(([x]) => x.test(r[5] ?? ''))?.[1] ?? null; const g = /(\d+)\s*(?:iş\s*)?gün/.exec(r[7] ?? ''); const on = /öncesi/.test(r[7] ?? '') ? 1 : g ? Number(g[1]) : 30;
    await c.query(`INSERT INTO uyum_kurali (mum_no, alan, mevzuat, madde, yukumluluk, tetikleyici, sorumlu_rol, sure_metni, gerekli_kanit, dogrulayan_rol, kayit, belge, dogrulama, not_metni, engelleyici, olay_kodu, sure_gun) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) ON CONFLICT (mum_no) DO NOTHING`, [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], (r[14] ?? '').startsWith('E'), olay, on]);
  }
  for (const r of tsv('onay_ekran_metinleri.tsv')) {
    await metin(r[0]!, 'tr', 'Onay', r[3] ?? null, r[4]); await metin(r[0]!, 'en', 'Onay', r[5] ?? null, r[6]);
    for (const [dil, d] of [['tr', r[7]], ['en', r[8]]] as const) await c.query(`UPDATE sablon_metni SET dugme = $3, dogan_gorev = $4 WHERE kod = $1 AND dil = $2`, [r[0], dil, d && d !== '—' ? d : null, r[9] && r[9] !== '—' ? r[9] : null]);
  }
  // YG-1390, YG-1391: arayüz metni kütüphanesi; öneri güncellenir, onaylı İngilizce yeniden onaylanana kadar korunur.
  for (const [tr, en, h] of tsv('arayuz_metinleri.tsv')) await c.query(`INSERT INTO arayuz_metni (tr, en_oneri, hukuki) VALUES ($1, $2, $3) ON CONFLICT (tr) DO UPDATE SET en_oneri = coalesce(EXCLUDED.en_oneri, arayuz_metni.en_oneri), hukuki = EXCLUDED.hukuki, guncelleme_zamani = now() WHERE (EXCLUDED.en_oneri IS NOT NULL AND arayuz_metni.en_oneri IS DISTINCT FROM EXCLUDED.en_oneri) OR arayuz_metni.hukuki <> EXCLUDED.hukuki`, [tr, en || null, h === 'E']); // YG-1390: İngilizcesi boş satır, sistemde yazılmış öneriyi silmez
  await c.query(`UPDATE arayuz_metni SET en_onayli = en_oneri, onay_zamani = now() WHERE NOT hukuki AND en_oneri IS NOT NULL AND en_onayli IS DISTINCT FROM en_oneri`);
  // CEO 09.12.2026: hukuki işaretli metnin CEO onaylı İngilizcesi kütüphanede ayrı sütunda tutulur; öneriyle aynıysa onaylı sayılır (metin değişirse yeniden CEO onayı gerekir).
  for (const [tr, en, h, ceo] of tsv('arayuz_metinleri.tsv')) if (h === 'E' && ceo && ceo === en) await c.query(`UPDATE arayuz_metni SET en_onayli = en_oneri, onay_zamani = coalesce(onay_zamani, now()) WHERE tr = $1 AND hukuki AND en_oneri = $2 AND en_onayli IS DISTINCT FROM en_oneri`, [tr, ceo]); // V-1308: hukuki olmayan karşılık onay beklemeden kullanılır
  // TZ-5: türe özgü gözden geçirme soruları taslak olarak yüklenir; onaylı veya düzenlenmiş soruya dokunulmaz.
  { const sira = new Map<string, number>(); for (const [ad, soru] of tsv('gozden_gecirme_sorulari.tsv')) { const n = (sira.get(ad!) ?? 0) + 1; sira.set(ad!, n); await c.query(`INSERT INTO gozden_gecirme_sorusu (periyodik_ad, soru, sira) VALUES ($1,$2,$3) ON CONFLICT (periyodik_ad, soru) DO NOTHING`, [ad, soru, n]); } }
  // YG-1399, YG-1400: eğitim senaryoları (veri/sablon/egitim_senaryolari.json) sistem içeriğidir; her kurulumda güncellenir.
  // SNR-T1 (CEO 21.12.2026): R01'de karşılığı olmayan senaryo silinmez, şablonda "aktif": false ile pasif yapılır; pasif işaretli olmayanın mevcut durumu korunur.
  for (const x of JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'egitim_senaryolari.json'), 'utf8')) as { kod: string; ad: string; ozet: string; sira: number; sure_dk: number; dosya: object; adimlar: object[]; aktif?: boolean; arsiv?: { tarih: string; yerine: string | null; gerekce: string } }[]) // K36 T10: arşiv alanları (0728)
    await c.query(`INSERT INTO egitim_senaryosu (kod, ad, ozet, sira, sure_dk, dosya, adimlar, aktif, arsiv_tarihi, yerine_gecen, arsiv_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (kod) DO UPDATE SET ad = EXCLUDED.ad, ozet = EXCLUDED.ozet, sira = EXCLUDED.sira, sure_dk = EXCLUDED.sure_dk, dosya = EXCLUDED.dosya, adimlar = EXCLUDED.adimlar, aktif = CASE WHEN EXCLUDED.aktif THEN egitim_senaryosu.aktif ELSE false END, arsiv_tarihi = EXCLUDED.arsiv_tarihi, yerine_gecen = EXCLUDED.yerine_gecen, arsiv_gerekcesi = EXCLUDED.arsiv_gerekcesi`, [x.kod, x.ad, x.ozet, x.sira, x.sure_dk, JSON.stringify(x.dosya), JSON.stringify(x.adimlar), x.aktif !== false && !x.arsiv, x.arsiv?.tarih ?? null, x.arsiv?.yerine ?? null, x.arsiv?.gerekce ?? null]);
  // EGT-1 (CEO 14.12.2026): rol oryantasyonu ve zorunlu dersler sistem içeriğidir (veri/sablon/akademi_dersleri.json); koduyla güncellenir.
  // İçerik değişince sürüm artar ve "okudum" beyanı yeniden istenir (YG-938). Tutarlar {{p:kod}} işaretçisiyle Mali Parametreler'den gelir.
  for (const x of JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'akademi_dersleri.json'), 'utf8')) as { kod: string; ad: string; tur: string; roller: string[]; icerik: string; aktif?: boolean; editoryal?: boolean; arsiv?: { tarih: string; yerine: string | null; gerekce: string } }[]) // DRS-1 (karar 115): editoryal: true olan girdide içerik değişikliği sürüm yükseltmez, yeniden beyan istemez; R01: kapanan rollerin (R00) dersleri aktif: false ile gösterilmez, silinmez
    await c.query(`INSERT INTO akademi_ders (kod, ad, tur, icerik, roller, aktif, arsiv_tarihi, yerine_gecen, arsiv_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6,$8,$9,$10)
      ON CONFLICT (kod) DO UPDATE SET ad = EXCLUDED.ad, tur = EXCLUDED.tur, roller = EXCLUDED.roller, aktif = EXCLUDED.aktif, arsiv_tarihi = EXCLUDED.arsiv_tarihi, yerine_gecen = EXCLUDED.yerine_gecen, arsiv_gerekcesi = EXCLUDED.arsiv_gerekcesi, /* K36 T10: arşiv (0728) */
        surum = akademi_ders.surum + CASE WHEN akademi_ders.icerik IS DISTINCT FROM EXCLUDED.icerik AND NOT $7 THEN 1 ELSE 0 END,
        degisiklik_notu = CASE WHEN akademi_ders.icerik IS DISTINCT FROM EXCLUDED.icerik AND NOT $7 THEN 'Ders içeriği güncellendi; yeniden okuyup beyan veriniz.' ELSE akademi_ders.degisiklik_notu END,
        icerik = EXCLUDED.icerik`, [x.kod, x.ad, x.tur, x.icerik, x.roller, x.aktif !== false && !x.arsiv, x.editoryal === true, x.arsiv?.tarih ?? null, x.arsiv?.yerine ?? null, x.arsiv?.gerekce ?? null]);
  // YG-969: katalogdan çıkarılan rol bazlı periyodik iş tanımları (veri/sablon/periyodik_isler.tsv); var olan tanıma dokunulmaz, geçmişte kalan ilk tarih bugünden sonraki ilk döneme ilerletilir.
  const pis = tsv('periyodik_isler.tsv');
  for (const [ad, rol, tur, ilk] of pis) await c.query(`INSERT INTO periyodik_is (ad, sahip_rol_ref, periyot_turu, periyot_ay, sonraki_tarih) SELECT $1, r.kimlik, $3, CASE $3 WHEN '3 Aylık' THEN 3 WHEN '6 Aylık' THEN 6 WHEN 'Yıllık' THEN 12 WHEN 'Sezonluk' THEN 12 ELSE 1 END, $4::date FROM rol r WHERE r.rol_adi = $2 ON CONFLICT (ad) DO NOTHING`, [ad, rol, tur, ilk]);
  for (let i = 0; i < 4000; i++) if (!(await c.query(`UPDATE periyodik_is SET sonraki_tarih = periyodik_sonraki(sonraki_tarih, periyot_turu, periyot_ay) WHERE ad = ANY($1) AND sonraki_tarih < current_date`, [pis.map((x) => x[0])])).rowCount) break;
  // YG-1037: teknik kabulü yapan kalite kontrolünü doğrulayamaz.
  await c.query(`INSERT INTO rol_cakisma SELECT a.kimlik, b.kimlik, 'Teknik kabul ile kalite doğrulaması aynı kişide olamaz' FROM rol a, rol b WHERE a.rol_adi = 'Teknik Uzman' AND b.rol_adi = 'Kalite Uzmanı' ON CONFLICT DO NOTHING`);
  const tt = (await c.query(`SELECT durum_gecis_tetikleyicileri_kur() n`)).rows[0].n; // YG-060
  await c.query('COMMIT');
  console.log(`${dl.length} değer, ${n} rol yüklendi, ${tt} durum geçiş denetimi`);
  // CEO 15.12.2026: göçlerle ve eski sürümlerle gelen tanım metinlerinden cilt atıfları kaldırılır (her kurulumda; değişiklik yoksa dokunmaz).
  let ct = 0;
  for (const [tablo, sutunlar] of CILT_TABLOLARI) for (const k of sutunlar) {
    for (const r of (await c.query(`SELECT ctid::text y, "${k}" d FROM "${tablo}" WHERE "${k}" ~ '(Cilt [IVX]+|(^|[^A-Za-z])(K|YG|V)-[0-9]|CEO karar|(FR|RP)-[A-Z]+-[0-9])'`)).rows) { const yeni = atifTemizle(r.d); if (yeni !== r.d) { await c.query(`UPDATE "${tablo}" SET "${k}" = $2 WHERE ctid = $1::tid`, [r.y, yeni]); ct++; } }
  }
  if (ct) console.log(`${ct} tanım metninden atıf kaldırıldı`);
  // DGV-1 (CEO 24.12.2026): açık doğan görevler eşitlenir; kaynak işi zaten gerçekleşmiş kart kapanır, başlıktaki iç kod kısa ada çevrilir (tekrar çalıştırılabilir).
  const dg = await (await import('../src/ihbar.js')).doganGorevEsitle(c as unknown as import('pg').PoolClient);
  if (dg) console.log(`${dg} doğan görev kaynak işi gerçekleştiği için kapatıldı`);
  return c;
}

/** YG-1118: yalnız sentetik deneme hesapları. Gerçek kişi verisi kullanılmaz. */
const DENEME: [string, string, string, string, string, string, boolean][] = [
  ['Deneme CEO', 'ceo@deneme.yatonet.local', '+905550000001', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'CEO', false],
  ['Deneme Bilgi İşlem Uzmanı', 'sistem@deneme.yatonet.local', '+905550000002', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Bilgi İşlem Uzmanı', true],
  ['Deneme Risk Uzmanı', 'denetci@deneme.yatonet.local', '+905550000003', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Risk Uzmanı', false],
  ['Deneme Ticari İşler Direktörü', 'bimuduru@deneme.yatonet.local', '+905550000005', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Ticari İşler Direktörü', false],
  ['Deneme Bilgi İşlem Uzmanı (Destek)', 'destek@deneme.yatonet.local', '+905550000006', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Bilgi İşlem Uzmanı', false],
  ['Deneme Paydaş Yönetimi Uzmanı', 'sicil@deneme.yatonet.local', '+905550000007', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Paydaş Yönetimi Uzmanı', false],
  // R01 (CEO 19.12.2026): altı kişi (CEO, GMY ve dört Direktör); Strateji ve Paydaş İlişkileri Direktörü de deneme kadrosunda bulunur, İKZ-2 satırları (Müşteri ve Paydaş Gelişim Uzmanı, Risk Uzmanı) bu hesaba bağlanır.
  ['Deneme Strateji ve Paydaş İlişkileri Direktörü', 'strateji@deneme.yatonet.local', '+905550000009', 'LGM İç Rolü', 'Doğrulama uygulaması (6 haneli kod)', 'Strateji ve Paydaş İlişkileri Direktörü', false],
  ['Deneme Firma Yetkilisi', 'firma@deneme.yatonet.local', '+905550000008', 'İş Birliği Firması', 'Doğrulama uygulaması (6 haneli kod)', 'Firma Yetkilisi', false],
  ['Deneme Yat Sahibi', 'yatsahibi@deneme.yatonet.local', '+905550000004', 'Bireysel Müşteri (Yat Sahibi/Yetkilisi)', 'SMS kodu', 'Müşteri Portal Kullanıcısı', false],
];

/**
 * F5/AÇ-K5 (CEO 27.12.2026), İZN-1 A (CEO 01.01.2027): kartela kalemleri veri/kartela_izin_gerektirir.tsv listesiyle (yalnız yasal izin gerektiren işler) "İzin Gerektirir" olarak bir kez işaretlenir
 * (sema_gocu 'ack5_kartela_izin_isareti'); tekrar çalıştırılınca hiçbir kaleme dokunmaz ve null döner. Sonrasını kartela yetkilisi Kartela Maliyetleri ekranında yönetir.
 */
export async function ack5KartelaIzinIsareti(c: Pick<pg.Client, 'query'>): Promise<{ kalem: number; satir: number } | null> {
  if ((await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'ack5_kartela_izin_isareti'`)).rowCount) return null;
  // İZN-1: kelime kuralı pasta-cila, zımpara, muayene ve "enerji kaynağı" gibi kalemleri de işaretliyordu; kaynak artık onaylı liste.
  const kodlar = [...new Set(readFileSync(join(KOK, 'veri', 'kartela_izin_gerektirir.tsv'), 'utf8').split(/\r?\n/).slice(1).map((s) => s.split('\t')[0]!.trim()).filter(Boolean))];
  const satir = kodlar.length ? (await c.query(`UPDATE kartela_kalemi SET izin_gerektirir = true WHERE kod = ANY($1) AND NOT izin_gerektirir`, [kodlar])).rowCount ?? 0 : 0;
  await c.query(`INSERT INTO sema_gocu (dosya) VALUES ('ack5_kartela_izin_isareti')`);
  console.log(`AÇ-K5: ${kodlar.length} kartela kalemi (${satir} sürüm satırı) "İzin Gerektirir" olarak işaretlendi`);
  return { kalem: kodlar.length, satir };
}

export async function denemeHesaplari(c: pg.Client, dosya: string | null) {
  const satirlar: string[] = [];
  for (const [ad, ep, tel, grup, yontem, rol, ayr] of DENEME) {
    if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta = $1`, [ep])).rowCount) continue;
    const parola = 'Deneme-' + randomBytes(9).toString('base64url');
    const { rows } = await c.query(
      `INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, cep_telefonu, parola_ozeti, dogrulama_yontemi, ayricalikli_mi)
       VALUES ($1,$2,$3,$4,$4,$5,$6,$7,$8) RETURNING kimlik`,
      [grup === 'LGM İç Rolü' ? 'İç Kullanıcı' : 'Müşteri/Kurum', grup, ad, ep, tel, await parolaOzetle(parola), yontem, ayr]);
    // R01 (CEO 19.12.2026): CEO, GMY ve Direktörlerin kendi rolü Asıl atamadır (ikiz görev planındaki asıl rol sahipleri gibi); diğerleri Olağan.
    await c.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, CASE WHEN kademe IN ('CEO', 'Genel Müdür Yardımcısı', 'Direktör') THEN 'Asıl' ELSE 'Olağan' END FROM rol WHERE rol_adi = $2`, [rows[0].kimlik, rol]);
    satirlar.push(`${rol}\t${ep}\t${parola}`);
  }
  // CI-1: temiz ortamda (GitHub Actions) .araclar klasörü yoktur; yazmadan önce açılır.
  if (dosya && satirlar.length) mkdirSync(dirname(dosya), { recursive: true });
  if (dosya && satirlar.length) { appendFileSync(dosya, satirlar.join('\n') + '\n', 'utf8'); console.log('deneme hesapları yazıldı:', dosya); }
  return satirlar;
}

/**
 * İKZ-2 uyumu (R01, CEO 19.12.2026): 0646 eski dağıtımın ikiz görev ve geçici vekil atamalarını mekanik taşıdı. Onaylı plan bir kez program içinden
 * (ikizPlaniUygula, CEO'nun İkiz Görev ekranındaki Uygula ile aynı yol) uygulanır: planda olmayan atamalar kapanır, açık işler Rol Devri göreviyle
 * aktarılır, eksik plan satırları atanır. Sonraki kurulumlar çalıştırmaz (sema_gocu işareti); sonrasını CEO ekrandan yürütür.
 */
export async function ikizPlanUyumu(ad: string, superParola: string) {
  const havuz = new pg.Pool({ host: 'localhost', port: 5432, user: 'postgres', password: superParola, database: ad, max: 1 });
  const c = await havuz.connect();
  try {
    if ((await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'ikz2_r01_uyumu'`)).rowCount) return null;
    const { ikizPlaniUygula } = await import('../src/ikiz_gorev.js'); const { izYaz } = await import('../src/denetim.js');
    await c.query('BEGIN');
    try {
      const r = await ikizPlaniUygula(c, null);
      await izYaz(c, { aktor: null, eylem: 'İkiz Görev Planı Uygulandı', nesneTuru: 'Rol', nesneKimligi: 'İKZ-2', yeni: r, gerekce: 'İKZ-2 uyumu (R01, CEO 19.12.2026): kurulumda bir kez', sonuc: 'Başarılı' });
      await c.query(`INSERT INTO sema_gocu (dosya) VALUES ('ikz2_r01_uyumu')`);
      await c.query('COMMIT');
      console.log(`İKZ-2 uyumu: ${r.kapanan.length} plan dışı atama kapandı, ${r.atanan.length} atandı, ${r.duzeltilen.length} düzeltildi${r.eksikKisi.length ? `, sahibi bulunamayan: ${r.eksikKisi.join(', ')}` : ''}`);
      return r;
    } catch (e) { await c.query('ROLLBACK'); throw e; }
  } finally { c.release(); await havuz.end(); }
}

/**
 * KSF-2 (CEO 24.12.2026): plan onayı bekleyen keşiflerin Keşif Planı Onayı kartı eşitlenir (saha.ts kesifPlanKartlariniEsitle): açık kart yoksa görev ayrılığı
 * kuralının makamına yeniden açılır, planı hazırlayanda duran kart doğru makama geçer. RK2-A (CEO 26.12.2026): bekleyen "Ruhsat ve Kimlik Belgelerini Yükle" kartları
 * "Yerine Geçti" durumuyla kapanır (portal.ts ruhsatKimlikGorevleriniEsitle; AÇ-1 geriye dönük açma kaldırıldı). F4 ve F3-K1 A: yeni akışta açılmayan kartlar
 * (eksik bilgi kartları, paketli teklifin Müşteriye Gönder görevi, sapmasız dosyanın performans görevi) da kapanır (kapanis_ozeti.ts f4KartlariniEsitle). ADM-4 A ve ADM-5 A (CEO 27.12.2026): iş başlangıcındaki ayrı teslim tarihi gönderimi ve sigorta şirketinin kendi
 * onayladığı teklifin onay belgesi gönderimi bekliyorsa İptal, kartı Yerine Geçti olur (sigorta_gonderim.ts adm45GonderimleriniEsitle). Her kurulumda çalışır; tekrar çalıştırılabilir, kayıt silmez.
 */
export async function kesifPlanEsitle(ad: string, superParola: string) {
  const havuz = new pg.Pool({ host: 'localhost', port: 5432, user: 'postgres', password: superParola, database: ad, max: 1 });
  const c = await havuz.connect();
  try {
    const { kesifPlanKartlariniEsitle, dmo1KesifPlanlariniEsitle } = await import('../src/saha.js'); const { ruhsatKimlikGorevleriniEsitle } = await import('../src/portal.js');
    await c.query('BEGIN');
    try {
      const dmo1 = await dmo1KesifPlanlariniEsitle(c); // DMO-1 (28.12.2026): keşif iş emri yokken açılmış yurt içi keşif planları Yerine Geçti ile kapanır (plan onay kartı yeniden açılmasın diye önce)
      const dmo4 = await (await import('../src/teklif.js')).dmo4AnaTeklifleriEsitle(c); // DMO-4 (CEO 28.12.2026): dosyada tek geçerli ana teklif; fazlası Yerine Geçti
      const dmo5 = await (await import('../src/kartela_oneri.js')).dmo5KuyruguEsitle(c); // DMO-5 (CEO 28.12.2026): kalem olmayan ve kartelada eşi olan bekleyen kuyruk kayıtları Kataloğa Alınmadı
      const tstc = await (await import('../src/firma_ek.js')).tstcEsitle(c);
      const t3121 = await (await import('../src/firma_ek.js')).t3121Esitle(c); // T3-121 (K3): deneme hesabına bağlı E2E firma/tedarikçi yeniden Aktif
      const tst2 = await (await import('../src/firma_ek.js')).tst2Esitle(c); // TST2-FIX (29.12.2026)
      const bgn1 = await (await import('../src/ihbar.js')).bgn1IhbarKartlariEsitle(c); // BGN-1 (29.12.2026)
      // EPS-1: geçersiz e-postalı hesaplar yalnız sayılır (silinmez, değiştirilmez).
      const { epostaGecerli } = await import('../src/eposta.js');
      const gecersizEposta = (await c.query(`SELECT e_posta FROM kullanici_hesabi WHERE e_posta IS NOT NULL`)).rows.filter((x) => !epostaGecerli(x.e_posta)).length;
      const izl3 = await (await import('../src/dosya.js')).izl3Esitle(c); // İZL-3: ulaşılan aşamanın açık kapı kartları
      const t3p = await (await import('../src/teklif_kesif.js')).t3PaketEsitle(c); // T3-004: sahipsiz Kontrolde paketler
      const ise1 = await (await import('../src/firma_onarim.js')).ise1KartlariniEsitle(c); // İSE-1 (CEO 29.12.2026): iş emrini Teknik Müdür çıkarır
      const bgn2k = await (await import('../src/kislik.js')).bgn2KislikEsitle(c); const bgn2d = await (await import('../src/ihbar.js')).bgn2DoganEsitle(c); // BGN-2 (30.12.2026): erken kışlık görevi, program yaptığı doğan görev
      const izl4 = await (await import('../src/ana_veri_etki.js')).izl4Esitle(c); // İZL-4 (30.12.2026): etkisiz ana veri değişikliği kartları
      // T3-230 (K3): tahsilat ödeme talebinden, toplu ödemeden ya da mahsupla tamamlanmış Teknik Kapalı dosyada kapanış yolu işlenir (kapanmayan kalırsa yerinde kalır).
      const t3230 = { aday: 0, kapanan: 0 };
      for (const r of (await c.query(`SELECT kimlik FROM dosya WHERE statu = 'Teknik Kapalı' ORDER BY kimlik`)).rows) { t3230.aday++; await (await import('../src/ticari.js')).maliKapanisGorevi(c, r.kimlik); if ((await c.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [r.kimlik])).rows[0]?.statu === 'Kapalı') t3230.kapanan++; }
      const t3207 = await (await import('../src/kalite.js')).testKartiEsitle(c); // T3-207, T3-221 (K3): bekleyen test kontrol/karar kartları ve olumsuz test için yeniden test görevi
      // T3-227 (K3): yat sahibinin reddettiği teslimin kaydı İptal olur, Dosya Sorumlusuna yeniden başlatma görevi açılır. T3-203: aşamasından önce yapılmış Teslime Hazır bildirimleri sayılır (geri alma kararı Dosya Sorumlusunda).
      const t3227 = (await c.query(`UPDATE teslim_kaydi k SET durum = 'İptal' WHERE k.durum = 'Onay Bekliyor' AND EXISTS (SELECT 1 FROM onay_talebi o WHERE o.dosya_ref = k.dosya_ref AND o.ony_kod = 'ONY-27' AND o.durum = 'Reddedildi') AND NOT EXISTS (SELECT 1 FROM onay_talebi o WHERE o.dosya_ref = k.dosya_ref AND o.ony_kod = 'ONY-27' AND o.durum = 'Bekliyor') RETURNING k.dosya_ref`)).rows.map((r) => r.dosya_ref as string);
      for (const dr of t3227) { const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dr])).rows[0]; if (d?.dosya_sorumlusu_ref) await (await import('../src/is_motoru.js')).kartAc(c, { tur: 'Teslimi Yeniden Başlat', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Sahibi Teslimi Onaylamadı`, ozet: 'Yat sahibi teslim onayını vermedi. Yat sahibiyle görüşüp eksikleri gideriniz; ardından Teslim bölümünden Teslimi Başlat ile yeniden başlatınız.', oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dr }); }
      const t3203 = Number((await c.query(`SELECT count(*) n FROM dosya WHERE teslime_hazir_zamani IS NOT NULL AND asama IN ('Açılış', 'Keşif', 'Teklif', 'Onay', 'Uygulama', 'Kontrol') AND statu NOT IN ('Kapalı', 'Teknik Kapalı', 'İptal')`)).rows[0].n);
      // T3-201, T3-202 (K3): ileri tarihli müşteri faturası ve ödenmemiş ileri tarihli firma faturası sayılır (düzeltme insan kararıdır; Fatura Bilgisini Düzelt yolu).
      const t3201 = (await c.query(`SELECT (SELECT count(*) FROM musteri_faturasi WHERE fatura_tarihi > (now() AT TIME ZONE 'Europe/Istanbul')::date AND durum IN ('Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'))::int f, (SELECT count(*) FROM hakedis WHERE firma_fatura_tarihi > (now() AT TIME ZONE 'Europe/Istanbul')::date AND statu NOT IN ('Ödendi', 'Reddedildi'))::int h`)).rows[0] as { f: number; h: number };
      const avn1 = await (await import('../src/ticari.js')).avn1Say(c); // AVN-1 A (CEO 30.12.2026): yeni avans kuralıyla tutarı farklı ödenmemiş avans talepleri yalnız sayılır
      const izl8 = await (await import('../src/teklif.js')).izl8CetvelEsitle(c); // İZL-8 (30.12.2026): reddedilen/iade edilen ve teklif onayı sonrası cetvel revizyonları
      const izl5 = await (await import('../src/yontem_raporu.js')).izl5Esitle(c); // İZL-5 (30.12.2026): yöntem raporu bekleyen onarım taslağında Hazırla görevi
      const ydg2 = await (await import('../src/yat_degeri.js')).ydg2Esitle(c); // YDG-2 (CEO 29.12.2026): yat değerini Operasyon Müdürü belirler
      const dmo10 = await (await import('../src/teklif.js')).dmo10CetvelEsitle(c); // DMO-10 (29.12.2026): eski cetvele bağlı taslak teklifler güncel cetvelle yeniden kurulur // TST-C (29.12.2026): çelişkili ve gecikmiş demo kayıtları
      const r = await kesifPlanKartlariniEsitle(c);
      const fklK6 = await (await import('../src/kartela_oneri.js')).fklK6KartlariniEsitle(c); // FKL-K6 (CEO 28.12.2026): Ticari İşler Direktörüne açılmış bekleyen Kart Önerisi kartları Yerine Geçti; öneri ortak onaya geçer
      const ruhsat = await ruhsatKimlikGorevleriniEsitle(c); // RK2-A (CEO 26.12.2026): bekleyen ruhsat ve kimlik kartları Yerine Geçti ile kapanır
      const f4 = await (await import('../src/kapanis_ozeti.js')).f4KartlariniEsitle(c); // F4 ve F3-K1 A (CEO 26.12.2026): yeni akışta açılmayan kartlar Yerine Geçti ile kapanır
      const adm45 = await (await import('../src/sigorta_gonderim.js')).adm45GonderimleriniEsitle(c); // ADM-4 A ve ADM-5 A (CEO 27.12.2026): yeni akışta açılmayan dış gönderimler Yerine Geçti ile kapanır
      const f5a = await f5aKartlariniEsitle(c); // F5a (CEO 27.12.2026, B1–B10): kart olmaktan çıkan işlerin bekleyen kartları Yerine Geçti ile kapanır
      const f6k = await f6kKartlariniEsitle(c); // F6-K2 (CEO 28.12.2026): paketli dosyada elle ek rapor ve ek teklif doğan görevleri Yerine Geçti ile kapanır
      const k4k2 = await k4k2KartlariniEsitle(c); // K4-K2 (CEO 28.12.2026): başlangıç toplantısını isteyen bekleyen kartlar Yerine Geçti ile kapanır
      await c.query('COMMIT');
      if (r.acilan || r.tasinan) console.log(`keşif planı onay kartları: ${r.acilan} yeniden açıldı, ${r.tasinan} doğru makama geçti`);
      console.log(`RK2-A: ${ruhsat} "Ruhsat ve Kimlik Belgelerini Yükle" kartı Yerine Geçti ile kapandı`);
      console.log(`F4/F3-K1: ${f4.eksik} eksik bilgi kartı, ${f4.musteriyeGonder} Müşteriye Gönder görevi, ${f4.performans} performans değerlendirmesi görevi Yerine Geçti ile kapandı`);
      console.log(`ADM-4/ADM-5: ${adm45.teslimTarihi} ayrı teslim tarihi gönderimi, ${adm45.onayBelgesi} sigorta onaylı dosyada onay belgesi gönderimi (Dış Gönderim Teyidi kartı) Yerine Geçti ile kapandı`);
      console.log(f5aSatiri(f5a));
      console.log(`F6-K2: ${f6k} Ek Teknik Rapor / Ek Fiyat Teklifi doğan görevi (keşif paketli dosya) Yerine Geçti ile kapandı`);
      console.log(`K4-K2: ${k4k2} başlangıç toplantısı kartı Yerine Geçti ile kapandı`);
      console.log(`FKL-K6: ${fklK6} bekleyen Kart Önerisi kartı (Ticari İşler Direktörü) Yerine Geçti ile kapandı; öneriler Operasyon Müdürü ve Teknik Müdürün ortak onayına geçti`);
      console.log(`DMO-4: ${dmo4.dosya} dosyada ${dmo4.teklif} fazla açık ana teklif Yerine Geçti ile kapandı`);
      console.log(`DMO-5: ${dmo5.kuyruk} kuyruk kaydı (kalem değil veya kartelada var) Kataloğa Alınmadı, ${dmo5.oneri} bekleyen öneri Reddedildi`);
      console.log(`DMO-10: ${dmo10.tasinan} taslak teklif güncel kapsam cetveline taşındı${dmo10.atlanan ? `, ${dmo10.atlanan} teklif taşınamadı (Güncel Cetvelle Yenile ile elle)` : ''}`);
      console.log(`BGN-1: ${bgn1} ihbar açılış kontrolü kartına İlk Yanıt son zamanı yazıldı`);
      console.log(`EPS-1: geçersiz e-postalı hesap: ${gecersizEposta} (silinmedi; Erişim Yönetimi ekranından düzeltilir)`);
      console.log(`İZL-3: ${izl3} Aşama Kapısı Eksiği kartı (aşamaya ulaşılmış) Tamamlandı; T3-004: ${t3p} sahipsiz Kontrolde keşif paketi Yerine Geçti`);
      console.log(`BGN-2: uygun aşamada olmayan dosyada ${bgn2k} Kışlık Hazırlık Sorumlusu kartı, programın kendisi yaptığı ${bgn2d} Sigortaya Bilgi Ver (BLD-37) doğan görevi Yerine Geçti ile kapandı`);
      console.log(`T3-207: ${t3207.kontrol} Test Kontrolü, ${t3207.karar} Test Kararı kartı açıldı; T3-221: ${t3207.yeniden} olumsuz sonuçlu teste Yeniden Test Planla görevi`);
      console.log(`T3-227: ${t3227.length} reddedilen teslim kaydı İptal, yeniden başlatma görevi açıldı. T3-203: Teslim aşamasından önce yapılmış Teslime Hazır bildirimi ${t3203} (geri alma Dosya Sorumlusunda)`);
      console.log(`T3-230: ${t3230.aday} Teknik Kapalı dosyada mali kapanış denetlendi; ${t3230.kapanan} dosya Kapalı`);
      console.log(`T3-201: ileri tarihli müşteri faturası ${t3201.f}, ödenmemiş ileri tarihli firma faturası ${t3201.h} (ödeme fatura tarihine kadar bekler; düzeltme Fatura Bilgisini Düzelt ile)`);
      console.log(`AVN-1: sigortalı dosyada ödenmemiş avans talebi ${avn1.acik}, yalnız onaylanan kalemlerle hesaplanınca tutarı farklı çıkan ${avn1.farkli} (tutarlar değiştirilmedi; gerekirse talep reddedilip yeniden hazırlanır)`);
      console.log(`İZL-4: ${izl4.kapanan} Yat/Firma/Taraf Kaydı Değişti kartı (önceden açılmış etkilenen teklif veya iş emri yok, olağan akış veya kurulum değişikliği) Yerine Geçti; ${izl4.kalan} kart geçerli`);
      console.log(`İZL-8: ${izl8.reddedilen} reddedilmiş cetvel Yerine Geçti, ${izl8.iade} iade edilmiş cetvel Taslak; teklif onayından sonra açılmış ${izl8.kararSonrasi} cetvel revizyonu Yerine Geçti (${izl8.kart} onay kartı kapandı; kapsam değişikliği ek keşifle)`);
      console.log(`İZL-5: yöntem raporu bekleyen ${izl5} onarım taslağının dosyasında Teknik Uzmana "Onarım Yöntem Raporunu Hazırla" görevi açıldı`);
      { // MLZ-1 A (CEO 30.12.2026): LGM tedarikli (tedarikçi fiyatlı) kalemi firma bedeline girmiş iş emirleri yalnız sayılır ve listelenir; bedeller değiştirilmez
        const mlz = (await c.query(`SELECT DISTINCT d.dosya_no, e.is_emri_no FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref JOIN fiyat_teklifi_kalemi k ON k.teklif_ref = e.teklif_ref WHERE e.is_emri_turu IN ('ON', 'EK', 'PH') AND e.statu NOT IN ('İptal', 'Yerine Geçti') AND k.tedarikci_kalem_ref IS NOT NULL AND k.onay_durumu = 'Onaylandı' AND k.bedel_turu <> 'Masraf' AND e.firma_bedeli_eur > (SELECT coalesce(sum(round(x.birim_maliyet_eur * x.miktar, 2)), 0) + 0.005 FROM fiyat_teklifi_kalemi x WHERE x.teklif_ref = e.teklif_ref AND x.onay_durumu = 'Onaylandı' AND x.bedel_turu <> 'Masraf' AND x.tedarikci_kalem_ref IS NULL) ORDER BY 1, 2`)).rows;
        console.log(`MLZ-1: firma bedelinde LGM tedarikli kalem bulunan iş emri ${mlz.length}${mlz.length ? ` (${mlz.map((x) => `${x.dosya_no} ${x.is_emri_no}`).join(', ')}; bedeller değiştirilmedi)` : ''}`); }
      console.log(`İSE-1: ${ise1.tasinan} iş emri çıkarma kartı dosyanın Teknik Müdürüne geçti; ${ise1.tmYok} kartın dosyasında Teknik Müdür yok (dokunulmadı)`);
      console.log(`YDG-2: ${ydg2.uyusmazlik} uyuşmazlık kartı ve ${ydg2.tmKarti} Teknik Müdür görüş kartı Yerine Geçti; ${ydg2.kesin} dosyada yat değeri Operasyon Müdürü değeriyle Kesin; ${ydg2.omKarti} Operasyon Müdürüne yat değeri kartı açıldı`);
      console.log(`TST2: ${tst2.ilerleme} erken aşama İlerleme Özeti kartı, ${tst2.musteriyeGonder} eski sürüm Müşteriye Gönder kartı Yerine Geçti; ${tst2.teknikKapali} Teknik Kapalı dosyada açık sapma/ileti kartları kapandı`);
      console.log(`T3-121: deneme hesabına bağlı ${t3121} E2E firma/tedarikçi yeniden Aktif (TST-C bunları ve açık sipariş/teklif talebi olanları artık pasifleştirmez)`);
      console.log(`TST-C: ${tstc.firma} deneme firması Pasif, ${tstc.eksikKontrol} eski Eksik Kontrol Kayıtları, ${tstc.ileti} İleti Gönderilemedi, ${tstc.tamamla} Fiyat Teklifini Tamamla kartı Yerine Geçti`);
      console.log(`DMO-1: keşif iş emri yokken açılmış ${dmo1.plan} keşif planı ve ${dmo1.kart} Keşif Planı Onayı kartı Yerine Geçti ile kapandı`);
      return { ...r, ruhsat, f4, adm45, f5a, f6k, k4k2, dmo1, fklK6, dmo4, dmo5, tstc, dmo10, tst2, bgn1, ydg2, ise1, izl3, t3p };
    } catch (e) { await c.query('ROLLBACK'); throw e; }
  } finally { c.release(); await havuz.end(); }
}

type F5aSayim = { ilerlemeOzeti: number; listeDisi: number; anaVeriEtkisi: number; zamanlanmisIs: number; sistemBulgusu: number; sigortaPerformans: number; icIlerleme: number;
  teslimGecikti: number; uygunsuzlukSureAsimi: number; eksikBilgi: number; acilAcilis: number; yenidenDegerlendirme: number; portalHesabi: number; periyodikKart: number; periyodikTanim: string[] };

/** F5a: kurulum çıktısında tür başına kapanan kart sayısı (tekrar çalıştırılınca hepsi 0). */
export function f5aSatiri(s: F5aSayim): string {
  return `F5a: Yerine Geçti ile kapanan kartlar: ${s.ilerlemeOzeti} fazla İlerleme Özeti, ${s.listeDisi} Liste Dışı Sigorta Şirketi/Yer, ${s.anaVeriEtkisi} Ana Veri Değişikliği Etkisi, `
    + `${s.zamanlanmisIs} fazla Zamanlanmış İş Uyarısı, ${s.sistemBulgusu} fazla Sistem Bulgusu, ${s.sigortaPerformans} Sigorta Performans Verisi, ${s.icIlerleme} İç İlerleme Raporu, `
    + `${s.teslimGecikti} Teslim Süresi Değerlendirmesi Gecikti, ${s.uygunsuzlukSureAsimi} Uygunsuzluk Süre Aşımı, ${s.eksikBilgi} Eksik Bilgi, ${s.acilAcilis} Acil Açılış Eksikleri, `
    + `${s.yenidenDegerlendirme} Yeniden Değerlendirme Yanıtı, ${s.portalHesabi} Portal Hesabı Kapatıldı, ${s.periyodikKart} Periyodik İş/Gözden Geçirme; `
    + `${s.periyodikTanim.length} periyodik tanım pasifleşti${s.periyodikTanim.length ? ` (${s.periyodikTanim.join(', ')})` : ''}`;
}

/**
 * F5a (CEO 27.12.2026, B1–B10 A): kart olmaktan çıkan veya koşula bağlanan işlerin demodaki bekleyen kartları silinmeden "Yerine Geçti" ile kapanır (F4/F3-K1 deseni).
 * B1: dosyada birden çok bekleyen ilerleme özeti kartından en yenisi kalır. B2: ihbardaki Liste Dışı Sigorta Şirketi/Yer kartları. B3: etkilenen açık teklif veya iş emri
 * olmayan dosyadaki Ana Veri Değişikliği Etkisi. B4: aynı iş için fazla Zamanlanmış İş Uyarısı (en yenisi kalır). B5: aynı senaryoda fazla Sistem Bulgusu (en eskisi kalır).
 * B6: Sigorta Performans Verisi (veri program tarafından yazılır, değerlendirme kartı açılır) ve İç İlerleme Raporu (rapor program tarafından yazılır). B7: asıl kartı
 * bekleyen Teslim Süresi Değerlendirmesi Gecikti (asıl karta "Süre aşıldı" yazılır) ve Uygunsuzluk Süre Aşımı. B8: dosya sayfasında satır olan Eksik Bilgi kartları ve
 * Acil Açılış Eksikleri (ihbardaki iletişim eksiği ihbarın eksik listesine yazılır). B9: Yeniden Değerlendirme Yanıtı ve Portal Hesabı Kapatıldı. B10: program izleyebilen
 * periyodik tanımlar bir kez pasifleşir (sema_gocu f5a_periyodik_pasif; elle yeniden açılan tanıma dokunulmaz) ve bekleyen kartları kapanır. Tekrar çalıştırılınca 0 sayar.
 */
export async function f5aKartlariniEsitle(c: pg.PoolClient): Promise<F5aSayim> {
  const { kartlariKapat, kartGuncelle } = await import('../src/is_motoru.js'); const { izYaz } = await import('../src/denetim.js');
  const kapat = async (kimlikler: string[], gerekce: string) => {
    let n = 0;
    for (const k of kimlikler) {
      const r = (await c.query(`SELECT tur, nesne_kimligi FROM is_karti WHERE kimlik = $1 AND durum IN ('Bekliyor', 'İade Edildi')`, [k])).rows[0]; if (!r) continue;
      if (!(await kartlariKapat(c, { kimlik: k, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti'))) continue;
      await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: k, yeni: { tur: r.tur, nesne: r.nesne_kimligi, durum: 'Yerine Geçti' }, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' }); n++;
    }
    return n;
  };
  const sec = async (sql: string, p: unknown[] = []) => (await c.query(sql, p)).rows.map((r) => r.kimlik as string);
  const ACIK = `durum IN ('Bekliyor', 'İade Edildi')`;
  const { ILERLEME_KARTI_SQL } = await import('../src/hatirlatma_ek.js');
  const ilerlemeOzeti = await kapat(await sec(`SELECT kimlik FROM (SELECT k.kimlik, row_number() OVER (PARTITION BY k.nesne_kimligi ORDER BY k.olusturma_zamani DESC, k.kimlik DESC) n FROM is_karti k WHERE k.${ACIK} AND ${ILERLEME_KARTI_SQL}) x WHERE n > 1`),
    'F5a-B1 (CEO 27.12.2026): dosyada bekleyen ilerleme özeti kartı varken yenisi açılmaz; en yeni kart kaldı');
  const listeDisi = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Ana Veri Güncelleme' AND ${ACIK} AND (baslik LIKE '% · Liste Dışı Sigorta Şirketi' OR baslik LIKE '% · Liste Dışı Yer')`),
    'F5a-B2 (CEO 27.12.2026): ihbar aşamasında liste dışı ad kartı açılmaz; sigorta şirketi dosya açılışında listeden seçilir');
  const anaVeriEtkisi = await kapat(await sec(`SELECT k.kimlik FROM is_karti k WHERE k.tur = 'Ana Veri Değişikliği Etkisi' AND k.${ACIK} AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref::text = k.nesne_kimligi AND f.statu <> 'Karar') AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref::text = k.nesne_kimligi AND e.statu NOT IN ('İptal', 'Kapalı', 'Yerine Geçti'))`),
    'F5a-B3 (CEO 27.12.2026): dosyada etkilenen açık teklif veya iş emri yok; değerlendirilecek iş bulunmuyor');
  const zamanlanmisIs = await kapat(await sec(`SELECT kimlik FROM (SELECT kimlik, row_number() OVER (PARTITION BY nesne_kimligi ORDER BY olusturma_zamani DESC, kimlik DESC) n FROM is_karti WHERE tur = 'Zamanlanmış İş Uyarısı' AND ${ACIK}) x WHERE n > 1`),
    'F5a-B4 (CEO 27.12.2026): aynı iş için bekleyen uyarı kartı varken yenisi açılmaz; en yeni kart kaldı');
  const sistemBulgusu = await kapat(await sec(`SELECT kimlik FROM (SELECT kimlik, row_number() OVER (PARTITION BY substring(baslik FROM ' · Öz Denetim Bulgusu · (.*)$') ORDER BY olusturma_zamani, kimlik) n FROM is_karti WHERE tur = 'Sistem Bulgusu' AND ${ACIK} AND baslik LIKE '% · Öz Denetim Bulgusu · %') x WHERE n > 1`),
    'F5a-B5 (CEO 27.12.2026): aynı senaryo için bekleyen bulgu kartı varken yenisi açılmaz; en eski kart kaldı');
  // B6: bekleyen veri kartının raporuna veri program tarafından yazılır (kart Yerine Geçti, değerlendirme kartı açılır); iç ilerleme raporu program tarafından yazılır.
  const sp = await import('../src/sigorta_performans.js'); let sigortaPerformans = 0;
  for (const r of (await c.query(`SELECT k.kimlik, p.kimlik rapor, p.sigortaci_adi, p.donem, p.hazir_son, p.durum FROM is_karti k LEFT JOIN sigorta_performans_raporu p ON p.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Sigorta Performans Verisi' AND k.${ACIK}`)).rows) {
    if (r.durum === 'Veri Bekleniyor' && await sp.performansVerisiYaz(c, r.rapor, r.sigortaci_adi, r.donem, r.hazir_son)) { await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: r.kimlik, yeni: { tur: 'Sigorta Performans Verisi', durum: 'Yerine Geçti' }, gerekce: 'F5a-B6 (CEO 27.12.2026): performans verisini program hesaplayıp rapora yazdı', sonuc: 'Başarılı', kanal: 'Sistem' }); sigortaPerformans++; }
    else sigortaPerformans += await kapat([r.kimlik], 'F5a-B6 (CEO 27.12.2026): performans verisi kart değil; program hesaplar');
  }
  const ic = await import('../src/ic_ilerleme.js'); let icIlerleme = 0;
  for (const r of (await c.query(`SELECT kimlik, nesne_kimligi FROM is_karti WHERE tur = 'İç İlerleme Raporu' AND ${ACIK}`)).rows) {
    const [dosya, tarih] = String(r.nesne_kimligi).split(':');
    if (dosya && tarih && /^[0-9a-f-]{36}$/.test(dosya) && /^\d{4}-\d{2}-\d{2}$/.test(tarih)) await ic.programRaporuYaz(c, dosya, tarih);
    icIlerleme += await kapat([r.kimlik], 'F5a-B6 (CEO 27.12.2026): iç ilerleme raporunu program hesaplayıp yazar');
  }
  // B7: asıl değerlendirme kartı bekliyorsa gecikme işareti asıl karta geçer; asıl kartı olmayan gecikme kartına dokunulmaz.
  let teslimGecikti = 0;
  for (const r of (await c.query(`SELECT g.kimlik, g.nesne_kimligi FROM is_karti g WHERE g.tur = 'Teslim Süresi Değerlendirmesi Gecikti' AND g.${ACIK} AND EXISTS (SELECT 1 FROM is_karti a WHERE a.tur = 'Teslim Süresi Değerlendirmesi' AND a.nesne_kimligi = g.nesne_kimligi AND a.${ACIK})`)).rows) {
    await kartGuncelle(c, { tur: 'Teslim Süresi Değerlendirmesi', nesne: r.nesne_kimligi, durum: ['Bekliyor', 'İade Edildi'] }, { oncelik: 'Yüksek', ozetEk: ' · Süre aşıldı: değerlendirme yapılmadı.' });
    teslimGecikti += await kapat([r.kimlik], 'F5a-B7 (CEO 27.12.2026): gecikme ikinci kartı açılmaz; asıl kart Süre aşıldı olarak işaretlendi');
  }
  const uygunsuzlukSureAsimi = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Uygunsuzluk Süre Aşımı' AND ${ACIK}`), 'F5a-B7 (CEO 27.12.2026): süre aşımı kart değil; uygunsuzluk listede süresi geçmiş görünür, Direktöre bildirim gider');
  // B8: ihbardaki iletişim eksiği (dosyası olmayan ihbar) ihbarın eksik listesine yazılır; dosyadaki eksikler Dosya sayfasında satırdır.
  const ih = await import('../src/ihbar.js');
  for (const r of (await c.query(`SELECT k.nesne_kimligi FROM is_karti k JOIN talep t ON t.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Eksik Bilgi' AND k.${ACIK} AND k.baslik LIKE '% · Yat Sahibi İletişim Bilgisi Eksik'`)).rows) await ih.ihbarIletisimEksikYaz(c, r.nesne_kimligi);
  const eksikBilgi = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Eksik Bilgi' AND ${ACIK} AND (baslik LIKE '% · Boy ve Gövde Malzemesini Tamamla' OR baslik LIKE '% · Taraf Yat Belgesindeki Malik Olmalı' OR baslik LIKE '% · Yetkili Malik Atanacak' OR baslik LIKE '% · Malikler Farklı Yetkili Malik Seçti' OR baslik LIKE '% · Yat Sahibi İletişim Bilgisi Eksik')`),
    'F5a-B8 (CEO 27.12.2026): eksik bilgi kart değil; Dosya sayfasında (ihbarda eksik listesinde) tek satır yönlendirme');
  const acilAcilis = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Acil Açılış Eksikleri' AND ${ACIK}`), 'F5a-B8 (CEO 27.12.2026): acil açılış eksikleri Dosya sayfasında tek satır yönlendirme');
  const yenidenDegerlendirme = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Yeniden Değerlendirme Yanıtı' AND ${ACIK}`), 'F5a-B9 (CEO 27.12.2026): yanıt beklemek kart değil; gönderimde bildirim gider');
  const portalHesabi = await kapat(await sec(`SELECT kimlik FROM is_karti WHERE tur = 'Portal Hesabı Kapatıldı' AND ${ACIK}`), 'F5a-B9 (CEO 27.12.2026): portal hesabı kapanışı kart değil bildirimdir');
  // B10: tanımlar bir kez pasifleşir; pasif tanımların bekleyen kartları kapanır.
  let periyodikTanim: string[] = [];
  if (!(await c.query(`SELECT 1 FROM sema_gocu WHERE dosya = 'f5a_periyodik_pasif'`)).rowCount) {
    periyodikTanim = await (await import('../src/toplanti.js')).periyodikPasiflestir(c);
    await c.query(`INSERT INTO sema_gocu (dosya) VALUES ('f5a_periyodik_pasif')`);
  }
  const periyodikKart = await kapat(await sec(`SELECT k.kimlik FROM is_karti k JOIN periyodik_is p ON p.kimlik::text = k.nesne_kimligi WHERE k.tur IN ('Periyodik İş', 'Periyodik Gözden Geçirme') AND k.${ACIK} AND NOT p.aktif AND p.pasif_gerekcesi LIKE 'F5a-B10%'`),
    'F5a-B10 (CEO 27.12.2026): program izleyebildiği veya somut işi olmayan periyodik tanım pasifleşti');
  return { ilerlemeOzeti, listeDisi, anaVeriEtkisi, zamanlanmisIs, sistemBulgusu, sigortaPerformans, icIlerleme, teslimGecikti, uygunsuzlukSureAsimi, eksikBilgi, acilAcilis, yenidenDegerlendirme, portalHesabi, periyodikKart, periyodikTanim };
}

/**
 * F6-K2 (CEO 28.12.2026, RK2-A deseni): keşif paketli dosyada ek bulgu iletisinin (BLD-04) Teknik Uzmana açtığı "Ek Teknik Raporu 1 iş günü içinde hazırlamak" ve
 * Muhasebe ve Finans Uzmanına açtığı "Ek Fiyat Teklifini hazırlamak" doğan görevleri artık açılmaz (ihbar.ts PAKETLI_ATLANAN); bekleyenler silinmeden "Yerine Geçti" ile
 * kapanır. Paketsiz eski dosyanın görevine dokunulmaz. Tekrar çalıştırılınca 0 sayar.
 */
export async function f6kKartlariniEsitle(c: pg.PoolClient): Promise<number> {
  const { kartlariKapat } = await import('../src/is_motoru.js'); const { izYaz } = await import('../src/denetim.js'); const { paketliAkis } = await import('../src/teklif_kesif.js');
  let n = 0;
  for (const r of (await c.query(`SELECT kimlik, nesne_kimligi FROM is_karti WHERE tur = 'Doğan Görev' AND kaynak_kod = 'BLD-04' AND durum IN ('Bekliyor', 'İade Edildi') AND nesne_turu = 'Dosya' AND (ozet LIKE 'Ek Teknik Raporu%' OR ozet LIKE 'Ek Fiyat Teklifini%')`)).rows) {
    if (!(await paketliAkis(c, r.nesne_kimligi))) continue;
    if (!(await kartlariKapat(c, { kimlik: r.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti'))) continue;
    await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: r.kimlik, yeni: { tur: 'Doğan Görev', kaynak: 'BLD-04', nesne: r.nesne_kimligi, durum: 'Yerine Geçti' }, gerekce: 'F6-K2 (CEO 28.12.2026): keşif paketli dosyada Ek Teknik Rapor ve Ek Fiyat Teklifi firmanın ek keşif paketiyle kendiliğinden oluşur; elle ek rapor ve ek teklif görevi açılmaz', sonuc: 'Başarılı', kanal: 'Sistem' }); n++;
  }
  return n;
}

/**
 * K4-K2 (CEO 28.12.2026): başlangıç toplantısı (TPL-07) yalnız gerekli olması durumunda yapılır; program onu görev, kart veya hatırlatma olarak istemez.
 * Toplantıyı isteyen bekleyen kartlar (başlığında veya özetinde başlangıç toplantısı geçen görev ve işlem kartları) silinmeden "Yerine Geçti" ile kapanır.
 * Yapılmış toplantının kararından doğan Toplantı Kararı ve Toplantı Vekili kartlarına dokunulmaz. Tekrar çalıştırılınca 0 sayar.
 */
export async function k4k2KartlariniEsitle(c: pg.PoolClient): Promise<number> {
  const { kartlariKapat } = await import('../src/is_motoru.js'); const { izYaz } = await import('../src/denetim.js');
  let n = 0;
  for (const r of (await c.query(`SELECT kimlik, tur, nesne_kimligi FROM is_karti WHERE durum IN ('Bekliyor', 'İade Edildi') AND kategori IN ('gorev', 'islem')
      AND tur NOT IN ('Toplantı Kararı', 'Toplantı Vekili') AND (baslik ILIKE '%aşlangıç toplantı%' OR ozet ILIKE '%aşlangıç toplantı%' OR baslik LIKE '%TPL-07%' OR ozet LIKE '%TPL-07%')`)).rows) {
    if (!(await kartlariKapat(c, { kimlik: r.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti'))) continue;
    await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: r.kimlik, yeni: { tur: r.tur, nesne: r.nesne_kimligi, durum: 'Yerine Geçti' }, gerekce: 'K4-K2 (CEO 28.12.2026): başlangıç toplantısı yalnız gerekli olması durumunda yapılır; program toplantıyı görev olarak istemez', sonuc: 'Başarılı', kanal: 'Sistem' }); n++;
  }
  return n;
}

/** Deneme hesabının rol etiketi: etkin hesapta etkin rolü (asıl/olağan önce; askıdaki asıl rol de sayılır), kapalı veya rolsüz hesapta "Kapalı Hesap". */
const ETIKET_SQL = `SELECT lower(h.e_posta) e, h.kullanici_grubu, h.ad_soyad, CASE WHEN h.hesap_durumu = 'Aktif' THEN (SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref
    WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu IN ('Aktif', 'Askıda') AND r.rol_durumu = 'Aktif' AND (a.atama_durumu = 'Aktif' OR a.atama_turu IN ('Olağan', 'Asıl'))
    ORDER BY (a.atama_durumu = 'Aktif') DESC, (a.atama_turu IN ('Asıl', 'Olağan')) DESC, (a.atama_turu = 'Asıl') DESC, r.rol_adi LIMIT 1) END rol
  FROM kullanici_hesabi h WHERE h.e_posta LIKE '%@deneme.yatonet.local' AND h.e_posta NOT LIKE 'rol-%'`;

/**
 * R01 (CEO 19.12.2026): deneme hesaplarının etiketleri rol adlarıyla eşitlenir. LGM iç hesabının adı "Deneme <rol>" olur (hızlı giriş düğmesi bu adı gösterir);
 * deneme_hesaplari.txt dosyasındaki "rol<TAB>e-posta<TAB>parola" satırlarının rol sütunu güncel rol adıyla yazılır, diğer satırlar ve biçim korunur.
 */
export async function denemeEtiketleri(c: pg.Client, dosya: string | null) {
  const l = (await c.query(ETIKET_SQL)).rows as { e: string; kullanici_grubu: string; ad_soyad: string; rol: string | null }[];
  let ad = 0;
  for (const x of l) if (x.kullanici_grubu === 'LGM İç Rolü' && x.rol && x.ad_soyad.startsWith('Deneme ') && x.ad_soyad !== `Deneme ${x.rol}`) {
    await c.query(`UPDATE kullanici_hesabi SET ad_soyad = $2 WHERE lower(e_posta) = $1`, [x.e, `Deneme ${x.rol}`]); ad++;
  }
  let satir = 0;
  if (dosya && existsSync(dosya)) {
    const etiket = new Map(l.map((x) => [x.e, x.rol ?? 'Kapalı Hesap']));
    const eski = readFileSync(dosya, 'utf8');
    const yeni = eski.split('\n').map((s) => {
      const cr = s.endsWith('\r') ? '\r' : ''; const p = (cr ? s.slice(0, -1) : s).split('\t');
      const et = p.length === 3 ? etiket.get(p[1]!.trim().toLowerCase()) : undefined;
      if (!et || et === p[0]) return s;
      satir++; return [et, p[1], p[2]].join('\t') + cr;
    }).join('\n');
    if (yeni !== eski) writeFileSync(dosya, yeni, 'utf8');
  }
  if (ad || satir) console.log(`deneme etiketleri: ${ad} hesap adı, ${satir} dosya satırı güncellendi`);
}

if (dogrudanCalisiyor(import.meta.url)) {
  const e = ortamOku();
  const ekle = (k: string, v: string) => { if (!e[k]) { appendFileSync(ENV_YOLU, `${k}=${v}\n`, 'ascii'); e[k] = v; } };
  if (!existsSync(ENV_YOLU)) writeFileSync(ENV_YOLU, '');
  ekle('YATONET_DB_PAROLA', randomBytes(24).toString('base64url'));
  ekle('YATONET_SIFRELEME_ANAHTARI', randomBytes(32).toString('hex'));
  ekle('YATONET_ORTAM', 'gelistirme');
  const egitim = process.argv.includes('--egitim');
  // Hedef veritabanı ortamdan (YATONET_VT) okunabilir; yoksa varsayılan yatonet360 (eğitimde yatonet360_egitim). Ad yalnız küçük harf, rakam ve alt çizgi olabilir.
  const vt = egitim ? 'yatonet360_egitim' : (process.env.YATONET_VT || e.YATONET_VT || 'yatonet360');
  if (!/^[a-z0-9_]+$/.test(vt)) throw new Error(`Geçersiz veritabanı adı: ${vt}`);
  console.log(`Kurulum hedefi: ${vt}`); // YG-1398, V-1109: eğitim veritabanı (yatonet360_egitim) aynı göçlerle, ayrı deneme hesaplarıyla kurulur
  const ortam = egitim ? 'egitim' : e.YATONET_ORTAM; const deneme = ortam !== 'uretim'; // YG-1118: üretimde deneme hesabı kurulmaz
  const c = await kurVeritabani(vt, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: deneme, dagitim: { ortam, anahtar: e.YATONET_SIFRELEME_ANAHTARI!, bilet: e.YATONET_DEGISIKLIK_BILETI } });
  const dosya = join(KOK, '.araclar', egitim ? 'deneme_hesaplari_egitim.txt' : 'deneme_hesaplari.txt');
  if (deneme) await denemeHesaplari(c, dosya);
  await ikizPlanUyumu(vt, e.POSTGRES_SUPER_PAROLA!); // İKZ-2 uyumu (R01): bir kez
  await kesifPlanEsitle(vt, e.POSTGRES_SUPER_PAROLA!); // KSF-2: her kurulumda
  if (deneme) {
    // RL-1, R01: önizleme hesapları kurulmuşsa rol başına bir hesaba eşitlenir; deneme etiketleri güncel rol adlarıyla yazılır.
    if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE e_posta LIKE 'rol-%@deneme.yatonet.local' LIMIT 1`)).rowCount) {
      const s = await onizlemeHesaplari(c); if (s) console.log(`önizleme hesapları: ${s.rol} rol, ${s.yeni} yeni, ${s.duzeltilen} düzeltilen, ${s.kapatilan} kapatılan`);
    }
    await denemeEtiketleri(c, dosya);
  }
  await c.end();
}
