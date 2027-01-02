// F3 (CEO 26.12.2026, F3-A): ihbar ve dosya açılışının sadeleşmesi.
// 1. İhbar tek ekranda kontrol edilip açılır: program mükerrerliği kendisi denetler (benzer dosya yoksa sorulmaz, iz kaydına "Kendiliğinden: benzer dosya yok");
//    yetki doğrulamasının dayanağı, yat bilgileri, sigorta e-postası ve sigorta eksperi aynı istekle gelir. Eksperi dosyanın Operasyon Müdürü de ekler.
// 2. Dosya ekibi tek formda (Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür, Teknik Uzman) atanır; önerenin yapamadığı atama varsa tek onayla kesinleşir.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', oy: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', ty: 'Teknik Müdür' };
let o: Ortam; let n = 0;
beforeAll(async () => { o = await ortamKur('yatonet360_test_f3_acilis', KADRO); }, 240_000);
afterAll(async () => { await o?.kapat(); });

const ihbar = async (yat: Record<string, unknown> = {}, e: Record<string, unknown> = {}) => {
  const r = await o.ist('POST', '/api/ihbar', await o.gir('ds'), { kanal: 'Telefon', sahibiAdi: 'Deneme Kaptan', sahibiTuru: 'Yatın Kaptanı', yetkiDurumu: 'Doğrulandı', telefon: '+905550001111', konum: 'Marmaris', yatDurumu: 'Bağlı', ihtiyac: 'Pervane hasarı',
    yat: { adi: `F3 Yat ${++n}`, markaDiger: 'Marka', modelDiger: 'Model', boy: 14, govde: 'Fiber', tur: 'Motor Yat', bayrak: 'Türk', kullanim: 'Özel', klas: 'Hayır', ...yat }, yatSahibi: { ad: 'Deneme Sahip', telefon: '+905550002222', eposta: `f3sahip${n}@deneme.yatonet.local` }, cevaplar: {}, ...e });
  expect(r.statusCode, r.body).toBe(200); return r.json() as { kimlik: string; talepNo: string };
};
const ac = async (talep: string, x: Record<string, unknown> = {}, k = 'ds') => o.ist('POST', `/api/ihbar/${talep}/acilis`, await o.gir(k), { karar: 'Kabul', ozet: 'Açılış', musteriTuru: 'Bireysel Müşteri', ...x });
const kartlar = async (tur: string, nesne: string) => (await o.sup.query(`SELECT kimlik, baslik, durum, zincir, sahip_rol_ref FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 ORDER BY olusturma_zamani`, [tur, nesne])).rows;
const ekip = async (d: string) => Object.fromEntries((await o.sup.query(`SELECT rol, kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL`, [d])).rows.map((r) => [r.rol, r.kullanici_ref]));
const durum = async (d: string) => (await o.sup.query(`SELECT statu, asama FROM dosya WHERE kimlik = $1`, [d])).rows[0];
const toplu = async (d: string, k: string, a: Record<string, string>) => o.ist('POST', `/api/dosya/${d}/ekip-toplu`, await o.gir(k), { atamalar: a });
const tumEkip = () => ({ 'Dosya Sorumlusu': o.K.ds!, 'Operasyon Müdürü': o.K.oy!, 'Teknik Müdür': o.K.ty!, 'Teknik Uzman': o.K.tu! });

