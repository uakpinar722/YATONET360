import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ihlalAc, imhaHazirlikGorevi, imhaListesiUret, imhaYenidenUygula, kvkkIsle } from '../src/kvkk.js';
import { ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', ty: 'Teknik Müdür', tm: 'Teknik Müdür', hud: 'Hukuk, Risk ve Uyum Direktörü', huu: 'Hukuk ve Uyum Uzmanı', bim: 'Bilgi İşlem Uzmanı', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
const belge = async (d: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'K','Gizli','Dosya',$2,'Sistem',current_date,$3) RETURNING kimlik`, [`B-${Math.random()}`, d, o.K.ds])).rows[0].kimlik as string;

beforeAll(async () => { o = await ortamKur('yatonet360_test48', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('veri ihlali (YG-529, YG-1201–1204)', () => {
  it('her kullanıcı bildirir; kritik kart ve SMS; görünürlük sınırlı', async () => {
    const r = await o.ist('POST', '/api/veri-ihlali', await o.gir('ds'), { ozet: 'Yanlış alıcı', olayTuru: 'Yanlış alıcıya e-posta' }); expect(r.statusCode, r.body).toBe(200); expect(r.json().olayNo).toMatch(/^OLY-\d{4}-\d{4}$/);
    expect((await o.ist('POST', '/api/veri-ihlali', await o.gir('ds'), { ozet: '' })).statusCode).toBe(400);
    expect((await o.kart('Veri İhlali Şüphesi', r.json().kimlik)).oncelik).toBe('Kritik');
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = ANY($2::text[])`, [`veri-ihlali:${r.json().kimlik}`, [o.K.bim, o.K.hud, o.K.gmy]])).rowCount).toBe(3); // YG-529: GMY de alır
    expect((await o.ist('GET', '/api/veri-ihlali', await o.gir('ds'))).statusCode).toBe(403);
    expect((await o.ist('GET', '/api/veri-ihlali', await o.gir('bim'))).statusCode).toBe(200);
  });
  it('üst yönetim, sürümlü bulgu, 72 saat gerekçesi, kanıtsız kapanış yok', async () => {
    const eski = new Date(Date.now() - 80 * 3_600_000); const v = await ihlalAc(o.db, { ozet: 'S', olayTuru: 'Teknik güvenlik olayı', ogrenme: eski, farkEden: o.K.ds! }); const u = `/api/veri-ihlali/${v.kimlik}`; const hud = await o.gir('hud');
    expect((await o.ist('POST', `${u}/degerlendir`, await o.gir('bim'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', `${u}/degerlendir`, hud, {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1 AND kullanici_ref = $2`, [`veri-ihlali-ust:${v.kimlik}`, o.K.gmy])).rowCount).toBe(1);
    expect((await o.ist('POST', `${u}/bulgu`, await o.gir('bim'), { kisiSayisi: 3, tedbirler: 'Erişim kapatıldı' })).json().surum).toBe(1);
    expect((await o.ist('POST', `${u}/bulgu`, hud, { kisiSayisi: 5 })).json().surum).toBe(2);
    expect((await o.sup.query(`SELECT etkilenen_kisi_sayisi, sinirlama_tedbirleri FROM veri_ihlali WHERE kimlik = $1`, [v.kimlik])).rows[0]).toEqual({ etkilenen_kisi_sayisi: 5, sinirlama_tedbirleri: 'Erişim kapatıldı' });
    expect((await o.ist('POST', `${u}/kurul-bildirimi`, hud, { zaman: new Date().toISOString() })).json().hata).toContain('gecikme gerekçesi');
    expect(await kvkkIsle(o.db)).toBeGreaterThan(0);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1`, [`ihlal-kurul:${v.kimlik}:asildi`])).rowCount).toBeGreaterThan(0);
    expect((await o.ist('POST', `${u}/kapat`, hud, { kokNeden: 'K', kanit: crypto.randomUUID() })).statusCode).toBe(400);
    const d = await o.dosyaAc({}, {}); const kn = await belge(d.kimlik);
    expect((await o.ist('POST', `${u}/kapat`, hud, { kokNeden: 'K', kanit: kn })).json().hata).toContain('Bildirim kararı');
    expect((await o.ist('POST', `${u}/kurul-bildirimi`, hud, { zaman: new Date().toISOString(), gecikme: 'Kapsam belirsizdi' })).statusCode).toBe(200);
    expect((await o.ist('POST', `${u}/kapat`, hud, { kokNeden: 'K', kanit: kn })).statusCode).toBe(200);
    expect((await o.ist('POST', `${u}/bulgu`, hud, { kisiSayisi: 9 })).statusCode).toBe(409);
  });
});

describe('ilgili kişi başvurusu (YG-1218–1220)', () => {
  it('30 gün, doğrulama, arama, hazırlayan-onaylayan ayrımı, kanıtlı yanıt', async () => {
    const u = await o.gir('huu'); const P = { ad: 'Başvuran B', iletisim: 'b@x.local', kanal: 'KEP', yanitKanali: 'KEP', talepler: ['Düzeltme isteme'], alinma: '2026-11-01' };
    expect((await o.ist('POST', '/api/kvkk-basvuru', await o.gir('ds'), P)).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/kvkk-basvuru', u, { ...P, kanal: 'Telefon' })).statusCode).toBe(400);
    for (const alinma of ['abc', '2026-13-45']) expect((await o.ist('POST', '/api/kvkk-basvuru', u, { ...P, alinma })).statusCode).toBe(400); // DNT-90: geçersiz tarih 500 vermez
    const r = await o.ist('POST', '/api/kvkk-basvuru', u, P); expect(r.statusCode, r.body).toBe(200); expect(r.json().sonYanit).toBe('2026-12-01'); const a = `/api/kvkk-basvuru/${r.json().kimlik}`;
    expect((await o.ist('POST', `${a}/arama`, u, { terim: 'Başvuran' })).json().hata).toContain('kimliği');
    expect((await o.ist('POST', `${a}/karar`, u, { karar: 'Kabul', gerekce: 'G' })).json().hata).toContain('Kimlik');
    await o.ist('POST', `${a}/dogrula`, u, {});
    expect((await o.ist('POST', `${a}/karar`, u, { karar: 'Kabul', gerekce: 'G' })).json().hata).toContain('arama');
    const ar = await o.ist('POST', `${a}/arama`, u, { terim: 'Dosya', elleKontrol: ['Arşiv', 'Dış Hizmetler'] }); expect(ar.statusCode, ar.body).toBe(200); expect(ar.json().sonuc).toHaveProperty('Mesaj Geçmişi'); expect(ar.json().sonuc).toHaveProperty('Gönderim Kaydı'); expect(ar.json().sonuc).toHaveProperty('Paylaşım Bağlantısı'); expect(ar.json().sonuc).toHaveProperty('Hasar Paylaşım Talebi');
    expect((await o.ist('POST', `${a}/yanit`, u, { tarih: '2026-11-10', kanit: crypto.randomUUID() })).json().hata).toContain('onaylı karar');
    // YG-1220: yedek/arşiv ve kayıtlı dış hizmetler elle kontrol edilmeden karar hazırlanmaz.
    expect((await o.ist('POST', `${a}/karar`, u, { karar: 'Kabul', gerekce: 'Uygun' })).json().eksik).toContain('Yedek ve Arşiv');
    await o.ist('POST', `${a}/arama`, u, { terim: 'Dosya', elleKontrol: ar.json().elleGerekli });
    expect((await o.kart('KVKK Karar Taslağı', r.json().kimlik)).durum).toBe('Bekliyor'); // T-YG1695
    expect((await o.ist('POST', `${a}/karar`, u, { karar: 'Kabul', gerekce: 'Uygun' })).json().durum).toBe('Onayda');
    expect((await o.kart('KVKK Karar Taslağı', r.json().kimlik)).durum).toBe('Tamamlandı');
    expect(await imhaHazirlikGorevi(o.db, new Date('2030-12-10T09:00:00Z'))).toBe(false);
    expect(await imhaHazirlikGorevi(o.db, new Date('2030-12-16T09:00:00Z'))).toBe(true); expect(await imhaHazirlikGorevi(o.db, new Date('2030-12-20T09:00:00Z'))).toBe(false);
    expect(await o.kart('İmha Dönemi Hazırlığı', '2031-Ocak')).toBeDefined();
    const k = await o.kart('KVKK Başvuru Kararı', r.json().kimlik); expect((await o.karar(k.kimlik, 'hud', 'Onayla')).statusCode).toBe(200);
    const d = await o.dosyaAc({}, {}); expect((await o.ist('POST', `${a}/yanit`, u, { tarih: '2026-11-10', kanit: await belge(d.kimlik) })).statusCode).toBe(200);
  });
  it('son yanıt yaklaşınca uyarı', async () => {
    const u = await o.gir('huu'); const bug = istanbulBugun(new Date(Date.now() - 25 * 86_400_000));
    const r = await o.ist('POST', '/api/kvkk-basvuru', u, { ad: 'C', iletisim: 'c', kanal: 'KEP', yanitKanali: 'KEP', talepler: ['Düzeltme isteme'], alinma: bug });
    await kvkkIsle(o.db);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE olay_anahtari = $1`, [`basvuru-son:${r.json().kimlik}`])).rowCount).toBeGreaterThan(0);
  });
});

