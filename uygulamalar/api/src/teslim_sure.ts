import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartGuncelle, kartKapat } from './is_motoru.js';
import { rolSahipleri } from './makam.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, metinGetir } from './metin.js';
import { isGunuSonu } from './teklif.js';
import { UUID } from './yat.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';

type Db = PoolClient | Pool;
const KART = 'Teslim Süresi Değerlendirmesi'; const GEC = 'Teslim Süresi Değerlendirmesi Gecikti';
const KARAR_ROL = ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'];
export const gunMetni = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });

/** D-001: bugünden sonra hedefe kadar kalan iş günü (Pazar ve resmî tatil yok, arife yarım). Hedef geçmişse 0. */
export async function kalanIsGunu(db: Db, simdi: Date, hedef: string): Promise<number> {
  const r = (await db.query(`SELECT to_char(tarih, 'YYYY-MM-DD') t, yarim_gun FROM resmi_tatil`)).rows;
  const tatil = new Set(r.filter((x) => !x.yarim_gun).map((x) => x.t as string)); const arife = new Set(r.filter((x) => x.yarim_gun).map((x) => x.t as string));
  const x = new Date(`${gunMetni(simdi)}T12:00:00Z`); let k = 0;
  for (;;) { x.setUTCDate(x.getUTCDate() + 1); const t = x.toISOString().slice(0, 10); if (t > hedef) return k; if (x.getUTCDay() !== 0 && !tatil.has(t)) k += arife.has(t) ? 0.5 : 1; }
}

