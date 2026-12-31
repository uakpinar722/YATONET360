import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { R2 } from './para.js';
import { altNumara } from './sure.js';
import { UUID } from './yat.js';

/**
 * F2b (CEO 26.12.2026): onarım iş emri onaylı tekliften dolu gelir. Dosya Uygulama aşamasına geçince (eksper veya sigorta onayı) program, keşif paketiyle gelen
 * onaylı tekliften onarım iş emrini hazırlar (F4: ve doğrudan tek onay kartına gönderir; engel varsa TASLAK kalır): firma keşif paketini gönderen firmadır; kalemler onaylanan kalemlerdir (miktar ve kabul ölçütüyle);
 * firma bedeli onaylanan kalemlerin firma birim fiyatı × miktar toplamıdır; beklenen teknik sonuç kabul ölçütlerinden yazılır. Operasyon Müdürüne Bugün'de
 * "Onarım İş Emrini Kontrol Et" görevi açılır; kontrol edip mevcut onay zincirine gönderir (POST /dosya/:id/is-emri, taslak alanıyla; bütün iş emri denetimleri
 * orada çalışır). Keşif paketi olmayan dosyada (yurt dışı, eski kayıt, keşif iş emri olmayan) taslak hazırlanmaz; iş emri eski akışla elle açılır.
 */
type Db = Pool | PoolClient;
export const ONARIM_KONTROL = 'Onarım İş Emrini Kontrol Et';
/** T3-125: onaylı teklif varken taslak hazırlanamazsa Teknik Müdüre nedenini yazan görev açılır (sessizce çıkılmaz). */
export const ONARIM_ELLE = 'Onarım İş Emrini Elle Aç';
const ONAYLI = ['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'];

/** Paketli dosyanın onaylı ana teklifi ve keşif paketi (yoksa null). */
async function paketliTeklif(db: Db, dosya: string) {
  // DMO-4 incelemesi: eski akış (paketsiz) onaylı teklifte taslak kendiliğinden hazırlanmaz; sigorta ödeme farkı kararı (YG-891) ve elle açılan iş emriyle
  // çakışır (çift onarım iş emri). Bu dosyalarda iş emri elle açılır; firma bedeli yine onaylı tekliften hesaplanır (firma.ts, tekliftenFirmaBedeli).
  return (await db.query(`SELECT f.kimlik, f.teklif_no, f.cetvel_ref, p.kurulus_ref, p.is_emri_ref kn FROM fiyat_teklifi f JOIN kesif_paketi p ON p.cetvel_ref = f.cetvel_ref AND p.durum = 'Onaylandı'
    WHERE f.dosya_ref = $1 AND f.statu = 'Karar' AND f.karar = ANY($2) AND f.ana_teklif_ref IS NULL AND f.teklif_turu = 'Fiyat Teklifi' ORDER BY f.karar_zamani DESC NULLS LAST LIMIT 1`, [dosya, ONAYLI])).rows[0] as { kimlik: string; teklif_no: string; cetvel_ref: string; kurulus_ref: string; kn: string } | undefined;
}

/**
 * DMO-4: onaylı tekliften firma bedeli: onaylanan, masraf dışı kalemlerin firma maliyeti (birim maliyet × miktar) toplamı; taslakKalemleri ile aynı kural.
 * MLZ-1 A (CEO 30.12.2026): malzemesini LGM tedarik ettiği (tedarikçi fiyatlı) kalem firma bedeline girmez; firma yalnız kendi işçiliğini ve kendi malzemesini alır.
 * Kalem iş emrinde kalır (firma uygular), bedeli LGM'nin tedarik siparişindedir.
 */
