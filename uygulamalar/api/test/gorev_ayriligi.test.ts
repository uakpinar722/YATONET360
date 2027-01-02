import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kartAc } from '../src/is_motoru.js';
import { rolId } from '../src/ihbar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// YG-990: aynı kişi birden çok rol taşısa da hazırlama ve onay ayrılığı korunur.
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', id: 'Risk Uzmanı', ts: 'Muhasebe ve Finans Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', sc: 'Paydaş Yönetimi Uzmanı', ik: 'İnsan Kaynakları Uzmanı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_ayrilik', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

// EKS6-T1 (CEO 20.12.2026, R01 "uzmanlar onay vermez"): son makamı uzman olan zincirde son onay rolün bağlı olduğu makama gider; uzman ara kademede kontrol eder.
describe('uzman son makam (EKS6-T1)', () => {
  const zincirAdlari = async (k: string) => (await o.sup.query(`SELECT array_agg(r.rol_adi ORDER BY u.n) a FROM is_karti c, unnest(c.zincir) WITH ORDINALITY u(rol, n) JOIN rol r ON r.kimlik = u.rol WHERE c.kimlik = $1`, [k])).rows[0].a as string[];
  it('bağlı makam rol tablosundan: MF Uzmanı ve İK Uzmanı → Ticari İşler Direktörü, Paydaş Yönetimi Uzmanı → Strateji ve Paydaş İlişkileri Direktörü; uzman son değilse zincir değişmez', async () => {
    const { uzmanSonMakamDuzelt } = await import('../src/makam.js');
    const ad = async (l: string[]) => { const r: string[] = []; for (const x of l) r.push((await o.sup.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [x])).rows[0].rol_adi); return r; };
    expect(await ad(await uzmanSonMakamDuzelt(o.db, [await rolId(o.db, 'Muhasebe ve Finans Uzmanı')]))).toEqual(['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü']);
    expect(await ad(await uzmanSonMakamDuzelt(o.db, [await rolId(o.db, 'Operasyon Müdürü'), await rolId(o.db, 'İnsan Kaynakları Uzmanı')]))).toEqual(['Operasyon Müdürü', 'İnsan Kaynakları Uzmanı', 'Ticari İşler Direktörü']);
    expect(await ad(await uzmanSonMakamDuzelt(o.db, [await rolId(o.db, 'Paydaş Yönetimi Uzmanı')]))).toEqual(['Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü']);
    const ara = [await rolId(o.db, 'Muhasebe ve Finans Uzmanı'), await rolId(o.db, 'Ticari İşler Direktörü')];
    expect(await uzmanSonMakamDuzelt(o.db, ara)).toEqual(ara);
    // Bağlı makam zincirde önce geçiyorsa sona taşınır (aynı makam iki kademede karar vermez).
    expect(await ad(await uzmanSonMakamDuzelt(o.db, [ara[1]!, ara[0]!]))).toEqual(['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü']);
  });
  it('son makamı MF Uzmanı olan kart Ticari İşler Direktörüne gider; uzman ara kademede Onaya Gönder ile kontrol eder, son onayı veremez; denetim izine yazılır', async () => {
    const k = await kartAc(o.db, { tur: 'Masraf Fişi', baslik: 'Uzman Son Makam Denemesi', hazirlayan: o.K.ds, zincir: [await rolId(o.db, 'Muhasebe ve Finans Uzmanı')] });
    expect(await zincirAdlari(k)).toEqual(['Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü']);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Uzman Son Makam Direktöre Yönlendirildi' AND nesne_kimligi = $1`, [k])).rows[0].n).toBe(1);
    expect((await o.karar(k, 'ts', 'Onayla')).statusCode).toBe(400);
    expect((await o.karar(k, 'tid', 'Onayla')).statusCode).not.toBe(200); // sıra henüz Direktörde değil
    const g = await o.karar(k, 'ts', 'Onaya Gönder'); expect(g.statusCode, g.body).toBe(200);
    const s = await o.karar(k, 'tid', 'Onayla'); expect(s.statusCode, s.body).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum).toBe('Onaylandı');
  });
  it('uzman ara kademede gerekçeyle iade eder', async () => {
    const k = await kartAc(o.db, { tur: 'Kurum Bilgi Değişikliği', baslik: 'Uzman İade Denemesi', hazirlayan: o.K.ds, zincir: [await rolId(o.db, 'Paydaş Yönetimi Uzmanı')] });
    expect(await zincirAdlari(k)).toEqual(['Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü']);
    const r = await o.karar(k, 'sc', 'Gerekçeyle İade Et', 'Belge eksik'); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum).toBe('İade Edildi');
  });
  it('görev ayrılığı korunur: Ticari İşler Direktörü hazırladıysa son onay Genel Müdür Yardımcısına çıkar', async () => {
    // Makamın diğer sahipleri (deneme hesapları) görev ayrılığı listesine (ayrik) alınır; böylece makamda karar verebilecek kimse kalmaz.
    const diger = (await o.sup.query(`SELECT a.kullanici_ref k FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = 'Ticari İşler Direktörü' AND a.kullanici_ref <> $1 AND a.atama_durumu = 'Aktif'`, [o.K.tid])).rows.map((x) => x.k as string);
    const k = await kartAc(o.db, { tur: 'Masraf Fişi', baslik: 'Direktör Hazırlayan Denemesi', hazirlayan: o.K.tid, ayrik: diger, zincir: [await rolId(o.db, 'Muhasebe ve Finans Uzmanı')] });
    expect(await zincirAdlari(k)).toEqual(['Muhasebe ve Finans Uzmanı', 'Genel Müdür Yardımcısı']);
    expect((await o.karar(k, 'ts', 'Onaya Gönder')).statusCode).toBe(200);
    expect((await o.karar(k, 'tid', 'Onayla')).statusCode).not.toBe(200);
    const s = await o.karar(k, 'gmy', 'Onayla'); expect(s.statusCode, s.body).toBe(200);
  });
});

