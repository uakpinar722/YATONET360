import type { FastifyInstance } from 'fastify';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { rolSahipleri } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

const HAZIRLAR = ['Sistem Yöneticisi', 'Bilgi İşlem Müdürü'];
const BTD = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü';

/**
 * YG-1390, YG-1391: arayüz sabit metinleri onaylı çeviri kütüphanesinden gelir. Kütüphaneyi BT ve Firma Yönetimi Direktörlüğü yönetir:
 * öneriyi Sistem Yöneticisi veya Bilgi İşlem Müdürü yazar, Direktör onaylar; hukuki işaretli metnin İngilizcesini CEO onaylar.
 * Onaylanmamış karşılık kullanılmaz, ekran Türkçe kalır. Öneri değişince eski onaylı karşılık yeni onaya kadar kullanılmaya devam eder.
 * V-1308 (CEO, 08.12.2026): hukuki işaretli olmayan metnin İngilizcesi Direktör onayı beklemeden, kaydedildiği anda kullanılır;
 * hukuki işaretli metnin İngilizcesi CEO onayıyla kullanılır (CEO bekleyenlerin tümünü tek düğmeyle onaylayabilir).
 */
/**
 * YG-1393: terim denetimi. Bireysel müşteri anlamında İngilizcede "Yacht Owner / Authorised Representative" kullanılır; "individual client/customer" ve
 * "consumer" (kanun ve kurum adları hariç) yazılmaz. Türkçede "tüketici" yalnız kanun ve kurum adında geçer. Yeni öneri bu kurala uymazsa kaydedilmez;
 * onaylı metinlerdeki bulgular yönetim ekranında listelenir.
 */
const KURUM = /(Protection of Consumers|Consumer Protection|Consumer Arbitration|Consumer Court|Tüketicinin Korunması|Tüketici Hakem Heyeti|Tüketici Mahkemesi)/gi;
export function terimBulgusu(metin: string, dil: 'tr' | 'en'): string | null {
  const t = metin.replace(KURUM, '');
  if (dil === 'en') {
    const m = /\bindividual (client|customer)s?\b|\bconsumers?\b/i.exec(t);
    return m ? `"${m[0]}" yerine Yacht Owner / Authorised Representative kullanılmalıdır.` : null;
  }
  return /tüketici/i.test(t) ? '"Tüketici" yalnız kanun ve kurum adında geçer; Yat Sahibi/Yetkilisi kullanılmalıdır.' : null;
}

