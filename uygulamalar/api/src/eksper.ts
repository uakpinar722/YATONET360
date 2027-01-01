import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli, epostaNormal } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { bildir, disGonder, dosyaNoEtiketle } from './bildirim.js';
import { izYaz } from './denetim.js';
import { davetOlustur } from './ilk_giris.js';
import { kartAc, kartGuncelle, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { dosyaTarafiEkle } from './dosya_arayuz.js';

/**
 * YG-1570 (V-1148): Sigorta Eksperi sigorta şirketinin personeli değil, bağımsız gerçek/tüzel kişidir; ayrı hesapla yalnız görevlendirildiği
 * dosyaları (birden fazla sigorta şirketi olabilir) görür. Tanıklık davetine Katılacağım/Katılmayacağım yanıtı verir, eksper incelemesi için
 * bekletilen parçalarda (30 gün) inceleme randevusu talep eder, isteğe bağlı ekspertiz raporunu yükler ve teklifi onaylar.
 * Eksperin onayında LGM ayrı yazılı yetki veya sınır aramaz (sigorta.ts).
 */
type Db = Pool | PoolClient;
export const EKSPER_GRUBU = 'Sigorta Şirketi / Eksper';
const EKSPER_ROLU = 'Sigorta Şirketi Kullanıcısı';
const PARCA_SECIMI = 'Sigorta Eksperi İncelemesi İçin Bekletme';
const RANDEVU_KARTI = 'Eksper İnceleme Randevusu';
const YANITLAR = ['Katılacağım', 'Katılmayacağım'];
const tarihSaat = (x: Date | string) => new Date(x).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });

