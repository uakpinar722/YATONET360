import { rmSync } from 'node:fs';
import { digerDenetle } from './metin.js';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez, eskiBildirimSil } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { sayac } from './sure.js';
import { UUID, istanbulBugun, istanbulYil, istanbulAy } from './yat.js';
import { SIMDI, dosyaAlanYaz, dosyaTarafiGuncelle } from './dosya_arayuz.js';
import { kurulusGuncelle } from './firma_arayuz.js';
import { belgeGuncelle, belgeleriImhaEt, belgePaylasimlariniIptalEt } from './belge_arayuz.js';
import { hesapImhaEt } from './kimlik_arayuz.js';
import { dosyaTaraflariniImhaEt } from './yat_arayuz.js';
import { esit, olayKaydiKayitGuncelle, goruntulemeIziSilZaman } from './guvenlik_arayuz.js';
import { acikRizaKayitGuncelle } from './hesabim_arayuz.js';
import { personelKartiKayitGuncelle } from './ik_arayuz.js';
import { fiyatTeklifiKayitGuncelle } from './teklif_arayuz.js';
import { musteriFaturasiKayitGuncelle } from './ticari_arayuz.js';
import { konumKaydiSilZaman } from './acil_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const HUD = 'Hukuk, Risk ve Uyum Direktörü'; const HUU = 'Hukuk ve Uyum Uzmanı'; const BIM = 'Bilgi İşlem Uzmanı'; const GMY = 'Genel Müdür Yardımcısı';
const IHLAL_ROL = [HUD, HUU, BIM, GMY, 'CEO']; const KVKK_ROL = [HUD, HUU];
const SAAT = 3_600_000; const KURUL_SAAT = 72; const VERI_ISLEYEN_SAAT = 12;
const IMHA_METNI = 'İmha Edildi';
const OLAY = ['Yanlış alıcıya e-posta', 'Açık paylaşım bağlantısı', 'Kayıp çıktı', 'Yetkisiz görüntüleme', 'Cihaz kaybı veya çalınması', 'Teknik güvenlik olayı', 'Diğer'];

const ayEkle = (d: Date, ay: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + ay); return x; };
const rolKisileri = async (db: Db, ad: string) => rolSahipleri(db, await rolId(db, ad));

/** YG-1201, YG-1202: ihlal kaydı ilk kesin bilgi beklenmeden açılır; Bilgi İşlem Uzmanı ve Hukuk, Risk ve Uyum Direktörü telefon ve sistem içi uyarılır. */
export async function ihlalAc(db: Db, g: { ozet: string; olayTuru: string; olayTuruDiger?: string | null; ogrenme?: Date; farkEden: string; veriIsleyen?: boolean; ozelNitelikli?: boolean; karsiTaraf?: string }) {
  const ogrenme = g.ogrenme ?? new Date(); const yil = ogrenme.getFullYear();
  const no = `OLY-${yil}-${String(await sayac(db, `veri_ihlali:${yil}`)).padStart(4, '0')}`;
  const r = (await db.query(`INSERT INTO veri_ihlali (olay_no, ozet, olay_turu, ogrenme_zamani, fark_eden_ref, veri_isleyen_kaynakli, ozel_nitelikli_veri, olay_turu_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`, [no, g.ozet, g.olayTuru, ogrenme, g.farkEden, Boolean(g.veriIsleyen), Boolean(g.ozelNitelikli), g.olayTuru === 'Diğer' ? g.olayTuruDiger ?? null : null])).rows[0];
  const son = new Date(ogrenme.getTime() + (g.veriIsleyen ? VERI_ISLEYEN_SAAT : KURUL_SAAT) * SAAT);
  await kartAc(db, { tur: 'Veri İhlali Şüphesi', kategori: 'islem', baslik: `${no} · Veri İhlali Şüphesi · FR-HUK-002`, ozet: 'Değerlendirmenin başlatılması ve üst yönetimin bilgilendirilmesi rica olunur.', oncelik: 'Kritik', sonZaman: son, sahipRol: await rolId(db, HUD), nesneTuru: 'Veri İhlali', nesneKimligi: r.kimlik });
  // Kişisel Veri Çerçeve m.13.1: olay doğrulanmamış olsa da sözleşmeli tarafa 12 saat içinde ilk bildirim; Kurul süresini değiştirmez.
  if (g.karsiTaraf?.trim()) {
    await db.query(`UPDATE veri_ihlali SET karsi_taraf = $2 WHERE kimlik = $1`, [r.kimlik, g.karsiTaraf.trim()]);
    await kartAc(db, { tur: 'Karşı Tarafa İhlal Bildirimi', kategori: 'gorev', baslik: `${no} · ${g.karsiTaraf.trim()} · İlk Bildirim`, ozet: 'Sözleşme gereği öğrenmeden itibaren en geç 12 saat içinde ilk bildirim yapılması rica olunur.', oncelik: 'Kritik', sonZaman: new Date(ogrenme.getTime() + 12 * SAAT), sahipRol: await rolId(db, HUD), nesneTuru: 'Veri İhlali', nesneKimligi: r.kimlik });
  }
  await bildir(db, { olay: `veri-ihlali:${r.kimlik}`, kullanicilar: [...new Set([...await rolKisileri(db, BIM), ...await rolKisileri(db, HUD), ...await rolKisileri(db, 'Genel Müdür Yardımcısı'), ...await rolKisileri(db, 'CEO')])], baslik: `⚠ Veri İhlali Şüphesi · ${no}`, ozet: 'FR-HUK-002 kaydı açıldı; telefonla da aranmanız bekleniyor.', oncelik: 'Kritik', sms: true, acil: true });
  // YG-529: veri ihlali şüphesi ilgililere telefonla da iletilir.
  await (await import('./santral.js')).sesliArama(db, { olay: `veri-ihlali:${r.kimlik}`, kullanicilar: [...new Set([...await rolKisileri(db, BIM), ...await rolKisileri(db, HUD), ...await rolKisileri(db, 'Genel Müdür Yardımcısı'), ...await rolKisileri(db, 'CEO')])], metin: 'LİMİT GLOBAL MARINE YATONET 360: Veri ihlali şüphesi kaydı açıldı. Lütfen sistemi kontrol ediniz.' });
  return { kimlik: r.kimlik as string, olayNo: no };
}

const hukukiKorumaVar = async (db: Db, grup: string, a: { dosya?: string | null; kurulus?: string | null; kullanici?: string | null }): Promise<boolean> => Boolean((await db.query(`SELECT 1 FROM hukuki_koruma WHERE kaldirma_tarihi IS NULL AND (cardinality(kapsam_gruplari) = 0 OR $1 = ANY(kapsam_gruplari)) AND (dosya_ref = $2::uuid OR kurulus_ref = $3::uuid OR kullanici_ref = $4) LIMIT 1`, [grup, a.dosya ?? null, a.kurulus ?? null, a.kullanici ?? null])).rowCount);

/** YG-1222: mali 10 yıl, sözleşme 10 yıl, ticari 10 yıl; kalanlar operasyon kaydı 5 yıl. */
export function saklamaGrubu(tur: string): string {
  if (['Proforma', 'Ödeme Talebi', 'Ödeme Sorumluluğu', 'Mutabakat Raporu'].includes(tur) || /fatura|makbuz|dekont/i.test(tur)) return 'MAL-10';
  if (['Onay Belgesi', 'Kurtarma Sözleşmesi', 'Ön Bilgilendirme Formu', 'Teslim Tutanağı'].includes(tur) || /sözleşme/i.test(tur)) return 'SOZ-10';
  if (tur === 'Fiyat Teklifi' || /teklif/i.test(tur)) return 'TIC-10';
  return 'OPS-5';
}

/** YG-1230, YG-1231, YG-1223: süresi dolan kayıtlar listeye girer; hukuki koruma veya açık garanti süreci olanlar girmez. */
/** YG-1695: imha listesi dönemi (Ocak, Temmuz) başlamadan, Aralık ve Haziran'ın 15'inden itibaren Hukuk ve Uyum Uzmanına dönem başına bir hazırlık görevi açılır; son zaman dönemin ilk günüdür. */
export async function imhaHazirlikGorevi(db: Pool, simdi = new Date()): Promise<boolean> {
  const ist = new Date(simdi.getTime() + 3 * 3_600_000); const ay = ist.getUTCMonth();
  if ((ay !== 11 && ay !== 5) || ist.getUTCDate() < 15) return false;
  const yil = ay === 11 ? ist.getUTCFullYear() + 1 : ist.getUTCFullYear(); const donem = ay === 11 ? 'Ocak' : 'Temmuz';
  if (!(await birKez(db, 'imha_hazirlik', `${yil}-${donem}`))) return false;
  await kartAc(db, { tur: 'İmha Dönemi Hazırlığı', kategori: 'gorev', baslik: `${yil} ${donem} · İmha Listesi Dönemi Hazırlığı`, ozet: 'İmha listesi dönem başında sistemce üretilir; öncesinde hukuki koruma (dava, inceleme, saklama talebi) kayıtlarının güncel olduğunu kontrol ediniz.', sahipRol: await rolId(db, HUU), sonZaman: new Date(`${yil}-${donem === 'Ocak' ? '01' : '07'}-01T00:00:00+03:00`), nesneTuru: 'İmha Dönemi', nesneKimligi: `${yil}-${donem}` });
  return true;
}

