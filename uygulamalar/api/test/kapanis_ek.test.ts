import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kapanisKodu, kapanisSonrasiIsle, tekneCekim } from '../src/kapanis_ek.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', kk: 'Kalite Uzmanı', kk2: 'Kalite Uzmanı', km: 'Hukuk, Risk ve Uyum Direktörü', oy: 'Operasyon Müdürü', omy: 'Operasyon Müdürü', tod: 'Teknik ve Operasyon Direktörü', sgk: 'Paydaş Yönetimi Uzmanı' }; // R01: km = eski Kalite Müdürü onayı (Direktör)
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test74', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

const kapat = async (cikis = 'Teknik Kapalı', neden: string | null = null) => {
  const d = await o.dosyaAc({}, {}); await o.sup.query(`UPDATE dosya SET statu = $2, kapanma_nedeni = $3 WHERE kimlik = $1`, [d.kimlik, cikis, neden]);
  const bo = (await o.sup.query(`SELECT column_name c FROM information_schema.columns WHERE table_name = 'kapanis_kontrolu' AND is_nullable = 'NO' AND column_default IS NULL AND data_type = 'boolean'`)).rows.map((r) => r.c as string);
  await o.sup.query(`INSERT INTO kapanis_kontrolu (dosya_ref, hazirlayan_ref, cikis_statusu, kapanma_nedeni, durum, kapanis_zamani${bo.map((b) => `, ${b}`).join('')}) VALUES ($1,$2,$3,$4,'Onaylandı',now()${bo.map(() => ', true').join('')})`, [d.kimlik, o.K.ds, cikis, neden]);
  return d.kimlik as string;
};

describe('kapanış bildirimi (YG-1475, K-208)', () => {
  it('kod seçimi: hasar, planlı, özel kapanış, vefat', () => {
    const G = { cikis: 'Teknik Kapalı', neden: null, vefat: false, sigortali: false, oncelik: 'Normal' };
    expect(kapanisKodu(G)).toBe('BLD-16'); expect(kapanisKodu({ ...G, oncelik: 'Planlı' })).toBe('BLD-16P'); expect(kapanisKodu({ ...G, oncelik: 'Planlı', sigortali: true })).toBe('BLD-16');
    expect(kapanisKodu({ ...G, cikis: 'Kapalı', neden: 'Hükmi Tam Ziya (onarım ekonomik değil)' })).toBe('BLD-43'); expect(kapanisKodu({ ...G, cikis: 'Kapalı', neden: 'Tam Ziya (yat fiziken yok)' })).toBe('BLD-44');
    expect(kapanisKodu({ ...G, cikis: 'Kapalı', neden: 'Tamamlandı' })).toBeNull(); expect(kapanisKodu({ ...G, vefat: true })).toBeNull();
    expect(tekneCekim('Yelkenli Yat').yi).toBe('yelkenlinizi'); expect(tekneCekim('Gulet').yi).toBe('teknenizi');
  });
  it('her kapanışta bir kez gider; metin onaylı şablondan dolar', async () => {
    const a = await kapat(); const b = await kapat('Kapalı', 'Tam Ziya (yat fiziken yok)');
    const l = await kapanisSonrasiIsle(o.db, 'http://x'); expect(l).toContainEqual({ dosya: a, kod: 'BLD-16' }); expect(l).toContainEqual({ dosya: b, kod: 'BLD-44' });
    expect((await kapanisSonrasiIsle(o.db, 'http://x')).length).toBe(0);
  });
});