describe('güvenlik logu saklama (YG-1225)', () => {
  it('24 ayı dolan giriş logu silinir, özeti kalır; iş izi ve yeni log kalır; uygulama doğrudan silemez (YG1225-LOG)', async () => {
    const eski = new Date(Date.now() - 25 * 30 * 86_400_000);
    const g = (await o.sup.query(`INSERT INTO denetim_izi (eylem, sonuc, olay_zamani, butunluk_degeri) VALUES ('Giriş Denemesi', 'Başarısız', $1, 'x') RETURNING kimlik`, [eski])).rows[0].kimlik;
    const is = (await o.sup.query(`INSERT INTO denetim_izi (eylem, sonuc, olay_zamani, butunluk_degeri) VALUES ('Onay Kararı', 'Başarılı', $1, 'x') RETURNING kimlik`, [eski])).rows[0].kimlik;
    await expect(o.db.query(`DELETE FROM denetim_izi WHERE kimlik = $1`, [g])).rejects.toThrow();
    await expect(o.db.query(`SELECT guvenlik_izi_ayikla(now())`)).rejects.toThrow();
    const { kvkkIsle } = await import('../src/kvkk.js'); await kvkkIsle(o.db);
    expect((await o.sup.query(`SELECT kimlik FROM denetim_izi WHERE kimlik = ANY($1)`, [[g, is]])).rows.map((r) => r.kimlik)).toEqual([is]);
    expect((await o.sup.query(`SELECT butunluk_degeri FROM denetim_izi_ayiklama WHERE kimlik = $1`, [g])).rowCount).toBe(1);
  });
});

