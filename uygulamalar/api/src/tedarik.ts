import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { isoGunMu, tutar } from './metin.js';
import { altNumara, disNumara } from './sure.js';
import { parametre, parasalZincir, sonMakam } from './teklif.js';
import { sozlesmeEngeli } from './alacak.js';
import { muadilEngeli } from './firma_ek.js';
import { avansHesapla, avansTabani } from './ticari.js';
import { belgeUret } from './belge_uret.js';
import { UUID, sayiGirdi, istanbulBugun } from './yat.js';
import { R2 } from './para.js';
import { tedarikciFaturasiKayitEkle } from './odeme_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';


/** Statik 25: malzeme giriş kontrolünü dosyanın güncel Saha Koordinatörü veya Teknik Uzmanı yapar (kayıttaki kişi ekipten ayrılmışsa yetki yeniye geçer). */
export async function girisKontrolEkibi(db: Pool | PoolClient, dosya: string): Promise<string[]> {
  return (await db.query(`SELECT DISTINCT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Saha Koordinatörü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL`, [dosya])).rows.map((r) => r.kullanici_ref as string);
}

/** Statik 7: avans engelleri, avans görevi (avansGoreviAc) ve Avans Talebi ile aynı teklife bakar: son onaylı ana teklif; Ret kararlı, ek ve yerine geçen teklif sayılmaz. */
const AVANS_TEKLIFI = `SELECT t.kimlik FROM fiyat_teklifi t WHERE t.dosya_ref = d.kimlik AND t.statu = 'Karar' AND t.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü') AND t.ana_teklif_ref IS NULL ORDER BY t.karar_zamani DESC NULLS LAST LIMIT 1`;

/** YG-908: iş başı avansı gerekiyorsa tahsil edilmeden onarım iş emri aktif olmaz; hesap parça kuralıyla aynıdır. */
export async function isBasiAvansEngeli(db: Pool | PoolClient, dosya: string): Promise<string | null> {
  const d = (await db.query(`SELECT d.musteri_turu, d.oncelik, (${AVANS_TEKLIFI}) teklif FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (avansHesapla(d.musteri_turu, await avansTabani(db, d.teklif) /* AVN-1 A: sigortalı dosyada yalnız onaylanan kalemler */, d.oncelik === 'Kritik', await parametre(db, 'avans_orani'), await parametre(db, 'sigorta_avans_esik_eur')) === 0) return null;
  return (await db.query(`SELECT 1 FROM odeme_talebi WHERE dosya_ref = $1 AND tur = 'Avans' AND durum = 'Ödendi' LIMIT 1`, [dosya])).rowCount ? null : `İş başı avansı tahsil edilmeden iş emri başlatılamaz. ${await avansYolu(db, dosya, ['Avans'])}`;
}

export const AVANS_TAHSILAT_KARTI = 'Avans Tahsilatını Kaydet';
/**
 * T3-124: avans veya parça bedeli engelinde ne beklendiği ve kimin nereden yapacağı yazılır. Talep müşteriye gönderilmiş ve tahsilat bekleniyorsa Muhasebe ve
 * Finans Uzmanına (dosyanın ticari sorumlusu, yoksa rol) bir kez "Avans Tahsilatını Kaydet" kartı açılır; tahsilat talebi kapatınca kart kapanır (ticari.ts).
 */
async function avansYolu(db: Pool | PoolClient, dosya: string, turler: string[]): Promise<string> {
  const t = (await db.query(`SELECT o.kimlik, o.tur, o.durum, o.tutar_eur, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.ticari_sorumlu_ref, (SELECT coalesce(sum(x.tutar_eur), 0) FROM tahsilat x WHERE x.odeme_talebi_ref = o.kimlik) tahsil FROM odeme_talebi o JOIN dosya d ON d.kimlik = o.dosya_ref WHERE o.dosya_ref = $1 AND o.tur = ANY($2) AND o.durum <> 'Reddedildi' ORDER BY o.olusturma_zamani DESC LIMIT 1`, [dosya, turler])).rows[0];
  if (!t) return 'Avans talebi henüz açılmadı; Muhasebe ve Finans Uzmanı Bugün ekranındaki Avans Talebi Hazırla görevinden talebi hazırlar.';
  if (t.durum !== 'Gönderildi') return `${t.tur} talebi (${tutar(Number(t.tutar_eur))} EUR) ${t.durum === 'İç Onayda' ? 'iç onayda' : `"${t.durum}" durumunda`}; onaylanıp müşteriye gönderilince tahsilat beklenir.`;
  if (!(await db.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Bekliyor', 'İade Edildi')`, [AVANS_TAHSILAT_KARTI, String(t.kimlik)])).rowCount)
    await kartAc(db, { tur: AVANS_TAHSILAT_KARTI, kategori: 'gorev', baslik: `${t.dosya_no} · ${AVANS_TAHSILAT_KARTI}`, ozet: `${t.tur} talebi ${tutar(Number(t.tutar_eur))} EUR müşteriye gönderildi; ödeme gelince Ödeme ve Fatura bölümündeki Tahsilat formundan kaydediniz. İş başlaması tahsilatı bekliyor.`, oncelik: 'Yüksek', ...(t.ticari_sorumlu_ref ? { sahipKullanici: t.ticari_sorumlu_ref } : { sahipRol: await rolId(db, 'Muhasebe ve Finans Uzmanı') }), nesneTuru: 'Ödeme Talebi', nesneKimligi: String(t.kimlik) });
  return `${t.tur} talebi (${tutar(Number(t.tutar_eur))} EUR) müşteriye gönderildi, tahsilat bekleniyor${Number(t.tahsil) > 0 ? ` (tahsil edilen ${tutar(Number(t.tahsil))} EUR)` : ''}. Ödeme gelince Muhasebe ve Finans Uzmanı Ödeme ve Fatura bölümündeki Tahsilat formundan kaydeder; görevi Bugün ekranında açıldı.`;
}

