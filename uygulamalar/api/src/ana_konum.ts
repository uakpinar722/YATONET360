import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

/**
 * GEO-1 (CEO 11.12.2026): adres, il, ilçe, belde veya tesis adından konum. Yer adı sözlüğü (veri/harita/yer_adlari.tsv) GeoNames Türkiye dökümünden
 * (CC BY 4.0, © GeoNames) türetilmiştir; dış servise istek gitmez (YG-1336). Eşleşme sırası: kıyı tesisi adı (marina, liman, iskele…), belde, ilçe merkezi, il merkezi.
 * GEO-2: elle (haritada tıklayarak) girilen konum "Elle (Harita)" kaynağıyla saklanır ve otomatik doldurmayla değişmez.
 */
type Yer = { il: string; ilce: string; ad: string; tur: string; enlem: number; boylam: number; nufus: number; nIl: string; nIlce: string; nAd: string };
export type KonumSonucu = { enlem: number; boylam: number; kaynak: string; eslesen: string };
const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const norm = (s: string | null | undefined) => (s ?? '').toLocaleLowerCase('tr-TR').replace(/\s+(province|ili)$|ilçesi$|merkezi?$/u, '').replace(/[çğıöşüâîû]/g, (h) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[h]!).replace(/[^a-z0-9]+/g, ' ').trim();
const KIYI = new Set(['Marina', 'Liman', 'İskele', 'Tersane', 'Demir Yeri']);
const GENEL = new Set(['marina', 'marinasi', 'liman', 'limani', 'yat', 've', 'tersane', 'tersanesi', 'iskele', 'iskelesi', 'cekek', 'tesis', 'tesisleri', 'koy', 'koyu', 'yerel', 'baglama', 'club', 'yacht', 'belediye', 'belediyesi', 'balikci', 'barinagi', 'merkez', 'mah', 'mahallesi', 'cad', 'caddesi', 'sok', 'sokak', 'no', 'marin', 'setur', 'port', 'park', 'deniz']); // zincir ve genel adlar ayırt edici sayılmaz
let yerler: Yer[] | null = null; let ilAdlari: Map<string, string> | null = null;
function yukle(): Yer[] {
  if (yerler) return yerler;
  const [, ...sat] = readFileSync(join(KOK, 'veri/harita/yer_adlari.tsv'), 'utf-8').split('\n').filter(Boolean);
  yerler = sat.map((l) => { const [il, ilce, ad, tur, en, bo, nf] = l.split('\t') as string[]; return { il: il!, ilce: ilce!, ad: ad!, tur: tur!, enlem: Number(en), boylam: Number(bo), nufus: Number(nf) || 0, nIl: norm(il), nIlce: norm(ilce), nAd: norm(ad) }; });
  ilAdlari = new Map(yerler.map((y) => [y.nIl, y.il]));
  return yerler;
}
const enBuyuk = (l: Yer[]) => l.sort((a, c) => (c.tur === 'İlçe Merkezi' ? 1 : 0) - (a.tur === 'İlçe Merkezi' ? 1 : 0) || c.nufus - a.nufus)[0];
/** Yer seçimindeki görünen ad: "Ad, İlçe, İl" (tekrarlar atılır). */
const yerEtiketi = (x: Yer) => [x.ad, x.ilce.replace(/ İlçesi$/u, ''), x.il.replace(/ Province$/u, '')].filter((p, n, d) => p && d.indexOf(p) === n).join(', ');
/** SYH-1A: yer seçiminden gelen etiketin koordinatı (rota hesabı için); bulunamazsa null. */
export function yerKoordinati(etiket: string): { enlem: number; boylam: number } | null {
  const y = yukle().find((x) => yerEtiketi(x) === etiket.trim());
  return y ? { enlem: y.enlem, boylam: y.boylam } : null;
}
const sonuc = (y: Yer | undefined, kaynak: string): KonumSonucu | null => (y ? { enlem: y.enlem, boylam: y.boylam, kaynak, eslesen: [y.ad, y.ilce.replace(/ İlçesi$/u, ''), y.il.replace(/ Province$/u, '')].filter(Boolean).join(', ') } : null);