describe('saklama, hukuki koruma, imha (YG-608, YG-1222, YG-1223, YG-1228, YG-1230–1232)', () => {
  const kapaliDosya = async (t = '2020-01-01') => { const d = await o.dosyaAc({}, {}); await o.sup.query(`UPDATE dosya SET statu = 'Kapalı', kapanma_nedeni = 'Tamamlandı', kapanis_zamani = $2 WHERE kimlik = $1`, [d.kimlik, t]); return d; };
  it('süresi dolan listeye girer; korunan ve açık garantili girmez; birim ve onay ayrı; imha uygulanır; geri yüklenen tekrar imha edilir', async () => {
    const d = await kapaliDosya(); const kor = await kapaliDosya(); const yeni = await kapaliDosya(new Date().toISOString()); const bl = await belge(d.kimlik);
    await o.sup.query(`INSERT INTO hukuki_koruma (gerekce_turu, kapsam_konu, dosya_ref, karar_sahibi_ref, gozden_gecirme_tarihi) VALUES ('Uyuşmazlık','D',$1,$2,'2099-01-01')`, [kor.kimlik, o.K.hud]);
    const fk = (await o.sup.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, kanal, kaynak, metin_surumu, durum) VALUES ($1,'Ticari elektronik ileti onayı','SMS','Profil','R00','Geri Alındı') RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    expect(await imhaListesiUret(o.db, new Date('2026-03-15T10:00:00Z'))).toBeNull();
    const l = await imhaListesiUret(o.db, new Date('2027-01-15T10:00:00Z')); expect(l).toBeTruthy();
    expect(await imhaListesiUret(o.db, new Date('2027-01-16T10:00:00Z'))).toBeNull();
    const G = (await o.ist('GET', '/api/imha-listesi', await o.gir('huu'))).json().find((x: { kimlik: string }) => x.kimlik === l); const ids = G.kalemler.map((k: { ozet: string }) => k.ozet);
    expect(ids).toContain(d.dosyaNo); expect(ids).not.toContain(kor.dosyaNo); expect(ids).not.toContain(yeni.dosyaNo); expect(G.kalemler.some((k: { grup_kod: string }) => k.grup_kod === 'RIZA')).toBe(true);
    expect((await o.kart('İmha Listesi', l!)).oncelik).toBeTruthy();
    const huu = await o.gir('huu'); const hd = G.kalemler.find((k: { grup_kod: string }) => k.grup_kod === 'RIZA');
    expect((await o.ist('POST', `/api/imha-kalemi/${hd.kimlik}/cikar`, huu, {})).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/imha-kalemi/${hd.kimlik}/cikar`, huu, { gerekce: 'Devam eden talep' })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/imha-listesi/${l}/birime-gonder`, await o.gir('ds'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/imha-listesi/${l}/birime-gonder`, huu, {})).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/imha-listesi/${l}/birim-onay`, await o.gir('ds'), {})).statusCode).toBe(403);
    expect((await o.ist('POST', `/api/imha-listesi/${l}/birim-onay`, await o.gir('opm'), {})).statusCode).toBe(200);
    const on = await o.kart('İmha Onayı', l!); const ok = await o.karar(on.kimlik, 'hud', 'Onayla'); expect(ok.statusCode, ok.body).toBe(200);
    expect((await o.sup.query(`SELECT kisi_adi_soyadi, telefon FROM dosya_tarafi WHERE dosya_ref = $1 LIMIT 1`, [d.kimlik])).rows[0]).toEqual({ kisi_adi_soyadi: 'İmha Edildi', telefon: null });
    expect((await o.sup.query(`SELECT imha_zamani FROM belge WHERE kimlik = $1`, [bl])).rows[0].imha_zamani).not.toBeNull();
    expect((await o.sup.query(`SELECT imha_zamani FROM acik_riza WHERE kimlik = $1`, [fk])).rows[0].imha_zamani).toBeNull();
    const t = await o.ist('GET', `/api/imha-listesi/${l}/tutanak`, huu); expect(t.statusCode, t.body).toBe(200); expect(t.json().gruplar[0].adet).toBeGreaterThan(0);
    // Yedekten dönüş benzetimi
    await o.sup.query(`UPDATE dosya SET imha_zamani = NULL WHERE kimlik = $1`, [d.kimlik]); await o.sup.query(`UPDATE dosya_tarafi SET kisi_adi_soyadi = 'Eski Ad' WHERE dosya_ref = $1`, [d.kimlik]);
    expect(await imhaYenidenUygula(o.db)).toBe(1);
    expect((await o.sup.query(`SELECT kisi_adi_soyadi FROM dosya_tarafi WHERE dosya_ref = $1 LIMIT 1`, [d.kimlik])).rows[0].kisi_adi_soyadi).toBe('İmha Edildi');
  });
  it('hukuki koruma yalnız Hukuk, Risk ve Uyum Direktörü; süresiz olmaz; kaldırılabilir', async () => {
    const d = await kapaliDosya('2024-01-01');
    expect((await o.ist('POST', '/api/hukuki-koruma', await o.gir('huu'), { gerekce: 'Denetim', konu: 'K', dosya: d.kimlik, gozden: '2027-01-01' })).statusCode).toBe(403);
    expect((await o.ist('POST', '/api/hukuki-koruma', await o.gir('hud'), { gerekce: 'Denetim', konu: 'K', dosya: d.kimlik })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/hukuki-koruma', await o.gir('hud'), { gerekce: 'Denetim', konu: 'K', dosya: d.kimlik, gozden: '2027-01-01' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/hukuki-koruma/${r.json().kimlik}/kaldir`, await o.gir('hud'), {})).statusCode).toBe(200);
  });
  it('sicilde ilişki bitişi çıkarılınca işlenir', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, ag_statusu, olusturan_ref) VALUES ('S-KV','F','Çözüm Ortağı','Aktif',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`UPDATE kurulus SET ag_statusu = 'Çıkarıldı' WHERE kimlik = $1`, [f]);
    expect((await o.sup.query(`SELECT iliski_bitis FROM kurulus WHERE kimlik = $1`, [f])).rows[0].iliski_bitis).not.toBeNull();
  });
  it('kapanış hesabı damgalanır', async () => {
    await o.sup.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Kapalı' WHERE kimlik = $1`, [o.K.tu]);
    expect((await o.sup.query(`SELECT kapanma_zamani FROM kullanici_hesabi WHERE kimlik = $1`, [o.K.tu])).rows[0].kapanma_zamani).not.toBeNull();
    await o.sup.query(`UPDATE kullanici_hesabi SET hesap_durumu = 'Aktif' WHERE kimlik = $1`, [o.K.tu]);
  });
});

