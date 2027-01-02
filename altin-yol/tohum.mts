// ALTIN YOL tohum verisi (TEK DOSYA): takımın kendi veri tabanını (ortam.mjs VT) kurar ve yolların başlangıç verisini ekler.
// Çalıştırma: calistir.mjs çağırır (tsx). Tek başına: node_modules/.bin/tsx altin-yol/tohum.mts
// Kurallar: yalnız VT adlı veri tabanı kurulur; daha önce kalmışsa YALNIZ O kaldırılıp yeniden kurulur. Şablon veri tabanları yalnız kopya kaynağı olarak okunur.
// Tohum, ekran yolu değildir: burada API ve veri tabanı serbesttir (yolların kendisi yalnız ekran düğmeleriyle yürür). Gizli değer ekrana ve dosyaya yazılmaz.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ANAHTAR, CALISMA, DENEME_KODU, VT, VT_DESENI } from './ortam.mjs';

// ------------------------------------------------------------------ TOHUM TANIMI (yeni veri buraya eklenir)
const D = '@deneme.yatonet.local';
export const TOHUM = {
  sigortaci: 'AY Sigorta 7731', firma: 'AY Firma 7731', tedarikci: 'AY Tedarikçi 7731', tesis: 'AY Marina 7731',
  /** R01 deneme dağılımı: CEO, TİD (bimuduru), SPD (strateji) kurulumun deneme hesaplarıdır; GMY, TOD, HUD burada açılır. */
  kadro: [['gmy', 'Genel Müdür Yardımcısı'], ['tod', 'Teknik ve Operasyon Direktörü'], ['hud', 'Hukuk, Risk ve Uyum Direktörü']] as [string, string][],
  /** Dış kullanıcılar (Y5): [e-posta öneki, kullanıcı grubu, rol, ad]. yatsahibi ve firma kurulumun deneme hesaplarıdır. */
  dis: [
    ['sigorta', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı', 'Deneme Sigorta Kullanıcısı'],
    ['eksper', 'Sigorta Şirketi / Eksper', 'Sigorta Şirketi Kullanıcısı', 'Deneme Eksper'],
    ['tedarikci', 'Tedarikçi', 'Tedarikçi Kullanıcısı', 'Deneme Tedarikçi Kullanıcısı'],
    ['acente', 'Broker, Acente, Yat Brokeri, Kaptan', 'Broker, Acente, Yat Brokeri, Kaptan', 'Deneme Acente'],
    ['kurumsal', 'Kurumsal Müşteri', 'Kurumsal Müşteri Kullanıcısı', 'Deneme Kurumsal Müşteri'],
    ['tesis', 'Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)', 'Tesis Yetkilisi', 'Deneme Tesis Yetkilisi'],
    ['muhasebe', 'Muhasebe Hizmeti', 'Muhasebe Hizmeti', 'Deneme Muhasebe Hizmeti'],
  ] as [string, string, string, string][],
  /** Yat sahibinin kayıtlı yatı (Y1: "Yatımı Seç"). İhbarı açılışta reddedilir; yat kayıtlı kalır, açık dosya olmaz. */
  kayitliYat: 'Kuzey Yıldızı',
  /** API ile teslim aşamasına getirilen dosyalar (Y4) ve keşif firması seçilmeden açılan dosya (Y3). */
  dosyalar: [
    { ad: 'y4a', yat: 'Poyraz 7731', kadar: 'teslim' },
    { ad: 'y4b', yat: 'Lodos 7731', kadar: 'teslim' },
    { ad: 'y3', yat: 'Imbat 7731', kadar: 'kesifsiz' },
    { ad: 'acik', yat: 'Karayel 7731', kadar: 'kesif' }, // firmada ikinci açık iş emri (iş emri geçişi denetimi)
  ] as { ad: string; yat: string; kadar: 'teslim' | 'kesifsiz' | 'kesif' }[],
};

// ------------------------------------------------------------------ ortam (içe aktarmalardan önce)
if (!VT_DESENI.test(VT)) throw new Error('tohum yalnız takımın kendi veri tabanında çalışır');
mkdirSync(join(CALISMA, 'belgeler'), { recursive: true });
process.env.YATONET_DEPO = join(CALISMA, 'belgeler');
process.env.YATONET_ORTAM = 'gelistirme';
process.env.DENEME_GIRIS_KODU = DENEME_KODU;
process.env.YATONET_TEST_SABLON = '0';
for (const k of ['NETGSM_API_ANAHTARI', 'NETGSM_KULLANICI', 'NETGSM_SIFRE', 'EPOSTA_SMTP_SUNUCU', 'ANTHROPIC_API_KEY', 'WHATSAPP_ERISIM_JETONU']) delete process.env[k];

const pg = (await import('pg')).default;
const { denemeHesaplari, kurVeritabani, sablonGecerliOnek } = await import('../uygulamalar/api/araclar/kurulum.ts');
const { onizlemeHesaplari } = await import('../uygulamalar/api/araclar/deneme_rol_hesaplari.ts');
const { COOKIE_ADI, ortamOku } = await import('../uygulamalar/api/src/ayarlar.ts');
const { aydinlatmaKodu } = await import('../uygulamalar/api/src/adimlar.ts');
const { ikizPlaniUygula } = await import('../uygulamalar/api/src/ikiz_gorev.ts');
const { sifrele, suankiAdim, totpGizliUret, totpKodu } = await import('../uygulamalar/api/src/kripto.ts');
const { parolaOzetle } = await import('../uygulamalar/api/src/parola.ts');
const { DenemeKutusu } = await import('../uygulamalar/api/src/sms.ts');
const { sunucuKur } = await import('../uygulamalar/api/src/sunucu.ts');
const { statuKarariUygula } = await import('../uygulamalar/api/src/firma.ts');

const e = ortamOku();
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[tohum ${Math.round((Date.now() - t0) / 1000)} sn]`, ...a);

// ------------------------------------------------------------------ 1. veri tabanı
{
  const a = new pg.Client({ host: 'localhost', user: 'postgres', password: e.POSTGRES_SUPER_PAROLA, database: 'postgres' });
  await a.connect();
  try {
    if ((await a.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [VT])).rowCount) {
      if (!VT_DESENI.test(VT)) throw new Error('ad denetimi');
      await a.query(`DROP DATABASE ${VT} WITH (FORCE)`); log('önceki çalıştırmanın veri tabanı yeniden kuruluyor:', VT);
    }
    // Geçerli test şablonu (göçler ve başlangıç verisi kurulu) varsa yalnız kopya kaynağı olarak kullanılır; yoksa tam kurulum.
    const sablon = (await sablonGecerliOnek(a)) + 'y';
    if ((await a.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [sablon])).rowCount) {
      for (let i = 0; ; i++) { try { await a.query(`CREATE DATABASE ${VT} TEMPLATE "${sablon}"`); break; } catch (h) { if ((h as { code?: string }).code !== '55006' || i > 10) throw h; await new Promise((r) => setTimeout(r, 1000)); } }
      log('şablondan kopyalandı');
    } else log('geçerli şablon yok; tam kurulum yapılacak');
  } finally { await a.end(); }
}
const sup = await kurVeritabani(VT, { superParola: e.POSTGRES_SUPER_PAROLA!, uygulamaParola: e.YATONET_DB_PAROLA!, denemeHesap: true });
await denemeHesaplari(sup, null); // parolalar yazılmaz; giriş ekrandaki Deneme Girişi ile
log('göçler ve deneme hesapları hazır');
const q = (s: string, p: unknown[] = []) => sup.query(s, p);
const kimlik = async (k: string) => (await q(`SELECT kimlik FROM kullanici_hesabi WHERE e_posta = $1`, [k + D])).rows[0]?.kimlik as string | undefined;
const rastgeleOzet = async () => parolaOzetle('AltinYol-' + Math.random().toString(36).slice(2) + '-Aa1!');

// ------------------------------------------------------------------ 2. kadro ve dış hesaplar
for (const [k, rol] of TOHUM.kadro) {
  if (await kimlik(k)) continue;
  const id = (await q(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('İç Kullanıcı','LGM İç Rolü',$1,$2,$2,$3,'Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`, [`Deneme ${rol}`, k + D, await rastgeleOzet()])).rows[0].kimlik;
  await q(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu) SELECT $1, kimlik, 'Asıl' FROM rol WHERE rol_adi = $2`, [id, rol]);
}
// Denemede altı LGM kişisi (hasar_kilavuzu_e2e.test.ts ile aynı): diğer iç deneme hesapları kapalı, rolleri ikiz görev planıyla Direktörlere geçer.
const KAPALI = ['sistem', 'denetci', 'destek', 'sicil'].map((x) => x + D);
await q(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = current_date WHERE kullanici_ref IN (SELECT kimlik FROM kullanici_hesabi WHERE e_posta = ANY($1))`, [KAPALI]);
await q(`UPDATE kullanici_hesabi SET hesap_durumu = 'Kapalı' WHERE e_posta = ANY($1)`, [KAPALI]);
const plan = await ikizPlaniUygula(sup as never, null);
if (plan.eksikKisi.length) throw new Error(`ikiz görev planında sahibi olmayan rol: ${plan.eksikKisi.join(', ')}`);
await q(`INSERT INTO sema_gocu (dosya) VALUES ('ikz2_r01_uyumu') ON CONFLICT DO NOTHING`);
// RL-1: her etkin iç rol için tek rollü önizleme hesabı (Y6).
const oz = await onizlemeHesaplari(sup); log(`önizleme hesapları: ${oz?.rol ?? 0} rol`);

