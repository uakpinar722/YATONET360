import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { birKez, disGonder } from './bildirim.js';
import { davetOlustur } from './ilk_giris.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { istanbulYil, istanbulAy } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const MPM = 'Müşteri ve Paydaş Gelişim Uzmanı';

/** YG-1557: her Ocak liste TSB Tekne branşı verisi ve MERSİS unvanıyla güncellenir. */
export async function sigortaListesiGorevi(db: Pool, simdi = new Date()): Promise<boolean> {
  if (istanbulAy(simdi) !== 0 || !(await birKez(db, 'sigorta-listesi', String(istanbulYil(simdi))))) return false;
  await kartAc(db, { tur: 'Sigorta Şirketi Listesi Güncellemesi', kategori: 'gorev', baslik: `${istanbulYil(simdi)} Sigorta Şirketi Listesi Güncellemesi`, ozet: 'TSB Tekne branşı şirket listesini ve MERSİS unvanlarını teyit ederek güncelleyiniz.', sahipRol: await rolId(db, MPM), sonZaman: new Date(istanbulYil(simdi), 0, 31, 18), nesneTuru: 'Sigorta Şirketi Listesi', nesneKimligi: String(istanbulYil(simdi)) });
  return true;
}

export const LISTEYE_EKLE = 'Sigorta Şirketini Listeye Ekle';
/** F5a-B2: ad karşılaştırma anahtarı; büyük/küçük harf, Türkçe I/İ ve fazla boşluk farkı yok sayılır ("SIGORTA", "SİGORTA" ve "Sigorta" aynıdır). */
export const adAnahtari = (ad: string) => ad.trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/\s+/g, ' ');

/** F5a-B2: yazılan ad listedeki aktif bir sigorta şirketinin tam unvanı veya kısa adıysa tam unvan döner; değilse null. */
export async function listedekiSigorta(db: Pool | PoolClient, ad: string): Promise<string | null> {
  const a = adAnahtari(ad); if (!a) return null;
  return (await db.query(`SELECT tam_unvan, kisa_ad FROM sigorta_sirketi WHERE durum = 'Aktif' ORDER BY tam_unvan`)).rows.find((r) => adAnahtari(r.tam_unvan) === a || adAnahtari(r.kisa_ad) === a)?.tam_unvan ?? null;
}

/**
 * F5a-B2 (CEO 27.12.2026, A): dosya açılışında listede olmayan sigorta şirketi adı yazılırsa listeyi yöneten Müşteri ve Paydaş Gelişim Uzmanına
 * "Sigorta Şirketini Listeye Ekle" kartı düşer. Aynı ad için bekleyen kart varken yenisi açılmaz; yalnız dosya numarası kartın özetine eklenir.
 * Şirket listeye eklenince kart kendiliğinden kapanır (POST /sigorta-sirketi). Açılan kart sayısı döner (0 veya 1).
 */
export async function listeDisiSigortaKarti(c: Pool | PoolClient, ad: string, dosyaNo: string): Promise<number> {
  const anahtar = adAnahtari(ad); if (!anahtar) return 0;
  const acik = (await c.query(`SELECT kimlik, ozet FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Bekliyor', 'İade Edildi') LIMIT 1`, [LISTEYE_EKLE, anahtar])).rows[0];
  if (acik) { if (!String(acik.ozet ?? '').includes(dosyaNo)) await kartGuncelle(c, { kimlik: acik.kimlik }, { ozetEk: `, ${dosyaNo}` }); return 0; }
  await kartAc(c, { tur: 'Sigorta Şirketini Listeye Ekle', kategori: 'gorev', baslik: `${ad.trim().slice(0, 80)} · Sigorta Şirketini Listeye Ekle`, ozet: `Listede Olmayan Ad: ${ad.trim().slice(0, 120)} · Ne Yapılmalı: TSB kodu ve MERSİS unvanıyla Sigorta Şirketleri listesine ekleyiniz, eklenince bu kart kendiliğinden kapanır · Dosya: ${dosyaNo}`, sahipRol: await rolId(c, MPM), sonZaman: new Date(Date.now() + 3 * 86_400_000), nesneTuru: 'Sigorta Şirketi Adı', nesneKimligi: anahtar });
  return 1;
}