describe('saklama grubu (YG-1222)', () => {
  it('fatura belgesi 10 yıl ve yıl sonundan, rapor 5 yıl', async () => {
    const { saklamaGrubu } = await import('../src/kvkk.js');
    expect(saklamaGrubu('Proforma')).toBe('MAL-10'); expect(saklamaGrubu('Fiyat Teklifi')).toBe('TIC-10'); expect(saklamaGrubu('Kurtarma Sözleşmesi')).toBe('SOZ-10'); expect(saklamaGrubu('Teknik Rapor')).toBe('OPS-5');
    const d = await o.dosyaAc({}, {}); await o.sup.query(`UPDATE dosya SET kapanis_zamani = '2020-06-01', statu = 'Kapalı', kapanma_nedeni = 'Tamamlandı' WHERE kimlik = $1`, [d.kimlik]);
    const b = async (tur: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,$2,'Gizli','Dosya',$3,'Sistem',current_date,$4) RETURNING kimlik`, [`${tur}-${d.kimlik}`, tur, d.kimlik, Object.values(o.K)[0]])).rows[0].kimlik as string;
    const pr = await b('Proforma'); const ra = await b('Teknik Rapor'); await kvkkIsle(o.db);
    const g = async (id: string) => (await o.sup.query(`SELECT saklama_grubu, saklama_bitis::text s FROM belge WHERE kimlik = $1`, [id])).rows[0];
    expect((await g(pr)).saklama_grubu).toBe('MAL-10'); expect((await g(pr)).s).toContain('2030-12-3');
    expect((await g(ra)).saklama_grubu).toBe('OPS-5'); expect((await g(ra)).s).toContain('2025-0');
    // YG-608: dosya dışı bağ: iş emri belgesi dosya kapanışından, kuruluş belgesi ilişki bitişinden hesaplanır.
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref, iliski_bitis) VALUES ($1,'SK','Çözüm Ortağı',$2,'2021-03-01') RETURNING kimlik`, [`S-SK${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds])).rows[0].kimlik;
    const bb = async (tur: string, bag: string, id: string) => (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,$2,'Gizli',$3,$4,'Sistem',current_date,$5) RETURNING kimlik`, [`${tur}-${Math.random()}`, tur, bag, id, o.K.ds])).rows[0].kimlik as string;
    const ie = await bb('Teknik Rapor', 'İş Emri', e); const ks = await bb('Vergi levhası', 'Kuruluş', f); await kvkkIsle(o.db);
    expect(await g(ie)).toMatchObject({ saklama_grubu: 'OPS-5', s: '2025-06-01' });
    expect(await g(ks)).toMatchObject({ saklama_grubu: 'ILS-5', s: '2026-03-01' });
  });
});