/** YG-906: parça bedeli siparişten önce alınır; avans alınmayan dosyada aranmaz (sigorta eşik altı; acil ve kritikte sigorta ve kurumsal). */
export async function parcaOdemeEngeli(db: Pool | PoolClient, dosya: string): Promise<string | null> {
  const d = (await db.query(`SELECT d.musteri_turu, d.oncelik, (${AVANS_TEKLIFI}) teklif FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (avansHesapla(d.musteri_turu, await avansTabani(db, d.teklif) /* AVN-1 A: sigortalı dosyada yalnız onaylanan kalemler */, d.oncelik === 'Kritik', await parametre(db, 'avans_orani'), await parametre(db, 'sigorta_avans_esik_eur')) === 0) return null;
  return (await db.query(`SELECT 1 FROM odeme_talebi WHERE dosya_ref = $1 AND tur IN ('Parça', 'Avans') AND durum = 'Ödendi' LIMIT 1`, [dosya])).rowCount ? null : `Parça bedeli veya avans tahsil edilmeden sipariş verilemez. ${await avansYolu(db, dosya, ['Parça', 'Avans'])}`; // T3-124
}

/** Üçlü eşleştirme sonucu. Fazla teslim, miktar farkı ve fiyat farkı ayrı; fark varsa otomatik ödeme yok. */
export function eslestir(siparisMiktar: number, teslim: number, siparisTutar: number, fatura: number): { sonuc: string; miktarFarki: number; fiyatFarki: number } {
  const miktarFarki = Math.round((teslim - siparisMiktar) * 1000) / 1000; const fiyatFarki = R2(fatura - siparisTutar);
  return { sonuc: miktarFarki > 0 ? 'Fazla Teslim' : miktarFarki < 0 ? 'Miktar Farkı' : fiyatFarki !== 0 ? 'Fiyat Farkı' : 'Eşleşti', miktarFarki, fiyatFarki };
}

/** YG-823: teslim tarihinden 7 gün aşımda erken uyarı. */
export async function tedarikSureIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const t of (await db.query(`SELECT kimlik, siparis_no FROM tedarik_siparisi s WHERE s.statu IN ('Verildi', 'Kısmi Teslim') AND s.teslim_tarihi + 7 < $1::date AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'Tedarik Gecikmesi' AND k.nesne_kimligi = s.kimlik::text)`, [istanbulBugun(simdi)])).rows) {
    await kartAc(db, { tur: 'Tedarik Gecikmesi', kategori: 'islem', baslik: `${t.siparis_no} · Teslim 7 Gün Aştı`, oncelik: 'Yüksek', sahipRol: await rolId(db, 'Tedarik Uzmanı'), nesneTuru: 'Sipariş', nesneKimligi: t.kimlik }); n++;
  }
  // YG-869: sözleşmede süre yoksa varsayılan parametre: sipariş kabulü 48 saat, uygunsuzluğa ilk yanıt 48 saat, düzeltici plan 10 gün.
  const par = async (kod: string, v: number) => Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = $1`, [kod])).rows[0]?.deger ?? v);
  const [kabulSaat, yanitSaat, planGun] = [await par('tedarik_siparis_kabul_saat', 48), await par('tedarik_uygunsuzluk_ilk_yanit_saat', 48), await par('tedarik_duzeltici_plan_gun', 10)];
  const tdm = await rolId(db, 'Tedarik Uzmanı');
  const yoksa = (tur: string) => `NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = '${tur}' AND k.nesne_kimligi = x.kimlik::text)`;
  for (const t of (await db.query(`SELECT x.kimlik, x.siparis_no, x.hazirlayan_ref FROM tedarik_siparisi x WHERE x.statu = 'Verildi' AND x.tedarikci_kabul IS NULL AND x.verilme_zamani + make_interval(hours => $2::int) < $1 AND ${yoksa('Tedarikçi Sipariş Kabulü Gecikti')}`, [simdi, kabulSaat])).rows) {
    await kartAc(db, { tur: 'Tedarikçi Sipariş Kabulü Gecikti', kategori: 'gorev', baslik: `${t.siparis_no} · Tedarikçi ${kabulSaat} Saatte Kabul Etmedi`, ozet: 'Tedarikçiyle görüşünüz; gerekirse sipariş başka tedarikçiye yönlendirilir.', oncelik: 'Yüksek', sahipKullanici: t.hazirlayan_ref, nesneTuru: 'Sipariş', nesneKimligi: t.kimlik }); n++;
  }
  const tedarikci = `EXISTS (SELECT 1 FROM kurulus f WHERE f.kimlik = x.sorumlu_firma_ref AND 'Tedarikçi' = ANY(f.kayit_rolleri)) AND x.statu NOT IN ('Kapalı', 'Geçersiz')`;
  for (const u of (await db.query(`SELECT x.kimlik, x.uygunsuzluk_no FROM uygunsuzluk x WHERE ${tedarikci} AND x.firma_yaniti IS NULL AND x.olusturma_zamani + make_interval(hours => $2::int) < $1 AND ${yoksa('Tedarikçi Uygunsuzluk Yanıtı Gecikti')}`, [simdi, yanitSaat])).rows) {
    await kartAc(db, { tur: 'Tedarikçi Uygunsuzluk Yanıtı Gecikti', kategori: 'gorev', baslik: `${u.uygunsuzluk_no} · Tedarikçi ${yanitSaat} Saatte Yanıt Vermedi`, oncelik: 'Yüksek', sahipRol: tdm, nesneTuru: 'Uygunsuzluk', nesneKimligi: u.kimlik }); n++;
  }
  for (const u of (await db.query(`SELECT x.kimlik, x.uygunsuzluk_no FROM uygunsuzluk x WHERE ${tedarikci} AND x.olusturma_zamani + make_interval(days => $2::int) < $1 AND NOT EXISTS (SELECT 1 FROM kok_neden_analizi a JOIN duzeltici_faaliyet f ON f.kok_neden_ref = a.kimlik WHERE a.uygunsuzluk_ref = x.kimlik) AND ${yoksa('Tedarikçi Düzeltici Plan Gecikti')}`, [simdi, planGun])).rows) {
    await kartAc(db, { tur: 'Tedarikçi Düzeltici Plan Gecikti', kategori: 'gorev', baslik: `${u.uygunsuzluk_no} · Düzeltici Plan ${planGun} Günde Gelmedi`, oncelik: 'Yüksek', sahipRol: tdm, nesneTuru: 'Uygunsuzluk', nesneKimligi: u.kimlik }); n++;
  }
  return n;
}

kapanisKaydet('Tedarik Siparişi', async (c, k, karar) => {
  if (karar === 'Onayla') {
    const s = (await c.query(`UPDATE tedarik_siparisi s SET statu = 'Verildi', verilme_zamani = now() FROM kurulus k WHERE s.kimlik = $1 AND k.kimlik = s.kurulus_ref RETURNING s.siparis_no, s.dosya_ref, k.kurumsal_eposta`, [k.nesne_kimligi])).rows[0];
    // YG-1514: onaylanan sipariş PDF'i (YATONET 360 Onay Kaydı kutusuyla) tedarikçinin kurumsal adresine ekli gider.
    if (s) await belgeUret(c, { tur: 'Tedarik Siparişi', nesne: k.nesne_kimligi!, dosya: s.dosya_ref, gonder: s.kurumsal_eposta ? { olay: `siparis-pdf:${k.nesne_kimligi}`, eposta: s.kurumsal_eposta, konu: `Tedarik Siparişi: ${s.siparis_no}`, metin: `Tedarik Siparişi: ${s.siparis_no}` } : undefined });
  }
  else if (karar === 'Reddet') await c.query(`UPDATE tedarik_siparisi SET statu = 'İptal' WHERE kimlik = $1`, [k.nesne_kimligi]);
});

/** T3-149, YG-1589: dosyanın bekletme yerleri: iş emri olan firmalar, yatın bulunduğu ve iş emrindeki tesisler, sipariş tedarikçileri (LGM deposu yoktur). $1 dosya. */
const BEKLETME_YERLERI = `SELECT e.kurulus_ref r, 'Firma' tur FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti')
  UNION SELECT t.kurulus_ref, 'Tesis' FROM firma_tesisi t WHERE t.kimlik IN (SELECT d.bulundugu_tesis_ref FROM dosya d WHERE d.kimlik = $1 UNION SELECT e.tesis_ref FROM is_emri e WHERE e.dosya_ref = $1 AND e.statu NOT IN ('İptal', 'Yerine Geçti'))
  UNION SELECT s.kurulus_ref, 'Tedarikçi' FROM tedarik_siparisi s WHERE s.dosya_ref = $1 AND s.statu <> 'İptal'`;

