import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { izYaz } from './denetim.js';
import { cerezYaz, type Baglam } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { KURAL } from './ayarlar.js';

/**
 * DGR-1 (CEO 16.12.2026): deneme ortamında SMS veya doğrulama uygulaması olmadan, hazır deneme kişileriyle tek tıkla giriş.
 * Yalnız üretim dışı ortamda ve ortam dosyasında DENEME_GIRIS_KODU (en az 8 karakter) tanımlıysa açıktır; yalnız @deneme.yatonet.local hesapları girer.
 * Erişim kodu tünelle dışarı açılan deneme adresini korur; her giriş denetim izine "Deneme Girişi" olarak yazılır.
 */
export const DENEME_ALANI = '@deneme.yatonet.local';
export function denemeGirisiAcik(): boolean {
  return process.env.YATONET_ORTAM !== 'uretim' && (process.env.DENEME_GIRIS_KODU ?? '').length >= 8;
}
const kodDogru = (k: unknown) => {
  const a = Buffer.from(String(k ?? '')); const b = Buffer.from(process.env.DENEME_GIRIS_KODU ?? '');
  return a.length === b.length && b.length > 0 && timingSafeEqual(a, b);
};

export function denemeGirisYollari(s: FastifyInstance, b: Baglam) {
  s.get('/deneme/giris', async (_i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const hesaplar = (await b.db.query(`SELECT h.e_posta, h.ad_soyad, h.kullanici_grubu,
        (SELECT string_agg(r.rol_adi, ', ' ORDER BY r.rol_adi) FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif') roller
      FROM kullanici_hesabi h WHERE h.e_posta LIKE '%' || $1 AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu <> 'Sistem/Hizmet Hesabı' AND split_part(h.e_posta, '@', 1) ~ '^[a-z]+$' AND split_part(h.e_posta, '@', 1) !~ '^(parola|davet|e2e)' ORDER BY h.kullanici_grubu, h.ad_soyad`, [DENEME_ALANI])).rows;
    return { acik: true, hesaplar };
  });
  s.post('/deneme/giris', async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const g = (i.body ?? {}) as { kod?: string; eposta?: string };
    if (!kodDogru(g.kod)) {
      await izYaz(b.db, { eylem: 'Deneme Girişi', sonuc: 'Başarısız', gerekce: 'Hatalı deneme erişim kodu', adres: i.ip, iliski: i.id });
      return y.code(401).send({ hata: 'Deneme erişim kodu hatalı.' });
    }
    const e = String(g.eposta ?? '').trim().toLowerCase();
    if (!e.endsWith(DENEME_ALANI)) return y.code(400).send({ hata: 'Yalnız deneme hesaplarıyla giriş yapılabilir.' });
    const h = (await b.db.query(`SELECT kimlik, kullanici_grubu FROM kullanici_hesabi WHERE lower(e_posta) = $1 AND hesap_durumu = 'Aktif'`, [e])).rows[0];
    if (!h || h.kullanici_grubu === 'Sistem/Hizmet Hesabı') return y.code(404).send({ hata: 'Deneme hesabı bulunamadı.' });
    const tam = rastgeleBelirtec();
    const ot = (await b.db.query(`INSERT INTO oturum (kullanici_ref, belirtec_ozeti, asama, azami_bitis_zamani, kaynak_adres) VALUES ($1, $2, 'Tamam', now() + make_interval(hours => $3), $4) RETURNING kimlik`,
      [h.kimlik, ozet(tam), KURAL.azamiOturumSaat, i.ip.slice(0, 100)])).rows[0].kimlik;
    await b.db.query(`UPDATE kullanici_hesabi SET son_giris_zamani = now() WHERE kimlik = $1`, [h.kimlik]);
    await izYaz(b.db, { aktor: h.kimlik, oturum: ot, eylem: 'Deneme Girişi', sonuc: 'Başarılı', gerekce: 'Deneme ortamı hızlı giriş (doğrulama kodu sorulmadı)', adres: i.ip, iliski: i.id });
    cerezYaz(y, b, tam);
    return { asama: 'tamam' };
  });
}
