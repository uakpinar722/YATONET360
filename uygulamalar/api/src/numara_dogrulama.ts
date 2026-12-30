import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dosyaTarafiGuncelle } from './dosya_arayuz.js';
import { SIMDI } from './kimlik_arayuz.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { metinGetir } from './metin.js';
import { UUID } from './yat.js';

type Db = Pool | PoolClient;

/**
 * YG-517: dosya tarafının telefon numarası sahipliği ve güncelliği doğrulanır. Dosya Sorumlusu "Numarayı Doğrula" der; numaraya onaylı BLD-110 SMS'i
 * tek kullanımlık bağlantıyla gider; bağlantıyı açan numaranın sahibidir. Bağlantı 48 saat geçerlidir. Numara değişince doğrulama düşer (tetikleyici, 0571);
 * doğrulama 12 ay sonra güncelliğini yitirir ve yeniden istenir (numaraGuncellikIsle).
 */
export const GECERLILIK_SAAT = 48;
export const GUNCELLIK_AY = 12;

export async function numaraGuncellikIsle(db: Db, simdi = new Date()): Promise<number> {
  const l = (await db.query(`SELECT kimlik FROM dosya_tarafi WHERE iletisim_dogrulandi AND iletisim_dogrulama_zamani < $1::timestamptz - make_interval(months => $2)`, [simdi, GUNCELLIK_AY])).rows;
  for (const r of l) await dosyaTarafiGuncelle(db, { kimlik: r.kimlik }, { iletisim_dogrulandi: false });
  return l.length;
}

const SAYFA = (baslik: string, metin: string) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${baslik}</title></head>
<body style="margin:0;padding:32px 16px;font-family:Calibri,'Segoe UI',Arial,sans-serif;background:#F8F6F2;color:#162442"><div style="max-width:520px;margin:auto;background:#fff;padding:24px;border-top:4px solid #A6743E"><h1 style="font-size:20px;margin:0 0 12px">LİMİT GLOBAL MARINE</h1><p style="font-size:16px;line-height:1.5">${metin}</p></div></body></html>`;

export function numaraDogrulamaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  s.get('/dosya/:id/numara-dogrulama', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.taraf_rolu, t.telefon, t.iletisim_dogrulandi, t.iletisim_dogrulama_zamani,
        (SELECT max(n.olusturma_zamani) FROM numara_dogrulama n WHERE n.dosya_tarafi_ref = t.kimlik AND n.dogrulama_zamani IS NULL AND n.son_gecerlilik > now()) bekleyen_istek
      FROM dosya_tarafi t WHERE t.dosya_ref = $1 AND t.aktif AND t.telefon IS NOT NULL ORDER BY t.taraf_rolu`, [id])).rows;
  });

  s.post('/dosya-tarafi/:id/numara-dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const t = (await b.db.query(`SELECT t.kimlik, t.telefon, t.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1 AND t.aktif`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    if (!t.telefon?.trim()) return y.code(409).send({ hata: 'Tarafın kayıtlı telefon numarası yoktur.' });
    if ((await b.db.query(`SELECT 1 FROM numara_dogrulama WHERE dosya_tarafi_ref = $1 AND olusturma_zamani > now() - interval '10 minutes' LIMIT 1`, [id])).rowCount) return y.code(429).send({ hata: 'Doğrulama bağlantısı az önce gönderildi; 10 dakika sonra yeniden deneyiniz.' });
    const jeton = rastgeleBelirtec(); const dil = /ingilizce|en/i.test(t.yazisma_dili ?? '') ? 'en' : 'tr';
    const n = (await b.db.query(`INSERT INTO numara_dogrulama (dosya_tarafi_ref, telefon, jeton_ozeti, isteyen_ref, son_gecerlilik) VALUES ($1,$2,$3,$4, now() + make_interval(hours => $5)) RETURNING kimlik`, [id, t.telefon.trim(), ozet(jeton), o.kullanici, GECERLILIK_SAAT])).rows[0].kimlik as string;
    const baglanti = `${b.webAdresi}/api/numara-dogrula/${jeton}`;
    const metin = await metinGetir(b.db, 'BLD-110', dil, { 'Dosya No': t.dosya_no, 'File No': t.dosya_no, 'bağlantı': baglanti, link: baglanti, 'süre': String(GECERLILIK_SAAT), period: String(GECERLILIK_SAAT) });
    await disGonder(b.db, { olay: `numara-dogrula:${n}`, telefon: t.telefon.trim(), konu: 'BLD-110', metin, acil: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Numara Doğrulama Bağlantısı Gönderildi', nesneTuru: 'dosya_tarafi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true, gecerlilikSaat: GECERLILIK_SAAT };
  });

  // Herkese açık: bağlantıyı açan numaranın sahibidir. Numara bu arada değiştiyse doğrulanmaz.
  s.get('/numara-dogrula/:jeton', async (i, y) => {
    const { jeton } = i.params as { jeton: string };
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const n = (await c.query(`SELECT n.kimlik, n.dosya_tarafi_ref, n.telefon, t.telefon guncel FROM numara_dogrulama n JOIN dosya_tarafi t ON t.kimlik = n.dosya_tarafi_ref WHERE n.jeton_ozeti = $1 AND n.dogrulama_zamani IS NULL AND n.son_gecerlilik > now() FOR UPDATE OF n`, [ozet(jeton)])).rows[0];
      const ayni = n && n.telefon.replace(/\D/g, '').slice(-10) === String(n.guncel ?? '').replace(/\D/g, '').slice(-10);
      if (!n || !ayni) { await c.query('ROLLBACK'); return y.code(410).header('content-type', 'text/html; charset=utf-8').send(SAYFA('Bağlantı geçersiz', 'Bu doğrulama bağlantısı geçersiz veya süresi dolmuş. Dosya Sorumlunuzdan yeni bağlantı isteyebilirsiniz. / This link is invalid or has expired.')); }
      await c.query(`UPDATE numara_dogrulama SET dogrulama_zamani = now() WHERE kimlik = $1`, [n.kimlik]);
      await dosyaTarafiGuncelle(c, { kimlik: n.dosya_tarafi_ref }, { iletisim_dogrulandi: true, iletisim_dogrulama_zamani: SIMDI });
      await izYaz(c, { aktor: null, eylem: 'Telefon Numarası Doğrulandı', nesneTuru: 'dosya_tarafi', nesneKimligi: n.dosya_tarafi_ref, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return y.header('content-type', 'text/html; charset=utf-8').send(SAYFA('Numara doğrulandı', 'Telefon numaranız doğrulandı; teşekkür ederiz. / Your phone number has been confirmed; thank you.'));
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}
