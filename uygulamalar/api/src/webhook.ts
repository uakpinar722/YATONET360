import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1314: dış sistem webhook alıcısı. Her kaynağın gizli anahtarı yalnız ortam dosyasında durur (WEBHOOK_SIRRI_<KAYNAK>); anahtarı olmayan kaynak kabul edilmez.
 * İmza: x-yatonet-zaman (Unix saniye) ve gövde birleştirilerek HMAC-SHA256 ("<zaman>.<gövde>"), x-yatonet-imza: sha256=<hex>. 5 dakikadan eski imza reddedilir.
 * Olay kimliği, oluşma zamanı (gönderende) ve teslim zamanı (alıcıda) ayrı tutulur. Aynı olay ikinci kez gelirse yalnız tekrar sayılır, iş üretilmez;
 * aynı nesne için daha yeni bir olay işlenmişse eski olay sıra dışı sayılır ve uygulanmaz.
 */
export const IMZA_SURESI_SN = 300;
export type WebhookOlayi = { kaynak: string; olayKimligi: string; olayTuru: string; nesne: string | null; olusmaZamani: Date; veri: unknown };
type Isleyici = (c: PoolClient, o: WebhookOlayi) => Promise<void>;
const ISLEYICILER = new Map<string, Isleyici>();

/** Kaynak ve olay türü için işleyici kaydeder (sağlayıcı bağlandığında ilgili modül kendi işleyicisini ekler). */
export function webhookIsleyicisiEkle(kaynak: string, olayTuru: string, fn: Isleyici): void { ISLEYICILER.set(`${kaynak}:${olayTuru}`, fn); }

const KAYNAK = /^[a-z0-9_]{2,40}$/;
export const webhookSirri = (kaynak: string): string | null => ortamOku()[`WEBHOOK_SIRRI_${kaynak.toUpperCase()}`] || null;
export const webhookImzasi = (sir: string, zaman: string, govde: string) => `sha256=${createHmac('sha256', sir).update(`${zaman}.${govde}`).digest('hex')}`;

export function imzaDogrula(sir: string, zaman: string | undefined, imza: string | undefined, govde: string, simdi = Date.now()): string | null {
  if (!zaman || !/^\d{9,11}$/.test(zaman) || !imza) return 'İmza veya zaman başlığı yok';
  if (Math.abs(simdi / 1000 - Number(zaman)) > IMZA_SURESI_SN) return 'İmza süresi geçmiş';
  const beklenen = Buffer.from(webhookImzasi(sir, zaman, govde)); const gelen = Buffer.from(imza);
  return beklenen.length === gelen.length && timingSafeEqual(beklenen, gelen) ? null : 'İmza geçersiz';
}

/** Reddedilen teslim kaydı (imza, süre); sağlayıcıya özgü alıcılar da (ör. WhatsApp Meta) bu kaydı kullanır. */
export async function webhookReddiYaz(db: Pick<PoolClient, 'query'>, kaynak: string, neden: string, adres: string): Promise<void> {
  await db.query(`INSERT INTO entegrasyon_olayi_reddi (kaynak, neden, kaynak_adres) VALUES ($1,$2,$3)`, [kaynak, neden, adres.slice(0, 100)]);
}

