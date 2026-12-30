import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aracAlanlari } from '../src/form_katalogu.js';
import { teklifMaddeleri } from '../src/teklif_madde.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test114', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Ek II tamamlama (YG-632, YG-633, YG-666, YG-709)', () => {
  it('her etkin aracın sistem karşılığı ve sözlük alanı vardır', async () => {
    const k = (await o.sup.query(`SELECT kod, ad, sistem_karsiligi FROM form_katalogu WHERE durum <> 'İptal'`)).rows;
    expect(k.filter((x) => !x.sistem_karsiligi).map((x) => x.kod)).toEqual([]);
    expect(k.filter((x) => !x.kod.startsWith('PR-') && !aracAlanlari(x.kod, x.ad).length).map((x) => x.kod)).toEqual([]);
  });
  it('sözlükten üretilen form: liste ve zorunluluk doğrulanır, kayıt no ve sürüm taşır, onaylayan yoksa gönderimle onaylanır', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const ds = await o.gir('ds');
    expect((await o.ist('GET', '/api/form-genel', ds)).json().map((x: { kod: string }) => x.kod)).toContain('FR-MLZ-005');
    const t = (await o.ist('GET', `/api/form/FR-MLZ-005/tanim?dosya=${d.kimlik}`, ds)).json();
    const ht = t.alanlar.find((a: { teknik: string }) => a.teknik === 'hareket_turu'); expect(ht.secenekler.length).toBeGreaterThan(0);
    const V = { hareket_turu: ht.secenekler[0].id, yer_statu: 'Depo A', koruma: 'Kuru', omur: '12 ay', parti_stok: 'P-1', cikis_iade: 'Yok' };
    expect((await o.ist('POST', '/api/form-kaydi', ds, { kod: 'FR-MLZ-005', dosya: d.kimlik, veriler: { ...V, koruma: '' } })).json().hata).toMatch(/Koruma zorunludur/);
    expect((await o.ist('POST', '/api/form-kaydi', ds, { kod: 'FR-MLZ-005', dosya: d.kimlik, veriler: { ...V, hareket_turu: 'Uydurma' } })).statusCode).toBe(400);
    const r = (await o.ist('POST', '/api/form-kaydi', ds, { kod: 'FR-MLZ-005', dosya: d.kimlik, veriler: V })).json();
    expect(r.kayit_no).toBe(`${d.dosyaNo}-FR-MLZ-005-01`);
    expect((await o.ist('POST', `/api/form-kaydi/${r.kimlik}/gonder`, ds, {})).json().durum).toBe('Onaylı');
    expect((await o.sup.query(`SELECT onaylayan_ref, onay_zamani IS NOT NULL z FROM form_kaydi WHERE kimlik = $1`, [r.kimlik])).rows[0]).toEqual({ onaylayan_ref: o.K.ds, z: true }); // YG-282
    { // YG-282: sonuç Uygun Değil ise uygunsuzluk bağı zorunlu
      const { formDogrula } = await import('../src/genel_form.js');
      const al = [{ teknik: 'sonuc', alan: 'Sonuç', tip: 'Liste (tek seçim)', zorunlu: true, kosul: null, aciklama: '', secenekler: [{ id: 'Uygun', etiket: 'Uygun' }, { id: 'Uygun Değil', etiket: 'Uygun Değil' }] }, { teknik: 'uygunsuzluk', alan: 'Uygunsuzluk', tip: 'Referans', zorunlu: false, kosul: 'Koşullu: sonuç Uygun Değil ise zorunlu', aciklama: '' }];
      expect(formDogrula(al as any, { sonuc: 'Uygun Değil' })).toEqual({ hata: 'Uygunsuzluk zorunludur (sonuç Uygun Değil).' });
      expect(formDogrula(al as any, { sonuc: 'Uygun' })).toEqual({ veri: { sonuc: 'Uygun' } });
    }
    expect((await o.ist('POST', `/api/form-kaydi/${r.kimlik}`, ds, { veriler: V })).statusCode).toBe(409);
    { // YG-665, YG-667: form kaydı ortak A4 şablonla, kutu düzeninde, iç kayıt olarak PDF
      const { formPdfTanimi } = await import('../src/genel_form.js');
      const tn = (await formPdfTanimi(o.db, r.kimlik))!;
      expect(tn).toMatchObject({ kod: 'FR-MLZ-005', no: r.kayit_no, dosyaNo: d.dosyaNo, icKayit: true, surum: 'R1' }); expect(tn.onay?.kanal).toBe('YATONET 360');
      const al = (tn.bolumler[0] as { alanlar: { et: string; deger: string }[] }).alanlar;
      expect(al.find((x) => x.deger === 'Depo A')).toBeTruthy(); expect(al.find((x) => x.deger === ht.secenekler[0].etiket)).toBeTruthy();
      const pdf = await o.ist('GET', `/api/form-kaydi/${r.kimlik}/pdf`, ds); expect(pdf.statusCode, pdf.body.slice(0, 200)).toBe(200);
      expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
      expect((await o.ist('GET', `/api/form-kaydi/00000000-0000-0000-0000-000000000000/pdf`, ds)).statusCode).toBe(404);
    }
  });
  it('onaylayanlı form kontrole gider; taslak araç seçilemez; boş şablon üretilir', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const oy = await o.gir('oy');
    const t = (await o.ist('GET', `/api/form/FR-UYG-006/tanim?dosya=${d.kimlik}`, oy)).json();
    const v = Object.fromEntries(t.alanlar.filter((a: { zorunlu: boolean }) => a.zorunlu).map((a: { teknik: string; secenekler?: { id: string }[] }) => [a.teknik, a.secenekler?.[0]?.id ?? 'Yazıldı']));
    const r = (await o.ist('POST', '/api/form-kaydi', oy, { kod: 'FR-UYG-006', dosya: d.kimlik, veriler: v })).json();
    const g = (await o.ist('POST', `/api/form-kaydi/${r.kimlik}/gonder`, oy, {})).json(); expect(g).toMatchObject({ durum: 'Kontrolde', gonderilecek: 'Operasyon Müdürü' });
    expect((await o.kart('Form Onayı', r.kimlik)).durum).toBe('Bekliyor');
    await o.sup.query(`UPDATE form_katalogu SET durum = 'Taslak' WHERE kod = 'FR-MLZ-001'`);
    expect((await o.ist('POST', '/api/form-kaydi', oy, { kod: 'FR-MLZ-001', dosya: d.kimlik, veriler: {} })).statusCode).toBe(409);
    const p = await o.ist('GET', '/api/form-katalogu/FR-ONR-003/bos.pdf', oy); expect(p.statusCode).toBe(200); expect(p.headers['content-type']).toContain('pdf');
    expect((await o.ist('GET', '/api/form-katalogu/FR-TIC-013/alanlar', oy)).json().alanlar.length).toBeGreaterThan(0);
  });
  it('013 maddeleri İngilizce teklifte İngilizce metinle', async () => {
    const d = await o.dosyaAc();
    const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Taslak',1,0,1,1,$3) RETURNING kimlik`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO teklif_maddesi (teklif_ref, madde, tur, giren_ref) VALUES ($1,'DN-3','Hariç',$2)`, [t, o.K.ds]);
    expect(await teklifMaddeleri(o.db, t, 'en')).toEqual([{ tur: 'Excluded', metin: expect.stringContaining('before hot work') }]);
  });
});

