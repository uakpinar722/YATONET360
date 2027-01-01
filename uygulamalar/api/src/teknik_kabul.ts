import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { asamaKendiliginden, dosyaErisimi } from './dosya.js';
import { SIMDI, dosyaAlanYaz } from './dosya_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { rolId } from './ihbar.js';
import { kartAc, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

/**
 * F4 (CEO 26.12.2026, GNL-1): kontrol listesi ve nihai kabul ayrı adım değildir; teknik kabul adımına katılır.
 * 1. Teknik Uzman "Teknik Kabul" ekranında kontrol listesini doldurur ve iş emrine teknik kabul verir. Program onarım iş emrini kapatır (tehlikeli atık belgesi
 *    bekleniyorsa Dosya Sorumlusunun kapatma düğmesi koşullu kalır) ve son onarım iş emri de kabul edilince dosyayı Kontrol aşamasına kendiliğinden geçirir.
 * 2. Dosyanın Teknik Müdürüne tek "Teknik Kabul Onayı" kartı düşer (Teknik Müdür listeyi dolduran kişiyse görev ayrılığı gereği Hukuk, Risk ve Uyum Direktörüne).
 *    Tek onayla: kontrol listesi onaylanır (YG-135, hazırlayan dışındaki kişi), garanti tanımı yoksa mevcut kural varsayılanıyla (önerilen 12 ay, YG-870) yazılır,
 *    nihai kabul kaydedilir (garanti başlangıcı) ve dosya Teslim aşamasına kendiliğinden geçer. DNT-136 kuralı (ON/EK iş emri olan dosyada tamamlanmış kontrol listesi
 *    olmadan teslime geçilmez) Teslim kapısında aynen durur. Eski uçlar (kontrol listesi, nihai kabul, garanti, aşama) aynen çalışır.
 */
type Db = Pool | PoolClient;
export const TEKNIK_KABUL_ONAYI = 'Teknik Kabul Onayı';
const TM = 'Teknik Müdür'; const KM = 'Hukuk, Risk ve Uyum Direktörü';
const KABULLU = ['Kabul', 'Koşullu Kabul', 'Paket Kabulü'];
/** YG-870: garanti süresinin önerilen değeri (kalite.ts GET /dosya/:id/garanti onerilenAy ile aynı). */
export const ONERILEN_GARANTI_AY = 12;

/** Dosyada teknik kabul bekleyen onarım, ek ve garanti iş emri sayısı (yayımlanmış ve iptal edilmemiş, teknik kabul almamış). */
async function kabulBekleyen(db: Db, dosya: string): Promise<number> {
  return Number((await db.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK', 'GR') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') AND coalesce(teknik_kabul_sonucu, '') NOT IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü')`, [dosya])).rows[0].n);
}
/** Teknik Kabul Onayı kartının sahibi: dosyanın Teknik Müdürü; kontrol listesini dolduran kendisiyse Hukuk, Risk ve Uyum Direktörü rolü (nihai kabul yetkisi, YG-135). */
async function onayciSec(db: Db, dosya: string): Promise<{ sahipKullanici: string } | { sahipRol: string }> {
  const tm = (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya, TM])).rows[0]?.kullanici_ref as string | undefined;
  const hazirlayan = (await db.query(`SELECT DISTINCT hazirlayan_ref FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Taslak'`, [dosya])).rows.map((r) => r.hazirlayan_ref as string);
  if (tm && !hazirlayan.includes(tm)) return { sahipKullanici: tm };
  return { sahipRol: await rolId(db, KM) };
}

