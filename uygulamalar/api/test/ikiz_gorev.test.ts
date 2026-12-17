import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolDevriIsle } from '../src/ikiz_gorev.js';
import { zinciriDuzelt } from '../src/makam.js';
import { ortamKur, type Ortam } from './yardimci.js';

// ROL-1, ROL-2 (CEO 10.12.2026): fiilen mevcut beş kişi; diğer 43 rol ikiz görev / geçici vekil olarak dağıtılır.
const KADRO = { cg: 'CEO', gmy: 'Genel Müdür Yardımcısı', tod: 'Teknik ve Operasyon Direktörü', btd: 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', hud: 'Hukuk ve Uyum Direktörü' };
let o: Ortam; let say = 0;
const rid = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const atama = async (k: string, rol: string) => (await o.sup.query(`SELECT a.atama_turu, a.atama_durumu FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = $2 ORDER BY a.olusturma_zamani DESC LIMIT 1`, [k, rol])).rows[0];
/** Yeni işe giren gerçek rol sahibi (erişim talebiyle atanmış gibi Olağan atama). */
const yeniKisi = async (rol?: string) => {
  const k = (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('İç Kullanıcı','LGM İç Rolü',$1,$2,$2,'x','Doğrulama uygulaması (6 haneli kod)') RETURNING kimlik`, [`Yeni Personel ${++say}`, `yeni${say}.${Date.now()}@ornek.com`])).rows[0].kimlik as string;
  if (rol) await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1, $2)`, [k, await rid(rol)]);
  return k;
};
const devirler = async () => (await o.sup.query(`SELECT r.rol_adi, v.eski_ref, v.yeni_ref, v.neden, v.durum, v.kalemler FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref ORDER BY v.olusturma_zamani`)).rows;

beforeAll(async () => {
  o = await ortamKur('yatonet360_test_ikiz', KADRO);
  // Yalnız beş kişilik gerçek durum: kurulumun deneme hesaplarının iç rolleri kapatılır.
  await o.sup.query(`UPDATE rol_atamasi a SET atama_durumu = 'Kapalı' FROM kullanici_hesabi h WHERE h.kimlik = a.kullanici_ref AND h.kullanici_grubu = 'LGM İç Rolü' AND NOT (a.kullanici_ref = ANY($1))`, [Object.values(o.K)]);
}, 120_000);
afterAll(async () => { await o.kapat(); });

describe('ikiz görev planı (ROL-1)', () => {
  it('yalnız CEO uygular; 47 rol atanır (ROL-4 dahil), asıl rol işaretlenir, yeniden çalıştırmak bir şey değiştirmez', async () => {
    expect((await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('gmy'), {})).statusCode).toBe(404);
    const r = await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('cg'), {});
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ eksikKisi: [], atlanan: [] }); expect(r.json().atanan).toHaveLength(47);
    expect((await o.sup.query(`SELECT count(*)::int n FROM rol_atamasi WHERE atama_turu IN ('Geçici Vekil', 'İkiz Görev') AND atama_durumu = 'Aktif'`)).rows[0].n).toBe(47);
    for (const [k, rol] of Object.entries(KADRO)) expect(await atama(o.K[k]!, rol)).toEqual({ atama_turu: 'Asıl', atama_durumu: 'Aktif' });
    const tekrar = (await o.ist('POST', '/api/ikiz-gorev/uygula', await o.gir('cg'), {})).json();
    expect(tekrar.atanan).toEqual([]); expect(tekrar.atlanan).toHaveLength(47);
    expect(await devirler()).toEqual([]); // asıl işaretlemesi devir başlatmaz
    // Kişi ekranında asıl rol önce gelir; ikiz görev türü gösterilir.
    const ben = (await o.ist('GET', '/api/ben', await o.gir('gmy'))).json();
    expect(ben.roller[0]).toMatchObject({ rol_adi: 'Genel Müdür Yardımcısı', atama_turu: 'Asıl' });
    expect(ben.roller.find((x: { rol_adi: string }) => x.rol_adi === 'Dosya Sorumlusu').atama_turu).toBe('İkiz Görev');
    const tk = (await o.ist('GET', '/api/ikiz-gorev', await o.gir('tod'))).json();
    expect(tk.yonetici).toBe(true); expect(tk.atamalar.filter((a: { benim: boolean }) => a.benim)).toHaveLength(10);
    expect((await o.ist('GET', '/api/ikiz-gorev', await o.gir('cg'))).json().atamalar).toHaveLength(47);
  });

  it('onay makamları beş kişiyle doğru çözülür; hazırlayan kendi kaydını onaylamaz', async () => {
    expect(await zinciriDuzelt(o.db, [await rid('Operasyon Müdürü')], o.K.gmy)).toEqual([await rid('Operasyon Müdürü')]); // ikinci sahip CEO onaylar
    expect(await zinciriDuzelt(o.db, [await rid('Firma Yönetimi Müdürü')], o.K.tod)).toEqual([await rid('Bilgi Teknolojileri ve Firma Yönetimi Direktörü')]);
    expect(await zinciriDuzelt(o.db, [await rid('Muhasebe ve Finans Müdürü')], o.K.gmy)).toEqual([await rid('CEO')]); // ticari: GMY hazırlar, CEO onaylar
    expect(await zinciriDuzelt(o.db, [await rid('Teknik Müdür')], o.K.tod)).toEqual([await rid('Teknik Müdür')]); // ikinci sahip GMY onaylar
    // ROL-3: Operasyon Müdürlüğü GMY'ye bağlıdır.
    expect(await (await import('../src/makam.js')).onayMakami(o.db, await rid('Operasyon Müdürü'))).toBe(await rid('Genel Müdür Yardımcısı'));
    expect(await (await import('../src/makam.js')).onayMakami(o.db, await rid('Teknik Müdür'))).toBe(await rid('Teknik ve Operasyon Direktörü'));
    expect(await zinciriDuzelt(o.db, [await rid('Kalite Müdürü')], o.K.btd)).toEqual([await rid('Kalite Müdürü')]);
    const kr = (await o.ist('GET', '/api/kilit-rol', await o.gir('cg'))).json().roller as { rol_adi: string; sahip: string | null; vekil: string | null; kirmizi: boolean }[];
    expect(kr.find((x) => x.rol_adi === 'Operasyon Müdürü')).toMatchObject({ sahip: null, kirmizi: true });
    expect(kr.find((x) => x.rol_adi === 'Operasyon Müdürü')!.vekil).toContain('Genel Müdür Yardımcısı');
    expect(kr.find((x) => x.rol_adi === 'Teknik Müdür')!.kirmizi).toBe(true); // geçici vekille yürür
    expect(kr.find((x) => x.rol_adi === 'Teknik ve Operasyon Direktörü')!.kirmizi).toBe(false);
  });
});

