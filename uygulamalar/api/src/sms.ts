import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK } from './ayarlar.js';

/** SMS ve e-posta sağlayıcıları seçilene kadar deneme kutusu kullanılır (iki operatör kararı K-143). Üretimde kutu çalışmaz. */
export interface SmsGonderici { gonder(telefon: string, metin: string): Promise<void> }
export interface EpostaEki { ad: string; yol: string }
export interface EpostaGonderici { gonder(adres: string, metin: string, ekler?: EpostaEki[], konu?: string): Promise<void> }

export class DenemeKutusu implements SmsGonderici, EpostaGonderici {
  gidenler: { telefon: string; metin: string; ekler?: EpostaEki[] }[] = [];
  constructor(private dosya: string | null = join(KOK, '.araclar', 'sms_kutusu.txt')) {}
  async gonder(telefon: string, metin: string, ekler?: EpostaEki[]) {
    if (process.env.YATONET_ORTAM === 'uretim') throw new Error('Deneme kutusu üretimde kullanılamaz');
    this.gidenler.push({ telefon, metin, ekler });
    if (this.dosya) appendFileSync(this.dosya, `${new Date().toISOString()} ${telefon} ${metin}\n`);
  }
}
export const denemeEpostaKutusu = () => new DenemeKutusu(join(KOK, '.araclar', 'eposta_kutusu.txt'));

/**
 * YG-1538, YG-1326: gerçek SMTP göndericisi. Otomatik e-postalar operasyon@ adresinden gider, yanıtlar operasyon@ kutusuna döner;
 * kişisel ad.soyad@ adresi kullanılmaz. Bağlantı bilgisi yalnız ortam dosyasındadır (EPOSTA_SMTP_SUNUCU, EPOSTA_SMTP_PORT,
 * EPOSTA_ALAN_ADI, EPOSTA_OPERASYON_KULLANICI, EPOSTA_OPERASYON_PAROLA); eksikse null döner ve deneme kutusu kullanılır.
 */
export const OTOMATIK_GONDEREN = 'operasyon';
export function smtpGondericisi(e: Record<string, string | undefined>, tasiyici?: { sendMail(m: object): Promise<unknown> }): EpostaGonderici | null {
  if (!tasiyici && (!e.EPOSTA_SMTP_SUNUCU || !e.EPOSTA_ALAN_ADI || !e.EPOSTA_OPERASYON_KULLANICI || !e.EPOSTA_OPERASYON_PAROLA)) return null;
  const adres = `${OTOMATIK_GONDEREN}@${e.EPOSTA_ALAN_ADI ?? 'yerel'}`;
  let t = tasiyici;
  // gercekSaglayici: üretim dışında epostaKoru yalnız test alıcısına gerçek gönderim yapar, diğerleri deneme kutusuna gider.
  const g = {
    gercekSaglayici: true as const,
    async gonder(alici: string, metin: string, ekler?: EpostaEki[], konu?: string) {
      if (!t) { const nm = await import('nodemailer'); t = nm.createTransport({ host: e.EPOSTA_SMTP_SUNUCU, port: Number(e.EPOSTA_SMTP_PORT || 587), secure: Number(e.EPOSTA_SMTP_PORT) === 465, auth: { user: e.EPOSTA_OPERASYON_KULLANICI, pass: e.EPOSTA_OPERASYON_PAROLA } }); }
      await t.sendMail({ from: { name: 'LİMİT GLOBAL MARINE', address: adres }, replyTo: adres, to: alici, subject: konu?.trim() || 'LİMİT GLOBAL MARINE', text: metin, attachments: (ekler ?? []).map((x) => ({ filename: x.ad, path: x.yol })) });
    },
  };
  return g;
}
