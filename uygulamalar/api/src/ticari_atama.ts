import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { dosyaAlanYaz } from './dosya_arayuz.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

const TICARI = 'Muhasebe ve Finans Uzmanı'; const YONETICI = 'Ticari İşler Direktörü'; // R01: birden çok uzmanda dosya ataması bağlı Direktördedir
const KART = 'Muhasebe ve Finans Uzmanı Ataması';

/** YG-1600: keşif iş emri açılınca dosya Muhasebe ve Finans Uzmanının Atama Bekleyenler listesine düşer. */
export async function ticariAtamaAc(c: PoolClient, dosya: string): Promise<void> {
  const d = (await c.query(`SELECT dosya_no, ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.ticari_sorumlu_ref) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = $2 AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [dosya, KART])).rowCount) return;
  await kartAc(c, { tur: KART, kategori: 'gorev', baslik: `${d.dosya_no} · Muhasebe ve Finans Uzmanı Ataması`, ozet: 'Keşif iş emri açıldı; Atama Bekleyenler listesinden Muhasebe ve Finans Uzmanı seçiniz.', sahipRol: await rolId(c, YONETICI), nesneTuru: 'Dosya', nesneKimligi: dosya });
}

/**
 * F2b (CEO 26.12.2026): keşif iş emri onaylanınca (mali limit 0 ise onaysız oluşunca) dosyaya Muhasebe ve Finans Uzmanı atanmamışsa program atar.
 * Kural R01 rol kartındaki CEO kararıdır (27.10.2026): birden fazla Muhasebe ve Finans Uzmanı görevdeyse atama YATONET 360'ın önerisiyle Ticari İşler
 * Direktörünce yapılır ve izinli kişiye atama yapılmaz. Bu yüzden yalnız görevde (izinli, raporlu veya ayrılmış olmayan) tek uzman varsa kendiliğinden atanır;
 * birden çok uzman veya hiç uygun uzman yoksa "Muhasebe ve Finans Uzmanı Ataması" kartı açık kalır ve Direktör atar. Önizleme hesabı sayılmaz.
 */
export async function ticariSorumluKendiliginden(c: PoolClient, dosya: string): Promise<string | null> {
  const d = (await c.query(`SELECT dosya_no, ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d || d.ticari_sorumlu_ref) return d?.ticari_sorumlu_ref ?? null;
  const l = (await c.query(`SELECT DISTINCT a.kullanici_ref k FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref LEFT JOIN personel_karti p ON p.kullanici_ref = h.kimlik
      WHERE a.atama_durumu = 'Aktif' AND x.rol_adi = $1 AND h.hesap_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND coalesce(p.personel_durumu, 'Görevde') NOT IN ('İzinli', 'Raporlu', 'Ayrılıyor', 'Ayrıldı')`, [TICARI])).rows.map((r) => r.k as string);
  if (l.length !== 1) return null;
  const k = l[0]!;
  await dosyaAlanYaz(c, dosya, { ticari_sorumlu_ref: k });
  await kartKapat(c, KART, dosya);
  await bildir(c, { olay: `ticari-atama:${dosya}:${k}`, kullanicilar: [k], baslik: `${d.dosya_no} · Muhasebe ve Finans Uzmanı Olarak Atandınız` });
  await izYaz(c, { eylem: 'Muhasebe ve Finans Uzmanı Kendiliğinden Atandı', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { kullanici: k }, gerekce: 'Görevde tek Muhasebe ve Finans Uzmanı bulunduğundan atama program tarafından yapıldı (F2b).', sonuc: 'Başarılı' });
  return k;
}

export function ticariAtamaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2 LIMIT 1`, [k, r])).rowCount);
  // YG-1610: adaylar açık dosya sayısı ve izin durumuyla listelenir.
  const adaylar = async () => (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad, (SELECT count(*)::int FROM dosya d WHERE d.ticari_sorumlu_ref = h.kimlik AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')) acik_dosya, p.personel_durumu FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref LEFT JOIN personel_karti p ON p.kullanici_ref = h.kimlik WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND x.rol_adi = $1 ORDER BY h.ad_soyad`, [TICARI])).rows as { kimlik: string; ad_soyad: string; acik_dosya: number; personel_durumu: string | null }[];

  s.get('/ticari-atama', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, YONETICI))) return yok(y);
    const bekleyenler = (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, k.olusturma_zamani FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi JOIN yat y ON y.kimlik = d.yat_ref WHERE k.tur = $1 AND k.durum = 'Bekliyor' ORDER BY k.olusturma_zamani`, [KART])).rows;
    return { bekleyenler, adaylar: await adaylar() };
  });

  s.post('/dosya/:id/ticari-sorumlu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kullanici?: string };
    if (!UUID.test(id) || !(await rolVar(o.kullanici, YONETICI))) return yok(y);
    const d = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (!d) return yok(y);
    if (!g.kullanici || !(await rolVar(g.kullanici, TICARI))) return y.code(400).send({ hata: 'Muhasebe ve Finans Uzmanı rolündeki bir personeli seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await dosyaAlanYaz(c, id, { ticari_sorumlu_ref: g.kullanici });
      await kartKapat(c, KART, id);
      await bildir(c, { olay: `ticari-atama:${id}:${g.kullanici}`, kullanicilar: [g.kullanici], baslik: `${d.dosya_no} · Muhasebe ve Finans Uzmanı Olarak Atandınız` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Muhasebe ve Finans Uzmanı Atandı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { kullanici: g.kullanici }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
    return { tamam: true };
  });
}
