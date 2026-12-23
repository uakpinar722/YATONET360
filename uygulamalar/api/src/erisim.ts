import { bildir } from './bildirim.js';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { kapanisKaydet } from './kapanis.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { onayMakami, yetkiIkinciOnayGmyde, yetkiIkinciOnayMakami } from './makam.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { izinGerekli, kullaniciIzinleri } from './yetki.js';
import { oturumlariSonlandir } from './kimlik_arayuz.js';
import { istanbulYil } from './yat.js';

const UYGULAMA_SAAT = 24; // A33-1

/** YG-1643: sıra her yıl 0001'den başlar. */
export async function kayitNo(db: Pool | PoolClient, onEk: string): Promise<string> {
  const yil = istanbulYil();
  const { rows } = await db.query(
    `INSERT INTO kayit_sayaci (on_ek, yil, sayi) VALUES ($1,$2,1) ON CONFLICT (on_ek, yil) DO UPDATE SET sayi = kayit_sayaci.sayi + 1 RETURNING sayi`, [onEk, yil]);
  return `${onEk}-${yil}-${String(rows[0].sayi).padStart(4, '0')}`;
}

/** Onay sonucu erişim talebine işlenir; onayda Bilgi İşlem Uzmanına 24 saatlik uygulama işi düşer (A33-1). */
kapanisKaydet('Erişim Talebi', async (c, k, karar, yapan) => {
  const id = k.nesne_kimligi as string;
  if (karar === 'Onayla') {
    await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Teknik Atama', is_onayi_veren = $2, is_onayi_zamani = now() WHERE kimlik = $1`, [id, yapan]);
    const rol = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Bilgi İşlem Uzmanı'`)).rows[0].kimlik;
    await kartAc(c, { tur: 'Erişim Talebi Uygulama', baslik: `Uygulanacak Onaylı Talep · ${id}`, ozet: k.ozet ?? undefined, sahipRol: rol, sonZaman: new Date(Date.now() + UYGULAMA_SAAT * 3_600_000), nesneTuru: 'erisim_talebi', nesneKimligi: id });
  } else if (karar === 'Reddet') await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Reddedildi' WHERE kimlik = $1`, [id]);
  else if (karar === 'Gerekçeyle İade Et') await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'İade Edildi' WHERE kimlik = $1`, [id]);
  else if (karar === 'Yeniden Gönder') await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'İş Onayı' WHERE kimlik = $1`, [id]);
});

/**
 * DNT-19a (R01 §9): Bilgi İşlem Uzmanının uyguladığı onaylı erişim talebi ikinci onaydan sonra uygulanır; ikinci onay Ticari İşler Direktöründedir
 * (DNT-19d: iş onayını Direktör verdiyse ikinci onay Genel Müdür Yardımcısındadır). DNT-17 (R01 §8–§9): adımı Ticari İşler Direktörü yürütürken (vekâlet ya da ikiz görev; makam.ts yetkiIkinciOnayMakami)
 * ikinci onay Genel Müdür Yardımcısındadır. Onayda talep yeniden uygulamaya açılır ve uygulamayı isteyen kişi bilgilendirilir; retle talep kapanır,
 * uygulama işi de kapanır. Uygulamayı isteyen kişi, iade sonrası Geri Çek ile isteğini geri alırsa talep yeniden uygulamaya hazır olur (ikinci onay yeniden istenir).
 */
