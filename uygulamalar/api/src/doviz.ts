import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { istanbulBugun } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
export const PARA_BIRIMLERI = ['EUR', 'USD', 'GBP'] as const;

/** YG-1356, YG-825, YG-955: verilen tarihte veya öncesindeki son TCMB döviz satış kuru (1 birim = x TL); kayıt yoksa null. */
export async function kurGetir(db: Db, pb: string, tarih: string | Date = new Date()): Promise<{ kur: number; tarih: string; kaynak: string } | null> {
  if (pb === 'TRY' || pb === 'TL') return { kur: 1, tarih: typeof tarih === 'string' ? tarih.slice(0, 10) : istanbulBugun(tarih), kaynak: 'Sabit' };
  const r = (await db.query(`SELECT satis::float kur, to_char(tarih, 'YYYY-MM-DD') tarih, kaynak FROM doviz_kuru WHERE para_birimi = $1 AND tarih <= $2::date ORDER BY tarih DESC LIMIT 1`, [pb, typeof tarih === 'string' ? tarih : istanbulBugun(tarih)])).rows[0];
  return r ? { kur: Number(r.kur), tarih: r.tarih, kaynak: r.kaynak } : null;
}

/** YG-825: tutarı verilen tarihteki TCMB satış kurlarıyla (TL üzerinden çapraz) EUR'ya çevirir; kur yoksa null (tutar uydurulmaz). */
export async function eurCevir(db: Db, tutar: number, pb: string, tarih: string | Date = new Date()): Promise<number | null> {
  if (pb === 'EUR') return tutar;
  const k = await kurGetir(db, pb, tarih); const e = await kurGetir(db, 'EUR', tarih);
  if (!k || !e) return null;
  return Math.round((tutar * k.kur / e.kur) * 100) / 100;
}

/** YG-875, YG-1325: fatura kuru, fatura tarihinden önceki iş gününün (en çok 7 gün geriye) EUR satış kurudur; kayıt varsa sistemce
 *  kopyalanır ve farklı değer kabul edilmez. Kayıt yoksa (yayın kesintisi) girilen kur ve tarih 'Elle' kaynağıyla kabul edilir. */