describe('önceden doldurma (YG-1358)', () => {
  it('yeni form dosya kaydı ve aynı bağlamdaki son kayıttan dolu gelir; sonuç ve kanıt alanları taşınmaz', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const ds = await o.gir('ds');
    const yat = (await o.sup.query(`SELECT y.yat_adi FROM dosya x JOIN yat y ON y.kimlik = x.yat_ref WHERE x.kimlik = $1`, [d.kimlik])).rows[0]?.yat_adi;
    const t1 = (await o.ist('GET', `/api/form/FR-MLZ-008/tanim?dosya=${d.kimlik}`, ds)).json();
    expect(t1.onceden.teslim_yeri).toEqual({ deger: [yat, d.dosyaNo].filter(Boolean).join(' · '), kaynak: 'Dosya kaydı' });
    expect(t1.onceden.teslim_zamani.deger).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(t1.onceden.ekipman).toBeUndefined();
    const v = Object.fromEntries(t1.alanlar.filter((a: { zorunlu: boolean }) => a.zorunlu).map((a: { teknik: string; secenekler?: { id: string }[] }) => [a.teknik, a.secenekler?.[0]?.id ?? 'Yazıldı']));
    v.ekipman = 'Jeneratör G-12'; v.teslim_yeri = 'Marina A iskele 4'; v.fiziksel_durum = 'Çizik yok';
    expect((await o.ist('POST', '/api/form-kaydi', ds, { kod: 'FR-MLZ-008', dosya: d.kimlik, veriler: v })).statusCode).toBe(200);
    const t2 = (await o.ist('GET', `/api/form/FR-MLZ-008/tanim?dosya=${d.kimlik}`, ds)).json();
    expect(t2.onceden.ekipman).toEqual({ deger: 'Jeneratör G-12', kaynak: 'Önceki kayıt' });
    expect(t2.onceden.teslim_yeri).toEqual({ deger: 'Marina A iskele 4', kaynak: 'Önceki kayıt' });
    expect(t2.onceden.fiziksel_durum).toBeUndefined(); expect(t2.onceden.imzalar).toBeUndefined();
    // Başka dosyadaki kayıt taşınmaz.
    const d2 = await o.dosyaAc(); await o.ekipKur(d2.kimlik);
    expect((await o.ist('GET', `/api/form/FR-MLZ-008/tanim?dosya=${d2.kimlik}`, ds)).json().onceden.ekipman).toBeUndefined();
    // Dosyada tek seçeneği olan başvuru seçili gelir; uygunsuzluk ve ekler seçilmez; listede olmayan önceki seçim bırakılır.
    const { formOnDegerleri } = await import('../src/genel_form.js');
    const al = [{ teknik: 'tedarik_siparisi', alan: 'S', tip: 'Referans', zorunlu: false, kosul: null, aciklama: '', secenekler: [{ id: 'x1', etiket: 'S-1' }] },
      { teknik: 'uygunsuzluk', alan: 'U', tip: 'Referans', zorunlu: false, kosul: null, aciklama: '', secenekler: [{ id: 'u1', etiket: 'U-1' }] }];
    expect(await formOnDegerleri(o.db, 'FR-MLZ-001', al as any, { dosya: d2.kimlik, isEmri: null })).toEqual({ tedarik_siparisi: { deger: 'x1', kaynak: 'Tek seçenek' } });
    await o.sup.query(`INSERT INTO form_kaydi (kayit_no, form_kodu, form_surumu, dosya_ref, veriler, hazirlayan_ref) VALUES ($1,'FR-MLZ-001',1,$2,$3,$4)`, [`${d2.dosyaNo}-FR-MLZ-001-01`, d2.kimlik, JSON.stringify({ tedarik_siparisi: 'eski' }), o.K.ds]);
    expect((await formOnDegerleri(o.db, 'FR-MLZ-001', al as any, { dosya: d2.kimlik, isEmri: null })).tedarik_siparisi).toEqual({ deger: 'x1', kaynak: 'Tek seçenek' });
  });
});

