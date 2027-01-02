// Ekran yardımcıları: düğme, alan, bölüm ve kart rol ve adla bulunur (CSS sınıfına yalnız başka yol yoksa başvurulur).
// Her yardımcı bulamazsa Kaldi fırlatır; ileti ekranda ne arandığını söyler (takım bakımında ilk bakılacak yer).
import { Kaldi, bekle } from './cerceve.mjs';
import { WEB } from './ortam.mjs';

export const kac = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sayfaOf = (k) => (k.page ? k.page() : k);
const kokOf = (k) => (k.page ? k : k.locator('body'));
export const bekleVar = async (l, ms = 6000) => { for (let t = 0; t < ms && !(await l.count()); t += 250) await bekle(250); return l.count(); };
export const govde = async (p) => (await p.locator('main, body').first().innerText().catch(() => '')).replace(/[ \t]+/g, ' ');

/** Ana sayfa (iç kullanıcıda Bugün, dış kullanıcıda Ana Sayfa): sol menünün ilk öğesi. */
export async function anaSayfa(p) {
  const b = p.locator('nav').getByRole('button', { name: /^(Bugün|Ana Sayfa|Today|Home)$/ });
  if (await bekleVar(b, 4000)) await b.first().click(); else await p.goto(WEB, { waitUntil: 'load' });
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(600);
}
/** Sol menü öğesi (aria-label menü adıdır). */
export async function menu(p, ad) {
  const l = p.locator('nav').getByRole('button', { name: ad, exact: true });
  if (!(await bekleVar(l, 8000))) throw new Kaldi(`sol menüde "${ad}" yok`);
  await l.first().click(); await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(500);
}
/** Alan: etiketiyle (tam ad; sonda * olabilir). Görünür olan tercih edilir. */
export async function alanBul(k, etiket, ms = 6000) {
  const adaylar = [
    () => k.getByLabel(etiket, { exact: true }),
    // Etiketin sonunda "*", "?" (açıklama simgesi) ya da "(İsteğe Bağlı)" olabilir.
    () => k.getByLabel(new RegExp(`^\\s*${kac(etiket)}[\\s*?]*(\\(İsteğe Bağlı\\))?[\\s*?]*$`)),
    // Etiketin içindeki "?" açıklama düğmesi erişilebilir adı değiştirir: etiketin kendi metniyle for → id eşlemesi.
    async () => { const id = await kokOf(k).first().evaluate((root, et) => { const temiz = (lb) => [...lb.childNodes].filter((n) => !(n.nodeType === 1 && n.matches('.soru-ipucu, .istege-bagli, button'))).map((n) => n.textContent).join('').replace(/[*?]/g, '').replace(/\(İsteğe Bağlı\)/, '').replace(/\s+/g, ' ').trim();
      const lb = [...root.querySelectorAll('label[for]')].find((x) => temiz(x) === et); return lb && document.getElementById(lb.htmlFor) ? lb.htmlFor : null; }, etiket).catch(() => null); return id ? k.locator(`[id="${id}"]`) : null; },
  ];
  for (let t = 0; t <= ms; t += 300) {
    for (const aday of adaylar) {
      const l = await aday(); if (!l) continue;
      const g = [], f = [];
      for (const x of await l.all()) { const tag = await x.evaluate((e) => e.tagName).catch(() => ''); if (!/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) continue; f.push(x); if (await x.isVisible().catch(() => false)) g.push(x); }
      if (g[0] ?? f[0]) return g[0] ?? f[0];
    }
    await bekle(300);
  }
  throw new Kaldi(`"${etiket}" alanı ekranda yok`);
}
/** Alanı doldurur: metin, seçim listesi (görünen ada göre), onay kutusu, dosya, seçim düğmesi grubu (role=radiogroup aria-label). */
export async function doldur(k, etiket, deger) {
  const grup = k.locator(`[role=radiogroup][aria-label="${etiket}"], [role=tablist][aria-label="${etiket}"]`);
  if (await grup.count()) { const s = grup.first().locator('[role=radio], [role=tab]').filter({ hasText: new RegExp(`^\\s*${kac(deger)}`) }); if (!(await s.count())) throw new Kaldi(`"${etiket}" seçeneklerinde "${deger}" yok`); await s.first().click(); await bekle(300); return; }
  const a = await alanBul(k, etiket);
  await a.scrollIntoViewIfNeeded().catch(() => {});
  const tag = await a.evaluate((e) => `${e.tagName}:${e.getAttribute('type') ?? ''}`);
  if (tag.startsWith('SELECT')) {
    for (let t = 0; t < 6000; t += 300) { if (await a.evaluate((e, d) => [...e.options].some((y) => y.text.includes(d) || y.value === d), String(deger))) break; await bekle(300); }
    const v = await a.evaluate((e, d) => { const o = [...e.options]; const x = o.find((y) => y.text.trim() === d) ?? o.find((y) => y.value === d) ?? o.find((y) => y.text.trim().toLocaleLowerCase('tr').startsWith(d.toLocaleLowerCase('tr'))) ?? o.find((y) => y.text.toLocaleLowerCase('tr').includes(d.toLocaleLowerCase('tr'))); return x ? x.value : null; }, String(deger));
    if (v === null) throw new Kaldi(`"${etiket}" listesinde "${deger}" yok (seçenekler: ${(await a.evaluate((e) => [...e.options].map((o) => o.text.trim()).join(' | '))).slice(0, 200)})`);
    await a.selectOption(v);
  } else if (/checkbox|radio/.test(tag)) { if (deger) await a.check(); else await a.uncheck(); }
  else if (/file/.test(tag)) await a.setInputFiles(deger);
  else await a.fill(String(deger));
  await bekle(150);
}
export const degerOku = async (k, etiket) => (await alanBul(k, etiket)).inputValue().catch(() => '');

