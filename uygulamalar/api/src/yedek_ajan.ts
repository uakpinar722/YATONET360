import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import type { Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';
import { geriYuklemeTestiKaydet } from './yedek.js';

/**
 * Sunucu ajanının yedek uçları ("altyapi" izinli hizmet hesabı anahtarıyla).
 * YG-1277: yedek ortamı üretim kimliğinden ayrıdır; Ticari İşler Direktörü ve Direktör onaylı yedek işlemi (indirme, silme, saklama süresi değişikliği)
 * yalnız yedek hesabıyla çalışan ajan tarafından uygulanır ve sonucu talebe yazılır. Geri yükleme ajan tarafından uygulanmaz (prosedürle, gözetimde).
 * YG-1273, YG-1279: otomatik kurtarma tatbikatının sonucu süreç sınıfı hedefiyle karşılaştırılır ve onay zincirine gider.
 */
export function yedekAjanYollari(s: FastifyInstance, b: Baglam) {
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ajan = async (i: FastifyRequest, y: FastifyReply) => {
    const a = await (await import('./api_surum.js')).entegrasyonKimligi(b.db, i, y);
    return a && a.izinler.includes('altyapi') ? a : null;
  };

  s.get('/altyapi/yedek-islemleri', async (i, y) => {
    if (!(await ajan(i, y))) return y.sent ? y : yok(y);
    return { islemler: (await b.db.query(`SELECT t.kimlik, t.islem, k.dosya, t.yeni_saklama_gun FROM yedek_islem_talebi t JOIN yedek_kaydi k ON k.kimlik = t.yedek_ref WHERE t.durum = 'Onaylandı' AND t.uygulama_zamani IS NULL AND k.dosya IS NOT NULL ORDER BY t.karar_zamani`)).rows };
  });
  s.post('/altyapi/yedek-islemi/:id/uygulandi', async (i, y) => {
    const a = await ajan(i, y); if (!a) return y.sent ? y : yok(y);
    const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; not?: string };
    if (!UUID.test(id) || !['Uygulandı', 'Hata'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonuç Uygulandı veya Hata olmalıdır.' });
    const t = (await b.db.query(`UPDATE yedek_islem_talebi SET uygulama_zamani = now(), uygulama_sonucu = $2, uygulama_notu = $3 WHERE kimlik = $1 AND durum = 'Onaylandı' AND uygulama_zamani IS NULL RETURNING islem, yedek_ref, talep_eden_ref`, [id, g.sonuc, g.not?.slice(0, 300) ?? null])).rows[0];
    if (!t) return y.code(409).send({ hata: 'Onaylı ve uygulanmamış talep bulunamadı.' });
    if (t.islem === 'Silme' && g.sonuc === 'Uygulandı') await b.db.query(`UPDATE yedek_kaydi SET durum = 'Döngüden Çıktı' WHERE kimlik = $1`, [t.yedek_ref]);
    const al = [t.talep_eden_ref, ...(g.sonuc === 'Hata' ? await rolSahipleri(b.db, await rolId(b.db, 'Bilgi İşlem Uzmanı')) : [])];
    await bildir(b.db, { olay: `yedek-islem-uygulandi:${id}`, kullanicilar: [...new Set(al)], baslik: `Yedek ${t.islem}: ${g.sonuc}`, ozet: (g.not ?? '').slice(0, 200), oncelik: g.sonuc === 'Hata' ? 'Yüksek' : 'Normal' });
    await izYaz(b.db, { aktor: null, eylem: `Yedek İşlemi ${g.sonuc}`, nesneTuru: 'Yedek', nesneKimligi: t.yedek_ref, yeni: { islem: t.islem, not: g.not ?? null }, gerekce: `Sunucu ajanı: ${a.ad}`, sonuc: g.sonuc === 'Hata' ? 'Başarısız' : 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/altyapi/kurtarma-tatbikati', async (i, y) => {
    const a = await ajan(i, y); if (!a) return y.sent ? y : yok(y);
    const r = await geriYuklemeTestiKaydet(b.db, { ...((i.body ?? {}) as object), tur: 'Felaket Tatbikatı' }, { ajan: a.kimlik });
    return 'hata' in r ? y.code(400).send(r) : r;
  });
}