/** Konumu yer adı sözlüğünden bulur; bulamazsa null döner. */
export function konumBul(g: { il?: string | null; ilce?: string | null; belde?: string | null; ad?: string | null; adres?: string | null }): KonumSonucu | null {
  const L = yukle();
  const metin = norm([g.ad, g.adres].filter(Boolean).join(' '));
  let nIl = norm(g.il); let nIlce = norm(g.ilce);
  // Yalnız serbest adres verildiyse il ve ilçe adresten çıkarılır.
  if (!nIl && metin) { for (const k of ilAdlari!.keys()) if (k && new RegExp(`(^| )${k}( |$)`).test(metin)) { nIl = k; break; } }
  const ilde = nIl ? L.filter((y) => y.nIl === nIl) : L;
  if (!nIlce && metin && nIl) { const ilceler = [...new Set(ilde.map((y) => y.nIlce).filter(Boolean))].sort((a, c) => c.length - a.length); nIlce = ilceler.find((k) => new RegExp(`(^| )${k}( |$)`).test(metin)) ?? ''; }
  // 1. Kıyı tesisi: tesis adındaki ayırt edici kelime (ör. "Netsel") adreste/adda geçer.
  if (metin && nIl) {
    const kelimeler = new Set(metin.split(' ').filter((w) => w.length >= 4 && !GENEL.has(w)));
    const t = ilde.filter((y) => KIYI.has(y.tur) && y.nAd.split(' ').some((w) => w.length >= 4 && !GENEL.has(w) && kelimeler.has(w)));
    const u = t.filter((y) => !nIlce || !y.nIlce || y.nIlce === nIlce); // başka ilçedeki aynı zincir tesisi alınmaz
    if (u.length) return sonuc(u[0], 'Otomatik: Kıyı Tesisi');
  }
  const ilcede = nIlce ? ilde.filter((y) => y.nIlce === nIlce) : ilde;
  // 2. Belde (birden çok ad "A / B" veya "A-B" biçiminde olabilir).
  for (const b of (g.belde ?? '').split(/\s*[/,]\s*|\s+-\s+/).map(norm).filter((x) => x && x !== nIlce)) {
    const y = enBuyuk(ilcede.filter((x) => x.nAd === b && !KIYI.has(x.tur) && x.tur !== 'Koy')) ?? enBuyuk(ilde.filter((x) => x.nAd === b && !KIYI.has(x.tur) && x.tur !== 'Koy'));
    if (y) return sonuc(y, 'Otomatik: Belde');
  }
  // 3. İlçe merkezi.
  if (nIlce) { const y = enBuyuk(ilde.filter((x) => (x.tur === 'İlçe Merkezi' && x.nIlce === nIlce) || (x.nAd === nIlce && x.tur !== 'Koy' && !KIYI.has(x.tur)))); if (y) return sonuc(y, 'Otomatik: İlçe Merkezi'); }
  // 4. İl merkezi.
  if (nIl) { const y = ilde.find((x) => x.tur === 'İl Merkezi' || x.tur === 'Başkent') ?? enBuyuk(ilde.filter((x) => x.tur === 'İlçe Merkezi')); if (y) return sonuc(y, 'Otomatik: İl Merkezi'); }
  return null;
}

/** Koordinatı boş veya otomatik doldurulmuş bağlama noktası ve firma tesislerini yeniden konumlar; elle girilen konuma dokunmaz. */
export async function konumlariDoldur(db: Pool | PoolClient): Promise<{ nokta: number; tesis: number; bulunamayan: number }> {
  let nokta = 0, tesis: number, bulunamayan = 0;
  for (const n of (await db.query(`SELECT kimlik, il, ilce, belde, ad FROM baglama_noktasi WHERE enlem IS NULL OR konum_kaynagi LIKE 'Otomatik:%'`)).rows) {
    const k = konumBul(n); if (!k) { bulunamayan++; continue; }
    await db.query(`UPDATE baglama_noktasi SET enlem = $2, boylam = $3, konum_kaynagi = $4 WHERE kimlik = $1 AND (enlem IS NULL OR konum_kaynagi LIKE 'Otomatik:%')`, [n.kimlik, k.enlem, k.boylam, k.kaynak]); nokta++;
  }
  { const r = await (await import('./firma_arayuz.js')).tesisKonumlariniDoldur(db); tesis = r.tesis; bulunamayan += r.bulunamayan; } // YG-1143: firma_tesisi firma modülünün arayüzüyle
  return { nokta, tesis, bulunamayan };
}

