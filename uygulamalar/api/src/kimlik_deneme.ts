import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { izYaz } from './denetim.js';
import { cerezYaz, oturumKapat, tamOturumGerekli, type Baglam } from './kimlik.js';
import { coz, ozet, rastgeleBelirtec, sifrele, suankiAdim, totpGizliUret, totpKodu } from './kripto.js';
import { hesapGuncelle } from './kimlik_arayuz.js';
import { COOKIE_ADI, KOK, KURAL } from './ayarlar.js';

/**
 * DGR-1 (CEO 16.12.2026): deneme ortamında SMS veya doğrulama uygulaması olmadan, hazır deneme kişileriyle tek tıkla giriş.
 * Yalnız üretim dışı ortamda ve ortam dosyasında DENEME_GIRIS_KODU (en az 8 karakter) tanımlıysa açıktır; yalnız @deneme.yatonet.local hesapları girer.
 * Erişim kodu tünelle dışarı açılan deneme adresini korur; her giriş denetim izine "Deneme Girişi" olarak yazılır.
 */
export const DENEME_ALANI = '@deneme.yatonet.local';
export function denemeGirisiAcik(): boolean {
  return process.env.YATONET_ORTAM !== 'uretim' && (process.env.DENEME_GIRIS_KODU ?? '').length >= 8;
}
/** DNT-106: deneme adresi internete açık; aynı adresten 15 dakikada 10 hatalı kod denemesinden sonra giriş geçici olarak kapanır. */
export const DENEME_HATA_SINIRI = 10;
const kodDogru = (k: unknown) => {
  const a = Buffer.from(String(k ?? '')); const b = Buffer.from(process.env.DENEME_GIRIS_KODU ?? '');
  return a.length === b.length && b.length > 0 && timingSafeEqual(a, b);
};

export function denemeGirisYollari(s: FastifyInstance, b: Baglam) {
  s.get('/deneme/giris', async (_i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    // R01 (CEO 19.12.2026): LGM personelinden yalnız etkin kendi rolü (Asıl/Olağan) olan kişiler listelenir; rolü askıda veya kapalı eski deneme hesapları görünmez.
    // T3-219: sigorta grubunda sigorta şirketine bağlı olmayan hesap Sigorta Eksperidir (EKS-7, sigorta.ts sirketli); alt yazı ortak rol adı yerine Sigorta Eksperi.
    const hesaplar = (await b.db.query(`SELECT h.e_posta, h.ad_soyad, h.kullanici_grubu,
        CASE WHEN h.kullanici_grubu = 'Sigorta Şirketi / Eksper' AND NOT EXISTS (SELECT 1 FROM sigorta_kullanici sk WHERE sk.kullanici_ref = h.kimlik) THEN 'Sigorta Eksperi'
          ELSE (SELECT string_agg(r.rol_adi, ', ' ORDER BY r.rol_adi) FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif') END roller
      FROM kullanici_hesabi h WHERE h.e_posta LIKE '%' || $1 AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu <> 'Sistem/Hizmet Hesabı' AND split_part(h.e_posta, '@', 1) ~ '^[a-z]+$' AND split_part(h.e_posta, '@', 1) !~ '^(parola|davet|e2e)'
        AND (h.kullanici_grubu <> 'LGM İç Rolü' OR EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND a.atama_turu IN ('Asıl', 'Olağan') AND r.rol_durumu = 'Aktif'))
      ORDER BY h.kullanici_grubu, h.ad_soyad`, [DENEME_ALANI])).rows;
    return { acik: true, hesaplar };
  });
  s.post('/deneme/giris', async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const g = (i.body ?? {}) as { kod?: string; eposta?: string };
    const hata = (await b.db.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarısız' AND kaynak_adres = $1 AND olay_zamani > now() - interval '15 minutes'`, [i.ip])).rows[0].n as number;
    if (hata >= DENEME_HATA_SINIRI) return y.code(429).send({ hata: 'Çok sayıda hatalı deneme yapıldı; 15 dakika sonra yeniden deneyiniz.' });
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
    // DNT-107: tarayıcıda açık olan önceki oturum kapanır (çerez yenisiyle değişir, eskisi sunucuda açık kalmasın).
    const eski = i.cookies[COOKIE_ADI];
    if (eski) await b.db.query(`UPDATE oturum SET bitis_zamani = now(), bitis_nedeni = 'Çıkış' WHERE belirtec_ozeti = $1 AND bitis_zamani IS NULL`, [ozet(eski)]);
    await izYaz(b.db, { aktor: h.kimlik, oturum: ot, eylem: 'Deneme Girişi', sonuc: 'Başarılı', gerekce: 'Deneme ortamı hızlı giriş (doğrulama kodu sorulmadı)', adres: i.ip, iliski: i.id });
    cerezYaz(y, b, tam);
    return { asama: 'tamam' };
  });
}