/**
 * Düğmeye basar (rol button, tam ad ya da düzenli ifade). Bastıktan sonra giden istekleri bekler:
 * hepsi 4xx/5xx ise ya da ekranda yeni hata uyarısı çıkarsa Kaldi; istek yoksa ve ekran değişmediyse "hiçbir şey olmadı" Kaldi.
 */
export async function tikla(k, ad, { istekBekle = true, sira = 0, zaman = 6000 } = {}) {
  const p = sayfaOf(k);
  const d = ad instanceof RegExp ? k.getByRole('button', { name: ad }) : k.getByRole('button', { name: ad, exact: true });
  const adi = ad instanceof RegExp ? ad.source : ad;
  if (!(await bekleVar(d, zaman))) throw new Kaldi(`"${adi}" düğmesi ekranda yok`);
  const dug = d.nth(sira);
  await dug.scrollIntoViewIfNeeded().catch(() => {});
  if (await dug.isDisabled()) { const e = (await p.getByText(/^(Eksik:|Devam edebilmeniz|.* için eksik)/).filter({ visible: true }).allInnerTexts().catch(() => [])).join(' · '); throw new Kaldi(`"${adi}" düğmesi pasif${e ? ` (${e.replace(/\s+/g, ' ').slice(0, 160)})` : ''}`); }
  const uyari = async () => (await p.locator('.hata[role=alert]:visible').allInnerTexts().catch(() => [])).map((x) => x.trim()).filter((x) => x && !/112/.test(x));
  const onceUyari = new Set(await uyari());
  const once = await p.evaluate(() => document.body.innerText.length + '|' + location.href);
  const istekler = []; const dinle = (r) => { if (r.url().includes('/api/') && r.method() !== 'GET') istekler.push(r); };
  p.on('request', dinle);
  await dug.click();
  if (istekBekle) for (let t = 0; t < 6000 && !istekler.length; t += 150) await bekle(150);
  await bekle(400); p.off('request', dinle);
  const yanitlar = [];
  for (const r of istekler) { const y = await Promise.race([r.response(), bekle(15000).then(() => null)]).catch(() => null); if (y) { let j = null; try { j = await y.json(); } catch { /* gövdesiz */ } yanitlar.push({ s: y.status(), j, u: y.url() }); } }
  await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await bekle(400);
  const iyi = yanitlar.find((x) => x.s < 400);
  if (yanitlar.length && !iyi) { const x = yanitlar[0]; throw new Kaldi(`"${adi}" → ${x.s} ${x.j?.hata ?? ''}`.trim()); }
  const yeni = (await uyari()).filter((x) => !onceUyari.has(x));
  if (yeni.length && !iyi) throw new Kaldi(`"${adi}" sonrası ekranda hata: ${yeni[0].slice(0, 200)}`);
  const sonra = await p.evaluate(() => document.body.innerText.length + '|' + location.href);
  if (istekBekle && !istekler.length && once === sonra) throw new Kaldi(`"${adi}" tıklandı, hiçbir şey olmadı (istek yok, ekran değişmedi)`);
  return iyi?.j ?? null;
}
/** Açılır bölüm ya da bölüm başlığı: <details><summary> ya da başlık; açılır ve ekrana kaydırılır. Bölümün kökü döner. */
let bolumSayac = 0;
export async function bolum(k, ad) {
  const p = sayfaOf(k); const kok = kokOf(k); const isaret = `b${++bolumSayac}`;
  for (let i = 0; i < 16; i++) {
    const h = await kok.first().evaluate((root, [ad, isaret]) => {
      const tr = (s) => (s || '').replace(/^✓\s*/, '').replace(/\s+/g, ' ').trim();
      const adi = (s) => tr(s.querySelector(':scope > .kt-ad, :scope > .oz-bas')?.textContent ?? s.textContent);
      const ss = [...root.querySelectorAll('details > summary')];
      const s = ss.find((x) => x.dataset.bolum === ad) ?? ss.find((x) => adi(x) === ad) ?? ss.find((x) => adi(x).startsWith(ad));
      if (s) { for (let d = s.parentElement; d; d = d.parentElement) if (d.tagName === 'DETAILS' && !d.open) d.open = true; s.setAttribute('data-altin', isaret); s.scrollIntoView({ block: 'start' }); return 'kutu'; }
      const b = root.querySelector(`.bolum[data-bolum="${CSS.escape(ad)}"]`) ?? [...root.querySelectorAll('.bolum, h1, h2, h3, legend')].find((x) => tr(x.textContent) === ad) ?? [...root.querySelectorAll('.bolum, h2, h3, legend')].find((x) => tr(x.textContent).startsWith(ad));
      if (b) { b.scrollIntoView({ block: 'start' }); return 'baslik'; }
      return null;
    }, [ad, isaret]);
    if (h === 'kutu') { await bekle(400); return p.locator(`summary[data-altin="${isaret}"]`).locator('xpath=..'); }
    if (h === 'baslik') { await bekle(300); return kok; }
    await bekle(500);
  }
  throw new Kaldi(`"${ad}" bölümü ekranda yok`);
}
/** Bugün ekranındaki iş kartı: başlığında verilen parçaların hepsi geçen kart (gruplar açılır, "Kartlarda Ara" varsa kullanılır). */
export async function kartBul(p, parcalar, { deneme = 5 } = {}) {
  for (let i = 0; i < deneme; i++) {
    await anaSayfa(p);
    const ara = p.locator('#bugun-ara'); if (await ara.count()) { await ara.fill(parcalar[0]); await bekle(500); }
    for (const s of await p.locator('details.kart-grup:not([open]) > summary').all()) await s.click().catch(() => {});
    for (const t of await p.getByRole('button', { name: /^Tümünü Göster|Tümü \(/ }).all()) await t.click().catch(() => {});
    let k = p.locator('.ozet.kart-sol'); for (const x of parcalar) k = k.filter({ hasText: x });
    if (await k.count()) { await k.first().scrollIntoViewIfNeeded().catch(() => {}); return k.first(); }
    // "Sıradaki İşlerim" tablosunda kart satır olarak görünür: parçaları içeren ve düğmesi olan en içteki kapsayıcı.
    let s = p.locator('main').locator(':is(tr, li, div)'); for (const x of parcalar) s = s.filter({ hasText: x });
    s = s.filter({ has: p.getByRole('button', { name: /Git$/ }) });
    if (await s.count()) { const l = s.last(); await l.scrollIntoViewIfNeeded().catch(() => {}); return l; }
    await bekle(2000);
  }
  throw new Kaldi(`Bugün ekranında "${parcalar.join(' · ')}" kartı yok`);
}
/** Kartın git düğmesi (ad verilmezse "… Git" ile biten ilk düğme). */
export async function karttanGit(p, kart, dugme) {
  let d = dugme ? kart.getByRole('button', { name: dugme, exact: true }) : kart.getByRole('button', { name: /Git$/ });
  if (!(await d.count())) { const var_ = (await kart.getByRole('button').allInnerTexts()).map((x) => x.trim()); throw new Kaldi(`kartta "${dugme ?? '… Git'}" düğmesi yok (kartta: ${var_.join(', ')})`); }
  await d.first().click(); await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(1200);
}
/** Dosya sayfası: Dosyalar menüsü → arama → satırdaki Aç. */
export async function dosyaAc(p, no) {
  await menu(p, 'Dosyalar');
  await p.getByRole('button', { name: /^Tümü|Tüm Dosyalar/ }).first().click({ timeout: 1500 }).catch(() => {});
  const ara = p.locator('#dl-ara'); if (await ara.count()) await ara.fill(no);
  const satir = p.locator('tr', { hasText: no });
  await satir.first().waitFor({ timeout: 15000 }).catch(() => { throw new Kaldi(`Dosyalar listesinde ${no} yok`); });
  // TBL-S1: işlem sütunu satırın altındaki ayrı satıra (tr.islem-satiri) iner; Aç düğmesi oradadır.
  let ac = satir.first().getByRole('button', { name: 'Aç', exact: true });
  if (!(await ac.count())) ac = satir.first().locator('xpath=following-sibling::tr[1]').getByRole('button', { name: 'Aç', exact: true });
  if (!(await ac.count())) throw new Kaldi(`Dosyalar listesinde ${no} satırında "Aç" düğmesi yok`);
  await ac.first().click();
  await p.getByRole('heading', { name: new RegExp(kac(no)) }).first().waitFor({ timeout: 15000 }).catch(() => { throw new Kaldi(`dosya sayfası açılmadı (${no})`); });
  await bekle(800);
}
/** Firma portalı: ana sayfada ya da İş Emirlerim'de iş emri satırı → Aç. */
export async function firmaIsEmri(p, dosyaNo, tur) {
  await anaSayfa(p);
  const bul = () => { let s = p.locator('tr').filter({ hasText: dosyaNo }); if (tur) s = s.filter({ hasText: `${tur} İş Emri` }); return s.filter({ has: p.getByRole('button', { name: 'Aç', exact: true }) }); };
  let satir = bul();
  if (!(await bekleVar(satir, 3000))) { const m = p.locator('nav').getByRole('button', { name: 'İşlerim', exact: true }); if (await m.count()) { await m.first().click(); await bekle(800); } satir = bul(); }
  if (!(await bekleVar(satir, 5000))) {
    // Kapanmış iş emrinde sıradaki iş (ör. fatura) Ana Sayfa'daki "Sıradaki İşiniz" kutusundan açılır.
    await anaSayfa(p);
    const sira = p.locator(':is(div, li, section)').filter({ hasText: dosyaNo }).filter({ has: p.getByRole('button', { name: 'İş Emrini Aç', exact: true }) });
    if (!(await bekleVar(sira, 4000))) throw new Kaldi(`firma ekranında ${dosyaNo}${tur ? ` ${tur} İş Emri` : ''} satırı ya da "İş Emrini Aç" yok`);
    await sira.last().getByRole('button', { name: 'İş Emrini Aç', exact: true }).first().click();
    await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(900);
    return;
  }
  await satir.first().getByRole('button', { name: 'Aç', exact: true }).first().click();
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(900);
}
/** Öneri listeli alan (combobox): yazılır, açılan listeden metni içeren seçenek seçilir. */
export async function listedenSec(k, etiket, yaz, secenek = yaz) {
  const p = sayfaOf(k); const a = await alanBul(k, etiket);
  await a.click(); await a.fill(''); await a.pressSequentially(yaz, { delay: 40 }); await bekle(900);
  const o = (secenek ? p.getByRole('listbox').getByRole('option').filter({ hasText: secenek }) : p.getByRole('listbox').getByRole('option')).filter({ visible: true }); // secenek null: ilk öneri
  if (!(await bekleVar(o, 5000))) throw new Kaldi(`"${etiket}" önerilerinde "${secenek}" çıkmadı`);
  await o.first().click(); await bekle(400);
}
/** Ekranda metin görünene dek bekler. */
export async function gorunmeli(p, metin, ms = 10000) {
  const l = (typeof metin === 'string' ? p.getByText(metin, { exact: false }) : p.getByText(metin)).filter({ visible: true });
  await l.first().waitFor({ timeout: ms }).catch(() => { throw new Kaldi(`ekranda "${metin}" görünmedi`); });
}
/** Veri tabanında koşul gerçekleşene dek yoklar (yalnız okuma). */
export async function yokla(f, n = 20, ms = 500) { for (let i = 0; i < n; i++) { const v = await f().catch(() => null); if (v) return v; await bekle(ms); } return null; }
