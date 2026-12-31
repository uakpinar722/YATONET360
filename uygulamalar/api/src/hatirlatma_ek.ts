import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartAc, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';

/** YG-1640, YG-555: öncelik başına İlerleme Özeti günleri (0 = Pazar); Kritik onarım evresinde yoktur (CEO 28.10.2026). */
export const OZET_GUNLERI: Record<string, number[]> = { 'Yüksek': [1, 3, 5], Normal: [2], 'Planlı': [3] };

/** F5a-B1: dosyada bekleyen ilerleme özeti kartı (periyodik "İlerleme Özetini Gönder" veya BLD-02/BLD-93 doğan görevi "Müşteri İlerleme Özetini Gönder"). */
export const ILERLEME_KARTI_SQL = `(k.tur = 'İlerleme Özetini Gönder' OR (k.tur = 'Doğan Görev' AND k.kaynak_kod IN ('BLD-02', 'BLD-93')))`;
export async function acikIlerlemeKarti(db: Pool | PoolClient, dosya: string): Promise<{ kimlik: string; tur: string } | null> {
  return (await db.query(`SELECT k.kimlik, k.tur FROM is_karti k WHERE k.nesne_kimligi = $1 AND k.durum IN ('Bekliyor', 'İade Edildi') AND ${ILERLEME_KARTI_SQL} ORDER BY k.olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0] ?? null;
}

/**
 * Her gün: önceliğinin günü gelen aktif dosyada haftalık İlerleme Özeti bir kez gönderilir (SDL-K14: program yazar ve gönderir; yalnız gönderilemezse saat 12:00
 * son süreli "İlerleme Özetini Gönder" görevi açılır).
 * F5a-B1 (CEO 27.12.2026, A): dosyada bekleyen ilerleme özeti kartı varken yenisi açılmaz; bekleyen doğan görevin süresi o günün 12:00'sine çekilir (tek kart).
 */
export async function ilerlemeOzetiIsle(db: Pool, simdi = new Date()): Promise<number> {
  const yerel = new Date(simdi.getTime() + 3 * 3_600_000); const gun = yerel.getUTCDay(); const tarih = yerel.toISOString().slice(0, 10);
  let son = new Date(`${tarih}T09:00:00Z`); // 12:00 Europe/Istanbul
  // T3-146: kart öğleden sonra açılırsa (12:00 geçti) son zaman ertesi iş gününün 12:00'sidir; kart doğarken gecikmiş olmaz.
  let gunMetni = 'bugün 12:00';
  if (simdi >= son) { const tatil = await (await import('./sure.js')).tatilGunleri(db); const x = new Date(son); do { x.setUTCDate(x.getUTCDate() + 1); } while ([0, 6].includes(x.getUTCDay()) || tatil.has(x.toISOString().slice(0, 10))); son = x; gunMetni = `${x.toISOString().slice(8, 10)}.${x.toISOString().slice(5, 7)}.${x.toISOString().slice(0, 4)} 12:00`; }
  let n = 0;
  for (const d of (await db.query(`SELECT kimlik, dosya_no, oncelik, dosya_sorumlusu_ref FROM dosya WHERE statu = 'Aktif' AND asama IN ('Uygulama', 'Kontrol', 'Teslim') AND dosya_sorumlusu_ref IS NOT NULL AND oncelik = ANY($1::text[]) AND (asama <> 'Uygulama' OR EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = dosya.kimlik AND e.is_emri_turu <> 'KN' AND e.statu IN ('Aktif', 'Durduruldu', 'Tamamlandı', 'Kapalı')))` /* T3-146: Uygulama aşamasında kart onarım işi başlayınca açılır (iş emri yokken veya kabul beklerken açılmaz) */, [Object.keys(OZET_GUNLERI)]) /* TST2-04 (TST2-K A): ilerleme özeti iş başlayınca (Uygulama ve sonrası) */).rows) {
    if (!OZET_GUNLERI[d.oncelik]!.includes(gun)) continue;
    const acik = await acikIlerlemeKarti(db, d.kimlik);
    if (acik) { if (acik.tur === 'Doğan Görev' && await birKez(db, 'ilerleme-ozeti', `${d.kimlik}:${tarih}`)) await kartGuncelle(db, { kimlik: acik.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, { sonZaman: son }); continue; }
    if (!(await birKez(db, 'ilerleme-ozeti', `${d.kimlik}:${tarih}`))) continue;
    // SDL-K14 (CEO 31.12.2026): özeti program yazar ve Dosya Sorumlusu adına gönderir (dış alıcılara K1 deseniyle, 60 dakika Geri Çek); kart açılmaz.
    // Gönderilemezse (iletişim bilgisi yok, vefat işareti, kurtarma dosyası gibi) eski görev kartı nedeniyle açılır ki eksik giderilsin.
    const { ilerlemeOzetiKendiliginden } = await import('./teslim_ek.js');
    const g = ilerlemeOzetiKendiliginden ? await ilerlemeOzetiKendiliginden(d.kimlik, d.dosya_sorumlusu_ref) : null;
    if (g?.kod === 200) { await bildir(db, { olay: `ilerleme-ozeti-gitti:${d.kimlik}:${tarih}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · İlerleme Özeti Gönderildi`, ozet: 'Program haftalık özeti yazıp gönderdi; dış alıcılara giden yazıyı 60 dakika içinde Geri Çek ile geri alabilirsiniz.' }); n++; continue; }
    await kartAc(db, { tur: 'İlerleme Özetini Gönder', kategori: 'gorev', baslik: `${d.dosya_no} · İlerleme Özetini Gönder`, ozet: `${g?.govde?.hata ? `Kendiliğinden gönderilemedi: ${String(g.govde.hata).slice(0, 200)} · ` : ''}${d.oncelik} öncelik · ${gunMetni}'ye kadar yat sahibine iletilir; firma adı, fiyat, maliyet ve iç not yer almaz.`, sahipKullanici: d.dosya_sorumlusu_ref, sonZaman: son, oncelik: d.oncelik === 'Yüksek' ? 'Yüksek' : 'Normal', nesneTuru: 'Dosya', nesneKimligi: d.kimlik }); n++;
  }
  return n;
}

