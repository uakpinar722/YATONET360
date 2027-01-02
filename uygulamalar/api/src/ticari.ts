import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartGuncelle, kartKapat, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri, onayMakami, rolSahibiMi } from './makam.js';
import { gunAy, tutar, digerDenetle, isoGunMu } from './metin.js';
import { kutuAyikla, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { kapanisKapisi } from './saha.js';
import { altNumara } from './sure.js';
import { isGunuSonu, parametre, parasalZincir, sonMakam } from './teklif.js';
import { UUID, istanbulBugun, istanbulYil, istanbulAy } from './yat.js';
import { emniyetEngeli } from './kalite.js';
import { tesisSerbestBirak } from './portallar.js';
import { belgeUret } from './belge_uret.js';
import { izinGerekli } from './yetki.js';
import { kdvBelirle, kdvHesapla } from './vergi.js';
import { alacakYoluAc, blokeEngeli, gecikmeFaizi, krediDurumu, krediUyarilari } from './alacak.js';
import { sigortayaHazirla } from './sigorta_gonderim.js';
import { yurtDisiAvans, yurtDisiMi } from './onay_ek.js';
import { disGonder } from './bildirim.js';
import { metinGetir } from './metin.js';
import { belgeBagiKaydet } from './belge.js';
import { SIMDI, dosyaAlanYaz, beklemedeIsaretiKayitEkle, esit } from './dosya_arayuz.js';
import { isEmriGuncelle } from './firma_arayuz.js';
import { hesapHareketiKayitEkle } from './mali_arayuz.js';
import { odemeTalimatiKayitEkle, odemeTalimatiKayitGuncelle, hakedisMahsubuGuncelleKalanEur, hakedisMahsubuGuncelleKalanEur2 } from './odeme_arayuz.js';
import { teslimKaydiKayitEkle, teslimKaydiKayitGuncelle } from './teslim_arayuz.js';
import { ucuncuKisiOdemeGuncelleDurum } from './alacak_arayuz.js';
import { R2 } from './para.js';
import { icCagri, icCagriKaydet } from './ic_cagri.js';
import { kayitSahibi } from './ceo_kurali.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;
const TICARI = 'Muhasebe ve Finans Uzmanı';
const MFM = 'Muhasebe ve Finans Uzmanı';
const MFMY = 'Muhasebe ve Finans Uzmanı';
const gun = (d: Date | string) => new Date(new Date(d).getTime() + 180 * 60_000).toISOString().slice(0, 10);

/** YG-906: sigorta 20.000,00 EUR'ya kadar avans yok, üzerinde %50; bireysel tutardan bağımsız %50; kurumsal %50. Acil/kritikte sigorta ve kurumsalda avans beklenmez. Tutar KDV dahil genel toplamdır. */
/** K35: iş emrine ilerleme kanıtı olarak yüklenmiş, başka hakedişte kullanılmamış son belge (nihai hakediş kanıtı yerine geçer). */
export async function sonIlerlemeKaniti(db: Db, isEmri: string): Promise<string | null> {
  return ((await db.query(`SELECT x.kimlik FROM belge x WHERE x.bag_turu = 'İş Emri' AND x.bag_kimligi::text = $1 AND x.imha_zamani IS NULL AND x.belge_turu = 'İş Emri Kanıtı' AND NOT EXISTS (SELECT 1 FROM hakedis h WHERE h.kanit_belge_ref = x.kimlik AND h.statu <> 'Reddedildi') ORDER BY x.olusturma_zamani DESC LIMIT 1`, [isEmri])).rows[0]?.kimlik as string | undefined) ?? null;
}

export function avansHesapla(musteri: string, onayliEur: number, kritik: boolean, oran = 50, esik = 20000): number {
  if (musteri !== 'Bireysel Müşteri' && kritik) return 0;
  if (musteri === 'Sigorta Şirketi' && onayliEur <= esik) return 0;
  return R2((onayliEur * oran) / 100);
}

/**
 * AVN-1 A (CEO 30.12.2026, T3-105): avans tabanı. Sigortalı dosyada (müşteri türü Sigorta Şirketi) avans (%50) ve 20.000,00 EUR eşiği YALNIZ sigortaca onaylanan
 * kalemlerden hesaplanır; onaylanmayan kalemler sayılmaz. Taban KDV dahil toplamdır ve proformadaki hesapla aynıdır (onaylı kalemler, oranlı indirim, keşif mahsubu,
 * kdvBelirle/kdvHesapla; tevkifat değişmedi). Sigorta kararı henüz kalemlere işlenmemişse veya dosya sigortalı değilse teklifin genel toplamı kullanılır (değişiklik yok).
 */
export async function avansTabani(db: Db, teklif: string | null | undefined): Promise<number> {
  if (!teklif) return 0;
  const t = (await db.query(`SELECT f.dosya_ref, f.teklif_muhatabi, f.ara_toplam_eur, f.indirim_tutari_eur, f.kesif_mahsubu_eur, f.kdv_orani, f.genel_toplam_eur, d.musteri_turu, d.odeme_yat_sahibine_zamani IS NOT NULL yat_sahibine
    FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [teklif])).rows[0];
  if (!t) return 0;
  const genel = Number(t.genel_toplam_eur ?? 0);
  if (t.musteri_turu !== 'Sigorta Şirketi') return genel;
  const k = (await db.query(`SELECT count(*) FILTER (WHERE onay_durumu <> 'Bekliyor')::int karar, count(*) FILTER (WHERE onay_durumu = 'Onaylandı' AND opsiyon)::int opsiyon_onay, count(*) FILTER (WHERE onay_durumu <> 'Onaylandı' AND NOT opsiyon)::int ana_onaysiz,
      coalesce(sum(tutar_eur) FILTER (WHERE onay_durumu = 'Onaylandı'), 0) hk, coalesce(sum(tutar_eur) FILTER (WHERE onay_durumu = 'Onaylandı' AND bedel_turu = 'Malzeme'), 0) malz FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1`, [teklif])).rows[0];
  if (!k.karar || (!k.ana_onaysiz && !k.opsiyon_onay)) return genel; // karar yok veya ana kapsamın tamamı onaylı: genel toplam (bugünkü taban)
  const hk = Number(k.hk); const malz = Number(k.malz); const ara = Number(t.ara_toplam_eur ?? 0);
  if (!(hk > 0)) return 0;
  const indirim = ara > 0 ? R2((hk * Number(t.indirim_tutari_eur ?? 0)) / ara) : 0;
  const matrah = R2(hk - indirim - Number(t.kesif_mahsubu_eur ?? 0));
  const malzNet = hk > 0 ? R2(malz - (malz * indirim) / hk) : 0;
  const { kdvBelirle, kdvHesapla } = await import('./vergi.js');
  return Math.max(0, R2(kdvHesapla(matrah, malzNet, Number(t.kdv_orani), await kdvBelirle(db, t.dosya_ref, t.yat_sahibine ? 'Yat Sahibi' : t.teklif_muhatabi), hk > 0 && malz >= hk).toplam));
}

/** AVN-1 A kurulum sayımı: ödenmemiş (İç Onayda, Gönderildi) avans taleplerinden yeni kuralla tutarı farklı çıkan sigortalı dosya talepleri. Tutar değiştirilmez. */
export async function avn1Say(c: Db): Promise<{ acik: number; farkli: number }> {
  const l = (await c.query(`SELECT o.teklif_ref, o.tutar_eur, d.musteri_turu, d.oncelik FROM odeme_talebi o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.tur = 'Avans' AND o.durum IN ('İç Onayda', 'Gönderildi') AND d.musteri_turu = 'Sigorta Şirketi' AND o.teklif_ref IS NOT NULL`)).rows;
  let farkli = 0;
  for (const x of l) if (avansHesapla(x.musteri_turu, await avansTabani(c, x.teklif_ref), x.oncelik === 'Kritik', await parametre(c, 'avans_orani'), await parametre(c, 'sigorta_avans_esik_eur')) !== R2(Number(x.tutar_eur))) farkli++;
  return { acik: l.length, farkli };
}

/**
 * DNT-124: dosya Uygulama aşamasına geçince (yat sahibi, kurumsal veya sigorta onayı) avans gereken teklif için Muhasebe ve Finans Uzmanına görev açılır.
 * Önceden kart açılmıyordu; avans istenmezse onarım iş emrinin başlangıç kontrolü avans beklerken duruyordu.
 */
export async function avansGoreviAc(c: Pool | PoolClient, dosya: string): Promise<void> {
  const t = (await c.query(`SELECT f.kimlik, f.teklif_no, f.genel_toplam_eur, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.oncelik, d.ticari_sorumlu_ref FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref
    WHERE f.dosya_ref = $1 AND f.statu = 'Karar' AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü') AND f.ana_teklif_ref IS NULL ORDER BY f.karar_zamani DESC NULLS LAST LIMIT 1`, [dosya])).rows[0];
  if (!t) return;
  const avans = avansHesapla(t.musteri_turu, await avansTabani(c, t.kimlik), t.oncelik === 'Kritik', await parametre(c, 'avans_orani'), await parametre(c, 'sigorta_avans_esik_eur'));
  if (avans === 0) return;
  if ((await c.query(`SELECT 1 FROM odeme_talebi WHERE teklif_ref = $1 AND tur = 'Avans' AND durum <> 'Reddedildi' LIMIT 1`, [t.kimlik])).rowCount) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Avans Talebi Hazırla' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [t.kimlik])).rowCount) return;
  const { rolId } = await import('./ihbar.js');
  await kartAc(c, { tur: 'Avans Talebi Hazırla', kategori: 'gorev', baslik: `${t.teklif_no} · Avans Talebi Hazırla`, ozet: `${t.dosya_no} · Teklif onaylandı; onarım iş emri avans tahsil edilmeden başlamaz. Avans: ${tutar(avans)} EUR${t.musteri_turu === 'Sigorta Şirketi' ? ' (sigortaca onaylanan kalemlerin KDV dahil toplamından)' : ''}.`, oncelik: t.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek',
    ...(t.ticari_sorumlu_ref ? { sahipKullanici: t.ticari_sorumlu_ref } : { sahipRol: await rolId(c, TICARI) }), nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
}

/**
 * DNT-140: teknik kapanışı yapılmış dosyada müşteri faturaları tahsil edilip firma hakedişleri ödenince Dosya Sorumlusuna "Mali Kapanış Hazır" görevi açılır
 * (kapanış kapısının "Tahsilat Bekliyor" ve "Firma Ödemesi Bekliyor" ölçütleriyle aynı). Önceden mali kapanışı hatırlatan bir görev yoktu.
 */
export async function maliKapanisGorevi(c: Pool | PoolClient, dosya: string): Promise<void> {
  const d = (await c.query(`SELECT dosya_no, statu, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.statu !== 'Teknik Kapalı' || !d.dosya_sorumlusu_ref) return;
  // F4 (CEO 26.12.2026): Kapanış Özeti tek onayla onaylanmış dosyada ikinci kapanış adımı yoktur; koşullar tamamlanınca dosya kendiliğinden Kapalı olur.
  if ((await c.query(`SELECT 1 FROM kapanis_kontrolu WHERE dosya_ref = $1 AND tek_onay AND durum = 'Onaylandı' AND cikis_statusu = 'Teknik Kapalı' LIMIT 1`, [dosya])).rowCount) {
    if ('release' in c) await (await import('./kapanis_ozeti.js')).kendiligindenKapat(c as PoolClient, dosya);
    else { const k = await (c as Pool).connect(); try { await k.query('BEGIN'); await (await import('./kapanis_ozeti.js')).kendiligindenKapat(k, dosya); await k.query('COMMIT'); } catch (x) { await k.query('ROLLBACK').catch(() => {}); throw x; } finally { k.release(); } }
    return;
  }
  if (!(await c.query(`SELECT 1 FROM musteri_faturasi WHERE dosya_ref = $1 AND durum <> 'Reddedildi' LIMIT 1`, [dosya])).rowCount) return;
  if ((await c.query(`SELECT 1 FROM musteri_faturasi WHERE dosya_ref = $1 AND durum NOT IN ('Tahsil Edildi', 'Reddedildi') LIMIT 1`, [dosya])).rowCount) return;
  if ((await c.query(`SELECT 1 FROM hakedis WHERE dosya_ref = $1 AND statu NOT IN ('Ödendi', 'Reddedildi') LIMIT 1`, [dosya])).rowCount) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Mali Kapanış Hazır' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [dosya])).rowCount) return;
  await kartAc(c, { tur: 'Mali Kapanış Hazır', kategori: 'gorev', baslik: `${d.dosya_no} · Mali Kapanış Hazır`, ozet: 'Tahsilat ve firma ödemeleri tamamlandı; Kapanış Kontrolünden dosyayı Kapalı statüsüne gönderiniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/** YG-838: bedeli 10.000,00 EUR'yu aşan iş emrinde brütten %5 kesinti; 12 ay sonra serbest bırakılır. */
export function hakedisKesintisi(brut: number, isEmriBedeli: number, esik = 10000, oran = 5, teminatMektubu = false): number {
  return !teminatMektubu && isEmriBedeli > esik ? R2((brut * oran) / 100) : 0;
}

/** YG-843: firma ödemesi tahsilattan 45 gün sonra, tahsil edilen oranda; tahsilat olmasa da teknik kabul ve faturadan en geç 120. günde. */
/** YG-843: tahsil edilen / faturalanan; kısmi tahsilatta firma ödemesi bu oranda. */
export async function tahsilatOrani(db: Db, dosya: string): Promise<number> {
  const f = Number((await db.query(`SELECT coalesce(sum(toplam_eur), 0) t FROM musteri_faturasi WHERE dosya_ref = $1 AND fatura_no IS NOT NULL`, [dosya])).rows[0].t);
  const t = Number((await db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM tahsilat WHERE dosya_ref = $1`, [dosya])).rows[0].t);
  return f > 0 ? Math.min(1, t / f) : 1;
}

/** Ödenen ve mahsup edilen bedel neti karşılayınca hakediş kapanır; kalan varsa yeni talimat için döner (YG-841, YG-843). */
export async function hakedisSonuc(c: Db, hakedis: string) {
  await c.query(`UPDATE hakedis h SET statu = CASE WHEN (SELECT coalesce(sum(t.tutar_eur + t.mahsup_eur), 0) FROM odeme_talimati t WHERE t.hakedis_ref = h.kimlik AND t.durum = 'Ödendi') >= h.net THEN 'Ödendi' ELSE 'Doğrulandı' END WHERE h.kimlik = $1`, [hakedis]);
}

export function firmaOdemePlani(tahsilatTarihi: Date | null, kabulFaturaTarihi: Date, odemeGun = 45, azamiGun = 120) {
  const azami = new Date(kabulFaturaTarihi.getTime() + azamiGun * 86_400_000);
  if (!tahsilatTarihi) return { tarih: azami, tahsilataBagli: false };
  const plan = new Date(tahsilatTarihi.getTime() + odemeGun * 86_400_000);
  return plan < azami ? { tarih: plan, tahsilataBagli: true } : { tarih: azami, tahsilataBagli: false };
}

/** YG-920, YG-1628: masraf fişinin son teslimi fiş tarihinden 30 gün sonra 12:00 (İstanbul); kartta "Son Teslim" olarak görünür. */
export const masrafSonTeslim = (fisTarihi: string) => new Date(new Date(`${fisTarihi.slice(0, 10)}T12:00:00+03:00`).getTime() + 30 * 86_400_000);

/** YG-920: taslak masraf fişi için ayın son günü ve 14'ünde (İstanbul) hatırlatma; günde bir kez. */
export async function masrafTaslakHatirlat(db: Pool, simdi = new Date()): Promise<number> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const gun = ist.getUTCDate();
  const sonGun = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 0)).getUTCDate();
  if (gun !== 14 && gun !== sonGun) return 0;
  const tarih = ist.toISOString().slice(0, 10); let n = 0;
  const { bildir, birKez } = await import('./bildirim.js');
  for (const r of (await db.query(`SELECT personel_ref, count(*)::int adet FROM personel_masraf_fisi WHERE durum = 'Taslak' GROUP BY personel_ref`)).rows) {
    if (!(await birKez(db, 'masraf_taslak', `${tarih}:${r.personel_ref}`))) continue;
    await bildir(db, { olay: `masraf-taslak:${tarih}:${r.personel_ref}`, kullanicilar: [r.personel_ref], baslik: 'Taslak Masraf Fişi', ozet: `${r.adet} taslak masraf fişiniz onaya gönderilmemiştir; son teslim gününden önce gönderiniz.` }); n++;
  }
  return n;
}

/** YG-921: masraf limitleri EUR; aşan kısım ödenmez. Km 0,20 / yemek 25 / konaklama 90. */
export function masrafOdenecek(tur: string, eur: number, miktar: number, lim: { km: number; yemek: number; konaklama: number }): number {
  const sinir = tur === 'Km' ? lim.km * miktar : tur === 'Yemek' ? lim.yemek * miktar : tur === 'Konaklama' ? lim.konaklama * miktar : null;
  return R2(sinir === null ? eur : Math.min(eur, sinir));
}

/** YG-948: yıllık izin hakkı kıdeme göre (İş Kanunu m.53): 1–5 yıl 14, 5–15 yıl 20, 15 ve üzeri 26 gün. */
export const yillikHak = (kidemYil: number) => (kidemYil < 1 ? 0 : kidemYil < 5 ? 14 : kidemYil < 15 ? 20 : 26);

/** YG-948: hafta sonu ve resmî tatiller düşülür. Cumartesi mesai günü olduğu hâlde katalog "hafta sonu" der; Cumartesi ve Pazar düşülür. */
export function izinGunu(bas: string, bit: string, tatil: Set<string> = new Set()): number {
  let n = 0; const x = new Date(`${bas}T12:00:00Z`); const z = new Date(`${bit}T12:00:00Z`);
  while (x <= z) { const g = x.getUTCDay(); if (g !== 0 && g !== 6 && !tatil.has(x.toISOString().slice(0, 10))) n++; x.setUTCDate(x.getUTCDate() + 1); }
  return n;
}

/** TR IBAN: 26 karakter, mod 97 (YG-919, YG-928). */
export function ibanGecerli(iban: string): boolean {
  const t = iban.replace(/\s/g, '').toUpperCase();
  if (!/^TR[0-9]{24}$/.test(t)) return false;
  const s = (t.slice(4) + t.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let r = 0; for (const c of s) r = (r * 10 + Number(c)) % 97;
  return r === 1;
}

/** YG-087, YG-910: vadesi gelen ödeme tahsil edilmeden teslim yok. Bireysel tüm bakiye; sigortanın vadeli alacağı engellemez. Takyidat ve açık iş kontrolü (YG-417). */
export async function teslimEngeli(db: Db, dosya: string): Promise<string | null> {
  const d = (await db.query(`SELECT d.musteri_turu, d.teslim_istisnasi, d.calisma_durduruldu, y.takyidat FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (d.calisma_durduruldu) return 'Çalışmalar durdurulmuştur.';
  const em = await emniyetEngeli(db, dosya); if (em) return em;
  if ((d.takyidat as string[]).some((x) => x === 'Haciz' || x.startsWith('İhtiyati')) && !(await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Takyidat Değerlendirmesi' AND nesne_kimligi = $1 AND durum = 'Tamamlandı'`, [dosya])).rowCount) return 'Hacizli veya tedbirli yatın teslimi için Hukuk ve Uyum değerlendirmesi bekleniyor.';
  // YG-1434: kabul testi ve teknik kabul (KK onayı) olmadan teslim başlamaz; ödeme istisnası bu kilidi açmaz.
  const ka = (await db.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK', 'GR') AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') AND coalesce(teknik_kabul_sonucu, '') NOT IN ('Kabul', 'Koşullu Kabul')`, [dosya])).rows[0].n;
  if (ka) return `Teslim için ${ka} iş emrinin teknik kabulü bekleniyor.`;
  if ((await db.query(`SELECT 1 FROM test_kaydi t WHERE t.dosya_ref = $1 AND (t.sonuc IN ('Başarısız', 'Geçersiz', 'Engellendi') OR t.durum <> 'Tamamlandı') /* T3-222 */ AND NOT EXISTS (SELECT 1 FROM test_kaydi n WHERE n.onceki_test_ref = t.kimlik) LIMIT 1`, [dosya])).rowCount) return 'Teslim için olumsuz sonuçlu (Başarısız, Geçersiz, Engellendi) veya tamamlanmamış kabul testinin yeniden test edilmesi ya da sonuçlanması bekleniyor.';
  if (d.teslim_istisnasi) return null;
  if (d.musteri_turu === 'Sigorta Şirketi') return null;
  const borc = Number((await db.query(`SELECT coalesce(sum(acik_eur), 0) - coalesce((SELECT sum(x.tutar_eur) FROM fatura_itirazi x JOIN musteri_faturasi m ON m.kimlik = x.fatura_ref WHERE m.dosya_ref = $1 AND x.durum = 'Açık' AND ($2 <> 'Kurumsal Müşteri' OR m.vade IS NULL OR m.vade <= current_date)), 0) b FROM musteri_faturasi WHERE dosya_ref = $1 AND durum IN ('Faturalandı', 'Kısmi Tahsil') AND ($2 <> 'Kurumsal Müşteri' OR vade IS NULL OR vade <= current_date)`, [dosya, d.musteri_turu])).rows[0].b); // YG-087; K-169: itiraz edilmeyen kısım ödenince teslim
  const talep = Number((await db.query(`SELECT coalesce(sum(tutar_eur), 0) b FROM odeme_talebi WHERE dosya_ref = $1 AND durum = 'Gönderildi'`, [dosya])).rows[0].b);
  return borc + talep > 0 ? `Ödeme bekleniyor: ${tutar(R2(borc + talep))} EUR.` : null;
}

/** YG-904: ödeme teslimden en az 3 iş günü önce hesaba geçmelidir (dekont yeterli değildir); süre gelip bakiye açıksa Muhasebe ve Finans Uzmanına bir kez görev. */
export async function teslimOncesiOdemeIsle(db: Pool, simdi = new Date()): Promise<number> {
  const esik = istanbulBugun(await isGunuSonu(db, simdi, 3)); let n = 0;
  const { rows } = await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.tahmini_teslim_tarihi::text teslim,
      coalesce((SELECT sum(f.acik_eur) FROM musteri_faturasi f WHERE f.dosya_ref = d.kimlik AND f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND (d.musteri_turu <> 'Kurumsal Müşteri' OR f.vade IS NULL OR f.vade <= d.tahmini_teslim_tarihi)), 0)
      + coalesce((SELECT sum(t.tutar_eur) FROM odeme_talebi t WHERE t.dosya_ref = d.kimlik AND t.durum = 'Gönderildi'), 0) bakiye
    FROM dosya d WHERE d.statu = 'Aktif' AND d.teslim_tarihi IS NULL AND d.tahmini_teslim_tarihi IS NOT NULL AND d.tahmini_teslim_tarihi <= $1::date AND d.tahmini_teslim_tarihi >= ($2::timestamptz AT TIME ZONE 'Europe/Istanbul')::date
      AND d.musteri_turu <> 'Sigorta Şirketi' AND NOT coalesce(d.teslim_istisnasi, false)`, [esik, simdi]);
  for (const d of rows) {
    if (!(Number(d.bakiye) > 0) || !(await birKez(db, 'teslim-oncesi-odeme', `${d.kimlik}:${d.teslim}`))) continue;
    // YG-1446 (D-197): ödeme gecikince yat sahibine BLD-13; tutar yazılmaz, ayrıntı bağlantıdadır.
    const s = (await db.query(`SELECT y.yat_adi, x.yazisma_dili, x.vefat_isareti, t.telefon, t.eposta FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = x.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE x.kimlik = $1 LIMIT 1`, [d.kimlik])).rows[0];
    if (s && !s.vefat_isareti && (s.telefon || s.eposta)) await yatTarafinaYaz(db, { olay: `bld13:${d.kimlik}:${d.teslim}`, kod: 'BLD-13', dil: dilKod(s.yazisma_dili), konu: `${d.dosya_no} Teslim Öncesi Ödeme`, telefon: s.telefon, eposta: s.eposta, alanlar: { Yat: s.yat_adi, Yacht: s.yat_adi, 'bağlantı': webAdresi, link: webAdresi } });
    await kartAc(db, { tur: 'Teslim Öncesi Ödeme', kategori: 'gorev', baslik: `${d.dosya_no} · Teslim Öncesi Ödeme Bekleniyor`, ozet: `Tahmini teslim ${d.teslim.split('-').reverse().join('.')}; bekleyen ödeme ${tutar(R2(Number(d.bakiye)))} EUR. Ödemenin teslimden en az 3 iş günü önce hesaba geçmesi gerekir; dekont yeterli değildir, yurt dışı havalede para hesaba geçmeden ödeme tamamlandı işaretlenmez. Müşteriyle iletişime geçmenizi rica ederiz.`, sahipRol: await rolId(db, TICARI), nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    n++;
  }
  return n;
}

/** YG-911, YG-1495, YG-1521: alacak takip basamakları. Sigortaya ihtar gitmez; vefatta tahsilat askısı. */
export async function alacakIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const { rows } = await db.query(`SELECT f.kimlik, f.vade, f.proforma_no, f.fatura_no, f.toplam_eur, f.toplam_tl, f.tahsil_edilen_eur, f.acik_eur, f.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.vefat_isareti FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND f.vade IS NOT NULL AND f.acik_eur > 0`); // DNT-Ö5: düşülen tutarla kapanan faturada takip yok
  n += await teslimOncesiOdemeIsle(db, simdi); // YG-904
  const BAS: [string, number, string][] = [['24 Saat', 1, TICARI], ['15 Gün', 15, 'Ticari İşler Direktörü'], ['30 Gün', 30, 'Genel Müdür Yardımcısı'], ['60 Gün', 60, 'CEO']];
  for (const f of rows) {
    const gecen = (simdi.getTime() - new Date(f.vade).getTime()) / 86_400_000;
    if (f.vefat_isareti) { if (gecen >= 1 && await birKez(db, 'vefat_askisi', f.kimlik)) await kartAc(db, { tur: 'Vefat Alacak Askısı', kategori: 'islem', baslik: `${f.dosya_no} · Alacak Vefat Askısında`, sahipRol: await rolId(db, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Fatura', nesneKimligi: f.kimlik }); continue; }
    for (const [ad, g, rol] of BAS) {
      if (gecen < g) continue;
      const r = await db.query(`INSERT INTO alacak_takip_adimi (fatura_ref, basamak, sorumlu_rol) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING kimlik`, [f.kimlik, ad, rol]);
      if (!r.rowCount) continue;
      if (g === 60) { await alacakYoluAc(db, { kimlik: f.kimlik, dosya_ref: f.dosya_ref, dosya_no: f.dosya_no, musteri_turu: f.musteri_turu, kalan: R2(Number(f.acik_eur)) }); n++; continue; } // YG-912
      if (g === 1 && f.musteri_turu === 'Sigorta Şirketi') { // D-040: sigortaya ihtar gitmez, hatırlatma e-postası (BLD-75)
        const sg = (await db.query(`SELECT t.eposta, s.sigortaci_adi FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [f.dosya_ref])).rows[0];
        if (sg?.eposta && f.fatura_no) await sigortayaHazirla(db, { dosya: f.dosya_ref, tur: 'BLD-75', nesne: f.kimlik, alici: sg.eposta, konu: `${f.dosya_no} Ödeme Hatırlatması`, metin: await metinGetir(db, 'BLD-75', 'tr', { Kurum: sg.sigortaci_adi ?? '', 'Dosya No': f.dosya_no, 'fatura no': f.fatura_no, vade: gunAy(f.vade), tutar: tutar(Number(f.toplam_tl ?? 0)) }) });
      }
      if (g === 1 && f.musteri_turu !== 'Sigorta Şirketi') { // YG-897, D-194: vade ertesi gün Ödeme Hatırlatması (BLD-28)
        const yt = (await db.query(`SELECT t.telefon, t.eposta, d.yazisma_dili FROM dosya d JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [f.dosya_ref])).rows[0];
        if (yt) await yatTarafinaYaz(db, { olay: `bld28:${f.kimlik}`, kod: 'BLD-28', dil: dilKod(yt.yazisma_dili), konu: `${f.dosya_no} Ödeme Hatırlatması`, telefon: yt.telefon, eposta: yt.eposta, alanlar: { 'Dosya No': f.dosya_no, 'File No': f.dosya_no, vade: gunAy(f.vade), 'due date': gunAy(f.vade), 'bağlantı': webAdresi, link: webAdresi } });
      }
      await kartAc(db, { tur: 'Alacak Takibi', kategori: 'islem', baslik: `${f.dosya_no} · Alacak Takibi: ${ad}`, ozet: f.musteri_turu === 'Sigorta Şirketi' ? 'Sigorta şirketine yazılı ihtar gönderilmez; muhatabı arayınız.' : f.proforma_no, oncelik: g >= 30 ? 'Yüksek' : 'Normal', sahipRol: await rolId(db, rol), nesneTuru: 'Fatura', nesneKimligi: f.kimlik });
      n++;
    }
  }
  n += await krediUyarilari(db);
  // YG-908: 30 günü aşan açık avans için erken uyarı.
  for (const a of (await db.query(`SELECT o.kimlik, o.tutar_eur, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM odeme_talebi o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.tur = 'Avans' AND o.durum = 'Gönderildi' AND o.olusturma_zamani < $1::timestamptz - interval '30 days'`, [simdi])).rows) {
    if (await birKez(db, 'acik_avans_30', a.kimlik)) { await kartAc(db, { tur: 'Açık Avans', kategori: 'islem', baslik: `${a.dosya_no} · 30 Günü Aşan Açık Avans`, ozet: `${tutar(Number(a.tutar_eur))} EUR`, oncelik: 'Yüksek', sahipRol: await rolId(db, MFM), nesneTuru: 'Ödeme Talebi', nesneKimligi: a.kimlik }); n++; }
  }
  return n;
}

let webAdresi = '';
const ON_MUHASEBE = ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı']; // YG-1080
const ON_MUHASEBE_HATA = 'Ön muhasebe kayıtları yalnız CEO, Genel Müdür Yardımcısı, Ticari İşler Direktörü ve Muhasebe ve Finans Uzmanına açıktır.';
/**
 * YG-885: nihai (teknik) kabulden 48 saat geçtiği hâlde proforma hazırlanmamışsa Muhasebe ve Finans Uzmanına ve Ticari İşler Direktörüne;
 * muhasebeye iletilen proformanın faturası 48 saatte girilmemişse Muhasebe Hizmetine ve Muhasebe ve Finans Uzmanına bir kez bildirim gider.
 */
export async function proformaSureIsle(db: Db, simdi = new Date()): Promise<number> {
  const al = async (roller: string[]) => (await db.query(`SELECT DISTINCT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND r.rol_adi = ANY($1)`, [roller])).rows.map((x) => x.kullanici_ref as string);
  let n = 0;
  for (const d of (await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM kabul_kaydi k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kabul_turu = 'Nihai Kabul' AND k.olusturma_zamani <= $1::timestamptz - interval '48 hours' AND k.olusturma_zamani > $1::timestamptz - interval '30 days'
      AND NOT EXISTS (SELECT 1 FROM musteri_faturasi f WHERE f.dosya_ref = d.kimlik AND f.olusturma_zamani >= k.olusturma_zamani) AND d.statu <> 'Kapalı'`, [simdi])).rows) {
    if (!(await birKez(db, 'proforma-48', d.kimlik))) continue;
    await bildir(db, { olay: `proforma-48:${d.kimlik}`, kullanicilar: await al(['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü']), baslik: `${d.dosya_no} · Proforma Gecikti`, ozet: 'Teknik kabulden 48 saat geçti; proforma hazırlanmadı.', oncelik: 'Yüksek' }, simdi); n++;
  }
  for (const f of (await db.query(`SELECT f.kimlik, f.proforma_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.durum = 'Muhasebeye İletildi' AND f.fatura_no IS NULL AND f.muhasebe_iletim_zamani <= $1::timestamptz - interval '48 hours'`, [simdi])).rows) {
    if (!(await birKez(db, 'fatura-48', f.kimlik))) continue;
    await bildir(db, { olay: `fatura-48:${f.kimlik}`, kullanicilar: await al(['Muhasebe Hizmeti', 'Muhasebe ve Finans Uzmanı']), baslik: `${f.dosya_no} · ${f.proforma_no} · Fatura Gecikti`, ozet: 'Proforma muhasebeye iletileli 48 saat geçti; fatura bilgisi girilmedi.', oncelik: 'Yüksek' }, simdi); n++;
    // YG-546: fatura no kayda alınmadan alacak takibi başlamaz; Muhasebe ve Finans Uzmanı fatura bilgisini muhasebeden alıp işler.
    await kartAc(db, { tur: 'Fatura No Bekleniyor', kategori: 'gorev', baslik: `${f.dosya_no} · ${f.proforma_no} · Fatura No Bekleniyor`, ozet: 'Fatura no kayda alınmadığı için alacak takibi başlamadı; fatura no, tarih ve PDF\'i muhasebe hizmetinden alıp işleyiniz.', oncelik: 'Yüksek', sahipRol: await rolId(db, TICARI), nesneTuru: 'Fatura', nesneKimligi: f.kimlik });
  }
  return n;
}

/**
 * YG-784: taahhüt riski (teslim tarihini 7 gün geçen açık sipariş) ve firma riski (son 90 günde iki ve üzeri Majör uygunsuzluk) erken uyarısı.
 * YG-838: güvence kesintisi son hakedişten 12 ay sonra Muhasebe ve Finans Uzmanına iade görevi olarak düşer.
 */
export async function riskUyariIsle(db: Db, simdi = new Date()): Promise<number> {
  const rolu = async (r: string) => (await db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND x.rol_adi = $1`, [r])).rows.map((z) => z.kullanici_ref as string);
  let n = 0;
  for (const s of (await db.query(`SELECT s.kimlik, s.siparis_no, s.teslim_tarihi::text t, s.hazirlayan_ref FROM tedarik_siparisi s WHERE s.statu IN ('Verildi', 'Kısmi Teslim') AND s.teslim_tarihi < $1::date - 7`, [istanbulBugun(simdi)])).rows) {
    if (!(await birKez(db, 'siparis-gecikme-7', s.kimlik))) continue;
    await bildir(db, { olay: `siparis-gecikme:${s.kimlik}`, kullanicilar: [s.hazirlayan_ref, ...await rolu('Tedarik Uzmanı')], baslik: `${s.siparis_no} · Teslim 7 Günü Aştı`, ozet: `Söz verilen teslim: ${s.t.split('-').reverse().join('.')}`, oncelik: 'Yüksek' }, simdi); n++;
  }
  for (const f of (await db.query(`SELECT k.kimlik, k.ticari_unvan, k.kayit_rolleri, count(*)::int n FROM uygunsuzluk u JOIN kurulus k ON k.kimlik = u.sorumlu_firma_ref WHERE u.sinif IN ('Majör', 'Kritik') AND u.statu <> 'Geçersiz' AND u.olusturma_zamani > $1::timestamptz - interval '90 days' GROUP BY 1, 2, 3 HAVING count(*) >= 2`, [simdi])).rows) {
    const ay = istanbulBugun(simdi).slice(0, 7);
    if (!(await birKez(db, 'firma-risk-majoer', `${f.kimlik}:${ay}`))) continue;
    await bildir(db, { olay: `firma-risk:${f.kimlik}:${ay}`, kullanicilar: [...await rolu('Strateji ve Paydaş İlişkileri Direktörü'), ...(f.kayit_rolleri?.includes('Tedarikçi') ? await rolu('Tedarik Uzmanı') : [])], /* CEO 25.11.2026: sicil kararı Strateji ve Paydaş İlişkileri Direktöründe; tedarikçide Tedarik Uzmanı de bilgilenir */ baslik: `${f.ticari_unvan} · Firma Riski`, ozet: `Son 90 günde ${f.n} Majör veya Kritik uygunsuzluk.`, oncelik: 'Yüksek' }, simdi); n++;
  }
  for (const e of (await db.query(`SELECT e.kimlik, e.is_emri_no, sum(h.kesinti)::float kes, max(h.olusturma_zamani) son FROM is_emri e JOIN hakedis h ON h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi' WHERE e.guvence_iade_zamani IS NULL GROUP BY 1, 2 HAVING sum(h.kesinti) > 0 AND max(h.olusturma_zamani) <= $1::timestamptz - interval '12 months'`, [simdi])).rows) {
    await isEmriGuncelle(db, { kimlik: e.kimlik }, { guvence_iade_zamani: simdi });
    await kartAc(db, { tur: 'Güvence Kesintisi İadesi', kategori: 'islem', baslik: `${e.is_emri_no} · Güvence Kesintisi İadesi`, ozet: `${tutar(e.kes)} EUR güvence kesintisi 12 ayını doldurdu; firmaya iade ödemesini planlayınız.`, sahipRol: await rolId(db, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'İş Emri', nesneKimligi: e.kimlik }); n++;
  }
  return n;
}

/**
 * YG-773: önceki ayda eksper bedeli girilen kartelalı teklif kalemlerinde teklif tutarının eksper bedeline oranı (ortalama sapma, eksperin
 * altında/üstünde kalan kalem sayısı, en çok sapan 5 kartela kodu) her ayın ilk çalışmasında Ticari İşler Direktörüne bildirilir.
 */
export async function kartelaEksperRaporuIsle(db: Db, simdi = new Date()): Promise<number> {
  const ay = new Date(Date.UTC(istanbulYil(simdi), istanbulAy(simdi) - 1, 1)); const donem = ay.toISOString().slice(0, 7);
  if (!(await birKez(db, 'kartela-eksper-raporu', donem))) return 0;
  const l = (await db.query(`SELECT k.kartela_kodu, k.tutar_eur::float t, e.eksper_tutar_eur::float e FROM eksper_karsilastirma e JOIN fiyat_teklifi_kalemi k ON k.kimlik = e.kalem_ref
      WHERE k.kartela_kodu IS NOT NULL AND e.eksper_tutar_eur > 0 AND e.zaman >= $1::date AND e.zaman < ($1::date + interval '1 month')`, [`${donem}-01`])).rows as { kartela_kodu: string; t: number; e: number }[];
  const al = (await db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND x.rol_adi = 'Ticari İşler Direktörü'`)).rows.map((r) => r.kullanici_ref as string);
  if (!al.length) return 0;
  const sap = l.map((x) => ({ kod: x.kartela_kodu, s: (x.t - x.e) / x.e * 100 }));
  const ort = sap.length ? Math.round(sap.reduce((a, x) => a + x.s, 0) / sap.length * 10) / 10 : null;
  const en = [...sap].sort((a, b) => Math.abs(b.s) - Math.abs(a.s)).slice(0, 5).map((x) => `${x.kod} %${String(Math.round(x.s * 10) / 10).replace('.', ',')}`);
  const ozet = sap.length ? `${sap.length} kalem · ortalama sapma %${String(ort).replace('.', ',')} · eksperin üstünde ${sap.filter((x) => x.s > 0).length}, altında ${sap.filter((x) => x.s < 0).length} · en çok sapan: ${en.join(', ')}` : 'Bu dönemde eksper bedeli girilen kartelalı kalem yok.';
  await bildir(db, { olay: `kartela-eksper:${donem}`, kullanicilar: al, baslik: `Kartela – Eksper Konum Raporu · ${donem}`, ozet }, simdi);
  return 1;
}

/** YG-897: Ödeme Alındı (BLD-27); sigortaya ve vefat işaretli dosyaya gitmez. */
/** YG-900: sigortada şirketin girilmiş ödeme günü (yoksa sigorta_vade_gun, en çok 30); kurumsalda sözleşme vadesi (yoksa fatura günü); diğerlerinde fatura günü. */
export async function tahsilatVadeGunu(db: Db, dosya: string, muhatap: string): Promise<number> {
  if (muhatap === 'Sigorta Şirketi') {
    const v = (await db.query(`SELECT v.gun FROM dosya_sigorta_kaydi k JOIN sozlesme_odeme_vadesi v ON lower(v.sigortaci_adi) = lower(trim(k.sigortaci_adi)) WHERE k.dosya_ref = $1`, [dosya])).rows[0]?.gun;
    return v ?? Math.min(30, Number(await parametre(db, 'sigorta_vade_gun')));
  }
  if (muhatap === 'Kurumsal Müşteri') return (await db.query(`SELECT v.gun FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref JOIN kurumsal_kurum k ON k.taraf_ref = y.yat_sahibi_ref JOIN sozlesme_odeme_vadesi v ON v.kurum_ref = k.kimlik WHERE d.kimlik = $1`, [dosya])).rows[0]?.gun ?? 0;
  return 0;
}

async function odemeAlindi(c: Db, dosya: string, muhatap: string, tarih: string) {
  if (muhatap === 'Sigorta Şirketi') return;
  const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti, t.telefon, t.eposta FROM dosya d LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d || d.vefat_isareti || (!d.telefon && !d.eposta)) return;
  await yatTarafinaYaz(c, { olay: `bld27:${dosya}:${tarih}:${Math.random()}`, kod: 'BLD-27', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Ödemeniz Alındı`, telefon: d.telefon, eposta: d.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, tarih: gunAy(tarih), date: gunAy(tarih), 'bağlantı': webAdresi, link: webAdresi } });
}


kapanisKaydet('Ödeme Talebi', async (c, k, karar) => {
  const t = (await c.query(`SELECT o.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti FROM odeme_talebi o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Reddet') { await c.query(`UPDATE odeme_talebi SET durum = 'Reddedildi' WHERE kimlik = $1`, [t.kimlik]); return; }
  if (karar !== 'Onayla') return;
  await c.query(`UPDATE odeme_talebi SET durum = 'Gönderildi' WHERE kimlik = $1`, [t.kimlik]);
  await belgeUret(c, { tur: 'Ödeme Talebi', nesne: t.kimlik, dosya: t.dosya_ref });
  const y = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [t.dosya_ref])).rows[0];
  // YG-1446: sigorta muhataplı avans talebi BLD-32 ile sigorta şirketine e-postayla gider (K-241 ikili teyit); ödeme bilgileri şirket bilgisinden.
  if (t.muhatap === 'Sigorta Şirketi' && t.tur === 'Avans') {
    const sg = (await c.query(`SELECT tr.eposta, s.sigortaci_adi, f.teklif_no, f.surum_no AS surum FROM dosya_sigorta_kaydi s JOIN dosya_tarafi tr ON tr.kimlik = s.sigorta_taraf_ref LEFT JOIN fiyat_teklifi f ON f.kimlik = $2 WHERE s.dosya_ref = $1`, [t.dosya_ref, t.teklif_ref])).rows[0];
    if (sg?.eposta) {
      const sb = await import('./sirket_bilgisi.js'); const odeme = (await sb.sirketBilgisi(c, 'lgm_odeme_bilgileri')) ?? (await sb.lgmHesapMetni(c, dilKod(t.yazisma_dili))) ?? '[ödeme bilgileri]'; // HSP-1
      const dil = dilKod(t.yazisma_dili); const a = { Kurum: sg.sigortaci_adi ?? '', Institution: sg.sigortaci_adi ?? '', 'Dosya No': t.dosya_no, 'File No': t.dosya_no, 'Teklif No / Sürüm': `${sg.teklif_no ?? ''}${sg.surum ? ` / ${sg.surum}` : ''}`, 'Quotation No / Version': `${sg.teklif_no ?? ''}${sg.surum ? ` / ${sg.surum}` : ''}`, tutar: tutar(Number(t.tutar_eur)), amount: tutar(Number(t.tutar_eur)), 'son tarih': gunAy(t.son_tarih), 'due date': gunAy(t.son_tarih), 'ödeme bilgileri': odeme, 'payment details': odeme };
      await sigortayaHazirla(c, { dosya: t.dosya_ref, tur: 'BLD-32', nesne: t.kimlik, alici: sg.eposta, konu: `${t.dosya_no} Avans Ödeme Talebi`, metin: await metinGetir(c, 'BLD-32', dil, a) });
    }
  }
  if (y && !t.vefat_isareti && t.muhatap !== 'Sigorta Şirketi') await yatTarafinaYaz(c, { olay: `bld26:${t.kimlik}`, kod: 'BLD-26', dil: dilKod(t.yazisma_dili), konu: `${t.dosya_no} Ödeme Talebi`, telefon: y.telefon, eposta: y.eposta, alanlar: { 'Dosya No': t.dosya_no, 'File No': t.dosya_no, 'ödeme türü': t.tur, 'payment type': t.tur, 'son tarih': gunAy(t.son_tarih), 'due date': gunAy(t.son_tarih), 'bağlantı': webAdresi, link: webAdresi } });
});

kapanisKaydet('Proforma', async (c, k, karar) => {
  if (karar === 'Onayla') { const f = (await c.query(`UPDATE musteri_faturasi SET durum = 'Proforma' WHERE kimlik = $1 RETURNING dosya_ref`, [k.nesne_kimligi])).rows[0]; await belgeUret(c, { tur: 'Proforma', nesne: k.nesne_kimligi!, dosya: f.dosya_ref }); }
  else if (karar === 'Reddet') await c.query(`UPDATE musteri_faturasi SET durum = 'Reddedildi' WHERE kimlik = $1`, [k.nesne_kimligi]);
});

kapanisKaydet('Firma Ödeme Talimatı', async (c, k, karar) => {
  const t = (await c.query(`SELECT kimlik, hakedis_ref FROM odeme_talimati WHERE kimlik = $1::uuid`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') { await odemeTalimatiKayitGuncelle(c, { kimlik: esit(t.kimlik) }, { durum: 'Onaylandı' }); await c.query(`UPDATE odeme_talimati SET acil_onayli = true WHERE kimlik = $1 AND acil_gerekce IS NOT NULL`, [t.kimlik]); // SDL-M3: acil istisna aynı kartta
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(c, (await c.query(`SELECT dosya_ref FROM hakedis WHERE kimlik = $1`, [t.hakedis_ref])).rows[0]?.dosya_ref); } // K32: Firma Ödemesi kartı
  else if (karar === 'Reddet') { await odemeTalimatiKayitGuncelle(c, { kimlik: esit(t.kimlik) }, { durum: 'Reddedildi' }); await c.query(`UPDATE hakedis SET statu = 'Doğrulandı' WHERE kimlik = $1`, [t.hakedis_ref]); await hakedisMahsubuGuncelleKalanEur(c, [t.kimlik]); }
});

/** T3-201: fatura bilgisi düzeltmesini durduran mali kayıtlar; engel yoksa null. */
export async function faturaDuzeltmeEngeli(c: Db, fatura: string): Promise<string | null> {
  const f = (await c.query(`SELECT m.durum, m.dosya_ref, d.statu FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kimlik = $1`, [fatura])).rows[0];
  if (!f || !['Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'].includes(f.durum)) return 'Fatura bilgisi girilmemiş proformada düzeltme yapılmaz.';
  if (f.statu === 'Kapalı') return 'Dosya kapanmıştır; fatura bilgisi programda düzeltilemez.';
  if ((await c.query(`SELECT 1 FROM tahsilat WHERE fatura_ref = $1 LIMIT 1`, [fatura])).rowCount) return 'Bu faturaya tahsilat kaydedilmiştir; fatura bilgisi programda düzeltilemez.';
  for (const [t, ad] of [['kur_farki_faturasi', 'kur farkı faturası'], ['alacak_duzeltmesi', 'alacak düzeltmesi'], ['fatura_itirazi', 'fatura itirazı']] as const)
    if ((await c.query(`SELECT 1 FROM ${t} WHERE fatura_ref = $1 LIMIT 1`, [fatura])).rowCount) return `Bu faturaya bağlı ${ad} kaydı vardır; fatura bilgisi programda düzeltilemez.`;
  const tl = (await c.query(`SELECT string_agg(h.hakedis_no, ', ') n FROM odeme_talimati t JOIN hakedis h ON h.kimlik = t.hakedis_ref WHERE h.dosya_ref = $1 AND t.durum <> 'Reddedildi'`, [f.dosya_ref])).rows[0]?.n as string | null;
  if (tl) return `Firma ödeme talimatı açılmış hakediş var (${tl}); önce talimatın reddedilmesi gerekir, ödenmişse düzeltme yapılamaz.`;
  if ((await c.query(`SELECT 1 FROM tedarikci_faturasi x JOIN tedarik_siparisi s ON s.kimlik = x.siparis_ref WHERE s.dosya_ref = $1 AND x.odeme_zamani IS NOT NULL LIMIT 1`, [f.dosya_ref])).rowCount) return 'Bu dosyada ödenmiş tedarikçi faturası vardır; fatura bilgisi programda düzeltilemez.';
  return null;
}
kapanisKaydet('Fatura Bilgisi Düzeltme', async (c, k, karar, yapan) => {
  if (karar !== 'Onayla') return;
  const engel = await faturaDuzeltmeEngeli(c, k.nesne_kimligi!); if (engel) throw Object.assign(new Error(engel), { statusCode: 409 });
  const f = (await c.query(`SELECT m.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kimlik = $1 FOR UPDATE OF m`, [k.nesne_kimligi])).rows[0];
  await c.query(`UPDATE musteri_faturasi SET durum = 'Muhasebeye İletildi', fatura_no = NULL, fatura_tarihi = NULL, kur = NULL, kur_tarihi = NULL, toplam_tl = NULL, vade = NULL, kdv_tl = NULL, fatura_pdf_ref = NULL, fatura_giren_ref = NULL, kur_kaynagi = NULL, kur_gerekcesi = NULL, muhasebe_gelis_zamani = NULL, gec_islendi = false, duzeltme_sayisi = duzeltme_sayisi + 1 WHERE kimlik = $1 AND durum IN ('Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi')`, [f.kimlik]);
  // Önceki bildirime göre girilmiş (talimatı açılmamış) firma faturaları boşaltılır; firma yeni bildirimdeki tarih ve kurla yeniden girer.
  const hk = (await c.query(`UPDATE hakedis SET firma_fatura_no = NULL, firma_fatura_tarihi = NULL, firma_fatura_kuru = NULL, firma_fatura_belge_ref = NULL, fatura_iade_gerekcesi = 'Müşteri faturası bilgisi düzeltildi', fatura_iade_zamani = now(), fatura_iade_eden_ref = $2 WHERE dosya_ref = $1 AND firma_fatura_no IS NOT NULL AND statu <> 'Reddedildi' RETURNING kimlik`, [f.dosya_ref, yapan])).rowCount;
  const ozet = `${f.dosya_no} için daha önce gönderilen Fatura Düzenleme Bildirimi geçersizdir; yeni bildirim gelince faturanızı yeni bildirimdeki tarih ve kurla düzenleyiniz.${hk ? ' Girdiğiniz fatura bilgisi bu nedenle boşaltıldı.' : ''}`;
  const kurulus = (await c.query(`SELECT DISTINCT kurulus_ref FROM is_emri WHERE dosya_ref = $1 AND statu NOT IN ('İptal', 'Yerine Geçti', 'Taslak') UNION SELECT DISTINCT kurulus_ref FROM tedarik_siparisi WHERE dosya_ref = $1 AND statu NOT IN ('Taslak', 'Onay Bekliyor', 'İptal')`, [f.dosya_ref])).rows.map((x) => x.kurulus_ref as string);
  for (const kr of kurulus) await bildir(c, { olay: `fatura-duzeltme:${f.kimlik}:${Number(f.duzeltme_sayisi ?? 0) + 1}:${kr}`, kullanicilar: (await firmaKisileri(c, kr)).map((x) => x.kullanici_ref), baslik: `${f.dosya_no} · Fatura Düzenleme Bildirimi Geçersiz`, ozet, oncelik: 'Yüksek' });
  await izYaz(c, { aktor: yapan, eylem: 'Fatura Bilgisi Düzeltildi', nesneTuru: 'Fatura', nesneKimligi: f.kimlik, eski: { no: f.fatura_no, tarih: f.fatura_tarihi, kur: f.kur, kurTarihi: f.kur_tarihi, kurKaynagi: f.kur_kaynagi, toplamTl: f.toplam_tl }, gerekce: k.ozet ?? undefined, sonuc: 'Başarılı' });
});

kapanisKaydet('Teslim İstisnası', async (c, k, karar) => {
  if (karar === 'Onayla') await dosyaAlanYaz(c, k.nesne_kimligi!, { teslim_istisnasi: true });
});

kapanisKaydet('İzin Talebi', async (c, k, karar) => {
  const t = (await c.query(`SELECT * FROM izin_talebi WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  // YG-1057: 10 gün ve üzeri izinde birim amiri onay vermeden önce izin dönemine rol vekâleti atanmış olmalıdır.
  if ((karar === 'Onayla' || karar === 'Onaya Gönder') && t.durum === 'Birim Amirinde' && Number(t.gun) >= 10
    && !(await c.query(`SELECT 1 FROM vekalet WHERE asil_ref = $1 AND durum = 'Aktif' AND baslangic_tarihi <= $3 AND bitis_tarihi >= $2`, [t.personel_ref, t.baslangic, t.bitis])).rowCount)
    throw Object.assign(new Error('10 gün ve üzeri izinde önce izin dönemi için rol vekâleti atanmalıdır (Vekâlet ekranı).'), { statusCode: 409 });
  if (karar === 'Onayla') {
    await c.query(`UPDATE izin_talebi SET durum = 'Onaylandı' WHERE kimlik = $1`, [t.kimlik]);
    if (t.izin_turu === 'Yıllık') await c.query(`UPDATE izin_bakiyesi SET kullanilan = kullanilan + $3 WHERE personel_ref = $1 AND yil = $2`, [t.personel_ref, new Date(t.baslangic).getUTCFullYear(), t.gun]);
    await (await import('./ik.js')).izinPuantaja(c, t); // YG-953
    // SDL-M7: tek kademede onaylanan kısa izin Genel Müdür Yardımcısına ve İnsan Kaynaklarına bilgi olarak gider (onay istemez).
    if (Number(t.gun) <= Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'izin_tek_kademe_gun'`)).rows[0]?.deger ?? 5)) {
      const ad = (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [t.personel_ref])).rows[0]?.ad_soyad ?? '';
      const bilgi = [...await rolSahipleri(c, await rolId(c, 'Genel Müdür Yardımcısı')), ...await rolSahipleri(c, await rolId(c, 'İnsan Kaynakları Uzmanı'))].filter((x) => x !== t.personel_ref);
      const tarih = (d: Date | string) => new Date(d).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
      if (bilgi.length) await bildir(c, { olay: `izin-bilgi:${t.kimlik}`, kullanicilar: [...new Set(bilgi)], baslik: `Bilgi: İzin Onaylandı · ${ad}`, ozet: `${t.izin_turu} izni, ${tarih(t.baslangic)}–${tarih(t.bitis)}, ${t.gun} iş günü; bağlı yönetici onayladı.` });
    }
  } else if (karar === 'Onaya Gönder') { await c.query(`UPDATE izin_talebi SET durum = 'İK Kontrolünde' WHERE kimlik = $1`, [t.kimlik]);
  } else if (karar === 'Reddet') await c.query(`UPDATE izin_talebi SET durum = 'Reddedildi' WHERE kimlik = $1`, [t.kimlik]);
});

// YG-920: masraf fişinin görseli personel tarafından fişe bağlanır; Muhasebe ve Finans rolleri görür.
belgeBagiKaydet('Masraf', async (db, k, id) => {
  const t = (await db.query(`SELECT personel_ref FROM personel_masraf_fisi WHERE kimlik::text = $1`, [id])).rows[0]; if (!t) return 'yok';
  if (t.personel_ref === k) return 'tamam';
  // CEO-1: CEO adına girilen fişin görselini hazırlayan CEO Asistanı yükler (kağıt fiş görselsiz onaylanmaz).
  if ((await db.query(`SELECT 1 FROM is_karti WHERE nesne_kimligi = $1 AND tur = 'Masraf Fişi' AND hazirlayan_ref = $2 LIMIT 1`, [id, k])).rowCount) return 'tamam';
  return (await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi LIKE 'Muhasebe ve Finans%' LIMIT 1`, [k])).rowCount ? 'tamam' : 'yok';
});
kapanisKaydet('Masraf Fişi', async (c, k, karar) => {
  // YG-920: kağıt fişte fiş görseli yüklenmeden onay verilmez (ara kademe dahil).
  if (karar === 'Onayla' || karar === 'Onaya Gönder') { const f = (await c.query(`SELECT belge_ref, belge_turu FROM personel_masraf_fisi WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0];
    if (f && f.belge_turu === 'Kağıt Fiş' && !f.belge_ref) throw Object.assign(new Error('Fiş görseli yüklenmeden masraf onaylanamaz.'), { statusCode: 409 }); }
  if (karar === 'Onayla') await c.query(`UPDATE personel_masraf_fisi SET durum = 'Onaylandı' WHERE kimlik = $1`, [k.nesne_kimligi]);
  else if (karar === 'Reddet') await c.query(`UPDATE personel_masraf_fisi SET durum = 'Reddedildi' WHERE kimlik = $1`, [k.nesne_kimligi]);
});

// YG-067: Teknik Kapalı'dan Kapalı'ya tahsilat ve firma ödemesi tamamlanınca geçilir.
kapanisKapisi(async (db, d, cikis) => {
  if (cikis !== 'Kapalı') return null;
  if ((await db.query(`SELECT 1 FROM musteri_faturasi WHERE dosya_ref = $1 AND durum NOT IN ('Tahsil Edildi', 'Reddedildi') LIMIT 1`, [d.kimlik])).rowCount) return 'Tahsilat Bekliyor';
  if ((await db.query(`SELECT 1 FROM hakedis WHERE dosya_ref = $1 AND statu NOT IN ('Ödendi', 'Reddedildi') LIMIT 1`, [d.kimlik])).rowCount) return 'Firma Ödemesi Bekliyor';
  return null;
});

onaySonucKaydet('ONY-27', async (c, t, karar, k) => {
  if (karar === 'Reddedildi') { // T3-227: ret teslim kaydını kapatır; Dosya Sorumlusu eksikleri giderip teslimi yeniden başlatır
    const ip = await teslimKaydiKayitGuncelle(c, { dosya_ref: esit(t.dosya_ref), durum: 'Onay Bekliyor' }, { durum: 'İptal' });
    const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
    if (ip.rowCount && d?.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Teslimi Yeniden Başlat', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Sahibi Teslimi Onaylamadı`, ozet: `Yat sahibi teslim onayını vermedi${k.form?.gerekce ? `: ${String(k.form.gerekce).slice(0, 200)}` : ''}. Yat sahibiyle görüşüp eksikleri gideriniz; ardından Teslim bölümünden Teslimi Başlat ile yeniden başlatınız.`, oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
    return;
  }
  if (karar !== 'Onaylandı') return;
  await kartKapat(c, 'Teslimi Yeniden Başlat', t.dosya_ref);
  // YG-475, YG-414: Kabul veya Koşullu Kabul (çekinceli); çekince kayda geçer.
  const ts = (await teslimKaydiKayitGuncelle(c, { dosya_ref: esit(t.dosya_ref), durum: 'Onay Bekliyor' }, { durum: 'Teslim Edildi', teslim_alan: t.alici_ad, teslim_zamani: k.zaman, alici_turu: 'Yat Sahibi', karar: k.form?.teslimKarar === 'Koşullu Kabul' ? 'Koşullu Kabul' : 'Kabul', cekince: k.form?.cekince?.trim() || null }, ['kimlik'])).rows[0];
  if (ts) {
    // YG-1451: tutanak (FR-OPS-010) ve eki Garanti Belgesi (FR-KLT-010) yat sahibine aynı e-postayla gider; garanti tutanaktan sonra üretilir.
    const dn = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, (SELECT eposta FROM dosya_tarafi WHERE dosya_ref = d.kimlik AND aktif AND taraf_rolu IN ('Yat Sahibi', 'Yetkili Temsilci') AND eposta IS NOT NULL ORDER BY taraf_rolu = 'Yat Sahibi' DESC LIMIT 1) eposta FROM dosya d WHERE d.kimlik = $1`, [t.dosya_ref])).rows[0];
    await belgeUret(c, { tur: 'Teslim Tutanağı', nesne: ts.kimlik, dosya: t.dosya_ref });
    await belgeUret(c, { tur: 'Garanti Belgesi', nesne: ts.kimlik, dosya: t.dosya_ref, gonder: dn?.eposta ? { olay: `teslim-paketi:${ts.kimlik}`, eposta: dn.eposta, konu: `${dn.dosya_no} Yat Teslim Tutanağı ve Garanti Belgesi`, metin: `${dn.dosya_no} Yat Teslim Tutanağı ve Garanti Belgesi`, ekle: ['Teslim Tutanağı'] } : undefined });
  } // YG-624
  // DNT-147: koşullu (çekinceli) kabulde çekince Dosya Sorumlusuna görev olarak düşer; önceden yalnız tutanağa yazılıyordu, kimse ele almıyordu.
  if (ts && k.form?.teslimKarar === 'Koşullu Kabul') {
    const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
    if (d?.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Teslim Çekincesi', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Sahibinin Teslim Çekincesi`, ozet: (k.form?.cekince?.trim() || 'Çekince belirtilmedi').slice(0, 300), oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, sonZaman: new Date(Date.now() + 2 * 86_400_000), nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
  }
  await tesisSerbestBirak(c, t.dosya_ref, t.alici_ad); // YG-554
  // SDL-K15: yat sahibi teslimi onayladı; kapanış kontrolleri yeşilse dosya kendiliğinden kapanır, eksikse Dosya Sorumlusuna tek görev düşer.
  if (ts) await (await import('./kapanis_ozeti.js')).kapanisKendiliginden(c, t.dosya_ref);
});

/**
 * YG-928; SDL-M2 (CEO 31.12.2026, karar 105): hesap karantinada başlar; onay tek kademedir (Ticari İşler Direktörü). Geri arama teyidi ayrı görev değildir,
 * onay kartında zorunlu alandır (aranan numara, aranan kişi, arama zamanı); teyit olmadan onay verilmez. Hesabı giren onaylayamaz (iki kişi kuralı). Önceki hesap silinmez.
 */
export async function bankaHesabiAc(c: PoolClient, g: { kurulus: string; iban: string; giren: string }): Promise<string> {
  const temiz = g.iban.replace(/\s/g, '').toUpperCase();
  const u = (await c.query(`SELECT ticari_unvan, kurumsal_telefon FROM kurulus WHERE kimlik = $1`, [g.kurulus])).rows[0];
  const r = (await c.query(`INSERT INTO banka_hesabi (kurulus_ref, iban, giren_ref) VALUES ($1,$2,$3) RETURNING kimlik`, [g.kurulus, temiz, g.giren])).rows[0];
  const rol = (ad: string) => rolId(c, ad);
  await kartAc(c, { tur: 'Banka Hesabı Onayı', baslik: `${u.ticari_unvan} · Banka Hesabı Onayı`, ozet: `IBAN: ${temiz} · Sicildeki Telefon: ${u.kurumsal_telefon ?? 'kayıtlı değil'} · Onaydan önce sicildeki numaradan geri arayıp kartta aranan numara, kişi ve zamanı yazınız`, hazirlayan: g.giren, ayrik: [g.giren], zincir: [await rol('Ticari İşler Direktörü')] /* SDL-M2: tek kademe */, nesneTuru: 'Banka Hesabı', nesneKimligi: r.kimlik });
  return r.kimlik;
}

/** SDL-M2: onay kartındaki geri arama teyidi alanları; eksik veya geçersizse hata metni döner. */
export function geriAramaHatasi(a?: Record<string, unknown>): string | null {
  const numara = String(a?.arananNumara ?? '').replace(/[\s()-]/g, ''); const kisi = String(a?.arananKisi ?? '').trim(); const zaman = Date.parse(String(a?.aramaZamani ?? ''));
  if (!/^\+?\d{10,15}$/.test(numara) || kisi.length < 3 || !Number.isFinite(zaman)) return 'Geri arama teyidi zorunludur: aranan numara, aranan kişi ve arama zamanını yazınız.';
  if (zaman > Date.now() + 5 * 60_000 || zaman < Date.now() - 30 * 86_400_000) return 'Arama zamanı son 30 gün içinde ve şu andan önce olmalıdır.';
  return null;
}
kapanisKaydet('Banka Hesabı Onayı', async (c, k, karar, yapan, alanlar) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return; // ara kademe geçişi kaydı değiştirmez
  const h = (await c.query(`SELECT * FROM banka_hesabi WHERE kimlik = $1 AND durum = 'Karantina' FOR UPDATE`, [k.nesne_kimligi])).rows[0];
  if (!h) return;
  if (karar === 'Onayla') {
    // SDL-M2: geri arama teyidi onay kartında zorunlu alandır (daha önce ayrı kayıtla teyit edilmiş hesapta alan aranmaz).
    if (!h.teyit_eden_ref) {
      const e = geriAramaHatasi(alanlar); if (e) throw Object.assign(new Error(e), { statusCode: 400 });
      const zaman = new Date(String(alanlar!.aramaZamani)).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
      await c.query(`UPDATE banka_hesabi SET teyit_eden_ref = $2, teyit_kanali = $3 WHERE kimlik = $1`, [h.kimlik, yapan, `Geri arama · Numara: ${String(alanlar!.arananNumara).trim()} · Kişi: ${String(alanlar!.arananKisi).trim()} · Zaman: ${zaman}`.slice(0, 300)]);
    }
    await c.query(`UPDATE banka_hesabi SET durum = 'İptal' WHERE kurulus_ref = $1 AND durum = 'Geçerli'`, [h.kurulus_ref]);
    await c.query(`UPDATE banka_hesabi SET durum = 'Geçerli', onaylayan_ref = $2 WHERE kimlik = $1`, [h.kimlik, yapan]);
  } else {
    await c.query(`UPDATE banka_hesabi SET durum = 'İptal' WHERE kimlik = $1`, [h.kimlik]);
    await kartlariKapat(c, { tur: 'Banka Geri Arama Teyidi', nesne: h.kimlik, durumDisi: ['Tamamlandı'] });
  }
  const kisiler = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [h.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
  await bildir(c, { olay: `banka-sonuc:${h.kimlik}`, kullanicilar: kisiler, baslik: 'Banka Hesabı', ozet: karar === 'Onayla' ? 'Bildirdiğiniz banka hesabı teyit edildi.' : 'Bildirdiğiniz banka hesabı kabul edilmedi; Paydaş Yönetimi Uzmanı ile görüşmenizi rica ederiz.' });
});

type FaturaBilgisi = { tarih: string; kur: number; kurTarihi: string; kaynak?: string | null };
/** T3-201: elle girilen kurla giden bildirimde kur "TCMB" diye anılmaz (onaylı metin aynı kalır, yalnız kaynak ibaresi değişir). */
const kurKaynagiYaz = (metin: string, g: FaturaBilgisi) => (g.kaynak === 'Elle' ? metin.replace('tarihli TCMB döviz satış kuruyla', 'tarihli döviz satış kuruyla (TCMB yayını bulunmadığından Muhasebe ve Finans Uzmanınca girilen)') : metin);
/**
 * T3-201, T3-205: mali kayıt tarihi denetimi (İstanbul günü). Gelecek tarih ve makul olmayan eski tarih kabul edilmez; hata metni ya da null döner.
 * Vergi hesabına dokunmaz; yalnız girilen tarihin gerçekliğini denetler.
 */
export function maliTarihHatasi(tarih: string | undefined | null, ad: string, geriGun: number): string | null {
  if (!tarih || !/^\d{4}-\d{2}-\d{2}$/.test(tarih) || Number.isNaN(Date.parse(`${tarih}T12:00:00Z`))) return `${ad} alanını takvimden seçiniz.`;
  const bugun = istanbulBugun();
  if (tarih > bugun) return `${ad} bugünden (${gunAy(bugun)}) ileri olamaz.`;
  const alt = new Date(`${bugun}T12:00:00Z`); alt.setUTCDate(alt.getUTCDate() - geriGun);
  if (tarih < alt.toISOString().slice(0, 10)) return `${ad} ${gunAy(alt.toISOString().slice(0, 10))} tarihinden eski olamaz; tarihi kontrol ediniz.`;
  return null;
}
/**
 * DNT-22b (EKSD-10, CEO 22.12.2026: fatura kuru firmadan alınmaz): firma faturasının esası, programın firmaya gönderdiği Fatura Düzenleme Bildirimindeki
 * (BLD-80) tarih ve kurdur. Müşteri faturası doğmayan işte (garanti, iptal, 7 gün kuralı) faturasız iş bildirimindeki tarih ve kur (YG-1482), diğerlerinde
 * dosyanın Esas Müşteri Faturasının tarihi ve kuru (YG-846). Firma faturası girişi ve firma ödeme talimatı kapısı aynı esası kullanır. Yeni bildirim önce gelir.
 */
export async function faturaBildirimiEsaslari(db: Db, isEmri: string, dosya: string): Promise<{ tarih: string; kur: number; kurTarihi: string | null; faturasiz: boolean }[]> {
  const fsz = (await db.query(`SELECT esas_tarih::text AS tarih, kur::float8 AS kur, kur_tarihi::text AS "kurTarihi", true AS faturasiz FROM faturasiz_is_bildirimi WHERE kaynak_turu = 'İş Emri' AND kaynak_ref = $1 ORDER BY esas_tarih DESC`, [isEmri])).rows;
  return fsz.length ? fsz : (await db.query(`SELECT fatura_tarihi::text AS tarih, kur::float8 AS kur, kur_tarihi::text AS "kurTarihi", false AS faturasiz FROM musteri_faturasi WHERE dosya_ref = $1 AND fatura_no IS NOT NULL AND fatura_tarihi IS NOT NULL AND kur IS NOT NULL ORDER BY fatura_tarihi DESC`, [dosya])).rows;
}
/** DNT-22b: firmanın yazdığı fatura tarihi bildirimdeki tarihle aynı olmalıdır; kur bildirimden alınır. Hata metni ya da kullanılacak kur döner. */
async function firmaFaturaKuru(db: Db, isEmri: string, dosya: string, tarih: string): Promise<{ kur: number } | { hata: string; kod: number }> {
  const esas = await faturaBildirimiEsaslari(db, isEmri, dosya);
  if (!esas.length) return { kod: 409, hata: 'Fatura Düzenleme Bildirimi henüz gönderilmemiştir; faturanızı bildirim geldikten sonra bildirimdeki tarih ve kurla düzenleyiniz.' };
  const e = esas.find((x) => x.tarih === tarih);
  return e ? { kur: e.kur } : { kod: 400, hata: `Fatura tarihinin Fatura Düzenleme Bildirimindeki tarihle (${gunAy(esas[0]!.tarih)}) aynı olmasını rica ederiz.` };
}
const firmaKisileri = async (db: Db, kurulus: string) => (await db.query(`SELECT u.kullanici_ref, h.e_posta FROM kurulus_kullanici u JOIN kullanici_hesabi h ON h.kimlik = u.kullanici_ref WHERE u.kurulus_ref = $1`, [kurulus])).rows as { kullanici_ref: string; e_posta: string | null }[];

/** YG-421, K-193 (BLD-80 Rev., CEO 17.11.2026): firmaya fatura düzenleme bildirimi. TL tutar KDV hariç; kesinti yoksa cümle çıkmaz; fatura açıklaması iş emri ve hakediş numarasıyla.
 *  anahtar: müşteri faturası kimliği veya faturasız işte 'faturasiz' (YG-1482). Tutar sıfırsa gönderilmez. */
export async function bld80Gonder(db: Db, e: { kimlik: string; is_emri_no: string; kurulus_ref: string; dosya_ref: string; tutar: number | string | null }, g: FaturaBilgisi, anahtar: string): Promise<boolean> {
  if (!(Number(e.tutar) > 0)) return false;
  const kisi = await firmaKisileri(db, e.kurulus_ref);
  const kes = [...(await db.query(`SELECT coalesce(sum(kesinti), 0)::float k FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [e.kimlik])).rows.filter((x) => x.k > 0).map((x) => `%5 garanti kesintisi ${tutar(x.k)} EUR`),
    ...(await db.query(`SELECT tur, sum(tutar_eur)::float t FROM hakedis_mahsubu WHERE kurulus_ref = $1 AND dosya_ref = $2 AND statu IN ('Onaylandı', 'Uygulandı') GROUP BY tur`, [e.kurulus_ref, e.dosya_ref])).rows.map((x) => `${x.tur} ${tutar(x.t)} EUR`)];
  const hk = (await db.query(`SELECT string_agg(hakedis_no, ', ' ORDER BY sira_no) n FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [e.kimlik])).rows[0]?.n as string | null;
  const metin = kurKaynagiYaz((await metinGetir(db, 'BLD-80', 'tr', { 'İş Emri No': e.is_emri_no, tarih: gunAy(g.tarih), 'kur tarihi': gunAy(g.kurTarihi), kur: String(g.kur).replace('.', ','), tutar: tutar(Number(e.tutar)), 'tutar TL': tutar(Math.round(Number(e.tutar) * Number(g.kur) * 100) / 100), 'kesinti türü ve tutarı': kes.length ? kes.join('; ') : '§YOK§', 'fatura açıklama metni': hk ? `${e.is_emri_no} numaralı iş emri – ${hk} numaralı hakediş` : `${e.is_emri_no} numaralı iş emri`, 'bağlantı': webAdresi }))
    .replace(/ ?Bu işe ilişkin kesintiler: §YOK§\./, ''), g);
  await bildir(db, { olay: `bld80:${anahtar}:${e.kimlik}`, kullanicilar: kisi.map((x) => x.kullanici_ref), baslik: `${e.is_emri_no} · Fatura Düzenleme Bildirimi`, ozet: metin });
  for (const x of kisi) if (x.e_posta) await disGonder(db, { olay: `bld80:${anahtar}:${e.kimlik}:${x.kullanici_ref}`, eposta: x.e_posta, konu: `${e.is_emri_no} Fatura Düzenleme Bildirimi`, metin });
  return true;
}

/** YG-1429, BLD-97 (MTN-1, CEO 18.11.2026): tedarikçiye fatura düzenleme bildirimi; müşteri bilgisi yazılmaz. */
export async function bld97Gonder(db: Db, s: { kimlik: string; siparis_no: string; kurulus_ref: string; kdv_haric_eur: number | string }, g: FaturaBilgisi, anahtar: string): Promise<boolean> {
  const eurT = Number(s.kdv_haric_eur);
  if (!(eurT > 0)) return false; // T3-213: tutarı sıfır olan siparişe bildirim gitmez (BLD-80 ile aynı kural)
  const kisi = await firmaKisileri(db, s.kurulus_ref);
  const metin = kurKaynagiYaz(await metinGetir(db, 'BLD-97', 'tr', { 'Sipariş No': s.siparis_no, tarih: gunAy(g.tarih), 'kur tarihi': gunAy(g.kurTarihi), kur: String(g.kur).replace('.', ','), tutar: tutar(eurT), 'tutar TL': tutar(Math.round(eurT * Number(g.kur) * 100) / 100), 'bağlantı': webAdresi }), g);
  await bildir(db, { olay: `bld97:${anahtar}:${s.kimlik}`, kullanicilar: kisi.map((x) => x.kullanici_ref), baslik: `${s.siparis_no} · Fatura Düzenleme Bildirimi`, ozet: metin });
  for (const x of kisi) if (x.e_posta) await disGonder(db, { olay: `bld97:${anahtar}:${s.kimlik}:${x.kullanici_ref}`, eposta: x.e_posta, konu: `${s.siparis_no} Fatura Düzenleme Bildirimi`, metin });
  return true;
}

/** Faturaya tahsilat yazar; tek tek ve sigorta toplu ödemesinde aynı kural işler (YG-902). */
/**
 * V-1309 (TST-1 bulgusu): aynı teklife bağlı ödeme taleplerinden (avans, ara ödeme, parça, nihai) tahsil edilen tutar o teklifin faturasına mahsup edilir;
 * fatura işin tamamı için düzenlenir, müşteriden yalnız kalan istenir. Proforma oluşturulurken ve ödeme talebi tahsilatında yeniden hesaplanır.
 */
export async function avansMahsubu(c: Db, teklif: string): Promise<void> {
  const f = (await c.query(`SELECT kimlik, toplam_eur - dusulen_eur AS toplam_eur, durum FROM musteri_faturasi WHERE teklif_ref = $1 AND durum <> 'Reddedildi' ORDER BY olusturma_zamani DESC LIMIT 1 FOR UPDATE`, [teklif])).rows[0]; // DNT-Ö5: düşülen tutar tahsil edilmez
  if (!f) return;
  const t = Number((await c.query(`SELECT (SELECT coalesce(sum(x.tutar_eur), 0) FROM tahsilat x JOIN odeme_talebi o ON o.kimlik = x.odeme_talebi_ref WHERE o.teklif_ref = $1 AND o.tur <> 'Acil Tedbir Bedeli')
    + (SELECT coalesce(sum(x.tutar_eur), 0) FROM tahsilat x WHERE x.fatura_ref = $2) t`, [teklif, f.kimlik])).rows[0].t);
  const yeni = R2(Math.min(t, Number(f.toplam_eur)));
  const durum = ['Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'].includes(f.durum) ? (yeni >= Number(f.toplam_eur) ? 'Tahsil Edildi' : yeni > 0 ? 'Kısmi Tahsil' : 'Faturalandı') : f.durum;
  await c.query(`UPDATE musteri_faturasi SET tahsil_edilen_eur = $2, durum = $3 WHERE kimlik = $1`, [f.kimlik, yeni, durum]);
}

export async function faturaTahsilatIsle(c: Db, g: { fatura: string; tutar: number; tarih: string; kanal: string; referans: string | null; giren: string; ucuncuKisi?: string | null; topluOdeme?: string | null }) {
  const f = (await c.query(`SELECT * FROM musteri_faturasi WHERE kimlik = $1 FOR UPDATE`, [g.fatura])).rows[0];
  if (!f || !['Faturalandı', 'Kısmi Tahsil'].includes(f.durum)) throw Object.assign(new Error('Tahsilat faturalanmış kayda girilir.'), { statusCode: 409 });
  const yeni = R2(Number(f.tahsil_edilen_eur) + g.tutar); const istenen = R2(Number(f.toplam_eur) - Number(f.dusulen_eur ?? 0)); // DNT-Ö5
  if (yeni > istenen) throw Object.assign(new Error('Tahsilat fatura tutarının üzerindedir; fazla ödeme iade akışından yürütülür.'), { statusCode: 409 });
  await c.query(`INSERT INTO tahsilat (fatura_ref, dosya_ref, tutar_eur, tarih, kanal, referans, giren_ref, ucuncu_kisi_ref, toplu_odeme_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [f.kimlik, f.dosya_ref, g.tutar, g.tarih, g.kanal, g.referans, g.giren, g.ucuncuKisi ?? null, g.topluOdeme ?? null]);
  const durum = yeni >= istenen ? 'Tahsil Edildi' : 'Kısmi Tahsil';
  await c.query(`UPDATE musteri_faturasi SET tahsil_edilen_eur = $2, durum = $3 WHERE kimlik = $1`, [f.kimlik, yeni, durum]);
  await odemeAlindi(c, f.dosya_ref, f.muhatap, g.tarih);
  if (durum === 'Tahsil Edildi') await maliKapanisGorevi(c, f.dosya_ref); // T3-230: tek tek ve sigorta toplu ödemesinde aynı kapanış yolu
  return { durum, kalan: R2(istenen - yeni) };
}

/** YG-948: İş Kanunu m.53 kıdeme göre yıllık izin hakkı; bir yıl tamamlanmadan hak doğmaz. */
const tamYil = (bas: string, tarih: string) => {
  const g = new Date(`${bas}T00:00:00Z`); const t = new Date(`${tarih}T00:00:00Z`);
  let yil = t.getUTCFullYear() - g.getUTCFullYear(); if (t.getUTCMonth() < g.getUTCMonth() || (t.getUTCMonth() === g.getUTCMonth() && t.getUTCDate() < g.getUTCDate())) yil--;
  return yil;
};
/** YG-948, V-1110: doğum tarihi girilmişse 18 ve daha küçük ile 50 ve daha büyük yaştaki personelin yıllık izni 20 günden az olamaz. */
export function yillikIzinHakki(iseGiris: string, tarih: string, dogum?: string | null): number {
  const yil = tamYil(iseGiris, tarih);
  const hak = yil < 1 ? 0 : yil <= 5 ? 14 : yil < 15 ? 20 : 26;
  if (!hak || !dogum) return hak;
  const yas = tamYil(dogum, tarih);
  return yas <= 18 || yas >= 50 ? Math.max(hak, 20) : hak;
}
/** Bakiye kaydı yoksa personel kartındaki işe giriş tarihinden hesaplanarak açılır; hak doğmamışsa null. */
export async function izinBakiyesi(db: Pool | PoolClient, personel: string, yil: number, tarih: string): Promise<{ hak: number; kullanilan: number } | null> {
  const bk = (await db.query(`SELECT hak, kullanilan FROM izin_bakiyesi WHERE personel_ref = $1 AND yil = $2`, [personel, yil])).rows[0];
  if (bk) return { hak: Number(bk.hak), kullanilan: Number(bk.kullanilan) };
  const k = (await db.query(`SELECT ise_giris_tarihi::text g, dogum_tarihi::text d FROM personel_karti WHERE kullanici_ref = $1`, [personel])).rows[0];
  if (!k) return null;
  const hak = yillikIzinHakki(k.g, tarih, k.d); if (!hak) return null;
  await db.query(`INSERT INTO izin_bakiyesi (personel_ref, yil, hak) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [personel, yil, hak]);
  return { hak, kullanilan: 0 };
}

const MUHASEBE = 'Muhasebe Hizmeti';
const muhasebeHizmetiMi = async (db: Pool | PoolClient, k: string) => Boolean((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [k, MUHASEBE])).rowCount);
const MUHASEBE_GORUR = ['Muhasebeye İletildi', 'Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'];
/** YG-1025: fatura PDF'i proforma kaydına bağlanır; Muhasebe Hizmeti ve Muhasebe ve Finans Uzmanı yükler. */
belgeBagiKaydet('Müşteri Faturası', async (db, k, id) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return 'yok';
  const f = (await db.query(`SELECT dosya_ref, durum FROM musteri_faturasi WHERE kimlik = $1`, [id])).rows[0]; if (!f) return 'yok';
  if (await muhasebeHizmetiMi(db, k)) return MUHASEBE_GORUR.includes(f.durum) ? 'tamam' : 'yetkisiz';
  return (await dosyaErisimi(db, k, f.dosya_ref)) ? 'tamam' : 'yetkisiz';
});

/** F4: POST /hakedis/:id/odeme-talimati işlevinin iç çağrısı (yönlendirmeler kurulunca dolar). */
type OdemeTalimatiIcCagri = (hakedis: string, kullanici: string) => Promise<{ kod: number; govde: Record<string, unknown> }>; // U2-007 (K37): kayıt ic_cagri.ts'de, havuza göre
/**
 * F4 (CEO 26.12.2026): firmaya ödeme talimatı. Hakediş doğrulanmış ve firma faturası girilmişse talimat taslağı program tarafından, dosyanın Muhasebe ve Finans
 * Uzmanı adına (hazırlayan) bütün mevcut denetimlerle (IBAN, SGK ve vergi yazısı, İSG eğitimi, fatura tarihi ve kuru, mükerrer fatura, tahsilat oranı) oluşturulur;
 * Ticari İşler Direktörü yalnız onaylar (mevcut onay kuralı ve görev ayrılığı). Denetimlerden biri tutmazsa talimat açılmaz; eksik giderilince yeniden denenir
 * (ya da uzman eski düğmeyle hazırlar). Acil ödeme istisnası talimat onaylandıktan sonra koşullu kalır. Hazırlanan talimatın kimliği veya null döner.
 */
export async function odemeTalimatiKendiliginden(db: Pool, hakedis: string): Promise<string | null> {
  const h = (await db.query(`SELECT h.statu, h.firma_fatura_no, d.ticari_sorumlu_ref FROM hakedis h JOIN dosya d ON d.kimlik = h.dosya_ref WHERE h.kimlik = $1`, [hakedis])).rows[0];
  const odemeTalimatiIcCagri = icCagri<OdemeTalimatiIcCagri>('odemeTalimati', db);
  if (!h || h.statu !== 'Doğrulandı' || !h.firma_fatura_no || !h.ticari_sorumlu_ref || !odemeTalimatiIcCagri) return null;
  if ((await db.query(`SELECT 1 FROM odeme_talimati WHERE hakedis_ref = $1 AND durum <> 'Reddedildi' LIMIT 1`, [hakedis])).rowCount) return null;
  const r = await odemeTalimatiIcCagri(hakedis, h.ticari_sorumlu_ref);
  if (r.kod !== 200) { await izYaz(db, { aktor: null, eylem: 'Ödeme Talimatı Kendiliğinden Hazırlanamadı', nesneTuru: 'Hakediş', nesneKimligi: hakedis, gerekce: String(r.govde.hata ?? '').slice(0, 300), sonuc: 'Başarısız', kanal: 'Sistem' }); return null; }
  await izYaz(db, { aktor: null, eylem: 'Ödeme Talimatı Kendiliğinden Hazırlandı', nesneTuru: 'Hakediş', nesneKimligi: hakedis, yeni: { talimat: r.govde.kimlik, hazirlayan: 'Muhasebe ve Finans Uzmanı' }, sonuc: 'Başarılı', kanal: 'Sistem' });
  return String(r.govde.kimlik);
}

/** Teslimin başlatılması (açık işlem içinde, dosya kilitli): teslim kaydı açılır, firmanın teslim talebi karşılanır ve yat sahibine ONY-27 teslim onayı gider. */
async function teslimBaslatIslem(c: PoolClient, g: { d: Record<string, any>; sah: Record<string, any>; secilen: string; rol: string; envanterEksik?: string; baslatan: string; webAdresi: string }): Promise<void> {
  const { d, sah } = g; const id = d.kimlik as string;
  await kartKapat(c, 'Teslimi Yeniden Başlat', id);
  const dil = dilKod(d.yazisma_dili);
  const s0 = (await c.query(`SELECT metin FROM sablon_metni WHERE kod = 'ONY-27' AND dil = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [dil])).rows[0];
  const zaman = new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  const alan = { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'bağlantı': g.webAdresi, link: g.webAdresi, Yat: d.yat_adi, Yacht: d.yat_adi, 'tarih saat': zaman, 'date time': zaman };
  const kut = kutuAyikla(s0.metin).kutular.map((k) => ({ ad: k.replace(/\[([^\]]+)\]/g, (_t, a: string) => (alan as Record<string, string>)[a] ?? a), zorunlu: true }));
  await teslimKaydiKayitEkle(c, { dosya_ref: id, teslim_eden_ref: g.secilen, envanter_eksik: g.envanterEksik?.trim() || null, teslim_eden_rolu: g.rol, baslatan_ref: g.baslatan }, []); // YG-724, YG-1434
  await kartKapat(c, 'Teslim Talebi', id); // DNT-139: firmanın teslim talebi teslim başlatılınca karşılanır; önceden 24 saatte kendiliğinden uyuşmazlığa yükseliyordu
  await (await import('./uyum.js')).uyumOlay(c, 'teslim', 'Dosya', id); // YG-1546
  await onayTalebiAc(c, { dosya: id, ony: 'ONY-27', dil, alanlar: alan, baslikAlanlari: alan, kutular: kut, formTuru: 'Teslim Kararı', taraf: sah.kimlik, kullanici: sah.kullanici_ref, aliciAd: sah.kisi_adi_soyadi, telefon: sah.telefon, eposta: sah.eposta, belgeAdi: 'Teslim Tutanağı', hazirlayan: g.baslatan, gun: 7, webAdresi: g.webAdresi });
  await teslimBelgeleriniHazirla(c, id); // Y-01 (K38): onaya sunulan Teslim Tutanağı ve Garanti Belgesi onaydan önce (onay alanları boş) üretilir
}

/**
 * Y-01 (K38): yat sahibinin onayına sunulan Teslim Tutanağı ve eki Garanti Belgesi onaydan ÖNCE üretilir (onay alanları boş, onay bekleyen sürüm); yat sahibi onay ekranında
 * belgeyi görüp onay verebilir. Onay verilince ONY-27 sonucu aynı kaydı yeniden kuyruğa alır ve onaylı sürüm (onay kodu ve teslim alanla) yeni sürüm olarak üretilir.
 * Onay bekleyen teslim kaydı yoksa ya da belge zaten kuyruktaysa bir şey yapmaz (tekrar çağrılması güvenlidir; onay ekranı açılışı ve zamanlanmış iş de çağırır).
 */
export async function teslimBelgeleriniHazirla(c: Db, dosya: string): Promise<boolean> {
  const k = (await c.query(`SELECT kimlik FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0];
  if (!k) return false;
  let yeni = false;
  for (const tur of ['Teslim Tutanağı', 'Garanti Belgesi'] as const) {
    if ((await c.query(`SELECT 1 FROM belge_uretim WHERE tur = $1 AND nesne = $2`, [tur, String(k.kimlik)])).rowCount) continue;
    await belgeUret(c, { tur, nesne: k.kimlik, dosya }); yeni = true;
  }
  return yeni;
}

/** SDL-K15: kendiliğinden teslimin kullandığı web adresi (yollar kurulurken yazılır). */
let teslimWebAdresi = '';
export const TESLIMI_BASLAT = 'Teslimi Başlat';

/**
 * SDL-K15 (CEO 31.12.2026): teknik kabulden sonra dosya Teslim aşamasına geçince teslim kendiliğinden başlar (açık işlem içinde). Program:
 * tahmini teslim tarihi varsa süre değerlendirmesini "Uzama Yok" yazar; yat sahibinin portal hesabı varsa teslim alıcısını portal hesabıyla doğrulanmış sayar
 * (teslim onayını yat sahibi kendi hesabından kodla verir); Teslime Hazır bildirimini (BLD-12) yapar; teslim edeni sıradaki ilk dolu gruptan seçer ve teslim
 * tutanağını ONY-27 ile yat sahibine gönderir. Bir koşul eksikse (teslim kilidi, yetki, alıcı doğrulaması, teslim eden) Dosya Sorumlusuna tek "Teslimi Başlat"
 * görevi düşer; teslim bugünkü ekrandan sürer.
 */
/**
 * SDL-K15 ve Bölüm 4.2 H15 (CEO 31.12.2026): teslim formu varsayılanlarla gelir; kendiliğinden teslim ve Teslimi Başlat düğmesi aynı varsayılanları yazar:
 * tahmini teslim tarihinin süre değerlendirmesi yoksa "Uzama Yok", teslim alıcısı doğrulanmamışsa ve yat sahibinin portal hesabı varsa "Portal Hesabı".
 * Alıcı doğrulanmış (ya da portal hesabıyla doğrulanabilmiş) ise true döner.
 */
async function teslimVarsayilanlari(c: PoolClient, d: Record<string, any>, sah: Record<string, any>, yapan: string): Promise<boolean> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const id = d.kimlik as string;
  if (d.tahmini_teslim_tarihi && !(await c.query(`SELECT 1 FROM teslim_sure_degerlendirmesi WHERE dosya_ref = $1 AND hedef_tarih = $2`, [id, d.tahmini_teslim_tarihi])).rowCount) {
    await c.query(`INSERT INTO teslim_sure_degerlendirmesi (dosya_ref, hedef_tarih, sonuc, karar_veren_ref) VALUES ($1,$2,'Uzama Yok',$3) ON CONFLICT DO NOTHING`, [id, d.tahmini_teslim_tarihi, yapan]);
    await kartKapat(c, 'Teslim Süresi Değerlendirmesi', id); await kartKapat(c, 'Teslim Süresi Değerlendirmesi Gecikti', id);
  }
  if ((await c.query(`SELECT 1 FROM teslim_alici_dogrulama WHERE dosya_ref = $1`, [id])).rowCount) return true;
  if (!sah.kullanici_ref) return false;
  await c.query(`INSERT INTO teslim_alici_dogrulama (dosya_ref, dosya_tarafi_ref, yontem, aciklama, dogrulayan_ref) VALUES ($1,$2,'Portal Hesabı','SDL-K15: teslim onayı yat sahibinin portal hesabından kodla verilir',$3)`, [id, sah.kimlik, yapan]);
  return true;
}

export async function teslimKendiliginden(c: PoolClient, id: string): Promise<'Başladı' | 'Görev' | null> {
  const d = (await c.query(`SELECT d.*, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1 FOR UPDATE OF d`, [id])).rows[0];
  if (!d || d.statu !== 'Aktif' || d.asama !== 'Teslim' || !d.dosya_sorumlusu_ref) return null;
  if ((await c.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND (durum = 'Onay Bekliyor' OR durum LIKE 'Teslim Edildi%') LIMIT 1`, [id])).rowCount) return null;
  const ds = d.dosya_sorumlusu_ref as string;
  const sah = (await c.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
  const eksik: string[] = [];
  if (!sah) eksik.push('yat sahibi kaydı');
  else if (!(await teslimVarsayilanlari(c, d, sah, ds))) eksik.push('teslim alıcısının doğrulanması (yat sahibinin portal hesabı yok)');
  const engel = await teslimEngeli(c, id) ?? await (await import('./teslim_ek.js')).teslimYetkiEngeli(c, id);
  if (engel) eksik.push(engel.replace(/\.$/, ''));
  const ad = await (await import('./teslim_ek.js')).teslimEdenAdaylari(c, id);
  if (!ad) eksik.push('teslim edecek Teknik Uzman, Saha Koordinatörü veya ekip lideri ataması');
  if (eksik.length || !ad || !sah) {
    if (!(await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [TESLIMI_BASLAT, id])).rowCount)
      await kartAc(c, { tur: TESLIMI_BASLAT, kategori: 'gorev', baslik: `${d.dosya_no} · Teslimi Başlat`, ozet: `Teslim kendiliğinden başlatılamadı: ${eksik.join('; ')}. Eksiği giderip Teslim bölümünden Teslimi Başlat deyiniz.`.slice(0, 500), oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', sahipKullanici: ds, nesneTuru: 'Dosya', nesneKimligi: id });
    return 'Görev';
  }
  if (!d.teslime_hazir_zamani) await (await import('./teslim_ek.js')).teslimeHazirYaz(c, id, teslimWebAdresi);
  await teslimBaslatIslem(c, { d, sah, secilen: ad.kisiler[0]!.kullanici, rol: ad.rol, baslatan: ds, webAdresi: teslimWebAdresi });
  await kartKapat(c, TESLIMI_BASLAT, id);
  await izYaz(c, { aktor: null, eylem: 'Teslim Kendiliğinden Başladı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { teslimEden: ad.kisiler[0]!.kullanici, rol: ad.rol }, gerekce: 'SDL-K15: teknik kabulden sonra teslim kendiliğinden başlar; teslim tutanağı yat sahibine gitti', sonuc: 'Başarılı', kanal: 'Sistem' });
  return 'Başladı';
}

/**
 * Proformayı onaylı tekliften hazırlar (açık işlem içinde). POST /teklif/:id/proforma ve SDL H17 kendiliğinden proforma (proformaKendiliginden) kullanır.
 * yalnizAyni: tutar onaylı teklifle aynı değilse hiçbir şey yazılmaz (kendiliğinden yolda Muhasebe ve Finans Uzmanı bugünkü gibi elle hazırlar).
 */
type ProformaSonucu = { kod: number; hata: string } | { kimlik: string; proformaNo: string; kdvHaric: number; kdv: number; toplam: number; kdvDurumu: string; mahsup: number; kalan: number; onay: 'Gerekmedi' | 'Onaya Gönderildi' };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function proformaHazirla(c: PoolClient, t: any, hazirlayan: string, iz: { oturum?: string; adres?: string; iliski?: string; sistem?: boolean } = {}, yalnizAyni = false): Promise<ProformaSonucu> {
  if (t.statu !== 'Karar' || !['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'].includes(t.karar)) return { kod: 409, hata: 'Proforma onaylı teklife dayanır.' };
  { const bk = (await c.query(`SELECT neden FROM beklemede_isareti WHERE dosya_ref = $1 AND kayit_turu = 'Ticari Serbest Bırakma' AND kaldirilma_zamani IS NULL LIMIT 1`, [t.dosya_ref])).rows[0]; // TZ-2
    if (bk) return { kod: 409, hata: `Ticari serbest bırakma beklemededir (${bk.neden}); işaret kaldırılınca proforma hazırlanır.` }; }
  // T3-233: Ticari İşler Direktörünün gerekçeyle iade ettiği proforma yeniden hazırlanır: eski proforma Reddedildi, kartı Yerine Geçti olur, yenisi güncel hesapla açılır.
  for (const x of (await c.query(`SELECT f.kimlik FROM musteri_faturasi f WHERE f.teklif_ref = $1 AND f.durum = 'İç Onayda' AND EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Proforma' AND k.nesne_kimligi = f.kimlik::text AND k.durum = 'İade Edildi')`, [t.kimlik])).rows) {
    await c.query(`UPDATE musteri_faturasi SET durum = 'Reddedildi' WHERE kimlik = $1 AND durum = 'İç Onayda'`, [x.kimlik]);
    await kartlariKapat(c, { tur: 'Proforma', nesne: x.kimlik, durum: ['İade Edildi'] }, 'Yerine Geçti');
  }
  if ((await c.query(`SELECT 1 FROM musteri_faturasi WHERE teklif_ref = $1 AND durum <> 'Reddedildi'`, [t.kimlik])).rowCount) return { kod: 409, hata: 'Bu teklifin proforması vardır; mevcut proformayı kullanmanızı rica ederiz.' }; // YG-886
  { // DNT-148 (YG-925): proforma teknik kabulden sonra hazırlanır; teklife bağlı onarım veya ek iş emri teknik kabul almadıysa beklenir.
    const ka = (await c.query(`SELECT count(*)::int n FROM is_emri WHERE teklif_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') AND coalesce(teknik_kabul_sonucu, '') NOT IN ('Kabul', 'Koşullu Kabul', 'Paket Kabulü')`, [t.kimlik])).rows[0].n;
    if (ka) return { kod: 409, hata: `Proforma için ${ka} iş emrinin teknik kabulü bekleniyor.` }; }
  if (t.teklif_muhatabi === 'Sigorta Şirketi' && !(await c.query(`SELECT 1 FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 AND sigorta_hasar_dosya_no IS NOT NULL`, [t.dosya_ref])).rowCount) return { kod: 409, hata: 'Sigortaya fatura için Hasar dosya numarası bekleniyor.' }; // YG-451
  const hk = Number((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu = 'Onaylandı'`, [t.kimlik])).rows[0].t);
  const indirim = Number(t.ara_toplam_eur) > 0 ? R2((hk * Number(t.indirim_tutari_eur)) / Number(t.ara_toplam_eur)) : 0;
  const matrah = R2(hk - indirim - Number(t.kesif_mahsubu_eur));
  // YG-878, YG-881: KDV durumu sistemce belirlenir; istisnada yalnız parça ve malzeme KDV'li kalır.
  const malz = Number((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu = 'Onaylandı' AND bedel_turu = 'Malzeme'`, [t.kimlik])).rows[0].t);
  const malzNet = hk > 0 ? R2(malz - (malz * indirim) / hk) : 0;
  if (yalnizAyni && Math.abs(matrah - R2(Number(t.onay_limit_tutari_eur ?? NaN))) >= 0.005) return { kod: 409, hata: 'Proforma tutarı onaylı tekliften farklı.' }; // SDL H17: farklıysa bugünkü yol
  {
    await c.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 FOR UPDATE`, [t.kimlik]); // DNT-26: çift proforma
    if ((await c.query(`SELECT 1 FROM musteri_faturasi WHERE teklif_ref = $1 AND durum <> 'Reddedildi'`, [t.kimlik])).rowCount) return { kod: 409, hata: 'Bu teklifin proforması vardır; mevcut proformayı kullanmanızı rica ederiz.' };
    if ((await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND odeme_yat_sahibine_zamani IS NOT NULL`, [t.dosya_ref])).rowCount) t.teklif_muhatabi = 'Yat Sahibi'; // YG-892
    // DNT-152: KDV muhatap belirlendikten sonra hesaplanır; ödeme yat sahibine geçtiyse sigortanın tevkifatı yat sahibi proformasına taşınmaz.
    const ks = await kdvBelirle(c, t.dosya_ref, t.teklif_muhatabi); const kh = kdvHesapla(matrah, malzNet, Number(t.kdv_orani), ks, hk > 0 && malz >= hk); const kdv = kh.kdv;
    const no = await altNumara(c, t.dosya_no, 'OT');
    const r = (await c.query(`INSERT INTO musteri_faturasi (proforma_no, dosya_ref, teklif_ref, muhatap, kdv_haric_eur, kdv_eur, toplam_eur, kdv_durumu, kdv_orani, kdv_matrahi_eur, tevkifat_orani, tevkifat_eur, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING kimlik`, [no, t.dosya_ref, t.kimlik, t.teklif_muhatabi, matrah, kdv, kh.toplam, ks.durum, t.kdv_orani, kh.taban, ks.tevkifat ? `${ks.tevkifat.pay}/${ks.tevkifat.payda}` : null, kh.tevkifat, hazirlayan])).rows[0];
    // F4 (CEO 26.12.2026, ADM-2 A): proforma onaylı teklifle aynı tutardaysa (KDV hariç; teklifin onaylanan tutarı) Ticari İşler Direktörü onayı istenmez; proforma
    // doğrudan onaylı olur ve muhasebeye gönderilebilir. Tutar farklıysa (kısmi onay, mahsup farkı vb.) mevcut onay kademesi işler.
    const ayni = Math.abs(matrah - R2(Number(t.onay_limit_tutari_eur ?? NaN))) < 0.005;
    if (ayni) {
      await c.query(`UPDATE musteri_faturasi SET durum = 'Proforma' WHERE kimlik = $1`, [r.kimlik]);
      await belgeUret(c, { tur: 'Proforma', nesne: r.kimlik, dosya: t.dosya_ref });
      await izYaz(c, { aktor: iz.sistem ? null : hazirlayan, oturum: iz.oturum, eylem: 'Proforma Onay Gerektirmedi', nesneTuru: 'Fatura', nesneKimligi: r.kimlik, yeni: { proforma: no, tutar: matrah }, gerekce: 'ADM-2 A: proforma onaylı teklifle aynı tutarda', sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
    } else await kartAc(c, { tur: 'Proforma', baslik: `${no} · Proforma Onayı`, ozet: `${tutar(matrah)} EUR (KDV hariç) · Onaylı tekliften farklı tutar (teklif ${tutar(Number(t.onay_limit_tutari_eur ?? 0))} EUR)`, hazirlayan: hazirlayan, zincir: await parasalZincir(c, ['Ticari İşler Direktörü'], await sonMakam(c, matrah)), nesneTuru: 'Fatura', nesneKimligi: r.kimlik });
    await avansMahsubu(c, t.kimlik); // V-1309
    const mahsup = Number((await c.query(`SELECT tahsil_edilen_eur FROM musteri_faturasi WHERE kimlik = $1`, [r.kimlik])).rows[0].tahsil_edilen_eur);
    return { kimlik: r.kimlik, proformaNo: no, kdvHaric: matrah, kdv, toplam: kh.toplam, kdvDurumu: ks.durum, mahsup, kalan: R2(kh.toplam - mahsup), onay: ayni ? 'Gerekmedi' : 'Onaya Gönderildi' };
  }
}

/**
 * SDL H17 (CEO 31.12.2026, kılavuz LGM 5. adım): dosya teknik kapanınca onaylı her teklif için proforma tutarı onaylı teklifle aynıysa program proformayı hazırlar ve
 * muhasebeciye gönderir (POST /fatura/:id/muhasebeye ile aynı kural ve aktarım). Muhasebe ve Finans Uzmanına yalnız bilgi düşer. Tutar farklıysa (kısmi onay vb.) ya da
 * bir engel varsa hiçbir şey yazılmaz; bugünkü yol (Proforma Hazırla, Muhasebeye Gönder) sürer. Faturayı muhasebeci keser; LGM yalnız proforma gönderir.
 */
export async function proformaKendiliginden(db: Db, dosya: string): Promise<string[]> {
  if (!('release' in db)) return []; // yalnız açık işlem içinde (SAVEPOINT); havuzla çağrılırsa bugünkü yol
  const c = db as PoolClient;
  // Hazırlayan ve bilgi alan: dosyanın ticari sorumlusu (Muhasebe ve Finans Uzmanı); atanmamışsa rolün sahipleri. Hazırlayan kayıtta zorunlu; kimse yoksa bugünkü yol.
  const ts = (await c.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.ticari_sorumlu_ref as string | null;
  const mf = ts ? [ts] : await rolSahipleri(c, await rolId(c, TICARI));
  if (!mf.length) return [];
  const gonderilen: string[] = [];
  for (const t of (await c.query(`SELECT f.*, d.dosya_no FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.dosya_ref = $1 AND f.statu = 'Karar'
      AND NOT EXISTS (SELECT 1 FROM musteri_faturasi m WHERE m.teklif_ref = f.kimlik AND m.durum <> 'Reddedildi') ORDER BY f.olusturma_zamani`, [dosya])).rows) {
    await c.query('SAVEPOINT sdl_h17_proforma');
    const r = await proformaHazirla(c, t, mf[0]!, { sistem: true }, true);
    if ('hata' in r || r.onay !== 'Gerekmedi') { await c.query('ROLLBACK TO SAVEPOINT sdl_h17_proforma'); continue; }
    await c.query('RELEASE SAVEPOINT sdl_h17_proforma');
    await c.query(`UPDATE musteri_faturasi SET durum = 'Muhasebeye İletildi', muhasebe_iletim_zamani = now() WHERE kimlik = $1 AND durum = 'Proforma'`, [r.kimlik]); // YG-885
    const aktarim = await (await import('./ticari_baglanti.js')).proformaAktar(c, r.kimlik, null); // YG-1318
    await izYaz(c, { aktor: null, eylem: 'Proforma Kendiliğinden Muhasebeye Gönderildi', nesneTuru: 'Fatura', nesneKimligi: r.kimlik, yeni: { proforma: r.proformaNo, tutar: r.kdvHaric, aktarim }, gerekce: 'SDL H17: dosya teknik kapandı; proforma onaylı teklifle aynı tutarda', sonuc: 'Başarılı', kanal: 'Sistem' });
    await bildir(c, { olay: `sdl-h17:${r.kimlik}`, kullanicilar: mf, baslik: `${t.dosya_no} · Bilgi: Proforma ${r.proformaNo} Muhasebeciye Gönderildi`, ozet: 'Dosya teknik kapandı; proforma onaylı teklifle aynı tutarda olduğundan program hazırlayıp muhasebeciye gönderdi. Faturayı muhasebeci keser.' });
    gonderilen.push(r.proformaNo);
  }
  if (gonderilen.length) await (await import('./ana_adim_karti.js')).anaAdimKartlari(c, dosya); // K32: Fatura ve Tahsilat kartı
  return gonderilen;
}

export function ticariYollari(s: FastifyInstance, b: Baglam) {
  teslimWebAdresi = b.webAdresi;
  webAdresi = b.webAdresi;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);
  const ticariMi = async (k: string) => (await roller(k)).includes(TICARI);
  const teklifGetir = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const t = (await b.db.query(`SELECT f.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.oncelik, d.yazisma_dili FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [id])).rows[0];
    return t && await dosyaErisimi(b.db, k, t.dosya_ref) ? t : undefined;
  };

  // YG-906, YG-907, YG-1474, YG-1493: ödeme talebini Muhasebe ve Finans Uzmanı hazırlar; MF Müdürü kontrol → limite göre son makam. Bireyselde avans erken ifa onayından sonra.
  s.post('/teklif/:id/odeme-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { tur?: string; tutar?: number; sonTarih?: string };
    if (!t) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Ödeme talebini Muhasebe ve Finans Uzmanı hazırlar.' });
    if (!['Avans', 'Ara Ödeme', 'Nihai', 'Parça', 'Acil Tedbir Bedeli'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'Ödeme türünü seçiniz.' });
    if (t.statu !== 'Karar' || !['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'].includes(t.karar)) return y.code(409).send({ hata: 'Ödeme talebi onaylı teklife dayanır.' });
    if (!g.sonTarih) return y.code(400).send({ hata: 'Son ödeme tarihini giriniz.' });
    // Statik 8: son ödeme tarihi takvimde geçerli gün ve bugün veya sonrası olmalıdır.
    if (!isoGunMu(g.sonTarih)) return y.code(400).send({ hata: 'Ödeme Son Tarihini takvimden gün olarak seçiniz.' });
    if (g.sonTarih < istanbulBugun()) return y.code(400).send({ hata: 'Ödeme Son Tarihi bugün veya sonrası olmalıdır.' });
    { const ge = await (await import('./garanti_sigorta.js')).garantiFaturaEngeli(b.db, t); if (ge) return y.code(409).send({ hata: ge }); } // YG-1421
    let tut = Number(g.tutar);
    if (g.tur === 'Avans') {
      const c = (await b.db.query(`SELECT erken_ifa_onayi, cayma_bitis FROM on_bilgilendirme_cayma_kaydi WHERE teklif_ref = $1`, [t.kimlik])).rows[0];
      if (c && !c.erken_ifa_onayi && new Date(c.cayma_bitis) > new Date()) return y.code(409).send({ hata: 'Avans, cayma süresinde erken başlama onayı alındıktan sonra istenmektedir.' });
      tut = avansHesapla(t.musteri_turu, await avansTabani(b.db, t.kimlik), t.oncelik === 'Kritik', await parametre(b.db, 'avans_orani'), await parametre(b.db, 'sigorta_avans_esik_eur'));
      if (await yurtDisiMi(b.db, t.dosya_ref)) tut = await yurtDisiAvans(b.db, t.kimlik, Number(t.genel_toplam_eur), await parametre(b.db, 'avans_orani')); // YG-1461
      if (tut === 0) return y.code(409).send({ hata: 'Bu dosya için avans alınmaz; ayrıca talep açmanıza gerek yoktur.' });
    } else if (g.tur === 'Ara Ödeme' && Number(t.genel_toplam_eur) > 20000) { // YG-906: dilim formülü
      const av = Number((await b.db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM odeme_talebi WHERE teklif_ref = $1 AND tur = 'Avans' AND durum <> 'Reddedildi'`, [t.kimlik])).rows[0].t);
      const ara = Number((await b.db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM odeme_talebi WHERE teklif_ref = $1 AND tur = 'Ara Ödeme' AND durum <> 'Reddedildi'`, [t.kimlik])).rows[0].t);
      const il = await (await import('./ilerleme_hesap.js')).fizikselIlerleme(b.db, { dosya: t.dosya_ref }); // İLR-A (CEO 31.12.2026, T3-113): ortak, tutar ağırlıklı ve güncel hesap
      tut = (await import('./kalan.js')).araOdemeHesapla({ toplam: Number(t.genel_toplam_eur), avans: av, ilerleme: il, onceki: ara });
      if (!(tut > 0)) return y.code(409).send({ hata: 'Tamamlanan yeni dilim bulunmamaktadır.' });
    } else if (g.tur === 'Nihai' && t.musteri_turu === 'Kurumsal Müşteri' && !(Number(g.tutar) > 0)) { // YG-906: kurumsalda teslimde kalan
      const od = Number((await b.db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM odeme_talebi WHERE teklif_ref = $1 AND durum <> 'Reddedildi'`, [t.kimlik])).rows[0].t);
      tut = (await import('./kalan.js')).teslimBakiyesi(Number(t.genel_toplam_eur), od);
      if (!(tut > 0)) return y.code(409).send({ hata: 'Kalan bakiye bulunmamaktadır.' });
    } else if (!(tut > 0)) return y.code(400).send({ hata: 'Tutarı kontrol etmenizi rica ederiz.' });
    return islem(async (c) => {
      await c.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 FOR UPDATE`, [t.kimlik]); // DNT-26: aynı teklife eşzamanlı talep sırayla işlenir
      if (g.tur === 'Avans' && (await c.query(`SELECT 1 FROM odeme_talebi WHERE teklif_ref = $1 AND tur = 'Avans' AND durum <> 'Reddedildi'`, [t.kimlik])).rowCount) throw Object.assign(new Error('Bu teklif için avans talebi vardır.'), { statusCode: 409 }); // DNT-26: çift avans
      if ((await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND odeme_yat_sahibine_zamani IS NOT NULL`, [t.dosya_ref])).rowCount) t.teklif_muhatabi = 'Yat Sahibi'; // YG-892
      const r = (await c.query(`INSERT INTO odeme_talebi (dosya_ref, teklif_ref, tur, tutar_eur, muhatap, son_tarih, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [t.dosya_ref, t.kimlik, g.tur, tut, t.teklif_muhatabi, g.sonTarih, o.kullanici])).rows[0];
      if (g.tur === 'Avans') await kartKapat(c, 'Avans Talebi Hazırla', t.kimlik); // DNT-124
      await kartAc(c, { tur: 'Ödeme Talebi', baslik: `${t.dosya_no} · ${g.tur} Ödeme Talebi`, ozet: `${tutar(tut)} EUR`, hazirlayan: o.kullanici, zincir: await parasalZincir(c, ['Ticari İşler Direktörü'], await sonMakam(c, tut)), nesneTuru: 'Ödeme Talebi', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, tutar: tut };
    });
  });

  // YG-884, YG-885, YG-888: proforma; LGM fatura numarası üretmez. Kalemler yalnız onaylı olanlardan; sigorta ve yat sahibi ayrı.
  // YG-925, YG-068, TZ-2 (CEO 26.11.2026): teknik kabulden sonra proformaya geçiş "Ticari Serbest Bırakma" adımıdır; Muhasebe ve Finans Uzmanı bu adıma Beklemede işareti koyar.
  // Aynı işaret mekanizması (neden, sorumlu, hedef tarih, 10. gün eskalasyonu); dosya statüsü ve sayaçları değişmez; açıkken proforma hazırlanmaz.
  const TICARI_NEDEN = ['Sigorta Onayı', 'Ödeme', 'Girdi Bekleniyor', 'Yetki Bekleniyor'];
  s.post('/dosya/:id/ticari-bekletme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { neden?: string; hedefTarih?: string; mesaj?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Ticari serbest bırakma işaretini Muhasebe ve Finans Uzmanı koyar.' });
    if (!TICARI_NEDEN.includes(g.neden ?? '')) return y.code(400).send({ hata: 'Bekleme nedenini listeden seçiniz.' });
    if (!g.hedefTarih || g.hedefTarih <= istanbulBugun()) return y.code(400).send({ hata: 'Hedef tarih bugünden sonra olmalıdır.' });
    if ((await b.db.query(`SELECT 1 FROM beklemede_isareti WHERE dosya_ref = $1 AND kayit_turu = 'Ticari Serbest Bırakma' AND neden = $2 AND kaldirilma_zamani IS NULL`, [id, g.neden])).rowCount) return y.code(409).send({ hata: 'Bu nedenle açık işaret vardır.' });
    const r = (await beklemedeIsaretiKayitEkle(b.db, { dosya_ref: id, kayit_turu: 'Ticari Serbest Bırakma', neden: g.neden, sorumlu_ref: o.kullanici, hedef_tarih: g.hedefTarih, durum_mesaji: g.mesaj?.trim() || null, sayac_durur: false, olusturan_ref: o.kullanici }, ['kimlik'])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ticari Serbest Bırakma Beklemede', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { neden: g.neden, hedef: g.hedefTarih }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.post('/teklif/:id/proforma', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklifGetir((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Proformayı Muhasebe ve Finans Uzmanı hazırlar.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await proformaHazirla(c, t, o.kullanici, { oturum: o.oturum, adres: i.ip, iliski: i.id });
      if ('hata' in r) { await c.query('ROLLBACK'); return y.code(r.kod).send({ hata: r.hata }); }
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  const fatura = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const f = (await b.db.query(`SELECT m.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.yazisma_dili, d.vefat_isareti FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kimlik = $1`, [id])).rows[0];
    if (f && MUHASEBE_GORUR.includes(f.durum) && await muhasebeHizmetiMi(b.db, k)) return f; // YG-1025
    return f && await dosyaErisimi(b.db, k, f.dosya_ref) ? f : undefined;
  };
  s.post('/fatura/:id/muhasebeye', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await fatura((i.params as { id: string }).id, o.kullanici);
    if (!f) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Bu işlem Muhasebe ve Finans Uzmanına aittir.' });
    if (f.durum !== 'Proforma') return y.code(409).send({ hata: 'Önce proforma onaylanmalıdır.' });
    if (!(await b.db.query(`UPDATE musteri_faturasi SET durum = 'Muhasebeye İletildi', muhasebe_iletim_zamani = now() WHERE kimlik = $1 AND durum = 'Proforma'`, [f.kimlik])).rowCount) return y.code(409).send({ hata: 'Proforma muhasebeye iletilmiştir.' }); // YG-885, DNT-26: çift aktarım
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(b.db, f.dosya_ref); // K32: Fatura ve Tahsilat kartı
    return { durum: 'Muhasebeye İletildi', aktarim: await (await import('./ticari_baglanti.js')).proformaAktar(b.db, f.kimlik, o.kullanici) }; // YG-1318
  });
  // YG-1318, YG-1321: muhasebe programından veya e-fatura entegratöründen gelen, işlenmeyi bekleyen fatura bilgisi (no, tarih, ETTN, PDF).
  s.get('/fatura/:id/gelen-bilgi', oturumlu, async (i, y) => {
    const f = await fatura((i.params as { id: string }).id, i.oturum!.kullanici); if (!f) return yok(y);
    return { gelen: await (await import('./ticari_baglanti.js')).gelenFaturaBilgisi(b.db, f.kimlik) };
  });
  // YG-875, YG-884, YG-900, K-193: fatura no, tarih ve kuru muhasebeden gelince Muhasebe ve Finans Uzmanı girer; kur önceki iş günü TCMB satış; TL tutar nihai; vade sigortada 30 gün.
  // YG-1025: Muhasebe Hizmeti muhasebeye iletilen proformaları ve faturalandırdıklarını görür (maliyet ve firma bilgisi yok).
  // YG-882: KDV tevkifatlı faturalar ayrı listelenir; aylık KDV iade dosyası için CSV dökümü alınır (Muhasebe Hizmeti ve Muhasebe ve Finans Uzmanı).
  s.get('/muhasebe/tevkifatli', oturumlu, async (i, y) => {
    const k = i.oturum!.kullanici; const q = i.query as { ay?: string; bicim?: string };
    const yetkili = (await muhasebeHizmetiMi(b.db, k)) || (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[])`, [k, [MFM, MFMY, 'Muhasebe ve Finans Uzmanı']])).rowCount;
    if (!yetkili) return yok(y);
    if (!/^\d{4}-\d{2}$/.test(q.ay ?? '')) return y.code(400).send({ hata: 'Ayı YYYY-AA biçiminde seçiniz.' });
    const l = (await b.db.query(`SELECT m.fatura_no, m.fatura_tarihi::text fatura_tarihi, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, m.muhatap, m.kdv_matrahi_eur, m.kdv_orani, m.kdv_eur, m.tevkifat_orani, m.tevkifat_eur, m.kur, m.toplam_tl, m.kdv_tl FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.kdv_durumu = 'KDV tevkifatlı' AND m.fatura_no IS NOT NULL AND to_char(m.fatura_tarihi, 'YYYY-MM') = $1 ORDER BY m.fatura_tarihi, m.fatura_no`, [q.ay])).rows;
    if (q.bicim !== 'csv') return { ay: q.ay, faturalar: l, toplamTevkifatEur: Math.round(l.reduce((s, x) => s + Number(x.tevkifat_eur), 0) * 100) / 100 };
    const sayi = (v: unknown) => (v === null || v === undefined ? '' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const h = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const satir = [...(await import('./disa_aktarim.js')).csvUstBilgi('KDV Tevkifatlı Faturalar', `Fatura ayı: ${q.ay!.split('-').reverse().join('.')} · KDV durumu: KDV tevkifatlı`), ['Fatura No', 'Fatura Tarihi', 'Dosya No', 'Muhatap', 'KDV Matrahı (EUR)', 'KDV Oranı', 'KDV (EUR)', 'Tevkifat Oranı', 'Tevkifat (EUR)', 'Kur', 'Toplam (TL)', 'KDV (TL)'].map(h).join(';'),
      ...l.map((x) => [x.fatura_no, x.fatura_tarihi.split('-').reverse().join('.'), x.dosya_no, x.muhatap, sayi(x.kdv_matrahi_eur), x.kdv_orani ?? '', sayi(x.kdv_eur), x.tevkifat_orani ?? '', sayi(x.tevkifat_eur), x.kur ?? '', sayi(x.toplam_tl), sayi(x.kdv_tl)].map(h).join(';'))];
    await izYaz(b.db, { aktor: k, oturum: i.oturum!.oturum, eylem: 'KDV İade Dökümü', nesneTuru: 'Rapor', nesneKimligi: `tevkifat:${q.ay}`, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.type('text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="LGM-KDV-Tevkifatli-Faturalar_${q.ay}.csv"`).send('\uFEFF' + satir.join('\r\n'));
  });
  // YG-892: sigorta şirketi ödemeyi yat sahibine yapacağını bildirince dosya ticari olarak sigortasız işlenir; sonraki proforma, ödeme talebi ve teklif yat sahibine düzenlenir.
  s.post('/dosya/:id/odeme-yat-sahibine', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { dayanak?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[])`, [o.kullanici, ['Muhasebe ve Finans Uzmanı', MFM, MFMY]])).rowCount) return y.code(403).send({ hata: 'Bu kaydı Muhasebe ve Finans Uzmanı veya Ticari İşler Direktörlüğü girer.' });
    if (!g.dayanak?.trim()) return y.code(400).send({ hata: 'Sigorta şirketinin bildiriminin tarih ve sayısını (veya e-posta kaydını) yazınız.' });
    const d = (await b.db.query(`SELECT dosya_no, musteri_turu, dosya_niteligi, odeme_yat_sahibine_zamani, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.musteri_turu !== 'Sigorta Şirketi' && d.dosya_niteligi !== 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Bu kayıt sigorta bağlantılı dosyada yapılır.' });
    if (d.odeme_yat_sahibine_zamani) return y.code(409).send({ hata: 'Bu bildirim dosyaya kaydedilmiştir.' });
    await dosyaAlanYaz(b.db, id, { odeme_yat_sahibine_zamani: SIMDI, odeme_yat_sahibine_dayanak: g.dayanak.trim() });
    if (d.dosya_sorumlusu_ref && d.dosya_sorumlusu_ref !== o.kullanici) await bildir(b.db, { olay: `odeme-yat-sahibine:${id}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Sigorta Ödemeyi Yat Sahibine Yapacak`, ozet: 'Teklif, proforma ve ödeme talepleri yat sahibine düzenlenir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Ödemesi Yat Sahibine', nesneTuru: 'Dosya', nesneKimligi: id, gerekce: g.dayanak.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-1610: ekip süre uyarıları; nihai kabulden 48 saat içinde proforma, muhasebeye iletilen proformada 48 saat içinde fatura bilgisi.
  // YG-1610: belge kontrolü kademesinde bekleyen masraf fişleri; fiş ayrıntısıyla tek listede (karar /is/:id/karar ile verilir).
  s.get('/masraf/belge-kontrol', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await roller(o.kullanici); if (!r.some((x) => ['Muhasebe ve Finans Uzmanı', MFMY].includes(x))) return yok(y);
    return (await b.db.query(`SELECT k.kimlik, k.kademe, cardinality(k.zincir) kademe_sayisi, k.son_zaman, h.ad_soyad personel, CASE WHEN f.masraf_turu = 'Diğer' AND f.masraf_turu_diger IS NOT NULL THEN 'Diğer: ' || f.masraf_turu_diger ELSE f.masraf_turu END masraf_turu, f.fis_tarihi::text, f.tutar_tl, f.kur, f.tutar_eur, f.odenecek_eur, f.belge_turu, f.belge_ozeti, f.belge_ref IS NOT NULL gorsel_var, f.istisna_gerekcesi
      FROM is_karti k JOIN personel_masraf_fisi f ON f.kimlik::text = k.nesne_kimligi JOIN kullanici_hesabi h ON h.kimlik = f.personel_ref
      WHERE k.tur = 'Masraf Fişi' AND k.durum = 'Bekliyor' AND f.personel_ref <> $1 AND k.zincir[k.kademe + 1] IN (SELECT a.rol_ref FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif') ORDER BY k.olusturma_zamani LIMIT 100`, [o.kullanici])).rows;
  });
  s.get('/muhasebe-ekip-sureleri', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici); if (!r.some((x) => ['Muhasebe ve Finans Uzmanı', MFM, 'Ticari İşler Direktörü'].includes(x))) return yok(y);
    const proforma = (await b.db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, k.olusturma_zamani + interval '48 hours' son FROM kabul_kaydi k JOIN dosya d ON d.kimlik = k.dosya_ref
      WHERE k.kabul_turu = 'Nihai Kabul' AND d.statu <> 'Kapalı' AND NOT EXISTS (SELECT 1 FROM musteri_faturasi f WHERE f.dosya_ref = d.kimlik AND f.olusturma_zamani >= k.olusturma_zamani) ORDER BY son LIMIT 50`)).rows;
    const fatura = (await b.db.query(`SELECT f.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, f.proforma_no, f.muhasebe_iletim_zamani + interval '48 hours' son FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref
      WHERE f.durum = 'Muhasebeye İletildi' AND f.fatura_no IS NULL AND f.muhasebe_iletim_zamani IS NOT NULL ORDER BY son LIMIT 50`)).rows;
    return [...proforma.map((x) => ({ kimlik: x.kimlik, baslik: `${x.dosya_no} · Proforma (Nihai Kabulden 48 Saat)`, son: x.son })), ...fatura.map((x) => ({ kimlik: x.kimlik, baslik: `${x.dosya_no} · ${x.proforma_no} · Fatura Bilgisi (48 Saat)`, son: x.son }))].sort((a, c) => +new Date(a.son) - +new Date(c.son));
  });
  // YG-1608: vadesi geçen faturalar; gecikme günü, son takip basamağı ve yazılı ihtar (15. gün basamağı) zamanı.
  s.get('/tahsilat-izleme', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici); if (!r.some((x) => [TICARI, 'Ticari İşler Direktörü', MFM].includes(x))) return yok(y);
    return (await b.db.query(`SELECT f.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, f.fatura_no, f.muhatap, f.vade::text vade, (f.acik_eur)::float kalan, (current_date - f.vade)::int gecikme,
        (SELECT basamak FROM alacak_takip_adimi a WHERE a.fatura_ref = f.kimlik ORDER BY a.zaman DESC LIMIT 1) basamak, (SELECT zaman FROM alacak_takip_adimi a WHERE a.fatura_ref = f.kimlik AND a.basamak = '15 Gün') ihtar
      FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND f.vade < current_date ORDER BY f.vade LIMIT 100`)).rows;
  });
  // YG-1613: Mali Erken Uyarılar; brüt katkı 5 puan düşüşü, bütçe %10 aşımı, müşteri kredi limiti %80 (açık uyarı kartlarından) ve vadesini 15 günden fazla geçen alacak.
  s.get('/mali-erken-uyarilar', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici); if (!r.some((x) => ['Ticari İşler Direktörü', MFM].includes(x))) return yok(y);
    const kartlar = (await b.db.query(`SELECT k.tur, k.baslik, k.ozet, k.olusturma_zamani zaman FROM is_karti k WHERE k.tur IN ('Bütçe Erken Uyarısı', 'Bütçe Aşımı Erken Uyarısı', 'Kredi Limiti Uyarısı') AND k.durum = 'Bekliyor' ORDER BY k.olusturma_zamani DESC LIMIT 50`)).rows;
    const alacak = (await b.db.query(`SELECT 'Alacak 15 Günü Geçti' tur, d.dosya_no || ' · ' || coalesce(f.fatura_no, f.proforma_no) || ' · ' || f.muhatap baslik, to_char(f.acik_eur, 'FM999G999G990D00') || ' EUR · ' || (current_date - f.vade) || ' gün' ozet, f.vade zaman
      FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND f.vade < current_date - 15 ORDER BY f.vade LIMIT 50`)).rows;
    const ad: Record<string, string> = { 'Bütçe Erken Uyarısı': 'Brüt Katkı 5 Puan Altı', 'Bütçe Aşımı Erken Uyarısı': 'Bütçe %10 Aşım', 'Kredi Limiti Uyarısı': 'Müşteri Limiti %80' };
    return [...kartlar.map((x) => ({ ...x, tur: ad[x.tur] ?? x.tur })), ...alacak];
  });
  s.get('/muhasebe/proformalar', oturumlu, async (i, y) => {
    if (!(await muhasebeHizmetiMi(b.db, i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT m.kimlik, m.proforma_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, m.muhatap, m.kdv_haric_eur, m.kdv_eur, m.toplam_eur, m.durum, m.fatura_no, m.fatura_tarihi::text AS fatura_tarihi FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE m.durum = ANY($1) ORDER BY (m.durum = 'Muhasebeye İletildi') DESC, m.proforma_no DESC LIMIT 200`, [MUHASEBE_GORUR])).rows;
  });
  s.post('/fatura/:id/bilgi', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await fatura((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { no?: string; tarih?: string; kur?: number; kurTarihi?: string; pdf?: string; gelis?: string };
    if (!f) return yok(y);
    const muhasebe = await muhasebeHizmetiMi(b.db, o.kullanici); // YG-1025
    if (!muhasebe && !(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Fatura bilgisini Muhasebe Hizmeti veya Muhasebe ve Finans Uzmanı girer.' });
    if (!g.pdf) return y.code(400).send({ hata: 'Fatura PDF dosyasını yüklemenizi rica ederiz.' }); // YG-884: Muhasebe ve Finans Uzmanı da PDF'i dosyaya işler
    // YG-884: muhasebeden geliş zamanı (girilmezse şimdi); gelecek zaman kabul edilmez.
    const gelis = g.gelis ? new Date(g.gelis) : new Date();
    if (Number.isNaN(gelis.getTime()) || gelis.getTime() > Date.now() + 60_000) return y.code(400).send({ hata: 'Faturanın muhasebeden geliş zamanı geçersizdir.' });
    const gec = !muhasebe && Date.now() - gelis.getTime() > 8 * 3_600_000;
    if (g.pdf && (!UUID.test(g.pdf) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Müşteri Faturası' AND bag_kimligi = $2::text`, [g.pdf, f.kimlik])).rowCount)) return y.code(400).send({ hata: 'Fatura PDF dosyası bu proformaya bağlı olmalıdır.' });
    // T3-208: faturalanmış proformada doğru yönlendirme; düzeltme yolu Fatura Bilgisini Düzelt'tir.
    if (['Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi'].includes(f.durum)) return y.code(409).send({ hata: 'Bu proformanın fatura bilgisi girilmiştir. Bilgi yanlışsa Fatura Bilgisini Düzelt ile gerekçeli düzeltme isteyiniz.' });
    if (f.durum !== 'Muhasebeye İletildi') return y.code(409).send({ hata: 'Proforma önce muhasebeye iletilmelidir.' });
    { const eksik = [!g.no?.trim() && 'Fatura No', !g.tarih && 'Fatura Tarihi'].filter(Boolean) as string[];
      if (eksik.length) return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); }
    if (!g.no?.trim() || !g.tarih) return y.code(400).send({ hata: 'Eksik: Fatura No, Fatura Tarihi.' });
    // T3-201: fatura tarihi bugünü (İstanbul) geçemez ve 90 günden eski olamaz.
    { const th = maliTarihHatasi(g.tarih, 'Fatura Tarihi', 90); if (th) return y.code(400).send({ hata: th, eksik: ['Fatura Tarihi'] }); }
    const kurGerekcesi = String((i.body as { kurGerekcesi?: string } | null)?.kurGerekcesi ?? '').trim();
    { // YG-1482 (C1): bireysel müşteri TL ödediyse fatura tarihi ödeme günüdür; böylece fatura kuru ödemedeki kurla aynı olur, kur farkı doğmaz (K-132).
      const t = (await b.db.query(`SELECT max(x.tarih)::text t FROM tahsilat x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.dosya_ref = $1 AND x.odenen_tl IS NOT NULL AND d.musteri_turu = 'Bireysel Müşteri'`, [f.dosya_ref])).rows[0]?.t as string | null;
      if (t && g.tarih !== t) return y.code(409).send({ hata: `Bireysel müşterinin TL ödemesinde fatura tarihi ödeme günüdür (${gunAy(t)}); kur farkı doğmaması için bu tarihi giriniz.` });
    }
    // YG-875, YG-1325: kur sistemce kopyalanır; yayın yoksa elle girilir ve kaynağı kaydedilir.
    const fk = await (await import('./doviz.js')).faturaKuru(b.db, g.tarih, { kur: g.kur, tarih: g.kurTarihi });
    if ('hata' in fk) return y.code(/sistemce/.test(fk.hata) ? 409 : 400).send({ hata: fk.hata });
    // T3-201: elle girilen kur gerekçesiz kabul edilmez (yayın kesintisi, resmî tatil vb.).
    if (fk.kaynak === 'Elle' && g.kur !== undefined && g.kur !== null && kurGerekcesi.length < 5) return y.code(400).send({ hata: 'TCMB yayını bulunmadığı için kuru elle giriyorsunuz; Elle Kur Gerekçesi alanına nedenini yazınız (ör. resmî tatil, yayın kesintisi).', eksik: ['Elle Kur Gerekçesi'] });
    g.kur = fk.kur; g.kurTarihi = fk.tarih;
    if ((await b.db.query(`SELECT 1 FROM musteri_faturasi WHERE fatura_no = $1`, [g.no.trim()])).rowCount) return y.code(409).send({ hata: 'Bu fatura numarası kayıtlıdır.' });
    const vadeGun = await tahsilatVadeGunu(b.db, f.dosya_ref, f.muhatap);
    const vade = new Date(`${g.tarih}T12:00:00Z`); vade.setUTCDate(vade.getUTCDate() + vadeGun);
    // YG-874: KDV TL matrah üzerinden hesaplanır.
    const matrahTl = R2(Number(f.kdv_haric_eur) * Number(g.kur)); const oranK = f.kdv_orani === null ? (Number(f.kdv_haric_eur) > 0 ? (Number(f.kdv_eur) / Number(f.kdv_haric_eur)) * 100 : 0) : Number(f.kdv_orani);
    const kdvTl = R2((R2(Number(f.kdv_matrahi_eur ?? f.kdv_haric_eur) * Number(g.kur)) * oranK) / 100);
    const tevTl = Number(f.kdv_eur) > 0 ? R2((kdvTl * Number(f.tevkifat_eur)) / Number(f.kdv_eur)) : 0;
    const tl = R2(matrahTl + kdvTl - tevTl);
    if (!((await b.db.query(`UPDATE musteri_faturasi SET durum = 'Faturalandı', fatura_no = $2, fatura_tarihi = $3, kur = $4, kur_tarihi = $5, toplam_tl = $6, vade = $7, kdv_tl = $8, fatura_pdf_ref = $9, fatura_giren_ref = $10, kur_kaynagi = $11, muhasebe_gelis_zamani = $12, gec_islendi = $13, kur_gerekcesi = $14 WHERE kimlik = $1 AND durum = 'Muhasebeye İletildi'`, [f.kimlik, g.no.trim(), g.tarih, g.kur, g.kurTarihi, tl, vade.toISOString().slice(0, 10), kdvTl, g.pdf ?? null, o.kullanici, fk.kaynak, gelis, gec, fk.kaynak === 'Elle' ? kurGerekcesi || null : null]))).rowCount) return y.code(409).send({ hata: 'Bu proforma için fatura bilgisi girilmiştir.' }); /* DNT-30 */
    await (await import('./uyum.js')).uyumOlay(b.db, 'fatura', 'Fatura No', g.no.trim()); // YG-1546; UYM-2 (K40): fatura kaydından sonra açılır (kart başlığında dosya numarası), aşağıdaki kanıt bağlama kaydıyla kapanır
    await (await import('./uyum.js')).faturaUyumKaniti(b.db, { dosya: f.dosya_ref, belge: g.pdf, kullanici: o.kullanici, faturaNo: g.no.trim(), faturaTarihi: g.tarih }); // UYM-1: MUM-009 kanıtı fatura kaydıdır
    await avansMahsubu(b.db, f.teklif_ref); // V-1309: mahsup varsa fatura Kısmi Tahsil (veya Tahsil Edildi) olur
    await maliKapanisGorevi(b.db, f.dosya_ref); // T3-230: avans mahsubuyla tamamen tahsil edilen faturada dosya kapanış yolu işler
    await (await import('./ticari_baglanti.js')).gelenFaturaIslendi(b.db, f.kimlik); // YG-1318
    if (gec) await bildir(b.db, { olay: `fatura-gec:${f.kimlik}`, kullanicilar: await rolSahipleri(b.db, await rolId(b.db, 'Muhasebe ve Finans Uzmanı')), baslik: `${f.proforma_no} · Fatura 8 Saatten Geç İşlendi`, ozet: `Fatura ${g.no.trim()} muhasebeden ${gelis.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })} tarihinde gelmiş, dosyaya 8 saatten geç işlenmiştir.` });
    { // YG-530, BLD-101: yat sahibine fatura düzenlendi bildirimi (PDF ekli); sigortaya ve vefat işaretli dosyaya gitmez.
      const yt = (await b.db.query(`SELECT t.telefon, t.eposta, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.musteri_turu, d.vefat_isareti FROM dosya d JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [f.dosya_ref])).rows[0];
      if (yt && !yt.vefat_isareti && yt.musteri_turu !== 'Sigorta Şirketi' && f.muhatap !== 'Sigorta Şirketi') {
        const v = gunAy(vade); const ft = gunAy(g.tarih);
        const metin = await metinGetir(b.db, 'BLD-101', dilKod(yt.yazisma_dili), { 'Dosya No': yt.dosya_no, 'File No': yt.dosya_no, 'fatura no': g.no.trim(), 'invoice no': g.no.trim(), 'fatura tarihi': ft, 'invoice date': ft, vade: v, 'due date': v, 'bağlantı': b.webAdresi, link: b.webAdresi });
        await disGonder(b.db, { olay: `bld101:${f.kimlik}${Number(f.duzeltme_sayisi ?? 0) > 0 ? `:d${f.duzeltme_sayisi}` : ''}`, telefon: yt.telefon, eposta: yt.eposta, konu: `${yt.dosya_no} Faturanız Düzenlendi`, ekler: g.pdf ? [g.pdf] : undefined, metin });
        if (yt.musteri_turu === 'Kurumsal Müşteri') await (await import('./kurumsal.js')).kurumsalaBildir(b.db, f.dosya_ref, { olay: `bld101-kurum:${f.kimlik}${Number(f.duzeltme_sayisi ?? 0) > 0 ? `:d${f.duzeltme_sayisi}` : ''}`, baslik: `${yt.dosya_no} Faturanız Düzenlendi`, ozet: metin }); // YG-530
      }
    }
    // YG-421, K-193: firmaya Fatura Düzenleme Bildirimi (BLD-80); YG-1429: tedarikçiye aynı tarih ve kurla (BLD-97).
    const fb = { tarih: g.tarih, kur: Number(g.kur), kurTarihi: g.kurTarihi!, kaynak: fk.kaynak };
    const anahtar = Number(f.duzeltme_sayisi ?? 0) > 0 ? `${f.kimlik}:d${f.duzeltme_sayisi}` : f.kimlik; // T3-201: düzeltilen faturada bildirim yeniden gider
    for (const e of (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.kurulus_ref, e.dosya_ref, coalesce((SELECT sum(h.bu_donem_brut) FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi'), e.firma_bedeli_eur) AS tutar FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti', 'Taslak') AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'İş Emri' AND x.kaynak_ref = e.kimlik)`, [f.dosya_ref])).rows) await bld80Gonder(b.db, e, fb, anahtar); // MC-6-H: 7. gün bildirimi gitmiş işe yeni tarih verilmez
    for (const sp of (await b.db.query(`SELECT s.kimlik, s.siparis_no, s.kurulus_ref, s.kdv_haric_eur FROM tedarik_siparisi s WHERE s.dosya_ref = $1 AND s.statu NOT IN ('Taslak', 'Onay Bekliyor', 'İptal') AND NOT EXISTS (SELECT 1 FROM faturasiz_is_bildirimi x WHERE x.kaynak_turu = 'Sipariş' AND x.kaynak_ref = s.kimlik)`, [f.dosya_ref])).rows) await bld97Gonder(b.db, sp, fb, anahtar);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Fatura Bilgisi Girildi', nesneTuru: 'Fatura', nesneKimligi: f.kimlik, yeni: { no: g.no, tarih: g.tarih, kur: g.kur, kurKaynagi: fk.kaynak, kurGerekcesi: fk.kaynak === 'Elle' ? kurGerekcesi || null : null, tl }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { toplamTl: tl, vade: vade.toISOString().slice(0, 10) };
  });
  // T3-201, T3-208: yanlış girilen fatura bilgisinin düzeltme yolu. Muhasebe ve Finans Uzmanı gerekçeyle ister, Ticari İşler Direktörü onaylar;
  // onayda proforma "Muhasebeye İletildi"ye döner, eski bilgiler işlem izine yazılır, firma ve tedarikçiye önceki bildirimin geçersiz olduğu bildirilir.
  // Tahsilat, firma ödeme talimatı, ödenmiş tedarikçi faturası, kur farkı faturası, alacak düzeltmesi veya itiraz varsa düzeltme yapılmaz.
  s.post('/fatura/:id/bilgi-duzeltme', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await fatura((i.params as { id: string }).id, o.kullanici); const gerekce = String(((i.body ?? {}) as { gerekce?: string }).gerekce ?? '').trim();
    if (!f) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Fatura bilgisi düzeltmesini Muhasebe ve Finans Uzmanı ister.' });
    if (gerekce.length < 10) return y.code(400).send({ hata: 'Düzeltme Gerekçesi alanına neyin yanlış girildiğini yazınız (en az 10 karakter).', eksik: ['Düzeltme Gerekçesi'] });
    const engel = await faturaDuzeltmeEngeli(b.db, f.kimlik); if (engel) return y.code(409).send({ hata: engel });
    const acildi = await islem(async (c) => {
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('fatura-duzeltme:' || $1))`, [f.kimlik]);
      if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Fatura Bilgisi Düzeltme' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [f.kimlik])).rowCount) return false;
      await kartAc(c, { tur: 'Fatura Bilgisi Düzeltme', baslik: `${f.dosya_no} · ${f.proforma_no} · Fatura Bilgisi Düzeltme`, ozet: `Fatura ${f.fatura_no} · ${gunAy(f.fatura_tarihi)} · kur ${String(Number(f.kur)).replace('.', ',')} (${f.kur_kaynagi ?? 'TCMB'}). Gerekçe: ${gerekce}`, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü')], nesneTuru: 'Fatura', nesneKimligi: f.kimlik });
      return true;
    });
    if (!acildi) return y.code(409).send({ hata: 'Bu fatura için düzeltme isteği Ticari İşler Direktörünün onayını beklemektedir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Fatura Bilgisi Düzeltme İstendi', nesneTuru: 'Fatura', nesneKimligi: f.kimlik, gerekce, eski: { no: f.fatura_no, tarih: f.fatura_tarihi, kur: f.kur, kurTarihi: f.kur_tarihi, kurKaynagi: f.kur_kaynagi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Onaya Gönderildi' };
  });

  // YG-903, YG-904, YG-1460: havale, POS, ödeme bağlantısı; çek/senet yok; kısmi tahsilat; kart üst sınırı 20.000,00 EUR.
  // YG-838: banka mektubu (iş emri veya firma belgesi) Muhasebe ve Finans Uzmanınca iş emrine bağlanır; sonraki hakedişlerde güvence kesintisi yapılmaz.
  s.post('/is-emri/:id/banka-mektubu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string };
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Banka mektubunu Muhasebe ve Finans Uzmanı kaydeder.' });
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const e = (await b.db.query(`SELECT kurulus_ref, dosya_ref FROM is_emri WHERE kimlik = $1`, [id])).rows[0]; if (!e) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!g.belge || !UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND ((bag_turu = 'İş Emri' AND bag_kimligi = $2) OR (bag_turu = 'Kuruluş' AND bag_kimligi = $3::text) OR (bag_turu = 'Dosya' AND bag_kimligi = $4::text))`, [g.belge, id, e.kurulus_ref, e.dosya_ref])).rowCount) return y.code(400).send({ hata: 'Banka mektubu belgesini yükleyip seçiniz.' });
    await isEmriGuncelle(b.db, { kimlik: id }, { banka_mektubu_ref: g.belge });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Banka Mektubu Kaydı', nesneTuru: 'İş Emri', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-851: ödemeyi üstlenen taraf yazılı dayanakla taahhüt kaydı olarak girilir; sigorta şirketi yalnız yazılı taahhüdüyle ödeme yükümlüsü olur.
  s.post('/dosya/:id/odeme-taahhudu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ustlenenTuru?: string; ustlenen?: string; tutar?: number; vade?: string; dayanak?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Ödeme taahhüdünü Muhasebe ve Finans Uzmanı kaydeder.' });
    if (!['Yat Sahibi', 'Kurumsal Müşteri', 'Sigorta Şirketi', 'Üçüncü Kişi'].includes(g.ustlenenTuru ?? '') || !g.ustlenen?.trim()) return y.code(400).send({ hata: 'Ödemeyi üstlenen tarafı seçiniz ve adını yazınız.' });
    if (!(Number(g.tutar) > 0) || !g.dayanak?.trim()) return y.code(400).send({ hata: 'Taahhüt tutarı ve yazılı dayanağı (yazı, e-posta veya YATONET 360 onayı) zorunludur.' });
    const r = (await b.db.query(`INSERT INTO odeme_taahhudu (dosya_ref, ustlenen_turu, ustlenen_adi, tutar_eur, vade, dayanak, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [id, g.ustlenenTuru, g.ustlenen.trim(), R2(Number(g.tutar)), g.vade || null, g.dayanak.trim(), o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Ödeme Taahhüdü', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { ustlenen: g.ustlenen.trim(), tutar: Number(g.tutar) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.get('/dosya/:id/odeme-yukumlulugu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });
    const l = (await b.db.query(`SELECT t.kimlik, t.ustlenen_turu, t.ustlenen_adi, t.tutar_eur::float tutar, t.vade::text, t.dayanak, t.durum, coalesce((SELECT sum(x.tutar_eur) FROM tahsilat x WHERE x.taahhut_ref = t.kimlik), 0)::float odenen FROM odeme_taahhudu t WHERE t.dosya_ref = $1 AND t.durum <> 'İptal' ORDER BY t.olusturma_zamani`, [id])).rows;
    const taahhutler = l.map((x) => ({ ...x, kalan: R2(Math.max(0, x.tutar - x.odenen)) }));
    return { taahhutler, toplamTaahhut: R2(taahhutler.reduce((a, x) => a + x.tutar, 0)), toplamOdenen: R2(taahhutler.reduce((a, x) => a + x.odenen, 0)), kalanYukumluluk: R2(taahhutler.reduce((a, x) => a + x.kalan, 0)) };
  });

  s.post('/tahsilat', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { fatura?: string; odemeTalebi?: string; tutar?: number; tarih?: string; kanal?: string; referans?: string; ucuncuKisi?: string; taksit?: number; taahhut?: string; paraBirimi?: string; tutarTl?: number; odemeBaglantisi?: string; kartKomisyonu?: number };
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Tahsilatı Muhasebe ve Finans Uzmanı kaydeder.' });
    if (g.odemeBaglantisi) { // YG-903: ödeme bağlantısıyla alınan ödeme; tutar, işlem no ve kart komisyonu bağlantıdan gelir (komisyon müşteriye yansıtılmaz)
      if (g.paraBirimi === 'TL') return y.code(400).send({ hata: 'Ödeme bağlantısı EUR tahsilattır.' });
      const ob = await (await import('./ticari_baglanti.js')).odemeBaglantisiTahsilati(b.db, g.odemeBaglantisi, String(g.fatura ?? g.odemeTalebi ?? ''));
      g.kanal = 'Ödeme Bağlantısı'; g.tutar = ob.tutar; g.referans = g.referans?.trim() || ob.islemNo || undefined; g.kartKomisyonu = undefined;
    }
    if (g.kartKomisyonu !== undefined && (g.kanal !== 'POS' || !(Number(g.kartKomisyonu) >= 0))) return y.code(400).send({ hata: 'Kart komisyonu yalnız POS tahsilatında ve sıfır veya pozitif tutar olarak girilir.' });
    if (!['Havale', 'POS', 'Ödeme Bağlantısı'].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Ödeme kanalını havale, POS veya ödeme bağlantısı olarak seçmenizi rica ederiz.' });
    // YG-1482 (C1, CEO 01.12.2026): bireysel müşterinin TL ödemesi ödeme gününden önceki iş gününün TCMB satış kuruyla EUR'ya çevrilir; kalan bakiyeye göre
    // eksik 1,00 EUR karşılığı TL ve altındaysa bakiye kapanır, fark yuvarlama/banka farkı olarak kaydedilir ve müşteriden istenmez; fazla ödeme iade akışındadır.
    // T3-205: tahsilat tarihi bankadaki valör günüdür; bugünden ileri ve bir yıldan eski olamaz.
    { const th = maliTarihHatasi(g.tarih, 'Tahsilat Tarihi', 365); if (th) return y.code(400).send({ hata: th, eksik: ['Tahsilat Tarihi'] }); }
    let tl: { odenen: number; kur: number; kurTarihi: string; fark: number } | null = null;
    if (g.paraBirimi === 'TL') {
      if (!(Number(g.tutarTl) > 0) || !g.tarih || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih)) return y.code(400).send({ hata: 'TL tutar ve ödeme tarihi zorunludur.' });
      const k = g.fatura && UUID.test(g.fatura) ? (await b.db.query(`SELECT (f.acik_eur)::float8 kalan, d.musteri_turu FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [g.fatura])).rows[0]
        : g.odemeTalebi && UUID.test(g.odemeTalebi) ? (await b.db.query(`SELECT (t.tutar_eur - coalesce((SELECT sum(x.tutar_eur) FROM tahsilat x WHERE x.odeme_talebi_ref = t.kimlik), 0))::float8 kalan, d.musteri_turu FROM odeme_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [g.odemeTalebi])).rows[0] : undefined;
      if (!k) return y.code(404).send({ hata: 'Fatura veya ödeme talebi bulunamadı.' });
      if (k.musteri_turu !== 'Bireysel Müşteri') return y.code(400).send({ hata: 'TL tutarla tahsilat bireysel müşteride kullanılır.' });
      const fk = await (await import('./doviz.js')).faturaKuru(b.db, g.tarih);
      if ('hata' in fk) return y.code(409).send({ hata: fk.hata });
      const kalanTl = R2(Number(k.kalan) * fk.kur); const odenen = R2(Number(g.tutarTl));
      if (odenen > kalanTl + 0.01) return y.code(409).send({ hata: `Ödenen ${tutar(odenen)} TL, kalan ${tutar(kalanTl)} TL tutarının üzerindedir; fazla ödeme iade akışından yürütülür.` });
      const kapanir = kalanTl - odenen <= R2(fk.kur); // en fazla 1,00 EUR karşılığı eksik istenmez
      g.tutar = kapanir ? R2(Number(k.kalan)) : R2(odenen / fk.kur);
      tl = { odenen, kur: fk.kur, kurTarihi: fk.tarih, fark: kapanir ? R2(Math.max(0, kalanTl - odenen) / fk.kur) : 0 };
    }
    if (!(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Tahsilat tutarı sıfırdan büyük olmalıdır.', eksik: ['Tahsilat (EUR)'] }); // T3-216
    if (g.kanal !== 'Havale' && Number(g.tutar) > 20000) return y.code(400).send({ hata: '20.000,00 EUR karşılığı üzerindeki tahsilatta havale kullanmanızı rica ederiz.' });
    // YG-1460: POS tek çekimdir (taksit yok); POS ve ödeme bağlantısı banka/ödeme kuruluşu seçimine kadar kapalıdır, o zamana kadar havale (IBAN) kullanılır.
    if (g.taksit !== undefined && Number(g.taksit) !== 1) return y.code(400).send({ hata: 'POS ile ödeme tek çekim olarak alınmaktadır; taksit seçeneği bulunmamaktadır.' });
    if (g.kanal !== 'Havale' && Number((await b.db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'pos_odeme_baglantisi_acik'`)).rows[0]?.deger ?? 0) !== 1) return y.code(409).send({ hata: 'POS ve ödeme bağlantısı banka seçimi tamamlanana kadar kapalıdır; havale (IBAN) ile tahsilat kaydediniz.' });
    // YG-851: tahsilat bir ödeme taahhüdüne bağlanabilir; taahhüt aynı dosyada ve açık olmalıdır.
    const th = g.taahhut ? (UUID.test(g.taahhut) ? (await b.db.query(`SELECT t.kimlik, t.dosya_ref, t.durum FROM odeme_taahhudu t WHERE t.kimlik = $1 AND t.dosya_ref = (SELECT dosya_ref FROM musteri_faturasi WHERE kimlik::text = $2 UNION ALL SELECT dosya_ref FROM odeme_talebi WHERE kimlik::text = $2 LIMIT 1)`, [g.taahhut, g.fatura ?? g.odemeTalebi ?? ''])).rows[0] : undefined) : null;
    if (th === undefined || (th && ['Ödendi', 'İptal'].includes(th.durum))) return y.code(409).send({ hata: 'Ödeme taahhüdü bu dosyada açık değildir.' });
    if (g.ucuncuKisi) { // YG-916: üçüncü kişi ödemesi onaylı kayda bağlıdır
      const u = UUID.test(g.ucuncuKisi) ? (await ucuncuKisiOdemeGuncelleDurum(b.db, [g.ucuncuKisi, g.tutar])).rows[0] : undefined;
      if (!u) return y.code(409).send({ hata: 'Üçüncü kişi ödemesi için onay bekleniyor.' });
    }
    const sonuc = await islem(async (c) => {
      // DNT-27: aynı fatura veya talebe aynı banka referansıyla ikinci tahsilat kaydedilmez (çift kayıt bakiyeyi yanlış kapatırdı).
      if (g.fatura) await c.query(`SELECT 1 FROM musteri_faturasi WHERE kimlik = $1 FOR UPDATE`, [g.fatura]);
      if (g.referans?.trim() && (await c.query(`SELECT 1 FROM tahsilat WHERE (fatura_ref::text = $1 OR odeme_talebi_ref::text = $1) AND lower(trim(referans)) = lower(trim($2)) LIMIT 1`, [String(g.fatura ?? g.odemeTalebi ?? ''), g.referans])).rowCount) throw Object.assign(new Error('Bu banka referansıyla tahsilat kayıtlıdır.'), { statusCode: 409 });
      const r = await tahsilatKaydi(c);
      if (th) { // YG-851: son tahsilat taahhüde bağlanır; kısmi ödeme ve kalan yükümlülük taahhüt üzerinden izlenir (DNT-27: aynı işlemde)
        await c.query(`UPDATE tahsilat SET taahhut_ref = $1 WHERE kimlik = (SELECT kimlik FROM tahsilat WHERE dosya_ref = $2 AND giren_ref = $3 AND taahhut_ref IS NULL ORDER BY olusturma_zamani DESC LIMIT 1)`, [th.kimlik, th.dosya_ref, o.kullanici]);
        await c.query(`UPDATE odeme_taahhudu t SET durum = CASE WHEN (SELECT sum(x.tutar_eur) FROM tahsilat x WHERE x.taahhut_ref = t.kimlik) >= t.tutar_eur THEN 'Ödendi' ELSE 'Kısmi Ödendi' END WHERE t.kimlik = $1 AND t.durum <> CASE WHEN (SELECT sum(x.tutar_eur) FROM tahsilat x WHERE x.taahhut_ref = t.kimlik) >= t.tutar_eur THEN 'Ödendi' ELSE 'Kısmi Ödendi' END`, [th.kimlik]);
      }
      if (tl) { // YG-1482 (C1): TL ödeme bilgisi tahsilata, aynı kur proforma TL tutarına yazılır
        await c.query(`UPDATE tahsilat SET odenen_tl = $2, odeme_kuru = $3, odeme_kur_tarihi = $4, fark_eur = $5 WHERE kimlik = (SELECT kimlik FROM tahsilat WHERE fatura_ref = $1 OR odeme_talebi_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1)`, [g.fatura ?? g.odemeTalebi, tl.odenen, tl.kur, tl.kurTarihi, tl.fark]);
        await c.query(`UPDATE musteri_faturasi SET kur = $2, kur_tarihi = $3, toplam_tl = round(toplam_eur * $2, 2) WHERE dosya_ref = (SELECT dosya_ref FROM tahsilat WHERE fatura_ref = $1 OR odeme_talebi_ref = $1 LIMIT 1) AND durum IN ('İç Onayda', 'Proforma', 'Muhasebeye İletildi')`, [g.fatura ?? g.odemeTalebi, tl.kur, tl.kurTarihi]);
      }
      if (g.odemeBaglantisi) await (await import('./ticari_baglanti.js')).odemeBaglantisiIslendi(c, g.odemeBaglantisi, String(g.fatura ?? g.odemeTalebi)); // YG-903
      else if (g.kartKomisyonu !== undefined) await c.query(`UPDATE tahsilat SET kart_komisyonu_eur = $2 WHERE kimlik = (SELECT kimlik FROM tahsilat WHERE fatura_ref::text = $1 OR odeme_talebi_ref::text = $1 ORDER BY olusturma_zamani DESC LIMIT 1)`, [String(g.fatura ?? g.odemeTalebi), R2(Number(g.kartKomisyonu))]);
      return { ...r, ...(tl ? { odenenTl: tl.odenen, kur: tl.kur, kurTarihi: tl.kurTarihi, farkEur: tl.fark } : {}) };
    });
    async function tahsilatKaydi(c: PoolClient) {
      if (g.fatura) return faturaTahsilatIsle(c, { fatura: g.fatura, tutar: Number(g.tutar), tarih: g.tarih!, kanal: g.kanal!, referans: g.referans ?? null, giren: o.kullanici, ucuncuKisi: g.ucuncuKisi ?? null });
      const t = g.odemeTalebi ? (await c.query(`SELECT * FROM odeme_talebi WHERE kimlik = $1 FOR UPDATE`, [g.odemeTalebi])).rows[0] : undefined;
      if (!t || t.durum !== 'Gönderildi') throw Object.assign(new Error('Ödeme talebi bulunamadı.'), { statusCode: 404 });
      { const once = Number((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM tahsilat WHERE odeme_talebi_ref = $1`, [t.kimlik])).rows[0].t); // DNT-27: fatura yolundaki kuralla aynı
        if (R2(once + Number(g.tutar)) > Number(t.tutar_eur)) throw Object.assign(new Error('Tahsilat ödeme talebi tutarının üzerindedir; fazla ödeme iade akışından yürütülür.'), { statusCode: 409 }); }
      await c.query(`INSERT INTO tahsilat (odeme_talebi_ref, dosya_ref, tutar_eur, tarih, kanal, referans, giren_ref, ucuncu_kisi_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [t.kimlik, t.dosya_ref, g.tutar, g.tarih, g.kanal, g.referans ?? null, o.kullanici, g.ucuncuKisi ?? null]);
      const top = Number((await c.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM tahsilat WHERE odeme_talebi_ref = $1`, [t.kimlik])).rows[0].t);
      if (top >= Number(t.tutar_eur)) { await c.query(`UPDATE odeme_talebi SET durum = 'Ödendi' WHERE kimlik = $1`, [t.kimlik]); await (await import('./is_motoru.js')).kartlariKapat(c, { tur: 'Avans Tahsilatını Kaydet', nesne: String(t.kimlik), durum: ['Bekliyor', 'İade Edildi'] }); // T3-124
        // T3-155 (c): avans tahsil edilince işe başlama kontrolünü bekleyen iş emrinin kartı güncellenir ve kart sahibine bildirilir (iş kendiliğinden başlamaz; karar Teknik Müdürdedir).
        if (t.tur === 'Avans') for (const k of (await c.query(`SELECT k.kimlik, k.baslik, k.sahip_kullanici_ref FROM is_karti k JOIN is_emri e ON e.kimlik::text = k.nesne_kimligi WHERE k.tur = 'İşe Başlama Kontrolü' AND k.durum = 'Bekliyor' AND e.dosya_ref = $1 AND e.statu = 'Başlangıç Kontrolünde'`, [t.dosya_ref])).rows) {
          const oz = 'Avans tahsil edildi. Diğer ön koşullar tamamsa işe başlama kontrolünde Başlanabilir seçiniz.';
          await (await import('./is_motoru.js')).kartGuncelle(c, { kimlik: k.kimlik, durum: ['Bekliyor'] }, { ozet: oz });
          if (k.sahip_kullanici_ref) await bildir(c, { olay: `avans-basla:${k.kimlik}`, kullanicilar: [k.sahip_kullanici_ref], baslik: `Avans Tahsil Edildi: ${k.baslik}`, ozet: oz, oncelik: 'Yüksek' });
        } }
      if (t.teklif_ref && t.tur !== 'Acil Tedbir Bedeli') await avansMahsubu(c, t.teklif_ref); // V-1309: proforma önce açılmışsa mahsup güncellenir
      await odemeAlindi(c, t.dosya_ref, t.muhatap, g.tarih!);
      await maliKapanisGorevi(c, t.dosya_ref); // T3-230: ödeme talebi tahsilatı faturayı kapatırsa dosya kapanış yolu işler
      return { durum: top >= Number(t.tutar_eur) ? 'Ödendi' : 'Kısmi', kalan: R2(Math.max(0, Number(t.tutar_eur) - top)) };
    }
    // YG-904: eksik gelen ödemede kalan kısım müşteriden ayrıca istenir; tamamı gelince görev kapanır.
    const nesne = g.fatura ?? g.odemeTalebi!; const kalanEur = Number((sonuc as { kalan?: number }).kalan ?? 0);
    if (kalanEur > 0) {
      const d = (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.kimlik = (SELECT dosya_ref FROM musteri_faturasi WHERE kimlik::text = $1 UNION ALL SELECT dosya_ref FROM odeme_talebi WHERE kimlik::text = $1 LIMIT 1)`, [nesne])).rows[0];
      // T3-212: açık kart varsa kalan tutar güncellenir; her kısmi tahsilatta yeni kart ve bildirim açılmaz.
      const oz = `Ödeme eksik geldi; kalan ${tutar(kalanEur)} EUR müşteriden ayrıca istenmelidir.`;
      if (!(await kartGuncelle(b.db, { tur: 'Eksik Tahsilatı İste', nesne, durum: ['Bekliyor'] }, { ozet: oz }))) await kartAc(b.db, { tur: 'Eksik Tahsilatı İste', kategori: 'gorev', baslik: `${d?.dosya_no ?? ''} · Eksik Tahsilatı İste`, ozet: `Ödeme eksik geldi; kalan ${tutar(kalanEur)} EUR müşteriden ayrıca istenmelidir.`, sahipKullanici: o.kullanici, nesneTuru: g.fatura ? 'Fatura' : 'Ödeme Talebi', nesneKimligi: nesne });
    } else await kartKapat(b.db, 'Eksik Tahsilatı İste', nesne);
    if (g.fatura) { const fd = (await b.db.query(`SELECT dosya_ref FROM musteri_faturasi WHERE kimlik::text = $1`, [g.fatura])).rows[0]?.dosya_ref; if (fd) { await maliKapanisGorevi(b.db, fd); await (await import('./ana_adim_karti.js')).anaAdimKartlari(b.db, fd); } } // DNT-140; K32: tahsil edilince Fatura ve Tahsilat kartı kapanır
    return sonuc;
  });

  // YG-087, YG-216, YG-1434: teslim kilidi; istisna GMY. Bireyselde tüm bakiye. ONY-27 yat sahibine.
  s.get('/dosya/:id/teslim-durumu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    // Y-12 (K38): son teslim kaydının durumu da döner; Teslim bölümü teslim kaydedildikten sonra teslim formlarını kapatır.
    const k = (await b.db.query(`SELECT durum, teslim_alan, teslim_zamani FROM teslim_kaydi WHERE dosya_ref = $1 AND durum <> 'İptal' ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    return { engel: await teslimEngeli(b.db, id), durum: k?.durum ?? null, teslimAlan: k?.teslim_alan ?? null, zaman: k?.teslim_zamani ?? null };
  });
  s.post('/dosya/:id/teslim-istisnasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    const d = (await b.db.query(`SELECT dosya_no, dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.dosya_sorumlusu_ref !== o.kullanici && d.yedek_sorumlu_ref !== o.kullanici) return y.code(403).send({ hata: 'Teslim istisnasını Dosya Sorumlusu ister.' }); // DNT-144
    // DNT-144: bekleyen istisna denetimi ve kart açılışı tek işlemde, dosya kilidiyle (çift tıklamada iki onay kartı açılmaz).
    const sonuc = await islem(async (c) => {
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('teslim-istisnasi:' || $1))`, [id]);
      if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Teslim İstisnası' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return false;
      await kartAc(c, { tur: 'Teslim İstisnası', baslik: `${d.dosya_no} · Teslim İstisnası`, ozet: gerekce.trim(), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Genel Müdür Yardımcısı')], nesneTuru: 'Dosya', nesneKimligi: id });
      return true;
    });
    if (!sonuc) return y.code(409).send({ hata: 'Teslim istisnası onay beklemektedir.' });
    return { durum: 'Onaya Gönderildi' };
  });
  s.post('/dosya/:id/teslim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { envanterEksik, teslimEden } = (i.body ?? {}) as { envanterEksik?: string; teslimEden?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT d.*, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [id])).rows[0];
    if (d.asama !== 'Teslim') return y.code(409).send({ hata: 'Dosya Teslim aşamasında değildir.' });
    // Şüphe 1 (KLC-1): teslimi tamamlanmış dosyada (Teknik Kapalı / Kapalı ya da teslim kaydı Teslim Edildi) teslim yeniden başlatılmaz.
    if (['Teknik Kapalı', 'Kapalı'].includes(d.statu) || (await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosyanın teslimi tamamlanmıştır.' });
    const engel = await teslimEngeli(b.db, id) ?? await (await import('./teslim_ek.js')).teslimYetkiEngeli(b.db, id);
    if (engel) return y.code(409).send({ hata: engel });
    // YG-1434: teslim eden sıradaki ilk dolu gruptan seçilir; seçilmezse başlatan o gruptaysa kendisi, değilse grubun ilk atananı. Ekip lideri teslimini Dosya Sorumlusu başlatır.
    const ad = await (await import('./teslim_ek.js')).teslimEdenAdaylari(b.db, id);
    if (!ad) return y.code(409).send({ hata: 'Teslim edecek Teknik Uzman, Saha Koordinatörü veya Çözüm Ortağı ekip lideri bulunmamaktadır; ekip ataması bekleniyor.', islem: 'Ekip Ata', hedef: 'e-r' });
    const secilen = teslimEden ?? (ad.kisiler.some((x) => x.kullanici === o.kullanici) ? o.kullanici : ad.kisiler[0]!.kullanici);
    if (!ad.kisiler.some((x) => x.kullanici === secilen)) return y.code(400).send({ hata: `Teslimi bu dosyada ${ad.rol} yapar; listeden seçiniz.` });
    if (ad.rol === 'Çözüm Ortağı Ekip Lideri' && d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Ekip liderinin LGM adına teslimini Dosya Sorumlusu başlatır.' });
    const sah = (await b.db.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
    if (!sah) return y.code(409).send({ hata: 'Yat sahibi kaydı yoktur.' });
    return islem(async (c) => {
      await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id]); // DNT-27: çift teslim başlatma ve iki ONY-27 SMS'i engellenir
      if ((await c.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum = 'Onay Bekliyor'`, [id])).rowCount) {
        // T3-227: onay bağlantısının süresi dolduysa (ya da onay talebi kalmadıysa) eski kayıt İptal olur ve teslim yeniden başlar; geçerli bağlantı varsa beklenir.
        if (!(await c.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' LIMIT 1`, [id])).rowCount || (await c.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' AND durum = 'Bekliyor' AND son_gecerlilik > now() LIMIT 1`, [id])).rowCount) throw Object.assign(new Error('Bu dosyada yat sahibinin onayını bekleyen teslim vardır; onay bağlantısı hâlâ geçerlidir.'), { statusCode: 409 });
        await teslimKaydiKayitGuncelle(c, { dosya_ref: esit(id), durum: 'Onay Bekliyor' }, { durum: 'İptal' });
        await (await import('./onay_arayuz.js')).onayTalebiGuncelle(c, { dosya_ref: id, ony_kod: 'ONY-27', durum: 'Bekliyor' }, { durum: 'İptal' });
      }
      // H15 (Bölüm 4.2): süre değerlendirmesi, alıcı doğrulaması (portal hesabı) ve Teslime Hazır bildirimi varsayılanla yazılır; ayrı adım gerekmez.
      const alici = await teslimVarsayilanlari(c, d, sah, o.kullanici);
      if (alici && !d.teslime_hazir_zamani) await (await import('./teslim_ek.js')).teslimeHazirYaz(c, id, b.webAdresi);
      await teslimBaslatIslem(c, { d, sah, secilen, rol: ad.rol, envanterEksik, baslatan: o.kullanici, webAdresi: b.webAdresi });
      await kartKapat(c, TESLIMI_BASLAT, id);
      return { durum: 'Teslim Onayı Bekleniyor', teslimEden: secilen, teslimEdenRolu: ad.rol };
    });
  });
  s.get('/dosya/:id/teslim-eden-adaylari', oturumlu, async (i, y) => { // YG-1434
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await (await import('./teslim_ek.js')).teslimEdenAdaylari(b.db, id)) ?? { rol: null, kisiler: [] };
  });

  // HKD-2: doğrulama ekranında doğrulama bekleyen hakedişin iş emri için doğrulanmış ilerleme, yarı tavan ve kalan tutar.
  const hakedisLimitiEkle = async (l: Record<string, any>[]) => { const hl = await import('./hakedis_limit.js'); for (const h of l) if (h.statu === 'Doğrulama Bekliyor') { const d = await hl.hakedisDurumu(b.db, h.is_emri_ref); if (d) h.limit = { ilerleme: d.ilerleme, yarim: d.yarim, kalan: d.kalan, nihai: d.nihai, araToplam: R2(d.grupAra + d.avans) }; } return l; };
  const firmam = async (k: string) => (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 LIMIT 1`, [k])).rows[0]?.kurulus_ref as string | undefined;

  // YG-835, YG-836, YG-838: firma hakediş girer; kanıt zorunlu ve tek; kümülatif iş emri bedelini aşamaz; kesinti sistemce.
  s.post('/firma-portal/is-emri/:id/hakedis', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { brut?: number; belge?: string };
    if (g.brut !== undefined && Number.isFinite(Number(g.brut))) g.brut = R2(Number(g.brut)); // T3-155 (g): hakediş brütü iki haneye yuvarlanır
    // HKD-1 (CEO 30.12.2026): fatura no ve tarihi hakedişte alınmaz; tek giriş yeri hakedişin Fatura Bilgisi adımıdır (POST /firma-portal/hakedis/:id/fatura).
    const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1 AND e.kurulus_ref = $2`, [id, f])).rows[0];
    if (!e) return yok(y);
    if (!['Aktif', 'Tamamlandı', 'Kapalı'].includes(e.statu)) return y.code(409).send({ hata: e.statu === 'Durduruldu' ? 'İş durdurulmuşken hakediş gönderilmez; iş yeniden başlatılınca veya tamamlanınca gönderebilirsiniz.' : `Bu iş emrinde hakediş gönderilmez (Durum: ${e.statu}).` }); // T3-111: ekran gizlese de sunucu durumu denetler
    const nihaiIstek = ['Tamamlandı', 'Kapalı'].includes(e.statu); // HKD-1: nihai hakedişte brüt sunucuda kalan tutardır
    if (nihaiIstek && !g.belge) g.belge = await sonIlerlemeKaniti(b.db, e.kimlik) ?? undefined; // K35: nihai hakedişte ilerlemede yüklenen son kanıt kullanılır, ikinci kez istenmez
    { const eksik = [!g.belge && 'Hakediş Kanıtı', !nihaiIstek && !(Number(g.brut) > 0) && 'Ara Hakediş Brüt (EUR)'].filter((x): x is string => Boolean(x)); if (eksik.length) return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    if (!(await (await import('./belge.js')).isEmriBelgesiMi(b.db, g.belge, e.kimlik))) return y.code(400).send({ hata: 'Hakediş için Gerçekleşme kanıtını eklemenizi rica ederiz.' }); // DNT-11
    if (e.firma_bedeli_eur === null || e.firma_bedeli_eur === undefined) { // YG-852; OND-09: firma bedeli tanımlayamaz, iş Dosya Sorumlusuna gider
      const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0]?.dosya_sorumlusu_ref;
      if (ds) await kartAc(b.db, { tur: 'İş Emri Bedeli Tanımsız', kategori: 'gorev', baslik: `${e.is_emri_no} · İş Emri Bedeli Tanımsız`, ozet: 'Firma hakediş göndermek istedi; iş emrinin firma bedeli tanımlı değil. Bedeli değişiklik onayıyla tanımlayınız.', sahipKullanici: ds, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      return y.code(409).send({ hata: 'İş emrinin bedeli LGM tarafından henüz tanımlanmadı; Dosya Sorumlusuna iletildi. Bedel tanımlanınca hakedişi gönderebilirsiniz.' });
    }
    if ((await b.db.query(`SELECT 1 FROM hakedis WHERE kanit_belge_ref = $1 AND statu <> 'Reddedildi'`, [g.belge])).rowCount) /* T3-131: iade edilen hakedişin kanıtı düzeltilmiş hakedişte yeniden kullanılabilir */ return y.code(409).send({ hata: 'Aynı kanıt daha önce kullanılmıştır; bu dönemin kanıtını eklemenizi rica ederiz.' });
    // EKSD-10 (CEO 22.12.2026), DNT-22b: fatura kuru firmadan alınmaz; firmaya gönderilen Fatura Düzenleme Bildirimindeki tarih ve kurdan gelir. Fatura tarihi
    // bildirimdeki tarihle aynı olmalıdır; bildirim gelmeden fatura tarihi girilmez (hakediş fatura bilgisi olmadan gönderilebilir).
    return islem(async (c) => {
      await c.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 FOR UPDATE`, [id]); // DNT-28: eşzamanlı iki hakediş birlikte bedeli aşamaz
      const kum = Number((await c.query(`SELECT coalesce(sum(bu_donem_brut), 0) t FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [id])).rows[0].t);
      const bedel = Number(e.firma_bedeli_eur);
      // HKD-1, HKD-2 (CEO 30.12.2026): nihai hakedişte brüt kalan tutarın tamamıdır; ara hakediş doğrulanmış ilerleme ve yarı tavanla sınırlıdır (hakedis_limit.ts).
      const hl = await import('./hakedis_limit.js'); const hd = (await hl.hakedisDurumu(c, id))!;
      if (hd.nihai) { if (hd.kalan <= 0) throw Object.assign(new Error('Bu iş emrinin nihai hakedişi verilmiştir; kalan tutar yoktur.'), { statusCode: 409 }); g.brut = hd.kalan; }
      else if (R2(Number(g.brut)) > hd.araEnCok) throw Object.assign(new Error(hl.araTavanIletisi(hd)), { statusCode: 409 });
      if (R2(kum + Number(g.brut)) > bedel) throw Object.assign(new Error(`Toplam hakediş iş emri bedelini aşıyor: kalan bedel ${tutar(Math.max(0, R2(bedel - kum)))} EUR. Daha fazlası için iş emri bedelinin değişiklik onayıyla artırılması gerekir.`), { statusCode: 409 }); // T3-152
      // YG-837: hakediş aylık ya da dilim tutarı (20.000,00 EUR) kadar verilir; iş emri bedelini tamamlayan son hakediş beklemez.
      const dilim = await parametre(c, 'hakedis_dilim_eur'); const son = (await c.query(`SELECT max(olusturma_zamani) z FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [id])).rows[0].z ?? e.baslangic_tarihi ?? e.olusturma_zamani;
      const ay = new Date(son); ay.setMonth(ay.getMonth() + 1);
      if (Number(g.brut) < dilim && R2(kum + Number(g.brut)) < bedel && !['Tamamlandı', 'Kapalı'].includes(e.statu) && ay > new Date()) throw Object.assign(new Error(`Hakediş aylık ya da ${tutar(dilim)} EUR'luk dilimlerle verilir; bir sonraki hakediş tarihi ${ay.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}.`), { statusCode: 409 });
      const kes = hakedisKesintisi(Number(g.brut), bedel, await parametre(c, 'hakedis_kesinti_esik_eur'), await parametre(c, 'hakedis_kesinti_orani'), Boolean(e.banka_mektubu_ref)); // YG-838: banka mektubu varsa kesinti yok
      const no = await altNumara(c, e.dosya_no, 'HK');
      const sira = (await c.query(`SELECT coalesce(max(sira_no), 0) + 1 n FROM hakedis WHERE is_emri_ref = $1`, [id])).rows[0].n;
      const r = (await c.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, kesinti, net, kanit_belge_ref, firma_fatura_no, firma_fatura_tarihi, firma_fatura_kuru, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING kimlik`, [no, id, e.dosya_ref, sira, g.brut, R2(kum + Number(g.brut)), kes, R2(Number(g.brut) - kes), g.belge, null, null, null, o.kullanici])).rows[0];
      // MC-9: yurt dışında yerleşik firmanın Türkiye'deki işe hakedişinde sorumlu sıfatıyla KDV (2 No.lu KDV) beyanı; yurt dışındaki yatta yapılan işte (yararlanma yurt dışında) doğmaz.
      if ((await c.query(`SELECT 1 FROM kurulus k JOIN dosya d ON d.kimlik = $2 WHERE k.kimlik = $1 AND k.yurt_disi_firma AND NOT d.yurt_disi`, [e.kurulus_ref, e.dosya_ref])).rowCount) {
        const { rolId } = await import('./ihbar.js');
        await kartAc(c, { tur: 'Sorumlu Sıfatıyla KDV Beyanı', kategori: 'gorev', baslik: `${no} · KDV-2 Beyanı (Yurt Dışı Firma)`, ozet: `Yurt dışında yerleşik firmanın Türkiye'de yararlanılan hizmeti: ${tutar(Number(g.brut))} EUR brüt. KDV'nin tamamı 2 No.lu KDV beyannamesiyle beyan edilip ödenir, 1 No.lu beyannamede indirilir.`, sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'Hakediş', nesneKimligi: r.kimlik });
      }
      // DNT-121: doğrulayacak kişiye (Saha Koordinatörü, yoksa Dosya Sorumlusu) görev düşer; önceden yalnız Saha ekranındaki listede görünüyordu.
      { const { dogrulayan } = await hakedisDogrulayani(e.dosya_ref); if (dogrulayan) await kartAc(c, { tur: 'Hakediş Doğrulama', kategori: 'islem', baslik: `${no} · Hakediş Doğrulama`, ozet: `${tutar(Number(g.brut))} EUR brüt`, sahipKullanici: dogrulayan, nesneTuru: 'Hakediş', nesneKimligi: r.kimlik }); }
      // YG-1430: ara ve nihai hakediş aynı ekrandan verilir; iş emri bedelini tamamlayan hakediş nihai hakediştir.
      return { kimlik: r.kimlik, hakedisNo: no, tur: R2(kum + Number(g.brut)) >= bedel ? 'Nihai Hakediş' : 'Ara Hakediş', kesinti: kes, net: R2(Number(g.brut) - kes) };
    });
  });
  // YG-846, K-193: firma, fatura düzenleme bildiriminden sonra fatura no ve tarihini girer. EKSD-10 (CEO 22.12.2026), DNT-22b: kur firmadan alınmaz;
  // bildirimdeki kur yazılır, fatura tarihi bildirimdeki tarihle aynı olmalıdır. DNT-23: web portalındaki Fatura Bilgisi alanı bu ucu kullanır; fatura PDF'i
  // (iş emrine yüklenmiş belge) isteğe bağlıdır, verilirse hakedişe bağlanır.
  s.post('/firma-portal/hakedis/:id/fatura', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { no?: string; tarih?: string; belge?: string };
    const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    const h = (await b.db.query(`SELECT h.statu, h.is_emri_ref, h.dosya_ref FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE h.kimlik = $1 AND e.kurulus_ref = $2`, [id, f])).rows[0];
    if (!h) return yok(y);
    if (!['Doğrulama Bekliyor', 'Doğrulandı'].includes(h.statu)) return y.code(409).send({ hata: 'Bu aşamada fatura bilgisi kilitlidir; değişiklik için Muhasebe ve Finans ile iletişime geçmenizi rica ederiz.' });
    if (!g.no?.trim() || !g.tarih || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih)) return y.code(400).send({ hata: 'Fatura no ve tarihini girmenizi rica ederiz.' });
    const fk = await firmaFaturaKuru(b.db, h.is_emri_ref, h.dosya_ref, g.tarih);
    if ('hata' in fk) return y.code(fk.kod).send({ hata: fk.hata });
    // FTR-Ö1 (CEO 02.01.2027, karar 124): FTR-1 çözüm ortağının kendi fatura girişini de kapsar; firma faturası PDF olmadan gönderilemez (belge kaynağında alınır).
    if (!g.belge) return y.code(400).send({ hata: 'Faturanızın PDF dosyasını eklemenizi rica ederiz; fatura bilgisi PDF ile birlikte gönderilir.' });
    if (!(await (await import('./belge.js')).isEmriBelgesiMi(b.db, g.belge, h.is_emri_ref))) return y.code(400).send({ hata: 'Fatura PDF\'ini bu iş emrine yüklemenizi rica ederiz.' });
    await b.db.query(`UPDATE hakedis SET firma_fatura_no = $2, firma_fatura_tarihi = $3, firma_fatura_kuru = $4, firma_fatura_belge_ref = $5 WHERE kimlik = $1`, [id, g.no.trim(), g.tarih, fk.kur, g.belge || null]);
    const talimat = await odemeTalimatiKendiliginden(b.db, id); // F4: doğrulanmış hakedişte fatura girilince talimat taslağı kendiliğinden (TİD yalnız onaylar)
    return { tamam: true, kur: fk.kur, talimat };
  });
  // YG-420: Muhasebe ve Finans Uzmanı, ödeme talimatı açılmamış hakedişte firma faturasını gerekçeyle iade eder; fatura bilgileri silinir, firma yeniden girer.
  s.post('/hakedis/:id/fatura-iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Faturayı Muhasebe ve Finans Uzmanı iade eder.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazmanızı rica ederiz.' });
    const h = (await b.db.query(`SELECT h.hakedis_no, h.firma_fatura_no, e.kurulus_ref, e.is_emri_no FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE h.kimlik = $1`, [id])).rows[0];
    if (!h) return yok(y);
    if (!h.firma_fatura_no) return y.code(409).send({ hata: 'Hakedişte firma faturası yoktur.' });
    if ((await b.db.query(`SELECT 1 FROM odeme_talimati WHERE hakedis_ref = $1 AND durum <> 'Reddedildi'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu hakedişte ödeme talimatı açılmıştır; fatura iadesi için önce talimatın sonuçlanmasını rica ederiz.' });
    await b.db.query(`UPDATE hakedis SET firma_fatura_no = NULL, firma_fatura_tarihi = NULL, firma_fatura_kuru = NULL, firma_fatura_belge_ref = NULL, fatura_iade_gerekcesi = $2, fatura_iade_zamani = now(), fatura_iade_eden_ref = $3 WHERE kimlik = $1`, [id, gerekce.trim(), o.kullanici]);
    const al = (await b.db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [h.kurulus_ref])).rows.map((x) => x.kullanici_ref as string);
    await bildir(b.db, { olay: `fatura-iade:${id}:${Date.now()}`, kullanicilar: al, baslik: `${h.is_emri_no} · ${h.hakedis_no} · Fatura İadesi`, ozet: `${h.firma_fatura_no} numaralı fatura iade edilmiştir: ${gerekce.trim()}. Düzeltilmiş fatura bilgilerini portalden girmenizi rica ederiz.`, oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Faturası İade Edildi', nesneTuru: 'Hakediş', nesneKimligi: id, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-834: Saha Koordinatörü, atanmamışsa Dosya Sorumlusu doğrular. YK-1: dosyanın mali bölümündeki "Doğrula" düğmesi de bu kişiye gösterilir.
  const hakedisDogrulayani = async (dosya: string) => {
    const saha = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL LIMIT 1`, [dosya])).rows[0];
    const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref r FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.r;
    return { saha, dogrulayan: (saha?.kullanici_ref ?? ds) as string | null };
  };
  s.post('/hakedis/:id/dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { karar, gerekce } = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    const h = (await b.db.query(`SELECT * FROM hakedis WHERE kimlik = $1`, [id])).rows[0];
    if (!h || !(await dosyaErisimi(b.db, o.kullanici, h.dosya_ref))) return yok(y);
    const { saha, dogrulayan } = await hakedisDogrulayani(h.dosya_ref);
    if (o.kullanici !== dogrulayan) return y.code(403).send({ hata: `Hakedişi ${saha ? 'Saha Koordinatörü' : 'Dosya Sorumlusu'} doğrular.` });
    if (h.statu !== 'Doğrulama Bekliyor') return y.code(409).send({ hata: 'Hakediş sonuçlanmıştır.' });
    if (karar === 'Reddet' && !gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazmanızı rica ederiz.' }); // DNT-20f: Gerekçeyle İade Et (YG-1609)
    const statu = karar === 'Reddet' ? 'Reddedildi' : 'Doğrulandı';
    // SDL-K13 (CEO 31.12.2026): ilerleme hakedişle birlikte doğrulanır. Doğrulamada iş emrinin bekleyen ilerleme kayıtları da doğrulanır; HKD-2 korunur: ara hakedişlerin
    // toplamı doğrulanan ilerleme tavanını (ilerleme % × iş emri bedeli) geçemez (kalanı aşan kayıt iade edildiyse hakediş gerekçeyle iade edilir).
    { const c = await b.db.connect(); let sonuc: string | null = null;
      try {
        await c.query('BEGIN');
        if (statu === 'Doğrulandı') {
          await (await import('./firma.js')).bekleyenIlerlemeyiDogrula(c, h.is_emri_ref, h.dosya_ref, o.kullanici, 'hakediş doğrulaması');
          const e = (await c.query(`SELECT statu, firma_bedeli_eur FROM is_emri WHERE kimlik = $1`, [h.is_emri_ref])).rows[0];
          if (e && e.firma_bedeli_eur !== null && !['Tamamlandı', 'Kapalı'].includes(e.statu)) {
            const kum = Number((await c.query(`SELECT coalesce(sum(bu_donem_brut), 0) t FROM hakedis WHERE is_emri_ref = $1 AND statu <> 'Reddedildi'`, [h.is_emri_ref])).rows[0].t);
            const il = await (await import('./ilerleme_hesap.js')).fizikselIlerleme(c, { isEmri: h.is_emri_ref });
            if (R2(kum) > R2(Math.floor(il * Number(e.firma_bedeli_eur)) / 100)) sonuc = `Doğrulanan ilerleme %${String(il).replace('.', ',')} bu ara hakedişi karşılamıyor; hakedişi gerekçeyle iade ediniz.`;
          }
        }
        if (!sonuc && !(await c.query(`UPDATE hakedis SET statu = $2, dogrulayan_ref = $3, dogrulama_zamani = now() WHERE kimlik = $1 AND statu = 'Doğrulama Bekliyor'`, [id, statu, o.kullanici])).rowCount) sonuc = 'Hakediş sonuçlanmıştır.'; // DNT-28
        await c.query(sonuc ? 'ROLLBACK' : 'COMMIT');
      } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
      if (sonuc) return y.code(409).send({ hata: sonuc }); }
    await kartKapat(b.db, 'Hakediş Doğrulama', id); // DNT-121
    if (statu === 'Reddedildi') await kartlariKapat(b.db, { tur: 'Sorumlu Sıfatıyla KDV Beyanı', nesne: id }, 'Geri Çekildi'); // DNT-156: reddedilen hakedişte KDV-2 beyanı doğmaz
    if (statu === 'Reddedildi' && gerekce?.trim()) { // YG-1609: Gerekçeyle İade Et; hakediş gerekçesiyle gönderene döner
      if (h.giren_ref) await bildir(b.db, { olay: `hakedis-iade:${id}`, kullanicilar: [h.giren_ref], baslik: `${h.hakedis_no} · Hakediş İade Edildi`, ozet: gerekce.trim().slice(0, 200), oncelik: 'Yüksek' });
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hakediş Gerekçeyle İade Edildi', nesneTuru: 'Hakediş', nesneKimligi: id, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    }
    if (statu === 'Doğrulandı') await odemeTalimatiKendiliginden(b.db, id); // F4: firma faturası önceden girilmişse talimat taslağı kendiliğinden
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(b.db, h.dosya_ref); // K32: Teknik Kabul (ve onaylı talimatta Firma Ödemesi) kartı
    return { statu };
  });
  // YG-829, YG-831, YG-839, YG-843, YG-1428: Muhasebe ve Finans Uzmanı hazırlar; MF Müdürü + TİD onaylar. Üçlü eşleştirme, belge ve IBAN kapısı.
  // F4 (CEO 26.12.2026): talimat hazırlama işlevi; uç ve kendiliğinden taslak (doğrulanmış hakediş + girilmiş firma faturası) aynı denetimleri kullanır.
  const talimatVer = async (i: { oturum?: { kullanici: string } | null; params: unknown }, y: FastifyReply) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await ticariMi(o.kullanici))) return y.code(403).send({ hata: 'Ödeme talimatını Muhasebe ve Finans Uzmanı hazırlar.' });
    const h = (await b.db.query(`SELECT h.*, e.kurulus_ref, e.teknik_kabul_sonucu, e.teknik_kabul_eden_ref, e.is_emri_no FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE h.kimlik = $1`, [id])).rows[0];
    if (!h) return yok(y);
    if (h.statu !== 'Doğrulandı') return y.code(409).send({ hata: 'Hakediş doğrulanmamıştır.' });
    { const bl = await blokeEngeli(b.db, h.kurulus_ref); if (bl) return y.code(409).send({ hata: bl }); } // YG-915
    if (!['Kabul', 'Koşullu Kabul', 'Paket Kabulü'].includes(h.teknik_kabul_sonucu ?? '')) return y.code(409).send({ hata: 'Ödeme planı için Teknik kabul bekleniyor.' }); // YG-649
    if (!h.firma_fatura_no) return y.code(409).send({ hata: 'Ödeme planı için Firma faturası bekleniyor.' });
    if ((await b.db.query(`SELECT 1 FROM hakedis WHERE firma_fatura_no = $1 AND kimlik <> $2 AND statu <> 'Reddedildi'`, [h.firma_fatura_no, id])).rowCount) return y.code(409).send({ hata: 'Bu fatura numarasıyla kayıt vardır; mükerrer ödeme engellendi.' });
    if (!(await b.db.query(`SELECT 1 FROM banka_hesabi WHERE kurulus_ref = $1 AND durum = 'Geçerli'`, [h.kurulus_ref])).rowCount) return y.code(409).send({ hata: 'Firmanın teyitli IBAN kaydı yoktur.' });
    const dolu = (await b.db.query(`SELECT tur FROM sicil_belgesi WHERE kurulus_ref = $1 AND tur ILIKE '%SGK%' AND (gecerlilik_bitis IS NULL OR gecerlilik_bitis >= current_date) LIMIT 1`, [h.kurulus_ref])).rows[0];
    if (!dolu) return y.code(409).send({ hata: 'SGK borcu yoktur yazısı olmadan hakediş ödemesi bekletilir.' }); // YG-341, YG-839
    // YG-839: işte görevli firma personelinin İSG eğitimi süresi geçmişse ödeme bekletilir.
    { const isg = (await b.db.query(`SELECT p.ad_soyad FROM firma_personeli p WHERE p.kurulus_ref = $1 AND p.aktif AND p.isg_egitim_bitis < current_date`, [h.kurulus_ref])).rows.map((x) => x.ad_soyad as string);
      if (isg.length) return y.code(409).send({ hata: `İSG eğitimi süresi geçmiş personel bulunduğundan hakediş ödemesi bekletilir: ${isg.join(', ')}.` }); }
    if (!(await b.db.query(`SELECT 1 FROM sicil_belgesi WHERE kurulus_ref = $1 AND tur ILIKE '%vergi borcu%' AND (gecerlilik_bitis IS NULL OR gecerlilik_bitis >= current_date) LIMIT 1`, [h.kurulus_ref])).rowCount) return y.code(409).send({ hata: 'Vergi borcu yoktur yazısı olmadan hakediş ödemesi bekletilir.' }); // YG-341
    // YG-846: firma faturası Esas Müşteri Faturası ile aynı tarih ve kurda olmalı.
    if (!h.firma_fatura_tarihi || !h.firma_fatura_kuru) return y.code(409).send({ hata: 'Firma faturasının tarih ve kuru bekleniyor.' });
    // YG-1482: müşteri faturası doğmayan işte (garanti, iptal) esas, sistemin bildirdiği teknik kabul tarihi ve kurudur.
    const esas = await faturaBildirimiEsaslari(b.db, h.is_emri_ref, h.dosya_ref); const fsz = esas.filter((x) => x.faturasiz); // DNT-22b: firma faturası girişiyle aynı esas
    if (!esas.length) return y.code(409).send({ hata: 'Esas Müşteri Faturası bekleniyor.' });
    const ft = (await b.db.query(`SELECT $1::date::text AS t`, [h.firma_fatura_tarihi])).rows[0].t;
    if (!esas.some((x) => x.tarih === ft && Number(x.kur) === Number(h.firma_fatura_kuru))) return y.code(409).send({ hata: fsz.length ? 'Firma faturasının tarihi veya kuru, fatura düzenleme bildirimindeki tarih ve kurla aynı değildir.' : 'Firma faturasının tarihi veya kuru Esas Müşteri Faturası ile aynı değildir.' });
    const th = (await b.db.query(`SELECT max(t.tarih) t FROM tahsilat t WHERE t.dosya_ref = $1`, [h.dosya_ref])).rows[0].t;
    const ilk = (await b.db.query(`SELECT min(olusturma_zamani) t FROM odeme_talimati WHERE hakedis_ref = $1 AND durum <> 'Reddedildi'`, [id])).rows[0].t;
    const plan = firmaOdemePlani(th ? new Date(th) : null, ilk ? new Date(ilk) : new Date(), await parametre(b.db, 'firma_odeme_gun'), await parametre(b.db, 'firma_odeme_azami_gun'));
    // YG-841 açık iş bedeli ayrı tutulur; YG-843 tahsilat oranı; YG-840 onaylı mahsuplar düşülür.
    const once = Number((await b.db.query(`SELECT coalesce(sum(tutar_eur + mahsup_eur), 0) t FROM odeme_talimati WHERE hakedis_ref = $1 AND durum <> 'Reddedildi'`, [id])).rows[0].t);
    const kalan = R2(Number(h.net) - once);
    const acik = Number((await b.db.query(`SELECT coalesce(sum(bedel_eur), 0) t FROM acik_is_kalemi WHERE is_emri_ref = $1 AND kapanis_zamani IS NULL`, [h.is_emri_ref])).rows[0].t);
    const tutulan = R2(Math.min(kalan, acik));
    let odenebilir = R2(kalan - tutulan);
    if (plan.tahsilataBagli) odenebilir = R2(Math.min(odenebilir, Math.max(0, R2(Number(h.net) * await tahsilatOrani(b.db, h.dosya_ref)) - once)));
    if (odenebilir <= 0) return y.code(409).send({ hata: 'Açık iş bedeli veya tahsilat nedeniyle ödenecek tutar bulunmamaktadır; kapanması bekleniyor.' });
    return islem(async (c) => {
      // DNT-28: aynı hakedişe eşzamanlı iki talimat açılmaz (ikisi de önceki ödemeyi sıfır görüp firmaya çift ödeme çıkarırdı).
      if ((await c.query(`SELECT statu FROM hakedis WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0]?.statu !== 'Doğrulandı') throw Object.assign(new Error('Hakedişin ödeme talimatı bu arada açılmıştır; sayfayı yenileyiniz.'), { statusCode: 409 });
      if (R2(Number((await c.query(`SELECT coalesce(sum(tutar_eur + mahsup_eur), 0) t FROM odeme_talimati WHERE hakedis_ref = $1 AND durum <> 'Reddedildi'`, [id])).rows[0].t)) !== R2(once)) throw Object.assign(new Error('Hakedişin ödeme talimatı bu arada açılmıştır; sayfayı yenileyiniz.'), { statusCode: 409 });
      const ml = (await c.query(`SELECT kimlik, kalan_eur FROM hakedis_mahsubu WHERE kurulus_ref = $1 AND statu = 'Onaylandı' AND kalan_eur > 0 AND (firma_itiraz IS NULL OR itiraz_sonucu = 'Ret') ORDER BY olusturma_zamani FOR UPDATE`, [h.kurulus_ref])).rows;
      let mahsup = 0; const dusum: { kimlik: string; t: number }[] = [];
      for (const m of ml) { const t = R2(Math.min(Number(m.kalan_eur), R2(odenebilir - mahsup))); if (t <= 0) break; dusum.push({ kimlik: m.kimlik, t }); mahsup = R2(mahsup + t); }
      const tut = R2(odenebilir - mahsup);
      // SDL-K16 (CEO 31.12.2026): talimat tutarı odeme_talimati_tid_esik_eur (0703, 5.000,00 EUR) eşiğini aşmıyorsa Ticari İşler Direktörü kartı açılmaz, talimat
      // doğrudan Onaylandı olur. Görev ayrılığı aynen kalır: ödendi kaydını talimatı hazırlayan ve teknik kabulü veren dışında bir kişi girer (odeme.ts).
      const esikAlti = tut > 0 && R2(tut) <= R2(Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'odeme_talimati_tid_esik_eur'`)).rows[0]?.deger ?? 5000));
      const r = (await odemeTalimatiKayitEkle(c, { hakedis_ref: id, kurulus_ref: h.kurulus_ref, tutar_eur: tut, mahsup_eur: mahsup, tutulan_eur: tutulan, planlanan_tarih: gun(plan.tarih), tahsilata_bagli: plan.tahsilataBagli, hazirlayan_ref: o.kullanici, durum: tut > 0 ? (esikAlti ? 'Onaylandı' : 'İç Onayda') : 'Ödendi', odeme_zamani: tut > 0 ? null : new Date() }, ['kimlik'])).rows[0];
      for (const m of dusum) { await hakedisMahsubuGuncelleKalanEur2(c, [m.kimlik, m.t]); await c.query(`INSERT INTO talimat_mahsubu (talimat_ref, mahsup_ref, tutar_eur) VALUES ($1,$2,$3)`, [r.kimlik, m.kimlik, m.t]); }
      if (tut > 0) {
        await c.query(`UPDATE hakedis SET statu = 'Ödeme Talimatında' WHERE kimlik = $1`, [id]);
        if (esikAlti) await izYaz(c, { aktor: o.kullanici, eylem: 'Ödeme Talimatı Onaysız (Eşik Altı)', nesneTuru: 'Ödeme Talimatı', nesneKimligi: r.kimlik, yeni: { tutar: tut, hakedis: h.hakedis_no }, gerekce: 'SDL-K16: tutar eşiği aşmıyor; Ticari İşler Direktörü onayı istenmez', sonuc: 'Başarılı' });
        else await kartAc(c, { tur: 'Firma Ödeme Talimatı', baslik: `${h.hakedis_no} · Ödeme Talimatı`, ozet: `${tutar(tut)} EUR${mahsup ? ` · Mahsup: ${tutar(mahsup)} EUR` : ''}${tutulan ? ` · Tutulan: ${tutar(tutulan)} EUR` : ''}${await (async () => { const u = (await c.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [h.kurulus_ref])).rows[0]?.ticari_unvan as string | undefined; return u ? ` · ${u}` : ''; })() /* U2-044 (K37): firma adı kartta */}`, tutar: tut, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü')], ayrik: h.teknik_kabul_eden_ref ? [h.teknik_kabul_eden_ref] : [], nesneTuru: 'Ödeme Talimatı', nesneKimligi: r.kimlik });
      } else { await hakedisSonuc(c, id); await maliKapanisGorevi(c, h.dosya_ref); } // T3-230: tamamı mahsupla ödenen hakedişte de kapanış yolu işler
      if (esikAlti) await (await import('./ana_adim_karti.js')).anaAdimKartlari(c, h.dosya_ref); // K32: eşik altı talimat onaylı doğar; Firma Ödemesi kartı
      return { kimlik: r.kimlik, planlanan: gun(plan.tarih), tahsilataBagli: plan.tahsilataBagli, tutar: tut, mahsup, tutulan, durum: tut > 0 ? (esikAlti ? 'Onaylandı' : 'İç Onayda') : 'Ödendi' };
    });
  };
  s.post('/hakedis/:id/odeme-talimati', oturumlu, async (i, y) => talimatVer(i, y));
  icCagriKaydet('odemeTalimati', b.db, (async (hakedis: string, kullanici: string) => {
    let kod = 200; const sahte = { code(n: number) { kod = n; return { send: (x: unknown) => ({ __sahte: true, x }) }; } } as unknown as FastifyReply;
    try { const r = await talimatVer({ oturum: { kullanici }, params: { id: hakedis } }, sahte) as { __sahte?: boolean; x?: unknown }; return r && r.__sahte ? { kod, govde: r.x as Record<string, unknown> } : { kod: 200, govde: r as Record<string, unknown> }; }
    catch (x) { return { kod: (x as { statusCode?: number }).statusCode ?? 500, govde: { hata: (x as Error).message } }; }
  }) as OdemeTalimatiIcCagri);
  // YG-928: IBAN karantinada başlar; talep kanalından farklı kanalla geri aranarak teyit ve iki farklı kişi.
  s.post('/firma/:id/iban', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { iban } = (i.body ?? {}) as { iban?: string };
    if (!UUID.test(id)) return yok(y);
    if (!iban || !ibanGecerli(iban)) return y.code(400).send({ hata: 'IBAN geçersiz.' });
    if ((await b.db.query(`SELECT 1 FROM banka_hesabi WHERE kurulus_ref = $1 AND iban = $2`, [id, iban.replace(/\s/g, '').toUpperCase()])).rowCount) return y.code(409).send({ hata: 'Bu IBAN kayıtlıdır.' });
    return islem(async (c) => ({ kimlik: await bankaHesabiAc(c, { kurulus: id, iban, giren: o.kullanici }), durum: 'Karantina' }));
  });
  s.get('/banka-hesabi/bekleyen', oturumlu, async (i, y) => {
    if (!(await roller(i.oturum!.kullanici)).includes(MFMY)) return y.code(403).send({ hata: 'Geri arama teyidini Muhasebe ve Finans Uzmanı yapar.' });
    // YK-1: teyit alanı, girenden başka yetkiliye gösterilir (kayıt ucundaki görev ayrılığı denetimi).
    return (await b.db.query(`SELECT h.kimlik, h.iban, k.ticari_unvan, k.kurumsal_telefon, h.giren_ref IS DISTINCT FROM $1 AS teyit_eder FROM banka_hesabi h JOIN kurulus k ON k.kimlik = h.kurulus_ref WHERE h.durum = 'Karantina' AND h.teyit_eden_ref IS NULL AND EXISTS (SELECT 1 FROM is_karti c WHERE c.tur = 'Banka Geri Arama Teyidi' AND c.nesne_kimligi = h.kimlik::text AND c.durum = 'Bekliyor') /* SDL-M2: yeni hesapta teyit onay kartında; liste yalnız eski açık görevler için */ ORDER BY h.olusturma_zamani`, [i.oturum!.kullanici])).rows;
  });
  s.post('/banka-hesabi/:id/teyit', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { kanal } = (i.body ?? {}) as { kanal?: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await roller(o.kullanici)).includes(MFMY)) return y.code(403).send({ hata: 'Geri arama teyidini Muhasebe ve Finans Uzmanı yapar.' });
    if (!kanal?.trim() || /e-?posta/i.test(kanal)) return y.code(400).send({ hata: 'Sicildeki kayıtlı numaradan geri arama gibi bağımsız bir kanal yazmanızı rica ederiz; e-posta teyit yerine geçmemektedir.' });
    const h = (await b.db.query(`SELECT giren_ref FROM banka_hesabi WHERE kimlik = $1`, [id])).rows[0];
    if (!h) return yok(y);
    if (h.giren_ref === o.kullanici) return y.code(403).send({ hata: 'Teyidin giren kişi dışında bir yetkili tarafından yapılmasını rica ederiz.' });
    await b.db.query(`UPDATE banka_hesabi SET teyit_eden_ref = $2, teyit_kanali = $3 WHERE kimlik = $1 AND durum = 'Karantina'`, [id, o.kullanici, kanal.trim()]);
    await kartlariKapat(b.db, { tur: 'Banka Geri Arama Teyidi', nesne: id, durumDisi: ['Tamamlandı'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Banka Hesabı Geri Arama Teyidi', nesneTuru: 'Banka Hesabı', nesneKimligi: id, yeni: { kanal: kanal.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Karantina', teyit: true };
  });

  // YG-948, YG-950, YG-951, YG-1614: izin; gün sistemce; bakiye negatif olamaz; açık dosyası olanda vekil zorunlu; İK sonra birim amiri.
  // YG-920: fiş görseli masraf kaydına bağlanır.
  s.post('/masraf/:id/belge', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const be = ((i.body ?? {}) as { belge?: string }).belge;
    if (!UUID.test(id) || !be || !UUID.test(be) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Masraf' AND bag_kimligi = $2`, [be, id])).rowCount) return y.code(400).send({ hata: 'Fiş görselini yüklemenizi rica ederiz.' });
    // CEO-1: CEO adına girilen fişin görselini hazırlayan (CEO Asistanı) da bağlar.
    const r = await b.db.query(`UPDATE personel_masraf_fisi SET belge_ref = $2 WHERE kimlik = $1 AND (personel_ref = $3 OR EXISTS (SELECT 1 FROM is_karti k WHERE k.nesne_kimligi = $1::text AND k.tur = 'Masraf Fişi' AND k.hazirlayan_ref = $3)) AND durum NOT IN ('Onaylandı', 'Reddedildi', 'Ödendi')`, [id, be, o.kullanici]);
    return r.rowCount ? { tamam: true } : yok(y);
  });
  s.post('/izin/:id/belge', oturumlu, async (i, y) => { // YG-952
    const o = i.oturum!; const { id } = i.params as { id: string }; const be = ((i.body ?? {}) as { belge?: string }).belge;
    if (!UUID.test(id) || !be || !UUID.test(be)) return y.code(400).send({ hata: 'Belgeyi yüklemenizi rica ederiz.' });
    const r = await b.db.query(`UPDATE izin_talebi SET belge_ref = $2 WHERE kimlik = $1 AND personel_ref = $3`, [id, be, o.kullanici]);
    return r.rowCount ? { tamam: true } : yok(y);
  });
  // YG-948: talep ekranında yıllık izin hakkı ve kalan bakiye önceden görünür.
  s.get('/izin/bakiye', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    const bugun = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    const bk = await izinBakiyesi(b.db, o.kullanici, Number(bugun.slice(0, 4)), bugun);
    return bk ? { yil: Number(bugun.slice(0, 4)), hak: bk.hak, kullanilan: bk.kullanilan, kalan: bk.hak - bk.kullanilan } : { yil: Number(bugun.slice(0, 4)), hak: 0, kullanilan: 0, kalan: 0 };
  });
  // İZL-7 taraması: açık dosyası olan personelin izin talebinde vekil zorunluydu ama formda vekil alanı yoktu. Aday: aynı rolü taşıyan görevdeki LGM personeli, yoksa bütün LGM personeli.
  s.get('/izin/vekil-adaylari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    const q = i.query as { adina?: string }; const kisi = q.adina === 'CEO' ? ((await b.db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' LIMIT 1`)).rows[0]?.kullanici_ref ?? o.kullanici) : o.kullanici;
    const gerekli = Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kullanici_ref = $1 AND a.bitis_zamani IS NULL AND d.statu IN ('Açılış Kontrolünde', 'Aktif', 'Kontrollü Askıda') LIMIT 1`, [kisi])).rowCount);
    const ayni = (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad ad FROM rol_atamasi a JOIN rol_atamasi b ON b.rol_ref = a.rol_ref AND b.kullanici_ref <> a.kullanici_ref AND b.atama_durumu = 'Aktif' JOIN kullanici_hesabi h ON h.kimlik = b.kullanici_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü' ORDER BY h.ad_soyad`, [kisi])).rows;
    const adaylar = ayni.length ? ayni : (await b.db.query(`SELECT kimlik, ad_soyad ad FROM kullanici_hesabi WHERE kullanici_grubu = 'LGM İç Rolü' AND kimlik <> $1 ORDER BY ad_soyad LIMIT 200`, [kisi])).rows;
    return { gerekli, adaylar };
  });
  s.post('/izin', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; baslangic?: string; bitis?: string; vekil?: string; bolunmus?: boolean; adina?: string };
    const ks = await kayitSahibi(b.db, o.kullanici, g.adina, y); if (!ks) return y; const kisi = ks.kisi; // CEO-1: CEO girmez; CEO Asistanı "CEO adına" girer, CEO onaylar
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    if (!g.tur?.trim() || !g.baslangic || !g.bitis || g.bitis < g.baslangic) return y.code(400).send({ hata: 'İzin türü ve geçerli tarih aralığı zorunludur.' });
    const tatil = new Set((await b.db.query(`SELECT to_char(tarih, 'YYYY-MM-DD') t FROM resmi_tatil`)).rows.map((r) => r.t as string));
    const n = izinGunu(g.baslangic, g.bitis, tatil);
    if (n === 0) return y.code(400).send({ hata: 'Seçilen tarihlerde çalışma günü yoktur.' });
    const yil = Number(g.baslangic.slice(0, 4));
    if (g.tur === 'Yıllık') {
      const bk = await izinBakiyesi(b.db, kisi, yil, g.baslangic); // YG-948
      if (!bk) return y.code(409).send({ hata: 'Yıllık izin hakkı bir yıllık kıdem tamamlanınca doğar; personel kartınızdaki işe giriş tarihini İnsan Kaynaklarıyla teyit etmenizi rica ederiz.' });
      if (bk.hak - bk.kullanilan < n) return y.code(409).send({ hata: `Bakiye yetersiz: kalan ${bk.hak - bk.kullanilan} gün.` });
      const be = await (await import('./ik.js')).izinBolumEngeli(b.db, kisi, { baslangic: g.baslangic, bitis: g.bitis, gun: n, bolunmus: g.bolunmus }, bk.hak, bk.kullanilan); if (be) return y.code(409).send({ hata: be }); // YG-949
    }
    if ((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi a JOIN dosya d ON d.kimlik = a.dosya_ref WHERE a.kullanici_ref = $1 AND a.bitis_zamani IS NULL AND d.statu IN ('Açılış Kontrolünde', 'Aktif', 'Kontrollü Askıda') LIMIT 1`, [kisi])).rowCount && !g.vekil) return y.code(400).send({ hata: 'Açık dosyanız var; İzin Süresince Vekil alanından vekilinizi seçiniz. Eksik: İzin Süresince Vekil.', eksik: ['İzin Süresince Vekil'] });
    if (g.vekil && (g.vekil === kisi || !(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü'`, [g.vekil])).rowCount)) return y.code(400).send({ hata: 'Vekil, LGM personelinden ve sizden başka biri olmalıdır.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO izin_talebi (personel_ref, izin_turu, baslangic, bitis, gun, vekil_ref, bolunmus, durum) VALUES ($1,$2,$3,$4,$5,$6,$7,'Birim Amirinde') RETURNING kimlik`, [kisi, g.tur, g.baslangic, g.bitis, n, g.vekil ?? null, Boolean(g.bolunmus)])).rows[0];
      const rl = (await c.query(`SELECT r.kimlik FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' ORDER BY (a.atama_turu <> 'Asıl'), (a.rol_ref IN (SELECT kimlik FROM rol WHERE rol_adi = 'Risk Uzmanı')), a.baslangic_tarihi LIMIT 1 /* YG-1690: ikiz görev asıl rol değildir */`, [kisi])).rows[0];
      const amir = await onayMakami(c, rl.kimlik);
      const ik = await rolId(c, 'İnsan Kaynakları Uzmanı');
      // SDL-M7 (CEO 31.12.2026, karar 105): izin_tek_kademe_gun (0708, 5 iş günü) aşmayan izin tek kademe: bağlı yönetici onaylar, GMY ve İK'ya bilgi gider.
      const tekGun = Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'izin_tek_kademe_gun'`)).rows[0]?.deger ?? 5);
      const zincir = n <= tekGun || !(await rolSahipleri(c, ik)).length ? [amir] : [amir, ik]; // KT-1: eşik üstünde önce birim amiri, sonra İnsan Kaynakları
      await kartAc(c, { tur: 'İzin Talebi', baslik: 'İzin Talebi', ozet: `${n} gün`, hazirlayan: o.kullanici, zincir, nesneTuru: 'İzin', nesneKimligi: r.kimlik }); // YG-952: içerik taşımaz.
      return { kimlik: r.kimlik, gun: n };
    });
  });

  // YG-1080, YG-917: ön muhasebe kayıtları yalnız CEO, GMY, Ticari İşler Direktörü ve Muhasebe ve Finans Uzmanına açıktır; resmî defter tutulmaz.
  const onMuhasebeci = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, ON_MUHASEBE])).rowCount);
  const TARIH_OK = (x?: string) => /^\d{4}-\d{2}-\d{2}$/.test(x ?? '');
  s.post('/on-muhasebe/genel-gider', oturumlu, async (i, y) => {
    if (!(await (await import('./on_muhasebe.js')).onMuhasebeGirisci(b.db, i.oturum!.kullanici))) return y.code(403).send({ hata: (await import('./on_muhasebe.js')).ONM_GIRIS_HATA }); // ONM-1
    const o = i.oturum!; const g = (i.body ?? {}) as { tarih?: string; kalem?: string; tutar?: number; belge?: string; aciklama?: string };
    if (!(await onMuhasebeci(o.kullanici))) return y.code(403).send({ hata: ON_MUHASEBE_HATA });
    if (!TARIH_OK(g.tarih) || !g.kalem?.trim() || !(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Tarih, gider kalemi ve pozitif tutar zorunludur.' });
    if (g.belge && !UUID.test(g.belge)) return y.code(400).send({ hata: 'Belge geçersizdir.' });
    const r = (await b.db.query(`INSERT INTO genel_gider (tarih, kalem, tutar_eur, belge_ref, aciklama, giren_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [g.tarih, g.kalem.trim(), R2(Number(g.tutar)), g.belge ?? null, g.aciklama?.trim() || null, o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Genel Gider Kaydı', nesneTuru: 'Genel Gider', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.post('/on-muhasebe/hesap-hareketi', oturumlu, async (i, y) => {
    if (!(await (await import('./on_muhasebe.js')).onMuhasebeGirisci(b.db, i.oturum!.kullanici))) return y.code(403).send({ hata: (await import('./on_muhasebe.js')).ONM_GIRIS_HATA }); // ONM-1
    const o = i.oturum!; const g = (i.body ?? {}) as { hesapTuru?: string; hesapAdi?: string; tarih?: string; yon?: string; tutar?: number; aciklama?: string; cariTuru?: string; cari?: string };
    if (!(await onMuhasebeci(o.kullanici))) return y.code(403).send({ hata: ON_MUHASEBE_HATA });
    if (!['Banka', 'Kasa'].includes(g.hesapTuru ?? '') || !g.hesapAdi?.trim() || !TARIH_OK(g.tarih) || !['Giriş', 'Çıkış'].includes(g.yon ?? '') || !(Number(g.tutar) > 0) || !g.aciklama?.trim()) return y.code(400).send({ hata: 'Hesap türü ve adı, tarih, yön, pozitif tutar ve açıklama zorunludur.' });
    if (Boolean(g.cariTuru) !== Boolean(g.cari) || (g.cariTuru && !['Müşteri', 'Sigorta Şirketi', 'Çözüm Ortağı', 'Tedarikçi'].includes(g.cariTuru))) return y.code(400).send({ hata: 'Cari türünü ve cariyi birlikte seçiniz.' });
    const r = (await hesapHareketiKayitEkle(b.db, { hesap_turu: g.hesapTuru, hesap_adi: g.hesapAdi.trim(), tarih: g.tarih, yon: g.yon, tutar_eur: R2(Number(g.tutar)), aciklama: g.aciklama.trim(), cari_turu: g.cariTuru ?? null, cari_ref: g.cari ?? null, giren_ref: o.kullanici }, ['kimlik'])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Banka/Kasa Hareketi', nesneTuru: 'Hesap Hareketi', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  s.get('/on-muhasebe/hesaplar', oturumlu, async (i, y) => {
    if (!(await onMuhasebeci(i.oturum!.kullanici))) return y.code(403).send({ hata: ON_MUHASEBE_HATA });
    return (await b.db.query(`SELECT hesap_turu, hesap_adi, sum(CASE WHEN yon = 'Giriş' THEN tutar_eur ELSE -tutar_eur END)::float bakiye, count(*)::int hareket FROM hesap_hareketi GROUP BY hesap_turu, hesap_adi ORDER BY hesap_turu, hesap_adi`)).rows;
  });
  // Cari hareket: müşteri ve sigortada fatura borç, tahsilat alacak; Çözüm Ortağında doğrulanmış hakediş alacak, ödeme borç; elle girilen banka/kasa hareketleri cariye eklenir.
  s.get('/on-muhasebe/cari', oturumlu, async (i, y) => {
    const q = (i.query ?? {}) as { tur?: string; ref?: string };
    // YG-1611: cari mutabakat ekstresi Muhasebe ve Finans Uzmanına da açıktır (seçilen cari için işlem bazında; hesap bakiyeleri kapalı).
    if (!(await onMuhasebeci(i.oturum!.kullanici)) && !(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Muhasebe ve Finans Uzmanı'`, [i.oturum!.kullanici])).rowCount) return y.code(403).send({ hata: ON_MUHASEBE_HATA });
    if (!['Müşteri', 'Sigorta Şirketi', 'Çözüm Ortağı', 'Tedarikçi'].includes(q.tur ?? '') || !q.ref?.trim()) return y.code(400).send({ hata: 'Cari türünü ve cariyi seçiniz.' });
    const satirlar = q.tur === 'Çözüm Ortağı' || q.tur === 'Tedarikçi'
      ? (await b.db.query(`SELECT * FROM (SELECT h.olusturma_zamani::date tarih, 'Hakediş ' || h.hakedis_no aciklama, 0::numeric borc, h.net alacak FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE e.kurulus_ref::text = $1 AND h.statu IN ('Doğrulandı', 'Ödeme Talimatında', 'Ödendi')
          UNION ALL SELECT o.planlanan_tarih, 'Ödeme', o.tutar_eur, 0 FROM odeme_talimati o WHERE o.kurulus_ref::text = $1 AND o.durum = 'Ödendi'
          UNION ALL SELECT t.tarih, 'Fatura ' || t.fatura_no, 0, t.tutar_eur FROM tedarikci_faturasi t WHERE t.kurulus_ref::text = $1
          UNION ALL SELECT x.tarih, x.aciklama, CASE WHEN x.yon = 'Çıkış' THEN x.tutar_eur ELSE 0 END, CASE WHEN x.yon = 'Giriş' THEN x.tutar_eur ELSE 0 END FROM hesap_hareketi x WHERE x.cari_turu = $2 AND x.cari_ref = $1) s ORDER BY tarih`, [q.ref, q.tur])).rows
      : (await b.db.query(`SELECT * FROM (SELECT coalesce(f.fatura_tarihi, f.olusturma_zamani::date) tarih, 'Fatura ' || coalesce(f.fatura_no, f.proforma_no) aciklama, f.toplam_eur borc, 0::numeric alacak FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref
            WHERE f.durum IN ('Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi') AND (($2 = 'Müşteri' AND y.yat_sahibi_ref::text = $1 AND f.muhatap <> 'Sigorta Şirketi') OR ($2 = 'Sigorta Şirketi' AND f.muhatap = 'Sigorta Şirketi' AND EXISTS (SELECT 1 FROM dosya_sigorta_kaydi k WHERE k.dosya_ref = d.kimlik AND lower(k.sigortaci_adi) = lower($1))))
          UNION ALL SELECT c.tarih, 'Tahsilat', 0, c.tutar_eur FROM tahsilat c JOIN musteri_faturasi f ON f.kimlik = c.fatura_ref JOIN dosya d ON d.kimlik = f.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref
            WHERE ($2 = 'Müşteri' AND y.yat_sahibi_ref::text = $1 AND f.muhatap <> 'Sigorta Şirketi') OR ($2 = 'Sigorta Şirketi' AND f.muhatap = 'Sigorta Şirketi' AND EXISTS (SELECT 1 FROM dosya_sigorta_kaydi k WHERE k.dosya_ref = d.kimlik AND lower(k.sigortaci_adi) = lower($1)))
          UNION ALL SELECT x.tarih, x.aciklama, CASE WHEN x.yon = 'Çıkış' THEN x.tutar_eur ELSE 0 END, CASE WHEN x.yon = 'Giriş' THEN x.tutar_eur ELSE 0 END FROM hesap_hareketi x WHERE x.cari_turu = $2 AND x.cari_ref = $1) s ORDER BY tarih`, [q.ref, q.tur])).rows;
    let bakiye = 0; const l = satirlar.map((r) => { bakiye = R2(bakiye + Number(r.borc) - Number(r.alacak)); return { tarih: String(r.tarih instanceof Date ? r.tarih.toISOString().slice(0, 10) : r.tarih), aciklama: r.aciklama, borc: Number(r.borc), alacak: Number(r.alacak), bakiye }; });
    return { satirlar: l, bakiye };
  });

  // YG-850: gelir, maliyet ve nakit hareketleri ayrı satırlar; dosya ve tür süzgeci, satır başına kaynak kayıt.
  s.get('/mali-hareket', oturumlu, async (i, y) => {
    const o = i.oturum!; const q = (i.query ?? {}) as { dosya?: string; tur?: string };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [o.kullanici, ON_MUHASEBE])).rowCount) return y.code(403).send({ hata: ON_MUHASEBE_HATA });
    if (q.dosya && !UUID.test(q.dosya)) return y.code(400).send({ hata: 'Dosya geçersizdir.' });
    if (q.tur && !['Gelir', 'Maliyet', 'Nakit Giriş', 'Nakit Çıkış'].includes(q.tur)) return y.code(400).send({ hata: 'Hareket türünü seçiniz.' });
    const satirlar = (await b.db.query(`SELECT m.tur, m.kaynak, m.kaynak_ref, m.tarih::text, m.tutar_eur::float tutar, m.belge_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM mali_hareket m LEFT JOIN dosya d ON d.kimlik = m.dosya_ref WHERE ($1::uuid IS NULL OR m.dosya_ref = $1) AND ($2::text IS NULL OR m.tur = $2) ORDER BY m.tarih DESC, m.tur LIMIT 500`, [q.dosya ?? null, q.tur ?? null])).rows;
    const toplam: Record<string, number> = {}; for (const r of satirlar) toplam[r.tur] = R2((toplam[r.tur] ?? 0) + Number(r.tutar));
    return { satirlar, toplam };
  });

  // YG-920, YG-921: masraf; limit EUR, form TL; 30 gün sınırı; aşan ödenmez; belgesiz ve mükerrer kabul edilmez; 250 EUR üstü TİD.
  // YG-922: Saha Koordinatörü dışındaki personel özel araç kullanımını yolculuktan önce birim amirinin onayına sunar.
  s.post('/ozel-arac-onayi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tarih?: string; guzergah?: string; gerekce?: string; adina?: string; mesafeKm?: number; gecisTl?: number };
    const ks = await kayitSahibi(b.db, o.kullanici, g.adina, y); if (!ks) return y; const kisi = ks.kisi; // CEO-1: CEO'nun km bedeli için özel araç onayını CEO Asistanı "CEO adına" girer
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !g.guzergah?.trim() || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Yolculuk tarihi, güzergâh ve gerekçe zorunludur.' });
    if (g.tarih! < istanbulBugun()) return y.code(409).send({ hata: 'Özel araç kullanımı yolculuktan önce onaya sunulur.' });
    // DNT-104: km ve geçiş ücreti güzergâhtaki yerlerden sunucuda hesaplanır; tarayıcının gönderdiği tutar kaydedilmez.
    const rk = await (await import('./rota.js')).rotaKaydi(b.db, g.guzergah!.split('→'), g.mesafeKm);
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO ozel_arac_onayi (personel_ref, tarih, guzergah, gerekce, mesafe_km, gecis_tl) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [kisi, g.tarih, g.guzergah!.trim(), g.gerekce!.trim(), rk.km, rk.gecisTl])).rows[0];
      const rl = (await c.query(`SELECT r.kimlik FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' ORDER BY (a.atama_turu <> 'Asıl'), (a.rol_ref IN (SELECT kimlik FROM rol WHERE rol_adi = 'Risk Uzmanı')), a.baslangic_tarihi LIMIT 1 /* YG-1690: ikiz görev asıl rol değildir */`, [kisi])).rows[0];
      await kartAc(c, { tur: 'Özel Araç Kullanımı', baslik: `Özel Araç Kullanımı · ${g.tarih!.split('-').reverse().join('.')}`, ozet: `${g.guzergah!.trim()} · ${g.gerekce!.trim()}`, hazirlayan: o.kullanici, zincir: [await onayMakami(c, rl.kimlik)], nesneTuru: 'Özel Araç Onayı', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, durum: 'Onayda' };
    });
  });

  /** YG-1621: ilk amir teyidi → belge kontrolü (Muhasebe ve Finans Uzmanı; kendi fişinde Ticari İşler Direktörü (R01); ara kademede "Onaya Gönder" = Uygundur) → son karar makamı. İlk amir son makamsa belge kontrolü önce gelir ve amir bir kez karar verir. */
  async function masrafZinciri(c: PoolClient, kullanici: string): Promise<string[]> {
    const { ihtiyacZinciri } = await import('./idari_talep.js');
    const z = await ihtiyacZinciri(c, kullanici); const son = z[z.length - 1]!; const ilk = z.length > 1 ? z[0]! : null;
    const my = await rolId(c, 'Muhasebe ve Finans Uzmanı');
    const kontrol = (await rolSahibiMi(c, my, kullanici)) ? await rolId(c, 'Ticari İşler Direktörü') : my; // R01 (CEO kararı 29.10.2026, kart 04): Uzmanın kendi fişinin belge kontrolü Ticari İşler Direktöründe
    const sira = [ilk, (await rolSahipleri(c, kontrol)).length ? kontrol : null, son].filter((x): x is string => Boolean(x));
    return [...new Set(sira)];
  }
  async function masrafOnayaGonder(c: PoolClient, kullanici: string, id: string, tur: string, od: number, istisna: string | null, hazirlayan = kullanici) {
    const zincir = await masrafZinciri(c, kullanici);
    if (istisna || od > await parametre(c, 'masraf_tid_esik_eur')) { const tid = await rolId(c, 'Ticari İşler Direktörü'); if (!zincir.includes(tid)) zincir.push(tid); }
    await kartAc(c, { tur: 'Masraf Fişi', baslik: `Masraf Fişi · ${tur}`, ozet: `${tutar(od)} EUR${istisna ? ` · Konaklama sınırı istisnası: ${istisna}` : ''}`, hazirlayan, zincir, nesneTuru: 'Masraf', nesneKimligi: id });
  }
  // YG-920, YG-2456, KLN-3: masraf formundaki takvim; son teslim, onay ve ödeme günü pazar veya resmî tatilde ilk iş gününe kayar.
  s.get('/masraf/takvim', oturumlu, async (i, y) => {
    const t = String((i.query as { fisTarihi?: string }).fisTarihi ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t))) return y.code(400).send({ hata: 'Belge tarihini seçiniz.' });
    return (await import('./odeme_takvimi.js')).masrafTakvimi(b.db, t);
  });
  // YG-920: taslak masraf fişleri ve onaya gönderme.
  s.get('/masraf/taslaklarim', oturumlu, async (i) => (await b.db.query(`SELECT kimlik, CASE WHEN masraf_turu = 'Diğer' AND masraf_turu_diger IS NOT NULL THEN 'Diğer: ' || masraf_turu_diger ELSE masraf_turu END masraf_turu, fis_tarihi::text, belge_ozeti, tutar_tl, odenecek_eur, (fis_tarihi + 30 - (now() AT TIME ZONE 'Europe/Istanbul')::date) kalan_gun, (fis_tarihi + 30)::text son_teslim FROM personel_masraf_fisi WHERE personel_ref = $1 AND durum = 'Taslak' ORDER BY fis_tarihi`, [i.oturum!.kullanici])).rows);
  s.post('/masraf/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT *, fis_tarihi::text fis_tarihi_metin FROM personel_masraf_fisi WHERE kimlik = $1 AND personel_ref = $2 AND durum = 'Taslak'`, [id, o.kullanici])).rows[0];
    if (!f) return yok(y);
    if (Date.now() > masrafSonTeslim(f.fis_tarihi_metin).getTime()) return y.code(409).send({ hata: 'Fiş tarihinden itibaren 30 gün geçmiştir.' });
    return islem(async (c) => {
      await c.query(`UPDATE personel_masraf_fisi SET durum = 'Onayda' WHERE kimlik = $1`, [id]);
      await masrafOnayaGonder(c, o.kullanici, id, f.masraf_turu, Number(f.odenecek_eur), f.istisna_gerekcesi);
      return { durum: 'Onayda' };
    });
  });
  s.post('/masraf', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; turDiger?: string; tarih?: string; tutarTl?: number; kur?: number; miktar?: number; belge?: string; belgeOzeti?: string; belgeTuru?: string; istisna?: string; taslak?: boolean; adina?: string };
    const ks = await kayitSahibi(b.db, o.kullanici, g.adina, y); if (!ks) return y; const kisi = ks.kisi; // CEO-1: CEO Asistanı "CEO adına" girer
    if (ks.ceoAdina && g.taslak) return y.code(400).send({ hata: 'CEO adına masraf fişi taslak olarak saklanmaz; doğrudan onaya gönderilir.' });
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    // YG-955: kur girilmezse fiş tarihindeki (veya önceki son yayın) TCMB EUR satış kuru kullanılır.
    if (!(Number(g.kur) > 0) && g.tarih) { const k = await (await import('./doviz.js')).kurGetir(b.db, 'EUR', g.tarih); if (k) g.kur = k.kur; }
    if (!g.tur?.trim() || !g.tarih || !(Number(g.tutarTl) > 0) || !(Number(g.kur) > 0)) return y.code(400).send({ hata: 'Tür, tarih, tutar ve kur zorunludur.' });
    const dg = digerDenetle(g.tur, g.turDiger, 'Masraf türü'); if (dg.hata) return y.code(400).send({ hata: dg.hata }); // DGR-1
    if (!g.belgeOzeti?.trim()) return y.code(400).send({ hata: 'Masraf için belge numarasını yazmanızı rica ederiz.' });
    if (g.belgeTuru && !['Kağıt Fiş', 'e-Fatura', 'e-Arşiv'].includes(g.belgeTuru)) return y.code(400).send({ hata: 'Belge türü geçersizdir.' }); // YG-1622
    if (!/^\d{4}-\d{2}-\d{2}/.test(g.tarih) || Date.now() > masrafSonTeslim(g.tarih).getTime()) return y.code(409).send({ hata: 'Fiş tarihinden itibaren 30 gün geçmiştir.' });
    // YG-922: şirket aracı tahsis edilmez, yakıt masraf türü değildir; km bedeli Saha Koordinatörüne açıktır, diğer personelde özel araç kullanımı önceden onaylanmış olmalıdır.
    if (/yakıt|akaryakıt/i.test(g.tur)) return y.code(400).send({ hata: 'Şirket aracı tahsis edilmediğinden yakıt masrafı girilmez; özel araçla yolculukta km bedeli kullanılır.' });
    if (g.tur === 'Km') {
      const ss = (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Saha Koordinatörü'`, [kisi])).rowCount;
      if (!ss && !(await b.db.query(`SELECT 1 FROM ozel_arac_onayi WHERE personel_ref = $1 AND tarih = $2::date AND durum = 'Onaylandı'`, [kisi, g.tarih])).rowCount) return y.code(409).send({ hata: 'Km bedeli için o günkü özel araç kullanımının önceden onaylanmış olması gerekir.' });
    }
    const eur = R2(Number(g.tutarTl) / Number(g.kur));
    const lim = { km: await parametre(b.db, 'masraf_km_eur'), yemek: await parametre(b.db, 'masraf_yemek_eur'), konaklama: await parametre(b.db, 'masraf_konaklama_eur') };
    // YG-921: konaklamada aşan kısım gerekçeli istisnayla Ticari İşler Direktörü onayına bağlanır; istisna yoksa ödenmez.
    const istisna = g.tur === 'Konaklama' && g.istisna?.trim() && masrafOdenecek(g.tur, eur, Number(g.miktar ?? 1), lim) < eur ? g.istisna.trim() : null;
    const od = istisna ? eur : masrafOdenecek(g.tur, eur, Number(g.miktar ?? 1), lim);
    if ((await b.db.query(`SELECT 1 FROM personel_masraf_fisi WHERE personel_ref = $1 AND belge_ozeti = $2 AND durum <> 'Reddedildi'`, [kisi, g.belgeOzeti.trim()])).rowCount) return y.code(409).send({ hata: 'Bu belge daha önce girilmiştir.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO personel_masraf_fisi (personel_ref, masraf_turu, fis_tarihi, tutar_tl, kur, tutar_eur, odenecek_eur, miktar, belge_ref, belge_ozeti, belge_turu, masraf_turu_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11, 'Kağıt Fiş'),$12) RETURNING kimlik`, [kisi, g.tur, g.tarih, g.tutarTl, g.kur, eur, od, g.miktar ?? 1, g.belge ?? null, g.belgeOzeti!.trim(), g.belgeTuru ?? null, dg.deger])).rows[0];
      if (istisna) await c.query(`UPDATE personel_masraf_fisi SET istisna_gerekcesi = $2 WHERE kimlik = $1`, [r.kimlik, istisna]);
      // YG-920: taslak fiş onaya düşmez; personel "Onaya Gönder" ile gönderir (30 gün kuralı gönderimde yeniden denetlenir).
      if (g.taslak) { await c.query(`UPDATE personel_masraf_fisi SET durum = 'Taslak' WHERE kimlik = $1`, [r.kimlik]); return { kimlik: r.kimlik, odenecek: od, kesilen: R2(eur - od), durum: 'Taslak' }; }
      await masrafOnayaGonder(c, kisi, r.kimlik, g.tur!, od, istisna, o.kullanici);
      return { kimlik: r.kimlik, odenecek: od, kesilen: R2(eur - od) };
    });
  });

  // YG-640: FR-TIC-010 tek form; proforma bu formun içindedir.
  s.get('/fatura/:id/takip-formu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const f = (await b.db.query(`SELECT f.*, f.vade::text vade_t, f.fatura_tarihi::text fatura_tarihi_t, f.kur_tarihi::text kur_tarihi_t, t.teklif_no, t.surum_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.kimlik dosya, h.ad_soyad hazirlayan, (f.fatura_pdf_ref IS NOT NULL) pdf_var FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref LEFT JOIN fiyat_teklifi t ON t.kimlik = f.teklif_ref JOIN kullanici_hesabi h ON h.kimlik = f.hazirlayan_ref WHERE f.kimlik = $1`, [id])).rows[0];
    if (!f || !(await dosyaErisimi(b.db, o.kullanici, f.dosya))) return yok(y);
    const muhatap = f.muhatap === 'Sigorta Şirketi'
      ? (await b.db.query(`SELECT sigortaci_adi unvan, sigorta_hasar_dosya_no hasar_no FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 LIMIT 1`, [f.dosya])).rows[0] ?? null
      : (await b.db.query(`SELECT t.unvan_ad_soyad unvan, t.vergi_dairesi, t.vergi_no, concat_ws(', ', t.adres, t.il, t.ulke) adres FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref JOIN taraf t ON t.kimlik = y.yat_sahibi_ref WHERE d.kimlik = $1`, [f.dosya])).rows[0] ?? null;
    const kabul = (await b.db.query(`SELECT max(olusturma_zamani) z FROM kabul_kaydi WHERE dosya_ref = $1`, [f.dosya])).rows[0].z;
    const tahsilatlar = (await b.db.query(`SELECT tarih::text, tutar_eur, kanal, referans FROM tahsilat WHERE fatura_ref = $1 ORDER BY tarih, olusturma_zamani`, [id])).rows;
    const adimlar = (await b.db.query(`SELECT basamak, sorumlu_rol, zaman FROM alacak_takip_adimi WHERE fatura_ref = $1 ORDER BY zaman`, [id])).rows;
    const kalan = Math.round((Number(f.acik_eur)) * 100) / 100;
    const bugun = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul' })).toISOString().slice(0, 10);
    const gecikme = f.vade_t && kalan > 0 && f.vade_t < bugun ? Math.round((Date.parse(bugun) - Date.parse(f.vade_t)) / 86_400_000) : 0;
    return {
      formKodu: 'FR-TIC-010', dosyaNo: f.dosya_no, yat: f.yat_adi,
      proforma: { proformaNo: f.proforma_no, tarih: f.olusturma_zamani, hazirlayan: f.hazirlayan, teklif: f.teklif_no ? `${f.teklif_no} Rev.${f.surum_no}` : null, muhatapTuru: f.muhatap, kdvHaricEur: f.kdv_haric_eur, kdvDurumu: f.kdv_durumu, kdvOrani: f.kdv_orani, tevkifatOrani: f.tevkifat_orani, tevkifatEur: f.tevkifat_eur, kdvEur: f.kdv_eur, toplamEur: f.toplam_eur, aciklama: f.aciklama },
      muhatap, teknikKabulZamani: kabul,
      fatura: { durum: f.durum, faturaNo: f.fatura_no, faturaTarihi: f.fatura_tarihi_t, kur: f.kur, kurTarihi: f.kur_tarihi_t, kurKaynagi: f.kur_kaynagi, toplamTl: f.toplam_tl, kdvTl: f.kdv_tl, pdf: f.pdf_var, muhasebeyeIletim: f.muhasebe_iletim_zamani, muhasebeGelis: f.muhasebe_gelis_zamani, gecIslendi: f.gec_islendi },
      vade: f.vade_t, tahsilEdilenEur: f.tahsil_edilen_eur, kalanEur: kalan, gecikmeGun: gecikme, tahsilatlar, alacakTakip: adimlar,
    };
  });
  s.get('/dosya/:id/mali', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const q = (t: string) => b.db.query(t, [id]).then((r) => r.rows);
    return {
      odemeTalepleri: await q(`SELECT kimlik, tur, tutar_eur, son_tarih::text, durum FROM odeme_talebi WHERE dosya_ref = $1 ORDER BY olusturma_zamani`),
      hakedisDogrular: (await hakedisDogrulayani(id)).dogrulayan === o.kullanici,
      sigortali: (await b.db.query(`SELECT dosya_niteligi FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.dosya_niteligi === 'Sigorta bağlantılı',
      ayriKalemler: await q(`SELECT kimlik, tur, aciklama, tutar_eur, durum FROM odeme_sorumlulugu_kalemi WHERE dosya_ref = $1 ORDER BY olusturma_zamani`),
      faturalar: await q(`SELECT kimlik, proforma_no, durum, fatura_no, fatura_tarihi::text, toplam_eur, toplam_tl, vade::text, tahsil_edilen_eur, kdv_durumu, kdv_eur, kdv_tl, tevkifat_orani, tevkifat_eur, aciklama FROM musteri_faturasi WHERE dosya_ref = $1 ORDER BY olusturma_zamani`),
      hakedisler: await hakedisLimitiEkle(await q(`SELECT kimlik, is_emri_ref, hakedis_no, bu_donem_brut, kesinti, net, statu, firma_fatura_no, NOT EXISTS (SELECT 1 FROM odeme_talimati t WHERE t.hakedis_ref = hakedis.kimlik AND t.durum <> 'Reddedildi') talimatsiz FROM hakedis WHERE dosya_ref = $1 ORDER BY olusturma_zamani`)),
      isEmirleri: await q(`SELECT e.kimlik, e.is_emri_no, e.kurulus_ref, k.ticari_unvan FROM is_emri e JOIN kurulus k ON k.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti') ORDER BY e.olusturma_zamani`),
      teslimEngeli: await teslimEngeli(b.db, id),
      kredi: await krediDurumu(b.db, id),
      itirazlar: await q(`SELECT x.kimlik, x.fatura_ref, x.kalem, x.tutar_eur, x.gerekce, x.durum, x.yanit, x.yanit_son FROM fatura_itirazi x JOIN musteri_faturasi f ON f.kimlik = x.fatura_ref WHERE f.dosya_ref = $1 ORDER BY x.olusturma_zamani`),
      duzeltmeler: await q(`SELECT z.kimlik, coalesce(f.fatura_no, f.proforma_no) fatura_no, z.kaynak_turu, z.tutar_eur, z.bakiyeden_dusulur, z.belge_turu, z.belge_no, z.belge_tarihi::text, z.durum FROM alacak_duzeltmesi z JOIN musteri_faturasi f ON f.kimlik = z.fatura_ref WHERE f.dosya_ref = $1 ORDER BY z.olusturma_zamani`), // DNT-Ö5
      gecikme: await (async () => { const t = (await b.db.query(`SELECT musteri_turu FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.musteri_turu; const a = []; for (const f of (await q(`SELECT kimlik, vade, toplam_eur, tahsil_edilen_eur FROM musteri_faturasi WHERE dosya_ref = $1 AND durum IN ('Faturalandı', 'Kısmi Tahsil')`))) { const r = await gecikmeFaizi(b.db, { vade: f.vade, kalan: R2(Number(f.acik_eur)) }, t); if (r) a.push({ fatura: f.kimlik, ...r }); } return a; })(),
    };
  });
}

kapanisKaydet('Özel Araç Kullanımı', async (c, k, karar) => { // YG-922
  if (karar === 'Onayla' || karar === 'Reddet') await c.query(`UPDATE ozel_arac_onayi SET durum = $2 WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi, karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi']);
});