/** Onarım iş emri başlayınca teslim tarihi gerçek başlangıçtan hesaplanır; dosyanın geçerli tahmini tarihini döndürür. */
export async function teslimTarihiKur(c: Db, e: { is_emri_turu: string; dosya_ref: string; teklif_ref: string | null }, simdi = new Date()): Promise<string | null> {
  const m = (await c.query(`SELECT tahmini_teslim_tarihi::text t FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0]?.t as string | null;
  if (m || e.is_emri_turu !== 'ON' || !e.teklif_ref) return m ?? null;
  const n = (await c.query(`SELECT bildirilen_sure_gun n FROM fiyat_teklifi WHERE kimlik = $1`, [e.teklif_ref])).rows[0]?.n as number | null;
  if (!n) return null;
  const t = gunMetni(await isGunuSonu(c, simdi, n));
  await dosyaAlanYaz(c, e.dosya_ref, { tahmini_teslim_tarihi: t, ilk_tahmini_teslim_tarihi: t });
  return t;
}

/**
 * SRE-2: sigorta şirketine BLD-02 teslim tarihi gönderimi (dosya başına bir kez). ADM-4 A (CEO 27.12.2026): iş başlangıcında artık çağrılmaz; teslim tarihi sigortaya ilk
 * İlerleme Özetinin metninde ("Öngörülen teslim tarihi") aynı çift teyitte gider (teslim_ek.ts ilerlemeOzetiDisAlicilara). İşlev eski kayıtların testi için kalır.
 */
export async function sigortayaTarihBildir(c: PoolClient, dosya: string, tarih: string, bas: Date, web: string, sorumlu: string): Promise<void> {
  const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, y.yat_adi, coalesce(s.onay_yetkilisi_eposta, p.eposta) eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d || !(await birKez(c, 'bld02_sigorta', dosya))) return;
  const { bld02Alanlari } = await import('./firma.js');
  await (await import('./sigorta_gonderim.js')).sigortayaHazirla(c, { dosya, tur: 'BLD-02', nesne: dosya, alici: d.eposta ?? null, konu: `${d.dosya_no} Teslim Tarihi`, metin: await metinGetir(c, 'BLD-02', dilKod(d.yazisma_dili), bld02Alanlari(d.yat_adi, bas, tarih, web)), acil: true, sorumlu });
}

/**
 * SRE-1: 5 iş günü kala değerlendirme görevi; 3 iş günü kala hâlâ değerlendirilmemişse Operasyon Müdürüne uyarı. Her tarih için bir kez.
 * F5a-B7 (CEO 27.12.2026, A): gecikme ikinci kartı ("Teslim Süresi Değerlendirilmedi") açılmaz; Dosya Sorumlusundaki asıl kartın önceliği Yüksek kalır ve özetine
 * "Süre aşıldı" yazılır, dosyanın Operasyon Müdürüne (yoksa rolün sahiplerine) bildirim gider. Asıl kart yoksa (Dosya Sorumlusu atanmamış) eski kart açılır.
 */
export async function teslimSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const d of (await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, d.tahmini_teslim_tarihi::text t FROM dosya d WHERE d.statu = 'Aktif' AND d.tahmini_teslim_tarihi IS NOT NULL AND NOT EXISTS (SELECT 1 FROM teslim_kaydi k WHERE k.dosya_ref = d.kimlik AND k.durum LIKE 'Teslim Edildi%') AND NOT EXISTS (SELECT 1 FROM teslim_sure_degerlendirmesi v WHERE v.dosya_ref = d.kimlik AND v.hedef_tarih = d.tahmini_teslim_tarihi)`)).rows) {
    const kalan = await kalanIsGunu(db, simdi, d.t);
    if (kalan > 5) continue;
    if (d.dosya_sorumlusu_ref && await birKez(db, 'teslim_degerlendirme', `${d.kimlik}:${d.t}`)) { await kartAc(db, { tur: KART, kategori: 'gorev', baslik: `${d.dosya_no} · Teslim Süresi Değerlendirmesi`, ozet: `Teslim Tarihi: ${gunAy(d.t)} · Hatırlatma: Uzama varsa en geç 3 iş günü kala taraflara bildirilmelidir.`, oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: d.kimlik }); n++; }
    if (kalan <= 3 && await birKez(db, 'teslim_degerlendirme_gec', `${d.kimlik}:${d.t}`) && !(await teslimGecikmesiIsaretle(db, d))) await kartAc(db, { tur: GEC, kategori: 'gorev', baslik: `${d.dosya_no} · Teslim Süresi Değerlendirilmedi`, ozet: `Teslim Tarihi: ${gunAy(d.t)} · Gerekçe: Değerlendirme yapılmadı.`, oncelik: 'Yüksek', sahipRol: await rolId(db, 'Operasyon Müdürü'), nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
  }
  return n;
}

/** F5a-B7: asıl değerlendirme kartı bekliyorsa gecikmiş işaretlenir ve Operasyon Müdürüne bildirim gider (true); asıl kart yoksa false. */
async function teslimGecikmesiIsaretle(db: Pool, d: { kimlik: string; dosya_no: string; t: string }): Promise<boolean> {
  const s = { tur: KART, nesne: d.kimlik, durum: ['Bekliyor', 'İade Edildi'] };
  if (!(await kartGuncelle(db, s, { oncelik: 'Yüksek', ozetEk: ' · Süre aşıldı: 3 iş günü kaldı, değerlendirme yapılmadı.' }))) return false;
  let om = (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [d.kimlik])).rows.map((r) => r.kullanici_ref as string);
  if (!om.length) om = await rolSahipleri(db, await rolId(db, 'Operasyon Müdürü'));
  if (om.length) await bildir(db, { olay: `teslim-degerlendirme-gec:${d.kimlik}:${d.t}`, kullanicilar: om, baslik: `${d.dosya_no} · Teslim Süresi Değerlendirilmedi`, ozet: `Teslim Tarihi: ${gunAy(d.t)} · 3 iş günü kaldı; Dosya Sorumlusu değerlendirmeyi yapmadı.`, oncelik: 'Yüksek' });
  return true;
}

