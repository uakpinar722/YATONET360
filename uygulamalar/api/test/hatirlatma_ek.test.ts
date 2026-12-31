import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ilerlemeOzetiIsle, karadaHatirlatIsle } from '../src/hatirlatma_ek.js';
import { ortamKur, type Ortam } from './yardimci.js';

const KADRO = { ds: 'Dosya Sorumlusu', tu: 'Teknik Uzman' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test110', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('ilerleme özeti kartı ve yat karada hatırlatması (YG-1640, 555, 1453)', () => {
  it('Yüksek öncelikte Pazartesi kart açılır, Salı açılmaz; aynı gün ikinci kez açılmaz; son zaman 12:00 (SDL-K14: yalnız kendiliğinden gönderilemeyen özette)', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Keşif', oncelik = 'Yüksek', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    expect(await ilerlemeOzetiIsle(o.db, new Date('2026-11-16T06:00:00Z'))).toBe(0); // TST2-04: iş başlamadan (Keşif) kart açılmaz
    await o.sup.query(`UPDATE dosya SET asama = 'Uygulama' WHERE kimlik = $1`, [d.kimlik]);
    expect(await ilerlemeOzetiIsle(o.db, new Date('2026-11-09T06:00:00Z'))).toBe(0); // T3-146: Uygulama aşamasında onarım işi başlamadan kart açılmaz
    { const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Özet Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-OZ${Date.now()}`, o.K.ds])).rows[0].kimlik;
      await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4)`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds]); }
    expect(await ilerlemeOzetiIsle(o.db, new Date('2026-11-17T06:00:00Z'))).toBe(0); // Salı
    expect(await ilerlemeOzetiIsle(o.db, new Date('2026-11-16T06:00:00Z'))).toBeGreaterThanOrEqual(1); // Pazartesi
    expect(await ilerlemeOzetiIsle(o.db, new Date('2026-11-16T07:00:00Z'))).toBe(0);
    const k = await o.kart('İlerleme Özetini Gönder', d.kimlik);
    expect(new Date(k.son_zaman).toISOString()).toBe('2026-11-16T09:00:00.000Z');
  });
  it('SDL-K14: haftalık özeti program yazar ve gönderir; kart açılmaz, Dosya Sorumlusuna bilgi gider', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET statu = 'Aktif', asama = 'Uygulama', oncelik = 'Normal', dosya_sorumlusu_ref = $2, vefat_isareti = false WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`UPDATE dosya_tarafi SET eposta = 'sahip.k14@deneme.yatonet.local' WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi'`, [d.kimlik]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Dosya Sorumlusu',$3)`, [d.kimlik, o.K.ds, o.K.opm ?? o.K.ds]);
    const f = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'K14 Firma','Çözüm Ortağı',$2) RETURNING kimlik`, [`S-K14${Date.now()}`, o.K.ds])).rows[0].kimlik;
    await o.sup.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, dosya_ref, kurulus_ref, uygulama_yeri, kapsam, statu, hazirlayan_ref) VALUES ($1,'ON',$2,$3,'M','K','Aktif',$4)`, [`${d.dosyaNo}-ON01`, d.kimlik, f, o.K.ds]);
    const n = await ilerlemeOzetiIsle(o.db, new Date('2026-11-24T06:00:00Z')); // Normal öncelik: Salı
    const k = await o.kart('İlerleme Özetini Gönder', d.kimlik);
    expect(k, k?.ozet).toBeUndefined(); expect(n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Müşteri İlerleme Özeti Gönderildi' AND nesne_kimligi = $1 AND aktor_ref = $2`, [d.kimlik, o.K.ds])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K.ds, `${d.dosyaNo} · İlerleme Özeti Gönderildi`])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM is_karti WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1 AND kaynak_kod IN ('BLD-02', 'BLD-93') AND durum = 'Bekliyor'`, [d.kimlik])).rows[0].n).toBe(0);
  });
  it('yat karada işaretlenince çekilemeyen açılar Teknik Uzmana bir kez hatırlatılır', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`UPDATE dosya SET statu = 'Aktif', dosya_sorumlusu_ref = $2 WHERE kimlik = $1`, [d.kimlik, o.K.ds]);
    await o.sup.query(`INSERT INTO dosya_ekibi_atamasi (dosya_ref, kullanici_ref, rol, olusturan_ref) VALUES ($1,$2,'Teknik Uzman',$3)`, [d.kimlik, o.K.tu, o.K.ds]);
    await o.sup.query(`INSERT INTO gorsel_kanit (dosya_ref, ceken_ref, asama, cekim_kalemi, cekilemedi_nedeni) VALUES ($1,$2,'Keşif','Karina altı','Yat suda')`, [d.kimlik, o.K.tu]);
    expect(await karadaHatirlatIsle(o.db)).toBe(0);
    const r = (await o.ist('POST', `/api/dosya/${d.kimlik}/yat-karada`, await o.gir('ds'))).json();
    expect(r).toMatchObject({ hatirlatma: 1, cekilemeyen: 1 });
    expect(await karadaHatirlatIsle(o.db)).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik LIKE '%çekilemeyen açılar%'`, [o.K.tu])).rows[0].n).toBe(1);
  });
});
