import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AZAMI = 5 * 1024 * 1024;

export interface SohbetIletisi { zaman: string; yazan: string | null; metin: string }

/**
 * YG-501: WhatsApp "Sohbeti dışa aktar" dökümü (Android: "29.11.2026 14:05 - Ad: metin", iOS: "[29.11.2026 14:05:12] Ad: metin").
 * Tarih gün/ay sırası dökümden çıkarılır; 12 saatlik (AM/PM, ÖÖ/ÖS) biçim desteklenir. Çok satırlı ileti tek ileti kalır.
 * Yazanı olmayan satırlar (şifreleme bildirimi, grup olayları) yazan boş olarak korunur. Saat telefonun yerel saatidir (TSİ kabul edilir).
 */
const BAS = /^\[?(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([AaPp]\.?\s?[Mm]\.?|ÖÖ|ÖS))?\]?\s*(?:-\s)?(.*)$/;
export function sohbetAyristir(ham: string): SohbetIletisi[] {
  const satirlar = ham.replace(/^﻿/, '').replace(/[‎‏‪-‮]/g, '').split(/\r?\n/);
  const eslesen = satirlar.map((s) => BAS.exec(s));
  // Gün/ay sırası: ilk sayısı 12'yi aşan satır varsa gün önce; yalnız ikinci sayı aşıyorsa ay önce; belirsizse gün önce (Türkiye biçimi).
  const ayOnce = !eslesen.some((m) => m && Number(m[1]) > 12) && eslesen.some((m) => m && Number(m[2]) > 12);
  const l: SohbetIletisi[] = [];
  const ekle = (s: string) => { const son = l[l.length - 1]; if (son) son.metin += `\n${s}`; };
  satirlar.forEach((s, i) => {
    const m = eslesen[i];
    if (!m) return ekle(s);
    const gun = Number(ayOnce ? m[2] : m[1]); const ay = Number(ayOnce ? m[1] : m[2]); let yil = Number(m[3]); if (yil < 100) yil += 2000;
    let saat = Number(m[4]); const ogle = m[7]?.replace(/[.\s]/g, '').toUpperCase();
    if (ogle === 'PM' || ogle === 'ÖS') { if (saat < 12) saat += 12; } else if ((ogle === 'AM' || ogle === 'ÖÖ') && saat === 12) saat = 0;
    if (ay < 1 || ay > 12 || gun < 1 || gun > 31 || saat > 23) return ekle(s);
    const p = (n: number) => String(n).padStart(2, '0');
    const govde = m[8] ?? ''; const ayrac = govde.indexOf(': ');
    l.push({ zaman: `${yil}-${p(ay)}-${p(gun)}T${p(saat)}:${m[5]}:${m[6] ?? '00'}`, yazan: ayrac > 0 ? govde.slice(0, ayrac).trim() : null, metin: ayrac > 0 ? govde.slice(ayrac + 2) : govde });
  });
  return l.filter((x) => x.metin.trim() || x.yazan);
}

async function metinOku(akis: Readable): Promise<string | null> {
  const p: Buffer[] = []; let n = 0;
  for await (const x of akis as AsyncIterable<Buffer>) { n += x.length; if (n > AZAMI) return null; p.push(x); }
  return Buffer.concat(p).toString('utf8');
}

export function whatsappAktarimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });

  // YG-501: döküm yüklenir; onizleme=1 ise yalnız ayrıştırılmış özet döner, değilse iletiler dosyaya yazılır.
  s.post('/dosya/:id/whatsapp-sohbet', { ...oturumlu, bodyLimit: AZAMI + 1024 }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const q = i.query as { dosya?: string; onizleme?: string }; const akis = i.body as Readable;
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) { akis?.resume?.(); return yok(y); }
    if (!/\.txt$/i.test(q.dosya ?? '')) { akis?.resume?.(); return y.code(400).send({ hata: 'WhatsApp\'ta "Sohbeti dışa aktar" ile "Medya olmadan" seçilerek alınan .txt dosyasını seçiniz.' }); }
    const ham = akis && typeof akis.resume === 'function' ? await metinOku(akis) : null;
    if (ham === null) return y.code(400).send({ hata: 'Döküm okunamadı veya 5 MB sınırını aşıyor.' });
    const l = sohbetAyristir(ham);
    if (!l.length) return y.code(400).send({ hata: 'Dosyada WhatsApp iletisi bulunamadı.' });
    const ozet = createHash('sha256').update(ham).digest('hex');
    const yazanlar = [...new Set(l.map((x) => x.yazan).filter((x): x is string => Boolean(x)))];
    const bilgi = { mesajSayisi: l.length, ilk: l[0]!.zaman, son: l[l.length - 1]!.zaman, yazanlar, ornek: l.slice(0, 5) };
    if ((await b.db.query(`SELECT 1 FROM whatsapp_aktarimi WHERE dosya_ref = $1 AND ozet_sha256 = $2`, [id, ozet])).rowCount) return y.code(409).send({ hata: 'Bu döküm bu dosyaya daha önce aktarılmıştır.' });
    if (q.onizleme === '1') return bilgi;
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const a = (await c.query(`INSERT INTO whatsapp_aktarimi (dosya_ref, dosya_adi, ozet_sha256, mesaj_sayisi, ilk_zaman, son_zaman, aktaran_ref) VALUES ($1,$2,$3,$4,$5::timestamp AT TIME ZONE 'Europe/Istanbul',$6::timestamp AT TIME ZONE 'Europe/Istanbul',$7) RETURNING kimlik`,
        [id, q.dosya!.slice(0, 200), ozet, l.length, bilgi.ilk, bilgi.son, o.kullanici])).rows[0].kimlik as string;
      await c.query(`INSERT INTO whatsapp_mesaji (aktarim_ref, dosya_ref, sira, zaman, yazan, metin) SELECT $1, $2, x.sira, x.zaman::timestamp AT TIME ZONE 'Europe/Istanbul', x.yazan, x.metin FROM jsonb_to_recordset($3::jsonb) AS x(sira int, zaman text, yazan text, metin text)`,
        [a, id, JSON.stringify(l.map((x, n) => ({ sira: n + 1, ...x })))]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'WhatsApp Sohbeti Aktarıldı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { aktarim: a, mesaj: l.length, ozet }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: a, ...bilgi };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/dosya/:id/whatsapp-sohbet', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT a.kimlik, a.dosya_adi, a.mesaj_sayisi, a.ilk_zaman, a.son_zaman, a.zaman, h.ad_soyad aktaran,
      (SELECT json_agg(json_build_object('zaman', m.zaman, 'yazan', m.yazan, 'metin', m.metin) ORDER BY m.sira) FROM whatsapp_mesaji m WHERE m.aktarim_ref = a.kimlik) mesajlar
      FROM whatsapp_aktarimi a JOIN kullanici_hesabi h ON h.kimlik = a.aktaran_ref WHERE a.dosya_ref = $1 ORDER BY a.zaman DESC`, [id])).rows;
  });
}
