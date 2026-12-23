import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KOK } from '../src/ayarlar.js';
import { disNumara } from '../src/sure.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT14-3: tedarik sipariş numarası tek biçimdedir (SP-YYYY-NNNNN, YG-298). Göç 0659 eski LGM-...-SPnn biçimli deneme satırlarını bu biçime getirir;
// basılmış (PDF) veya gönderilmiş numarayı değiştirmez; bildirim ve iş kartı başlıkları yeni numarayı taşır; yeniden çalıştırma bir şey değiştirmez.
const GOC = readFileSync(join(KOK, 'veritabani', 'gocler', '0659_tedarik_siparis_no_bicimi.sql'), 'utf8');
const KADRO = { ds: 'Dosya Sorumlusu', tso: 'Tedarik Uzmanı' };
let o: Ortam; let ted: string;
beforeAll(async () => {
  o = await ortamKur('yatonet360_test_tedarik_siparis_no', KADRO);
  ted = (await o.sup.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, kayit_rolu, olusturan_ref) VALUES ($1,'Numara Tedarikçi','Tedarikçi',$2) RETURNING kimlik`, [`S-SPN${Date.now()}`, o.K.ds])).rows[0].kimlik;
}, 120_000);
afterAll(async () => { await o.kapat(); });

const siparis = async (no: string) => {
  const d = await o.dosyaAc();
  return (await o.sup.query(`INSERT INTO tedarik_siparisi (siparis_no, dosya_ref, kurulus_ref, tedarikci_teklif_ref, nihai_kullanim_yeri, kdv_haric_eur, kdv_eur, toplam_eur, teslim_tarihi, teslim_yeri, kabul_olcutu, secim_gerekcesi, statu, hazirlayan_ref) VALUES ($1,$2,$3,'T','K',80,16,96,'2027-01-20','Marina','Ö','G','Verildi',$4) RETURNING kimlik`, [no, d.kimlik, ted, o.K.tso])).rows[0].kimlik as string;
};
const no = async (id: string) => (await o.sup.query(`SELECT siparis_no FROM tedarik_siparisi WHERE kimlik = $1`, [id])).rows[0].siparis_no as string;

describe('tedarik sipariş numarası tek biçim (DNT14-3, göç 0659)', () => {
  it('kod SP-YYYY-NNNNN üretir', async () => {
    expect(await disNumara(o.db, 'SP')).toMatch(/^SP-\d{4}-\d{5}$/);
  });
  it('eski biçimli deneme satırı yeni biçime geçer, bildirim ve kart başlığı yenilenir; basılan ve gönderilen numara kalır; ikinci çalıştırma bir şey değiştirmez', async () => {
    const r = Date.now() % 10000; const eski = (n: number) => `LGM-2026-11-${String((r + n) % 10000).padStart(4, '0')}-SP09`;
    const a = await siparis(eski(1)); const b = await siparis(eski(2)); const c = await siparis(eski(3)); const y = await siparis(await disNumara(o.db, 'SP'));
    await o.sup.query(`INSERT INTO bildirim (kullanici_ref, baslik, ozet, olay_anahtari) VALUES ($1,$2,'Ö',$3)`, [o.K.tso, `${eski(1)} · Sevk Edildi`, `sevk:${a}:İ9`]);
    await o.sup.query(`INSERT INTO bildirim (kullanici_ref, baslik, ozet, olay_anahtari) VALUES ($1,$2,'Ö',$3)`, [o.K.tso, `${eski(1)} · Başka Kayıt`, `baska:${Date.now()}`]); // başka kayda ait bildirim değişmez
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('Tedarik Gecikmesi','islem',$1,'Sipariş',$2,$3)`, [`${eski(1)} · Teslim 7 Gün Aştı`, a, o.K.tso]);
    await o.sup.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, belge_tarihi, olusturan_ref) VALUES ($1,'Tedarik Siparişi','Gizli','Dosya',$2,'Sistem',current_date,$3)`, [`${eski(2)}.pdf`, (await o.sup.query(`SELECT dosya_ref FROM tedarik_siparisi WHERE kimlik = $1`, [b])).rows[0].dosya_ref, o.K.ds]);
    await o.sup.query(`INSERT INTO gonderim (olay_anahtari, kanal, hedef, konu, metin, plan_zamani) VALUES ($1,'E-posta','t@ornek.com',$2,'M',now())`, [`siparis-pdf:${c}`, `Tedarik Siparişi: ${eski(3)}`]);
    const yOnce = await no(y);
    await o.sup.query(GOC);
    const yeniA = await no(a);
    expect(yeniA).toMatch(/^SP-\d{4}-\d{5}$/);
    expect(await no(b)).toBe(eski(2)); // PDF'i basılmış
    expect(await no(c)).toBe(eski(3)); // e-postayla gönderilmiş
    expect(await no(y)).toBe(yOnce); // zaten yeni biçimde
    expect((await o.sup.query(`SELECT baslik FROM bildirim WHERE olay_anahtari = $1`, [`sevk:${a}:İ9`])).rows[0].baslik).toBe(`${yeniA} · Sevk Edildi`);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE baslik = $1`, [`${eski(1)} · Başka Kayıt`])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT baslik FROM is_karti WHERE nesne_kimligi = $1`, [a])).rows[0].baslik).toBe(`${yeniA} · Teslim 7 Gün Aştı`);
    expect((await o.sup.query(`SELECT degisen FROM kayit_degisikligi WHERE tablo = 'tedarik_siparisi' AND nesne = $1 AND aktor = 'göç 0659'`, [a])).rows[0].degisen).toEqual({ siparis_no: { eski: eski(1), yeni: yeniA } });
    // Sayaç ilerler: sonraki kod numarası göçün verdiği numarayla çakışmaz.
    expect(await disNumara(o.db, 'SP')).not.toBe(yeniA);
    const sayac = (await o.sup.query(`SELECT son FROM numara_sayaci WHERE anahtar LIKE 'dis:SP:%' ORDER BY anahtar DESC LIMIT 1`)).rows[0].son;
    await o.sup.query(GOC);
    expect(await no(a)).toBe(yeniA);
    expect((await o.sup.query(`SELECT son FROM numara_sayaci WHERE anahtar LIKE 'dis:SP:%' ORDER BY anahtar DESC LIMIT 1`)).rows[0].son).toBe(sayac);
    expect((await o.sup.query(`SELECT count(*)::int n FROM kayit_degisikligi WHERE tablo = 'tedarik_siparisi' AND nesne = $1 AND aktor = 'göç 0659'`, [a])).rows[0].n).toBe(1);
  });
});
