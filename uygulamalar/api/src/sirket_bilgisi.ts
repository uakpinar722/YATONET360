import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { anahtarla } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * TN-23, YG-1567, YG-1523: şirket bilgileri (7/24 Destek Hattı, genel telefon ve e-posta, web adresi, MERSİS ve ticaret sicil numarası) program içinden girilir.
 * Değerler uydurulmaz; girilene kadar ilgili blok (M8, Destek Hattı düğmesi, PDF alt bilgisi) gösterilmez. Girişi CEO yapar; her değişiklik denetim izine yazılır.
 */
/**
 * DSH-1 (CEO 11.12.2026): 7/24 Destek Hattı yalnız acil ihbar bildirimlerinde kullanılır; rutin işlerde (giriş ve hesap uyarıları, kurulum rehberi,
 * yazışma) kurumsal numara (Genel Telefon) kullanılır. Numara girilmemişse ifade numarasız kalır; numara uydurulmaz.
 */
export async function kurumsalHat(db: { query: (s: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }): Promise<string | null> {
  return ((await db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = 'genel_telefon'`)).rows[0]?.deger as string | undefined) ?? null;
}
/** Rutin uyarılarda "kurumsal hattımızı (+90 …)"; cümle başında cumleBasi ile büyük harfle kullanılır. */
export async function kurumsalHatMetni(db: Parameters<typeof kurumsalHat>[0]): Promise<string> {
  const t = await kurumsalHat(db); return t ? `kurumsal hattımızı (${t})` : 'kurumsal hattımızı';
}
export const cumleBasi = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

// VSH-1 (CEO 14.12.2026): her bilginin sahibi birimdir; giriş o birimin ekibine (ve vekiline) açıktır, CEO dahil diğerleri görür.
export const SIRKET_ALANLARI: Record<string, { ad: string; desen: RegExp; ornek: string; sahip: string }> = {
  destek_hatti: { ad: '7/24 Destek Hattı', desen: /^\+?[0-9 ]{7,20}$/, ornek: '+90 ...', sahip: 'Teknik ve Operasyon Direktörlüğü' },
  genel_telefon: { ad: 'Genel Telefon', desen: /^\+?[0-9 ]{7,20}$/, ornek: '+90 ...', sahip: 'Ticari İşler Direktörlüğü' },
  genel_eposta: { ad: 'Genel E-posta', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'info@...', sahip: 'Strateji ve Paydaş İlişkileri Direktörlüğü' },
  operasyon_eposta: { ad: 'Operasyon E-posta (İhbar Alındı 7/24 Destek Hattı satırı)', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'operasyon@...', sahip: 'Teknik ve Operasyon Direktörlüğü' }, // CEO 07.12.2026
  portal_eposta: { ad: 'Portal E-posta (giriş ve kullanım soruları)', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'portal@...', sahip: 'Ticari İşler Direktörlüğü' }, // YG-1581, K-228 B1
  web_adresi: { ad: 'Web Adresi', desen: /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i, ornek: 'www....', sahip: 'Ticari İşler Direktörlüğü' },
  mersis_no: { ad: 'MERSİS No', desen: /^[0-9]{16}$/, ornek: '16 hane', sahip: 'Hukuk, Risk ve Uyum Direktörlüğü' },
  ticaret_sicil_no: { ad: 'Ticaret Sicil No', desen: /^[0-9A-Za-z/-]{3,30}$/, ornek: '', sahip: 'Hukuk, Risk ve Uyum Direktörlüğü' },
  mobil_ios_baglanti: { ad: 'App Store Bağlantısı (listelenmemiş)', desen: /^https:\/\/apps\.apple\.com\/\S+$/, ornek: 'https://apps.apple.com/...', sahip: 'Ticari İşler Direktörlüğü' }, // YG-489
  mobil_android_apk: { ad: 'Android APK Adresi', desen: /^https:\/\/\S+\.apk$/, ornek: 'https://.../yatonet360.apk', sahip: 'Ticari İşler Direktörlüğü' }, // YG-489
  lgm_odeme_bilgileri: { ad: 'Ödeme Bilgileri (banka, hesap adı, IBAN; BLD-32)', desen: /^[\s\S]{10,300}$/, ornek: 'Banka · Hesap adı · TR..', sahip: 'Ticari İşler Direktörlüğü' }, // YG-1446
};
/** HSP-1 (CEO 10.12.2026): LGM banka hesapları; teklif EUR bazındadır, ödeme TL, EUR, USD veya GBP hesabından herhangi birine yapılabilir. */
export type LgmHesap = { kimlik: string; banka: string; para_birimi: string; iban: string; swift: string | null; hesap_adi: string; sira: number; aktif: boolean };
export const ibanBicim = (i: string) => i.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();
export async function lgmBankaHesaplari(db: import('pg').Pool | import('pg').PoolClient, hepsi = false): Promise<LgmHesap[]> {
  return (await db.query(`SELECT kimlik, banka, para_birimi, iban, swift, hesap_adi, sira, aktif FROM lgm_banka_hesabi ${hepsi ? '' : 'WHERE aktif'} ORDER BY sira, banka, para_birimi`)).rows;
}
/** Ödeme bilgisi metni (BLD-32 vb.): hesap adı bir kez, ardından her hesap; hesap yoksa null. */
export async function lgmHesapMetni(db: import('pg').Pool | import('pg').PoolClient, dil: 'tr' | 'en' = 'tr'): Promise<string | null> {
  const l = await lgmBankaHesaplari(db); if (!l.length) return null;
  return [`${dil === 'en' ? 'Account name' : 'Hesap adı'}: ${l[0]!.hesap_adi}`, ...l.map((h) => `${h.banka} ${h.para_birimi}: ${ibanBicim(h.iban)}${h.swift ? ` (SWIFT ${h.swift})` : ''}`)].join('\n');
}
/** Şirket bilgisi değeri; girilmemişse null (uydurulmaz). */
export const sirketBilgisi = async (db: import('pg').Pool | import('pg').PoolClient, anahtar: string) => ((await db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = $1`, [anahtar])).rows[0]?.deger as string | undefined) ?? null;

export function sirketBilgisiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  /** VSH-1: kişi birimde etkin role veya o birimdeki bir rolün etkin vekâletine sahipse; CEO kayıt girmez (CEO-1). */
  const birimde = async (k: string, birim: string) => !(await ceo(k)) && Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_sahibi_birim = $2
      UNION ALL SELECT 1 FROM vekalet v JOIN rol x ON x.kimlik = v.rol_ref WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date AND x.rol_sahibi_birim = $2 LIMIT 1`, [k, birim])).rowCount);
  const BANKA_SAHIBI = 'Ticari İşler Direktörlüğü';
  const ceo = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'CEO' LIMIT 1`, [k])).rowCount);

  // HSP-1, VSH-1: banka hesapları LGM personeline görünür; ekleme, SWIFT ve etkinlik değişikliğini Ticari İşler Direktörlüğü yapar; her değişiklik denetim izine yazılır.
  // YG-1159: banka alanı yalnız mali, ticari ve yönetim rollerine görünür (hesaplar teklif belgesinde müşteriye zaten gider; program içi liste sınırlıdır).
  const HESAP_GORUR = ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı'];
  s.get('/lgm-banka-hesaplari', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü' || !(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [i.oturum!.kullanici, HESAP_GORUR])).rowCount) return yok(y);
    return { duzenler: await birimde(i.oturum!.kullanici, BANKA_SAHIBI), sahip: BANKA_SAHIBI, hesaplar: await lgmBankaHesaplari(b.db, true) };
  });
  s.post('/lgm-banka-hesabi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await birimde(o.kullanici, BANKA_SAHIBI))) return y.code(403).send({ hata: `Banka hesaplarını ${BANKA_SAHIBI} düzenler.` }); // VSH-1
    const g = (i.body ?? {}) as { kimlik?: string; banka?: string; paraBirimi?: string; iban?: string; swift?: string; aktif?: boolean };
    const sw = g.swift === undefined ? undefined : (g.swift ?? '').trim().toUpperCase() || null; // DNT-91: null SWIFT'i temizler
    if (sw && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(sw)) return y.code(400).send({ hata: 'SWIFT kodu 8 veya 11 karakter olmalıdır.' });
    if (g.kimlik) {
      const r = await b.db.query(`UPDATE lgm_banka_hesabi SET swift = CASE WHEN $2::boolean THEN $3 ELSE swift END, aktif = coalesce($4, aktif), guncelleyen_ref = $5, guncelleme_zamani = now() WHERE kimlik = $1 RETURNING kimlik`, [g.kimlik, sw !== undefined, sw ?? null, typeof g.aktif === 'boolean' ? g.aktif : null, o.kullanici]);
      if (!r.rowCount) return yok(y);
    } else {
      const iban = (g.iban ?? '').replace(/\s/g, '').toUpperCase();
      if (!g.banka?.trim() || !['EUR', 'USD', 'GBP', 'TL'].includes(g.paraBirimi ?? '') || !(await import('./ticari.js')).ibanGecerli(iban)) return y.code(400).send({ hata: 'Banka, para birimi ve geçerli bir TR IBAN giriniz.' });
      const ad = (await lgmBankaHesaplari(b.db, true))[0]?.hesap_adi ?? 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ';
      await b.db.query(`INSERT INTO lgm_banka_hesabi (banka, para_birimi, iban, swift, hesap_adi, sira, guncelleyen_ref) VALUES ($1,$2,$3,$4,$5,(SELECT coalesce(max(sira), 0) + 10 FROM lgm_banka_hesabi),$6)`, [g.banka.trim(), g.paraBirimi, iban, sw ?? null, ad, o.kullanici]);
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'LGM Banka Hesabı', nesneTuru: 'Banka Hesabı', nesneKimligi: g.kimlik ?? g.iban ?? '', yeni: { swift: sw, aktif: g.aktif, banka: g.banka, paraBirimi: g.paraBirimi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { hesaplar: await lgmBankaHesaplari(b.db, true) };
  });
  // Giriş ekranı ve portallar için: yalnız Destek Hattı numarası, oturumsuz; girilmemişse null.
  s.get('/destek-hatti', async () => ({ telefon: ((await b.db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = 'destek_hatti'`)).rows[0]?.deger as string | undefined) ?? null }));

  // YG-1581: Yardım sayfası iletişim bloğu; oturumsuz, yalnız kamuya açık iletişim bilgileri (girilmemiş alan null).
  s.get('/iletisim-bilgileri', async () => {
    const m = new Map((await b.db.query(`SELECT anahtar, deger FROM sirket_bilgisi WHERE anahtar IN ('genel_telefon', 'destek_hatti', 'genel_eposta', 'portal_eposta', 'web_adresi')`)).rows.map((r) => [r.anahtar as string, r.deger as string]));
    return { genelTelefon: m.get('genel_telefon') ?? null, destekHatti: m.get('destek_hatti') ?? null, genelEposta: m.get('genel_eposta') ?? null, portalEposta: m.get('portal_eposta') ?? null, webAdresi: m.get('web_adresi') ?? null };
  });
  s.get('/sirket-bilgisi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const m = new Map((await b.db.query(`SELECT anahtar, deger FROM sirket_bilgisi`)).rows.map((r) => [r.anahtar as string, r.deger as string]));
    const alanlar = await Promise.all(Object.entries(SIRKET_ALANLARI).map(async ([k, v]) => ({ anahtar: k, ad: v.ad, ornek: v.ornek, sahip: v.sahip, duzenler: await birimde(o.kullanici, v.sahip), deger: m.get(k) ?? null })));
    return { duzenler: alanlar.some((x) => x.duzenler), alanlar };
  });
  s.post('/sirket-bilgisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { anahtar?: string; deger?: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const a = anahtarla(SIRKET_ALANLARI, g.anahtar); const d = g.deger?.trim() ?? '';
    if (!a) return y.code(400).send({ hata: 'Şirket bilgisi alanını listeden seçiniz.' });
    if (!(await birimde(o.kullanici, a.sahip))) return y.code(403).send({ hata: `${a.ad} bilgisini ${a.sahip} girer.` }); // VSH-1
    if (!a.desen.test(d)) return y.code(400).send({ hata: `${a.ad} biçimi geçersiz.` });
    const eski = (await b.db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = $1`, [g.anahtar])).rows[0]?.deger ?? null;
    await b.db.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ($1,$2) ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`, [g.anahtar, d]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Şirket Bilgisi Güncellendi', nesneTuru: 'Şirket Bilgisi', nesneKimligi: g.anahtar!, eski: { deger: eski }, yeni: { deger: d }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
