// Y5 ve Y6 ortak: sol menüdeki bütün sayfaları açma, "bulunamadı" metni ve İngilizce ekranda Türkçe kalan düğme/başlık denetimi, dil değiştirme.
import { Kaldi, bekle } from '../cerceve.mjs';
import * as ui from '../ui.mjs';

const BULUNAMADI = /bulunamad[ıi]|not found|sayfa yok|page does not exist/i;
/** Ekrandaki "bulunamadı" ifadeleri (boş liste için program "bulunmamaktadır" der; "bulunamadı" hata sayılır). */
export async function bulunamadiDenetle(Y, yer) {
  const t = await ui.govde(Y.p);
  const m = t.split('\n').filter((s) => BULUNAMADI.test(s)).slice(0, 3);
  if (m.length) Y.bulgu(`${yer}: ekranda "bulunamadı" metni: ${m.map((x) => x.trim().slice(0, 120)).join(' | ')}`, 'sayfa hatasız açılmalı');
}
/** Sol menüdeki her öğeyi sırayla açar; her sayfada "bulunamadı" denetimi. Sayfa olayları (pageerror, 4xx/5xx) çerçeve tarafından adıma yazılır. */
export async function menuGez(Y, { atla = [] } = {}) {
  const p = Y.p;
  await ui.bekleVar(p.locator('nav button'), 8000);
  const adlar = await p.locator('nav').getByRole('button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || b.textContent.trim()).filter(Boolean));
  for (const ad of adlar) {
    if (atla.includes(ad)) continue;
    const d = p.locator('nav').getByRole('button', { name: ad, exact: true });
    if (!(await d.count())) continue;
    await d.first().click().catch(() => {});
    await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(700);
    if (await p.locator('#dg-kod').count()) throw new Kaldi(`"${ad}" menüsü açılınca oturum kapandı`);
    await bulunamadiDenetle(Y, `"${ad}" sayfası`);
  }
  return adlar;
}

// İngilizce ekranda Türkçe kalan metin: Türkçeye özgü harf ya da sık Türkçe arayüz kelimesi. Özel adlar (yat, kişi, şirket, yer) ve kullanıcı verisi dışarıda tutulur.
const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/;
const TR_KELIME = /(^|[\s(])(ve|ile|için|Dosya|Dosyalar|Dosyalarım|Kaydet|Gönder|Onayla|Ara|Yeni|Geri|Tamam|Kapat|Bildir|Talep|Hasar|Teklif|Fatura|Belge|Belgeler|Yardım|Profil|Mesajlar|Bildirimler|Sayfa|Sıradaki|Durum|Tarih|Tutar|Aç|Seçiniz)(?=$|[\s):,.])/;
export async function ingilizceDenetle(Y, T, yer) {
  const ozel = ['Deneme ', 'AY ', 'Göcek', 'LİMİT', 'LIMIT', 'YATONET', '+90', 'Altın yol', 'Tohum', 'Türkçe', T.tohum.kayitliYat, T.tohum.sigortaci, T.tohum.firmaAdi, ...Object.values(T.tohum.dosyalar).map((d) => d.yat)];
  // P-4 (K47): seçim kutusu seçenekleri ayrı ayrı taranır (etiket metnine karışmaz). P-5: sağ alttaki bildirim düğmesinde bildirim başlığı ve dosya (kullanıcı verisi) taranmaz, düğme adı taranır.
  const l = await Y.p.evaluate(() => {
    const yazi = (e) => { const k = e.cloneNode(true); k.querySelectorAll('select, .ib-hap-son, .ib-baslik, .ib-dosya').forEach((x) => x.remove()); return e.getAttribute('aria-label') && e.tagName === 'BUTTON' && !k.textContent.trim() ? e.getAttribute('aria-label') : k.textContent; };
    const gorunen = [...document.querySelectorAll('body button, main h1, main h2, main h3, main h4, main th, main label, main summary, main [role=tab]')].filter((e) => e.offsetParent !== null).map(yazi);
    const secenek = [...document.querySelectorAll('main select')].filter((e) => e.offsetParent !== null).flatMap((s) => [...s.options].map((o) => o.text));
    return [...gorunen, ...secenek].map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && s.length > 1 && s !== '?');
  });
  const kalan = [...new Set(l.filter((s) => (TR_HARF.test(s) || TR_KELIME.test(s)) && !ozel.some((o) => o && s.includes(o))))];
  if (kalan.length) Y.bulgu(`${yer} (EN): Türkçe kalan düğme/başlık ${kalan.length}: ${kalan.slice(0, 8).map((x) => `"${x.slice(0, 60)}"`).join(', ')}`, 'İngilizce ekranda arayüz metinleri İngilizce olmalı');
  return kalan;
}
/** Profil → Tercihler → Dil (Türkçe / English). Sayfa kendiliğinden yenilenir. */
export async function dilSec(Y, dil) {
  const p = Y.p;
  await p.locator('button.ub-profil').first().click(); await p.waitForLoadState('networkidle').catch(() => {}); await bekle(800);
  const d = p.getByRole('button', { name: dil === 'en' ? /English$/ : /(Türkçe|Turkish)$/ }); // İngilizce ekranda Türkçe seçeneği "Turkish" yazar
  if (!(await ui.bekleVar(d, 6000))) throw new Kaldi(`Profil sayfasında "${dil === 'en' ? 'English' : 'Türkçe'}" dil düğmesi yok`);
  if ((await d.first().getAttribute('aria-pressed')) === 'true') return;
  await d.first().click();
  await bekle(1500); await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await bekle(1500);
}
