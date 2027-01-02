// UYM-Ö2 (CEO 02.01.2027, karar 125): UYM-1 öncesinde kendi kartıyla açılmış eski MUM-009 fatura uyum görevleri "birleştirildi (UYM-1)" notuyla kapanır.
// Kayıt silinmez, not denetim izine yazılır. UYM-1 sonrasında kartsız açılan MUM-009 görevine ve diğer uyum görevlerine dokunulmaz. Demo veritabanına elle yazılmaz:
// açılış işi (calistir.ts) ve saatlik tur (uyumIsle) bunu yapar.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k41_uymo2', { ds: 'Dosya Sorumlusu', mf: 'Muhasebe ve Finans Uzmanı' }); });
afterAll(async () => { await o?.kapat(); });

const GOREV = `INSERT INTO uyum_gorevi (mum_no, ad, nesne_turu, nesne, son_tarih, sorumlu_rol, dogrulayan_rol, gerekli_kanit) VALUES ($1, $2, $3, $4, current_date + 7, 'Muhasebe ve Finans Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'e-Fatura/e-Arşiv kaydı') RETURNING kimlik`;

describe('UYM-Ö2 eski MUM-009 uyum görevleri', () => {
  it('kartı birleşmiş eski görev kapanır ve iz yazılır; kartsız yeni görev ve diğer görevler açık kalır; ikinci çalışmada 0; kayıt silinmez', async () => {
    const d1 = await o.dosyaAc(); const d2 = await o.dosyaAc();
    const { kartAc } = await import('../src/is_motoru.js');
    const eski = (await o.sup.query(GOREV, ['MUM-009', 'Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi', 'Dosya', d1.kimlik])).rows[0].kimlik as string;
    const k = await kartAc(o.db, { tur: 'Uyum Görevi', kategori: 'islem', baslik: `Uyum Görevi · Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi (${d1.dosyaNo})`, sahipKullanici: o.K.mf, nesneTuru: 'Uyum Görevi', nesneKimligi: eski });
    const yeni = (await o.sup.query(GOREV, ['MUM-009', 'Fatura, e-Fatura/e-Arşiv düzenlenmesi ve süresi', 'Dosya', d2.kimlik])).rows[0].kimlik as string;
    const diger = (await o.sup.query(GOREV, [null, 'Aylık muhtasar beyanname', 'Takvim', '2099-02'])).rows[0].kimlik as string;
    const u = await import('../src/uyum.js');
    expect(await u.uyumFaturaKartlariniBirlestir(o.db)).toBe(1); // önce kart birleşir (K39/K40)
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k])).rows[0].durum).toBe('Yerine Geçti');
    expect(await u.uyumEskiFaturaGorevleriniKapat(o.db)).toBe(1);
    const g = (await o.sup.query(`SELECT durum, kapanis_zamani FROM uyum_gorevi WHERE kimlik = $1`, [eski])).rows[0];
    expect(g.durum).toBe('Kapalı'); expect(g.kapanis_zamani).not.toBeNull();
    const iz = (await o.sup.query(`SELECT gerekce, yeni_deger::text yeni FROM denetim_izi WHERE nesne_kimligi = $1 AND eylem = 'Uyum Görevi Kapandı'`, [eski])).rows[0];
    expect(iz.gerekce).toContain('birleştirildi (UYM-1)');
    expect(iz.yeni).toContain('Birleştirildi (UYM-1)');
    expect((await o.sup.query(`SELECT durum FROM uyum_gorevi WHERE kimlik = $1`, [yeni])).rows[0].durum).toBe('Açık');
    expect((await o.sup.query(`SELECT durum FROM uyum_gorevi WHERE kimlik = $1`, [diger])).rows[0].durum).toBe('Açık');
    expect(await u.uyumEskiFaturaGorevleriniKapat(o.db)).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM uyum_gorevi WHERE kimlik = ANY($1::uuid[])`, [[eski, yeni, diger]])).rows[0].n).toBe(3);
  });

  it('açılış işi ve saatlik tur yeni işlevi çağırır', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(new URL('../src/calistir.ts', import.meta.url), 'utf8')).toContain('uyumEskiFaturaGorevleriniKapat(db)');
    expect(readFileSync(new URL('../src/uyum.ts', import.meta.url), 'utf8')).toMatch(/uyumIsle[\s\S]*uyumEskiFaturaGorevleriniKapat\(db\)/);
  });
});
