import { bilgiBelgesiMi, BILGI_HATA } from './belge_kural.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy, metinGetir, tutar } from './metin.js';
import { belgeUret } from './belge_uret.js';
import { gonderimIsleyici, sigortayaHazirla } from './sigorta_gonderim.js';
import { onaySonucKaydet, onayTalebiAc } from './onay.js';
import { altNumara } from './sure.js';
import { sureUzatimiUygula } from './sure_uzatim.js';
import { firmaFiyatYansit, parametre, isGunuSonu, teklifKdvUygula } from './teklif.js';
import { UUID, sayiGirdi, istanbulBugun, istanbulYil, istanbulAy } from './yat.js';
import { dosyaAlanYaz, sigortaKaydiGuncelle } from './dosya_arayuz.js';
import { SIMDI, bulguKayitGuncelle, esit } from './saha_arayuz.js';
import { fiyatTeklifiKalemiKayitEkle, fiyatTeklifiKalemiKayitGuncelle, fiyatTeklifiKayitEkle, fiyatTeklifiKayitGuncelle, fiyatTeklifiGuncelleStatu, fiyatTeklifiKalemiGuncelleOnayDurumu } from './teklif_arayuz.js';
import { R2 } from './para.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const TICARI = 'Muhasebe ve Finans Uzmanı'; const MFM = 'Muhasebe ve Finans Uzmanı'; const TID = 'Ticari İşler Direktörü'; const GMY = 'Genel Müdür Yardımcısı'; const HUD = 'Hukuk, Risk ve Uyum Direktörü';