/** YG-1193: güvenlik tedbiri olarak kayıt dondurma; kayıt hukuki korumaya alınır (imha listesinden çıkar), Hukuk, Risk ve Uyum Direktörü 30 gün içinde gözden geçirir. */
export async function kayitDondur(c: Db, g: { dosya?: string | null; kullanici?: string | null; konu: string; karar: string }): Promise<string> {
  const r = (await c.query(`INSERT INTO hukuki_koruma (gerekce_turu, kapsam_konu, dosya_ref, kullanici_ref, karar_sahibi_ref, gozden_gecirme_tarihi, kaldirma_kosulu) VALUES ('Soruşturma',$1,$2,$3,$4,(now() AT TIME ZONE 'Europe/Istanbul')::date + 30,'Güvenlik incelemesinin kapanması') RETURNING kimlik`, [g.konu, g.dosya ?? null, g.kullanici ?? null, g.karar])).rows[0].kimlik as string;
  await c.query(`UPDATE imha_kalemi k SET durum = 'Çıkarıldı', cikarma_gerekcesi = 'Hukuki koruma' FROM imha_listesi l WHERE l.kimlik = k.liste_ref AND l.durum <> 'Uygulandı' AND k.durum = 'Listede' AND k.nesne_kimligi IN ($1, $2)`, [g.dosya ?? '', g.kullanici ?? '']);
  await kartAc(c, { tur: 'Güvenlik Kaynaklı Hukuki Koruma', kategori: 'gorev', baslik: 'Kayıt Dondurma · Gözden Geçirme', ozet: g.konu.slice(0, 300), sahipRol: await rolId(c, HUD), sonZaman: new Date(Date.now() + 30 * 86_400_000), nesneTuru: 'Hukuki Koruma', nesneKimligi: r });
  return r;
}

export async function imhaListesiUret(db: Pool, simdi = new Date()): Promise<string | null> {
  const ay = istanbulAy(simdi); if (ay !== 0 && ay !== 6) return null;
  const yil = istanbulYil(simdi); const donem = ay === 0 ? 'Ocak' : 'Temmuz';
  if (!(await birKez(db, 'imha_listesi', `${yil}-${donem}`))) return null;
  const l = (await db.query(`INSERT INTO imha_listesi (yil, imha_donemi) VALUES ($1,$2) RETURNING kimlik`, [yil, donem])).rows[0].kimlik as string;
  const ekle = (grup: string, tur: string, id: string, ozet: string) => db.query(`INSERT INTO imha_kalemi (liste_ref, grup_kod, nesne_turu, nesne_kimligi, ozet) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [l, grup, tur, id, ozet]);
  const sinir = (ay2: number) => ayEkle(simdi, -ay2);
  for (const d of (await db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya d WHERE d.imha_zamani IS NULL AND d.statu = 'Kapalı' AND d.kapanis_zamani < $1 AND NOT EXISTS (SELECT 1 FROM garanti_sikayet g WHERE g.dosya_ref = d.kimlik AND g.statu <> 'Kapalı')`, [sinir(60)])).rows) if (!(await hukukiKorumaVar(db, 'OPS-5', { dosya: d.kimlik }))) await ekle('OPS-5', 'Dosya', d.kimlik, d.dosya_no);
  for (const f of (await db.query(`SELECT kimlik, sicil_no, iliski_bitis FROM kurulus WHERE iliski_bitis IS NOT NULL AND iliski_bitis < $1`, [sinir(60)])).rows) {
    const korunan = await hukukiKorumaVar(db, 'ILS-5', { kurulus: f.kimlik });
    if (!korunan && !(await db.query(`SELECT 1 FROM imha_kalemi WHERE nesne_turu = 'Kuruluş' AND nesne_kimligi = $1 AND grup_kod = 'ILS-5' AND durum = 'İmha Edildi'`, [f.kimlik])).rowCount) await ekle('ILS-5', 'Kuruluş', f.kimlik, f.sicil_no);
    if (new Date(f.iliski_bitis) < sinir(120) && !(await hukukiKorumaVar(db, 'SIC-OZ', { kurulus: f.kimlik })) && !(await db.query(`SELECT 1 FROM imha_kalemi WHERE nesne_turu = 'Kuruluş' AND nesne_kimligi = $1 AND grup_kod = 'SIC-OZ' AND durum = 'İmha Edildi'`, [f.kimlik])).rowCount) await ekle('SIC-OZ', 'Kuruluş', f.kimlik, f.sicil_no);
  }
  // YG-1229: temas edilmiş aday firma son temastan 1 yıl sonra listeye girer; temas edilmemiş havuz kaydı kalır (YG-1263).
  for (const f of (await db.query(`SELECT kimlik, sicil_no FROM kurulus k WHERE kayit_asamasi = 'Aday' AND imha_zamani IS NULL AND son_temas_tarihi < $1 AND NOT EXISTS (SELECT 1 FROM imha_kalemi x WHERE x.nesne_turu = 'Kuruluş' AND x.nesne_kimligi = k.kimlik::text AND x.grup_kod = 'ILS-5')`, [sinir(12)])).rows) if (!(await hukukiKorumaVar(db, 'ILS-5', { kurulus: f.kimlik }))) await ekle('ILS-5', 'Kuruluş', f.kimlik, f.sicil_no);
  for (const h of (await db.query(`SELECT kimlik, kullanici_adi, kullanici_grubu FROM kullanici_hesabi WHERE imha_zamani IS NULL AND hesap_durumu = 'Kapalı' AND ((kullanici_grubu = 'LGM İç Rolü' AND kapanma_zamani < $1) OR (kullanici_grubu <> 'LGM İç Rolü' AND kapanma_zamani < $2 AND NOT EXISTS (SELECT 1 FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kullanici_ref = kullanici_hesabi.kimlik AND (d.statu <> 'Kapalı' OR d.kapanis_zamani >= $2))))`, [sinir(120), sinir(60)]) /* YG-1223: broker, acente ve diğer dış kullanıcıda süre taraf olduğu son dosyanın kapanmasından başlar */).rows) if (!(await hukukiKorumaVar(db, 'HSP', { kullanici: h.kimlik }))) await ekle('HSP', 'Kullanıcı', h.kimlik, 'Kapanmış hesap');
  for (const r of (await db.query(`SELECT kimlik, ilgili_kisi_ref FROM acik_riza WHERE imha_zamani IS NULL AND riza_turu IN ('Pazarlama açık rızası', 'Ticari elektronik ileti onayı') AND (durum = 'Geri Alındı' OR onay_zamani < $1)`, [sinir(60)])).rows) if (!(await hukukiKorumaVar(db, 'RIZA', { kullanici: r.ilgili_kisi_ref }))) await ekle('RIZA', 'Rıza', r.kimlik, 'Pazarlama verisi');
  // YG-608: dosya dışı kayda bağlı belgede hukuki koruma bağlı kaydın kendisinden (dosya, kuruluş, personel) okunur.
  for (const e of (await db.query(`SELECT b.kimlik, b.ad, b.saklama_grubu, b.bag_kimligi, b.bag_turu,
      CASE b.bag_turu WHEN 'Dosya' THEN b.bag_kimligi WHEN 'İş Emri' THEN (SELECT dosya_ref::text FROM is_emri WHERE kimlik::text = b.bag_kimligi) WHEN 'Talep' THEN (SELECT dosya_ref::text FROM talep WHERE kimlik::text = b.bag_kimligi) END AS dosya,
      CASE b.bag_turu WHEN 'Kuruluş' THEN b.bag_kimligi END AS kurulus,
      CASE b.bag_turu WHEN 'Personel' THEN b.bag_kimligi WHEN 'İzin' THEN (SELECT personel_ref FROM izin_talebi WHERE kimlik::text = b.bag_kimligi) END AS kullanici
    FROM belge b WHERE b.imha_zamani IS NULL AND (b.saklama_grubu IN ('MAL-10', 'SOZ-10', 'TIC-10') OR (b.bag_turu <> 'Dosya' AND b.saklama_grubu IN ('OPS-5', 'ILS-5', 'OZL-10'))) AND b.saklama_bitis < $1`, [simdi])).rows) if (!(await hukukiKorumaVar(db, e.saklama_grubu, { dosya: e.dosya, kurulus: e.kurulus, kullanici: e.kullanici }))) await ekle(e.saklama_grubu, 'Belge', e.kimlik, e.ad);
  for (const p of (await db.query(`SELECT kullanici_ref FROM personel_karti WHERE ayrilis_tarihi < $1 AND brut_aylik_tl IS NOT NULL`, [sinir(120)])).rows) if (!(await hukukiKorumaVar(db, 'OZL-10', { kullanici: p.kullanici_ref }))) await ekle('OZL-10', 'Personel', p.kullanici_ref, 'Özlük kaydı');
  for (const o of (await db.query(`SELECT o.kimlik FROM olay_kaydi o WHERE o.olusturma_zamani < $1 AND o.ozet <> $2`, [sinir(60), IMHA_METNI])).rows) await ekle('DST-5', 'Olay', o.kimlik, 'Olay kaydı');
  for (const v of (await db.query(`SELECT kimlik, olay_no FROM veri_ihlali WHERE durum = 'Kapalı' AND kapanis_zamani < $1`, [sinir(120)])).rows) await ekle('IHL-10', 'Veri İhlali', v.kimlik, v.olay_no);
  // YG-1227: erişim incelemesi kayıttan 2 yıl; destek talebi, nöbet çizelgesi ve toplantı kapanıştan 5 yıl sonra listeye girer.
  for (const x of (await db.query(`SELECT kimlik, donem FROM erisim_inceleme x0 WHERE olusturma_zamani < $1 AND NOT EXISTS (SELECT 1 FROM imha_kalemi z WHERE z.nesne_turu = 'Erişim İncelemesi' AND z.nesne_kimligi = x0.kimlik::text AND z.durum = 'İmha Edildi')`, [sinir(24)])).rows) await ekle('ERS-2', 'Erişim İncelemesi', x.kimlik, `Erişim incelemesi ${x.donem ?? ''}`.trim());
  for (const x of (await db.query(`SELECT kimlik, talep_no FROM destek_talebi x0 WHERE coalesce(kapanis_zamani, cozum_zamani) < $1 AND NOT EXISTS (SELECT 1 FROM imha_kalemi z WHERE z.nesne_turu = 'Destek Talebi' AND z.nesne_kimligi = x0.kimlik::text AND z.durum = 'İmha Edildi')`, [sinir(60)])).rows) await ekle('DST-5', 'Destek Talebi', x.kimlik, x.talep_no);
  for (const x of (await db.query(`SELECT kimlik, donem FROM nobet_cizelgesi x0 WHERE coalesce(yayim_zamani, olusturma_zamani) < $1 AND NOT EXISTS (SELECT 1 FROM imha_kalemi z WHERE z.nesne_turu = 'Nöbet Çizelgesi' AND z.nesne_kimligi = x0.kimlik::text AND z.durum = 'İmha Edildi')`, [sinir(60)])).rows) await ekle('DST-5', 'Nöbet Çizelgesi', x.kimlik, `Nöbet çizelgesi ${x.donem ?? ''}`.trim());
  for (const x of (await db.query(`SELECT kimlik, konu FROM toplanti x0 WHERE kapanis_zamani < $1 AND NOT EXISTS (SELECT 1 FROM imha_kalemi z WHERE z.nesne_turu = 'Toplantı' AND z.nesne_kimligi = x0.kimlik::text AND z.durum = 'İmha Edildi')`, [sinir(60)])).rows) await ekle('DST-5', 'Toplantı', x.kimlik, String(x.konu ?? 'Toplantı').slice(0, 120));
  // YG-1224: belge dışı mali ve ticari kayıtta serbest metin (kişisel veri içerebilir) kendi grubunun süresinde imha edilir; tutar ve numara mali kayıt olarak kalır.
  for (const x of (await db.query(`SELECT kimlik, coalesce(fatura_no, proforma_no) no FROM musteri_faturasi WHERE aciklama IS NOT NULL AND aciklama <> $2 AND coalesce(fatura_tarihi, olusturma_zamani::date) < make_date($1::int - 10, 1, 1)`, [istanbulYil(simdi), IMHA_METNI])).rows) await ekle('MAL-10', 'Fatura', x.kimlik, `Fatura açıklaması ${x.no ?? ''}`.trim());
  for (const x of (await db.query(`SELECT kimlik, teklif_no FROM fiyat_teklifi WHERE fatura_bilgisi IS NOT NULL AND fatura_bilgisi <> $2 AND karar_zamani < $1`, [sinir(120), IMHA_METNI])).rows) await ekle('TIC-10', 'Teklif', x.kimlik, `Teklif fatura bilgisi ${x.teklif_no}`);
  const n = Number((await db.query(`SELECT count(*) n FROM imha_kalemi WHERE liste_ref = $1`, [l])).rows[0].n);
  await kartAc(db, { tur: 'İmha Listesi', kategori: 'islem', baslik: `${yil} ${donem} · İmha Listesi`, ozet: `${n} kayıt süresi dolmuştur; listeyi incelemeniz rica olunur.`, sahipRol: await rolId(db, HUU), nesneTuru: 'İmha Listesi', nesneKimligi: l });
  return l;
}

