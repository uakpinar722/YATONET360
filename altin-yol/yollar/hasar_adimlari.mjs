// Hasar dosyası adımları (Y1, Y2 ve Y4 ortak). Her adım yalnız ekran düğmeleriyle yürür; veri tabanı yalnız beklenen durumu doğrulamak için okunur.
// S (Y.S) yolun durumudur: talepNo, dosya, dosyaNo, kesifIE, kesifNo, onarimIE, onarimNo, teklif, hakedis, ticari …
import { Kaldi, bekle } from '../cerceve.mjs';
import { bosForm, ciftTikla, f5, geriTusu, isEmriGecisi, telefon } from '../davranis.mjs';
import { jpg, pdf } from '../dosyalar.mjs';
import * as ui from '../ui.mjs';

const bugunT = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
export const dosyaDurumu = (T, S) => T.q1(`SELECT statu, asama FROM dosya WHERE kimlik = $1`, [S.dosya]);
const ieDurum = async (T, id) => (await T.q1(`SELECT statu FROM is_emri WHERE kimlik = $1`, [id]))?.statu;

/** 1. Yat sahibi ihbarı: Ana Sayfa → Yeni Talep veya Hasar Bildir → form → Bildir ve Onayla. */
export async function ihbar(Y, T, { yat, kayitli, hasarNo, davranis = true }) {
  const p = await Y.gir('ys'); const S = Y.S;
  await ui.anaSayfa(p);
  await ui.tikla(p, 'Yeni Talep veya Hasar Bildir', { istekBekle: false });
  const gonder = p.getByRole('button', { name: 'Bildir ve Onayla', exact: true });
  if (davranis) { await bosForm(Y, gonder, 'Bildir ve Onayla (boş ihbar formu)'); await telefon(Y, 'ihbar formu'); }
  if (kayitli) { await ui.doldur(p, 'Yatımı Seç (İsteğe Bağlı)', yat); await bekle(800); if ((await ui.degerOku(p, 'Yatın Adı')) !== yat) Y.bulgu(`kayıtlı yat seçilince "Yatın Adı" ${yat} olmadı`); }
  else await ui.doldur(p, 'Yatın Adı', yat);
  // Tohumda yer (marina) ana verisi yok: Diğer (Listede Yok) seçilip yer adı elle yazılır.
  if (!(await ui.degerOku(p, 'Yatın Bulunduğu Yer'))) { await ui.listedenSec(p, 'Yatın Bulunduğu Yer', 'Göc', 'Diğer (Listede Yok)'); await ui.doldur(p, 'Yatın Bulunduğu Yer', 'Göcek Marina'); }
  await ui.doldur(p, 'Olay Özeti', `Altın yol ${Y.kod}: bağlama sırasında iskele tarafı borda iskeleye çarptı, jelkotta çatlak var.`);
  await p.locator('input[type=file]').first().setInputFiles([jpg('hasar')]);
  await ui.doldur(p, 'Sigorta Durumu', "Türkiye'de Sigortalı"); await bekle(400);
  if (!(await ui.degerOku(p, 'Sigorta Şirketi'))) await ui.doldur(p, 'Sigorta Şirketi', T.tohum.sigortaci);
  await ui.doldur(p, 'Hasar Dosya Numarası', hasarNo);
  await ui.doldur(p, 'Mülkiyet Türü', 'Malik'); await bekle(400);
  const yok = p.getByLabel('Yok', { exact: true }); if (await yok.count()) await yok.first().check();
  const sayac = async () => Number((await T.q1(`SELECT count(*) n FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE y.yat_adi = $1`, [yat])).n);
  // Program aynı yat için birkaç dakika içindeki ikinci bildirimi yeni kayıt açmadan karşılar ("yeni kayıt açılmadı"); o durumda ekrandaki talep numarası kullanılır.
  let fark = 1;
  if (davranis) fark = await ciftTikla(Y, gonder.first(), sayac, 'Bildir ve Onayla');
  else await ui.tikla(p, 'Bildir ve Onayla');
  await bekle(1000);
  const m = (await ui.govde(p)).match(/LGM-\d{4}-\d{2}-\d+/);
  const t = fark ? await T.q1(`SELECT t.kimlik, t.talep_no FROM talep t JOIN yat y ON y.kimlik = t.yat_ref WHERE y.yat_adi = $1 ORDER BY t.olusturma_zamani DESC LIMIT 1`, [yat])
    : m ? await T.q1(`SELECT kimlik, talep_no FROM talep WHERE talep_no = $1`, [m[0]]) : null;
  if (!t) throw new Kaldi('"Bildir ve Onayla" ihbarı kaydetmedi');
  S.talep = t.kimlik; S.talepNo = t.talep_no; S.yat = yat;
  if (!m) Y.bulgu('ihbardan sonra ekranda talep numarası görünmüyor', `"${t.talep_no}" numarası yazmalı`);
  const foto = await T.q1(`SELECT count(*)::int n FROM belge WHERE bag_kimligi = $1::text`, [S.talep]).catch(() => null);
  if (foto && foto.n > 1) Y.bulgu(`tek fotoğraf yüklendi, ihbara ${foto.n} fotoğraf bağlandı`, '1 fotoğraf');
}

