// ALTIN YOL çerçevesi: tek tarayıcı, yol ve adım kaydı, sayfa olayları (pageerror, beklenmeyen 4xx/5xx), ekrandan giriş/çıkış, rapor.
// Yollar yalnız ekran düğmeleriyle yürür. Veri tabanı yalnız DOĞRULAMA için okunur (durum beklenen gibi mi); yolda kayıt yazılmaz.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { CALISMA, DENEME_KODU, KOK_DIZIN, SONUC, VT, WEB } from './ortam.mjs';

const require = createRequire(join(KOK_DIZIN, 'package.json'));
const { chromium } = require('playwright-core');
const pg = require('pg');

export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const simdi = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' });
const envOku = () => { const f = join(KOK_DIZIN, '.env.local'); const d = {}; if (existsSync(f)) for (const s of readFileSync(f, 'utf8').split(/\r?\n/)) { const i = s.indexOf('='); if (i > 0) d[s.slice(0, i).trim()] = s.slice(i + 1).trim(); } return d; };

/** Kişiler: giriş ekranındaki Deneme Girişi düğmesinde görünen ad (ad soyaddan "Deneme " atılmış hâli) ve e-posta öneki. */
export const KISI = {
  ys: { e: 'yatsahibi', ad: 'Yat Sahibi' }, firma: { e: 'firma', ad: 'Firma Yetkilisi' },
  gmy: { e: 'gmy', ad: 'Genel Müdür Yardımcısı' }, tod: { e: 'tod', ad: 'Teknik ve Operasyon Direktörü' }, hud: { e: 'hud', ad: 'Hukuk, Risk ve Uyum Direktörü' },
  tid: { e: 'bimuduru', ad: 'Ticari İşler Direktörü' }, spd: { e: 'strateji', ad: 'Strateji ve Paydaş İlişkileri Direktörü' }, ceo: { e: 'ceo', ad: 'CEO' },
  sigorta: { e: 'sigorta', ad: 'Sigorta Kullanıcısı' }, eksper: { e: 'eksper', ad: 'Eksper' }, tedarikci: { e: 'tedarikci', ad: 'Tedarikçi Kullanıcısı' },
  acente: { e: 'acente', ad: 'Acente' }, kurumsal: { e: 'kurumsal', ad: 'Kurumsal Müşteri' }, tesis: { e: 'tesis', ad: 'Tesis Yetkilisi' }, muhasebe: { e: 'muhasebe', ad: 'Muhasebe Hizmeti' },
};

export class Kaldi extends Error {} // adımın işlevi tamamlanamadı (sonraki bağımlı adımlar atlanır)

// ------------------------------------------------------------------ takım
export async function takimBaslat() {
  const tarih = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }).replace(' ', '_').replace(/:/g, '').slice(0, 15);
  const ekranDizin = join(SONUC, 'ekran', tarih); mkdirSync(ekranDizin, { recursive: true });
  const env = envOku();
  const db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: env.YATONET_DB_PAROLA, database: VT, max: 3 });
  const tohum = JSON.parse(readFileSync(join(CALISMA, 'tohum.json'), 'utf8'));
  const tarayici = await chromium.launch({ channel: 'msedge', headless: process.env.ALTIN_GORUNUR !== '1' });
  const gunluk = join(CALISMA, `yuruyus_${tarih}.log`);
  const T = {
    tarih, ekranDizin, db, tohum, tarayici, gunluk, yollar: [], baslangic: Date.now(),
    log: (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); appendFileSync(gunluk, `${simdi()} ${s}\n`); console.log('   ' + s); },
    q: async (s, p = []) => (await db.query(s, p)).rows,
    q1: async (s, p = []) => (await db.query(s, p)).rows[0],
    async yolYurut(tanim) {
      const Y = await yolAc(T, tanim);
      T.log(`== ${tanim.kod} ${tanim.ad}`);
      const t0 = Date.now();
      try { await tanim.calistir(Y, T); }
      catch (h) { if (!(h instanceof Kaldi)) Y.takimHatasi(`yol beklenmedik biçimde durdu: ${String(h?.message ?? h).split('\n')[0].slice(0, 300)}`); }
      finally { Y.sure = Math.round((Date.now() - t0) / 1000); await Y.kapat(); }
      T.log(`   => ${Y.durum()} (${Y.sure} sn)`);
      T.yollar.push(Y);
    },
  };
  return T;
}
export async function takimKapat(T) { await T.tarayici.close().catch(() => {}); await T.db.end().catch(() => {}); }