export function arayuzMetniYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const sahip = async (k: string, roller: string[]) => { for (const r of roller) if ((await rolSahipleri(b.db, await rolId(b.db, r))).includes(k)) return true; return false; };

  s.get('/arayuz-metinleri', oturumlu, async () => {
    const l = (await b.db.query(`SELECT tr, en_onayli FROM arayuz_metni WHERE en_onayli IS NOT NULL`)).rows;
    // ÇEV-2: ekran yardım (rol kartı, sayfa açıklaması) İngilizcesi de sunulur; onaylı arayüz metni önceliklidir.
    const hukuki = new Set((await b.db.query(`SELECT tr FROM arayuz_metni WHERE hukuki`)).rows.map((r) => r.tr as string)); // hukuki metnin İngilizcesi yalnız CEO onayıyla
    const yardim = Object.fromEntries(Object.entries((await import('./yardim.js')).ekranYardimlariEn()).filter(([tr]) => !hukuki.has(tr)));
    return { en: { ...yardim, ...Object.fromEntries(l.map((r) => [r.tr, r.en_onayli])) } };
  });

  s.get('/arayuz-metni/yonetim', oturumlu, async (i, y) => {
    const o = i.oturum!; const hazir = await sahip(o.kullanici, HAZIRLAR); const btd = await sahip(o.kullanici, [BTD]); const ceo = await sahip(o.kullanici, ['CEO']);
    if (!hazir && !btd && !ceo) return y.code(403).send({ hata: 'Arayüz metni kütüphanesi Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğüne açıktır.' });
    const l = (await b.db.query(`SELECT tr, en_oneri, hukuki, en_onayli, onay_zamani, (en_oneri IS NOT NULL AND en_oneri IS DISTINCT FROM en_onayli) bekliyor FROM arayuz_metni ORDER BY (en_oneri IS NOT NULL AND en_oneri IS DISTINCT FROM en_onayli) DESC, tr`)).rows;
    return { hazirlar: hazir, onaylar: btd, ceo, metinler: l };
  });

  s.get('/arayuz-metni/terim-denetimi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await sahip(o.kullanici, [...HAZIRLAR, BTD, 'CEO']))) return y.code(403).send({ hata: 'Terim denetimi Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğüne açıktır.' });
    const l: { kaynak: string; kod: string; bulgu: string }[] = [];
    for (const r of (await b.db.query(`SELECT tr, en_oneri, en_onayli FROM arayuz_metni`)).rows) for (const [en, ad] of [[r.en_oneri, 'Arayüz Metni (öneri)'], [r.en_onayli, 'Arayüz Metni (onaylı)']] as const) { const t = en && terimBulgusu(en, 'en'); if (t) l.push({ kaynak: ad, kod: r.tr, bulgu: t }); }
    for (const r of (await b.db.query(`SELECT kod, dil, metin FROM sablon_metni WHERE durum = 'Yürürlükte' OR durum IS NULL`)).rows) { const t = terimBulgusu(r.metin ?? '', r.dil === 'en' ? 'en' : 'tr'); if (t) l.push({ kaynak: `Şablon Metni (${r.dil})`, kod: r.kod, bulgu: t }); }
    return { bulgular: l };
  });
  s.post('/arayuz-metni/oneri', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tr?: string; en?: string; hukuki?: boolean };
    if (!(await sahip(o.kullanici, HAZIRLAR))) return y.code(403).send({ hata: 'Öneriyi Sistem Yöneticisi veya Bilgi İşlem Müdürü yazar.' });
    if (!g.tr?.trim() || !g.en?.trim()) return y.code(400).send({ hata: 'Türkçe metin ve İngilizce karşılığı zorunludur.' });
    { const t = terimBulgusu(g.en, 'en') ?? terimBulgusu(g.tr, 'tr'); if (t) return y.code(400).send({ hata: t }); } // YG-1393
    await b.db.query(`INSERT INTO arayuz_metni (tr, en_oneri, hukuki) VALUES ($1, $2, $3) ON CONFLICT (tr) DO UPDATE SET en_oneri = EXCLUDED.en_oneri, hukuki = EXCLUDED.hukuki, guncelleme_zamani = now()`, [g.tr.trim(), g.en.trim(), Boolean(g.hukuki)]);
    if (!g.hukuki) await b.db.query(`UPDATE arayuz_metni SET en_onayli = en_oneri, onaylayan_ref = $2, onay_zamani = now() WHERE tr = $1`, [g.tr.trim(), o.kullanici]); // V-1308
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Arayüz Metni Önerisi', nesneTuru: 'Arayüz Metni', nesneKimligi: g.tr.trim(), yeni: { en: g.en.trim(), hukuki: Boolean(g.hukuki) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true, kullanimda: !g.hukuki };
  });

  s.post('/arayuz-metni/onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = (((i.body ?? {}) as { metinler?: string[] }).metinler ?? []).filter((x) => typeof x === 'string');
    const btd = await sahip(o.kullanici, [BTD]); const ceo = await sahip(o.kullanici, ['CEO']);
    if (!btd && !ceo) return y.code(403).send({ hata: 'Onay Bilgi Teknolojileri ve Firma Yönetimi Direktöründedir; hukuki metnin İngilizcesini CEO onaylar.' });
    if (!l.length) return y.code(400).send({ hata: 'Onaylanacak metinleri seçiniz.' });
    const r = await b.db.query(`UPDATE arayuz_metni SET en_onayli = en_oneri, onaylayan_ref = $2, onay_zamani = now() WHERE tr = ANY($1) AND en_oneri IS NOT NULL AND ((NOT hukuki AND $3) OR (hukuki AND $4)) RETURNING tr`, [l, o.kullanici, btd, ceo]);
    const atlanan = l.length - (r.rowCount ?? 0);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Arayüz Metni Onayı', nesneTuru: 'Arayüz Metni', yeni: { metinler: r.rows.map((x) => x.tr) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { onaylanan: r.rowCount, uyari: atlanan ? `${atlanan} metin onaylanmadı: hukuki metnin İngilizcesini CEO, diğerlerini Direktör onaylar.` : undefined };
  });
}
