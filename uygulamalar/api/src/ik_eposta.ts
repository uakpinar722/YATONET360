import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { istanbulBugun } from './yat.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

type Db = Pool | PoolClient;
const BIU = 'Bilgi İşlem Uzmanı'; const TID = 'Ticari İşler Direktörü';
const EPOSTA = { test: (x: string) => epostaGecerli(x) }; /* EPS-1: ortak doğrulayıcı */ const NUMARALI = /^lgm\d+@[^\s@]+\.[^\s@]+$/i; const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const UUIDV = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * YG-3045 (ORG R01 e-posta, CEO 19.12.2026; KAT-4, CEO 21.12.2026): kurumsal e-posta hesapları numaralı açılır (lgm1@ …); kullanan personele ad.soyad@ takma adı ve
 * görünen ad atanır, gönderim takma addan yapılır; ayrılınca takma ad kaldırılır, hesap yeni kişiye geçer. Devirden önce kutu arşivlenip boşaltılır (teyit zorunlu).
 * Hesap–kişi atama geçmişi başlangıç ve bitişiyle tutulur; bir hesabın bir tarihteki kaydı kişiye bağlanır. Atamayı Bilgi İşlem Uzmanı yapar, Ticari İşler Direktörü görür.
 */

/** Kişinin Aktif atamasındaki numaralı hesap ve iş e-postası (takma ad); kişi kartında ve hesap kapanış görevinde kullanılır. */
export async function isEpostasi(db: Db, kisi: string): Promise<{ hesap: string; takma_ad: string } | null> {
  return (await db.query(`SELECT hesap, takma_ad FROM eposta_hesap_atamasi WHERE personel_ref = $1 AND durum = 'Aktif'`, [kisi])).rows[0] ?? null;
}