// ------------------------------------------------------------------ yol
async function yolAc(T, tanim) {
  const Y = {
    kod: tanim.kod, ad: tanim.ad, S: {}, adimlar: [], bulgular: [], takim: [], kisi: null, acikDosyaNo: null, devam: true, beklenen: [], sure: 0,
    ctx: null, p: null,
    durum() { return this.adimlar.some((a) => a.durum === 'KALDI') || this.bulgular.length || this.takim.length ? 'KALDI' : this.adimlar.length ? 'GEÇTİ' : 'YÜRÜMEDİ'; },
  };
  let aktif = null; // çalışan adım (olaylar ona yazılır)
  const olay = (tur, metin, sayfa) => {
    const x = { tur, metin, adim: aktif?.ad ?? '(adım dışı)', kisi: Y.kisi };
    if (aktif) aktif.olaylar.push(x); else Y.bulgular.push({ tur: 'Sayfa Olayı', metin: `${tur}: ${metin}`, adim: x.adim, kisi: Y.kisi });
    T.log(`   ! ${tur}: ${metin}`);
    void sayfa;
  };
  const baglan = (p) => {
    p.on('pageerror', (e) => olay('Sayfa hatası (pageerror)', String(e?.message ?? e).split('\n')[0].slice(0, 300), p));
    p.on('console', (m) => { if (m.type() === 'error') appendFileSync(T.gunluk, `${simdi()}    konsol: ${m.text().slice(0, 300)}\n`); });
    p.on('response', (r) => {
      const s = r.status(); if (s < 400) return;
      const u = r.url().replace(WEB, ''); const m = r.request().method();
      if (Y.beklenen.some((b) => b.durum.includes(s) && (!b.yol || b.yol.test(u)))) { appendFileSync(T.gunluk, `${simdi()}    beklenen HTTP ${s} ${m} ${u}\n`); return; }
      olay(s >= 500 ? 'HTTP 5xx' : s === 403 ? 'HTTP 403 (yetkisiz istek)' : 'HTTP 4xx', `${s} ${m} ${u}`, p);
    });
    p.on('dialog', async (d) => { appendFileSync(T.gunluk, `${simdi()}    diyalog: ${d.message().slice(0, 200)}\n`); await d.accept().catch(() => {}); });
  };
  Y.baglamAc = async (o = {}) => {
    if (Y.ctx) await Y.ctx.close().catch(() => {});
    Y.ctx = await T.tarayici.newContext({ viewport: o.viewport ?? { width: 1360, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', acceptDownloads: true, ...(o.mobil ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
    await Y.ctx.addInitScript(() => { try { localStorage.setItem('yatonet-ilk-tur-bitti', '1'); } catch { /* yok */ } });
    Y.ctx.on('page', baglan);
    Y.p = await Y.ctx.newPage(); Y.p.setDefaultTimeout(12000);
    // Hatırlatma kutusu (ekranın ortasında; süresi yaklaşan işler): kullanıcı gibi kapatılır.
    await Y.p.addLocatorHandler(Y.p.locator('.hat-ort'), async () => { const t = Y.p.locator('.hat-ort').getByRole('button', { name: /^(Tümünü Kapat|Close All)$/ }); if (await t.count()) await t.first().click(); else await Y.p.locator('.hat-ort').getByRole('button', { name: /^(Vazgeç|Kapat|Cancel|Close)$/ }).first().click().catch(() => {}); });
    Y.kisi = null;
    return Y.p;
  };
  await Y.baglamAc();
  Y.kapat = async () => { await Y.ctx?.close().catch(() => {}); };
  Y.ekran = async (ad) => {
    const f = join(T.ekranDizin, `${Y.kod}_${String(Y.adimlar.length).padStart(2, '0')}_${ad.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 50)}.png`);
    await Y.p?.screenshot({ path: f, fullPage: false }).catch(() => {});
    return relative(KOK_DIZIN, f).replace(/\\/g, '/');
  };
  /** Adım: işlev hatası → KALDI ve sonraki adımlar atlanır; yalnız sayfa olayı ya da bulgu → KALDI, yol sürer. */
  Y.adim = async (ad, fn, { bagimsiz = false } = {}) => {
    const a = { ad, durum: 'GEÇTİ', hata: null, ekran: null, olaylar: [], bulgular: [], kisi: null, t0: Date.now() };
    Y.adimlar.push(a);
    if (!Y.devam && !bagimsiz) { a.durum = 'ATLANDI'; a.hata = 'önceki adım kaldığı için yürütülmedi'; T.log(`-- ${ad}: ATLANDI`); return null; }
    // Geliştirme: ALTIN_BAS=n ile yol n. adımdan başlar; önceki adımların durumu (Y.S) son çalıştırmanın kaydından okunur.
    const bas = Number(process.env.ALTIN_BAS ?? 0); const durumDosya = join(CALISMA, `durum_${Y.kod}.json`);
    if (bas && Y.adimlar.length === 1 && existsSync(durumDosya)) Object.assign(Y.S, JSON.parse(readFileSync(durumDosya, 'utf8')));
    if (bas && Y.adimlar.length < bas) { a.durum = 'ATLANDI'; a.hata = `geliştirme: ALTIN_BAS=${bas}`; return null; }
    aktif = a; T.log(`-- ${ad}`);
    let sonuc = null;
    try { sonuc = await fn(); }
    catch (h) { a.durum = 'KALDI'; a.hata = String(h?.message ?? h).split('\n')[0].slice(0, 400); if (!bagimsiz) Y.devam = false; T.log(`   X ${a.hata}`); }
    await bekle(300);
    aktif = null; a.kisi = Y.kisi;
    if (a.olaylar.length || a.bulgular.length) a.durum = 'KALDI';
    if (a.durum === 'KALDI') a.ekran = await Y.ekran(ad);
    a.sure = Math.round((Date.now() - a.t0) / 1000);
    writeFileSync(join(CALISMA, `durum_${Y.kod}.json`), JSON.stringify(Y.S));
    return sonuc;
  };
  /** Programın beklenen davranışı göstermediği yer (yol sürer, adım KALDI olur). */
  Y.bulgu = (metin, beklenen) => { const b = { metin, beklenen: beklenen ?? null, kisi: Y.kisi }; if (aktif) aktif.bulgular.push(b); else Y.bulgular.push({ tur: 'Bulgu', ...b }); T.log(`   ! BULGU: ${metin}${beklenen ? ` (beklenen: ${beklenen})` : ''}`); };
  Y.takimHatasi = (metin) => { Y.takim.push(metin); T.log(`   ! TAKIM: ${metin}`); };
  /** Bu işlev çalışırken verilen HTTP durumları beklenendir (ör. boş form → 400). */
  Y.beklenenHata = async (durum, fn, yol) => { const b = { durum, yol }; Y.beklenen.push(b); try { return await fn(); } finally { await bekle(400); Y.beklenen.splice(Y.beklenen.indexOf(b), 1); } };
  /** Ekrandan giriş: oturum varsa üst satırdaki Çıkış, giriş ekranında Deneme Erişim Kodu ve kişinin düğmesi. Aynı sekmede rol değişimi SCK-1 denetimini de yapar. */
  Y.gir = async (k) => {
    if (Y.kisi === k) return Y.p;
    const p = Y.p; const kisi = KISI[k]; if (!kisi) throw new Error(`tanımsız kişi: ${k}`);
    const onceki = Y.kisi; const oncekiDosya = Y.acikDosyaNo;
    // P-6 (K47): çıkıştan sonra önceki kullanıcının ekranı istek atmamalı. Yalnız giriş ekranının oturum yoklaması (GET /api/ben → 401) beklenir;
    // başka her 401 sayfa olayı olarak adımı KALDI yapar ve ayrıca P-6 bulgusu yazılır.
    const eski401 = []; const say = (r) => { if (r.status() === 401 && !/\/api\/ben(\?|$)/.test(r.url())) eski401.push(`${r.request().method()} ${r.url().replace(WEB, '')}`); };
    p.on('response', say);
    try { await Y.beklenenHata([401], async () => {
      if (onceki) {
        const c = p.locator('header button.cikis');
        if (await c.count()) { await c.first().click(); } else await p.goto(WEB, { waitUntil: 'load' });
      } else await p.goto(WEB, { waitUntil: 'load', timeout: 60000 }); // K47: ilk açılışta Vite modülleri derler (soğuk başlangıç, yoğun makine); 12 sn yetmeyebilir
      await p.locator('#dg-kod').waitFor({ timeout: 20000 }).catch(() => { throw new Kaldi(`giriş ekranı gelmedi (${onceki ? 'Çıkış sonrası' : 'ilk açılış'})`); });
      await p.locator('#dg-kod').fill(DENEME_KODU);
      const d = p.locator('button.dg-kisi', { has: p.locator('b', { hasText: new RegExp(`^${kisi.ad.replace(/[()]/g, '\\$&')}$`) }) });
      if (!(await d.count())) throw new Kaldi(`giriş ekranında "${kisi.ad}" deneme düğmesi yok`);
      await d.first().click(); Y.kisi = k; // giriş sırasındaki istekler yeni kişiye yazılır
      await p.locator('#dg-kod').waitFor({ state: 'detached', timeout: 25000 }).catch(() => { throw new Kaldi(`${kisi.ad} girişi tamamlanmadı`); });
      await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      await bekle(800);
    }, /\/api\/ben(\?|$)/); } finally { p.off('response', say); }
    if (eski401.length) Y.bulgu(`P-6: ${onceki ? `${KISI[onceki].ad} çıkış yaptıktan sonra` : 'ilk açılışta'} ${eski401.length} istek 401 aldı (${eski401.slice(0, 3).join(', ')})`, 'çıkışta açık sayfalar ve zamanlayıcılar kapanmalı, istek gitmemeli');
    Y.kisi = k; Y.acikDosyaNo = null;
    // SCK-1: aynı sekmede başka kullanıcı girince önceki kullanıcının açık dosyası açılmamalı.
    if (oncekiDosya) {
      const h = await p.getByRole('heading', { level: 1 }).filter({ hasText: oncekiDosya }).count().catch(() => 0);
      if (h) Y.bulgu(`SCK-1: ${KISI[onceki].ad} çıkış yapıp aynı sekmede ${kisi.ad} girince önceki kullanıcının ${oncekiDosya} dosyası açık geldi`, 'yeni kullanıcının kendi ana sayfası açılmalı');
    }
    return p;
  };
  return Y;
}

// ------------------------------------------------------------------ rapor
export async function raporYaz(T, { sure, secilen }) {
  const f = join(SONUC, `altin_yol_${T.tarih}.md`);
  const L = [];
  const kaldi = T.yollar.filter((y) => y.durum() !== 'GEÇTİ');
  L.push(`# ALTIN YOL Sonucu · ${simdi()}`, '');
  L.push(`- Ortam: web ${WEB}, API 3012, veri tabanı \`${VT}\` (demo kullanılmadı)`);
  L.push(`- Süre: ${sure}${secilen ? ` · seçilen yollar: ${secilen.join(', ')}` : ''}`);
  L.push(`- Sonuç: **${kaldi.length ? `${kaldi.length} yol KALDI` : 'bütün yollar GEÇTİ'}** (${T.yollar.length} yol)`, '');
  L.push('| Yol | Sonuç | Adım (geçti/kaldı/atlandı) | Süre |', '|---|---|---|---|');
  for (const y of T.yollar) { const c = (d) => y.adimlar.filter((a) => a.durum === d).length; L.push(`| ${y.kod} ${y.ad} | ${y.durum()} | ${c('GEÇTİ')}/${c('KALDI')}/${c('ATLANDI')} | ${y.sure} sn |`); }
  for (const y of T.yollar) {
    L.push('', `## ${y.kod} ${y.ad} · ${y.durum()}`, '');
    for (const t of y.takim) L.push(`- **Takım hatası:** ${t}`);
    for (const b of y.bulgular) L.push(`- **${b.tur}** (${b.adim ?? 'yol'}${b.kisi ? `, ${KISI[b.kisi]?.ad ?? b.kisi}` : ''}): ${b.metin}${b.beklenen ? ` · beklenen: ${b.beklenen}` : ''}`);
    L.push('| # | Adım | Kişi | Sonuç | Ayrıntı | Ekran |', '|---|---|---|---|---|---|');
    y.adimlar.forEach((a, i) => {
      const ay = [a.hata, ...a.bulgular.map((b) => `${b.metin}${b.beklenen ? ` (beklenen: ${b.beklenen})` : ''}`), ...a.olaylar.map((o) => `${o.tur}: ${o.metin}`)].filter(Boolean).join(' · ').replace(/\|/g, '/');
      L.push(`| ${i + 1} | ${a.ad} | ${a.kisi ? KISI[a.kisi]?.ad ?? a.kisi : '—'} | ${a.durum} | ${ay || '—'} | ${a.ekran ? `\`${a.ekran}\`` : '—'} |`);
    });
  }
  L.push('', `Ayrıntılı günlük: \`${relative(KOK_DIZIN, T.gunluk).replace(/\\/g, '/')}\``);
  mkdirSync(SONUC, { recursive: true });
  writeFileSync(f, L.join('\n') + '\n');
  return { dosya: relative(KOK_DIZIN, f).replace(/\\/g, '/'), kaldi: kaldi.length > 0 };
}
