import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { R2 } from './para.js';
import { istanbulBugun } from './yat.js';
import { rolSahipleri } from './makam.js';
import { rolId } from './ihbar.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/** ONM-1 (CEO 14.12.2026): Ön Muhasebe'de kayıt girişini Muhasebe ve Finans Uzmanı (veya etkin vekili) yapar; CEO, GMY ve TİD yalnız izler. */
export const ONM_GIRIS_HATA = 'Ön muhasebe kayıt girişini Muhasebe ve Finans Uzmanı yapar; CEO, Genel Müdür Yardımcısı ve Ticari İşler Direktörü kayıtları izler.';
export const onMuhasebeGirisci = async (db: Pool | PoolClient, k: string) => (await rolSahipleri(db, await rolId(db, 'Muhasebe ve Finans Uzmanı'))).includes(k);

type Db = Pool | PoolClient;

/**
 * YG-917: ön muhasebe aylık mutabakatı. Yalnız CEO, Genel Müdür Yardımcısı, Ticari İşler Direktörü ve Muhasebe ve Finans Uzmanına açıktır;
 * resmî defter değildir. Banka ve kasa hesaplarında sistem bakiyesi hesap hareketlerinden, cari hesaplarda cari türü ve kaydı başına hareketlerden ay sonu itibarıyla
 * hesaplanır; karşı bakiye (ekstre veya cari mutabakat yazısı) girilir, fark varsa sınıflandırılır. Bütçe-gerçekleşme yonetim_takip.ts içindedir.
 */
const ROLLER = ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı'];
export const FARK_SINIFLARI = ['Zamanlama Farkı', 'Kayıt Hatası', 'Banka Masrafı', 'Kur Farkı', 'Diğer'];
const DONEM = /^\d{4}-(0[1-9]|1[0-2])$/;
const aySonu = (donem: string) => { if (!DONEM.test(donem)) throw new Error('Dönem biçimi geçersiz.'); return `(to_date('${donem}', 'YYYY-MM') + interval '1 month')::date`; };

export async function mutabakatListesi(db: Db, donem: string) {
  const son = aySonu(donem);
  const hesaplar = (await db.query(`SELECT hesap_turu, hesap_adi anahtar, hesap_adi ad, coalesce(sum(CASE WHEN yon = 'Giriş' THEN tutar_eur ELSE -tutar_eur END), 0)::float bakiye
    FROM hesap_hareketi WHERE tarih < ${son} AND hesap_turu IN ('Banka', 'Kasa') GROUP BY hesap_turu, hesap_adi
    UNION ALL SELECT 'Cari', cari_turu || ':' || cari_ref, cari_turu || ' · ' || coalesce((SELECT ticari_unvan FROM kurulus WHERE kimlik::text = h.cari_ref), (SELECT tam_unvan FROM sigorta_sirketi WHERE tsb_kodu = h.cari_ref), cari_ref),
      coalesce(sum(CASE WHEN yon = 'Giriş' THEN tutar_eur ELSE -tutar_eur END), 0)::float FROM hesap_hareketi h WHERE tarih < ${son} AND cari_ref IS NOT NULL GROUP BY cari_turu, cari_ref
    ORDER BY 1, 3`)).rows as { hesap_turu: string; anahtar: string; ad: string; bakiye: number }[];
  const kayit = new Map((await db.query(`SELECT * FROM aylik_mutabakat WHERE donem = $1`, [donem])).rows.map((r) => [`${r.hesap_turu}|${r.hesap_anahtari}`, r]));
  return hesaplar.map((h) => { const m = kayit.get(`${h.hesap_turu}|${h.anahtar}`); return { ...h, bakiye: R2(h.bakiye), mutabakat: m ? { karsiBakiye: Number(m.karsi_bakiye), fark: R2(Number(m.karsi_bakiye) - Number(m.sistem_bakiye)), farkSinifi: m.fark_sinifi, aciklama: m.aciklama, zaman: m.tamamlanma_zamani } : null }; });
}

