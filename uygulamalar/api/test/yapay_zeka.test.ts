import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dosyaOnerileriniImhaEt, kabulEdilenTaslak, maskele, oneriKaydet, RAPOR_TASLAGI, taslakDenetle } from '../src/yapay_zeka.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Yöneticisi', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Yönetici', tm: 'Teknik Müdür' };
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
  });
});