/** F5a-B2: listeye eklenen şirketin kısa adı veya tam unvanıyla bekleyen kart kapanır; açık dosyalarda aynı serbest ad listedeki tam unvanla eşlenir. */
export async function listeyeEklenenSigortayiEsle(c: Pool | PoolClient, kisaAd: string, tamUnvan: string): Promise<{ kart: number; dosya: number }> {
  const adlar = [...new Set([adAnahtari(kisaAd), adAnahtari(tamUnvan)])];
  const kart = await kartlariKapat(c, { tur: LISTEYE_EKLE, nesne: adlar, durum: ['Bekliyor', 'İade Edildi'] });
  const { sigortaKaydiGuncelle } = await import('./dosya_arayuz.js'); let dosya = 0;
  for (const r of (await c.query(`SELECT s.dosya_ref, s.sigortaci_adi FROM dosya_sigorta_kaydi s JOIN dosya d ON d.kimlik = s.dosya_ref WHERE d.statu NOT IN ('Kapalı', 'İptal') AND s.sigortaci_adi IS DISTINCT FROM $1`, [tamUnvan])).rows)
    if (r.sigortaci_adi && adlar.includes(adAnahtari(r.sigortaci_adi))) { await sigortaKaydiGuncelle(c, r.dosya_ref, { sigortaci_adi: tamUnvan }); dosya++; }
  return { kart, dosya };
}

