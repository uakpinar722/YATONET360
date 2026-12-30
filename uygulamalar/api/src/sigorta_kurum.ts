import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { birKez } from './bildirim.js';
import { Depo } from './depo.js';
import { zip } from './docx.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { acikRizaKayitEkle } from './hesabim_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const YETKILI = ['Müşteri ve Paydaş Gelişim Uzmanı', 'Ticari İşler Direktörü'];
const KANAL = ['Kendi Portalı', 'E-posta Şablonu', 'YATONET 360 Portalı'];
const KART = 'Sigorta Portalına Yükleme';

/** YG-442 (V-1141): paket dosya adı şirket kartındaki paket biçiminden; {HasarNo} {DosyaNo} {TeklifNo} {Belge} {Sira} yer tutucuları kullanılır. */
export const PAKET_VARSAYILAN = '{DosyaNo}_{Belge}_{Sira}';
export function paketAdi(bicim: string | null, d: { hasarNo: string | null; dosyaNo: string; teklifNo: string; belge: string; sira: number }, uzanti: string) {
  const ad = (bicim?.includes('{') ? bicim : PAKET_VARSAYILAN).replace(/\{HasarNo\}/g, d.hasarNo ?? d.dosyaNo).replace(/\{DosyaNo\}/g, d.dosyaNo).replace(/\{TeklifNo\}/g, d.teklifNo).replace(/\{Belge\}/g, d.belge).replace(/\{Sira\}/g, String(d.sira).padStart(2, '0'));
  return `${ad.replace(/[\\/:*?"<>|\s]+/g, '_')}.${uzanti}`;
}

/** YG-442: kendi portalını kullanan sigortacıya giden teklifte Dosya Sorumlusuna 8 saatlik yükleme görevi. */
export async function sigortaPortalGorevi(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(
    `SELECT f.kimlik, f.dosya_ref, f.teklif_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref, c.portal_adresi FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik JOIN sigorta_kurum_karti c ON lower(c.sigortaci_adi) = lower(s.sigortaci_adi)
      WHERE c.kanal = 'Kendi Portalı' AND f.gonderim_zamani > $1::timestamptz - interval '30 days' AND d.dosya_sorumlusu_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sigorta_portal_yukleme y WHERE y.teklif_ref = f.kimlik)`, [simdi]);
  let n = 0;
  for (const r of rows) {
    if (!(await birKez(db, 'sigorta_portal', r.kimlik))) continue;
    await kartAc(db, { tur: KART, kategori: 'gorev', baslik: `${r.dosya_no} · Sigorta Portalına Yükleme`, ozet: `${r.teklif_no}${r.portal_adresi ? ` · ${r.portal_adresi}` : ''}`, sahipKullanici: r.dosya_sorumlusu_ref, sonZaman: new Date(simdi.getTime() + 8 * 3_600_000), nesneTuru: 'Teklif', nesneKimligi: r.kimlik }); n++;
  }
  return n;
}

/** YG-897: kendi portalını kullanan sigortacıya düzenlenen faturanın portala bildirimi için proformayı hazırlayan Muhasebe ve Finans Uzmanına 8 saatlik görev. */
const FATURA_KART = 'Sigorta Portalına Fatura Yükleme';
export async function sigortaPortalFaturaGorevi(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(
    `SELECT m.kimlik, m.fatura_no, m.hazirlayan_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, c.portal_adresi FROM musteri_faturasi m JOIN dosya d ON d.kimlik = m.dosya_ref JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik JOIN sigorta_kurum_karti c ON lower(c.sigortaci_adi) = lower(s.sigortaci_adi)
      WHERE c.kanal = 'Kendi Portalı' AND m.muhatap = 'Sigorta Şirketi' AND m.fatura_no IS NOT NULL AND m.fatura_tarihi > ($1::timestamptz - interval '30 days')::date`, [simdi]);
  let n = 0;
  for (const r of rows) {
    if (!(await birKez(db, 'sigorta_portal_fatura', r.kimlik))) continue;
    await kartAc(db, { tur: FATURA_KART, kategori: 'gorev', baslik: `${r.dosya_no} · Faturayı Sigorta Portalına Yükle`, ozet: `${r.fatura_no}${r.portal_adresi ? ` · ${r.portal_adresi}` : ''}`, sahipKullanici: r.hazirlayan_ref, sonZaman: new Date(simdi.getTime() + 8 * 3_600_000), nesneTuru: 'Fatura', nesneKimligi: r.kimlik }); n++;
  }
  return n;
}