const IKINCI_ONAY = 'Erişim Talebi İkinci Onay';
kapanisKaydet(IKINCI_ONAY, async (c, k, karar, yapan) => {
  const id = k.nesne_kimligi as string;
  const t = (await c.query(`SELECT ikinci_onay_isteyen, talep_eden_ref FROM erisim_talebi WHERE kimlik = $1 AND talep_asamasi = 'İkinci Onay' FOR UPDATE`, [id])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Teknik Atama', ikinci_onay_veren = $2, ikinci_onay_zamani = now() WHERE kimlik = $1`, [id, yapan]);
    await bildir(c, { olay: `erisim-ikinci-onay:${id}`, kullanicilar: [t.ikinci_onay_isteyen], baslik: `İkinci Onay Verildi · ${id}`, ozet: 'Yetki değişikliğinin ikinci onayı verildi; talebi Erişim ve Rol sayfasından uygulayabilirsiniz.' });
  } else if (karar === 'Reddet' && yapan === t.ikinci_onay_isteyen) { // Geri Çek (iade sonrası, hazırlayan): talep uygulamaya döner
    await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Teknik Atama', ikinci_onay_isteyen = NULL WHERE kimlik = $1`, [id]);
  } else if (karar === 'Reddet') {
    await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Reddedildi' WHERE kimlik = $1`, [id]);
    await kartKapat(c, 'Erişim Talebi Uygulama', id, 'Reddedildi');
    await bildir(c, { olay: `erisim-ikinci-ret:${id}`, kullanicilar: [...new Set([t.ikinci_onay_isteyen, t.talep_eden_ref])], baslik: `Yetki Değişikliği Reddedildi · ${id}`, ozet: 'İkinci onay verilmedi; talep uygulanmadı.' });
  }
});

