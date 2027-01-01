// Gerçek tarayıcıda (Edge) uçtan uca: G-1 girişi, G-2 davet akışı, ilk giriş adımları, yetkili sayfa, çıkış. Yalnız sentetik hesaplar kullanır.
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { chromium } from 'playwright-core';

const CIKTI = process.argv[2] ?? '.';
const env = Object.fromEntries(readFileSync('C:/YATONET360/.env.local', 'utf8').split(/\r?\n/).filter(Boolean).map((s) => s.split(/=(.*)/s).slice(0, 2)));
const hesap = (rol) => readFileSync('C:/YATONET360/.araclar/deneme_hesaplari.txt', 'utf8').split('\n').map((l) => l.split('\t')).find((s) => s[0] === rol);
const [, ep, parola] = hesap('Risk Uzmanı');
const [, epYat, parolaYat] = hesap('Müşteri Portal Kullanıcısı');
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(g) {
  let bit = 0, d = 0; const c = [];
  for (const h of g) { d = (d << 5) | B.indexOf(h); bit += 5; if (bit >= 8) { c.push((d >>> (bit - 8)) & 255); bit -= 8; } }
  const s = Buffer.alloc(8); s.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const m = createHmac('sha1', Buffer.from(c)).update(s).digest(); const o = m[m.length - 1] & 15;
  return String((m.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const sup = new pg.Client({ host: 'localhost', user: 'postgres', password: env.POSTGRES_SUPER_PAROLA, database: 'yatonet360' });
await sup.connect();
const sifirla = async (e) => {
  const k = `(SELECT kimlik FROM kullanici_hesabi WHERE e_posta = '${e}')`;
  await sup.query(`DELETE FROM aydinlatma_kaydi WHERE ilgili_kisi_ref = ${k}`);
  await sup.query(`DELETE FROM kullanim_kosullari_kabulu WHERE kullanici_ref = ${k}`);
  await sup.query(`DELETE FROM acik_riza WHERE ilgili_kisi_ref = ${k}`);
  await sup.query(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = NULL, totp_son_adim = 0, basarisiz_giris_sayisi = 0, kilit_bitis_zamani = NULL, izin_adimi_zamani = NULL WHERE e_posta = '${e}'`);
};
await sifirla(ep); await sifirla(epYat);

const tarayici = await chromium.launch({ channel: 'msedge', headless: true });
const sonuc = [];
const kontrol = (ad, kosul) => { sonuc.push(`${kosul ? 'GEÇTİ' : 'KALDI'}  ${ad}`); };
const yokla = async (ad, f) => { for (let i = 0; i < 16; i++) { if (await f()) return kontrol(ad, true); await new Promise((r) => setTimeout(r, 250)); } kontrol(ad, false); };
const hatalar = [];
const sayfa = async (w = 390, h = 844) => { const k = await tarayici.newContext({ viewport: { width: w, height: h }, locale: 'tr-TR' }); await k.addInitScript(() => { try { localStorage.setItem('yatonet-ilk-tur-bitti', '1'); } catch { /* yok */ } }); const p = await k.newPage(); p.on('pageerror', (e) => hatalar.push(e.message)); return p; };
const tasmaYok = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
// YG-1405: otomatik WCAG 2.2 AA denetimi — metin kontrastı (normal 4,5:1, büyük 3:1; pasif öğe hariç), form alanı etiketi, düğme ve görsel erişilebilir adı.
const erisilebilirlik = async (p, ad) => {
  const h = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(',').map((x) => Number(x.trim())); return { r, g, b, a }; };
    const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const degrade = (e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return true; const c = rgb(s.backgroundColor); if (c && c.a >= 1) return false; } return false; };
    const zemin = (e) => { let x = e; const l = []; while (x) { const c = rgb(getComputedStyle(x).backgroundColor); if (c && c.a > 0) { l.push(c); if (c.a >= 1) break; } x = x.parentElement; } let z = { r: 255, g: 255, b: 255 }; for (const c of l.reverse()) z = { r: c.r * c.a + z.r * (1 - c.a), g: c.g * c.a + z.g * (1 - c.a), b: c.b * c.a + z.b * (1 - c.a) }; return z; };
    const gorunur = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0; };
    const sorun = [];
    for (const e of document.querySelectorAll('body *')) {
      if (!gorunur(e) || e.closest('[disabled], [aria-hidden="true"]')) continue;
      const metin = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0); if (!metin || degrade(e)) continue;
      const s = getComputedStyle(e); const on = rgb(s.color); if (!on) continue;
      const z = zemin(e); const o = { r: on.r * on.a + z.r * (1 - on.a), g: on.g * on.a + z.g * (1 - on.a), b: on.b * on.a + z.b * (1 - on.a) };
      const [a1, a2] = [lum(o), lum(z)].sort((x, y) => y - x); const oran = (a1 + 0.05) / (a2 + 0.05);
      const px = parseFloat(s.fontSize); const buyuk = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
      if (oran < (buyuk ? 3 : 4.5)) sorun.push(`kontrast ${oran.toFixed(2)} ${e.tagName}.${e.className} "${e.textContent.trim().slice(0, 25)}"`);
    }
    for (const e of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
      if (!gorunur(e)) continue;
      const adi = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.getAttribute('title') || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e.closest('label');
      if (!adi) sorun.push(`etiketsiz ${e.tagName} ${e.getAttribute('type') ?? ''} ${e.id}`);
    }
    for (const e of document.querySelectorAll('button, [role=button], a[href]')) if (gorunur(e) && !(e.textContent.trim() || e.getAttribute('aria-label') || e.getAttribute('title') || e.querySelector('img[alt]:not([alt=""])'))) sorun.push(`adsız ${e.tagName}.${e.className}`);
    for (const e of document.querySelectorAll('img')) if (gorunur(e) && !e.hasAttribute('alt')) sorun.push(`alt yok ${e.getAttribute('src')}`);
    return sorun;
  });
  if (h.length) console.log('ERİŞİLEBİLİRLİK', ad, h.slice(0, 12).join(' | '));
  kontrol(`${ad} WCAG AA denetimi (kontrast, etiket, erişilebilir ad)`, h.length === 0);
};
try {
  // G-1 ve LGM personeli ilk adımları
  let p = await sayfa();
  // Giriş istemeyen belge doğrulama sayfası (YG-691)
  const dg = await sayfa();
  await dg.goto('http://127.0.0.1:5173/#dogrula=AAAA-AAAA');
  await dg.getByRole('heading', { name: 'Belge Doğrulama' }).waitFor();
  await dg.getByRole('button', { name: 'Doğrula' }).click();
  await dg.getByText('Bu kodla kayıtlı belge bulunamadı.').waitFor();
  kontrol('belge doğrulama sayfası girişsiz çalışır, yanlış kodu bildirir', true);
  await p.goto('http://127.0.0.1:5173/');
  kontrol('G-1 telefonda taşma yok', await tasmaYok(p));
  await erisilebilirlik(p, 'G-1');
  await p.getByRole('button', { name: 'Giriş' }).click();
  kontrol('boş alan uyarısı', await p.getByRole('alert').textContent() === 'Lütfen iki alanı da doldurunuz.');
  await p.getByLabel('E-posta veya Cep Telefonu', { exact: true }).fill(ep);
  await p.getByLabel('Parola', { exact: true }).fill('yanlis-parola-12345');
  await p.getByRole('button', { name: 'Giriş' }).click();
  await p.getByText('5 hatalı denemede').waitFor();
  kontrol('hatalı parola uyarısı', true);
  await p.getByRole('button', { name: 'EN', exact: true }).click();
  kontrol('İngilizce metin', await p.getByRole('button', { name: 'Sign In' }).isVisible());
  await p.getByRole('button', { name: 'TR', exact: true }).click();
  await p.getByRole('button', { name: 'Hesap Oluştur' }).click();
  kontrol('Hesap Oluştur beş seçenek', await p.locator('.secenek').count() === 5);
  await p.getByRole('button', { name: '← Geri' }).click();
  await p.getByLabel('Parola', { exact: true }).fill(parola);
  await p.getByRole('button', { name: 'Giriş' }).click();
  await p.locator('.kurulum code').waitFor();
  kontrol('LGM personelinde SMS düğmesi yok', !(await p.getByRole('button', { name: 'Kodu SMS ile Gönder' }).isVisible()));
  const gizli = await p.locator('.kurulum code').textContent();
  await p.locator('.kod input').first().focus();
  await p.keyboard.type(totp(gizli), { delay: 20 });
  await p.getByRole('button', { name: 'Doğrula' }).click();
  await p.getByRole('heading', { name: 'Aydınlatma' }).waitFor();
  kontrol('LGM personeline koşul adımı yok, aydınlatma açılır', true);
  await p.getByRole('button', { name: 'Tam Metni Oku' }).click();
  await p.locator('.tam-metin').waitFor();
  kontrol('tam metin aynı ekranda (KVKK-05)', (await p.locator('.tam-metin').textContent()).includes('Çalışan'));
  kontrol('kutu işaretlenmeden Bilgilendim kapalı', await p.getByRole('button', { name: 'Bilgilendim' }).isDisabled());
  await p.getByLabel('Aydınlatma Metnini okudum').check();
  await p.screenshot({ path: join(CIKTI, 'g2_aydinlatma_tel.png'), fullPage: true });
  await p.getByRole('button', { name: 'Bilgilendim' }).click();
  await p.getByRole('heading', { name: 'İsteğe Bağlı İzinler' }).waitFor();
  kontrol('özel gün kutuları boş gelir', await p.locator('.kutu input:checked').count() === 0);
  await p.getByRole('button', { name: 'Devam' }).click();
  await p.getByRole('heading', { name: 'Hesabınız Hazır' }).waitFor();
  await p.getByRole('button', { name: 'Ana Ekrana Geç' }).click();
  await p.getByRole('heading', { name: /Hoş Geldiniz/ }).waitFor();
  kontrol('adımlar bitince panel açılır', await p.getByText('Risk Uzmanı', { exact: true }).isVisible());
  kontrol('yetkisi olmayan menü gizli', !(await p.getByRole('button', { name: 'Rol Kataloğu' }).isVisible()));
  // Bugün: onay zinciri kartı (sentetik), iade gerekçesi, bildirim, olağanüstü bant
  const ad = `Tarayıcı Testi ${randomBytes(3).toString('hex')}`;
  const rid = async (a) => (await sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [a])).rows[0].kimlik;
  const hz = (await sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = 'sistem@deneme.yatonet.local'`)).rows[0].kimlik;
  await sup.query(`INSERT INTO is_karti (tur, kategori, baslik, ozet, hazirlayan_ref, zincir, son_zaman) VALUES ('Deneme','onay',$1,'Sentetik',$2,$3, now() + interval '30 hours')`, [ad, hz, [await rid('Risk Uzmanı'), await rid('CEO')]]);
  await sup.query(`INSERT INTO olaganustu_donem DEFAULT VALUES`);
  await sup.query(`INSERT INTO bildirim (kullanici_ref, baslik) SELECT kimlik, $1 FROM kullanici_hesabi WHERE e_posta = $2`, [ad, ep]);
  await p.reload();
  const kart = p.locator('.ozet', { hasText: ad }).filter({ has: p.getByRole('button', { name: 'Onaya Gönder' }) });
  await kart.waitFor();
  kontrol('Bugün telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'Bugün');
  kontrol('kart makamına düşer, Gönderilecek yazar', (await kart.textContent()).includes('Gönderilecek: CEO'));
  kontrol('süre sayacı saat olarak yazar', (await p.locator('.ozet', { hasText: ad }).first().textContent()).includes('Saat Kaldı'));
  kontrol('Olağanüstü Olay bandı görünür', await p.locator('.ood').isVisible());
  kontrol('telefonda menü altta', await p.evaluate(() => getComputedStyle(document.querySelector('.yan-menu')).position === 'fixed'));
  await p.waitForTimeout(200);
  kontrol('işlem düğmesinin altında ne olacağını anlatan satır (YG-1653)', await kart.getByRole('button', { name: 'Onaya Gönder' }).evaluate((b) => getComputedStyle(b, '::after').content.includes('onay zinciri')));
  await p.screenshot({ path: join(CIKTI, 'bugun_tel.png'), fullPage: true });
  await kart.getByRole('button', { name: 'Gerekçeyle İade Et' }).click();
  const iadeKart = p.locator('.ozet', { hasText: ad });
  kontrol('gerekçe yazılmadan iade kapalı', await iadeKart.getByRole('button', { name: 'Gerekçeyle İade Et' }).isDisabled());
  await iadeKart.getByRole('button', { name: 'Vazgeç' }).click();
  await kart.getByRole('button', { name: 'Onaya Gönder' }).click();
  await p.locator('.ozet', { hasText: ad }).first().waitFor({ state: 'detached' });
  kontrol('kararla kart listeden düşer', true);
  await sup.query(`UPDATE olaganustu_donem SET bitis = now() WHERE bitis IS NULL`);
  await sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE baslik = $1`, [ad]);
  await p.getByRole('button', { name: 'Bildirimler' }).click();
  await p.getByRole('heading', { name: 'Bildirimler' }).waitFor();
  await p.locator('.ozet', { hasText: ad }).first().waitFor();
  kontrol('bildirim listesi', true);
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.getByRole('button', { name: 'Bugün' }).click();
  await p.screenshot({ path: join(CIKTI, 'bugun_web.png') });
  // Vekâlet sayfası (Denetçinin bağlı personeli yok)
  await p.getByRole('button', { name: 'İdari Talebim' }).click(); // EKS-1: Vekâlet ve Toplantılar İdari Talebim altında
  await p.getByRole('button', { name: 'Vekâlet', exact: true }).click();
  await p.getByRole('heading', { name: 'Vekâlet' }).waitFor();
  await p.getByText('Vekil atayabileceğiniz bağlı personel bulunmamaktadır.').waitFor();
  kontrol('bağlı personeli olmayana vekâlet formu çıkmaz', true);
  // Olağanüstü toplantı planlama
  await p.getByRole('button', { name: 'İdari Talebim' }).click();
  await p.getByText('Diğer Sayfalarım', { exact: true }).click(); // EKS-10: Diğer Sayfalarım kapalı kutuda
  await p.getByRole('button', { name: 'Toplantılar', exact: true }).click();
  await p.getByRole('button', { name: 'Toplantı Planla' }).click();
  const tplKonu = `Deneme Toplantısı ${Date.now()}`;
  await p.getByLabel('Konu', { exact: true }).fill(tplKonu);
  await p.getByLabel('Tarih ve Saat', { exact: true }).fill(new Date(Date.now() + 864e5 * 2 + 3 * 36e5).toISOString().slice(0, 16));
  await p.locator('label.kutu input[type=checkbox]').first().check();
  await p.getByRole('button', { name: 'Davet Gönder' }).click();
  await p.getByRole('heading', { name: tplKonu }).waitFor();
  kontrol('olağanüstü toplantı planlanır, ayrıntısı açılır', true);
  await p.getByRole('button', { name: 'Toplantıyı İptal Et' }).click();
  await p.getByRole('button', { name: '← Toplantılar' }).click();
  // İhbar ve dosya açılışı (Adım 4)
  const ka = (await sup.query(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [ep])).rows[0].kimlik;
  await sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Dosya Sorumlusu' ON CONFLICT DO NOTHING`, [ka]);
  await p.reload();
  await p.getByRole('button', { name: 'Dosyalar' }).click();
  await p.getByRole('button', { name: 'Yeni İhbar' }).click();
  const yatAd = `Deneme Yat ${Date.now()}`;
  await p.getByLabel('Adı Soyadı', { exact: true }).first().fill('Deneme Kaptan');
  await p.getByLabel('İhbar Edenin Rolü', { exact: true }).selectOption('Yatın Kaptanı');
  await p.getByLabel('Telefon', { exact: true }).first().fill('+905550009999');
  await p.getByLabel('2. Yat Adı', { exact: true }).fill(yatAd);
  await p.getByLabel('3. Marka', { exact: true }).fill('3D Tender');
  await p.getByLabel('Model', { exact: true }).locator('option', { hasText: 'DREAM 7' }).waitFor({ state: 'attached' });
  await p.getByLabel('Model', { exact: true }).selectOption({ label: 'DREAM 7' });
  await p.getByText('Boy: 7.47 m (Katalogdan – Teyit Bekliyor)').waitFor();
  kontrol('marka yazılınca model listesi gelir, boy katalogdan dolar ve 4. soru atlanır', !(await p.getByLabel('4. Yaklaşık Boy (m)', { exact: true }).isVisible()));
  await p.getByLabel('Adres (Yatın Mevcut Konumu)', { exact: true }).fill('Marmaris');
  await p.getByLabel('Yatın Mevcut Durumu', { exact: true }).fill('Bağlı');
  await p.getByLabel('Olay Özeti', { exact: true }).fill('Pervane hasarı');
  await p.locator('.soru').filter({ hasText: 'Hasar ilerleyebilir' }).getByRole('button', { name: 'Evet' }).click();
  await p.locator('.oncelik', { hasText: 'Yüksek' }).waitFor();
  kontrol('öncelik sorusu önerilen önceliği hesaplar ve alt seçenek sunmaz', (await p.getByLabel('Öncelik', { exact: true }).locator('option').allTextContents()).join() === 'Kritik,Yüksek');
  kontrol('ihbar formu telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'ihbar formu');
  await p.screenshot({ path: join(CIKTI, 'ihbar_formu.png'), fullPage: true });
  await p.getByRole('button', { name: 'İhbarı Kaydet' }).click();
  await p.getByRole('heading', { name: new RegExp(`^LGM-\\d{4}-\\d{2}-\\d{4} · ${yatAd}`) }).waitFor();
  kontrol('ihbar LGM-YYYY-AA-NNNN numarası alır', true);
  await p.getByRole('button', { name: 'Mükerrer Değil' }).click();
  await p.getByText('Sonuç: Mükerrer değil').waitFor();
  await p.getByLabel('Doğrulamanın Dayanağı', { exact: true }).fill('Ruhsat');
  await p.getByRole('button', { name: 'Yetkiyi Doğrula' }).click();
  await p.getByRole('button', { name: 'Yetkiyi Doğrula' }).waitFor({ state: 'detached' });
  await p.getByLabel('Açılış Özeti', { exact: true }).fill('Tarayıcı testi');
  await p.getByRole('button', { name: 'Kararı Kaydet' }).click();
  await p.getByText('Dosya Sorumlusunu Ata · Operasyon Müdürü').waitFor();
  kontrol('açılış kararı dosyayı açar; yapılacaklarda sıradaki iş ve sorumlu görünür', true);
  kontrol('dosya ekranı telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'dosya ekranı');
  await p.screenshot({ path: join(CIKTI, 'dosya_ekrani.png'), fullPage: true });
  await p.getByRole('button', { name: '← Dosyalar' }).click();
  await p.getByLabel('Ara (İhbar No, Dosya No veya Yat Adı)').fill(yatAd); // liste 50 kayıtlık sayfalanır (YG-1367)
  await p.locator('tbody tr').filter({ hasText: yatAd }).first().waitFor();
  kontrol('dosya tüm dosyalar listesinde görünür', true);
  await p.getByLabel('Ara', { exact: true }).fill(yatAd);
  await p.getByLabel('Ara', { exact: true }).press('Enter');
  await p.getByRole('heading', { name: `Arama: ${yatAd}` }).waitFor();
  await p.locator('tbody tr').filter({ hasText: yatAd }).waitFor();
  kontrol('üst arama dosyayı yat adıyla bulur', true);
  await p.getByRole('button', { name: 'Nöbet ve Acil', exact: true }).click(); // EKS-1: Nöbet ve Acil tek sayfa
  await p.getByRole('button', { name: 'Acil Çağrı Aç' }).waitFor();
  await p.getByRole('button', { name: 'Acil Çağrı Aç' }).click();
  await p.getByRole('alert').first().waitFor();
  kontrol('acil çağrı eksik bilgiyle açılmaz, uyarı verir', await p.getByText('Arayan numara, yat, konum ve olay özeti zorunludur.').isVisible());
  await p.getByRole('button', { name: 'İdari Talebim' }).click();
  await p.getByRole('heading', { name: 'İdari Talebim' }).waitFor();
  kontrol('idari işlemler sayfası telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'idari işlemler sayfası');
  await sup.query(`DELETE FROM rol_atamasi WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Dosya Sorumlusu')`, [ka]);
  await p.reload();
  await p.getByRole('heading', { name: /Hoş Geldiniz/ }).waitFor();
  // İç mesaj ve duyuru sayfaları
  await p.getByRole('button', { name: /Mesajlar/ }).click();
  await p.getByRole('heading', { name: 'Mesajlar' }).waitFor();
  await p.getByLabel('Kime', { exact: true }).selectOption({ index: 1 });
  const msj = `Deneme iç mesajı ${Date.now()}`;
  await p.getByLabel('Mesaj', { exact: true }).fill(msj);
  await p.getByRole('button', { name: 'Gönder', exact: true }).click();
  await p.getByText(msj).waitFor();
  kontrol('iç mesaj gönderilir ve konuşmada görünür', true);
  await p.getByRole('button', { name: 'İdari Talebim' }).click();
  await p.getByRole('heading', { name: 'İdari Talebim' }).waitFor();
  await p.getByText('Diğer Sayfalarım', { exact: true }).click(); // EKS-10: kapalı kutu açılınca da Duyuru Yayımla görünmez
  kontrol('duyuru yayımlama yetkisi olmayan role Duyuru Yayımla gösterilmez (EKS-1)', !(await p.getByRole('button', { name: 'Duyuru Yayımla', exact: true }).isVisible()));
  // Erişim talebi formu
  await p.getByRole('button', { name: 'Erişim Talebi', exact: true }).first().click(); // EKS-10: talep seçimindeki ve Diğer Sayfalarım'daki düğme aynı sayfayı açar
  await p.getByRole('heading', { name: 'Erişim Talebi' }).waitFor();
  await p.getByLabel('Erişim Verilecek Kullanıcı', { exact: true }).locator('option', { hasText: 'Deneme CEO' }).waitFor({ state: 'attached' });
  kontrol('talep düğmesi eksik bilgide kapalı', await p.getByRole('button', { name: 'Talebi Gönder' }).isDisabled());
  kontrol('rol serbest metin değil, listeden seçilir', (await p.getByLabel('Talep Edilen Rol', { exact: true }).locator('option').count()) === 23); // R01: 22 iç rol ve Seçiniz
  await p.getByLabel('Erişim Verilecek Kullanıcı', { exact: true }).selectOption({ label: 'Deneme CEO' });
  await p.getByLabel('Talep Edilen Rol', { exact: true }).selectOption({ label: 'Bilgi İşlem Uzmanı' });
  await p.getByLabel('Görev ve İş Gerekçesi', { exact: true }).fill('Tarayıcı testi');
  await p.getByLabel('Kapsam', { exact: true }).fill('Sentetik');
  await p.getByLabel('Talep Edilen Süre Sonu', { exact: true }).fill('2030-01-15');
  await p.getByRole('button', { name: 'Talebi Gönder' }).click();
  await p.getByText('birim onayına gönderilmiştir').waitFor();
  await yokla('erişim talebi numara alır, listede görünür', async () => await p.locator('tbody tr').filter({ hasText: 'Birim Onayında' }).count() > 0);
  await p.screenshot({ path: join(CIKTI, 'erisim_web.png') });
  await sup.query(`UPDATE is_karti SET durum = 'Tamamlandı', kapanma_zamani = now() WHERE tur = 'Erişim Talebi' AND ozet LIKE '%Tarayıcı testi%'`);
  await sup.query(`UPDATE erisim_talebi SET talep_asamasi = 'Reddedildi' WHERE is_gerekcesi = 'Tarayıcı testi'`);
  await p.getByRole('button', { name: 'İşlem İzi' }).click();
  await p.locator('table').waitFor();
  kontrol('işlem izi tablosu', await p.locator('tbody tr').count() > 0);
  await p.reload();
  await p.getByRole('heading', { name: /Hoş Geldiniz/ }).waitFor();
  kontrol('yenilemede oturum sürer', true);
  await p.getByRole('button', { name: 'Çıkış' }).click();
  await p.getByLabel('Parola', { exact: true }).waitFor();
  kontrol('çıkış giriş ekranına döner', true);

  // Yat sahibi: SMS, koşullar, KVKK-01, rıza
  p = await sayfa();
  await p.goto('http://127.0.0.1:5173/');
  await p.getByLabel('E-posta veya Cep Telefonu', { exact: true }).fill(epYat);
  await p.getByLabel('Parola', { exact: true }).fill(parolaYat);
  await p.getByRole('button', { name: 'Giriş' }).click();
  await p.getByText('Kod telefonunuza gönderilmiştir.').waitFor();
  const kod = readFileSync('C:/YATONET360/.araclar/sms_kutusu.txt', 'utf8').trim().split('\n').at(-1).match(/kodunuz: (\d{6})/)[1];
  await p.locator('.kod input').first().focus();
  await p.keyboard.type(kod, { delay: 20 });
  await p.getByRole('button', { name: 'Doğrula' }).click();
  await p.getByRole('heading', { name: 'Kullanım Koşulları' }).waitFor();
  kontrol('kabul işaretlenmeden düğme kapalı', await p.getByRole('button', { name: 'Devam' }).isDisabled());
  await p.getByRole('button', { name: 'Tam Metni Oku' }).click();
  await p.getByLabel('Portal Kullanım Koşullarını okudum').check();
  await p.getByRole('button', { name: 'Devam' }).click();
  await p.getByRole('heading', { name: 'Aydınlatma' }).waitFor();
  await p.getByRole('button', { name: 'Tam Metni Oku' }).click();
  await p.getByLabel('Aydınlatma Metnini okudum').check();
  await p.getByRole('button', { name: 'Bilgilendim' }).click();
  await p.getByRole('heading', { name: 'İsteğe Bağlı İzinler' }).waitFor();
  kontrol('rıza kutuları boş gelir (YG-1207)', await p.locator('.kutu input:checked').count() === 0);
  kontrol('izin ekranı telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'izin ekranı');
  await p.screenshot({ path: join(CIKTI, 'g2_izinler_tel.png'), fullPage: true });
  await p.getByRole('button', { name: 'Şimdilik Geç' }).click();
  await p.getByRole('heading', { name: 'Hesabınız Hazır' }).waitFor();
  kontrol('rıza verilmeden devam edilir', (await sup.query(`SELECT count(*)::int n FROM acik_riza r JOIN kullanici_hesabi k ON k.kimlik = r.ilgili_kisi_ref WHERE k.e_posta = $1`, [epYat])).rows[0].n === 0);
  // Profil: izin ver ve geri al, dil
  await p.getByRole('button', { name: 'Ana Ekrana Geç' }).click();
  await p.getByRole('button', { name: 'Profil' }).click();
  await p.getByRole('heading', { name: 'İzinlerim' }).waitFor();
  const wa = p.getByLabel('WhatsApp', { exact: true });
  await wa.check();
  await p.getByText('İzin tercihiniz kaydedilmiştir.').waitFor();
  kontrol('profilden izin verilir', await wa.isChecked());
  await p.screenshot({ path: join(CIKTI, 'profil_tel.png'), fullPage: true });
  await wa.uncheck();
  await p.waitForTimeout(400);
  const rz = (await sup.query(`SELECT durum, geri_alma_kanali FROM acik_riza r JOIN kullanici_hesabi k ON k.kimlik = r.ilgili_kisi_ref WHERE k.e_posta = $1`, [epYat])).rows;
  kontrol('profilden tek adımda geri alınır, kayıt kalır', rz.length === 1 && rz[0].durum === 'Geri Alındı');
  kontrol('profil telefonda taşmaz', await tasmaYok(p));
  await erisilebilirlik(p, 'profil');

  // Parolamı unuttum (yeni bir davetli hesapla; deneme hesapları bozulmaz)
  const eP = `parola${randomBytes(4).toString('hex')}@deneme.yatonet.local`;
  const npxP = 'cmd.exe';
  const cP = execFileSync(npxP, ['/d', '/c', 'npx', 'tsx', 'araclar/davet.ts', 'Deneme Parola Kişisi', eP, 'Dosya Sorumlusu', 'LGM İç Rolü'], { cwd: 'C:/YATONET360/uygulamalar/api', encoding: 'utf8' });
  const dB = cP.trim().split('\n').at(-1).trim();
  let pp = await sayfa();
  await pp.goto(dB);
  await pp.getByRole('button', { name: 'Türkçe' }).click();
  await pp.getByLabel('Parola', { exact: true }).fill('Ilk parola uzun deneme 2026');
  await pp.getByLabel('Parolayı Tekrar Giriniz', { exact: true }).fill('Ilk parola uzun deneme 2026');
  await pp.getByRole('button', { name: 'Parolamı Belirle' }).click();
  await pp.locator('.kurulum code').waitFor();
  pp = await sayfa();
  await pp.goto('http://127.0.0.1:5173/');
  await pp.getByRole('button', { name: 'Parolamı Unuttum' }).click();
  await pp.getByLabel('E-posta veya Cep Telefonu', { exact: true }).fill(eP);
  await pp.getByRole('button', { name: 'Bağlantı Gönder' }).click();
  await pp.getByText('parola yenileme bağlantısı gönderilmiştir').waitFor();
  kontrol('Parolamı Unuttum genel yanıt verir', true);
  const satir = readFileSync('C:/YATONET360/.araclar/eposta_kutusu.txt', 'utf8').trim().split('\n').filter((l) => l.includes(eP) && l.includes('#parola=')).at(-1);
  const yb = satir.match(/(http\S+#parola=[\w-]+)/)[1];
  await pp.goto(yb);
  await pp.getByRole('heading', { name: 'Yeni Parola Belirleyiniz' }).waitFor();
  await pp.getByLabel('Parola', { exact: true }).fill('Yeni parola uzun deneme 2026');
  await pp.getByLabel('Parolayı Tekrar Giriniz', { exact: true }).fill('Yeni parola uzun deneme 2026');
  await pp.getByRole('button', { name: 'Parolamı Yenile' }).click();
  await pp.getByRole('heading', { name: 'Parolanız Yenilenmiştir' }).waitFor();
  kontrol('adres çubuğunda parola bağlantısı kalmaz', !pp.url().includes('parola='));
  await pp.getByRole('button', { name: 'Giriş Ekranına Dön' }).click();
  await pp.getByLabel('E-posta veya Cep Telefonu', { exact: true }).fill(eP);
  await pp.getByLabel('Parola', { exact: true }).fill('Yeni parola uzun deneme 2026');
  await pp.getByRole('button', { name: 'Giriş' }).click();
  await pp.getByText('Doğrulama Kodu', { exact: true }).waitFor();
  kontrol('yeni parolayla girişte kod yine istenir', true);

  // Davet bağlantısı (G-2)
  const e3 = `davet${randomBytes(4).toString('hex')}@deneme.yatonet.local`;
  const npx = process.platform === 'win32' ? 'cmd.exe' : 'npx';
  const cikti = execFileSync(npx, ['/d', '/c', 'npx', 'tsx', 'araclar/davet.ts', 'Deneme Sigorta Kullanıcısı', e3, 'Sigorta Şirketi Kullanıcısı', 'Sigorta Şirketi / Eksper'], { cwd: 'C:/YATONET360/uygulamalar/api', encoding: 'utf8' });
  const baglanti = cikti.trim().split('\n').at(-1).trim();
  p = await sayfa();
  await p.goto(baglanti);
  await p.getByRole('heading', { name: 'Hoş Geldiniz' }).waitFor();
  kontrol('davet karşılaması adı gösterir', await p.getByText('Deneme Sigorta Kullanıcısı').isVisible());
  await p.screenshot({ path: join(CIKTI, 'g2_hos_geldiniz_tel.png') });
  await p.getByRole('button', { name: 'English' }).click();
  await p.getByRole('heading', { name: 'Set Your Password' }).waitFor();
  const yeni = 'Mavi deniz uzun bir parola 2026';
  await p.getByLabel('Password', { exact: true }).fill(yeni);
  kontrol('parolalar eşleşmeden düğme kapalı', await p.getByRole('button', { name: 'Set My Password' }).isDisabled());
  await p.getByLabel('Enter Password Again', { exact: true }).fill(yeni);
  await p.getByRole('button', { name: 'Set My Password' }).click();
  await p.locator('.kurulum code').waitFor();
  kontrol('adres çubuğunda bağlantı kalmaz', !p.url().includes('davet='));
  kontrol('kurumsal kullanıcıya SMS seçeneği', await p.getByRole('button', { name: 'I Cannot Use an Authenticator App' }).isVisible());
  const g3 = await p.locator('.kurulum code').textContent();
  await p.locator('.kod input').first().focus();
  await p.keyboard.type(totp(g3), { delay: 20 });
  await p.getByRole('button', { name: 'Verify' }).click();
  await p.getByRole('heading', { name: 'Terms of Use' }).waitFor();
  kontrol('seçilen dil sonraki adımlarda sürer', true);
  await p.getByLabel('I have read and accept').check();
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('heading', { name: 'Privacy Notice' }).waitFor();
  await p.getByRole('button', { name: 'I Have Been Informed' }).click();
  await p.getByRole('heading', { name: 'Your Account Is Ready' }).waitFor();
  kontrol('kurumsal kullanıcıya rıza adımı yok', true);
  await p.getByRole('button', { name: 'Go to Home Screen' }).click();
  await p.getByRole('heading', { name: /Hoş Geldiniz/ }).waitFor();
  kontrol('davetli panele ulaşır', true);
  const iki = await sayfa(); await iki.goto(baglanti);
  await iki.getByRole('alert').waitFor();
  kontrol('kullanılmış davet çalışmaz', (await iki.getByRole('alert').textContent()).includes('geçersiz'));
  kontrol('sayfa hatası yok', hatalar.length === 0);
} catch (e) {
  sonuc.push('KALDI  beklenmeyen: ' + e.message.split('\n').slice(0, 8).join(' | '));
} finally {
  await tarayici.close();
  await sifirla(ep); await sifirla(epYat);
  await sup.end();
}
console.log(sonuc.join('\n'));
if (sonuc.some((s) => s.startsWith('KALDI'))) process.exit(1);