/** YG-157: açık koşul kapanmadan onarım iş emri açılmaz; GMY risk kabulü tanımlı istisnadır. */
export async function kosulEngeli(db: Db, dosya: string, tur: string): Promise<string | null> {
  if (!['ON', 'EK', 'PH'].includes(tur)) return null;
  return (await db.query(`SELECT 1 FROM teklif_kosulu WHERE dosya_ref = $1 AND durum = 'Açık' LIMIT 1`, [dosya])).rowCount ? 'Koşullu onaydaki koşul kapanmadan iş emri açılamaz; koşulun tamamlanması veya Genel Müdür Yardımcısı risk kabulü bekleniyor.' : null;
}
/** YG-454: beyanla çelişen bulgu veya tam ziya önerisinde sigortaya bildirim yapılmadan teklif onaya gitmez. */
export async function sigortaBildirimEngeli(db: Db, dosya: string): Promise<string | null> {
  return (await db.query(`SELECT 1 FROM bulgu b JOIN dosya d ON d.kimlik = b.dosya_ref WHERE b.dosya_ref = $1 AND d.musteri_turu = 'Sigorta Şirketi' AND (b.beyanla_celisen OR b.tam_ziya_onerisi) AND b.sigortaciya_bildirim_zamani IS NULL LIMIT 1`, [dosya])).rowCount ? 'Beyanla çelişen bulgu veya tam ziya önerisi için sigorta şirketine bildirim kaydı bekleniyor.' : null;
}
/** YG-1461: yurt dışı yatta teklif en az GMY onayına gider. */
export const yurtDisiMi = async (db: Db, dosya: string) => Boolean((await db.query(`SELECT yurt_disi FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.yurt_disi);
/** YG-1461: masrafın tamamı ile kalanın %50'si peşin. */
export async function yurtDisiAvans(db: Db, teklif: string, genelToplam: number, oran: number): Promise<number> {
  const m = Number((await db.query(`SELECT coalesce(sum(tutar_eur), 0) t FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND bedel_turu IN ('Masraf', 'Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri') AND NOT opsiyon`, [teklif])).rows[0].t);
  return R2(m + ((genelToplam - m) * oran) / 100);
}

/** YG-027, YG-239: ticari veya mesleki amaç dışında hareket eden gerçek kişi 6502 kapsamındadır. */
export function kapsam6502(musteriTuru: string, kisiTuru: string | null, kullanim: string | null): boolean {
  return musteriTuru === 'Bireysel Müşteri' && kisiTuru === 'Gerçek kişi' && !/ticari|charter/i.test(kullanim ?? '');
}

/** YG-456: ay sonu kesimiyle sigorta şirketi başına tek rapor; izleyen ayın 5. iş günü 12:00'ye kadar gönderim görevi; süresinde itiraz edilmeyen satır mutabık sayılır. */
export async function mutabakatIsle(db: Pool, simdi = new Date()): Promise<number> {
  let n = 0;
  const ilk = new Date(Date.UTC(istanbulYil(simdi), istanbulAy(simdi), 1));
  const kesim = new Date(ilk.getTime() - 86_400_000); const donem = kesim.toISOString().slice(0, 7);
  for (const s of (await db.query(`SELECT DISTINCT x.sigortaci_adi FROM musteri_faturasi f JOIN dosya_sigorta_kaydi x ON x.dosya_ref = f.dosya_ref WHERE f.muhatap = 'Sigorta Şirketi' AND f.fatura_no IS NOT NULL AND f.fatura_tarihi <= $1::date AND f.durum <> 'Tahsil Edildi' AND x.sigortaci_adi IS NOT NULL`, [kesim.toISOString().slice(0, 10)])).rows) {
    const son5 = await isGunuSonu(db, ilk, 5); son5.setUTCHours(9, 0, 0, 0);
    const r = await db.query(`INSERT INTO sigorta_mutabakat_raporu (sigortaci_adi, donem, kesim_tarihi, gonderim_son) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING kimlik`, [s.sigortaci_adi, donem, kesim.toISOString().slice(0, 10), son5]);
    if (!r.rowCount) continue;
    await db.query(`INSERT INTO sigorta_mutabakat_satiri (rapor_ref, dosya_ref, fatura_ref, onayli_tutar, odenen_tutar, acik_bakiye) SELECT $1, f.dosya_ref, f.kimlik, f.toplam_eur, f.tahsil_edilen_eur, f.acik_eur FROM musteri_faturasi f JOIN dosya_sigorta_kaydi x ON x.dosya_ref = f.dosya_ref WHERE f.muhatap = 'Sigorta Şirketi' AND x.sigortaci_adi = $2 AND f.fatura_no IS NOT NULL AND f.fatura_tarihi <= $3::date AND f.durum <> 'Tahsil Edildi'`, [r.rows[0].kimlik, s.sigortaci_adi, kesim.toISOString().slice(0, 10)]);
    await kartAc(db, { tur: 'Sigorta Mutabakat Raporu', kategori: 'islem', baslik: `${s.sigortaci_adi} · ${donem} Mutabakat Raporu`, ozet: 'İzleyen ayın 5. iş günü 12:00’ye kadar gönderim', sonZaman: son5, oncelik: 'Yüksek', sahipRol: await rolId(db, TID), nesneTuru: 'Mutabakat Raporu', nesneKimligi: r.rows[0].kimlik }); n++;
  }
  for (const a of (await db.query(`SELECT kimlik FROM sigorta_mutabakat_raporu WHERE durum = 'Gönderildi' AND itiraz_son < $1::date`, [istanbulBugun(simdi)])).rows) {
    await db.query(`UPDATE sigorta_mutabakat_satiri SET mutabik = NOT itiraz_edildi WHERE rapor_ref = $1`, [a.kimlik]);
    await db.query(`UPDATE sigorta_mutabakat_raporu SET durum = 'Sonuçlandı' WHERE kimlik = $1`, [a.kimlik]); n++;
  }
  return n;
}

// YG-062: süre dolumuyla kabulde dosya sorumlusu görür; geri alma Ticari İşler Direktöründe.
export async function otomatikKabulKontrolu(c: Db, t: { kimlik: string; teklif_no: string; dosya_ref: string }, ds: string | null) {
  if (ds && await birKez(c, 'otomatik_kabul', t.kimlik)) await kartAc(c, { tur: 'Otomatik Kabul Kontrolü', kategori: 'islem', baslik: `${t.teklif_no} · Süre Dolumuyla Kabul Kontrolü`, ozet: 'Yanlış uygulandıysa Ticari İşler Direktöründen geri alma isteyiniz.', sahipKullanici: ds, nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
}

gonderimIsleyici('Mutabakat Raporu', async (c, g) => {
  const gun = await parametre(c, 'mutabakat_itiraz_gun');
  const r = (await c.query(`UPDATE sigorta_mutabakat_raporu SET durum = 'Gönderildi', gonderim_zamani = now(), itiraz_son = is_gunu_ekle((now() AT TIME ZONE 'Europe/Istanbul')::date, $2::int) /* RHB-2 (karar 128): 10 iş günü; Pazar ve resmî tatil sayılmaz */ WHERE kimlik = $1 AND durum = 'Hazır' RETURNING sigortaci_adi, donem, itiraz_son`, [g.nesne_kimligi, gun])).rows[0];
  if (!r) throw Object.assign(new Error('Rapor gönderilmiştir.'), { statusCode: 409 });
  await kartKapat(c, 'Sigorta Mutabakat Raporu', g.nesne_kimligi);
  const metin = await metinGetir(c, 'BLD-87', 'tr', { Kurum: r.sigortaci_adi, dönem: r.donem, 'itiraz son tarihi': gunAy(r.itiraz_son) });
  const dosya = (await c.query(`SELECT dosya_ref FROM sigorta_mutabakat_satiri WHERE rapor_ref = $1 LIMIT 1`, [g.nesne_kimligi])).rows[0]?.dosya_ref;
  if (g.alici && dosya) await belgeUret(c, { tur: 'Mutabakat Raporu', nesne: g.nesne_kimligi!, dosya, gonder: { olay: `sigorta:${g.kimlik}`, eposta: g.alici, konu: g.konu, metin, sigortaTeyitli: true } });
  return { metin, ekli: true };
});

kapanisKaydet('Koşul Risk Kabulü', async (c, k, karar, yapan) => {
  if (karar === 'Onayla') await c.query(`UPDATE teklif_kosulu SET durum = 'Risk Kabulü', risk_kabul_eden_ref = $2 WHERE kimlik = $1::uuid AND durum = 'Açık'`, [k.nesne_kimligi, yapan]);
});
kapanisKaydet('Kesin Teslim Tarihi', async (c, k, karar) => {
  if (karar === 'Onayla') await dosyaAlanYaz(c, k.nesne_kimligi!, { kesin_teslim_durumu: 'Onaylandı' });
  else if (karar === 'Reddet') await dosyaAlanYaz(c, k.nesne_kimligi!, { kesin_teslim_durumu: 'Reddedildi' });
});
kapanisKaydet('Firma Fiyatı Düzeltme', async (c, k, karar) => {
  if (karar === 'Reddet') { await c.query(`UPDATE firma_fiyat_duzeltme SET durum = 'Reddedildi' WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi]); return; }
  if (karar !== 'Onayla') return;
  const d = (await c.query(`UPDATE firma_fiyat_duzeltme SET durum = 'Onaylandı' WHERE kimlik = $1::uuid AND durum = 'Onayda' RETURNING kalem_ref, yeni_fiyat_eur, gerekce`, [k.nesne_kimligi])).rows[0];
  if (d) { await c.query(`UPDATE firma_fiyat_kalemi SET eski_fiyat_eur = birim_fiyat_eur, birim_fiyat_eur = $2, duzeltme_gerekcesi = $3 WHERE kimlik = $1`, [d.kalem_ref, d.yeni_fiyat_eur, d.gerekce]); await firmaFiyatYansit(c, d.kalem_ref); }
});
onaySonucKaydet('ONY-05', async (c, t, karar) => {
  const p = (await c.query(`UPDATE degisiklik_protokolu SET durum = $2 WHERE onay_talebi_ref = $1 RETURNING kimlik, dosya_ref, ek_sure_gun`, [t.kimlik, karar === 'Onaylandı' ? 'Onaylandı' : 'Reddedildi'])).rows[0];
  // SÜ-1 (V-1301): onaylanan ek süre kesin teslim tarihine ve yürüyen iş emirlerine yansır.
  if (p && karar === 'Onaylandı') await sureUzatimiUygula(c, { dosya: p.dosya_ref, gun: p.ek_sure_gun, kaynakTuru: 'Değişiklik Protokolü', kaynak: p.kimlik, aktor: t.alici_kullanici_ref ?? null });
});

