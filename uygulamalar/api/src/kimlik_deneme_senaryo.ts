import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { denemeGirisiAcik } from './kimlik_deneme.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';

/**
 * DGR-2 (CEO 16.12.2026): deneme senaryoları program içindedir. Deneme kişisi kendi senaryolarını görür, adımları işaretler ve bir adımda
 * karşılaştığı sorunu ekran görüntüsüyle bildirir; bildirim CEO'ya düşer, CEO listeden görüntüyü indirir ve durumunu işler.
 * Yalnız deneme girişi açıkken çalışır; üretimde uç noktalar 404 döner, menü görünmez.
 */
const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const AZAMI_GORSEL = 5 * 1024 * 1024;
/** Durum sözlüğündeki izinli geçişlerle aynıdır (0632). */
export const SORUN_GECISLERI: Record<string, string[]> = { 'Açık': ['İletildi', 'Çözüldü', 'Geçersiz'], 'İletildi': ['Çözüldü', 'Geçersiz'], 'Çözüldü': ['İletildi'], 'Geçersiz': [] };
type Senaryo = { kod: string; ad: string; zincir?: string; adimlar: string[]; beklenen: string };
type Kisi = { id: string; ad: string; eposta: string; giris: string; senaryolar: Senaryo[] };
type Grup = { grup: string; kisiler: Kisi[] };
let veri: Grup[] | undefined;
export const denemeSenaryolari = (): Grup[] => (veri ??= JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', 'deneme_senaryolari.json'), 'utf8')) as Grup[]);
const kisiler = () => denemeSenaryolari().flatMap((g) => g.kisiler.map((k) => ({ ...k, grup: g.grup })));
const senaryoBul = (kod: string) => kisiler().flatMap((k) => k.senaryolar).find((s) => s.kod === kod);
const senaryoKisisi = (kod: string) => kisiler().find((k) => k.senaryolar.some((s) => s.kod === kod));

const IMZA: Record<string, (b: Buffer) => boolean> = {
  'image/png': (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
const UZANTI: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
/** Veri adresi (data:image/png;base64,...) çözülür; tür ve dosya imzası uyuşmalı, boyut 5 MB'ı aşmamalıdır. */
export function gorselCoz(x: unknown): { tur: string; icerik: Buffer } | { hata: string } {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(x ?? ''));
  if (!m) return { hata: 'Ekran görüntüsü PNG, JPEG veya WEBP olmalıdır.' };
  const icerik = Buffer.from(m[2]!.replace(/\s/g, ''), 'base64');
  if (icerik.length > AZAMI_GORSEL) return { hata: 'Ekran görüntüsü en çok 5 MB olabilir.' };
  if (!IMZA[m[1]!]!(icerik)) return { hata: 'Ekran görüntüsü okunamadı; dosya türü içeriğiyle uyuşmuyor.' };
  return { tur: m[1]!, icerik };
}

export function denemeSenaryoYollari(s: FastifyInstance, b: Baglam) {
  const kapali = async (_i: FastifyRequest, y: FastifyReply) => { if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' }); };
  const oturumlu = { preHandler: [kapali, tamOturumGerekli(b)] };
  const ceoMu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'CEO' LIMIT 1`, [k])).rowCount);
  const yetkisiz = (y: FastifyReply) => y.code(403).send({ hata: 'Bildirilen sorunları yalnız CEO görür.' });

  s.get('/deneme/senaryolar', oturumlu, async (i) => {
    const o = i.oturum!;
    const e = (await b.db.query(`SELECT lower(e_posta) e FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.e as string | undefined;
    const tum = kisiler(); const ben = tum.filter((k) => k.eposta === e);
    return { senaryolar: ben.length ? ben : tum, tumu: !ben.length, ceo: await ceoMu(o.kullanici) };
  });

  s.post('/deneme/sorun', { ...oturumlu, bodyLimit: Math.ceil(AZAMI_GORSEL * 4 / 3) + 64 * 1024 }, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { senaryoKod?: unknown; adimNo?: unknown; aciklama?: unknown; gorsel?: unknown };
    const kod = String(g.senaryoKod ?? '').trim(); const sn = senaryoBul(kod);
    if (!sn) return y.code(400).send({ hata: 'Senaryo bulunamadı.' });
    const adim = Number(g.adimNo);
    if (!Number.isInteger(adim) || adim < 1 || adim > sn.adimlar.length) return y.code(400).send({ hata: 'Adım numarası senaryoda yok.' });
    const aciklama = String(g.aciklama ?? '').trim();
    if (aciklama.length < 5) return y.code(400).send({ hata: 'Sorunu en az bir cümleyle açıklayınız.' });
    if (aciklama.length > 4000) return y.code(400).send({ hata: 'Açıklama en çok 4.000 karakter olabilir.' });
    let gorsel: { tur: string; icerik: Buffer } | null = null;
    if (g.gorsel !== undefined && g.gorsel !== null && g.gorsel !== '') {
      const c = gorselCoz(g.gorsel); if ('hata' in c) return y.code(400).send({ hata: c.hata }); gorsel = c;
    }
    const r = (await b.db.query(`INSERT INTO deneme_sorunu (senaryo_kod, adim_no, aciklama, gorsel, gorsel_turu, gorsel_boyutu, bildiren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik, sorun_no`,
      [kod, adim, aciklama, gorsel?.icerik ?? null, gorsel?.tur ?? null, gorsel?.icerik.length ?? null, o.kullanici])).rows[0] as { kimlik: string; sorun_no: string };
    const rol = (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'CEO'`)).rows[0]?.kimlik as string | undefined;
    if (rol) await bildir(b.db, { kullanicilar: await rolSahipleri(b.db, rol), baslik: `Deneme Sorunu ${r.sorun_no} · ${sn.ad} · ${adim}. Adım`, ozet: aciklama.slice(0, 200), olay: `deneme-sorunu:${r.kimlik}` });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Deneme Sorunu Bildirildi', nesneTuru: 'Deneme Sorunu', nesneKimligi: r.kimlik, yeni: { sorunNo: r.sorun_no, senaryo: kod, adim, gorsel: Boolean(gorsel) }, sonuc: 'Başarılı', adres: i.ip });
    return { sorunNo: r.sorun_no };
  });

  s.get('/deneme/sorunlar', oturumlu, async (i, y) => {
    if (!(await ceoMu(i.oturum!.kullanici))) return yetkisiz(y);
    const sorunlar = (await b.db.query(`SELECT d.kimlik, d.sorun_no, d.senaryo_kod, d.adim_no, d.aciklama, h.ad_soyad bildiren, d.durum, d.durum_notu, d.olusturma_zamani, d.gorsel IS NOT NULL gorsel_var
      FROM deneme_sorunu d JOIN kullanici_hesabi h ON h.kimlik = d.bildiren_ref ORDER BY d.olusturma_zamani DESC LIMIT 500`)).rows;
    // Senaryo kodu ekranda yazılmaz (CEO 16.12.2026); senaryo adı ve deneme kişisi gösterilir.
    return { sorunlar: sorunlar.map((x) => ({ ...x, senaryo_ad: senaryoBul(x.senaryo_kod)?.ad ?? null, kisi: senaryoKisisi(x.senaryo_kod)?.ad ?? null })), gecisler: SORUN_GECISLERI };
  });

  s.get('/deneme/sorun/:id/gorsel', oturumlu, async (i, y) => {
    if (!(await ceoMu(i.oturum!.kullanici))) return yetkisiz(y);
    const id = (i.params as { id: string }).id;
    const r = UUID.test(id) ? (await b.db.query(`SELECT sorun_no, gorsel, gorsel_turu FROM deneme_sorunu WHERE kimlik = $1 AND gorsel IS NOT NULL`, [id])).rows[0] : undefined;
    if (!r) return y.code(404).send({ hata: 'Ekran görüntüsü bulunamadı.' });
    return y.header('content-type', r.gorsel_turu).header('content-disposition', `attachment; filename="${r.sorun_no}.${UZANTI[r.gorsel_turu]}"`).header('x-content-type-options', 'nosniff').send(r.gorsel);
  });

  s.post('/deneme/sorun/:id/durum', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await ceoMu(o.kullanici))) return yetkisiz(y);
    const id = (i.params as { id: string }).id; const g = (i.body ?? {}) as { durum?: unknown; not?: unknown };
    const durum = String(g.durum ?? '');
    if (!(['İletildi', 'Çözüldü', 'Geçersiz'] as string[]).includes(durum)) return y.code(400).send({ hata: 'Durum İletildi, Çözüldü veya Geçersiz olmalıdır.' });
    const not = g.not === undefined || g.not === null ? null : String(g.not).trim().slice(0, 2000) || null;
    const e = UUID.test(id) ? (await b.db.query(`SELECT durum FROM deneme_sorunu WHERE kimlik = $1`, [id])).rows[0] : undefined;
    if (!e) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    if (!(SORUN_GECISLERI[e.durum as string] ?? []).includes(durum)) return y.code(409).send({ hata: `${e.durum} durumundaki sorun ${durum} yapılamaz.` });
    // DNT-108: geçiş okunan durumdan koşullu yapılır; eşzamanlı iki karar ikisi de işlemez.
    const u = await b.db.query(`UPDATE deneme_sorunu SET durum = $2, durum_notu = coalesce($3, durum_notu), guncelleme_zamani = now() WHERE kimlik = $1 AND durum = $4`, [id, durum, not, e.durum]);
    if (!u.rowCount) return y.code(409).send({ hata: 'Sorunun durumu bu arada değişti; listeyi yenileyiniz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Deneme Sorunu Durumu Değişti', nesneTuru: 'Deneme Sorunu', nesneKimligi: id, eski: { durum: e.durum }, yeni: { durum, not }, sonuc: 'Başarılı', adres: i.ip });
    return { tamam: true };
  });
}