/**
 * RL-1 (CEO 16.12.2026): Rol Önizleme — deneme ortamında her iç rol için tek rollü önizleme hesabı (rol-…@deneme.yatonet.local, atama türü İkiz Görev;
 * ikiz plandaki asıl ve vekil atamalarını kapatmaz). Deneme hesabıyla oturum açmış kullanıcı bir rolü seçince o rolün hesabına geçer; ekran yalnız o rolün gördüğüdür.
 */
export const ONIZLEME_ONEKI = 'rol-';
export function rolOnizlemeYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b, true) };
  const denemeOturumu = async (i: FastifyRequest) => {
    const o = i.oturum; if (!o) return null;
    const h = (await b.db.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
    return h && String(h.e_posta).endsWith(DENEME_ALANI) ? { ...o, eposta: String(h.e_posta) } : null;
  };
  // DNM-5 (CEO 18.12.2026): deneme ortamında e-posta sunucusu yok; deneme hesaplarına giden son iletiler (onay kodları dahil) deneme ekranında gösterilir.
  // Yalnız deneme girişi açıkken ve deneme oturumunda; yalnız @deneme.yatonet.local alıcıları; gerçek ortamda uç kapalıdır.
  s.get('/deneme/giden-iletiler', oturumlu, async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const o = await denemeOturumu(i); if (!o) return y.code(404).send({ hata: 'Bulunamadı.' });
    const fs = await import('node:fs'); const { join } = await import('node:path');
    const oku = (ad: string, kanal: string) => {
      const f = join(KOK, '.araclar', ad); if (!fs.existsSync(f)) return [];
      const boy = fs.statSync(f).size; const n = Math.min(boy, 300_000); const buf = Buffer.alloc(n); const fd = fs.openSync(f, 'r');
      try { fs.readSync(fd, buf, 0, n, boy - n); } finally { fs.closeSync(fd); }
      return buf.toString('utf8').split(String.fromCharCode(10)).map((s) => /^(20[0-9][0-9]-[^ ]+) ([^ ]+) (.*)$/.exec(s)).filter((m): m is RegExpExecArray => Boolean(m))
        .map((m) => ({ zaman: m[1]!, alici: m[2]!, metin: m[3]!, kanal })).filter((x) => x.alici.toLowerCase().endsWith(DENEME_ALANI));
    };
    return [...oku('eposta_kutusu.txt', 'E-posta'), ...oku('sms_kutusu.txt', 'SMS')].sort((a, c) => c.zaman.localeCompare(a.zaman)).slice(0, 30);
  });
  // ONK-2 (CEO 25.12.2026): deneme hesabının telefonu olmadığından, onay ekranlarında istenen doğrulama uygulaması kodu deneme ortamında ekranda gösterilir.
  // Yalnız deneme ortamında ve yalnız oturumdaki deneme hesabının kendi kodu; hesapta uygulama kurulu değilse deneme hesabına kurulur.
  s.get('/deneme/onay-kodu', oturumlu, async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const o = await denemeOturumu(i); if (!o) return y.code(404).send({ hata: 'Bulunamadı.' });
    const h = (await b.db.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
    let gizli = h?.totp_gizli_sifreli ? coz(h.totp_gizli_sifreli, b.anahtar) : null;
    if (!gizli) { gizli = totpGizliUret(); await hesapGuncelle(b.db, { kimlik: o.kullanici }, { totp_gizli_sifreli: sifrele(gizli, b.anahtar) }); }
    const simdi = suankiAdim(); const adim = Math.max(simdi, Number(h?.totp_son_adim ?? 0) + 1);
    if (adim > simdi + 1) return y.code(409).send({ hata: 'Kod az önce kullanıldı; 30 saniye sonra yeniden deneyiniz.' });
    return { kod: totpKodu(gizli, adim), saniye: (adim + 1) * 30 - Math.floor(Date.now() / 1000) };
  });
  /**
   * K32 (CEO 01.01.2027, U1-084): deneme ortamında firma ödeme planını beklemeden Ödendi adımını yürütmek için "Deneme: Ödeme Tarihini Bugüne Al".
   * Yalnız deneme ortamında, deneme oturumundaki Muhasebe ve Finans Uzmanı; talimatın dosyasındaki tahsilat tarihleri plan süresi (firma_odeme_gun) kadar geriye alınır,
   * böylece plan tarihi bugün olur. Vade kuralı değişmez; üretimde uç nokta yoktur (404). İz kaydına yazılır.
   */
  s.post('/deneme/odeme-tarihi', oturumlu, async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const o = await denemeOturumu(i); if (!o) return y.code(404).send({ hata: 'Bulunamadı.' });
    const { talimat } = (i.body ?? {}) as { talimat?: string };
    if (!/^[0-9a-f-]{36}$/i.test(talimat ?? '')) return y.code(400).send({ hata: 'Talimat seçiniz.' });
    const { ETKIN_ROL_ATAMASI } = await import('./etkin_rol.js');
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Muhasebe ve Finans Uzmanı' LIMIT 1`, [o.kullanici])).rowCount) return y.code(404).send({ hata: 'Bulunamadı.' });
    const d = (await b.db.query(`SELECT h.dosya_ref FROM odeme_talimati t JOIN hakedis h ON h.kimlik = t.hakedis_ref WHERE t.kimlik = $1 AND t.durum = 'Onaylandı'`, [talimat])).rows[0]?.dosya_ref as string | undefined;
    if (!d) return y.code(409).send({ hata: 'Onaylı ödeme talimatı bulunamadı.' });
    const n = (await b.db.query(`UPDATE tahsilat SET tarih = tarih - (SELECT (deger::int + 1) FROM sistem_parametresi WHERE kod = 'firma_odeme_gun') WHERE dosya_ref = $1`, [d])).rowCount ?? 0;
    if (!n) return y.code(409).send({ hata: 'Bu dosyada tahsilat kaydı yok; ödeme planı tahsilata bağlıdır.' });
    await izYaz(b.db, { aktor: o.kullanici, eylem: 'Deneme: Ödeme Tarihi Bugüne Alındı', nesneTuru: 'Ödeme Talimatı', nesneKimligi: talimat!, yeni: { tahsilat: n }, gerekce: 'K32: deneme ortamında ödeme planı beklenmeden Ödendi adımını yürütmek için', sonuc: 'Başarılı', kanal: 'Sistem' });
    return { tamam: true };
  });
  s.get('/deneme/roller', oturumlu, async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const o = await denemeOturumu(i); if (!o) return y.code(404).send({ hata: 'Bulunamadı.' });
    // R01: rol başına bir önizleme hesabı (araclar/deneme_rol_hesaplari.ts fazlasını kapatır); yine de aynı role inen birden çok hesap varsa adı rolle eşleşen tek hesap gösterilir.
    const roller = (await b.db.query(`SELECT * FROM (SELECT DISTINCT ON (r.kimlik) h.e_posta, r.rol_adi, r.rol_sahibi_birim birim FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' JOIN rol r ON r.kimlik = a.rol_ref
      WHERE h.e_posta LIKE $1 || '%' || $2 AND h.hesap_durumu = 'Aktif' AND r.rol_durumu = 'Aktif' ORDER BY r.kimlik, (h.ad_soyad = 'Önizleme · ' || r.rol_adi) DESC, h.e_posta) x ORDER BY birim, rol_adi`, [ONIZLEME_ONEKI, DENEME_ALANI])).rows;
    return { roller, onizlemede: o.eposta.startsWith(ONIZLEME_ONEKI) };
  });
  s.post('/deneme/rol-onizle', oturumlu, async (i, y) => {
    if (!denemeGirisiAcik()) return y.code(404).send({ hata: 'Bulunamadı.' });
    const o = await denemeOturumu(i); if (!o) return y.code(404).send({ hata: 'Bulunamadı.' });
    const e = String(((i.body ?? {}) as { eposta?: string }).eposta ?? '').trim().toLowerCase();
    if (!e.startsWith(ONIZLEME_ONEKI) || !e.endsWith(DENEME_ALANI)) return y.code(400).send({ hata: 'Önizleme hesabını listeden seçiniz.' });
    const h = (await b.db.query(`SELECT kimlik FROM kullanici_hesabi WHERE lower(e_posta) = $1 AND hesap_durumu = 'Aktif'`, [e])).rows[0];
    if (!h) return y.code(404).send({ hata: 'Önizleme hesabı bulunamadı.' });
    const tam = rastgeleBelirtec();
    const ot = (await b.db.query(`INSERT INTO oturum (kullanici_ref, belirtec_ozeti, asama, azami_bitis_zamani, kaynak_adres) VALUES ($1, $2, 'Tamam', now() + make_interval(hours => $3), $4) RETURNING kimlik`,
      [h.kimlik, ozet(tam), KURAL.azamiOturumSaat, i.ip.slice(0, 100)])).rows[0].kimlik;
    await oturumKapat(b, o.oturum, 'Çıkış'); // DNT-107: geçilen hesabın oturumu açık kalmaz
    await izYaz(b.db, { aktor: h.kimlik, oturum: ot, eylem: 'Deneme Girişi', sonuc: 'Başarılı', gerekce: `Rol önizleme (${o.eposta} hesabından)`, adres: i.ip, iliski: i.id });
    cerezYaz(y, b, tam);
    return { asama: 'tamam' };
  });
}
