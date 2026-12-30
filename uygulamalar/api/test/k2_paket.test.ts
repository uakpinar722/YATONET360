import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// K2 paketi (29.12.2026): İZL-5/YNT-2 Onarım Yöntem Raporu görevi ve öz onay; diğer maddeler aşağıdaki bloklarda.
const KADRO = { ds: 'Dosya Sorumlusu', opm: 'Operasyon Müdürü', tu: 'Teknik Uzman', tm: 'Teknik Müdür', gmy: 'Genel Müdür Yardımcısı' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k2_paket', KADRO); });
afterAll(async () => { await o.kapat(); });

const ekip = async (id: string, l: [string, string][] = [['ds', 'Dosya Sorumlusu'], ['tu', 'Teknik Uzman'], ['tm', 'Teknik Müdür']]) => {
  for (const [kim, rol] of l) await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1, $2, $3, $4)`, [id, o.K[kim], rol, o.K.opm]); // atama akışı dosya_ekibi testlerinde
};
const rapor = async (id: string, kim = 'tu') => ({ kapsam: 'Laminasyon onarımı', malzeme: 'Reçine', sira: '1. Zımpara 2. Laminasyon', veriFoyleri: [{ malzeme: 'Reçine', bolge: 'Kıç', belge: await o.belge(id, kim, `Föy ${Math.random()}`) }] });

describe('İZL-5, YNT-2: Onarım Yöntem Raporu', () => {
  it('yöntem engelli taslakta Teknik Uzmana Hazırla görevi açılır, rapor gönderilince kapanır; onayda taslak yeniden denenir, kalan engel karta yazılır', async () => {
    const d = await o.dosyaAc(); await ekip(d.kimlik);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,$2,'Çözüm Ortağı',$3) RETURNING kimlik`, [`S-K2${Date.now()}`, `K2 Firma ${Date.now()}`, o.K.ds])).rows[0].kimlik;
    const e = (await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'Marmaris','Kompozit onarım',$4) RETURNING kimlik`, [`${d.dosyaNo}-ON-K2`, d.kimlik, f, o.K.tm])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, ozet, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Onarım İş Emrini Kontrol Et', 'islem', 'K2', 'ON hazırlandı. Kendiliğinden onaya gönderilemedi: Bu iş için Teknik Müdürün onayladığı Onarım Yöntem Raporu gereklidir. Eksiği giderip Kontrol Ettim, Onaya Gönder deyiniz.', 'Bekliyor', 'İş Emri', $1, $2)`, [e, o.K.tm]);
    const c = await o.db.connect();
    try { const { izl5Esitle } = await import('../src/yontem_raporu.js'); expect(await izl5Esitle(c)).toBe(1); expect(await izl5Esitle(c)).toBe(0); } finally { c.release(); }
    const hz = await o.kart('Onarım Yöntem Raporunu Hazırla', d.kimlik);
    expect(hz).toMatchObject({ durum: 'Bekliyor', sahip_kullanici_ref: o.K.tu }); expect(hz.ozet).toContain('Teknik Uzmanı hazırlar, Teknik Müdür onaylar');
    // ZOR-1: eksik alanlar adıyla döner
    const u = `/api/dosya/${d.kimlik}/yontem-raporu`; const tu = await o.gir('tu');
    const bos = await o.ist('POST', u, tu, { kapsam: 'K' }); expect(bos.statusCode).toBe(400); expect(bos.json().eksik).toEqual(['Uygulama Sırası', 'Malzeme Tablosu']);
    const r = await o.ist('POST', u, tu, await rapor(d.kimlik)); expect(r.statusCode, r.body).toBe(200);
    expect((await o.kart('Onarım Yöntem Raporunu Hazırla', d.kimlik)).durum).toBe('Tamamlandı');
    await o.karar((await o.kart('Onarım Yöntem Raporu', r.json().kimlik)).kimlik, 'tm', 'Onayla');
    // Taslak teklifsiz olduğu için onaya gidemez; kontrol kartı yöntem engeli yerine kalan engeli söyler (çıkmaz yok).
    const kk = await o.kart('Onarım İş Emrini Kontrol Et', e);
    expect(kk.durum).toBe('Bekliyor'); expect(kk.ozet).toContain('Onarım Yöntem Raporu onaylandı; kalan engel:'); expect(kk.ozet).not.toContain('Raporu gereklidir');
  });

  it('öz onay: hazırlayan Teknik Müdürü de taşıyorsa diğer Teknik Müdür onaylar; tek sahibi kendisiyse kart üst makama çıkar', async () => {
    const tmRol = (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Teknik Müdür'`)).rows[0].kimlik;
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1, $2)`, [o.K.tu, tmRol]);
    try {
      const d1 = await o.dosyaAc(); await ekip(d1.kimlik);
      const r1 = await o.ist('POST', `/api/dosya/${d1.kimlik}/yontem-raporu`, await o.gir('tu'), await rapor(d1.kimlik)); expect(r1.statusCode, r1.body).toBe(200);
      const k1 = await o.kart('Onarım Yöntem Raporu', r1.json().kimlik); expect(k1.zincir).toEqual([tmRol]);
      expect((await o.karar(k1.kimlik, 'tm', 'Onayla')).statusCode).toBe(200);
      // tm'nin Teknik Müdür ataması sona erdi: tek sahibi hazırlayan; makam bağlı Direktöre çıkar.
      await o.sup.query(`UPDATE rol_atamasi SET baslangic_tarihi = current_date - 2, bitis_tarihi = current_date - 1 WHERE kullanici_ref = $1 AND rol_ref = $2`, [o.K.tm, tmRol]);
      const d2 = await o.dosyaAc(); await ekip(d2.kimlik, [['ds', 'Dosya Sorumlusu'], ['tu', 'Teknik Uzman']]);
      const r2 = await o.ist('POST', `/api/dosya/${d2.kimlik}/yontem-raporu`, await o.gir('tu'), await rapor(d2.kimlik)); expect(r2.statusCode, r2.body).toBe(200);
      const k2 = await o.kart('Onarım Yöntem Raporu', r2.json().kimlik); expect(k2.zincir).toHaveLength(1); expect(k2.zincir[0]).not.toBe(tmRol);
      await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref) VALUES ($1, $2)`, [o.K.gmy, k2.zincir[0]]);
      expect((await o.karar(k2.kimlik, 'gmy', 'Onayla')).statusCode).toBe(200);
      expect((await o.sup.query(`SELECT durum FROM yontem_raporu WHERE kimlik = $1`, [r2.json().kimlik])).rows[0].durum).toBe('Onaylı');
    } finally { await o.sup.query(`UPDATE rol_atamasi SET bitis_tarihi = NULL WHERE kullanici_ref = $1`, [o.K.tm]); }
  });
});
