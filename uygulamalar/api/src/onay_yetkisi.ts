import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;
/** Parasal son onay sırası (Cilt I §7.1, Cilt VI): ara kademelerin parasal son onay yetkisi yoktur (TN-8); onları görüş/ara onay olarak geçer. */
export const PARASAL_SIRA = ['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'] as const;
const VARSAYILAN: Record<string, string | null> = { 'Ticari İşler Direktörü': 'limit_tid_eur', 'Genel Müdür Yardımcısı': 'limit_gmy_eur', CEO: null };

/**
 * YG-164, YAP-2 (CEO 30.11.2026, öneri kabul): onay makamı ayrı rol değil kullanıcı niteliğidir: kademe ve birim kişinin aktif rolünden (rol.kademe,
 * rol.rol_sahibi_birim), parasal limit kişinin onay yetkisi kaydından gelir. Kayıt yoksa limit rolün sistem parametresidir (TİD 5.000,00 EUR, GMY parametresi);
 * CEO limitsizdir. Diğer makamlara parasal limit tanımlanmaz (TN-8); tanımlanmamış limit uydurulmaz.
 */
export async function kullaniciNiteligi(db: Db, kullanici: string): Promise<{ rol: string; kademe: number | null; birim: string | null; limitEur: number | null; kaynak: 'Kişi Kaydı' | 'Rol Parametresi' | 'Limitsiz' | 'Parasal Yetki Yok' }[]> {
  const roller = (await db.query(`SELECT r.rol_adi, r.kademe, r.rol_sahibi_birim, y.limit_eur, y.kimlik y
      FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref LEFT JOIN onay_yetkisi y ON y.kullanici_ref = a.kullanici_ref AND y.rol_ref = r.kimlik AND y.durum = 'Yürürlükte'
     WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' ORDER BY r.kademe NULLS LAST, r.rol_adi`, [kullanici])).rows;
  const sonuc = [];
  for (const r of roller) {
    const p = VARSAYILAN[r.rol_adi];
    const limit = r.y ? Number(r.limit_eur) : p ? Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [p])).rows[0]?.deger) : null;
    sonuc.push({ rol: r.rol_adi as string, kademe: r.kademe as number | null, birim: r.rol_sahibi_birim as string | null, limitEur: limit,
      kaynak: (r.y ? 'Kişi Kaydı' : p ? 'Rol Parametresi' : r.rol_adi === 'CEO' ? 'Limitsiz' : 'Parasal Yetki Yok') as 'Kişi Kaydı' });
  }
  return sonuc;
}

/** Makamın geçerli parasal limiti: o roldeki aktif kişilerin kişi kaydındaki en yüksek limit; kişi kaydı yoksa rol parametresi; CEO limitsiz. */
export async function makamLimiti(db: Db, rol: string): Promise<number | null> {
  if (rol === 'CEO') return null;
  const k = (await db.query(`SELECT max(y.limit_eur) m FROM onay_yetkisi y JOIN rol r ON r.kimlik = y.rol_ref JOIN rol_atamasi a ON a.kullanici_ref = y.kullanici_ref AND a.rol_ref = y.rol_ref AND a.atama_durumu = 'Aktif'
      WHERE r.rol_adi = $1 AND y.durum = 'Yürürlükte'`, [rol])).rows[0]?.m;
  if (k !== null && k !== undefined) return Number(k);
  const p = VARSAYILAN[rol]; return p ? Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [p])).rows[0].deger) : 0;
}

export function onayYetkisiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ceo = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'CEO' LIMIT 1`, [k])).rowCount);

  // Kişi kendi onay niteliğini görür; CEO herkesinkini görür.
  s.get('/onay-yetkisi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const hepsi = await ceo(o.kullanici);
    const kisiler = hepsi ? (await b.db.query(`SELECT DISTINCT a.kullanici_ref k, h.ad_soyad FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND r.rol_adi = ANY($1::text[]) ORDER BY h.ad_soyad`, [[...PARASAL_SIRA]])).rows : [{ k: o.kullanici, ad_soyad: null }];
    const satirlar = []; for (const k of kisiler) satirlar.push({ kullanici: k.k, ad: k.ad_soyad, nitelik: await kullaniciNiteligi(b.db, k.k) });
    return { duzenler: hepsi, ben: i.oturum!.kullanici, satirlar, makamlar: await Promise.all(PARASAL_SIRA.map(async (r) => ({ rol: r, limitEur: await makamLimiti(b.db, r) }))) };
  });

  // Kişiye özel limit yalnız CEO tarafından, gerekçeyle girilir; önceki kayıt geçmişe alınır. Limit makam sırasını bozamaz (TİD ≤ GMY).
  s.post('/onay-yetkisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kullanici?: string; rol?: string; limitEur?: number; gerekce?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await ceo(o.kullanici))) return yok(y);
    if (!g.kullanici || !g.rol || !(PARASAL_SIRA as readonly string[]).includes(g.rol) || g.rol === 'CEO') return y.code(400).send({ hata: 'Kişi ve parasal onay makamını (Ticari İşler Direktörü veya Genel Müdür Yardımcısı) seçiniz.' });
    const l = Number(g.limitEur); if (!(l > 0) || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Limit (EUR) ve gerekçe zorunludur.' });
    const r = (await b.db.query(`SELECT r.kimlik FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = $2 AND a.atama_durumu = 'Aktif'`, [g.kullanici, g.rol])).rows[0];
    if (!r) return y.code(400).send({ hata: 'Seçilen kişi bu makamda aktif değil.' });
    if (g.rol === 'Ticari İşler Direktörü' && l > (await makamLimiti(b.db, 'Genel Müdür Yardımcısı'))!) return y.code(400).send({ hata: 'Ticari İşler Direktörü limiti Genel Müdür Yardımcısı limitini aşamaz.' });
    // DNT-34: sıra iki yönden korunur; GMY limiti yürürlükteki TİD limitinin altına indirilemez.
    if (g.rol === 'Genel Müdür Yardımcısı' && l < (await makamLimiti(b.db, 'Ticari İşler Direktörü'))!) return y.code(400).send({ hata: 'Genel Müdür Yardımcısı limiti Ticari İşler Direktörü limitinin altında olamaz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE onay_yetkisi SET durum = 'Geçmiş', bitis_zamani = now() WHERE kullanici_ref = $1 AND rol_ref = $2 AND durum = 'Yürürlükte'`, [g.kullanici, r.kimlik]);
      await c.query(`INSERT INTO onay_yetkisi (kullanici_ref, rol_ref, limit_eur, gerekce, tanimlayan_ref) VALUES ($1,$2,$3,$4,$5)`, [g.kullanici, r.kimlik, l, g.gerekce.trim(), o.kullanici]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Onay Yetkisi Tanımlandı', nesneTuru: 'Kullanıcı', nesneKimligi: g.kullanici, yeni: { rol: g.rol, limitEur: l }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
    return { tamam: true };
  });
}