/** YG-1233: imha kullanıcılar için erişilemez kılma ve kalıcı silmedir; mali kayıtlar kendi süresinde kalır. */
export async function kalemUygula(c: Db, k: { grup_kod: string; nesne_turu: string; nesne_kimligi: string }, depoKok?: string) {
  const belgeIptal = async (bag: string, id: string, tek = false) => {
    for (const e of await belgeleriImhaEt(c, tek, bag, id)) {
      await belgePaylasimlariniIptalEt(c, e.kimlik);
      // İçerik adresli depo: aynı dosyayı kullanan başka etkin belge yoksa fiziksel olarak silinir.
      for (const s of (await c.query(`SELECT depo_anahtari FROM belge_surum WHERE belge_ref = $1`, [e.kimlik])).rows) if (depoKok && !(await c.query(`SELECT 1 FROM belge_surum u JOIN belge b ON b.kimlik = u.belge_ref WHERE u.depo_anahtari = $1 AND b.imha_zamani IS NULL LIMIT 1`, [s.depo_anahtari])).rowCount) rmSync(join(depoKok, s.depo_anahtari), { force: true });
    }
  };
  const id = k.nesne_kimligi;
  if (k.nesne_turu === 'Dosya') {
    await dosyaTarafiGuncelle(c, { dosya_ref: id }, { kisi_adi_soyadi: IMHA_METNI, telefon: null, eposta: null, kurulus_unvani: null, gorevi: null });
    await dosyaTaraflariniImhaEt(c, id, IMHA_METNI);
    await belgeIptal('Dosya', id);
    await (await import('./yapay_zeka.js')).dosyaOnerileriniImhaEt(c, id, IMHA_METNI); // YG-1226
    for (const s of await (await import('./ses_kaydi.js')).sesKayitlariniImhaEt(c, id, IMHA_METNI)) await belgeIptal('', s, true); // YG-1511
    await (await import('./gelen_ileti.js')).dosyaIletileriniImhaEt(c, id, IMHA_METNI); // YG-566
    await (await import('./gelen_eposta.js')).dosyaEpostalariniImhaEt(c, id, IMHA_METNI); // YG-568
    await dosyaAlanYaz(c, id, { imha_zamani: SIMDI });
  } else if (k.nesne_turu === 'Kuruluş' && k.grup_kod === 'ILS-5') {
    await kurulusGuncelle(c, { kimlik: id }, { kurumsal_eposta: null, kurumsal_telefon: null });
    await belgeIptal('Kuruluş', id);
  } else if (k.nesne_turu === 'Kuruluş') {
    await kurulusGuncelle(c, { kimlik: id }, { ticari_unvan: IMHA_METNI, vergi_no: null, kurumsal_eposta: null, kurumsal_telefon: null, il: null, ilce: null, imha_zamani: SIMDI });
  } else if (k.nesne_turu === 'Kullanıcı') {
    await hesapImhaEt(c, id, IMHA_METNI);
  } else if (k.nesne_turu === 'Belge') {
    await belgeIptal('Belge', id, true);
  } else if (k.nesne_turu === 'Personel') {
    await personelKartiKayitGuncelle(c, { kullanici_ref: esit(id) }, { brut_aylik_tl: null });
  } else if (k.nesne_turu === 'Rıza') {
    await acikRizaKayitGuncelle(c, { kimlik: esit(id) }, { amac: null, kanal: null, gonderim_engeli: true, imha_zamani: SIMDI });
  } else if (k.nesne_turu === 'Olay') {
    await olayKaydiKayitGuncelle(c, { kimlik: esit(id) }, { ozet: IMHA_METNI });
  } else if (k.nesne_turu === 'Fatura') {
    await musteriFaturasiKayitGuncelle(c, { kimlik: esit(id) }, { aciklama: IMHA_METNI });
  } else if (k.nesne_turu === 'Teklif') {
    await fiyatTeklifiKayitGuncelle(c, { kimlik: esit(id) }, { fatura_bilgisi: IMHA_METNI });
  } else if (k.nesne_turu === 'Destek Talebi') { // DNT-22: bu dört türün imhası uygulanmıyordu (kayıt "İmha Edildi" görünüp veri kalıyordu)
    for (const e of await (await import('./destek.js')).destekTalebiniImhaEt(c, id, IMHA_METNI)) await belgeIptal('', e, true);
  } else if (k.nesne_turu === 'Toplantı') {
    await (await import('./toplanti.js')).toplantiyiImhaEt(c, id, IMHA_METNI);
  } else if (k.nesne_turu === 'Erişim İncelemesi') {
    await (await import('./erisim_inceleme.js')).erisimIncelemesiniImhaEt(c, id);
  } else if (k.nesne_turu === 'Nöbet Çizelgesi') {
    await (await import('./acil.js')).nobetCizelgesiniImhaEt(c, id);
  } else if (k.nesne_turu === 'Veri İhlali') {
    await c.query(`UPDATE veri_ihlali SET ozet = $2, etkilenen_sistem_alici = NULL, olasi_sonuclar = NULL, sinirlama_tedbirleri = NULL, kok_neden_faaliyet = NULL, durum = 'İmha' WHERE kimlik = $1::uuid`, [id, IMHA_METNI]);
  }
}