/** 2. Operasyon Müdürü (GMY) Bugün → "Mükerrerlik ve Açılış Kontrolü" kartı → İhbara Git → Dosyayı Aç (ekip, yat değeri, keşif firması aynı formda). */
export async function acilis(Y, T, { kesifFirmasi = true, davranis = true } = {}) {
  const p = await Y.gir('gmy'); const S = Y.S;
  const kart = await ui.kartBul(p, [S.talepNo]);
  await ui.karttanGit(p, kart, 'İhbara Git');
  await ui.gorunmeli(p, 'Açılış Kararı');
  if (davranis) { await f5(Y, 'Açılış Kararı', 'F5 (ihbar sayfası)'); await geriTusu(Y, 'Geri tuşu (ihbar sayfası)'); await ui.gorunmeli(p, 'Açılış Kararı').catch(async () => { const k = await ui.kartBul(p, [S.talepNo]); await ui.karttanGit(p, k, 'İhbara Git'); }); }
  const ilk = p.getByRole('button', { name: 'İlk Yanıt Verildi', exact: true }); if (await ilk.count()) await ui.tikla(p, 'İlk Yanıt Verildi');
  // Olay tarihi ve yeri eksikse doldurulur (ihbar sayfasındaki eksik bilgi kutusu).
  await ui.doldur(p, 'Karar', 'Kabul');
  if (await p.getByText('Benzer Dosyalar', { exact: true }).count()) await ui.doldur(p, 'Mükerrerlik', 'Mükerrer Değil');
  await ui.doldur(p, 'Doğrulamanın Dayanağı', 'Ruhsattaki ad ile ihbar eden aynı; portal hesabından bildirildi');
  await ui.doldur(p, 'Müşteri Türü', 'Sigorta Şirketi'); await ui.doldur(p, 'Hizmet Türü', 'Hasar onarımı');
  await ui.doldur(p, 'Garanti Süresinde Ekipman Var mı?', 'Hayır');
  { const sg = await ui.alanBul(p, 'Sigorta Şirketi'); const v = await sg.inputValue(); if (!v) await ui.doldur(p, 'Sigorta Şirketi', 'Listede yok'); }
  if (await p.getByLabel('Sigorta Şirketinin Adı').count() && !(await ui.degerOku(p, 'Sigorta Şirketinin Adı'))) { Y.bulgu('"Sigorta Şirketinin Adı" ihbardan dolu gelmedi'); await ui.doldur(p, 'Sigorta Şirketinin Adı', T.tohum.sigortaci); }
  if (!(await ui.degerOku(p, 'Sigorta Hasar Dosya No'))) await ui.doldur(p, 'Sigorta Hasar Dosya No', `AY-H-${Y.kod}`);
  // Eksik yat bilgileri: marka (öneri listesinden), model, boy, gövde, tahrik, kaynak.
  if (await p.getByText('Eksik Yat Bilgileri').count()) {
    if (await p.getByRole('combobox', { name: /^Marka/ }).count()) {
      const mk = await ui.alanBul(p, 'Marka'); let sec = false;
      for (const [yaz, ad] of [['Azi', 'Azimut'], ['Numa', 'Numarine'], ['Fer', 'Ferretti']]) { await mk.click(); await mk.fill(''); await mk.pressSequentially(yaz, { delay: 40 }); await bekle(900); const o = p.getByRole('listbox', { name: 'Marka Önerileri' }).getByRole('option', { name: ad, exact: true }); if (await o.count()) { await o.first().click(); sec = true; break; } }
      if (!sec) throw new Kaldi('Marka önerilerinde Azimut/Numarine/Ferretti çıkmadı');
      const md = await ui.alanBul(p, 'Model'); const gercek = () => md.evaluate((e) => [...e.options].find((o) => o.value && !o.value.startsWith('__'))?.value ?? null);
      for (let i = 0; i < 30 && !(await gercek()); i++) await bekle(300);
      const v = await gercek(); if (!v) throw new Kaldi('seçilen marka için model listesi boş'); await md.selectOption(v);
    }
    // Model seçilince boy modelden dolu gelir; dolu alan değiştirilmez (boy değişince model seçimi kalkar).
    for (const [e, v] of [['Boy (m)', '14,5'], ['Gövde', 'Fiber'], ['Tahrik', 'İçten motorlu, şaftlı'], ['Boy ve Gövde Bilgisi Nereden Alındı?', 'Ruhsat']]) if (await p.getByLabel(new RegExp(`^${ui.kac(e)}`)).count() && !(await ui.degerOku(p, e))) await ui.doldur(p, e, v);
  }
  for (const [r, kisi] of [['Dosya Sorumlusu', 'Genel Müdür Yardımcısı'], ['Operasyon Müdürü', 'Genel Müdür Yardımcısı'], ['Teknik Müdür', 'Teknik ve Operasyon Direktörü']]) await ui.doldur(p, r, `Deneme ${kisi}`);
  await ui.doldur(p, 'Yat Değeri (EUR)', '450.000,00'); await ui.doldur(p, 'Dayanak', 'Benzer yat piyasa değeri');
  if (kesifFirmasi) await ui.doldur(p, 'Keşif Firması (İsteğe Bağlı)', T.tohum.firmaAdi);
  await ui.doldur(p, 'Açılış Özeti', `Altın yol ${Y.kod}: iskele borda çarpma hasarı; sigortalı onarım dosyası.`);
  await ui.tikla(p, 'Dosyayı Aç');
  const d = await ui.yokla(() => T.q1(`SELECT kimlik, dosya_no, statu, asama FROM dosya WHERE talep_ref = $1`, [S.talep]), 12);
  if (!d) throw new Kaldi('"Dosyayı Aç" sonrası dosya açılmadı');
  S.dosya = d.kimlik; S.dosyaNo = d.dosya_no;
  if (d.statu !== 'Aktif' || d.asama !== 'Keşif') Y.bulgu(`dosya ${d.statu} / ${d.asama}`, 'Aktif / Keşif');
  const kn = await ui.yokla(() => T.q1(`SELECT kimlik, is_emri_no, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya]), 8);
  if (kesifFirmasi) { if (!kn) throw new Kaldi('keşif iş emri kendiliğinden firmaya gitmedi'); S.kesifIE = kn.kimlik; S.kesifNo = kn.is_emri_no; if (kn.statu !== 'Kabul Bekliyor') Y.bulgu(`keşif iş emri ${kn.statu}`, 'Kabul Bekliyor'); }
  const ts = (await T.q1(`SELECT ticari_sorumlu_ref r FROM dosya WHERE kimlik = $1`, [S.dosya]))?.r;
  const kim = ts ? await T.q1(`SELECT split_part(e_posta, '@', 1) e FROM kullanici_hesabi WHERE kimlik = $1`, [ts]) : null;
  S.ticari = kim?.e === 'gmy' ? 'gmy' : kim?.e === 'hud' ? 'hud' : null;
  if (!S.ticari) Y.bulgu('Muhasebe ve Finans Uzmanı kendiliğinden atanmadı (GMY ya da HUD)');
  Y.acikDosyaNo = S.dosyaNo;
}

/** Onay kodu (doğrulayıcı uygulama): deneme ortamında ekrandaki "Deneme Kodunu Göster" kodu alana yazar. */
export async function onayKodu(Y, k) {
  const d = k.getByRole('button', { name: 'Deneme Kodunu Göster', exact: true });
  if (!(await ui.bekleVar(d, 4000))) throw new Kaldi('"Deneme Kodunu Göster" düğmesi yok (onay kodu alınamadı)');
  await d.first().click(); await bekle(1200);
  const a = await ui.alanBul(k, 'Onay Kodu'); if (!/^\d{6}$/.test(await a.inputValue())) throw new Kaldi('deneme kodu "Onay Kodu" alanına yazılmadı');
}
const yerelZaman = (ms) => { const d = new Date(ms); d.setMinutes(0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/** 3. Firma keşif iş emrini kabul eder: Ana Sayfa → Keşif İş Emri → Aç → Keşif Tarihi ve Saati → Onay Kodu → Kabul Ediyorum. */
export async function kesifKabul(Y, T, { davranis = false } = {}) {
  const p = await Y.gir('firma'); const S = Y.S;
  // İki iş emri arasında geçiş (U5-Y01 türü): tohumdaki öbür açık keşif iş emrinde yazılan değer bu iş emrine taşınmamalı.
  if (davranis && T.tohum.dosyalar.acik) await isEmriGecisi(Y, [T.tohum.dosyalar.acik.dosyaNo, 'Keşif'], [S.dosyaNo, 'Keşif']);
  await ui.firmaIsEmri(p, S.dosyaNo, 'Keşif');
  const kb = p.getByRole('button', { name: 'Kabul Ediyorum', exact: true });
  await bosForm(Y, kb, 'Kabul Ediyorum (keşif tarihi boş)');
  await ui.doldur(p, 'Keşif Tarihi ve Saati', yerelZaman(Date.now() + 86_400_000));
  await onayKodu(Y, p);
  await ui.tikla(p, 'Kabul Ediyorum');
  if (!(await ui.yokla(async () => (await ieDurum(T, S.kesifIE)) !== 'Kabul Bekliyor', 10))) throw new Kaldi(`keşif iş emri ${await ieDurum(T, S.kesifIE)} kaldı (kabul kaydedilmedi)`);
}

/** Kartela kalemleri (yürürlükteki sürümden, maliyeti 50–500 EUR, birimi ölçü listesinde): hedef firma toplamına göre miktar. */
export async function kartelaKalemleri(T, hedefToplam) {
  const l = await T.q(`SELECT k.kod, k.islem, k.maliyet_eur::float8 m FROM kartela_kalemi k WHERE k.surum = (SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1) AND k.maliyet_eur BETWEEN 50 AND 500 AND NOT k.izin_gerektirir AND k.birim IN (SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI') ORDER BY k.kod LIMIT 2`);
  if (l.length < 2) throw new Kaldi('tohum: kartelada uygun iki kalem yok (takım/veri)');
  return l.map((x) => ({ ...x, miktar: Math.max(1, Math.round(hedefToplam / 2 / x.m)) }));
}
const virgul = (n) => String(n).replace('.', ',');

/** 4. Firma Teknik Rapor ve Fiyat Teklifini gönderir: kalemler kartelada aranıp seçilir, miktar ve birim fiyat girilir. */
export async function kesifPaketi(Y, T, { hedefToplam = 2000, tur = 'Keşif' } = {}) {
  const p = await Y.gir('firma'); const S = Y.S;
  await ui.firmaIsEmri(p, S.dosyaNo, tur);
  await ui.bolum(p, 'Teknik Rapor ve Fiyat Teklifi');
  const gec = p.getByRole('button', { name: 'Fiyat Teklifine Geç', exact: true });
  if (await gec.count() && !(await gec.first().isDisabled())) Y.bulgu('boş Teknik Raporda "Fiyat Teklifine Geç" soluk değil', 'eksik bilgi varken düğme soluk olmalı');
  await ui.doldur(p, 'Tahmini Süre (İş Günü)', '5');
  await ui.doldur(p, 'Bulgular', 'İskele bordada 2 m jelkot çatlağı; alt katman sağlam.');
  await ui.doldur(p, 'Firma Değerlendirmesi', 'Onarım yerinde yapılabilir.');
  const rs = p.getByLabel('İşlemler İçin Resmî / Klas Onayı Gerekir mi?'); if (await rs.count()) await rs.first().selectOption('Hayır');
  const kalemler = await kartelaKalemleri(T, hedefToplam); S.kalemler = kalemler;
  for (const [n, x] of kalemler.entries()) {
    const ara = await ui.alanBul(p, 'Kartelada İşlem Ara'); await ara.click(); await ara.fill(x.islem.slice(0, 40)); await bekle(1200);
    const o = p.getByRole('listbox', { name: 'Kartelada İşlem Ara Önerileri' }).getByRole('option').filter({ hasText: x.islem.slice(0, 40) });
    if (!(await ui.bekleVar(o, 5000))) throw new Kaldi(`kartela aramasında "${x.islem.slice(0, 40)}" çıkmadı`);
    await o.first().click(); await bekle(500);
    await ui.doldur(p, `${n + 1}. Kalem Miktarı`, String(x.miktar));
  }
  await ui.tikla(p, 'Fiyat Teklifine Geç', { istekBekle: false });
  for (const [n, x] of kalemler.entries()) {
    if (!(await ui.degerOku(p, `Teklifin ${n + 1}. Kalem Miktarı`))) await ui.doldur(p, `Teklifin ${n + 1}. Kalem Miktarı`, String(x.miktar));
    await ui.doldur(p, `Teklifin ${n + 1}. Kalem Birim Fiyatı (EUR)`, virgul(x.m));
  }
  await ui.tikla(p, 'Teknik Rapor ve Fiyat Teklifini Gönder');
  const pk = await ui.yokla(() => T.q1(`SELECT p.kimlik, p.durum FROM kesif_paketi p JOIN is_emri e ON e.kimlik = p.is_emri_ref WHERE e.dosya_ref = $1 ORDER BY p.surum DESC LIMIT 1`, [S.dosya]), 12);
  if (!pk) throw new Kaldi('keşif paketi kaydedilmedi');
  S.paket = pk.kimlik;
  if (pk.durum !== 'Kontrolde') Y.bulgu(`paket ${pk.durum}`, 'Kontrolde');
}

export const teklifDurumu = (T, S) => T.q1(`SELECT statu, karar FROM fiyat_teklifi WHERE kimlik = $1`, [S.teklif]);

/** 5. Teknik Müdür (TOD) Bugün → "Keşif Paketi · LGM Kontrolü" kartı → Kontrole Git → Onayla. Eşik altında teklif kendiliğinden sigortaya gider. */
export async function paketOnay(Y, T, { davranis = true } = {}) {
  const p = await Y.gir('tod'); const S = Y.S;
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Keşif Paketi']);
  await ui.karttanGit(p, kart);
  Y.acikDosyaNo = S.dosyaNo;
  const b = await ui.bolum(p, 'Keşif Paketi');
  if (davranis) { await f5(Y, S.dosyaNo, 'F5 (dosya sayfası, keşif paketi)'); await telefon(Y, 'keşif paketi kontrolü'); }
  const b2 = await ui.bolum(p, 'Keşif Paketi').catch(() => b);
  await ui.tikla(b2, 'Onayla');
  const pk = await ui.yokla(async () => { const x = await T.q1(`SELECT durum, fiyat_teklifi_ref FROM kesif_paketi WHERE kimlik = $1`, [S.paket]); return x?.durum === 'Onaylandı' ? x : null; }, 12);
  if (!pk) throw new Kaldi('paket Onaylandı olmadı');
  S.teklif = pk.fiyat_teklifi_ref;
}

/** 6. Sigorta kullanıcısı Ana Sayfa → Teklifi İncele → Tümünü Seç → Seçilen Kalemleri Onayla. Onarım iş emri kendiliğinden firmaya gider. */
export async function sigortaOnay(Y, T) {
  const p = await Y.gir('sigorta'); const S = Y.S;
  await ui.anaSayfa(p);
  const satir = p.locator(':is(div, tr, li, section)').filter({ hasText: S.dosyaNo }).filter({ has: p.getByRole('button', { name: 'Teklifi İncele', exact: true }) }); // en içteki kapsayıcı (last)
  if (!(await ui.bekleVar(satir, 8000))) throw new Kaldi(`sigorta ana sayfasında ${S.dosyaNo} için "Teklifi İncele" yok`);
  await satir.last().getByRole('button', { name: 'Teklifi İncele', exact: true }).first().click();
  await p.waitForLoadState('networkidle').catch(() => {}); await bekle(1000);
  const onay = p.getByRole('button', { name: 'Seçilen Kalemleri Onayla', exact: true });
  await bosForm(Y, onay, 'Seçilen Kalemleri Onayla (kalem seçilmeden)');
  await ui.doldur(p, 'Tümünü Seç', true);
  await ui.tikla(p, 'Seçilen Kalemleri Onayla');
  if (!(await ui.yokla(async () => (await teklifDurumu(T, S))?.karar === 'Tam Onay', 12))) throw new Kaldi(`teklif kararı ${(await teklifDurumu(T, S))?.karar ?? 'yok'} (beklenen: Tam Onay)`);
  const on = await ui.yokla(() => T.q1(`SELECT kimlik, is_emri_no, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON' ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya]), 12);
  if (!on) throw new Kaldi('onarım iş emri oluşmadı');
  S.onarimIE = on.kimlik; S.onarimNo = on.is_emri_no;
}

/** 7. Firma onarım iş emrini kabul eder: "Tüm ön koşullar sağlandı" (ya da "Sağlanmayan var" + madde) → Onay Kodu → Kabul Ediyorum. */
export async function onarimKabul(Y, T, { saglanmayan = null } = {}) {
  const p = await Y.gir('firma'); const S = Y.S;
  await ui.firmaIsEmri(p, S.dosyaNo, 'Onarım');
  const kb = p.getByRole('button', { name: 'Kabul Ediyorum', exact: true });
  await bosForm(Y, kb, 'Kabul Ediyorum (ön koşul seçilmeden)');
  if (saglanmayan) { await ui.doldur(p, 'Sağlanmayan var', true); await bekle(400); await ui.doldur(p, saglanmayan, true); }
  else await ui.doldur(p, 'Tüm ön koşullar sağlandı', true);
  await onayKodu(Y, p);
  await ui.tikla(p, 'Kabul Ediyorum');
  const beklenen = saglanmayan ? 'Başlangıç Kontrolünde' : 'Aktif';
  if (!(await ui.yokla(async () => (await ieDurum(T, S.onarimIE)) === beklenen, 12))) throw new Kaldi(`onarım iş emri ${await ieDurum(T, S.onarimIE)} (beklenen: ${beklenen})`);
}

/** 8a. Firma ilerlemeyi girer (her kalem tam miktar, kanıt fotoğrafıyla) ve İş Tamamlandı der. */
export async function onarimIlerleme(Y, T) {
  const p = await Y.gir('firma'); const S = Y.S;
  await ui.firmaIsEmri(p, S.dosyaNo, 'Onarım');
  const kalemler = await T.q(`SELECT aciklama, miktar::float8 m FROM is_emri_kalemi WHERE is_emri_ref = $1 ORDER BY aciklama`, [S.onarimIE]);
  if (!kalemler.length) throw new Kaldi('onarım iş emrinde kalem yok');
  for (const k of kalemler) {
    const girilen = Number((await T.q1(`SELECT coalesce(sum(miktar), 0) n FROM is_emri_ilerleme WHERE is_emri_ref = $1 AND aciklama = $2`, [S.onarimIE, k.aciklama])).n);
    if (girilen >= k.m) continue; // yeniden çalıştırmada girilmiş kalem atlanır
    await ui.doldur(p, 'Kalem', k.aciklama);
    await ui.doldur(p, 'Miktar', virgul(k.m));
    await (await ui.alanBul(p, 'Kanıt Belgesi')).setInputFiles(jpg('ilerleme')); await bekle(1500);
    await ui.tikla(p, 'İlerleme Kaydet');
  }
  await ui.tikla(p, 'İş Tamamlandı', { istekBekle: false }); // sayfa içi teyit
  await ui.tikla(p, 'Evet, Bildir');
  if (!(await ui.yokla(async () => (await ieDurum(T, S.onarimIE)) === 'Tamamlandı', 10))) throw new Kaldi(`"İş Tamamlandı" sonrası iş emri ${await ieDurum(T, S.onarimIE)} (beklenen: Tamamlandı)`);
}

/** 8b. Firma nihai hakedişi gönderir (iş emri bedelinin kalanı, kanıt ilerlemedeki son belge). */
export async function hakedisGonder(Y, T) {
  const p = await Y.gir('firma'); const S = Y.S;
  await ui.firmaIsEmri(p, S.dosyaNo, 'Onarım');
  await ui.bolum(p, 'Hakediş');
  await ui.tikla(p, 'Nihai Hakedişi Gönder');
  const h = await ui.yokla(() => T.q1(`SELECT kimlik, statu FROM hakedis WHERE is_emri_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.onarimIE]), 10);
  if (!h) throw new Kaldi('hakediş kaydedilmedi');
  S.hakedis = h.kimlik;
}

/** 9. Dosya Sorumlusu (GMY) Bugün → "Hakediş Doğrulama" kartı → Doğrula. */
export async function hakedisDogrula(Y, T) {
  const p = await Y.gir('gmy'); const S = Y.S;
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Hakediş']);
  const d = kart.getByRole('button', { name: /^(Doğrula|Hakedişi Doğrula)$/ });
  if (await d.count()) await ui.tikla(kart, /^(Doğrula|Hakedişi Doğrula)$/);
  else { await ui.karttanGit(p, kart); Y.acikDosyaNo = S.dosyaNo; await ui.tikla(p, /^(Doğrula|Hakedişi Doğrula)$/); }
  if (!(await ui.yokla(async () => (await T.q1(`SELECT statu FROM hakedis WHERE kimlik = $1`, [S.hakedis]))?.statu === 'Doğrulandı', 10))) throw new Kaldi('hakediş Doğrulandı olmadı');
}

/** 10. Teknik Uzman (TOD) Bugün → "Teknik Kabul" kartı → Teknik Kabule Git → kanıt fotoğrafı, "Tüm maddeler Evet" → Teknik Kabul Ver. */
export async function teknikKabul(Y, T) {
  const p = await Y.gir('tod'); const S = Y.S;
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Teknik Kabul']);
  await ui.karttanGit(p, kart, 'Teknik Kabule Git'); Y.acikDosyaNo = S.dosyaNo;
  const b = await ui.bolum(p, 'Teknik Kabul');
  const kanit = await ui.alanBul(b, 'Kanıt Fotoğrafları');
  const tur = await kanit.evaluate((e) => `${e.tagName}:${e.type}`);
  if (/file/.test(tur)) { await kanit.setInputFiles(jpg('teknik_kabul_kanit')); await bekle(2500); }
  else if (/SELECT/.test(tur)) { const v = await kanit.evaluate((e) => [...e.options].filter((o) => o.value).map((o) => o.value)); if (!v.length) throw new Kaldi('Kanıt Fotoğrafları listesinde seçilecek fotoğraf yok'); await kanit.selectOption(v.slice(0, 1)); }
  else if (/checkbox/.test(tur)) await kanit.check();
  const hepsi = b.getByLabel(/^Tüm maddeler Evet/); if (await hepsi.count() && !(await hepsi.first().isChecked())) await hepsi.first().check();
  await ui.tikla(b, 'Teknik Kabul Ver');
  if (!(await ui.yokla(async () => (await ieDurum(T, S.onarimIE)) === 'Kapalı', 12))) throw new Kaldi(`teknik kabulden sonra onarım iş emri ${await ieDurum(T, S.onarimIE)} (beklenen: Kapalı)`);
  const d = await dosyaDurumu(T, S); if (d.asama !== 'Teslim') Y.bulgu(`teknik kabulden sonra dosya aşaması ${d.asama}`, 'Teslim');
}

/** Deneme ortamında e-posta kodu: aynı oturumla yeni sekmede Deneme Senaryoları → Giden İletiler listesinden okunur (en yeni ileti başta). */
async function gidenIletiler(Y, alici) {
  const y = await Y.ctx.newPage();
  try {
    await y.goto(Y.p.url(), { waitUntil: 'load' }); await y.waitForLoadState('networkidle').catch(() => {});
    await ui.menu(y, 'Deneme Senaryoları');
    const b = await ui.bolum(y, 'Giden İletiler').catch(() => y.locator('main'));
    const t = (await b.innerText()).toLocaleUpperCase('tr'); alici = alici.replace(/@.*/, '').toLocaleUpperCase('tr'); // ekranda alıcı e-postanın ilk bölümü büyük harfle
    // Alıcı ve ileti metni ayrı satırlarda olabilir: her alıcı geçişinden sonraki ilk 6 haneli kod alınır.
    const l = []; for (let i = t.indexOf(alici); i >= 0; i = t.indexOf(alici, i + 1)) { const m = t.slice(i, i + 600).match(/\b(\d{6})\b/); if (m) l.push(m[1]); }
    return l;
  } finally { await y.close().catch(() => {}); }
}
/** Yat sahibi portal onayı: Ana Sayfa → dosyanın "İncele ve Onayla" → form → Kodu E-postayla Gönder → kod → Onaylıyorum. */
export async function portalOnay(Y, T, { baslik, form }) {
  const p = await Y.gir('ys'); const S = Y.S;
  await ui.anaSayfa(p);
  const satir = p.locator(':is(div, tr, li, section)').filter({ hasText: S.dosyaNo }).filter({ hasText: baslik }).filter({ has: p.getByRole('button', { name: 'İncele ve Onayla', exact: true }) });
  if (!(await ui.bekleVar(satir, 8000))) throw new Kaldi(`yat sahibinin ana sayfasında ${S.dosyaNo} · ${baslik} için "İncele ve Onayla" yok`);
  await satir.last().getByRole('button', { name: 'İncele ve Onayla', exact: true }).first().click();
  await p.waitForLoadState('networkidle').catch(() => {}); await bekle(1200);
  await ui.gorunmeli(p, baslik);
  // Şüphe 2 (K47): deneme yat sahibinin cep telefonu kayıtlı değil (tohum); "SMS Kodu Gönder" görünmemeli, e-posta seçeneği ve kısa not görünmeli.
  if (await p.getByRole('button', { name: 'SMS Kodu Gönder', exact: true }).count()) Y.bulgu('Şüphe 2: telefonu kayıtlı olmayan yat sahibinin onay ekranında "SMS Kodu Gönder" görünüyor', 'yalnız e-posta seçeneği ve kısa nazik not');
  else if (!(await p.getByText('Kayıtlı bir telefon numaranız bulunmadığından', { exact: false }).count())) Y.bulgu('Şüphe 2: telefonu kayıtlı olmayan yat sahibinin onay ekranında kodun e-postayla geleceğini söyleyen not yok', 'kısa nazik not');
  const onay = p.getByRole('button', { name: 'Onaylıyorum', exact: true });
  await bosForm(Y, onay, 'Onaylıyorum (kod ve onay kutusu boş)');
  await form(p);
  const once = new Set(await gidenIletiler(Y, 'yatsahibi@'));
  await ui.tikla(p, 'Kodu E-postayla Gönder');
  let kod = null;
  for (let i = 0; i < 6 && !kod; i++) { await bekle(1500); kod = (await gidenIletiler(Y, 'yatsahibi@')).find((x) => !once.has(x)) ?? null; }
  if (!kod) throw new Kaldi('e-posta kodu Deneme Senaryoları → Giden İletiler listesinde görünmedi');
  await ui.doldur(p, 'Doğrulama Kodu', kod);
  await ui.tikla(p, 'Onaylıyorum');
}

/** 11. Yat sahibi teslim tutanağını onaylar (Teslim Kararı: Kabul). */
export async function teslimOnayi(Y, T) {
  const S = Y.S;
  await portalOnay(Y, T, { baslik: 'Teslim Tutanağı', form: async (p) => {
    await ui.doldur(p, 'Teslim Kararı', 'Kabul');
    for (const c of await p.locator('main input[type=checkbox]').all()) if (!(await c.isChecked())) await c.check();
  } });
  if (!(await ui.yokla(async () => (await T.q1(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya]))?.durum === 'Teslim Edildi', 12))) throw new Kaldi('teslim kaydı Teslim Edildi olmadı');
  if (!(await ui.yokla(async () => (await dosyaDurumu(T, S)).statu === 'Teknik Kapalı', 20))) Y.bulgu(`teslimden sonra dosya ${(await dosyaDurumu(T, S)).statu}`, 'kendiliğinden Teknik Kapalı');
}

/** Şüphe 1 (K47): teslimi tamamlanmış (Teknik Kapalı) dosyanın Ödeme ve Fatura bölümünde "Teslimi Başlat" ve teslim alanları görünmemeli. */
export async function teslimiBaslatYok(Y, b, dosyaNo) {
  if (await b.getByRole('button', { name: 'Teslimi Başlat', exact: true }).count()) Y.bulgu(`Şüphe 1: teslimi tamamlanmış ${dosyaNo} dosyasının Ödeme ve Fatura bölümünde "Teslimi Başlat" görünüyor`, 'teslim tamamlanınca düğme ve teslim alanları görünmemeli');
}

const tutarYaz = (n) => Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12. Muhasebe ve Finans Uzmanı Bugün → "Fatura ve Tahsilat" kartı → Faturaya Git → fatura no, tarih, PDF, gelen tahsilat → Fatura ve Tahsilatı Kaydet. */
export async function faturaTahsilat(Y, T) {
  const S = Y.S; const p = await Y.gir(S.ticari);
  const pf = await ui.yokla(() => T.q1(`SELECT kimlik, toplam_eur - tahsil_edilen_eur kalan FROM musteri_faturasi WHERE dosya_ref = $1 AND durum = 'Muhasebeye İletildi' ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya]), 20);
  if (!pf) throw new Kaldi('proforma kendiliğinden muhasebeciye gitmedi (Muhasebeye İletildi kaydı yok)');
  S.proforma = pf.kimlik;
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Fatura']);
  await ui.karttanGit(p, kart, 'Faturaya Git'); Y.acikDosyaNo = S.dosyaNo;
  const b = await ui.bolum(p, 'Ödeme ve Fatura');
  await teslimiBaslatYok(Y, b, S.dosyaNo); // Şüphe 1 (K47): teslimi tamamlanmış dosyada düğme görünmemeli
  const kaydet = b.getByRole('button', { name: 'Fatura ve Tahsilatı Kaydet', exact: true });
  await bosForm(Y, kaydet, 'Fatura ve Tahsilatı Kaydet (boş)');
  await ui.doldur(b, 'Fatura No (Muhasebeden)', `GIB${Date.now()}`.slice(0, 16));
  await ui.doldur(b, 'Fatura Tarihi', bugunT());
  await (await ui.alanBul(b, 'Fatura PDF')).setInputFiles(pdf('fatura')); await bekle(2000);
  await ui.doldur(b, 'Gelen Tahsilat (EUR)', tutarYaz(pf.kalan));
  await ui.doldur(b, 'Tahsilat Tarihi (Valör)', bugunT());
  await ui.tikla(b, 'Fatura ve Tahsilatı Kaydet');
  if (!(await ui.yokla(async () => (await T.q1(`SELECT durum FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma]))?.durum === 'Tahsil Edildi', 12))) throw new Kaldi(`fatura ${(await T.q1(`SELECT durum FROM musteri_faturasi WHERE kimlik = $1`, [S.proforma]))?.durum} (beklenen: Tahsil Edildi)`);
}

