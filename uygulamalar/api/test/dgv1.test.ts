import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doganGorevAc, doganGorevAdi, doganGorevEsitle } from '../src/ihbar.js';
import { kapanisEksikleri } from '../src/saha.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** DGV-1 (CEO 24.12.2026): doğan görev kaynak işi gerçekleşince kendiliğinden kapanır; kalan görev adlarıyla listelenir ve elle kapatılabilir; başlıkta iç kod yok. */
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', oy: 'Operasyon Müdürü', ts: 'Muhasebe ve Finans Uzmanı', tu: 'Teknik Uzman', tm: 'Teknik Müdür', ty: 'Teknik Müdür', sk: 'Saha Koordinatörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dgv1', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });
const kartlar = async (d: string) => (await o.sup.query(`SELECT kimlik, baslik, ozet, durum, kaynak_kod FROM is_karti WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1 ORDER BY olusturma_zamani`, [d])).rows as { kimlik: string; baslik: string; ozet: string; durum: string; kaynak_kod: string }[];

describe('DGV-1 doğan görev', () => {
  it('başlıkta iç kod yerine işin kısa adı; kaynak kod saklanır', async () => {
    expect(doganGorevAdi('BLD-37', '')).toBe('Sigortaya Bilgi Ver');
    expect(doganGorevAdi('BLD-69', 'eksik bilginin takibi, en kısa sürede (üst sınır: öncelik ilk yanıt süresi)')).toBe('Eksik Bilginin Takibi');
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    // BGN-2: BLD-37 görevini program kendisi yapar (karar kaydında BLD-38/BLD-39 gider); doğan görev açılmaz. Başlık kuralı BLD-38 ile sınanır.
    expect(await doganGorevAc(o.db, 'BLD-37', d.dosyaNo, `dgv1-a37:${d.kimlik}`)).toBe(0);
    expect(await doganGorevAc(o.db, 'BLD-38', d.dosyaNo, `dgv1-a:${d.kimlik}`)).toBe(1);
    const [k] = await kartlar(d.kimlik);
    expect(k).toMatchObject({ baslik: `${d.dosyaNo} · İşe Başlamayı Bildir`, kaynak_kod: 'BLD-38', durum: 'Bekliyor' }); expect(k!.baslik).not.toMatch(/BLD|Sonrası Görev/);
  });

  it('kaynak işi tamamlayan ileti gönderilince kart "İş yapıldı" notuyla kapanır', async () => {
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await doganGorevAc(o.db, 'BLD-38', d.dosyaNo, `dgv1-b38:${d.kimlik}`); // sigorta tam onayı yat sahibine bildirildi; BLD-38'in kendi görevi açılır
    expect((await kartlar(d.kimlik)).find((x) => x.kaynak_kod === 'BLD-38')!.durum).toBe('Bekliyor');
    await doganGorevAc(o.db, 'BLD-02', d.dosyaNo, `dgv1-b02:${d.kimlik}`); // işe başlama bildirildi → BLD-38 görevi kapanır
    const k38 = (await kartlar(d.kimlik)).find((x) => x.kaynak_kod === 'BLD-38')!; expect(k38.durum).toBe('Tamamlandı'); expect(k38.ozet).toContain('İş yapıldı: İşe başlama yat sahibine bildirildi');
  });

  it('kayıt koşulu: teklif sigortaya gönderilince Görevlendirme (BLD-68) görevi eşitlemede kapanır; kurulum eşitlemesi eski başlığı kısa ada çevirir', async () => {
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await doganGorevAc(o.db, 'BLD-68', d.dosyaNo, `dgv1-c:${d.kimlik}`);
    const k = (await kartlar(d.kimlik))[0]!;
    await o.sup.query(`UPDATE is_karti SET baslik = $2, olusturma_zamani = now() - interval '1 hour' WHERE kimlik = $1`, [k.kimlik, `${d.dosyaNo} · BLD-68 Sonrası Görev`]); // eski biçim
    expect(await doganGorevEsitle(o.db, d.kimlik)).toBe(0);
    expect((await kartlar(d.kimlik))[0]!.baslik).toBe(`${d.dosyaNo} · Teklif Gönderimini İzle`);
    await o.sup.query(`INSERT INTO fiyat_teklifi (teklif_no, dosya_ref, teklif_muhatabi, kdv_orani, statu, ara_toplam_eur, kdv_tutari_eur, genel_toplam_eur, onay_limit_tutari_eur, hazirlayan_ref, gonderim_zamani) VALUES ($1,$2,'Sigorta Şirketi',20,'Gönderildi',100,20,120,100,$3,now())`, [`${d.dosyaNo}-TK01`, d.kimlik, o.K.ts]);
    expect(await doganGorevEsitle(o.db)).toBeGreaterThanOrEqual(1);
    expect((await kartlar(d.kimlik))[0]!.durum).toBe('Tamamlandı');
  });

  it('eşlenemeyen görev kapanış kapısında adıyla yazılır, ekranda listelenir; sahibi veya Dosya Sorumlusu kapatır, başkası kapatamaz', async () => {
    const d = await o.dosyaAc(); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.ekipKur(d.kimlik); await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await doganGorevAc(o.db, 'BLD-08', d.dosyaNo, `dgv1-d:${d.kimlik}`);
    const kapi = await kapanisEksikleri(o.db, { kimlik: d.kimlik }, null);
    expect(kapi.find((x) => x.startsWith('Açık Doğan Görev'))).toMatch(/^Açık Doğan Görev \(.+\)$/);
    const ds = await o.gir('ds');
    const l = (await o.ist('GET', `/api/dosya/${d.kimlik}/dogan-gorevler`, ds)).json();
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ kapatabilir: true }); expect(l[0].ad).not.toMatch(/BLD/);
    expect((await o.ist('POST', `/api/is/${l[0].kimlik}/karar`, await o.gir('sk'), { karar: 'Tamamlandı' })).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/is/${l[0].kimlik}/karar`, ds, { karar: 'Tamamlandı' })).statusCode).toBe(200);
    expect((await kapanisEksikleri(o.db, { kimlik: d.kimlik }, null)).some((x) => x.startsWith('Açık Doğan Görev'))).toBe(false);
  });
});
