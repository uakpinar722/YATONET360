import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';
import { istanbulBugun } from '../src/yat.js';

const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', idr: 'İdari İşler Uzmanı', tid: 'Ticari İşler Direktörü', gmy: 'Genel Müdür Yardımcısı', cg: 'CEO', mfm: 'Muhasebe ve Finans Uzmanı', ide: 'Risk Uzmanı', idm: 'Risk Uzmanı', tod: 'Teknik ve Operasyon Direktörü', imd: 'İdari İşler Uzmanı', bim: 'Bilgi İşlem Uzmanı', hud: 'Hukuk, Risk ve Uyum Direktörü' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test71', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('idari talep (YG-1619, YG-1683)', () => {
  const ac = async (k: string) => { const r = await o.ist('POST', '/api/idari-talep', await o.gir(k), { konu: 'Yazıcı', gerekce: 'Arıza' }); expect(r.statusCode, r.body).toBe(200); return r.json().kimlik as string; };
  const kart = async (tur: string, t: string) => (await o.kart(tur, t)).kimlik as string;
  const durum = async (t: string) => (await o.sup.query(`SELECT durum FROM idari_talep WHERE kimlik = $1`, [t])).rows[0].durum as string;
  it('ihtiyaç onayı son makamdan sonra İdari İşlere düşer; sipariş tutara göre TİD, GMY, CEO zincirinden geçer', async () => {
    const t = await ac('ds'); expect(await durum(t)).toBe('İhtiyaç Onayında');
    const idr = await o.gir('idr'); const imd = await o.gir('imd'); expect((await o.ist('POST', `/api/idari-talep/${t}/siparis`, imd, { kart: 1, teslimPlan: '2099-01-01' })).statusCode).toBe(409);
    expect((await o.karar(await kart('İdari Talep', t), 'opm', 'Onayla')).statusCode).toBe(200); expect(await durum(t)).toBe('İdari İşlerde');
    expect((await o.kart('İdari Talep Hazırlığı', t)).durum).toBe('Bekliyor');
    expect((await o.kart('İdari Talep Hazırlığı', t)).son_zaman).toBeTruthy(); // 8 saat kayda alma
    const td = (await o.ist('POST', '/api/idari-tedarikci', idr, { ad: 'Ofis Tedarik', iban: 'TR000000000000000000000001' })).json().kimlik as string;
    expect((await o.kart('Tedarikçi Banka Hesabı Teyidi', td)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/idari-talep/${t}/satin-alma`, idr, { teknikSart: 'Lazer yazıcı', miktar: 1, kartlar: [] })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/idari-talep/${t}/satin-alma`, idr, { teknikSart: 'Lazer yazıcı', miktar: 1, kartlar: [{ tedarikci: td, tutar: 7000, gecerlilik: '2099-01-01' }, { tedarikci: td, tutar: 7200, gecerlilik: '2020-01-01' }] })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/idari-talep/${t}/siparis`, await o.gir('ds'), { kart: 1, teslimPlan: '2099-01-01' })).statusCode).toBe(404); // R01: siparişi İdari İşler Uzmanı hazırlar; birim dışı rol hazırlayamaz
    expect((await o.ist('POST', `/api/idari-talep/${t}/siparis`, imd, { kart: 2, teslimPlan: '2099-01-01' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/idari-talep/${t}/siparis`, imd, { kart: 1, teslimPlan: '2099-01-01' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT talep_no, siparis_no FROM idari_talep WHERE kimlik = $1`, [t])).rows[0]).toEqual({ talep_no: expect.stringMatching(/^LGM-ID-\d{4}-\d{4}$/), siparis_no: expect.stringMatching(/^LGM-ID-\d{4}-\d{4}-SP01$/) }); // YG-1618
    const k = await kart('İdari Sipariş', t); expect((await o.karar(k, 'tid', 'Onaya Gönder')).statusCode).toBe(200); expect(await durum(t)).toBe('Sipariş Onayında');
    expect((await o.karar(k, 'gmy', 'Onayla')).statusCode).toBe(200); expect(await durum(t)).toBe('Sipariş Onaylandı');
  });
  it('müdürün talebinde son makam bağlı üst makam (R01: Operasyon Müdürü için Teknik ve Operasyon Direktörü, ROL-3 kalktı); Risk Uzmanında Hukuk, Risk ve Uyum Direktörü', async () => {
    const m = await ac('opm'); expect((await o.karar(await kart('İdari Talep', m), 'tod', 'Onayla')).statusCode).toBe(200); expect(await durum(m)).toBe('İdari İşlerde');
    const d = await ac('ide'); expect((await o.karar(await kart('İdari Talep', d), 'hud', 'Onayla')).statusCode).toBe(200); expect(await durum(d)).toBe('İdari İşlerde');
  });
});

describe('CEO masraf raporu (YG-1677)', () => {
  it('yalnız yetkililer görür; CEO fişi silinemez; çeyrek görevi bir kez', async () => {
    const f = (await o.sup.query(`INSERT INTO personel_masraf_fisi (personel_ref, masraf_turu, fis_tarihi, tutar_tl, kur, tutar_eur, odenecek_eur, miktar, belge_ozeti) VALUES ($1,'Yemek','2026-11-02',400,40,10,10,1,'C1') RETURNING kimlik`, [o.K.cg])).rows[0].kimlik;
    expect((await o.ist('GET', '/api/masraf/ceo-raporu?yil=2026&ceyrek=4', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/masraf/ceo-raporu?yil=2026&ceyrek=4', await o.gir('mfm'))).json().toplam).toBe(10);
    await expect(o.sup.query(`DELETE FROM personel_masraf_fisi WHERE kimlik = $1`, [f])).rejects.toThrow(/silinemez/);
    const { ceoMasrafRaporIsle } = await import('../src/idari_talep.js'); const S = new Date('2027-01-05T09:00:00Z');
    expect(await ceoMasrafRaporIsle(o.db, S)).toBe(true); expect(await ceoMasrafRaporIsle(o.db, S)).toBe(false);
  });
});

describe('personel ek kayıtları (YG-974, YG-956, YG-947)', () => {
  it('zimmet personel beyanıyla oluşur, iadeyi idari işler alır', async () => {
    const ds = await o.gir('ds'); expect((await o.ist('POST', '/api/zimmet', ds, { ekipman: '' })).statusCode).toBe(400);
    const z = (await o.ist('POST', '/api/zimmet', ds, { ekipman: 'Telefon', seri: 'S1', tarih: '2026-11-01' })).json().kimlik as string;
    expect((await o.ist('POST', `/api/zimmet/${z}/iade`, ds, {})).statusCode).toBe(404);
    const idr = await o.gir('idr'); expect((await o.ist('GET', '/api/personel-ek', idr)).json().acikZimmetler.some((x: { kimlik: string }) => x.kimlik === z)).toBe(true);
    expect((await o.ist('POST', `/api/zimmet/${z}/iade`, idr, {})).statusCode).toBe(200); expect((await o.ist('POST', `/api/zimmet/${z}/iade`, idr, {})).statusCode).toBe(409);
    { // YG-223: sistem erişimi olmayan personelde ıslak imzalı zimmet
      await o.sup.query(`INSERT INTO personel_karti (kullanici_ref, ise_giris_tarihi, guncelleyen_ref) VALUES ($1,'2026-01-01',$1) ON CONFLICT DO NOTHING`, [o.K.ds]);
      const p = o.K.ds as string;
      expect(p).toBeTruthy(); if (p) { // personel kartı yoksa test sessizce geçmesin
        const G = { personel: p, ekipman: 'Telsiz', tarih: '2026-11-02' };
        expect((await o.ist('POST', '/api/zimmet/islak-imza', ds, G)).statusCode).toBe(404);
        expect((await o.ist('POST', '/api/zimmet/islak-imza', idr, G)).statusCode).toBe(400);
        const bl = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Zimmet','Gizli','Personel',$2,'Sistem',current_date,$3) RETURNING kimlik`, [`Z${Math.random()}`, p, o.K.ds])).rows[0].kimlik;
        const r = await o.ist('POST', '/api/zimmet/islak-imza', idr, { ...G, belge: bl }); expect(r.statusCode, r.body).toBe(200);
        expect((await o.sup.query(`SELECT islak_imzali_belge_ref, kaydeden_ref FROM personel_zimmet WHERE kimlik = $1`, [r.json().kimlik])).rows[0].islak_imzali_belge_ref).toBe(bl);
      }
    }
  });
  it('nöbet düzenini yalnız birim amiri belirler; aynı nöbete ikinci kayıt olmaz', async () => {
    const G = { personel: o.K.ds, nobetTarihi: '2026-11-01', duzen: 'Geç Başlama', uygulamaTarihi: '2026-11-02' };
    expect((await o.ist('POST', '/api/nobet-serbest-zaman', await o.gir('idr'), G)).statusCode).toBe(404);
    const op = await o.gir('opm'); expect((await o.ist('POST', '/api/nobet-serbest-zaman', op, { ...G, uygulamaTarihi: '2026-11-01' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/nobet-serbest-zaman', op, G)).statusCode).toBe(200); expect((await o.ist('POST', '/api/nobet-serbest-zaman', op, G)).statusCode).toBe(409);
  });
  it('rıza geri alınınca evlilik tarihi silinir', async () => {
    const ds = await o.gir('ds'); expect((await o.ist('POST', '/api/personel-ozel-gun', ds, { riza: true })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/personel-ozel-gun', ds, { riza: true, evlilikTarihi: '2020-06-01' })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/personel-ozel-gun', ds, { riza: false })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT evlilik_tarihi, paylasim_rizasi FROM personel_ozel_gun WHERE personel_ref = $1`, [o.K.ds])).rows[0]).toEqual({ evlilik_tarihi: null, paylasim_rizasi: false });
  });
});

describe('varlık ve zimmet hareketi (YG-1618 varlık)', () => {
  it('LGM-VR numarası; teslim ve iade hareket olarak; aynı anda tek kişi', async () => {
    const idr = await o.gir('idr');
    expect((await o.ist('POST', '/api/varlik', await o.gir('ds'), { tur: 'Cihaz', ad: 'Tablet' })).statusCode).toBe(404);
    const v = (await o.ist('POST', '/api/varlik', idr, { tur: 'Cihaz', ad: 'Tablet', seri: 'SN1' })).json(); expect(v.no).toMatch(/^LGM-VR-\d{5}$/);
    expect((await o.ist('POST', `/api/varlik/${v.kimlik}/teslim`, idr, { personel: o.K.ds })).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/varlik/${v.kimlik}/teslim`, idr, { personel: o.K.opm })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/varlik/${v.kimlik}/iade`, idr, {})).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT array_agg(tur ORDER BY kimlik) t FROM varlik_hareketi WHERE varlik_ref = $1`, [v.kimlik])).rows[0].t).toEqual(['Teslim', 'İade']);
    expect((await o.sup.query(`SELECT iade_zamani IS NOT NULL i FROM personel_zimmet WHERE varlik_ref = $1`, [v.kimlik])).rows[0].i).toBe(true);
  });
});