/** YG-1232: geri yüklenen eski veri sessizce aktif kullanıma dönmez; imha kayıtları yeniden uygulanır. */
export async function imhaYenidenUygula(db: Pool): Promise<number> {
  let n = 0;
  for (const k of (await db.query(`SELECT i.grup_kod, i.nesne_turu, i.nesne_kimligi FROM imha_kalemi i WHERE i.durum = 'İmha Edildi' AND ((i.nesne_turu = 'Dosya' AND EXISTS (SELECT 1 FROM dosya d WHERE d.kimlik::text = i.nesne_kimligi AND d.imha_zamani IS NULL)) OR (i.nesne_turu = 'Kullanıcı' AND EXISTS (SELECT 1 FROM kullanici_hesabi h WHERE h.kimlik = i.nesne_kimligi AND h.imha_zamani IS NULL)))`)).rows) { await kalemUygula(db, k); n++; }
  return n;
}

/** YG-1202: Kurul süresi yaklaşınca ve aşılınca uyarı; YG-1219: başvuru yanıt süresi; ERS-2 bildirim kayıtları 2 yıl sonra silinir; Ocak ve Temmuz imha listesi. */
export async function kvkkIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const v of (await db.query(`SELECT kimlik, olay_no, ogrenme_zamani FROM veri_ihlali WHERE durum = 'Açık' AND kurul_bildirim_zamani IS NULL AND bildirim_karari IS DISTINCT FROM 'Bildirim Gerekmez'`)).rows) {
    const kalan = (new Date(v.ogrenme_zamani).getTime() + KURUL_SAAT * SAAT - simdi.getTime()) / SAAT;
    const esik = kalan < 0 ? 'asildi' : kalan <= 24 ? '24' : null;
    if (esik && await birKez(db, 'ihlal_kurul', `${v.kimlik}:${esik}`)) { await bildir(db, { olay: `ihlal-kurul:${v.kimlik}:${esik}`, kullanicilar: await rolKisileri(db, HUD), baslik: esik === 'asildi' ? `⚠ ${v.olay_no} · 72 Saat Aşıldı` : `⚠ ${v.olay_no} · Kurul Bildirimine 24 Saatten Az Kaldı`, ozet: esik === 'asildi' ? 'Gecikme gerekçesi zorunludur.' : 'Bildirim kararı bekleniyor.', oncelik: 'Kritik', sms: true, acil: true }); n++; }
  }
  for (const k of (await db.query(`SELECT kimlik, basvuru_no, son_yanit_tarihi, hazirlayan_ref FROM ilgili_kisi_basvurusu WHERE durum <> 'Yanıtlandı' AND son_yanit_tarihi <= ($1::date + 7)`, [istanbulBugun(simdi)])).rows) if (await birKez(db, 'basvuru_son', k.kimlik)) { await bildir(db, { olay: `basvuru-son:${k.kimlik}`, kullanicilar: [k.hazirlayan_ref, ...await rolKisileri(db, HUD)], baslik: `⚠ ${k.basvuru_no} · Yanıt Süresi Yaklaşıyor`, ozet: `Son yanıt: ${new Date(k.son_yanit_tarihi).toLocaleDateString('tr-TR')}`, oncelik: 'Yüksek' }); n++; }
  await eskiBildirimSil(db, ayEkle(simdi, -24));
  { // YG-1225: işlem güvenliği logları LOG-2 süresi (en az 24 ay) dolunca silinir; iş kaydı izi kalır.
    const ay = Math.max(24, Number((await db.query(`SELECT sure_ay FROM saklama_plani WHERE kod = 'LOG-2'`)).rows[0]?.sure_ay ?? 24));
    n += Number((await db.query(`SELECT guvenlik_izi_ayikla($1) n`, [ayEkle(simdi, -ay)])).rows[0].n);
    n += (await goruntulemeIziSilZaman(db, [ayEkle(simdi, -ay)])).rowCount ?? 0; } // YG-1109
  n += (await konumKaydiSilZaman(db, [ayEkle(simdi, -12)])).rowCount ?? 0; // YG-1658, YG-500: acil konum 1 yıl saklanır
  // YG-608, YG-1222: belge türüne göre grup; birden çok gruba giriyorsa en uzun süre. Mali kayıt takvim yılı sonundan başlar.
  // YG-608: dosya dışı kayda bağlı belge de hesaplanır. İş emri ve talep belgesi bağlı dosyanın kapanışından; kuruluş belgesi ilişkinin bitişinden (ILS-5);
  // personel ve izin belgesi iş ilişkisinin bitişinden (OZL-10) başlar. Sözleşme, mali ve ticari türler kendi grubunu korur.
  // DNT-95: başlangıç İstanbul takvim günüdür; yılbaşı gecesi kapanan dosyanın mali belgesi önceki yıla sayılmaz.
  const BAS = `SELECT b.kimlik, b.belge_turu, b.saklama_grubu, x.bas, x.varsayilan FROM belge b JOIN LATERAL (
      SELECT (d.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date AS bas, NULL::text AS varsayilan FROM dosya d WHERE b.bag_turu = 'Dosya' AND d.kimlik::text = b.bag_kimligi
      UNION ALL SELECT (d.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date, NULL FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE b.bag_turu = 'İş Emri' AND e.kimlik::text = b.bag_kimligi
      UNION ALL SELECT (d.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date, NULL FROM talep q JOIN dosya d ON d.kimlik = q.dosya_ref WHERE b.bag_turu = 'Talep' AND q.kimlik::text = b.bag_kimligi
      UNION ALL SELECT u.iliski_bitis, 'ILS-5' FROM kurulus u WHERE b.bag_turu = 'Kuruluş' AND u.kimlik::text = b.bag_kimligi
      UNION ALL SELECT p.ayrilis_tarihi, 'OZL-10' FROM personel_karti p WHERE b.bag_turu = 'Personel' AND p.kullanici_ref = b.bag_kimligi
      UNION ALL SELECT p.ayrilis_tarihi, 'OZL-10' FROM izin_talebi z JOIN personel_karti p ON p.kullanici_ref = z.personel_ref WHERE b.bag_turu = 'İzin' AND z.kimlik::text = b.bag_kimligi
    ) x ON x.bas IS NOT NULL WHERE b.saklama_bitis IS NULL AND b.imha_zamani IS NULL LIMIT 500`;
  for (const g of (await db.query(BAS)).rows) {
    const tur = saklamaGrubu(g.belge_turu);
    const grup = (g.saklama_grubu as string | null) ?? (g.varsayilan && tur === 'OPS-5' ? g.varsayilan : tur); const k = new Date(g.bas);
    const ay = grup === 'OPS-5' || grup === 'ILS-5' ? 60 : 120;
    await belgeGuncelle(db, { kimlik: g.kimlik }, { saklama_grubu: grup, saklama_bitis: ayEkle(grup === 'MAL-10' ? new Date(Date.UTC(k.getUTCFullYear(), 11, 31)) : k, ay) });
  }
  if (await imhaListesiUret(db, simdi)) n++;
  if (await imhaHazirlikGorevi(db, simdi)) n++;
  n += await imhaYenidenUygula(db);
  return n;
}

