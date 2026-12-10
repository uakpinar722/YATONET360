import type { FastifyInstance, FastifyReply } from 'fastify';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

/**
 * TN-23, YG-1567, YG-1523: şirket bilgileri (7/24 Destek Hattı, genel telefon ve e-posta, web adresi, MERSİS ve ticaret sicil numarası) program içinden girilir.
 * Değerler uydurulmaz; girilene kadar ilgili blok (M8, Destek Hattı düğmesi, PDF alt bilgisi) gösterilmez. Girişi CEO yapar; her değişiklik denetim izine yazılır.
 */
export const SIRKET_ALANLARI: Record<string, { ad: string; desen: RegExp; ornek: string }> = {
  destek_hatti: { ad: '7/24 Destek Hattı', desen: /^\+?[0-9 ]{7,20}$/, ornek: '+90 ...' },
  genel_telefon: { ad: 'Genel Telefon', desen: /^\+?[0-9 ]{7,20}$/, ornek: '+90 ...' },
  genel_eposta: { ad: 'Genel E-posta', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'info@...' },
  operasyon_eposta: { ad: 'Operasyon E-posta (İhbar Alındı 7/24 Destek Hattı satırı)', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'operasyon@...' }, // CEO 07.12.2026
  portal_eposta: { ad: 'Portal E-posta (giriş ve kullanım soruları)', desen: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, ornek: 'portal@...' }, // YG-1581, K-228 B1
  web_adresi: { ad: 'Web Adresi', desen: /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i, ornek: 'www....' },
  mersis_no: { ad: 'MERSİS No', desen: /^[0-9]{16}$/, ornek: '16 hane' },
  ticaret_sicil_no: { ad: 'Ticaret Sicil No', desen: /^[0-9A-Za-z/-]{3,30}$/, ornek: '' },
  mobil_ios_baglanti: { ad: 'App Store Bağlantısı (listelenmemiş)', desen: /^https:\/\/apps\.apple\.com\/\S+$/, ornek: 'https://apps.apple.com/...' }, // YG-489
  mobil_android_apk: { ad: 'Android APK Adresi', desen: /^https:\/\/\S+\.apk$/, ornek: 'https://.../yatonet360.apk' }, // YG-489
  lgm_odeme_bilgileri: { ad: 'Ödeme Bilgileri (banka, hesap adı, IBAN; BLD-32)', desen: /^[\s\S]{10,300}$/, ornek: 'Banka · Hesap adı · TR..' }, // YG-1446
  lgm_hesap_gbp: { ad: 'Sterlin (GBP) Hesabı (banka, hesap adı, IBAN, SWIFT)', desen: /^[\s\S]{10,300}$/, ornek: 'Banka · Hesap adı · TR.. · SWIFT' }, // CEO 10.12.2026; EUR ödeme bilgisi (BLD-32) ayrıdır
};
/** Şirket bilgisi değeri; girilmemişse null (uydurulmaz). */
export const sirketBilgisi = async (db: import('pg').Pool | import('pg').PoolClient, anahtar: string) => ((await db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = $1`, [anahtar])).rows[0]?.deger as string | undefined) ?? null;

export function sirketBilgisiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ceo = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'CEO' LIMIT 1`, [k])).rowCount);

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
    return { duzenler: await ceo(o.kullanici), alanlar: Object.entries(SIRKET_ALANLARI).map(([k, v]) => ({ anahtar: k, ad: v.ad, ornek: v.ornek, deger: m.get(k) ?? null })) };
  });
  s.post('/sirket-bilgisi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { anahtar?: string; deger?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await ceo(o.kullanici))) return yok(y);
    const a = SIRKET_ALANLARI[g.anahtar ?? '']; const d = g.deger?.trim() ?? '';
    if (!a) return y.code(400).send({ hata: 'Şirket bilgisi alanını listeden seçiniz.' });
    if (!a.desen.test(d)) return y.code(400).send({ hata: `${a.ad} biçimi geçersiz.` });
    const eski = (await b.db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = $1`, [g.anahtar])).rows[0]?.deger ?? null;
    await b.db.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ($1,$2) ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`, [g.anahtar, d]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Şirket Bilgisi Güncellendi', nesneTuru: 'Şirket Bilgisi', nesneKimligi: g.anahtar!, eski: { deger: eski }, yeni: { deger: d }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
