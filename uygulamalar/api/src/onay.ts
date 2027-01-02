import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { bildir, disGonder, disGonderSonuc, smsKesintisiBildir } from './bildirim.js';
import { belgeUret } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import type { Baglam } from './kimlik.js';
import { doldur, gunAy, metinGetir, type Dil } from './metin.js';

type Db = Pool | PoolClient;
const KOD_DK = 5; const YENI_KOD_SN = 60; const AZAMI_DENEME = 5;
/** DNT-9: yeni kod deneme sayacını sıfırlar; bağlantı başına toplam hatalı deneme bu sınırı aşınca onay kodla açılmaz. */
const TOPLAM_HATALI = 20;
const KILITLI = 'Çok fazla hatalı kod denendiği için bu onay kodla açılamaz. Dosya Sorumlunuza başvurmanızı rica ederiz.';
const KOD_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** YG-470, Cilt VIII ¶282: onaylı sabit metin; değiştirilmez. */
const SIGORTA_HATIRLATMA: Record<Dil, string> = {
  tr: 'Yatınız için geçerli bir tekne sigortası poliçeniz varsa, onarımın başlayacağını sigorta şirketinize veya acentenize bildirmenizi önemle hatırlatırız.',
  en: 'If your yacht is covered by a valid hull insurance policy, we kindly remind you to notify your insurer or agent that repairs are about to begin.',
};

export interface OnayGirdisi {
  dosya?: string | null; ony: string; dil?: Dil; alanlar: Record<string, string>; baslikAlanlari?: Record<string, string>; kutular?: { ad: string; zorunlu?: boolean }[]; formTuru?: string; tutar?: number | null;
  belgeSurum?: string | null; belgeAdi?: string; taraf?: string | null; kullanici?: string | null; aliciAd: string; telefon?: string | null; eposta?: string | null;
  nesneTuru?: string; nesneKimligi?: string; hazirlayan?: string | null; gun?: number; sigortaHatirlat?: boolean; webAdresi: string; konu?: string;
}

/** Modül kendi onayının sonucunu aynı işlemde kendi kaydına işler. */
export type OnaySonuc = (c: PoolClient, t: Record<string, any>, karar: 'Onaylandı' | 'Reddedildi', kayit: { kimlik: string; zaman: Date; form: any; kutular: Record<string, boolean> }) => Promise<void>;
const SONUC = new Map<string, OnaySonuc>();
export function onaySonucKaydet(ony: string, f: OnaySonuc) { SONUC.set(ony, f); }
export const onaySonucu = (ony: string) => SONUC.get(ony);
/** Form doğrulaması: beyan gibi veri alan ekranlar. Hata metni döner. */
const FORM = new Map<string, (db: Db, t: Record<string, any>, f: any) => Promise<string | null>>();
export function onayFormKaydet(tur: string, f: (db: Db, t: Record<string, any>, f: any) => Promise<string | null>) { FORM.set(tur, f); }

function onayKodu() {
  const b = randomBytes(8); let s = '';
  for (let i = 0; i < 8; i++) s += (i === 4 ? '-' : '') + KOD_ABC[b[i]! % KOD_ABC.length];
  return s;
}

/** YG-1507, YG-468: onaylı metindeki "Kutu n: ☐ ..." satırları ayrı işaretsiz kutu olur; ana metinden çıkar. */
export function kutuAyikla(metin: string): { metin: string; kutular: string[] } {
  const kutular: string[] = [];
  const y = metin.replace(/\s*Kutu(?: \d)?: ☐ ([^☐]+?)(?=\s*Kutu(?: \d)?: ☐|$)/g, (_t, k: string) => { kutular.push(k.trim()); return ''; });
  return { metin: y.trim(), kutular };
}