export function tedarikYollari(s: FastifyInstance, b: Baglam) {
  // YG-1482 (A): iade edilemeyen ve müşteriye yansıtılmayacak parça kararı Ticari İşler Direktöründedir; karar sonrası tedarikçiye fatura düzenleme bildirimi teslim tarihine göre gider.
  s.post('/tedarik/siparis/:id/musteriye-yansitilmaz', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { gerekce?: string };
    if (!/^[0-9a-f-]{36}$/.test(id) || !(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Ticari İşler Direktörü' LIMIT 1`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Parçanın iade edilemeyip müşteriye yansıtılmama gerekçesini yazınız.' });
    if ((await b.db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = (SELECT dosya_ref FROM tedarik_siparisi WHERE kimlik = $1) AND baslik ILIKE '%iadesiz parça%' AND durum = 'Onaylandı' LIMIT 1`, [id])).rowCount)
      return y.code(409).send({ hata: 'Müşteri iadesiz parça onayı vermiştir; parça müşteri faturasına girer.' });
    const r = await b.db.query(`UPDATE tedarik_siparisi SET musteriye_yansitilmaz = true, yansitmama_gerekcesi = $2, yansitmama_karar_ref = $3, yansitmama_zamani = now() WHERE kimlik = $1 AND NOT musteriye_yansitilmaz AND statu <> 'İptal' RETURNING siparis_no`, [id, g.gerekce.trim(), o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Sipariş bulunamadı veya karar daha önce verilmiştir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İadesiz Parça Müşteriye Yansıtılmaz', nesneTuru: 'Tedarik Siparişi', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    const n = await (await import('./faturasiz.js')).faturasizIsIsle(b.db, { siparis: id });
    return { tamam: true, bildirim: n > 0 };
  });
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const tedarikSorumlusu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Tedarik Uzmanı'`, [k])).rowCount);

  // YG-823, YG-906: Tedarik Uzmanı hazırlar; T&O Direktörü teknik onay (TDR-1) → limite göre son makam.
  s.post('/dosya/:id/siparis', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tedarikci?: string; teklifRef?: string; kullanim?: string; teslimTarihi?: string; teslimYeri?: string; kismi?: boolean; olcut?: string; gerekce?: string; dil?: string; kalemler?: { muadilOrijinal?: string; tanim?: string; parcaNo?: string; miktar?: number; birim?: string; bedel?: number }[] };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await tedarikSorumlusu(o.kullanici))) return y.code(403).send({ hata: 'Siparişi Tedarik Uzmanı hazırlar.' });
    // T3-154: sistemdeki yanıtlanmış tedarikçi teklifi seçildiyse tedarikçi, teklif no ve kalemler tekliften gelir; kalem tanımı, birim bedeli ve miktarı teklifle tutmalıdır.
    { const talep = (i.body as { talep?: string }).talep;
      if (talep) {
        if (!UUID.test(talep)) return y.code(400).send({ hata: 'Tedarikçi teklifini listeden seçiniz.' });
        const tt = (await b.db.query(`SELECT talep_no, kurulus_ref, durum, gecerlilik::text FROM tedarikci_teklif_talebi WHERE kimlik = $1 AND dosya_ref = $2`, [talep, id])).rows[0];
        if (!tt || tt.durum !== 'Yanıtlandı') return y.code(409).send({ hata: 'Seçilen tedarikçi teklifi yanıtlanmış değildir.' });
        if (tt.gecerlilik && tt.gecerlilik < istanbulBugun()) return y.code(409).send({ hata: `${tt.talep_no} teklifinin geçerliliği dolmuştur; tedarikçiden yeni teklif isteyiniz.` });
        if (g.tedarikci && g.tedarikci !== tt.kurulus_ref) return y.code(409).send({ hata: 'Seçilen teklif başka tedarikçiye aittir.' });
        g.tedarikci = tt.kurulus_ref; g.teklifRef = tt.talep_no;
        const tk = (await b.db.query(`SELECT urun_tanimi, miktar, birim_fiyat_eur FROM tedarikci_teklif_kalemi WHERE talep_ref = $1`, [talep])).rows;
        const anahtar = (x: unknown) => String(x ?? '').trim().toLocaleLowerCase('tr');
        for (const [n, k] of (g.kalemler ?? []).entries()) {
          const e = tk.find((x) => anahtar(x.urun_tanimi) === anahtar(k.tanim));
          if (!e) return y.code(409).send({ hata: `${n + 1}. kalem (${k.tanim ?? ''}) seçilen teklifte yoktur.` });
          if (e.birim_fiyat_eur === null || R2(Number(e.birim_fiyat_eur)) !== R2(Number(k.bedel))) return y.code(409).send({ hata: `${n + 1}. kalemin birim bedeli teklifteki fiyatla (${e.birim_fiyat_eur === null ? 'fiyatsız' : tutar(Number(e.birim_fiyat_eur)) + ' EUR'}) aynı olmalıdır.` });
          if (Number(k.miktar) > Number(e.miktar)) return y.code(409).send({ hata: `${n + 1}. kalemin miktarı teklifteki miktarı aşamaz.` });
        }
      }
    }
    if (!g.tedarikci || !UUID.test(g.tedarikci) || !g.teklifRef?.trim() || !g.kullanim?.trim() || !g.teslimTarihi || !g.teslimYeri?.trim() || !g.olcut?.trim() || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Tedarikçi, teklif, kullanım yeri, teslim, kabul ölçütü ve seçim gerekçesi zorunludur.' });
    // T3-108: sipariş teslim tarihi takvimde geçerli bir gün ve bugün veya sonrası olmalıdır.
    if (!isoGunMu(g.teslimTarihi)) return y.code(400).send({ hata: 'Teslim Tarihini takvimden gün olarak seçiniz.' });
    if (g.teslimTarihi < istanbulBugun()) return y.code(400).send({ hata: 'Teslim Tarihi bugün veya sonrası olmalıdır; geçmiş tarihle sipariş verilemez.' });
    const kl = g.kalemler ?? [];
    const ks = (i.body as { kritikSinif?: string; belgeSartlari?: string }).kritikSinif || null; const bs = (i.body as { belgeSartlari?: string }).belgeSartlari?.trim() || null; // YG-1593
    if (ks && !['K1', 'K2', 'K3', 'K4'].includes(ks)) return y.code(400).send({ hata: 'Kritik sınıfı listeden seçiniz.' });
    if (!kl.length || kl.some((k) => !k.tanim?.trim() || !k.parcaNo?.trim() || !(Number(k.miktar) > 0) || !k.birim?.trim() || !(sayiGirdi(k.bedel) && Number(k.bedel) >= 0))) { const eksik = !kl.length ? ['En Az Bir Kalem'] : kl.flatMap((k, n) => [!k.tanim?.trim() && `${n + 1}. Kalem Tanımı`, !k.parcaNo?.trim() && `${n + 1}. Kalem Parça No`, !(Number(k.miktar) > 0) && `${n + 1}. Kalem Miktarı`, !k.birim?.trim() && `${n + 1}. Kalem Birimi`, !(sayiGirdi(k.bedel) && Number(k.bedel) >= 0) && `${n + 1}. Kalem Bedeli`].filter((x): x is string => Boolean(x))); return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    const f = (await b.db.query(`SELECT kayit_rolleri, kayit_asamasi, ag_statusu FROM kurulus WHERE kimlik = $1`, [g.tedarikci])).rows[0];
    if (!f || !f.kayit_rolleri?.includes('Tedarikçi')) return y.code(400).send({ hata: 'Kayıt tedarikçi değildir.' });
    if (f.ag_statusu !== 'Aktif' || !['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi)) return y.code(409).send({ hata: 'Sipariş için onaylı ve aktif bir tedarikçi seçmenizi rica ederiz.' });
    for (const m of kl) if (m.muadilOrijinal) { const me = await muadilEngeli(b.db, id, m.muadilOrijinal, m.parcaNo!, m.tanim!); if (me) return y.code(409).send({ hata: me }); } // YG-867
    const eng = await parcaOdemeEngeli(b.db, id) ?? await sozlesmeEngeli(b.db, g.tedarikci);
    if (eng) return y.code(409).send({ hata: eng });
    const matrah = R2(kl.reduce((a, k) => a + R2(Number(k.miktar) * Number(k.bedel)), 0)); const kdv = R2((matrah * await parametre(b.db, 'kdv_orani')) / 100);
    // YG-823: onaylı dosya bütçesi varsa sipariş, gerçekleşen ve açık taahhütle birlikte güncel bütçe + kalan risk rezervini aşamaz.
    // DNT-53: onay bekleyen siparişler de taahhüt sayılır; yoksa bütçeye ayrı ayrı sığan siparişler onaylanınca bütçeyi aşar.
    const butceEngeli = async (db: Pool | PoolClient) => { const bt = await (await import('./risk_rezervi.js')).dosyaButcesi(db, id);
      const bekleyen = Number((await db.query(`SELECT coalesce(sum(k.toplam_eur), 0) t FROM tedarik_siparisi_kalemi k JOIN tedarik_siparisi s ON s.kimlik = k.siparis_ref WHERE s.dosya_ref = $1 AND s.statu = 'Onay Bekliyor'`, [id])).rows[0].t);
      const tahmin = R2(bt.bitisTahmini + bekleyen + matrah);
      // T3-122: bütçe onaylı teklifin maliyet tarafıdır (onaylanan bütün kalemler, malzeme kalemleri dahil) ve risk rezervi payı; onaylı rezerv kullanımı sınırı daraltmaz
      // (önceden kullanılan rezerv sınırdan düşüyordu). İleti aşımı ve izlenecek yolu yazar.
      const sinir = R2(bt.guncelButce + bt.rezerv);
      if (bt.guncelButce > 0 && tahmin > sinir) return `Sipariş dosya bütçesini ${tutar(R2(tahmin - sinir))} EUR aşıyor: bütçe ${tutar(bt.guncelButce)} EUR (onaylı teklifin maliyeti, malzeme kalemleri dahil) ve risk rezervi ${tutar(bt.rezerv)} EUR; sipariş sonrası tahmini bitiş ${tutar(tahmin)} EUR. Malzeme onaylı teklifte yoksa ek kapsam için Ek Fiyat Teklifi gerekir; küçük aşımda Dosya Sorumlusu, Dosya sayfasındaki İç Bütçe ve Risk Rezervi bölümünden Oran Değişikliği talebi açar.`; return null; };
    { const be = await butceEngeli(b.db); if (be) return y.code(409).send({ hata: be }); }
    if (!(await (await import('./is_emri_bag.js')).isEmriGecerli(b.db, id, ((i.body ?? {}) as { isEmri?: string }).isEmri))) return y.code(400).send({ hata: 'İş emri bu dosyada bulunamadı veya geçerli değildir.' }); // YG-384
    return islem(async (c) => {
      // DNT-53: aynı dosyaya eşzamanlı siparişler sıraya girer; bütçe ve kümülatif tutar kilit altında yeniden hesaplanır.
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('tedarik-siparis:' || $1))`, [id]);
      { const be = await butceEngeli(c); if (be) throw Object.assign(new Error(be), { statusCode: 409 }); }
      const no = await disNumara(c, 'SP'); // YG-298: dosya kimliği tedarikçiye görünmez
      const r = (await c.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kismi_teslim_izni, kabul_olcutu, secim_gerekcesi, hazirlayan_ref, dil, kritik_sinif, belge_giris_sartlari) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING kimlik`, [no, id, g.tedarikci, g.teklifRef!.trim(), g.kullanim!.trim(), matrah, kdv, R2(matrah + kdv), g.teslimTarihi, g.teslimYeri!.trim(), Boolean(g.kismi), g.olcut!.trim(), g.gerekce!.trim(), o.kullanici, g.dil === 'İngilizce' ? 'İngilizce' : 'Türkçe', ks, bs])).rows[0];
      await (await import('./is_emri_bag.js')).isEmriBagla(c, 'tedarik_siparisi', r.kimlik, id, ((i.body ?? {}) as { isEmri?: string }).isEmri); // YG-384
      let n = 0;
      for (const k of kl) await c.query(`INSERT INTO tedarik_siparisi_kalemi (siparis_ref, satir_no, urun_tanimi, uretici_parca_no, miktar, birim, birim_bedel_eur, toplam_eur, muadil_orijinal_no) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [r.kimlik, ++n, k.tanim!.trim(), k.parcaNo!.trim(), k.miktar, k.birim!.trim(), k.bedel, R2(Number(k.miktar) * Number(k.bedel)), k.muadilOrijinal?.trim() || null]);
      // YG-868: teslim süresi 14 günü aşan parça uzun terminlidir; onay zincirinin sonuna GMY eklenir.
      const uzun = (new Date(g.teslimTarihi!).getTime() - Date.now()) / 86_400_000 > 14;
      if (uzun) await c.query(`UPDATE tedarik_siparisi SET uzun_terminli = true WHERE kimlik = $1`, [r.kimlik]);
      // YG-824: aynı dosyada aynı tedarikçiye bölünmüş sipariş kümülatif tutarla onaya gider.
      const kumulatif = Number((await c.query(`SELECT coalesce(sum(kdv_haric_eur), 0) t FROM tedarik_siparisi WHERE dosya_ref = $1 AND kurulus_ref = $2 AND statu <> 'İptal'`, [id, g.tedarikci])).rows[0].t);
      // SDL-M4 (CEO 31.12.2026, karar 105): kümülatif tutar tedarik_siparisi_tek_kademe_esik_eur (0707, 5.000,00 EUR) altındaysa tek kademe Ticari İşler Direktörü.
      const tekEsik = Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'tedarik_siparisi_tek_kademe_esik_eur'`)).rows[0]?.deger ?? 5000);
      const zn = kumulatif < tekEsik ? [await rolId(c, 'Ticari İşler Direktörü')] : await parasalZincir(c, ['Teknik ve Operasyon Direktörü'], await sonMakam(c, kumulatif));
      const gmy = await rolId(c, 'Genel Müdür Yardımcısı'); if (uzun && !zn.includes(gmy)) zn.push(gmy);
      await kartAc(c, { tur: 'Tedarik Siparişi', baslik: `${no} · Tedarik Siparişi${uzun ? ' · Uzun Terminli' : ''}`, ozet: `${tutar(matrah)} EUR`, hazirlayan: o.kullanici, zincir: zn, nesneTuru: 'Sipariş', nesneKimligi: r.kimlik });
      // T3-150: dosyanın bu Tedarik Uzmanına dağıtılmış "Malzeme Talebi" kartları (Teklif toplayıp sipariş hazırlayınız) sipariş hazırlanınca kapanır.
      { const fl = (await c.query(`SELECT f.kimlik::text k FROM tedarik_dagitim t JOIN form_kaydi f ON f.kimlik = t.form_ref WHERE f.dosya_ref = $1 AND t.sorumlu_ref = $2`, [id, o.kullanici])).rows.map((x) => x.k as string); if (fl.length) await kartlariKapat(c, { tur: 'Malzeme Talebi', nesne: fl, durum: ['Bekliyor'] }); }
      return { kimlik: r.kimlik, siparisNo: no, kdvHaric: matrah, toplam: R2(matrah + kdv), uzunTerminli: uzun };
    });
  });

  // YG-1592, YG-1593: sipariş onay kartında sistem kontrolleri; kartın sıradaki makamı veya Tedarik Uzmanı görür. Kontroller karar vermez, makama bilgi verir.
  s.get('/is/:id/siparis-kontrolleri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.nesne_kimligi, k.zincir, k.kademe, (SELECT x.rol_adi FROM rol x WHERE x.kimlik = k.zincir[array_length(k.zincir, 1)]) son_makam FROM is_karti k WHERE k.kimlik = $1 AND k.tur = 'Tedarik Siparişi'`, [id])).rows[0];
    if (!k) return yok(y);
    const yetkili = (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND (a.rol_ref = ANY($2::text[]) OR x.rol_adi IN ('Tedarik Uzmanı'))`, [o.kullanici, k.zincir])).rowCount;
    if (!yetkili) return yok(y);
    const s = (await b.db.query(`SELECT s.*, ku.ticari_unvan, ku.kayit_asamasi, ku.ag_statusu FROM tedarik_siparisi s JOIN kurulus ku ON ku.kimlik = s.kurulus_ref WHERE s.kimlik = $1`, [k.nesne_kimligi])).rows[0];
    if (!s) return yok(y);
    const yanit = (await b.db.query(`SELECT count(DISTINCT kurulus_ref)::int n FROM tedarikci_teklif_talebi WHERE dosya_ref = $1 AND durum = 'Yanıtlandı'`, [s.dosya_ref])).rows[0].n as number;
    const diger = (await b.db.query(`SELECT count(*)::int n, coalesce(sum(kdv_haric_eur), 0)::float t FROM tedarik_siparisi WHERE dosya_ref = $1 AND kurulus_ref = $2 AND kimlik <> $3 AND statu <> 'İptal'`, [s.dosya_ref, s.kurulus_ref, s.kimlik])).rows[0];
    const onaylayan = (await b.db.query(`SELECT 1 FROM is_karti_adim WHERE is_ref = $1 AND yapan_ref = $2`, [id, s.hazirlayan_ref])).rowCount;
    const kontroller = [
      { ad: 'Aynı Şartla Karşılaştırma', sonuc: yanit >= 2, aciklama: yanit >= 2 ? `${yanit} tedarikçiden yanıtlı teklif var.` : `Dosyada ${yanit} tedarikçiden yanıtlı teklif var; tek kaynak seçiminde gerekçeyi kontrol ediniz.` },
      { ad: 'Seçim Gerekçesi', sonuc: String(s.secim_gerekcesi ?? '').trim().length > 0, aciklama: String(s.secim_gerekcesi ?? '').trim() || 'Gerekçe yazılmamıştır.' },
      { ad: 'Onaylı Kaynak', sonuc: s.ag_statusu === 'Aktif' && ['Onaylı', 'Koşullu Onaylı'].includes(s.kayit_asamasi), aciklama: `${s.ticari_unvan} · ${s.kayit_asamasi} · ${s.ag_statusu}` },
      { ad: 'Eşik Altına Bölünmeme', sonuc: diger.n === 0, aciklama: diger.n === 0 ? 'Aynı dosyada bu tedarikçiye başka sipariş yoktur.' : `Aynı dosyada bu tedarikçiye ${diger.n} sipariş daha var (${tutar(diger.t)} EUR); onay makamı kümülatif tutarla belirlenmiştir.` },
      { ad: 'Görev Ayrılığı', sonuc: s.hazirlayan_ref !== o.kullanici && !onaylayan, aciklama: s.hazirlayan_ref === o.kullanici ? 'Siparişi siz hazırladınız; karar veremezsiniz.' : 'Hazırlayan onay zincirinde karar vermemiştir.' },
      // YG-1593: K3/K4 kritik kalemde belge (sertifika, uygunluk belgesi) ve giriş kontrolü şartları siparişte yazılı olmalıdır.
      { ad: 'Kalite ve Emniyet Kritik Belge ve Giriş Kontrolü Şartı', sonuc: Boolean(s.kritik_sinif) && (!['K3', 'K4'].includes(s.kritik_sinif) || String(s.belge_giris_sartlari ?? '').trim().length > 0), aciklama: !s.kritik_sinif ? 'Kritik sınıf girilmemiştir.' : ['K3', 'K4'].includes(s.kritik_sinif) ? (String(s.belge_giris_sartlari ?? '').trim() ? `${s.kritik_sinif}: ${s.belge_giris_sartlari}` : `${s.kritik_sinif} kalemde belge ve giriş kontrolü şartları siparişte yazılı değildir.`) : `${s.kritik_sinif}: ek belge şartı aranmaz.` },
    ];
    return { siparisNo: s.siparis_no, kdvHaric: Number(s.kdv_haric_eur), kritikSinif: s.kritik_sinif, sonMakam: k.son_makam, kontroller };
  });
  // YG-1590: yanıtlanmış tedarikçi teklifleri aynı şartla yan yana; KDV hariç toplam ve onay makamı (aynı tedarikçiye önceki siparişlerle kümülatif) sistemce. Satış fiyatı gösterilmez.
  s.get('/dosya/:id/teklif-karsilastirma', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const l = (await b.db.query(`SELECT t.kimlik, t.talep_no, t.kurulus_ref, t.gecerlilik::text, k.ticari_unvan, coalesce(sum(x.miktar * x.birim_fiyat_eur), 0)::float kdv_haric, max(x.teslim_suresi_gun)::int teslim_gun, count(*) FILTER (WHERE x.birim_fiyat_eur IS NULL)::int fiyatsiz
      FROM tedarikci_teklif_talebi t JOIN kurulus k ON k.kimlik = t.kurulus_ref JOIN tedarikci_teklif_kalemi x ON x.talep_ref = t.kimlik WHERE t.dosya_ref = $1 AND t.durum = 'Yanıtlandı' GROUP BY t.kimlik, k.ticari_unvan ORDER BY 6, 7`, [id])).rows;
    const enDusuk = l.filter((x) => !x.fiyatsiz).reduce((m, x) => Math.min(m, x.kdv_haric), Infinity);
    const sonuc = [];
    for (const x of l) {
      const onceki = Number((await b.db.query(`SELECT coalesce(sum(kdv_haric_eur), 0) t FROM tedarik_siparisi WHERE dosya_ref = $1 AND kurulus_ref = $2 AND statu <> 'İptal'`, [id, x.kurulus_ref])).rows[0].t);
      sonuc.push({ kimlik: x.kimlik, talepNo: x.talep_no, tedarikci: x.ticari_unvan, kdvHaric: R2(x.kdv_haric), teslimGun: x.teslim_gun, gecerlilik: x.gecerlilik, eksikFiyat: x.fiyatsiz > 0, enDusuk: !x.fiyatsiz && x.kdv_haric === enDusuk, onayMakami: await sonMakam(b.db, R2(onceki + x.kdv_haric)) });
    }
    return sonuc;
  });
  s.get('/dosya/:id/siparisler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const sp = (await b.db.query(`SELECT s.kimlik, s.siparis_no, s.statu, s.kdv_haric_eur, s.teslim_tarihi::text, k.ticari_unvan, s.tedarikci_kabul, s.tedarikci_red_gerekcesi, NOT EXISTS (SELECT 1 FROM kurulus_kullanici u WHERE u.kurulus_ref = s.kurulus_ref) AS portalsiz, (SELECT string_agg(f.fatura_no, ', ') FROM tedarikci_faturasi f WHERE f.siparis_ref = s.kimlik) AS faturalar FROM tedarik_siparisi s JOIN kurulus k ON k.kimlik = s.kurulus_ref WHERE s.dosya_ref = $1 ORDER BY s.olusturma_zamani`, [id])).rows;
    // Statik 22, 25: karar düğmesi kararı verebilecek kişiye görünür: dosyanın güncel Saha Koordinatörü veya Teknik Uzmanı; karantinadaki üründe Teknik ve Operasyon Direktörü de.
    const ekipte = (await girisKontrolEkibi(b.db, id)).includes(o.kullanici);
    const tod = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Teknik ve Operasyon Direktörü'`, [o.kullanici])).rowCount);
    const girisler = (await b.db.query(`SELECT m.kimlik, m.kayit_no, m.siparis_ref, m.miktar, m.lot_no, m.kabul_karari, m.kontrol_eden_ref = $2 AS benim FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE s.dosya_ref = $1 ORDER BY m.olusturma_zamani`, [id, o.kullanici])).rows
      .map((m) => ({ ...m, kararVerir: (!m.kabul_karari && (ekipte || m.benim)) || (m.kabul_karari === 'Karantina' && (ekipte || m.benim || tod)) }));
    // T3-132: giriş kaydında satır seçilir; kalan miktar kararı bekleyen girişler düşülerek gösterilir (giriş ucundaki sınırla aynı hesap).
    const kalemler = (await b.db.query(`SELECT k.siparis_ref, k.satir_no, k.urun_tanimi, k.uretici_parca_no, k.miktar, k.birim, greatest(k.miktar - k.teslim_alinan - coalesce((SELECT sum(m.miktar) FROM malzeme_giris_kabulu m WHERE m.siparis_ref = k.siparis_ref AND m.satir_no = k.satir_no AND (m.kabul_karari IS NULL OR m.kabul_karari = 'Karantina')), 0), 0) AS kalan FROM tedarik_siparisi_kalemi k JOIN tedarik_siparisi s ON s.kimlik = k.siparis_ref WHERE s.dosya_ref = $1 ORDER BY k.siparis_ref, k.satir_no`, [id])).rows;
    // T3-149, YG-1589: bütün firma ve tedarikçi listesi verilmez; yalnız dosyanın bekletme yerleri.
    const bekletmeYerleri = (await b.db.query(`SELECT DISTINCT ON (k.kimlik) k.kimlik, k.ticari_unvan, x.tur FROM kurulus k JOIN (${BEKLETME_YERLERI}) x ON x.r = k.kimlik ORDER BY k.kimlik, x.tur`, [id])).rows.sort((a, c) => String(a.ticari_unvan).localeCompare(String(c.ticari_unvan), 'tr'));
    return { siparisler: sp, girisler, kalemler, bekletmeYerleri, teslimAlir: ekipte }; // SDL-M4: kontrol ekibi teslimi tek düğmeyle alır
  });
  // T3-132: tedarikçinin kabul etmediği sipariş Tedarik Uzmanınca iptal edilir; açık ret ve gecikme kartları kapanır, yeni sipariş başka tedarikçiye hazırlanır.
  s.post('/siparis/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT siparis_no, dosya_ref, statu, tedarikci_kabul, tedarikci_red_gerekcesi FROM tedarik_siparisi WHERE kimlik = $1`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    if (!(await tedarikSorumlusu(o.kullanici))) return y.code(403).send({ hata: 'Siparişi Tedarik Uzmanı iptal eder.' });
    if (t.statu !== 'Verildi' || t.tedarikci_kabul !== 'Ret') return y.code(409).send({ hata: 'Yalnız tedarikçinin kabul etmediği sipariş iptal edilir.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE tedarik_siparisi SET statu = 'İptal' WHERE kimlik = $1 AND statu = 'Verildi' AND tedarikci_kabul = 'Ret'`, [id])).rowCount) throw Object.assign(new Error('Sipariş durumu değişmiştir; sayfayı yenileyiniz.'), { statusCode: 409 });
      await kartlariKapat(c, { tur: ['Sipariş Kabul Edilmedi', 'Tedarik Gecikmesi'], nesne: id, durum: ['Bekliyor'] });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sipariş İptali (Tedarikçi Kabul Etmedi)', nesneTuru: 'Tedarik Siparişi', nesneKimligi: id, gerekce: t.tedarikci_red_gerekcesi ?? undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true, siparisNo: t.siparis_no };
    });
  });
  // YG-404, YG-405, YG-1589: lotsuz kabul yok; bekletme yeri firma veya tedarikçi (LGM deposu yok); kontrol Saha Koordinatörü, yoksa Teknik Uzman.
  s.post('/siparis/:id/giris', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { satir?: number; miktar?: number; lot?: string; irsaliye?: string; bekletmeYeri?: string; sonKullanma?: string; karar?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT s.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM tedarik_siparisi s JOIN dosya d ON d.kimlik = s.dosya_ref WHERE s.kimlik = $1`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    // SDL-M4 (CEO 31.12.2026): teknik kontrol teslim alırken tek düğmeyle yapılır; dosyanın Saha Koordinatörü veya Teknik Uzmanı teslimi kaydedip aynı anda kabul eder (ayrı kontrol kartı açılmaz).
    const ekipte = (await girisKontrolEkibi(b.db, t.dosya_ref)).includes(o.kullanici);
    if (!(await tedarikSorumlusu(o.kullanici)) && !ekipte) return y.code(403).send({ hata: 'Giriş kaydını Tedarik Uzmanı ya da dosyanın Saha Koordinatörü veya Teknik Uzmanı yapar.' });
    const tekDugme = ekipte && (g.karar === 'Kabul' || g.karar === 'Koşullu Kabul');
    if (g.karar && !tekDugme) return y.code(400).send({ hata: 'Teslimde tek düğmeyle yalnız Kabul veya Koşullu Kabul verilir; diğer kararlar giriş kaydından sonra verilir.' });
    if (!['Verildi', 'Kısmi Teslim'].includes(t.statu)) return y.code(409).send({ hata: 'Sipariş verilmemiştir.' });
    // YG-1577: portal kullanıcısı olan tedarikçide giriş kabulden sonra yapılır; kullanıcısı olmayan tedarikçide Tedarik Uzmanı kayıt açar.
    if (t.tedarikci_kabul !== 'Kabul' && (await b.db.query(`SELECT 1 FROM kurulus_kullanici WHERE kurulus_ref = $1 LIMIT 1`, [t.kurulus_ref])).rowCount) return y.code(409).send({ hata: t.tedarikci_kabul === 'Ret' ? 'Tedarikçi siparişi kabul etmemiştir.' : 'Tedarikçinin sipariş kabulü bekleniyor.' });
    if (!g.lot?.trim()) return y.code(400).send({ hata: 'Kabul için malzemenin kaynağını ve lot numarasını yazmanızı rica ederiz.' });
    if (!g.irsaliye?.trim() || !g.bekletmeYeri || !UUID.test(g.bekletmeYeri) || !(Number(g.miktar) > 0)) return y.code(400).send({ hata: 'İrsaliye, miktar ve bekletme yeri zorunludur.' });
    // T3-149: bekletme yeri dosyanın bekletme yerlerinden biridir.
    if (!(await b.db.query(`SELECT 1 FROM (${BEKLETME_YERLERI}) x WHERE x.r = $2 LIMIT 1`, [t.dosya_ref, g.bekletmeYeri])).rowCount) return y.code(400).send({ hata: 'Bekletme yerini listeden seçiniz: dosyada çalışan firma, yatın bulunduğu tesis veya siparişin tedarikçisi.' });
    if (g.sonKullanma && !/^\d{4}-\d{2}-\d{2}$/.test(g.sonKullanma)) return y.code(400).send({ hata: 'Son kullanma tarihi geçersizdir.' }); // YG-1590
    const k = (await b.db.query(`SELECT miktar, teslim_alinan FROM tedarik_siparisi_kalemi WHERE siparis_ref = $1 AND satir_no = $2`, [id, g.satir])).rows[0];
    if (!k) return y.code(400).send({ hata: 'Satır bulunamadı.' });
    // DNT-32: kararı bekleyen (veya karantinadaki) girişler de sayılır; aksi hâlde iki giriş ayrı ayrı sınırda kalıp birlikte sipariş miktarını aşar.
    const bekleyen = Number((await b.db.query(`SELECT coalesce(sum(miktar), 0) n FROM malzeme_giris_kabulu WHERE siparis_ref = $1 AND satir_no = $2 AND (kabul_karari IS NULL OR kabul_karari = 'Karantina')`, [id, g.satir])).rows[0].n);
    if (Number(k.teslim_alinan) + bekleyen + Number(g.miktar) > Number(k.miktar)) return y.code(409).send({ hata: 'Fazla teslim yetkili değişiklik gerektirir.' });
    const saha = (await b.db.query(`SELECT kullanici_ref, rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Saha Koordinatörü', 'Teknik Uzman') AND bitis_zamani IS NULL ORDER BY CASE rol WHEN 'Saha Koordinatörü' THEN 0 ELSE 1 END LIMIT 1`, [t.dosya_ref])).rows[0];
    if (!saha) return y.code(409).send({ hata: 'Dosyada teknik kontrol sorumlusu yoktur.' });
    return islem(async (c) => {
      const no = await altNumara(c, t.dosya_no, 'MG');
      const r = (await c.query(`INSERT INTO malzeme_giris_kabulu (kayit_no, siparis_ref, satir_no, miktar, lot_no, irsaliye_no, bekletme_yeri_ref, kontrol_eden_ref, hazirlayan_ref, son_kullanma) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [no, id, g.satir, g.miktar, g.lot!.trim(), g.irsaliye!.trim(), g.bekletmeYeri, saha.kullanici_ref, o.kullanici, g.sonKullanma || null])).rows[0];
      if (tekDugme) { // SDL-M4: teslim ve teknik kontrol tek düğmede; karar ucundaki kabul kuralı aynen (fazla teslim yok, durum güncellenir)
        await c.query(`UPDATE malzeme_giris_kabulu SET kabul_karari = $2, onay_zamani = now(), kontrol_eden_ref = $3 WHERE kimlik = $1`, [r.kimlik, g.karar, o.kullanici]);
        if (!(await c.query(`UPDATE tedarik_siparisi_kalemi SET teslim_alinan = teslim_alinan + $3 WHERE siparis_ref = $1 AND satir_no = $2 AND teslim_alinan + $3 <= miktar`, [id, g.satir, g.miktar])).rowCount) throw Object.assign(new Error('Fazla teslim yetkili değişiklik gerektirir.'), { statusCode: 409 });
        const kalan = (await c.query(`SELECT 1 FROM tedarik_siparisi_kalemi WHERE siparis_ref = $1 AND teslim_alinan < miktar LIMIT 1`, [id])).rowCount;
        await c.query(`UPDATE tedarik_siparisi SET statu = $2 WHERE kimlik = $1`, [id, kalan ? 'Kısmi Teslim' : 'Teslim Alındı']);
        if (!kalan) await (await import('./faturasiz.js')).faturasizIsIsle(c, { siparis: id });
        return { kimlik: r.kimlik, kayitNo: no, karar: g.karar };
      }
      await kartAc(c, { tur: 'Malzeme Kontrolü', kategori: 'islem', baslik: `${no} · Malzeme Teknik Kontrolü`, sahipKullanici: saha.kullanici_ref, nesneTuru: 'Malzeme', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik, kayitNo: no, gonderilen: saha.rol };
    });
  });
  s.post('/malzeme-giris/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { karar } = (i.body ?? {}) as { karar?: string };
    if (!UUID.test(id)) return yok(y);
    const m = (await b.db.query(`SELECT * FROM malzeme_giris_kabulu WHERE kimlik = $1`, [id])).rows[0];
    if (!m) return yok(y);
    // YG-1593: karantinadaki ürün için nihai kararı (10 gün içinde) kontrol eden veya Teknik ve Operasyon Direktörü verir.
    const karantinada = m.kabul_karari === 'Karantina';
    const tmy = karantinada && (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Teknik ve Operasyon Direktörü'`, [o.kullanici])).rowCount;
    // Statik 25: kayıttaki kişi ya da dosyanın güncel Saha Koordinatörü veya Teknik Uzmanı karar verir; karar veren kontrol eden olarak yazılır.
    const dosyaRef = (await b.db.query(`SELECT dosya_ref FROM tedarik_siparisi WHERE kimlik = $1`, [m.siparis_ref])).rows[0]?.dosya_ref as string | undefined;
    const guncel = dosyaRef ? (await girisKontrolEkibi(b.db, dosyaRef)).includes(o.kullanici) : false;
    if (m.kontrol_eden_ref !== o.kullanici && !guncel && !tmy) return y.code(403).send({ hata: 'Kontrolü dosyanın Saha Koordinatörü veya Teknik Uzmanı yapar.' });
    if (m.kabul_karari && !karantinada) return y.code(409).send({ hata: 'Karar verilmiştir.' });
    if (karantinada && karar === 'Karantina') return y.code(409).send({ hata: 'Ürün zaten karantinadadır; kabul, ret veya iade kararı veriniz.' });
    if (!['Kabul', 'Koşullu Kabul', 'Karantina', 'Ret', 'İade Edildi'].includes(karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
    return islem(async (c) => {
      // DNT-32: karar yalnız okunan durumdan verilir; eşzamanlı ikinci karar teslim alınan miktarı iki kez artırmaz.
      if (!(await c.query(`UPDATE malzeme_giris_kabulu SET kabul_karari = $2, onay_zamani = now(), kontrol_eden_ref = CASE WHEN $4 THEN $5 ELSE kontrol_eden_ref END WHERE kimlik = $1 AND kabul_karari IS NOT DISTINCT FROM $3`, [id, karar, m.kabul_karari, guncel && m.kontrol_eden_ref !== o.kullanici, o.kullanici])).rowCount) throw Object.assign(new Error('Karar verilmiştir.'), { statusCode: 409 });
      if (karar === 'Karantina') { const { kartAc } = await import('./is_motoru.js'); const { rolId } = await import('./ihbar.js'); const sp = (await c.query(`SELECT siparis_no FROM tedarik_siparisi WHERE kimlik = $1`, [m.siparis_ref])).rows[0]?.siparis_no ?? '';
        await kartAc(c, { tur: 'Karantina Kararı', kategori: 'gorev', baslik: `${sp} · Karantinadaki Ürün Kararı`, ozet: 'Karantinadaki ürün için 10 gün içinde kabul, ret veya iade kararı veriniz.', oncelik: 'Yüksek', sahipRol: await rolId(c, 'Teknik ve Operasyon Direktörü'), sonZaman: new Date(Date.now() + 10 * 86_400_000), nesneTuru: 'Malzeme Giriş', nesneKimligi: id }); }
      else if (karantinada) await kartKapat(c, 'Karantina Kararı', id);
      await kartKapat(c, 'Malzeme Kontrolü', id); // DNT-119: teknik kontrol kartı karar verilince kapanır; önceden Bugün ekranında açık kalıyordu
      if (karar === 'Kabul' || karar === 'Koşullu Kabul') {
        if (!(await c.query(`UPDATE tedarik_siparisi_kalemi SET teslim_alinan = teslim_alinan + $3 WHERE siparis_ref = $1 AND satir_no = $2 AND teslim_alinan + $3 <= miktar`, [m.siparis_ref, m.satir_no, m.miktar])).rowCount) throw Object.assign(new Error('Fazla teslim yetkili değişiklik gerektirir.'), { statusCode: 409 }); // DNT-32
        const kalan = (await c.query(`SELECT 1 FROM tedarik_siparisi_kalemi WHERE siparis_ref = $1 AND teslim_alinan < miktar LIMIT 1`, [m.siparis_ref])).rowCount;
        await c.query(`UPDATE tedarik_siparisi SET statu = $2 WHERE kimlik = $1`, [m.siparis_ref, kalan ? 'Kısmi Teslim' : 'Teslim Alındı']);
        if (!kalan) await (await import('./faturasiz.js')).faturasizIsIsle(c, { siparis: m.siparis_ref }); // YG-1482: iadesiz veya iptal dosyada parça teslim günü
      }
      return { karar, uygunsuzlukGerekli: karar === 'Karantina' || karar === 'Ret' };
    });
  });
  // DNT-Ö4 (CEO 17.12.2026): portal kullanıcısı olmayan tedarikçinin faturasını Tedarik Uzmanı belgesiyle girer; portallı tedarikçi kendisi girer.
  s.post('/siparis/:id/tedarikci-faturasi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { no?: string; tarih?: string; tutar?: number; belge?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT kimlik, siparis_no, dosya_ref, kurulus_ref, statu FROM tedarik_siparisi WHERE kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Tedarik Uzmanı'`, [o.kullanici])).rowCount)
      return (await dosyaErisimi(b.db, o.kullanici, t.dosya_ref)) ? y.code(403).send({ hata: 'Portalsız tedarikçinin faturasını Tedarik Uzmanı girer.' }) : yok(y);
    if (!['Verildi', 'Kısmi Teslim', 'Teslim Alındı'].includes(t.statu)) return y.code(409).send({ hata: 'Fatura verilmiş siparişe girilir.' });
    if ((await b.db.query(`SELECT 1 FROM kurulus_kullanici WHERE kurulus_ref = $1 LIMIT 1`, [t.kurulus_ref])).rowCount) return y.code(409).send({ hata: 'Tedarikçinin portal kullanıcısı vardır; faturayı tedarikçi portaldan girer.' });
    if (!g.no?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(g.tarih ?? '') || !(sayiGirdi(g.tutar) && Number(g.tutar) > 0) || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Fatura no, tarih, KDV hariç tutar ve fatura belgesi zorunludur.' });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2::text AND imha_zamani IS NULL`, [g.belge, t.dosya_ref])).rowCount) return y.code(400).send({ hata: 'Fatura belgesini dosyaya yükleyip seçiniz.' });
    if ((await b.db.query(`SELECT 1 FROM tedarikci_faturasi WHERE kurulus_ref = $1 AND fatura_no = $2`, [t.kurulus_ref, g.no.trim()])).rowCount) return y.code(409).send({ hata: 'Bu fatura numarası kayıtlıdır.' });
    const r = (await tedarikciFaturasiKayitEkle(b.db, { siparis_ref: id, kurulus_ref: t.kurulus_ref, fatura_no: g.no.trim(), tarih: g.tarih, tutar_eur: R2(Number(g.tutar)), belge_ref: g.belge, giren_ref: o.kullanici }, ['kimlik'])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Tedarikçi Faturası Girildi (Portalsız Tedarikçi)', nesneTuru: 'Sipariş', nesneKimligi: id, yeni: { no: g.no.trim(), tutar: Number(g.tutar) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik };
  });
  // Üçlü eşleştirme: sipariş, teslim, fatura; fark varsa ödeme planlanmaz. Aynı fatura no + tutar + cari mükerrer.
  const ESLESTIREN = ['Muhasebe ve Finans Uzmanı', 'Tedarik Uzmanı'];
  s.post('/siparis/:id/eslestirme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { no?: string; tarih?: string; tutar?: number };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT * FROM tedarik_siparisi WHERE kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    // TED-1 (CEO 10.12.2026): üçlü eşleştirmeyi Muhasebe ve Finans rolleri ve Tedarik Uzmanı kaydeder; bu roller dosya ekibinde olmasa da siparişi eşleştirir.
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2)`, [o.kullanici, ESLESTIREN])).rowCount)
      return (await dosyaErisimi(b.db, o.kullanici, t.dosya_ref)) ? y.code(403).send({ hata: 'Fatura eşleştirmesini Muhasebe ve Finans veya Tedarik Uzmanı kaydeder.' }) : yok(y);
    if (!g.no?.trim() || !g.tarih || !(Number(g.tutar) > 0)) return y.code(400).send({ hata: 'Fatura no, tarih ve tutar zorunludur.' });
    // DNT-151: ödeme tedarikçinin portala girdiği fatura tutarıyla yapılır; eşleştirmede yazılan tutar ondan farklıysa eşleşme kaydedilmez.
    const tf = (await b.db.query(`SELECT tutar_eur FROM tedarikci_faturasi WHERE siparis_ref = $1 AND fatura_no = $2`, [id, g.no.trim()])).rows[0];
    if (tf && R2(Number(tf.tutar_eur)) !== R2(Number(g.tutar))) return y.code(409).send({ hata: `Yazılan tutar, tedarikçinin girdiği fatura tutarıyla (${tutar(Number(tf.tutar_eur))} EUR) aynı değildir.` });
    const once = (await b.db.query(`SELECT kimlik, siparis_ref, sonuc FROM uclu_eslestirme WHERE kurulus_ref = $1 AND fatura_no = $2 AND fatura_tutari = $3`, [t.kurulus_ref, g.no.trim(), g.tutar])).rows[0];
    // DNT-151: kısmi teslimde "Miktar Farkı" çıkan fatura teslim tamamlanınca yeniden eşleştirilir; mükerrerlik yalnız eşleşmiş veya başka siparişteki faturada sayılır.
    if (once && (once.sonuc === 'Eşleşti' || once.siparis_ref !== id)) return y.code(409).send({ hata: 'Bu fatura kayıtlıdır; mükerrer ödeme engellendi.' });
    const m = (await b.db.query(`SELECT sum(miktar) m, sum(teslim_alinan) t FROM tedarik_siparisi_kalemi WHERE siparis_ref = $1`, [id])).rows[0];
    const r = eslestir(Number(m.m), Number(m.t), Number(t.kdv_haric_eur), Number(g.tutar));
    if (once) await b.db.query(`UPDATE uclu_eslestirme SET fatura_tarihi = $2, miktar_farki = $3, fiyat_farki = $4, sonuc = $5, kontrol_eden_ref = $6, olusturma_zamani = now() WHERE kimlik = $1 AND sonuc <> 'Eşleşti'`, [once.kimlik, g.tarih, r.miktarFarki, r.fiyatFarki, r.sonuc, o.kullanici]);
    else await b.db.query(`INSERT INTO uclu_eslestirme (siparis_ref, kurulus_ref, fatura_no, fatura_tarihi, fatura_tutari, miktar_farki, fiyat_farki, sonuc, kontrol_eden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, t.kurulus_ref, g.no.trim(), g.tarih, g.tutar, r.miktarFarki, r.fiyatFarki, r.sonuc, o.kullanici]);
    return r;
  });
}