describe('acente ve broker ana ekranı A6 (YG-1573)', () => {
  it('dosyalarda yetki durumu, süresi dolan belge, yenilenmiş belge yükleme ve 90/45/15 uyarısı', async () => {
    const { brokerYollari: _b, yetkiSureUyari } = await import('../src/broker.js'); void _b;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) SELECT $1, kimlik FROM rol WHERE rol_adi = 'Broker, Acente, Yat Brokeri, Kaptan' ON CONFLICT DO NOTHING`, [o.K.ide]);
    const d = await o.dosyaAc(); const brk = await o.gir('ide');
    const t = (await o.sup.query(`INSERT INTO dosya_tarafi (dosya_ref, taraf_rolu, kisi_adi_soyadi, kullanici_ref, olusturan_ref) VALUES ($1,'Yetkili Temsilci','Broker',$2,$3) RETURNING kimlik`, [d.kimlik, o.K.ide, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('GET', '/api/broker/ana', brk)).json().bekleyen.some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(true);
    { // EKSD-18 (CEO 22.12.2026): yetki kaydı beklenen dosya Yetki Belgeleri listesinde; ilk belge satırdan yüklenir, Dosya Sorumlusuna kontrol görevi açılır
      const bek = (await o.ist('GET', '/api/broker/yetki-belgeleri', brk)).json().find((x: { kimlik: string }) => x.kimlik === t);
      expect(bek).toMatchObject({ bekleyen: true, yetki_durumu: 'Bekleniyor', dosya: d.kimlik });
      const ib = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('İlk Yetki','Yetki Belgesi','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
      expect((await o.ist('POST', `/api/broker/taraf/${t}/yetki-belgesi`, brk, {})).statusCode).toBe(400);
      { // OND-02: yetki belgesi yükleme ucu (bu test kullanıcısı iç roldedir; dış broker grubunun taraf koşulu belge.ts brokerBelgesi kuralındadır)
        const ondYukle = (c: string, q: Record<string, string>) => o.s.inject({ method: 'POST', url: `/api/belge/yukle?${new URLSearchParams({ ad: 'yetki.jpg', kaynak: 'Elden', dosya: 'yetki.jpg', ...q })}`, headers: { 'x-yatonet': '1', 'content-type': 'application/octet-stream' }, cookies: { [COOKIE_ADI]: c }, payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]) });
        const ok = await ondYukle(brk, { tur: 'Yetki Belgesi', bagTuru: 'Dosya', bagKimligi: d.kimlik }); expect(ok.statusCode, ok.body).toBe(200);
      }
      expect((await o.ist('POST', `/api/broker/taraf/${t}/yetki-belgesi`, brk, { belge: ib })).statusCode).toBe(200);
      expect((await o.ist('POST', `/api/broker/taraf/${t}/yetki-belgesi`, brk, { belge: ib })).statusCode).toBe(409);
      expect((await o.ist('GET', '/api/broker/yetki-belgeleri', brk)).json().find((x: { kimlik: string }) => x.kimlik === t)?.yenileme).toBe('Kontrolde');
      expect((await o.ist('POST', `/api/broker/taraf/${t}/yetki-belgesi`, await o.gir('ds'), { belge: ib })).statusCode).toBe(404);
    }
    const y = (await o.sup.query(`INSERT INTO yetki_kaydi (dosya_ref, dosya_tarafi_ref, yetki_dayanagi_turu, belge_duzenleyen, belge_tarihi, gecerlilik_baslangici, gecerlilik_bitisi, yetkili_islemler, parasal_sinir, dogrulayan_ref, dogrulama_kaniti, olusturan_ref) VALUES ($1,$2,'Vekâletname','Noter','2026-01-01','2026-01-01', current_date + 40, '{Onay}', 5000, $3, 'Belge', $3) RETURNING kimlik`, [d.kimlik, t, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('GET', '/api/broker/ana', brk)).json().dolan.some((x: { kimlik: string }) => x.kimlik === d.kimlik)).toBe(true);
    expect((await o.ist('GET', '/api/broker/yetki-belgeleri', brk)).json().find((x: { kimlik: string }) => x.kimlik === y)).toMatchObject({ kimlik: y, kapsam: ['Onay'], bekleyen: false });
    expect(await yetkiSureUyari(o.db)).toBeGreaterThanOrEqual(1); expect(await yetkiSureUyari(o.db)).toBe(0);
    const be = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Yetki','Yetki Belgesi','Dosya',$1,'Sistem',current_date,$2) RETURNING kimlik`, [d.kimlik, o.K.ds])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/broker/yetki/${y}/yenile`, brk, { belge: be, bitis: '2027-12-31' })).statusCode).toBe(200);
    expect((await o.ist('GET', '/api/broker/ana', await o.gir('ds'))).statusCode).toBe(404);
    { // T-YG1079-ARIZA: yetkili broker teslimden sonra arıza bildirir
      await o.sup.query(`UPDATE yetki_kaydi SET gecerlilik_bitisi = current_date + 400 WHERE kimlik = $1`, [y]);
      { const r0 = await o.ist('POST', `/api/broker/dosya/${d.kimlik}/ariza-bildirimi`, brk, { belirti: 'Pompa çalışmıyor' }); expect(r0.statusCode, r0.body).toBe(409); }
      await o.sup.query(`UPDATE dosya SET teslim_tarihi = current_date - 10 WHERE kimlik = $1`, [d.kimlik]);
      expect((await o.ist('POST', `/api/broker/dosya/${d.kimlik}/ariza-bildirimi`, await o.gir('ds'), { belirti: 'X' })).statusCode).toBe(404);
      expect((await o.ist('POST', `/api/broker/dosya/${d.kimlik}/ariza-bildirimi`, brk, { belirti: 'Pompa çalışmıyor' })).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Garanti Talebi' AND nesne_kimligi = $1 AND baslik LIKE '%Broker/Acenteden Arıza Bildirimi'`, [d.kimlik])).rows[0].n).toBe(1);
      expect((await o.ist('POST', `/api/sigorta/dosya/${d.kimlik}/ariza-bildirimi`, brk, { belirti: 'X' })).statusCode).toBe(404);
    }
  });
});

