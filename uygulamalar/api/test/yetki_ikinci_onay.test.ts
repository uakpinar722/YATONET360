import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { yetkiIkinciOnayGmyde, yetkiIkinciOnayMakami } from '../src/makam.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-17 (R01 §8–§9, CEO 19.12.2026): Bilgi İşlem Uzmanının yaptığı yetki değişikliklerinde ikinci onay Ticari İşler Direktöründedir; aynı kişi olduğunda
// (Ticari İşler Direktörü Bilgi İşlem Uzmanına vekâlet ederken ya da rolü ikiz görevle yürütürken) ikinci onay Genel Müdür Yardımcısına çıkar.
// DNT-19a (R01 §9): kendi rolüyle Bilgi İşlem Uzmanının uyguladığı erişim talebi de Ticari İşler Direktörünün ikinci onayından sonra uygulanır;
// DNT-19d (§9 "aynı kişi olduğunda onay Genel Müdür Yardımcısına çıkar", dört göz): iş onayını Ticari İşler Direktörü verdiyse ikinci onay Genel Müdür Yardımcısındadır.
const KADRO = { ybim: 'Bilgi İşlem Uzmanı', ytid: 'Ticari İşler Direktörü', ytid2: 'Ticari İşler Direktörü', ygmy: 'Genel Müdür Yardımcısı', yceo: 'CEO', ytm: 'Teknik Müdür', yhdf: 'Paydaş Yönetimi Uzmanı', yhdf2: 'Paydaş Yönetimi Uzmanı', yhdf3: 'Paydaş Yönetimi Uzmanı' };
const SON = '2030-01-15';
let o: Ortam;
const rol = async (ad: string) => (await o.sup.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
const talep = async (kullanici: string, rolAdi = 'Teknik Uzman') => {
  const r = await o.ist('POST', '/api/erisim/talep', await o.gir('yceo'), { kullanici: o.K[kullanici], rol: await rol(rolAdi), gerekce: 'Saha görevi', kapsam: 'Teknik kayıtlar', sureSonu: SON });
  expect(r.statusCode, r.body).toBe(200); return r.json().kimlik as string;
};
const isOnayi = async (id: string, kim = 'ytm') => {
  const k = (await o.sup.query(`SELECT is_karti_ref k FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0].k as string;
  const r = await o.karar(k, kim, 'Onayla'); expect(r.statusCode, r.body).toBe(200);
};
const uygula = async (id: string, kim: string) => o.ist('POST', `/api/erisim/${id}/uygula`, await o.gir(kim), {});
const asama = async (id: string) => (await o.sup.query(`SELECT talep_asamasi a FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0].a as string;
const atandi = async (kullanici: string, rolAdi = 'Teknik Uzman') => Boolean((await o.sup.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = $2 AND a.atama_durumu = 'Aktif'`, [o.K[kullanici], rolAdi])).rowCount);

beforeAll(async () => { o = await ortamKur('yatonet360_test_dnt17', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('DNT-17: yetki değişikliğinde Genel Müdür Yardımcısı ikinci onayı', () => {
  it('DNT-19a: kendi rolüyle Bilgi İşlem Uzmanı: Ticari İşler Direktörü onaylamadan uygulanmaz; onaydan sonra uygular', async () => {
    expect(await yetkiIkinciOnayGmyde(o.db, o.K.ybim!)).toBe(false);
    expect(await yetkiIkinciOnayMakami(o.db, o.K.ybim!, o.K.ytm)).toBe('Ticari İşler Direktörü');
    const id = await talep('yhdf'); await isOnayi(id);
    expect((await o.ist('GET', '/api/erisim/uygulanacak', await o.gir('ybim'))).json().find((x: any) => x.kimlik === id)).toMatchObject({ asama: 'Teknik Atama', ikinciOnayGerekir: true, ikinciOnayMakami: 'Ticari İşler Direktörü' });
    const u = await uygula(id, 'ybim'); expect(u.statusCode, u.body).toBe(200); expect(u.json()).toMatchObject({ ikinciOnay: true, makam: 'Ticari İşler Direktörü' });
    expect(await asama(id)).toBe('İkinci Onay'); expect(await atandi('yhdf')).toBe(false);
    const k = await o.kart('Erişim Talebi İkinci Onay', id);
    expect(k.zincir).toEqual([await rol('Ticari İşler Direktörü')]); expect(k.hazirlayan_ref).toBe(o.K.ybim);
    expect(k.ozet).not.toContain('Ticari İşler Direktörü yürütüyor');
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = ANY($1) AND is_ref = $2`, [[o.K.ytid, o.K.ytid2], k.kimlik])).rows[0].n).toBe(2); // Direktörlere iş bildirimi
    expect((await o.ist('GET', '/api/erisim/uygulanacak', await o.gir('ybim'))).json().find((x: any) => x.kimlik === id)).toMatchObject({ asama: 'İkinci Onay', ikinciOnayMakami: 'Ticari İşler Direktörü' });
    expect((await uygula(id, 'ybim')).statusCode).toBe(409); // ikinci onay beklenirken uygulanamaz
    expect((await o.karar(k.kimlik, 'ybim', 'Onayla')).statusCode).toBe(403); // uygulamayı isteyen kendi isteğini onaylayamaz
    expect((await o.karar(k.kimlik, 'ytid', 'Onayla')).statusCode).toBe(200);
    expect(await asama(id)).toBe('Teknik Atama');
    expect((await o.sup.query(`SELECT ikinci_onay_veren v, ikinci_onay_isteyen i FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0]).toEqual({ v: o.K.ytid, i: o.K.ybim });
    expect((await o.ist('GET', '/api/erisim/uygulanacak', await o.gir('ybim'))).json().find((x: any) => x.kimlik === id).ikinciOnayGerekir).toBe(false);
    const u2 = await uygula(id, 'ybim'); expect(u2.statusCode, u2.body).toBe(200); expect(u2.json().izinDogrulandi).toBe(true);
    expect(await asama(id)).toBe('Bildirim'); expect(await atandi('yhdf')).toBe(true);
    expect((await o.sup.query(`SELECT atayan_ref a, onaylayan_ref n FROM rol_atamasi WHERE erisim_talebi_ref = $1`, [id])).rows[0]).toEqual({ a: o.K.ybim, n: o.K.ytm });
  });

  it('DNT-19d: iş onayını Ticari İşler Direktörü verdiyse ikinci onay yine istenir ve Genel Müdür Yardımcısına gider', async () => {
    expect(await yetkiIkinciOnayMakami(o.db, o.K.ybim!, o.K.ytid)).toBe('Genel Müdür Yardımcısı');
    const id = await talep('yhdf', 'İdari İşler Uzmanı'); await isOnayi(id, 'ytid');
    expect((await o.ist('GET', '/api/erisim/uygulanacak', await o.gir('ybim'))).json().find((x: any) => x.kimlik === id)).toMatchObject({ ikinciOnayGerekir: true, ikinciOnayMakami: 'Genel Müdür Yardımcısı', ikinciOnayIsOnayindan: true });
    const u = await uygula(id, 'ybim'); expect(u.statusCode, u.body).toBe(200); expect(u.json()).toMatchObject({ ikinciOnay: true, makam: 'Genel Müdür Yardımcısı' });
    expect(await atandi('yhdf', 'İdari İşler Uzmanı')).toBe(false);
    const k = await o.kart('Erişim Talebi İkinci Onay', id);
    expect(k.zincir).toEqual([await rol('Genel Müdür Yardımcısı')]);
    expect(k.ozet).not.toContain('Ticari İşler Direktörü yürütüyor'); expect(k.ozet).toContain('İş onayını Ticari İşler Direktörü verdi');
    expect((await o.karar(k.kimlik, 'ytid', 'Onayla')).statusCode).toBe(403); // iş onayını veren Direktör ikinci onayı veremez
    expect((await o.karar(k.kimlik, 'ytid2', 'Onayla')).statusCode).toBe(403); // makam Genel Müdür Yardımcısındadır
    expect((await o.karar(k.kimlik, 'ygmy', 'Onayla')).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT ikinci_onay_veren v FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0].v).toBe(o.K.ygmy);
    const u2 = await uygula(id, 'ybim'); expect(u2.statusCode, u2.body).toBe(200); expect(u2.json().izinDogrulandi).toBe(true);
    expect(await atandi('yhdf', 'İdari İşler Uzmanı')).toBe(true);
  });

  it('DNT-19a: Ticari İşler Direktörünün reddi kendi rolüyle Bilgi İşlem Uzmanının değişikliğini durdurur', async () => {
    const id = await talep('yhdf3'); await isOnayi(id);
    expect((await uygula(id, 'ybim')).json()).toMatchObject({ ikinciOnay: true, makam: 'Ticari İşler Direktörü' });
    const k = await o.kart('Erişim Talebi İkinci Onay', id);
    expect((await o.karar(k.kimlik, 'ytid2', 'Reddet', 'Gerek yok')).statusCode).toBe(200);
    expect(await asama(id)).toBe('Reddedildi'); expect((await uygula(id, 'ybim')).statusCode).toBe(409); expect(await atandi('yhdf3')).toBe(false);
  });

  it('vekil Ticari İşler Direktörü: Genel Müdür Yardımcısı onaylamadan uygulanmaz; onaydan sonra uygular', async () => {
    await o.sup.query(`INSERT INTO vekalet (kimlik, asil_ref, vekil_ref, rol_ref, vekalet_nedeni, kapsam, baslangic_tarihi, bitis_tarihi, atayan_ref) VALUES ('VKL-2026-96701', $1, $2, $3, 'İzin', 'Açık işler', current_date, current_date + 5, $2)`, [o.K.ybim, o.K.ytid, await rol('Bilgi İşlem Uzmanı')]);
    expect(await yetkiIkinciOnayGmyde(o.db, o.K.ytid!)).toBe(true);
    const id = await talep('yhdf2'); await isOnayi(id);
    expect((await o.ist('GET', '/api/erisim/uygulanacak', await o.gir('ytid'))).json().find((x: any) => x.kimlik === id)).toMatchObject({ ikinciOnayGerekir: true, ikinciOnayIsOnayindan: false });
    const u = await uygula(id, 'ytid'); expect(u.statusCode, u.body).toBe(200); expect(u.json()).toMatchObject({ ikinciOnay: true, makam: 'Genel Müdür Yardımcısı' });
    expect(await asama(id)).toBe('İkinci Onay'); expect(await atandi('yhdf2')).toBe(false);
    const k = await o.kart('Erişim Talebi İkinci Onay', id);
    expect(k.zincir).toEqual([await rol('Genel Müdür Yardımcısı')]); expect(k.hazirlayan_ref).toBe(o.K.ytid);
    expect((await uygula(id, 'ytid')).statusCode).toBe(409); // ikinci onay beklenirken uygulanamaz
    expect((await o.karar(k.kimlik, 'ytid', 'Onayla')).statusCode).toBe(403); // uygulamayı isteyen kendi isteğini onaylayamaz
    expect((await o.karar(k.kimlik, 'ygmy', 'Onayla')).statusCode).toBe(200);
    expect(await asama(id)).toBe('Teknik Atama');
    expect((await o.sup.query(`SELECT ikinci_onay_veren v, ikinci_onay_isteyen i FROM erisim_talebi WHERE kimlik = $1`, [id])).rows[0]).toEqual({ v: o.K.ygmy, i: o.K.ytid });
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND baslik = $2`, [o.K.ytid, `İkinci Onay Verildi · ${id}`])).rows[0].n).toBe(1);
    const u2 = await uygula(id, 'ytid'); expect(u2.statusCode, u2.body).toBe(200); expect(u2.json().izinDogrulandi).toBe(true);
    expect(await atandi('yhdf2')).toBe(true);
    expect((await o.sup.query(`SELECT atayan_ref a, onaylayan_ref n FROM rol_atamasi WHERE erisim_talebi_ref = $1`, [id])).rows[0]).toEqual({ a: o.K.ytid, n: o.K.ytm });
  });

  it('Genel Müdür Yardımcısının reddi değişikliği durdurur', async () => {
    const id = await talep('yhdf3'); await isOnayi(id);
    expect((await uygula(id, 'ytid')).json().ikinciOnay).toBe(true);
    const k = await o.kart('Erişim Talebi İkinci Onay', id);
    expect((await o.karar(k.kimlik, 'ygmy', 'Reddet', 'Kapsam geniş')).statusCode).toBe(200);
    expect(await asama(id)).toBe('Reddedildi');
    expect((await uygula(id, 'ytid')).statusCode).toBe(409);
    expect((await uygula(id, 'ybim')).statusCode).toBe(409); // asıl görevli de reddedilen talebi uygulayamaz
    expect(await atandi('yhdf3')).toBe(false);
    expect((await o.sup.query(`SELECT durum FROM is_karti WHERE tur = 'Erişim Talebi Uygulama' AND nesne_kimligi = $1`, [id])).rows[0].durum).toBe('Reddedildi');
  });

  it('iş onayını Genel Müdür Yardımcısı verdiyse ikinci onay CEO\'ya çıkar (aynı kişi iki kez onaylamaz)', async () => {
    const id = await talep('yhdf3', 'Teknik ve Operasyon Direktörü'); await isOnayi(id, 'ygmy');
    expect((await uygula(id, 'ytid')).json().ikinciOnay).toBe(true);
    expect((await o.kart('Erişim Talebi İkinci Onay', id)).zincir).toEqual([await rol('CEO')]);
  });

  it('Bilgi İşlem Uzmanı rolünü ikiz görevle yürüten Ticari İşler Direktörü de ikinci onaya gönderir', async () => {
    await o.sup.query(`INSERT INTO rol_atamasi (kullanici_ref, rol_ref, atama_turu, bagli_roller) VALUES ($1, $2, 'İkiz Görev', ARRAY[]::text[])`, [o.K.ytid2, await rol('Bilgi İşlem Uzmanı')]);
    expect(await yetkiIkinciOnayGmyde(o.db, o.K.ytid2!)).toBe(true);
  });

  it('yetki matrisi değişikliği: Bilgi İşlem Uzmanının talebinde son onay Ticari İşler Direktörü, vekilin talebinde Genel Müdür Yardımcısı', async () => {
    const T = { rol: 'Teknik Uzman', izin: 'firma.kayit', islem: 'Ekle', risk: 'Orta', gerekce: 'Sahada firma belgesi yükleme' };
    const a = await o.ist('POST', '/api/yetki-matrisi/talep', await o.gir('ybim'), T); expect(a.statusCode, a.body).toBe(200);
    expect((await o.kart('Yetki Matrisi Değişikliği', a.json().kimlik)).zincir.at(-1)).toBe(await rol('Ticari İşler Direktörü'));
    await o.sup.query(`UPDATE yetki_matrisi_talebi SET durum = 'Reddedildi' WHERE kimlik = $1`, [a.json().kimlik]);
    const b = await o.ist('POST', '/api/yetki-matrisi/talep', await o.gir('ytid'), T); expect(b.statusCode, b.body).toBe(200);
    expect((await o.kart('Yetki Matrisi Değişikliği', b.json().kimlik)).zincir.at(-1)).toBe(await rol('Genel Müdür Yardımcısı'));
  });
});
