import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK } from './ayarlar.js';

/** SMS ve e-posta sağlayıcıları seçilene kadar deneme kutusu kullanılır (tek operatör, K-143 güncel). Üretimde kutu çalışmaz. */
/** Gönderim sağlayıcı iş kimliği döndürebilir (teslim raporu buna yazılır); tur 'Doğrulama Kodu' ise sağlayıcının OTP servisi kullanılır. */
export interface SmsGonderici { gonder(telefon: string, metin: string, tur?: 'Doğrulama Kodu'): Promise<void | string> }
export interface EpostaEki { ad: string; yol: string }
export interface EpostaGonderici { gonder(adres: string, metin: string, ekler?: EpostaEki[], konu?: string): Promise<void> }

export class DenemeKutusu implements SmsGonderici, EpostaGonderici {
  gidenler: { telefon: string; metin: string; ekler?: EpostaEki[] }[] = [];
  constructor(private dosya: string | null = join(KOK, '.araclar', 'sms_kutusu.txt')) {}
  async gonder(telefon: string, metin: string, ek?: EpostaEki[] | 'Doğrulama Kodu') {
    if (process.env.YATONET_ORTAM === 'uretim') throw new Error('Deneme kutusu üretimde kullanılamaz');
    const ekler = Array.isArray(ek) ? ek : undefined;
    this.gidenler.push({ telefon, metin, ekler });
    if (this.dosya) appendFileSync(this.dosya, `${new Date().toISOString()} ${telefon} ${metin.replace(/\r?\n/g, ' ⏎ ')}\n`); // KOD-2: çok satırlı e-posta günlükte tek satır (Giden İletiler her satırı ayrı ileti sanıyordu)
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
      if (!t) { const nm = await import('nodemailer'); t = nm.createTransport({ host: e.EPOSTA_SMTP_SUNUCU, port: Number(e.EPOSTA_SMTP_PORT || 587), secure: Number(e.EPOSTA_SMTP_PORT) === 465, auth: { user: e.EPOSTA_OPERASYON_KULLANICI, pass: e.EPOSTA_OPERASYON_PAROLA }, connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 60_000 }); } // DNT-149: SMTP takılırsa gönderim turu 10 dakika beklemez
      // DSY-1: düz metnin yanında kurumsal HTML gövde; logo gömülü ek (cid). Mühür yalnız PDF ekinde.
      const logo = (await import('./eposta_html.js')).epostaLogoEki();
      await t.sendMail({ from: { name: gondericiAdi(e), address: adres }, replyTo: adres, to: alici, subject: konu?.trim() || 'LİMİT GLOBAL MARINE', text: metin, html: (await import('./eposta_html.js')).epostaHtml(metin, Boolean(logo)), attachments: [...(ekler ?? []).map((x) => ({ filename: x.ad, path: x.yol })), ...(logo ? [logo] : [])] });
    },
  };
  return g;
}

/**
 * Sağlayıcı isteği şablonu: {{ad}} yer tutucuları JSON dizgesi olarak kaçırılmış değerle doldurulur (şablon geçerli JSON olmalıdır).
 * Operatör seçimi (K-143) yalnız ortam dosyasıyla yapılır; kod değişmez.
 */
