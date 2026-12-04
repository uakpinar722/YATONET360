import { DenemeKutusu, denemeEpostaKutusu, type EpostaEki, type EpostaGonderici, type SmsGonderici } from './sms.js';

/**
 * YG-524: test, eğitim, ön üretim ve geliştirme ortamındaki işlemler gerçek kişiye e-posta, SMS, ödeme veya dış sistem kaydı üretemez.
 * Gerçek sağlayıcı sınıfı `gercekSaglayici: true` taşır. Üretim dışında bu sağlayıcıya giden ileti yalnız ortam dosyasındaki test alıcı listesine
 * (YATONET_TEST_ALICILARI, virgülle ayrılmış telefon veya e-posta) gider; diğer her ileti deneme kutusuna yönlenir. Ödeme ve dış sistem kaydı
 * üretim dışında yalnız test alıcısı/hesabı için yapılabilir, aksi hâlde işlem reddedilir.
 */
export interface GercekSaglayici { readonly gercekSaglayici: true }
export const uretimOrtami = (): boolean => process.env.YATONET_ORTAM === 'uretim';
export const gercekSaglayiciMi = (x: unknown): boolean => Boolean(x && (x as Partial<GercekSaglayici>).gercekSaglayici === true);

const normal = (a: string) => (a.includes('@') ? a.trim().toLocaleLowerCase('en-US') : a.replace(/\D/g, '').slice(-10));
export function testAlicisiMi(adres: string | null | undefined): boolean {
  if (!adres) return false;
  const l = (process.env.YATONET_TEST_ALICILARI ?? '').split(',').map((x) => x.trim()).filter(Boolean).map(normal);
  return l.includes(normal(adres));
}

/** Sağlayıcıyı ortama göre sarar: üretimde ve deneme kutusunda olduğu gibi kalır; üretim dışında gerçek sağlayıcı yalnız test alıcısına gönderir. */
export function smsKoru(g: SmsGonderici, kutu: SmsGonderici = new DenemeKutusu()): SmsGonderici {
  if (uretimOrtami() || !gercekSaglayiciMi(g)) return g;
  return { gonder: (telefon: string, metin: string, tur?: 'Doğrulama Kodu') => (testAlicisiMi(telefon) ? g.gonder(telefon, metin, tur) : kutu.gonder(telefon, metin, tur)) };
}
export function epostaKoru(g: EpostaGonderici, kutu: EpostaGonderici = denemeEpostaKutusu()): EpostaGonderici {
  if (uretimOrtami() || !gercekSaglayiciMi(g)) return g;
  return { gonder: (adres: string, metin: string, ekler?: EpostaEki[], konu?: string) => (testAlicisiMi(adres) ? g.gonder(adres, metin, ekler, konu) : kutu.gonder(adres, metin, ekler, konu)) };
}

export type DisIslem = 'Ödeme' | 'Dış Sistem Kaydı' | 'İleti';
/** Ödeme, e-fatura, muhasebe veya kamu sistemine kayıt gibi geri alınamaz dış işlemden önce çağrılır; üretim dışında test hedefi değilse reddeder. */
export function disIslemDenetle(tur: DisIslem, hedef?: string | null): void {
  if (uretimOrtami() || testAlicisiMi(hedef)) return;
  throw Object.assign(new Error(`${process.env.YATONET_ORTAM ?? 'geliştirme'} ortamında gerçek ${tur.toLocaleLowerCase('tr-TR')} yapılamaz; yalnız tanımlı test alıcısı için denenebilir.`), { statusCode: 409 });
}
