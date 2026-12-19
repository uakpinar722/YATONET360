import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { garantiYanitTanim, sikayetHaftalikIsle } from '../src/garanti_yanit.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', mpm: 'Müşteri ve Paydaş Gelişim Uzmanı', mpy: 'Müşteri ve Paydaş Gelişim Uzmanı', ty: 'Teknik Müdür', tm: 'Teknik Müdür', opm: 'Operasyon Müdürü', oy: 'Operasyon Müdürü', tu: 'Teknik Uzman', skg: 'Strateji ve Paydaş İlişkileri Direktörü', km: 'Kalite Uzmanı', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test119', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('Garanti ve Şikâyet Yanıt Yazısı (YG-728)', () => {
  it('şikâyet yanıtı onaylı metinle; onayla takip kontrolü ve PDF; itiraz üst kademe 120 saat; hakem sınırı parametreden', async () => {
    const d = await o.dosyaAc();
    await o.ekipKur(d.kimlik);
    const g = (await o.sup.query(`INSERT INTO garanti_sikayet (kayit_no, dosya_ref, kayit_turu, kanal, bildirim_zamani, oncelik, sikayet_konusu, sikayet_sonucu, karar_veren_ref, statu, yanit_son, olusturan_ref) VALUES ($1,$2,'{Şikâyet}','WhatsApp','2026-11-25','Normal','Gelcoat renk farkı','Haklı – Düzeltildi',$3,'Karar','2026-12-09',$3) RETURNING kimlik`, [`${d.dosyaNo}-SK01`, d.kimlik, o.K.ty])).rows[0].kimlik;
    const ds = await o.gir('ds');
    { const gc = (await o.ist('GET', `/api/garanti-sikayet/${g}/gecmis`, ds)).json(); expect(gc.dosya.dosya_no).toBe(d.dosyaNo); for (const k of ['oncekiDosyalar', 'firmalar', 'parcalar', 'testler', 'teslim', 'belgeler', 'oncekiKayitlar']) expect(Array.isArray(gc[k])).toBe(true); } // YG-084
    expect((await o.ist('GET', `/api/garanti-sikayet/${g}/yanit`, await o.gir('mpy'))).json().hazirlar).toBe(true);
    // YG-1424 (T-YG1424): yanıtsız şikâyette haftada bir ara bilgilendirme hatırlatması
    await o.sup.query(`UPDATE garanti_sikayet SET olusturma_zamani = now() - interval '8 days' WHERE kimlik = $1`, [g]);
    expect(await sikayetHaftalikIsle(o.db)).toBe(1); expect(await sikayetHaftalikIsle(o.db)).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = $2`, [o.K.mpy, `sikayet-haftalik:${g}:1`])).rows[0].n).toBe(1);
    expect((await o.ist('POST', `/api/garanti-sikayet/${g}/yanit-yazisi`, await o.gir('tu'), { varyant: 'Şikâyet Yanıtı', inceleme: 'X' })).statusCode).not.toBe(200);
    expect((await o.ist('POST', `/api/garanti-sikayet/${g}/yanit-yazisi`, ds, { varyant: 'Şikâyet Yanıtı', inceleme: 'X' })).json().hata).toMatch(/Düzeltmenin tamamlandığı/);
    const r = await o.ist('POST', `/api/garanti-sikayet/${g}/yanit-yazisi`, ds, { varyant: 'Şikâyet Yanıtı', inceleme: 'Yerinde incelendi.', duzeltmeTarihi: '2026-12-05', islemler: [{ islem: 'Son kat yenilendi', tarih: '04.12.2026', durum: 'Tamamlandı' }] });
    expect(r.statusCode, r.body).toBe(200); expect(r.json()).toMatchObject({ yaziNo: `${d.dosyaNo}-SK01-Y1`, gonderilecek: 'Strateji ve Paydaş İlişkileri Direktörü' }); // R01: şikâyet yanıtını Direktör onaylar
    const k = await o.kart('Garanti Şikâyet Yanıtı', r.json().kimlik);
    expect((await o.karar(k.kimlik, 'mpm', 'Onayla')).statusCode).not.toBe(200); // Uzman onaylayamaz
    expect((await o.karar(k.kimlik, 'skg', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT 1 FROM belge_uretim WHERE tur = 'Garanti Şikâyet Yanıtı' AND nesne = $1`, [r.json().kimlik])).rowCount).toBe(1);
    expect((await o.kart('Takip Kontrolü', g))).toBeDefined();
    const t = (await garantiYanitTanim(o.db, r.json().kimlik)).t; const j = JSON.stringify(t);
    expect(t.matbuBas![1]).toBe('KONU: ŞİKÂYETİNİZE YANIT 25.11.2026 tarihinde ilettiğiniz şikâyetiniz kayda alınmış, incelenmiş ve sonucu aşağıda bilgilerinize sunulmuştur. Yaşadığınız olumsuzluk için üzgünüz.');
    expect(j).toContain('186.000,00 TL’ye kadar'); expect(j).toContain('05.12.2026 tarihinden itibaren yeniden 12 ay'); expect(j).toContain('Tarafınıza yansıtılmamıştır'); expect(j).toContain('Takip Kontrolü');
    // itiraz (YG-1484, R01 K-209): ilk kararı Direktör verdiğinden şikâyet itirazı Genel Müdür Yardımcısına, 120 saat
    const it = (await o.ist('POST', `/api/garanti-sikayet/${g}/itiraz`, ds, { aciklama: 'Renk hâlâ farklı' })).json();
    expect(it.makam).toBe('Genel Müdür Yardımcısı'); expect(it.itirazNo).toMatch(/-IT$/); // T-YG1423-ITIRAZ
    { const gn = (await o.sup.query(`SELECT metin FROM gonderim WHERE olay_anahtari = $1`, [`itiraz-alindi:${g}`])).rows; const kt = (await o.sup.query(`SELECT 1 FROM is_karti WHERE tur = 'İtiraz Alındı Bilgisi' AND nesne_kimligi = $1`, [g])).rowCount; expect(gn.length + Number(kt)).toBeGreaterThan(0); if (gn.length) { expect(gn[0].metin).toContain(it.itirazNo); expect(kt).toBe(0); } } expect(new Date(it.son).getTime() - Date.now()).toBeGreaterThan(119 * 3_600_000);
    { // T-YG1424-SORVEYOR
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/bagimsiz-sorveyor`, ds, { ad: 'Bağımsız Sörveyör', gerekce: '' })).statusCode).toBe(400);
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/bagimsiz-sorveyor`, ds, { ad: 'Deneme Sörveyör', kurum: 'Deneme Ekspertiz', gerekce: 'Renk farkının bağımsız ölçümü' })).statusCode).toBe(200);
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/bagimsiz-sorveyor`, ds, { ad: 'İkinci', gerekce: 'G' })).statusCode).toBe(409);
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/bagimsiz-sorveyor/sonuc`, ds, { raporTarihi: '2026-11-20', sonuc: 'Renk farkı ölçüm toleransı içinde' })).statusCode).toBe(200);
      expect((await o.ist('GET', `/api/garanti-sikayet/${g}/yanit`, ds)).json().sorveyorler[0].sonuc).toBe('Renk farkı ölçüm toleransı içinde');
    }
    expect((await o.ist('POST', `/api/garanti-sikayet/${g}/itiraz-karar`, await o.gir('tm'), { sonuc: 'Ret', gerekce: 'G' })).statusCode).toBe(403);
    { // DNT-70: eşzamanlı iki itiraz kararından yalnız biri yazılır.
      const skg = await o.gir('gmy'); const r2 = await Promise.all([o.ist('POST', `/api/garanti-sikayet/${g}/itiraz-karar`, skg, { sonuc: 'Kısmen Kabul', gerekce: 'Ek rötuş' }), o.ist('POST', `/api/garanti-sikayet/${g}/itiraz-karar`, skg, { sonuc: 'Ret', gerekce: 'Uygun' })]);
      expect(r2.map((x) => x.statusCode).sort()).toEqual([200, 409]);
      if (r2[1]!.statusCode === 200) await o.sup.query(`UPDATE garanti_sikayet SET itiraz_sonucu = 'Kısmen Kabul' WHERE kimlik = $1`, [g]); }
    { // T-YG1701-TEKNIK-GORUS: Müdür görüş ister, Teknik Müdür gönderir
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/teknik-gorus-iste`, ds, { soru: 'X' })).statusCode).toBe(403);
      const tg = await o.ist('POST', `/api/garanti-sikayet/${g}/teknik-gorus-iste`, await o.gir('skg'), { soru: 'Renk farkı boya kaynaklı mı?' }); expect(tg.statusCode, tg.body).toBe(200); // R01: görüşü Direktör ister (eski Müdür)
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/teknik-gorus-iste`, await o.gir('skg'), { soru: 'İkinci' })).statusCode).toBe(409);
      const ty = await o.gir('ty'); const bk = (await o.ist('GET', '/api/sikayet-teknik-gorus/bekleyen', ty)).json();
      expect(bk.some((x: any) => x.kimlik === tg.json().kimlik)).toBe(true);
      expect((await o.ist('POST', `/api/sikayet-teknik-gorus/${tg.json().kimlik}/gonder`, ty, { gorus: 'Boya partisi farklı; yeniden boya önerilir' })).statusCode).toBe(200);
      expect((await o.ist('GET', `/api/garanti-sikayet/${g}/yanit`, await o.gir('mpm'))).json().teknikGorusler[0].gorus).toBe('Boya partisi farklı; yeniden boya önerilir');
    }
    { // T-YG1701: Kaliteye Yönlendir
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/kaliteye-yonlendir`, ds, { aciklama: 'X' })).statusCode).toBe(403); // R01: Müdür Yardımcısı kalktı; birim dışı rol yönlendiremez
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/kaliteye-yonlendir`, await o.gir('skg'), { aciklama: 'Aynı boya şikâyeti üçüncü kez' })).statusCode).toBe(200); // R01: yönlendirmeyi Direktör yapar
      expect(await o.kart('Sistemsel Neden İncelemesi', g)).toBeDefined();
      expect((await o.ist('POST', `/api/garanti-sikayet/${g}/kaliteye-yonlendir`, await o.gir('skg'), { aciklama: 'Y' })).statusCode).toBe(409);
    }
    const r2 = await o.ist('POST', `/api/garanti-sikayet/${g}/yanit-yazisi`, ds, { varyant: 'İtiraz İnceleme Sonucu', inceleme: 'Üst kademe inceledi.' });
    expect(r2.json().yaziNo).toBe(`${d.dosyaNo}-SK01-Y2`);
    expect((await garantiYanitTanim(o.db, r2.json().kimlik)).t.matbuBas![1]).toMatch(/^KONU: İTİRAZINIZIN İNCELEME SONUCU \d{2}\.\d{2}\.\d{4} tarihinde ilettiğiniz itirazınız/);
  });
});
