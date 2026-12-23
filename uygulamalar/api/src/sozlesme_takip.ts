import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartTamamla } from './is_motoru.js';
import { rolId } from './ihbar.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/** YG-208: kurumsal Ek-2'deki güvenli elektronik imza özel hükmünün sözleşme kaydındaki karşılığı. */
export const E_IMZA_HUKMU = 'Güvenli elektronik imza (Ek-2 özel hükmü)';

type Db = Pool | PoolClient;
const HUD = 'Hukuk, Risk ve Uyum Direktörü';
const GMY = 'Genel Müdür Yardımcısı'; // CEO 09.12.2026: GMY tüm sözleşmeleri görür, belge yükler ve karar verir

/**
 * CEO 09.12.2026: sözleşmede verilen her kararın (kayıt, yürürlük, ek, yenileme/fesih, parametre) bilgisi kim verirse versin
 * (sözleşme sahibi rol, Hukuk, Risk ve Uyum Direktörü, GMY, CEO) hem GMY'ye hem CEO'ya bildirim olarak gider; kararı veren kendisine bildirim almaz. Onay beklenmez.
 */
export async function sozlesmeKarariBildir(db: Db, kullanici: string, sozlesme: string, eylem: string): Promise<void> {
  const kime = [...new Set([...(await rolSahipleri(db, await rolId(db, 'CEO'))), ...(await rolSahipleri(db, await rolId(db, GMY)))])].filter((x) => x !== kullanici);
  if (!kime.length) return;
  const s = (await db.query(`SELECT s.sozlesme_turu, coalesce(k.ticari_unvan, t.unvan_ad_soyad, s.taraf_adi) taraf FROM sozlesme_kaydi s LEFT JOIN kurulus k ON k.kimlik = s.kurulus_ref LEFT JOIN taraf t ON t.kimlik = s.taraf_ref WHERE s.kimlik = $1`, [sozlesme])).rows[0];
  const rol = (await db.query(`SELECT string_agg(r.rol_adi, ', ' ORDER BY r.rol_adi) r FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows[0]?.r ?? '---';
  await bildir(db, { olay: `sozlesme-karar:${sozlesme}:${eylem}:${Date.now()}`, kullanicilar: kime, baslik: `Sözleşme Kararı: ${eylem}`, ozet: `${s?.sozlesme_turu ?? 'Sözleşme'} · ${s?.taraf ?? '---'} · Karar veren: ${rol}` });
}
const IMZA = ['Güvenli Elektronik İmza', 'Islak İmza'];

/** BLG-1: imzalı nüsha ve sözleşme ekleri (PDF, Word, Excel, görsel) sözleşme kaydına bağlanır; sözleşmeyi gören rol (sahip rol, HUD, CEO) yükler ve görür. */
belgeBagiKaydet('Sözleşme', async (db, k, id, amac) => {
  if (!UUID.test(id)) return 'yok';
  const s = (await db.query(`SELECT sozlesme_sahibi_rolu FROM sozlesme_kaydi WHERE kimlik = $1`, [id])).rows[0];
  if (!s) return 'yok';
  const r = (await db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((x) => x.rol_adi as string);
  if (r.includes(HUD) || r.includes('CEO') || (s.sozlesme_sahibi_rolu && r.includes(s.sozlesme_sahibi_rolu))) return 'tamam';
  void amac; return r.includes(GMY) ? 'tamam' : 'yetkisiz';
});
const KARAR = ['Yenileme', 'Fesih', 'Yeniden Görüşme'];

/** YG-614: Sözleşme Sahibi rolü sözleşme türünden önerilir (LST_SOZLESME_TURU açıklaması). */
export async function sahipOnerisi(db: Db, tur: string): Promise<string | null> {
  const r = (await db.query(`SELECT aciklama FROM deger_listesi WHERE liste_kodu = 'LST_SOZLESME_TURU' AND deger = $1`, [tur])).rows[0];
  return r ? (/Sözleşme Sahibi:\s*(.+)$/.exec(r.aciklama ?? '')?.[1]?.trim() ?? null) : null;
}

/** Bitiş tarihi geçen sözleşme: Yenileme kararı ya da otomatik yenileme hükmüyle süre uzar; aksi hâlde Sona Erdi. Karar kaydedilmeden uzayan kayıt işaretlenir. */
export async function sozlesmeYenilemeIsle(db: Pool, simdi = new Date()): Promise<number> {
  const bugun = new Date(simdi.getTime() + 3 * 3_600_000).toISOString().slice(0, 10); let n = 0;
  for (const s of (await db.query(`SELECT * FROM sozlesme_kaydi WHERE durum = 'Yürürlükte' AND bitis IS NOT NULL AND bitis < $1`, [bugun])).rows) {
    const uzat = s.yenileme_karari === 'Yenileme' || (s.otomatik_yenileme && s.yenileme_karari !== 'Fesih');
    if (uzat) {
      await db.query(`UPDATE sozlesme_kaydi SET bitis = (bitis + make_interval(months => coalesce(yenileme_suresi_ay, 12)))::date, kendiliginden_yenilendi = (yenileme_karari IS NULL),
        fesih_bildirim_son = CASE WHEN fesih_bildirim_gun IS NULL THEN NULL ELSE ((bitis + make_interval(months => coalesce(yenileme_suresi_ay, 12)))::date - fesih_bildirim_gun) END, yenileme_karari = NULL, karar_tarihi = NULL WHERE kimlik = $1`, [s.kimlik]);
    } else await db.query(`UPDATE sozlesme_kaydi SET durum = 'Sona Erdi' WHERE kimlik = $1`, [s.kimlik]);
    const kime = s.sozlesme_sahibi_ref ? [s.sozlesme_sahibi_ref] : await rolSahipleri(db, await rolId(db, s.sozlesme_sahibi_rolu ?? HUD));
    if (kime.length && await birKez(db, 'sozlesme_donem', `${s.kimlik}:${s.bitis instanceof Date ? s.bitis.toISOString().slice(0, 10) : s.bitis}`))
      await bildir(db, { olay: `sozlesme_donem:${s.kimlik}`, kullanicilar: kime, baslik: uzat ? 'Sözleşme Yenilendi' : 'Sözleşme Sona Erdi', ozet: `${s.sozlesme_turu} · ${uzat ? (s.yenileme_karari ? 'Yenileme kararıyla' : 'Karar kaydedilmediği için otomatik yenileme hükmüyle') : 'Devam eden yükümlülükleri kaydınıza işleyiniz.'}` });
    n++;
  }
  return n;
}

export function sozlesmeTakipYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);
  const sahipRolleri = async () => (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_SOZLESME_SAHIBI'`)).rows.map((r) => r.deger as string);
  /** Hukuk, Risk ve Uyum Direktörü ve CEO tümünü; Sözleşme Sahibi rolündeki kişi kendi türlerini görür. */
  const gorur = async (k: string, sahipRol: string | null) => { const r = await roller(k); return r.includes(HUD) || r.includes('CEO') || r.includes(GMY) || (sahipRol !== null && r.includes(sahipRol)); };

  s.get('/sozlesme-turleri', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const l = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_SOZLESME_TURU' ORDER BY sira, deger`)).rows.map((r) => r.deger as string);
    return Promise.all(l.map(async (tur) => ({ tur, sahip: await sahipOnerisi(b.db, tur) })));
  });
  s.get('/sozlesme-takip', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const r = await roller(o.kullanici); const tum = r.includes(HUD) || r.includes('CEO') || r.includes(GMY);
    if (!tum && !(await sahipRolleri()).some((x) => r.includes(x))) return yok(y);
    const { rows } = await b.db.query(`SELECT s.kimlik, s.sozlesme_no, s.sozlesme_turu, coalesce(k.ticari_unvan, t.unvan_ad_soyad, s.taraf_adi) taraf, s.sozlesme_sahibi_rolu, s.yururluk::text, s.bitis::text, s.otomatik_yenileme, s.fesih_bildirim_son::text,
        s.durum, s.imzali_nusha_ref IS NOT NULL imzali, s.imza_turu, s.kurumsal_kanal, s.yetkili_kisiler, s.yenileme_karari, s.kendiliginden_yenilendi, cardinality(s.ekler) ek_sayisi, s.parametreler
      FROM sozlesme_kaydi s LEFT JOIN kurulus k ON k.kimlik = s.kurulus_ref LEFT JOIN taraf t ON t.kimlik = s.taraf_ref
      WHERE $1 OR s.sozlesme_sahibi_rolu = ANY($2::text[]) ORDER BY s.durum DESC, s.bitis NULLS LAST`, [tum, r]);
    const yonetir = r.includes(HUD) || r.includes('CEO') || r.includes(GMY);
    const kayitAcar = yonetir || (await sahipRolleri()).some((x) => r.includes(x));
    return { tum, kayitAcar, kayitlar: rows.map((x) => ({ ...x, duzenler: yonetir || r.includes(x.sozlesme_sahibi_rolu) })) };
  });
  s.post('/sozlesme-takip', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; kurulus?: string; taraf?: string; tarafAdi?: string; sahipRol?: string; yururluk?: string; bitis?: string; otomatikYenileme?: boolean; yenilemeAy?: number; fesihGun?: number; kanal?: string; yetkililer?: string; ekler?: string[] };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const oneri = g.tur ? await sahipOnerisi(b.db, g.tur) : null;
    if (!g.tur || !oneri) return y.code(400).send({ hata: 'Sözleşme türünü seçiniz.' });
    const sahip = g.sahipRol || oneri;
    if (!(await sahipRolleri()).includes(sahip)) return y.code(400).send({ hata: 'Sözleşme Sahibi rolü listede yok.' });
    if (!(await gorur(o.kullanici, sahip))) return y.code(403).send({ hata: 'Sözleşmeyi Sözleşme Sahibi rolü veya Hukuk, Risk ve Uyum Direktörü kaydeder.' });
    const tarafSayi = [g.kurulus, g.taraf, g.tarafAdi?.trim()].filter(Boolean).length;
    if (tarafSayi !== 1 || (g.kurulus && !UUID.test(g.kurulus)) || (g.taraf && !UUID.test(g.taraf))) return y.code(400).send({ hata: 'Karşı tarafı tek olarak seçiniz.' });
    if (!g.yururluk || !/^\d{4}-\d{2}-\d{2}$/.test(g.yururluk)) return y.code(400).send({ hata: 'Yürürlük tarihi zorunludur.' });
    if (g.bitis && g.bitis < g.yururluk) return y.code(400).send({ hata: 'Bitiş tarihini yürürlük tarihinden sonra seçmenizi rica ederiz.' });
    if ((g.bitis || g.otomatikYenileme) && !(Number(g.fesihGun) > 0)) return y.code(400).send({ hata: 'Bitiş tarihli veya otomatik yenilemeli sözleşmede fesih bildirim süresi (gün) zorunludur.' });
    if (g.otomatikYenileme && !g.bitis) return y.code(400).send({ hata: 'Otomatik yenilemede bitiş tarihi zorunludur.' });
    if (!g.kanal?.trim() || !g.yetkililer?.trim()) return y.code(400).send({ hata: 'Kurumsal kanal ve karşı tarafın yetkili kişi listesi zorunludur.' });
    const ekler = (g.ekler ?? []).filter((x) => UUID.test(x));
    const r = (await b.db.query(`INSERT INTO sozlesme_kaydi (kurulus_ref, taraf_ref, taraf_adi, sozlesme_turu, sozlesme_sahibi_rolu, yururluk, bitis, otomatik_yenileme, yenileme_suresi_ay, fesih_bildirim_gun, fesih_bildirim_son, kurumsal_kanal, yetkili_kisiler, ekler, kaydeden_ref)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, CASE WHEN $7::date IS NULL OR $10::int IS NULL THEN NULL ELSE $7::date - $10::int END, $11,$12,$13,$14) RETURNING kimlik`,
      [g.kurulus ?? null, g.taraf ?? null, g.tarafAdi?.trim() || null, g.tur, sahip, g.yururluk, g.bitis || null, Boolean(g.otomatikYenileme), g.otomatikYenileme ? Number(g.yenilemeAy) || 12 : null, Number(g.fesihGun) || null, g.kanal.trim(), g.yetkililer.trim(), ekler, o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sözleşme Kaydı Açıldı', nesneTuru: 'Sözleşme', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    await sozlesmeKarariBildir(b.db, o.kullanici, r.kimlik, 'Kayıt Açıldı');
    return { kimlik: r.kimlik, sahipRol: sahip };
  });
  // İmzalı nüsha (güvenli elektronik veya ıslak imzalı) yüklenmeden sözleşme Yürürlükte olmaz.
  // YG-733: [●] alanları (ad–değer) ve SLA gibi tablolar (sütunlar ve satırlar) sözleşme kaydında parametre olarak tutulur; önceki değer değişiklik izindedir.
  s.post('/sozlesme-takip/:id/parametre', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { alanlar?: { ad?: string; deger?: string }[]; tablolar?: { ad?: string; sutunlar?: string[]; satirlar?: string[][] }[] };
    if (!UUID.test(id)) return yok(y);
    const s2 = (await b.db.query(`SELECT sozlesme_sahibi_rolu, durum FROM sozlesme_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!s2 || !(await gorur(o.kullanici, s2.sozlesme_sahibi_rolu))) return yok(y);
    if (s2.durum === 'Sona Erdi') return y.code(409).send({ hata: 'Sona eren sözleşmenin parametreleri değiştirilemez.' });
    const metin = (x: unknown, n = 500) => String(x ?? '').trim().slice(0, n);
    const alanlar = (g.alanlar ?? []).map((a) => ({ ad: metin(a.ad, 120), deger: metin(a.deger) }));
    const tablolar = (g.tablolar ?? []).map((t) => { const sutunlar = (t.sutunlar ?? []).map((x) => metin(x, 80)).filter(Boolean); return { ad: metin(t.ad, 120), sutunlar, satirlar: (t.satirlar ?? []).map((r) => sutunlar.map((_, n) => metin(r?.[n], 200))) }; });
    if (alanlar.some((a) => !a.ad || !a.deger) || tablolar.some((t) => !t.ad || !t.sutunlar.length || !t.satirlar.length) || alanlar.length > 100 || tablolar.length > 20) return y.code(400).send({ hata: 'Her alanın adı ve değeri, her tablonun adı, sütunları ve en az bir satırı olmalıdır.' });
    if (new Set(alanlar.map((a) => a.ad.toLocaleLowerCase('tr'))).size !== alanlar.length) return y.code(400).send({ hata: 'Aynı adla iki alan girilemez.' });
    await b.db.query(`UPDATE sozlesme_kaydi SET parametreler = $2 WHERE kimlik = $1`, [id, JSON.stringify({ alanlar, tablolar })]);
    await sozlesmeKarariBildir(b.db, o.kullanici, id, 'Parametreler Güncellendi');
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sözleşme Parametreleri', nesneTuru: 'Sözleşme', nesneKimligi: id, yeni: { alan: alanlar.length, tablo: tablolar.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  s.post('/sozlesme-takip/:id/yururluk', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string; imzaTuru?: string };
    if (!UUID.test(id)) return yok(y);
    const s = (await b.db.query(`SELECT sozlesme_sahibi_rolu, durum, ozel_hukum FROM sozlesme_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!s || !(await gorur(o.kullanici, s.sozlesme_sahibi_rolu))) return yok(y);
    // DNT-69: imzalı nüsha bu sözleşmeye, sözleşmenin kuruluşuna veya bağlı teklifin dosyasına yüklenmiş, imha edilmemiş belge olmalıdır.
    if (!g.belge || !UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM sozlesme_kaydi s JOIN belge e ON e.kimlik = $2 AND e.imha_zamani IS NULL AND ((e.bag_turu = 'Sözleşme' AND e.bag_kimligi = s.kimlik::text) OR (e.bag_turu = 'Kuruluş' AND e.bag_kimligi = s.kurulus_ref::text) OR (e.bag_turu = 'Dosya' AND e.bag_kimligi = (SELECT t.dosya_ref::text FROM fiyat_teklifi t WHERE t.kimlik = s.teklif_ref))) WHERE s.kimlik = $1`, [id, g.belge])).rowCount) return y.code(400).send({ hata: 'İmzalı nüshayı yükleyiniz.' });
    if (!IMZA.includes(g.imzaTuru ?? '')) return y.code(400).send({ hata: 'İmza türünü seçiniz: güvenli elektronik imza veya ıslak imza.' });
    if (s.ozel_hukum === E_IMZA_HUKMU && g.imzaTuru !== 'Güvenli Elektronik İmza') return y.code(400).send({ hata: 'Kurumun Ek-2 özel hükmü gereği güvenli elektronik imzalı nüsha gerekir.' }); // YG-208
    if (s.durum !== 'Taslak') return y.code(409).send({ hata: 'Sözleşme taslak değildir.' });
    // DNT-155: yürürlük, kart, damga görevi, iz ve bildirim tek işlemde; biri başarısız olursa sözleşme taslak kalır.
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      if (!(await c.query(`UPDATE sozlesme_kaydi SET imzali_nusha_ref = $2, imza_turu = $3, birlikte_imza = true, durum = 'Yürürlükte' WHERE kimlik = $1 AND durum = 'Taslak'`, [id, g.belge, g.imzaTuru])).rowCount) throw Object.assign(new Error('Sözleşme taslak değildir.'), { statusCode: 409 });
      await kartTamamla(c, 'Sözleşme E-İmzası', id);
      { const tk = (await c.query(`SELECT s.sozlesme_no, f.dosya_ref, f.teklif_no, coalesce(f.onay_limit_tutari_eur, f.ara_toplam_eur) tutar FROM sozlesme_kaydi s JOIN fiyat_teklifi f ON f.kimlik = s.teklif_ref WHERE s.kimlik = $1`, [id])).rows[0]; // MC-8: bedelli sözleşme (bağlı teklif); bedelsiz çerçeve vergi doğurmaz
        if (tk) await (await import('./vergi.js')).damgaVergisiGorevi(c, { dosya: tk.dosya_ref, belge: `${tk.sozlesme_no ?? tk.teklif_no} imzalı sözleşme (${g.imzaTuru})`, tutarEur: Number(tk.tutar ?? 0), nesneTuru: 'Sözleşme', nesneKimligi: id }); }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sözleşme Yürürlüğe Girdi', nesneTuru: 'Sözleşme', nesneKimligi: id, yeni: { imza: g.imzaTuru }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await sozlesmeKarariBildir(c, o.kullanici, id, 'Yürürlüğe Alındı');
      await c.query('COMMIT');
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
    return { durum: 'Yürürlükte' };
  });
  // BLG-1: sözleşmeye ek belge (ek protokol, teklif, şartname vb.) bağlanır; ekler listesine eklenir.
  s.post('/sozlesme-takip/:id/ek', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string };
    if (!UUID.test(id)) return yok(y);
    const s = (await b.db.query(`SELECT sozlesme_sahibi_rolu, durum FROM sozlesme_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!s || !(await gorur(o.kullanici, s.sozlesme_sahibi_rolu))) return yok(y);
    if (!g.belge || !UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Sözleşme' AND bag_kimligi = $2`, [g.belge, id])).rowCount) return y.code(400).send({ hata: 'Eki bu sözleşmeye yükleyiniz.' });
    if (s.durum === 'Sona Erdi') return y.code(409).send({ hata: 'Sona eren sözleşmeye ek eklenmez.' });
    if (!(await b.db.query(`UPDATE sozlesme_kaydi SET ekler = array_append(coalesce(ekler, '{}'), $2::uuid) WHERE kimlik = $1 AND NOT ($2::uuid = ANY(coalesce(ekler, '{}')))`, [id, g.belge])).rowCount) return { tamam: true }; // aynı ek ikinci kez kayda ve bildirime girmez
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sözleşme Eki Eklendi', nesneTuru: 'Sözleşme', nesneKimligi: id, yeni: { belge: g.belge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    await sozlesmeKarariBildir(b.db, o.kullanici, id, 'Ek Eklendi');
    return { tamam: true };
  });

  s.post('/sozlesme-takip/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string; devamEden?: string };
    if (!UUID.test(id)) return yok(y);
    const s = (await b.db.query(`SELECT sozlesme_sahibi_rolu, durum FROM sozlesme_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!s || !(await gorur(o.kullanici, s.sozlesme_sahibi_rolu))) return yok(y);
    if (s.durum !== 'Yürürlükte') return y.code(409).send({ hata: 'Karar yürürlükteki sözleşmede verilir.' });
    if (!KARAR.includes(g.karar ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Karar (Yenileme, Fesih, Yeniden Görüşme) ve gerekçe zorunludur.' });
    await b.db.query(`UPDATE sozlesme_kaydi SET yenileme_karari = $2, karar_tarihi = current_date, karar_gerekcesi = $3, devam_eden_yukumlulukler = coalesce($4, devam_eden_yukumlulukler) WHERE kimlik = $1`, [id, g.karar, g.gerekce.trim(), g.devamEden?.trim() || null]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Sözleşme Kararı: ${g.karar}`, nesneTuru: 'Sözleşme', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    await sozlesmeKarariBildir(b.db, o.kullanici, id, `Karar: ${g.karar}`);
    return { tamam: true };
  });
}