/** YG-465, YG-1448: onay bağlantısı e-posta ve SMS ile gider; aynı akış portal ve bağlantıda çalışır. YG-1477: vefat işaretinde onay bağlantısı açılmaz. */
export async function onayTalebiAc(c: Db, g: OnayGirdisi): Promise<{ kimlik: string; baglanti: string }> {
  if (g.dosya && (await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND vefat_isareti`, [g.dosya])).rowCount) throw Object.assign(new Error('Vefat işaretli dosyada onay bağlantısı gönderilmez.'), { statusCode: 409 });
  const dil = g.dil ?? 'tr';
  const s = (await c.query(`SELECT baslik, metin, dugme FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [g.ony, dil])).rows[0];
  if (!s) throw new Error(`Onaylı metin bulunamadı: ${g.ony} (${dil})`);
  const belirtec = rastgeleBelirtec();
  const baslik = doldur(s.baslik ?? g.ony, g.baslikAlanlari ?? g.alanlar); const metin = doldur(kutuAyikla(s.metin).metin, g.alanlar);
  const { rows } = await c.query(
    `INSERT INTO onay_talebi (dosya_ref, ony_kod, baslik, metin, dugme, dil, kutular, form_turu, tutar_eur, belge_surum_ref, belge_adi, alici_taraf_ref, alici_kullanici_ref, alici_ad, telefon, eposta, belirtec_ozeti, son_gecerlilik, nesne_turu, nesne_kimligi, hazirlayan_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17, now() + make_interval(days => $18),$19,$20,$21) RETURNING kimlik`,
    [g.dosya ?? null, g.ony, baslik, metin + (g.sigortaHatirlat ? `\n\n${SIGORTA_HATIRLATMA[dil]}` : ''), s.dugme ?? (dil === 'tr' ? 'Onaylıyorum' : 'I approve'), dil, JSON.stringify(g.kutular ?? []), g.formTuru ?? null, g.tutar ?? null, g.belgeSurum ?? null, g.belgeAdi ?? baslik, g.taraf ?? null, g.kullanici ?? null, g.aliciAd, g.telefon ?? null, g.eposta ?? null, ozet(belirtec), g.gun ?? 30, g.nesneTuru ?? null, g.nesneKimligi ?? null, g.hazirlayan ?? null]);
  const id = rows[0].kimlik as string;
  const baglanti = `${g.webAdresi}/#onay=${belirtec}`;
  const dosyaNo = g.dosya ? (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0]?.dosya_no ?? '' : '';
  const ad = g.belgeAdi ?? baslik;
  const ileti = await metinGetir(c, g.ony === 'ONY-23' ? 'BLD-05T' : g.ony === 'ONY-26' ? 'BLD-41' : 'BLD-05', dil, { /* YG-207: ONY-23'te onaylı BLD-05T; TZ-9: ONY-26'da BLD-41 */ 'Dosya No': dosyaNo, 'File No': dosyaNo, 'belge adı': ad, 'document name': ad, 'bağlantı': baglanti, link: baglanti });
  // BLD-K3: onay bağlantısı kullanıcının başlattığı gönderimdir; kapı durdurursa işlem geri alınır, kullanıcı nedeni görür (DNT12-K3 gibi).
  const gn = await disGonderSonuc(c, { olay: `onay-bag:${id}`, telefon: g.telefon, eposta: g.eposta, konu: g.konu ?? ad, metin: ileti, acil: g.ony === 'ONY-28' || g.ony === 'ONY-29', elle: true });
  if (!gn.gonderildi && (g.telefon || g.eposta)) throw Object.assign(new Error(`Onay bağlantısı gönderilemedi: ${gn.neden} Alıcı bilgisini veya belgeyi kontrol edip yeniden deneyiniz.`), { statusCode: 409 });
  if (g.kullanici) await bildir(c, { olay: `onay-bag:${id}`, kullanicilar: [g.kullanici], baslik: `Onayınızı Bekliyor: ${ad}`, ozet: dosyaNo || null });
  return { kimlik: id, baglanti };
}

/**
 * YG-573: kurumsal WhatsApp hattına "Evet" yazan kişinin numarasına kayıtlı, süresi dolmamış bekleyen onay talebi varsa
 * bağlantı yenilenir (eski bağlantı geçersiz olur) ve aynı onaylı metinle (BLD-05 / BLD-05T / BLD-41) WhatsApp'tan gönderilir.
 */
