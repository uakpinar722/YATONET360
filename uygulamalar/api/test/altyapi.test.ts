import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ca: 'CEO Asistanı', mfm: 'Muhasebe ve Finans Uzmanı', sc: 'Paydaş Yönetimi Uzmanı', ss: 'Saha Koordinatörü', ts: 'Tedarik Uzmanı', ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', ty: 'Teknik Müdür', sy: 'Bilgi İşlem Uzmanı', btm: 'Bilgi İşlem Uzmanı', btd: 'Ticari İşler Direktörü', cg: 'CEO' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_altyapi', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });
const KOK = join(import.meta.dirname, '..', '..', '..'); const ALTYAPI = join(KOK, 'altyapi');
const SIR = 'deneme-sirri-altyapi';
const wh = async (kaynak: string, olayTuru: string, veri: unknown) => {
  const { webhookImzasi } = await import('../src/webhook.js');
  const g = JSON.stringify({ olay_kimligi: `${kaynak}-${Math.random()}`, olay_turu: olayTuru, olusma_zamani: new Date().toISOString(), veri }); const z = String(Math.floor(Date.now() / 1000));
  const r = await o.s.inject({ method: 'POST', url: `/api/webhook/${kaynak}`, headers: { 'content-type': 'application/json', 'x-yatonet-zaman': z, 'x-yatonet-imza': webhookImzasi(SIR, z, g) }, payload: g });
  expect(r.statusCode, r.body).toBe(200); return r.json().sonuc as string;
};