export function onMuhasebeYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2) LIMIT 1`, [k, ROLLER])).rowCount);
  const yasak = (y: FastifyReply) => y.code(403).send({ hata: 'Ön muhasebe kayıtları yalnız CEO, Genel Müdür Yardımcısı, Ticari İşler Direktörü ve Muhasebe ve Finans Uzmanına açıktır.' });

  s.get('/on-muhasebe/mutabakat', oturumlu, async (i, y) => {
    if (!(await yetkili(i.oturum!.kullanici))) return yasak(y);
    const donem = String((i.query as { donem?: string }).donem ?? '');
    if (!DONEM.test(donem)) return y.code(400).send({ hata: 'Dönemi YYYY-AA biçiminde seçiniz.' });
    return { donem, siniflar: FARK_SINIFLARI, hesaplar: await mutabakatListesi(b.db, donem) };
  });

  s.get('/on-muhasebe/yetki', oturumlu, async (i, y) => ((await yetkili(i.oturum!.kullanici)) ? { giris: await onMuhasebeGirisci(b.db, i.oturum!.kullanici) } : yasak(y)));
  s.post('/on-muhasebe/mutabakat', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await yetkili(o.kullanici))) return yasak(y);
    if (!(await onMuhasebeGirisci(b.db, o.kullanici))) return y.code(403).send({ hata: ONM_GIRIS_HATA }); // ONM-1
    const g = (i.body ?? {}) as { donem?: string; hesapTuru?: string; anahtar?: string; karsiBakiye?: number; farkSinifi?: string; aciklama?: string };
    if (!DONEM.test(g.donem ?? '') || !['Banka', 'Kasa', 'Cari'].includes(g.hesapTuru ?? '') || !g.anahtar?.trim() || !Number.isFinite(Number(g.karsiBakiye))) return y.code(400).send({ hata: 'Dönem, hesap ve karşı bakiye zorunludur.' });
    if (new Date(`${g.donem}-01T00:00:00Z`) >= new Date(istanbulBugun().slice(0, 7) + '-01T00:00:00Z')) return y.code(409).send({ hata: 'Mutabakat ay kapandıktan sonra yapılır.' });
    const h = (await mutabakatListesi(b.db, g.donem!)).find((x) => x.hesap_turu === g.hesapTuru && x.anahtar === g.anahtar);
    if (!h) return y.code(400).send({ hata: 'Hesap bu dönemde hareket görmemiştir.' });
    const karsi = R2(Number(g.karsiBakiye));
    if (karsi !== h.bakiye && !FARK_SINIFLARI.includes(g.farkSinifi ?? '')) return y.code(400).send({ hata: `Fark ${R2(karsi - h.bakiye).toFixed(2).replace('.', ',')} EUR; farkın sınıfını seçiniz.` });
    if (karsi !== h.bakiye && g.farkSinifi === 'Diğer' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Diğer sınıfında açıklama zorunludur.' });
    await b.db.query(`INSERT INTO aylik_mutabakat (donem, hesap_turu, hesap_anahtari, sistem_bakiye, karsi_bakiye, fark_sinifi, aciklama, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (donem, hesap_turu, hesap_anahtari) DO UPDATE SET sistem_bakiye = EXCLUDED.sistem_bakiye, karsi_bakiye = EXCLUDED.karsi_bakiye, fark_sinifi = EXCLUDED.fark_sinifi, aciklama = EXCLUDED.aciklama, hazirlayan_ref = EXCLUDED.hazirlayan_ref, tamamlanma_zamani = now()`,
      [g.donem, g.hesapTuru, g.anahtar, h.bakiye, karsi, karsi === h.bakiye ? null : g.farkSinifi, g.aciklama?.trim() || null, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Aylık Mutabakat', nesneTuru: 'aylik_mutabakat', nesneKimligi: `${g.donem}|${g.hesapTuru}|${g.anahtar}`.slice(0, 200), yeni: { sistem: h.bakiye, karsi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { fark: R2(karsi - h.bakiye) };
  });

}