export async function onayBaglantisiYenile(c: Db, numara: string, webAdresi: string): Promise<string | null> {
  const t = (await c.query(`SELECT t.kimlik, t.ony_kod, t.dil, t.belge_adi, t.baslik, t.telefon, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM onay_talebi t LEFT JOIN dosya d ON d.kimlik = t.dosya_ref
    WHERE t.durum = 'Bekliyor' AND t.son_gecerlilik > now() AND right(regexp_replace(coalesce(t.telefon, ''), '\\D', '', 'g'), 10) = $1 AND NOT coalesce(d.vefat_isareti, false) ORDER BY t.olusturma_zamani DESC LIMIT 1`, [numara.slice(-10)])).rows[0];
  if (!t) return null;
  const belirtec = rastgeleBelirtec();
  await c.query(`UPDATE onay_talebi SET belirtec_ozeti = $2 WHERE kimlik = $1`, [t.kimlik, ozet(belirtec)]);
  const baglanti = `${webAdresi}/#onay=${belirtec}`; const ad = t.belge_adi ?? t.baslik; const dosyaNo = t.dosya_no ?? '';
  const ileti = await metinGetir(c, t.ony_kod === 'ONY-23' ? 'BLD-05T' : t.ony_kod === 'ONY-26' ? 'BLD-41' : 'BLD-05', t.dil, { 'Dosya No': dosyaNo, 'File No': dosyaNo, 'belge adı': ad, 'document name': ad, 'bağlantı': baglanti, link: baglanti });
  await (await import('./bildirim.js')).whatsappKuyrugaAl(c, { olay: `onay-evet:${t.kimlik}:${Date.now()}`, telefon: t.telefon, konu: ad, metin: ileti, oncelik: 'Yüksek' });
  return t.kimlik as string;
}