describe('saklama süresi tanımsız gruplar (YG-1227)', () => {
  it('eski destek talebi ve toplantı imha listesine girer, imhada metinleri gerçekten silinir ve bir daha listeye girmez (DNT-22)', async () => {
    const { imhaListesiUret, kalemUygula } = await import('../src/kvkk.js');
    const ilk = Object.values(o.K)[0];
    // Önceki sürüm var olmayan sütunlarla ekleyip hatayı yuttuğundan hiçbir şey sınamıyordu.
    const dt = (await o.sup.query(`INSERT INTO destek_talebi (talep_no, tur, belirti, seviye, durum, acan_ref, yanit_son, olusturma_zamani, kapanis_zamani) VALUES ($1,'Hata','Ahmet Bey ekranı açamıyor','D3','Kapalı',$2,now() - interval '7 years',now() - interval '7 years',now() - interval '6 years') RETURNING kimlik`, [`DT-ESKI-${Date.now()}`, ilk])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO destek_mesaji (talep_ref, yazan_ref, metin) VALUES ($1,$2,'Telefonum 0555 000 00 00')`, [dt, ilk]);
    const tp = (await o.sup.query(`INSERT INTO toplanti (tpl_kod, konu, baslangic, sure_dk, oncelik, duzenleyen_ref, baskan_ref, durum, tutanak, kapanis_zamani) VALUES ('TPL-01','Personel X performansı',now() - interval '7 years',30,'Normal',$1,$1,'Tamamlandı','Kişisel değerlendirme',now() - interval '6 years') RETURNING kimlik`, [ilk])).rows[0].kimlik;
    const l = await imhaListesiUret(o.db, new Date(Date.UTC(2031, 0, 15)));
    expect(l).toBeTruthy();
    const kalem = async (id: string) => (await o.sup.query(`SELECT kimlik, grup_kod, nesne_turu, nesne_kimligi FROM imha_kalemi WHERE liste_ref = $1 AND nesne_kimligi = $2`, [l, id])).rows[0];
    expect((await kalem(dt))?.grup_kod).toBe('DST-5'); expect((await kalem(tp))?.grup_kod).toBe('DST-5');
    for (const id of [dt, tp]) { const k = await kalem(id); await kalemUygula(o.db, k); await o.sup.query(`UPDATE imha_kalemi SET durum = 'İmha Edildi', imha_zamani = now() WHERE kimlik = $1`, [k.kimlik]); }
    expect((await o.sup.query(`SELECT belirti FROM destek_talebi WHERE kimlik = $1`, [dt])).rows[0].belirti).toBe('İmha Edildi');
    expect((await o.sup.query(`SELECT metin FROM destek_mesaji WHERE talep_ref = $1`, [dt])).rows[0].metin).toBe('İmha Edildi');
    expect((await o.sup.query(`SELECT konu, tutanak FROM toplanti WHERE kimlik = $1`, [tp])).rows[0]).toEqual({ konu: 'İmha Edildi', tutanak: null });
    const l2 = await imhaListesiUret(o.db, new Date(Date.UTC(2031, 6, 15)));
    expect((await o.sup.query(`SELECT count(*)::int n FROM imha_kalemi WHERE liste_ref = $1 AND nesne_kimligi IN ($2, $3)`, [l2, dt, tp])).rows[0].n).toBe(0);
  });
  it('acil konum kaydı 1 yıldan eskiyse silinir (YG-1658)', async () => {
    const tal = (await o.sup.query(`SELECT kimlik FROM talep LIMIT 1`)).rows[0]?.kimlik ?? (await o.dosyaAc()).talep?.kimlik;
    if (!tal) return;
    await o.sup.query(`INSERT INTO konum_kaydi (talep_ref, kaynak, metin, zaman) VALUES ($1,'Kayıtlı Konum','Eski',now() - interval '13 months'), ($1,'Kayıtlı Konum','Yeni',now())`, [tal]);
    await kvkkIsle(o.db);
    expect((await o.sup.query(`SELECT metin FROM konum_kaydi WHERE talep_ref = $1 AND metin IN ('Eski', 'Yeni')`, [tal])).rows.map((r) => r.metin)).toEqual(['Yeni']);
  });
});

describe('saklama planı iş amacı ve bilgi sınıfı (YG-1224)', () => {
  it('her plan satırı iş amacı ve bilgi sınıfıyla gelir; dış kullanıcıya kapalı', async () => {
    const l = (await o.ist('GET', '/api/kvkk/saklama-plani', await o.gir('hud'))).json();
    expect(l.length).toBeGreaterThan(10); expect(l.every((x: any) => x.is_amaci && ['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik'].includes(x.bilgi_sinifi))).toBe(true);
    expect(l.find((x: any) => x.kod === 'OZL-10').bilgi_sinifi).toBe('Kritik');
  });
  it('kayıt türleri saklama grubuna bağlanır; aynı dosyadaki fatura ve keşif farklı grupta; grubu olmayan kayıt türü artmaz', async () => {
    const plan = new Set((await o.ist('GET', '/api/kvkk/saklama-plani', await o.gir('hud'))).json().map((x: any) => x.kod));
    const v = (await o.ist('GET', '/api/kvkk/saklama-kapsami', await o.gir('hud'))).json();
    const g = (t: string) => v.kayitlar.find((x: any) => x.tablo === t);
    expect(g('musteri_faturasi').grup).toBe('MAL-10'); expect(g('is_emri').grup).toBe('OPS-5'); expect(g('personel_karti').grup).toBe('OZL-10'); expect(g('fiyat_teklifi').grup).toBe('TIC-10');
    expect(g('belge').dayanak).toBe('Belge Türüne Göre'); expect(g('deger_listesi').dayanak).toBe('Tanım Verisi');
    expect(v.kayitlar.filter((x: any) => x.grup).every((x: any) => plan.has(x.grup))).toBe(true);
    expect(v.ozet['Karar Bekliyor'] ?? 0).toBe(0); // TN-28: tüm kayıt türleri bir saklama grubuna bağlı; yeni tablo eklenince grubu belirlenir
  });
});

describe('değişiklik izi kapsamı (YG-1109)', () => {
  it('dışarıda bırakılanlar dışındaki her tabloda değişiklik izi tetikleyicisi vardır; güncelleme izlenir', async () => {
    const eksik = (await o.sup.query(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname NOT IN (SELECT tablo FROM degisiklik_izi_disi) AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = c.oid AND g.tgname = c.relname || '_iz')`)).rows.map((r) => r.relname);
    expect(eksik).toEqual([]); // yeni tablo ya izlenir ya da gerekçesiyle degisiklik_izi_disi tablosuna yazılır
    const r = (await o.sup.query(`INSERT INTO resmi_tatil (tarih, ad) VALUES ('2099-12-31', 'İz Denemesi') RETURNING tarih`)).rows[0];
    await o.sup.query(`UPDATE resmi_tatil SET ad = 'İz Denemesi 2' WHERE tarih = $1`, [r.tarih]);
    expect((await o.sup.query(`SELECT degisen FROM kayit_degisikligi WHERE tablo = 'resmi_tatil' ORDER BY kimlik DESC LIMIT 1`)).rows[0].degisen.ad).toEqual({ eski: 'İz Denemesi', yeni: 'İz Denemesi 2' });
  });
});