describe('asıl personel gelince devir (ROL-2)', () => {
  it('Dosya Sorumlusu gelince ikiz ve yedek kapanır, bağlı ikinci sahip (CEO Operasyon Müdürü) da kapanır', async () => {
    const ds = await yeniKisi('Dosya Sorumlusu');
    expect(await atama(o.K.gmy!, 'Dosya Sorumlusu')).toEqual({ atama_turu: 'İkiz Görev', atama_durumu: 'Kapalı' });
    expect(await atama(o.K.hud!, 'Dosya Sorumlusu')).toEqual({ atama_turu: 'İkiz Görev', atama_durumu: 'Kapalı' });
    expect(await atama(o.K.cg!, 'Operasyon Müdürü')).toEqual({ atama_turu: 'Geçici Vekil', atama_durumu: 'Kapalı' });
    expect(await atama(o.K.gmy!, 'Operasyon Müdürü')).toEqual({ atama_turu: 'Geçici Vekil', atama_durumu: 'Aktif' });
    expect(await atama(ds, 'Dosya Sorumlusu')).toEqual({ atama_turu: 'Olağan', atama_durumu: 'Aktif' });
    const d = await devirler();
    expect(d.map((x) => [x.rol_adi, x.neden, x.yeni_ref])).toEqual(expect.arrayContaining([['Dosya Sorumlusu', 'Rol Sahibine Geçti', ds], ['Operasyon Müdürü', 'Bağlı Görev Sona Erdi', null]]));
    expect(d.filter((x) => x.rol_adi === 'Dosya Sorumlusu')).toHaveLength(2);
    expect(await rolDevriIsle(o.db)).toBe(3);
    expect((await devirler()).every((x) => x.durum === 'Tamamlandı')).toBe(true); // açık dosya yok
    // GMY'nin diğer rolleri ve asıl rolü yerinde; giriş ve yetkiler sürer.
    expect(await atama(o.K.gmy!, 'Genel Müdür Yardımcısı')).toEqual({ atama_turu: 'Asıl', atama_durumu: 'Aktif' });
    expect((await o.ist('GET', '/api/ben', await o.gir('gmy'))).json().roller.some((x: { rol_adi: string }) => x.rol_adi === 'Dosya Sorumlusu')).toBe(false);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE 'rol-devri:%'`, [ds])).rows[0].n).toBeGreaterThanOrEqual(1);
  });

  it('açık işi olan rolde devir görevi açılır; kalem kalmayınca görev ve devir kapanır', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, kayit_asamasi, olusturan_ref, atanan_sicil_ref) VALUES ($1,'Başvuru Firma','Çözüm Ortağı','Başvuru',$2,$2) RETURNING kimlik`, [`S-IKZ${Date.now()}`, o.K.tod])).rows[0].kimlik;
    const sc = await yeniKisi('Sicil Sorumlusu');
    expect(await atama(o.K.tod!, 'Sicil Sorumlusu')).toMatchObject({ atama_durumu: 'Kapalı' });
    await rolDevriIsle(o.db);
    const v = (await o.sup.query(`SELECT v.kimlik, v.durum, v.kalemler FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref WHERE r.rol_adi = 'Sicil Sorumlusu'`)).rows[0];
    expect(v.durum).toBe('Devir Görevinde'); expect(v.kalemler).toEqual([expect.objectContaining({ tur: 'Firma Başvurusu', kimlik: f })]);
    const k = await o.kart('Rol Devri', v.kimlik);
    expect(k).toMatchObject({ durum: 'Bekliyor', kategori: 'gorev', sahip_rol_ref: await rid('Firma Yönetimi Yöneticisi') });
    await o.sup.query(`UPDATE kurulus SET atanan_sicil_ref = $2 WHERE kimlik = $1`, [f, sc]); // ekrandan yeni sorumluya atandı
    await rolDevriIsle(o.db);
    expect((await o.sup.query(`SELECT durum FROM rol_devri WHERE kimlik = $1`, [v.kimlik])).rows[0].durum).toBe('Tamamlandı');
    expect((await o.kart('Rol Devri', v.kimlik)).durum).toBe('Tamamlandı');
  });

  it('kilit rol: Direktör talebi, GMY görüşü ve CEO onayıyla asıl Operasyon Müdürü gelir; GMY vekilliği kapanır', async () => {
    const opm = await yeniKisi();
    const t = await o.ist('POST', '/api/kilit-rol/talep', await o.gir('hud'), { rol: await rid('Operasyon Müdürü'), aday: opm, gerekce: 'Asıl Operasyon Müdürü işe başladı' });
    expect(t.statusCode).toBe(200);
    const k = await o.kart('Kilit Rol Ataması', t.json().kimlik);
    expect((await o.karar(k.kimlik, 'gmy', 'Onaya Gönder', 'Uygun')).statusCode).toBe(200);
    expect((await o.karar(k.kimlik, 'cg', 'Onayla', 'Onay')).statusCode).toBe(200);
    expect(await atama(opm, 'Operasyon Müdürü')).toMatchObject({ atama_durumu: 'Aktif', atama_turu: 'Olağan' });
    expect(await atama(o.K.gmy!, 'Operasyon Müdürü')).toMatchObject({ atama_durumu: 'Kapalı' });
    expect((await o.sup.query(`SELECT durum FROM rol_devri v JOIN rol r ON r.kimlik = v.rol_ref WHERE r.rol_adi = 'Operasyon Müdürü' AND v.eski_ref = $1`, [o.K.gmy])).rows[0].durum).toBe('Tamamlandı'); // aynı işlemde işlendi
    const kr = (await o.ist('GET', '/api/kilit-rol', await o.gir('cg'))).json().roller as { rol_adi: string; kirmizi: boolean }[];
    expect(kr.find((x) => x.rol_adi === 'Operasyon Müdürü')!.kirmizi).toBe(false);
    // Yeni Operasyon Müdürünün onayı GMY'ye değil kendisine düşer.
    expect(await zinciriDuzelt(o.db, [await rid('Operasyon Müdürü')], o.K.gmy)).toEqual([await rid('Operasyon Müdürü')]);
  });

  it('GMY\'deki ikinci Teknik Müdür, Teknik ve Operasyon Direktörünün ikiz dosya rollerinin hepsi asıl sahibine geçince kapanır', async () => {
    await yeniKisi('Teknik Uzman'); await yeniKisi('Teknik Yönetici');
    expect(await atama(o.K.gmy!, 'Teknik Müdür')).toMatchObject({ atama_durumu: 'Aktif' });
    await yeniKisi('Saha Sorumlusu');
    expect(await atama(o.K.gmy!, 'Teknik Müdür')).toMatchObject({ atama_durumu: 'Kapalı' });
    expect(await atama(o.K.tod!, 'Teknik Müdür')).toEqual({ atama_turu: 'Geçici Vekil', atama_durumu: 'Aktif' });
    // Teknik Müdür makamının tek sahibi Direktör; kendi kaydı Direktörlüğü (yine kendisi) atlayıp GMY'ye çıkar.
    expect(await zinciriDuzelt(o.db, [await rid('Teknik Müdür')], o.K.tod)).toEqual([await rid('Genel Müdür Yardımcısı')]);
  });
});