const disHesap = async (k: string, grup: string, rol: string, ad: string) => {
  const v = await kimlik(k); if (v) return v;
  const id = (await q(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi, izin_adimi_zamani) VALUES ('Müşteri/Kurum',$1,$2,$3,$3,$4,'Doğrulama uygulaması (6 haneli kod)',now()) RETURNING kimlik`, [grup, ad, k + D, await rastgeleOzet()])).rows[0].kimlik as string;
  await q(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = $2`, [id, rol]);
  await q(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) VALUES ($1,'Müşteri',$2,(SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = ($2)::text AND hm.durum = 'Yürürlükte'),'Türkçe','Web')`, [id, aydinlatmaKodu(grup)]);
  return id;
};
for (const [k, grup, rol, ad] of TOHUM.dis) await disHesap(k, grup, rol, ad);
await q(`INSERT INTO sigorta_kullanici (kullanici_ref, sigortaci_adi) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [await kimlik('sigorta'), TOHUM.sigortaci]);

// İlk giriş adımları tamamlanmış sayılır (test/yardimci.ts ortamKur ile aynı): izin adımı, aydınlatma, kullanım koşulları, sistem dersleri, firma portal rehberi.
await q(`UPDATE kullanici_hesabi SET izin_adimi_zamani = now() WHERE izin_adimi_zamani IS NULL AND e_posta LIKE '%' || $1`, [D]);
await q(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali) SELECT h.kimlik, 'Çalışan', x.kod, (SELECT max(hm.surum) FROM hukuki_metin hm WHERE hm.kod = x.kod AND hm.durum = 'Yürürlükte'), 'Türkçe', 'Web'
  FROM kullanici_hesabi h CROSS JOIN LATERAL (SELECT (CASE WHEN h.kullanici_grubu = 'LGM İç Rolü' THEN 'KVKK-05' WHEN h.kullanici_grubu = 'İş Birliği Firması' THEN 'KVKK-03' ELSE 'KVKK-01' END)::text kod) x
  WHERE h.e_posta LIKE '%' || $1 AND NOT EXISTS (SELECT 1 FROM aydinlatma_kaydi a WHERE a.ilgili_kisi_ref = h.kimlik)`, [D]);
await q(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) SELECT kimlik, coalesce((SELECT surum FROM hukuki_metin WHERE kod = 'PRT-01' AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1), 'R00'), 'Türkçe' FROM kullanici_hesabi h WHERE h.e_posta LIKE '%' || $1 AND NOT EXISTS (SELECT 1 FROM kullanim_kosullari_kabulu a WHERE a.kullanici_ref = h.kimlik)`, [D]);
await q(`INSERT INTO akademi_beyan (ders_ref, surum, personel_ref) SELECT d.kimlik, d.surum, h.kimlik FROM akademi_ders d CROSS JOIN kullanici_hesabi h WHERE d.kod IS NOT NULL AND h.kullanici_grubu = 'LGM İç Rolü' AND h.e_posta LIKE '%' || $1 ON CONFLICT DO NOTHING`, [D]);
await q(`UPDATE kullanici_hesabi SET portal_rehberi_beyani = now() WHERE kullanici_grubu = 'İş Birliği Firması' AND portal_rehberi_beyani IS NULL`);
// Sistem parametreleri hasar_kilavuzu_e2e.test.ts ile aynı: sözleşme kapısı kapalı, onay kodu eşiği yok, sigorta teyit beklemesi yok.
await q(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sozlesme_kapisi'`);
await q(`UPDATE sistem_parametresi SET deger = NULL WHERE kod = 'onay_kod_esik_eur'`);
await q(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
// Dış bağımlılık: TCMB kuru (gerçek ortamda zamanlanmış işle çekilir; test ortamı internete çıkmaz). Son 7 günün deneme kuru.
await q(`INSERT INTO doviz_kuru (tarih, para_birimi, alis, satis, kaynak) SELECT current_date - g, x.pb, x.k, x.k, 'TCMB' FROM generate_series(0, 7) g CROSS JOIN (VALUES ('EUR', 38.5), ('USD', 35.2), ('GBP', 44.9)) x(pb, k) ON CONFLICT (tarih, para_birimi) DO NOTHING`);
// Deneme yat sahibi hesabında cep telefonu yoktur; onay kodları e-postayla alınır (kılavuz).
await q(`UPDATE kullanici_hesabi SET cep_telefonu = NULL WHERE e_posta = $1`, ['yatsahibi' + D]);
// P-5 (K47): Y5 İngilizce denetiminde sağ alttaki bildirim düğmesi görünsün diye yat sahibine okunmamış bilgi bildirimi. İlk yoklama son yarım saati okuduğundan
// zamanı ileri alınır (takım ne kadar sürerse sürsün düğme Y5'te görünür); dosyaya bağlı değildir, başka yolun işini etkilemez.
await q(`INSERT INTO bildirim (kullanici_ref, baslik, ozet, olay_anahtari, zaman) SELECT kimlik, 'Altın Yol Deneme Bilgilendirmesi', 'Bilgi bildirimi (tohum)', 'altin-yol:p5', now() + interval '6 hours' FROM kullanici_hesabi WHERE e_posta = $1`, ['yatsahibi' + D]);
log('kadro ve dış hesaplar hazır');

// ------------------------------------------------------------------ 3. yerinde API (yalnız tohum için; port açılmaz)
const db = new pg.Pool({ host: 'localhost', user: 'yatonet_uygulama', password: e.YATONET_DB_PAROLA, database: VT, max: 6 });
const posta = new DenemeKutusu(null);
const s = await sunucuKur({ db, sms: new DenemeKutusu(null), eposta: posta, anahtar: ANAHTAR, guvenliCerez: false, webAdresi: 'http://127.0.0.1' });
const H = { 'x-yatonet': '1' };
const oturum: Record<string, string> = {};
const gir = async (k: string) => {
  if (oturum[k]) return oturum[k]!;
  const r = await s.inject({ method: 'POST', url: '/api/deneme/giris', headers: H, payload: { kod: DENEME_KODU, eposta: k + D } });
  if (r.statusCode !== 200) throw new Error(`deneme girişi ${k}: ${r.statusCode} ${r.body.slice(0, 200)}`);
  return (oturum[k] = r.cookies.find((c) => c.name === COOKIE_ADI)!.value);
};
const ist = async (m: 'GET' | 'POST', url: string, k: string, payload?: object) => s.inject({ method: m, url, headers: H, cookies: { [COOKIE_ADI]: await gir(k) }, payload });
const ok = async (m: 'GET' | 'POST', url: string, k: string, payload?: object) => {
  const r = await ist(m, url, k, payload);
  if (r.statusCode !== 200) throw new Error(`tohum ${m} ${url} (${k}): ${r.statusCode} ${r.body.slice(0, 300)}`);
  return JSON.parse(r.body || '{}');
};
const belge = async (k: string, bagTuru: string, bag: string, ad: string, uzanti: 'pdf' | 'jpg' = 'pdf') => {
  const icerik = uzanti === 'pdf' ? Buffer.from(`%PDF-1.4 ${ad} ${Math.random()}`) : Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(Math.random()))]);
  const r = await s.inject({ method: 'POST', url: `/api/belge/yukle?ad=${encodeURIComponent(ad)}&tur=Foto&bagTuru=${encodeURIComponent(bagTuru)}&bagKimligi=${bag}&kaynak=${encodeURIComponent('Sistem')}&dosya=k.${uzanti}${uzanti === 'jpg' ? '&kamera=1' : ''}`, headers: { ...H, 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: await gir(k) }, payload: icerik });
  if (r.statusCode !== 200) throw new Error(`tohum belge ${ad}: ${r.statusCode} ${r.body.slice(0, 200)}`);
  return r.json().belge as string;
};

