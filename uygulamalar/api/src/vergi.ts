import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { belgeUret } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId, yatTarafinaYaz } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, tutar } from './metin.js';
import { altNumara } from './sure.js';
import { parasalZincir, parametre, sonMakam } from './teklif.js';
import { UUID, istanbulBugun } from './yat.js';
import { kutuAyikla, onaySonucKaydet, onayTalebiAc } from './onay.js';
import { tarafGuncelle } from './yat_arayuz.js';
import { musteriFaturasiKayitEkle, odemeTalebiKayitEkle } from './ticari_arayuz.js';
import { R2 } from './para.js';
import { yabanciBayrakliMi } from './bayrak.js';
import { aramaKelimesi, tarafSecenekleri } from './taraf_secim.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const MFM = 'Ticari İşler Direktörü' /* R01: eski Muhasebe ve Finans Müdürünün vergi profili ve istisna kararı Direktörde */; const TICARI = 'Muhasebe ve Finans Uzmanı';
const AYRI_TURLER = ['Acil Tedbir', 'Keşif Söküm-Montaj', 'Bekleme ve Muhafaza'];
const TALEP_TURU: Record<string, string> = { 'Acil Tedbir': 'Acil Tedbir Bedeli', 'Keşif Söküm-Montaj': 'Ara Ödeme', 'Bekleme ve Muhafaza': 'Ara Ödeme' };

const mfmMi = async (db: Db, k: string) => Boolean((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, MFM])).rowCount);
// Dayanak belgeyi yalnız Muhasebe ve Finans Uzmanı yükler ve görür; bağ kimliği sigorta şirketi adı veya taraf numarasıdır.
belgeBagiKaydet('Vergi Dayanağı', async (db, k) => (await mfmMi(db, k) ? 'tamam' : 'yetkisiz'));

export interface KdvSonucu { durum: 'Standart KDV' | 'KDV tevkifatlı' | 'KDV istisnası'; tevkifat: { pay: number; payda: number } | null; kapsam?: 'Tam' | 'Malzeme'; aciklama?: string; tevkifatSiniriEur?: number | null }

