// KOD-2 (CEO 02.01.2027, karar 116): doğrulama kodu e-postası müşteriye en nazik hizmet diliyle, çözüm ortağına saygılı ve net gider; SMS biçiminde tek satır değildir (U1-074).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kodEpostasi, kodUslubu } from '../src/kod_eposta.js';

const db = { query: async () => ({ rows: [{ deger: '+90 850 303 54 63' }] }) };
const SRC = join(__dirname, '..', 'src');

describe('KOD-2 doğrulama kodu e-postası', () => {
  it('müşteri: hitap, kod, süre, güvenlik ricası, teşekkür; "Tüketici" kelimesi ve emir kipi yok', async () => {
    const e = await kodEpostasi(db, { kod: '123456', uslup: 'musteri', amac: 'onay', ad: 'Ayşe Deniz', baglanti: 'https://ornek/#onay=x', gecerlilikDk: 5 });
    expect(e.konu).toBe('YATONET 360 Doğrulama Kodunuz');
    expect(e.metin.split('\n')[0]).toBe('Sayın Ayşe Deniz,');
    expect(e.metin).toContain('Onay işleminiz için doğrulama kodunuz aşağıdadır:');
    expect(e.metin).toContain('    123456'); expect(e.metin).toContain('Kodunuz 5 dakika geçerlidir.');
    expect(e.metin).toContain('paylaşmamanızı rica ederiz'); expect(e.metin).toContain('Bize duyduğunuz güven için teşekkür ederiz.');
    expect(e.metin).toContain('kurumsal hattımızdan (+90 850 303 54 63)');
    expect(e.metin).not.toMatch(/Tüketici|tüketici|paylaşmayınız/);
    expect(e.metin.match(/\d{6}/)![0]).toBe('123456'); // testler ve deneme kutusu ilk 6 haneli sayıyı kod sayar
  });
  it('müşteri: ad ve soyadı birlikte bilinmiyorsa genel hitap (DSY-1)', async () => {
    expect((await kodEpostasi(db, { kod: '654321', uslup: 'musteri', amac: 'giris', ad: 'Ayşe' })).metin.split('\n')[0]).toBe('Değerli Müşterimiz,');
  });
  it('çözüm ortağı: saygılı ve net; kısa, teşekkürlü', async () => {
    const e = await kodEpostasi(db, { kod: '111222', uslup: 'ortak', amac: 'giris', ad: null, gecerlilikDk: 5 });
    expect(e.metin.split('\n')[0]).toBe('Sayın Yetkili,');
    expect(e.metin).toContain('YATONET 360 girişiniz için doğrulama kodu: 111222');
    expect(e.metin).toContain('İş birliğiniz için teşekkür ederiz.');
    expect(e.metin).not.toContain('Değerli Müşterimiz');
  });
  it('İngilizce onay e-postası ve üslup ayrımı', async () => {
    const e = await kodEpostasi(db, { kod: '333444', uslup: 'musteri', amac: 'onay', ad: 'John Smith', dil: 'en' });
    expect(e.konu).toBe('YATONET 360 Verification Code'); expect(e.metin).toContain('Dear John Smith,'); expect(e.metin).toContain('Thank you for your trust.');
    expect(kodUslubu('LGM İç Rolü')).toBe('ic'); expect(kodUslubu('İş Birliği Firması')).toBe('ortak'); expect(kodUslubu('Yat Sahibi')).toBe('musteri'); expect(kodUslubu('Sigorta Şirketi')).toBe('musteri');
  });
  it('onay, giriş (SMS gitmezse), portal girişi ve belge paylaşımı e-postası bu gövdeyi kullanır', () => {
    expect(readFileSync(join(SRC, 'onay.ts'), 'utf8')).toContain("amac: 'onay', ad: t.alici_ad, baglanti");
    expect(readFileSync(join(SRC, 'kimlik.ts'), 'utf8')).toContain("amac: 'giris', ad: a.h.ad_soyad");
    expect(readFileSync(join(SRC, 'portal.ts'), 'utf8')).toContain("uslup: 'musteri', amac: 'giris'");
    expect(readFileSync(join(SRC, 'belge.ts'), 'utf8')).toContain("uslup: 'musteri', amac: 'belge'");
  });
});
