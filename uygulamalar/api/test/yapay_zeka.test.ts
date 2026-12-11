import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dosyaOnerileriniImhaEt, kabulEdilenTaslak, maskele, oneriKaydet, RAPOR_TASLAGI, taslakDenetle } from '../src/yapay_zeka.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür', ikm: 'İnsan Kaynakları Müdürü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test127', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Yapay Zekâ Öneri Kaydı (YG-1089 maskeleme, YG-1092, YG-1099, YG-1100, YG-1101, YG-1226)', () => {
  it('kişisel veri, firma adı, kimlik ve tutar maskelenir', () => {
    const m = maskele('Ahmet Yılmaz (ahmet@ornek.com, 0532 111 22 33) Deniz Onarım Ltd. için 12.500,00 EUR; TC 12345678901, IBAN TR12 0006 4000 0011 2345 6789 01', { adlar: ['Ahmet Yılmaz'], firmalar: ['Deniz Onarım Ltd.'] });
    expect(m).not.toMatch(/Ahmet|ahmet@|0532|Deniz Onarım|12\.500|12345678901|TR12/);
    for (const x of ['[KİŞİ]', '[FİRMA]', '[E-POSTA]', '[TELEFON]', '[TUTAR]', '[KİMLİK NO]', '[IBAN]']) expect(m).toContain(x);
  });

  it('taslak kaynakta olmayan ölçüm ya da teminat yorumu içeremez', () => {
    const k = 'Sancak şaft yatağında 0,45 mm boşluk; 12 cıvatadan 3 tanesi gevşek.';
    expect(taslakDenetle('Şaft yatağında 0,45 mm boşluk ölçülmüş, 12 cıvatanın 3 tanesi gevşektir.', k)).toEqual([]);
    expect(taslakDenetle('Boşluk 0,60 mm olup değişim gerekir.', k)[0]).toMatch(/0\.60/);
    expect(taslakDenetle('Hasar sigorta teminatı kapsamındadır.', k)[0]).toMatch(/Teminat/);
  });

  it('öneri yalnız dosyanın Teknik Uzmanınca düzeltilir ve gerekçeyle kabul edilir; denetimden geçmeyen taslak kabul edilemez; kabul edilen taslak rapora yalnız kabul edenle bağlanır', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const kaynak = 'Firma değerlendirmesi: iskele baş bordada 2 adet çatlak, en uzunu 35 cm.';
    const id = await oneriKaydet(o.db, { olusturan: o.K.ds!, bagliTur: 'Firma Teknik Raporu', bagliKayit: d.kimlik, dosya: d.kimlik, konu: RAPOR_TASLAGI, icerik: 'İskele baş bordada 2 adet çatlak tespit edilmiş olup en uzunu 40 cm uzunluğundadır.', kaynak, saglayici: 'Deneme' });
    const tu = await o.gir('tu'); const ds = await o.gir('ds');
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/yz-oneriler`, tu)).json(); expect(l[0].denetim[0]).toMatch(/40/); expect(l[0]).not.toHaveProperty('kaynak_metni');
    expect((await o.ist('POST', `/api/yz-oneri/${id}/duzelt`, ds, { icerik: 'X' })).statusCode).toBe(404); // rapor taslağı Teknik Uzmanındır
    expect((await o.ist('POST', `/api/yz-oneri/${id}/karar`, tu, { karar: 'Kabul', gerekce: 'Uygun' })).statusCode).toBe(409); // YG-1100
    const dz = await o.ist('POST', `/api/yz-oneri/${id}/duzelt`, tu, { icerik: 'İskele baş bordada 2 adet çatlak tespit edilmiş olup en uzunu 35 cm uzunluğundadır.' });
    expect(dz.json().denetim).toEqual([]);
    expect((await o.sup.query(`SELECT count(*)::int n FROM yz_oneri_duzeltme WHERE oneri_ref = $1 AND yapan_ref = $2`, [id, o.K.tu])).rows[0].n).toBe(1); // YG-1099
    expect((await o.ist('POST', `/api/yz-oneri/${id}/karar`, tu, { karar: 'Kabul' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/yz-oneri/${id}/karar`, tu, { karar: 'Kabul', gerekce: 'Ölçümle uyumlu' })).json().karar).toBe('Kabul');
    expect((await o.ist('POST', `/api/yz-oneri/${id}/karar`, tu, { karar: 'Ret', gerekce: 'X' })).statusCode).toBe(409);
    const k = (await o.sup.query(`SELECT karar, karar_veren_ref, karar_zamani IS NOT NULL z, karar_gerekcesi FROM yz_oneri_kaydi WHERE kimlik = $1`, [id])).rows[0];
    expect(k).toEqual({ karar: 'Kabul', karar_veren_ref: o.K.tu, z: true, karar_gerekcesi: 'Ölçümle uyumlu' }); // YG-1092
    expect(await kabulEdilenTaslak(o.db, id, o.K.tu!, d.kimlik)).toContain('35 cm');
    expect(await kabulEdilenTaslak(o.db, id, o.K.ty!, d.kimlik)).toBeNull();
    // YG-1101: taslak iç kayıttır; giden teknik rapor belgesini üreten kod taslak alanını okumaz.
    const bu = readFileSync(new URL('../src/belge_uret.ts', import.meta.url), 'utf-8'); expect(bu).not.toMatch(/yz_taslagi|yz_oneri/);
    // YG-1226: dosya imhasında öneri, kaynak ve düzeltme metinleri imha edilir.
    await dosyaOnerileriniImhaEt(o.db, d.kimlik, 'İmha edildi');
    const im = (await o.sup.query(`SELECT oneri_icerigi, kaynak_metni, imha_zamani IS NOT NULL z FROM yz_oneri_kaydi WHERE kimlik = $1`, [id])).rows[0];
    expect(im).toEqual({ oneri_icerigi: 'İmha edildi', kaynak_metni: '', z: true });
    expect((await o.sup.query(`SELECT count(*)::int n FROM yz_oneri_duzeltme WHERE oneri_ref = $1 AND yeni <> 'İmha edildi'`, [id])).rows[0].n).toBe(0);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/yz-oneriler`, tu)).json()).toEqual([]);
    // YG-1232: dışa aktarım saklanmaz (indirme anında güncel, imha edilmiş veriden üretilir); ayrı arama dizini yoktur; geri yüklemede imha yeniden uygulanır.
    const da = (await o.sup.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'disa_aktarim'`)).rows.map((r) => r.column_name as string);
    expect(da.filter((x) => /icerik|dosya|depo|veri$/.test(x))).toEqual([]);
    expect(typeof (await import('../src/kvkk.js')).imhaYenidenUygula).toBe('function');
  });
});