describe('F3 tek ekranlı açılış', () => {
  it('benzer dosya yoksa mükerrerlik sorulmaz; program "Mükerrer değil" yazar ve iz kaydına "Kendiliğinden: benzer dosya yok" düşer', async () => {
    const t = await ihbar();
    const g = (await o.ist('GET', `/api/ihbar/${t.kimlik}`, await o.gir('ds'))).json();
    expect(g.adaylar).toEqual([]); expect(g.mukerrerKendiliginden).toBe(true);
    const r = await ac(t.kimlik); expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT mukerrerlik_sonucu FROM talep WHERE kimlik = $1`, [t.kimlik])).rows[0].mukerrerlik_sonucu).toBe('Mükerrer değil');
    const iz = (await o.sup.query(`SELECT gerekce, yeni_deger FROM denetim_izi WHERE eylem = 'Mükerrerlik Kontrolü' AND nesne_kimligi = $1`, [t.kimlik])).rows;
    expect(iz).toHaveLength(1); expect(iz[0].gerekce).toBe('Kendiliğinden: benzer dosya yok');
  });

  it('benzer dosya varsa karar sorulur: kararsız 409 (benzer dosya adıyla), Ayrı Olay gerekçe ister, Mükerrer Değil ile açılır', async () => {
    const t1 = await ihbar({ adi: 'F3 Benzer Yat' }); const r1 = await ac(t1.kimlik); expect(r1.statusCode, r1.body).toBe(200);
    const t2 = await ihbar({ adi: 'F3 Benzer Yat' });
    const r = await ac(t2.kimlik); expect(r.statusCode).toBe(409); expect(r.json().hata).toContain(r1.json().dosyaNo);
    expect((await ac(t2.kimlik, { mukerrerlik: { sonuc: 'Ayrı olay (gerekçeli)' } })).statusCode).toBe(400);
    const r2 = await ac(t2.kimlik, { mukerrerlik: { sonuc: 'Mükerrer değil' } }); expect(r2.statusCode, r2.body).toBe(200);
    const iz = (await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE eylem = 'Mükerrerlik Kontrolü' AND nesne_kimligi = $1`, [t2.kimlik])).rows;
    expect(iz).toHaveLength(1); expect(iz[0].gerekce).toBeNull();
  });

  it('yetki doğrulaması, yat bilgileri, sigorta e-postası ve eksper açılış ekranında girilir; tek "Dosya Ekibini Ata" kartı açılır', async () => {
    const t = await ihbar({ markaDiger: 'Bilinmiyor', modelDiger: 'Bilinmiyor', boy: undefined, govde: undefined }, { yetkiDurumu: 'Beyan · Doğrulama Bekliyor', sigortaci: 'F3 Sigorta', hasarNo: 'H-F3-1' });
    // Yetki doğrulanmadan Kabul olmaz; dayanak aynı istekle verilince açılır.
    const r0 = await ac(t.kimlik, { musteriTuru: 'Sigorta Şirketi' }); expect(r0.statusCode).toBe(409); expect(r0.json().hata).toContain('Yetki doğrulanmadan');
    expect((await ac(t.kimlik, { musteriTuru: 'Sigorta Şirketi', dayanak: 'Ruhsat', sigortaEposta: 'gecersiz' })).statusCode).toBe(400);
    const r = await ac(t.kimlik, { musteriTuru: 'Sigorta Şirketi', dayanak: 'Ruhsattaki ad ile ihbar eden aynı', sigortaEposta: 'hasar@f3-sigorta.com.tr', eksper: { ad: 'F3 Eksper', eposta: 'f3eksper@deneme.yatonet.local' },
      yat: { markaDiger: 'F3 Marka', modelDiger: 'F3 Model', boy: 12.5, govde: 'Ahşap', tahrik: 'Tek dizel', kaynak: 'Ruhsat' } });
    expect(r.statusCode, r.body).toBe(200); const d = r.json().kimlik as string;
    const tp = (await o.sup.query(`SELECT ihbar_yetki_durumu, yetki_dayanagi_beyani FROM talep WHERE kimlik = $1`, [t.kimlik])).rows[0];
    expect(tp).toEqual({ ihbar_yetki_durumu: 'Doğrulandı', yetki_dayanagi_beyani: 'Ruhsattaki ad ile ihbar eden aynı' });
    const y = (await o.sup.query(`SELECT y.marka_diger, y.model_diger, y.tam_boy_m::float boy, y.govde_malzemesi, y.tahrik_turu, y.boy_kaynagi FROM yat y JOIN dosya d ON d.yat_ref = y.kimlik WHERE d.kimlik = $1`, [d])).rows[0];
    expect(y).toEqual({ marka_diger: 'F3 Marka', model_diger: 'F3 Model', boy: 12.5, govde_malzemesi: 'Ahşap', tahrik_turu: 'Tek dizel', boy_kaynagi: 'Ruhsat' });
    expect((await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'Marka Model Onayı' AND ozet = 'F3 Marka / F3 Model'`)).rowCount).toBe(0); // SDL-M6: haftalık toplu onay listesinde
    expect((await (await import('../src/yat.js')).bekleyenMarkaModeller(o.db)).some((x) => x.marka === 'F3 Marka')).toBe(true);
    expect((await o.sup.query(`SELECT p.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi p ON p.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [d])).rows[0].eposta).toBe('hasar@f3-sigorta.com.tr');
    expect((await o.sup.query(`SELECT eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Eksper' AND aktif`, [d])).rows.map((x) => x.eposta)).toEqual(['f3eksper@deneme.yatonet.local']);
    // F3: tek kart, ayrı teknik kart yok; Dosya sayfasında tek satır "Dosya Ekibini Ata" (form et-ata); yat bilgisi tam olduğundan eksik yat satırı yok.
    const k = await kartlar('Dosya Ekibi Ataması', d); expect(k.map((x) => x.baslik)).toEqual([`${r.json().dosyaNo} · Dosya Ekibini Ata`]);
    expect(await kartlar('Teknik Ekip Ataması', d)).toEqual([]);
    const v = (await o.ist('GET', `/api/dosya/${d}`, await o.gir('opm'))).json();
    expect(v.yapilacaklar.filter((x: { is: string }) => /Ata$/.test(x.is)).map((x: { is: string; form?: object }) => [x.is, x.form])).toEqual([['Dosya Ekibini Ata', { hedef: 'et-ata' }]]);
    expect(v.eksikYat).toEqual([]);
  });

  it('U5-Y03 (K40, YTB-3): hasar onarımında açılış formundan "Bilinmiyor" marka, model ya da tahrik gelirse dosya açılmaz', async () => {
    const t = await ihbar();
    for (const yat of [{ markaDiger: 'Bilinmiyor', modelDiger: 'Bilinmiyor' }, { markaDiger: 'F3 Marka', modelDiger: 'Bilinmiyor' }, { tahrik: 'Bilinmiyor' }]) {
      const r = await ac(t.kimlik, { hizmetTuru: 'Hasar onarımı', yat }); expect(r.statusCode, r.body).toBe(400); expect(r.json().hata).toContain('"Bilinmiyor" yerine');
    }
    expect((await o.sup.query(`SELECT count(*)::int n FROM dosya WHERE talep_ref = $1`, [t.kimlik])).rows[0].n).toBe(0);
    const r = await ac(t.kimlik, { hizmetTuru: 'Hasar onarımı', yat: { markaDiger: 'F3 Marka', modelDiger: 'F3 Model', tahrik: 'Tek dizel' } }); expect(r.statusCode, r.body).toBe(200);
  });

  it('eksik yat bilgisi ayrı adım değildir; Dosya sayfasında tek satırla görünür', async () => {
    const t = await ihbar({ markaDiger: 'X', modelDiger: 'Y', boy: 10, govde: 'Fiber' });
    const d = (await ac(t.kimlik)).json().kimlik as string;
    expect((await o.ist('GET', `/api/dosya/${d}`, await o.gir('opm'))).json().eksikYat).toEqual(['tahrik']);
  });

  it('eksperi dosyanın Operasyon Müdürü de ekler; ekip dışındaki kişi ekleyemez', async () => {
    const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
    expect((await toplu(d, 'opm', { 'Dosya Sorumlusu': o.K.ds2!, 'Operasyon Müdürü': o.K.oy!, 'Teknik Müdür': o.K.ty!, 'Teknik Uzman': o.K.tu! })).statusCode).toBe(200);
    await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Onayla');
    expect((await o.ist('POST', `/api/dosya/${d}/eksper`, await o.gir('opm'), { ad: 'E', eposta: 'f3e2@deneme.yatonet.local' })).statusCode).toBe(404); // ekipte değil
    const r = await o.ist('POST', `/api/dosya/${d}/eksper`, await o.gir('oy'), { ad: 'F3 Eksper İki', eposta: 'f3e2@deneme.yatonet.local' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('GET', `/api/dosya/${d}`, await o.gir('oy'))).json().yetki.eksper).toBe(true);
    expect((await o.ist('GET', `/api/dosya/${d}`, await o.gir('tu'))).json().yetki.eksper).toBe(false);
  });
});