export function konumYollari(s: FastifyInstance, b: Baglam) {
  // YER-1 (CEO 24.12.2026): yer adı sözlüğü sunucu açılırken arka planda yüklenir; ilk tıklamada liste beklemeden açılır.
  if (process.env.NODE_ENV !== 'test') setTimeout(() => { try { yukle(); } catch { /* ilk aramada yeniden denenir */ } }, 2000).unref();
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // Önizleme: formda adres yazılınca bulunan konum gösterilir.
  s.get('/konum/bul', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const q = i.query as { il?: string; ilce?: string; belde?: string; ad?: string; adres?: string };
    return { konum: konumBul(q) };
  });
  // CEO 15.12.2026: seyahat ve özel araç formlarında çıkış, varış ve ara durak yer adı sözlüğünden seçilir (il, ilçe, yerleşim, liman, marina).
  s.get('/yer/ara', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const q = norm(String((i.query as { q?: string }).q ?? '').trim());
    // Boş aramada (kutuya tıklanınca) il merkezleri alfabetik listelenir; ilk harften itibaren yazdıkça daralır (CEO 16.12.2026).
    if (!q) return yukle().filter((x) => x.tur === 'İl Merkezi' || x.tur === 'Başkent').sort((x, z) => x.il.localeCompare(z.il, 'tr')).map((x) => ({ etiket: yerEtiketi(x), tur: x.tur, enlem: x.enlem, boylam: x.boylam }));
    const SIRA: Record<string, number> = { 'Başkent': 0, 'İl Merkezi': 0, 'İlçe Merkezi': 1 };
    const l = yukle().filter((x) => x.nAd.startsWith(q) || x.nAd.includes(` ${q}`) || (x.nIlce.startsWith(q) && x.tur === 'İlçe Merkezi') || (x.nIl.startsWith(q) && (x.tur === 'İl Merkezi' || x.tur === 'Başkent')))
      .sort((x, z) => (SIRA[x.tur] ?? 2) - (SIRA[z.tur] ?? 2) || Number(!x.nAd.startsWith(q)) - Number(!z.nAd.startsWith(q)) || z.nufus - x.nufus).slice(0, 15);
    return l.map((x) => ({ etiket: yerEtiketi(x), tur: x.tur, enlem: x.enlem, boylam: x.boylam }));
  });
  // Toplu doldurma: sicil ve ana veri yetkilisi çalıştırır.
  s.post('/konum/otomatik-doldur', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const { kullaniciIzinleri } = await import('./yetki.js');
    if (!(await kullaniciIzinleri(b.db, o.kullanici)).includes('firma.kayit')) return y.code(403).send({ hata: 'Konum doldurmayı sicil yetkilisi yapar.' });
    const r = await konumlariDoldur(b.db);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Konum Otomatik Doldurma', nesneTuru: 'Ana Veri', nesneKimligi: 'konum', yeni: r, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return r;
  });
  // GEO-2: haritada tıklanarak bağlama noktası konumu düzeltilir.
  s.post('/baglama-noktasi/:id/konum', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { enlem?: number; boylam?: number };
    if (o.grup !== 'LGM İç Rolü' || !/^[0-9a-f-]{36}$/i.test(id)) return yok(y);
    const { kullaniciIzinleri } = await import('./yetki.js');
    if (!(await kullaniciIzinleri(b.db, o.kullanici)).includes('firma.kayit')) return y.code(403).send({ hata: 'Konumu sicil yetkilisi düzeltir.' });
    const en = Number(g.enlem), bo = Number(g.boylam);
    if (!(en >= 35 && en <= 43 && bo >= 25 && bo <= 45.5)) return y.code(400).send({ hata: 'Konum Türkiye sınırları içinde olmalıdır.' });
    const r = await b.db.query(`UPDATE baglama_noktasi SET enlem = $2, boylam = $3, konum_kaynagi = 'Elle (Harita)' WHERE kimlik = $1 RETURNING enlem::float8 eski`, [id, en, bo]);
    if (!r.rowCount) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bağlama Noktası Konumu', nesneTuru: 'Bağlama Noktası', nesneKimligi: id, yeni: { enlem: en, boylam: bo }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