export function onayYollari(s: FastifyInstance, b: Baglam) {
  const bul = async (db: Db, belirtec: string) => {
    if (!/^[A-Za-z0-9_-]{20,}$/.test(belirtec)) return undefined;
    const t = (await db.query(`SELECT t.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.vefat_isareti, (SELECT x.aktif FROM dosya_tarafi x WHERE x.kimlik = t.alici_taraf_ref) AS alici_aktif FROM onay_talebi t LEFT JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.belirtec_ozeti = $1 OR t.portal_belirtec_ozeti = $1`, [ozet(belirtec)])).rows[0];
    return t;
  };
  const GECERSIZ = 'Bu onay bağlantısı geçersizdir.';
  const ekran = (t: Record<string, any>) => ({
    baslik: t.baslik, metin: t.metin, dugme: t.dugme, dil: t.dil, kutular: t.kutular, formTuru: t.form_turu, secenekler: t.secenekler ?? null, durum: t.durum, onyKod: t.ony_kod, belgeAdi: t.belge_adi, dosyaNo: t.dosya_no ?? null, sonGecerlilik: t.son_gecerlilik,
    // YG-479, K-168: SMS iki kez ulaşmazsa veya yurt dışı numarada e-posta kodu seçilebilir.
    epostaKodu: Boolean(t.eposta) && (t.sms_gonderim_sayisi >= 2 || Boolean(t.sms_hata_zamani) || !t.telefon || !String(t.telefon).startsWith('+90')),
    telefonSonu: t.telefon ? String(t.telefon).slice(-2) : null,
    // S4: onay düğmesi kanaldan bağımsızdır ("Onaylıyorum"); geçerli kodun gerçek kanalı düğmenin üstündeki bilgi satırında yazılır.
    kodKanali: t.kod_ozeti && t.kod_son && new Date(t.kod_son) > new Date() ? (t.kod_kanali ?? null) : null,
  });
  // DNT-165: alıcı tarafın dosya ilişkisi bitirildiyse (eski sahip, değişen yetkili malik) bekleyen onay artık verilemez.
  const gecerli = (t: Record<string, any>) => t.durum === 'Bekliyor' && new Date(t.son_gecerlilik) > new Date() && !t.vefat_isareti && t.alici_aktif !== false;

  // YG-1433: uygulama kurmadan bağlantı + kodla. Bağlantıyı açan yalnız kendisine gönderilen ekranı görür.
  s.get('/onay/:belirtec', async (i, y) => {
    const t = await bul(b.db, (i.params as { belirtec: string }).belirtec);
    if (!t) return y.code(404).send({ hata: GECERSIZ });
    if (t.durum === 'Bekliyor' && new Date(t.son_gecerlilik) <= new Date()) await b.db.query(`UPDATE onay_talebi SET durum = 'Süresi Doldu' WHERE kimlik = $1 AND durum = 'Bekliyor'`, [t.kimlik]); // DNT-33: o anda verilen karar ezilmez
    // YG-467: ekranın (ön bilgilendirme formunun) ilk gösterildiği an kaydedilir.
    else if (t.durum === 'Bekliyor') await b.db.query(`UPDATE onay_talebi SET gosterim_zamani = now() WHERE kimlik = $1 AND gosterim_zamani IS NULL`, [t.kimlik]);
    // U2-006 (K37), Y-01 (K38): onaya sunulan belgelerin durumu. Belge onaydan önce üretilir (teslimde teslim başlarken); hazır değilse ekran açılırken eksik belge
    // kuyruğa alınır ve hemen üretilir. Düğme yalnız belge gerçekten üretim sırasındayken ("hazirlaniyor") bekler; üretilemeyen belge (üç deneme sonunda Başarısız,
    // Dosya Sorumlusuna kart düşer) onayı kilitlemez. Müşteriye süre sözü verilmez.
    const belgeler = t.dosya_ref ? await onayBelgeleri(t, t.durum === 'Bekliyor' && gecerli(t), i.log) : [];
    return { ...ekran(t), durum: t.durum === 'Bekliyor' && !gecerli(t) ? 'Süresi Doldu' : t.durum, belgeler };
  });

  /**
   * K32 (U1-070): onay metnindeki belge bağlantısı. Onay bağlantısına sahip kişi, onayına sunulan belgenin (dosyanın o türdeki en son üretilmiş belgesi) PDF'ini
   * tarayıcıda açar. Yalnız onay metninde geçen belge türleri; onay geçerli değilse belge açılmaz.
   */
  const ONAY_BELGELERI: Record<string, string> = { 'Teslim Tutanağı': 'Teslim Tutanağı', 'Garanti Bilgisi': 'Garanti Belgesi', 'Garanti Belgesi': 'Garanti Belgesi', 'Fiyat Teklifi': 'Fiyat Teklifi', 'Ön Bilgilendirme Formu': 'Ön Bilgilendirme Formu' };
  /** Y-01 (K38): onay metninde geçen belgelerin durumu; uretilebilir ise eksik teslim belgesi kuyruğa alınır ve bu dosyanın bekleyen onay belgeleri hemen üretilir. */
  async function onayBelgeleri(t: Record<string, any>, uretilebilir: boolean, log: { warn: (o: object, m: string) => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const adlar = Object.keys(ONAY_BELGELERI).filter((ad) => String(t.metin ?? '').includes(ad)); if (!adlar.length) return [];
    const turler = [...new Set(adlar.map((ad) => ONAY_BELGELERI[ad]!))];
    const oku = async () => new Map((await b.db.query(`SELECT tur, bool_or(durum = 'Üretildi') hazir, bool_or(durum = 'Bekliyor') bekliyor FROM belge_uretim WHERE dosya_ref = $1 AND tur = ANY($2::text[]) GROUP BY tur`, [t.dosya_ref, turler])).rows.map((r) => [r.tur as string, r as { hazir: boolean; bekliyor: boolean }]));
    let d = await oku();
    if (uretilebilir && turler.some((x) => !d.get(x)?.hazir)) {
      try {
        if (t.ony_kod === 'ONY-27') await (await import('./ticari.js')).teslimBelgeleriniHazirla(b.db, t.dosya_ref);
        await (await import('./belge_uret.js')).belgeKuyruguIsle(b, 4, { dosya: t.dosya_ref, turler });
      } catch (e) { log.warn({ hata: (e as Error).message }, 'Onay belgesi hemen üretilemedi; zamanlanmış iş yeniden dener'); }
      d = await oku();
    }
    return adlar.map((ad) => { const x = d.get(ONAY_BELGELERI[ad]!); return { ad, hazir: Boolean(x?.hazir), hazirlaniyor: !x?.hazir && Boolean(x?.bekliyor) }; });
  }
  s.get('/onay/:belirtec/belge', async (i, y) => {
    const t = await bul(b.db, (i.params as { belirtec: string }).belirtec); const ad = String((i.query as { ad?: string }).ad ?? '');
    const tur = ONAY_BELGELERI[ad];
    if (!t || !t.dosya_ref || !tur || !String(t.metin ?? '').includes(ad)) return y.code(404).send({ hata: 'Belge bulunamadı; Dosya Sorumlunuzla iletişime geçmenizi rica ederiz.' });
    const s0 = (await b.db.query(`SELECT v.dosya_adi, v.depo_anahtari FROM belge_uretim u JOIN belge_surum v ON v.kimlik = u.surum_ref WHERE u.dosya_ref = $1 AND u.tur = $2 AND u.durum = 'Üretildi' ORDER BY u.olusturma_zamani DESC LIMIT 1`, [t.dosya_ref, tur])).rows[0];
    if (!s0) return y.code(404).send({ hata: 'Belge henüz hazır değildir; hazır olduğunda onay ekranınızda görüntüleyebilirsiniz. Dilerseniz Dosya Sorumlunuzdan destek rica edebilirsiniz.' }); // Y-01 (K38): süre sözü verilmez
    const { Depo } = await import('./depo.js'); const depo = b.depo ?? new Depo();
    await izYaz(b.db, { eylem: 'Onay Belgesi Görüntülendi', nesneTuru: 'Onay Talebi', nesneKimligi: t.kimlik, yeni: { tur }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', 'application/pdf').header('content-disposition', `inline; filename="${encodeURIComponent(s0.dosya_adi)}"`).header('x-content-type-options', 'nosniff').send(depo.bagla(s0.depo_anahtari));
  });

  s.post('/onay/:belirtec/kod', async (i, y) => {
    const t = await bul(b.db, (i.params as { belirtec: string }).belirtec); const { kanal } = (i.body ?? {}) as { kanal?: string };
    if (!t) return y.code(404).send({ hata: GECERSIZ });
    if (!gecerli(t)) return y.code(409).send({ hata: 'Bu onay artık açık değildir.' });
    if (t.adina_onay_sahibi && !(await (await import('./yetki_ek.js')).devirGecerli(b.db, t.kimlik))) return y.code(403).send({ hata: 'Yetki belgeniz bu onayı artık kapsamıyor; onay yat sahibine iade edilecektir.' }); // DNT-166
    if (t.toplam_hatali_deneme >= TOPLAM_HATALI) return y.code(423).send({ hata: KILITLI });
    if (t.kod_gonderim && Date.now() - new Date(t.kod_gonderim).getTime() < YENI_KOD_SN * 1000) return y.code(429).send({ hata: 'Yeni kod için bir dakika bekleyiniz.' });
    const eposta = kanal === 'E-posta';
    if (eposta && !ekran(t).epostaKodu) return y.code(403).send({ hata: 'E-posta kodu bu onay için açık değildir.' });
    if (!eposta && !t.telefon) return y.code(400).send({ hata: 'Kayıtlı telefon yok; Dosya Sorumlunuza başvurunuz.' });
    // DNT-165: eşzamanlı kod isteklerinden yalnız biri gönderim yapar (60 saniye kuralı kilitli değildi; birden çok SMS gidebiliyordu).
    if (!(await b.db.query(`UPDATE onay_talebi SET kod_gonderim = now() WHERE kimlik = $1 AND (kod_gonderim IS NULL OR kod_gonderim < now() - make_interval(secs => $2))`, [t.kimlik, YENI_KOD_SN])).rowCount) return y.code(429).send({ hata: 'Yeni kod için bir dakika bekleyiniz.' });
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const baglanti = `${b.webAdresi}/#onay=${(i.params as { belirtec: string }).belirtec}`;
    const metin = await metinGetir(b.db, 'ONY-20', t.dil, { kod, code: kod, 'bağlantı': baglanti, link: baglanti });
    if (eposta) { // KOD-2 (CEO 02.01.2027): e-posta SMS biçiminde tek satır değil; alıcının üslubuyla hitaplı ve nazik (müşteri) ya da saygılı ve net (çözüm ortağı) gövde
      const ke = await import('./kod_eposta.js');
      const grup = t.alici_kullanici_ref ? ((await b.db.query(`SELECT kullanici_grubu FROM kullanici_hesabi WHERE kimlik = $1`, [t.alici_kullanici_ref])).rows[0]?.kullanici_grubu as string | undefined) : undefined;
      const e = await ke.kodEpostasi(b.db, { kod, uslup: grup ? ke.kodUslubu(grup) : 'musteri', amac: 'onay', ad: t.alici_ad, baglanti, gecerlilikDk: KOD_DK, dil: t.dil === 'en' ? 'en' : 'tr' });
      await b.eposta.gonder(t.eposta, e.metin, undefined, e.konu);
    }
    else {
      try { await b.sms.gonder(t.telefon, metin); } catch (e) {
        // ALT-5, YG-1952: tek sağlayıcı kesilince kod e-postayla istenebilir; kesinti görünür olur.
        await b.db.query(`UPDATE onay_talebi SET sms_hata_zamani = now(), kod_gonderim = NULL WHERE kimlik = $1`, [t.kimlik]); // DNT-165: SMS gitmediyse e-posta kodu beklemeden istenebilir
        await izYaz(b.db, { eylem: 'Onay Kodu Gönderilemedi', nesneTuru: 'Onay Talebi', nesneKimligi: t.kimlik, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
        i.log.error({ hata: (e as Error).message }, 'SMS gönderilemedi');
        await smsKesintisiBildir(b.db);
        return y.code(503).send({ hata: t.eposta ? 'SMS şu anda gönderilemiyor. Kodu e-postayla istemenizi rica ederiz.' : 'SMS şu anda gönderilemiyor. Kayıtlı e-posta adresiniz bulunmadığından Dosya Sorumlunuza başvurmanızı rica ederiz.' });
      }
    }
    await b.db.query(`UPDATE onay_talebi SET kod_ozeti = $2, kod_son = now() + make_interval(mins => $3), kod_gonderim = now(), kod_kanali = CASE WHEN $4 > 0 THEN 'SMS Kodu' ELSE 'E-posta Kodu' END, kod_deneme = 0, sms_gonderim_sayisi = sms_gonderim_sayisi + $4 WHERE kimlik = $1`, [t.kimlik, ozet(t.kimlik + kod), KOD_DK, eposta ? 0 : 1]);
    await izYaz(b.db, { eylem: 'Onay Kodu Gönderildi', nesneTuru: 'Onay Talebi', nesneKimligi: t.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { gonderildi: true, kanal: eposta ? 'E-posta' : 'SMS' };
  });

  // YG-466, YG-1507: tek düğme + kod. Zorunlu kutu işaretlenmeden onay verilmez. Onay belgenin bu sürümüne bağlanır.
  s.post('/onay/:belirtec/karar', async (i, y) => {
    const belirtec = (i.params as { belirtec: string }).belirtec;
    const g = (i.body ?? {}) as { karar?: string; kod?: string; kutular?: Record<string, boolean>; form?: any };
    const karar: 'Onaylandı' | 'Reddedildi' = g.karar === 'Reddet' ? 'Reddedildi' : 'Onaylandı';
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      const onk = await bul(c, belirtec);
      if (!onk) return dur(404, GECERSIZ);
      const t = (await c.query(`SELECT t.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.vefat_isareti, (SELECT x.aktif FROM dosya_tarafi x WHERE x.kimlik = t.alici_taraf_ref) AS alici_aktif FROM onay_talebi t LEFT JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1 FOR UPDATE OF t`, [onk.kimlik])).rows[0];
      if (!gecerli(t)) return dur(409, 'Bu onay artık açık değildir.');
      if (t.adina_onay_sahibi && !(await (await import('./yetki_ek.js')).devirGecerli(c, t.kimlik))) return dur(403, 'Yetki belgeniz bu onayı artık kapsamıyor; onay yat sahibine iade edilecektir.'); // DNT-166: devirden sonra süresi dolan ya da daralan yetki
      if (t.alici_kullanici_ref) { const oe = await (await import('./kurumsal.js')).onayEngeli(c, t.alici_kullanici_ref, t.tutar_eur === null ? null : Number(t.tutar_eur)); if (oe) return dur(403, oe); } // DNT-165: portaldaki kurumsal rol ve Ek-2 sınırı bağlantıdan verilen kararda da uygulanır
      if (t.ony_kod === 'ONY-23' && !t.gosterim_zamani) return dur(409, 'Ön bilgilendirme formu görüntülenmeden onay verilemez.'); // YG-467
      // K32 (U1-073): kod onay talebine bağlıdır; sayfa yeniden açılınca geçersizleşmez, yalnız süresi dolunca. Süresi dolan kodda yeni kod istenir.
      if (!t.kod_ozeti) return dur(400, 'Lütfen önce doğrulama kodunu istemenizi rica ederiz.') /* U2-035 (K37) */;
      if (new Date(t.kod_son) <= new Date()) return dur(400, 'Kodun süresi doldu; lütfen yeni kod isteyiniz.');
      if (t.toplam_hatali_deneme >= TOPLAM_HATALI) return dur(423, KILITLI);
      if (t.kod_deneme >= AZAMI_DENEME) return dur(423, 'Çok fazla hatalı deneme; yeni kod alınız.');
      if (ozet(t.kimlik + String(g.kod ?? '')) !== t.kod_ozeti) {
        await c.query(`UPDATE onay_talebi SET kod_deneme = kod_deneme + 1, toplam_hatali_deneme = toplam_hatali_deneme + 1 WHERE kimlik = $1`, [t.kimlik]);
        await izYaz(c, { eylem: 'Onay Kodu Denemesi', nesneTuru: 'Onay Talebi', nesneKimligi: t.kimlik, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
        if (t.toplam_hatali_deneme + 1 === TOPLAM_HATALI) await (await import('./kimlik.js')).guvenlikEkibineBildir(b.db, `onay-kilit:${t.kimlik}`, '⚠ Onay Bağlantısı Kilitlendi', `${t.dosya_no ?? 'Dosyasız'} onay bağlantısında ${TOPLAM_HATALI} hatalı kod denendi; bağlantı kodla açılmaz.`);
        return y.code(401).send({ hata: 'Girdiğiniz kod eşleşmedi; lütfen size gönderilen son kodu yazar mısınız?' } /* U2-035 (K37) */); // K32 (U1-072)
      }
      const kutular = g.kutular ?? {};
      if (karar === 'Onaylandı') for (const k of t.kutular as { ad: string; zorunlu?: boolean }[]) if (k.zorunlu && !kutular[k.ad]) return dur(400, `Lütfen işaretleyiniz: ${k.ad}`);
      if (t.form_turu && karar === 'Onaylandı') { const h = await FORM.get(t.form_turu)?.(c, t, g.form); if (h) return dur(400, h); }
      const zaman = new Date(); const kod = onayKodu();
      // Y-01 (K38): talepte belge sürümü yoksa (ör. teslim tutanağı onaydan önce üretildi) onay, yat sahibinin ekranda gördüğü belgenin son üretilen sürümüne bağlanır (YG-1507).
      if (!t.belge_surum_ref && t.dosya_ref && ONAY_BELGELERI[t.belge_adi]) t.belge_surum_ref = (await c.query(`SELECT surum_ref FROM belge_uretim WHERE dosya_ref = $1 AND tur = $2 AND durum = 'Üretildi' ORDER BY olusturma_zamani DESC LIMIT 1`, [t.dosya_ref, ONAY_BELGELERI[t.belge_adi]])).rows[0]?.surum_ref ?? null;
      await c.query(`UPDATE onay_talebi SET durum = $2, karar_zamani = $3, kod_ozeti = NULL WHERE kimlik = $1`, [t.kimlik, karar, zaman]);
      const kayit = (await c.query(
        `INSERT INTO yatonet_onay_kaydi (onay_talebi_ref, karar, onaylanan_belge_surum_ref, metin_ozeti, kutu_cevaplari, form_verisi, onaylayan_ad, onaylayan_taraf_ref, onaylayan_kullanici_ref, kanal, onay_kodu, adres, onay_zamani) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING kimlik`,
        [t.kimlik, karar, t.belge_surum_ref, createHash('sha256').update(t.metin).digest('hex'), JSON.stringify(kutular), g.form === undefined ? null : JSON.stringify(g.form), t.alici_ad, t.alici_taraf_ref, t.alici_kullanici_ref, t.kod_kanali ?? (t.sms_gonderim_sayisi > 0 ? 'SMS Kodu' : 'E-posta Kodu'), kod, i.ip.slice(0, 100), zaman])).rows[0];
      await SONUC.get(t.ony_kod)?.(c, t, karar, { kimlik: kayit.kimlik, zaman, form: g.form, kutular });
      // YG-466: onay sonrası kalıcı veri saklayıcıyla iletilir; iletim kuyrukta kayda geçer.
      if (karar === 'Onaylandı' && t.eposta) {
        const tarih = `${gunAy(zaman)} ${zaman.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}`;
        const m = await metinGetir(c, 'ONY-21', t.dil, { 'Belge adı': t.belge_adi, 'document name': t.belge_adi, 'Sürüm': 'Rev.1', version: 'Rev.1', 'tarih saat': tarih, 'date time': tarih });
        const gon = { olay: `onay-sonuc:${t.kimlik}`, eposta: t.eposta as string, konu: t.belge_adi as string, metin: `${m} Onay kodu: ${kod}`, acil: true };
        // YG-558: dosyaya bağlı onayda belge PDF olarak eklenir; kuyruk işlenince gider.
        // YG-1514: bireysel teklif onayında ön bilgilendirme formu Onay Kaydı kutusuyla yeniden üretilir ve aynı iletiye eklenir.
        if (t.dosya_ref && t.ony_kod === 'ONY-23' && t.nesne_kimligi && (await c.query(`SELECT 1 FROM belge_uretim WHERE tur = 'Ön Bilgilendirme Formu' AND nesne = $1`, [t.nesne_kimligi])).rowCount) await belgeUret(c, { tur: 'Ön Bilgilendirme Formu', nesne: t.nesne_kimligi, dosya: t.dosya_ref });
        if (t.dosya_ref) await belgeUret(c, { tur: 'Onay Belgesi', nesne: t.kimlik, dosya: t.dosya_ref, gonder: { ...gon, ekle: t.ony_kod === 'ONY-23' ? ['Fiyat Teklifi', 'Ön Bilgilendirme Formu'] : t.ony_kod === 'ONY-27' ? ['Teslim Tutanağı'] : undefined } });
        else await disGonder(c, gon);
      } else if (karar === 'Onaylandı') { // YG-207, YG-239: e-postası olmayan alıcıya kalıcı saklayıcıyla iletim
        const tarih = `${gunAy(zaman)} ${zaman.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}`;
        const m = await metinGetir(c, 'ONY-21', t.dil, { 'Belge adı': t.belge_adi, 'document name': t.belge_adi, 'Sürüm': 'Rev.1', version: 'Rev.1', 'tarih saat': tarih, 'date time': tarih });
        await (await import('./onay_iletim.js')).epostasizIletim(c, t, `${m} Onay kodu: ${kod}`, b.webAdresi);
      }
      // YG-161: kim, hangi sıfatla, hangi dayanakla, hangi tutarı onayladı.
      await c.query(`UPDATE yatonet_onay_kaydi SET tutar_eur = $2, temsil_sifati = (SELECT taraf_rolu FROM dosya_tarafi WHERE kimlik = $3), yetki_dayanagi = (SELECT y.yetki_dayanagi_turu FROM yetki_kaydi y WHERE y.dosya_tarafi_ref = $3 ORDER BY y.belge_tarihi DESC LIMIT 1) WHERE onay_talebi_ref = $1`, [t.kimlik, t.tutar_eur ?? null, t.alici_taraf_ref ?? null]);
      if (t.hazirlayan_ref) await bildir(c, { olay: `onay-karar:${t.kimlik}`, kullanicilar: [t.hazirlayan_ref], baslik: `${karar}: ${t.belge_adi}`, ozet: t.dosya_no, eposta: true });
      await izYaz(c, { eylem: `YATONET 360 Onayı: ${karar}`, aktor: t.alici_kullanici_ref, nesneTuru: 'Onay Talebi', nesneKimligi: t.kimlik, yeni: { ony: t.ony_kod, kod }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Bağlantı' });
      await c.query('COMMIT');
      return { durum: karar, onayKodu: kod };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}
