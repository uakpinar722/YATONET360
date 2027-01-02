import { parcaliYukle, type Ag } from './parcali';
import { alanBul } from './takilan_alan';
export class ApiHatasi extends Error {
  /** ZOR-1: sunucunun saydığı eksik alan adları (hata gövdesinde eksik: string[]). */
  constructor(public kod: number, mesaj: string, public eksik: string[] = []) { super(mesaj); }
}

let bekleyen = 0;
const dinleyiciler = new Set<(n: number) => void>();
const bildir = () => dinleyiciler.forEach((d) => d(bekleyen));
export function bekleyenDinle(d: (n: number) => void) { dinleyiciler.add(d); return () => { dinleyiciler.delete(d); }; }

/**
 * P-6 (KLC-1): oturum sinyali. Çıkışta (oturumuKes) açık sayfaların uçuştaki ve sıradaki istekleri iptal edilir; sinyal kesikken yeni istek gönderilmez
 * (önceki kullanıcının ekranı çıkıştan sonra 401 yağmuru üretmez). Panel kapanıp giriş ekranı geldiğinde (Uygulama) oturumuYenile yeni sinyal açar.
 * İptal edilen istek ApiHatasi(0) olur: yeniden denenmez, çevrimdışı kuyruğa alınmaz.
 */
