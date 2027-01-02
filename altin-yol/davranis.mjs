// Kullanıcı davranışı denetimleri: F5, tarayıcı geri tuşu, çift tıklama, boş form, telefon genişliği, iki iş emri arasında geçiş.
// (Aynı sekmede çıkış yapıp başka rolle giriş [SCK-1] her rol değişiminde cerceve.mjs Y.gir içinde denetlenir.)
// Denetim tutmazsa Y.bulgu yazılır (adım KALDI olur, yol sürer).
import { bekle } from './cerceve.mjs';
import { WEB } from './ortam.mjs';
import { anaSayfa, bekleVar, firmaIsEmri, kac } from './ui.mjs';

/** F5: sayfa yenilenince aynı ekran (beklenen başlık ya da metin) ve aynı kullanıcı kalmalı, giriş ekranına düşmemeli. */
export async function f5(Y, beklenen, ad = 'F5') {
  const p = Y.p;
  await p.reload({ waitUntil: 'load' }); await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(1500);
  if (await p.locator('#dg-kod').count()) { Y.bulgu(`${ad}: sayfa yenilenince oturum kapandı (giriş ekranı geldi)`, 'aynı ekran açık kalmalı'); return false; }
  const l = typeof beklenen === 'string' ? p.getByText(beklenen, { exact: false }) : p.getByText(beklenen);
  if (!(await bekleVar(l, 6000))) { Y.bulgu(`${ad}: sayfa yenilenince "${beklenen}" ekranı kayboldu`, 'yenilemeden önceki ekran açık kalmalı'); return false; }
  return true;
}
/** Tarayıcı geri tuşu: boş sayfa, giriş ekranı ya da hata çıkmamalı; uygulamanın önceki ekranı gelmeli. Sonra ileri tuşuyla dönülür. */
export async function geriTusu(Y, ad = 'Geri tuşu') {
  const p = Y.p; const once = p.url();
  await p.goBack({ waitUntil: 'load' }).catch(() => null); await bekle(1500);
  const u = p.url(); const uzunluk = await p.evaluate(() => document.body?.innerText.trim().length ?? 0).catch(() => 0);
  if (!u.startsWith(WEB)) { Y.bulgu(`${ad}: tarayıcının geri tuşu uygulamadan çıktı (${u.slice(0, 60)})`, 'uygulamanın önceki ekranı açılmalı'); await p.goto(once, { waitUntil: 'load' }).catch(() => {}); return false; }
  if (await p.locator('#dg-kod').count()) { Y.bulgu(`${ad}: geri tuşuna basınca giriş ekranı geldi`, 'oturum açık kalmalı, önceki ekran gelmeli'); return false; }
  if (uzunluk < 40) { Y.bulgu(`${ad}: geri tuşundan sonra ekran boş kaldı`, 'önceki ekran gelmeli'); return false; }
  await p.goForward({ waitUntil: 'load' }).catch(() => null); await bekle(1000);
  return true;
}
/** Çift tıklama: aynı işlem iki kez kaydedilmemeli. sayac() kayıt sayısını (yalnız okuma) döner. */
export async function ciftTikla(Y, dugme, sayac, ad) {
  const once = await sayac();
  await dugme.scrollIntoViewIfNeeded().catch(() => {});
  await dugme.dblclick();
  await Y.p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(2500);
  const fark = (await sayac()) - once;
  if (fark > 1) Y.bulgu(`Çift tıklama: "${ad}" iki kez kaydedildi (${fark} kayıt)`, 'tek kayıt');
  return fark;
}
/** Boş form: düğme soluk olmalı ya da basılınca ekranda uyarı çıkmalı; kayıt oluşmamalı, 5xx olmamalı. */
export async function bosForm(Y, dugme, ad, sayac) {
  const p = Y.p; const once = sayac ? await sayac() : 0;
  if (!(await bekleVar(dugme, 6000))) { Y.takimHatasi(`Boş form denetimi: "${ad}" düğmesi bulunamadı`); return; }
  if (await dugme.first().isDisabled()) return 'soluk';
  await Y.beklenenHata([400, 409, 422], async () => { await dugme.first().click(); await bekle(1500); });
  const uyari = await p.locator('[role=alert]:visible, .uyari:visible, .eksik-satiri:visible, .zorunlu-uyari:visible').count();
  if (sayac && (await sayac()) > once) Y.bulgu(`Boş form: "${ad}" boş hâliyle kayıt açtı`, 'kayıt açılmamalı, eksik alan söylenmeli');
  else if (!uyari) Y.bulgu(`Boş form: "${ad}" basıldı, ekranda eksik alan uyarısı çıkmadı`, 'düğme soluk olmalı ya da eksik alan söylenmeli');
  return 'uyari';
}
/** Telefon genişliği (390 × 844): yatay kayma olmamalı. */
export async function telefon(Y, ad) {
  const p = Y.p;
  await p.setViewportSize({ width: 390, height: 844 }); await bekle(1200);
  const r = await p.evaluate(() => {
    const w = document.documentElement.clientWidth; const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    const tasan = sw > w + 2 ? [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.right > w + 2 && b.width > 0 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}`) : [];
    return { w, sw, tasan };
  });
  const ekran = await Y.ekran(`telefon_${ad}`);
  await p.setViewportSize({ width: 1360, height: 900 }); await bekle(600);
  if (r.sw > r.w + 2) Y.bulgu(`Telefon genişliği: "${ad}" ekranında yatay kayma (${r.sw} > ${r.w} piksel; taşan: ${r.tasan.join(', ')}) · ${ekran}`, 'yatay kayma olmamalı');
  return r;
}
/** İki iş emri arasında geçiş (U5-Y01 türü): A'da yazılan değer B'ye taşınmamalı, B'nin başlığı B olmalı. */
export async function isEmriGecisi(Y, [noA, turA], [noB, turB]) {
  const p = Y.p; const ISARET = 'AY-TASINMA-DENETIMI';
  await firmaIsEmri(p, noA, turA);
  const alan = p.locator('main textarea:visible, main input:not([type]):visible, main input[type=text]:visible').first();
  if (!(await alan.count())) return 'alan yok';
  await alan.fill(ISARET);
  await firmaIsEmri(p, noB, turB);
  const b = await p.getByRole('heading', { name: new RegExp(kac(noB)) }).count();
  const tasinan = await p.evaluate((x) => [...document.querySelectorAll('main textarea, main input')].some((e) => e.value === x), ISARET);
  if (!b) Y.bulgu(`İş emri geçişi: ${noA} açıkken ${noB} açılınca başlık ${noB} olmadı`, `${noB} ayrıntısı açılmalı`);
  if (tasinan) Y.bulgu(`İş emri geçişi (U5-Y01 türü): ${noA} ekranında yazılan değer ${noB} ekranına taşındı`, 'her iş emri kendi boş formuyla açılmalı');
  await anaSayfa(p);
  return tasinan ? 'tasindi' : 'temiz';
}