describe('Ek II kod uyumu (YG-631, YG-646)', () => {
  it('üretilen belgelerdeki her form kodu katalogda yürürlükte ve adı katalogdaki adla başlar', async () => {
    const { readFileSync } = await import('node:fs');
    const s = readFileSync(new URL('../src/belge_uret.ts', import.meta.url), 'utf-8');
    const kodlar = [...new Set([...s.matchAll(/kod: '([A-Z]{2}-[A-Z]{3}-[A-Z0-9]{3})'/g)].map((m) => m[1]!))];
    const k = new Map((await o.sup.query(`SELECT kod, durum FROM form_katalogu WHERE kod = ANY($1)`, [kodlar])).rows.map((r) => [r.kod, r.durum]));
    expect(kodlar.filter((x) => k.get(x) !== 'Yürürlükte')).toEqual([]);
  });
});

describe('koşullu formlar ve istisna (YG-636, BRANS)', () => {
  it('onaylı kalemin ana branşı kontrol listesi, proses ve test formunu ister; Dosya Sorumlusu gerekçeli istisna kaydeder', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const t = (await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref) VALUES ($1,$2,'Yat Sahibi',20,'Onaylı',1,0,1,1,$3) RETURNING kimlik`, [`${d.dosyaNo}-TK09`, d.kimlik, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO fiyat_teklifi_kalemi (teklif_ref, sira_no, kartela_kodu, aciklama, isin_niteligi, bedel_turu, miktar, birim, birim_satis_fiyati_eur, tutar_eur, onay_durumu) VALUES ($1,1,'ELEKTRIK-01.02.03-01','Pano','Onarım','İşçilik',1,'adet',1,1,'Onaylandı')`, [t]);
    const ds = await o.gir('ds');
    // BGN-2: kontrol listesi teknik kabulde (onarım işi Tamamlandı), proses ve test kaydı iş Aktif olunca istenir; burada iş tamamlanmış.
    const fr = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-GF${Date.now()}`, `GF Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Y','K','Tamamlandı',$4)`, [`${d.dosyaNo}-ON01`, d.kimlik, fr, o.K.ds]);
    const f = (await o.ist('GET', `/api/dosya/${d.kimlik}/zorunlu-formlar`, ds)).json() as { kod: string; var: boolean }[];
    for (const k of ['KL-TEK-006', 'KL-TEK-007', 'FR-ONR-008', 'FR-KLT-006']) expect(f.find((x) => x.kod === k)?.var).toBe(false);
    expect(f.some((x) => x.kod === 'FR-ONR-004')).toBe(false);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/zorunlu-form-istisnasi`, ds, { kod: 'FR-KLT-006', gerekce: 'Yalnız kapak değişimi' })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/zorunlu-form-istisnasi`, await o.gir('oy'), { kod: 'FR-KLT-006', gerekce: 'G', esdegerKontrol: 'E' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/dosya/${d.kimlik}/zorunlu-form-istisnasi`, ds, { kod: 'FR-KLT-006', gerekce: 'Yalnız kapak değişimi', esdegerKontrol: 'Görsel kontrol ve işlev denemesi FR-ONR-008 kaydında' })).statusCode).toBe(200);
    const s = (await o.ist('GET', `/api/dosya/${d.kimlik}/zorunlu-formlar`, ds)).json().find((x: { kod: string }) => x.kod === 'FR-KLT-006');
    expect(s).toMatchObject({ var: true }); expect(s.istisna).toMatch(/Eşdeğer kontrol/);
  });
});

describe('Ek II ad uyumu (YG-646)', () => {
  it('sabit adla üretilen belgenin adı katalogdaki adın parantez öncesi kısmıyla aynıdır (Garanti Belgesi onaylı şablon başlığını taşır)', async () => {
    const { readFileSync } = await import('node:fs');
    const s = readFileSync(new URL('../src/belge_uret.ts', import.meta.url), 'utf-8');
    const ciftler = [...s.matchAll(/ad: '([^']+)', kod: '([A-Z]{2}-[A-Z]{3}-\d{3})'/g)].map((m) => [m[1]!, m[2]!] as const);
    const k = new Map((await o.sup.query(`SELECT kod, ad FROM form_katalogu`)).rows.map((r) => [r.kod, String(r.ad).replace(/\s*\(.*\)\s*$/, '')]));
    expect(ciftler.length).toBeGreaterThan(3);
    // FR-OPS-013: katalogda kısa ad ("Kurtarma Operasyonu"); belge Rol Görev Tanımlarındaki tutanak adını taşır (V-464).
    expect(ciftler.filter(([ad, kod]) => kod !== 'FR-OPS-013' && k.get(kod) !== ad)).toEqual([]);
  });
});

describe('periyodik gözden geçirme (YG-599)', () => {
  it('eylemler göreve döner, sonraki gözden geçirme takvimden kurulur', async () => {
    const { gozdenGecirmeIsle } = await import('../src/genel_form.js');
    const f = (await o.sup.query(`INSERT INTO form_kaydi (kayit_no, form_kodu, form_surumu, veriler, hazirlayan_ref, durum) VALUES ($1,'FR-KLT-013',1,$2,$3,'Onaylı') RETURNING kimlik`, [`GG-${Date.now()}`, JSON.stringify({ gozden_gecirme_turu: 'Erişim incelemesi', karar: 'Koşullu', eylemler: 'Ayrıcalıklı hesapları kapat | 01.12.2026\nRaporu arşivle' }), o.K.ds])).rows[0].kimlik;
    await gozdenGecirmeIsle(o.db, f);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Gözden Geçirme Eylemi' AND nesne_kimligi = $1`, [f])).rows[0].n).toBe(2);
    expect((await o.kart('Periyodik Gözden Geçirme', f))).toBeDefined();
    expect((await o.sup.query(`SELECT veriler->>'sonraki_tarih' s FROM form_kaydi WHERE kimlik = $1`, [f])).rows[0].s).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('bildirim bağlantısı ve gizleme (YG-514, YG-509)', () => {
  it('dosya numarası döner; gizlenen listelenmez', async () => {
    const k = 'ds'; const id = (await o.sup.query(`INSERT INTO bildirim (kullanici_ref, baslik, ozet, olay_anahtari) VALUES ($1,'LGM-2026-11-0099 · Deneme','Ö',$2) RETURNING kimlik`, [o.K[k], `deneme:${Date.now()}`])).rows[0].kimlik;
    const c = await o.gir(k);
    const l = (await o.ist('GET', '/api/bildirimler', c)).json() as { kimlik: string; dosya_no: string }[];
    expect(l.find((x) => x.kimlik === id)?.dosya_no).toBe('LGM-2026-11-0099');
    expect((await o.ist('POST', `/api/bildirim/${id}/gizle`, c, {})).statusCode).toBe(200);
    expect(((await o.ist('GET', '/api/bildirimler', c)).json() as { kimlik: string }[]).some((x) => x.kimlik === id)).toBe(false);
  });
});