export function ikEpostaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const roller = async (k: string) => (await b.db.query(`SELECT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2)`, [k, [BIU, TID]])).rows.map((r) => r.rol_adi as string);
  const SATIR = `SELECT e.kimlik, e.hesap, e.takma_ad, e.gorunen_ad, e.baslangic::text, e.bitis::text, e.durum, e.arsiv_teyidi_zamani, h.ad_soyad FROM eposta_hesap_atamasi e JOIN kullanici_hesabi h ON h.kimlik = e.personel_ref`;

  s.get('/eposta-hesabi', oturumlu, async (i, y) => {
    const r = await roller(i.oturum!.kullanici); if (!r.length) return yok(y);
    const yonetir = r.includes(BIU);
    return {
      yonetir,
      aktif: (await b.db.query(`${SATIR} WHERE e.durum = 'Aktif' ORDER BY lower(e.hesap)`)).rows,
      gecmis: (await b.db.query(`${SATIR} WHERE e.durum = 'Sona Erdi' ORDER BY e.bitis DESC, lower(e.hesap) LIMIT 200`)).rows,
      personeller: yonetir ? (await b.db.query(`SELECT h.kimlik, h.ad_soyad FROM kullanici_hesabi h WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' AND ${onizlemeDegil('h.kimlik')} AND NOT EXISTS (SELECT 1 FROM eposta_hesap_atamasi e WHERE e.personel_ref = h.kimlik AND e.durum = 'Aktif') ORDER BY h.ad_soyad`)).rows : [],
    };
  });

  // Kayıt izi: numaralı hesabın verilen tarihte kimde olduğu (başlangıç ve bitiş dahil).
  s.get('/eposta-hesabi/kim', oturumlu, async (i, y) => {
    if (!(await roller(i.oturum!.kullanici)).length) return yok(y);
    const q = i.query as { hesap?: string; tarih?: string }; const hesap = String(q.hesap ?? '').trim(); const tarih = String(q.tarih ?? '');
    if (!NUMARALI.test(hesap) || !TARIH.test(tarih)) return y.code(400).send({ hata: 'Numaralı hesabı (lgm1@ gibi) ve tarihi giriniz.' });
    return (await b.db.query(`${SATIR} WHERE lower(e.hesap) = lower($1) AND e.baslangic <= $2::date AND (e.bitis IS NULL OR e.bitis >= $2::date) ORDER BY e.baslangic`, [hesap, tarih])).rows;
  });

  s.post('/eposta-hesabi', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await roller(o.kullanici)).includes(BIU)) return y.code(403).send({ hata: 'E-posta hesabını Bilgi İşlem Uzmanı atar.' });
    const g = (i.body ?? {}) as { hesap?: string; personel?: string; takmaAd?: string; gorunenAd?: string; baslangic?: string };
    const hesap = String(g.hesap ?? '').trim().toLowerCase(); const takma = String(g.takmaAd ?? '').trim().toLowerCase(); const ad = String(g.gorunenAd ?? '').trim();
    const bas = g.baslangic || istanbulBugun();
    if (!NUMARALI.test(hesap)) return y.code(400).send({ hata: 'Hesap numaralı olmalıdır (lgm1@ gibi).' });
    if (!EPOSTA.test(takma) || NUMARALI.test(takma)) return y.code(400).send({ hata: 'Takma adı ad.soyad@ biçiminde giriniz.' });
    if (!ad) return y.code(400).send({ hata: 'Görünen adı giriniz.' });
    if (!TARIH.test(bas)) return y.code(400).send({ hata: 'Başlangıç tarihini seçiniz.' });
    if (typeof g.personel !== 'string' || !(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif'`, [g.personel])).rowCount) return y.code(400).send({ hata: 'Personeli seçiniz.' });
    if ((await b.db.query(`SELECT 1 FROM eposta_hesap_atamasi WHERE lower(hesap) = $1 AND durum = 'Aktif'`, [hesap])).rowCount) return y.code(409).send({ hata: 'Bu hesap başka bir personelde kullanımdadır; önce kutuyu arşivleyip boşaltarak atamayı sonlandırınız.' });
    if ((await b.db.query(`SELECT 1 FROM eposta_hesap_atamasi WHERE personel_ref = $1 AND durum = 'Aktif'`, [g.personel])).rowCount) return y.code(409).send({ hata: 'Personelin kullandığı bir hesap vardır; her personel bir numaralı hesap kullanır.' });
    if ((await b.db.query(`SELECT 1 FROM eposta_hesap_atamasi WHERE lower(takma_ad) = $1 AND durum = 'Aktif'`, [takma])).rowCount) return y.code(409).send({ hata: 'Bu takma ad başka bir hesapta kullanımdadır.' });
    if ((await b.db.query(`SELECT 1 FROM eposta_hesap_atamasi WHERE lower(hesap) = $1 AND bitis >= $2::date`, [hesap, bas])).rowCount) return y.code(409).send({ hata: 'Başlangıç tarihi, hesabın önceki atamasının bitişinden sonra olmalıdır.' });
    const r = (await b.db.query(`INSERT INTO eposta_hesap_atamasi (hesap, personel_ref, takma_ad, gorunen_ad, baslangic, atayan_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [hesap, g.personel, takma, ad, bas, o.kullanici])).rows[0].kimlik as string;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Hesabı Atandı', nesneTuru: 'E-posta Hesabı', nesneKimligi: r, yeni: { hesap, takmaAd: takma, baslangic: bas }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r };
  });

  // Ayrılış veya devirde: kutu arşivlenip boşaltıldığı teyit edilir, takma ad kaldırılır, atama biter; hesap yeni kişiye atanabilir.
  s.post('/eposta-hesabi/:id/sonlandir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; if (!UUIDV.test(id)) return yok(y);
    if (!(await roller(o.kullanici)).includes(BIU)) return y.code(403).send({ hata: 'Atamayı Bilgi İşlem Uzmanı sonlandırır.' });
    const g = (i.body ?? {}) as { arsivTeyidi?: boolean; bitis?: string };
    const a = (await b.db.query(`SELECT hesap, baslangic::text FROM eposta_hesap_atamasi WHERE kimlik = $1 AND durum = 'Aktif'`, [id])).rows[0]; if (!a) return yok(y);
    if (g.arsivTeyidi !== true) return y.code(400).send({ hata: 'Devirden önce kutunun arşivlenip boşaltıldığını ve takma adın kaldırıldığını teyit ediniz.' });
    const bit = g.bitis || istanbulBugun();
    if (!TARIH.test(bit) || bit < a.baslangic) return y.code(400).send({ hata: 'Bitiş tarihi başlangıçtan önce olamaz.' });
    if (!(await b.db.query(`UPDATE eposta_hesap_atamasi SET durum = 'Sona Erdi', bitis = $2, arsiv_teyidi_zamani = now(), bitiren_ref = $3 WHERE kimlik = $1 AND durum = 'Aktif'`, [id, bit, o.kullanici])).rowCount) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Hesabı Ataması Sonlandı', nesneTuru: 'E-posta Hesabı', nesneKimligi: id, yeni: { hesap: a.hesap, bitis: bit, arsivTeyidi: true }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