describe('İdari İşler ana ekranları A30 ve A31 (YG-1617, YG-1620)', () => {
  it('teslim eşleşmesi, kayıp cihaz ihlal bildirimi, sayım, sarf, sözleşme 90/45/15, bütçe ve uyarılar', async () => {
    const { idariUyariIsle } = await import('../src/idari_ek.js'); const idr = await o.gir('idr'); const imd = await o.gir('imd');
    expect((await o.ist('GET', '/api/idari-ana', await o.gir('ds'))).statusCode).toBe(404);
    expect((await o.ist('GET', '/api/idari-ana', imd)).json().rol).toBe('Uzman'); // R01: Sorumlu ve Müdür adımları İdari İşler Uzmanında birleşti
    const t = (await o.sup.query(`SELECT kimlik FROM idari_talep WHERE durum = 'Sipariş Onaylandı' LIMIT 1`)).rows[0]?.kimlik as string;
    await o.sup.query(`UPDATE idari_talep SET teslim_plan = current_date - 10 WHERE kimlik = $1`, [t]);
    expect(await idariUyariIsle(o.db)).toBeGreaterThanOrEqual(2);
    expect((await o.ist('POST', `/api/idari-talep/${t}/teslim`, idr, { irsaliye: 'İ1', fatura: 'F1', faturaTutar: 7100 })).json().eslesme).toBe('Fark Var');
    const v = (await o.ist('POST', '/api/varlik', idr, { tur: 'Cihaz', ad: 'Nöbet telefonu' })).json();
    expect((await o.ist('POST', `/api/varlik/${v.kimlik}/kayip`, idr, { aciklama: 'Sahada kayboldu' })).json().ihlalBildirimi).toBe(true);
    expect(Number((await o.sup.query(`SELECT count(*) n FROM is_karti WHERE tur = 'Kayıp Cihaz Veri İhlali Bildirimi' AND nesne_kimligi LIKE $1`, [`${v.kimlik}:%`])).rows[0].n)).toBe(2);
    const v2 = (await o.ist('POST', '/api/varlik', idr, { tur: 'Cihaz', ad: 'İhbar dizüstü' })).json();
    await o.ist('POST', `/api/varlik/${v2.kimlik}/ariza`, idr, { kritik: 'İhbar Dizüstü' }); await o.sup.query(`UPDATE varlik SET ariza_zamani = now() - interval '9 hours' WHERE kimlik = $1`, [v2.kimlik]);
    await idariUyariIsle(o.db); expect(await o.kart('İdari Uyarı', `yedek:${v2.kimlik}`)).toBeDefined();
    const sm = (await o.ist('POST', '/api/sarf', idr, { ad: 'A4 Kağıt', birim: 'paket', kritik: 5 })).json().kimlik;
    expect((await o.ist('POST', '/api/sarf', idr, { kimlik: sm, tur: 'Çıkış', miktar: 1 })).statusCode).toBe(409);
    expect((await o.ist('POST', '/api/sarf', idr, { kimlik: sm, tur: 'Giriş', miktar: 4 })).json()).toMatchObject({ miktar: 4, kritik: true });
    await o.ist('POST', '/api/varlik/sayim', idr, { donem: '2026-Q4', varliklar: [], sarf: [{ kimlik: sm, miktar: null }] }); // DNT-89: boş sayım stoku sıfırlamaz
    expect(Number((await o.sup.query(`SELECT miktar FROM sarf_malzeme WHERE kimlik = $1`, [sm])).rows[0].miktar)).toBe(4);
    expect((await o.ist('POST', '/api/varlik/sayim', idr, { donem: '2026-Q4', varliklar: [{ kimlik: v2.kimlik, sonuc: 'Bulunamadı' }], sarf: [{ kimlik: sm, miktar: 3 }] })).json().bulunamayan).toBe(1);
    const sz = (await o.ist('POST', '/api/ofis-sozlesmesi', imd, { karsiTaraf: 'Temizlik Hizmeti', konu: 'Ofis temizliği', baslangic: '2026-01-01', bitis: istanbulBugun(new Date(Date.now() + 40 * 86_400_000)) })).json(); expect(sz.no).toMatch(/^LGM-SZ-[0-9]{4}$/);
    await idariUyariIsle(o.db); expect((await o.kart('İdari Uyarı', `sozlesme:${sz.kimlik}:45`)).durum).toBe('Bekliyor');
    expect((await o.ist('POST', `/api/ofis-sozlesmesi/${sz.kimlik}/oneri`, imd, { oneri: 'Yenileme', gerekce: 'Hizmet yeterli' })).statusCode).toBe(200);
    expect((await o.karar((await o.kart('Ofis Sözleşmesi Önerisi', sz.kimlik)).kimlik, 'tid', 'Onayla')).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/idari-butce', imd, { yil: 2027, kalemler: [{ kalem: 'Kira', tutar: 24000 }], gonder: true })).statusCode).toBe(200);
    expect((await o.karar((await o.kart('İdari Bütçe', '2027')).kimlik, 'tid', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM idari_butce WHERE yil = 2027`)).rows[0].durum).toBe('Onaylandı');
  });
});

describe('iade edilen idari talep', () => {
  it('iade edilen talep yeniden gönderilince yeniden ihtiyaç onayına girer ve onaylanabilir', async () => {
    const t = (await o.ist('POST', '/api/idari-talep', await o.gir('ds'), { konu: 'Toner', gerekce: 'Bitti' })).json().kimlik as string;
    const k = (await o.kart('İdari Talep', t)).kimlik as string;
    expect((await o.karar(k, 'opm', 'Gerekçeyle İade Et', 'Miktar eksik')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM idari_talep WHERE kimlik = $1`, [t])).rows[0].durum).toBe('İade Edildi');
    expect((await o.karar(k, 'ds', 'Yeniden Gönder')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM idari_talep WHERE kimlik = $1`, [t])).rows[0].durum).toBe('İhtiyaç Onayında');
    expect((await o.karar(k, 'opm', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum FROM idari_talep WHERE kimlik = $1`, [t])).rows[0].durum).toBe('İdari İşlerde');
  });
});