export const firmaBedeliKalemi = (k: { lgm_tedarik?: boolean }) => !k.lgm_tedarik;
const LGM_MALZEME = ' (malzemeyi LGM tedarik eder; firma bedeline dahil değildir)';
export async function tekliftenFirmaBedeli(db: Db, teklif: string, siralar: number[] | null = null): Promise<number> {
  const l = (await taslakKalemleri(db, teklif)).filter((k) => (!siralar || siralar.includes(k.sira_no)) && firmaBedeliKalemi(k));
  return R2(l.reduce((a, k) => a + R2(Number(k.birim_maliyet_eur ?? 0) * Number(k.miktar)), 0));
}

/** Taslağın kalemleri: onaylanan, masraf dışı teklif kalemleri; kabul ölçütü kapsam satırından, firma birim fiyatı teklif kaleminin maliyetinden (firma fiyatı). */
export async function taslakKalemleri(db: Db, teklif: string) {
  return (await db.query(`SELECT k.sira_no, k.aciklama, k.miktar, k.birim, k.birim_maliyet_eur, (k.tedarikci_kalem_ref IS NOT NULL) lgm_tedarik, s.satir_kodu, s.kabul_olcutu FROM fiyat_teklifi_kalemi k LEFT JOIN kapsam_satiri s ON s.kimlik = k.satir_ref
    WHERE k.teklif_ref = $1 AND k.onay_durumu = 'Onaylandı' AND k.bedel_turu <> 'Masraf' ORDER BY k.sira_no`, [teklif])).rows as { sira_no: number; aciklama: string; miktar: string; birim: string; birim_maliyet_eur: string | null; lgm_tedarik: boolean; satir_kodu: string | null; kabul_olcutu: string | null }[];
}

const sayiYaz = (x: number | string) => String(Number(x)).replace('.', ',');

/** Dosya Uygulama aşamasına geçince çağrılır (dosya.ts statuYaz). Hata aşama geçişini geri almaz; taslak hazırlanamazsa iş emri elle açılır. */
export async function onarimTaslagiHazirla(db: Db, dosya: string, yapan: string | null): Promise<string | null> {
  const havuz = !('release' in db); // işlem dışında (havuzla) çağrılırsa kendi işlemini açar
  const c = havuz ? await (db as Pool).connect() : db as PoolClient;
  try {
    await c.query(havuz ? 'BEGIN' : 'SAVEPOINT f2b_onarim_taslagi');
    const r = await taslakKur(c, dosya, yapan);
    await c.query(havuz ? 'COMMIT' : 'RELEASE SAVEPOINT f2b_onarim_taslagi');
    return r;
  } catch (x) {
    await c.query(havuz ? 'ROLLBACK' : 'ROLLBACK TO SAVEPOINT f2b_onarim_taslagi');
    await izYaz(c, { aktor: yapan, eylem: 'Onarım İş Emri Taslağı Hazırlanamadı', nesneTuru: 'Dosya', nesneKimligi: dosya, gerekce: (x as Error).message.slice(0, 300), sonuc: 'Başarısız' });
    return null;
  } finally { if (havuz) c.release(); }
}