export function sigortaKurumYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, YETKILI])).rowCount);

  s.post('/fatura/:id/sigorta-portal-yukleme', oturumlu, async (i, y) => { // YG-897: portala yüklenen faturanın portal referansı kayda geçer, görev kapanır
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { referans?: string };
    if (!/^[0-9a-f-]{36}$/i.test(id) || !(await b.db.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND sahip_kullanici_ref = $3`, [FATURA_KART, id, o.kullanici])).rowCount) return yok(y);
    if (!g.referans?.trim()) return y.code(400).send({ hata: 'Portaldaki yükleme referansını yazınız.' });
    await kartKapat(b.db, FATURA_KART, id);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Fatura Sigorta Portalına Yüklendi', nesneTuru: 'Fatura', nesneKimligi: id, yeni: { referans: g.referans.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-441: sigorta şirketi kartında kanal, portal adresi ve paket biçimi.
  s.get('/sigorta-kurum', oturumlu, async (i, y) => (await yetkili(i.oturum!.kullanici)) ? (await b.db.query(`SELECT sigortaci_adi, kanal, portal_adresi, paket_bicimi FROM sigorta_kurum_karti ORDER BY sigortaci_adi LIMIT 500`)).rows : yok(y));
  s.post('/sigorta-kurum', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { ad?: string; kanal?: string; portal?: string; paket?: string };
    if (!(await yetkili(o.kullanici))) return yok(y);
    if (!g.ad?.trim() || !KANAL.includes(g.kanal ?? '') || (g.kanal === 'Kendi Portalı' && !g.portal?.trim())) return y.code(400).send({ hata: 'Şirket adı ve kanal zorunludur; kendi portalında adres de yazılır.' });
    await b.db.query(`INSERT INTO sigorta_kurum_karti (sigortaci_adi, kanal, portal_adresi, paket_bicimi, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (sigortaci_adi) DO UPDATE SET kanal = $2, portal_adresi = $3, paket_bicimi = $4, guncelleyen_ref = $5, zaman = now()`, [g.ad.trim(), g.kanal, g.portal?.trim() || null, g.paket?.trim() || null, o.kullanici]);
    return { tamam: true };
  });
  // YG-442: kendi portalını kullanan şirkete yüklenecek paket (teklif, onaylı teknik raporlar, portala açılmış fotoğraflar) şirketin biçimiyle tek ZIP olarak hazırlanır.
  s.get('/dosya/:id/sigorta-portal-paketi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { teklif } = i.query as { teklif?: string };
    if (!UUID.test(id) || !teklif || !UUID.test(teklif) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const k = (await b.db.query(`SELECT f.teklif_no, f.surum_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, s.sigorta_hasar_dosya_no, c.kanal, c.paket_bicimi FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik LEFT JOIN sigorta_kurum_karti c ON lower(c.sigortaci_adi) = lower(s.sigortaci_adi) WHERE f.kimlik = $1 AND f.dosya_ref = $2`, [teklif, id])).rows[0];
    if (!k) return yok(y);
    if (k.kanal !== 'Kendi Portalı') return y.code(409).send({ hata: 'Sigorta şirketi kendi portalını kullanmıyor; paket gerekmez.' });
    const depo = b.depo ?? new Depo(); const oku = async (a: string) => Buffer.concat((await depo.bagla(a).toArray()) as Buffer[]);
    const parca: { belge: string; anahtar: string; uzanti: string }[] = [];
    const tp = (await b.db.query(`SELECT v.depo_anahtari FROM belge_uretim u JOIN belge_surum v ON v.kimlik = u.surum_ref WHERE u.tur = 'Fiyat Teklifi' AND u.nesne = $1 AND u.durum = 'Üretildi' ORDER BY u.olusturma_zamani DESC LIMIT 1`, [teklif])).rows[0];
    if (!tp) return y.code(409).send({ hata: 'Teklif belgesi henüz üretilmedi; paket teklif belgesiyle hazırlanır.' });
    parca.push({ belge: 'Teklif', anahtar: tp.depo_anahtari, uzanti: 'pdf' });
    for (const r of (await b.db.query(`SELECT v.depo_anahtari FROM belge_uretim u JOIN teknik_rapor t ON t.kimlik::text = u.nesne JOIN belge_surum v ON v.kimlik = u.surum_ref WHERE u.dosya_ref = $1 AND u.tur = 'Teknik Rapor' AND u.durum = 'Üretildi' AND t.durum = 'Onaylı' ORDER BY u.olusturma_zamani`, [id])).rows) parca.push({ belge: 'Rapor', anahtar: r.depo_anahtari, uzanti: 'pdf' });
    // Yalnız portala açılmış (onaylı) fotoğraflar; alanı kapatılmış görselde kapatılmış kopya (YG-1170).
    for (const r of (await b.db.query(`SELECT coalesce(f.maskeli_anahtar, s.depo_anahtari) anahtar, s.dosya_adi FROM portal_ilerleme_fotografi f JOIN belge_surum s ON s.kimlik = f.surum_ref JOIN belge e ON e.kimlik = s.belge_ref WHERE f.dosya_ref = $1 AND f.kaldirma_zamani IS NULL AND e.imha_zamani IS NULL ORDER BY f.onay_zamani`, [id])).rows) parca.push({ belge: 'Fotograf', anahtar: r.anahtar, uzanti: (/\.([a-z0-9]{2,4})$/i.exec(r.dosya_adi ?? '')?.[1] ?? 'jpg').toLowerCase() });
    const sayac: Record<string, number> = {}; const dosyalar: { ad: string; veri: Buffer }[] = [];
    for (const x of parca) { sayac[x.belge] = (sayac[x.belge] ?? 0) + 1; dosyalar.push({ ad: paketAdi(k.paket_bicimi, { hasarNo: k.sigorta_hasar_dosya_no, dosyaNo: k.dosya_no, teklifNo: `${k.teklif_no}-R${k.surum_no}`, belge: x.belge, sira: sayac[x.belge]! }, x.uzanti), veri: await oku(x.anahtar) }); }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Portal Paketi Hazırlandı', nesneTuru: 'Teklif', nesneKimligi: teklif, yeni: { dosyalar: dosyalar.map((x) => x.ad) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', 'application/zip').header('content-disposition', `attachment; filename="${paketAdi(k.paket_bicimi, { hasarNo: k.sigorta_hasar_dosya_no, dosyaNo: k.dosya_no, teklifNo: k.teklif_no, belge: 'Paket', sira: 1 }, 'zip')}"`).send(zip(dosyalar));
  });
  // YG-442: görev kartından paket ve yükleme kaydına geçiş; kart sahibine teklif ve dosya bilgisi verilir.
  s.get('/is/:id/sigorta-portal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT f.kimlik teklif, f.dosya_ref::text dosya, f.teklif_no, c.portal_adresi FROM is_karti k JOIN fiyat_teklifi f ON f.kimlik::text = k.nesne_kimligi JOIN dosya_sigorta_kaydi s ON s.dosya_ref = f.dosya_ref LEFT JOIN sigorta_kurum_karti c ON lower(c.sigortaci_adi) = lower(s.sigortaci_adi) WHERE k.kimlik = $1 AND k.tur = $2`, [id, KART])).rows[0];
    return r && (await dosyaErisimi(b.db, o.kullanici, r.dosya)) ? r : yok(y);
  });
  s.post('/dosya/:id/sigorta-portal-yukleme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { teklif?: string; referans?: string };
    if (!UUID.test(id) || !g.teklif || !UUID.test(g.teklif) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!g.referans?.trim()) return y.code(400).send({ hata: 'Portal kayıt referansı zorunludur.' });
    if (!(await b.db.query(`SELECT 1 FROM fiyat_teklifi WHERE kimlik = $1 AND dosya_ref = $2`, [g.teklif, id])).rowCount) return yok(y);
    const r = await b.db.query(`INSERT INTO sigorta_portal_yukleme (teklif_ref, referans, yukleyen_ref) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING teklif_ref`, [g.teklif, g.referans.trim(), o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Yükleme kaydedilmiştir.' });
    await kartKapat(b.db, KART, g.teklif);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Portalına Yükleme', nesneTuru: 'Teklif', nesneKimligi: g.teklif, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}

/** YG-1209: pazarlama izni talep aşamasında, "Şimdilik Geç" seçildiyse teslimde bir kez daha sorulur; sonra sorulmaz. */
export function pazarlamaAdimi(g: { izinVar: boolean; dosyaVar: boolean; teslimVar: boolean; talep: string | null; teslim: string | null }): 'Talep' | 'Teslim' | null {
  if (g.izinVar || !g.dosyaVar) return null;
  if (!g.talep) return 'Talep';
  return g.talep === 'Şimdilik Geç' && g.teslimVar && !g.teslim ? 'Teslim' : null;
}
const AMACLAR = ['Bakım ve sezon hatırlatmaları', 'Hizmet ve kampanya tanıtımları']; const KANALLAR = ['SMS', 'E-posta', 'Telefon']; // WA-PZR-1
const DOSYAM = `SELECT d.statu FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kullanici_ref = $1 AND t.aktif`;

export function pazarlamaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const adim = async (k: string) => {
    const izinVar = Boolean((await b.db.query(`SELECT 1 FROM acik_riza WHERE ilgili_kisi_ref = $1 AND riza_turu = 'Pazarlama açık rızası' AND durum = 'Verildi' LIMIT 1`, [k])).rowCount);
    const d = (await b.db.query(DOSYAM, [k])).rows; const c = (await b.db.query(`SELECT adim, cevap FROM pazarlama_sorusu WHERE kullanici_ref = $1`, [k])).rows;
    const bul = (a: string) => (c.find((x) => x.adim === a)?.cevap as string | undefined) ?? null;
    return pazarlamaAdimi({ izinVar, dosyaVar: d.length > 0, teslimVar: d.some((x) => ['Teknik Kapalı', 'Kapalı'].includes(x.statu)), talep: bul('Talep'), teslim: bul('Teslim') });
  };
  s.get('/portal/pazarlama-sorusu', oturumlu, async (i) => ({ adim: i.oturum!.grup === 'LGM İç Rolü' ? null : await adim(i.oturum!.kullanici) }));
  s.post('/portal/pazarlama-sorusu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { cevap?: string; amaclar?: string[]; kanallar?: string[] };
    const a = o.grup === 'LGM İç Rolü' ? null : await adim(o.kullanici);
    if (!a) return y.code(409).send({ hata: 'Bu aşamada izin sorusu bulunmamaktadır.' });
    if (!['Onay', 'Şimdilik Geç'].includes(g.cevap ?? '')) return y.code(400).send({ hata: 'Yanıt geçersizdir.' });
    const amaclar = (g.amaclar ?? []).filter((x) => AMACLAR.includes(x)); const kanallar = (g.kanallar ?? []).filter((x) => KANALLAR.includes(x));
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`INSERT INTO pazarlama_sorusu (kullanici_ref, adim, cevap) VALUES ($1,$2,$3)`, [o.kullanici, a, g.cevap]);
      if (g.cevap === 'Onay') {
        for (const x of amaclar) await acikRizaKayitEkle(c, { ilgili_kisi_ref: o.kullanici, riza_turu: 'Pazarlama açık rızası', amac: x, kanal: null, kaynak: 'Portal', metin_surumu: 'R00', onay_adimi: a }, []);
        if (amaclar.length) for (const x of kanallar) await acikRizaKayitEkle(c, { ilgili_kisi_ref: o.kullanici, riza_turu: 'Ticari elektronik ileti onayı', amac: null, kanal: x, kaynak: 'Portal', metin_surumu: 'R00', onay_adimi: a }, []);
      }
      await c.query('COMMIT');
      return { tamam: true };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