describe('sunucu kurulum betikleri (YG-1180, YG-1190, YG-1196, YG-1197, YG-1273, YG-1277, YG-367)', () => {
  it('her betik bash sözdizimi denetiminden geçer, hata durumunda durur ve gizli değer içermez', () => {
    let bash = true; try { execFileSync('bash', ['--version'], { stdio: 'ignore' }); } catch { bash = false; }
    const l = readdirSync(ALTYAPI).filter((x) => x.endsWith('.sh'));
    expect(l).toEqual(expect.arrayContaining(['01_disk_sifreleme.sh', '02_yonetici_hesaplari.sh', '03_sunucu_ajani.sh', '04_yedek_ortami.sh', '05_kurtarma_tatbikati.sh', '06_ana_veri_yukle.sh', 'yatonet-ajan.sh', 'ortak.sh']));
    for (const f of l) {
      const m = readFileSync(join(ALTYAPI, f), 'utf8');
      expect(m.startsWith('#!/usr/bin/env bash'), f).toBe(true); expect(m, f).toMatch(/set -euo pipefail/);
      expect(m, f).not.toMatch(/(PASSWORD|PAROLA|ANAHTAR|TOKEN|BELIRTEC)[A-Z_]*=['"]?[A-Za-z0-9+/]{16,}/);
      if (bash) execFileSync('bash', ['-n', f], { cwd: ALTYAPI });
    }
  });
  it('disk LUKS2 ile şifrelenir ve anahtar Kasa\'dadır; ortak yönetici hesabı ve parola ile giriş kapanır; yedek ayrı hesapta; WAL 15 dakikada kapanır', () => {
    const oku = (f: string) => readFileSync(join(ALTYAPI, f), 'utf8');
    expect(oku('01_disk_sifreleme.sh')).toMatch(/--type luks2/); expect(oku('01_disk_sifreleme.sh')).toMatch(/kasa_oku disk-anahtari/);
    expect(oku('02_yonetici_hesaplari.sh')).toMatch(/PermitRootLogin no/); expect(oku('02_yonetici_hesaplari.sh')).toMatch(/PasswordAuthentication no/); expect(oku('02_yonetici_hesaplari.sh')).toMatch(/passwd -l root/);
    expect(oku('04_yedek_ortami.sh')).toMatch(/useradd -r .*yatonet-yedek/); expect(oku('04_yedek_ortami.sh')).toMatch(/archive_timeout = 900/);
  });
});

describe('sunucu ajanı uçları', () => {
  it('yalnız altyapı izinli anahtar; acil erişim sunucuda açılır ve kapanır; izin envanteri onay kaydıyla karşılaştırılır; onaylı yedek işlemi ve tatbikat kaydedilir', async () => {
    const btm = await o.gir('btm');
    const anahtar = async (izinler: string[]) => (await o.ist('POST', '/api/entegrasyon-anahtari', btm, { ad: `Ajan ${izinler.join()}`, hizmetHesabi: 'sunucu-ajani', izinler, gun: 30 })).json().anahtar as string;
    const a = await anahtar(['altyapi']); const baska = await anahtar(['dosya.durum']);
    const ajan = (yontem: 'GET' | 'POST', url: string, govde?: object, k = a) => o.s.inject({ method: yontem, url: `/api${url}`, headers: { 'x-yatonet-anahtar': k, 'x-yatonet': '1', ...(govde ? { 'content-type': 'application/json' } : {}) }, payload: govde ? JSON.stringify(govde) : undefined });
    expect((await ajan('GET', '/altyapi/kir-cam', undefined, baska)).statusCode).toBe(404);
    expect((await ajan('GET', '/altyapi/kir-cam', undefined, 'ygt_yanlis_anahtar_000000000000')).statusCode).toBe(404);
    expect((await ajan('GET', '/altyapi/kir-cam')).json().acik).toEqual([]);
    // YG-1190
    const sy = await o.gir('sy');
    const k = (await o.ist('POST', '/api/guvenlik/kir-cam', sy, { kapsam: 'Veritabanı sunucusuna bakım erişimi', gerekce: 'Disk doluluk alarmı nedeniyle acil müdahale gerekiyor' })).json().kimlik as string;
    expect((await o.ist('POST', `/api/guvenlik/kir-cam/${k}/onay`, await o.gir('btd'), {})).statusCode).toBe(200); // R01: Uzmanın acil erişimini Ticari İşler Direktörü onaylar
    const acik = (await ajan('GET', '/altyapi/kir-cam')).json().acik as { kimlik: string; hesap: string }[];
    expect(acik.map((x) => x.kimlik)).toEqual([k]); expect(acik[0]!.hesap).toMatch(/^[a-z][a-z0-9._-]{1,31}$/);
    expect((await ajan('POST', `/altyapi/kir-cam/${k}/uygulandi`, { durum: 'Bilinmez' })).statusCode).toBe(400);
    expect((await ajan('POST', `/altyapi/kir-cam/${k}/uygulandi`, { durum: 'Açıldı' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT sunucu_sonucu FROM kir_cam_erisim WHERE kimlik = $1`, [k])).rows[0].sunucu_sonucu).toBe('Açıldı');
    // YG-1042, YG-1197
    const { sunucuHesapAdi } = await import('../src/guvenlik_ajan.js');
    expect(sunucuHesapAdi('Şükrü.Öztürk@ornek.com')).toBe('sukru.ozturk');
    const btmAd = sunucuHesapAdi((await o.sup.query(`SELECT kullanici_adi FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.btm])).rows[0].kullanici_adi);
    const env = (hesaplar: object[], ek: object = {}) => ajan('POST', '/altyapi/izin-envanteri', { sunucu: 'uretim-1', hesaplar, sudo: ['%yatonet-yonetici'], rootSsh: false, parolaSsh: false, ...ek });
    expect((await env([{ ad: btmAd, gruplar: ['yatonet-yonetici'], parolaKilitli: true, sshAnahtari: true }, { ad: acik[0]!.hesap, gruplar: ['yatonet-acil', 'sudo'], parolaKilitli: true, sshAnahtari: true }, { ad: 'root', gruplar: ['root'], parolaKilitli: true, sshAnahtari: false }])).json().aykirilik).toEqual([]);
    const kotu = (await env([{ ad: 'ortak', gruplar: ['sudo'], parolaKilitli: false, sshAnahtari: false }], { rootSsh: true })).json().aykirilik;
    expect(kotu).toEqual(expect.arrayContaining(['root ile SSH girişi açık', 'Ortak hesap açık: ortak', 'Onay kaydı olmayan yönetici yetkisi: ortak', 'Yetkili hesapta parola açık: ortak']));
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Sunucu İzin Aykırılığı' AND durum = 'Bekliyor'`)).rows[0].n).toBe(1);
    // erişim kapanınca listeden düşer (R01: onaylayan Direktör olduğundan bağımsız inceleme talep edenden ve onaylayandan farklı Bilgi İşlem Uzmanında)
    expect((await o.ist('POST', `/api/guvenlik/kir-cam/${k}/kapat`, await o.gir('btm'), { sirYenilendi: true, inceleme: 'Yapılan işlemler kayıtlardan incelendi, aykırılık yok' })).statusCode).toBe(200);
    expect((await ajan('GET', '/altyapi/kir-cam')).json().acik).toEqual([]);
    // YG-1277
    const yk = (await o.sup.query(`INSERT INTO yedek_kaydi (tur, dosya, durum) VALUES ('Gece Tam', '/srv/yedek/gelen/y1.yedek', 'Başarılı') RETURNING kimlik`)).rows[0].kimlik;
    const t = (await o.sup.query(`INSERT INTO yedek_islem_talebi (yedek_ref, islem, gerekce, talep_eden_ref, durum, karar_zamani) VALUES ($1, 'Silme', 'Hatalı alınan yedeğin kaldırılması', $2, 'Onaylandı', now()) RETURNING kimlik`, [yk, o.K.sy])).rows[0].kimlik;
    expect((await ajan('GET', '/altyapi/yedek-islemleri')).json().islemler.map((x: { kimlik: string }) => x.kimlik)).toContain(t);
    expect((await ajan('POST', `/altyapi/yedek-islemi/${t}/uygulandi`, { sonuc: 'Uygulandı', not: 'Arşivden silindi' })).statusCode).toBe(200);
    expect((await ajan('POST', `/altyapi/yedek-islemi/${t}/uygulandi`, { sonuc: 'Uygulandı' })).statusCode).toBe(409);
    expect((await o.sup.query(`SELECT durum FROM yedek_kaydi WHERE kimlik = $1`, [yk])).rows[0].durum).toBe('Döngüden Çıktı');
    // YG-1273: tatbikat hedefle karşılaştırılır (Kritik: 24 saat kesinti, 4 saat veri kaybı)
    const tam = { surecSinifi: 'Kritik', kurtarma: 95, kayitTutarli: true, belge: true, yetki: true, iliski: true, butunluk: true, entegrasyon: true, ornekAkis: true, not: 'Otomatik tatbikat' };
    expect((await ajan('POST', '/altyapi/kurtarma-tatbikati', { ...tam, kayip: 120 })).json()).toMatchObject({ sonuc: 'Başarılı' }) /* SDL-3 */;
    expect((await ajan('POST', '/altyapi/kurtarma-tatbikati', { ...tam, kayip: 300 })).json()).toMatchObject({ sonuc: 'Başarısız' }) /* SDL-3 */;
    expect((await o.sup.query(`SELECT count(*)::int n FROM geri_yukleme_testi WHERE ajan_ref IS NOT NULL AND kaydeden_ref IS NULL AND tur = 'Felaket Tatbikatı'`)).rows[0].n).toBe(2);
  });
});

describe('e-imza (YG-1334, YG-1335)', () => {
  it('belge e-imzaya gider, imzalı belge döner; doğrulama kaydedilir; geçersiz imzalı protokol kabul edilmez', async () => {
    const bi = await import('../src/belge_imza.js'); const giden: { adres: string; govde: string }[] = [];
    let dogrulama: object = { gecerli: true, imzaci: 'İmzacı Rolü', zaman: '2026-12-07T10:00:00Z' };
    bi.eImzaGetiriciAyarla(async (adres, s) => { giden.push({ adres, govde: s.body }); return { ok: true, status: 200, text: async () => JSON.stringify(adres.includes('dogrula') ? dogrulama : { alindi: true }) }; });
    const ds = await o.gir('ds'); const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const belge = await o.belge(d.kimlik, 'ds');
    try {
      expect((await o.ist('POST', `/api/belge/${belge}/e-imza`, ds, {})).json().hata).toContain('tanımlı değil');
      process.env.E_IMZA_IMZALAMA_ADRESI = 'http://eimza.ornek/imzala'; process.env.E_IMZA_DOGRULAMA_ADRESI = 'http://eimza.ornek/dogrula'; process.env.WEBHOOK_SIRRI_EIMZA = SIR;
      expect((await o.ist('GET', '/api/e-imza/durum', ds)).json()).toMatchObject({ imzalama: true, dogrulama: true });
      const r = await o.ist('POST', `/api/belge/${belge}/e-imza`, ds, {}); expect(r.json().durum, r.body).toBe('Bekliyor');
      expect(JSON.parse(giden.at(-1)!.govde)).toMatchObject({ referans: r.json().kimlik });
      expect((await o.ist('POST', `/api/belge/${belge}/e-imza`, ds, {})).statusCode).toBe(409);
      expect(await wh('eimza', 'imza-sonucu', { referans: r.json().kimlik, durum: 'İmzalandı', pdf: Buffer.from('imzasiz').toString('base64') })).toBe('Hata');
      expect(await wh('eimza', 'imza-sonucu', { referans: r.json().kimlik, durum: 'İmzalandı', pdf: Buffer.from('%PDF-1.7 imzali belge').toString('base64') })).toBe('İşlendi');
      const v = (await o.ist('GET', `/api/belge/${belge}/e-imza`, ds)).json(); expect(v.talepler[0].durum).toBe('İmzalandı');
      { // DNT-45: imzaya gönderildikten sonra imha edilen belge imzalı kopya olarak geri gelmez
        const b2 = await o.belge(d.kimlik, 'ds'); const r2 = await o.ist('POST', `/api/belge/${b2}/e-imza`, ds, {}); expect(r2.json().durum, r2.body).toBe('Bekliyor');
        await o.sup.query(`UPDATE belge SET imha_zamani = now() WHERE kimlik = $1`, [b2]);
        expect(await wh('eimza', 'imza-sonucu', { referans: r2.json().kimlik, durum: 'İmzalandı', pdf: Buffer.from('%PDF-1.7 imzali belge').toString('base64') })).toBe('İşlendi');
        expect((await o.sup.query(`SELECT durum, imzali_belge_ref FROM belge_imza_talebi WHERE kimlik = $1`, [r2.json().kimlik])).rows[0]).toEqual({ durum: 'Reddedildi', imzali_belge_ref: null });
      } expect(v.talepler[0].imzali_belge_ref).toBeTruthy();
      expect((await o.ist('POST', `/api/belge/${belge}/e-imza-dogrula`, ds, {})).json()).toMatchObject({ sonuc: 'Geçerli', imzaci: 'İmzacı Rolü' });
      dogrulama = { gecerli: false };
      const p = await o.ist('POST', `/api/dosya/${d.kimlik}/degisiklik`, ds, { tur: 'Değişiklik', mevcut: 'Mevcut onarım kapsamı korunuyor', onerilen: 'Önerilen ek onarım kapsamı ekleniyor', kanal: 'E-imza', belge });
      expect(p.json().hata, p.body).toContain('e-imza doğrulanamadı');
      expect((await o.sup.query(`SELECT array_agg(sonuc ORDER BY zaman) s FROM belge_imza_dogrulama WHERE belge_ref = $1`, [belge])).rows[0].s).toEqual(['Geçerli', 'Geçersiz']);
    } finally { bi.eImzaGetiriciAyarla(null); for (const x of ['E_IMZA_IMZALAMA_ADRESI', 'E_IMZA_DOGRULAMA_ADRESI', 'WEBHOOK_SIRRI_EIMZA']) delete process.env[x]; }
  });
});

describe('çeviri kütüphanesi, terim denetimi ve kılavuz (YG-1390, YG-1393, YG-628)', () => {
  it('İngilizce öneride bireysel müşteri anlamında Yacht Owner / Authorised Representative zorunlu; kanun ve kurum adları serbest', async () => {
    const { terimBulgusu } = await import('../src/arayuz_metni.js');
    expect(terimBulgusu('Individual Client Pre-Contractual Information', 'en')).toBeTruthy(); expect(terimBulgusu('Consumer details', 'en')).toBeTruthy();
    expect(terimBulgusu('Law No. 6502 on the Protection of Consumers', 'en')).toBeNull(); expect(terimBulgusu('Yacht Owner / Authorised Representative', 'en')).toBeNull();
    expect(terimBulgusu('Tüketici Hakem Heyeti', 'tr')).toBeNull(); expect(terimBulgusu('Tüketici bilgileri', 'tr')).toBeTruthy();
    const sy = await o.gir('sy');
    expect((await o.ist('POST', '/api/arayuz-metni/oneri', sy, { tr: 'Bireysel müşteri bilgileri', en: 'Individual customer details' })).json().hata).toContain('Yacht Owner');
    expect((await o.ist('POST', '/api/arayuz-metni/oneri', sy, { tr: 'Yat sahibi bilgileri', en: 'Yacht Owner details' })).statusCode).toBe(200);
    expect(Array.isArray((await o.ist('GET', '/api/arayuz-metni/terim-denetimi', sy)).json().bulgular)).toBe(true);
    expect((await o.ist('GET', '/api/arayuz-metni/terim-denetimi', await o.gir('ds'))).statusCode).toBe(403);
  });
  it('tüm ekranların sabit metinleri kütüphanededir; değişkenli metin yer tutucuyla alınır', async () => {
    const { anaSayfaMetinleri, cikar, tumEkranMetinleri } = await import('../araclar/arayuz_metni_cikar.js');
    expect(cikar('<button>Kaydet</button><input placeholder="Ara" /><span>{`${n} gün kaldı`}</span>')).toEqual(expect.arrayContaining(['Kaydet', 'Ara', '{} gün kaldı']));
    // DNT-19d: cümle içi noktalı virgüllü metin de alınır (önceden kod sayılıp atlanıyordu); kod parçası alınmaz.
    const nv = cikar('<p>Kayıt bulunamadı; dönemi genişletiniz.</p>{`${id} uygulandı; kaydı kontrol ediniz.`}<i>5; return</i><b>[])); setAc(await istek</b>');
    expect(nv).toEqual(expect.arrayContaining(['Kayıt bulunamadı; dönemi genişletiniz.', '{} uygulandı; kaydı kontrol ediniz.']));
    expect(nv.some((m) => m.includes('return') || m.includes('setAc'))).toBe(false);
    // ÇEV-2 A (K44, karar 130): İngilizcesi boş satır da eksik sayılır; kütüphanede yalnız Türkçesi olan metin İngilizce ekranda Türkçe kalır.
    const satirlar = readFileSync(join(KOK, 'veri', 'sablon', 'arayuz_metinleri.tsv'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));
    expect(satirlar.filter((p) => !(p[1] ?? '').trim()).map((p) => p[0]), 'Kütüphane satırının İngilizcesi boş olmamalı').toEqual([]);
    const tsv = new Set(satirlar.filter((p) => (p[1] ?? '').trim()).map((p) => p[0]));
    // ÇEV-1 (K43): kod kırıntıları (CSS sınıfı, ifade parçası) çevrilmez; çıkarıcı gibi test de bu listeyi okur, kırıntı eksik metin sayılmaz.
    for (const s of readFileSync(join(KOK, 'veri', 'sablon', 'arayuz_kod_kirintilari.tsv'), 'utf8').split(/\r?\n/)) if (s && !s.startsWith('#') && s !== 'TR') tsv.add(s);
    // ÇEV-K44-Ö1 A (K45): dış kullanıcı ana sayfalarındaki parametre ve nesne alanı metinleri ile ana sayfa uçlarının sunucu cümleleri de taranır (tumEkranMetinleri).
    expect(anaSayfaMetinleri()).toEqual(expect.arrayContaining(['Yeni Talep veya Hasar Bildir', 'Talebiniz Alındı', 'Onayınızı bekleyen belge bulunmaktadır.', 'İş devam ediyor; ilerleme ve günlük kayıtlar bu iş emrinden girilir.', "Acil durumlarda lütfen önce {}'yi arayınız.", 'Tamamlanan Dosyalarım (']));
    expect(anaSayfaMetinleri().some((m) => /^(sirada-acil|acil-erisim|tel:112|f-kz|In an emergency)/.test(m)), 'kod değeri ve İngilizce dal alınmaz').toBe(false);
    const eksik = tumEkranMetinleri().filter((m) => !tsv.has(m));
    expect(eksik, 'Yeni ekran metni kütüphaneye eklenmeli: npx tsx araclar/arayuz_metni_cikar.ts --yaz').toEqual([]);
  });
  it('kılavuz ve hızlı başvuru kartları onaylı ekranlardan üretilir; el kitabı ve geri yükleme prosedürü teslimdedir', async () => {
    const { hizliKartlar, kilavuzUret } = await import('../araclar/kilavuz.js');
    const tr = kilavuzUret('tr'); expect(tr.eksik).toEqual([]); expect(tr.metin).toContain('## A23 Saha Koordinatörü'); expect(tr.metin).toContain('### Hakediş Doğrulama');
    expect(hizliKartlar()).toContain('## Saha Koordinatörü');
    { const en = kilavuzUret('en'); expect(en.eksik).toEqual([]); expect(en.metin).toContain('# YATONET 360 User Guide'); expect(en.metin).not.toMatch(/\|/); } // ÇEV-2: İngilizce kılavuz tam; düğmelerde ekran öneki yok
    for (const f of ['KULLANICI_KILAVUZU_TR.md', 'KULLANICI_KILAVUZU_EN.md', 'HIZLI_BASVURU_KARTLARI_TR.md', 'YONETICI_VE_ISLETIM_EL_KITABI.md', 'GERI_YUKLEME_PROSEDURU.md']) expect(existsSync(join(KOK, 'kilavuz', f)), f).toBe(true);
  });
});

describe('Saha Koordinatörü ana ekranı (YG-1609)', () => {
  it('sahalar, 12 saatlik çalışma izni, günlük eksikleri, giriş kabulü ve hakediş tek ekranda; TPL-01, hasar bildirimi, tedarike gönderme ve gerekçeli iade', async () => {
    const ss = await o.gir('ss'); const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    expect((await o.ist('GET', '/api/saha-sorumlusu/ana', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/saha-sorumlusu/ana', ss)).json().sahalar).toEqual([]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Saha Koordinatörü',$3)`, [d.kimlik, o.K.ss, o.K.ds]);
    const f = (await o.sup.query(`SELECT kimlik FROM kurulus ORDER BY olusturma_zamani LIMIT 1`)).rows[0]?.kimlik ?? (await o.ist('POST', '/api/firma', await o.gir('sc'), { unvan: 'Saha Firma', rol: 'Çözüm Ortağı' })).json().kimlik;
    const e1 = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, calisma_izni_gerekli) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4,true) RETURNING kimlik`, [`${d.dosyaNo}-ON21`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    const e2 = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, calisma_izni_gerekli) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4,true) RETURNING kimlik`, [`${d.dosyaNo}-ON22`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    const izinBelge = await o.belge(d.kimlik, 'ds');
    await o.sup.query(`INSERT INTO calisma_izni_belgesi (is_emri_ref, izin_turu, tesis, izin_no, izni_veren, baslangic, bitis, belge_ref, yukleyen_ref) VALUES ($1,'Sıcak Çalışma','Marina','IZ-1','Tesis',now() - interval '2 hours',now() + interval '3 days',$2,$3)`, [e1, izinBelge, o.K.ds]);
    await o.sup.query(`INSERT INTO calisma_izni_belgesi (is_emri_ref, izin_turu, tesis, izin_no, izni_veren, baslangic, bitis, belge_ref, yukleyen_ref) VALUES ($1,'Sıcak Çalışma','Marina','IZ-2','Tesis',now() - interval '13 hours',now() + interval '1 day',$2,$3)`, [e2, izinBelge, o.K.ds]);
    const sp = (await o.sup.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kabul_olcutu, secim_gerekcesi, hazirlayan_ref, statu) VALUES ($1,$2,$3,'T','Y',1,0,1,'2099-01-01','Y','K','G',$4,'Verildi') RETURNING kimlik`, [`SP-SS-${Date.now()}`, d.kimlik, f, o.K.ts])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO tedarik_siparisi_kalemi (siparis_ref, satir_no, urun_tanimi, uretici_parca_no, miktar, birim, birim_bedel_eur, toplam_eur) VALUES ($1,1,'Parça','P-1',2,'Adet',0.5,1)`, [sp]); // DNT-32: kabul teslim miktarını sipariş satırına yazar
    const mg = (await o.sup.query(`INSERT INTO malzeme_giris_kabulu (kayit_no, siparis_ref, satir_no, miktar, lot_no, irsaliye_no, bekletme_yeri_ref, kontrol_eden_ref, hazirlayan_ref) VALUES ($1,$2,1,2,'LOT-1','IRS-1',$3,$4,$5) RETURNING kimlik`, [`${d.dosyaNo}-MG01`, sp, f, o.K.ss, o.K.ts])).rows[0].kimlik;
    const hk = (await o.sup.query(`INSERT INTO hakedis (hakedis_no, is_emri_ref, dosya_ref, sira_no, bu_donem_brut, kumulatif, kesinti, net, statu, giren_ref) VALUES ($1,$2,$3,1,1000,1000,50,950,'Doğrulama Bekliyor',$4) RETURNING kimlik`, [`${d.dosyaNo}-HK21`, e1, d.kimlik, o.K.ds])).rows[0].kimlik;
    const v = (await o.ist('GET', '/api/saha-sorumlusu/ana', ss)).json();
    expect(v.sahalar).toMatchObject([{ kimlik: d.kimlik, koordinasyon: false, durdu: false }]); expect(v.sahaSiniri).toBe(3);
    const iz = Object.fromEntries(v.izinler.map((x: { isEmri: string; durum: string }) => [x.isEmri, x.durum]));
    expect(iz).toEqual({ [e1]: 'Geçerli', [e2]: 'İzin Süresi Doldu' }); // 12 saat geçerlilik
    expect(v.gunluk.find((x: { isEmri: string }) => x.isEmri === e1)).toMatchObject({ durum: 'Kayıt Yok', eksikler: ['Faaliyet', 'Ölçümler', 'Engel', 'Sonraki Plan', 'Sorumlu', 'Fotoğraf'] });
    expect(v.girisler.map((x: { kimlik: string }) => x.kimlik)).toEqual([mg]);
    expect(v.hakedisler).toMatchObject([{ kimlik: hk, kanitsiz: true }]);
    // TPL-01
    expect((await o.ist('POST', '/api/saha-sorumlusu/koordinasyon', await o.gir('ds'), { dosya: d.kimlik, katilimcilar: 'Dosya Sorumlusu, Firma Yetkilisi', gununIsleri: 'Kaynak işleri' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/saha-sorumlusu/koordinasyon', ss, { dosya: d.kimlik, katilimcilar: 'Dosya Sorumlusu, Firma Yetkilisi', gununIsleri: 'Güverte kaynak işleri ve boya hazırlığı', riskler: 'Sıcak çalışma alanı ile boya alanı çakışıyor' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/saha-sorumlusu/ana', ss)).json().sahalar[0].koordinasyon).toBe(true);
    // hasar bildirimi Dosya Sorumlusu ve Teknik Uzmana, 8 saat
    const hb = await o.ist('POST', '/api/saha-sorumlusu/hasar-bildirimi', ss, { dosya: d.kimlik, aciklama: 'Söküm sırasında karinada gizli çatlak görüldü', gizli: true });
    expect(hb.statusCode, hb.body).toBe(200); expect(hb.json().gonderilen).toBe(2);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Gizli Hasar Bildirimi' AND nesne_kimligi = $1 AND son_zaman BETWEEN now() + interval '7 hours' AND now() + interval '9 hours'`, [d.kimlik])).rows[0].n).toBe(2);
    // giriş kabulü: karar, sonra Tedarik Uzmanına gönder
    expect((await o.ist('POST', `/api/malzeme-giris/${mg}/tedarige-gonder`, ss, {})).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/malzeme-giris/${mg}/karar`, ss, { karar: 'Koşullu Kabul' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/malzeme-giris/${mg}/tedarige-gonder`, ss, { not: 'Ambalaj hasarlı, ürün sağlam' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Giriş Kontrolü: Koşullu Kabul'`, [o.K.ts])).rows[0].n).toBe(1);
    // hakediş gerekçeyle iade
    expect((await o.ist('POST', `/api/hakedis/${hk}/dogrula`, ss, { karar: 'Reddet', gerekce: 'İlerleme fotoğrafı eksik' })).json().statu).toBe('Reddedildi');
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Hakediş İade Edildi'`, [o.K.ds])).rows[0].n).toBe(1);
    // saha günlüğünü Saha Koordinatörü da tutar
    expect((await o.ist('POST', `/api/firma-portal/is-emri/${e1}/gunluk`, ss, { faaliyet: 'Kaynak hazırlığı yapıldı' })).statusCode).toBe(200);
  });
});

describe('gösterge kayıt noktaları (YG-961, GÖS-1)', () => {
  it('CEO yazışması geliş zamanıyla kaydedilir; geciken yönetim kararı hatırlatılır; maaş ve masraf ödemesi takvimde ölçülür', async () => {
    const E = (await import('../src/karne_olcumler.js')).EK_SORGU; const r = async (rol: string, g: string, d: string) => { const x = (await o.db.query(E[rol]![g]!.sql, [o.K.ds, d])).rows[0]; return [Number(x.pay), Number(x.payda)]; };
    const ca = await o.gir('ca');
    expect((await o.ist('POST', '/api/ceo-yazisma', await o.gir('ds'), {})).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/ceo-yazisma', ca, { gelisZamani: '2030-01-01T09:00:00Z', kanal: 'Posta', gonderen: 'Bakanlık', konu: 'Bilgi talebi' })).statusCode).toBe(400); // gelecek zaman
    const simdi = Date.now();
    expect((await o.ist('POST', '/api/ceo-yazisma', ca, { gelisZamani: new Date(simdi - 2 * 3_600_000).toISOString(), kanal: 'Posta', gonderen: 'Liman Başkanlığı', konu: 'Bilgi talebi yazısı' })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/ceo-yazisma', ca, { gelisZamani: new Date(simdi - 30 * 3_600_000).toISOString(), kanal: 'E-posta', gonderen: 'Sigorta şirketi', konu: 'Toplantı daveti' })).statusCode).toBe(200);
    const liste = (await o.ist('GET', '/api/ceo-yazisma', ca)).json(); expect(liste.map((x: { zamaninda: boolean }) => x.zamaninda).sort()).toEqual([false, true]);
    // K32: ölçüm geliş ayına göre sayar; ayın ilk 30 saatinde koşulduğunda 30 saat önceki yazı önceki aydadır (01.01.2027'de test bu yüzden düşüyordu). İki ay toplanır.
    const aylar = [...new Set([simdi, simdi - 30 * 3_600_000].map((z) => new Date(z + 3 * 3_600_000).toISOString().slice(0, 7)))];
    let p = 0, q = 0; for (const ay of aylar) { const [a, b] = await r('CEO Asistanı', 'Yazışma aktarım süresi', ay); p += a!; q += b!; }
    expect(q).toBe(2); expect(p).toBe(1);
    // geciken TPL-03 kararı: karar sahibine ve CEO'ya bir kez hatırlatma
    const t = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, oncelik, duzenleyen_ref, baskan_ref) VALUES ('TPL-03', 'Yönetim Toplantısı', now() - interval '10 days', 60, 'Normal', $1, $1) RETURNING kimlik`, [o.K.cg])).rows[0].kimlik;
    const k = (await o.sup.query(`INSERT INTO toplanti_karar (toplanti_ref, metin, sorumlu_ref, hedef_tarih, yazan_ref) VALUES ($1, 'Bütçe revizyonu hazırlanacak', $2, current_date - 2, $3) RETURNING kimlik`, [t, o.K.mfm, o.K.cg])).rows[0].kimlik;
    const { kararGecikmeHatirlat } = await import('../src/toplanti_takip.js');
    expect(await kararGecikmeHatirlat(o.db)).toBeGreaterThanOrEqual(1); expect(await kararGecikmeHatirlat(o.db)).toBe(0);
    expect((await o.sup.query(`SELECT array_agg(DISTINCT kullanici_ref ORDER BY kullanici_ref) k FROM bildirim WHERE olay_anahtari = $1`, [`karar-gecikme:${k}`])).rows[0].k).toEqual(expect.arrayContaining([o.K.cg, o.K.mfm]));
    // maaş ve masraf satırı ödendi işaretiyle ölçülür
    const mfm = await o.gir('mfm');
    const kal = async (tur: string, vade: string) => (await o.ist('POST', '/api/odeme-takvimi/kalem', mfm, { tur, aciklama: `${tur} ödemesi`, vade })).json().kimlik as string;
    const m1 = await kal('Masraf', '2031-05-07'); const m2 = await kal('Masraf', '2031-05-21'); const ms = await kal('Maaş', '2031-06-02');
    await o.sup.query(`UPDATE odeme_takvimi_kalemi SET odenme_zamani = '2031-05-07T10:00:00+03:00' WHERE kimlik = $1`, [m1]);
    await o.sup.query(`UPDATE odeme_takvimi_kalemi SET odenme_zamani = '2031-05-23T10:00:00+03:00' WHERE kimlik = $1`, [m2]);
    await o.sup.query(`UPDATE odeme_takvimi_kalemi SET odenme_zamani = '2031-06-02T10:00:00+03:00' WHERE kimlik = $1`, [ms]);
    expect(await r('Muhasebe ve Finans Uzmanı', 'Masraf ödeme günü uyumu', '2031-05')).toEqual([1, 2]);
    expect(await r('Muhasebe ve Finans Uzmanı', 'Ücret ödeme zamanlılığı', '2031-05')).toEqual([1, 1]);
  });
});
