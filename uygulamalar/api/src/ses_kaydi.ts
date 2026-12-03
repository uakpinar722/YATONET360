import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { Depo } from './depo.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

type Db = Pool | PoolClient;

/**
 * YG-1511: görüşme ses kaydına erişim yalnız dosyanın Dosya Sorumlusu ve yöneticisine (dosya ekibindeki Operasyon Yöneticisi),
 * dosyada şikâyet varsa Müşteri ve Paydaş İlişkileri Müdürüne, uyuşmazlık varsa Hukuk ve Uyum Direktörüne açıktır.
 * Her dinleme kayda (erişim günlüğü ve değişiklik izi) yazılır. Saklama dosya kayıtlarıyla aynıdır (OPS-5, dosya kapanışından 60 ay);
 * dosya imhasında ses dosyası belge imhasıyla, özet imha metniyle gider. Ses kaydı belgesi genel belge indirmesinden açılmaz.
 */
export const SAKLAMA_AY = 60;

export async function sesKaydiErisimi(db: Db, kullanici: string, dosya: string): Promise<string | null> {
  const d = (await db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d) return null;
  if (d.dosya_sorumlusu_ref === kullanici) return 'Dosya Sorumlusu';
  if ((await db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Operasyon Yöneticisi' AND bitis_zamani IS NULL`, [dosya, kullanici])).rowCount) return 'Operasyon Yöneticisi';
  const roller = (await db.query(`SELECT r.rol_adi FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows.map((r) => r.rol_adi as string);
  if (roller.includes('Müşteri ve Paydaş İlişkileri Müdürü') && (await db.query(`SELECT 1 FROM garanti_sikayet WHERE dosya_ref = $1 LIMIT 1`, [dosya])).rowCount) return 'Müşteri ve Paydaş İlişkileri Müdürü';
  if (roller.includes('Hukuk ve Uyum Direktörü') && (await db.query(`SELECT 1 FROM uyusmazlik_kaydi WHERE dosya_ref = $1 LIMIT 1`, [dosya])).rowCount) return 'Hukuk ve Uyum Direktörü';
  return null;
}

/** Ses kaydının belgesi mi? Genel belge indirmesi bu belgeyi açmaz (YG-1511). */
export async function sesKaydiBelgesi(db: Db, belge: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM gorusme_ses_kaydi WHERE kayit_dosyasi_ref = $1 LIMIT 1`, [belge])).rowCount);
}

/** Dosya kapanınca saklama sonu dosya kayıtlarıyla aynı hesaplanır. */
export async function sesKaydiSaklamaYaz(db: Db, dosya: string, kapanis: Date): Promise<void> {
  await db.query(`UPDATE gorusme_ses_kaydi SET saklama_bitis = ($2::timestamptz AT TIME ZONE 'Europe/Istanbul')::date + make_interval(months => $3) WHERE dosya_ref = $1`, [dosya, kapanis, SAKLAMA_AY]);
}

/** KVKK dosya imhası: ses dosyalarının belge kimlikleri döner (belge imhası çağıranda), özet ve erişim günlüğü temizlenir. */
export async function sesKayitlariniImhaEt(db: Db, dosya: string, imhaMetni: string): Promise<string[]> {
  return (await db.query(`UPDATE gorusme_ses_kaydi SET gorusme_ozeti = CASE WHEN gorusme_ozeti IS NULL THEN NULL ELSE $2 END, erisim_logu = '[]'::jsonb WHERE dosya_ref = $1 RETURNING kayit_dosyasi_ref`, [dosya, imhaMetni])).rows.map((r) => r.kayit_dosyasi_ref as string).filter(Boolean);
}

export function sesKaydiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  s.get('/dosya/:id/ses-kayitlari', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await sesKaydiErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT kimlik, yon, karsi_taraf_rolu, gorusme_zamani, anons_yapildi, itiraz_edildi, kayit_durduruldu, gorusme_ozeti, saklama_bitis, jsonb_array_length(coalesce(erisim_logu, '[]'::jsonb)) dinlenme FROM gorusme_ses_kaydi WHERE dosya_ref = $1 ORDER BY gorusme_zamani DESC`, [id])).rows;
  });

  s.get('/ses-kaydi/:id/dinle', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const k = (await b.db.query(`SELECT s.kimlik, s.dosya_ref, v.dosya_adi, v.depo_anahtari FROM gorusme_ses_kaydi s JOIN belge e ON e.kimlik = s.kayit_dosyasi_ref AND e.imha_zamani IS NULL
      JOIN LATERAL (SELECT dosya_adi, depo_anahtari FROM belge_surum WHERE belge_ref = e.kimlik AND durum = 'Yürürlükte' ORDER BY surum_no DESC LIMIT 1) v ON true WHERE s.kimlik = $1`, [id])).rows[0];
    const rol = k ? await sesKaydiErisimi(b.db, o.kullanici, k.dosya_ref) : null;
    if (!k || !rol) {
      if (k) await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ses Kaydı Erişimi Reddedildi', nesneTuru: 'gorusme_ses_kaydi', nesneKimligi: id, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return yok(y);
    }
    await b.db.query(`UPDATE gorusme_ses_kaydi SET erisim_logu = coalesce(erisim_logu, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('kullanici', $2::text, 'rol', $3::text, 'zaman', now())) WHERE kimlik = $1`, [id, o.kullanici, rol]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ses Kaydı Dinlendi', nesneTuru: 'gorusme_ses_kaydi', nesneKimligi: id, yeni: { rol }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; filename="${String(k.dosya_adi).replace(/[^\w.-]+/g, '_')}"`).header('x-content-type-options', 'nosniff').send((b.depo ?? new Depo()).bagla(k.depo_anahtari));
  });
}