export function teslimSureYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (d: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [d, k, KARAR_ROL])).rowCount);

  s.get('/dosya/:id/teslim-sure', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT tahmini_teslim_tarihi::text tahmini, ilk_tahmini_teslim_tarihi::text ilk FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    return { ...d, kalan: d.tahmini ? await kalanIsGunu(b.db, new Date(), d.tahmini) : null, karar: await yetkili(id, o.kullanici), gecmis: (await b.db.query(`SELECT hedef_tarih::text, sonuc, ek_is_gunu, yeni_tarih::text, gerekce, gec_bildirim, olusturma_zamani FROM teslim_sure_degerlendirmesi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`, [id])).rows };
  });

  // SRE-1: uzamada gerekçe ve ek iş günü zorunlu; yeni tarih takvimden hesaplanır; BLD-03 yat sahibine ve sigortaya gider.
  s.post('/dosya/:id/teslim-sure', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; ekGun?: unknown; gerekce?: string };
    if (!UUID.test(id) || !(await yetkili(id, o.kullanici))) return yok(y);
    if (!['Uzama Yok', 'Uzama Var'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Değerlendirme sonucunu seçiniz.' });
    const ek = Number(g.ekGun); const uz = g.sonuc === 'Uzama Var';
    if (uz && (!Number.isInteger(ek) || ek <= 0 || !g.gerekce?.trim())) return y.code(400).send({ hata: 'Uzamada ek iş günü ve gerekçe zorunludur.' });
    if (uz && ek > 365) return y.code(400).send({ hata: 'Ek iş günü en çok 365 olabilir; daha uzun süre için dosya planını Operasyon Müdürüyle yeniden değerlendiriniz.', eksik: ['Ek İş Günü'] }); // T3-237
    if (uz && (await b.db.query(`SELECT 1 FROM is_emri e JOIN kurulus k ON k.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 AND position(lower(k.ticari_unvan) in lower($2)) > 0 LIMIT 1`, [id, g.gerekce])).rowCount) return y.code(400).send({ hata: 'Gerekçe taraflara iletilecektir; firma adını yazmamanızı rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, d.tahmini_teslim_tarihi::text t, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1 FOR UPDATE OF d`, [id])).rows[0];
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      if (!d.t) return dur(409, 'Bu dosyada tahmini teslim tarihi yoktur.');
      if ((await c.query(`SELECT 1 FROM teslim_sure_degerlendirmesi WHERE dosya_ref = $1 AND hedef_tarih = $2`, [id, d.t])).rowCount) return dur(409, 'Bu teslim tarihi değerlendirilmiştir.');
      const simdi = new Date(); const gec = uz && (await kalanIsGunu(c, simdi, d.t)) < 3;
      const yeni = uz ? gunMetni(await isGunuSonu(c, new Date(`${d.t}T09:00:00Z`), ek)) : null;
      const r = (await c.query(`INSERT INTO teslim_sure_degerlendirmesi (dosya_ref, hedef_tarih, sonuc, ek_is_gunu, yeni_tarih, gerekce, gec_bildirim, karar_veren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [id, d.t, g.sonuc, uz ? ek : null, yeni, g.gerekce?.trim() || null, gec, o.kullanici])).rows[0];
      await kartKapat(c, KART, id); await kartKapat(c, GEC, id);
      if (uz) {
        await dosyaAlanYaz(c, id, { tahmini_teslim_tarihi: yeni });
        const alan = { Yat: d.yat_adi, Yacht: d.yat_adi, neden: g.gerekce!.trim(), reason: g.gerekce!.trim(), 'eski tarih': gunAy(d.t), 'old date': gunAy(d.t), 'yeni tarih': gunAy(yeni!), 'new date': gunAy(yeni!), 'bağlantı': b.webAdresi, link: b.webAdresi };
        if (!d.vefat_isareti) {
          const t = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
          if (t) await yatTarafinaYaz(c, { olay: `bld03:${r.kimlik}`, kod: 'BLD-03', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Teslim Tarihi`, telefon: t.telefon, eposta: t.eposta, alanlar: alan });
        }
        const sg = (await c.query(`SELECT coalesce(s.onay_yetkilisi_eposta, p.eposta) eposta FROM dosya_sigorta_kaydi s LEFT JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1 LIMIT 1`, [id])).rows[0];
        if (sg) await (await import('./sigorta_gonderim.js')).sigortayaHazirla(c, { dosya: id, tur: 'BLD-03', nesne: r.kimlik, alici: sg.eposta ?? null, konu: `${d.dosya_no} Teslim Tarihi`, metin: await metinGetir(c, 'BLD-03', dilKod(d.yazisma_dili), alan), acil: true, sorumlu: o.kullanici });
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Teslim Süresi Değerlendirildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { sonuc: g.sonuc, yeni, gec }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { sonuc: g.sonuc, yeniTarih: yeni, gecBildirim: gec };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
