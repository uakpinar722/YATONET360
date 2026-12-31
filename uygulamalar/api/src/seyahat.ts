import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { sayac } from './sure.js';
import { UUID, sayiGirdi, istanbulYil } from './yat.js';
import { R2 } from './para.js';
import { kayitSahibi } from './ceo_kurali.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * SEY-1 (CEO 09.12.2026): personel seyahat talebi ve rezervasyon takibi.
 * Personel talep açar; birim amiri (yurt dışında ayrıca GMY) onaylar; İdari İşler rezervasyonu yapar, belgesini yükler ve personele bildirir;
 * yolculuktan sonra personel masraf fişlerini talebe bağlayıp talebi tamamlar; tahmini ile gerçekleşen karşılaştırılır.
 * 500 km üzeri yolculukta uçak (ekonomi), altında karayolu kuralı (YG-237, YG-2249) ve masraf sınırları (YG-921) burada da geçerlidir.
 */
type Db = Pool | PoolClient;
const IDARI = ['İdari İşler Uzmanı'];
const TUM_GORUR = [...IDARI, 'Genel Müdür Yardımcısı', 'CEO'];
const GMY = 'Genel Müdür Yardımcısı';
const ULASIM = ['Uçak (Ekonomi)', 'Karayolu (Otobüs)', 'Tren', 'Araç Kiralama', 'Özel Araç', 'Deniz Yolu', 'Gerekmez'];
const REZ_TUR = ['Ulaşım', 'Konaklama', 'Araç Kiralama'];
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const bugun = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
const tr = (d: string) => d.split('-').reverse().join('.');