describe('Ortam ayrımı (YG-1118)', () => {
  it('veritabanı ortamla ve anahtar özetiyle etiketlenir; başka ortam ve anahtarla açılmaz; üretimde göç onaylı bilet ister, deneme hesabı kurulmaz', async () => {
    const { ortamGecerli, ortamDenetle, dagitimOnKontrol, dagitimKaydet } = await import('../src/ortam_ayrimi.js');
    expect(() => ortamGecerli('canli')).toThrow(/geçersiz/);
    await o.sup.query(`DELETE FROM ortam_etiketi`);
    expect(await ortamDenetle(o.sup, 'gelistirme', 'A')).toBe('Etiketsiz');
    await expect(ortamDenetle(o.sup, 'uretim', 'A')).rejects.toThrow(/etiketi yok/);
    const k = await dagitimOnKontrol(o.sup, { ortam: 'test', anahtar: 'A', bekleyenGoc: 0, denemeHesap: true }); expect(k).toMatchObject({ ortam: 'test', ilk: true });
    await dagitimKaydet(o.sup, k, 'A', 0);
    await expect(ortamDenetle(o.sup, 'gelistirme', 'A')).rejects.toThrow(/test ortamına aittir/);
    await expect(ortamDenetle(o.sup, 'test', 'B')).rejects.toThrow(/anahtar/);
    expect(await ortamDenetle(o.sup, 'test', 'A')).toBe('Etiketli');
    await expect(dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'A', bekleyenGoc: 1, denemeHesap: false })).rejects.toThrow(/test ortamına aittir/);
    // Üretim: ilk kurulumdan sonra göç yalnız Onaylandı bilet ile; deneme hesabı kurulmaz ve bulunamaz.
    await o.sup.query(`DELETE FROM ortam_etiketi`);
    await dagitimKaydet(o.sup, await dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'U', bekleyenGoc: 3, denemeHesap: false }), 'U', 3);
    await expect(dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'U', bekleyenGoc: 0, denemeHesap: true })).rejects.toThrow(/deneme hesabı/);
    await expect(dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'U', bekleyenGoc: 1, denemeHesap: false })).rejects.toThrow(/değişiklik biletiyle/);
    const b = (await o.sup.query(`INSERT INTO degisiklik_bileti (bilet_no, konu, gerekce, hazirlayan_ref, durum) VALUES ($1,'Sürüm','Göç',$2,'Onayda') RETURNING kimlik`, [`DB-${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await expect(dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'U', bekleyenGoc: 1, denemeHesap: false, bilet: b })).rejects.toThrow(/değişiklik biletiyle/);
    await o.sup.query(`UPDATE degisiklik_bileti SET durum = 'Onaylandı' WHERE kimlik = $1`, [b]);
    const u = await dagitimOnKontrol(o.sup, { ortam: 'uretim', anahtar: 'U', bekleyenGoc: 1, denemeHesap: false, bilet: b }); expect(u).toMatchObject({ bilet: b, ilk: false });
    await dagitimKaydet(o.sup, u, 'U', 1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM dagitim_kaydi WHERE ortam = 'uretim' AND bilet_ref = $1 AND goc_sayisi = 1`, [b])).rows[0].n).toBe(1);
    const deneme = (await o.sup.query(`SELECT 1 FROM kullanici_hesabi WHERE kullanici_adi LIKE '%@deneme.yatonet.local' LIMIT 1`)).rowCount;
    if (deneme) await expect(ortamDenetle(o.sup, 'uretim', 'U')).rejects.toThrow(/deneme hesabı/); else expect(await ortamDenetle(o.sup, 'uretim', 'U')).toBe('Etiketli');
    await o.sup.query(`DELETE FROM ortam_etiketi`);
    // Açılışta veritabanı hazır değilse beklenir; gerçek uyumsuzluk beklemeden fırlatılır.
    const { veritabaniHazirBekle } = await import('../src/ortam_ayrimi.js'); let n = 0;
    expect(await veritabaniHazirBekle(async () => { if (++n < 3) throw Object.assign(new Error('starting'), { code: '57P03' }); return 'tamam'; }, 10_000)).toBe('tamam');
    await expect(veritabaniHazirBekle(async () => { throw new Error('Bu veritabanı test ortamına aittir'); })).rejects.toThrow(/aittir/);
  });
});

