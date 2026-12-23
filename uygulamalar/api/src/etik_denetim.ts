import type { FastifyInstance, FastifyReply } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { kaliteVekiliMi, rolSahipleri, yalnizVekaletle } from './makam.js';
import { VEKIL_TABLOSU } from './vekalet.js';
import { sayac } from './sure.js';
import { UUID, anahtarla, istanbulYil } from './yat.js';
import { icDenetimBulguKayitEkle } from './ic_arayuz.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

const GMY = 'Genel Müdür Yardımcısı'; const MPM = 'Müşteri ve Paydaş Gelişim Uzmanı'; const IDM = 'Risk Uzmanı'; const CEO = 'CEO'; const ID = 'Risk Uzmanı';
const KATEGORI: Record<string, string> = { 'Yönlendirme Komisyonu': GMY, 'Etik Bildirim': GMY, 'Suistimal Şüphesi': GMY, 'Sosyal Medya': MPM, 'Doğrudan Müşteri Talebi': MPM };
const KARARLI = ['Yönlendirme Komisyonu', 'Etik Bildirim'];
const SINIF = ['Gözlem', 'Minör', 'Majör', 'Kritik'];
/** VKL-K1: kalite süreci kaydına CEO'nun görevlendireceği kişide olmayacak roller (K9C-K4R haric listesi; kalite süreçlerini denetlemeyen Kalite Uzmanı ve CEO'nun kendisi). */
const KALITE_GOREVLI_DISI = [...(VEKIL_TABLOSU['Risk Uzmanı']?.ceoGorevlendirir?.haric ?? []), 'Kalite Uzmanı', CEO];
export const KALITE_ENGEL = 'Bu kayıt kalite sürecine ilişkindir; Risk Uzmanına vekâlet eden Kalite Uzmanı işlem yapamaz. Kaydı CEO\'nun görevlendirdiği kişi yürütür.';
/** VKL-K1: engellenen denemede CEO bilgilendirilir (anahtar başına bir kez); CEO görevlendirmeyi İç Denetim bölümünden yapar. */
export async function kaliteEngeliBildir(db: Parameters<typeof rolSahipleri>[0], anahtar: string, baslik: string): Promise<void> {
  const cg = await rolId(db, CEO);
  await bildir(db, { olay: `kalite-sureci:${anahtar}`, kullanicilar: await rolSahipleri(db, cg), baslik: `${baslik} · Kalite Süreci İçin Görevlendirme Gerekiyor`, ozet: 'Risk Uzmanına vekâlet eden Kalite Uzmanı kalite süreci denetiminde işlem yapamaz; İç Denetim bölümünden bir kişi görevlendiriniz.', oncelik: 'Yüksek' });
}

kapanisKaydet('İç Denetim Raporu', async (c, k, karar) => {
  if (karar === 'Onayla') await c.query(`UPDATE ic_denetim SET durum = 'Sonuçlandı', kapanis_zamani = now() WHERE kimlik = $1 AND durum = 'Raporda'`, [k.nesne_kimligi]);
  else if (['Reddet', 'Gerekçeyle İade Et'].includes(karar)) await c.query(`UPDATE ic_denetim SET durum = 'Açık' WHERE kimlik = $1 AND durum = 'Raporda'`, [k.nesne_kimligi]);
});