describe('dosya performans değerlendirmesi (YG-785, YG-786)', () => {
  it('atanan Kalite Uzmanı değerlendirir; A sınıfı dosyada Hukuk, Risk ve Uyum Direktörü onaylar (KLT-3); iade edilince düzeltilir', async () => {
    const d = await kapat(); await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$3)`, [d, o.K.kk, o.K.opm]);
    { const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'A Sınıfı Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-KA${Date.now()}`, o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, kabul_sinifi) VALUES ($1,'ON',$2,$3,'M','K','Tamamlandı',$4,'A')`, [`KA-${Date.now()}`, d, f, o.K.ds]); } // KLT-3: Direktör onayı A sınıfı dosyada aranır
    await o.sup.query(`UPDATE dosya SET teslim_tarihi = current_date, tahmini_teslim_tarihi = current_date - 1 WHERE kimlik = $1`, [d]); // F4: sapma (teslim gecikmesi) olduğundan değerlendirme Kalite Uzmanına düşer
    await kapanisSonrasiIsle(o.db, 'http://x'); expect((await o.kart('Dosya Performans Değerlendirmesi', d)).sahip_kullanici_ref).toBe(o.K.kk);
    const u = `/api/dosya/${d}/performans`; const G = { sapma: 'Yok', bulgular: 'Bulgu yok', etki: 'Yok' }; const kk = await o.gir('kk');
    expect((await o.ist('POST', u, await o.gir('kk2'), G)).statusCode).toBe(404);
    expect((await o.ist('POST', u, kk, { sapma: 'X' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, kk, G)).statusCode).toBe(200); expect((await o.ist('POST', u, kk, G)).statusCode).toBe(409);
    expect((await o.kart('Dosya Performans Değerlendirmesi', d)).durum).toBe('Tamamlandı');
    expect((await o.karar((await o.kart('Dosya Performans Onayı', d)).kimlik, 'km', 'Gerekçeyle İade Et', 'Eksik')).statusCode).toBe(200);
    expect(await o.kart('Dosya Performans Değerlendirmesi', d)).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.kk }); // T3-235: iadede hazırlayana görev
    expect((await o.ist('POST', u, kk, { ...G, sapma: 'Düzeltildi' })).statusCode).toBe(200);
    expect((await o.kart('Dosya Performans Değerlendirmesi', d)).durum).toBe('Tamamlandı');
    const son = (await o.sup.query(`SELECT kimlik FROM is_karti WHERE tur = 'Dosya Performans Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d])).rows[0].kimlik;
    expect((await o.karar(son, 'km', 'Onayla')).statusCode).toBe(200);
    const v = (await o.ist('GET', u, kk)).json(); expect(v.kayit).toMatchObject({ durum: 'Onaylandı', sapma_nedeni: 'Düzeltildi' }); expect(v.ilkSeferde).toEqual({ n: 0, k: 0 });
    expect((await o.ist('GET', '/api/personel-karne?donem=' + new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7), kk)).json().satirlar.some((x: { gosterge: string }) => x.gosterge === 'FR-KLT-011 tamamlama')).toBe(false); // R01: Kalite Uzmanı karnesi kart 12 göstergeleriyle yenilendi (FR-KLT-011 tamamlama ağırlığı 0)
    { // KLT-3 (R01): A sınıfı iş veya Kritik uygunsuzluk yoksa Direktör onay kartı açılmaz; değerlendirme kaydıyla onaylanmış sayılır.
      const d0 = await kapat(); await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Kalite Uzmanı',$3)`, [d0, o.K.kk, o.K.opm]);
      await o.sup.query(`UPDATE dosya SET teslim_tarihi = current_date, tahmini_teslim_tarihi = current_date - 1 WHERE kimlik = $1`, [d0]); // F4: sapma var; Kalite Uzmanı değerlendirir
      await kapanisSonrasiIsle(o.db, 'http://x');
      expect((await o.ist('POST', `/api/dosya/${d0}/performans`, kk, G)).statusCode).toBe(200);
      expect(await o.kart('Dosya Performans Onayı', d0)).toBeUndefined();
      expect((await o.sup.query(`SELECT durum FROM dosya_performans WHERE dosya_ref = $1`, [d0])).rows[0].durum).toBe('Onaylandı'); }
  });
});

