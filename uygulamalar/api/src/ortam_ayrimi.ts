import { createHash } from 'node:crypto';

/**
 * YG-1118: geliştirme, test, eğitim/demo, ön üretim ve üretim ortamları veri, kimlik, anahtar, bağlantı ve dağıtım yetkisi bakımından kodla ayrılır.
 * Veri ve bağlantı: her veritabanı kurulduğu ortamla etiketlenir (ortam_etiketi); uygulama başka ortamın veritabanına bağlanırsa açılmaz.
 * Anahtar: şifreleme anahtarının özeti etikete yazılır; farklı anahtarla açılış reddedilir (anahtar ortamlar arasında taşınamaz).
 * Kimlik: üretimde deneme hesabı kurulmaz; deneme hesabı bulunan veritabanında üretim uygulaması açılmaz.
 * Dağıtım yetkisi: üretim veritabanına ilk kurulumdan sonraki göçler yalnız Onaylandı durumundaki değişiklik biletiyle uygulanır ve dağıtım kaydına yazılır.
 * Test ve eğitim ortamına gerçek veri yalnız maskelenmiş alt ortam kopyasıyla gelir (sureklilik_ortam.ts).
 */
export const ORTAMLAR = ['gelistirme', 'test', 'egitim', 'onuretim', 'uretim'] as const;
export type Ortam = (typeof ORTAMLAR)[number];
export const anahtarOzeti = (anahtar: string) => createHash('sha256').update(`yatonet-ortam:${anahtar}`).digest('hex').slice(0, 32);
const DENEME = `SELECT 1 FROM kullanici_hesabi WHERE kullanici_adi LIKE '%@deneme.yatonet.local' LIMIT 1`;
type Sorgu = { query: (s: string, p?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function ortamGecerli(o: string | undefined): Ortam {
  if (!ORTAMLAR.includes(o as Ortam)) throw new Error(`YATONET_ORTAM geçersiz: ${o ?? '(boş)'}; ${ORTAMLAR.join(', ')} değerlerinden biri olmalıdır.`);
  return o as Ortam;
}

/** Uygulama açılışında çağrılır; uyumsuzlukta hata fırlatır. Etiketi olmayan eski geliştirme veritabanı uyarıyla açılır, üretimde etiket zorunludur. */
export async function ortamDenetle(db: Sorgu, ortam: string | undefined, anahtar: string): Promise<'Etiketli' | 'Etiketsiz'> {
  const o = ortamGecerli(ortam);
  const e = (await db.query(`SELECT ortam, anahtar_ozeti FROM ortam_etiketi`)).rows[0] as { ortam: string; anahtar_ozeti: string } | undefined;
  if (!e) { if (o === 'uretim') throw new Error('Üretim veritabanında ortam etiketi yok; kurulum üretim ortamı değeriyle çalıştırılmalıdır.'); return 'Etiketsiz'; }
  if (e.ortam !== o) throw new Error(`Bu veritabanı ${e.ortam} ortamına aittir; ${o} ortamındaki uygulama bağlanamaz.`);
  if (e.anahtar_ozeti !== anahtarOzeti(anahtar)) throw new Error('Şifreleme anahtarı bu veritabanının anahtarı değildir; ortamlar arasında anahtar taşınamaz.');
  if (o === 'uretim' && (await db.query(DENEME)).rowCount) throw new Error('Üretim veritabanında deneme hesabı bulunamaz.');
  return 'Etiketli';
}

/** Kurulum: göçlerden önce yetki ve etiket denetimi. Dönen değer, göçlerden sonra dagitimKaydet'e verilir. */
export async function dagitimOnKontrol(c: Sorgu, g: { ortam: string | undefined; anahtar: string; bilet?: string; bekleyenGoc: number; denemeHesap: boolean }): Promise<{ ortam: Ortam; bilet: string | null; ilk: boolean }> {
  const o = ortamGecerli(g.ortam);
  if (o === 'uretim' && g.denemeHesap) throw new Error('Üretimde deneme hesabı kurulamaz.');
  const tablo = (await c.query(`SELECT to_regclass('ortam_etiketi') IS NOT NULL v`)).rows[0].v as boolean;
  const e = tablo ? ((await c.query(`SELECT ortam, anahtar_ozeti FROM ortam_etiketi`)).rows[0] as { ortam: string; anahtar_ozeti: string } | undefined) : undefined;
  if (e && e.ortam !== o) throw new Error(`Bu veritabanı ${e.ortam} ortamına aittir; ${o} kurulumu uygulanamaz.`);
  if (e && e.anahtar_ozeti !== anahtarOzeti(g.anahtar)) throw new Error('Şifreleme anahtarı bu veritabanının anahtarı değildir.');
  let bilet: string | null = null;
  if (o === 'uretim' && e && g.bekleyenGoc > 0) {
    const b = g.bilet && /^[0-9a-f-]{36}$/i.test(g.bilet) ? (await c.query(`SELECT kimlik, durum FROM degisiklik_bileti WHERE kimlik = $1`, [g.bilet])).rows[0] : undefined;
    if (!b || b.durum !== 'Onaylandı') throw new Error('Üretime göç yalnız Onaylandı durumundaki değişiklik biletiyle uygulanır (YATONET_DEGISIKLIK_BILETI).');
    bilet = b.kimlik as string;
  }
  return { ortam: o, bilet, ilk: !e };
}

export async function dagitimKaydet(c: Sorgu, k: { ortam: Ortam; bilet: string | null; ilk: boolean }, anahtar: string, gocSayisi: number): Promise<void> {
  if (k.ilk) await c.query(`INSERT INTO ortam_etiketi (ortam, anahtar_ozeti) VALUES ($1,$2) ON CONFLICT (tek) DO NOTHING`, [k.ortam, anahtarOzeti(anahtar)]);
  if (gocSayisi > 0 || k.ilk) await c.query(`INSERT INTO dagitim_kaydi (ortam, bilet_ref, goc_sayisi) VALUES ($1,$2,$3)`, [k.ortam, k.bilet, gocSayisi]);
}

/** Açılışta veritabanı henüz hazır değilse (açılıyor, bağlantı reddi) 5 dakikaya kadar bekler (DNT-14: düzgün kapanmamış veritabanının kurtarması 3 dakikayı aşabilir); ortam uyumsuzluğu gibi gerçek hatalar beklemeden fırlatılır. */
export async function veritabaniHazirBekle<T>(f: () => Promise<T>, sure = 300_000): Promise<T> {
  const son = Date.now() + sure;
  for (;;) {
    try { return await f(); } catch (h) {
      const k = (h as { code?: string }).code;
      if (!['57P03', 'ECONNREFUSED', 'ECONNRESET', '08006', '08001'].includes(k ?? '') || Date.now() > son) throw h;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}
