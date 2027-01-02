import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// KŞF-1 (CEO 01.01.2027, karar 113): "Keşif yapmadan teklif olmaz." Hasar onarımı dosyasında keşif tamamlanmadan teklif aşamasına elle geçilmez
// ve teklif hazırlanmaz; engel nazik ve yönlendirici. Hasar onarımı dışındaki hizmet türlerinde keşif kavramı yoktur, engel uygulanmaz.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tm: 'Teknik Müdür', mf: 'Muhasebe ve Finans Uzmanı' };
const ENGEL = 'Teklif için önce keşfin tamamlanması gerekir; keşif raporu gelince teklif açılır.';
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k34_kesif', KADRO); });
afterAll(async () => { await o.kapat(); });

const mfEkle = async (dosya: string) => { for (const k of [o.K.mf, o.K.ds]) await o.sup.query(`INSERT INTO dosya_ek_yetki (dosya_ref, kullanici_ref, gerekce, bitis, talep_eden_ref, durum) VALUES ($1, $2, 'Test', now() + interval '1 day', $2, 'Aktif')`, [dosya, k]); };
const kesifTamamla = async (dosya: string) => o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, olusturan_ref, durum)
  VALUES ($1, 'Hasar tespiti', now(), now() + interval '2 hours', $2, $2, 'Tamamlandı')`, [dosya, o.K.ds]);

describe('KŞF-1: keşif yapmadan teklif olmaz', () => {
  it('hasar dosyasında keşif yokken elle Teklif aşamasına geçiş ve teklif hazırlama engellenir; ekran engeli önceden gösterir', async () => {
    const d = await o.dosyaAc(); await mfEkle(d.kimlik);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı', asama = 'Keşif', statu = 'Aktif', dosya_sorumlusu_ref = $2, ticari_sorumlu_ref = $3 WHERE kimlik = $1`, [d.kimlik, o.K.ds, o.K.mf]);
    const ds = await o.gir('ds');
    await o.ist('POST', `/api/dosya/${d.kimlik}/yat-bilgisi`, ds, { tahrik: 'Dizel' }); // yat bilgisi kapısı keşif kapısından önce gelir
    const a = await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, ds, { asama: 'Teklif', gerekce: 'Keşif tamamlanmadan teklife geçiş denemesi' });
    expect(a.statusCode, a.body).toBe(409); expect(a.json().hata).toBe(ENGEL);
    const t = await o.ist('POST', `/api/dosya/${d.kimlik}/teklif`, await o.gir('mf'), {});
    expect(t.statusCode, t.body).toBe(409); expect(t.json().hata).toContain(ENGEL); expect(t.json().hata).toContain('Operasyon Müdürü ya da Teknik Müdür izin verebilir');
    const { kesifTamamEngeli } = await import('../src/dosya.js');
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBe(ENGEL);
    // Keşif kaydı kapanınca keşif engeli kalkar (varsa diğer kapılar, ör. yat bilgisi, kendi iletisiyle sürer).
    await kesifTamamla(d.kimlik);
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBeNull();
    const b = await o.ist('POST', `/api/dosya/${d.kimlik}/asama`, ds, { asama: 'Teklif', gerekce: 'Keşif tamamlandı, teklif aşamasına geçiyoruz' });
    expect(b.json().hata ?? null).not.toBe(ENGEL);
  });

  it('hasar onarımı dışındaki hizmet türünde keşif engeli uygulanmaz', async () => {
    const d = await o.dosyaAc(); await mfEkle(d.kimlik);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Teknik servis', asama = 'Keşif', statu = 'Aktif', ticari_sorumlu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.mf]);
    const { kesifTamamEngeli } = await import('../src/dosya.js');
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBeNull();
    const t = await o.ist('POST', `/api/dosya/${d.kimlik}/teklif`, await o.gir('mf'), {});
    expect(t.json().hata ?? null).not.toBe(ENGEL);
  });

  it('keşif planlanmış ama tamamlanmamışsa engel sürer', async () => {
    const d = await o.dosyaAc(); await mfEkle(d.kimlik);
    await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı', asama = 'Keşif' WHERE kimlik = $1`, [d.kimlik]);
    await o.sup.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, planlanan_baslangic, planlanan_bitis, sorumlu_ref, olusturan_ref, durum) VALUES ($1, 'Plan', now(), now() + interval '1 hour', $2, $2, 'Planlandı')`, [d.kimlik, o.K.ds]);
    const { kesifTamamEngeli } = await import('../src/dosya.js');
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBe(ENGEL);
  });

  it('karar 114: yetkisiz kişi keşifsiz teklif izni veremez; Operasyon Müdürü gerekçeyle izin verir, engel kalkar ve iz düşer; Teknik Müdür de verebilir', async () => {
    const { kesifTamamEngeli } = await import('../src/dosya.js');
    const hazirla = async (kisiler: string[]) => {
      const d = await o.dosyaAc(); await mfEkle(d.kimlik);
      await o.sup.query(`UPDATE dosya SET hizmet_turu = 'Hasar onarımı', asama = 'Keşif', statu = 'Aktif', oncelik = 'Normal' WHERE kimlik = $1`, [d.kimlik]);
      for (const k of kisiler) await o.sup.query(`INSERT INTO dosya_ek_yetki (dosya_ref, kullanici_ref, gerekce, bitis, talep_eden_ref, durum) VALUES ($1, $2, 'Test', now() + interval '1 day', $2, 'Aktif')`, [d.kimlik, o.K[k]]);
      // KŞF-Z1 (CEO 02.01.2027): bu test keşif firması seçilmiş (keşif iş emri firmaya gitmiş) dosyada izni sınar; firma yoksa izin ekranında firma seçilir (kesif_paketi.test.ts).
      const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-KZ${Date.now()}${Math.random()}`, `Keşif Firması ${Date.now()}`, o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO is_emri (dosya_ref, kurulus_ref, is_emri_no, is_emri_turu, uygulama_yeri, kapsam, hazirlayan_ref, statu) VALUES ($1,$2,$3,'KN','Marina','Keşif',$4,'Kabul Bekliyor')`, [d.kimlik, f, `${d.dosyaNo}-KN01`, o.K.ds]);
      return d;
    };
    const d = await hazirla(['opm', 'tm']);
    const u = `/api/dosya/${d.kimlik}/kesifsiz-teklif-izni`;
    // İzinsiz: engel var; yetkisiz kişide düğme yok, Operasyon Müdüründe var.
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBe(ENGEL);
    expect((await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('ds'))).json().yetki.kesifsizIzin).toBe(false);
    const gOm = (await o.ist('GET', `/api/dosya/${d.kimlik}`, await o.gir('opm'))).json();
    expect(gOm.yetki.kesifsizIzin).toBe(true); expect(gOm.kesifEngeli).toBe(ENGEL);
    const yetkisiz = await o.ist('POST', u, await o.gir('ds'), { gerekce: 'Yerinde keşif yapılamıyor' });
    expect(yetkisiz.statusCode).toBe(403); expect(yetkisiz.json().hata).toContain('Operasyon Müdürü ya da Teknik Müdür');
    expect((await o.ist('POST', u, await o.gir('opm'), { gerekce: '' })).statusCode).toBe(400);
    const r = await o.ist('POST', u, await o.gir('opm'), { gerekce: 'Yat yurt dışında; fotoğraf ve ekspertiz raporuyla teklif hazırlanacak' });
    expect(r.statusCode, r.body).toBe(200);
    expect(await kesifTamamEngeli(o.db, d.kimlik)).toBeNull();
    const dz = (await o.sup.query(`SELECT kesifsiz_teklif_izni z FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0].z;
    expect(dz).toMatchObject({ rol: 'Operasyon Müdürü', veren: o.K.opm }); expect(dz.gerekce).toContain('yurt dışında');
    expect((await o.sup.query(`SELECT 1 FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Keşifsiz Teklif İzni Verildi'`, [d.kimlik])).rowCount).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE nesne_kimligi = $1 AND (tur ILIKE '%keşifsiz%' OR baslik ILIKE '%keşifsiz%')`, [d.kimlik])).rows[0].n).toBe(0); // ayrı onay kartı yok
    const t = await o.ist('POST', `/api/dosya/${d.kimlik}/teklif`, await o.gir('mf'), {});
    expect(String(t.json().hata ?? '')).not.toContain('keşfin tamamlanması');
    // İkinci izin gerekmez.
    expect((await o.ist('POST', u, await o.gir('tm'), { gerekce: 'Yeniden izin denemesi' })).statusCode).toBe(409);
    // Teknik Müdür de izin verebilir (ikinci dosya).
    const d2 = await hazirla(['tm']);
    expect((await o.ist('POST', `/api/dosya/${d2.kimlik}/kesifsiz-teklif-izni`, await o.gir('tm'), { gerekce: 'Acil teklif isteniyor, keşif sonra yapılacak' })).statusCode).toBe(200);
    expect(await kesifTamamEngeli(o.db, d2.kimlik)).toBeNull();
  });
});