describe('yediemin onayı (YG-104)', () => {
  it('yediemin yalnız Hukuk, Risk ve Uyum Direktörü onayıyla sonuç doğurur', async () => {
    const { yedieminMi } = await import('../src/yediemin.js');
    const d = await o.dosyaAc(); const ds = await o.gir('opm'); const u = `/api/dosya/${d.kimlik}/yediemin`;
    expect((await o.ist('POST', u, ds, { yediemin: 'LGM' })).statusCode).toBe(400);
    expect((await o.ist('POST', u, ds, { yediemin: 'Çözüm Ortağı', dayanak: 'İcra dairesi kararı' })).json().hata).toContain('Çözüm Ortağını');
    const r = await o.ist('POST', u, ds, { yediemin: 'LGM', dayanak: 'İcra dairesi yediemin kararı' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', u, ds, { yediemin: 'LGM', dayanak: 'X' })).statusCode).toBe(409);
    expect(await yedieminMi(o.db, d.kimlik)).toBeNull();
    await o.karar((await o.kart('Yediemin Onayı', r.json().kimlik)).kimlik, 'hud', 'Onayla');
    expect(await yedieminMi(o.db, d.kimlik)).toEqual({ yediemin: 'LGM', kurulus: null });
    expect((await o.ist('GET', u, ds)).json().talepler[0].durum).toBe('Onaylandı');
  });
  it('yetkili makam işlemi kaydedilir; açık iş emrinin firmasına BLD-83, Hukuk, Risk ve Uyum Direktörüne değerlendirme görevi (T-BLD83)', async () => {
    const d = await o.dosyaAc(); const opm = await o.gir('opm'); const u = `/api/dosya/${d.kimlik}/yetkili-makam-islemi`;
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905550000083' WHERE kimlik = $1`, [o.K.ds]);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ('S-B83','Firma B83','Çözüm Ortağı',$1) RETURNING kimlik`, [o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO kurulus_kullanici (kurulus_ref, kullanici_ref) VALUES ($1,$2)`, [f, o.K.bim]);
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4)`, [`${d.dosyaNo}-ON83`, d.kimlik, f, o.K.ds]);
    expect((await o.ist('POST', u, opm, { makam: 'İcra Dairesi', tarih: '2030-01-02' })).statusCode).toBe(400);
    const r = await o.ist('POST', u, opm, { makam: 'İcra Dairesi', islem: 'Haciz', tarih: '2030-01-02' }); expect(r.statusCode, r.body).toBe(200); expect(r.json().bildirilenFirma).toBe(1);
    const bl = (await o.sup.query(`SELECT ozet FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari LIKE 'bld83:%'`, [o.K.bim])).rows;
    expect(bl).toHaveLength(1); expect(bl[0].ozet).toContain(d.dosyaNo); expect(bl[0].ozet).toContain('+905550000083'); expect(bl[0].ozet).toContain('Yedieminlik');
    expect((await o.kart('Yetkili Makam İşlemi Değerlendirme', r.json().kimlik)).durum).toBe('Bekliyor');
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}/yediemin`, opm)).json().makamIslemleri[0]).toMatchObject({ makam: 'İcra Dairesi', islem: 'Haciz', islem_tarihi: '2030-01-02' });
  });
});