export async function faturaKuru(db: Db, faturaTarihi: string, girilen?: { kur?: number | null; tarih?: string | null }): Promise<{ kur: number; tarih: string; kaynak: 'TCMB' | 'Elle' } | { hata: string }> {
  const on = new Date(`${faturaTarihi}T12:00:00Z`); on.setUTCDate(on.getUTCDate() - 1); const onGun = on.toISOString().slice(0, 10);
  const k = await kurGetir(db, 'EUR', onGun);
  if (k && +new Date(`${k.tarih}T12:00:00Z`) >= +on - 7 * 86_400_000) {
    if (girilen?.kur !== undefined && girilen?.kur !== null && Math.abs(Number(girilen.kur) - k.kur) > 0.00005) return { hata: `Kur sistemce alınır: ${k.tarih.split('-').reverse().join('.')} tarihli satış kuru ${String(k.kur).replace('.', ',')}; elle değiştirilemez.` };
    return { kur: k.kur, tarih: k.tarih, kaynak: k.kaynak === 'TCMB' ? 'TCMB' : 'Elle' };
  }
  if (!(Number(girilen?.kur) > 0) || !girilen?.tarih) return { hata: 'TCMB kuru bulunamadı; kur ve kur tarihini elle giriniz.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(girilen.tarih)) return { hata: 'Kur tarihini takvimden seçiniz.' };
  if (girilen.tarih >= faturaTarihi) return { hata: 'Kur tarihi, fatura tarihinden önceki bir gün olmalıdır.' };
  // T3-201: elle girilen kur, kur tarihine en yakın (30 gün içindeki) TCMB yayınıyla karşılaştırılır; parametredeki yüzdeden (varsayılan %5) fazla fark kabul edilmez.
  const yakin = (await db.query(`SELECT satis::float8 kur, to_char(tarih, 'YYYY-MM-DD') tarih FROM doviz_kuru WHERE para_birimi = 'EUR' AND kaynak = 'TCMB' AND tarih BETWEEN $1::date - 30 AND $1::date + 30 ORDER BY abs(tarih - $1::date), tarih DESC LIMIT 1`, [girilen.tarih])).rows[0] as { kur: number; tarih: string } | undefined;
  if (yakin) {
    const bant = Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'elle_kur_sapma_yuzde'`)).rows[0]?.deger ?? 5);
    const sapma = (Math.abs(Number(girilen.kur) - yakin.kur) / yakin.kur) * 100;
    if (sapma > bant) return { hata: `Elle girilen kur (${String(Number(girilen.kur)).replace('.', ',')}), ${yakin.tarih.split('-').reverse().join('.')} tarihli TCMB satış kurundan (${String(yakin.kur).replace('.', ',')}) %${sapma.toFixed(1).replace('.', ',')} farklıdır; en çok %${String(bant).replace('.', ',')} fark kabul edilir. Kuru kontrol ediniz.` };
  }
  return { kur: Number(girilen.kur), tarih: girilen.tarih, kaynak: 'Elle' };
}

/** TCMB günlük kur yayınını (today.xml) okur; yayın yoksa veya erişilemezse sessizce geçer, Muhasebe elle girer. */
export function tcmbAyristir(xml: string): { tarih: string; kurlar: { pb: string; alis: number | null; satis: number }[] } | null {
  const t = /Tarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(xml); if (!t) return null;
  const kurlar: { pb: string; alis: number | null; satis: number }[] = [];
  for (const pb of PARA_BIRIMLERI) {
    const blok = new RegExp(`<Currency[^>]*Kod="${pb}"[\\s\\S]*?</Currency>`).exec(xml)?.[0]; if (!blok) continue;
    const s = Number(/<ForexSelling>([\d.]+)<\/ForexSelling>/.exec(blok)?.[1]); const a = Number(/<ForexBuying>([\d.]+)<\/ForexBuying>/.exec(blok)?.[1]);
    if (s > 0) kurlar.push({ pb, alis: a > 0 ? a : null, satis: s });
  }
  return kurlar.length ? { tarih: `${t[3]}-${t[2]}-${t[1]}`, kurlar } : null;
}

export async function tcmbKurIsle(db: Pool, getir: () => Promise<string> = async () => (await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', { signal: AbortSignal.timeout(15_000) })).text()): Promise<number> {
  let x: ReturnType<typeof tcmbAyristir>;
  try { x = tcmbAyristir(await getir()); } catch { return 0; }
  if (!x) return 0;
  let n = 0;
  for (const k of x.kurlar) n += (await db.query(`INSERT INTO doviz_kuru (tarih, para_birimi, alis, satis, kaynak) VALUES ($1,$2,$3,$4,'TCMB') ON CONFLICT (tarih, para_birimi) DO NOTHING`, [x.tarih, k.pb, k.alis, k.satis])).rowCount ?? 0;
  return n;
}

/**
 * YG-1324: piyasa bilgi kuru ayrı servisten (PIYASA_KUR_ADRESI, isteğe bağlı PIYASA_KUR_ANAHTARI Authorization başlığı) alınır.
 * PIYASA_KUR_ALANLARI yanıttaki TL karşılığı alanlarını noktalı yolla verir (varsayılan "EUR=EUR;USD=USD;GBP=GBP"). Yalnız bilgi amaçlıdır; 30 günden eski kayıt silinir.
 */
export function yolDegeri(v: unknown, yol: string): number | null {
  const x = yol.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), v);
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : typeof x === 'number' ? x : NaN; return Number.isFinite(n) && n > 0 ? n : null;
}
export async function piyasaKurIsle(db: Pool, e: Record<string, string | undefined>, getir: (adres: string, s: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }> = fetch as never): Promise<number> {
  if (!e.PIYASA_KUR_ADRESI) return 0;
  let v: unknown;
  try { const r = await getir(e.PIYASA_KUR_ADRESI, { headers: e.PIYASA_KUR_ANAHTARI ? { authorization: e.PIYASA_KUR_ANAHTARI } : {}, signal: AbortSignal.timeout(15_000) }); if (!r.ok) return 0; v = await r.json(); } catch { return 0; }
  const alanlar = Object.fromEntries((e.PIYASA_KUR_ALANLARI || 'EUR=EUR;USD=USD;GBP=GBP').split(';').map((x) => x.split('=').map((y) => y.trim()) as [string, string]));
  const kaynak = new URL(e.PIYASA_KUR_ADRESI).host; let n = 0;
  for (const pb of PARA_BIRIMLERI) { const k = alanlar[pb] ? yolDegeri(v, alanlar[pb]) : null; if (k) n += (await db.query(`INSERT INTO piyasa_kuru (para_birimi, kur, kaynak) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [pb, k, kaynak])).rowCount ?? 0; }
  await db.query(`DELETE FROM piyasa_kuru WHERE zaman < now() - interval '30 days'`);
  return n;
}

