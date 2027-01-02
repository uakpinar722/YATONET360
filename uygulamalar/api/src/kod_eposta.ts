/**
 * KOD-2 (CEO 02.01.2027, karar 116): doğrulama kodu e-postası SMS biçiminde tek satır değil, hitaplı ve nazik bir iletidir (U1-074).
 * Dış kullanıcı dil üslubu (CEO 01.01.2027): müşteri tarafına (yat sahibi, yetkili, sigorta, eksper, acente, kurum) en nazik hizmet dili; çözüm ortağı ve tedarikçiye
 * saygılı ve net iş ortağı dili; LGM iç kullanıcısına kısa ve net. SMS metni değişmez (kısa kalır); bu modül yalnız e-posta gövdesini ve konusunu kurar.
 * Hitap DSY-1 kuralıyla: ad ve soyadı birlikte biliniyorsa adıyla, değilse genel hitap. Rutin iletide kurumsal hat (DSH-1) yazılır; numara yoksa numarasız kalır.
 */
import { kurumsalHat } from './sirket_bilgisi.js';

export type KodUslubu = 'musteri' | 'ortak' | 'ic';
export type KodAmaci = 'giris' | 'onay' | 'belge' | 'eposta';
type Db = Parameters<typeof kurumsalHat>[0];

/** Kullanıcı grubundan üslup (web Eksik.tsx uslupBelirle ile aynı ayrım). */
export const kodUslubu = (grup: string | null | undefined): KodUslubu => (!grup || grup === 'LGM İç Rolü' ? 'ic' : /İş Birliği Firması|Tedarikçi|Tesis Yetkilisi|Çözüm Ortağı/.test(grup) ? 'ortak' : 'musteri');

const adSoyad = (ad: string | null | undefined) => { const a = (ad ?? '').trim().replace(/\s+/g, ' '); return a.split(' ').length >= 2 ? a : null; };

const AMAC_TR: Record<KodAmaci, string> = { giris: 'YATONET 360 girişiniz', onay: 'onay işleminiz', belge: 'belgeye erişiminiz', eposta: 'e-posta adresinizin doğrulanması' };
const AMAC_EN: Record<KodAmaci, string> = { giris: 'your YATONET 360 sign-in', onay: 'your approval', belge: 'your access to the document', eposta: 'verifying your e-mail address' };

export async function kodEpostasi(db: Db, g: { kod: string; uslup: KodUslubu; amac: KodAmaci; ad?: string | null; baglanti?: string | null; gecerlilikDk?: number | null; dil?: 'tr' | 'en' }): Promise<{ konu: string; metin: string }> {
  const ad = adSoyad(g.ad); const hat = await kurumsalHat(db).catch(() => null); const dk = g.gecerlilikDk ?? null;
  if (g.dil === 'en') {
    const hitap = ad ? `Dear ${ad},` : g.uslup === 'ortak' ? 'Dear Business Partner,' : 'Dear Sir or Madam,';
    const satirlar = g.uslup === 'ortak'
      ? [hitap, '', `Your verification code for ${AMAC_EN[g.amac]} is: ${g.kod}`, dk ? `The code is valid for ${dk} minutes.` : null, g.baglanti ? `Link: ${g.baglanti}` : null, '',
        'Please do not share the code with anyone; LİMİT GLOBAL MARINE never asks for your code.', `If you did not start this request, please let us know${hat ? ` on ${hat}` : ''}.`, '', 'Thank you for your cooperation.', 'LİMİT GLOBAL MARINE']
      : [hitap, '', `Please find below the verification code for ${AMAC_EN[g.amac]}:`, '', `    ${g.kod}`, '', dk ? `The code is valid for ${dk} minutes.` : null, g.baglanti ? `You may continue from this link: ${g.baglanti}` : null, '',
        'For your security, we kindly ask you not to share this code with anyone; LİMİT GLOBAL MARINE will never ask you for it.', `If you did not make this request, you may disregard this message, or contact us${hat ? ` on ${hat}` : ''} at any time.`, '',
        'Thank you for your trust.', '', 'Kind regards,', 'LİMİT GLOBAL MARINE'];
    return { konu: 'YATONET 360 Verification Code', metin: satirlar.filter((x): x is string => x !== null).join('\n') };
  }
  if (g.uslup === 'ic') {
    const satirlar = [`YATONET 360 doğrulama kodunuz: ${g.kod}`, dk ? `Kod ${dk} dakika geçerlidir.` : null, g.baglanti ? `Bağlantı: ${g.baglanti}` : null, 'Kodu kimseyle paylaşmayınız; LGM kod sormaz.'];
    return { konu: 'YATONET 360 Doğrulama Kodu', metin: satirlar.filter((x): x is string => x !== null).join('\n') };
  }
  if (g.uslup === 'ortak') {
    const satirlar = [`Sayın ${ad ?? 'Yetkili'},`, '', `${AMAC_TR[g.amac].charAt(0).toLocaleUpperCase('tr-TR')}${AMAC_TR[g.amac].slice(1)} için doğrulama kodu: ${g.kod}`, dk ? `Kod ${dk} dakika geçerlidir.` : null, g.baglanti ? `Bağlantı: ${g.baglanti}` : null, '',
      'Kodu kimseyle paylaşmayınız; LİMİT GLOBAL MARINE kodunuzu hiçbir zaman sormaz.', `Bu işlemi siz başlatmadıysanız ${hat ? `kurumsal hattımızdan (${hat})` : 'kurumsal hattımızdan'} bize bildirmenizi rica ederiz.`, '',
      'İş birliğiniz için teşekkür ederiz.', 'LİMİT GLOBAL MARINE'];
    return { konu: 'YATONET 360 Doğrulama Kodu', metin: satirlar.filter((x): x is string => x !== null).join('\n') };
  }
  const satirlar = [ad ? `Sayın ${ad},` : 'Değerli Müşterimiz,', '', `${AMAC_TR[g.amac].charAt(0).toLocaleUpperCase('tr-TR')}${AMAC_TR[g.amac].slice(1)} için doğrulama kodunuz aşağıdadır:`, '', `    ${g.kod}`, '',
    dk ? `Kodunuz ${dk} dakika geçerlidir.` : null, g.baglanti ? `Dilerseniz işleminize şu bağlantıdan devam edebilirsiniz: ${g.baglanti}` : null, '',
    'Güvenliğiniz için kodu kimseyle paylaşmamanızı rica ederiz; LİMİT GLOBAL MARINE kodunuzu hiçbir zaman sormaz.',
    `Bu işlemi siz başlatmadıysanız iletimizi dikkate almayabilir, dilediğiniz zaman ${hat ? `kurumsal hattımızdan (${hat})` : 'kurumsal hattımızdan'} bize ulaşabilirsiniz.`, '',
    'Bize duyduğunuz güven için teşekkür ederiz.', '', 'Saygılarımızla,', 'LİMİT GLOBAL MARINE'];
  return { konu: 'YATONET 360 Doğrulama Kodunuz', metin: satirlar.filter((x): x is string => x !== null).join('\n') };
}
