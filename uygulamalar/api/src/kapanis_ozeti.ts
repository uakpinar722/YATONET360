import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { BILGI_IADESI, arsivDevret } from './arsiv_firma.js';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi, statuYaz } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { kapanisEpostasiHazirla, kapanisEpostasiTaslagi, performansKendiliginden } from './kapanis_ek.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { zorunluFormlar } from './zorunlu_form.js';

/**
 * F4 (CEO 26.12.2026, GNL-1): Kapanış Özeti. Teknik kapanış, sigortaya kapanış e-postası ve dosyayı kapatma tek ekran ve tek onaydır.
 * Dosya Sorumlusu özeti kontrol eder; kontrol maddelerini (program önerisiyle işaretli gelir) ve "üçüncü taraftan alınan bilgi" sorusunu (eski arşive devir ekranındaki
 * soru) aynı ekranda işaretler ve "Onaya Gönder" der. Üst makam (Operasyon Müdürü; R01 §9 kuralıyla gerekirse bir üst makam) tek onay verir. Onayla:
 * dosya Teknik Kapalı, Nihai Kapanış Özeti onaylı, sigortaya kapanış e-postası Dosya Sorumlusunun aynı ekrandaki çift teyidine hazır (K-241: Birinci Teyit: İçeriği Gördüm,
 * İkinci Teyit: Gönder; YG-1541 gereği onaysız özet e-postaya eklenmez), performans değerlendirmesi kendiliğinden; tahsilat ve firma ödemesi tamamsa dosya hemen, değilse
 * koşullar tamamlanınca kendiliğinden Kapalı olur ve arşive devredilir (5 yıl saklama, YG-1235). DNT-137 (onarım yapılmış dosyada teslim kaydı olmadan teknik kapanış yok)
 * ve bütün kapanış kapıları aynen uygulanır. Eski iki adımlı kapanış (POST /dosya/:id/kapanis) ve arşive devir ucu aynen çalışır.
 */
type Db = Pool | PoolClient;
const KART = 'Dosya Kapanışı';
export const KONTROLLER: { kod: string; ad: string; onarim: boolean }[] = [
  { kod: 'yetkiKapsam', ad: 'Yetki ve kapsam kayıtları tamam (talimat ve kararlar doğrulandı)', onarim: false },
  { kod: 'uygulama', ad: 'İş emirleri tamamlandı ve kapandı', onarim: true },
  { kod: 'testKabul', ad: 'Teknik kabul ve nihai kabul kayıtlı', onarim: true },
  { kod: 'acikKonu', ad: 'Açık konu ve görev yok', onarim: false },
  { kod: 'garanti', ad: 'Garanti tanımı yapıldı', onarim: true },
  { kod: 'yazismaBeyani', ad: 'Bu dosyayla ilgili aktarılmamış yazışma yok', onarim: false },
];

