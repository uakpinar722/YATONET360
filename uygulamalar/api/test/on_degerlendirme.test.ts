import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RISKLER } from '../src/on_degerlendirme.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', oy: 'Operasyon Yöneticisi' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test80', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('RP-OPS-001 Ön Değerlendirme Raporu (YG-651)', () => {
  it('yalnız Dosya Sorumlusu; alanlar ve risk taraması zorunlu; yeni kayıt yeni sürüm; iç rapor tanımı renkli risk içerir', async () => {
    const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    const ds = await o.gir('ds'); const u = `/api/dosya/${d}/on-degerlendirme`;
    const G: Record<string, unknown> = { sonBilgi: '2026-11-01', kaynaklar: 'K', yeterlilik: 'Kısmen Yeterli', yeterlilikGerekcesi: 'G', uzmanliklar: 'U', sonuc: 'Yerinde Keşif Gerekli', yontem: 'Keşif', oncelikTeyidi: 'Normal', oncelikGerekcesi: 'G', kapsam: 'K', kronoloji: 'K', olgular: 'O', beyanlar: 'B', sonrakiAdim: 'A', acikKonular: 'A', risk: Object.fromEntries(RISKLER.map((r, n) => [r, n === 0 ? 'Evet' : 'Hayır'])) };
    expect((await o.ist('POST', u, await o.gir('ds2'), G)).statusCode).toBe(404);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2) ON CONFLICT DO NOTHING`, [d, o.K.ds]);
    { const on = (await o.ist('GET', u, ds)).json().onceden; expect(on.kaynak).toBe('İhbar ve dosya kaydı'); expect(on.veriler.sonBilgi).toBe(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date())); expect(on.risk).toEqual({}); } // YG-1358
    expect((await o.ist('POST', u, ds, { ...G, sonuc: '' })).statusCode).toBe(400); expect((await o.ist('POST', u, ds, { ...G, risk: {} })).statusCode).toBe(400);
    expect((await o.ist('POST', u, ds, G)).json().surum).toBe(1); expect((await o.ist('POST', u, ds, { ...G, sonuc: 'Uzaktan İnceleme Yeterli' })).json().surum).toBe(2);
    const rows = (await o.sup.query(`SELECT kimlik, surum, veriler->>'sonuc' s FROM on_degerlendirme WHERE dosya_ref = $1 ORDER BY surum`, [d])).rows; expect(rows.map((x) => x.s)).toEqual(['Yerinde Keşif Gerekli', 'Uzaktan İnceleme Yeterli']);
    { const on = (await o.ist('GET', u, ds)).json().onceden; expect(on).toMatchObject({ kaynak: 'Önceki sürüm', risk: G.risk }); expect(on.veriler).toMatchObject({ sonuc: 'Uzaktan İnceleme Yeterli', kronoloji: 'K', sonBilgi: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date()) }); } // YG-1358: yeni sürüm önceki sürümle dolu açılır
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$2) ON CONFLICT DO NOTHING`, [d, o.K.ds]);
    // YG-1364: iç rapor ayrı belge olarak açılmaz; İç Kayıtlar bölümünde listelenir, A4 yalnız istenince üretilir.
    expect((await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE tur = 'Ön Değerlendirme Raporu' AND dosya_ref = $1`, [d])).rows[0].n).toBe(0);
    const ikc = await o.ist('GET', `/api/dosya/${d}/ic-kayitlar`, ds); expect(ikc.statusCode, ikc.body).toBe(200); const ik = ikc.json() as { kod: string; nesne: string; etiket: string }[];
    expect(ik.filter((x) => x.kod === 'RP-OPS-001').map((x) => x.etiket)).toEqual(['Sürüm 1', 'Sürüm 2']);
    const pdf = await o.ist('GET', `/api/dosya/${d}/ic-kayit/RP-OPS-001/${rows[0].kimlik}`, ds);
    expect(pdf.statusCode).toBe(200); expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((await o.ist('GET', `/api/dosya/${d}/ic-kayit/RP-OPS-001/${rows[0].kimlik}`, await o.gir('ds2'))).statusCode).toBe(404);
    expect((await o.ist('GET', `/api/dosya/${d}/ic-kayit/FR-UYG-003/${rows[0].kimlik}`, ds)).statusCode).toBe(404);
    expect((await o.sup.query(`SELECT count(*)::int n FROM belge WHERE bag_turu = 'Dosya' AND bag_kimligi = $1::text AND ad LIKE 'Ön Değerlendirme%'`, [d])).rows[0].n).toBe(0);
    const { arsivIcKayitlari } = await import('../src/ic_kayit.js'); await arsivIcKayitlari(o.db, d);
    expect((await o.sup.query(`SELECT count(*)::int n FROM belge_uretim WHERE tur = 'Ön Değerlendirme Raporu' AND dosya_ref = $1`, [d])).rows[0].n).toBe(2);
    const { onDegerlendirmeTanim } = await import('../src/belge_uret.js'); const v = await onDegerlendirmeTanim(o.db, rows[0].kimlik);
    expect(v.t).toMatchObject({ kod: 'RP-OPS-001', icKayit: true, surum: 'Rev.1' });
    const tablo = v.t.bolumler.find((b) => b.tur === 'tablo' && b.satirlar.some((s) => typeof s[1] === 'object')); expect(tablo).toBeDefined();
  });
  it('sonuç listeden; Acil Müdahale Kritik ister; öncelik değişikliği gerekçeli; Uzman Görüşü Beklemede işareti açar (YG-038)', async () => {
    const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    const at = await o.ata(d, 'ds', 'Dosya Sorumlusu', 'opm'); expect(at.statusCode, at.body).toBe(200);
    const ds = await o.gir('ds'); const u = `/api/dosya/${d}/on-degerlendirme`; const on = (await o.sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d])).rows[0].oncelik as string;
    const G: Record<string, unknown> = { sonBilgi: '2026-11-01', kaynaklar: 'K', yeterlilik: 'Yeterli', yeterlilikGerekcesi: 'G', uzmanliklar: 'U', sonuc: 'Yerinde Keşif Gerekli', yontem: 'Keşif', oncelikTeyidi: on, kapsam: 'K', kronoloji: 'K', olgular: 'O', beyanlar: 'B', sonrakiAdim: 'A', acikKonular: 'A', risk: Object.fromEntries(RISKLER.map((r) => [r, 'Hayır'])) };
    expect((await o.ist('GET', u, ds)).json().sonuclar.length).toBe(5);
    expect((await o.ist('POST', u, ds, { ...G, sonuc: 'Serbest' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, ds, { ...G, sonuc: 'Acil Müdahale Gerekli', oncelikGerekcesi: 'G', oncelikTeyidi: 'Yüksek' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, ds, { ...G, oncelikTeyidi: on === 'Planlı' ? 'Normal' : 'Planlı' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, ds, { ...G, sonuc: 'Uzman Görüşü Gerekli' })).statusCode).toBe(400);
    const r = await o.ist('POST', u, ds, { ...G, sonuc: 'Uzman Görüşü Gerekli', bekleme: { sorumlu: o.K.ds, hedefTarih: '2099-01-01' } }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT neden, kayit_turu FROM beklemede_isareti WHERE dosya_ref = $1 AND kaldirilma_zamani IS NULL`, [d])).rows).toEqual([{ neden: 'Uzman Görüşü', kayit_turu: 'Ön Değerlendirme' }]);
  });
  it('kalite kontrolü olumsuzsa rapor Onaylı işaretlenmez; düzeltme yeni sürümle yapılır (YG-038)', async () => {
    const d = (await o.dosyaAc({}, {})).kimlik as string; await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d, o.K.ds]);
    expect((await o.ata(d, 'oy', 'Operasyon Yöneticisi', 'opm')).statusCode).toBe(200);
    const ds = await o.gir('ds'); const oy = await o.gir('oy'); const u = `/api/dosya/${d}/on-degerlendirme`; const on = (await o.sup.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [d])).rows[0].oncelik as string;
    const G: Record<string, unknown> = { sonBilgi: '2026-11-01', kaynaklar: 'K', yeterlilik: 'Yeterli', yeterlilikGerekcesi: 'G', uzmanliklar: 'U', sonuc: 'Yerinde Keşif Gerekli', yontem: 'Keşif', oncelikTeyidi: on, kapsam: 'K', kronoloji: 'K', olgular: 'O', beyanlar: 'B', sonrakiAdim: 'S', acikKonular: 'A', risk: Object.fromEntries(RISKLER.map((r) => [r, 'Hayır'])) };
    expect((await o.ist('POST', u, ds, G)).json().surum).toBe(1);
    expect((await o.kart('Ön Değerlendirme Kalite Kontrolü', d)).sahip_kullanici_ref).toBe(o.K.oy);
    expect((await o.ist('GET', u, oy)).json().kontrolEdebilir).toBe(true); expect((await o.ist('GET', u, ds)).json().kontrolEdebilir).toBeFalsy();
    expect((await o.ist('POST', `${u}/1/kalite-kontrol`, ds, { sonuc: 'Uygun' })).statusCode).toBe(404);
    expect((await o.ist('POST', `${u}/1/kalite-kontrol`, oy, { sonuc: 'Uygun Değil' })).statusCode).toBe(400);
    { const rk = await o.ist('POST', `${u}/1/kalite-kontrol`, oy, { sonuc: 'Uygun Değil', not: 'Kronoloji eksik' }); expect(rk.json().onayli, rk.body).toBe(false); }
    expect((await o.ist('POST', `${u}/1/kalite-kontrol`, oy, { sonuc: 'Uygun' })).statusCode).toBe(409);
    await expect(o.sup.query(`UPDATE on_degerlendirme SET onayli = true WHERE dosya_ref = $1 AND surum = 1`, [d])).rejects.toThrow();
    expect((await o.ist('POST', u, ds, { ...G, kronoloji: 'Tam kronoloji' })).json().surum).toBe(2);
    expect((await o.ist('POST', `${u}/2/kalite-kontrol`, oy, { sonuc: 'Uygun' })).json().onayli).toBe(true);
    expect((await o.sup.query(`SELECT surum, onayli FROM on_degerlendirme WHERE dosya_ref = $1 ORDER BY surum`, [d])).rows).toEqual([{ surum: 1, onayli: false }, { surum: 2, onayli: true }]);
  });
});
