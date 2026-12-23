import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { yerKoordinati } from './ana_konum.js';
import { sayiGirdi } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
/**
 * SYH-1A (CEO 15.12.2026): seyahat ve özel araçta km ve güzergâh kendi sunucumuzdaki açık kaynak rota hizmetiyle (OpenStreetMap Türkiye yol ağı,
 * OSRM uyumlu uç nokta: ROTA_ADRESI) hesaplanır; adresler dış servise gitmez. Köprü, tünel ve otoyol geçiş ücreti İdari İşlerin girdiği tarifeden,
 * güzergâhın geçiş noktasına (otoyolda giriş ve çıkışa) 300 metreden yakın geçmesiyle bulunur. Hizmet tanımlı değilse km elle girilir.
 */
export const GECIS_YAKINLIK_KM = 0.3;
const rotaAdresi = () => (process.env.ROTA_ADRESI ?? ortamOku().ROTA_ADRESI ?? '').replace(/\/+$/, '');
const R = 6371;
const km = (a: [number, number], b: [number, number]) => { const r = Math.PI / 180; const dE = (b[1] - a[1]) * r, dB = (b[0] - a[0]) * r; const h = Math.sin(dE / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dB / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
/** Güzergâhta noktaya en yakın köşenin sırası (yakınlık sınırı içinde değilse -1); güzergâh [boylam, enlem] dizisidir. */
export function yakinSira(rota: [number, number][], enlem: number, boylam: number): number {
  let en = -1, d = GECIS_YAKINLIK_KM; for (let i = 0; i < rota.length; i++) { const x = km(rota[i]!, [boylam, enlem]); if (x <= d) { d = x; en = i; } } return en;
}
type Gecis = { ad: string; tur: string; ucret_tl: string; giris_enlem: string; giris_boylam: string; cikis_enlem: string | null; cikis_boylam: string | null; yururluk: string };
/** Güzergâhın geçtiği köprü, tünel ve otoyol kesimleri; aynı adın en yeni yürürlükteki tarifesi kullanılır. */
export async function gecisleriBul(db: Db, rota: [number, number][]): Promise<{ ad: string; tur: string; ucretTl: number }[]> {
  const l = (await db.query(`SELECT DISTINCT ON (ad) ad, tur, ucret_tl, giris_enlem, giris_boylam, cikis_enlem, cikis_boylam, yururluk FROM gecis_ucreti WHERE aktif AND yururluk <= (now() AT TIME ZONE 'Europe/Istanbul')::date ORDER BY ad, yururluk DESC`)).rows as Gecis[];
  return l.filter((g) => { const a = yakinSira(rota, Number(g.giris_enlem), Number(g.giris_boylam)); if (a < 0) return false; if (g.tur !== 'Otoyol Kesimi') return true; const c = yakinSira(rota, Number(g.cikis_enlem), Number(g.cikis_boylam)); return c >= 0 && c !== a; })
    .map((g) => ({ ad: g.ad, tur: g.tur, ucretTl: Number(g.ucret_tl) }));
}

export type RotaSonuc = { hizmet: boolean; km?: number; sureDk?: number; gecisler?: { ad: string; tur: string; ucretTl: number }[]; gecisTl?: number; hata?: string };
/** Rota hesabı (uç ve kayıt aynı hesabı kullanır). Yer listeden seçilmemişse null; hizmet yoksa veya ulaşılamazsa hizmet: false. */
export async function rotaHesapla(db: Db, adlar: string[]): Promise<RotaSonuc | null> {
  const n = adlar.map(yerKoordinati); if (adlar.length < 2 || n.some((x) => !x)) return null;
  const adres = rotaAdresi(); if (!adres) return { hizmet: false };
  try {
    const r = await fetch(`${adres}/route/v1/driving/${n.map((x) => `${x!.boylam},${x!.enlem}`).join(';')}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(8000) });
    const j = (await r.json()) as { code?: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
    const rt = j.routes?.[0]; if (!r.ok || j.code !== 'Ok' || !rt) return { hizmet: false, hata: 'Rota bulunamadı; km elle girilir.' };
    const gecisler = await gecisleriBul(db, rt.geometry.coordinates);
    return { hizmet: true, km: Math.round(rt.distance / 100) / 10, sureDk: Math.round(rt.duration / 60), gecisler, gecisTl: Math.round(gecisler.reduce((t, x) => t + x.ucretTl, 0) * 100) / 100 };
  } catch { return { hizmet: false, hata: 'Rota hizmetine ulaşılamadı; km elle girilir.' }; }
}
/** DNT-104: kayıtta km ve geçiş ücreti tarayıcıdan gelen değerle değil sunucudaki rota hesabıyla yazılır; hizmet yoksa km elle, geçiş ücreti boş. */
export async function rotaKaydi(db: Db, adlar: string[], elleKm: unknown): Promise<{ km: number | null; gecisTl: number | null }> {
  const r = await rotaHesapla(db, adlar.map((x) => x.trim()).filter(Boolean));
  if (r?.hizmet) return { km: r.km ?? null, gecisTl: r.gecisTl ?? 0 };
  return { km: sayiGirdi(elleKm) && Number(elleKm) > 0 ? Number(elleKm) : null, gecisTl: null };
}
const gunGecerli = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`)) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;

export function rotaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const tarifeYetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('İdari İşler Uzmanı') LIMIT 1`, [k])).rowCount);

  // Rota: seçilen yerler sırayla (çıkış, ara duraklar, varış); hizmet tanımlı değilse km elle girilir.
  s.post('/rota/hesapla', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const g = (i.body ?? {}) as { noktalar?: unknown };
    const ad = Array.isArray(g.noktalar) ? g.noktalar.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
    if (ad.length < 2 || ad.length > 10) return y.code(400).send({ hata: 'Çıkış ve varış yerini seçiniz.' });
    const eksik = ad.filter((x) => !yerKoordinati(x));
    if (eksik.length) return y.code(400).send({ hata: `Yer listeden seçilmelidir: ${eksik.join(', ')}` });
    return rotaHesapla(b.db, ad);
  });

  s.get('/gecis-ucretleri', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    return { duzenler: await tarifeYetkili(i.oturum!.kullanici), hizmet: Boolean(rotaAdresi()), tarife: (await b.db.query(`SELECT kimlik, ad, tur, giris_yeri, cikis_yeri, ucret_tl, yururluk::text, tarife_kaynagi, aktif FROM gecis_ucreti ORDER BY aktif DESC, ad, yururluk DESC`)).rows };
  });
  s.post('/gecis-ucreti', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await tarifeYetkili(o.kullanici))) return yok(y);
    const g = (i.body ?? {}) as { ad?: string; tur?: string; girisYeri?: string; cikisYeri?: string; ucretTl?: number; yururluk?: string; kaynak?: string };
    if (!g.ad?.trim() || !['Köprü', 'Tünel', 'Otoyol Kesimi'].includes(g.tur ?? '') || !g.girisYeri?.trim() || !(sayiGirdi(g.ucretTl) && Number(g.ucretTl) >= 0) || !gunGecerli(g.yururluk) || !g.kaynak?.trim()) return y.code(400).send({ hata: 'Ad, tür, geçiş noktası, ücret, yürürlük tarihi ve tarife kaynağı zorunludur.' });
    const gr = yerKoordinati(g.girisYeri); const ck = g.cikisYeri?.trim() ? yerKoordinati(g.cikisYeri) : null;
    if (!gr || (g.tur === 'Otoyol Kesimi' && !ck)) return y.code(400).send({ hata: g.tur === 'Otoyol Kesimi' ? 'Otoyol kesiminde giriş ve çıkış noktasını listeden seçiniz.' : 'Geçiş noktasını listeden seçiniz.' });
    const r = (await b.db.query(`INSERT INTO gecis_ucreti (ad, tur, giris_yeri, giris_enlem, giris_boylam, cikis_yeri, cikis_enlem, cikis_boylam, ucret_tl, yururluk, tarife_kaynagi, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING kimlik`,
      [g.ad.trim(), g.tur, g.girisYeri.trim(), gr.enlem, gr.boylam, ck ? g.cikisYeri!.trim() : null, ck?.enlem ?? null, ck?.boylam ?? null, Number(g.ucretTl), g.yururluk, g.kaynak.trim(), o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Geçiş Ücreti Tarifesi', nesneTuru: 'Geçiş Ücreti', nesneKimligi: r.kimlik, yeni: { ad: g.ad.trim(), ucret: Number(g.ucretTl), yururluk: g.yururluk }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.post('/gecis-ucreti/:id/kaldir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await tarifeYetkili(o.kullanici)) || !/^[0-9a-f-]{36}$/.test(id)) return yok(y);
    const r = await b.db.query(`UPDATE gecis_ucreti SET aktif = false, guncelleyen_ref = $2 WHERE kimlik = $1 AND aktif`, [id, o.kullanici]);
    if (!r.rowCount) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Geçiş Ücreti Kaldırıldı', nesneTuru: 'Geçiş Ücreti', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