// Firma ve tedarikçi: ağa kabul edilmiş, kullanıcıları bağlı (hazırlık yolu hasar_kilavuzu_e2e.test.ts ile aynı).
const spd = (await kimlik('strateji'))!; const tod = (await kimlik('tod'))!;
const kurulus = async (unvan: string, rol: string, kullanici: string) => {
  const id = (await ok('POST', '/api/firma', 'tod', { unvan, rol })).kimlik as string;
  let h = await statuKarariUygula(db, id, { asama: 'İncelemede', gerekce: 'Belge doğrulaması' } as never, { kullanici: spd }); if (h) throw new Error(`${unvan} inceleme: ${h.hata}`);
  h = await statuKarariUygula(db, id, { asama: 'Onaylı', ag: 'Aktif', risk: 'Standart', gerekce: 'Belgeler tamam' } as never, { kullanici: spd, kart: true }); if (h) throw new Error(`${unvan} ağa kabul: ${h.hata}`);
  await ok('POST', `/api/firma/${id}/kullanici`, 'strateji', { kullanici });
  return id;
};
const firma = await kurulus(TOHUM.firma, 'Çözüm Ortağı', (await kimlik('firma'))!);
const tedarikci = await kurulus(TOHUM.tedarikci, 'Tedarikçi', (await kimlik('tedarikci'))!);
await kurulus(TOHUM.tesis, 'Tesis', (await kimlik('tesis'))!); // tesis kullanıcısı bir tesise bağlıdır (Y5)
await q(`INSERT INTO banka_hesabi (kurulus_ref, iban, durum, giren_ref) VALUES ($1,'TR330006100519786457841326','Geçerli',$2)`, [firma, tod]);
await q(`INSERT INTO sicil_belgesi (kurulus_ref, tur, gecerlilik_bitis, kontrol_eden_ref) VALUES ($1,'SGK Borcu Yoktur Yazısı','2099-01-01',$2), ($1,'Vergi Borcu Yoktur Yazısı','2099-01-01',$2)`, [firma, tod]);
// Firma Onay Kodu (doğrulayıcı uygulama): gizli anahtar yalnız bu süreçte kalır; ekranda kod deneme ortamının "onay kodu" gösterimiyle okunur.
const gizli: Record<string, string> = {};
for (const k of ['firma', 'tedarikci']) { gizli[k] = totpGizliUret(); await q(`UPDATE kullanici_hesabi SET totp_gizli_sifreli = $2, totp_son_adim = 0 WHERE e_posta = $1`, [k + D, sifrele(gizli[k]!, ANAHTAR)]); }
const firmaKodu = async () => { await q(`UPDATE kullanici_hesabi SET totp_son_adim = 0 WHERE e_posta = $1`, ['firma' + D]); return totpKodu(gizli.firma!, suankiAdim()); };
log('firma ve tedarikçi ağda');