describe('e-postada matbu kapanış (YG-692)', () => {
  it('katalog yerleşimine göre e-postaya M6, M8 ve durum M9 türevi eklenir; SMS kısa kalır; gövdede teşekkür varsa M9 tekrarlanmaz (T-YG692)', async () => {
    const { yatTarafinaYaz } = await import('../src/ihbar.js');
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE kullanici_hesabi SET cep_telefonu = '+905550000692' WHERE kimlik = $1`, [o.K.ds]);
    await o.sup.query(`INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti','0850 000 00 00') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger`);
    const yaz = (olay: string, kod: string, alanlar: Record<string, string>) => yatTarafinaYaz(o.db, { olay, kod, dil: 'tr', alanlar: { 'Dosya No': d.dosyaNo, ...alanlar }, telefon: '+905551110692', eposta: 'yatsahibi692@ornek.com.tr', konu: 'K' });
    const metin = async (olay: string, kanal: string) => (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1 AND kanal = $2`, [olay, kanal])).rows[0]?.metin as string;
    await yaz('t692-14', 'BLD-14', { Yat: 'Deneme', tarih: '01.01.2030', bağlantı: 'http://x/t' });
    const e = await metin('t692-14', 'E-posta'); const s = await metin('t692-14', 'SMS');
    expect(e).toContain('#aydinlatma=KVKK-01'); expect(e).toContain('+905550000692'); expect(e).toContain('0850 000 00 00'); expect(e.trim().endsWith('Anlayışınız için teşekkür ederiz.')).toBe(true);
    expect(s).not.toContain('Anlayışınız'); expect(s).not.toContain('6698');
    await yaz('t692-09', 'BLD-09', {});
    const e9 = await metin('t692-09', 'E-posta'); expect(e9.match(/İlginiz için teşekkür ederiz/g)).toHaveLength(1); expect(e9).toContain('#aydinlatma=KVKK-01');
  });
});

describe('mirasçıya ilk mesajda KVKK-01 bağlantısı (YG-1477, K-241)', () => {
  it('aydınlatma metni girişsiz açılır; vefat sonrası temsilci atanmış dosyada ilk mesaja M6 bağlantısı bir kez eklenir', async () => {
    const r = await o.ist('GET', '/api/acik/aydinlatma/KVKK-01'); expect(r.statusCode, r.body).toBe(200); expect(Array.isArray(r.json().govde)).toBe(true);
    expect((await o.ist('GET', '/api/acik/aydinlatma/KVKK-05')).statusCode).toBe(404);
    const { mirasciAydinlatmaEki } = await import('../src/aydinlatma_acik.js');
    const d = await o.dosyaAc(); expect(await mirasciAydinlatmaEki(o.db, d.dosyaNo, 'tr')).toBe('');
    await o.sup.query(`UPDATE dosya SET vefat_temsilci = 'Mirasçı Temsilcisi' WHERE kimlik = $1`, [d.kimlik]);
    const ek = await mirasciAydinlatmaEki(o.db, d.dosyaNo, 'tr'); expect(ek).toContain('http://x/#aydinlatma=KVKK-01'); expect(ek).toContain('6698');
    expect(await mirasciAydinlatmaEki(o.db, d.dosyaNo, 'tr')).toBe('');
  });
});