/** T3-204: kapanışı beklemeyen mali ve kapanış kartları (dosya Teknik Kapalı olduktan sonra da yürür); bunlar dışındaki açık kartlar kapanışı durdurur. */
const KAPANIS_DISI = [KART, 'Mali Kapanış Hazır', 'Garanti İzleme', 'Dış Gönderim Teyidi', 'Nihai Kapanış Özeti', 'Performans Değerlendirmesi', 'Eksik Tahsilatı İste', 'Alacak Takibi', 'Firma Ödeme Talimatı', 'Acil Ödeme İstisnası', 'Ödeme Listesi', 'Hakediş Doğrulama', 'Hakediş Mahsubu', 'Malzeme Avansı', 'Proforma', 'Fatura Bilgisi Düzeltme', 'Ödeme Talebi', 'Sorumlu Sıfatıyla KDV Beyanı', 'Damga Vergisi Beyanı', 'Alacak Düzeltme Belgesi', 'Barınma Gideri'];
/** T3-204: dosyanın ve iş emirlerinin açık (Bekliyor veya İade Edildi) kartları; kapanış maddesi "Açık konu ve görev yok" bunlardan hesaplanır. */
export async function acikKartlar(db: Db, dosya: string): Promise<{ tur: string; baslik: string }[]> {
  return (await db.query(`SELECT k.tur, k.baslik FROM is_karti k WHERE k.durum IN ('Bekliyor', 'İade Edildi') AND k.tur <> ALL($2::text[]) AND NOT k.bugun_disi /* K32: izin listesi dışı kart kapanışı bekletmez */
      AND (k.nesne_kimligi = $1::text OR k.nesne_kimligi IN (SELECT e.kimlik::text FROM is_emri e WHERE e.dosya_ref::text = $1::text)) ORDER BY k.olusturma_zamani LIMIT 20`, [dosya, KAPANIS_DISI])).rows;
}
/** Onarım (ON/EK) iş emri yayımlanmış mı (YG-076: yoksa uygulama, kabul ve garanti işaretleri aranmaz). */
async function onarimVar(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal') LIMIT 1`, [dosya])).rowCount);
}
/** Program önerisi: kayıtlardan çıkan değerler (Dosya Sorumlusu ekranda teyit eder). */
async function oneriler(db: Db, dosya: string, eksikler: string[]): Promise<Record<string, boolean>> {
  const yetkisiz = (await db.query(`SELECT count(*)::int n FROM talimat_kaydi WHERE dosya_ref = $1 AND tur IN ('Talimat', 'Karar') AND NOT kaynak_yetkili AND kaynak_sonucu IS NULL`, [dosya])).rows[0].n;
  const acikIs = (await db.query(`SELECT count(*)::int n FROM is_emri WHERE dosya_ref = $1 AND statu IN ('İç Onayda', 'Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu')`, [dosya])).rows[0].n;
  const nihai = (await db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [dosya])).rowCount;
  const garanti = (await db.query(`SELECT garanti_tanimli FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.garanti_tanimli;
  return { yetkiKapsam: !yetkisiz, uygulama: !acikIs, testKabul: Boolean(nihai), acikKonu: !eksikler.some((x) => x.startsWith('Açık')) && !(await acikKartlar(db, dosya)).length /* T3-204 */, garanti: garanti !== null && garanti !== undefined, yazismaBeyani: false };
}
/**
 * SDL-K6 (CEO 31.12.2026): programın kapanış kontrolleri. Dosyanın kayıtlarından çıkan kontrol maddelerinin (yazışma beyanı hariç; o Dosya Sorumlusunun beyanıdır)
 * hepsi yeşil, teknik kapanış kapıları açık ve onarım yapılmışsa yat teslim edilmişse boş liste döner; değilse eksiklerin ekran adları.
 */
export async function kapanisKontrolEksikleri(db: Db, dosya: string): Promise<string[]> {
  const d = (await db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d) return ['Dosya bulunamadı'];
  const saha = await import('./saha.js');
  const kapi = d.statu === 'Aktif' ? await saha.teknikKapanisEksikleri(db, d) : ['Dosya Aktif değil'];
  const onarim = await onarimVar(db, dosya);
  if (onarim && !(await db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [dosya])).rowCount) kapi.unshift('Teslim Bekliyor'); // DNT-137
  const o = await oneriler(db, dosya, kapi);
  const kirmizi = KONTROLLER.filter((k) => k.kod !== 'yazismaBeyani' && (!k.onarim || onarim) && !o[k.kod]).map((k) => k.ad);
  return [...new Set([...kapi, ...kirmizi])];
}

/**
 * Kapanış Özetini kaydeder (açık işlem içinde, kapanış kilidi alınmış). SDL-K6: programın kontrolleri yeşilse ayrı onay kartı açılmaz; özet onaylı sayılır, dosya
 * Teknik Kapalı olur, sigortaya kapanış e-postası kendiliğinden gider (SDL-K1), performans değerlendirmesi yapılır ve koşullar tamamsa dosya Kapalı olur. Bir kontrol
 * sarı ya da kırmızıysa tek onay Operasyon Müdürüne gider (F4). Dönen durum: 'Teknik Kapalı' (onaysız) ya da 'Onaya Gönderildi'.
 */
export async function kapanisOzetiKaydet(c: PoolClient, d: { kimlik: string; dosya_no: string }, hazirlayan: string, g: { yetkiKapsam?: boolean; uygulama?: boolean; testKabul?: boolean; acikKonu?: boolean; garanti?: boolean; neden: string; bilgiIadesi: string; bilgiIadesiAciklama?: string | null }, kendiliginden = false): Promise<{ kimlik: string; durum: 'Teknik Kapalı' | 'Onaya Gönderildi' }> {
  const id = d.kimlik;
  for (const x of (await c.query(`SELECT k.nesne_kimligi FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = $2 AND k.durum = 'İade Edildi' AND x.dosya_ref = $1`, [id, KART])).rows)
    await kartlariKapat(c, { tur: KART, nesne: x.nesne_kimligi, durum: ['İade Edildi'] }, 'Geri Çekildi');
  const fm = (await zorunluFormlar(c, id)).filter((x) => !x.var).map((x) => x.kod); // YG-635: kayda geçer, kapanışı durdurmaz
  const t = { kimlik: await (await import('./saha.js')).kapanisKontroluEkle(c, { dosya_ref: id, hazirlayan_ref: hazirlayan, yetki_kapsam_kontrolu: Boolean(g.yetkiKapsam), uygulama_kontrolu: Boolean(g.uygulama), test_kabul_kontrolu: Boolean(g.testKabul), acik_konu_kontrolu: Boolean(g.acikKonu), garanti_kontrolu: Boolean(g.garanti), arsiv_kontrolu: true, yazisma_beyani: true, cikis_statusu: 'Teknik Kapalı', kapanma_nedeni: g.neden, tek_onay: true, bilgi_iadesi: g.bilgiIadesi, bilgi_iadesi_aciklama: g.bilgiIadesiAciklama?.trim() || null, ...(fm.length ? { eksiklik_isaretleri: fm } : {}) }) };
  if (!(await kapanisKontrolEksikleri(c, id)).length) {
    // SDL-K6: kontroller yeşil; onay kancası (saha.ts "Dosya Kapanışı") onaylayan yazılmadan çalışır.
    await (await import('./kapanis.js')).KAPANIS.get(KART)!(c, { nesne_kimligi: t.kimlik, ozet: null }, 'Onayla', null as unknown as string);
    await izYaz(c, { aktor: kendiliginden ? null : hazirlayan, eylem: 'Kapanış Özeti Onaysız (Kontroller Yeşil)', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { kapanis: t.kimlik, neden: g.neden, bilgiIadesi: g.bilgiIadesi }, gerekce: 'SDL-K6: programın kapanış kontrollerinin hepsi yeşil; ayrı onay istenmez', sonuc: 'Başarılı', ...(kendiliginden ? { kanal: 'Sistem' } : {}) });
    return { kimlik: t.kimlik, durum: 'Teknik Kapalı' };
  }
  await kartAc(c, { tur: KART, baslik: `${d.dosya_no} · Kapanış Özeti Onayı`, ozet: `Tek onay: teknik kapanış, sigortaya kapanış e-postası ve dosyanın kapanışı · Kapanma nedeni: ${g.neden}`, hazirlayan, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Kapanış Kontrolü', nesneKimligi: t.kimlik });
  return { kimlik: t.kimlik, durum: 'Onaya Gönderildi' };
}

export const KAPANIS_EKSIGI = 'Kapanış Eksiği';
/**
 * SDL-K15 (CEO 31.12.2026): yat sahibi teslimi onaylayınca çalışır (açık işlem içinde). Kapanış kontrolleri yeşilse Kapanış Özeti program tarafından hazırlanır ve
 * onaysız işlenir (SDL-K6): kapanma nedeni Tamamlandı, üçüncü taraf bilgisi "Üçüncü Taraf Bilgisi Yok" (kapanış kaydında yazar).
 * Bir kontrol eksikse Dosya Sorumlusuna tek "Kapanış Eksiği" görevi düşer; eksik giderilince Kapanış Özeti ekranından Dosyayı Kapat denir.
 * Y-01 (K38): teslim onaysız (istisna), ıslak imzalı tutanakla ya da kurumsal e-postayla kaydedildiğinde de aynı yol çalışır; giris görev metninin başıdır.
 */
export async function kapanisKendiliginden(c: PoolClient, dosya: string, giris = 'Yat sahibi teslimi onayladı'): Promise<'Kapandı' | 'Görev' | null> {
  const d = (await c.query(`SELECT kimlik, dosya_no, statu, oncelik, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.statu !== 'Aktif' || !d.dosya_sorumlusu_ref) return null;
  if ((await c.query(`SELECT 1 FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = $2 AND k.durum = 'Bekliyor' AND x.dosya_ref = $1 LIMIT 1`, [dosya, KART])).rowCount) return null;
  const eksik = await kapanisKontrolEksikleri(c, dosya);
  if (eksik.length) {
    const ozet = `${giris}; dosyanın kendiliğinden kapanması için eksik: ${eksik.join(', ')}. Eksiği giderip Kapanış Özeti ekranından Dosyayı Kapat deyiniz.`.slice(0, 500);
    if (!(await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' LIMIT 1`, [KAPANIS_EKSIGI, dosya])).rowCount)
      await kartAc(c, { tur: KAPANIS_EKSIGI, kategori: 'gorev', baslik: `${d.dosya_no} · Kapanış İçin Eksik`, ozet, oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
    return 'Görev';
  }
  await c.query(`SELECT pg_advisory_xact_lock(hashtext('kapanis:' || $1))`, [dosya]); // DNT-115
  await kapanisOzetiKaydet(c, d, d.dosya_sorumlusu_ref, { yetkiKapsam: true, uygulama: true, testKabul: true, acikKonu: true, garanti: true, neden: 'Tamamlandı', bilgiIadesi: 'Üçüncü Taraf Bilgisi Yok' }, true);
  return 'Kapandı';
}

/** Finansal kapanış koşulları: Kapalı kapıları (tahsilat, firma ödemesi, açık görev vb.) ve onaylı teklifi olan dosyada fatura, bedelli onarım iş emrinde hakediş. */
export async function kapaliBekleyenler(c: PoolClient, dosya: string, neden: string | null): Promise<string[]> {
  const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  const l = await (await import('./saha.js')).kapaliEksikleri(c, d, neden);
  if ((await c.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu = 'Karar' AND karar IS NOT NULL AND karar <> 'Ret' LIMIT 1`, [dosya])).rowCount && !(await c.query(`SELECT 1 FROM musteri_faturasi WHERE dosya_ref = $1 AND durum <> 'Reddedildi' LIMIT 1`, [dosya])).rowCount) l.push('Müşteri Faturası Bekliyor');
  if ((await c.query(`SELECT 1 FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu IN ('ON', 'EK') AND e.statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') AND coalesce(e.firma_bedeli_eur, 0) > 0 AND NOT EXISTS (SELECT 1 FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi') LIMIT 1`, [dosya])).rowCount) l.push('Firma Hakedişi Bekliyor');
  return [...new Set(l)];
}

/**
 * Tek onaylı kapanışta dosya Teknik Kapalı'dan Kapalı'ya program tarafından geçer: koşullar tamamsa kapanış kaydı (onaylı, aynı onaylayan) yazılır, Kapalı etkileri çalışır
 * (BLD-42, paylaşımlar), dosya Kapalı olur ve Kapanış Özetindeki cevapla arşive devredilir. Koşul eksikse hiçbir şey değişmez; tahsilat ve ödeme kayıtları yeniden çağırır.
 */
export async function kendiligindenKapat(c: PoolClient, dosya: string): Promise<boolean> {
  const d = (await c.query(`SELECT kimlik, statu, asama, arsiv_zamani, teslim_tarihi FROM dosya WHERE kimlik = $1 FOR NO KEY UPDATE`, [dosya])).rows[0];
  if (d?.statu !== 'Teknik Kapalı') return false;
  const t = (await c.query(`SELECT * FROM kapanis_kontrolu WHERE dosya_ref = $1 AND tek_onay AND durum = 'Onaylandı' AND cikis_statusu = 'Teknik Kapalı' ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0];
  if (!t) return false;
  if ((await kapaliBekleyenler(c, dosya, t.kapanma_nedeni)).length) return false;
  const saha = await import('./saha.js');
  const k = { kimlik: await saha.kapanisKontroluEkle(c, { dosya_ref: dosya, hazirlayan_ref: t.hazirlayan_ref, yetki_kapsam_kontrolu: t.yetki_kapsam_kontrolu, uygulama_kontrolu: t.uygulama_kontrolu, test_kabul_kontrolu: t.test_kabul_kontrolu, acik_konu_kontrolu: t.acik_konu_kontrolu, garanti_kontrolu: t.garanti_kontrolu, arsiv_kontrolu: true, yazisma_beyani: true, cikis_statusu: 'Kapalı', kapanma_nedeni: t.kapanma_nedeni, onaylayan_ref: t.onaylayan_ref, durum: 'Onaylandı', kapanis_zamani: new Date(), tek_onay: true, bilgi_iadesi: t.bilgi_iadesi, bilgi_iadesi_aciklama: t.bilgi_iadesi_aciklama }) };
  await saha.kapaliEtkileri(c, { dosya_ref: dosya, kapanma_nedeni: t.kapanma_nedeni });
  await statuYaz(c, { kimlik: dosya, statu: d.statu, asama: d.asama }, { statu: 'Kapalı', asama: d.asama }, `Kendiliğinden kapanış (Kapanış Özeti tek onayı)${t.kapanma_nedeni ? `: ${t.kapanma_nedeni}` : ''}`, null);
  await kartlariKapat(c, { tur: 'Mali Kapanış Hazır', nesne: dosya, durum: ['Bekliyor'] });
  // T3-204: Kapalı dosyada iş kartı açık kalmaz; teknik kapanıştan sonra açılmış kalan kartlar Yerine Geçti olur (Garanti İzleme ve mali kartlar hariç).
  { const kalan = (await c.query(`SELECT k.kimlik FROM is_karti k WHERE k.durum IN ('Bekliyor', 'İade Edildi') AND k.tur <> ALL($2::text[]) AND (k.nesne_kimligi = $1::text OR k.nesne_kimligi IN (SELECT e.kimlik::text FROM is_emri e WHERE e.dosya_ref::text = $1::text))`, [dosya, KAPANIS_DISI])).rows.map((r) => r.kimlik as string);
    if (kalan.length) await kartlariKapat(c, { kimlik: kalan }, 'Yerine Geçti'); }
  await izYaz(c, { aktor: null, eylem: 'Dosya Kendiliğinden Kapandı', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { kapanis: k.kimlik, neden: t.kapanma_nedeni }, gerekce: 'F4: tahsilat ve firma ödemesi tamamlandı; Kapanış Özeti tek onayıyla onaylanmıştı', sonuc: 'Başarılı', kanal: 'Sistem' });
  // F4 (g): arşive devir kendiliğinden; üçüncü taraf bilgisi cevabı Kapanış Özetinden (devreden: özeti hazırlayan Dosya Sorumlusu).
  if (!d.arsiv_zamani && t.bilgi_iadesi) {
    const dd = (await c.query(`SELECT kapanma_nedeni, kapanis_zamani, teslim_tarihi FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
    await arsivDevret(c, dosya, dd, t.hazirlayan_ref, t.bilgi_iadesi, t.bilgi_iadesi_aciklama);
    await izYaz(c, { aktor: null, eylem: 'Arşiv Devri', nesneTuru: 'Dosya', nesneKimligi: dosya, gerekce: 'F4: dosya Kapalı olunca kendiliğinden', sonuc: 'Başarılı', kanal: 'Sistem' });
  }
  return true;
}

/** Tek onay kancası (saha.ts Dosya Kapanışı onayı, dosya Teknik Kapalı olduktan sonra). */
export async function tekOnayKapanisSonrasi(c: PoolClient, dosya: string, kapanis: string, yapan: string | null): Promise<void> {
  if (await birKez(c, 'rp_rap_004', dosya)) await c.query(`INSERT INTO nihai_kapanis_ozeti (dosya_ref, durum, onaylayan_ref, onay_zamani) VALUES ($1,'Onaylandı',$2,now()) ON CONFLICT (dosya_ref) DO UPDATE SET durum = 'Onaylandı', onaylayan_ref = $2, onay_zamani = now() WHERE nihai_kapanis_ozeti.durum <> 'Onaylandı'`, [dosya, yapan]);
  await kartlariKapat(c, { tur: 'Nihai Kapanış Özeti', nesne: dosya, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
  const ds = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.dosya_sorumlusu_ref as string | null;
  await kapanisEpostasiHazirla(c, dosya, ds);
  await performansKendiliginden(c, dosya, kapanis);
  await kendiligindenKapat(c, dosya);
}

export function kapanisOzetiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const getir = async (id: string, k: string) => (UUID.test(id) && await dosyaErisimi(b.db, k, id) ? (await b.db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0] : undefined);

  s.get('/dosya/:id/kapanis-ozeti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = o.grup === 'LGM İç Rolü' ? await getir(id, o.kullanici) : undefined; if (!d) return yok(y);
    const saha = await import('./saha.js');
    const son = (await b.db.query(`SELECT kimlik, durum, cikis_statusu, tek_onay, kapanma_nedeni, bilgi_iadesi FROM kapanis_kontrolu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    const bekleyen = (await b.db.query(`SELECT 1 FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = $2 AND k.durum = 'Bekliyor' AND x.dosya_ref = $1 LIMIT 1`, [id, KART])).rowCount;
    const durum = d.statu === 'Kapalı' ? 'Kapalı' : d.statu === 'Teknik Kapalı' ? (son?.tek_onay ? 'Onaylandı' : 'Eski Akış') : bekleyen ? 'Onayda' : 'Hazırlanacak';
    const onarim = await onarimVar(b.db, id);
    const eksikler = d.statu === 'Aktif' ? await saha.teknikKapanisEksikleri(b.db, d) : [];
    if (d.statu === 'Aktif' && onarim && !(await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [id])).rowCount) eksikler.unshift('Teslim Bekliyor'); // DNT-137
    const c = await b.db.connect();
    let maliBekleyen: string[] = [];
    try { maliBekleyen = (await kapaliBekleyenler(c, id, son?.kapanma_nedeni ?? 'Tamamlandı')).filter((x) => /Tahsilat|Ödeme|Fatura|Hakediş/.test(x)); } finally { c.release(); }
    const gonderim = (await b.db.query(`SELECT kimlik, durum, birinci_teyit_ref, alici, konu, metin FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0];
    const ozet = {
      teslim: (await b.db.query(`SELECT durum, teslim_zamani FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [id])).rows[0] ?? null,
      isEmirleri: (await b.db.query(`SELECT is_emri_no, is_emri_turu, statu, teknik_kabul_sonucu FROM is_emri WHERE dosya_ref = $1 AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti') ORDER BY olusturma_zamani`, [id])).rows,
      nihaiKabul: Boolean((await b.db.query(`SELECT 1 FROM kabul_kaydi WHERE dosya_ref = $1 AND kabul_turu = 'Nihai Kabul' LIMIT 1`, [id])).rowCount),
      garanti: { tanimli: d.garanti_tanimli, sureAy: d.garanti_suresi_ay },
      faturalar: (await b.db.query(`SELECT proforma_no, durum FROM musteri_faturasi WHERE dosya_ref = $1 AND durum <> 'Reddedildi' ORDER BY olusturma_zamani`, [id])).rows,
      hakedisler: (await b.db.query(`SELECT hakedis_no, statu FROM hakedis WHERE dosya_ref = $1 AND statu <> 'Reddedildi' ORDER BY sira_no`, [id])).rows,
      formlar: (await zorunluFormlar(b.db, id)).filter((x) => !x.var).map((x) => x.ad.split(' · ')[0]!), // TST2-18: kod değil form adı
    };
    return {
      durum, statu: d.statu, hazirlar: d.dosya_sorumlusu_ref === o.kullanici, eksikler, maliBekleyen, ozet, acikKartlar: d.statu === 'Aktif' ? await acikKartlar(b.db, id) : [],
      kontroller: KONTROLLER.filter((k) => !k.onarim || onarim).map((k) => ({ kod: k.kod, ad: k.ad })), oneri: await oneriler(b.db, id, eksikler),
      nedenler: (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_KAPANMA_NEDENI' ORDER BY sira NULLS LAST, deger`)).rows.map((r) => r.deger as string),
      bilgiIadesiSecenekleri: BILGI_IADESI, bilgiIadesi: son?.tek_onay ? son.bilgi_iadesi : null,
      sigortaEpostasi: await kapanisEpostasiTaslagi(b.db, id),
      gonderim: gonderim && ['Teyit Bekliyor', 'Birinci Teyit'].includes(gonderim.durum) && (d.dosya_sorumlusu_ref === o.kullanici || d.yedek_sorumlu_ref === o.kullanici) ? { kimlik: gonderim.kimlik, durum: gonderim.durum, benimBirinci: gonderim.birinci_teyit_ref === o.kullanici, alici: gonderim.alici ?? 'Sigorta Portalı', konu: gonderim.konu, metin: gonderim.metin } : null,
      gonderildi: gonderim?.durum === 'Gönderildi',
      arsiv: Boolean(d.arsiv_zamani),
      yesil: d.statu === 'Aktif' && !(await kapanisKontrolEksikleri(b.db, id)).length, // SDL-K6: kontroller yeşilse "Dosyayı Kapat" tek adımdır
    };
  });

  // Dosya Sorumlusu kontrol maddelerini ve üçüncü taraf bilgisi cevabını işaretler, tek "Onaya Gönder" ile üst makamın tek onayına gönderir.
  s.post('/dosya/:id/kapanis-ozeti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { yetkiKapsam?: boolean; uygulama?: boolean; testKabul?: boolean; acikKonu?: boolean; garanti?: boolean; yazismaBeyani?: boolean; neden?: string; bilgiIadesi?: string; bilgiIadesiAciklama?: string };
    const d = await getir(id, o.kullanici); if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Kapanış Özetini Dosya Sorumlusu hazırlar.' });
    if (d.statu !== 'Aktif') return y.code(409).send({ hata: 'Kapanış Özeti Aktif dosyada onaya gönderilir.' });
    if (!g.yazismaBeyani) return y.code(400).send({ hata: '"Bu dosyayla ilgili aktarılmamış yazışma yok" beyanını işaretleyiniz.' });
    const neden = g.neden?.trim() || 'Tamamlandı';
    if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KAPANMA_NEDENI' AND deger = $1`, [neden])).rowCount) return y.code(400).send({ hata: 'Kapanma nedenini listeden seçiniz.' });
    // YG-645: üçüncü taraftan alınan bilginin iadesi veya imhası (eski arşive devir sorusu) burada cevaplanır; arşive devir bu cevapla kendiliğinden yapılır.
    if (!BILGI_IADESI.includes(g.bilgiIadesi ?? '')) return y.code(400).send({ hata: 'Üçüncü taraftan alınan bilginin iadesi veya imhası seçilmelidir.' });
    if ((g.bilgiIadesi === 'İade Edildi' || g.bilgiIadesi === 'İmha Edildi') && !g.bilgiIadesiAciklama?.trim()) return y.code(400).send({ hata: 'İade veya imha edilen bilgiyi ve muhatabı yazınız.' });
    const onarim = await onarimVar(b.db, id);
    // T3-216: işaretsiz maddeler ekrandaki adlarıyla yazılır (iç durum adları değil).
    const ad = (kod: string) => `"${KONTROLLER.find((x) => x.kod === kod)?.ad ?? kod}" işareti`;
    const isaret: string[] = [];
    if (!g.yetkiKapsam) isaret.push(ad('yetkiKapsam'));
    if (!g.uygulama && onarim) isaret.push(ad('uygulama'));
    // DNT-137 (CEO 17.12.2026): onarım yapılmış dosyada yat teslim edilmeden teknik kapanış verilmez.
    if (onarim && !(await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [id])).rowCount) isaret.push('Teslim Bekliyor');
    if (!g.testKabul && onarim) isaret.push(ad('testKabul'));
    if (!g.acikKonu) isaret.push(ad('acikKonu'));
    if (!g.garanti && onarim) isaret.push(ad('garanti'));
    const kapi = await (await import('./saha.js')).teknikKapanisEksikleri(b.db, d);
    const eksik = [...new Set([...isaret, ...kapi])];
    if (eksik.length) return y.code(409).send({ hata: `Kapanış için eksikler: ${eksik.join(', ')}.`, eksikler: eksik });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('kapanis:' || $1))`, [id]); // DNT-115
      if ((await c.query(`SELECT 1 FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = $2 AND k.durum = 'Bekliyor' AND x.dosya_ref = $1 LIMIT 1`, [id, KART])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu dosyanın kapanışı zaten onay beklemektedir.' }); }
      const t = await kapanisOzetiKaydet(c, d, o.kullanici, { ...g, neden, bilgiIadesi: g.bilgiIadesi! });
      if (t.durum === 'Onaya Gönderildi') await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kapanış Özeti Onaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { neden, bilgiIadesi: g.bilgiIadesi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return t;
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });
}

/**
 * F4 ve F3-K1 A (CEO 26.12.2026) kurulum eşitlemesi: yeni akışta açılmayan kartlar, demodaki açık eski kayıtlarda silinmeden "Yerine Geçti" durumuyla kapanır (0676 deseni,
 * kart başına iz kaydı; tekrar çalıştırılabilir). (1) "Eksik Yat Bilgisi", "Eksik Klas ve Kullanım Bilgisi", "Eksik Dosya Bilgisi": eksiklik Dosya sayfasında tek satır.
 * (2) Paketli ve onaylı sigorta teklifinin "Müşteriye Gönder" görevi: sigortaya gönderim hazırlanır (Dosya Sorumlusunun Dış Gönderim Teyidi kartı), görev kapanır;
 * hazırlanamazsa görev açık kalır. (3) "Dosya Performans Değerlendirmesi" görevi: sapma ve kritik bulgu yoksa değerlendirme kendiliğinden yazılır, görev kapanır.
 * Onarım İş Emrini Kontrol Et (artık yalnız engelde açılır), eski kapanış onayları ve Nihai Kapanış Özeti onayları eski akışla sürer; dokunulmaz. Kapanan sayıları döner.
 */
export async function f4KartlariniEsitle(c: PoolClient): Promise<{ eksik: number; musteriyeGonder: number; performans: number }> {
  const kapat = async (kimlik: string, tur: string, nesne: string, gerekce: string) => {
    const n = await kartlariKapat(c, { kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
    if (n) await izYaz(c, { eylem: 'İş Kartı Yerine Geçti', nesneTuru: 'İş Kartı', nesneKimligi: kimlik, yeni: { tur, nesne, durum: 'Yerine Geçti' }, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' });
    return n;
  };
  let eksik = 0, musteriyeGonder = 0, performans = 0;
  for (const k of (await c.query(`SELECT kimlik, tur, nesne_kimligi FROM is_karti WHERE tur IN ('Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi') AND durum IN ('Bekliyor', 'İade Edildi') ORDER BY olusturma_zamani`)).rows)
    eksik += await kapat(k.kimlik, k.tur, k.nesne_kimligi, 'F3-K1 A (CEO 26.12.2026): eksik bilgi ayrı kart değil, dosya sayfasında tek satır yönlendirme');
  const tk = await import('./teklif.js');
  for (const k of (await c.query(`SELECT k.kimlik, k.nesne_kimligi, d.dosya_sorumlusu_ref FROM is_karti k JOIN fiyat_teklifi f ON f.kimlik::text = k.nesne_kimligi JOIN dosya d ON d.kimlik = f.dosya_ref WHERE k.tur = 'Müşteriye Gönder' AND k.durum = 'Bekliyor' AND f.statu = 'Onaylı' AND d.dosya_sorumlusu_ref IS NOT NULL`)).rows) {
    const s = await tk.teklifSatiri(c, k.nesne_kimligi);
    if (!s || !(await tk.paketliTeklifMi(c, s))) continue;
    await c.query('SAVEPOINT f4_esitle_gonder');
    try { const r = await tk.teklifGonderimiHazirla(c, s, k.dosya_sorumlusu_ref); await c.query('RELEASE SAVEPOINT f4_esitle_gonder'); if (r && 'gonderim' in r) musteriyeGonder += await kapat(k.kimlik, 'Müşteriye Gönder', k.nesne_kimligi, 'F4 (ADM-1 A): onaylı paketli teklifin gönderimi Dış Gönderim Teyidi kartıyla'); }
    catch { await c.query('ROLLBACK TO SAVEPOINT f4_esitle_gonder'); }
  }
  for (const k of (await c.query(`SELECT k.kimlik, k.nesne_kimligi FROM is_karti k WHERE k.tur = 'Dosya Performans Değerlendirmesi' AND k.durum = 'Bekliyor' AND NOT EXISTS (SELECT 1 FROM dosya_performans p WHERE p.dosya_ref::text = k.nesne_kimligi)`)).rows) {
    const r = await (await import('./kapanis_ek.js')).performansKarari(c, k.nesne_kimligi, new Date(), false);
    if (r === 'Kendiliğinden' || r === 'Direktör Onayı') performans += await kapat(k.kimlik, 'Dosya Performans Değerlendirmesi', k.nesne_kimligi, 'F4 (CEO 26.12.2026): sapma ve kritik bulgu yok; değerlendirme program tarafından yapıldı');
  }
  return { eksik, musteriyeGonder, performans };
}