/** Dosyanın, sonradan çekilmemiş "çekilemedi" kareleri. */
async function cekilemeyenler(db: Pool, dosya: string) {
  return (await db.query(`SELECT g.cekim_kalemi, g.bolge_kodu, g.cekilemedi_nedeni FROM gorsel_kanit g WHERE g.dosya_ref = $1 AND g.cekilemedi_nedeni IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM gorsel_kanit x WHERE x.dosya_ref = g.dosya_ref AND x.cekim_kalemi = g.cekim_kalemi AND coalesce(x.bolge_kodu, '') = coalesce(g.bolge_kodu, '') AND x.belge_ref IS NOT NULL AND x.olusturma_zamani > g.olusturma_zamani) ORDER BY g.cekim_kalemi`, [dosya])).rows;
}

/**
 * YG-1453: yat karaya alınınca (onaylı çekek randevusunun günü geldi veya Dosya Sorumlusu "yat karada" işaretledi) daha önce çekilemeyen açılar
 * sahadaki Teknik Uzmana, yoksa dosyadaki aktif iş emrinin firma kullanıcılarına hatırlatılır; dosya başına bir kez.
 */
export async function karadaHatirlatIsle(db: Pool): Promise<number> {
  let n = 0;
  const l = (await db.query(`SELECT DISTINCT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.statu = 'Aktif' AND (d.yat_karada IS TRUE OR EXISTS (SELECT 1 FROM tesis_talebi t WHERE t.dosya_ref = d.kimlik AND t.tur = 'Çekek Randevusu' AND t.durum = 'Onaylı' AND t.hedef_tarih <= current_date))`)).rows;
  for (const d of l) {
    const c = await cekilemeyenler(db, d.kimlik); if (!c.length || !(await birKez(db, 'karada-acilar', d.kimlik))) continue;
    let al = (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [d.kimlik])).rows.map((r) => r.kullanici_ref as string);
    if (!al.length) al = (await db.query(`SELECT DISTINCT u.kullanici_ref FROM is_emri e JOIN kurulus_kullanici u ON u.kurulus_ref = e.kurulus_ref WHERE e.dosya_ref = $1 AND e.statu IN ('Aktif', 'Başlangıç Kontrolünde')`, [d.kimlik])).rows.map((r) => r.kullanici_ref as string);
    if (!al.length) continue;
    await bildir(db, { olay: `karada-acilar:${d.kimlik}`, kullanicilar: al, baslik: `${d.dosya_no} · Yat karada: daha önce çekilemeyen açılar`, ozet: c.map((x) => `${x.cekim_kalemi}${x.bolge_kodu ? ` (${x.bolge_kodu})` : ''}`).join(', ').slice(0, 300), oncelik: 'Yüksek' }); n++;
  }
  return n;
}

export function hatirlatmaEkYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // YG-1453: Dosya Sorumlusu yatın karaya alındığını işaretler; hatırlatma hemen çalışır.
  s.post('/dosya/:id/yat-karada', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND dosya_sorumlusu_ref = $2`, [id, o.kullanici])).rowCount) return yok(y);
    await dosyaAlanYaz(b.db, id, { yat_karada: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Karada İşaretlendi', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    const n = await karadaHatirlatIsle(b.db);
    return { hatirlatma: n, cekilemeyen: (await cekilemeyenler(b.db, id)).length };
  });
}

/** TST2-04 kurulum eşitlemesi: Keşif, Teklif veya Onay aşamasındaki dosyalarda açık periyodik "İlerleme Özetini Gönder" kartları Yerine Geçti olur (silme yok; ikinci çalıştırmada 0). */
export async function tst2IlerlemeKartlariEsitle(db: Pool | import('pg').PoolClient): Promise<number> {
  const l = (await db.query(`SELECT k.kimlik FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi WHERE k.tur = 'İlerleme Özetini Gönder' AND k.durum IN ('Bekliyor', 'İade Edildi') AND (d.statu <> 'Aktif' OR coalesce(d.asama, '') NOT IN ('Uygulama', 'Kontrol', 'Teslim'))`)).rows.map((x) => x.kimlik as string);
  return l.length ? kartlariKapat(db, { kimlik: l, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti') : 0;
}
