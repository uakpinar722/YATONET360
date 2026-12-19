import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cerceveEk1 } from '../src/firma_ek1.js';
import { ortamKur, type Ortam } from './yardimci.js';

// YG-1430: İş Birliği Firması Çerçeve Sözleşmesi Ek-1 sicilden otomatik; sicilde karşılığı olmayan satır boş kalır.
const KADRO = { sc: 'Paydaş Yönetimi Uzmanı', ds: 'Dosya Sorumlusu', tu: 'Teknik Uzman' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_firma_ek1', KADRO); });
afterAll(async () => { await o.kapat(); });

describe('Çerçeve Sözleşme Ek-1 (YG-1430)', () => {
  it('sicilden doldurulur, sigorta satırı boş kalır; yalnız sicil birimine açıktır', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref, vergi_no, vergi_dairesi, il, ilce, adres, kurumsal_eposta, kurumsal_telefon, yetkili_kisi, hizmet_bolgeleri, calisan_sayisi, kayit_asamasi)
      VALUES ($1,'Ek Bir Denizcilik','Çözüm Ortağı',$2,'1234567890','Bodrum','Muğla','Bodrum','Liman Cad. 1','bilgi@ornek.com','02520000000','Firma Yetkilisi',ARRAY['Bodrum','Göcek'],12,'Onaylı') RETURNING kimlik`, [`S-EK1${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO brans_yetkinligi (kurulus_ref, ana_brans, durum) VALUES ($1,'Elektrik','Doğrulama Bekliyor')`, [f]);
    await o.sup.query(`INSERT INTO sicil_belgesi (kurulus_ref, tur, gecerlilik_bitis, kontrol_eden_ref) VALUES ($1,'Temsil ve İmza Yetkisi Belgesi','2027-06-30',$2)`, [f, o.K.sc]);
    const r = (await cerceveEk1(o.sup as never, f))!;
    const s = Object.fromEntries(r.satirlar);
    expect(s['Ticaret Unvanı / Hukuki Statü']).toBe('Ek Bir Denizcilik');
    expect(s['MERSİS / Ticaret Sicili / Vergi No']).toBe('Vergi No 1234567890 · Vergi Dairesi Bodrum');
    expect(s['Merkez Adresi / KEP / E-posta / Telefon']).toBe('Liman Cad. 1 · Bodrum / Muğla · bilgi@ornek.com · 02520000000');
    expect(s['Hizmet Alanları / Teknik Kabiliyet']).toBe('Elektrik (Doğrulama Bekliyor)');
    expect(s['İmza Yetkilisi / Yetki Dayanağı']).toBe('Firma Yetkilisi · Temsil ve İmza Yetkisi Belgesi (geçerlilik 30.06.2027)');
    expect(s['Hizmet Verebileceği Bölgeler / Tesisler']).toBe('Bodrum · Göcek');
    expect(s['Sigorta Türü / Poliçe No / Limit / Vade']).toBe('……………');
    expect(s['LİMİT GLOBAL MARINE Değerlendirme Durumu']).toBe('Onaylı');
    expect(r.satirlar.length).toBe(19);
    expect((await o.ist('GET', `/api/firma/${f}/cerceve-ek1`, await o.gir('ds'))).statusCode).toBe(404);
    const p = await o.ist('GET', `/api/firma/${f}/cerceve-ek1`, await o.gir('sc'));
    expect(p.statusCode, p.body.slice(0, 200)).toBe(200); expect(p.headers['content-type']).toContain('application/pdf');
  });
  it('saha doğrulaması Paydaş Yönetimi Uzmanınca istenir, Teknik Uzmanca kaydedilir (FR-SCL-002)', async () => {
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Saha Doğrulama Firması','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-SD${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const bid = (await o.sup.query(`INSERT INTO brans_yetkinligi (kurulus_ref, ana_brans, durum) VALUES ($1,'Mekanik','Doğrulama Bekliyor') RETURNING kimlik`, [f])).rows[0].kimlik;
    const sc = await o.gir('sc'); const tu = await o.gir('tu');
    expect((await o.ist('GET', '/api/saha-dogrulamalari', sc)).json()).toEqual({});
    expect((await o.ist('POST', `/api/firma/${f}/brans/${bid}/saha-dogrulama-iste`, tu)).statusCode).toBe(403);
    let r = await o.ist('POST', `/api/firma/${f}/brans/${bid}/saha-dogrulama-iste`, sc); expect(r.statusCode, r.body).toBe(200);
    expect((await o.ist('POST', `/api/firma/${f}/brans/${bid}/saha-dogrulama-iste`, sc)).statusCode).toBe(409);
    expect((await o.kart('Saha Doğrulama', bid)).durum).toBe('Bekliyor');
    expect((await o.ist('GET', '/api/saha-dogrulamalari', tu)).json().kayitlar.map((x: { kimlik: string }) => x.kimlik)).toContain(bid);
    expect((await o.ist('POST', `/api/brans-yetkinligi/${bid}/saha-dogrulama`, tu, { yontem: 'Saha', sonuc: 'Uygun' })).statusCode).toBe(400);
    r = await o.ist('POST', `/api/brans-yetkinligi/${bid}/saha-dogrulama`, tu, { yontem: 'Uzaktan', sonuc: 'Uygun Bulundu', not: 'Atölye görüntülü görüşmeyle incelendi.' }); expect(r.statusCode, r.body).toBe(200);
    expect((await o.kart('Saha Doğrulama', bid)).durum).toBe('Tamamlandı');
    const b = (await o.ist('GET', `/api/firma/${f}/branslar`, sc)).json()[0];
    expect([b.saha_dogrulama_durumu, b.saha_dogrulama_yontemi]).toEqual(['Uygun Bulundu', 'Uzaktan']);
    expect((await o.sup.query(`SELECT 1 FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%Mekanik Saha Doğrulaması: Uygun Bulundu'`, [o.K.sc])).rowCount).toBe(1);
  });
});