/** Kullanıcı dosyada etkin Sigorta Eksperi tarafı mı. */
export async function eksperDosyasi(db: Db, kullanici: string, dosya: string): Promise<boolean> {
  if (!UUID.test(dosya)) return false;
  return Boolean((await db.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND kullanici_ref = $2 AND aktif`, [dosya, kullanici])).rowCount);
}

/** EKS-A (CEO 29.12.2026): eksperin adı yoksa her ileti ve belgede hitap "Sayın Sigorta Eksperi" olur. */
export const eksperHitap = (ad: string | null | undefined) => (ad?.trim() ? `Sayın ${ad.trim()}` : 'Sayın Sigorta Eksperi');
/** EKS-A: ekranda eksperin adı yoksa e-postası gösterilir. */
export const EKSPER_GORUNEN = (t: string) => `coalesce(nullif(btrim(${t}.kisi_adi_soyadi), ''), ${t}.eposta, 'Sigorta Eksperi')`;
/** Dosyanın etkin eksper hesapları (tanıklık daveti bildirimi için). */
export async function dosyaEksperleri(db: Db, dosya: string): Promise<string[]> {
  return (await db.query(`SELECT DISTINCT kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif AND kullanici_ref IS NOT NULL`, [dosya])).rows.map((r) => r.kullanici_ref as string);
}

/**
 * Dosyaya Sigorta Eksperi ekler (çağıranın işlemi içinde): hesabı yoksa eksper grubunda hesap ve 7 gün geçerli davet açılır, varsa mevcut hesap bağlanır
 * ve "Yeni Dosya Görevlendirmesi" bildirimi gider. Dosya sayfası (POST /dosya/:id/eksper) ve F3 açılış ekranı aynı işlevi kullanır.
 */
export async function eksperEkle(c: PoolClient, dosya: string, g: { ad?: string; eposta?: string; telefon?: string; unvan?: string }, yapan: { kullanici: string; oturum?: string; adres?: string; iliski?: string }, web: string): Promise<{ hata: string; kod: number } | { kimlik: string; davet: boolean }> {
  // CEO 31.12.2026: sonda kalan nokta, virgül veya boşluk (yazım kalıntısı) temizlenir; "eksper@ornek.com." kabul edilir.
  const temiz = g.eposta?.trim().replace(/[.,;:]+$/, '');
  const eposta = epostaNormal(temiz) ?? temiz; // EPS-1: küçük harf ve kırpılmış; geçersizse aşağıda reddedilir
  // EKS-A (CEO 29.12.2026): e-posta yeterlidir; ad soyad isteğe bağlıdır (eksper ilk girişinde veya Dosya Sorumlusu sonradan tamamlar). Yalnız adla eksper bağlanmaz.
  if (!eposta) return { kod: 400, hata: g.ad?.trim() ? 'Eksperi bağlamak için e-posta adresini de yazınız.' : 'Eksperin e-posta adresini yazınız.' };
  if (!epostaGecerli(eposta)) return { kod: 400, hata: `Eksperin e-posta adresi geçersiz görünüyor (${eposta}); kontrol ediniz.` };
  const ad = g.ad?.trim() ?? '';
  const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1 FOR UPDATE`, [dosya])).rows[0];
  if (!d) return { kod: 404, hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' };
  if ((await c.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif AND lower(eposta) = lower($2)`, [dosya, eposta])).rowCount) return { kod: 409, hata: 'Bu eksper dosyada kayıtlıdır.' };
  const h = (await c.query(`SELECT kimlik, kullanici_grubu, hesap_durumu FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1::text COLLATE "C") LIMIT 1`, [eposta])).rows[0];
  if (h && h.kullanici_grubu !== EKSPER_GRUBU) return { kod: 409, hata: 'Bu e-posta adresi başka türde bir hesaba aittir; eksperin kendi e-posta adresini giriniz.' };
  let kullanici = h?.kimlik as string | undefined; let davet = false;
  if (!kullanici) {
    const r = await davetOlustur(c, { adSoyad: ad, adSonra: true, eposta, telefon: g.telefon?.trim() || undefined, grup: EKSPER_GRUBU, rol: EKSPER_ROLU, olusturan: yapan.kullanici });
    kullanici = r.kimlik; davet = true;
    await disGonder(c, { olay: `eksper-davet:${kullanici}`, eposta, konu: 'YATONET 360 Hesabınız', metin: `LİMİT GLOBAL MARINE: ${eksperHitap(ad)}, Sigorta Eksperi olarak YATONET 360 hesabınız açılmıştır. İlk girişinizi 7 gün içinde aşağıdaki bağlantıdan yapmanızı rica ederiz. ${web}/#davet=${r.belirtec}`, acil: true });
  }
  // EKS-A: ad yoksa taraf ana kaydı e-posta adıyla bulunur veya açılır (taraf_ana_kayit boş adla kayıt açmaz); dosyadaki kişi adı boş kalır, ekranda e-posta görünür.
  const tarafRef = ad ? undefined : (await c.query(`SELECT taraf_ana_kayit('Eksper', $1, $2, $3, $2, $4, $5) k`, [g.unvan?.trim() || null, eposta, g.telefon?.trim() || null, kullanici, yapan.kullanici])).rows[0]?.k as string | undefined;
  const t = await dosyaTarafiEkle(c, { ...(tarafRef ? { taraf_ref: tarafRef } : {}), dosya_ref: dosya, taraf_rolu: 'Eksper', kurulus_unvani: g.unvan?.trim() || null, kisi_adi_soyadi: ad, telefon: g.telefon?.trim() || null, eposta, kullanici_ref: kullanici, olusturan_ref: yapan.kullanici });
  if (!davet) await bildir(c, { olay: `eksper-gorev:${t.kimlik}`, kullanicilar: [kullanici], baslik: `${d.dosya_no} · Yeni Dosya Görevlendirmesi`, ozet: `${eksperHitap(ad || (await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0]?.ad_soyad)}, dosya Sigorta Eksperi ekranınıza eklenmiştir.`, eposta: true });
  await izYaz(c, { aktor: yapan.kullanici, oturum: yapan.oturum, eylem: 'Sigorta Eksperi Eklendi', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { eposta, davet }, sonuc: 'Başarılı', adres: yapan.adres, iliski: yapan.iliski });
  return { kimlik: t.kimlik, davet };
}

export function eksperYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // F3 (CEO 26.12.2026): eksperi dosyanın Dosya Sorumlusu (ve yedeğinin) yanında dosyanın Operasyon Müdürü de ekler.
  const dsMi = async (d: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya x WHERE x.kimlik = $1 AND (x.dosya_sorumlusu_ref = $2 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = x.kimlik AND a.kullanici_ref = $2 AND a.rol IN ('Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü') AND a.bitis_zamani IS NULL))`, [d, k])).rowCount);
  /** Statik 40 (KLV-1): randevuyu Dosya Sorumlusu ve Yedek Sorumlu planlar; dosyada Dosya Sorumlusu yoksa görev ve planlama dosyanın Operasyon Müdürüne düşer. */
  const randevuSorumlusu = async (db: Pool | PoolClient, d: string): Promise<string | null> => (await db.query(`SELECT coalesce(x.dosya_sorumlusu_ref, (SELECT a.kullanici_ref FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = x.kimlik AND a.rol = 'Operasyon Müdürü' AND a.bitis_zamani IS NULL ORDER BY a.olusturma_zamani DESC LIMIT 1)) k FROM dosya x WHERE x.kimlik = $1`, [d])).rows[0]?.k ?? null;
  const planlayabilir = async (d: string, k: string) => (await dsMi(d, k)) || (!(await b.db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [d])).rows[0]?.dosya_sorumlusu_ref && (await randevuSorumlusu(b.db, d)) === k);
  const eksperKosulu = `EXISTS (SELECT 1 FROM dosya_tarafi e WHERE e.dosya_ref = d.kimlik AND e.taraf_rolu = 'Eksper' AND e.kullanici_ref = $1 AND e.aktif)`;

  // Dosya Sorumlusu veya dosyanın Operasyon Müdürü dosyaya eksperi ekler; hesabı yoksa eksper grubunda hesap ve 7 gün geçerli davet açılır, varsa mevcut hesap bağlanır.
  s.post('/dosya/:id/eksper', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ad?: string; eposta?: string; telefon?: string; unvan?: string };
    if (!UUID.test(id) || !(await dsMi(id, o.kullanici))) return yok(y);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await eksperEkle(c, id, g, { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }, b.webAdresi);
      if ('hata' in r) { await c.query('ROLLBACK'); return y.code(r.kod).send({ hata: r.hata }); }
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // EKS-A: eksper adı yoksa ilk girişte (eksper ana ekranında tek alan) kendisi yazar; dosyalardaki eksper kaydına da işlenir.
  s.post('/eksper/ad', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== EKSPER_GRUBU || !(await b.db.query(`SELECT 1 FROM dosya_tarafi WHERE kullanici_ref = $1 AND taraf_rolu = 'Eksper' LIMIT 1`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı.' }); // sigorta kullanıcısı eksper değildir; içerik denetiminden önce
    const ad = String(((i.body ?? {}) as { ad?: string }).ad ?? '').trim();
    if (ad.length < 3 || ad.includes('@') || ad.length > 100) return y.code(400).send({ hata: 'Adınızı ve soyadınızı yazınız.' });
    const { hesapGuncelle } = await import('./kimlik_arayuz.js'); const { dosyaTarafiGuncelle } = await import('./dosya_arayuz.js');
    await hesapGuncelle(b.db, { kimlik: o.kullanici }, { ad_soyad: ad });
    await dosyaTarafiGuncelle(b.db, { kullanici_ref: o.kullanici, taraf_rolu: 'Eksper', kisi_adi_soyadi: '' }, { kisi_adi_soyadi: ad });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper Adı Tamamlandı', nesneTuru: 'Kullanıcı', nesneKimligi: o.kullanici, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // EKS-A: Dosya Sorumlusu eksperin adını sonradan ekler (yalnız boşsa veya düzeltme için).
  s.post('/dosya/:id/eksper/:taraf/ad', oturumlu, async (i, y) => {
    const { id, taraf } = i.params as { id: string; taraf: string }; const o = i.oturum!;
    if (!UUID.test(id) || !UUID.test(taraf) || !(await dsMi(id, o.kullanici))) return yok(y);
    const ad = String(((i.body ?? {}) as { ad?: string }).ad ?? '').trim();
    if (ad.length < 3 || ad.includes('@') || ad.length > 100) return y.code(400).send({ hata: 'Eksperin adını ve soyadını yazınız.' });
    const t = (await b.db.query(`SELECT kullanici_ref FROM dosya_tarafi WHERE kimlik = $1 AND dosya_ref = $2 AND taraf_rolu = 'Eksper' AND aktif`, [taraf, id])).rows[0];
    if (!t) return yok(y);
    const { dosyaTarafiGuncelle } = await import('./dosya_arayuz.js');
    await dosyaTarafiGuncelle(b.db, { kimlik: taraf }, { kisi_adi_soyadi: ad });
    if (t.kullanici_ref) { const { hesapGuncelle } = await import('./kimlik_arayuz.js'); if (!(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND nullif(btrim(ad_soyad), '') IS NOT NULL`, [t.kullanici_ref])).rowCount) await hesapGuncelle(b.db, { kimlik: t.kullanici_ref }, { ad_soyad: ad }); }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper Adı Eklendi', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // Dosya Sorumlusu dosyadaki eksperleri ve randevu taleplerini görür.
  s.get('/dosya/:id/eksper', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await planlayabilir(id, i.oturum!.kullanici))) return yok(y); // Statik 40: Dosya Sorumlusu yoksa dosyanın Operasyon Müdürü de görür
    const eksperler = (await b.db.query(`SELECT t.kimlik, ${EKSPER_GORUNEN('t')} ad, nullif(btrim(t.kisi_adi_soyadi), '') IS NULL ad_yok, t.kurulus_unvani unvan, t.eposta, h.hesap_durumu FROM dosya_tarafi t LEFT JOIN kullanici_hesabi h ON h.kimlik = t.kullanici_ref WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Eksper' AND t.aktif ORDER BY t.olusturma_zamani`, [id])).rows;
    const randevular = (await b.db.query(`SELECT r.kimlik, coalesce(nullif(btrim(h.ad_soyad), ''), h.e_posta) eksper, r.istenen_zaman, r.not_metni, r.durum, r.planlanan_zaman FROM eksper_inceleme_randevusu r JOIN kullanici_hesabi h ON h.kimlik = r.kullanici_ref WHERE r.dosya_ref = $1 ORDER BY r.olusturma_zamani DESC`, [id])).rows;
    const yanitlar = (await b.db.query(`SELECT n.kontrol_noktasi_no, n.planlanan_zaman, coalesce(nullif(btrim(h.ad_soyad), ''), h.e_posta) eksper, r.yanit, r.zaman FROM eksper_davet_yaniti r JOIN kontrol_noktasi n ON n.kimlik = r.kontrol_noktasi_ref JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN kullanici_hesabi h ON h.kimlik = r.kullanici_ref WHERE e.dosya_ref = $1 ORDER BY n.planlanan_zaman`, [id])).rows;
    return { eksperler, randevular, yanitlar };
  });

  // Eksper ana ekranı: profil, yanıt bekleyen davetler, parça incelemeleri ve aşamalı dosya listesi (F5-D2). Onay bekleyen teklifler /sigorta/ana'dan gelir.
  s.get('/eksper/ana', oturumlu, async (i) => {
    const o = i.oturum!;
    if (o.grup !== EKSPER_GRUBU) return {}; // eksper değil: boş yanıt
    if ((await b.db.query(`SELECT 1 FROM sigorta_kullanici WHERE kullanici_ref = $1`, [o.kullanici])).rowCount) return {}; // eksper değil: boş yanıt
    const sirketler = (await b.db.query(`SELECT DISTINCT s.sigortaci_adi FROM dosya d JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik WHERE ${eksperKosulu} AND s.sigortaci_adi IS NOT NULL ORDER BY 1`, [o.kullanici])).rows.map((r) => r.sigortaci_adi as string);
    const unvan = (await b.db.query(`SELECT kurulus_unvani FROM dosya_tarafi WHERE kullanici_ref = $1 AND taraf_rolu = 'Eksper' AND kurulus_unvani IS NOT NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [o.kullanici])).rows[0]?.kurulus_unvani ?? null;
    const davetler = (await b.db.query(`SELECT n.kimlik, n.kontrol_noktasi_no no, n.nokta_turu, n.kontrol_ozelligi, n.planlanan_zaman, d.dosya_no, d.konum, s.sigorta_hasar_dosya_no hasar_no, r.yanit
      FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik
      LEFT JOIN eksper_davet_yaniti r ON r.kontrol_noktasi_ref = n.kimlik AND r.kullanici_ref = $1
      WHERE n.eksper_klas AND n.nokta_turu IN ('Bekletme', 'Tanıklık') AND n.serbest_birakma_zamani IS NULL AND n.planlanan_zaman > now() AND ${eksperKosulu} ORDER BY n.planlanan_zaman`, [o.kullanici])).rows;
    const parcalar = (await b.db.query(`SELECT d.kimlik dosya, d.dosya_no, d.konum, s.sigorta_hasar_dosya_no hasar_no, count(*)::int parca, max(p.son_tarih)::text son_tarih,
        (SELECT json_build_object('durum', r.durum, 'istenen', r.istenen_zaman, 'planlanan', r.planlanan_zaman) FROM eksper_inceleme_randevusu r WHERE r.dosya_ref = d.kimlik AND r.kullanici_ref = $1 ORDER BY r.olusturma_zamani DESC LIMIT 1) randevu
      FROM sokulen_parca p JOIN dosya d ON d.kimlik = p.dosya_ref LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik
      WHERE p.secim = $2 AND p.son_tarih >= (now() AT TIME ZONE 'Europe/Istanbul')::date AND ${eksperKosulu} GROUP BY d.kimlik, d.dosya_no, d.konum, s.sigorta_hasar_dosya_no ORDER BY max(p.son_tarih)`, [o.kullanici, PARCA_SECIMI])).rows;
    // F5-D2 (CEO 27.12.2026): eksperin sade ekranındaki Dosyalarım listesi; yalnız etkin eksper tarafı olduğu dosyalar (eksperKosulu), dosya no, yat ve aşama.
    // Kapanmış dosya "Tamamlandı", açılış kontrolündeki dosya "Açılış" yazar; firma adı ve iç statü gösterilmez (YG-296).
    const dosyalar = (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi yat, s.sigorta_hasar_dosya_no hasar_no,
        CASE WHEN d.statu IN ('Kapalı', 'Teknik Kapalı') THEN 'Tamamlandı' WHEN d.statu = 'Açılış Kontrolünde' THEN 'Açılış' ELSE d.asama END asama
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik WHERE ${eksperKosulu} ORDER BY d.acilis_tarihi DESC LIMIT 200`, [o.kullanici])).rows;
    const adEksik = !(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND nullif(btrim(ad_soyad), '') IS NOT NULL`, [o.kullanici])).rowCount; // EKS-A
    // SGB-1 (CEO 29.12.2026): eksperin Gelen Bildirimleri: programdaki bildirimleri ve kendi adresine giden e-postalar (görevlendirme, randevu, teklif, onay belgesi, ilerleme, kapanış).
    const bildirimler = (await b.db.query(`SELECT * FROM (SELECT 'b' || kimlik::text kimlik, baslik konu, left(coalesce(ozet, ''), 400) metin, zaman, okunma_zamani IS NULL okunmadi FROM bildirim WHERE kullanici_ref = $1
        UNION ALL SELECT 'g' || g.kimlik::text, g.konu, left(g.metin, 400), g.olusturma_zamani, false FROM gonderim g JOIN kullanici_hesabi h ON h.kimlik = $1 WHERE g.kanal = 'E-posta' AND lower(g.hedef) = lower(h.e_posta)) x ORDER BY zaman DESC LIMIT 50`, [o.kullanici])).rows;
    for (const r of bildirimler) [r.konu, r.metin] = await dosyaNoEtiketle(b.db, r.konu, r.metin); // DNY-1
    return { eksper: true, adEksik, unvan, sirketler, davetler, parcalar, dosyalar, bildirimler };
  });

  // Tanıklık/bekletme davetine katılım yanıtı; planlanan zamana kadar değiştirilebilir. Dosya Sorumlusu ve daveti açan bilgilendirilir.
  s.post('/eksper/davet/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { yanit } = (i.body ?? {}) as { yanit?: string };
    if (!UUID.test(id) || o.grup !== EKSPER_GRUBU) return yok(y);
    if (!YANITLAR.includes(yanit ?? '')) return y.code(400).send({ hata: 'Katılım durumunuzu seçiniz.' });
    const n = (await b.db.query(`SELECT n.kontrol_noktasi_no, n.nokta_turu, n.planlanan_zaman, n.olusturan_ref, n.eksper_klas, n.serbest_birakma_zamani, e.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.kimlik = $1`, [id])).rows[0];
    if (!n || !n.eksper_klas || !['Bekletme', 'Tanıklık'].includes(n.nokta_turu) || !(await eksperDosyasi(b.db, o.kullanici, n.dosya_ref))) return yok(y);
    if (n.serbest_birakma_zamani || new Date(n.planlanan_zaman) <= new Date()) return y.code(409).send({ hata: 'Davet zamanı geçmiştir; yanıt kaydedilemez.' });
    await b.db.query(`INSERT INTO eksper_davet_yaniti (kontrol_noktasi_ref, kullanici_ref, yanit) VALUES ($1,$2,$3) ON CONFLICT (kontrol_noktasi_ref, kullanici_ref) DO UPDATE SET yanit = EXCLUDED.yanit, zaman = now()`, [id, o.kullanici, yanit]);
    const ad = (await b.db.query(`SELECT coalesce(nullif(btrim(ad_soyad), ''), e_posta) ad FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.ad ?? 'Sigorta Eksperi';
    await bildir(b.db, { olay: `eksper-yanit:${id}:${o.kullanici}:${yanit}`, kullanicilar: [n.dosya_sorumlusu_ref, n.olusturan_ref].filter(Boolean), baslik: `${n.dosya_no} · ${n.kontrol_noktasi_no} · Sigorta Eksperi: ${yanit}`, ozet: `${ad} · ${n.nokta_turu} Noktası · ${tarihSaat(n.planlanan_zaman)}`, eposta: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper Davet Yanıtı', nesneTuru: 'Kontrol Noktası', nesneKimligi: id, yeni: { yanit }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Sigorta Portalı' });
    return { yanit };
  });

  // Bekletilen parçalar için inceleme randevusu talebi; istenen zaman bekletme süresi içinde olmalıdır. Dosya Sorumlusuna görev düşer.
  s.post('/eksper/dosya/:id/randevu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { zaman?: string; not?: string; degistir?: boolean };
    if (!UUID.test(id) || o.grup !== EKSPER_GRUBU || !(await eksperDosyasi(b.db, o.kullanici, id))) return yok(y);
    const zaman = g.zaman ? new Date(g.zaman) : null;
    if (!zaman || Number.isNaN(zaman.getTime()) || zaman <= new Date()) return y.code(400).send({ hata: 'İleri bir tarih ve saat seçiniz.' });
    const p = (await b.db.query(`SELECT count(*)::int n, max(son_tarih)::text son FROM sokulen_parca WHERE dosya_ref = $1 AND secim = $2 AND son_tarih >= (now() AT TIME ZONE 'Europe/Istanbul')::date`, [id, PARCA_SECIMI])).rows[0];
    if (!p.n) return y.code(409).send({ hata: 'Bu dosyada incelemeniz için bekletilen parça bulunmamaktadır.' });
    const gun = new Date(zaman.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
    if (gun > p.son) return y.code(400).send({ hata: `Randevu, parçaların bekletme süresi içinde (en geç ${p.son.split('-').reverse().join('.')}) olmalıdır.` });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = (await c.query(`INSERT INTO eksper_inceleme_randevusu (dosya_ref, kullanici_ref, istenen_zaman, not_metni) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING kimlik`, [id, o.kullanici, zaman, g.not?.trim() || null])).rows[0];
      if (!r) {
        // OND-19: yanıt bekleyen talepte eksper tarihi değiştirir; Dosya Sorumlusunun kartı yeni tarihle güncellenir.
        const u = g.degistir !== true ? undefined : (await c.query(`UPDATE eksper_inceleme_randevusu SET istenen_zaman = $3, not_metni = coalesce($4, not_metni) WHERE dosya_ref = $1 AND kullanici_ref = $2 AND durum = 'Talep Edildi' RETURNING kimlik`, [id, o.kullanici, zaman, g.not?.trim() || null])).rows[0];
        if (!u) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu dosya için yanıt bekleyen randevu talebiniz bulunmaktadır.' }); }
        const dn = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0].dosya_no;
        await kartGuncelle(c, { tur: RANDEVU_KARTI, baslikBenzer: `${dn} · Sigorta Eksperi Parça İncelemesi Randevusu`, durum: ['Bekliyor'] }, { ozet: `Eksper tarihi değiştirdi · Yeni istenen: ${tarihSaat(zaman)}${g.not?.trim() ? ` · ${g.not.trim()}` : ''}`.slice(0, 1000) });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper İnceleme Randevusu Değiştirildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { zaman }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Sigorta Portalı' });
        await c.query('COMMIT'); return { kimlik: u.kimlik, degisti: true, gonderilecek: 'Dosya Sorumlusu' };
      }
      const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, h.ad_soyad FROM dosya d, kullanici_hesabi h WHERE d.kimlik = $1 AND h.kimlik = $2`, [id, o.kullanici])).rows[0];
      const rs = await randevuSorumlusu(c, id); // Statik 40
      if (rs) await kartAc(c, { tur: RANDEVU_KARTI, kategori: 'gorev', baslik: `${d.dosya_no} · Sigorta Eksperi Parça İncelemesi Randevusu`, ozet: `${d.ad_soyad} · İstenen: ${tarihSaat(zaman)} · ${p.n} parça${g.not?.trim() ? ` · ${g.not.trim()}` : ''}`.slice(0, 1000), oncelik: 'Yüksek', sahipKullanici: rs, sonZaman: zaman, nesneTuru: 'Dosya', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper İnceleme Randevusu Talebi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { zaman }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Sigorta Portalı' });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, gonderilecek: 'Dosya Sorumlusu' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // Dosya Sorumlusu randevu zamanını kaydeder; eksper bilgilendirilir, görev kapanır.
  s.post('/eksper-randevu/:id/planla', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { zaman?: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT r.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM eksper_inceleme_randevusu r JOIN dosya d ON d.kimlik = r.dosya_ref WHERE r.kimlik = $1`, [id])).rows[0];
    if (!r || !(await planlayabilir(r.dosya_ref, o.kullanici))) return yok(y);
    if (r.durum !== 'Talep Edildi') return y.code(409).send({ hata: 'Randevu planlanmıştır.' });
    const zaman = g.zaman ? new Date(g.zaman) : null;
    if (!zaman || Number.isNaN(zaman.getTime()) || zaman <= new Date()) return y.code(400).send({ hata: 'İleri bir tarih ve saat seçiniz.' });
    { // Statik 39: planlanan randevu da eksperin talebindeki gibi parçaların bekletme süresi içinde olmalıdır.
      const son = (await b.db.query(`SELECT max(son_tarih)::text son FROM sokulen_parca WHERE dosya_ref = $1 AND secim = $2`, [r.dosya_ref, PARCA_SECIMI])).rows[0]?.son as string | null;
      const gun = new Date(zaman.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
      if (son && gun > son) return y.code(400).send({ hata: `Randevu, parçaların bekletme süresi içinde (en geç ${son.split('-').reverse().join('.')}) olmalıdır.` }); }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // DNT-71: yalnız talep durumundaki randevu planlanır; eşzamanlı ikinci planlama saati değiştirip eksperi yanlış saatle bırakmaz.
      if (!(await c.query(`UPDATE eksper_inceleme_randevusu SET durum = 'Planlandı', planlanan_zaman = $2, planlayan_ref = $3 WHERE kimlik = $1 AND durum = 'Talep Edildi'`, [id, zaman, o.kullanici])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Randevu planlanmıştır.' }); }
      if (!(await c.query(`SELECT 1 FROM eksper_inceleme_randevusu WHERE dosya_ref = $1 AND durum = 'Talep Edildi'`, [r.dosya_ref])).rowCount)
        await kartKapat(c, RANDEVU_KARTI, r.dosya_ref);
      await bildir(c, { olay: `eksper-randevu:${id}`, kullanicilar: [r.kullanici_ref], baslik: `${r.dosya_no} · Parça İncelemesi Randevunuz`, ozet: tarihSaat(zaman), eposta: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eksper İnceleme Randevusu Planlandı', nesneTuru: 'Dosya', nesneKimligi: r.dosya_ref, yeni: { zaman }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Planlandı' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}