kapanisKaydet('KVKK Başvuru Kararı', async (c, k, karar, yapan) => {
  if (karar === 'Onayla') await c.query(`UPDATE ilgili_kisi_basvurusu SET durum = 'Onaylandı', onaylayan_ref = $2 WHERE kimlik = $1::uuid`, [k.nesne_kimligi, yapan]);
  else if (karar === 'Reddet') await c.query(`UPDATE ilgili_kisi_basvurusu SET durum = 'İncelemede', karar = NULL WHERE kimlik = $1::uuid`, [k.nesne_kimligi]);
});

export function kvkkYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  // YG-1224: saklama planı; veri grubu, iş amacı, bilgi sınıfı, süre, başlangıç olayı, sorumlu ve imha yöntemi (LGM personeline açık).
  s.get('/kvkk/saklama-plani', oturumlu, async (i, y) => (i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : (await b.db.query(`SELECT kod, grup, is_amaci, bilgi_sinifi, sure_ay, baslangic_olayi, sorumlu_unvan, imha_yontemi, dayanak, otomatik FROM saklama_plani ORDER BY kod`)).rows));

  s.get('/kvkk/yetki', oturumlu, async (i) => ({ ihlal: await rolVar(i.oturum!.kullanici, IHLAL_ROL), hud: await rolVar(i.oturum!.kullanici, [HUD]), uzman: await rolVar(i.oturum!.kullanici, [HUU]) }));

  // YG-1201: her kullanıcı bildirebilir.
  s.post('/veri-ihlali', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ozet?: string; olayTuru?: string; olayTuruDiger?: string; ogrenme?: string; veriIsleyen?: boolean; ozelNitelikli?: boolean; karsiTaraf?: string };
    if (!g.ozet?.trim() || !OLAY.includes(g.olayTuru ?? '')) return y.code(400).send({ hata: 'Olay türünü ve kısa açıklamayı girmenizi rica ederiz.' });
    const dg = digerDenetle(g.olayTuru, g.olayTuruDiger, 'Olay türü'); if (dg.hata) return y.code(400).send({ hata: dg.hata }); // DGR-1
    const r = await ihlalAc(b.db, { ozet: g.ozet.trim(), olayTuru: g.olayTuru!, olayTuruDiger: dg.deger, ogrenme: g.ogrenme ? new Date(g.ogrenme) : undefined, farkEden: o.kullanici, veriIsleyen: g.veriIsleyen, ozelNitelikli: g.ozelNitelikli, karsiTaraf: g.karsiTaraf });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Veri İhlali Bildirimi', nesneTuru: 'Veri İhlali', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return r;
  });
  s.get('/veri-ihlali', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, IHLAL_ROL))) return y.code(403).send({ hata: 'Bu kayıtlara yalnız yetkili roller erişir.' });
    return (await b.db.query(`SELECT kimlik, olay_no, ozet, olay_turu, olay_turu_diger, ogrenme_zamani, ust_yonetim_bilgi_zamani, bulgu_surumu, bildirim_karari, kurul_bildirim_zamani, ilgili_kisi_bildirim_zamani, durum, ozel_nitelikli_veri, etkilenen_kisi_sayisi FROM veri_ihlali WHERE durum <> 'İmha' ORDER BY ogrenme_zamani DESC LIMIT 100`)).rows;
  });
  const ihlal = async (id: string) => UUID.test(id) ? (await b.db.query(`SELECT * FROM veri_ihlali WHERE kimlik = $1`, [id])).rows[0] : undefined;
  const hudMu = (k: string) => rolVar(k, [HUD]);

  s.post('/veri-ihlali/:id/degerlendir', oturumlu, async (i, y) => { // YG-1201: HUD üst yönetimi bilgilendirir.
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id);
    if (!v) return yok(y);
    if (!(await hudMu(o.kullanici))) return y.code(403).send({ hata: 'Değerlendirmeyi Hukuk, Risk ve Uyum Direktörü başlatır.' });
    if (v.ust_yonetim_bilgi_zamani) return y.code(409).send({ hata: 'Üst yönetim bilgilendirilmiştir.' });
    await b.db.query(`UPDATE veri_ihlali SET ust_yonetim_bilgi_zamani = now() WHERE kimlik = $1`, [v.kimlik]);
    await bildir(b.db, { olay: `veri-ihlali-ust:${v.kimlik}`, kullanicilar: [...await rolKisileri(b.db, GMY), ...await rolKisileri(b.db, 'CEO')], baslik: `⚠ Veri İhlali Şüphesi · ${v.olay_no}`, ozet: 'Hukuk, Risk ve Uyum Direktörü değerlendirmeyi başlattı.', oncelik: 'Kritik', sms: true, acil: true });
    return { tamam: true };
  });
  s.post('/veri-ihlali/:id/bulgu', oturumlu, async (i, y) => { // YG-1204: sürümlü bulgu.
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id); const g = (i.body ?? {}) as { veriKategorileri?: string[]; kisiGruplari?: string[]; kisiSayisi?: number; kayitSayisi?: number; baslangic?: string; bitis?: string; sistemAlici?: string; sonuclar?: string; tedbirler?: string; ozelNitelikli?: boolean };
    if (!v) return yok(y);
    if (!(await rolVar(o.kullanici, [HUD, HUU, BIM]))) return y.code(403).send({ hata: 'Bulguyu Hukuk ve Uyum veya Bilgi İşlem Uzmanı girer.' });
    if (v.durum !== 'Açık') return y.code(409).send({ hata: 'Olay kapanmıştır; yeni bilgi için yeni kayıt açmanızı rica ederiz.' });
    const n = v.bulgu_surumu + 1;
    await b.db.query(`UPDATE veri_ihlali SET veri_kategorileri = coalesce($2, veri_kategorileri), kisi_gruplari = coalesce($3, kisi_gruplari), etkilenen_kisi_sayisi = coalesce($4, etkilenen_kisi_sayisi), etkilenen_kayit_sayisi = coalesce($5, etkilenen_kayit_sayisi), ihlal_baslangic = coalesce($6, ihlal_baslangic), ihlal_bitis = coalesce($7, ihlal_bitis), etkilenen_sistem_alici = coalesce($8, etkilenen_sistem_alici), olasi_sonuclar = coalesce($9, olasi_sonuclar), sinirlama_tedbirleri = coalesce($10, sinirlama_tedbirleri), ozel_nitelikli_veri = coalesce($11, ozel_nitelikli_veri), bulgu_surumu = $12 WHERE kimlik = $1`, [v.kimlik, g.veriKategorileri ?? null, g.kisiGruplari ?? null, g.kisiSayisi ?? null, g.kayitSayisi ?? null, g.baslangic ?? null, g.bitis ?? null, g.sistemAlici ?? null, g.sonuclar ?? null, g.tedbirler ?? null, g.ozelNitelikli ?? null, n]);
    await b.db.query(`INSERT INTO veri_ihlali_surumu (ihlal_ref, surum, veri, guncelleyen_ref) VALUES ($1,$2,$3,$4)`, [v.kimlik, n, JSON.stringify(g), o.kullanici]);
    return { surum: n };
  });
  s.post('/veri-ihlali/:id/bildirim-karari', oturumlu, async (i, y) => {
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id); const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!v) return yok(y);
    if (!(await hudMu(o.kullanici))) return y.code(403).send({ hata: 'Kararı Hukuk, Risk ve Uyum Direktörü kaydeder.' });
    if (!['Bildirilecek', 'Bildirim Gerekmez'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    if (g.karar === 'Bildirim Gerekmez' && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    await b.db.query(`UPDATE veri_ihlali SET bildirim_karari = $2, bildirim_karari_gerekcesi = $3, bildirim_karari_veren_ref = $4 WHERE kimlik = $1`, [v.kimlik, g.karar, g.gerekce?.trim() || null, o.kullanici]);
    return { tamam: true };
  });
  s.post('/veri-ihlali/:id/kurul-bildirimi', oturumlu, async (i, y) => { // YG-1202, YG-1203
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id); const g = (i.body ?? {}) as { zaman?: string; gecikme?: string };
    if (!v) return yok(y);
    if (!(await hudMu(o.kullanici))) return y.code(403).send({ hata: 'Kurul bildirimini Hukuk, Risk ve Uyum Direktörü kaydeder.' });
    if (!g.zaman) return y.code(400).send({ hata: 'Bildirim zamanını girmenizi rica ederiz.' });
    if (new Date(g.zaman).getTime() > new Date(v.ogrenme_zamani).getTime() + KURUL_SAAT * SAAT && !g.gecikme?.trim()) return y.code(409).send({ hata: '72 saat aşıldı; gecikme gerekçesi zorunludur.' });
    await b.db.query(`UPDATE veri_ihlali SET kurul_bildirim_zamani = $2, gecikme_gerekcesi = $3, bildirim_karari = 'Bildirilecek', bildirim_karari_veren_ref = $4 WHERE kimlik = $1`, [v.kimlik, g.zaman, g.gecikme?.trim() || null, o.kullanici]);
    await kartKapat(b.db, 'Veri İhlali Şüphesi', v.kimlik);
    return { tamam: true };
  });
  s.post('/veri-ihlali/:id/ilgili-kisi-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id); const z = ((i.body ?? {}) as { zaman?: string }).zaman;
    if (!v) return yok(y);
    if (!(await hudMu(o.kullanici))) return y.code(403).send({ hata: 'Kaydı Hukuk, Risk ve Uyum Direktörü girer.' });
    if (!z) return y.code(400).send({ hata: 'Bildirim zamanını girmenizi rica ederiz.' });
    await b.db.query(`UPDATE veri_ihlali SET ilgili_kisi_bildirim_zamani = $2 WHERE kimlik = $1`, [v.kimlik, z]);
    return { tamam: true };
  });
  s.post('/veri-ihlali/:id/kapat', oturumlu, async (i, y) => { // YG-1203: kanıtlı düzeltme olmadan kapanmaz.
    const o = i.oturum!; const v = await ihlal((i.params as { id: string }).id); const g = (i.body ?? {}) as { kokNeden?: string; kanit?: string };
    if (!v) return yok(y);
    if (!(await hudMu(o.kullanici))) return y.code(403).send({ hata: 'Kapanışı Hukuk, Risk ve Uyum Direktörü yapar.' });
    if (!g.kokNeden?.trim() || !g.kanit || !UUID.test(g.kanit) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1`, [g.kanit])).rowCount) return y.code(400).send({ hata: 'Kök neden ve düzeltme kanıtını ekledikten sonra kapatabilirsiniz.' });
    if (!v.bildirim_karari) return y.code(409).send({ hata: 'Bildirim kararı bekleniyor.' });
    if (v.bildirim_karari === 'Bildirilecek' && !v.kurul_bildirim_zamani) return y.code(409).send({ hata: 'Kurul bildirimi bekleniyor.' });
    await b.db.query(`UPDATE veri_ihlali SET kok_neden_faaliyet = $2, kapanis_kaniti_ref = $3, kapanis_zamani = now(), durum = 'Kapalı' WHERE kimlik = $1`, [v.kimlik, g.kokNeden.trim(), g.kanit]);
    await kartKapat(b.db, 'Veri İhlali Şüphesi', v.kimlik);
    return { tamam: true };
  });

  // YG-1218–1220: ilgili kişi başvurusu; otomatik kabul veya ret yok.
  const basvuru = async (id: string) => UUID.test(id) ? (await b.db.query(`SELECT * FROM ilgili_kisi_basvurusu WHERE kimlik = $1`, [id])).rows[0] : undefined;
  s.post('/kvkk-basvuru', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ad?: string; iletisim?: string; kanal?: string; yanitKanali?: string; talepler?: string[]; kapsam?: string; alinma?: string };
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Başvuruyu Hukuk ve Uyum Uzmanı kaydeder.' });
    if (!g.ad?.trim() || !g.iletisim?.trim() || !g.yanitKanali?.trim() || !g.talepler?.length || !g.alinma || !['Yazılı başvuru (adres)', 'KEP', 'Sistemde kayıtlı e-posta'].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Başvuran, iletişim, kanal, yanıt kanalı, talep türü ve alınma tarihi zorunludur.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.alinma) || Number.isNaN(new Date(g.alinma).getTime())) return y.code(400).send({ hata: 'Başvurunun alınma tarihini kontrol etmenizi rica ederiz.' }); // DNT-90: numara harcanmadan
    const yil = g.alinma.slice(0, 4); const no = `KVB-${yil}-${String(await sayac(b.db, `kvkk_basvuru:${yil}`)).padStart(4, '0')}`;
    const son = new Date(new Date(g.alinma).getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
    const r = await b.db.query(`INSERT INTO ilgili_kisi_basvurusu (basvuru_no, basvuran_ad_soyad, iletisim, basvuru_kanali, yanit_kanali, talep_turleri, kapsam, alinma_tarihi, son_yanit_tarihi, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [no, g.ad.trim(), g.iletisim.trim(), g.kanal, g.yanitKanali.trim(), g.talepler, g.kapsam?.trim() || null, g.alinma, son, o.kullanici]);
    // YG-1695: karar taslağı alınmadan itibaren 20 gün içinde hazırlanır (yasal 30 günlük yanıt süresinin içinde); süreli görev kaydı hazırlayana açılır.
    await kartAc(b.db, { tur: 'KVKK Karar Taslağı', kategori: 'gorev', baslik: `${no} · KVKK Başvurusu Karar Taslağı`, ozet: `Yasal son yanıt: ${son.split('-').reverse().join('.')}`, oncelik: 'Yüksek', sahipKullanici: o.kullanici, sonZaman: new Date(new Date(`${g.alinma}T12:00:00+03:00`).getTime() + 20 * 86_400_000), nesneTuru: 'KVKK Başvurusu', nesneKimligi: r.rows[0].kimlik });
    return { kimlik: r.rows[0].kimlik, basvuruNo: no, sonYanit: son };
  });
  s.get('/kvkk-basvuru', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, KVKK_ROL))) return y.code(403).send({ hata: 'Başvurulara Hukuk ve Uyum erişir.' });
    return (await b.db.query(`SELECT kimlik, basvuru_no, basvuran_ad_soyad, talep_turleri, alinma_tarihi::text, son_yanit_tarihi::text, kimlik_dogrulandi, karar, durum, arama_sonucu FROM ilgili_kisi_basvurusu ORDER BY son_yanit_tarihi LIMIT 200`)).rows;
  });
  s.post('/kvkk-basvuru/:id/dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const a = await basvuru((i.params as { id: string }).id); const t = ((i.body ?? {}) as { temsilBelgesi?: string }).temsilBelgesi;
    if (!a) return yok(y);
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Doğrulamayı Hukuk ve Uyum Uzmanı yapar.' });
    await b.db.query(`UPDATE ilgili_kisi_basvurusu SET kimlik_dogrulandi = true, temsil_belgesi_ref = $2 WHERE kimlik = $1`, [a.kimlik, t && UUID.test(t) ? t : null]);
    return { tamam: true };
  });
  /** YG-1220: arşiv ve yedek ile sağlayıcı matrisindeki her dış hizmet elle kontrol edilmeden karar hazırlanmaz. */
  const elleGerekli = async () => ['Yedek ve Arşiv', ...(await b.db.query(`SELECT DISTINCT saglayici FROM saglayici_matrisi ORDER BY saglayici`)).rows.map((r) => r.saglayici as string)];
  s.post('/kvkk-basvuru/:id/arama', oturumlu, async (i, y) => { // YG-1220
    const o = i.oturum!; const a = await basvuru((i.params as { id: string }).id); const g = (i.body ?? {}) as { terim?: string; elleKontrol?: string[] };
    if (!a) return yok(y);
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Aramayı Hukuk ve Uyum Uzmanı yapar.' });
    const t = g.terim?.trim(); if (!t || t.length < 3) return y.code(400).send({ hata: 'En az 3 karakterlik arama terimi girmenizi rica ederiz.' });
    if (!a.kimlik_dogrulandi) return y.code(409).send({ hata: 'Önce başvuranın kimliği doğrulanmalıdır.' });
    const m = `%${t}%`;
    const Q: [string, string][] = [['Kullanıcı Hesabı', `SELECT count(*) n FROM kullanici_hesabi WHERE ad_soyad ILIKE $1 OR e_posta ILIKE $1 OR cep_telefonu ILIKE $1`], ['Taraf', `SELECT count(*) n FROM taraf WHERE unvan_ad_soyad ILIKE $1 OR telefon ILIKE $1 OR eposta ILIKE $1 OR tckn = $2`], ['Dosya Tarafı', `SELECT count(*) n FROM dosya_tarafi WHERE kisi_adi_soyadi ILIKE $1 OR telefon ILIKE $1 OR eposta ILIKE $1`], ['İş Emri', `SELECT count(*) n FROM is_emri WHERE kapsam ILIKE $1`], ['Belge', `SELECT count(*) n FROM belge WHERE ad ILIKE $1`], ['Mesaj Geçmişi', `SELECT count(*) n FROM ic_mesaj WHERE metin ILIKE $1`], ['Bildirim', `SELECT count(*) n FROM bildirim WHERE ozet ILIKE $1 OR baslik ILIKE $1`], ['Onay Talebi', `SELECT count(*) n FROM onay_talebi WHERE metin ILIKE $1 OR telefon ILIKE $1 OR eposta ILIKE $1`], ['Gönderim Kaydı', `SELECT count(*) n FROM gonderim WHERE hedef ILIKE $1 OR metin ILIKE $1`], ['Paylaşım Bağlantısı', `SELECT count(*) n FROM paylasim_baglantisi WHERE alici_eposta ILIKE $1`], ['Hasar Paylaşım Talebi', `SELECT count(*) n FROM hasar_paylasim_talebi WHERE alici ILIKE $1`], ['Veri İhlali', `SELECT count(*) n FROM veri_ihlali WHERE ozet ILIKE $1`], ['Rıza', `SELECT count(*) n FROM acik_riza r JOIN kullanici_hesabi h ON h.kimlik = r.ilgili_kisi_ref WHERE h.ad_soyad ILIKE $1 OR h.e_posta ILIKE $1`]];
    const sonuc: Record<string, number> = {};
    for (const [ad, q] of Q) sonuc[ad] = Number((await b.db.query(q, q.includes('$2') ? [m, t] : [m])).rows[0].n);
    const kapsam = [...Object.keys(sonuc), ...(g.elleKontrol ?? []).map((x) => `${x} (elle)`)];
    await b.db.query(`UPDATE ilgili_kisi_basvurusu SET arama_kapsami = $2, arama_sonucu = $3 WHERE kimlik = $1`, [a.kimlik, kapsam, JSON.stringify(sonuc)]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'KVKK Veri Araması', nesneTuru: 'KVKK Başvurusu', nesneKimligi: a.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sonuc, elleGerekli: await elleGerekli() };
  });
  s.post('/kvkk-basvuru/:id/karar', oturumlu, async (i, y) => { // YG-1218: hazırlayan ile onaylayan farklı.
    const o = i.oturum!; const a = await basvuru((i.params as { id: string }).id); const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!a) return yok(y);
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Kararı Hukuk ve Uyum Uzmanı hazırlar.' });
    if (!a.kimlik_dogrulandi) return y.code(409).send({ hata: 'Kimlik doğrulaması tamamlandıktan sonra karar hazırlanabilir.' });
    if (!a.arama_sonucu) return y.code(409).send({ hata: 'Veri araması bekleniyor.' });
    const eksik = (await elleGerekli()).filter((x) => !((a.arama_kapsami ?? []) as string[]).includes(`${x} (elle)`));
    if (eksik.length) return y.code(409).send({ hata: `Elle kontrolü kaydedilmemiş kaynak var: ${eksik.join(', ')}.`, eksik });
    if (!['Kabul', 'Kısmi Kabul', 'Ret'].includes(g.karar ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Karar ve gerekçe zorunludur.' });
    if (a.durum !== 'İncelemede') return y.code(409).send({ hata: 'Karar onaya gönderilmiştir.' });
    if (!((await b.db.query(`UPDATE ilgili_kisi_basvurusu SET karar = $2, karar_gerekcesi = $3, durum = 'Onayda' WHERE kimlik = $1 AND durum = 'İncelemede'`, [a.kimlik, g.karar, g.gerekce.trim()]))).rowCount) return y.code(409).send({ hata: 'Karar onaya gönderilmiştir.' }); /* DNT-30 */
    await kartKapat(b.db, 'KVKK Karar Taslağı', String(a.kimlik)); // YG-1695
    await kartAc(b.db, { tur: 'KVKK Başvuru Kararı', baslik: `${a.basvuru_no} · ${g.karar}`, ozet: `Son yanıt: ${a.son_yanit_tarihi.toISOString?.().slice(0, 10) ?? a.son_yanit_tarihi}`, oncelik: 'Yüksek', hazirlayan: o.kullanici, zincir: [await rolId(b.db, HUD)], nesneTuru: 'KVKK Başvurusu', nesneKimligi: a.kimlik });
    return { durum: 'Onayda' };
  });
  s.post('/kvkk-basvuru/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const a = await basvuru((i.params as { id: string }).id); const g = (i.body ?? {}) as { tarih?: string; kanit?: string };
    if (!a) return yok(y);
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Yanıt kaydını Hukuk ve Uyum Uzmanı girer.' });
    if (a.durum !== 'Onaylandı') return y.code(409).send({ hata: 'Yanıt için onaylı karar bekleniyor.' });
    if (!g.tarih || !g.kanit || !UUID.test(g.kanit)) return y.code(400).send({ hata: 'Yanıt tarihi ve teslim kanıtı zorunludur.' });
    if (!((await b.db.query(`UPDATE ilgili_kisi_basvurusu SET yanit_tarihi = $2, teslim_kaniti_ref = $3, durum = 'Yanıtlandı' WHERE kimlik = $1 AND durum = 'Onaylandı'`, [a.kimlik, g.tarih, g.kanit]))).rowCount) return y.code(409).send({ hata: 'Başvuru yanıtlanmıştır.' }); /* DNT-30 */
    return { tamam: true };
  });

  // YG-1231: hukuki koruma.
  s.post('/hukuki-koruma', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { gerekce?: string; konu?: string; kisiler?: string; dosya?: string; kurulus?: string; kullanici?: string; gruplar?: string[]; gozden?: string; kosul?: string };
    if (!(await rolVar(o.kullanici, [HUD]))) return y.code(403).send({ hata: 'Hukuki korumayı Hukuk, Risk ve Uyum Direktörü başlatır.' });
    if (!['Uyuşmazlık', 'Denetim', 'Soruşturma', 'Resmî Talep', 'Garanti veya Yasal Ayıp'].includes(g.gerekce ?? '') || !g.konu?.trim() || !g.gozden) return y.code(400).send({ hata: 'Gerekçe, konu ve gözden geçirme tarihi zorunludur.' });
    if (!g.dosya && !g.kurulus && !g.kullanici) return y.code(400).send({ hata: 'Koruma kapsamındaki kaydı seçmenizi rica ederiz.' });
    const r = await b.db.query(`INSERT INTO hukuki_koruma (gerekce_turu, kapsam_konu, kapsam_kisiler, dosya_ref, kurulus_ref, kullanici_ref, kapsam_gruplari, karar_sahibi_ref, gozden_gecirme_tarihi, kaldirma_kosulu) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [g.gerekce, g.konu.trim(), g.kisiler?.trim() || null, g.dosya ?? null, g.kurulus ?? null, g.kullanici ?? null, g.gruplar ?? [], o.kullanici, g.gozden, g.kosul?.trim() || null]);
    await b.db.query(`UPDATE imha_kalemi k SET durum = 'Çıkarıldı', cikarma_gerekcesi = 'Hukuki koruma' FROM imha_listesi l WHERE l.kimlik = k.liste_ref AND l.durum <> 'Uygulandı' AND k.durum = 'Listede' AND k.nesne_kimligi IN ($1, $2, $3)`, [g.dosya ?? '', g.kurulus ?? '', g.kullanici ?? '']);
    return { kimlik: r.rows[0].kimlik };
  });
  s.get('/hukuki-koruma', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, KVKK_ROL))) return y.code(403).send({ hata: 'Bu kayda Hukuk ve Uyum erişir.' });
    return (await b.db.query(`SELECT kimlik, gerekce_turu, kapsam_konu, baslangic_tarihi::text, gozden_gecirme_tarihi::text, kaldirma_tarihi::text FROM hukuki_koruma ORDER BY baslangic_tarihi DESC LIMIT 100`)).rows;
  });
  s.post('/hukuki-koruma/:id/kaldir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await rolVar(o.kullanici, [HUD]))) return y.code(403).send({ hata: 'Korumayı Hukuk, Risk ve Uyum Direktörü kaldırır.' });
    const r = await b.db.query(`UPDATE hukuki_koruma SET kaldirma_tarihi = current_date WHERE kimlik = $1 AND kaldirma_tarihi IS NULL`, [id]);
    return r.rowCount ? { tamam: true } : yok(y);
  });

  // YG-1218, YG-1230, YG-1232: imha listesi; hazırlayan, birim kontrolü, onay ayrı.
  const liste = async (id: string) => UUID.test(id) ? (await b.db.query(`SELECT * FROM imha_listesi WHERE kimlik = $1`, [id])).rows[0] : undefined;
  s.get('/imha-listesi', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, KVKK_ROL))) return y.code(403).send({ hata: 'İmha listesine Hukuk ve Uyum erişir.' });
    const l = (await b.db.query(`SELECT kimlik, yil, imha_donemi, durum, imha_tarihi::text, yedek_dizin_kapsandi FROM imha_listesi ORDER BY liste_olusturma_zamani DESC LIMIT 20`)).rows;
    const k = l.length ? (await b.db.query(`SELECT k.kimlik, k.liste_ref, k.grup_kod, p.grup, p.sorumlu_unvan, k.nesne_turu, k.ozet, k.durum, k.cikarma_gerekcesi, k.birim_kontrol_eden_ref FROM imha_kalemi k JOIN saklama_plani p ON p.kod = k.grup_kod WHERE k.liste_ref = ANY($1::uuid[]) ORDER BY k.grup_kod`, [l.map((x) => x.kimlik)])).rows : [];
    return l.map((x) => ({ ...x, kalemler: k.filter((z) => z.liste_ref === x.kimlik) }));
  });
  s.post('/imha-kalemi/:id/cikar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!UUID.test(id)) return yok(y);
    if (!(await rolVar(o.kullanici, KVKK_ROL))) return y.code(403).send({ hata: 'Listeyi Hukuk ve Uyum düzenler.' });
    if (!g) return y.code(400).send({ hata: 'Listeden çıkarma gerekçesi zorunludur.' });
    const r = await b.db.query(`UPDATE imha_kalemi k SET durum = 'Çıkarıldı', cikarma_gerekcesi = $2 FROM imha_listesi l WHERE k.kimlik = $1 AND l.kimlik = k.liste_ref AND l.durum IN ('Hazırlanıyor', 'Birim Kontrolünde') AND k.durum = 'Listede'`, [id, g]);
    return r.rowCount ? { tamam: true } : y.code(409).send({ hata: 'Bu kalem çıkarılmaya uygun değildir; değişiklik gerekiyorsa revizyon talebi açmanızı rica ederiz.' });
  });
  s.post('/imha-listesi/:id/birime-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = await liste((i.params as { id: string }).id);
    if (!l) return yok(y);
    if (!(await rolVar(o.kullanici, [HUU]))) return y.code(403).send({ hata: 'Listeyi Hukuk ve Uyum Uzmanı hazırlar.' });
    if (l.durum !== 'Hazırlanıyor') return y.code(409).send({ hata: 'Liste gönderilmiştir.' });
    if (!(await b.db.query(`UPDATE imha_listesi SET durum = 'Birim Kontrolünde', hazirlayan_ref = $2 WHERE kimlik = $1 AND durum = 'Hazırlanıyor'`, [l.kimlik, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Liste gönderilmiştir.' }); // DNT-77
    for (const u of (await b.db.query(`SELECT DISTINCT p.sorumlu_unvan u FROM imha_kalemi k JOIN saklama_plani p ON p.kod = k.grup_kod WHERE k.liste_ref = $1 AND k.durum = 'Listede'`, [l.kimlik])).rows) await kartAc(b.db, { tur: 'İmha Birim Kontrolü', kategori: 'islem', baslik: `${l.yil} ${l.imha_donemi} · İmha Birim Kontrolü`, ozet: 'Biriminize ait kalemleri kontrol etmeniz rica olunur.', sahipRol: await rolId(b.db, u.u), nesneTuru: 'İmha Listesi', nesneKimligi: l.kimlik });
    return { durum: 'Birim Kontrolünde' };
  });
  s.post('/imha-listesi/:id/birim-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = await liste((i.params as { id: string }).id);
    if (!l) return yok(y);
    if (l.durum !== 'Birim Kontrolünde') return y.code(409).send({ hata: 'Liste birim kontrolünde değildir.' });
    const rl = (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rows.map((r) => r.rol_adi as string);
    const r = await b.db.query(`UPDATE imha_kalemi k SET birim_kontrol_eden_ref = $2 FROM saklama_plani p WHERE k.liste_ref = $1 AND p.kod = k.grup_kod AND k.durum = 'Listede' AND p.sorumlu_unvan = ANY($3::text[])`, [l.kimlik, o.kullanici, rl]);
    if (!r.rowCount) return y.code(403).send({ hata: 'Size ait kalem bulunmamaktadır.' });
    await kartlariKapat(b.db, { tur: 'İmha Birim Kontrolü', nesne: l.kimlik, durum: ['Bekliyor'], sahipRol: (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = ANY($1::text[])`, [rl])).rows.map((r) => r.kimlik as string) });
    // DNT-77: son birim kontrolleri eşzamanlı gelse de liste bir kez Onayda olur ve tek İmha Onayı kartı açılır.
    if (!(await b.db.query(`SELECT 1 FROM imha_kalemi WHERE liste_ref = $1 AND durum = 'Listede' AND birim_kontrol_eden_ref IS NULL LIMIT 1`, [l.kimlik])).rowCount
      && (await b.db.query(`UPDATE imha_listesi SET durum = 'Onayda' WHERE kimlik = $1 AND durum = 'Birim Kontrolünde'`, [l.kimlik])).rowCount) {
      await kartAc(b.db, { tur: 'İmha Onayı', baslik: `${l.yil} ${l.imha_donemi} · İmha Onayı`, ozet: 'Birim kontrolleri tamamlandı.', oncelik: 'Yüksek', hazirlayan: l.hazirlayan_ref, zincir: [await rolId(b.db, HUD)], nesneTuru: 'İmha Listesi', nesneKimligi: l.kimlik });
    }
    return { tamam: true };
  });
  kapanisKaydet('İmha Onayı', async (c, k, karar, yapan) => {
    if (karar === 'Reddet') { await c.query(`UPDATE imha_listesi SET durum = 'Reddedildi' WHERE kimlik = $1::uuid`, [k.nesne_kimligi]); return; }
    if (karar !== 'Onayla') return;
    const l = (await c.query(`SELECT hazirlayan_ref FROM imha_listesi WHERE kimlik = $1::uuid`, [k.nesne_kimligi])).rows[0];
    if (l?.hazirlayan_ref === yapan) throw new Error('Hazırlayan ile onaylayan farklı olmalıdır.');
    for (const i of (await c.query(`SELECT kimlik, grup_kod, nesne_turu, nesne_kimligi FROM imha_kalemi WHERE liste_ref = $1::uuid AND durum = 'Listede'`, [k.nesne_kimligi])).rows) {
      await kalemUygula(c, i, b.depo?.kok);
      await c.query(`UPDATE imha_kalemi SET durum = 'İmha Edildi', imha_zamani = now() WHERE kimlik = $1`, [i.kimlik]);
    }
    await c.query(`UPDATE imha_listesi SET durum = 'Uygulandı', onaylayan_ref = $2, islemi_yapan_ref = $2, imha_tarihi = current_date, ortam = '{YATONET 360 ve veritabanları}' WHERE kimlik = $1::uuid`, [k.nesne_kimligi, yapan]);
  });
  // YG-1232: tutanak; imha kayıtları 3 yıl saklanır.
  s.get('/imha-listesi/:id/tutanak', oturumlu, async (i, y) => {
    const l = await liste((i.params as { id: string }).id);
    if (!l) return yok(y);
    if (!(await rolVar(i.oturum!.kullanici, KVKK_ROL))) return y.code(403).send({ hata: 'Tutanağa Hukuk ve Uyum erişir.' });
    if (l.durum !== 'Uygulandı') return y.code(409).send({ hata: 'Liste henüz uygulanmamıştır.' });
    const r = (await b.db.query(`SELECT p.kod, p.grup, p.imha_yontemi, count(*)::int adet, h.ad_soyad AS yapan FROM imha_kalemi k JOIN saklama_plani p ON p.kod = k.grup_kod JOIN imha_listesi l ON l.kimlik = k.liste_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = l.islemi_yapan_ref WHERE k.liste_ref = $1 AND k.durum = 'İmha Edildi' GROUP BY p.kod, p.grup, p.imha_yontemi, h.ad_soyad`, [l.kimlik])).rows;
    return { yil: l.yil, donem: l.imha_donemi, imhaTarihi: l.imha_tarihi, ortam: l.ortam, gruplar: r };
  });
  s.get('/saklama-plani', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    return (await b.db.query(`SELECT kod, grup, sure_ay, baslangic_olayi, sorumlu_unvan, imha_yontemi, dayanak FROM saklama_plani ORDER BY kod`)).rows;
  });
}