/** YG-1487: Keşif Teklifi onaylanınca Muhasebe ve Finans Uzmanına Keşif Ücreti Ödeme Talebi görevi (ONY-24 doğan görevi; silsile MFM → TİD, limit üstü GMY/CEO). */
onaySonucKaydet('ONY-24', async (c, t, karar) => {
  if (karar !== 'Onaylandı' || !t.dosya_ref) return;
  const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0]?.dosya_no;
  await kartAc(c, { tur: 'Keşif Ücreti Ödeme Talebi', kategori: 'gorev', baslik: `${no} · Keşif Ücreti Ödeme Talebini Hazırlayınız`, ozet: 'Keşif Teklifi yat sahibince onaylandı; keşif ücreti keşiften önce ödenir.', sahipRol: await rolId(c, TICARI), nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
});

/**
 * KDV durumu kullanıcıdan alınmaz (YG-878/879/881); muhasebeci görüşüyle (CEO 17.12.2026, MC-1–4) sıra:
 * MC-4 yurt dışında ifa edilen iş KDV konusu dışıdır (KDVK md. 1, 6); parça ve malzeme ihtiyaten KDV'li kalır (gümrükle ihraç tevsik edilmedikçe).
 * MC-1 sigorta şirketine doğrudan onarım faturası: sigortacı profili varsa profil, yoksa 7/10 tevkifat (KDV GUT I/C-2.1.3.2.3); fatura sınırı altında tevkifat yok.
 * MC-3 yabancı bayraklı ve malikleri yurt dışında yerleşik yat: hizmet ihracı istisnası (KDVK md. 11/1-a, kod 302); fatura yat sahibine kesilir.
 * MC-2 KDVK md. 13/a: yalnız Ticari kullanımlı yat ve geçerli istisna belgesi (EK:6B); onarımda kullanılan parça dahil tüm fatura istisna, yalnız parça satışı KDV'li.
 */
export async function kdvBelirle(db: Db, dosya: string, muhatap: string, tarih = new Date(), onarim = true): Promise<KdvSonucu> {
  const gun = istanbulBugun(tarih); // DNT-96: İstanbul günü
  const d = (await db.query(`SELECT d.yurt_disi, y.kimlik yat, y.bayrak, y.kullanim_amaci FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (d?.yurt_disi) return { durum: 'KDV istisnası', kapsam: 'Malzeme', tevkifat: null, aciklama: 'Yurt dışında ifa edilen hizmet KDV konusu dışıdır (KDVK md. 1 ve 6); parça ve malzeme KDV dahil faturalanır.' };
  if (muhatap === 'Sigorta Şirketi') {
    const sinirTl = await parametre(db, 'tevkifat_fatura_siniri_tl');
    let sinirEur: number | null = null;
    if (sinirTl > 0) { const k = await (await import('./doviz.js')).faturaKuru(db, gun); if (!('hata' in k) && k.kur > 0) sinirEur = R2(sinirTl / k.kur); }
    const p = (await db.query(`SELECT p.kdv_uygulamasi, p.tevkifat_pay, p.tevkifat_payda FROM dosya_sigorta_kaydi s JOIN sigorta_vergi_profili p ON p.sigortaci_adi = s.sigortaci_adi WHERE s.dosya_ref = $1 AND p.yururluk <= $2::date ORDER BY p.yururluk DESC LIMIT 1`, [dosya, gun])).rows[0];
    if (p) return p.kdv_uygulamasi === 'KDV tevkifatlı' ? { durum: 'KDV tevkifatlı', tevkifat: { pay: p.tevkifat_pay, payda: p.tevkifat_payda }, tevkifatSiniriEur: sinirEur } : { durum: 'Standart KDV', tevkifat: null };
    // Keşif bedeli (CEO 17.12.2026): ayrı faturalanan hasar keşif ve tespit hizmeti etüt, danışmanlık, denetim ve benzeri hizmettir (9/10); profil varsa profil.
    if (!onarim) return { durum: 'KDV tevkifatlı', tevkifat: { pay: await parametre(db, 'kesif_tevkifat_pay'), payda: await parametre(db, 'kesif_tevkifat_payda') }, tevkifatSiniriEur: sinirEur, aciklama: 'Sigorta şirketine hasar keşif ve tespit hizmeti: KDV tevkifatı (KDV GUT I/C-2.1.3.2.2)' };
    return { durum: 'KDV tevkifatlı', tevkifat: { pay: await parametre(db, 'sigorta_tevkifat_pay'), payda: await parametre(db, 'sigorta_tevkifat_payda') }, tevkifatSiniriEur: sinirEur, aciklama: 'Sigorta şirketine onarım hizmeti: KDV tevkifatı (KDV GUT I/C-2.1.3.2.3).' };
  }
  const yabanci = yabanciBayrakliMi(d?.bayrak);
  if (yabanci) {
    const m = (await db.query(`SELECT count(*)::int n, count(*) FILTER (WHERE NOT coalesce(yurt_disi, false))::int yerli FROM yat_malik WHERE yat_ref = $1`, [d.yat])).rows[0];
    if (m.n > 0 && m.yerli === 0) return { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null, aciklama: 'Hizmet ihracı istisnası (KDVK md. 11/1-a, istisna kodu 302); fatura yurt dışındaki yat sahibine kesilir.' };
  }
  if (d?.kullanim_amaci === 'Ticari') {
    const t = (await db.query(`SELECT 1 FROM yat y JOIN taraf t ON t.kimlik = y.yat_sahibi_ref WHERE y.kimlik = $1 AND t.kdv_istisna_belge_ref IS NOT NULL AND t.kdv_istisna_bitis >= $2::date`, [d.yat, gun])).rowCount;
    if (t) return { durum: 'KDV istisnası', kapsam: 'Tam', tevkifat: null, aciklama: 'KDVK md. 13/a istisnası (ticari yat, istisna belgesi); onarımda kullanılan parça dahil.' };
  }
  return { durum: 'Standart KDV', tevkifat: null };
}

/**
 * KDV ve tevkifat hesabı. İstisnada kapsam Tam ise (13/a, hizmet ihracı) KDV hesaplanmaz; yalnız parça ve malzemeden oluşan satışta istisna yoktur (MC-2).
 * Kapsam Malzeme ise (yurt dışında ifa, MC-4) KDV yalnız parça ve malzemeden. Tevkifat KDV dahil bedel fatura sınırını aşmıyorsa uygulanmaz (MC-1).
 */
/** yalnizMalzeme: işçilik ve hizmet kalemi yoksa (yalnız parça satışı) 13/a istisnası uygulanmaz; keşif mahsubundan önceki tutarlarla belirlenir (DNT-152). */
export function kdvHesapla(matrah: number, malzemeMatrahi: number, oran: number, s: KdvSonucu, yalnizMalzeme?: boolean) {
  const malz = R2(Math.min(malzemeMatrahi, matrah));
  const taban = s.durum !== 'KDV istisnası' ? matrah : s.kapsam === 'Malzeme' ? malz : ((yalnizMalzeme ?? (matrah > 0 && malz >= matrah)) ? matrah : 0);
  const kdv = R2((taban * oran) / 100);
  const sinirAlti = s.tevkifatSiniriEur != null && s.tevkifatSiniriEur > 0 && R2(matrah + kdv) <= s.tevkifatSiniriEur;
  const tevkifat = s.tevkifat && !sinirAlti ? R2((kdv * s.tevkifat.pay) / s.tevkifat.payda) : 0;
  return { taban, kdv, tevkifat, toplam: R2(matrah + kdv - tevkifat) };
}

/**
 * MC-8 (muhasebeci görüşü, CEO 17.12.2026): ıslak veya güvenli e-imzalı bedelli belge (teklif kabulü, iş emri kabulü, sözleşme) nispi damga vergisi doğurur
 * (DVK, binde oranı parametrede); SMS/portal koduyla verilen onaylar doğurmaz. Vergiyi LGM öder; beyan için Muhasebe ve Finans Uzmanına görev açılır.
 */
export async function damgaVergisiGorevi(c: Db, g: { dosya: string | null; belge: string; tutarEur: number; nesneTuru: string; nesneKimligi: string }): Promise<void> {
  if (!(g.tutarEur > 0)) return;
  const binde = await parametre(c, 'sozlesme_damga_binde'); if (!(binde > 0)) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Damga Vergisi Beyanı' AND nesne_kimligi = $1`, [g.nesneKimligi])).rowCount) return;
  const no = g.dosya ? (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0]?.dosya_no : null;
  const dv = R2((g.tutarEur * binde) / 1000);
  await kartAc(c, { tur: 'Damga Vergisi Beyanı', kategori: 'gorev', baslik: `${no ? `${no} · ` : ''}Damga Vergisi: ${g.belge}`, ozet: `İmzalı bedelli belge. KDV hariç ${tutar(g.tutarEur)} EUR × binde ${String(binde).replace('.', ',')} ≈ ${tutar(dv)} EUR. Belge tarihindeki kurla TL'ye çevrilip izleyen ayın beyannamesinde beyan edilir.`, sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı'), nesneTuru: g.nesneTuru, nesneKimligi: g.nesneKimligi });
}

export function vergiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, rol: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [k, rol])).rowCount);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };

  // YG-879: profil o şirketin faturalarına kendiliğinden uygulanır; değişiklik yalnız yürürlük tarihinden sonrakilere; eski profil silinmez.
  s.get('/sigorta-vergi-profili', oturumlu, async (i, y) => {
    if (!(await mfmMi(b.db, i.oturum!.kullanici)) && !(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2 LIMIT 1`, [i.oturum!.kullanici, TICARI])).rowCount) return yok(y); // R01: Uzman görür, Direktör kaydeder
    return (await b.db.query(`SELECT sigortaci_adi, kdv_uygulamasi, tevkifat_pay, tevkifat_payda, yururluk::text FROM sigorta_vergi_profili ORDER BY sigortaci_adi, yururluk DESC`)).rows;
  });
  s.post('/sigorta-vergi-profili', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { sigortaci?: string; uygulama?: string; pay?: number; payda?: number; yururluk?: string; belge?: string };
    if (!(await mfmMi(b.db, o.kullanici))) return y.code(403).send({ hata: 'Vergi profilini Ticari İşler Direktörü kaydeder.' });
    if (!g.sigortaci?.trim() || !g.yururluk || !['Standart KDV', 'KDV tevkifatlı'].includes(g.uygulama ?? '')) return y.code(400).send({ hata: 'Sigorta şirketi, KDV uygulaması ve yürürlük tarihini girmenizi rica ederiz.' });
    if (g.uygulama === 'KDV tevkifatlı' && !(Number(g.pay) > 0 && Number(g.payda) > 0 && Number(g.pay) <= Number(g.payda))) return y.code(400).send({ hata: 'Tevkifat oranını pay ve payda olarak girmenizi rica ederiz.' });
    if (!g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Profili kaydetmek için mali müşavir görüşünü veya özelgeyi eklemenizi rica ederiz.' });
    const v = g.uygulama === 'KDV tevkifatlı';
    const r = await b.db.query(`INSERT INTO sigorta_vergi_profili (sigortaci_adi, kdv_uygulamasi, tevkifat_pay, tevkifat_payda, yururluk, dayanak_belge_ref, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (sigortaci_adi, yururluk) DO NOTHING RETURNING kimlik`, [g.sigortaci.trim(), g.uygulama, v ? g.pay : null, v ? g.payda : null, g.yururluk, g.belge, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu yürürlük tarihiyle profil kayıtlıdır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Vergi Profili', nesneTuru: 'Sigorta Vergi Profili', nesneKimligi: r.rows[0].kimlik, yeni: { sigortaci: g.sigortaci, uygulama: g.uygulama, yururluk: g.yururluk }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.rows[0].kimlik };
  });

  // YG-881: istisna yazısı ve bitiş tarihi; süre dolunca kdvBelirle istisnayı uygulamaz.
  // EKS4-T3-TN1 (CEO 21.12.2026): istisna yazısı formundaki taraf seçimi; kayıt ucuyla aynı denetim (Ticari İşler Direktörü), yalnız okuma.
  s.get('/taraf-kdv-istisna/ara', oturumlu, async (i, y) => ((await mfmMi(b.db, i.oturum!.kullanici)) ? tarafSecenekleri(b.db, aramaKelimesi(i)) : yok(y)));
  s.post('/taraf-kdv-istisna', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tarafNo?: string; belge?: string; bitis?: string };
    if (!(await mfmMi(b.db, o.kullanici))) return y.code(403).send({ hata: 'İstisna yazısını Ticari İşler Direktörü kaydeder.' });
    if (!g.tarafNo?.trim() || !g.bitis || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Taraf no, istisna yazısı ve geçerlilik bitişini girmenizi rica ederiz.' });
    const r = await tarafGuncelle(b.db, { taraf_no: g.tarafNo.trim() }, { kdv_istisna_belge_ref: g.belge, kdv_istisna_bitis: g.bitis }, ['kimlik']);
    if (!r.rowCount) return y.code(404).send({ hata: 'Bu numarada taraf kaydı bulunamadı.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'KDV İstisna Yazısı', nesneTuru: 'Taraf', nesneKimligi: r.rows[0].kimlik, yeni: { bitis: g.bitis }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-211, YG-1487: sigortasız dosyada Keşif Teklifi (tarife + bölge dışı, KDV dahil) yat sahibine ONY-24 ile SMS kodlu onaya gider.
  s.post('/dosya/:id/kesif-teklifi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { bolgeDisi?: number };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT dosya_no, dosya_niteligi, yazisma_dili, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.dosya_sorumlusu_ref !== o.kullanici && !(await rolVar(o.kullanici, TICARI))) return y.code(403).send({ hata: 'Keşif Teklifini Dosya Sorumlusu veya Muhasebe ve Finans Uzmanı gönderir.' });
    if (d.dosya_niteligi === 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Sigortalı dosyada yat sahibinden keşif onayı alınmasına gerek yoktur.' });
    if ((await b.db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-24' AND durum IN ('Bekliyor', 'Onaylandı') LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosyada Keşif Teklifi onayı bulunmaktadır.' });
    const t = (await b.db.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif ORDER BY (telefon IS NOT NULL OR eposta IS NOT NULL) DESC LIMIT 1`, [id])).rows[0];
    if (!t?.telefon && !t?.eposta) return y.code(409).send({ hata: 'Yat sahibinin iletişim bilgisi bulunamadı.' });
    const net = R2(await parametre(b.db, 'kesif_ucreti_eur') + (Number(g.bolgeDisi) > 0 ? Number(g.bolgeDisi) : 0));
    const kdv = (await kdvBelirle(b.db, id, 'Yat Sahibi')).durum === 'KDV istisnası' ? 0 : await parametre(b.db, 'kdv_orani');
    const dahil = R2(net * (1 + kdv / 100)); const dil = dilKod(d.yazisma_dili);
    const s0 = (await b.db.query(`SELECT metin FROM sablon_metni WHERE kod = 'ONY-24' AND dil = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [dil])).rows[0];
    if (!s0) return y.code(409).send({ hata: 'Keşif Teklifi onay metni yürürlükte değildir.' });
    const { kutular } = kutuAyikla(s0.metin);
    return islem(async (c) => {
      const r = await onayTalebiAc(c, { dosya: id, ony: 'ONY-24', dil, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, tutar: tutar(dahil, dil), amount: tutar(dahil, dil), 'bağlantı': b.webAdresi, link: b.webAdresi }, kutular: kutular.map((k, n) => ({ ad: k, zorunlu: n === 0 })), tutar: dahil, taraf: t.kimlik, kullanici: t.kullanici_ref, aliciAd: t.kisi_adi_soyadi, telefon: t.telefon, eposta: t.eposta, belgeAdi: 'Keşif Teklifi', nesneTuru: 'Dosya', nesneKimligi: id, hazirlayan: o.kullanici, webAdresi: b.webAdresi });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Teklifi Onaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { net, dahil }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: r.kimlik, tutar: dahil };
    });
  });

  // YG-864, YG-1487: sigortasız dosyada keşif ücreti Ödeme Talebi; bölge dışında ulaşım ve konaklama gerçek tutarla eklenir.
  s.post('/dosya/:id/kesif-ucreti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { bolgeDisi?: number; sonTarih?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await rolVar(o.kullanici, TICARI))) return y.code(403).send({ hata: 'Keşif Ücreti talebini Muhasebe ve Finans Uzmanı hazırlar.' });
    const d = (await b.db.query(`SELECT dosya_no, dosya_niteligi FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.dosya_niteligi === 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Sigortanın yaptırdığı keşif sigorta şirketine faturalanır.' });
    if (!g.sonTarih) return y.code(400).send({ hata: 'Son ödeme tarihini girmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM odeme_talebi WHERE dosya_ref = $1 AND tur = 'Keşif Ücreti' AND durum <> 'Reddedildi' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosyada Keşif Ücreti talebi bulunmaktadır.' });
    const tut = R2(await parametre(b.db, 'kesif_ucreti_eur') + (Number(g.bolgeDisi) > 0 ? Number(g.bolgeDisi) : 0));
    return islem(async (c) => {
      const r = (await odemeTalebiKayitEkle(c, { dosya_ref: id, tur: 'Keşif Ücreti', tutar_eur: tut, muhatap: 'Yat Sahibi', son_tarih: g.sonTarih, hazirlayan_ref: o.kullanici }, ['kimlik'])).rows[0];
      await kartAc(c, { tur: 'Ödeme Talebi', baslik: `${d.dosya_no} · Keşif Ücreti`, ozet: `${tutar(tut)} EUR`, hazirlayan: o.kullanici, zincir: await parasalZincir(c, ['Ticari İşler Direktörü'], await sonMakam(c, tut)), nesneTuru: 'Ödeme Talebi', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, tutar: tut };
    });
  });

  // YG-865: sigortanın yaptırdığı keşfin bedeli, teklif reddedilse de proformayla sigortaya faturalanır; tutar Ek-1 mutabakatındandır.
  s.post('/dosya/:id/kesif-faturasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tutar?: number };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await rolVar(o.kullanici, TICARI))) return y.code(403).send({ hata: 'Proformayı Muhasebe ve Finans Uzmanı hazırlar.' });
    const d = (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_niteligi, s.sigorta_hasar_dosya_no, e.tutar_eur::float ek1 FROM dosya d LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik LEFT JOIN sigorta_kesif_bedeli e ON lower(e.sigortaci_adi) = lower(trim(s.sigortaci_adi)) WHERE d.kimlik = $1`, [id])).rows[0];
    if (d.dosya_niteligi !== 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Bu dosya sigorta bağlantılı değildir.' });
    if (!d.sigorta_hasar_dosya_no) return y.code(409).send({ hata: 'Sigortaya fatura için Hasar dosya numarası bekleniyor.' });
    // YG-1487: Ek-1 mutabakatı varsa tutar kayıttan okunur; farklı tutar girilemez.
    if (d.ek1 && g.tutar !== undefined && Number(g.tutar) !== d.ek1) return y.code(409).send({ hata: `Ek-1 mutabakatındaki keşif bedeli ${tutar(d.ek1)} EUR'dur.` });
    if (d.ek1) g.tutar = d.ek1;
    if (!(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Keşif bedelini girmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM musteri_faturasi WHERE dosya_ref = $1 AND aciklama = 'Keşif Bedeli' AND durum <> 'Reddedildi'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu dosyada keşif bedeli proforması bulunmaktadır.' });
    const oran = await parametre(b.db, 'kdv_orani'); const s0 = await kdvBelirle(b.db, id, 'Sigorta Şirketi', new Date(), false); const h = kdvHesapla(Number(g.tutar), 0, oran, s0);
    return islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, 'OT');
      const r = (await musteriFaturasiKayitEkle(c, { proforma_no: no, dosya_ref: id, muhatap: 'Sigorta Şirketi', kdv_haric_eur: g.tutar, kdv_eur: h.kdv, toplam_eur: h.toplam, kdv_durumu: s0.durum, kdv_orani: oran, kdv_matrahi_eur: h.taban, tevkifat_orani: s0.tevkifat ? `${s0.tevkifat.pay}/${s0.tevkifat.payda}` : null, tevkifat_eur: h.tevkifat, aciklama: 'Keşif Bedeli', hazirlayan_ref: o.kullanici }, ['kimlik'])).rows[0];
      await kartAc(c, { tur: 'Proforma', baslik: `${no} · Keşif Bedeli Proforması`, ozet: `${tutar(Number(g.tutar))} EUR (KDV hariç)`, hazirlayan: o.kullanici, zincir: await parasalZincir(c, ['Ticari İşler Direktörü'], await sonMakam(c, Number(g.tutar))), nesneTuru: 'Fatura', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, proformaNo: no };
    });
  });

  // YG-894, YG-896: acil tedbir, keşif söküm-montaj ve bekleme bedelleri ayrı tutulur; sigorta ödemezse yat sahibine kendiliğinden aktarılır (BLD-30, FR-TIC-013).
  s.post('/dosya/:id/ayri-kalem', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; aciklama?: string; tutar?: number };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!AYRI_TURLER.includes(g.tur ?? '') || !g.aciklama?.trim() || !(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Tür, açıklama ve tutarı girmenizi rica ederiz.' });
    const r = await b.db.query(`INSERT INTO odeme_sorumlulugu_kalemi (dosya_ref, tur, aciklama, tutar_eur, giren_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [id, g.tur, g.aciklama.trim(), g.tutar, o.kullanici]);
    return { kimlik: r.rows[0].kimlik };
  });
  s.post('/ayri-kalem/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; sonTarih?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti FROM odeme_sorumlulugu_kalemi k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (!(await rolVar(o.kullanici, 'Dosya Sorumlusu'))) return y.code(403).send({ hata: 'Sigorta kararını Dosya Sorumlusu girer.' });
    if (k.durum !== 'Sigorta Kararı Bekleniyor') return y.code(409).send({ hata: 'Bu kalem sonuçlanmıştır.' });
    // DNT-73: karar yalnız karar bekleyen kaleme yazılır; eşzamanlı ikinci karar yat sahibine ikinci ödeme talebi açmaz.
    if (g.karar === 'Sigorta Öder') { if (!(await b.db.query(`UPDATE odeme_sorumlulugu_kalemi SET durum = 'Sigorta Öder' WHERE kimlik = $1 AND durum = 'Sigorta Kararı Bekleniyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu kalem sonuçlanmıştır.' }); return { durum: 'Sigorta Öder' }; }
    if (g.karar !== 'Sigorta Ödemez') return y.code(400).send({ hata: 'Sigorta kararını seçmenizi rica ederiz.' });
    if (!g.sonTarih) return y.code(400).send({ hata: 'Son ödeme tarihini girmenizi rica ederiz.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE odeme_sorumlulugu_kalemi SET durum = 'Yat Sahibine Aktarıldı' WHERE kimlik = $1 AND durum = 'Sigorta Kararı Bekleniyor'`, [id])).rowCount) throw Object.assign(new Error('Bu kalem sonuçlanmıştır.'), { statusCode: 409 });
      const t = (await odemeTalebiKayitEkle(c, { dosya_ref: k.dosya_ref, tur: TALEP_TURU[k.tur], tutar_eur: k.tutar_eur, muhatap: 'Yat Sahibi', son_tarih: g.sonTarih, durum: 'Gönderildi', hazirlayan_ref: o.kullanici }, ['kimlik'])).rows[0];
      await c.query(`UPDATE odeme_sorumlulugu_kalemi SET durum = 'Yat Sahibine Aktarıldı', odeme_talebi_ref = $2 WHERE kimlik = $1`, [id, t.kimlik]);
      await belgeUret(c, { tur: 'Ödeme Sorumluluğu', nesne: t.kimlik, dosya: k.dosya_ref });
      const yt = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [k.dosya_ref])).rows[0];
      if (yt && !k.vefat_isareti) await yatTarafinaYaz(c, { olay: `bld30:${t.kimlik}`, kod: 'BLD-30', dil: dilKod(k.yazisma_dili), konu: `${k.dosya_no} Ödeme Sorumluluğu Bildirimi`, telefon: yt.telefon, eposta: yt.eposta, alanlar: { 'Dosya No': k.dosya_no, 'File No': k.dosya_no, 'bağlantı': b.webAdresi, link: b.webAdresi } });
      if (k.vefat_isareti) await kartAc(c, { tur: 'Vefat Alacak Askısı', kategori: 'islem', baslik: `${k.dosya_no} · Ödeme Sorumluluğu Askıda`, sahipRol: await rolId(c, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref });
      return { durum: 'Yat Sahibine Aktarıldı', odemeTalebi: t.kimlik, sonTarih: gunAy(g.sonTarih!) };
    });
  });
}
