import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kapanisKaydet } from './kapanis.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
/**
 * YG-559, YG-484: tanıtım ve pazarlama iletisi. Strateji ve Paydaş İlişkileri Direktörü (veya Müşteri ve Paydaş Gelişim Uzmanı) hazırlar, CEO onaylar.
 * Gönderim yalnız o kanalda ticari elektronik ileti onayı "Verildi" ve gönderim engeli olmayan bireysel kullanıcıya yapılır; onaysız kişiye gönderim
 * sistemce engellenir ve "Engellendi" olarak kaydedilir. Her iletinin sonuna kişiye ve kanala özgü imzalı ret bağlantısı eklenir.
 */
const HAZIRLAR = ['Strateji ve Paydaş İlişkileri Direktörü', 'Müşteri ve Paydaş Gelişim Uzmanı']; const TUR = 'Pazarlama İletisi';
/** WA-PZR-1 (CEO 23.12.2026): pazarlama yalnız SMS ve e-postayla gider; WhatsApp pazarlama kanalı yoktur (WhatsApp yalnız işlem iletileri içindir). */
export const PAZARLAMA_KANALLARI = ['SMS', 'E-posta'] as const;
/** WA-PZR-1, BLD-K1 sırası: bildirim kanalı WhatsApp olan kişiye pazarlama önce e-postayla, olmazsa SMS ile tek kanaldan gider (kanal onayı ayrıca aranır). */
const WA_YERINE = ['E-posta', 'SMS'] as const;
export async function acikPazarlamaKanallari(): Promise<string[]> { return [...PAZARLAMA_KANALLARI]; }
const WA_KAPALI = 'Pazarlama iletisi WhatsApp kanalından gönderilmez; SMS veya E-posta kanalını seçiniz.';
const WA_ENGEL = 'Pazarlama iletisi WhatsApp kanalından gönderilmez';
const RET_METNI = { tr: 'Bu tür iletileri almak istemiyorsanız', en: 'To stop receiving such messages' };

kapanisKaydet(TUR, async (c, k, karar, yapan) => {
  if (!k.nesne_kimligi) return;
  if (karar === 'Onayla') await c.query(`UPDATE pazarlama_iletisi SET durum = 'Onaylandı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1::uuid AND durum = 'Onay Bekliyor'`, [k.nesne_kimligi, yapan]);
  else if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') await c.query(`UPDATE pazarlama_iletisi SET durum = 'İade Edildi' WHERE kimlik = $1::uuid AND durum = 'Onay Bekliyor'`, [k.nesne_kimligi]);
});

/** Onaylı iletiyi gönderir: bireysel kullanıcılar kanal kanal denetlenir; onaylıya kuyruk, onaysıza engel kaydı. */
export async function pazarlamaGonder(db: Db, id: string, gonderen: string, web: string, anahtar: string): Promise<{ kuyruk: number; engel: number }> {
  const p = (await db.query(`SELECT * FROM pazarlama_iletisi WHERE kimlik = $1 AND durum = 'Onaylandı'`, [id])).rows[0];
  if (!p) throw Object.assign(new Error('Yalnız CEO onaylı ileti gönderilir.'), { statusCode: 409 });
  const { retBaglantisi } = await import('./mobil.js'); const { disGonderSonuc } = await import('./bildirim.js'); // BLD-K2: mesai dışı pazarlama iletisini gönderim kuyruğu sonraki iş günü mesai başına kaydırır
  // BLD-K4: vefat işaretli dosyanın yat sahibi pazarlama listesine girmez.
  const kisiler = (await db.query(`SELECT h.kimlik, h.e_posta, h.cep_telefonu, h.tercih_dili, h.bildirim_kanali, coalesce(array_remove(array_agg(r.kanal) FILTER (WHERE r.durum = 'Verildi' AND NOT coalesce(r.gonderim_engeli, false)), NULL), '{}') onayli
    FROM kullanici_hesabi h LEFT JOIN acik_riza r ON r.ilgili_kisi_ref = h.kimlik AND r.riza_turu = 'Ticari elektronik ileti onayı' AND r.imha_zamani IS NULL
    WHERE h.kullanici_grubu LIKE 'Bireysel%' AND h.hesap_durumu = 'Aktif'
      AND NOT EXISTS (SELECT 1 FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kullanici_ref = h.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND d.vefat_isareti) GROUP BY h.kimlik`)).rows as { kimlik: string; e_posta: string | null; cep_telefonu: string | null; tercih_dili: string; bildirim_kanali: string | null; onayli: string[] }[];
  let kuyruk = 0; let engel = 0;
  for (const k of kisiler) {
    const adres = (kanal: string) => (kanal === 'E-posta' ? k.e_posta : k.cep_telefonu);
    // WA-PZR-1: bildirim kanalı WhatsApp olan kişiye ileti seçilen kanallardan yalnız BLD-K1 sırasıyla ilk uygun olanından (onaylı ve adresi kayıtlı) gider.
    const yerine = k.bildirim_kanali === 'WhatsApp' ? WA_YERINE.find((x) => (p.kanallar as string[]).includes(x) && k.onayli.includes(x) && adres(x)) : undefined;
    for (const kanal of p.kanallar as string[]) {
      const hedef = adres(kanal);
      // DNT-177 (YG-559): ileti yalnız onay verilen kanaldan çıkar; onaysız kanala geçmez, engel kaydı düşer. WA-PZR-1: eski taslakta kalan WhatsApp kanalı engel kaydıyla kapanır.
      const neden = kanal === 'WhatsApp' ? WA_ENGEL : !k.onayli.includes(kanal) ? 'Bu kanalda ticari ileti onayı yok' : !hedef ? 'Kanal adresi kayıtlı değil' : null;
      if (yerine && kanal !== yerine && kanal !== 'WhatsApp') continue; // WA-PZR-1: aynı ileti ikinci kanaldan tekrarlanmaz
      if (neden) { await db.query(`INSERT INTO pazarlama_gonderimi (ileti_ref, kisi_ref, kanal, sonuc, neden) VALUES ($1,$2,$3,'Engellendi',$4) ON CONFLICT DO NOTHING`, [id, k.kimlik, kanal, neden]); engel++; continue; }
      const en = k.tercih_dili === 'İngilizce' && p.metin_en; const dil = en ? 'en' : 'tr';
      const metin = `${en ? p.metin_en : p.metin_tr}\n${RET_METNI[dil]}: ${retBaglantisi(web, anahtar, k.kimlik, kanal)}`;
      const olay = `pazarlama:${id}:${k.kimlik}:${kanal}`;
      { // BLD-K3: kullanıcının başlattığı gönderim; kapı durdurursa gönderim geri alınır, neden gösterilir
        const gn = await disGonderSonuc(db, { olay, telefon: kanal === 'SMS' ? hedef : null, eposta: kanal === 'E-posta' ? hedef : null, konu: p.konu, metin, elle: true });
        if (!gn.gonderildi && !gn.vefat) throw Object.assign(new Error(`Pazarlama iletisi gönderilemedi: ${gn.neden} İleti metnini düzeltip yeniden onaya gönderiniz.`), { statusCode: 409 });
      }
      await db.query(`INSERT INTO pazarlama_gonderimi (ileti_ref, kisi_ref, kanal, sonuc) VALUES ($1,$2,$3,'Kuyruğa Alındı') ON CONFLICT DO NOTHING`, [id, k.kimlik, kanal]); kuyruk++;
    }
  }
  await db.query(`UPDATE pazarlama_iletisi SET durum = 'Gönderildi', gonderen_ref = $2, gonderim_zamani = now() WHERE kimlik = $1`, [id, gonderen]);
  return { kuyruk, engel };
}