/** SDL-K5 (CEO 31.12.2026): ikinci imza yalnız riskli dosyada istenir: öncelik Kritik ya da onarım ve ek iş emirlerinin firma bedeli toplamı eşiğin üstü. */
export async function teknikKabulRiskli(db: Db, dosya: string): Promise<boolean> {
  const r = (await db.query(`SELECT d.oncelik, (SELECT coalesce(sum(firma_bedeli_eur), 0) FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.is_emri_turu IN ('ON', 'EK') AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti')) toplam,
      (SELECT deger FROM sistem_parametresi WHERE kod = 'teknik_kabul_ikinci_imza_esik_eur') esik FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!r) return true;
  return r.oncelik === 'Kritik' || Number(r.toplam) > Number(r.esik ?? 10000);
}

/**
 * Teknik Kabul Onayı kartı: kabul bekleyen iş emri kalmadıysa ve nihai kabul yoksa bir kez açılır; açıksa sahibi güncel kurala göre yenilenir.
 * SDL-K5: riskli olmayan dosyada kart açılmaz; Teknik Uzmanın teknik kabulü nihai kabul olur (kontrol listesi, garanti varsayılanı, nihai kabul ve Teslim aşaması
 * kendiliğinden). Kendiliğinden onay bir engelle (açık uygunsuzluk, açık iş kalemi, Hayır yanıtlı madde vb.) tamamlanamazsa kart bugünkü gibi açılır.
 */
export async function teknikKabulKartiEsitle(db: Db, dosya: string, yapan?: string): Promise<void> {
  const d = (await db.query(`SELECT dosya_no, oncelik, statu FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.statu !== 'Aktif') return;
  if (await kabulBekleyen(db, dosya)) return;
  if (!(await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') AND teknik_kabul_sonucu = ANY($2) LIMIT 1`, [dosya, KABULLU])).rowCount) return;
  if ((await db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [dosya])).rowCount) return;
  if (yapan && !(await teknikKabulRiskli(db, dosya)) && !(await db.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' LIMIT 1`, [TEKNIK_KABUL_ONAYI, dosya])).rowCount) {
    await db.query('SAVEPOINT sdl_k5');
    try {
      const n = await teknikKabulOnayCekirdek(db as PoolClient, dosya, yapan, undefined, true);
      if (!('hata' in n)) { await db.query('RELEASE SAVEPOINT sdl_k5'); return; }
      await db.query('ROLLBACK TO SAVEPOINT sdl_k5');
    } catch { await db.query('ROLLBACK TO SAVEPOINT sdl_k5'); }
  }
  const sahip = await onayciSec(db, dosya);
  const acik = (await db.query(`SELECT kimlik, sahip_kullanici_ref, sahip_rol_ref FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' LIMIT 1`, [TEKNIK_KABUL_ONAYI, dosya])).rows[0];
  if (acik) {
    const ayni = 'sahipKullanici' in sahip ? acik.sahip_kullanici_ref === sahip.sahipKullanici : !acik.sahip_kullanici_ref && acik.sahip_rol_ref === sahip.sahipRol;
    if (!ayni) await kartGuncelle(db, { kimlik: acik.kimlik }, { sahipKullanici: 'sahipKullanici' in sahip ? sahip.sahipKullanici : null, sahipRol: 'sahipRol' in sahip ? sahip.sahipRol : null });
    return;
  }
  await kartAc(db, { tur: TEKNIK_KABUL_ONAYI, kategori: 'islem', baslik: `${d.dosya_no} · Teknik Kabul Onayı`, ozet: 'Onarım işleri teknik kabul aldı. Kontrol listesini inceleyip tek onayla kontrol listesini, garantiyi ve nihai kabulü kesinleştiriniz; dosya Teslim aşamasına geçer.', oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', ...sahip, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/**
 * Teknik kabul (Kabul) verildikten sonra çalışır: onarım/ek/garanti iş emri kendiliğinden kapanır (tehlikeli atık belgesi bekleniyorsa kapanmaz), son iş emri de kabul
 * almışsa dosya Kontrol aşamasına geçer (kapı engeli varsa Dosya Sorumlusuna "Aşama Kapısı Eksiği") ve Teknik Kabul Onayı kartı açılır. Hata teknik kabulü geri almaz.
 */
export async function teknikKabulSonrasi(havuz: Pool, isEmri: string, yapan: string): Promise<void> {
  const c = await havuz.connect();
  try {
    await c.query('BEGIN');
    const e = (await c.query(`SELECT e.kimlik, e.is_emri_no, e.is_emri_turu, e.dosya_ref, e.statu, e.tehlikeli_atik, e.atik_teslim_belgesi_ref, e.teknik_kabul_sonucu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.oncelik, d.dosya_sorumlusu_ref FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1 FOR UPDATE OF e`, [isEmri])).rows[0];
    // T3-223: koşullu kabulde de dosya Kontrol aşamasına geçer ve Teknik Kabul Onayı kartı açılır; iş emri açık işler kapanana kadar kapanmaz.
    if (!e || !['ON', 'EK', 'GR'].includes(e.is_emri_turu) || !['Kabul', 'Koşullu Kabul'].includes(e.teknik_kabul_sonucu)) { await c.query('ROLLBACK'); return; }
    let kapandi = false;
    if (e.teknik_kabul_sonucu === 'Kabul' && e.statu === 'Tamamlandı' && !(e.tehlikeli_atik && !e.atik_teslim_belgesi_ref)) {
      kapandi = await (await import('./firma_onarim.js')).isEmriniKapat(c, e.kimlik); // iş emri tablosunun sahibi firma modülü (YG-1143)
      if (kapandi) await izYaz(c, { aktor: null, eylem: 'İş Emri Kendiliğinden Kapandı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, gerekce: 'F4: teknik kabul verildi', sonuc: 'Başarılı', kanal: 'Sistem' });
    }
    if (!(await kabulBekleyen(c, e.dosya_ref))) {
      await c.query('SAVEPOINT f4_kontrol');
      let engel: string | null = null;
      try { engel = await asamaKendiliginden(c, e.dosya_ref, 'Kontrol', 'Onarım tamamlandı; teknik kabul verildi', yapan); await c.query('RELEASE SAVEPOINT f4_kontrol'); }
      catch (x) { await c.query('ROLLBACK TO SAVEPOINT f4_kontrol'); engel = (x as Error).message; }
      if (engel && e.dosya_sorumlusu_ref && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND ozet = $2 AND durum NOT IN ('Tamamlandı', 'İptal')`, [e.dosya_ref, engel])).rowCount)
        await kartAc(c, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${e.dosya_no} · Kontrol Aşamasına Geçiş İçin Eksik`, ozet: engel, oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: e.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: e.dosya_ref });
      await teknikKabulKartiEsitle(c, e.dosya_ref, yapan);
    }
    await c.query('COMMIT');
    if (kapandi) await (await import('./karne.js')).performansOlayIsle(havuz, e.kimlik); // YG-350: karne her iş emri kapanışında güncellenir
  } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
}

/** F4: garanti kararı verilmemişse mevcut kuralın önerilen değeriyle (12 ay, onarım iş emirlerinin kapsamı) kendiliğinden tanımlanır; karar veren kişi yazılmaz (Sistem). */
export async function garantiVarsayilani(c: Db, dosya: string): Promise<boolean> {
  const d = (await c.query(`SELECT garanti_tanimli FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.garanti_tanimli !== null) return false;
  const no = (await c.query(`SELECT string_agg(is_emri_no, ', ' ORDER BY is_emri_no) n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti')`, [dosya])).rows[0]?.n as string | null;
  const kapsam = `Onarım iş emirleri kapsamındaki işler${no ? ` (${no})` : ''}`;
  await dosyaAlanYaz(c, dosya, { garanti_tanimli: true, garanti_suresi_ay: ONERILEN_GARANTI_AY, garanti_kapsami: kapsam, garanti_karar_veren_ref: null, garanti_karar_zamani: SIMDI });
  await izYaz(c, { aktor: null, eylem: 'Garanti Tanımlandı', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { sureAy: ONERILEN_GARANTI_AY, kapsam }, gerekce: 'F4: kendiliğinden, mevcut kuralın önerilen değeri (YG-870); Dosya Sorumlusu nihai kabulden önce değiştirebilir', sonuc: 'Başarılı', kanal: 'Sistem' });
  return true;
}

/**
 * Teknik Kabul Onayının çekirdeği (açık işlem içinde): Uygulama aşamasındaysa Kontrol'e geçiş, kontrol listesi onayı, garanti varsayılanı, nihai kabul, kartların kapanması
 * ve Teslim aşaması. kendiliginden: SDL-K5 riskli olmayan dosyada Teknik Uzmanın teknik kabulü nihai kabuldür; kontrol listesi hazırlayanın kabulüyle tamamlanır.
 */
export async function teknikKabulOnayCekirdek(c: PoolClient, id: string, kullanici: string, eksikler: string | undefined, kendiliginden: boolean, iz: { oturum?: string; adres?: string; iliski?: string } = {}): Promise<{ hata: [number, string]; yon?: object } | { asama: string; garantiBaslangic: string | null; garantiKendiliginden: boolean; teslimEngeli: string | null }> {
  const d = (await c.query(`SELECT asama FROM dosya WHERE kimlik = $1`, [id])).rows[0];
  if (d.asama === 'Uygulama') { const e = await asamaKendiliginden(c, id, 'Kontrol', 'Onarım tamamlandı; teknik kabul verildi', kullanici); if (e) return { hata: [409, e] }; }
  const taslak = (await c.query(`SELECT kimlik FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Taslak' ORDER BY olusturma_zamani`, [id])).rows;
  const { kontrolListesiTamamla } = await import('./saha.js');
  for (const k of taslak) { const h = await kontrolListesiTamamla(c, k.kimlik, kullanici, eksikler, kendiliginden); if (h) return { hata: h }; }
  const garanti = await garantiVarsayilani(c, id);
  const n = await (await import('./kalite.js')).nihaiKabulYap(c, id, kullanici);
  if ('hata' in n) return { hata: n.hata, yon: (await import('./kalite.js')).kabulEngeliYonu(n.hata[1]) }; // ZOR-1
  await kartlariKapat(c, { tur: TEKNIK_KABUL_ONAYI, nesne: id, durum: ['Bekliyor'] });
  await kartlariKapat(c, { tur: 'Garanti Kararı', nesne: id, durum: ['Bekliyor'] });
  // Teslim aşaması kendiliğinden; kapı engeli onayı geri almaz, eksik Dosya Sorumlusuna görev olur.
  await c.query('SAVEPOINT f4_teslim');
  let engel: string | null = null;
  try { engel = await asamaKendiliginden(c, id, 'Teslim', 'Kontrol listesi ve nihai kabul tamamlandı', kullanici); await c.query('RELEASE SAVEPOINT f4_teslim'); }
  catch (x) { await c.query('ROLLBACK TO SAVEPOINT f4_teslim'); engel = (x as Error).message; }
  const dd = (await c.query(`SELECT dosya_no, oncelik, dosya_sorumlusu_ref, asama FROM dosya WHERE kimlik = $1`, [id])).rows[0];
  if (engel && dd.dosya_sorumlusu_ref && !(await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = $1 AND ozet = $2 AND durum NOT IN ('Tamamlandı', 'İptal')`, [id, engel])).rowCount)
    await kartAc(c, { tur: 'Aşama Kapısı Eksiği', kategori: 'gorev', baslik: `${dd.dosya_no} · Teslim Aşamasına Geçiş İçin Eksik`, ozet: engel, oncelik: dd.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: dd.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
  // SDL-K15 (CEO 31.12.2026): Teslim aşamasına geçen dosyada teslim kendiliğinden başlar; teslim tutanağı yat sahibine gider. Hata teknik kabulü geri almaz.
  if (!engel && dd.asama === 'Teslim') { await c.query('SAVEPOINT sdl_k15'); try { await (await import('./ticari.js')).teslimKendiliginden(c, id); await c.query('RELEASE SAVEPOINT sdl_k15'); } catch { await c.query('ROLLBACK TO SAVEPOINT sdl_k15'); } }
  await izYaz(c, { aktor: kendiliginden ? null : kullanici, eylem: kendiliginden ? 'Teknik Kabul Nihai (İkinci İmzasız)' : 'Teknik Kabul Onayı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { kontrolListesi: taslak.length, garantiKendiliginden: garanti, garantiBaslangic: n.garantiBaslangic, asama: dd.asama }, ...(kendiliginden ? { gerekce: 'SDL-K5: riskli olmayan dosyada Teknik Uzmanın teknik kabulü nihai kabuldür', kanal: 'Sistem' as const } : {}), ...iz, sonuc: 'Başarılı' });
  return { asama: dd.asama, garantiBaslangic: n.garantiBaslangic, garantiKendiliginden: garanti, teslimEngeli: engel };
}

export function teknikKabulYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);
  const ekipte = async (dosya: string, k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [dosya, k, r])).rowCount);

  // Teknik Kabul ekranı: kabul bekleyen iş emirleri, kontrol listeleri (maddeleriyle), garanti, onay durumu ve kişinin yapabileceği işler.
  s.get('/dosya/:id/teknik-kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT asama, statu, garanti_tanimli, garanti_suresi_ay, garanti_kapsami, garanti_karar_veren_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    const isEmirleri = (await b.db.query(`SELECT kimlik, is_emri_no, is_emri_turu, statu, teknik_kabul_sonucu, tehlikeli_atik, atik_teslim_belgesi_ref IS NOT NULL atik_belgesi FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK', 'GR') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') ORDER BY olusturma_zamani`, [id])).rows;
    const listeler = await Promise.all((await b.db.query(`SELECT kimlik, kayit_no, kontrol_listesi, statu, hazirlayan_ref FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu <> 'İptal' ORDER BY olusturma_zamani`, [id])).rows.map(async (k) => ({
      kimlik: k.kimlik, kayitNo: k.kayit_no, kod: k.kontrol_listesi, statu: k.statu, benim: k.hazirlayan_ref === o.kullanici,
      maddeler: (await b.db.query(`SELECT madde, kritik, sonuc, aciklama, kanit_tanimi, kanit_belge_ref FROM kontrol_listesi_maddesi WHERE kayit_ref = $1 ORDER BY madde`, [k.kimlik])).rows,
    })));
    const nihai = Boolean((await b.db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [id])).rowCount);
    const kart = (await b.db.query(`SELECT kimlik FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' LIMIT 1`, [TEKNIK_KABUL_ONAYI, id])).rows[0]?.kimlik ?? null;
    const taslakHazirlayan = listeler.filter((x) => x.statu === 'Taslak' && x.benim).length > 0;
    return {
      asama: d.asama, isEmirleri, kontrolListeleri: listeler, nihaiKabul: nihai, onayBekliyor: Boolean(kart),
      garanti: { tanimli: d.garanti_tanimli, sureAy: d.garanti_suresi_ay, kapsam: d.garanti_kapsami, kendiliginden: d.garanti_tanimli === true && !d.garanti_karar_veren_ref, onerilenAy: ONERILEN_GARANTI_AY },
      kabulVerir: await ekipte(id, o.kullanici, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)']),
      onaylar: Boolean(kart) && !taslakHazirlayan && await rolVar(o.kullanici, [TM, KM]),
      // K32 (tıklama azaltma; U1-065, U1-092): önerilen kontrol listesi ve kanıt bekleyen kalite planı gereklilikleri; ekran tek düğmeyle listeyi açar, maddeleri Evet yanıtlar,
      // seçilen fotoğrafları gerekliliklere bağlar ve teknik kabulü verir (kurallar sunucuda aynen denetlenir).
      onerilenListe: await (await import('./zorunlu_form.js')).onerilenKontrolListesi(b.db, id),
      acikGereklilik: (await b.db.query(`SELECT g.kimlik, g.km_no, g.gereklilik FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1 AND p.durum = 'Onaylı' AND g.durum NOT IN ('Karşılandı', 'Koşullu') ORDER BY g.km_no`, [id])).rows,
    };
  });

  // Teknik Kabul Onayı: tek onayla kontrol listesi onayı, garanti varsayılanı, nihai kabul ve Teslim aşaması.
  s.post('/dosya/:id/teknik-kabul-onayi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { eksikler } = (i.body ?? {}) as { eksikler?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await rolVar(o.kullanici, [TM, KM]))) return y.code(403).send({ hata: 'Teknik kabul onayını dosyanın Teknik Müdürü (listeyi o doldurduysa Hukuk, Risk ve Uyum Direktörü) verir.' });
    const d = (await b.db.query(`SELECT asama, statu FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.statu !== 'Aktif') return y.code(409).send({ hata: 'Teknik kabul onayı Aktif dosyada verilir.' });
    if (await kabulBekleyen(b.db, id)) return y.code(409).send({ hata: 'Teknik kabul bekleyen iş emri vardır; önce Teknik Uzmanın teknik kabulü bekleniyor.' });
    if ((await b.db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Nihai kabul kaydedilmiştir.' });
    const taslak = (await b.db.query(`SELECT kimlik, hazirlayan_ref FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Taslak' ORDER BY olusturma_zamani`, [id])).rows;
    if (taslak.some((x) => x.hazirlayan_ref === o.kullanici)) return y.code(403).send({ hata: 'Kontrol listesini dolduran kişi onay veremez; onay Hukuk, Risk ve Uyum Direktörüne düşer.' });
    // T3-225: onayı dosyanın Teknik Müdürü verir (şirketteki başka Teknik Müdür değil); listeyi o doldurduysa Hukuk, Risk ve Uyum Direktörü. Vekâlet ve ikiz görev etkin rolle sayılır.
    { const tmEkip = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL`, [id, TM])).rows.map((r) => r.kullanici_ref as string);
      const tmDolduran = taslak.some((x) => tmEkip.includes(x.hazirlayan_ref));
      const vekil = tmEkip.length ? Boolean((await b.db.query(`SELECT 1 FROM vekalet WHERE asil_ref = ANY($1::text[]) AND vekil_ref = $2 AND durum = 'Aktif' AND baslangic_tarihi <= current_date AND bitis_tarihi >= current_date LIMIT 1`, [tmEkip, o.kullanici])).rowCount) : false;
      if (tmEkip.length && !tmDolduran && !tmEkip.includes(o.kullanici) && !vekil) return y.code(403).send({ hata: 'Teknik kabul onayını bu dosyanın Teknik Müdürü (veya vekili) verir.' }); }
    const on = (await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') LIMIT 1`, [id])).rowCount;
    if (on && !taslak.length && !(await b.db.query(`SELECT 1 FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND statu = 'Tamamlandı' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Kontrol listesi doldurulmamıştır; Teknik Uzman Teknik Kabul ekranında kontrol listesini doldurur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const n = await teknikKabulOnayCekirdek(c, id, o.kullanici, eksikler, false, { oturum: o.oturum, adres: i.ip, iliski: i.id });
      if ('hata' in n) { await c.query('ROLLBACK'); return y.code(n.hata[0]).send({ hata: n.hata[1], ...(n.yon ?? {}) }); }
      await c.query('COMMIT');
      return n;
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });
}