describe('Sağlayıcı bağlantısı (YG-1089, YG-1091, YG-1094, YG-1098, YG-1105)', () => {
  it('sağlayıcı yoksa bağlı değil; varsa maskeli kaynak gider, yanıt öneri olarak kaydedilir; rapor taslağını yalnız Teknik Uzman ister', async () => {
    const { yzUreticiAyarla, YZ_MODEL } = await import('../src/yapay_zeka.js');
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const tu = await o.gir('tu'); const ds = await o.gir('ds');
    await o.sup.query(`UPDATE dosya_tarafi SET kisi_adi_soyadi = 'Mehmet Deniz' WHERE dosya_ref = $1`, [d.kimlik]);
    const k = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Mavi Tersane Ltd.','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-YZ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'KN',$2,$3,'M','K','Aktif',$4) RETURNING kimlik`, [`${d.dosyaNo}-KN09`, d.kimlik, k, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO firma_teknik_raporu (rapor_no, dosya_ref, is_emri_ref, kurulus_ref, inceleme_tarihi, bulgular, onerilen_islemler, tahmini_sure_gun, firma_degerlendirmesi, firma_onayi, giren_ref) VALUES ($1,$2,$3,$4,current_date,'Sancak şaft yatağında 0,45 mm boşluk; Mehmet Deniz bildirdi.','Yatak değişimi; Mavi Tersane Ltd. 1.250,00 EUR',3,'Yatak aşınmış.', now(), $5)`, [`${d.dosyaNo}-FR`, d.kimlik, e, k, o.K.tu]);
    yzUreticiAyarla(null);
    expect((await o.ist('GET', '/api/yz/durum', tu)).json()).toMatchObject({ bagli: false, model: YZ_MODEL });
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yz/rapor-taslagi`, tu, {})).statusCode).toBe(503);
    const giden: string[] = [];
    yzUreticiAyarla(async (sistem, metin) => { giden.push(metin); expect(sistem).toMatch(/Teminat|coverage/); return 'Sancak şaft yatağında 0,45 mm boşluk ölçülmüş olup yatak aşınmıştır.'; });
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yz/rapor-taslagi`, ds, {})).statusCode).toBe(404); // yalnız Teknik Uzman
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/yz/rapor-taslagi`, tu, {}); expect(r.statusCode, r.body).toBe(200);
    expect(giden[0]).not.toMatch(/Mehmet Deniz|Mavi Tersane|1\.250,00/); expect(giden[0]).toContain('[KİŞİ]'); expect(giden[0]).toContain('[FİRMA]'); expect(giden[0]).toContain('[TUTAR]');
    const x = (await o.sup.query(`SELECT oneri_konusu, karar, saglayici, kaynak_metni FROM yz_oneri_kaydi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(x).toMatchObject({ oneri_konusu: 'RP-RAP-002 Değerlendirme Taslağı', karar: null, saglayici: `anthropic:${YZ_MODEL}` }); expect(x.kaynak_metni).toBe(giden[0]);
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/yz-oneriler`, tu)).json(); expect(l.find((z: { kimlik: string }) => z.kimlik === r.json().kimlik).denetim).toEqual([]);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yz/ceviri`, ds, { metin: 'Yatak değişti.', hedef: 'EN' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yz/ceviri`, ds, { metin: 'X', hedef: 'DE' })).statusCode).toBe(400);
    { // CEO 11.12.2026: dosyasız duyuru çevirisi; çeviri metni döner ve öneri olarak kaydedilir
      const c = await o.ist('POST', '/api/yz/ceviri', ds, { metin: 'Ofisimiz pazartesi kapalıdır.', hedef: 'EN' }); expect(c.statusCode, c.body).toBe(200);
      expect(typeof c.json().ceviri).toBe('string'); expect(c.json().ceviri.length).toBeGreaterThan(0);
      expect((await o.ist('POST', '/api/yz/ceviri', ds, { metin: 'X', hedef: 'DE' })).statusCode).toBe(400);
    }
    yzUreticiAyarla(undefined);
  });
});

describe('Keşif notundan işlem kodu önerisi (YG-1104)', () => {
  it('aday işlemler katalogdan süzülür, öneride yalnız aday listesindeki kodlar kalır ve öneri insan kararını bekler', async () => {
    const { yzUreticiAyarla, islemKoduSuz, islemAdaylari } = await import('../src/yapay_zeka.js');
    expect(islemKoduSuz('A-1 - x\nUYDURMA-9 - y\n  B-2 - z\nA-1 - tekrar', [{ kod: 'A-1', ad: 'Bir' }, { kod: 'B-2', ad: 'İki' }])).toBe('A-1 - Bir\nB-2 - İki');
    const ornek = (await o.sup.query(`SELECT kod, ad FROM brans_kodu WHERE duzey = 'İşlem' AND durum = 'Yürürlükte' AND ad ILIKE '%şaft%' ORDER BY kod LIMIT 1`)).rows[0] as { kod: string; ad: string } | undefined;
    expect(ornek, 'işlem kataloğu kurulumda yüklenir').toBeTruthy(); if (!ornek) return;
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    await o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, durum, olusturan_ref, yapilan_islemler) VALUES ($1,'Sınama',now(),now() + interval '1 hour',$2,'Tamamlandı',$2,$3)`, [d.kimlik, o.K.tu, `Şaft yatağında boşluk ölçüldü; ${ornek.ad}`]).catch(async () => {
      await o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, durum, olusturan_ref, yapilan_islemler) VALUES ($1,'Sınama',now(),now() + interval '1 hour',$2,'Tamamlandı',$2,ARRAY[$3])`, [d.kimlik, o.K.tu, `Şaft yatağında boşluk ölçüldü; ${ornek.ad}`]);
    });
    const adaylar = await islemAdaylari(o.db, ornek.ad);
    expect(adaylar.map((x) => x.kod)).toContain(ornek.kod);
    const tu = await o.gir('tu');
    yzUreticiAyarla(null);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/yz/islem-kodu`, tu)).statusCode).toBe(503);
    let giden = '';
    yzUreticiAyarla(async (sistem, metin) => { giden = metin; expect(sistem).toMatch(/Aday işlemler/); return `${ornek.kod} - uygun\nYOK-00.00-I99 - uydurma`; });
    const r = await o.ist('POST', `/api/dosya/${d.kimlik}/yz/islem-kodu`, tu); expect(r.statusCode, r.body).toBe(200);
    expect(giden).toContain(`${ornek.kod} - ${ornek.ad}`);
    const k = (await o.sup.query(`SELECT oneri_konusu, oneri_icerigi, karar, bagli_tur FROM yz_oneri_kaydi WHERE kimlik = $1`, [r.json().kimlik])).rows[0];
    expect(k).toMatchObject({ oneri_konusu: 'İşlem Kodu Önerisi', oneri_icerigi: `${ornek.kod} - ${ornek.ad}`, karar: null, bagli_tur: 'Keşif' });
    yzUreticiAyarla(undefined);
  });
});