async function roller(db: Db, k: string): Promise<string[]> {
  return (await db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((x) => x.rol_adi as string);
}
/** Seyahatin sahibi personel, İdari İşler, GMY ve CEO görür; onay makamı talebi kendi iş kartından görür. */
async function gorur(db: Db, k: string, t: { personel_ref: string }): Promise<boolean> {
  return t.personel_ref === k || (await roller(db, k)).some((r) => TUM_GORUR.includes(r));
}

/** YG-237, YG-2249: mesafe girilmişse 500 km üzeri uçak (ekonomi), 500 km ve altı karayolu; bu iki türden yanlış olanı seçilemez. */
export function ulasimKurali(mesafeKm: number | null | undefined, ulasim: string): string | null {
  if (!(Number(mesafeKm) > 0)) return null;
  if (Number(mesafeKm) > 500 && ulasim === 'Karayolu (Otobüs)') return '500 km üzeri yolculukta ulaşım türü Uçak (Ekonomi) olmalıdır.';
  if (Number(mesafeKm) <= 500 && ulasim === 'Uçak (Ekonomi)') return '500 km ve altı yolculukta ulaşım türü Karayolu (Otobüs) olmalıdır.';
  return null;
}

/** Tahmini tutar: ulaşım tahmini + gece × konaklama sınırı + gün × (yurt içinde yemek sınırı, yurt dışında günlük harcırah). Sınır tanımlı değilse o kalem eklenmez. */
export async function seyahatTahmini(db: Db, g: { ulasimEur: number; gece: number; gun: number; yurtDisi: boolean }): Promise<number> {
  const p = async (kod: string, tablo = 'sistem_parametresi') => { const r = (await db.query(`SELECT deger FROM ${tablo} WHERE kod = $1`, [kod])).rows[0]; return r && r.deger !== null ? Number(r.deger) : 0; };
  const konaklama = await p('masraf_konaklama_eur');
  const gunluk = g.yurtDisi ? await p('harcirah_gunluk_eur', 'ik_parametresi') : await p('masraf_yemek_eur');
  return R2(Math.max(0, g.ulasimEur) + g.gece * konaklama + g.gun * gunluk);
}

belgeBagiKaydet('Seyahat', async (db, k, id) => {
  if (!UUID.test(id)) return 'yok';
  const t = (await db.query(`SELECT personel_ref FROM seyahat_talebi WHERE kimlik = $1`, [id])).rows[0];
  if (!t) return 'yok';
  return (await gorur(db, k, t)) ? 'tamam' : 'yetkisiz';
});

kapanisKaydet('Seyahat Talebi', async (c, k, karar) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return;
  const t = (await c.query(`SELECT kimlik, talep_no, personel_ref, varis, gidis_tarihi::text gidis FROM seyahat_talebi WHERE kimlik = $1 AND durum = 'Onayda'`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE seyahat_talebi SET durum = 'Rezervasyonda', guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
    await kartAc(c, { tur: 'Seyahat Rezervasyonu', kategori: 'gorev', baslik: `${t.talep_no} · ${t.varis} · ${tr(t.gidis)}`, ozet: 'Seyahat talebi onaylandı; ulaşım ve konaklama rezervasyonunu yapıp belgesini yükleyiniz.', sahipRol: await rolId(c, IDARI[0]!), sonZaman: new Date(Date.now() + 8 * 3_600_000), nesneTuru: 'Seyahat Talebi', nesneKimligi: t.kimlik });
    await bildir(c, { olay: `seyahat-onay:${t.kimlik}`, kullanicilar: [t.personel_ref], baslik: `${t.talep_no} Seyahat Talebiniz Onaylandı`, ozet: 'Rezervasyon İdari İşlerce yapılacaktır.' });
  } else {
    await c.query(`UPDATE seyahat_talebi SET durum = 'Reddedildi', guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
    await bildir(c, { olay: `seyahat-ret:${t.kimlik}`, kullanicilar: [t.personel_ref], baslik: `${t.talep_no} Seyahat Talebiniz Onaylanmadı`, ozet: 'Gerekçe iş kartında yer almaktadır; gerekirse yeni talep açabilirsiniz.' });
  }
});

export function seyahatYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Seyahat talebi bulunamadı veya erişim yetkiniz yok.' });
  const getir = async (id: string) => (UUID.test(id) ? (await b.db.query(`SELECT *, gidis_tarihi::text gidis, donus_tarihi::text donus FROM seyahat_talebi WHERE kimlik = $1`, [id])).rows[0] : undefined);
  const idariMi = async (k: string) => (await roller(b.db, k)).some((r) => IDARI.includes(r));
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); } };

  s.get('/seyahat', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const r = await roller(b.db, o.kullanici); const tum = r.some((x) => TUM_GORUR.includes(x));
    const talepler = (await b.db.query(`SELECT t.kimlik, t.talep_no, t.cikis, t.duraklar, t.varis, t.gidis_tarihi::text gidis, t.donus_tarihi::text donus, t.yurt_disi, t.ulasim_turu, t.konaklama_gece, t.tahmini_eur, t.gerceklesen_eur, t.durum,
        h.ad_soyad personel, t.personel_ref = $1 benim, (SELECT count(*)::int FROM seyahat_rezervasyonu z WHERE z.talep_ref = t.kimlik AND z.durum = 'Geçerli') rezervasyon
      FROM seyahat_talebi t JOIN kullanici_hesabi h ON h.kimlik = t.personel_ref WHERE t.personel_ref = $1 OR $2 ORDER BY t.gidis_tarihi DESC LIMIT 300`, [o.kullanici, tum])).rows;
    return { idari: r.some((x) => IDARI.includes(x)), ulasimTurleri: ULASIM, rezervasyonTurleri: REZ_TUR, talepler };
  });

  s.get('/seyahat/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id);
    if (!t || !(await gorur(b.db, o.kullanici, t))) return yok(y);
    const rez = (await b.db.query(`SELECT kimlik, tur, saglayici, rezervasyon_no, baslangic, bitis, tutar_eur, belge_ref, durum, degisiklik_gerekcesi FROM seyahat_rezervasyonu WHERE talep_ref = $1 ORDER BY olusturma_zamani`, [t.kimlik])).rows;
    const masraf = (await b.db.query(`SELECT f.kimlik, CASE WHEN f.masraf_turu = 'Diğer' AND f.masraf_turu_diger IS NOT NULL THEN 'Diğer: ' || f.masraf_turu_diger ELSE f.masraf_turu END masraf_turu, f.fis_tarihi::text, f.odenecek_eur, f.durum FROM seyahat_masrafi m JOIN personel_masraf_fisi f ON f.kimlik = m.masraf_ref WHERE m.talep_ref = $1 ORDER BY f.fis_tarihi`, [t.kimlik])).rows;
    // Personelin bu seyahate bağlayabileceği kendi fişleri (seyahat tarihleri ± 1 gün, başka seyahate bağlı olmayan, reddedilmemiş).
    const adaylar = t.personel_ref === o.kullanici ? (await b.db.query(`SELECT f.kimlik, CASE WHEN f.masraf_turu = 'Diğer' AND f.masraf_turu_diger IS NOT NULL THEN 'Diğer: ' || f.masraf_turu_diger ELSE f.masraf_turu END masraf_turu, f.fis_tarihi::text, f.odenecek_eur FROM personel_masraf_fisi f WHERE f.personel_ref = $1 AND f.durum <> 'Reddedildi' AND f.fis_tarihi BETWEEN $2::date - 1 AND $3::date + 1 AND NOT EXISTS (SELECT 1 FROM seyahat_masrafi m WHERE m.masraf_ref = f.kimlik) ORDER BY f.fis_tarihi`, [o.kullanici, t.gidis, t.donus])).rows : [];
    return { talep: t, rezervasyonlar: rez, masraflar: masraf, adayMasraflar: adaylar, benim: t.personel_ref === o.kullanici, idari: await idariMi(o.kullanici) };
  });

  s.post('/seyahat', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const g = (i.body ?? {}) as { gecisTl?: number; duraklar?: unknown; cikis?: string; varis?: string; gidis?: string; donus?: string; mesafeKm?: number; ulasim?: string; konaklamaGece?: number; gerekce?: string; dosya?: string; yurtDisi?: boolean; ulasimTahminiEur?: number; adina?: string };
    const ks = await kayitSahibi(b.db, o.kullanici, g.adina, y); if (!ks) return y; const kisi = ks.kisi; // CEO-1: CEO Asistanı "CEO adına" girer, CEO onaylar
    if (!g.cikis?.trim() || !g.varis?.trim() || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Çıkış yeri, varış yeri ve gerekçe zorunludur.' });
    // CEO 15.12.2026: çıkış ile varış arasında en çok 8 ara durak.
    const duraklar = Array.isArray(g.duraklar) ? g.duraklar.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
    if (duraklar.length > 8 || duraklar.some((x) => x.length > 150)) return y.code(400).send({ hata: 'En çok 8 ara durak girilebilir.' });
    // DNT-104: km ve geçiş ücreti sunucudaki rota hesabıyla (yurt dışında hesaplanmaz; km elle).
    const rk = g.yurtDisi ? { km: Number(g.mesafeKm) > 0 && sayiGirdi(g.mesafeKm) ? Number(g.mesafeKm) : null, gecisTl: null } : await (await import('./rota.js')).rotaKaydi(b.db, [g.cikis!, ...duraklar, g.varis!], g.mesafeKm);
    if (!TARIH.test(g.gidis ?? '') || !TARIH.test(g.donus ?? '') || g.donus! < g.gidis!) return y.code(400).send({ hata: 'Gidiş ve dönüş tarihlerini geçerli aralıkla giriniz.' });
    if (g.gidis! < bugun()) return y.code(409).send({ hata: 'Seyahat talebi yolculuktan önce açılır; geçmiş tarihli yolculuk masraf fişiyle bildirilir.' });
    if (!ULASIM.includes(g.ulasim ?? '')) return y.code(400).send({ hata: 'Ulaşım türünü seçiniz.' });
    const ku = ulasimKurali(g.mesafeKm, g.ulasim!); if (ku) return y.code(409).send({ hata: ku });
    const gece = Math.max(0, Math.floor(Number(g.konaklamaGece ?? 0)));
    const gun = Math.round((new Date(g.donus!).getTime() - new Date(g.gidis!).getTime()) / 86_400_000) + 1;
    if (gece > gun) return y.code(400).send({ hata: 'Konaklama gecesi seyahat gününden fazla olamaz.' });
    if (g.dosya && (!UUID.test(g.dosya) || !(await dosyaErisimi(b.db, kisi, g.dosya)))) return y.code(400).send({ hata: 'Bağlanacak dosya bulunamadı veya erişim yetkiniz yok.' });
    const tahmini = await seyahatTahmini(b.db, { ulasimEur: Number(g.ulasimTahminiEur ?? 0), gece, gun, yurtDisi: Boolean(g.yurtDisi) });
    const r = await islem(async (c) => {
      const yil = istanbulYil(); const no = `LGM-SY-${yil}-${String(await sayac(c, `seyahat:${yil}`)).padStart(4, '0')}`;
      const t = (await c.query(`INSERT INTO seyahat_talebi (talep_no, personel_ref, dosya_ref, yurt_disi, cikis, varis, gidis_tarihi, donus_tarihi, mesafe_km, ulasim_turu, konaklama_gece, gerekce, tahmini_eur, duraklar, gecis_tl) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING kimlik`,
        [no, kisi, g.dosya ?? null, Boolean(g.yurtDisi), g.cikis!.trim(), g.varis!.trim(), g.gidis, g.donus, rk.km, g.ulasim, gece, g.gerekce!.trim(), tahmini, duraklar, rk.gecisTl])).rows[0];
      // Birim amiri zinciri (idari talepteki ihtiyaç zinciriyle aynı); yurt dışında GMY son makamdır.
      const zincir = await (await import('./idari_talep.js')).ihtiyacZinciri(c, kisi);
      const gmy = await rolId(c, GMY); if (g.yurtDisi && zincir[zincir.length - 1] !== gmy && zincir[zincir.length - 1] !== await rolId(c, 'CEO')) zincir.push(gmy);
      await kartAc(c, { tur: 'Seyahat Talebi', baslik: `${no} · ${g.varis!.trim()} · ${tr(g.gidis!)}–${tr(g.donus!)}`, ozet: `${g.ulasim}${gece ? ` · ${gece} gece konaklama` : ''} · Tahmini ${tahmini.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} EUR · ${g.gerekce!.trim().slice(0, 120)}`, hazirlayan: o.kullanici, zincir, nesneTuru: 'Seyahat Talebi', nesneKimligi: t.kimlik, tutar: tahmini });
      return { kimlik: t.kimlik as string, talepNo: no };
    });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Seyahat Talebi Açıldı', nesneTuru: 'Seyahat Talebi', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { ...r, tahmini, durum: 'Onayda', uyari: g.ulasim === 'Özel Araç' ? 'Km bedeli için yolculuk günlerinin özel araç kullanımı ayrıca onaylanmalıdır (Saha Koordinatörü hariç).' : undefined };
  });

  s.post('/seyahat/:id/rezervasyon', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id);
    if (!t || !(await gorur(b.db, o.kullanici, t))) return yok(y);
    if (!(await idariMi(o.kullanici))) return y.code(403).send({ hata: 'Rezervasyonu İdari İşler kaydeder.' });
    if (!['Rezervasyonda', 'Rezerve Edildi'].includes(t.durum)) return y.code(409).send({ hata: 'Rezervasyon yalnız onaylanmış seyahat talebine kaydedilir.' });
    const g = (i.body ?? {}) as { tur?: string; saglayici?: string; rezervasyonNo?: string; baslangic?: string; bitis?: string; tutar?: number; belge?: string; degistirilen?: string; gerekce?: string };
    if (!REZ_TUR.includes(g.tur ?? '') || !g.saglayici?.trim() || !g.rezervasyonNo?.trim() || !g.baslangic || Number.isNaN(Date.parse(g.baslangic)) || !(sayiGirdi(g.tutar) && Number(g.tutar) >= 0) || g.tutar === undefined) return y.code(400).send({ hata: 'Tür, sağlayıcı, rezervasyon numarası, başlangıç ve tutar (EUR) zorunludur.' });
    if (g.belge && !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Seyahat' AND bag_kimligi = $2`, [g.belge, t.kimlik])).rowCount) return y.code(400).send({ hata: 'Rezervasyon belgesini bu seyahat talebine yükleyiniz.' });
    if (g.degistirilen && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Değişiklik gerekçesi zorunludur.' });
    return islem(async (c) => {
      if (g.degistirilen) {
        const d = await c.query(`UPDATE seyahat_rezervasyonu SET durum = 'Değiştirildi', degisiklik_gerekcesi = $3, guncelleme_zamani = now() WHERE kimlik = $1 AND talep_ref = $2 AND durum = 'Geçerli'`, [g.degistirilen, t.kimlik, g.gerekce!.trim()]);
        if (!d.rowCount) throw Object.assign(new Error('Değiştirilecek geçerli rezervasyon bulunamadı.'), { statusCode: 409 });
      }
      const r = (await c.query(`INSERT INTO seyahat_rezervasyonu (talep_ref, tur, saglayici, rezervasyon_no, baslangic, bitis, tutar_eur, belge_ref, onceki_ref, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`,
        [t.kimlik, g.tur, g.saglayici!.trim(), g.rezervasyonNo!.trim(), g.baslangic, g.bitis || null, R2(Number(g.tutar)), g.belge ?? null, g.degistirilen ?? null, o.kullanici])).rows[0];
      if (g.degistirilen && t.durum === 'Rezerve Edildi') await bildir(c, { olay: `seyahat-degisiklik:${r.kimlik}`, kullanicilar: [t.personel_ref], baslik: `${t.talep_no} Rezervasyon Değişti`, ozet: `${g.tur}: ${g.saglayici!.trim()} · ${g.rezervasyonNo!.trim()} · ${g.gerekce!.trim()}` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: g.degistirilen ? 'Seyahat Rezervasyonu Değiştirildi' : 'Seyahat Rezervasyonu Kaydedildi', nesneTuru: 'Seyahat Talebi', nesneKimligi: t.kimlik, yeni: { tur: g.tur, no: g.rezervasyonNo!.trim(), tutar: Number(g.tutar) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: r.kimlik };
    });
  });

  s.post('/seyahat/:id/rezervasyon-tamam', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id);
    if (!t || !(await gorur(b.db, o.kullanici, t))) return yok(y);
    if (!(await idariMi(o.kullanici))) return y.code(403).send({ hata: 'Rezervasyonu İdari İşler tamamlar.' });
    if (t.durum !== 'Rezervasyonda') return y.code(409).send({ hata: 'Talep rezervasyon aşamasında değildir.' });
    const rez = (await b.db.query(`SELECT tur, saglayici, rezervasyon_no, baslangic FROM seyahat_rezervasyonu WHERE talep_ref = $1 AND durum = 'Geçerli' ORDER BY baslangic`, [t.kimlik])).rows;
    if (!rez.length && (t.ulasim_turu !== 'Gerekmez' && t.ulasim_turu !== 'Özel Araç' || t.konaklama_gece > 0)) return y.code(409).send({ hata: 'Tamamlamadan önce en az bir rezervasyon kaydediniz.' });
    return islem(async (c) => {
      await c.query(`UPDATE seyahat_talebi SET durum = 'Rezerve Edildi', guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
      await kartlariKapat(c, { tur: 'Seyahat Rezervasyonu', nesne: t.kimlik, acik: true });
      const ozet = rez.map((x) => `${x.tur}: ${x.saglayici} · ${x.rezervasyon_no} · ${new Date(x.baslangic).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' })}`).join('\n') || 'Rezervasyon gerekmedi.';
      await bildir(c, { olay: `seyahat-rezerve:${t.kimlik}`, kullanicilar: [t.personel_ref], baslik: `${t.talep_no} Rezervasyonlarınız Hazır`, ozet, eposta: true });
      return { durum: 'Rezerve Edildi' };
    });
  });

  s.post('/seyahat-rezervasyon/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id) || !(await idariMi(o.kullanici))) return y.code(403).send({ hata: 'Rezervasyon iptalini İdari İşler kaydeder.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İptal gerekçesi zorunludur.' });
    const r = await b.db.query(`UPDATE seyahat_rezervasyonu SET durum = 'İptal', degisiklik_gerekcesi = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND durum = 'Geçerli' RETURNING talep_ref`, [id, g.gerekce.trim()]);
    if (!r.rowCount) return y.code(409).send({ hata: 'İptal edilecek geçerli rezervasyon bulunamadı.' });
    if (!(await b.db.query(`SELECT 1 FROM seyahat_rezervasyonu WHERE talep_ref = $1 AND durum = 'Geçerli'`, [r.rows[0].talep_ref])).rowCount) await kartlariKapat(b.db, { tur: 'Seyahat Rezervasyon İptali', nesne: r.rows[0].talep_ref, acik: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Seyahat Rezervasyonu İptal', nesneTuru: 'Seyahat Talebi', nesneKimligi: r.rows[0].talep_ref, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'İptal' };
  });

  // Personel yolculuktan önce vazgeçer; onaydaki kart geri çekilir, geçerli rezervasyon varsa iptali İdari İşlere görev olarak düşer.
  s.post('/seyahat/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id); const g = (i.body ?? {}) as { gerekce?: string };
    if (!t || !(await gorur(b.db, o.kullanici, t))) return yok(y);
    if (t.personel_ref !== o.kullanici && !(await idariMi(o.kullanici))) return y.code(403).send({ hata: 'Seyahati talep eden personel veya İdari İşler iptal eder.' });
    if (!['Onayda', 'Rezervasyonda', 'Rezerve Edildi'].includes(t.durum)) return y.code(409).send({ hata: 'Bu talep iptal edilemez.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'İptal gerekçesi zorunludur.' });
    return islem(async (c) => {
      await c.query(`UPDATE seyahat_talebi SET durum = 'İptal', iptal_gerekcesi = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [t.kimlik, g.gerekce!.trim()]);
      await kartlariKapat(c, { tur: 'Seyahat Talebi', nesne: t.kimlik, acik: true }, 'Geri Çekildi');
      await kartlariKapat(c, { tur: 'Seyahat Rezervasyonu', nesne: t.kimlik, acik: true }, 'Geri Çekildi');
      const n = Number((await c.query(`SELECT count(*) n FROM seyahat_rezervasyonu WHERE talep_ref = $1 AND durum = 'Geçerli'`, [t.kimlik])).rows[0].n);
      if (n) await kartAc(c, { tur: 'Seyahat Rezervasyon İptali', kategori: 'gorev', baslik: `${t.talep_no} · ${n} Rezervasyonu İptal Ediniz`, ozet: `Seyahat iptal edildi: ${g.gerekce!.trim().slice(0, 150)}`, sahipRol: await rolId(c, IDARI[0]!), sonZaman: new Date(Date.now() + 4 * 3_600_000), nesneTuru: 'Seyahat Talebi', nesneKimligi: t.kimlik });
      return { durum: 'İptal', iptalEdilecekRezervasyon: n };
    });
  });

  s.post('/seyahat/:id/masraf', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id); const g = (i.body ?? {}) as { masraf?: string };
    if (!t || t.personel_ref !== o.kullanici) return yok(y);
    if (!['Rezerve Edildi', 'Rezervasyonda'].includes(t.durum)) return y.code(409).send({ hata: 'Masraf yalnız onaylı ve tamamlanmamış seyahate bağlanır.' });
    const f = UUID.test(g.masraf ?? '') ? (await b.db.query(`SELECT kimlik, fis_tarihi::text fis FROM personel_masraf_fisi WHERE kimlik = $1 AND personel_ref = $2 AND durum <> 'Reddedildi'`, [g.masraf, o.kullanici])).rows[0] : undefined;
    if (!f) return y.code(400).send({ hata: 'Kendi masraf fişinizi seçiniz.' });
    const bas = new Date(new Date(t.gidis).getTime() - 86_400_000).toISOString().slice(0, 10); const son = new Date(new Date(t.donus).getTime() + 86_400_000).toISOString().slice(0, 10);
    if (f.fis < bas || f.fis > son) return y.code(409).send({ hata: 'Fiş tarihi seyahat tarihleri içinde (bir gün önce veya sonra dahil) olmalıdır.' });
    const r = await b.db.query(`INSERT INTO seyahat_masrafi (talep_ref, masraf_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [t.kimlik, f.kimlik]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu fiş bir seyahate bağlıdır.' });
    return { tamam: true };
  });

  s.post('/seyahat/:id/tamamla', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await getir((i.params as { id: string }).id);
    if (!t || t.personel_ref !== o.kullanici) return yok(y);
    if (t.durum !== 'Rezerve Edildi') return y.code(409).send({ hata: 'Seyahat rezervasyonları tamamlandıktan sonra kapatılır.' });
    if (t.donus > bugun()) return y.code(409).send({ hata: 'Seyahat dönüş tarihinden sonra tamamlanır.' });
    const rez = Number((await b.db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM seyahat_rezervasyonu WHERE talep_ref = $1 AND durum = 'Geçerli'`, [t.kimlik])).rows[0].t);
    const msr = Number((await b.db.query(`SELECT coalesce(sum(f.odenecek_eur), 0) t FROM seyahat_masrafi m JOIN personel_masraf_fisi f ON f.kimlik = m.masraf_ref WHERE m.talep_ref = $1 AND f.durum <> 'Reddedildi'`, [t.kimlik])).rows[0].t);
    const gercek = R2(rez + msr);
    if (!((await b.db.query(`UPDATE seyahat_talebi SET durum = 'Tamamlandı', gerceklesen_eur = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND durum = 'Rezerve Edildi'`, [t.kimlik, gercek]))).rowCount) return y.code(409).send({ hata: 'Seyahat kapatılmıştır.' }); /* DNT-30 */
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Seyahat Tamamlandı', nesneTuru: 'Seyahat Talebi', nesneKimligi: t.kimlik, yeni: { tahmini: Number(t.tahmini_eur), gerceklesen: gercek }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Tamamlandı', tahmini: Number(t.tahmini_eur), rezervasyon: R2(rez), masraf: R2(msr), gerceklesen: gercek, fark: R2(gercek - Number(t.tahmini_eur)) };
  });
}