describe('belge onayı ve ıslak imza istisnası (YG-223, YG-1406)', () => {
  it('kişi YATONET 360 onayı verir; sistem erişimi yoksa hazırlayan ıslak imzalı belgeyi gerekçesiyle yükler', async () => {
    const idr = await o.gir('idr'); const ds = await o.gir('ds');
    expect((await o.ist('POST', '/api/imza-beyani', idr, { belgeTuru: 'Tebliğ', konu: 'K', icerik: 'İ', kisi: o.K.idr })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/imza-beyani', idr, { belgeTuru: 'Sözleşme', konu: 'K', icerik: 'İ', kisi: o.K.ds })).statusCode).toBe(400);
    const a = (await o.ist('POST', '/api/imza-beyani', idr, { belgeTuru: 'Tebliğ', konu: 'Çalışma Saatleri', icerik: 'Yeni çalışma saatleri tebliğidir.', kisi: o.K.ds })).json().kimlik;
    expect((await o.sup.query(`SELECT sahip_kullanici_ref FROM is_karti WHERE tur = 'Belge Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [a])).rows[0].sahip_kullanici_ref).toBe(o.K.ds);
    expect((await o.ist('GET', '/api/imza-beyanlari', ds)).json().kayitlar.some((x: { kimlik: string; bana: boolean }) => x.kimlik === a && x.bana)).toBe(true);
    expect((await o.ist('POST', `/api/imza-beyani/${a}/onayla`, idr, {})).statusCode).toBe(404); // hazırlayan onaylayamaz
    expect((await o.ist('POST', `/api/imza-beyani/${a}/onayla`, ds, {})).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/imza-beyani/${a}/onayla`, ds, {})).statusCode).toBe(404);
    expect((await o.sup.query(`SELECT durum, onay_oturumu IS NOT NULL o FROM imza_beyani WHERE kimlik = $1`, [a])).rows[0]).toEqual({ durum: 'Onaylandı', o: true });
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Belge Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [a])).rows[0].n).toBe(0);
    // Islak imza istisnası
    const z = (await o.ist('POST', '/api/imza-beyani', idr, { belgeTuru: 'Zimmet', konu: 'Telsiz', icerik: 'Telsiz teslimi.', kisi: o.K.opm })).json().kimlik;
    expect((await o.ist('POST', `/api/imza-beyani/${z}/islak-imza`, idr, { gerekce: 'Sahada, sistem erişimi yok' })).statusCode).toBe(400);
    const bl = (await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ('Islak','K','Gizli','İmza Beyanı',$1,'Sistem',current_date,$2) RETURNING kimlik`, [z, o.K.idr])).rows[0].kimlik;
    expect((await o.ist('POST', `/api/imza-beyani/${z}/islak-imza`, idr, { belge: bl })).statusCode).toBe(400);
    expect((await o.ist('POST', `/api/imza-beyani/${z}/islak-imza`, ds, { belge: bl, gerekce: 'X' })).statusCode).toBe(404);
    expect((await o.ist('POST', `/api/imza-beyani/${z}/islak-imza`, idr, { belge: bl, gerekce: 'Sahada, sistem erişimi yok' })).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT durum, islak_gerekce FROM imza_beyani WHERE kimlik = $1`, [z])).rows[0]).toEqual({ durum: 'Islak İmzalı', islak_gerekce: 'Sahada, sistem erişimi yok' });
    expect((await o.ist('POST', `/api/imza-beyani/${z}/onayla`, await o.gir('opm'), {})).statusCode).toBe(404);
  });
});

