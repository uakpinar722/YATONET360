import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { Depo } from './depo.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { metinGetir, type Dil } from './metin.js';
import { gonderimIsleyici, sigortayaHazirla } from './sigorta_gonderim.js';
import { UUID, anahtarla } from './yat.js';
import { sistemBelgesiKaydet } from './belge_arayuz.js';

export const RANDEVU: Record<string, string> = { 'Keşif': 'BLD-19', 'Garanti Keşfi': 'BLD-20', 'Tanıklık': 'BLD-21', 'Deniz Denemesi': 'BLD-22' };
/** Randevu süresi (dakika); takvim davetinde ve F2b'de firmanın girdiği keşif tarihinden plan bitişinde kullanılır. */
export const SURE_DK: Record<string, number> = { 'Keşif': 120, 'Garanti Keşfi': 120, 'Tanıklık': 60, 'Deniz Denemesi': 180 };
const TUR_EN: Record<string, string> = { 'Keşif': 'Survey', 'Garanti Keşfi': 'Warranty Survey', 'Tanıklık': 'Witness Point', 'Deniz Denemesi': 'Sea Trial' };
const SIGORTA = 'Randevu Bildirimi';

const anSaat = (z: Date) => z.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
const icsZaman = (z: Date) => z.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsMetin = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545 takvim daveti; firma adı içermez. */
export function takvimDaveti(g: { uid: string; baslik: string; aciklama: string; yer: string; baslangic: Date; dakika: number }): string {
  const bitis = new Date(+g.baslangic + g.dakika * 60_000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LIMIT GLOBAL MARINE//YATONET 360//TR', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${g.uid}@yatonet360`, `DTSTAMP:${icsZaman(new Date())}`, `DTSTART:${icsZaman(g.baslangic)}`, `DTEND:${icsZaman(bitis)}`, `SUMMARY:${icsMetin(g.baslik)}`, `DESCRIPTION:${icsMetin(g.aciklama)}`, `LOCATION:${icsMetin(g.yer)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

/** YG-502: birden çok olayı tek takvim dosyasında verir (kişisel takvime aktarım). */
export function takvimDosyasi(olaylar: { uid: string; baslik: string; aciklama: string; yer: string; baslangic: Date; dakika: number }[]): string {
  const s = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LIMIT GLOBAL MARINE//YATONET 360//TR', 'METHOD:PUBLISH'];
  for (const g of olaylar) s.push('BEGIN:VEVENT', `UID:${g.uid}@yatonet360`, `DTSTAMP:${icsZaman(new Date())}`, `DTSTART:${icsZaman(g.baslangic)}`, `DTEND:${icsZaman(new Date(+g.baslangic + g.dakika * 60_000))}`, `SUMMARY:${icsMetin(g.baslik)}`, `DESCRIPTION:${icsMetin(g.aciklama)}`, `LOCATION:${icsMetin(g.yer)}`, 'END:VEVENT');
  return [...s, 'END:VCALENDAR', ''].join('\r\n');
}

// K-241: sigortaya ikinci teyitten sonra davet ekiyle gider.
gonderimIsleyici(SIGORTA, async (c, r) => {
  await disGonder(c, { olay: `randevu-sigorta:${r.nesne_kimligi}`, eposta: r.alici, konu: r.konu, metin: r.metin!, sigortaTeyitli: true, ekler: (r.veri.ekler as string[] | undefined) ?? [] });
  for (const x of (r.veri.ekAlicilar as string[] | undefined) ?? []) await disGonder(c, { olay: `randevu-sigorta:${r.nesne_kimligi}:${x}`, eposta: x, konu: r.konu, metin: r.metin!, sigortaTeyitli: true, ekler: (r.veri.ekler as string[] | undefined) ?? [] }); // F2b: dosyanın eksperi
  return { metin: r.metin ?? undefined, ekli: true };
});

/**
 * YG-552: keşif, garanti keşfi, tanıklık noktası ve deniz denemesi bildirimleri onaylı BLD-19–22 metniyle ve takvim davetiyle gider;
 * gönderim zamanı öncelikten belirlenir (Kritikte hemen, diğerlerinde mesai içinde); metinde ve davette firma adı bulunmaz.
 */
export async function randevuBildir(c: PoolClient, b: Pick<Baglam, 'webAdresi' | 'depo'>, g: { dosya: string; tur: string; zaman: Date; yer: string; isTest?: string; kayitNo?: string; yapan: string; ciftTeyit?: boolean }): Promise<{ kimlik: string; alicilar: number }> {
  const kod = anahtarla(RANDEVU, g.tur); if (!kod) throw Object.assign(new Error('Randevu türü geçersiz.'), { statusCode: 400 });
  const d = (await c.query(`SELECT d.dosya_no, d.oncelik, d.yazisma_dili, d.dosya_niteligi, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [g.dosya])).rows[0];
  const dil: Dil = d.yazisma_dili === 'İngilizce' ? 'en' : 'tr'; const en = dil === 'en';
  const belirtec = randomBytes(24).toString('hex'); const baglanti = `${b.webAdresi}/#randevu=${belirtec}`; // teyit bağlantısı
  const alan = { Yat: d.yat_adi, Yacht: d.yat_adi, 'tarih saat': anSaat(g.zaman), 'date time': anSaat(g.zaman), yer: g.yer, place: g.yer, 'Kayıt No': g.kayitNo ?? d.dosya_no, 'Record No': g.kayitNo ?? d.dosya_no, 'iş/test': g.isTest ?? '', 'work/test': g.isTest ?? '', 'bağlantı': baglanti, link: baglanti };
  const metin = await metinGetir(c, kod, dil, alan);
  const k = (await c.query(`INSERT INTO randevu_bildirimi (dosya_ref, tur, bld_kodu, randevu_zamani, yer, is_test, olusturan_ref, teyit_belirteci) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [g.dosya, g.tur, kod, g.zaman, g.yer, g.isTest ?? null, g.yapan, belirtec])).rows[0].kimlik as string;
  const ics = Buffer.from(takvimDaveti({ uid: k, baslik: `${en ? TUR_EN[g.tur] : g.tur} · ${d.yat_adi}`, aciklama: metin, yer: g.yer, baslangic: g.zaman, dakika: SURE_DK[g.tur]! }), 'utf8');
  const depo = b.depo ?? new Depo(); const al = await depo.al(Readable.from(ics), ics.length + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
  const sv = (await sistemBelgesiKaydet(c, { ad: `${d.dosya_no} ${g.tur} Takvim Daveti ${anSaat(g.zaman)}`, tur: 'Takvim Daveti', bagTuru: 'Dosya', bagKimligi: g.dosya, olusturan: g.yapan, dosyaAdi: `${d.dosya_no}-randevu.ics`, uzanti: 'ics', boyut: al.boyut, ozet: al.ozet, anahtar })).surum;
  let n = 0; const konu = `${d.dosya_no} ${en ? TUR_EN[g.tur] : g.tur}`;
  const sahip = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [g.dosya])).rows[0];
  if (sahip && (sahip.telefon || sahip.eposta) && (await disGonder(c, { olay: `randevu:${k}`, telefon: sahip.telefon, eposta: sahip.eposta, konu, metin, oncelik: d.oncelik, ekler: sahip.eposta ? [sv] : undefined }))) n++;
  const sg = (await c.query(`SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1 AND t.eposta IS NOT NULL LIMIT 1`, [g.dosya])).rows[0];
  const eksperler = (await c.query(`SELECT kimlik, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif AND eposta IS NOT NULL`, [g.dosya])).rows as { kimlik: string; eposta: string }[];
  if (g.ciftTeyit) {
    // F2b (CEO 26.12.2026): firmanın kabulde girdiği keşif tarihi sigortaya ve/veya dosyanın eksperine ÇİFT TEYİTLE gider (eksper tanımlıysa ikisine, değilse yalnız sigortaya).
    // Tek gönderim kaydı: Dosya Sorumlusu Birinci Teyit: İçeriği Gördüm, İkinci Teyit: Gönder der; alıcılar kart başlığında ve teyit ekranında yazılır.
    // KOD-4 (CEO 26.12.2026): e-posta konusu değişmez (alıcı eki konuya yazılmaz); alıcılar veri.alicilar ile yalnız kart başlığında ve ekranda görünür (teklif gönderimiyle aynı).
    const alicilar = [sg?.eposta ? 'Sigorta' : null, eksperler.length ? 'Eksper' : null].filter(Boolean) as string[];
    const ana = sg?.eposta ?? eksperler[0]?.eposta ?? null;
    if (ana) {
      const ek = eksperler.map((e) => e.eposta).filter((e) => e !== ana);
      await sigortayaHazirla(c, { dosya: g.dosya, tur: SIGORTA, nesne: k, alici: ana, konu, metin, acil: d.oncelik === 'Kritik', veri: { ekler: [sv], ekAlicilar: ek, alicilar } });
      n += 1 + ek.length;
    }
  } else {
    if (sg?.eposta) { await sigortayaHazirla(c, { dosya: g.dosya, tur: SIGORTA, nesne: k, alici: sg.eposta, konu, metin, acil: d.oncelik === 'Kritik', veri: { ekler: [sv] } }); n++; }
    // DNT-143: dosyaya eklenmiş sigorta eksperi de randevuya takvim davetiyle çağrılır (kılavuzdaki "keşif daveti"; önceden yalnız yat sahibi ve sigortaya gidiyordu).
    for (const e of eksperler) if (await disGonder(c, { olay: `randevu:${k}:eksper:${e.kimlik}`, eposta: e.eposta, konu, metin, oncelik: d.oncelik, ekler: [sv] })) n++;
  }
  await c.query(`UPDATE randevu_bildirimi SET davet_surum_ref = $2, alici_sayisi = $3 WHERE kimlik = $1`, [k, sv, n]);
  return { kimlik: k, alicilar: n };
}

export function randevuYollari(s: FastifyInstance, b: Baglam) {
  // YG-552: BLD bağlantısından uygunluk/katılım teyidi; deniz denemesinde kaptan bilgisi istenir. Belirteç gizlidir, oturum gerekmez.
  const bul = async (x: string) => (/^[0-9a-f]{48}$/.test(x) ? (await b.db.query(`SELECT r.kimlik, r.tur, r.randevu_zamani, r.yer, r.is_test, r.teyit, r.dosya_ref, y.yat_adi, d.dosya_no, d.yazisma_dili FROM randevu_bildirimi r JOIN dosya d ON d.kimlik = r.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE r.teyit_belirteci = $1 AND r.randevu_zamani > now() - interval '1 day'`, [x])).rows[0] : undefined);
  s.get('/randevu-teyit/:b', async (i, y) => {
    const r = await bul((i.params as { b: string }).b); if (!r) return y.code(404).send({ hata: 'Bağlantı geçersiz veya süresi dolmuştur.' });
    return { tur: r.tur, zaman: r.randevu_zamani, yer: r.yer, isTest: r.is_test, yat: r.yat_adi, dil: r.yazisma_dili === 'İngilizce' ? 'en' : 'tr', teyit: r.teyit };
  });
  s.post('/randevu-teyit/:b', async (i, y) => {
    const r = await bul((i.params as { b: string }).b); if (!r) return y.code(404).send({ hata: 'Bağlantı geçersiz veya süresi dolmuştur.' });
    const g = (i.body ?? {}) as { yanit?: string; not?: string; kaptanAd?: string; kaptanTelefon?: string };
    if (g.yanit !== 'Katılacağım' && g.yanit !== 'Uygun Değil') return y.code(400).send({ hata: 'Yanıtınızı seçiniz.' });
    if (+new Date(r.randevu_zamani) <= Date.now()) return y.code(409).send({ hata: 'Randevu zamanı geçmiştir; değişiklik için Dosya Sorumlunuzla iletişime geçiniz.' }); // DNT-163
    if (r.tur === 'Deniz Denemesi' && g.yanit === 'Katılacağım' && (!g.kaptanAd?.trim() || !g.kaptanTelefon?.trim())) return y.code(400).send({ hata: 'Kaptan adı ve telefonu zorunludur.' });
    await b.db.query(`UPDATE randevu_bildirimi SET teyit = $2, teyit_notu = $3, kaptan_ad = $4, kaptan_telefon = $5, teyit_zamani = now(), teyit_adresi = $6 WHERE kimlik = $1`, [r.kimlik, g.yanit, g.not?.trim().slice(0, 500) || null, g.kaptanAd?.trim() || null, g.kaptanTelefon?.trim() || null, i.ip]);
    const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref k FROM dosya WHERE kimlik = $1`, [r.dosya_ref])).rows[0]?.k;
    if (ds) await (await import('./bildirim.js')).bildir(b.db, { olay: `randevu-teyit:${r.kimlik}:${g.yanit}`, kullanicilar: [ds], baslik: `${r.dosya_no} · ${r.tur} Teyidi: ${g.yanit}`, ozet: g.not?.trim().slice(0, 120) ?? null, oncelik: g.yanit === 'Uygun Değil' ? 'Yüksek' : 'Normal' });
    return { tamam: true };
  });
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ekipte = async (d: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND bitis_zamani IS NULL AND rol IN ('Dosya Sorumlusu', 'Yedek Sorumlu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)')`, [d, k])).rowCount);
  s.get('/dosya/:id/randevu', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id) || i.oturum!.grup !== 'LGM İç Rolü' || !(await ekipte(id, i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT kimlik, tur, randevu_zamani, yer, is_test, alici_sayisi, teyit, teyit_notu, kaptan_ad, kaptan_telefon, teyit_zamani, olusturma_zamani FROM randevu_bildirimi WHERE dosya_ref = $1 ORDER BY randevu_zamani DESC`, [id])).rows;
  });
  // Keşif bildirimi keşif planlamasıyla kendiliğinden gider; diğer randevular buradan bildirilir.
  s.post('/dosya/:id/randevu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; zaman?: string; yer?: string; isTest?: string; kayitNo?: string };
    if (!UUID.test(id) || !(await ekipte(id, o.kullanici))) return yok(y);
    if (!g.tur || g.tur === 'Keşif' || !anahtarla(RANDEVU, g.tur)) return y.code(400).send({ hata: 'Randevu türünü seçiniz.' });
    const z = g.zaman ? new Date(g.zaman) : null;
    if (!z || Number.isNaN(+z) || +z <= Date.now() || !g.yer?.trim()) return y.code(400).send({ hata: 'İleri bir tarih-saat ve yer giriniz.' });
    if (g.tur === 'Tanıklık' && !g.isTest?.trim()) return y.code(400).send({ hata: 'Tanıklık edilecek iş veya testi yazınız.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await randevuBildir(c, b, { dosya: id, tur: g.tur, zaman: z, yer: g.yer.trim(), isTest: g.isTest?.trim(), kayitNo: g.kayitNo?.trim(), yapan: o.kullanici });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: `Randevu Bildirimi: ${g.tur}`, nesneTuru: 'Dosya', nesneKimligi: id, yeni: { zaman: z, yer: g.yer.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}