export function onayEkYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const dsYaDaYedek = async (dosya: string, k: string) => { const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; return d?.dosya_sorumlusu_ref === k || d?.yedek_sorumlu_ref === k; };
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const dosyaBelgesi = async (belge: string | undefined, dosya: string) => Boolean(belge && UUID.test(belge) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi::text = $2`, [belge, dosya])).rowCount);
  const teklif = async (id: string, k: string) => { if (!UUID.test(id)) return undefined; const t = (await b.db.query(`SELECT f.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.dosya_sorumlusu_ref FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.kimlik = $1`, [id])).rows[0]; return t && await dosyaErisimi(b.db, k, t.dosya_ref) ? t : undefined; };

  // YG-450: hasar dosya numarası ihbarla veya sonradan girilir.
  s.post('/dosya/:id/hasar-no', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const no = ((i.body ?? {}) as { no?: string }).no?.trim();
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await dsYaDaYedek(id, o.kullanici))) return y.code(403).send({ hata: 'Hasar dosya numarasını Dosya Sorumlusu girer.' }); // DNT-112
    if (!no) return y.code(400).send({ hata: 'Hasar dosya numarasını yazmanızı rica ederiz.' });
    const r = await sigortaKaydiGuncelle(b.db, id, { sigorta_hasar_dosya_no: no });
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu dosyada sigorta kaydı bulunmamaktadır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hasar Dosya No', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { no }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-062: süre dolumuyla verilen kabulü yetkili geri alır; iş emri açılmışsa geri alınmaz.
  s.post('/teklif/:id/otomatik-kabul-geri', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklif((i.params as { id: string }).id, o.kullanici); const g = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!t) return yok(y);
    if (!(await rolVar(o.kullanici, [TID]))) return y.code(403).send({ hata: 'Geri almayı Ticari İşler Direktörü yapar.' });
    if (!g) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    // DNT-33: yalnız yürürlükteki karar süre dolumu kabulüyse geri alınır; geri alındıktan sonra verilen gerçek sigorta kararı silinmez.
    if (t.statu !== 'Karar' || t.karar !== 'Süre Dolumu Kabulü') return y.code(409).send({ hata: 'Bu teklif süre dolumuyla kabul edilmemiştir.' });
    if ((await b.db.query(`SELECT 1 FROM is_emri WHERE teklif_ref = $1 AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu teklife iş emri açılmıştır; değişiklik için iş emri üzerinden ilerlemenizi rica ederiz.' });
    return islem(async (c) => {
      if (!(await c.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 AND statu = 'Karar' AND karar = 'Süre Dolumu Kabulü' FOR UPDATE`, [t.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu teklif süre dolumuyla kabul edilmemiştir.' });
      await fiyatTeklifiGuncelleStatu(c, [t.kimlik]);
      await fiyatTeklifiKalemiKayitGuncelle(c, { teklif_ref: esit(t.kimlik) }, { onay_durumu: 'Bekliyor' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Otomatik Kabul Geri Alındı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, gerekce: g, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Gönderildi' };
    });
  });

  // YG-150, K-172: sigortanın onaylamaması yalnız ödeme kararıdır; yat sahibine devam, kapanış veya devir sorulur.
  s.post('/teklif/:id/ret-secenegi', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklif((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { secim?: string };
    if (!t) return yok(y);
    if (t.teklif_muhatabi !== 'Sigorta Şirketi' || t.karar !== 'Ret') return y.code(409).send({ hata: 'Seçenek, sigortanın onaylamadığı teklifte kaydedilir.' });
    if (!['Devam', 'Kapanış', 'Devir'].includes(g.secim ?? '')) return y.code(400).send({ hata: 'Yat sahibinin seçimini girmenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND x.rol_adi = 'Dosya Sorumlusu' AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rowCount) return y.code(403).send({ hata: 'Seçimi Dosya Sorumlusu kaydeder.' });
    return islem(async (c) => {
      if (g.secim === 'Devam') await kartAc(c, { tur: 'Fiyat Teklifi Hazırla', kategori: 'islem', baslik: `${t.dosya_no} · Yat Sahibine Fiyat Teklifi`, ozet: 'Yat sahibi devam etmek istiyor.', sahipRol: await rolId(c, TICARI), nesneTuru: 'Teklif', nesneKimligi: t.kimlik });
      else await kartAc(c, { tur: g.secim === 'Kapanış' ? 'Dosya Kapanışı' : 'Dosya Devri', kategori: 'islem', baslik: `${t.dosya_no} · ${g.secim}`, ozet: 'Yat sahibinin seçimi kaydedildi.', sahipKullanici: t.dosya_sorumlusu_ref ?? o.kullanici, nesneTuru: 'Dosya', nesneKimligi: t.dosya_ref });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Sahibi Seçimi', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { secim: g.secim }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { secim: g.secim };
    });
  });

  // YG-206, K-172: sigortanın onaylamadığı kalemlerden yat sahibine ayrı teklif; kalemler silinmez, ana teklif değişmez.
  s.post('/teklif/:id/onaylanmayan-teklif', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklif((i.params as { id: string }).id, o.kullanici);
    if (!t) return yok(y);
    if (!(await rolVar(o.kullanici, [TICARI]))) return y.code(403).send({ hata: 'Teklifi Muhasebe ve Finans Uzmanı hazırlar.' });
    if (t.teklif_muhatabi !== 'Sigorta Şirketi' || (!['Kısmi Onay', 'Ret'].includes(t.karar ?? '') && !t.odeme_farki_ayri)) return y.code(409).send({ hata: 'Ayrı teklif, sigortanın onaylamadığı kalemler için açılır.' });
    const ayriVar = async (db: Db) => Boolean((await db.query(`SELECT 1 FROM fiyat_teklifi WHERE ana_teklif_ref = $1 AND teklif_muhatabi = 'Yat Sahibi' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [t.kimlik])).rowCount);
    if (await ayriVar(b.db)) return y.code(409).send({ hata: 'Bu kalemler için teklif bulunmaktadır.' });
    // YG-891: kapsamdan çıkarılan kalem teklife girmez; kalan bakiye ayrı kalem olur.
    const kl = (await b.db.query(`SELECT * FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 AND onay_durumu = 'Onaylanmadı' AND fark_karari IS DISTINCT FROM 'Kapsamdan Çıkarıldı' ORDER BY sira_no`, [t.kimlik])).rows;
    const bakiye = Number(t.odeme_farki_kalan_eur ?? 0);
    if (!kl.length && !(bakiye > 0)) return y.code(409).send({ hata: 'Onaylanmayan kalem bulunmamaktadır.' });
    const ara = R2(kl.reduce((a, k) => a + Number(k.tutar_eur), 0) + bakiye); const kdv = R2((ara * Number(t.kdv_orani)) / 100);
    return islem(async (c) => {
      // DNT-33: aynı anda iki istek iki ayrı teklif açmasın; ana teklif kilitlenip yeniden bakılır.
      await c.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 FOR UPDATE`, [t.kimlik]);
      if (await ayriVar(c)) return y.code(409).send({ hata: 'Bu kalemler için teklif bulunmaktadır.' });
      const no = await altNumara(c, t.dosya_no, 'TK');
      const r = (await fiyatTeklifiKayitEkle(c, { teklif_no: no, ana_teklif_ref: t.kimlik, dosya_ref: t.dosya_ref, cetvel_ref: t.cetvel_ref, teklif_muhatabi: 'Yat Sahibi', teklif_dili: t.teklif_dili, kdv_orani: t.kdv_orani, ara_toplam_eur: ara, kdv_tutari_eur: kdv, genel_toplam_eur: R2(ara + kdv), onay_limit_tutari_eur: ara, hazirlayan_ref: o.kullanici }, ['kimlik'])).rows[0];
      let n = 0;
      for (const k of kl) await fiyatTeklifiKalemiKayitEkle(c, { teklif_ref: r.kimlik, sira_no: ++n, satir_ref: k.satir_ref, kartela_kodu: k.kartela_kodu, kartela_surumu: k.kartela_surumu, kartela_disi: k.kartela_disi, aciklama: k.aciklama, isin_niteligi: k.isin_niteligi, bedel_turu: k.bedel_turu, miktar: k.miktar, birim: k.birim, firma_kalem_ref: k.firma_kalem_ref, birim_maliyet_eur: k.birim_maliyet_eur, birim_satis_fiyati_eur: k.birim_satis_fiyati_eur, tutar_eur: k.tutar_eur, bant_disi: false, alt_banda_tasindi: k.alt_banda_tasindi === true /* FKL4-K2 */, opsiyon: k.opsiyon, tedarikci_kalem_ref: k.tedarikci_kalem_ref }, []);
      if (bakiye > 0) await fiyatTeklifiKalemiKayitEkle(c, { teklif_ref: r.kimlik, sira_no: ++n, kartela_disi: true, aciklama: 'Onarım Bedeli Bakiyesi', isin_niteligi: 'Onarım', bedel_turu: 'Masraf', miktar: 1, birim: 'adet', birim_maliyet_eur: 0, birim_satis_fiyati_eur: bakiye, tutar_eur: bakiye }, []);
      await teklifKdvUygula(c, r.kimlik); // KDV-1
      return { kimlik: r.kimlik, teklifNo: no, tutar: ara };
    });
  });

  // YG-157: koşul eylem, sorumlu, süre ve gerçekleşmezse sonuçla kaydedilir.
  s.post('/teklif/:id/kosul', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklif((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { eylem?: string; sorumlu?: string; son?: string; gerceklesmezse?: string };
    if (!t) return yok(y);
    if (!g.eylem?.trim() || !g.sorumlu || !g.son || !g.gerceklesmezse?.trim()) return y.code(400).send({ hata: 'Eylem, sorumlu, son tarih ve gerçekleşmezse sonucu girmenizi rica ederiz.' });
    // DNT-33: geçersiz tarih veya kayıtlı olmayan sorumlu sunucu hatası yerine anlaşılır uyarı verir.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.son) || Number.isNaN(new Date(`${g.son}T18:00:00+03:00`).getTime())) return y.code(400).send({ hata: 'Son tarihi geçerli bir tarih olarak girmenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND hesap_durumu = 'Aktif'`, [g.sorumlu])).rowCount) return y.code(400).send({ hata: 'Sorumlu kişi bulunamadı.' });
    return islem(async (c) => {
      const r = await c.query(`INSERT INTO teklif_kosulu (teklif_ref, dosya_ref, eylem, sorumlu_ref, son_tarih, gerceklesmezse, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [t.kimlik, t.dosya_ref, g.eylem!.trim(), g.sorumlu, g.son, g.gerceklesmezse!.trim(), o.kullanici]);
      await kartAc(c, { tur: 'Koşul Takibi', kategori: 'islem', baslik: `${t.dosya_no} · Koşul: ${g.eylem!.trim()}`, ozet: g.gerceklesmezse!.trim(), sahipKullanici: g.sorumlu, sonZaman: new Date(`${g.son}T18:00:00+03:00`), oncelik: 'Yüksek', nesneTuru: 'Teklif Koşulu', nesneKimligi: r.rows[0].kimlik });
      return { kimlik: r.rows[0].kimlik };
    });
  });
  s.get('/dosya/:id/kosullar', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT k.kimlik, k.eylem, k.son_tarih::text, k.gerceklesmezse, k.durum, h.ad_soyad AS sorumlu, (k.son_tarih - current_date) AS kalan FROM teklif_kosulu k JOIN kullanici_hesabi h ON h.kimlik = k.sorumlu_ref WHERE k.dosya_ref = $1 ORDER BY k.olusturma_zamani`, [id])).rows;
  });
  s.post('/teklif-kosulu/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { belge?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT * FROM teklif_kosulu WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.durum !== 'Açık') return y.code(409).send({ hata: 'Koşul kapanmıştır.' });
    if (!(await dosyaBelgesi(g.belge, k.dosya_ref))) return y.code(400).send({ hata: 'Kanıt belgesini eklemenizi rica ederiz.' });
    // DNT-33: koşul aynı anda risk kabulüyle veya ikinci kez kapanmaz.
    if (!(await b.db.query(`UPDATE teklif_kosulu SET durum = 'Kapalı', kanit_belge_ref = $2 WHERE kimlik = $1 AND durum = 'Açık'`, [id, g.belge])).rowCount) return y.code(409).send({ hata: 'Koşul kapanmıştır.' });
    await kartKapat(b.db, 'Koşul Takibi', id);
    return { durum: 'Kapalı' };
  });
  s.post('/teklif-kosulu/:id/risk-kabulu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM teklif_kosulu k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (!g) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    // DNT-33: kapanmış koşula veya onayı süren koşula ikinci risk kabulü istenmez.
    if (k.durum !== 'Açık') return y.code(409).send({ hata: 'Koşul kapanmıştır.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Koşul Risk Kabulü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu koşul için risk kabulü onayda.' });
    await kartAc(b.db, { tur: 'Koşul Risk Kabulü', baslik: `${k.dosya_no} · Koşul Risk Kabulü`, ozet: `${k.eylem} · ${g}`, hazirlayan: o.kullanici, zincir: [await rolId(b.db, GMY)], nesneTuru: 'Teklif Koşulu', nesneKimligi: id });
    return { durum: 'Onayda' };
  });

  // YG-215: kesin teslim tarihi ve gecikme bedeli GMY onayıyla iş emrine yansır.
  s.post('/dosya/:id/kesin-teslim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tarih?: string; gecikmeBedeli?: number };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.tarih || !(sayiGirdi(g.gecikmeBedeli) && Number(g.gecikmeBedeli) >= 0) || g.gecikmeBedeli === undefined) return y.code(400).send({ hata: 'Kesin teslim tarihi ve gecikme bedelini girmenizi rica ederiz.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.tarih) || Number.isNaN(new Date(g.tarih).getTime())) return y.code(400).send({ hata: 'Kesin teslim tarihini geçerli bir tarih olarak girmenizi rica ederiz.' });
    const no = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0].dosya_no;
    return islem(async (c) => {
      // DNT-33: onayı süren öneri ezilmez; aksi hâlde GMY'nin önündeki kart başka tarihi onaylatır.
      if ((await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND kesin_teslim_durumu = 'Onayda' FOR UPDATE`, [id])).rowCount) return y.code(409).send({ hata: 'Kesin teslim tarihi önerisi onayda; sonuçlanmasını bekleyiniz.' });
      await dosyaAlanYaz(c, id, { kesin_teslim_tarihi: g.tarih, gecikme_bedeli_eur: g.gecikmeBedeli, kesin_teslim_durumu: 'Onayda' });
      await kartAc(c, { tur: 'Kesin Teslim Tarihi', baslik: `${no} · Kesin Teslim Tarihi`, ozet: `${g.tarih} · Gecikme Bedeli: ${tutar(Number(g.gecikmeBedeli))} EUR`, hazirlayan: o.kullanici, zincir: [await rolId(c, GMY)], nesneTuru: 'Dosya', nesneKimligi: id });
      return { durum: 'Onayda' };
    });
  });

  // YG-225, YG-226: her değişiklik ayrı kayıt; YATONET onayı, e-imza veya ıslak imza; sigorta onayı alanı.
  s.post('/dosya/:id/degisiklik', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; mevcut?: string; onerilen?: string; bedelFarki?: number; yeniToplam?: number; ekSure?: number; kanal?: string; belge?: string; sigortaOnayi?: string; sigortaTarih?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!['Değişiklik', 'İlave İş', 'Süre Uzatımı'].includes(g.tur ?? '') || !g.mevcut?.trim() || !g.onerilen?.trim()) return y.code(400).send({ hata: 'Tür, mevcut ve önerilen durumu girmenizi rica ederiz.' });
    if (!['YATONET 360', 'E-imza', 'Islak İmza'].includes(g.kanal ?? '')) return y.code(400).send({ hata: 'Onay kanalını seçmenizi rica ederiz.' });
    // DNT-33: ek süre eksi veya kesirli olamaz; eksi değer kesin teslim tarihini geriye çekerdi.
    if (g.ekSure !== undefined && g.ekSure !== null && !(Number.isInteger(Number(g.ekSure)) && Number(g.ekSure) >= 0)) return y.code(400).send({ hata: 'Ek süreyi gün olarak, sıfır veya üzeri tam sayı girmenizi rica ederiz.' });
    const si = g.sigortaOnayi ?? 'Gerekli Değil';
    if (!['Gerekli Değil', 'Alındı'].includes(si) || (si === 'Alındı' && !g.sigortaTarih)) return y.code(400).send({ hata: 'Sigorta şirketi onay tarihini girmenizi rica ederiz.' });
    if (g.kanal !== 'YATONET 360' && !(await dosyaBelgesi(g.belge, id))) return y.code(400).send({ hata: 'İmzalı protokolü dosyaya yükleyip seçmenizi rica ederiz.' });
    if (g.kanal !== 'YATONET 360' && (await bilgiBelgesiMi(b.db, g.belge!))) return y.code(409).send({ hata: BILGI_HATA }); // YG-622
    if (g.kanal === 'E-imza') { // YG-1334: doğrulama bağlantısı tanımlıysa imza doğrulanmadan protokol kaydedilmez
      const dg = await (await import('./belge_imza.js')).eImzaDogrula(b.db, g.belge!, o.kullanici);
      if (dg && dg.sonuc !== 'Geçerli') return y.code(409).send({ hata: `Protokoldeki e-imza doğrulanamadı (${dg.sonuc}).` });
    }
    const d = (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili FROM dosya d WHERE d.kimlik = $1`, [id])).rows[0];
    const yt = (await b.db.query(`SELECT kimlik, kisi_adi_soyadi, telefon, eposta, kullanici_ref FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
    if (g.kanal === 'YATONET 360' && !yt) return y.code(409).send({ hata: 'Yat sahibi kaydı bulunamadı.' });
    return islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, 'DG');
      const yeni = Number(g.yeniToplam) >= 0 && g.yeniToplam !== undefined ? g.yeniToplam : null;
      const r = (await c.query(`INSERT INTO degisiklik_protokolu (degisiklik_no, dosya_ref, tur, mevcut, onerilen, bedel_farki_eur, yeni_toplam_eur, ek_sure_gun, kanal, belge_ref, sigorta_onayi, sigorta_onay_tarihi, durum, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING kimlik`, [no, id, g.tur, g.mevcut!.trim(), g.onerilen!.trim(), Number(g.bedelFarki) || 0, yeni, Number(g.ekSure) || 0, g.kanal, g.belge ?? null, si, si === 'Alındı' ? g.sigortaTarih : null, g.kanal === 'YATONET 360' ? 'Onay Bekliyor' : 'Onaylandı', o.kullanici])).rows[0];
      if (g.kanal !== 'YATONET 360') await sureUzatimiUygula(c, { dosya: id, gun: Number(g.ekSure) || 0, kaynakTuru: 'Değişiklik Protokolü', kaynak: r.kimlik, aktor: o.kullanici }); // SÜ-1: imzalı protokol kayıtla onaylıdır
      // YG-656, YG-1364: iç FR-UYG-003 Değişiklik Kaydı ayrı belge olarak açılmaz (İç Kayıtlar bölümü; A4 istenince veya arşivde).
      if (g.kanal === 'YATONET 360') {
        const dl = dilKod(d.yazisma_dili); const ts = tutar(Number(yeni ?? 0), dl);
        const on = await onayTalebiAc(c, { dosya: id, ony: 'ONY-05', dil: dl, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'Değişiklik No / Sürüm': no, 'Change No / Version': no, 'bağlantı': b.webAdresi, link: b.webAdresi, '0.000,00': ts, '0,000.00': ts }, tutar: yeni, taraf: yt.kimlik, kullanici: yt.kullanici_ref, aliciAd: yt.kisi_adi_soyadi, telefon: yt.telefon, eposta: yt.eposta, nesneTuru: 'Değişiklik', nesneKimligi: r.kimlik, hazirlayan: o.kullanici, webAdresi: b.webAdresi, konu: `${d.dosya_no} Değişiklik Onayı` });
        await c.query(`UPDATE degisiklik_protokolu SET onay_talebi_ref = $2 WHERE kimlik = $1`, [r.kimlik, on.kimlik]);
      }
      return { kimlik: r.kimlik, degisiklikNo: no };
    });
  });
  s.get('/dosya/:id/degisiklikler', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT degisiklik_no, tur, mevcut, onerilen, bedel_farki_eur, yeni_toplam_eur, ek_sure_gun, kanal, sigorta_onayi, durum, sum(CASE WHEN durum = 'Onaylandı' THEN coalesce(bedel_farki_eur, 0) ELSE 0 END) OVER (ORDER BY olusturma_zamani) AS kumulatif_eur FROM degisiklik_protokolu WHERE dosya_ref = $1 ORDER BY olusturma_zamani`, [id])).rows;
  });

  // YG-1461: yurt dışı işareti Hukuk ve Uyum izin kontrolü görevini açar.
  s.post('/dosya/:id/yurt-disi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await dsYaDaYedek(id, o.kullanici)) && !(await rolVar(o.kullanici, ['Operasyon Müdürü']))) return y.code(403).send({ hata: 'Yurt dışı işaretini Dosya Sorumlusu veya Operasyon Müdürü koyar.' }); // DNT-128
    if (await yurtDisiMi(b.db, id)) return y.code(409).send({ hata: 'Dosya zaten yurt dışı olarak işaretlidir.' });
    const no = (await dosyaAlanYaz(b.db, id, { yurt_disi: true }, { donus: ['dosya_no'] })).rows[0].dosya_no;
    // YG-028: Türkiye dışındaki yat talebi kural dışıdır; istisna CEO onayına düşer, onaylanmadan teklif onaya gönderilmez.
    if (await birKez(b.db, 'yurt_disi_istisna', id)) { await dosyaAlanYaz(b.db, id, { yurt_disi_istisna: 'Bekliyor' }); await kartAc(b.db, { tur: 'Yurt Dışı Talep İstisnası', baslik: `${no} · Türkiye Dışındaki Yat Talebi İstisnası`, ozet: 'Türkiye dışındaki yat talebinin kabulü CEO onayındadır.', oncelik: 'Yüksek', hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Genel Müdür Yardımcısı'), await rolId(b.db, 'CEO')] /* YG-541, V-1085 (CEO 26.11.2026): GMY üzerinden */, nesneTuru: 'Dosya', nesneKimligi: id }); }
    if (await birKez(b.db, 'yurt_disi', id)) await kartAc(b.db, { tur: 'Yurt Dışı İzin Kontrolü', kategori: 'islem', baslik: `${no} · Yurt Dışı Uygunluk Kontrolü`, ozet: 'Liman ve marina izni, çalışma ve giriş izni, gümrük ve geçici kabul kontrolü; sonuç teklif gönderimini açar.', oncelik: 'Yüksek', sahipRol: await rolId(b.db, HUD), sonZaman: new Date(Date.now() + 24 * 3_600_000), nesneTuru: 'Dosya', nesneKimligi: id }); // K-200: 24 saat
    await kartKapat(b.db, 'Keşif Talebi Hazır', id); // DNT-133: yurt dışında keşfi LGM Teknik Uzmanı yapar; firmaya keşif iş emri görevi kalmaz
    { const d = (await b.db.query(`SELECT statu, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0]; // DNT-128: aktif dosyada işaretlenirse ulaşım planı görevi (açılışta aktifeGecir açar)
      if (d?.statu === 'Aktif' && d.dosya_sorumlusu_ref && (await birKez(b.db, 'yurt_disi_ulasim', id)) && !(await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Ulaşım Planı' AND nesne_kimligi = $1`, [id])).rowCount) await kartAc(b.db, { tur: 'Ulaşım Planı', kategori: 'gorev', baslik: `${no} · Ulaşım Planı`, ozet: 'Yurt dışı dosyada randevu sayacı ulaşım planı tarihinden başlar; planı giriniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id }); }
    return { uyari: 'Yurt dışı yat: teklif Genel Müdür Yardımcısı onayına gider.' };
  });

  // YG-1697 (A51-S6): Yurt Dışı Uygunluk Kontrolü; Hukuk, Risk ve Uyum Direktörü veya Uzmanı kaydeder.
  const hukukMu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, [HUD, 'Hukuk ve Uyum Uzmanı']])).rowCount);
  s.get('/yurt-disi-uygunluk/bekleyen', oturumlu, async (i) => (await hukukMu(i.oturum!.kullanici)) ? (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.konum, y.yat_adi, k.son_zaman FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi JOIN yat y ON y.kimlik = d.yat_ref WHERE k.tur = 'Yurt Dışı İzin Kontrolü' AND k.durum = 'Bekliyor' ORDER BY k.son_zaman NULLS LAST`)).rows : []);
  s.post('/dosya/:id/yurt-disi-uygunluk', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { liman?: boolean; calisma?: boolean; gumruk?: boolean; aciklama?: string; sonuc?: string };
    if (!UUID.test(id) || !(await hukukMu(o.kullanici))) return yok(y);
    if (!(await yurtDisiMi(b.db, id))) return y.code(409).send({ hata: 'Dosya yurt dışı işaretli değildir.' });
    if (!['Uygun', 'Uygun Değil'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçmenizi rica ederiz.' });
    if (g.sonuc === 'Uygun' && !(g.liman && g.calisma && g.gumruk)) return y.code(400).send({ hata: 'Uygun sonucu için üç izin kontrolünün de tamamlanması gerekir.' });
    if (g.sonuc === 'Uygun Değil' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Uygun Değil sonucunda açıklama zorunludur.' });
    await b.db.query(`INSERT INTO yurt_disi_uygunluk (dosya_ref, liman_marina_izni, calisma_giris_izni, gumruk_gecici_kabul, aciklama, sonuc, karar_veren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (dosya_ref) DO UPDATE SET liman_marina_izni = EXCLUDED.liman_marina_izni, calisma_giris_izni = EXCLUDED.calisma_giris_izni, gumruk_gecici_kabul = EXCLUDED.gumruk_gecici_kabul, aciklama = EXCLUDED.aciklama, sonuc = EXCLUDED.sonuc, karar_veren_ref = EXCLUDED.karar_veren_ref, zaman = now()`, [id, Boolean(g.liman), Boolean(g.calisma), Boolean(g.gumruk), g.aciklama?.trim() || null, g.sonuc, o.kullanici]);
    await kartKapat(b.db, 'Yurt Dışı İzin Kontrolü', id);
    const d = (await b.db.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d?.dosya_sorumlusu_ref) await bildir(b.db, { olay: `yurt-disi-uygunluk:${id}:${Date.now()}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Yurt Dışı Uygunluk: ${g.sonuc}`, ozet: g.sonuc === 'Uygun' ? 'Teklif onaya gönderilebilir.' : g.aciklama!.trim().slice(0, 200), oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yurt Dışı Uygunluk Kontrolü', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { sonuc: g.sonuc }, gerekce: g.aciklama?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sonuc: g.sonuc };
  });

  // YG-454: bildirim yapıldığında zaman kaydedilir.
  s.post('/bulgu/:id/sigorta-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT dosya_ref FROM bulgu WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    await bulguKayitGuncelle(b.db, { kimlik: esit(id), sigortaciya_bildirim_zamani: null }, { sigortaciya_bildirim_zamani: SIMDI });
    await kartKapat(b.db, 'Sigorta Bildirimi', id); // DNT-142: bildirim kaydedilince görev kapanır
    return { tamam: true };
  });

  // YG-456: rapor listesi, gönderim ve satır itirazı. E-posta metni onaylanana kadar gönderim yalnız kayda geçer.
  s.get('/mutabakat', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, [TID, MFM, TICARI]))) return yok(y);
    const r = (await b.db.query(`SELECT kimlik, sigortaci_adi, donem, kesim_tarihi::text, gonderim_son, gonderim_zamani, itiraz_son::text, durum FROM sigorta_mutabakat_raporu ORDER BY kesim_tarihi DESC LIMIT 60`)).rows;
    const s2 = (await b.db.query(`SELECT x.kimlik, x.rapor_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, f.fatura_no, x.onayli_tutar, x.odenen_tutar, x.acik_bakiye, x.itiraz_edildi, x.mutabik FROM sigorta_mutabakat_satiri x JOIN dosya d ON d.kimlik = x.dosya_ref JOIN musteri_faturasi f ON f.kimlik = x.fatura_ref WHERE x.rapor_ref = ANY($1::uuid[])`, [r.map((a) => a.kimlik)])).rows;
    const gonderir = await rolVar(i.oturum!.kullanici, [TID]); // YK-1: "Raporu Gönder" kayıt ucuyla aynı denetimle gösterilir
    return r.map((a) => ({ ...a, gonderir, satirlar: s2.filter((x) => x.rapor_ref === a.kimlik) }));
  });
  // YG-1571: sigorta şirketi kendi şirketine gönderilmiş aylık mutabakat raporlarını görür (firma adı içermez).
  s.get('/sigorta/mutabakat', oturumlu, async (i, y) => {
    const sir = (await b.db.query(`SELECT sigortaci_adi FROM sigorta_kullanici WHERE kullanici_ref = $1`, [i.oturum!.kullanici])).rows[0]?.sigortaci_adi as string | undefined;
    if (!sir) return yok(y);
    const r = (await b.db.query(`SELECT kimlik, donem, kesim_tarihi::text, itiraz_son::text, durum FROM sigorta_mutabakat_raporu WHERE lower(sigortaci_adi) = lower($1) AND durum <> 'Hazır' AND gonderim_zamani IS NOT NULL ORDER BY kesim_tarihi DESC LIMIT 24`, [sir])).rows;
    const s2 = (await b.db.query(`SELECT x.kimlik, x.rapor_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, f.fatura_no, x.onayli_tutar, x.odenen_tutar, x.acik_bakiye, x.itiraz_edildi, x.mutabik FROM sigorta_mutabakat_satiri x JOIN dosya d ON d.kimlik = x.dosya_ref JOIN musteri_faturasi f ON f.kimlik = x.fatura_ref WHERE x.rapor_ref = ANY($1::uuid[])`, [r.map((a) => a.kimlik)])).rows;
    return r.map((a) => ({ ...a, satirlar: s2.filter((x) => x.rapor_ref === a.kimlik) }));
  });
  s.post('/mutabakat/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    if (!(await rolVar(o.kullanici, [TID]))) return y.code(403).send({ hata: 'Raporu Ticari İşler Direktörü gönderir.' });
    const r = (await b.db.query(`SELECT r.sigortaci_adi, r.durum, r.donem, (SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.sigortaci_adi = r.sigortaci_adi AND t.eposta IS NOT NULL LIMIT 1) AS eposta FROM sigorta_mutabakat_raporu r WHERE r.kimlik = $1`, [id])).rows[0];
    if (!r) return yok(y);
    if (r.durum !== 'Hazır') return y.code(409).send({ hata: 'Rapor gönderilmiştir.' });
    if (!r.eposta) return y.code(409).send({ hata: 'Sigorta şirketinin e-posta adresi bekleniyor.' });
    // K-241: sigortaya gönderim ikili teyitten geçer; itiraz süresi ikinci teyitte başlar.
    const gonderim = await sigortayaHazirla(b.db, { tur: 'Mutabakat Raporu', nesne: id, alici: r.eposta, konu: `${r.sigortaci_adi} ${r.donem} Mutabakat Raporu`, sorumlu: o.kullanici });
    return { gonderim };
  });
  s.post('/mutabakat-satiri/:id/itiraz', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const not = ((i.body ?? {}) as { not?: string }).not?.trim();
    // YG-1571: sigorta şirketi kullanıcısı yalnız kendi şirketinin raporundaki satıra itiraz eder.
    const sir = (await b.db.query(`SELECT sigortaci_adi FROM sigorta_kullanici WHERE kullanici_ref = $1`, [o.kullanici])).rows[0]?.sigortaci_adi as string | undefined;
    if (!UUID.test(id)) return yok(y);
    if (sir) { if (!(await b.db.query(`SELECT 1 FROM sigorta_mutabakat_satiri x JOIN sigorta_mutabakat_raporu r ON r.kimlik = x.rapor_ref WHERE x.kimlik = $1 AND lower(r.sigortaci_adi) = lower($2)`, [id, sir])).rowCount) return yok(y); }
    else if (!(await rolVar(o.kullanici, [TID, MFM, TICARI]))) return yok(y);
    if (!not) return y.code(400).send({ hata: 'İtiraz notunu yazmanızı rica ederiz.' });
    const r = await b.db.query(`UPDATE sigorta_mutabakat_satiri x SET itiraz_edildi = true, itiraz_notu = $2 FROM sigorta_mutabakat_raporu r WHERE x.kimlik = $1 AND r.kimlik = x.rapor_ref AND r.durum = 'Gönderildi' AND r.itiraz_son >= current_date`, [id, not]);
    return r.rowCount ? { tamam: true } : y.code(409).send({ hata: 'İtiraz süresi dolmuştur.' });
  });

  // YG-189: firma kaynaklı hatada kalem firmaya iade; LGM kaynaklı hatada firma belgesine dayalı düzeltme, Müdür onayı.
  s.get('/firma-teklif/:id/kalemler', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await rolVar(i.oturum!.kullanici, [TICARI]))) return yok(y);
    return (await b.db.query(`SELECT x.kimlik, x.birim_fiyat_eur, x.eski_fiyat_eur, x.iade_gerekcesi, s.satir_kodu, s.aciklama FROM firma_fiyat_kalemi x JOIN kapsam_satiri s ON s.kimlik = x.satir_ref WHERE x.teklif_ref = $1 ORDER BY s.satir_kodu`, [id])).rows;
  });
  s.post('/firma-kalem/:id/iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!UUID.test(id) || !(await rolVar(o.kullanici, [TICARI]))) return yok(y);
    if (!g) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    const k = (await b.db.query(`UPDATE firma_fiyat_kalemi x SET iade_gerekcesi = $2 FROM firma_fiyat_teklifi t WHERE x.kimlik = $1 AND t.kimlik = x.teklif_ref RETURNING t.kurulus_ref, t.teklif_no`, [id, g])).rows[0];
    if (!k) return yok(y);
    const kisi = (await b.db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [k.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
    await bildir(b.db, { olay: `firma-kalem-iade:${id}:${Date.now()}`, kullanicilar: kisi, baslik: `${k.teklif_no} · Fiyat Düzeltmesi İstendi`, ozet: g, oncelik: 'Yüksek', eposta: true });
    return { tamam: true };
  });
  s.post('/firma-portal/fiyat-kalem/:id/duzelt', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const fiyat = ((i.body ?? {}) as { fiyat?: number }).fiyat;
    if (!UUID.test(id)) return yok(y);
    if (!(sayiGirdi(fiyat) && Number(fiyat) >= 0) || fiyat === undefined) return y.code(400).send({ hata: 'Fiyatı girmenizi rica ederiz.' });
    const r = await b.db.query(`UPDATE firma_fiyat_kalemi x SET eski_fiyat_eur = x.birim_fiyat_eur, birim_fiyat_eur = $2, duzeltme_gerekcesi = x.iade_gerekcesi, iade_gerekcesi = NULL FROM firma_fiyat_teklifi t JOIN kurulus_kullanici u ON u.kurulus_ref = t.kurulus_ref WHERE x.kimlik = $1 AND t.kimlik = x.teklif_ref AND u.kullanici_ref = $3 AND x.iade_gerekcesi IS NOT NULL`, [id, fiyat, o.kullanici]);
    if (r.rowCount) await firmaFiyatYansit(b.db, id);
    return r.rowCount ? { tamam: true } : yok(y);
  });
  s.post('/firma-kalem/:id/lgm-duzeltme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { fiyat?: number; gerekce?: string; belge?: string };
    if (!UUID.test(id) || !(await rolVar(o.kullanici, [TICARI]))) return yok(y);
    const k = (await b.db.query(`SELECT x.kimlik, t.dosya_ref, t.teklif_no FROM firma_fiyat_kalemi x JOIN firma_fiyat_teklifi t ON t.kimlik = x.teklif_ref WHERE x.kimlik = $1`, [id])).rows[0];
    if (!k) return yok(y);
    if (!(sayiGirdi(g.fiyat) && Number(g.fiyat) >= 0) || g.fiyat === undefined || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Fiyat ve gerekçeyi girmenizi rica ederiz.' });
    if (!(await dosyaBelgesi(g.belge, k.dosya_ref))) return y.code(400).send({ hata: 'Firmanın teklif belgesini eklemenizi rica ederiz.' });
    return islem(async (c) => {
      const r = (await c.query(`INSERT INTO firma_fiyat_duzeltme (kalem_ref, yeni_fiyat_eur, gerekce, belge_ref, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [id, g.fiyat, g.gerekce!.trim(), g.belge, o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Firma Fiyatı Düzeltme', baslik: `${k.teklif_no} · Firma Fiyatı Düzeltme`, ozet: `${tutar(Number(g.fiyat))} EUR · ${g.gerekce!.trim()}`, hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü')], nesneTuru: 'Firma Fiyat Düzeltme', nesneKimligi: r.kimlik });
      return { kimlik: r.kimlik };
    });
  });

  // YG-208: kurumsal müşteride Ek-2 kurumsal e-postadan gelen onay; gönderen kurumun Onaylayan kullanıcısı olmalı, sınır aşılmamalı.
  s.post('/teklif/:id/kurumsal-eposta-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const t = await teklif((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { gonderen?: string; belge?: string };
    if (!t) return yok(y);
    if (!(await dsYaDaYedek(t.dosya_ref, o.kullanici)) && !(await rolVar(o.kullanici, [TICARI]))) return y.code(403).send({ hata: 'Kurumsal e-posta onayını Dosya Sorumlusu veya Muhasebe ve Finans Uzmanı kaydeder.' }); // DNT-112
    if (t.teklif_muhatabi !== 'Kurumsal Müşteri' || t.statu !== 'Gönderildi') return y.code(409).send({ hata: 'Bu işlem gönderilmiş kurumsal teklifte yapılır.' });
    if (!g.gonderen?.trim() || !(await dosyaBelgesi(g.belge, t.dosya_ref))) return y.code(400).send({ hata: 'Gönderen adresi ve onay e-postasını eklemenizi rica ederiz.' });
    if (await bilgiBelgesiMi(b.db, g.belge!)) return y.code(409).send({ hata: BILGI_HATA }); // YG-622
    const bz = await (await import('./teyit.js')).benzerAlanKontrolu(b.db, g.gonderen, o.kullanici, t.dosya_ref); if (bz) return y.code(409).send({ hata: bz }); // YG-1272
    const u = (await b.db.query(`SELECT u.onay_siniri, c.ek2_onay_siniri FROM kurumsal_kullanici u JOIN kurumsal_kurum c ON c.kimlik = u.kurum_ref JOIN kullanici_hesabi h ON h.kimlik = u.kullanici_ref JOIN yat ky ON ky.yat_sahibi_ref = c.taraf_ref JOIN dosya d ON d.yat_ref = ky.kimlik WHERE d.kimlik = $1 AND lower(h.e_posta COLLATE "C") = lower($2::text COLLATE "C") AND u.rol = 'Onaylayan' AND h.hesap_durumu = 'Aktif'`, [t.dosya_ref, g.gonderen.trim()])).rows[0];
    if (!u) return y.code(409).send({ hata: 'Bu adres kurumun onay yetkilisi olarak tanımlı değildir.' });
    if (Number(t.genel_toplam_eur) > Math.min(Number(u.onay_siniri ?? 0), Number(u.ek2_onay_siniri))) return y.code(409).send({ hata: 'Tutar onay yetkilisinin sınırının üzerindedir.' });
    return islem(async (c) => {
      // DNT-33: aynı onay iki kez işlenirse ikinci kurumsal sözleşme kurulmaz.
      if (!(await fiyatTeklifiKayitGuncelle(c, { kimlik: esit(t.kimlik), statu: esit('Gönderildi') }, { statu: 'Karar', karar: 'Tam Onay', karar_zamani: SIMDI })).rowCount) return y.code(409).send({ hata: 'Bu işlem gönderilmiş kurumsal teklifte yapılır.' });
      await fiyatTeklifiKalemiGuncelleOnayDurumu(c, [t.kimlik]);
      await (await import('./teklif.js')).digerAnaTeklifleriKapat(c, t.kimlik, o.kullanici); // DMO-4
      await (await import('./teklif.js')).kurumsalSozlesmeKur(c, t.kimlik, `Ek-2 Kurumsal E-posta (${g.gonderen!.trim()})`, o.kullanici); // YG-208
      // DNT-122: portal onayıyla aynı sonuç; ek teklif süresi uygulanır ve dosya Uygulama aşamasına geçer (önceden kurumsal e-posta onayında aşama değişmiyordu).
      await (await import('./sure_uzatim.js')).ekTeklifSuresiUygula(c, t.kimlik, o.kullanici);
      await (await import('./firma_onarim.js')).ekIsEmriHazirla(c, t.kimlik, o.kullanici); // T3-102
      { const d = (await c.query(`SELECT kimlik, statu, asama FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
        if (d?.statu === 'Aktif' && d.asama !== 'Uygulama') await (await import('./dosya.js')).statuYaz(c, d, { statu: 'Aktif', asama: 'Uygulama' }, 'Fiyat teklifi kurumsal e-postayla onaylandı', o.kullanici, 'Operasyon Müdürü'); }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurumsal E-posta Onayı', nesneTuru: 'Teklif', nesneKimligi: t.kimlik, yeni: { gonderen: g.gonderen!.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum: 'Tam Onay' };
    });
  });
}

kapanisKaydet('Yurt Dışı Talep İstisnası', async (c, k, karar) => {
  if (karar === 'Onayla' || karar === 'Reddet') await dosyaAlanYaz(c, k.nesne_kimligi!, { yurt_disi_istisna: karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi' });
});