describe('Nihai Kapanış Özeti (YG-1541)', () => {
  // R01: Operasyon Yöneticisi ve Müdür Yardımcısı kademeleri kalktı; özet tek kademede Operasyon Müdürü onayıyla çıkar.
  const zincir = async (d: string) => { const k = (await o.kart('Nihai Kapanış Özeti', d)).kimlik as string; expect(await o.zincirYurut(k)).toEqual(['Operasyon Müdürü']); };
  const uretim = async (d: string) => (await o.sup.query(`SELECT gonder FROM belge_uretim WHERE tur = 'Nihai Kapanış Özeti' AND nesne = $1`, [d])).rows[0];
  it('onaysız üretilmez; Operasyon Müdürü onaylar (R01); sigortasız dosyada yalnız özet üretilir', async () => {
    const d = await kapat(); await kapanisSonrasiIsle(o.db, 'http://x'); expect(await uretim(d)).toBeUndefined();
    await zincir(d); expect((await o.sup.query(`SELECT durum FROM nihai_kapanis_ozeti WHERE dosya_ref = $1`, [d])).rows[0].durum).toBe('Onaylandı');
    expect((await uretim(d)).gonder).toBeNull();
    const { kapanisOzetiTanim } = await import('../src/belge_uret.js'); const v = await kapanisOzetiTanim(o.db, d);
    expect(v.t.kod).toBe('RP-RAP-004'); expect(v.t.onay?.rol).toBe('Operasyon Müdürü');
  });
  it('sigortalı dosyada BLD-77 ikili teyitten sonra özet ekiyle gider', async () => {
    const d = await kapat(); await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2, dosya_niteligi = 'Sigorta bağlantılı', musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d, o.K.ds]);
    const t = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, eposta, olusturan_ref) VALUES ($1,'Sigorta Şirketi','Sg','hasar@sigorta.local',$2) RETURNING kimlik`, [d, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, sigorta_hasar_dosya_no, sigorta_taraf_ref, olusturan_ref) VALUES ($1,'Sg','H-5',$2,$3)`, [d, t, o.K.ds]);
    await kapanisSonrasiIsle(o.db, 'http://x'); await zincir(d); expect(await uretim(d)).toBeUndefined();
    const g = (await o.sup.query(`SELECT kimlik, metin FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1`, [d])).rows[0]; expect(g.metin).toContain('H-5');
    const ds = await o.gir('ds'); const u = `/api/sigorta-gonderim/${g.kimlik}/teyit`;
    expect((await o.ist('POST', u, ds, { adim: 1 })).statusCode).toBe(200); const r = await o.ist('POST', u, ds, { adim: 2 }); expect(r.statusCode, r.body).toBe(200);
    expect((await uretim(d)).gonder).toMatchObject({ eposta: 'hasar@sigorta.local', sigortaTeyitli: true });
    expect((await o.ist('GET', '/api/personel-karne?donem=' + new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7), ds)).statusCode).toBe(200);
  });
  it('KAP-K1: sigortanın e-posta adresi yok, portal kullanıcısı varsa özet portaldan gider ve teyit kartı açılır; ikisi de yoksa hazırlanmaz', async () => {
    await o.sup.query(`UPDATE sistem_parametresi SET deger = 0 WHERE kod = 'sigorta_teyit_bekleme_sn'`);
    await o.sup.query(`INSERT INTO sigorta_kullanici (kullanici_ref, sigortaci_adi) VALUES ($1, 'Portal Sigorta') ON CONFLICT (kullanici_ref) DO UPDATE SET sigortaci_adi = EXCLUDED.sigortaci_adi`, [o.K.sgk!]);
    const sigortali = async (sigortaci: string) => {
      const d = await kapat(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2, dosya_niteligi = 'Sigorta bağlantılı', musteri_turu = 'Sigorta Şirketi' WHERE kimlik = $1`, [d, o.K.ds!]);
      await o.sup.query(`INSERT INTO dosya_sigorta_kaydi (dosya_ref, sigortaci_adi, sigorta_hasar_dosya_no, olusturan_ref) VALUES ($1,$2,'H-7',$3)`, [d, sigortaci, o.K.ds!]);
      await kapanisSonrasiIsle(o.db, 'http://x'); await zincir(d); return d;
    };
    const d = await sigortali('Portal Sigorta');
    const g = (await o.sup.query(`SELECT kimlik, alici, metin FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1`, [d])).rows[0];
    expect(g.alici).toBeNull(); expect(g.metin).toContain('H-7'); expect(await uretim(d)).toBeUndefined();
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Dış Gönderim Teyidi' AND nesne_kimligi = $1`, [g.kimlik])).rows[0]?.durum).toBe('Bekliyor');
    const ds = await o.gir('ds'); const l = (await o.ist('GET', `/api/sigorta-gonderim?dosya=${d}`, ds)).json(); expect(l[0].alici).toBe('Sigorta Portalı');
    const u = `/api/sigorta-gonderim/${g.kimlik}/teyit`;
    expect((await o.ist('POST', u, ds, { adim: 1 })).statusCode).toBe(200); const r = await o.ist('POST', u, ds, { adim: 2 }); expect(r.statusCode, r.body).toBe(200);
    expect((await uretim(d)).gonder).toBeNull();
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.sgk!, `kapanis-ozeti-portal:${d}`])).rows[0].n).toBe(1);
    const v = await o.ist('GET', `/api/sigorta/dosya/${d}`, await o.gir('sgk')); expect(v.statusCode, v.body).toBe(200); expect(v.json()).toHaveProperty('kapanisOzeti', null); // PDF kuyruğu işleyince bağlantı açılır
    // Ne e-posta ne portal kullanıcısı: sigortaya hazırlanmaz, yalnız özet üretilir.
    const d2 = await sigortali('Portalsız Sigorta');
    expect((await o.sup.query(`SELECT 1 FROM sigorta_gonderim WHERE tur = 'Kapanış E-postası' AND nesne_kimligi = $1`, [d2])).rowCount).toBe(0);
    expect((await uretim(d2)).gonder).toBeNull();
  });
});
