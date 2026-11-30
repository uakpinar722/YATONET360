import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Belge kaydı gösteren gövde alanları (kanıt, ek, atık, temsil, yeterlilik belgesi vb.). Değer belge kimliği değilse dokunulmaz. */
const ALAN = /^(belge|belgeler|kanit|kanitBelge|ekBelge|[a-z]+Belgesi)$/;

/**
 * YG-1375: zorunlu belge alanı ilgisiz belgeyle geçilemez — bütün yazma isteklerinde ortak denetim. Seçilen belge karantinada, iptal veya imha edilmişse
 * ya da istek bir dosya veya iş emri üzerindeyken belge başka bir dosyanın (veya başka dosyadaki iş emrinin) belgesiyse istek reddedilir.
 * Var olmayan belge kimliğini rotanın kendi denetimi karşılar; dosya veya iş emri dışı bağlar (yat, taraf, ödeme vb.) burada sınanmaz.
 */
export async function belgeIlgiHatasi(db: Pool, yol: string, belgeler: string[]): Promise<string | null> {
  if (!belgeler.length) return null;
  const d = /\/dosya\/([0-9a-f-]{36})(\/|$)/i.exec(yol)?.[1]; const ie = /\/is-emri\/([0-9a-f-]{36})(\/|$)/i.exec(yol)?.[1];
  const dosya = d && UUID.test(d) ? d : ie && UUID.test(ie) ? (await db.query(`SELECT dosya_ref::text FROM is_emri WHERE kimlik = $1`, [ie])).rows[0]?.dosya_ref as string | undefined : undefined;
  const { rows } = await db.query(`SELECT e.kimlik, e.bag_turu, e.bag_kimligi, e.imha_zamani IS NOT NULL imha, (SELECT s.durum FROM belge_surum s WHERE s.belge_ref = e.kimlik ORDER BY s.surum_no DESC LIMIT 1) durum,
      CASE WHEN e.bag_turu = 'Dosya' THEN e.bag_kimligi WHEN e.bag_turu = 'İş Emri' THEN (SELECT x.dosya_ref::text FROM is_emri x WHERE x.kimlik::text = e.bag_kimligi) END bag_dosya
    FROM belge e WHERE e.kimlik = ANY($1::uuid[])`, [belgeler]);
  for (const r of rows) {
    if (r.imha || ['Karantina', 'İptal'].includes(r.durum)) return 'Seçilen belge kullanılamaz durumdadır (karantina, iptal veya imha); geçerli bir belge seçmenizi rica ederiz.';
    if (dosya && r.bag_dosya && r.bag_dosya !== dosya) return 'Seçilen belge bu dosyaya ait değildir; dosyanın belgelerinden seçmenizi rica ederiz.';
  }
  return null;
}

export function belgeIlgiKancasi(s: FastifyInstance, db: Pool) {
  s.addHook('preValidation', async (i, y) => {
    if (!['POST', 'PUT', 'PATCH'].includes(i.method) || !i.body || typeof i.body !== 'object' || Buffer.isBuffer(i.body)) return;
    const l: string[] = [];
    for (const [k, v] of Object.entries(i.body as Record<string, unknown>)) {
      if (!ALAN.test(k)) continue;
      for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'string' && UUID.test(x)) l.push(x);
    }
    const h = await belgeIlgiHatasi(db, i.url.split('?')[0]!, l);
    if (h) return y.code(400).send({ hata: h });
  });
}