describe('MDM uzaktan kilitleme ve silme (YG-499, YG-1200)', () => {
  it('MDM kimliği cihaza yazılır; komut kaydedilir; silme yalnız Bilgi İşlem Uzmanı; kayıpta kendiliğinden kilitlenir', async () => {
    const v = (await o.ist('POST', '/api/varlik', await o.gir('idr'), { tur: 'Cihaz', ad: 'Saha Telefonu', seri: `SN-${Date.now()}` })).json().kimlik as string;
    const dm = (await o.ist('POST', '/api/varlik', await o.gir('idr'), { tur: 'Demirbaş', ad: 'Masa' })).json().kimlik as string;
    expect((await o.ist('POST', `/api/varlik/${dm}/mdm-kimligi`, await o.gir('idr'), { mdmKimligi: 'X' })).statusCode).toBe(409);
    expect((await o.ist('POST', `/api/varlik/${v}/mdm-kimligi`, await o.gir('ds'), { mdmKimligi: 'MDM-1' })).statusCode).toBe(404);
    delete process.env.MDM_KOMUT_ADRESI;
    expect((await o.ist('POST', `/api/varlik/${v}/mdm`, await o.gir('bim'), { komut: 'Kilitle', gerekce: 'Cihaz kayıp bildirildiği için kilitleme' })).json().hata).toContain('MDM bağlantısı');
    process.env.MDM_KOMUT_ADRESI = 'http://127.0.0.1:9/mdm';
    try {
      expect((await o.ist('POST', `/api/varlik/${v}/mdm`, await o.gir('bim'), { komut: 'Kilitle', gerekce: 'Cihaz kayıp bildirildiği için kilitleme' })).json().hata).toContain('MDM kimliği');
      expect((await o.ist('POST', `/api/varlik/${v}/mdm-kimligi`, await o.gir('idr'), { mdmKimligi: 'MDM-1' })).statusCode).toBe(200);
      expect((await o.ist('POST', `/api/varlik/${v}/mdm`, await o.gir('imd'), { komut: 'Sil', gerekce: 'Cihaz kayıp bildirildiği için silme' })).statusCode).toBe(404);
      const { mdmKomutGonder } = await import('../src/varlik.js'); const giden: string[] = [];
      expect(await mdmKomutGonder(o.db, v, 'Sil', 'Kayıp cihaz', o.K.bim!, async (_a, s) => { giden.push(s.body); return { ok: true, status: 200, text: async () => '{}' }; })).toBe('Gönderildi');
      expect(JSON.parse(giden[0]!)).toMatchObject({ cihaz: 'MDM-1', komut: 'wipe' });
      expect((await o.ist('POST', `/api/varlik/${v}/mdm`, await o.gir('imd'), { komut: 'Kilitle', gerekce: 'Cihaz kayıp bildirildiği için kilitleme' })).statusCode).toBe(502); // erişilemeyen adres: Hata kaydı
      const k = await o.ist('POST', `/api/varlik/${v}/kayip`, await o.gir('idr'), { aciklama: 'Sahada kayboldu' }); expect(k.json()).toMatchObject({ ihlalBildirimi: true, mdm: 'Hata' });
      expect((await o.ist('GET', `/api/varlik/${v}/mdm`, await o.gir('bim'))).json().map((x: { komut: string; sonuc: string }) => `${x.komut}:${x.sonuc}`)).toEqual(['Kilitle:Hata', 'Kilitle:Hata', 'Sil:Gönderildi']);
    } finally { delete process.env.MDM_KOMUT_ADRESI; }
  });
});
