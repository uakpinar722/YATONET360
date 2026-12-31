import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bildir } from '../src/bildirim.js';
import { kartAc, kartlariKapat } from '../src/is_motoru.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** KRT-2 (CEO 24.12.2026): bildirimde "Onaya Git / İşe Git" yalnız kişide bekleyen kartta; dosyayı görme yetkisi yoksa "Dosyayı Aç" yok; aramada "kayıtlı, yetki yok". */
const KADRO = { ds: 'Dosya Sorumlusu', oy: 'Operasyon Müdürü', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', ty: 'Teknik Müdür', iks: 'İnsan Kaynakları Uzmanı' };
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_krt2', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('KRT-2 bildirim düğmeleri ve arama', () => {
  it('bekleyen kart kişide: Onaya/İşe Git; kart kapanınca tamamlandi, kart_bende false; erişimsiz dosyada dosya_erisimi false', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const k1 = await kartAc(o.db, { tur: 'Deneme Görevi', kategori: 'gorev', baslik: `${d.dosyaNo} · Deneme`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    const k2 = await kartAc(o.db, { tur: 'Fiyat Teklifi', kategori: 'gorev', baslik: `${d.dosyaNo}-FT01 · Fiyat Teklifi`, sahipKullanici: o.K.ds, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    await kartlariKapat(o.db, { kimlik: k2 }, 'Geri Çekildi'); // süresi dolmuş / geri çekilmiş kart
    for (const [k, b] of [[k1, 'Bekleyen'], [k2, 'Bilgi: Onay Süresi Doldu']] as const) await bildir(o.db, { olay: `krt2:${k}`, kullanicilar: [o.K.ds!, o.K.iks!], baslik: `${b}: ${d.dosyaNo}`, isRef: k });
    const l = (await o.ist('GET', '/api/bildirimler', await o.gir('ds'))).json() as { is_ref: string; tamamlandi: boolean; kart_bende: boolean; dosya_erisimi: boolean; kart_turu: string }[];
    expect(l.find((x) => x.is_ref === k1)).toMatchObject({ tamamlandi: false, kart_bende: true, dosya_erisimi: true });
    expect(l.find((x) => x.is_ref === k2)).toMatchObject({ tamamlandi: true, kart_bende: false, dosya_erisimi: true, kart_turu: 'Fiyat Teklifi' });
    const ik = (await o.ist('GET', '/api/bildirimler', await o.gir('iks'))).json() as { is_ref: string; kart_bende: boolean; dosya_erisimi: boolean }[];
    expect(ik.find((x) => x.is_ref === k1)).toMatchObject({ kart_bende: false, dosya_erisimi: false }); // eski kart sahibi değil, dosya ekibinde değil
  });

  it('arama: dosya numarası birebir eşleşir ve erişim yoksa yalnız "kayıtlı, yetki yok" bilgisi döner', async () => {
    const d = await o.dosyaAc(); await o.ekipKur(d.kimlik);
    const y = (await o.ist('GET', `/api/ara?q=${d.dosyaNo}`, await o.gir('iks'))).json();
    expect(y.dosyalar).toEqual([]); expect(y.yetkisizKayit).toBe(true); expect(JSON.stringify(y)).not.toContain(d.kimlik);
    const v = (await o.ist('GET', `/api/ara?q=${d.dosyaNo}`, await o.gir('ds'))).json();
    expect(v.dosyalar.map((x: { dosya_no: string }) => x.dosya_no)).toContain(d.dosyaNo); expect(v.yetkisizKayit).toBeUndefined();
    expect((await o.ist('GET', '/api/ara?q=LGM-2099-01-9999', await o.gir('iks'))).json().yetkisizKayit).toBeUndefined(); // kayıtlı olmayan numara
  });

  it('ekran: düğmeler kart_bende ve dosya_erisimi ile; teklifte Fiyat Teklifleri bölümü; yetkisiz arama metni', () => {
    const b = readFileSync(join(WEB, 'Bugun.tsx'), 'utf8');
    expect(b).toContain("b.is_ref && !b.tamamlandi && b.kart_bende && <button");
    expect(b).toContain("b.dosya_no && b.dosya_erisimi !== false && <button");
    expect(b).toContain("konumaGit('dosya', 'Fiyat Teklifleri', b.dosya_no)");
    const d = readFileSync(join(WEB, 'Dosya.tsx'), 'utf8');
    expect(d).toContain('Bu dosya numarası kayıtlı, ancak dosyayı görme yetkiniz yok.'); expect(d).toContain('Dosyada görev almanız gerekiyorsa Operasyon Müdürüne başvurunuz.');
  });
  it('Gecikmiş Dosya İşleri tablo değil KRT-2 dilinde sıkı satırlar (iş, İşlem: rol ve gecikme; sağda düğmeler)', () => {
    // Windows çalışma kopyası CRLF olabilir (core.autocrlf); fonksiyon sonu LF ile arandığından satır sonları önce LF'ye çevrilir.
    const b = readFileSync(join(WEB, 'Bugun.tsx'), 'utf8').replace(/\r\n/g, '\n'); const i = b.indexOf('function GecikmisDosyaIsleri'); const g = b.slice(i, b.indexOf('\n}\n', i));
    expect(g).toContain('<ul className="gecikmis-satirlar">'); expect(g).not.toContain('<STablo'); expect(g).toContain('className="gs-dugmeler"');
  });
});