async function elleAcGorevi(c: PoolClient, dosya: string, neden: string) {
  const d = (await c.query(`SELECT dosya_no, oncelik FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; if (!d) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Bekliyor', 'İade Edildi') LIMIT 1`, [ONARIM_ELLE, dosya])).rowCount) return; // tek görev
  const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0]?.kullanici_ref as string | undefined;
  await kartAc(c, { tur: ONARIM_ELLE, kategori: 'gorev', baslik: `${d.dosya_no} · Onarım İş Emrini Elle Aç`, ozet: `${neden} Onaylı kalemleri kontrol edip onarım iş emrini Dosya sayfasındaki İş Emirleri bölümünden elle açınız; iş emri açılınca bu görev kendiliğinden kapanır.`.slice(0, 1000), oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', ...(tm ? { sahipKullanici: tm } : { sahipRol: await rolId(c, 'Teknik Müdür') }), nesneTuru: 'Dosya', nesneKimligi: dosya });
}

async function taslakKur(c: PoolClient, dosya: string, yapan: string | null): Promise<string | null> {
  const t = await paketliTeklif(c, dosya);
  if (!t) { // paketsiz dosya: eski akış. T3-125: keşif paketi olup onaylı olmayan dosyada (ör. paket iade edilmişken gönderilen teklif) Teknik Müdüre görev açılır.
    const p = (await c.query(`SELECT f.teklif_no, p.durum FROM fiyat_teklifi f JOIN kesif_paketi p ON p.cetvel_ref = f.cetvel_ref WHERE f.dosya_ref = $1 AND f.statu = 'Karar' AND f.karar = ANY($2) AND f.ana_teklif_ref IS NULL AND f.teklif_turu = 'Fiyat Teklifi'
      AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = f.dosya_ref AND e.teklif_ref = f.kimlik AND e.is_emri_turu = 'ON' AND e.statu NOT IN ('İptal', 'Yerine Geçti')) ORDER BY f.karar_zamani DESC NULLS LAST, p.olusturma_zamani DESC LIMIT 1`, [dosya, ONAYLI])).rows[0];
    if (p) await elleAcGorevi(c, dosya, `${p.teklif_no} onaylandı, ancak keşif paketi onaylı değil (Durum: ${p.durum}); onarım iş emri kendiliğinden hazırlanmadı.`);
    return null;
  }
  if ((await c.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND teklif_ref = $2 AND is_emri_turu = 'ON' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [dosya, t.kimlik])).rowCount) return null;
  const kalemler = await taslakKalemleri(c, t.kimlik);
  if (!kalemler.length) { await elleAcGorevi(c, dosya, `${t.teklif_no} teklifinde onaylanan, firmaya verilecek kalem bulunamadı; onarım iş emri kendiliğinden hazırlanmadı.`); return null; }
  const d = (await c.query(`SELECT dosya_no, oncelik, konum FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  // İSE-1 (CEO 29.12.2026): onarım iş emrini dosyanın Teknik Müdürü hazırlar ve onaya gönderir (önceden Operasyon Müdürü).
  const om = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0]?.kullanici_ref as string | undefined;
  const hazirlayan = om ?? yapan; if (!hazirlayan) return null;
  const kn = (await c.query(`SELECT uygulama_yeri FROM is_emri WHERE kimlik = $1`, [t.kn])).rows[0];
  const bedel = R2(kalemler.filter(firmaBedeliKalemi).reduce((a, k) => a + R2(Number(k.birim_maliyet_eur ?? 0) * Number(k.miktar)), 0)); // MLZ-1 A
  const kapsam = `Onaylı fiyat teklifi ${t.teklif_no} kalemlerinin onarımı:\n${kalemler.map((k) => `${k.sira_no}. ${k.aciklama}: ${sayiYaz(k.miktar)} ${k.birim}${k.lgm_tedarik ? LGM_MALZEME : ''}`).join('\n')}`;
  const sonuc = `Kabul ölçütleri sağlanmış olacak:\n${kalemler.map((k) => `${k.sira_no}. ${k.aciklama}: ${k.kabul_olcutu?.trim() || 'Kabul ölçütü teklif kaleminde yazılı değil; Teknik Müdür yazar.'}`).join('\n')}`;
  const no = await altNumara(c, d.dosya_no, 'ON');
  const e = (await c.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, teklif_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, hazirlayan_ref, teknik_sonuc) VALUES ($1,'ON',$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kimlik`,
    [no, dosya, t.kimlik, t.kurulus_ref, kn?.uygulama_yeri ?? d.konum ?? 'Yatın bulunduğu yer', kapsam, bedel, hazirlayan, sonuc])).rows[0];
  await izYaz(c, { aktor: yapan, eylem: 'Onarım İş Emri Taslağı Hazırlandı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { no, teklif: t.teklif_no, kalem: kalemler.length, bedel }, sonuc: 'Başarılı' });
  // F4 (CEO 26.12.2026): Operasyon Müdürünün (İSE-1 sonrası Teknik Müdürün) ayrı "Onarım İş Emrini Kontrol Et" adımı kalkar; iş emri onaylı tekliften dolu olarak doğrudan tek onay kartına
  // (mevcut İş Emri onay kademesi) gider. Bütün iş emri denetimleri POST /dosya/:id/is-emri ile aynı işlevde çalışır; denetimlerden biri tutmazsa ya da dosyada
  // Teknik Müdür yoksa taslak kalır ve eski kontrol görevi engelle birlikte açılır (koşullu adım yalnız koşulda görünür).
  let engel = om ? null : 'Dosyaya Teknik Müdür atanmamış; Teknik Müdür Dosya Ekibi bölümünden atanınca bu görev ona geçer.'; // T3-134: atama yönlendirmesi
  const ic = (await import('./firma.js')).isEmriIcCagri;
  if (om && ic) {
    await c.query('SAVEPOINT f4_onarim_gonder');
    const r = await ic(c, om, dosya, { taslak: e.kimlik });
    if (r.kod === 200) {
      await c.query('RELEASE SAVEPOINT f4_onarim_gonder');
      await izYaz(c, { aktor: null, eylem: 'Onarım İş Emri Kendiliğinden Onaya Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { no, teklif: t.teklif_no, kalem: kalemler.length, bedel, hazirlayan: 'Teknik Müdür' }, sonuc: 'Başarılı', kanal: 'Sistem' });
      return e.kimlik as string;
    }
    await c.query('ROLLBACK TO SAVEPOINT f4_onarim_gonder');
    engel = String(r.govde.hata ?? 'İş emri kendiliğinden onaya gönderilemedi.');
    // TST-01: izin kanıtı engelinde açılan uyum görevleri geri alınan kayıtla birlikte silinmesin; görevler kayıt dışında yeniden açılır (sorumluya ve doğrulayana kart düşer).
    if (engel.startsWith('Bu işlem için kanıt bekleniyor')) {
      const u = await import('./uyum.js');
      const kl = (await c.query(`SELECT aciklama, satir_ref FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu = 'Onaylandı' AND bedel_turu <> 'Masraf'`, [t.kimlik])).rows;
      for (const ol of await u.isEmriIzinOlaylari(c, kl, kapsam)) await u.uyumEngeli(c, ol, 'Dosya', dosya);
    }
  } else if (om && !ic) engel = 'İş emri kendiliğinden onaya gönderilemedi.';
  // İZL-5: yöntem raporu engelinde dosyanın Teknik Uzmanına "Onarım Yöntem Raporunu Hazırla" görevi açılır (rapor onaylanınca taslak kendiliğinden onaya gider).
  if (engel?.includes('Onarım Yöntem Raporu gereklidir')) await (await import('./yontem_raporu.js')).yontemHazirlaKartiAc(c, dosya);
  await kartAc(c, { tur: ONARIM_KONTROL, kategori: 'islem', baslik: `${d.dosya_no} · Onarım İş Emrini Kontrol Et`, ozet: `${no} onaylı ${t.teklif_no} teklifinden hazırlandı: ${kalemler.length} kalem. Kendiliğinden onaya gönderilemedi: ${engel} Eksiği giderip Kontrol Ettim, Onaya Gönder deyiniz.`.slice(0, 1000), oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', ...(om ? { sahipKullanici: om } : { sahipRol: await rolId(c, 'Teknik Müdür') }), nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
  return e.kimlik as string;
}

/**
 * T3-102 (F6-K2 ve İSE-1 ile tutarlı): onarım zarfı genişleyen sapmanın ek kapsamı firmanın ek keşif paketiyle Ek Fiyat Teklifi olur; bu teklif onaylı karar
 * alınca program Ek İş (EK) iş emrini onaylı kalemlerden hazırlar ve dosyanın Teknik Müdürü adına doğrudan iş emri onay kartına gönderir (onarım iş emrindeki
 * F4 yolu). Ana iş emri, açık zarf sapmasının iş emridir (yoksa dosyanın son onarım iş emri); sapma ek iş emrine bağlanır. Firma ek paketi gönderen firmadır.
 * Denetimlerden biri tutmazsa ya da Teknik Müdür yoksa iş emri açılmaz; zarf kartı (Ek İş İş Emri Gerekli) nedeniyle güncellenir ve Teknik Müdür elle açar.
 * İş, ek iş emri onaylanmadan yeniden başlatılmaz (saha_kayit.ts). Hata kararı geri almaz. Hazırlanan iş emrinin kimliğini döner.
 */
export async function ekIsEmriHazirla(db: PoolClient, teklif: string, yapan: string | null): Promise<string | null> {
  try {
    await db.query('SAVEPOINT t3_102_ek_is_emri');
    const r = await ekIsEmriKur(db, teklif, yapan);
    await db.query('RELEASE SAVEPOINT t3_102_ek_is_emri');
    return r;
  } catch (x) {
    await db.query('ROLLBACK TO SAVEPOINT t3_102_ek_is_emri');
    await izYaz(db, { aktor: yapan, eylem: 'Ek İş Emri Hazırlanamadı', nesneTuru: 'Teklif', nesneKimligi: teklif, gerekce: (x as Error).message.slice(0, 300), sonuc: 'Başarısız' });
    return null;
  }
}

async function ekIsEmriKur(c: PoolClient, teklif: string, yapan: string | null): Promise<string | null> {
  const t = (await c.query(`SELECT f.kimlik, f.teklif_no, f.dosya_ref, f.cetvel_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.statu d_statu FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref
    WHERE f.kimlik = $1 AND f.teklif_turu = 'Ek Fiyat Teklifi' AND f.statu = 'Karar' AND f.karar = ANY($2)`, [teklif, ONAYLI])).rows[0];
  if (!t || t.d_statu !== 'Aktif') return null;
  if ((await c.query(`SELECT 1 FROM is_emri WHERE teklif_ref = $1 AND is_emri_turu = 'EK' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [t.kimlik])).rowCount) return null;
  const kalemler = await taslakKalemleri(c, t.kimlik);
  if (!kalemler.length) return null;
  const s = (await c.query(`SELECT s.kimlik, s.is_emri_ref FROM sapma_kaydi s WHERE s.dosya_ref = $1 AND s.zarf_genisledi AND s.ek_is_emri_ref IS NULL ORDER BY s.olusturma_zamani DESC LIMIT 1`, [t.dosya_ref])).rows[0] as { kimlik: string; is_emri_ref: string } | undefined;
  const ana = s?.is_emri_ref ?? (await c.query(`SELECT kimlik FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON' AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') ORDER BY olusturma_zamani DESC LIMIT 1`, [t.dosya_ref])).rows[0]?.kimlik as string | undefined;
  if (!ana) return null; // ana iş emri yok: ek iş emri bağlanamaz (eski akış, elle)
  const a = (await c.query(`SELECT is_emri_no, kurulus_ref, uygulama_yeri FROM is_emri WHERE kimlik = $1`, [ana])).rows[0];
  const firma = (await c.query(`SELECT kurulus_ref FROM kesif_paketi WHERE cetvel_ref = $1 AND durum = 'Onaylandı' LIMIT 1`, [t.cetvel_ref])).rows[0]?.kurulus_ref ?? a.kurulus_ref;
  const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [t.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
  const kapsam = `Onaylı ek fiyat teklifi ${t.teklif_no} kalemlerinin onarımı (ana iş emri ${a.is_emri_no}):\n${kalemler.map((k) => `${k.sira_no}. ${k.aciklama}: ${sayiYaz(k.miktar)} ${k.birim}${k.lgm_tedarik ? LGM_MALZEME : ''}`).join('\n')}`;
  const sonuc = `Kabul ölçütleri sağlanmış olacak:\n${kalemler.map((k) => `${k.sira_no}. ${k.aciklama}: ${k.kabul_olcutu?.trim() || 'Kabul ölçütü teklif kaleminde yazılı değil; Teknik Müdür yazar.'}`).join('\n')}`;
  let engel = tm ? null : 'Dosyaya Teknik Müdür atanmamış.';
  const ic = (await import('./firma.js')).isEmriIcCagri;
  if (tm && ic) {
    await c.query('SAVEPOINT t3_102_gonder');
    const r = await ic(c, tm, t.dosya_ref, { tur: 'EK', teklif: t.kimlik, ana, sapma: s?.kimlik, firma, yer: a.uygulama_yeri ?? 'Yatın bulunduğu yer', kapsam, teknikSonuc: sonuc, secimGerekcesi: 'Ek keşif paketini gönderen ve ek teklifi onaylanan firma' });
    if (r.kod === 200) {
      await c.query('RELEASE SAVEPOINT t3_102_gonder');
      const k = String(r.govde.kimlik);
      await izYaz(c, { aktor: null, eylem: 'Ek İş Emri Kendiliğinden Onaya Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: k, yeni: { no: r.govde.isEmriNo, teklif: t.teklif_no, ana: a.is_emri_no, kalem: kalemler.length, hazirlayan: 'Teknik Müdür' }, sonuc: 'Başarılı', kanal: 'Sistem' });
      return k;
    }
    await c.query('ROLLBACK TO SAVEPOINT t3_102_gonder');
    engel = String(r.govde.hata ?? 'Ek iş emri kendiliğinden onaya gönderilemedi.');
  } else if (tm && !ic) engel = 'Ek iş emri kendiliğinden onaya gönderilemedi.';
  const ozet = `Ek Fiyat Teklifi ${t.teklif_no} onaylandı; ek iş emri kendiliğinden açılamadı: ${engel} Eksiği giderip İş Emirleri bölümünden Ek İş iş emrini açınız (ana iş emri ${a.is_emri_no}).`.slice(0, 1000);
  const { kartGuncelle } = await import('./is_motoru.js');
  const guncel = s ? await kartGuncelle(c, { tur: 'Ek İş İş Emri Gerekli', nesne: s.kimlik, acik: true }, { ozet }) : 0;
  if (!guncel) await kartAc(c, { tur: 'Ek İş İş Emri Gerekli', kategori: 'gorev', baslik: `${a.is_emri_no} · Ek İş İş Emrini Açınız`, ozet, oncelik: 'Yüksek', ...(tm ? { sahipKullanici: tm } : { sahipRol: await rolId(c, 'Teknik Müdür') }), nesneTuru: s ? 'Sapma' : 'Teklif', nesneKimligi: s?.kimlik ?? t.kimlik });
  await izYaz(c, { aktor: yapan, eylem: 'Ek İş Emri Kendiliğinden Açılamadı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, gerekce: engel ?? undefined, sonuc: 'Başarısız', kanal: 'Sistem' });
  return null;
}

/**
 * KOD-2 (CEO 26.12.2026): keşif paketi ortak onayla kabul edilince keşif iş emri (KN) kendiliğinden "Tamamlandı" olur (firma bildirimini beklemez; keşfin çıktısı
 * onaylı pakettir). Başlangıç Kontrolünde, Aktif veya Durduruldu durumundaki iş emri kapanır; zaten Tamamlandı / Kapalı / İptal ise dokunulmaz. İş emrine bağlı açık
 * görev ve işlem kartları (Firmaya Gönder, Firma Raporu Gecikti, İş Durduruldu, Firma Çekincesi, Firma Değiştir vb.) "Tamamlandı" ile kapanır; iz kaydı düşer.
 * Kontrol aşaması kapısı (dosya.ts) keşif iş emrinde teknik kabul aramaz; Tamamlandı iş emri açık sayılmaz. Kapanan kart sayısını ve yeni durumu döner.
 */
export async function kesifIsEmriniTamamla(c: PoolClient, isEmri: string, yapan: string | null, gerekce: string): Promise<{ tamamlandi: boolean; kart: number }> {
  const once = (await c.query(`SELECT statu FROM is_emri WHERE kimlik = $1 AND is_emri_turu = 'KN' FOR UPDATE`, [isEmri])).rows[0]?.statu as string | undefined;
  const e = once && ['Başlangıç Kontrolünde', 'Aktif', 'Durduruldu'].includes(once)
    ? (await c.query(`UPDATE is_emri SET statu = 'Tamamlandı', firma_tamamlama_zamani = coalesce(firma_tamamlama_zamani, now()), guncelleme_zamani = now() WHERE kimlik = $1 RETURNING is_emri_no`, [isEmri])).rows[0] && { eski: once }
    : undefined;
  const { kartlariKapat } = await import('./is_motoru.js');
  const kart = await kartlariKapat(c, { nesne: isEmri, durum: ['Bekliyor', 'İade Edildi'], kategori: 'gorev' }) + await kartlariKapat(c, { nesne: isEmri, durum: ['Bekliyor', 'İade Edildi'], kategori: 'islem' });
  if (e || kart) await izYaz(c, { aktor: yapan, eylem: 'Keşif İş Emri Kendiliğinden Tamamlandı', nesneTuru: 'İş Emri', nesneKimligi: isEmri, eski: e ? { statu: e.eski } : undefined, yeni: { statu: 'Tamamlandı', kapananKart: kart }, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' });
  return { tamamlandi: Boolean(e), kart };
}

/** F4: teknik kabul almış ve tamamlanmış iş emri kendiliğinden kapanır (teknik_kabul.ts çağırır; tablo sahibi bu modüldür). Kapandıysa true. */
export async function isEmriniKapat(c: PoolClient, isEmri: string): Promise<boolean> {
  return Boolean((await c.query(`UPDATE is_emri SET statu = 'Kapalı', kapanis_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Tamamlandı' AND teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul')`, [isEmri])).rowCount);
}

/** Dosyanın gönderilmemiş onarım iş emri taslağı (POST /dosya/:id/is-emri taslak alanı ve ekran bunu kullanır). */
export async function onarimTaslagi(db: Db, dosya: string, kimlik?: string) {
  return (await db.query(`SELECT e.* FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu = 'ON' AND e.statu = 'Taslak' AND e.yayim_zamani IS NULL AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'İş Emri' AND k.nesne_kimligi = e.kimlik::text) AND ($2::uuid IS NULL OR e.kimlik = $2) ORDER BY e.olusturma_zamani DESC LIMIT 1`, [dosya, kimlik ?? null])).rows[0] as Record<string, any> | undefined;
}

export function onarimTaslagiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // Taslak ekranı: firma, kalemler (miktar, birim, kabul ölçütü), firma bedeli, kapsam, beklenen teknik sonuç; ruhsat/kimlik eksikse uyarı (engel değil).
  s.get('/dosya/:id/onarim-taslagi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const e = await onarimTaslagi(b.db, id);
    if (!e) return { taslak: null };
    const firma = (await b.db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [e.kurulus_ref])).rows[0]?.ticari_unvan ?? '';
    const teklif = (await b.db.query(`SELECT teklif_no FROM fiyat_teklifi WHERE kimlik = $1`, [e.teklif_ref])).rows[0]?.teklif_no ?? '';
    const kalemler = (await taslakKalemleri(b.db, e.teklif_ref)).map((k) => ({ sira: k.sira_no, aciklama: k.aciklama, miktar: Number(k.miktar), birim: k.birim, kabulOlcutu: k.kabul_olcutu, satir: k.satir_kodu }));
    const eksik = await (await import('./portal.js')).ruhsatKimlikEksikleri(b.db, id);
    // F4: taslak yalnız kendiliğinden onaya gönderilemediyse görünür; engel kontrol görevinin özetinde yazılıdır.
    const engel = ((await b.db.query(`SELECT ozet FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [ONARIM_KONTROL, e.kimlik])).rows[0]?.ozet as string | undefined)?.match(/Kendiliğinden onaya gönderilemedi: (.*?) Eksiği giderip/)?.[1] ?? null;
    const kontrolEder = await (await import('./dosya_rolu.js')).dosyaRolunuTasir(b.db, id, o.kullanici, 'Teknik Müdür'); // İSE-1
    return { taslak: { kimlik: e.kimlik, isEmriNo: e.is_emri_no, firma, firmaKimligi: e.kurulus_ref, teklif, teklifKimligi: e.teklif_ref, yer: e.uygulama_yeri, kapsam: e.kapsam, teknikSonuc: e.teknik_sonuc, bedel: e.firma_bedeli_eur === null ? null : Number(e.firma_bedeli_eur), kalemler }, belgeUyarisi: eksik.length ? `Ruhsat ve kimlik belgesi eksik: ${eksik.join(', ')}. İş emri gönderilebilir; belgeleri Belgeler bölümünden yükleyiniz.` : null, kontrolEder, engel };
  });
}

/**
 * İSE-1 kurulum eşitlemesi (genel, tekrar çalıştırılabilir; ikinci çalıştırmada 0): iş emri çıkarmayı isteyen açık kartlar (Keşif Talebi Hazır, Onarım İş Emrini Kontrol Et,
 * Ek İş İş Emri Gerekli, Firma Ek İş Bildirdi) dosyanın Teknik Müdüründe değilse ona geçer (kart, nesne ve süre aynı kalır). Teknik Müdürü olmayan dosyaya dokunulmaz.
 */
// T3-134: dosya verilirse yalnız o dosyanın kartları eşitlenir; Teknik Müdür atanınca veya değişince (POST /dosya/:id/ekip) açık iş emri kartları yeni Teknik Müdüre geçer.
export async function ise1KartlariniEsitle(c: PoolClient, dosya?: string): Promise<{ tasinan: number; tmYok: number }> {
  const { kartGuncelle } = await import('./is_motoru.js');
  const l = (await c.query(`SELECT k.kimlik, k.sahip_kullanici_ref, (SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = x.dosya AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL ORDER BY a.olusturma_zamani DESC LIMIT 1) tm
      FROM is_karti k CROSS JOIN LATERAL (SELECT coalesce((SELECT d.kimlik FROM dosya d WHERE d.kimlik::text = k.nesne_kimligi), (SELECT e.dosya_ref FROM is_emri e WHERE e.kimlik::text = k.nesne_kimligi), (SELECT s.dosya_ref FROM sapma_kaydi s WHERE s.kimlik::text = k.nesne_kimligi)) dosya) x
      WHERE k.tur IN ('Keşif Talebi Hazır', 'Onarım İş Emrini Kontrol Et', 'Ek İş İş Emri Gerekli', 'Firma Ek İş Bildirdi') AND k.kapanma_zamani IS NULL AND x.dosya IS NOT NULL AND ($1::uuid IS NULL OR x.dosya = $1::uuid)`, [dosya ?? null])).rows;
  let tasinan = 0; let tmYok = 0;
  for (const k of l) {
    if (!k.tm) { tmYok++; continue; }
    if (k.sahip_kullanici_ref === k.tm) continue;
    tasinan += await kartGuncelle(c, { kimlik: k.kimlik, acik: true }, { sahipKullanici: k.tm, sahipRol: null });
  }
  return { tasinan, tmYok };
}
