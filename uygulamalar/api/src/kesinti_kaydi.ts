import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

/**
 * YG-1283: sistem kesilince kritik dosyalar kurumsal telefon ve e-postayla yürür; sistem açılınca o dönemde yapılanlar dosyaya gerçek zamanıyla işlenir.
 * Giriş zamanı ayrıca tutulur (geriye dönük kayıt olduğu görünür); son 30 günden eski ve gelecek zamanlı kayıt alınmaz. Kesinti olayı varsa bağlanır.
 */
export const KESINTI_TURLERI = ['Telefon Görüşmesi', 'E-posta', 'Saha İşlemi', 'Karar', 'Diğer'];
export function kesintiKaydiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const erisir = async (k: string, grup: string, id: string) => UUID.test(id) && grup === 'LGM İç Rolü' && (await (await import('./dosya.js')).dosyaErisimi(b.db, k, id));

  s.get('/dosya/:id/kesinti-kayitlari', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    return { turler: KESINTI_TURLERI, kayitlar: (await b.db.query(`SELECT k.kimlik, k.tur, k.gercek_zaman, k.giris_zamani, k.aciklama, h.ad_soyad giren, o.ozet olay FROM kesinti_kaydi k JOIN kullanici_hesabi h ON h.kimlik = k.giren_ref LEFT JOIN olay_kaydi o ON o.kimlik = k.olay_ref WHERE k.dosya_ref = $1 ORDER BY k.gercek_zaman`, [id])).rows };
  });
  s.post('/dosya/:id/kesinti-kaydi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; gercekZaman?: string; aciklama?: string };
    if (!(await erisir(o.kullanici, o.grup, id))) return yok(y);
    const z = new Date(g.gercekZaman ?? '');
    if (!KESINTI_TURLERI.includes(g.tur ?? '') || isNaN(z.getTime()) || (g.aciklama?.trim().length ?? 0) < 5) return y.code(400).send({ hata: 'Tür, gerçekleştiği zaman ve açıklama zorunludur.' });
    if (z.getTime() > Date.now() || z.getTime() < Date.now() - 30 * 86_400_000) return y.code(400).send({ hata: 'Gerçekleşme zamanı son 30 gün içinde ve geçmişte olmalıdır.' });
    const olay = (await b.db.query(`SELECT kimlik FROM olay_kaydi WHERE olay_turu = 'BT Kesintisi veya Veri İhlali' AND olusturma_zamani <= $1::timestamptz + interval '1 hour' AND coalesce(kapanis_zamani, now()) >= $1::timestamptz - interval '1 hour' ORDER BY olusturma_zamani DESC LIMIT 1`, [z])).rows[0]?.kimlik ?? null;
    const k = (await b.db.query(`INSERT INTO kesinti_kaydi (dosya_ref, tur, gercek_zaman, aciklama, olay_ref, giren_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [id, g.tur, z, g.aciklama!.trim().slice(0, 4000), olay, o.kullanici])).rows[0].kimlik as string;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kesinti Dönemi Kaydı İşlendi', nesneTuru: 'kesinti_kaydi', nesneKimligi: k, yeni: { dosya: id, tur: g.tur, gercekZaman: z.toISOString(), olay }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: k, olay };
  });
}