export function webhookYollari(s: FastifyInstance, b: Baglam) {
  s.register(async (w) => {
    w.addContentTypeParser('application/json', { parseAs: 'string' }, (_i, govde, bitti) => bitti(null, govde));
    w.post('/webhook/:kaynak', { bodyLimit: 16 * 1024 * 1024 }, async (i, y) => { // fatura PDF'i (base64, en çok 10 MB) ve banka ekstresi taşır
      const { kaynak } = i.params as { kaynak: string }; const govde = typeof i.body === 'string' ? i.body : '';
      const sir = KAYNAK.test(kaynak) ? webhookSirri(kaynak) : null;
      if (!sir) return y.code(404).send({ hata: 'Kaynak tanımlı değil.' });
      const h = (ad: string) => { const v = i.headers[ad]; return Array.isArray(v) ? v[0] : v; };
      const red = imzaDogrula(sir, h('x-yatonet-zaman'), h('x-yatonet-imza'), govde);
      if (red) { await b.db.query(`INSERT INTO entegrasyon_olayi_reddi (kaynak, neden, kaynak_adres) VALUES ($1,$2,$3)`, [kaynak, red, i.ip.slice(0, 100)]); return y.code(401).send({ hata: red }); }
      let g: { olay_kimligi?: unknown; olay_turu?: unknown; nesne?: unknown; olusma_zamani?: unknown; veri?: unknown };
      try { g = JSON.parse(govde); } catch { return y.code(400).send({ hata: 'Gövde JSON değil.' }); }
      const olusma = new Date(String(g.olusma_zamani ?? ''));
      if (typeof g.olay_kimligi !== 'string' || !g.olay_kimligi.trim() || g.olay_kimligi.length > 200 || typeof g.olay_turu !== 'string' || !g.olay_turu.trim() || Number.isNaN(+olusma))
        return y.code(400).send({ hata: 'olay_kimligi, olay_turu ve olusma_zamani zorunludur.' });
      const olay: WebhookOlayi = { kaynak, olayKimligi: g.olay_kimligi.trim(), olayTuru: g.olay_turu.trim(), nesne: typeof g.nesne === 'string' && g.nesne.trim() ? g.nesne.trim().slice(0, 200) : null, olusmaZamani: olusma, veri: g.veri ?? null };
      const c = await b.db.connect();
      try {
        await c.query('BEGIN');
        const k = (await c.query(`INSERT INTO entegrasyon_olayi (kaynak, olay_kimligi, olay_turu, nesne, olusma_zamani, sonuc, govde) VALUES ($1,$2,$3,$4,$5,'İşlendi',$6)
          ON CONFLICT (kaynak, olay_kimligi) DO UPDATE SET tekrar_sayisi = entegrasyon_olayi.tekrar_sayisi + 1, son_tekrar_zamani = now() RETURNING kimlik, sonuc, (xmax = 0) AS yeni`,
          [kaynak, olay.olayKimligi, olay.olayTuru, olay.nesne, olusma, govde])).rows[0];
        if (!k.yeni) { await c.query('COMMIT'); return { sonuc: 'Tekrar', ilkSonuc: k.sonuc }; } // aynı olay ikinci iş üretmez
        let sonuc = 'İşlendi'; let hata: string | null = null;
        if (olay.nesne && (await c.query(`SELECT 1 FROM entegrasyon_olayi WHERE kaynak = $1 AND nesne = $2 AND sonuc = 'İşlendi' AND olusma_zamani > $3 AND kimlik <> $4 LIMIT 1`, [kaynak, olay.nesne, olusma, k.kimlik])).rowCount) sonuc = 'Sıra Dışı';
        else {
          const fn = ISLEYICILER.get(`${kaynak}:${olay.olayTuru}`);
          if (!fn) sonuc = 'İşleyici Yok';
          else {
            await c.query('SAVEPOINT isleyici');
            try { await fn(c, olay); } catch (e) { await c.query('ROLLBACK TO SAVEPOINT isleyici'); sonuc = 'Hata'; hata = String((e as Error)?.message ?? e).slice(0, 500); }
          }
        }
        if (sonuc !== 'İşlendi') await c.query(`UPDATE entegrasyon_olayi SET sonuc = $2, hata = $3 WHERE kimlik = $1`, [k.kimlik, sonuc, hata]);
        await c.query('COMMIT');
        return { sonuc };
      } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    });
  });
  /** Bilgi İşlem için son olaylar ve reddedilen teslimler (gövde gösterilmez). */
  s.get('/webhook/olaylar', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!;
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü') LIMIT 1`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Webhook Olayları Görüntülendi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return {
      olaylar: (await b.db.query(`SELECT kaynak, olay_kimligi, olay_turu, nesne, olusma_zamani, teslim_zamani, tekrar_sayisi, sonuc, hata FROM entegrasyon_olayi ORDER BY teslim_zamani DESC LIMIT 200`)).rows,
      redler: (await b.db.query(`SELECT kaynak, neden, zaman FROM entegrasyon_olayi_reddi ORDER BY zaman DESC LIMIT 100`)).rows,
    };
  });
}