describe('F3 tek ekranlı dosya ekibi', () => {
  it('önerenin yapamadığı teknik atama tek onaya gider (Teknik Müdür makamı); onaylanınca dört atama birlikte kesinleşir, dosya Aktif / Keşif', async () => {
    const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
    expect((await toplu(d, 'opm', { 'Dosya Sorumlusu': o.K.ds! })).json().hata).toBe('Eksik: Operasyon Müdürü, Teknik Müdür, Teknik Uzman.');
    const yanlis = await toplu(d, 'opm', { ...tumEkip(), 'Teknik Uzman': o.K.ds! }); expect(yanlis.statusCode).toBe(400); expect(yanlis.json().hata).toBe('Teknik Uzman: Seçilen kişi Teknik Uzman rolünde değildir.');
    const r = await toplu(d, 'opm', tumEkip()); expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ durum: 'Onaya Gönderildi', makam: 'Teknik Müdür' });
    expect(await ekip(d)).toEqual({}); // onaydan önce hiçbir atama yazılmaz
    expect((await kartlar('Dosya Ekibi Ataması', d)).map((x) => x.durum)).toEqual(['Tamamlandı']);
    const k = await o.kart('Dosya Ekibi Onayı', d); expect(k.ozet).toContain('Teknik Uzman:');
    expect((await toplu(d, 'opm', tumEkip())).statusCode).toBe(409); // öneri onay beklerken yenisi gönderilmez
    const v = (await o.ist('GET', `/api/dosya/${d}`, await o.gir('opm'))).json();
    expect(v.ekipOnerisi.durum).toBe('Bekliyor'); expect(v.ekipOnerisi.makam).toBe('Teknik Müdür'); expect(v.ekipOnerisi.satirlar).toHaveLength(4);
    expect(v.yapilacaklar.some((x: { is: string }) => x.is === 'Dosya Ekibini Ata')).toBe(false);
    expect((await o.karar(k.kimlik, 'ty', 'Onayla')).statusCode).toBe(403); // Teknik Müdür olarak atanan kişi kendi atamasını onaylamaz (görev ayrılığı)
    const ok = await o.karar(k.kimlik, 'tm', 'Onayla'); expect(ok.statusCode, ok.body).toBe(200);
    expect(await ekip(d)).toEqual({ 'Dosya Sorumlusu': o.K.ds, 'Operasyon Müdürü': o.K.oy, 'Teknik Müdür': o.K.ty, 'Teknik Uzman': o.K.tu });
    expect(await durum(d)).toEqual({ statu: 'Aktif', asama: 'Keşif' });
    const at = (await o.sup.query(`SELECT rol, olusturan_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1`, [d])).rows;
    expect(Object.fromEntries(at.map((x) => [x.rol, x.olusturan_ref]))).toEqual({ 'Dosya Sorumlusu': o.K.opm, 'Operasyon Müdürü': o.K.opm, 'Teknik Müdür': o.K.tm, 'Teknik Uzman': o.K.tm });
    expect((await o.sup.query(`SELECT durum FROM dosya_ekip_onerisi WHERE dosya_ref = $1`, [d])).rows[0].durum).toBe('Onaylandı');
    // YDG-2 (CEO 29.12.2026): yat değeri görevi yalnız Operasyon Müdürüne açılır.
    expect((await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Yat Değeri Görüşü' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [d])).rows.map((x) => x.sahip_kullanici_ref)).toEqual([o.K.oy]);
  });

  it('SDL-K2: kendini Operasyon Müdürü seçen önerenin ataması onaysız kesinleşir; Dosya Ekibi Onayı kartı açılmaz, üst makama yalnız bilgi gider', async () => {
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Teknik Müdür'`, [o.K.opm]); // opm iki atama iznine de sahip
    try {
      const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
      const r = await toplu(d, 'opm', { ...tumEkip(), 'Operasyon Müdürü': o.K.opm! }); expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ durum: 'Atandı' });
      expect(await o.kart('Dosya Ekibi Onayı', d)).toBeUndefined();
      expect((await ekip(d))['Operasyon Müdürü']).toBe(o.K.opm);
      expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Kendi Ataması (Bilgi)' AND nesne_kimligi = $1`, [d])).rows[0].n).toBe(1);
      expect(await durum(d)).toEqual({ statu: 'Aktif', asama: 'Keşif' });
    } finally { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = current_date WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik Müdür')`, [o.K.opm]); }
  });
  it('İkizlik: Teknik Müdür rolünün tek sahibi öneriyle atanan kişiyse teknik atamalar kendiliğinden kesinleşir; kart açılmaz, üst makama bilgi gider', async () => {
    await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Kapalı', bitis_tarihi = current_date WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik Müdür') AND atama_durumu = 'Aktif'`, [o.K.tm]);
    try {
      const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
      const r = await toplu(d, 'opm', tumEkip()); expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ durum: 'Atandı' });
      expect(await o.kart('Dosya Ekibi Onayı', d)).toBeUndefined();
      expect(await ekip(d)).toEqual({ 'Dosya Sorumlusu': o.K.ds, 'Operasyon Müdürü': o.K.oy, 'Teknik Müdür': o.K.ty, 'Teknik Uzman': o.K.tu });
      expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'İkizlik: Atama Onayı Kendiliğinden Geçti' AND nesne_kimligi = $1`, [d])).rows[0].n).toBe(2);
      expect(await durum(d)).toEqual({ statu: 'Aktif', asama: 'Keşif' });
    } finally { await o.sup.query(`UPDATE rol_atamasi SET atama_durumu = 'Aktif', bitis_tarihi = NULL WHERE kullanici_ref = $1 AND rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik Müdür')`, [o.K.tm]); }
  });
  it('ret edilen öneri yerine Operasyon Müdürüne yeniden "Dosya Ekibini Ata" kartı açılır', async () => {
    const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
    expect((await toplu(d, 'opm', tumEkip())).statusCode).toBe(200);
    expect((await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Reddet', 'Uygun değil')).statusCode).toBe(200);
    expect((await kartlar('Dosya Ekibi Ataması', d)).map((x) => x.durum)).toEqual(['Tamamlandı', 'Bekliyor']);
    expect(await ekip(d)).toEqual({});
  });

  it('boy ve gövde bilinmiyorsa Teknik Uzman sonra atanır; tamamlanınca ayrı teknik kart açılır', async () => {
    const t = await ihbar({ boy: undefined, govde: undefined }); const d = (await ac(t.kimlik)).json().kimlik as string;
    const v = (await o.ist('GET', `/api/dosya/${d}`, await o.gir('opm'))).json();
    expect(v.yapilacaklar.map((x: { is: string }) => x.is)).toEqual(expect.arrayContaining(['Dosya Ekibini Ata', 'Boy ve Gövde Malzemesini Tamamla']));
    expect((await toplu(d, 'opm', tumEkip())).statusCode).toBe(409); // Teknik Uzman verilemez
    const { 'Teknik Uzman': _tu, ...uc } = tumEkip();
    expect((await toplu(d, 'opm', uc)).statusCode).toBe(200);
    expect((await o.karar((await o.kart('Dosya Ekibi Onayı', d)).kimlik, 'tm', 'Onayla')).statusCode).toBe(200);
    expect((await durum(d)).statu).toBe('Açılış Kontrolünde');
    expect(await kartlar('Teknik Ekip Ataması', d)).toEqual([]);
    expect((await o.ist('POST', `/api/dosya/${d}/yat-bilgisi`, await o.gir('ds'), { boy: 11, govde: 'Fiber', kaynak: 'Ruhsat' })).statusCode).toBe(200);
    expect((await kartlar('Teknik Ekip Ataması', d)).map((x) => x.durum)).toEqual(['Bekliyor']);
    expect((await o.ata(d, 'tu', 'Teknik Uzman', 'tm')).statusCode).toBe(200);
    expect(await durum(d)).toEqual({ statu: 'Aktif', asama: 'Keşif' });
  });

  it('paketsiz ve eski akış: tek rollü atama ucu aynen çalışır; dört rol tamamlanınca tek kart kapanır', async () => {
    const t = await ihbar(); const d = (await ac(t.kimlik)).json().kimlik as string;
    for (const [kim, rol, yapan] of [['ds', 'Dosya Sorumlusu', 'opm'], ['oy', 'Operasyon Müdürü', 'opm']] as const) expect((await o.ata(d, kim, rol, yapan)).statusCode).toBe(200);
    expect((await kartlar('Dosya Ekibi Ataması', d)).map((x) => x.durum)).toEqual(['Bekliyor']); // teknik roller eksik
    for (const [kim, rol, yapan] of [['tu', 'Teknik Uzman', 'tm'], ['ty', 'Teknik Müdür', 'tm']] as const) expect((await o.ata(d, kim, rol, yapan)).statusCode).toBe(200);
    expect((await kartlar('Dosya Ekibi Ataması', d)).map((x) => x.durum)).toEqual(['Tamamlandı']);
    expect(await durum(d)).toEqual({ statu: 'Aktif', asama: 'Keşif' });
    expect((await toplu(d, 'opm', tumEkip())).statusCode).toBe(409); // açılış sonrası tek ekranlı atama yok
  });
});