describe('Eğitimde kullanmama, sınıflandırma, mükerrer, eksik kontrolü ve sentetik senaryo (YG-1090, YG-1103, YG-1106, YG-1107, YG-1108)', () => {
  it('sağlayıcı eğitim dışı kullanım teyidi olmadan açılmaz', async () => {
    const { egitimDisiTeyit, yzUreticiAyarla } = await import('../src/yapay_zeka.js');
    expect([egitimDisiTeyit({}), egitimDisiTeyit({ YZ_EGITIM_DISI_TEYIT: 'evet' }), egitimDisiTeyit({ YZ_EGITIM_DISI_TEYIT: '2026-12-03' })]).toEqual([null, null, '2026-12-03']);
    const eski = { k: process.env.ANTHROPIC_API_KEY, t: process.env.YZ_EGITIM_DISI_TEYIT };
    yzUreticiAyarla(undefined); process.env.ANTHROPIC_API_KEY = 'sk-deneme'; delete process.env.YZ_EGITIM_DISI_TEYIT;
    const ds = await o.gir('ds');
    expect((await o.ist('GET', '/api/yz/durum', ds)).json()).toMatchObject({ bagli: false, anahtar: true, egitimDisiTeyit: null });
    process.env.YZ_EGITIM_DISI_TEYIT = '2026-12-03';
    expect((await o.ist('GET', '/api/yz/durum', ds)).json()).toMatchObject({ bagli: true, egitimDisiTeyit: '2026-12-03' });
    if (eski.k === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = eski.k;
    if (eski.t === undefined) delete process.env.YZ_EGITIM_DISI_TEYIT; else process.env.YZ_EGITIM_DISI_TEYIT = eski.t;
  });

  it('süzgeçler yalnız listedeki değerleri bırakır; senaryo biçimi denetlenir', async () => {
    const { siniflandirmaSuz, adaySuz, senaryoDenetle } = await import('../src/yapay_zeka.js');
    expect(siniflandirmaSuz('Tür: Fatura\nBilgi sınıfı: Gizli', ['Fatura'], ['Gizli', 'Kritik'])).toBe('Tür: Fatura\nBilgi sınıfı: Gizli');
    expect(siniflandirmaSuz('Tür: Uydurma\nBilgi sınıfı: Çok Gizli', ['Fatura'], ['Gizli'])).toBe('');
    expect(adaySuz('- T-1 - aynı yat\nT-9 - yok\nT-1 - tekrar\nT-2: aynı konum', ['T-1', 'T-2'])).toBe('T-1 - aynı yat\nT-2: aynı konum');
    const adim = (n: number) => ({ durum: `D${n}`, soru: `S${n}`, aciklama: `A${n}`, puan: 20, secenekler: [{ metin: 'Doğru', dogru: true }, { metin: 'Yanlış', durdurur: 'Durdu' }] });
    const iyi = senaryoDenetle(`Açıklama {"ad":"Ad","ozet":"Özet","dosya":{"yat":"Eğitim Yatı","olay":"Olay"},"adimlar":[${[1, 2, 3].map((n) => JSON.stringify(adim(n))).join(',')}]} son`, 'Dosya Sorumlusu');
    expect(JSON.parse(iyi).adimlar.map((x: { rol: string }) => x.rol)).toEqual(['Dosya Sorumlusu', 'Dosya Sorumlusu', 'Dosya Sorumlusu']);
    expect(senaryoDenetle(JSON.stringify({ ad: 'A', ozet: 'Ö', adimlar: [adim(1)] }), 'X')).toBe('');
    expect(senaryoDenetle('geçersiz', 'X')).toBe('');
  });

  it('belge sınıflandırma, mükerrer aday ve eksik kontrol önerileri insan kararını bekler; senaryo kabulü pasif taslak ekler', async () => {
    const { yzUreticiAyarla, BELGE_SINIF, MUKERRER, EKSIK_KONTROL } = await import('../src/yapay_zeka.js');
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik); const ds = await o.gir('ds');
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('fatura_2026.pdf','Fatura','Gizli','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    const giden: string[] = [];
    yzUreticiAyarla(async (sistem, metin) => {
      giden.push(metin);
      if (sistem.includes('belge türünü')) return 'Tür: Fatura\nBilgi sınıfı: Gizli';
      if (sistem.includes('mükerrer')) return `${metin.match(/\n(T[\w-]+|[A-Z]+-\d{4}-\d{2}-\d{4}) \|/)?.[1] ?? 'YOK'} - aynı telefon\nUYDURMA-1 - x`;
      if (sistem.includes('kurgusal')) return JSON.stringify({ ad: 'Gece Acil Çağrısı', ozet: 'Kurgusal', dosya: { yat: 'Eğitim Yatı Gece', olay: 'Su alma' }, adimlar: [1, 2, 3].map((n) => ({ durum: `Durum ${n}`, soru: `Soru ${n}`, aciklama: `Açıklama ${n}`, puan: 20, secenekler: [{ metin: 'Doğru', dogru: true }, { metin: 'Yanlış' }] })) });
      return '- Hasar fotoğrafı yok\n- Keşif ölçümü yok';
    });
    const s = await o.ist('POST', `/api/belge/${be}/yz/siniflandir`, ds, {}); expect(s.statusCode, s.body).toBe(200);
    expect(giden.at(-1)).toContain('Belge adı: fatura_2026.pdf'); expect(giden.at(-1)).not.toContain('%PDF');
    expect((await o.sup.query(`SELECT oneri_konusu, oneri_icerigi, karar FROM yz_oneri_kaydi WHERE kimlik = $1`, [s.json().kimlik])).rows[0]).toEqual({ oneri_konusu: BELGE_SINIF, oneri_icerigi: 'Tür: Fatura\nBilgi sınıfı: Gizli', karar: null });
    const e = await o.ist('POST', `/api/dosya/${d.kimlik}/yz/eksik-kontrol`, ds, {}); expect(e.statusCode, e.body).toBe(200);
    expect((await o.sup.query(`SELECT oneri_konusu FROM yz_oneri_kaydi WHERE kimlik = $1`, [e.json().kimlik])).rows[0].oneri_konusu).toBe(EKSIK_KONTROL);
    const d2 = await o.dosyaAc();
    const t2 = (await o.sup.query(`SELECT talep_ref FROM dosya WHERE kimlik = $1`, [d2.kimlik])).rows[0].talep_ref;
    const m = await o.ist('POST', `/api/ihbar/${t2}/yz/mukerrer`, ds, {}); expect(m.statusCode, m.body).toBe(200);
    expect(giden.at(-1)).not.toMatch(/Yat \S+ \d+/); expect(giden.at(-1)).toContain('Yat-A');
    const mk = (await o.sup.query(`SELECT oneri_konusu, oneri_icerigi, dosya_ref FROM yz_oneri_kaydi WHERE kimlik = $1`, [m.json().kimlik])).rows[0];
    expect(mk.oneri_konusu).toBe(MUKERRER); expect(mk.dosya_ref).toBeNull(); expect(mk.oneri_icerigi).not.toContain('UYDURMA');
    expect((await o.ist('GET', `/api/ihbar/${t2}/yz-oneriler`, ds)).json().map((x: { kimlik: string }) => x.kimlik)).toContain(m.json().kimlik);
    expect((await o.ist('POST', `/api/yz-oneri/${m.json().kimlik}/karar`, ds, { karar: 'Ret', gerekce: 'Ayrı olay' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/ihbar/${t2}/yz/mukerrer`, await o.gir('tu'), {})).statusCode).toBe(404);
    const ik = await o.gir('ikm');
    expect((await o.ist('POST', '/api/egitim/yz/senaryo', ds, { konu: 'Gece', rol: 'Dosya Sorumlusu' })).statusCode).toBe(404);
    const sn = await o.ist('POST', '/api/egitim/yz/senaryo', ik, { konu: 'Gece acil çağrısı', rol: 'Dosya Sorumlusu' }); expect(sn.statusCode, sn.body).toBe(200);
    const k = await o.ist('POST', `/api/egitim/yz/senaryo/${sn.json().kimlik}/karar`, ik, { karar: 'Kabul', gerekce: 'Uygun' }); expect(k.statusCode, k.body).toBe(200);
    expect((await o.sup.query(`SELECT ad, aktif, jsonb_array_length(adimlar) n FROM egitim_senaryosu WHERE kod = $1`, [k.json().senaryo])).rows[0]).toEqual({ ad: 'Gece Acil Çağrısı', aktif: false, n: 3 });
    yzUreticiAyarla(undefined);
  });
});