/** 13. Firma faturasını girer: Ana Sayfa → Sıradaki İşiniz → İş Emrini Aç → Fatura Bilgisi · Hakediş → Fatura No, PDF → Faturayı Gönder. Ödeme talimatı kendiliğinden hazırlanır. */
export async function firmaFaturasi(Y, T) {
  const p = await Y.gir('firma'); const S = Y.S;
  await ui.firmaIsEmri(p, S.dosyaNo, 'Onarım');
  const b = await ui.bolum(p, 'Fatura Bilgisi');
  const gonder = b.getByRole('button', { name: 'Faturayı Gönder', exact: true });
  await bosForm(Y, gonder, 'Faturayı Gönder (boş)');
  await ui.doldur(b, 'Fatura No', `FRM${Date.now()}`.slice(0, 16));
  if (!(await ui.degerOku(b, 'Fatura Tarihi'))) await ui.doldur(b, 'Fatura Tarihi', bugunT());
  await (await ui.alanBul(b, 'Fatura PDF')).setInputFiles(pdf('firma_faturasi')); await bekle(2000);
  await ui.tikla(b, 'Faturayı Gönder');
  const t = await ui.yokla(() => T.q1(`SELECT kimlik, durum, tutar_eur::float8 tutar FROM odeme_talimati WHERE hakedis_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [S.hakedis]), 12);
  if (!t) throw new Kaldi('firma faturasından sonra ödeme talimatı kendiliğinden hazırlanmadı');
  S.talimat = t.kimlik; S.talimatDurum = t.durum;
}

/** Muhasebe ve Finans → Çözüm Ortağı Ödemeleri bölümünde talimat kartı (Bugün kartı varsa oradan gidilir). */
async function odemeKarti(Y, p, S) {
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Ödeme'], { deneme: 2 }).catch(() => null);
  if (kart) await ui.karttanGit(p, kart); else await ui.menu(p, 'Muhasebe ve Finans');
  let b = await ui.bolum(p, 'Çözüm Ortağı Ödemeleri').catch(() => null);
  if (!b) { await ui.menu(p, 'Muhasebe ve Finans'); const sek = p.getByRole('tab', { name: /Ödeme/ }).or(p.getByRole('button', { name: /^Ödeme Hazırlığı/ })); if (await sek.count()) { await sek.first().click(); await bekle(800); } b = await ui.bolum(p, 'Çözüm Ortağı Ödemeleri'); }
  const ara = b.getByLabel('Dosya No, Hakediş No veya Firma ile Ara'); if (await ara.count()) { await ara.fill(S.dosyaNo); await bekle(600); }
  const k = b.locator('.odm-kart').filter({ hasText: S.dosyaNo.slice(0, 16) });
  if (!(await ui.bekleVar(k, 6000))) throw new Kaldi(`Çözüm Ortağı Ödemeleri'nde ${S.dosyaNo} talimat kartı yok`);
  return k.first();
}
/** 14. Talimatı hazırlamayan Muhasebe ve Finans Uzmanı: (deneme) Ödeme Tarihini Bugüne Al → Banka İşlem Referansı → Ödendi Olarak Kaydet. Dosya kendiliğinden Kapalı. */
export async function odendi(Y, T) {
  const S = Y.S;
  const hazirlayan = (await T.q1(`SELECT split_part(h.e_posta, '@', 1) e FROM odeme_talimati t JOIN kullanici_hesabi h ON h.kimlik = t.hazirlayan_ref WHERE t.kimlik = $1`, [S.talimat]))?.e;
  const odeyen = hazirlayan === 'gmy' ? 'hud' : 'gmy';
  const p = await Y.gir(odeyen);
  let k = await odemeKarti(Y, p, S);
  const al = k.getByRole('button', { name: 'Deneme: Ödeme Tarihini Bugüne Al', exact: true });
  if (await al.count()) { await ui.tikla(k, 'Deneme: Ödeme Tarihini Bugüne Al'); k = await odemeKarti(Y, p, S); }
  const kaydet = k.getByRole('button', { name: 'Ödendi Olarak Kaydet', exact: true });
  if (!(await kaydet.count())) throw new Kaldi('talimat kartında "Ödendi Olarak Kaydet" yok');
  if (!(await kaydet.first().isDisabled())) Y.bulgu('banka referansı boşken "Ödendi Olarak Kaydet" soluk değil');
  await ui.doldur(k, 'Banka İşlem Referansı', `BNK-AY-${Date.now() % 100000}`);
  await ui.tikla(k, 'Ödendi Olarak Kaydet');
  if (!(await ui.yokla(async () => (await dosyaDurumu(T, S)).statu === 'Kapalı', 20))) throw new Kaldi(`ödendi kaydından sonra dosya ${(await dosyaDurumu(T, S)).statu} (beklenen: kendiliğinden Kapalı)`);
}

/**
 * Onay zinciri (ör. parasal onay, ödeme talimatı): sıradaki makam veri tabanından okunur (yalnız kimin gireceğini bulmak için), o kişi ekrandan girer,
 * Bugün'deki kartta Onaya Gönder ya da Onayla der. Geçilen makamların rol adları döner.
 */
const MAKAM = { 'Ticari İşler Direktörü': 'tid', 'Genel Müdür Yardımcısı': 'gmy', CEO: 'ceo', 'Teknik ve Operasyon Direktörü': 'tod', 'Hukuk, Risk ve Uyum Direktörü': 'hud', 'Strateji ve Paydaş İlişkileri Direktörü': 'spd' };
export async function zincirOnay(Y, T, { tur, nesne, parca }) {
  const S = Y.S; const gecilen = [];
  for (let i = 0; i < 5; i++) {
    const k = await T.q1(`SELECT k.kimlik, k.kademe, r.rol_adi, split_part(h.e_posta, '@', 1) sahip FROM is_karti k LEFT JOIN rol r ON r.kimlik = k.zincir[k.kademe + 1] LEFT JOIN kullanici_hesabi h ON h.kimlik = k.sahip_kullanici_ref
      WHERE k.tur = $1 AND k.nesne_kimligi = $2 AND k.durum = 'Bekliyor' ORDER BY k.olusturma_zamani DESC LIMIT 1`, [tur, nesne]);
    if (!k) break;
    const kisi = MAKAM[k.rol_adi] ?? (Object.values(MAKAM).includes(k.sahip) ? k.sahip : null);
    if (!kisi) throw new Kaldi(`"${tur}" kartında beklenmeyen makam: ${k.rol_adi ?? k.sahip ?? 'yok'}`);
    const p = await Y.gir(kisi);
    const kart = await ui.kartBul(p, [S.dosyaNo, parca]);
    const d = kart.getByRole('button', { name: /^(Onaya Gönder|Onayla)$/ });
    if (!(await d.count())) throw new Kaldi(`${k.rol_adi ?? kisi} kartında Onayla / Onaya Gönder yok (kartta: ${(await kart.getByRole('button').allInnerTexts()).join(', ')})`);
    const ad = (await d.first().innerText()).trim();
    await ui.tikla(kart, ad);
    gecilen.push(k.rol_adi ?? kisi);
    if (!(await ui.yokla(async () => { const x = await T.q1(`SELECT durum, kademe FROM is_karti WHERE kimlik = $1`, [k.kimlik]); return x.durum !== 'Bekliyor' || x.kademe !== k.kademe; }, 10))) throw new Kaldi(`${k.rol_adi} kararından sonra kart ilerlemedi`);
  }
  return gecilen;
}

/** Y2: Teknik Müdür (TOD) "Sağlanmayan var" ile gelen onarımda işe başlama kontrolü: sağlanan madde işaretlenir → Başlanabilir. */
export async function iseBaslamaKontrolu(Y, T, { madde }) {
  const p = await Y.gir('tod'); const S = Y.S;
  const kart = await ui.kartBul(p, [S.dosyaNo, 'Başla']);
  await ui.karttanGit(p, kart); Y.acikDosyaNo = S.dosyaNo;
  const b = await ui.bolum(p, 'Onarım Alanı Teslimi ve İşe Başlama');
  if (!(await b.getByText(madde).count())) Y.bulgu(`işe başlama kontrolünde firmanın sağlanmadı dediği "${madde}" yazmıyor`);
  const c = b.getByLabel(madde, { exact: true }); if (await c.count() && !(await c.first().isChecked())) await c.first().check();
  await ui.tikla(b, 'Başlanabilir');
  if (!(await ui.yokla(async () => (await ieDurum(T, S.onarimIE)) === 'Aktif', 12))) throw new Kaldi(`işe başlama kontrolünden sonra onarım iş emri ${await ieDurum(T, S.onarimIE)} (beklenen: Aktif)`);
}

export { bugunT, ieDurum, pdf };
