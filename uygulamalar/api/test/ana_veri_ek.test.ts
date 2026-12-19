import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { katalogDurumu } from '../src/ana_veri_ek.js';
import { ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

const KADRO = { sic: 'Paydaş Yönetimi Uzmanı', tu: 'Teknik Uzman', ds: 'Dosya Sorumlusu' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test108', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('ana veri kalemleri (YG-1266, 1532, 1533, 1535)', () => {
  it('GEO-1, GEO-2: konum il, ilçe, belde ve tesis adından bulunur; elle düzeltilen konum otomatik doldurmayla değişmez', async () => {
    const { konumBul } = await import('../src/ana_konum.js');
    expect(konumBul({ il: 'Muğla', ilce: 'Marmaris', belde: 'Marmaris Merkez', ad: 'Netsel Marmaris Marina ve Albatros Marina' })).toMatchObject({ kaynak: 'Otomatik: Kıyı Tesisi', eslesen: expect.stringContaining('Netsel') });
    expect(konumBul({ il: 'Muğla', ilce: 'Bodrum', belde: 'Turgutreis', ad: 'D-Marin Turgutreis' })).toMatchObject({ kaynak: 'Otomatik: Belde', eslesen: expect.stringContaining('Turgutreis') }); // zincir adı başka ilçedeki tesise gitmez
    expect(konumBul({ il: 'Çanakkale', ilce: 'Bozcaada' })?.kaynak).toBe('Otomatik: İlçe Merkezi');
    expect(konumBul({ il: 'İzmir', ilce: 'Dikili', belde: 'Dikili' })).toMatchObject({ eslesen: 'Dikili, Dikili, İzmir' }); // GeoNames il adı 'İzmir Province'
    expect(konumBul({ adres: 'Kemaliye Mah. Atatürk Cad. Karataş Adana' })).toMatchObject({ eslesen: expect.stringContaining('Karataş') });
    expect(konumBul({ il: 'Yokil' })).toBeNull();
    const n = (await o.sup.query(`INSERT INTO baglama_noktasi (nokta_no, tur, il, ilce, belde, ad) VALUES (99050,'Marina','Muğla','Marmaris','Orhaniye','Martı Marina') RETURNING kimlik`)).rows[0].kimlik;
    const sic = await o.gir('sic');
    const r = await o.ist('POST', '/api/konum/otomatik-doldur', sic, {}); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT konum_kaynagi, enlem IS NOT NULL dolu FROM baglama_noktasi WHERE kimlik = $1`, [n])).rows[0]).toEqual({ konum_kaynagi: 'Otomatik: Belde', dolu: true });
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/konum`, sic, { enlem: 50, boylam: 28 })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/konum`, sic, { enlem: 36.7601, boylam: 28.1402 })).statusCode).toBe(200);
    await o.ist('POST', '/api/konum/otomatik-doldur', sic, {});
    expect((await o.sup.query(`SELECT konum_kaynagi, enlem::float8 enlem FROM baglama_noktasi WHERE kimlik = $1`, [n])).rows[0]).toEqual({ konum_kaynagi: 'Elle (Harita)', enlem: 36.7601 });
    expect((await o.ist('GET', '/api/konum/bul?il=Muğla&ilce=Bodrum&belde=Yalıkavak', sic)).json().konum.kaynak).toMatch(/^Otomatik:/);
    expect((await o.ist('POST', '/api/konum/otomatik-doldur', await o.gir('ds'), {})).statusCode).toBe(403);
  });
  it('katalog durumu kendiliğinden hesaplanır', () => {
    expect(katalogDurumu(true, true)).toBe('Tamam'); expect(katalogDurumu(false, true)).toBe('Fotoğraf eksik'); expect(katalogDurumu(true, false)).toBe('Teknik eksik'); expect(katalogDurumu(false, false)).toBe('Fotoğraf ve teknik eksik');
  });
  it('bağlama noktası teyidinde koordinat ve mükerrer kararı aranır', async () => {
    const n = (await o.sup.query(`INSERT INTO baglama_noktasi (nokta_no, tur, il, ad, mukerrer_grubu, mukerrer_karari, uyari) VALUES (99001,'Marina','Muğla','Test Marina','G1','Karar bekliyor','Göl kıyısı') RETURNING kimlik`)).rows[0].kimlik;
    const sic = await o.gir('sic'); const bugun = istanbulBugun();
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/teyit`, sic, { teyitDurumu: 'Teyit edildi', sonTeyit: bugun, enlem: 50, boylam: 28 })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/teyit`, sic, { teyitDurumu: 'Teyit edildi', sonTeyit: bugun, enlem: 37.03, boylam: 27.43 })).statusCode).toBe(409);
    await o.sup.query(`UPDATE baglama_noktasi SET mukerrer_karari = 'Ayrı Kayıt' WHERE kimlik = $1`, [n]);
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/teyit`, sic, { teyitDurumu: 'Teyit edildi', sonTeyit: bugun, enlem: 37.03, boylam: 27.43 })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/baglama-noktasi/${n}/teyit`, await o.gir('ds'), { teyitDurumu: 'Teyit edildi', sonTeyit: bugun })).statusCode).toBe(404);
  });
  it('model referansı yalnız LGM; Teknik Uzman keşif bilgisini işler, durum güncellenir; branş önerisi kartela adlarından', async () => {
    const d = await o.dosyaAc();
    const m = (await o.sup.query(`INSERT INTO yat_marka_model (marka_kodu, marka, model, tekne_turu, govde_malzemesi, tahrik_turu, fotograf, teknik_veri, durum, kaynak) VALUES ('TST','Test Marka','Model X','Motoryat','Fiber','2 × dizel 300 hp','Yok','Yok','Fotoğraf ve teknik eksik','LGM-2026-012') RETURNING kimlik`)).rows[0].kimlik;
    await o.sup.query(`UPDATE yat SET marka_model_ref = $2 WHERE kimlik = (SELECT yat_ref FROM dosya WHERE kimlik = $1)`, [d.kimlik, m]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$2)`, [d.kimlik, o.K.tu]);
    const tu = await o.gir('tu');
    const r = (await o.ist('GET', `/api/dosya/${d.kimlik}/katalog-referansi`, tu)).json();
    expect(r.model.model).toBe('Model X'); expect(r.teknik).toBe(true);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/katalog-bilgisi`, tu, { kaynak: 'Ruhsat / plaka' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/katalog-bilgisi`, tu, { kaynak: 'Ruhsat / plaka', teknikBilgi: 'Boy 14,2 m; 2 × 300 hp' })).json().durum).toBe('Fotoğraf eksik');
    expect((await o.sup.query(`SELECT bilgi_kaynagi, teknik_veri FROM yat_marka_model WHERE kimlik = $1`, [m])).rows[0]).toEqual({ bilgi_kaynagi: 'Ruhsat / plaka', teknik_veri: 'Var' });
  });
  it('marka-model listesi yenilenir, kod tekil, aktarım raporu dosyayla karşılaştırılır (YG1526-AKTARIM)', async () => {
    const { markaModelYenile, MARKA_MODEL_SUTUNLARI } = await import('../src/marka_model.js');
    const h = MARKA_MODEL_SUTUNLARI.join('\t'); const s = (kod: string, marka: string, model: string, durum = 'Tamam') => [kod, marka, model, 'Hayır', '', '', 'Motoryat', '12,50', 'Fiber', '', 'Var', 'Var', durum].join('\t');
    const yapan = (await o.sup.query(`SELECT kimlik FROM kullanici_hesabi LIMIT 1`)).rows[0].kimlik;
    const r1 = await markaModelYenile(o.db, { dosyaAdi: 'liste1.tsv', metin: [h, s('MRK-9901', 'Aktarım Marka', 'A1'), s('MRK-9901', 'Aktarım Marka', 'A2', 'Fotoğraf ve teknik eksik')].join('\n'), yapan });
    expect(r1).toMatchObject({ sonuc: 'Uyumlu', eklenen: 2, dosya_satir: 2, aktarilan_satir: 2, dosya_marka: 1 });
    const r2 = await markaModelYenile(o.db, { dosyaAdi: 'liste2.tsv', metin: [h, s('MRK-9902', 'AKTARIM MARKA', 'A1')].join('\n'), yapan });
    expect(r2).toMatchObject({ sonuc: 'Uyumlu', guncellenen: 1, kod_degisen_marka: 1 });
    expect((await o.sup.query(`SELECT DISTINCT marka_kodu FROM yat_marka_model WHERE lower(marka) = 'aktarım marka'`)).rows).toEqual([{ marka_kodu: 'MRK-9902' }]); // listede olmayan A2 de yeni kodu alır
    const r3 = await markaModelYenile(o.db, { dosyaAdi: 'liste3.tsv', metin: [h, s('MRK-9902', 'Başka Marka', 'B1')].join('\n'), yapan });
    expect(r3).toMatchObject({ sonuc: 'Hatalı' }); expect((r3 as { hata: string }).hata).toContain('birden fazla');
    expect((await o.sup.query(`SELECT count(*)::int n FROM yat_marka_model WHERE lower(marka) = 'başka marka'`)).rows[0].n).toBe(0);
    expect((await markaModelYenile(o.db, { dosyaAdi: 'x.tsv', metin: 'a\tb', yapan })).hata).toContain('sütunları');
    expect((await o.sup.query(`SELECT sonuc FROM marka_model_aktarimi ORDER BY zaman`)).rows.map((x) => x.sonuc)).toEqual(['Uyumlu', 'Uyumlu', 'Hatalı']);
  });
});