describe('görev ayrılığı (YG-990)', () => {
  it('iki rol taşıyan kişi kendi hazırladığı işi onaylayamaz; diğer sahip onaylar', async () => {
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`, [o.K.ds]);
    const k = await kartAc(o.db, { tur: 'Deneme Onayı', baslik: 'Deneme', hazirlayan: o.K.ds, zincir: [await rolId(o.db, 'Operasyon Müdürü')] });
    const r = await o.karar(k, 'ds', 'Onayla'); expect(r.statusCode, r.body).not.toBe(200);
    const r2 = await o.karar(k, 'opm', 'Onayla'); expect(r2.statusCode, r2.body).toBe(200);
  });
  it('dönemsel gözetim: çok rollü kişi raporda; ayda bir görev; yetkisiz rapor göremez', async () => {
    const { gorevAyriligiIsle, gorevAyriligiRaporu } = await import('../src/kalan.js');
    const r = await gorevAyriligiRaporu(o.db); expect(r.cokluRol.some((x: { roller: string[] }) => x.roller.includes('Operasyon Müdürü') && x.roller.includes('Dosya Sorumlusu'))).toBe(true);
    expect(await gorevAyriligiIsle(o.db, new Date('2027-01-15T10:00:00Z'))).toBe(1); expect(await gorevAyriligiIsle(o.db, new Date('2027-01-20T10:00:00Z'))).toBe(0);
    expect((await o.ist('GET', '/api/rapor/gorev-ayriligi', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/rapor/gorev-ayriligi', await o.gir('id'))).json().cokluRol.length).toBeGreaterThan(0);
  });
  it('YG-313: aynı kişi iki kademede onay verdiyse kayda sonradan bağımsız inceleme görevi açılır; ikinci kez açılmaz', async () => {
    const { gorevAyriligiTelafi } = await import('../src/kalan.js');
    const k = (await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, hazirlayan_ref, zincir) SELECT 'Deneme Onayı', 'onay', 'Telafi Denemesi', $1, ARRAY[kimlik, kimlik] FROM rol WHERE rol_adi = 'Operasyon Müdürü' RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    for (const kd of [0, 1]) await o.sup.query(`INSERT INTO is_karti_adim (is_ref, kademe, karar, yapan_ref) VALUES ($1, $2, 'Onayla', $3)`, [k, kd, o.K.opm]);
    expect(await gorevAyriligiTelafi(o.db, '2027-02')).toBeGreaterThan(0);
    const t = (await o.sup.query(`SELECT c.sahip_rol_ref, r.rol_adi FROM is_karti c JOIN rol r ON r.kimlik = c.sahip_rol_ref WHERE c.tur = 'Görev Ayrılığı Telafi İncelemesi' AND c.nesne_kimligi = $1`, [k])).rows;
    expect(t).toHaveLength(1); expect(t[0].rol_adi).toBe('Risk Uzmanı');
    await gorevAyriligiTelafi(o.db, '2027-03');
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Görev Ayrılığı Telafi İncelemesi' AND nesne_kimligi = $1`, [k])).rows[0].n).toBe(1);
  });
  it('U2 kapanış (K37): program adına hazırlanıp kendiliğinden onaya giden onarım iş emrinde ikiz görevli kişinin teknik kabulü telafi incelemesi açmaz', async () => {
    const { gorevAyriligiTelafi } = await import('../src/kalan.js');
    const d = await o.dosyaAc(); const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('K37-TLF', 'K37 Telafi Firma', 'Çözüm Ortağı', $1) RETURNING kimlik`, [o.K.opm])).rows[0].kimlik;
    const yeni = async (no: string) => (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref, teknik_kabul_eden_ref) VALUES ($1,'ON',$2,$3,'Bodrum','K','Tamamlandı',$4,$4) RETURNING kimlik`, [no, d.kimlik, f, o.K.opm])).rows[0].kimlik as string;
    const oto = await yeni(`${d.dosyaNo}-ON91`); const elle = await yeni(`${d.dosyaNo}-ON92`);
    await (await import('../src/denetim.js')).izYaz(o.db, { aktor: null, eylem: 'Onarım İş Emri Kendiliğinden Onaya Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: oto, sonuc: 'Başarılı', kanal: 'Sistem' });
    for (let n = 0; n < 5; n++) await gorevAyriligiTelafi(o.db, `2027-1${n}`);
    const say = async (x: string) => (await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Görev Ayrılığı Telafi İncelemesi' AND nesne_kimligi = $1`, [x])).rows[0].n;
    expect(await say(oto)).toBe(0); expect(await say(elle)).toBe(1);
  });
});
