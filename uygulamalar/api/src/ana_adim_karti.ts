import type { Pool, PoolClient } from 'pg';
import { rolId } from './ihbar.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { rolSahipleri } from './makam.js';

type Db = Pool | PoolClient;

/**
 * K32 (CEO 01.01.2027; U1-062, U1-077, U1-084): hasar dosyasının altı ana adımından kartı olmayan üçü için Bugün kartı. Kart, adımın yapılabildiği an açılır ve
 * adım yapılınca kapanır; ekran kartla doğrudan işin yerine gider. Kayıt durumundan hesaplanır (tekrar çağrılması güvenlidir):
 * - Teknik Kabul (ana adım 4): onarım işi tamamlandı, hakedişi doğrulandı (ya da bedelsiz iş) ve teknik kabul verilmedi → dosyanın Teknik Uzmanına.
 * - Fatura ve Tahsilat (ana adım 5): proforma muhasebeciye iletildi, tahsilat tamamlanmadı → dosyanın Muhasebe ve Finans Uzmanına.
 * - Firma Ödemesi (ana adım 6): ödeme talimatı onaylı, ödenmedi → talimatı hazırlayan, onaylayan ve teknik kabulü veren dışındaki Muhasebe ve Finans Uzmanına.
 */
export async function anaAdimKartlari(c: Db, dosya: string | null | undefined): Promise<void> {
  if (!dosya) return;
  const d = (await c.query(`SELECT kimlik, dosya_no, oncelik, ticari_sorumlu_ref FROM dosya WHERE kimlik = $1 AND hizmet_turu = 'Hasar onarımı'`, [dosya])).rows[0];
  if (!d) return;
  const oncelik = d.oncelik === 'Kritik' ? 'Kritik' : 'Normal';
  const acik = async (tur: string, nesne: string) => Boolean((await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor'`, [tur, nesne])).rowCount);

  // Ana adım 4: Teknik Kabul
  for (const e of (await c.query(`SELECT e.kimlik, e.is_emri_no, e.statu, e.teknik_kabul_sonucu, coalesce(e.firma_bedeli_eur, 0)::float8 bedel,
      EXISTS (SELECT 1 FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu IN ('Doğrulandı', 'Ödeme Talimatında', 'Ödendi')) dogrulandi
      FROM is_emri e WHERE e.dosya_ref = $1 AND e.is_emri_turu IN ('ON', 'EK', 'GR')`, [dosya])).rows) {
    const gerek = e.statu === 'Tamamlandı' && !e.teknik_kabul_sonucu && (e.dogrulandi || e.bedel === 0);
    if (gerek && !(await acik('Teknik Kabul', e.kimlik))) {
      const tu = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL ORDER BY (rol = 'Teknik Uzman') DESC LIMIT 1`, [dosya])).rows[0]?.kullanici_ref as string | undefined;
      await kartAc(c, { tur: 'Teknik Kabul', kategori: 'islem', baslik: `${d.dosya_no} · Teknik Kabul (${e.is_emri_no})`, ozet: 'Onarım tamamlandı ve hakediş doğrulandı. Teknik Kabul ekranında kontrol listesini ve kalite planı kanıtlarını tamamlayıp Teknik Kabul Ver deyiniz.', oncelik, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, ...(tu ? { sahipKullanici: tu } : { sahipRol: await rolId(c, 'Teknik Uzman') }) });
    }
    if (!gerek) await kartlariKapat(c, { tur: 'Teknik Kabul', nesne: e.kimlik, durum: ['Bekliyor'] });
  }

  // Ana adım 5: Fatura ve Tahsilat
  for (const f of (await c.query(`SELECT kimlik, proforma_no, durum FROM musteri_faturasi WHERE dosya_ref = $1`, [dosya])).rows) {
    const gerek = ['Muhasebeye İletildi', 'Faturalandı', 'Kısmi Tahsil'].includes(f.durum);
    // UYM-1 (CEO 02.01.2027, karar 118): fatura düzenleme süresi (MUM-009) ayrı Uyum Görevi kartı açmaz; bu kartın özetinde ve süresinde izlenir.
    const uy = (await c.query(`SELECT son_tarih::text son FROM uyum_gorevi WHERE nesne_turu = 'Dosya' AND nesne = $1 AND mum_no = 'MUM-009' AND durum = 'Açık' ORDER BY son_tarih LIMIT 1`, [dosya])).rows[0]?.son as string | undefined;
    const uyOzet = uy ? ` Yasal fatura düzenleme süresi (VUK md. 231/5): son gün ${uy.split('-').reverse().join('.')}; fatura PDF'i e-Fatura/e-Arşiv kanıtı olarak kaydedilir.` : '';
    const uySon = uy ? new Date(`${uy}T23:59:00+03:00`) : undefined;
    if (gerek && uy && f.durum === 'Muhasebeye İletildi' && await acik('Fatura ve Tahsilat', f.kimlik)) await c.query(`UPDATE is_karti SET son_zaman = $2, ozet = left(regexp_replace(ozet, ' Yasal fatura düzenleme süresi.*$', '') || $3, 1000) WHERE tur = 'Fatura ve Tahsilat' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [f.kimlik, uySon, uyOzet]);
    if (gerek && !(await acik('Fatura ve Tahsilat', f.kimlik))) {
      await kartAc(c, { tur: 'Fatura ve Tahsilat', kategori: 'islem', baslik: `${d.dosya_no} · Fatura ve Tahsilat (${f.proforma_no})`, ozet: `Proforma muhasebeciye iletildi. Muhasebecinin kestiği faturanın bilgisini ve gelen tahsilatı Ödeme ve Fatura bölümünde kaydediniz.${f.durum === 'Muhasebeye İletildi' ? uyOzet : ''}`, ...(uySon && f.durum === 'Muhasebeye İletildi' ? { sonZaman: uySon } : {}), oncelik, nesneTuru: 'Fatura', nesneKimligi: f.kimlik, ...(d.ticari_sorumlu_ref ? { sahipKullanici: d.ticari_sorumlu_ref } : { sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı') }) });
    }
    if (!gerek) await kartlariKapat(c, { tur: 'Fatura ve Tahsilat', nesne: f.kimlik, durum: ['Bekliyor'] });
  }

  // Ana adım 6: Ödendi Olarak Kaydet (görev ayrılığı: hazırlayan, onaylayan ve teknik kabulü veren ödemeyi kaydedemez)
  for (const t of (await c.query(`SELECT t.kimlik, t.durum, t.hazirlayan_ref, h.hakedis_no, e.teknik_kabul_eden_ref,
      (SELECT array_agg(DISTINCT a.yapan_ref) FROM is_karti k JOIN is_karti_adim a ON a.is_ref = k.kimlik WHERE k.nesne_kimligi = t.kimlik::text AND k.tur IN ('Firma Ödeme Talimatı', 'Acil Ödeme İstisnası')) onaylayanlar
      FROM odeme_talimati t JOIN hakedis h ON h.kimlik = t.hakedis_ref LEFT JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE h.dosya_ref = $1`, [dosya])).rows) {
    const gerek = t.durum === 'Onaylandı';
    if (gerek && !(await acik('Firma Ödemesi', t.kimlik))) {
      const disi = new Set<string>([t.hazirlayan_ref, t.teknik_kabul_eden_ref, ...((t.onaylayanlar ?? []) as string[])].filter(Boolean));
      const mfu = await rolId(c, 'Muhasebe ve Finans Uzmanı');
      const kisi = (await rolSahipleri(c, mfu)).find((k) => !disi.has(k));
      await kartAc(c, { tur: 'Firma Ödemesi', kategori: 'islem', baslik: `${d.dosya_no} · Firma Ödemesi (${t.hakedis_no})`, ozet: 'Ödeme talimatı onaylandı. Ödeme planı tarihi gelince bankada ödeyip Muhasebe ve Finans > Ödeme Hazırlığı ekranında Ödendi Olarak Kaydet deyiniz.', oncelik, nesneTuru: 'Ödeme Talimatı', nesneKimligi: t.kimlik, ...(kisi ? { sahipKullanici: kisi } : { sahipRol: mfu }) });
    }
    if (!gerek) await kartlariKapat(c, { tur: 'Firma Ödemesi', nesne: t.kimlik, durum: ['Bekliyor'] });
  }
}
