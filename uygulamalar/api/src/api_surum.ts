import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1301, YG-1302: tek API sürümlüdür. /api/v1/... yolu /api/... ile aynı (güncel) sürüme yönlenir; her yanıt X-API-Surum başlığını taşır.
 * Geriye uyumsuz değişiklik yeni sürüm numarasıyla yayımlanır; eski sürümün kapanış tarihi ve kullanan sistemin hazırlık süresi api_surumu kaydındadır.
 * Liste uç noktalarında sayfalama standardı ?sayfa=1&adet=50 (en çok 200); hata biçimi { hata, iliski }.
 */
export const GUNCEL_SURUM = 1;
export const surumYolu = (url: string) => (/^\/api\/v\d+(\/|$)/.test(url) ? url.replace(/^\/api\/v\d+/, '/api') : url);
/** Sayfalama standardı. */
export function sayfala(q: { sayfa?: string; adet?: string } | undefined): { limit: number; offset: number; sayfa: number } {
  const adet = Math.min(200, Math.max(1, Number(q?.adet) || 50)); const sayfa = Math.max(1, Number(q?.sayfa) || 1);
  return { limit: adet, offset: (sayfa - 1) * adet, sayfa };
}

const BT = ['Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü'];
const ORAN_DK = 120; // YG-1301: anahtar başına dakikada en çok istek
const sayac = new Map<string, { dk: number; n: number }>();
const ozetle = (a: string) => createHash('sha256').update(a).digest('hex');

/** YG-1303: X-Yatonet-Anahtar başlığıyla hizmet hesabı kimliği; geçersiz, iptal veya süresi dolmuş anahtar kabul edilmez. Oran sınırı aşılırsa 429. */
export async function entegrasyonKimligi(db: Pool, i: FastifyRequest, y: FastifyReply): Promise<{ kimlik: string; ad: string; hizmet_hesabi: string; izinler: string[]; son_gecerlilik: string } | null> {
  const a = String(i.headers['x-yatonet-anahtar'] ?? '');
  if (a.length < 20) return null;
  const r = (await db.query(`UPDATE entegrasyon_anahtari SET son_kullanim = now() WHERE anahtar_ozeti = $1 AND durum = 'Aktif' AND son_gecerlilik >= (now() AT TIME ZONE 'Europe/Istanbul')::date RETURNING kimlik, ad, hizmet_hesabi, izinler, son_gecerlilik::text`, [ozetle(a)])).rows[0];
  if (!r) return null;
  const dk = Math.floor(Date.now() / 60_000); const s = sayac.get(r.kimlik);
  if (s && s.dk === dk && s.n >= ORAN_DK) { y.header('Retry-After', '60'); void y.code(429).send({ hata: 'İstek sınırı aşıldı; bir dakika sonra yeniden deneyiniz.', iliski: i.id }); return null; }
  sayac.set(r.kimlik, s && s.dk === dk ? { dk, n: s.n + 1 } : { dk, n: 1 });
  return r;
}

/** YG-1303: süresi 30 gün içinde dolacak anahtar için Bilgi İşlem Uzmanına yenileme görevi; süresi geçen anahtar kapanır. */
export async function anahtarSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  const bugun = new Date(simdi.getTime() + 3 * 3_600_000).toISOString().slice(0, 10); let n = 0;
  await db.query(`UPDATE entegrasyon_anahtari SET durum = 'Süresi Doldu' WHERE durum = 'Aktif' AND son_gecerlilik < $1::date`, [bugun]);
  for (const a of (await db.query(`SELECT kimlik, ad, hizmet_hesabi, son_gecerlilik::text s FROM entegrasyon_anahtari WHERE durum = 'Aktif' AND son_gecerlilik <= $1::date + 30`, [bugun])).rows) {
    if (!(await birKez(db, 'entegrasyon_anahtari_sure', a.kimlik))) continue;
    await kartAc(db, { tur: 'Entegrasyon Anahtarı Yenileme', kategori: 'gorev', baslik: `${a.ad} · Anahtar Süresi Doluyor`, ozet: `${a.hizmet_hesabi} hizmet hesabının anahtarı ${a.s.split('-').reverse().join('.')} tarihinde sona erer; yeni anahtar üretip kullanan sisteme iletiniz.`, oncelik: 'Yüksek', sahipRol: await rolId(db, BT[0]!), sonZaman: new Date(`${a.s}T09:00:00+03:00`), nesneTuru: 'Entegrasyon Anahtarı', nesneKimligi: a.kimlik }); n++;
  }
  return n;
}