export function jsonSablonDoldur(sablon: string, degerler: Record<string, string>): string {
  const govde = sablon.replace(/\{\{(\w+)\}\}/g, (_, a: string) => JSON.stringify(degerler[a] ?? '').slice(1, -1));
  JSON.parse(govde);
  return govde;
}
export type Getirici = (adres: string, s: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
export async function saglayiciyaGonder(getir: Getirici, adres: string, anahtar: string | undefined, govde: string, ad: string): Promise<string> {
  const r = await getir(adres, { method: 'POST', headers: { 'content-type': 'application/json', ...(anahtar ? { authorization: anahtar } : {}) }, body: govde, signal: AbortSignal.timeout(15_000) });
  const metin = await r.text();
  if (!r.ok) throw new Error(`${ad} sağlayıcısı ${r.status} döndü: ${metin.slice(0, 200)}`);
  return metin;
}

/**
 * YG-1006, YG-1283: gerçek SMS operatörü. Ortam dosyasında SMS_API_ADRESI (HTTPS), SMS_API_ANAHTARI (Authorization başlığı),
 * SMS_BASLIK (onaylı gönderici başlığı) ve isteğe bağlı SMS_GOVDE_SABLONU ({{telefon}}, {{metin}}, {{baslik}}) tanımlıysa kullanılır; eksikse null döner, deneme kutusu kalır.
 * Doğrulama kodu bu kanaldan gider (WhatsApp'tan değil).
 */
export const SMS_VARSAYILAN_GOVDE = '{"baslik":"{{baslik}}","telefon":"{{telefon}}","metin":"{{metin}}"}';
export function httpSmsGondericisi(e: Record<string, string | undefined>, getir: Getirici = fetch as unknown as Getirici): (SmsGonderici & { gercekSaglayici: true }) | null {
  if (!e.SMS_API_ADRESI || !e.SMS_BASLIK) return null;
  if (!/^https:\/\//.test(e.SMS_API_ADRESI) && process.env.YATONET_ORTAM === 'uretim') throw new Error('SMS_API_ADRESI HTTPS olmalıdır.');
  const sablon = e.SMS_GOVDE_SABLONU || SMS_VARSAYILAN_GOVDE;
  jsonSablonDoldur(sablon, {});
  return {
    gercekSaglayici: true,
    async gonder(telefon: string, metin: string) {
      await saglayiciyaGonder(getir, e.SMS_API_ADRESI!, e.SMS_API_ANAHTARI, jsonSablonDoldur(sablon, { telefon: telefon.replace(/[^\d+]/g, ''), metin, baslik: e.SMS_BASLIK! }), 'SMS');
    },
  };
}

/**
 * YG-1327: gönderim alan adının SPF, DKIM ve DMARC kayıtları DNS'ten denetlenir; Bilgi İşlem rolleri görür.
 * DKIM seçicisi EPOSTA_DKIM_SECICI ile verilir (sağlayıcı hesabında tanımlanan). SPF'te sağlayıcı içermesi EPOSTA_SPF_ICERIR ile denetlenir.
 */
export type TxtCozucu = (ad: string) => Promise<string[][]>;
export type AlanAdiDenetimi = { alanAdi: string; gonderen: string; gondericiAdi: string; spf: { var: boolean; kayit: string | null; saglayici: boolean | null }; dkim: { secici: string | null; var: boolean }; dmarc: { var: boolean; politika: string | null }; tamam: boolean };
export async function epostaAlanAdiDenetle(e: Record<string, string | undefined>, cozumle?: TxtCozucu): Promise<AlanAdiDenetimi | null> {
  const alan = e.EPOSTA_ALAN_ADI?.trim().toLowerCase(); if (!alan) return null;
  const c = cozumle ?? (async (ad: string) => (await import('node:dns/promises')).resolveTxt(ad));
  const txt = async (ad: string) => { try { return (await c(ad)).map((x) => x.join('')); } catch { return []; } };
  const spf = (await txt(alan)).find((x) => /^v=spf1\b/i.test(x)) ?? null;
  const secici = e.EPOSTA_DKIM_SECICI?.trim() || null;
  const dkim = secici ? (await txt(`${secici}._domainkey.${alan}`)).some((x) => /\bp=[A-Za-z0-9+/=]{20,}/.test(x)) : false;
  const dmarc = (await txt(`_dmarc.${alan}`)).find((x) => /^v=DMARC1\b/i.test(x)) ?? null;
  const politika = dmarc ? (/\bp=(none|quarantine|reject)\b/i.exec(dmarc)?.[1]?.toLowerCase() ?? null) : null;
  const saglayici = spf && e.EPOSTA_SPF_ICERIR ? spf.toLowerCase().includes(e.EPOSTA_SPF_ICERIR.toLowerCase()) : null;
  return { alanAdi: alan, gonderen: `${OTOMATIK_GONDEREN}@${alan}`, gondericiAdi: gondericiAdi(e), spf: { var: Boolean(spf), kayit: spf, saglayici }, dkim: { secici, var: dkim }, dmarc: { var: Boolean(dmarc), politika },
    tamam: Boolean(spf) && saglayici !== false && dkim && Boolean(politika && politika !== 'none') };
}
export const gondericiAdi = (e: Record<string, string | undefined>) => e.EPOSTA_GONDERICI_ADI?.trim() || 'LİMİT GLOBAL MARINE';

/**
 * NetGSM (LGM'nin SMS ve santral sağlayıcısı, CEO 04.12.2026): SMS v3 kimlik doğrulaması portaldan alınan API anahtarıyla yapılır (NETGSM_API_ANAHTARI →
 * POST /auth/v3/token/refresh → 24 saatlik Bearer; her çağrı önceki jetonu geçersiz kılar, dönen anahtar saklanır). NGS-1 (10.12.2026): resmî belgede kullanıcı adı ve
 * şifreyle jeton yolu yoktur; NETGSM_KULLANICI ve NETGSM_SIFRE yalnız sesli mesaj (eski API) içindir. İsteğe bağlı NETGSM_API_ADRESI (varsayılan https://ext-api.netgsm.com.tr).
 */
export const NETGSM_VARSAYILAN = 'https://ext-api.netgsm.com.tr';
type Jeton = { erisim: string; yenileme: string | null; bitis: number };
const netgsmJetonlari = new Map<string, Jeton>();
export async function netgsmJeton(e: Record<string, string | undefined>, getir: Getirici, yeniden = false): Promise<string> {
  const kok = (e.NETGSM_API_ADRESI || NETGSM_VARSAYILAN).replace(/\/$/, ''); const anahtar = `${kok}|${e.NETGSM_API_ANAHTARI ?? e.NETGSM_KULLANICI}`;
  const j = netgsmJetonlari.get(anahtar);
  if (j && !yeniden && j.bitis > Date.now() + 120_000) return j.erisim;
  const al = async (yol: string, govde: object) => { const r = await getir(`${kok}/auth/v3${yol}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde), signal: AbortSignal.timeout(15_000) }); return { r, m: await r.text() }; };
  let s = j?.yenileme ? await al('/token/refresh', { refresh_token: j.yenileme }) : null;
  if ((!s || !s.r.ok) && e.NETGSM_API_ANAHTARI) s = await al('/token/refresh', { refresh_token: e.NETGSM_API_ANAHTARI });
  if (!s) throw new Error('NetGSM API anahtarı (NETGSM_API_ANAHTARI) tanımlı değil');
  if (!s.r.ok) throw new Error(`NetGSM yetkilendirme ${s.r.status}`);
  const y = JSON.parse(s.m) as { access_token: string; refresh_token?: string; expires_in?: number };
  netgsmJetonlari.set(anahtar, { erisim: y.access_token, yenileme: y.refresh_token ?? null, bitis: Date.now() + (y.expires_in ?? 86_400) * 1000 });
  return y.access_token;
}
/** NetGSM'e Bearer ile JSON istek; 401'de jeton bir kez yenilenir. */
export async function netgsmIstek(e: Record<string, string | undefined>, getir: Getirici, yol: string, govde: object, ek: Record<string, string> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
  const kok = (e.NETGSM_API_ADRESI || NETGSM_VARSAYILAN).replace(/\/$/, '');
  for (const yeniden of [false, true]) {
    const r = await getir(`${kok}${yol}`, { method: 'POST', headers: { authorization: `Bearer ${await netgsmJeton(e, getir, yeniden)}`, 'content-type': 'application/json', ...ek }, body: JSON.stringify(govde), signal: AbortSignal.timeout(15_000) });
    const m = await r.text(); if (r.status === 401 && !yeniden) continue;
    let json: Record<string, unknown> = {}; try { json = JSON.parse(m); } catch { /* boş yanıt */ }
    return { status: r.status, json };
  }
  throw new Error('NetGSM yetkilendirme başarısız');
}
/** DNT-185: telefon E.164 biçimine (+905XXXXXXXXX) çevrilir; yurt içi 0 ve 90 önekleri dönüştürülür. SMS (NetGSM) ve WhatsApp (Meta) aynı yardımcıyı kullanır. */
export const netgsmAlici = (t: string): string => telefonE164(t);
export function telefonE164(t: string): string { const r = t.replace(/[^\d]/g, '').replace(/^00/, ''); return r.startsWith('90') ? `+${r}` : r.startsWith('0') ? `+90${r.slice(1)}` : r.length === 10 ? `+90${r}` : `+${r}`; }

/**
 * YG-1006, YG-517: NetGSM SMS v3 (/sms/v3/send, Türkçe kodlama, onaylı başlık SMS_BASLIK) ve doğrulama kodu için OTP servisi (/sms/v3/send/otp; tek SMS,
 * Türkçe karakter Latin harfe çevrilir). OTP hata verirse kod normal SMS'le gider. Kabul edilmeyen alıcıda nedenle hata verilir. İş kimliği (jobId) döner.
 */
export function netgsmSmsGondericisi(e: Record<string, string | undefined>, getir: Getirici = fetch as unknown as Getirici): (SmsGonderici & { gercekSaglayici: true }) | null {
  if (!e.NETGSM_API_ANAHTARI || !e.SMS_BASLIK) return null;
  const gonder = async (alici: string, metin: string) => {
    const r = await netgsmIstek(e, getir, '/sms/v3/send', { sender: e.SMS_BASLIK, messages: [{ text: metin, recipient: alici }], encoding: 'TURKISH' });
    const j = r.json as { jobId?: string; accepted?: number; rejectedItems?: { reason?: string }[]; code?: string; message?: string };
    if (r.status !== 202 || !j.accepted) throw new Error(`NetGSM SMS ${r.status}: ${j.rejectedItems?.[0]?.reason ?? j.code ?? j.message ?? 'reddedildi'}`);
    return j.jobId ?? '';
  };
  return {
    gercekSaglayici: true,
    async gonder(telefon, metin, tur) {
      const alici = netgsmAlici(telefon);
      if (tur === 'Doğrulama Kodu' && /^\+905\d{9}$/.test(alici)) {
        const latin = metin.replace(/[ğĞüÜşŞıİöÖçÇ]/g, (c) => ({ ğ: 'g', Ğ: 'G', ü: 'u', Ü: 'U', ş: 's', Ş: 'S', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ç: 'c', Ç: 'C' })[c]!).slice(0, 155);
        const r = await netgsmIstek(e, getir, '/sms/v3/send/otp', { sender: e.SMS_BASLIK, text: latin, recipient: alici }, e.NETGSM_OTP_KURUMSAL === '1' ? { 'x-client': 'enterprise' } : {});
        const id = (r.json as { jobId?: string }).jobId; if (r.status === 202 && id) return id;
      }
      return gonder(alici, metin);
    },
  };
}

/**
 * NetGSM SMS teslim raporu webhook'u: NetGSM imza göndermez; kayıtta verilen başlık (NETGSM_RAPOR_ANAHTARI) her istekte aynen geri gelir ve doğrulanır.
 * status 1 iletildi, 2 iletilmedi (errorCode). Kayıt POST /sms/v3/webhooks/report ile yapılır (hesap başına tek).
 */
export async function netgsmRaporWebhookKaydet(e: Record<string, string | undefined>, adres: string, getir: Getirici = fetch as unknown as Getirici): Promise<{ status: number }> {
  if (!e.NETGSM_RAPOR_ANAHTARI) throw new Error('NETGSM_RAPOR_ANAHTARI tanımlı değil');
  const r = await netgsmIstek(e, getir, '/sms/v3/webhooks/report', { url: adres, headers: `X-Yatonet-Rapor: ${e.NETGSM_RAPOR_ANAHTARI}` });
  return { status: r.status };
}