/** YG-1001: günlük iş hesabı ile yönetim hesabı ayrıdır; ayrıcalıklı rol yalnız ayrıcalıklı hesaba, ayrıcalıklı hesaba yalnız ayrıcalıklı rol verilir. */
export async function hesapAyrimEngeli(db: Pool | PoolClient, kullanici: string, rol: string): Promise<string | null> {
  const h = (await db.query(`SELECT ayricalikli_mi FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0];
  const r = (await db.query(`SELECT ayricalikli_rol FROM rol WHERE kimlik = $1`, [rol])).rows[0];
  if (!h || !r) return null;
  if (r.ayricalikli_rol && !h.ayricalikli_mi) return 'Yönetim (ayrıcalıklı) rolü günlük iş hesabına verilemez; kişinin ayrı yönetim hesabı açılmalıdır.';
  if (!r.ayricalikli_rol && h.ayricalikli_mi) return 'Yönetim hesabına günlük iş rolü verilemez; kişinin günlük iş hesabı kullanılmalıdır.';
  return null;
}

/** Erişim talebi kaydı ve onay kartı (rol makamı; kişisel veride veri sahibi birim). Erişimi kullanacak kişi kendi talebini onaylayamaz. */
export async function erisimTalebiAc(c: PoolClient, g: { talepEden: string; kullanici: string; rol: string; gerekce: string; kapsam: string; sureSonu: string; kisisel?: boolean; veriSahibi?: string | null; kullaniciAdi: string; rolAdi: string }): Promise<string> {
  const id = await kayitNo(c, 'ERS'); const kisisel = Boolean(g.kisisel);
  await c.query(`INSERT INTO erisim_talebi (kimlik, talep_eden_ref, kullanici_ref, rol_ref, is_gerekcesi, kapsam, sure_sonu, kisisel_veri, veri_sahibi_rol_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, g.talepEden, g.kullanici, g.rol, g.gerekce, g.kapsam, g.sureSonu, kisisel, kisisel ? g.veriSahibi : null]);
  const zincir = [await onayMakami(c, g.rol)]; if (kisisel && g.veriSahibi && !zincir.includes(g.veriSahibi)) zincir.push(g.veriSahibi);
  const kart = await kartAc(c, { tur: 'Erişim Talebi', baslik: `Erişim Talebi · ${id}`, ozet: `${g.kullaniciAdi} · ${g.rolAdi} · Bitiş: ${g.sureSonu.split('-').reverse().join('.')}${kisisel ? ' · Kişisel veri içerir' : ''} · ${g.gerekce}`, hazirlayan: g.talepEden, zincir, ayrik: [g.kullanici], nesneTuru: 'erisim_talebi', nesneKimligi: id });
  await c.query(`UPDATE erisim_talebi SET is_karti_ref = $2 WHERE kimlik = $1`, [id, kart]);
  return id;
}

export function erisimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const uygulayici = { preHandler: izinGerekli(b, 'erisim.uygula') };

  // Formda yalnız etkin LGM personeli ve iç roller listelenir; rol serbest metinle girilmez (YG-1008).
  s.get('/erisim/secenekler', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    const k = await b.db.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif' ORDER BY ad_soyad`);
    const r = await b.db.query(`SELECT kimlik, rol_adi, rol_sahibi_birim, ayricalikli_rol, kademe IN ('Müdür', 'Direktör') veri_sahibi FROM rol WHERE kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif' ORDER BY rol_adi`);
    // CEO 15.12.2026: talebin gideceği onay makamı düğmede yazılır
    for (const x of r.rows) x.onay_makami = await onayMakami(b.db, x.kimlik).then(async (m) => (await b.db.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [m])).rows[0]?.rol_adi ?? null).catch(() => null);
    return { kullanicilar: k.rows, roller: r.rows };
  });

  s.post('/erisim/talep', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    const { kullanici, rol, gerekce, kapsam, sureSonu, veriSahibi } = (i.body ?? {}) as Record<string, string | undefined>; const kisisel = (i.body as { kisiselVeri?: boolean } | undefined)?.kisiselVeri === true;
    if (!kullanici || !rol || !gerekce?.trim() || !kapsam?.trim() || !sureSonu) return y.code(400).send({ hata: 'Kullanıcı, rol, gerekçe, kapsam ve süre sonu zorunludur.' });
    // YG-1645: kişisel veri içeren erişimde verinin sahibi birimin (Müdür veya Direktör) onayı ayrıca alınır.
    if (kisisel && !(veriSahibi && (await b.db.query(`SELECT 1 FROM rol WHERE kimlik = $1 AND kademe IN ('Müdür', 'Direktör') AND kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif'`, [veriSahibi])).rowCount)) return y.code(400).send({ hata: 'Kişisel veri içeren erişimde veri sahibi birimi seçiniz.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sureSonu) || new Date(sureSonu) <= new Date()) return y.code(400).send({ hata: 'Süre sonu ileri bir tarih olmalıdır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const ku = await c.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif'`, [kullanici]);
      const ro = await c.query(`SELECT rol_adi FROM rol WHERE kimlik = $1 AND kullanici_gruplari = 'LGM İç Rolü' AND rol_durumu = 'Aktif'`, [rol]);
      if (!ku.rowCount || !ro.rowCount) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Kullanıcı veya rol geçersizdir.' }); }
      const id = await erisimTalebiAc(c, { talepEden: o.kullanici, kullanici, rol, gerekce: gerekce.trim(), kapsam: kapsam.trim(), sureSonu, kisisel, veriSahibi, kullaniciAdi: ku.rows[0].ad_soyad, rolAdi: ro.rows[0].rol_adi });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Erişim Talebi Açıldı', nesneTuru: 'erisim_talebi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/erisim/taleplerim', oturumlu, async (i) => {
    const { rows } = await b.db.query(
      `SELECT t.kimlik, t.talep_asamasi, t.sure_sonu::text, k.ad_soyad AS kullanici, r.rol_adi AS rol FROM erisim_talebi t JOIN kullanici_hesabi k ON k.kimlik = t.kullanici_ref JOIN rol r ON r.kimlik = t.rol_ref
        WHERE t.talep_eden_ref = $1 ORDER BY t.olusturma_zamani DESC LIMIT 50`, [i.oturum!.kullanici]);
    return rows;
  });

  s.get('/erisim/uygulanacak', uygulayici, async (i) => {
    const { rows } = await b.db.query(
      `SELECT t.kimlik, t.sure_sonu::text, t.kapsam, t.is_gerekcesi, k.ad_soyad AS kullanici, r.rol_adi AS rol, o.ad_soyad AS onaylayan, t.kullanici_ref = $1 AS kendi, t.talep_asamasi AS asama, g.ad_soyad AS ikinci_onaylayan, t.is_onayi_veren AS is_onayi_ref,
              (SELECT m2.rol_adi FROM is_karti c2 JOIN rol m2 ON m2.kimlik = c2.zincir[c2.kademe + 1] WHERE c2.tur = '${IKINCI_ONAY}' AND c2.nesne_kimligi = t.kimlik AND c2.durum IN ('Bekliyor', 'İade Edildi') ORDER BY c2.olusturma_zamani DESC LIMIT 1) AS ikinci_makam,
              (SELECT string_agg(m.rol_adi || ': ' || c.neden, '; ') FROM rol_atamasi a JOIN rol_cakisma c ON (c.rol_a = t.rol_ref AND c.rol_b = a.rol_ref) OR (c.rol_b = t.rol_ref AND c.rol_a = a.rol_ref) JOIN rol m ON m.kimlik = a.rol_ref WHERE a.kullanici_ref = t.kullanici_ref AND a.atama_durumu = 'Aktif') AS cakisma
         FROM erisim_talebi t JOIN kullanici_hesabi k ON k.kimlik = t.kullanici_ref JOIN rol r ON r.kimlik = t.rol_ref LEFT JOIN kullanici_hesabi o ON o.kimlik = t.is_onayi_veren LEFT JOIN kullanici_hesabi g ON g.kimlik = t.ikinci_onay_veren
        WHERE t.talep_asamasi IN ('Teknik Atama', 'İkinci Onay') ORDER BY t.is_onayi_zamani`, [i.oturum!.kullanici]);
    // DNT-19a, DNT-17: uygulama ikinci onaydan sonradır; makam Ticari İşler Direktörü, adımı Direktör yürütüyorsa Genel Müdür Yardımcısı (iş onayı kimlik alanı gösterilmez).
    // DNT-19d: Genel Müdür Yardımcısına gidişin nedeni ekranda ayrı yazılır: adımı Direktör yürütüyor ya da iş onayını Direktör verdi.
    const yurutme = await yetkiIkinciOnayGmyde(b.db, i.oturum!.kullanici);
    const l = [];
    for (const { is_onayi_ref, ...x } of rows) {
      const makam = x.ikinci_onaylayan ? null : await yetkiIkinciOnayMakami(b.db, i.oturum!.kullanici, is_onayi_ref);
      l.push({ ...x, ikinciOnayGerekir: Boolean(makam), ikinciOnayMakami: x.ikinci_makam ?? makam, ikinciOnayIsOnayindan: makam === 'Genel Müdür Yardımcısı' && !yurutme });
    }
    return l;
  });

  // A33-2: Uygula ve Kullanıcıya Bildir. YG-1008: talep eden, onaylayan ve atayan farklı kişi; kendi hesabına yetki yok. YG-1042: gerçek izin karşılaştırılır.
  s.post('/erisim/:id/uygula', uygulayici, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(`SELECT * FROM erisim_talebi WHERE kimlik = $1 FOR UPDATE`, [id]);
      const t = rows[0];
      const dur = async (kod: number, hata: string) => { await c.query('ROLLBACK'); return y.code(kod).send({ hata }); };
      if (!t) return dur(404, 'Kayıt bulunamadı.');
      if (t.talep_asamasi === 'İkinci Onay') return dur(409, 'Yetki değişikliğinin ikinci onayı beklenmektedir.');
      if (t.talep_asamasi !== 'Teknik Atama') return dur(409, 'Bu talep uygulamaya hazır değildir.');
      if (t.kullanici_ref === o.kullanici) return dur(403, 'Kendi hesabınıza yetki tanımlayamazsınız.');
      { const ae = await hesapAyrimEngeli(c, t.kullanici_ref, t.rol_ref); if (ae) return dur(409, ae); }
      // YG-1008, DNT-17: talep eden, iş onayını veren ve ikinci onayı veren kişi atamayı yapamaz.
      if (t.talep_eden_ref === o.kullanici || t.is_onayi_veren === o.kullanici || t.ikinci_onay_veren === o.kullanici) return dur(403, 'Talep eden veya onaylayan kişi atamayı yapamaz.');
      // DNT-19a (R01 §9): Bilgi İşlem Uzmanının yetki değişikliği Ticari İşler Direktörünün ikinci onayına gider (DNT-19d: iş onayını Direktör verdiyse Genel Müdür Yardımcısına).
      // DNT-17 (R01 §8–§9): adımı Ticari İşler Direktörü yürütüyorsa (vekâlet ya da ikiz görev) ikinci onay Genel Müdür Yardımcısındadır.
      const ikinciMakam = t.ikinci_onay_veren ? null : await yetkiIkinciOnayMakami(c, o.kullanici, t.is_onayi_veren);
      if (ikinciMakam) {
        const makamRol = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ikinciMakam])).rows[0].kimlik as string;
        const ad = (await c.query(`SELECT k.ad_soyad, r.rol_adi, to_char(t.sure_sonu, 'DD.MM.YYYY') bitis FROM erisim_talebi t JOIN kullanici_hesabi k ON k.kimlik = t.kullanici_ref JOIN rol r ON r.kimlik = t.rol_ref WHERE t.kimlik = $1`, [id])).rows[0];
        const cakisma = (await c.query(`SELECT 1 FROM rol_atamasi a JOIN rol_cakisma z ON (z.rol_a = $2 AND z.rol_b = a.rol_ref) OR (z.rol_b = $2 AND z.rol_a = a.rol_ref) WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' LIMIT 1`, [t.kullanici_ref, t.rol_ref])).rowCount;
        // Görev ayrılığı: uygulamayı isteyen (hazırlayan), talep eden, iş onayını veren ve yetkiyi alacak kişi ikinci onayı veremez; makamda başkası yoksa onay CEO'ya çıkar.
        const kart = await kartAc(c, { tur: IKINCI_ONAY, baslik: `Yetki Değişikliği İkinci Onayı · ${id}`, ozet: `${ad.ad_soyad} · ${ad.rol_adi} · Bitiş: ${ad.bitis}${cakisma ? ' · Çakışan rol var (risk kabulü uygulamada istenir)' : ''}${ikinciMakam !== 'Genel Müdür Yardımcısı' ? '' : (await yetkiIkinciOnayGmyde(c, o.kullanici)) ? ' · Bilgi İşlem Uzmanı adımını Ticari İşler Direktörü yürütüyor' : ' · İş onayını Ticari İşler Direktörü verdi'}`.slice(0, 300), hazirlayan: o.kullanici, zincir: [makamRol], ayrik: [t.talep_eden_ref, t.is_onayi_veren, t.kullanici_ref].filter(Boolean), nesneTuru: 'erisim_talebi', nesneKimligi: id });
        await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'İkinci Onay', ikinci_onay_isteyen = $2 WHERE kimlik = $1`, [id, o.kullanici]);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetki Değişikliği İkinci Onaya Gönderildi', nesneTuru: 'erisim_talebi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        // Görev ayrılığıyla makam üste çıktıysa (ör. Ticari İşler Direktörü talep eden ya da yetkiyi alan kişiyse) gerçek makam döner.
        const makam = (await c.query(`SELECT r.rol_adi FROM is_karti k JOIN rol r ON r.kimlik = k.zincir[1] WHERE k.kimlik = $1`, [kart])).rows[0]?.rol_adi ?? ikinciMakam;
        await c.query('COMMIT');
        return { ikinciOnay: true, makam };
      }
      // YG-1041: çakışan rol ancak sahipli, gerekçeli, telafi kontrollü ve yeniden inceleme tarihli risk kabulüyle atanır.
      if ((await c.query(`SELECT 1 FROM rol_atamasi a JOIN rol_cakisma z ON (z.rol_a = $2 AND z.rol_b = a.rol_ref) OR (z.rol_b = $2 AND z.rol_a = a.rol_ref) WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' LIMIT 1`, [t.kullanici_ref, t.rol_ref])).rowCount) {
        const rk = ((i.body ?? {}) as { riskKabulu?: { sahip?: string; gerekce?: string; telafi?: string; yenidenInceleme?: string } }).riskKabulu;
        if (!rk?.sahip?.trim() || !rk.gerekce?.trim() || !rk.telafi?.trim() || !rk.yenidenInceleme) return dur(409, 'Çakışan rol için risk kabulü zorunludur: sahip, gerekçe, telafi kontrolü ve yeniden inceleme tarihi.');
        await c.query(`INSERT INTO risk_kabulu (kullanici_ref, rol_ref, sahip_rol, gerekce, telafi_kontrolu, yeniden_inceleme, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [t.kullanici_ref, t.rol_ref, rk.sahip.trim(), rk.gerekce.trim(), rk.telafi.trim(), rk.yenidenInceleme, o.kullanici]);
      }
      await c.query(
        `INSERT INTO rol_atamasi (kullanici_ref, rol_ref, bitis_tarihi, atayan_ref, onaylayan_ref, erisim_talebi_ref, izin_dogrulandi) VALUES ($1,$2,$3,$4,$5,$6,false)
         ON CONFLICT (kullanici_ref, rol_ref, baslangic_tarihi) DO UPDATE SET bitis_tarihi = EXCLUDED.bitis_tarihi, atayan_ref = EXCLUDED.atayan_ref, onaylayan_ref = EXCLUDED.onaylayan_ref, erisim_talebi_ref = EXCLUDED.erisim_talebi_ref, atama_durumu = 'Aktif'`,
        [t.kullanici_ref, t.rol_ref, t.sure_sonu, o.kullanici, t.is_onayi_veren, id]);
      // Yeni yetki, açık oturumda değil yeniden doğrulanmış oturumda geçerli olsun (YG-1154).
      await (await import('./ikiz_gorev.js')).rolDevriIsle(c); // ROL-2: rolü ikiz görev / geçici vekille tutan atama kapandıysa devir görevi
      await oturumlariSonlandir(c, { kullanici: t.kullanici_ref }, 'Yetki değişikliği');
      await kartKapat(c, 'Erişim Talebi Uygulama', id);
      await c.query(`UPDATE erisim_talebi SET talep_asamasi = 'Bildirim', teknik_atama_zamani = now(), teknik_atayan = $2, kullanici_bildirim_zamani = now() WHERE kimlik = $1`, [id, o.kullanici]);
      const rolAdi = (await c.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [t.rol_ref])).rows[0].rol_adi;
      // YG-565: erişimin amacı, kapsamı, bitiş tarihi ve paylaşım kuralı kullanıcıya bildirilir.
      const et = (await c.query(`SELECT is_gerekcesi, kapsam, to_char(sure_sonu, 'DD.MM.YYYY') bitis FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0];
      const ozet = `Rol: ${rolAdi} · Amaç: ${et.is_gerekcesi} · Kapsam: ${et.kapsam} · Bitiş: ${et.bitis}. Erişim bilgileriniz kişiseldir; paylaşım kuralları ve yasakları için Portal Kullanım Koşulları geçerlidir.`;
      await bildir(c, { olay: `erisim-tanimlandi:${id}`, kullanicilar: [t.kullanici_ref, t.talep_eden_ref], baslik: `Erişim Tanımlandı · ${id}`, ozet });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Rol Atandı', nesneTuru: 'erisim_talebi', nesneKimligi: id, yeni: { kullanici: t.kullanici_ref, rol: t.rol_ref, bitis: t.sure_sonu, ikinciOnay: t.ikinci_onay_veren ?? undefined }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    // YG-1042: işlem sonrası gerçek yetki okunur ve onay kaydıyla karşılaştırılır: rol ataması, kullanıcı grubunun role uygunluğu, onaylı rolün
    // izinlerinin açılması ve onaylı rollerden gelmeyen yönetim, dışa aktarım veya ayrıcalıklı izin. Uyuşmazlıkta Bilgi İşlem Uzmanına görev açılır.
    const t = (await b.db.query(`SELECT kullanici_ref, rol_ref FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0];
    const gercek = await b.db.query(
      `SELECT 1 FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = $2 AND atama_durumu = 'Aktif' AND baslangic_tarihi <= current_date AND (bitis_tarihi IS NULL OR bitis_tarihi >= current_date)`, [t.kullanici_ref, t.rol_ref]);
    const ri = (await b.db.query(`SELECT r.rol_adi, r.kullanici_gruplari, r.ayricalikli_rol, h.kullanici_grubu FROM rol r, kullanici_hesabi h WHERE r.kimlik = $1 AND h.kimlik = $2`, [t.rol_ref, t.kullanici_ref])).rows[0];
    const beklenen = (await b.db.query(`SELECT izin FROM rol_izni WHERE rol_ref = $1`, [t.rol_ref])).rows.map((r) => r.izin as string);
    const onayli = new Set((await b.db.query(`SELECT z.izin FROM rol_izni z JOIN rol_atamasi a ON a.rol_ref = z.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'
      UNION SELECT z.izin FROM rol_izni z JOIN vekalet v ON v.rol_ref = z.rol_ref WHERE v.vekil_ref = $1 AND v.durum = 'Aktif'`, [t.kullanici_ref])).rows.map((r) => r.izin as string));
    const simdiki = await kullaniciIzinleri(b.db, t.kullanici_ref);
    const eksik = beklenen.filter((x) => !simdiki.includes(x));
    const dersBekliyor = Boolean(ri.ayricalikli_rol) && eksik.length > 0; // YG-942: ayrıcalıklı rolün izni zorunlu ders beyanına kadar kapalıdır
    const fazla = simdiki.filter((x) => !onayli.has(x) && /(yonet|yönet|disa|dışa|aktar|uretim|üretim|ayricalik|ayrıcalık)/i.test(x));
    const grupUyumlu = String(ri.kullanici_gruplari).split(/\s*[,;]\s*/).includes(ri.kullanici_grubu);
    const karsilastirma = { rolAtandi: Boolean(gercek.rowCount), grupUyumlu, eksikIzin: eksik, dersBekliyor, onaysizAyricalikliIzin: fazla };
    const dogru = Boolean(gercek.rowCount) && grupUyumlu && (eksik.length === 0 || dersBekliyor) && fazla.length === 0;
    await b.db.query(`UPDATE erisim_talebi SET izin_dogrulandi = $2, izin_karsilastirma = $3 WHERE kimlik = $1`, [id, dogru, JSON.stringify(karsilastirma)]);
    if (!dogru) await kartAc(b.db, { tur: 'Erişim İzin Uyuşmazlığı', kategori: 'islem', baslik: `İzin Uyuşmazlığı · ${id}`, ozet: `${ri.rol_adi}: ${[!karsilastirma.rolAtandi && 'rol ataması yok', !grupUyumlu && 'kullanıcı grubu role uygun değil', eksik.length && !dersBekliyor && `açılmayan izin: ${eksik.join(', ')}`, fazla.length && `onaysız izin: ${fazla.join(', ')}`].filter(Boolean).join(' · ')}`.slice(0, 300), oncelik: 'Yüksek', sahipRol: (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Bilgi İşlem Uzmanı'`)).rows[0]?.kimlik, nesneTuru: 'Erişim Talebi', nesneKimligi: id });
    await b.db.query(`UPDATE rol_atamasi SET izin_dogrulandi = $2 WHERE erisim_talebi_ref = $1`, [id, dogru]);
    return { izinDogrulandi: dogru, karsilastirma, izinler: simdiki };
  });
}
export { onayMakami };
