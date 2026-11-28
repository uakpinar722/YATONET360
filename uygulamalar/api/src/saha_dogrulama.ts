import type { FastifyInstance, FastifyReply } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { izinGerekli } from './yetki.js';
import { UUID } from './yat.js';

const TUR = 'Saha Doğrulama';
const TU = 'Teknik Uzman';

/**
 * YG-1430 (FR-SCL-002 Branş Yetkinliği ve Saha Doğrulama): saha doğrulaması branş yetkinliği kaydının bölümüdür.
 * Sicil birimi ister; Teknik Uzman saha veya uzaktan değerlendirir ve sonucu (Uygun / Uygun Değil) notuyla kaydeder. İsteyen bilgilendirilir.
 */
export function sahaDogrulamaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const tu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2 LIMIT 1`, [k, TU])).rowCount);

  s.get('/firma/:id/branslar', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    return (await b.db.query(`SELECT x.kimlik, x.ana_brans, x.kapsama, x.bolge, x.yetkinlik_seviyesi, x.durum, x.saha_dogrulama_durumu, x.saha_dogrulama_yontemi, x.saha_dogrulama_notu, x.saha_dogrulama_zamani, h.ad_soyad dogrulayan
      FROM brans_yetkinligi x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.saha_dogrulayan_ref WHERE x.kurulus_ref = $1 ORDER BY x.ana_brans`, [id])).rows;
  });
  s.post('/firma/:id/brans/:bid/saha-dogrulama-iste', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id, bid } = i.params as { id: string; bid: string };
    if (!UUID.test(id) || !UUID.test(bid)) return yok(y);
    const r = (await b.db.query(`SELECT x.ana_brans, x.bolge, x.saha_dogrulama_durumu, k.ticari_unvan, k.sicil_no, k.il, k.ilce FROM brans_yetkinligi x JOIN kurulus k ON k.kimlik = x.kurulus_ref WHERE x.kimlik = $1 AND x.kurulus_ref = $2`, [bid, id])).rows[0];
    if (!r) return yok(y);
    if (r.saha_dogrulama_durumu === 'Bekliyor') return y.code(409).send({ hata: 'Bu branş için saha doğrulaması zaten bekliyor.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE brans_yetkinligi SET saha_dogrulama_durumu = 'Bekliyor', saha_dogrulama_isteyen_ref = $2, saha_dogrulama_yontemi = NULL, saha_dogrulama_notu = NULL, saha_dogrulayan_ref = NULL, saha_dogrulama_zamani = NULL WHERE kimlik = $1`, [bid, o.kullanici]);
      await kartAc(c, { tur: TUR, kategori: 'gorev', baslik: `${r.sicil_no} · ${r.ticari_unvan} · ${r.ana_brans} Saha Doğrulaması`, ozet: [r.bolge, r.ilce && r.il ? `${r.ilce} / ${r.il}` : r.il].filter(Boolean).join(' · ') || undefined, sahipRol: await rolId(c, TU), nesneTuru: 'Branş Yetkinliği', nesneKimligi: bid });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Saha Doğrulaması İstendi', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { brans: r.ana_brans }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
  s.get('/saha-dogrulamalari', oturumlu, async (i) => {
    if (!(await tu(i.oturum!.kullanici))) return {};
    return { kayitlar: (await b.db.query(`SELECT x.kimlik, x.ana_brans, x.kapsama, x.bolge, k.sicil_no, k.ticari_unvan, k.adres, k.il, k.ilce, k.kurumsal_telefon FROM brans_yetkinligi x JOIN kurulus k ON k.kimlik = x.kurulus_ref WHERE x.saha_dogrulama_durumu = 'Bekliyor' ORDER BY k.ticari_unvan LIMIT 100`)).rows };
  });
  s.post('/brans-yetkinligi/:id/saha-dogrulama', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { yontem?: string; sonuc?: string; not?: string };
    if (!UUID.test(id) || !(await tu(o.kullanici))) return yok(y);
    if (!['Saha', 'Uzaktan'].includes(g.yontem ?? '') || !['Uygun Bulundu', 'Uygun Değil'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Doğrulama yöntemini ve sonucunu seçiniz.' });
    if (!g.not?.trim()) return y.code(400).send({ hata: 'Doğrulama notunu yazmanızı rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = (await c.query(`UPDATE brans_yetkinligi x SET saha_dogrulama_durumu = $2, saha_dogrulama_yontemi = $3, saha_dogrulama_notu = $4, saha_dogrulayan_ref = $5, saha_dogrulama_zamani = now() FROM kurulus k
        WHERE x.kimlik = $1 AND k.kimlik = x.kurulus_ref AND x.saha_dogrulama_durumu = 'Bekliyor' RETURNING x.kurulus_ref, x.ana_brans, x.saha_dogrulama_isteyen_ref isteyen, k.sicil_no, k.ticari_unvan`, [id, g.sonuc, g.yontem, g.not.trim().slice(0, 2000), o.kullanici])).rows[0];
      if (!r) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu branş için bekleyen saha doğrulaması bulunmamaktadır.' }); }
      await c.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [TUR, id]);
      if (r.isteyen) await bildir(c, { olay: `saha-dogrulama:${id}:${Date.now()}`, kullanicilar: [r.isteyen], baslik: `${r.sicil_no} · ${r.ana_brans} Saha Doğrulaması: ${g.sonuc}`, ozet: `${g.yontem} doğrulama · ${g.not.trim().slice(0, 200)}` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Saha Doğrulaması Kaydedildi', nesneTuru: 'Kuruluş', nesneKimligi: r.kurulus_ref, yeni: { brans: r.ana_brans, yontem: g.yontem, sonuc: g.sonuc }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