export function pazarlamaIletisiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const hazirlar = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, HAZIRLAR])).rowCount);

  s.get('/pazarlama-iletileri', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await hazirlar(o.kullanici))) return yok(y);
    return (await b.db.query(`SELECT p.kimlik, p.konu, p.metin_tr, p.metin_en, p.kanallar, p.durum, p.gonderim_zamani, p.olusturma_zamani,
      (SELECT count(*)::int FROM pazarlama_gonderimi g WHERE g.ileti_ref = p.kimlik AND g.sonuc = 'Kuyruğa Alındı') giden, (SELECT count(*)::int FROM pazarlama_gonderimi g WHERE g.ileti_ref = p.kimlik AND g.sonuc = 'Engellendi') engellenen
      FROM pazarlama_iletisi p ORDER BY p.olusturma_zamani DESC LIMIT 50`)).rows;
  });
  s.get('/pazarlama-kanallari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await hazirlar(o.kullanici))) return yok(y);
    return { kanallar: await acikPazarlamaKanallari() };
  });
  s.post('/pazarlama-iletisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { konu?: string; metinTr?: string; metinEn?: string; kanallar?: string[] };
    if (o.grup !== 'LGM İç Rolü' || !(await hazirlar(o.kullanici))) return yok(y);
    const kanallar = [...new Set((g.kanallar ?? []).filter((x) => (PAZARLAMA_KANALLARI as readonly string[]).includes(x)))];
    if ((g.kanallar ?? []).includes('WhatsApp')) return y.code(400).send({ hata: WA_KAPALI }); // WA-PZR-1
    if ((g.konu?.trim().length ?? 0) < 3 || (g.metinTr?.trim().length ?? 0) < 10 || (g.metinTr?.length ?? 0) > 1000 || !kanallar.length) return y.code(400).send({ hata: 'Konu, Türkçe metin (10-1000 karakter) ve en az bir kanal zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query(`INSERT INTO pazarlama_iletisi (konu, metin_tr, metin_en, kanallar, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [g.konu!.trim(), g.metinTr!.trim(), g.metinEn?.trim() || null, kanallar, o.kullanici])).rows[0].kimlik as string;
      await kartAc(c, { tur: TUR, baslik: `Pazarlama İletisi · ${g.konu!.trim().slice(0, 80)}`, ozet: g.metinTr!.trim().slice(0, 500), hazirlayan: o.kullanici, zincir: [await rolId(c, 'CEO')], nesneTuru: 'pazarlama_iletisi', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Pazarlama İletisi Onaya Gönderildi', nesneTuru: 'pazarlama_iletisi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id, durum: 'Onay Bekliyor' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.post('/pazarlama-iletisi/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await hazirlar(o.kullanici))) return yok(y);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await pazarlamaGonder(c, id, o.kullanici, b.webAdresi, b.anahtar);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Pazarlama İletisi Gönderildi', nesneTuru: 'pazarlama_iletisi', nesneKimligi: id, yeni: r, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); const h = e as { statusCode?: number; message: string }; if (h.statusCode) return y.code(h.statusCode).send({ hata: h.message }); throw e; } finally { c.release(); }
  });
}