export function dovizYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  // YG-1356: ana sayfa kur şeridi (bilgi amaçlı); son yayın tarihi ile.
  s.get('/doviz-kurlari', oturumlu, async () => {
    const l = [];
    // CEO 11.12.2026: kurun programa kaydedildiği zaman da döner (ekranda gün adı ve saatle gösterilir).
    for (const pb of PARA_BIRIMLERI) { const k = await kurGetir(b.db, pb); if (k) l.push({ pb, ...k, zaman: (await b.db.query(`SELECT zaman FROM doviz_kuru WHERE para_birimi = $1 AND tarih = $2::date`, [pb, k.tarih])).rows[0]?.zaman ?? null }); }
    return l;
  });
  // EKSD-10 (CEO 22.12.2026): hakediş formunda fatura tarihine göre sistemin TCMB satış kuru salt okunur gösterilir.
  s.get('/doviz-kuru/fatura', oturumlu, async (i, y) => {
    const t = String((i.query as { tarih?: string }).tarih ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return y.code(400).send({ hata: 'Fatura tarihini seçiniz.' });
    const k = await faturaKuru(b.db, t);
    return 'hata' in k ? { kur: null, tarih: null } : { kur: k.kur, tarih: k.tarih };
  });
  // YG-1324: piyasa bilgi kuru (son değer); hesaplarda kullanılmaz.
  s.get('/piyasa-kurlari', oturumlu, async () => (await b.db.query(`SELECT DISTINCT ON (para_birimi) para_birimi pb, kur::float kur, zaman, kaynak FROM piyasa_kuru ORDER BY para_birimi, zaman DESC`)).rows);
  // TCMB yayınına erişilemediğinde Muhasebe ve Finans rolü günün satış kurunu elle girer; TCMB kaydı varsa değiştirilemez.
  s.post('/doviz-kuru', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tarih?: string; pb?: string; satis?: number };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi LIKE 'Muhasebe ve Finans%'`, [o.kullanici])).rowCount) return y.code(403).send({ hata: 'Kuru Muhasebe ve Finans rolü girer.' });
    if (!g.tarih || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih) || !PARA_BIRIMLERI.includes(g.pb as never) || !(Number(g.satis) > 0)) return y.code(400).send({ hata: 'Tarih, para birimi ve satış kuru zorunludur.' });
    const r = await b.db.query(`INSERT INTO doviz_kuru (tarih, para_birimi, satis, kaynak, giren_ref) VALUES ($1,$2,$3,'Elle',$4) ON CONFLICT (tarih, para_birimi) DO UPDATE SET satis = EXCLUDED.satis, giren_ref = EXCLUDED.giren_ref, zaman = now() WHERE doviz_kuru.kaynak = 'Elle'`, [g.tarih, g.pb, Number(g.satis), o.kullanici]);
    return r.rowCount ? { tamam: true } : y.code(409).send({ hata: 'Bu tarih için TCMB kuru kayıtlıdır.' });
  });
}
