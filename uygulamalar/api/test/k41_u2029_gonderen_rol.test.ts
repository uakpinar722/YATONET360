// U2-029 (K41): "İş gitti" satırında sigorta grubundaki hesap rolüne göre yazılır: sigorta şirketine bağlı hesap "Sigorta Şirketi" (şirket adıyla, aynı şirketin
// birden çok kullanıcısı tek satır), bağlı olmayan hesap "Sigorta Eksperi" (T3-219). Önceden grup adı ("Sigorta Şirketi / Eksper") her ikisini de eksper yazıyordu.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k41_u2029', { ds: 'Dosya Sorumlusu' }); });
afterAll(async () => { await o?.kapat(); });

const hesap = async (ad: string) => (await o.sup.query(`INSERT INTO kullanici_hesabi (hesap_turu, kullanici_grubu, ad_soyad, kullanici_adi, e_posta, parola_ozeti, dogrulama_yontemi) VALUES ('Dış Kullanıcı','Sigorta Şirketi / Eksper',$1,$2,$2,'x','SMS kodu') RETURNING kimlik`, [ad, `${ad.replace(/\s/g, '').toLowerCase()}@deneme.yatonet.local`])).rows[0].kimlik as string;

describe('U2-029 İş gitti satırında sigorta rolü', () => {
  it('şirkete bağlı hesap Sigorta Şirketi (tek satır), bağlı olmayan hesap Sigorta Eksperi', async () => {
    const s1 = await hesap('Deneme Sigorta Bir'); const s2 = await hesap('Deneme Sigorta Iki'); const e = await hesap('Deneme Eksper');
    await o.sup.query(`INSERT INTO sigorta_kullanici (kullanici_ref, sigortaci_adi) VALUES ($1, 'Deneme Sigorta AŞ'), ($2, 'Deneme Sigorta AŞ')`, [s1, s2]);
    const { gonderilenler } = await import('../src/is_gonderim.js');
    const l = await gonderilenler(o.db, [], [{ kullanici: s1, baslik: 'Paket Onayı' }, { kullanici: s2, baslik: 'Paket Onayı' }, { kullanici: e, baslik: 'Paket Onayı' }], null);
    expect(l).toEqual([{ rol: 'Sigorta Şirketi', kisi: 'Deneme Sigorta AŞ', baslik: 'Paket Onayı' }, { rol: 'Sigorta Eksperi', kisi: 'Deneme Eksper', baslik: 'Paket Onayı' }]);
  });
});