export function apiSurumYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const btMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, BT])).rowCount);

  // Entegrasyon istemcisinin kimlik ve sürüm sorgusu (hizmet hesabı anahtarıyla).
  s.get('/entegrasyon/kimlik', async (i, y) => {
    const a = await entegrasyonKimligi(b.db, i, y); if (y.sent) return y; if (!a) return yok(y);
    const v = (await b.db.query(`SELECT surum, kapanis_tarihi::text FROM api_surumu WHERE surum = $1`, [GUNCEL_SURUM])).rows[0];
    return { hizmetHesabi: a.hizmet_hesabi, ad: a.ad, izinler: a.izinler, sonGecerlilik: a.son_gecerlilik, apiSurum: GUNCEL_SURUM, surumKapanis: v?.kapanis_tarihi ?? null };
  });

  s.get('/entegrasyon-anahtari', oturumlu, async (i, y) => {
    if (!(await btMi(i.oturum!.kullanici))) return yok(y);
    const p = sayfala(i.query as { sayfa?: string; adet?: string });
    return {
      anahtarlar: (await b.db.query(`SELECT a.kimlik, a.ad, a.hizmet_hesabi, a.onek, a.izinler, a.son_gecerlilik::text, a.durum, a.son_kullanim, h.ad_soyad olusturan FROM entegrasyon_anahtari a JOIN kullanici_hesabi h ON h.kimlik = a.olusturan_ref ORDER BY a.zaman DESC LIMIT $1 OFFSET $2`, [p.limit, p.offset])).rows,
      surumler: (await b.db.query(`SELECT surum, yayim_tarihi::text, kapanis_tarihi::text, hazirlik_suresi_gun, aciklama FROM api_surumu ORDER BY surum DESC`)).rows, sayfa: p.sayfa,
    };
  });
  // Anahtar yalnız üretildiği anda bir kez gösterilir; veritabanında özeti tutulur. Süre en çok 365 gündür.
  s.post('/entegrasyon-anahtari', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ad?: string; hizmetHesabi?: string; izinler?: string[]; gun?: number };
    if (!(await btMi(o.kullanici))) return yok(y);
    const gun = Number(g.gun ?? 365);
    if (!g.ad?.trim() || !g.hizmetHesabi?.trim() || !Number.isInteger(gun) || gun < 1 || gun > 365) return y.code(400).send({ hata: 'Ad, hizmet hesabı ve 1–365 gün arası süre giriniz.' });
    const onek = randomBytes(4).toString('hex'); const anahtar = `ygt_${onek}_${randomBytes(24).toString('base64url')}`;
    const son = new Date(Date.now() + 3 * 3_600_000 + gun * 86_400_000).toISOString().slice(0, 10);
    const r = (await b.db.query(`INSERT INTO entegrasyon_anahtari (ad, hizmet_hesabi, onek, anahtar_ozeti, izinler, son_gecerlilik, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [g.ad.trim(), g.hizmetHesabi.trim(), onek, ozetle(anahtar), (g.izinler ?? []).map(String), son, o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Anahtarı Üretildi', nesneTuru: 'Entegrasyon Anahtarı', nesneKimligi: r.kimlik, yeni: { ad: g.ad.trim(), son }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik, anahtar, sonGecerlilik: son };
  });
  s.post('/entegrasyon-anahtari/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id) || !(await btMi(o.kullanici))) return yok(y);
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İptal gerekçesini yazınız.' });
    const r = await b.db.query(`UPDATE entegrasyon_anahtari SET durum = 'İptal', iptal_eden_ref = $2, iptal_zamani = now() WHERE kimlik = $1 AND durum = 'Aktif'`, [id, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Anahtar etkin değildir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Anahtarı İptal', nesneTuru: 'Entegrasyon Anahtarı', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-1301: yeni sürüm veya eski sürüm kapanış tarihi; kapanış, kullanan sistemlerin hazırlık süresinden önce olamaz.
  s.post('/api-surumu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { surum?: number; yayim?: string; kapanis?: string; hazirlikGun?: number; aciklama?: string };
    if (!(await btMi(o.kullanici))) return yok(y);
    const surum = Number(g.surum); const hz = Number(g.hazirlikGun ?? 90);
    if (!Number.isInteger(surum) || surum < 1 || !g.aciklama?.trim() || !Number.isInteger(hz) || hz < 1) return y.code(400).send({ hata: 'Sürüm, açıklama ve hazırlık süresi zorunludur.' });
    if (g.kapanis && (!/^\d{4}-\d{2}-\d{2}$/.test(g.kapanis) || new Date(g.kapanis).getTime() < Date.now() + hz * 86_400_000)) return y.code(400).send({ hata: `Kapanış tarihi, kullanan sistemlerin ${hz} günlük hazırlık süresinden sonra olmalıdır.` });
    await b.db.query(`INSERT INTO api_surumu (surum, yayim_tarihi, kapanis_tarihi, hazirlik_suresi_gun, aciklama, kaydeden_ref) VALUES ($1, coalesce($2::date, current_date), $3, $4, $5, $6)
      ON CONFLICT (surum) DO UPDATE SET kapanis_tarihi = EXCLUDED.kapanis_tarihi, hazirlik_suresi_gun = EXCLUDED.hazirlik_suresi_gun, aciklama = EXCLUDED.aciklama, kaydeden_ref = EXCLUDED.kaydeden_ref`, [surum, g.yayim || null, g.kapanis || null, hz, g.aciklama.trim(), o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'API Sürümü', nesneTuru: 'API Sürümü', nesneKimligi: String(surum), yeni: { kapanis: g.kapanis ?? null, hazirlik: hz }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