/** YG-585, YG-587, YG-1068: tek modül; GMY bilgilenir, yat sahibine bildirime GMY karar verir. YG-1673–1682: iç denetim yalnız denetçi, Müdür ve CEO arasında kalır. */
export function etikDenetimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((r) => r.rol_adi as string);

  s.post('/etik-bildirim', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kategori?: string; aciklama?: string; dosya?: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const makam = anahtarla(KATEGORI, g.kategori); if (!makam || !g.aciklama?.trim() || (g.dosya && !UUID.test(g.dosya))) return y.code(400).send({ hata: 'Kategori ve açıklama zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const no = `ETK-${istanbulYil()}-${String(await sayac(c, 'etik_bildirim')).padStart(4, '0')}`; const ri = await rolId(c, makam);
      const r = (await c.query(`INSERT INTO etik_bildirim (bildirim_no, kategori, aciklama, dosya_ref, giren_ref, makam_rol_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [no, g.kategori, g.aciklama.trim(), g.dosya ?? null, o.kullanici, ri])).rows[0];
      await kartAc(c, { tur: 'Etik Bildirim', kategori: 'gorev', baslik: `${no} · ${g.kategori}`, oncelik: 'Yüksek', sahipRol: ri, nesneTuru: 'Etik Bildirim', nesneKimligi: r.kimlik });
      await bildir(c, { olay: `etik:${r.kimlik}`, kullanicilar: await rolSahipleri(c, ri), baslik: `${no} · ${g.kategori}`, oncelik: 'Yüksek' });
      await c.query('COMMIT');
      return { no };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
  s.get('/etik-bildirim', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici); const mk = [GMY, MPM].filter((x) => r.includes(x)); if (!mk.length) return yok(y);
    return (await b.db.query(`SELECT e.kimlik, e.bildirim_no, e.kategori, e.aciklama, e.durum, e.yat_sahibi_karari FROM etik_bildirim e JOIN rol x ON x.kimlik = e.makam_rol_ref WHERE x.rol_adi = ANY($1::text[]) ORDER BY e.durum = 'Kapalı', e.olusturma_zamani DESC LIMIT 200`, [mk])).rows;
  });
  s.post('/etik-bildirim/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; yatSahibi?: string };
    if (!UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.kategori, e.giren_ref, x.rol_adi FROM etik_bildirim e JOIN rol x ON x.kimlik = e.makam_rol_ref WHERE e.kimlik = $1`, [id])).rows[0];
    if (!e || !(await roller(o.kullanici)).includes(e.rol_adi) || e.giren_ref === o.kullanici) return yok(y);
    if (!g.sonuc?.trim() || (KARARLI.includes(e.kategori) && !['Bildirilsin', 'Bildirilmesin'].includes(g.yatSahibi ?? ''))) return y.code(400).send({ hata: 'Sonuç zorunludur; etik bildirimde yat sahibine bildirim kararı da verilir.' });
    const r = await b.db.query(`UPDATE etik_bildirim SET durum = 'Kapalı', sonuc = $2, yat_sahibi_karari = $3, karar_ref = $4, karar_zamani = now() WHERE kimlik = $1 AND durum = 'Açık'`, [id, g.sonuc.trim(), g.yatSahibi ?? null, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu kayıt kapanmıştır.' });
    await kartKapat(b.db, 'Etik Bildirim', id);
    return { tamam: true };
  });

  s.get('/ic-denetim', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await roller(o.kullanici); const tum = r.includes(IDM) || r.includes(CEO);
    // VKL-K1: CEO'nun görevlendirdiği kişi (rolü Risk Uzmanı olmayabilir) yalnız denetçisi olduğu kaydı görür; Risk Uzmanına vekâlet eden Kalite Uzmanı kalite süreci kayıtlarını görmez.
    const atanmis = Boolean((await b.db.query(`SELECT 1 FROM ic_denetim WHERE denetci_ref = $1 LIMIT 1`, [o.kullanici])).rowCount);
    if (!tum && !r.includes(ID) && !atanmis) return yok(y);
    const kv = await kaliteVekiliMi(b.db, o.kullanici);
    const l = (await b.db.query(`SELECT d.kimlik, d.denetim_no, d.surec, d.kapsam, d.durum, d.vekaleten, d.kalite_sureci, d.denetci_ref, d.erisim_bitis::text erisim_bitis, d.erisim_amaci, (SELECT json_agg(json_build_object('sinif', x.sinif, 'tanim', x.tanim) ORDER BY x.zaman) FROM ic_denetim_bulgu x WHERE x.denetim_ref = d.kimlik) bulgular FROM ic_denetim d WHERE ($1 OR d.denetci_ref = $2) AND NOT ($3 AND d.kalite_sureci) ORDER BY d.durum = 'Sonuçlandı', d.olusturma_zamani DESC LIMIT 100`, [tum, o.kullanici, kv])).rows;
    const denetciler = r.includes(IDM) ? (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND x.rol_adi = $1 ORDER BY h.ad_soyad`, [ID])).rows : [];
    // VKL-K1: CEO kalite süreci kaydına görevlendireceği kişiyi iç personelden seçer (Hukuk, Risk ve Uyum Direktörü, Kalite Uzmanı ve CEO hariç).
    const kaliteAdaylari = r.includes(CEO) ? (await b.db.query(`SELECT h.kimlik, h.ad_soyad FROM kullanici_hesabi h WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' AND ${onizlemeDegil('h.kimlik')}
        AND NOT EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($1::text[])) ORDER BY h.ad_soyad`, [KALITE_GOREVLI_DISI])).rows : [];
    return { acabilir: r.includes(ID) || r.includes(IDM), atayabilir: r.includes(IDM), kaliteAtayabilir: r.includes(CEO), kaliteVekili: kv, denetciler, kaliteAdaylari, ben: o.kullanici, denetimler: l };
  });
  // YG-1673: açılışta çıkar çatışması beyanı; son 12 ayda süreçte görev alan denetleyemez.
  s.post('/ic-denetim', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { surec?: string; kapsam?: string; cikarYok?: boolean; sonOnIkiAyGorevYok?: boolean; kaliteSureci?: boolean };
    const r = await roller(o.kullanici); if (!r.includes(ID) && !r.includes(IDM)) return yok(y);
    if (g.kaliteSureci === true && (await kaliteVekiliMi(b.db, o.kullanici))) { await kaliteEngeliBildir(b.db, `acilis:${o.kullanici}:${new Date().toISOString().slice(0, 10)}`, 'İç Denetim'); return y.code(403).send({ hata: KALITE_ENGEL }); } // VKL-K1
    if (!g.surec?.trim() || !g.kapsam?.trim() || g.cikarYok !== true) return y.code(400).send({ hata: 'Süreç, kapsam ve çıkar çatışması beyanı zorunludur.' });
    if (g.sonOnIkiAyGorevYok !== true) return y.code(409).send({ hata: 'Bağımsızlık gereği son 12 ayda görev aldığınız veya sorumlu olduğunuz sürecin başka bir denetçi tarafından denetlenmesini rica ederiz.' });
    const no = `DNT-${istanbulYil()}-${String(await sayac(b.db, 'ic_denetim')).padStart(4, '0')}`;
    // DNT-19b: R01 birleşmesinden (İç Denetçi ve İç Denetim Müdürü → Risk Uzmanı) kalan "her açılış vekâleten" hatası düzeltildi; kayıt yalnız açan kişi
    // Risk Uzmanı rolünü yürürlükteki vekâletle taşıyorsa (kendi ataması yok; makam.ts yalnizVekaletle) vekâleten sayılır.
    const vekaleten = await yalnizVekaletle(b.db, o.kullanici, IDM);
    const t = (await b.db.query(`INSERT INTO ic_denetim (denetim_no, surec, kapsam, denetci_ref, vekaleten, kalite_sureci) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [no, g.surec.trim(), g.kapsam.trim(), o.kullanici, vekaleten, g.kaliteSureci === true])).rows[0];
    return { kimlik: t.kimlik, no };
  });
  // VKL-K1: Risk Uzmanına vekâlet eden Kalite Uzmanı, denetçisi görünse de kalite süreci kaydında işlem yapamaz.
  const denetciMi = async (k: string, id: string) => {
    const d = (await b.db.query(`SELECT * FROM ic_denetim WHERE kimlik = $1 AND denetci_ref = $2 AND durum = 'Açık'`, [id, k])).rows[0];
    if (d?.kalite_sureci && (await kaliteVekiliMi(b.db, k))) { await kaliteEngeliBildir(b.db, d.kimlik, d.denetim_no); return undefined; }
    return d;
  };
  // YG-1679: Risk Uzmanı denetçiyi atar; erişim atamayla kendiliğinden açılır, bitiş tarihine kadar ve denetim açıkken sürer, salt okunurdur.
  s.post('/ic-denetim/:id/ata', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { denetci?: string; bitis?: string; amac?: string };
    if (!UUID.test(id)) return yok(y);
    const rr = await roller(o.kullanici);
    const d = (await b.db.query(`SELECT denetim_no, kalite_sureci FROM ic_denetim WHERE kimlik = $1 AND durum = 'Açık'`, [id])).rows[0]; if (!d) return yok(y);
    // VKL-K1: kalite süreci kaydında denetçiyi CEO görevlendirir (Risk Uzmanı kendi rolüyle de atayabilir); Risk Uzmanına vekâlet eden Kalite Uzmanı atayamaz.
    const ceoGorevlendirir = Boolean(d.kalite_sureci) && rr.includes(CEO);
    if (!ceoGorevlendirir && !rr.includes(IDM)) return yok(y);
    if (!ceoGorevlendirir && d.kalite_sureci && (await kaliteVekiliMi(b.db, o.kullanici))) { await kaliteEngeliBildir(b.db, id, d.denetim_no); return y.code(403).send({ hata: KALITE_ENGEL }); }
    const bugun = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    const enGec = new Date(Date.now() + 3 * 3_600_000 + 90 * 86_400_000).toISOString().slice(0, 10);
    if (!g.denetci || !/^\d{4}-\d{2}-\d{2}$/.test(g.bitis ?? '') || g.bitis! < bugun || g.bitis! > enGec || !g.amac?.trim()) return y.code(400).send({ hata: 'Denetçi, erişim bitiş tarihi (en çok 90 gün) ve denetim amacı zorunludur.' });
    if (ceoGorevlendirir) {
      const uygun = (await b.db.query(`SELECT 1 FROM kullanici_hesabi h WHERE h.kimlik = $1 AND h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif'
          AND NOT EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]))`, [g.denetci, KALITE_GOREVLI_DISI])).rowCount;
      if (!uygun) return y.code(400).send({ hata: 'Kalite süreci denetimine Hukuk, Risk ve Uyum Direktörü ve Kalite Uzmanı dışındaki iç personelden birini görevlendiriniz.' });
    } else if (!(await roller(g.denetci)).includes(ID)) return y.code(400).send({ hata: 'Seçilen kişi Risk Uzmanı değildir.' });
    else if (d.kalite_sureci && (await kaliteVekiliMi(b.db, g.denetci))) return y.code(400).send({ hata: KALITE_ENGEL });
    await b.db.query(`UPDATE ic_denetim SET denetci_ref = $2, erisim_bitis = $3, erisim_amaci = $4, atayan_ref = $5 WHERE kimlik = $1`, [id, g.denetci, g.bitis, g.amac.trim(), o.kullanici]);
    await bildir(b.db, { olay: `ic-denetim-ata:${id}:${g.denetci}:${g.bitis}`, kullanicilar: [g.denetci], baslik: `${d.denetim_no} · Denetçi Olarak Atandınız`, ozet: `Amaç: ${g.amac.trim()} · Erişim bitişi: ${g.bitis!.split('-').reverse().join('.')}` });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Denetçi Ataması', nesneTuru: 'İç Denetim', nesneKimligi: id, yeni: { denetci: g.denetci, bitis: g.bitis, amac: g.amac.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.get('/ic-denetim/:id/izler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = UUID.test(id) ? await denetciMi(o.kullanici, id) : null;
    const bugun = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    if (!d || (d.erisim_bitis && new Date(d.erisim_bitis).toISOString().slice(0, 10) < bugun)) return y.code(403).send({ hata: 'Denetim erişiminiz bulunmamaktadır veya süresi dolmuştur.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Denetim Erişimi', nesneTuru: 'İç Denetim', nesneKimligi: id, gerekce: d.erisim_amaci ?? d.kapsam, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return (await b.db.query(`SELECT d.olay_zamani, d.eylem, d.nesne_turu, d.sonuc, d.gerekce, k.ad_soyad aktor FROM denetim_izi d LEFT JOIN kullanici_hesabi k ON k.kimlik = d.aktor_ref ORDER BY d.kimlik DESC LIMIT 200`)).rows;
  });
  s.post('/ic-denetim/:id/bulgu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sinif?: string; tanim?: string; kosul?: string; olcut?: string; neden?: string; etki?: string; hedefTarih?: string };
    if (!UUID.test(id) || !(await denetciMi(o.kullanici, id))) return yok(y);
    if (!SINIF.includes(g.sinif ?? '') || !g.tanim?.trim()) return y.code(400).send({ hata: 'Sınıf ve tanım zorunludur.' });
    if (g.hedefTarih && !/^\d{4}-\d{2}-\d{2}$/.test(g.hedefTarih)) return y.code(400).send({ hata: 'Kapanış hedef tarihi geçersizdir.' });
    // YG-961 (GÖS-1): FR-UYG-005 bulgu alanları (koşul, ölçüt, neden, etki) ve kapanış hedef tarihi; Bulgu kanıt tamlığı ve Bulgu kapanış takibi göstergeleri bunlardan ölçülür.
    const t = (x?: string) => x?.trim() || null;
    await icDenetimBulguKayitEkle(b.db, { denetim_ref: id, sinif: g.sinif, tanim: g.tanim.trim(), kosul: t(g.kosul), olcut: t(g.olcut), neden: t(g.neden), etki: t(g.etki), hedef_tarih: g.hedefTarih || null }, []);
    return { tamam: true };
  });
  // YG-1675, YG-1681, YG-1682 (R01): Risk Uzmanı raporu doğrudan CEO'ya verir; GMY ve Risk Direktörü zincirde değildir.
  s.post('/ic-denetim/:id/rapor', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ozet?: string };
    if (!UUID.test(id)) return yok(y);
    const d = await denetciMi(o.kullanici, id); if (!d) return yok(y);
    if (!g.ozet?.trim()) return y.code(400).send({ hata: 'Rapor özeti zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // R01 (EKS6-T1 "uzmanlar onay vermez"), DNT-19b: İç Denetim Müdürü kademesi kalktı; Risk Uzmanı raporu doğrudan CEO'ya verir. Önceden her açılış
      // vekâleten yazıldığından zincir fiilen hep CEO idi; vekâlet bayrağı düzeltilince başka bir Risk Uzmanı ara kademe olmasın diye zincir açıkça CEO'dur.
      // VKL-K1: rapor Risk Uzmanına vekâlet eden Kalite Uzmanına gitmez (zincirde Risk Uzmanı kademesi yoktur).
      const cg = await rolId(c, CEO); const zincir = [cg];
      await c.query(`UPDATE ic_denetim SET durum = 'Raporda', rapor_ozeti = $2, rapor_zamani = now() WHERE kimlik = $1`, [id, g.ozet.trim()]); // YG-961: Taslak rapor süresi
      // YG-1672: denetim bitimi raporun sunulduğu andır; rapor 120 saat içinde CEO'ya sunulur (Süre Uyarılarında sayaçla görünür).
      await kartAc(c, { tur: 'İç Denetim Raporu', baslik: `${d.denetim_no} · İç Denetim Raporu`, ozet: d.vekaleten ? 'Vekâleten Yürütüldü' : undefined, hazirlayan: o.kullanici, zincir, sonZaman: new Date(Date.now() + 120 * 3_600_000), nesneTuru: 'İç Denetim', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İç Denetim Raporu', nesneTuru: 'İç Denetim', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