// ------------------------------------------------------------------ 4. dosyalar
const ihbar = async (yatAdi: string, n: number) => ok('POST', '/api/portal/ihbar', 'yatsahibi', { tur: 'Hasar', yatAdi, konum: 'Göcek Marina', ozet: `Tohum ihbarı ${n}: iskele tarafı borda çarpması, jelkotta çatlak.`, sigorta: "Türkiye'de Sigortalı", sigortaci: TOHUM.sigortaci, hasarNo: `AY-HSR-${n}`, beyan: { mulkiyet: 'Malik', takyidat: ['Yok'] } });
const mm = (await q(`SELECT kimlik FROM yat_marka_model ORDER BY kimlik LIMIT 1`)).rows[0]?.kimlik as string | undefined;
const K = { gmy: (await kimlik('gmy'))!, tod };
// Kayıtlı yat: ihbarı Ret ile sonuçlanır; yat yat sahibinin "Yatımı Seç" listesinde kalır.
{ const t = await ihbar(TOHUM.kayitliYat, 0); await ok('POST', `/api/ihbar/${t.kimlik}/acilis`, 'gmy', { karar: 'Ret', ozet: 'Tohum: kayıtlı yat', gerekce: 'Tohum verisi (yalnız yat kaydı için)' }); }

const ozet: Record<string, unknown> = { firma, tedarikci, sigortaci: TOHUM.sigortaci, firmaAdi: TOHUM.firma, kayitliYat: TOHUM.kayitliYat, dosyalar: {} as Record<string, unknown> };
let n = 0;
for (const x of TOHUM.dosyalar) {
  const t = await ihbar(x.yat, ++n);
  const ekip = { atamalar: { 'Dosya Sorumlusu': K.gmy, 'Operasyon Müdürü': K.gmy, 'Teknik Müdür': K.tod, 'Teknik Uzman': K.tod }, yatDegeri: { deger: 450000, dayanak: 'Benzer yat piyasa değeri' }, ...(x.kadar === 'kesifsiz' ? {} : { kesifFirma: firma }) };
  const a = await ok('POST', `/api/ihbar/${t.kimlik}/acilis`, 'gmy', { karar: 'Kabul', garantiliEkipman: false, ozet: 'Tohum dosyası', musteriTuru: 'Sigorta Şirketi', hizmetTuru: 'Hasar onarımı', sigortaci: TOHUM.sigortaci, hasarNo: `AY-H-${n}`, dayanak: 'Tohum: portal hesabından bildirildi', sigortaEposta: 'hasar@ay-sigorta-7731.com.tr',
    yat: { ...(mm ? { markaModelId: mm } : { markaDiger: 'Deneme Marka', modelDiger: 'Deneme Model' }), boy: 14.5, govde: 'Fiber', tahrik: 'Çift dizel, şaft', kaynak: 'Ruhsat' }, ekip });
  const d: Record<string, unknown> = { kimlik: a.kimlik, dosyaNo: a.dosyaNo, yat: x.yat };
  (ozet.dosyalar as Record<string, unknown>)[x.ad] = d;
  if (x.kadar === 'kesifsiz') { log(`${x.ad}: ${a.dosyaNo} keşif firması olmadan açıldı`); continue; }
  if (x.kadar === 'kesif') { log(`${x.ad}: ${a.dosyaNo} keşif iş emri firmada (Kabul Bekliyor)`); continue; }
  // H4–H14 (hasar_kilavuzu_e2e.test.ts ile aynı sıra): keşif kabul, paket, paket onayı, sigorta onayı, onarım kabulü, günlük ve ilerleme, hakediş, doğrulama, teknik kabul.
  const kn = (await q(`SELECT kimlik FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [a.kimlik])).rows[0]?.kimlik as string;
  if (!kn) throw new Error(`${x.ad}: keşif iş emri açılmadı`);
  await ok('POST', `/api/firma-portal/is-emri/${kn}/yanit`, 'firma', { yanit: 'Kabul', kod: await firmaKodu(), kesifZamani: new Date(Date.now() + 86_400_000).toISOString() });
  const kt = (await q(`SELECT k.kod, k.maliyet_eur::float8 m FROM kartela_kalemi k WHERE k.surum = (SELECT surum FROM kartela_surumu WHERE durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1) AND k.maliyet_eur BETWEEN 50 AND 500 AND k.birim IN (SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_OLCU_BIRIMI') ORDER BY k.kod LIMIT 2`)).rows as { kod: string; m: number }[];
  await ok('POST', `/api/firma-portal/is-emri/${kn}/kesif-paketi`, 'firma', { tarih: new Date().toISOString().slice(0, 10), bulgular: 'Jelkot çatlağı', sure: 5, degerlendirme: 'Yerinde onarılabilir', kalemler: kt.map((k) => ({ kartela: k.kod, miktar: Math.max(1, Math.round(1000 / k.m)), fiyat: k.m })) });
  const teklif = (await ok('POST', `/api/dosya/${a.kimlik}/kesif-paketi/onay`, 'tod', {})).teklif?.kimlik as string;
  const siralar = (await q(`SELECT sira_no FROM fiyat_teklifi_kalemi WHERE teklif_ref = $1 ORDER BY sira_no`, [teklif])).rows.map((r) => r.sira_no);
  await ok('POST', `/api/sigorta/teklif/${teklif}/karar`, 'sigorta', { siralar });
  const on = (await q(`SELECT kimlik FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'ON'`, [a.kimlik])).rows[0]?.kimlik as string;
  const ON_KOSUL = ['Saha Erişimi', 'Güvenlik İzni', 'Enerji Kesme', 'Çizim ve Üretici Verisi', 'Müşteri Malı', 'Malzeme', 'Ekipman', 'Onaylar', 'İSG Koordinasyonu Yapıldı', 'Absorban ve Bariyer Mevcut'];
  await ok('POST', `/api/firma-portal/is-emri/${on}/yanit`, 'firma', { yanit: 'Kabul', kod: await firmaKodu(), onKosul: ON_KOSUL });
  await ok('POST', `/api/firma-portal/is-emri/${on}/gunluk`, 'firma', { faaliyet: 'Hasarlı laminasyon söküldü', fotograflar: [await belge('firma', 'İş Emri', on, 'Günlük 1', 'jpg')], olcumler: 'Nem %12', engel: 'Yok', sonrakiPlan: 'Laminasyon', sorumlu: 'Firma ekip lideri', sahaDuzeni: 'Uygun', kapat: true });
  for (const k of (await q(`SELECT aciklama, miktar::float8 m FROM is_emri_kalemi WHERE is_emri_ref = $1 ORDER BY aciklama`, [on])).rows) await ok('POST', `/api/firma-portal/is-emri/${on}/ilerleme`, 'firma', { kalem: k.aciklama, miktar: k.m, belge: await belge('firma', 'İş Emri', on, `İlerleme ${k.aciklama}`, 'jpg') });
  await ok('POST', `/api/firma-portal/is-emri/${on}/tamamlandi`, 'firma');
  const bedel = Number((await q(`SELECT firma_bedeli_eur FROM is_emri WHERE kimlik = $1`, [on])).rows[0].firma_bedeli_eur);
  const hk = (await ok('POST', `/api/firma-portal/is-emri/${on}/hakedis`, 'firma', { brut: bedel, belge: await belge('firma', 'İş Emri', on, 'Hakediş Kanıtı') })).kimlik;
  await ok('POST', `/api/hakedis/${hk}/dogrula`, 'gmy', { karar: 'Doğrula' });
  for (const [i, g] of (await q(`SELECT g.kimlik FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1`, [a.kimlik])).rows.entries())
    await ok('POST', `/api/gereklilik/${g.kimlik}/kanit`, 'tod', { belge: await belge('tod', 'Dosya', a.kimlik, `Gereklilik kanıtı ${i + 1}`), durum: 'Karşılandı' });
  const kl = await ok('POST', `/api/dosya/${a.kimlik}/kontrol-listesi`, 'tod', { kod: 'KL-TEK-001' });
  const kanit = await belge('tod', 'Dosya', a.kimlik, 'Kontrol Kanıtı', 'jpg');
  for (const m of kl.maddeler as string[]) await ok('POST', `/api/kontrol-listesi/${kl.kimlik}/madde`, 'tod', { madde: m, sonuc: 'Evet', kanit });
  await ok('POST', `/api/is-emri/${on}/teknik-kabul`, 'tod', { sonuc: 'Kabul' });
  const tsl = (await q(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [a.kimlik])).rows[0]?.durum;
  Object.assign(d, { kesifIE: kn, onarimIE: on, teklif, hakedis: hk, teslim: tsl });
  log(`${x.ad}: ${a.dosyaNo} teslim aşamasında (teslim kaydı: ${tsl ?? 'yok'})`);
}

writeFileSync(join(CALISMA, 'tohum.json'), JSON.stringify(ozet, null, 1));
log('tohum tamam');
await s.close(); await db.end(); await sup.end();
process.exit(0);
