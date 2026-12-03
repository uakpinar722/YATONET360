import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { whatsappKuyrugaAl } from './bildirim.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { hesapGuncelle, SIMDI } from './kimlik_arayuz.js';

type Db = Pool | PoolClient;
export type CihazTuru = 'iOS' | 'Android' | 'Bilgisayar';

/**
 * YG-489: tüm kanallarda (WhatsApp, SMS, e-posta) herkese aynı tek akıllı bağlantı gider. Sunucu cihazı tarayıcı kimliğinden algılar:
 * iPhone/iPad listelenmemiş App Store sayfasına, Android APK indirmesine, bilgisayar web girişine yönlenir; cihaz türü kullanıcıya yazılır.
 * Mağaza ve APK adresleri şirket bilgisidir (mobil_ios_baglanti, mobil_android_apk; CEO girer, uydurulmaz); girilmemişse web girişi açılır.
 * Bağlantı çalışmazsa Android olarak kayıtlı kullanıcıya APK bağlantısı WhatsApp'tan gönderilebilir.
 */
export function cihazTuru(ua: string | undefined): CihazTuru {
  const u = ua ?? '';
  if (/iPhone|iPad|iPod/i.test(u) || (/Macintosh/i.test(u) && /Mobile\//.test(u))) return 'iOS';
  if (/Android/i.test(u)) return 'Android';
  return 'Bilgisayar';
}

const parametre = async (db: Db, kod: string) => ((await db.query(`SELECT deger FROM sirket_bilgisi WHERE anahtar = $1`, [kod])).rows[0]?.deger as string | undefined)?.trim() || null;

export async function akilliBaglantiUret(db: Db, kullanici: string, olusturan: string | null): Promise<string> {
  const var_ = (await db.query(`SELECT jeton FROM akilli_baglanti WHERE kullanici_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [kullanici])).rows[0]?.jeton as string | undefined;
  if (var_) return var_; // herkese tek bağlantı: kişinin bağlantısı her kanalda aynıdır
  const jeton = randomBytes(12).toString('base64url');
  await db.query(`INSERT INTO akilli_baglanti (jeton, kullanici_ref, olusturan_ref) VALUES ($1,$2,$3)`, [jeton, kullanici, olusturan]);
  return jeton;
}

/** Yönlendirme hedefi: parametre tanımlı değilse web girişi. */
export async function hedefAdres(db: Db, cihaz: CihazTuru): Promise<string> {
  if (cihaz === 'iOS') return (await parametre(db, 'mobil_ios_baglanti')) ?? '/';
  if (cihaz === 'Android') return (await parametre(db, 'mobil_android_apk')) ?? '/';
  return '/';
}

export function akilliBaglantiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  // Herkese açık; jeton tahmin edilemez, yalnız kişinin cihaz türünü yazar ve yönlendirir.
  s.get('/u/:jeton', async (i, y) => {
    const { jeton } = i.params as { jeton: string }; const cihaz = cihazTuru(i.headers['user-agent']);
    if (/^[A-Za-z0-9_-]{16}$/.test(jeton)) {
      const k = (await b.db.query(`UPDATE akilli_baglanti SET son_acilis_zamani = now(), son_cihaz = $2 WHERE jeton = $1 RETURNING kullanici_ref`, [jeton, cihaz])).rows[0];
      if (k) await hesapGuncelle(b.db, { kimlik: k.kullanici_ref }, { cihaz_turu: cihaz, cihaz_turu_zamani: SIMDI });
    }
    return y.redirect(await hedefAdres(b.db, cihaz), 302);
  });

  s.post('/akilli-baglanti', oturumlu, async (i, y) => {
    const o = i.oturum!; const { kullanici } = (i.body ?? {}) as { kullanici?: string };
    if (o.grup !== 'LGM İç Rolü' || !kullanici || !(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rowCount) return yok(y);
    return { yol: `/api/u/${await akilliBaglantiUret(b.db, kullanici, o.kullanici)}` };
  });

  // Bağlantı çalışmazsa: Android olarak kayıtlı kullanıcıya APK bağlantısı WhatsApp'tan gider (yalnız LGM personeli başlatır, iz kaydı tutulur).
  s.post('/kullanici/:id/apk-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const k = (await b.db.query(`SELECT cihaz_turu, cep_telefonu FROM kullanici_hesabi WHERE kimlik = $1`, [id])).rows[0];
    if (!k) return yok(y);
    if (k.cihaz_turu !== 'Android') return y.code(409).send({ hata: 'APK yalnız Android olarak kayıtlı kullanıcıya gönderilir.' });
    if (!k.cep_telefonu) return y.code(409).send({ hata: 'Kullanıcının cep telefonu kayıtlı değildir.' });
    const apk = await parametre(b.db, 'mobil_android_apk');
    if (!apk) return y.code(409).send({ hata: 'APK adresi şirket bilgilerinde girilmemiştir.' });
    await whatsappKuyrugaAl(b.db, { olay: `apk:${id}:${new Date().toISOString().slice(0, 13)}`, telefon: k.cep_telefonu, konu: 'YATONET 360 APK', metin: apk });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'APK WhatsApp ile Gönderildi', nesneTuru: 'kullanici_hesabi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