/** YG-1557: sigorta şirketleri tam kurumsal unvanla; giriş ekranlarına açılır liste kaynağıdır. Yazılan kısa ad veritabanında tam unvana çevrilir. */
export function sigortaSirketiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/sigorta-sirketleri', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const l = (await b.db.query(`SELECT tsb_kodu, kisa_ad, tam_unvan, dayanak, mersis_teyit_tarihi, durum, kurumsal_posta FROM sigorta_sirketi ORDER BY durum, tam_unvan`)).rows;
    // U2-021 (K38): ?portal=1 ile YATONET 360 kullanıcısı olduğu hâlde şirket listesinde kayıtlı olmayan şirketler de döner (durum: "Listede Kayıtlı Değil"); ihbar ekranı notu bunu açıkça yazar.
    if ((i.query as { portal?: string }).portal === '1') l.push(...(await b.db.query(`SELECT DISTINCT NULL::text tsb_kodu, s.sigortaci_adi kisa_ad, s.sigortaci_adi tam_unvan, NULL::text dayanak, NULL::date mersis_teyit_tarihi, 'Listede Kayıtlı Değil' durum, NULL::text kurumsal_posta FROM sigorta_kullanici s WHERE NOT EXISTS (SELECT 1 FROM sigorta_sirketi x WHERE lower(x.tam_unvan) = lower(s.sigortaci_adi) OR lower(x.kisa_ad) = lower(s.sigortaci_adi))`)).rows);
    return l;
  });
  // YG-1558: yer listesi ana veriden "Yer Adı (İlçe, İl)" etiketiyle; birleştirilen mükerrer noktalar listelenmez.
  s.get('/yer-listesi', oturumlu, async (i, y) => {
    // TST-17: yat sahibi ve kurumsal müşteri Hasar Bildir formunda da konum önerisi alır (bağlama noktası adları genel ana veridir; not ve kimlik dönmez).
    if (!['LGM İç Rolü', 'Kurumsal Müşteri'].includes(i.oturum!.grup) && !i.oturum!.grup.startsWith('Bireysel')) return yok(y);
    return (await b.db.query(`SELECT DISTINCT n.ad || coalesce(' (' || nullif(concat_ws(', ', n.ilce, n.il), '') || ')', '') etiket FROM baglama_noktasi n WHERE n.ana_nokta_ref IS NULL AND n.mukerrer_karari IS DISTINCT FROM 'Birleştirildi' ORDER BY 1`)).rows.map((r) => r.etiket as string);
  });
  // YG-453: sigorta şirketinin yazılı olarak yetkilendirdiği kişiye (yetkili veya eksper) sigorta portalı hesabı açılır; kişi yalnız o şirketin dosyalarını görür.
  s.post('/sigorta-kullanici', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tsbKodu?: string; ad?: string; eposta?: string; telefon?: string; dayanak?: string };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [o.kullanici, MPM])).rowCount) return yok(y);
    const sg = (await b.db.query(`SELECT tsb_kodu, tam_unvan FROM sigorta_sirketi WHERE tsb_kodu = $1 AND durum = 'Aktif'`, [g.tsbKodu ?? ''])).rows[0];
    if (!sg) return y.code(400).send({ hata: 'Sigorta şirketini listeden seçiniz.' });
    const eposta = g.eposta?.trim();
    if (!g.ad?.trim() || !eposta || !epostaGecerli(eposta)) return y.code(400).send({ hata: 'Ad soyad ve geçerli e-posta zorunludur.' });
    if (!g.dayanak?.trim()) return y.code(400).send({ hata: 'Sigorta şirketinin yetkilendirme yazısının tarih ve sayısını yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1::text COLLATE "C") LIMIT 1`, [eposta])).rowCount) return y.code(409).send({ hata: 'Bu e-posta adresiyle kayıtlı hesap bulunmaktadır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const { kimlik, belirtec } = await davetOlustur(c, { adSoyad: g.ad.trim(), eposta, telefon: g.telefon?.trim() || undefined, grup: 'Sigorta Şirketi / Eksper', rol: 'Sigorta Şirketi Kullanıcısı', olusturan: o.kullanici });
      await c.query(`INSERT INTO sigorta_kullanici (kullanici_ref, sigortaci_adi, tsb_kodu) VALUES ($1,$2,$3)`, [kimlik, sg.tam_unvan, sg.tsb_kodu]); // YG-1758
      await disGonder(c, { olay: `sigorta-davet:${kimlik}`, eposta, konu: 'YATONET 360 Hesabınız', metin: `LİMİT GLOBAL MARINE: ${sg.tam_unvan} adına YATONET 360 hesabınız açılmıştır. İlk girişinizi 7 gün içinde aşağıdaki bağlantıdan yapmanızı rica ederiz. ${b.webAdresi}/#davet=${belirtec}`, acil: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Portalı Hesabı Açıldı', nesneTuru: 'Kullanıcı', nesneKimligi: kimlik, yeni: { sigorta: sg.tam_unvan, eposta }, gerekce: g.dayanak.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-453: Müşteri ve Paydaş Gelişim Uzmanı açtığı sigorta portalı hesaplarını görür; kapatma ayrılış bildirimiyle (/dis-kullanici/:id/ayrilis-bildirimi) yapılır.
  s.get('/sigorta-kullanicilar', oturumlu, async (i, y) => {
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [i.oturum!.kullanici, MPM])).rowCount) return yok(y);
    return (await b.db.query(`SELECT h.kimlik, h.ad_soyad, h.e_posta, h.hesap_durumu, s.sigortaci_adi, s.tsb_kodu FROM sigorta_kullanici s JOIN kullanici_hesabi h ON h.kimlik = s.kullanici_ref ORDER BY s.sigortaci_adi, h.hesap_durumu, h.ad_soyad`)).rows;
  });

  // YG-1758: siciline bağlanmamış (veya yanlış bağlı) kullanıcı, Müşteri ve Paydaş Gelişim Uzmanınca şirket kaydına bağlanır; unvan sicilden alınır.
  s.post('/sigorta-kullanici/:id/bagla', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tsbKodu?: string };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [o.kullanici, MPM])).rowCount) return yok(y);
    const sg = (await b.db.query(`SELECT tsb_kodu, tam_unvan FROM sigorta_sirketi WHERE tsb_kodu = $1 AND durum = 'Aktif'`, [g.tsbKodu ?? ''])).rows[0];
    if (!sg) return y.code(400).send({ hata: 'Sigorta şirketini listeden seçiniz.' });
    const eski = (await b.db.query(`SELECT sigortaci_adi, tsb_kodu FROM sigorta_kullanici WHERE kullanici_ref = $1`, [id])).rows[0];
    if (!eski) return yok(y);
    await b.db.query(`UPDATE sigorta_kullanici SET tsb_kodu = $2, sigortaci_adi = $3 WHERE kullanici_ref = $1`, [id, sg.tsb_kodu, sg.tam_unvan]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Kullanıcısı Şirkete Bağlandı', nesneTuru: 'Kullanıcı', nesneKimligi: id, eski, yeni: { tsb_kodu: sg.tsb_kodu, sigortaci_adi: sg.tam_unvan }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // Kayıt açılışında ve yıllık güncellemede MERSİS unvanıyla teyit edilir. F5a-B2: aynı adla bekleyen "Sigorta Şirketini Listeye Ekle" kartı kapanır, açık dosyalardaki aynı ad tam unvanla eşlenir.
  s.post('/sigorta-sirketi', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [o.kullanici, MPM])).rowCount) return yok(y);
    const g = (i.body ?? {}) as { tsbKodu?: string; kisaAd?: string; tamUnvan?: string; mersisUnvani?: string; teyitTarihi?: string; durum?: string; genelEposta?: string };
    const ge = g.genelEposta?.trim() || null; // K32 (U1-048): dosyada adres yoksa şablon yazılar bu adrese gider
    if (ge && !epostaGecerli(ge)) return y.code(400).send({ hata: 'Genel e-posta adresini kontrol etmenizi rica ederiz.' });
    if (!/^\d{4}$/.test(g.tsbKodu ?? '') || !g.kisaAd?.trim() || !g.tamUnvan?.trim() || !g.mersisUnvani?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(g.teyitTarihi ?? '')) return y.code(400).send({ hata: 'TSB kodu, kısa ad, tam unvan, MERSİS unvanı ve teyit tarihi zorunludur.' });
    if (g.durum && g.durum !== 'Aktif' && g.durum !== 'Pasif') return y.code(400).send({ hata: 'Durum Aktif veya Pasif olmalıdır.' });
    const eski = (await b.db.query(`SELECT * FROM sigorta_sirketi WHERE tsb_kodu = $1`, [g.tsbKodu])).rows[0] ?? null;
    await b.db.query(`INSERT INTO sigorta_sirketi (tsb_kodu, kisa_ad, tam_unvan, dayanak, mersis_unvani, mersis_teyit_tarihi, durum, guncelleyen_ref, kurumsal_posta) VALUES ($1,$2,$3,'Yıllık Güncelleme',$4,$5,$6,$7,$8)
      ON CONFLICT (tsb_kodu) DO UPDATE SET kisa_ad = EXCLUDED.kisa_ad, tam_unvan = EXCLUDED.tam_unvan, mersis_unvani = EXCLUDED.mersis_unvani, mersis_teyit_tarihi = EXCLUDED.mersis_teyit_tarihi, durum = EXCLUDED.durum, guncelleyen_ref = EXCLUDED.guncelleyen_ref, guncelleme_zamani = now(), kurumsal_posta = coalesce(EXCLUDED.kurumsal_posta, sigorta_sirketi.kurumsal_posta)`,
      [g.tsbKodu, g.kisaAd.trim(), g.tamUnvan.trim(), g.mersisUnvani.trim(), g.teyitTarihi, g.durum ?? 'Aktif', o.kullanici, ge]);
    const esle = (g.durum ?? 'Aktif') === 'Aktif' ? await listeyeEklenenSigortayiEsle(b.db, g.kisaAd.trim(), g.tamUnvan.trim()) : { kart: 0, dosya: 0 }; // F5a-B2: bekleyen Listeye Ekle kartı kapanır
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Şirketi Kaydı', nesneTuru: 'Sigorta Şirketi', nesneKimligi: g.tsbKodu!, eski, yeni: { tam_unvan: g.tamUnvan.trim(), durum: g.durum ?? 'Aktif', kapananKart: esle.kart, eslenenDosya: esle.dosya }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true, kapananKart: esle.kart, eslenenDosya: esle.dosya };
  });
}