let oturumDenetim = new AbortController();
const OTURUM_KAPANDI = 'Oturum kapatıldı.';
export const oturumSinyali = () => oturumDenetim.signal;
export function oturumuKes() { oturumDenetim.abort(); }
export function oturumuYenile() { if (oturumDenetim.signal.aborted) oturumDenetim = new AbortController(); }
/** P-6: çıkış isteği kesik oturum sinyalinden bağımsız gider. */
export const cikisIstegi = () => fetch('/api/kimlik/cikis', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Yatonet': '1' }, body: '{}', credentials: 'same-origin' }).then(() => undefined, () => undefined);

/** YG-1310: kayıt isteği işlem anahtarı taşır; ağ hatasında aynı anahtarla bir kez yeniden denenir ve sunucu ilk yanıtı döner. Aynı anda gelen özdeş istek (çift tıklama) tek istek olarak gider. */
const ucustakiler = new Map<string, Promise<unknown>>();
export function istek<T>(yol: string, govde?: object): Promise<T> {
  if (!govde) return gonder<T>(yol);
  const iz = yol + ' ' + JSON.stringify(govde);
  const var0 = ucustakiler.get(iz); if (var0) return var0 as Promise<T>;
  const anahtar = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  const p = gonder<T>(yol, govde, anahtar).catch((e) => { if (e instanceof ApiHatasi) throw e; return new Promise<T>((c, r) => setTimeout(() => void gonder<T>(yol, govde, anahtar).then(c, (e2) => r(e2 instanceof ApiHatasi ? e2 : kuyrugaAl(yol, govde, anahtar))), 1000)); }).finally(() => ucustakiler.delete(iz));
  ucustakiler.set(iz, p); return p;
}
async function gonder<T>(yol: string, govde?: object, anahtar?: string): Promise<T> {
  const sinyal = oturumDenetim.signal; if (sinyal.aborted) throw new ApiHatasi(0, OTURUM_KAPANDI); // P-6
  bekleyen++; bildir();
  try {
    const y = await fetch('/api' + yol, govde
      ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Yatonet': '1', ...(anahtar ? { 'X-Islem-Anahtari': anahtar } : {}) }, body: JSON.stringify(govde), credentials: 'same-origin', signal: sinyal }
      : { credentials: 'same-origin', signal: sinyal }).catch((e: unknown) => { if (sinyal.aborted) throw new ApiHatasi(0, OTURUM_KAPANDI); if (govde) throw e; throw new ApiHatasi(0, 'Sunucuya ulaşılamadı; bağlantı gelince yeniden deneyiniz.'); }); // EKS-5: tarayıcının İngilizce ağ hatası metni gösterilmez
    const j = await y.json().catch(() => ({}));
    if (sinyal.aborted) throw new ApiHatasi(0, OTURUM_KAPANDI); // P-6: yanıt çıkıştan sonra geldiyse işlenmez
    // YG-1402: sunucu hatasında destek için kısa ilişki kodu gösterilir (teknik ayrıntı gösterilmez; olay sunucu günlüğünde kodla kayıtlıdır).
    if (!y.ok && y.status === 409 && j.cakisma) window.dispatchEvent(new CustomEvent('kayit-cakismasi', { detail: j.hata })); // YG-1382
    if (!y.ok && j.islem && j.hedef) window.dispatchEvent(new CustomEvent('takilan-adim', { detail: { hata: j.hata, islem: j.islem, hedef: j.hedef, yedekHedef: j.yedekHedef, oto: true } })); // YG-1386, YON-1: engel iletisi hedefe kendiliğinden götürür
    else if (!y.ok && y.status === 400 && typeof j.hata === 'string') { const a = alanBul(j.hata); if (a) window.dispatchEvent(new CustomEvent('takilan-adim', { detail: { hata: '', ...a } })); } // YG-1386: zorunlu alan hatası; cümle hata kutusunda zaten görünür, yalnız düğme
    // CEO 16.12.2026: sunucuya ulaşılamadığında (yeniden başlatma, bağlantı kesintisi; yanıtta program mesajı yok) durum açıkça söylenir.
    if (!y.ok && y.status >= 500 && !j.hata) throw new ApiHatasi(y.status, 'Sunucuya şu anda ulaşılamıyor (kısa süreli yeniden başlatma veya bağlantı kesintisi). Birkaç saniye sonra yeniden deneyiniz.');
    if (!y.ok) throw new ApiHatasi(y.status, `${j.hata ?? 'İşlem tamamlanamadı; yeniden deneyiniz.'}${y.status >= 500 && j.iliski ? ` Destek kodu: ${String(j.iliski).slice(-8)}` : ''}`, Array.isArray(j.eksik) ? j.eksik.filter((x: unknown): x is string => typeof x === 'string') : []);
    // U6-Y04 (K42): iletinin dili işleme göre seçilsin diye isteğin yolu ve kararı da olaya eklenir (dizi aynen; dinleyiciler değişmez).
    if (Array.isArray(j.gonderildi) && j.gonderildi.length) window.dispatchEvent(new CustomEvent('is-gonderildi', { detail: Object.assign([...j.gonderildi], { yol, karar: (govde as { karar?: unknown } | undefined)?.karar }) })); // SDL-3: işlem bir işi başka makama gönderdiyse kabuk kime gittiğini gösterir
    return j as T;
  } finally { bekleyen--; bildir(); }
}

export interface Ben {
  kimlik: string; adSoyad: string; grup: string; izinler: string[]; dil: 'tr' | 'en'; rizaBicimi: 'ozel_gun' | 'pazarlama';
  eksik: ('kosullar' | 'aydinlatma' | 'izinler' | 'rehber' | 'egitim')[];
  roller: { kimlik: string; rol_adi: string; rol_sahibi_birim: string; kademe: string; atama_turu?: string }[];
  /** K33 (U1-020): ilk kullanım turu hesapta bitmiş */ ilkTurBitti?: boolean;
}
/** BH-1: hatırlanan cihazda yanıt 'tamam' olur (kod sorulmaz); 'hatirlanabilir' ayrıcalıklı hesapta false. */
export interface GirisYaniti { asama: 'kod' | 'tamam'; yontem: 'uygulama' | 'sms'; kurulumGerekli: boolean; smsAcik: boolean; hatirlanabilir?: boolean }

/**
 * TZ-1 (CEO 26.11.2026, YG-063): sunucuya ulaşılamadığında kayıt isteği bu tarayıcıda kuyruğa alınır ve kullanıcıya bildirilir;
 * sistem açılınca kuyruk aynı işlem anahtarıyla (YG-1310, sunucu ilk yanıtı döner) sırayla gönderilir. Reddedilen kayıt hata listesine düşer.
 */
const KUYRUK = 'yatonet_kuyruk'; const KUYRUK_HATA = 'yatonet_kuyruk_hata';
type Bekleyen = { yol: string; govde: object; anahtar: string; zaman: string; sahip?: string };
/** DNT-83: kuyruktaki kayıt onu giren kullanıcıya bağlıdır; aynı tarayıcıda başka kullanıcı oturum açarsa onun adına gönderilmez, sahibi yeniden girince gönderilir. */
let kuyrukSahip: string | null = null;
/** DMO-6: gönderilmemiş form taslakları da oturumdaki kullanıcıya bağlıdır (taslak.ts). */
export const aktifKullanici = () => kuyrukSahip;
export const kuyrukSahibi = (k: string | null) => { kuyrukSahip = k; window.dispatchEvent(new CustomEvent('kuyruk-degisti', { detail: kuyrukSayisi() })); if (k) void kuyruguIsle(); };
const benimkiler = (l: Bekleyen[]) => (kuyrukSahip ? l.filter((x) => x.sahip === kuyrukSahip) : []);
const oku = (k: string): Bekleyen[] => { try { return JSON.parse(localStorage.getItem(k) ?? '[]') as Bekleyen[]; } catch { return []; } };
const yaz = (k: string, l: unknown[]) => { try { localStorage.setItem(k, JSON.stringify(l)); } catch { /* depolama kapalıysa kuyruk tutulamaz */ } };
/** YG-494: mobil uygulamada saha kayıtları tarayıcı deposuna değil cihazın şifreli kuyruğuna yazılır; bağlantı gelince sunucu eşitlemesiyle (çakışma denetimli) gönderilir. */
const MOBIL_KUYRUK = [/^\/firma-portal\/is-emri\/[0-9a-f-]{36}\/(gunluk|parca)$/, /^\/is-emri\/[0-9a-f-]{36}\/(sapma|denetim-bulgusu)$/, /^\/dosya\/[0-9a-f-]{36}\/(uygunsuzluk|gecici-onarim|kaldirma-tasima)$/];
const sayfaZamani = new Date().toISOString();
function kuyrugaAl(yol: string, govde: object, anahtar: string): ApiHatasi {
  const rn = (window as { ReactNativeWebView?: { postMessage: (m: string) => void } }).ReactNativeWebView;
  if (rn && MOBIL_KUYRUK.some((x) => x.test(yol))) { rn.postMessage(JSON.stringify({ tur: 'kuyruk', yol, govde, temelZaman: sayfaZamani })); return new ApiHatasi(0, 'Kaydınız cihazda şifreli olarak saklandı; bağlantı gelince gönderilecek.'); }
  if (!kuyrukSahip) return new ApiHatasi(0, 'Sunucuya ulaşılamadı; bağlantı gelince yeniden deneyiniz.');
  yaz(KUYRUK, [...oku(KUYRUK), { yol, govde, anahtar, zaman: new Date().toISOString(), sahip: kuyrukSahip }]);
  window.dispatchEvent(new CustomEvent('kuyruk-degisti', { detail: kuyrukSayisi() }));
  return new ApiHatasi(0, 'Kaydınız alındı, sistem açılınca işlenecek.');
}
export const kuyrukSayisi = () => benimkiler(oku(KUYRUK)).length;
let isleniyor = false;
export async function kuyruguIsle(): Promise<void> {
  if (isleniyor || !kuyrukSayisi()) return; isleniyor = true; const sahip = kuyrukSahip;
  try {
    for (const x of benimkiler(oku(KUYRUK))) {
      if (kuyrukSahip !== sahip) break; // işlem sırasında oturum değişti
      try { await gonder(x.yol, x.govde, x.anahtar); }
      catch (e) { if (!(e instanceof ApiHatasi)) break; yaz(KUYRUK_HATA, [...oku(KUYRUK_HATA), { ...x, hata: e.message }]); }
      yaz(KUYRUK, oku(KUYRUK).filter((y) => y.anahtar !== x.anahtar));
    }
  } finally { isleniyor = false; window.dispatchEvent(new CustomEvent('kuyruk-degisti', { detail: kuyrukSayisi() })); }
}
if (typeof window !== 'undefined') { window.addEventListener('online', () => void kuyruguIsle()); setInterval(() => void kuyruguIsle(), 30_000); }

/** YG-496: belge yükleme. Büyük dosya parçalı gider; kesilirse kaldığı yerden sürer, isteğe bağlı olarak mobil veride Wi-Fi bekler. */
export const PARCALI_ESIK = 4 * 1024 * 1024;
const WIFI_ANAHTARI = 'yatonet_wifi_bekle';
export const wifiBekleSecili = () => { try { return localStorage.getItem(WIFI_ANAHTARI) === '1'; } catch { return false; } };
export const wifiBekleAyarla = (a: boolean) => { try { if (a) localStorage.setItem(WIFI_ANAHTARI, '1'); else localStorage.removeItem(WIFI_ANAHTARI); } catch { /* depolama kapalı */ } };
const yuklemeDurumu = (m: string) => window.dispatchEvent(new CustomEvent('yukleme-durumu', { detail: m }));
function agTuru(): Ag {
  if (!navigator.onLine) return 'Yok';
  const m = (window as { __yatonetAg?: Ag }).__yatonetAg; if (m) return m; // mobil uygulama ağ türünü bildirir
  const t = (navigator as { connection?: { type?: string } }).connection?.type;
  return t === 'wifi' || t === 'ethernet' ? 'Wi-Fi' : t === 'cellular' ? 'Mobil Veri' : 'Bilinmiyor';
}
const ham = (yol: string, govde?: BodyInit, tur = 'application/octet-stream') => fetch('/api' + yol, { method: 'POST', headers: { 'Content-Type': tur, 'X-Yatonet': '1' }, body: govde, credentials: 'same-origin' });
const yereldeTut = {
  oku: (a: string) => { try { return localStorage.getItem(`yatonet_yukleme:${a}`); } catch { return null; } },
  yaz: (a: string, k: string) => { try { localStorage.setItem(`yatonet_yukleme:${a}`, k); } catch { /* depolama kapalı */ } },
  unut: (a: string) => { try { localStorage.removeItem(`yatonet_yukleme:${a}`); } catch { /* depolama kapalı */ } },
};
export async function belgeGonder(q: URLSearchParams, f: File): Promise<Response> {
  if (f.size < PARCALI_ESIK) return ham(`/belge/yukle?${q}`, f);
  const anahtar = `${f.name}:${f.size}:${f.lastModified}`;
  const kimlik = await parcaliYukle({ ad: f.name, boyut: f.size, anahtar, dilim: (a, s) => f.slice(a, s) }, {
    baslat: async (dosya, boyut) => { const r = await ham('/belge/parcali', JSON.stringify({ dosya, boyut }), 'application/json'); const j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiHatasi(r.status, j.hata ?? 'Yükleme başlatılamadı.'); return j; },
    durum: async (k) => { const r = await fetch(`/api/belge/parcali/${k}`, { credentials: 'same-origin' }); return r.ok ? r.json() : null; },
    gonder: async (k, ofset, veri) => { const r = await ham(`/belge/parcali/${k}/parca?ofset=${ofset}`, veri); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.hata ?? 'Parça gönderilemedi.'); return j.alinan as number; },
    ag: agTuru, bekle: (ms) => new Promise((c) => setTimeout(c, ms)), hatirla: yereldeTut,
  }, { wifiBekle: wifiBekleSecili(), durum: yuklemeDurumu }).finally(() => yuklemeDurumu(''));
  q.set('parcali', kimlik);
  const r = await ham(`/belge/yukle?${q}`);
  if (r.ok || r.status !== 409) yereldeTut.unut(anahtar);
  return r;
}
