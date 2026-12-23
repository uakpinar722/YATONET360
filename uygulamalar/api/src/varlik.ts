import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { sayac } from './sure.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';

const YETKILI = ['İdari İşler Uzmanı'];
const BTM = 'Bilgi İşlem Uzmanı';

/**
 * YG-499, YG-1200: kurumsal cihaz zimmeti varlık kaydındadır; cihaz MDM'ye kaydedilince MDM kimliği varlığa yazılır. Uzaktan kilitleme ve silme komutu
 * MDM_KOMUT_ADRESI'ne (MDM_ANAHTARI Authorization başlığı; MDM_KOMUT_SABLONU {{cihaz}}, {{komut}}, {{referans}}; komut adları MDM_KOMUT_KILITLE / MDM_KOMUT_SIL,
 * varsayılan lock / wipe) gider ve her komut kaydedilir. Kilitlemeyi Bilgi İşlem Uzmanı veya İdari İşler Uzmanı, silmeyi yalnız Bilgi İşlem Uzmanı verir.
 */
export const MDM_VARSAYILAN = '{"cihaz":"{{cihaz}}","komut":"{{komut}}","referans":"{{referans}}"}';
export async function mdmKomutGonder(db: Pool | PoolClient, varlik: string, komut: 'Kilitle' | 'Sil', gerekce: string, aktor: string, getir?: import('./sms.js').Getirici): Promise<'Gönderildi' | 'Hata'> {
  const e = (await import('./ayarlar.js')).ortamOku();
  if (!e.MDM_KOMUT_ADRESI) throw Object.assign(new Error('MDM bağlantısı tanımlı değildir.'), { statusCode: 409 });
  const v = (await db.query(`SELECT mdm_kimligi FROM varlik WHERE kimlik = $1 AND tur IN ('Cihaz', 'Demirbaş ve Cihaz')`, [varlik])).rows[0];
  if (!v?.mdm_kimligi) throw Object.assign(new Error('Cihazın MDM kimliği kayıtlı değildir.'), { statusCode: 409 });
  const { jsonSablonDoldur, saglayiciyaGonder } = await import('./sms.js');
  let sonuc: 'Gönderildi' | 'Hata' = 'Gönderildi'; let hata: string | null = null;
  const k = (await db.query(`SELECT gen_random_uuid() k`)).rows[0].k as string;
  try {
    if (!/^https:\/\//.test(e.MDM_KOMUT_ADRESI) && process.env.YATONET_ORTAM === 'uretim') throw new Error('MDM_KOMUT_ADRESI HTTPS olmalıdır.');
    await saglayiciyaGonder(getir ?? (fetch as unknown as import('./sms.js').Getirici), e.MDM_KOMUT_ADRESI, e.MDM_ANAHTARI, jsonSablonDoldur(e.MDM_KOMUT_SABLONU || MDM_VARSAYILAN, { cihaz: v.mdm_kimligi, komut: komut === 'Kilitle' ? e.MDM_KOMUT_KILITLE || 'lock' : e.MDM_KOMUT_SIL || 'wipe', referans: k }), 'MDM');
  } catch (x) { sonuc = 'Hata'; hata = String((x as Error).message ?? x).slice(0, 300); }
  await db.query(`INSERT INTO varlik_mdm_komutu (kimlik, varlik_ref, komut, gerekce, sonuc, hata, veren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [k, varlik, komut, gerekce, sonuc, hata, aktor]);
  return sonuc;
}

/** YG-1618: varlık (demirbaş ve cihaz) LGM-VR-NNNNN; yıl içermez, boşluksuz ve tekil; zimmet teslim ve iadeleri bu numaraya bağlı hareket olarak tutulur. */
/** YG-245, YG-1481: nöbet devrinde cihazın zimmeti devredenden devralana geçer (iade + teslim hareketi; devralanın onayı fiziksel teslim alındıdır). */
export async function zimmetDevret(c: PoolClient, varlik: string, devreden: string, devralan: string): Promise<boolean> {
  const z = (await c.query(`SELECT z.kimlik, v.ad, v.seri_no FROM personel_zimmet z JOIN varlik v ON v.kimlik = z.varlik_ref WHERE z.varlik_ref = $1 AND z.personel_ref = $2 AND z.iade_zamani IS NULL FOR UPDATE`, [varlik, devreden])).rows[0];
  if (!z) return false;
  await c.query(`UPDATE personel_zimmet SET iade_zamani = now(), iade_alan_ref = $2 WHERE kimlik = $1`, [z.kimlik, devralan]);
  await c.query(`INSERT INTO varlik_hareketi (varlik_ref, tur, personel_ref, zimmet_ref, yapan_ref) VALUES ($1,'İade',$2,$3,$4)`, [varlik, devreden, z.kimlik, devralan]);
  const y = (await c.query(`INSERT INTO personel_zimmet (personel_ref, ekipman, seri_no, teslim_tarihi, varlik_ref) VALUES ($1,$2,$3,(now() AT TIME ZONE 'Europe/Istanbul')::date,$4) RETURNING kimlik`, [devralan, z.ad, z.seri_no, varlik])).rows[0].kimlik;
  await c.query(`INSERT INTO varlik_hareketi (varlik_ref, tur, personel_ref, zimmet_ref, yapan_ref) VALUES ($1,'Teslim',$2,$3,$4)`, [varlik, devralan, y, devralan]);
  return true;
}

/** Kişinin zimmetindeki cihazlar (nöbet devrinde seçilir). */
export const zimmettekiCihazlar = async (db: Pool | PoolClient, kisi: string) => (await db.query(`SELECT v.kimlik, v.varlik_no, v.ad FROM personel_zimmet z JOIN varlik v ON v.kimlik = z.varlik_ref WHERE z.personel_ref = $1 AND z.iade_zamani IS NULL AND v.tur = 'Cihaz' ORDER BY v.varlik_no`, [kisi])).rows as { kimlik: string; varlik_no: string; ad: string }[];

export function varlikYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, YETKILI])).rowCount);

  const rolde = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);
  s.post('/varlik/:id/mdm-kimligi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { mdmKimligi?: string };
    if (!UUID.test(id) || !(await rolde(o.kullanici, [...YETKILI, BTM]))) return yok(y);
    const m = g.mdmKimligi?.trim() || null; if (m && m.length > 100) return y.code(400).send({ hata: 'MDM kimliği en çok 100 karakterdir.' });
    if (!(await b.db.query(`UPDATE varlik SET mdm_kimligi = $2 WHERE kimlik = $1 AND tur IN ('Cihaz', 'Demirbaş ve Cihaz')`, [id, m])).rowCount) return y.code(409).send({ hata: 'MDM kimliği yalnız cihaza yazılır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'MDM Kimliği', nesneTuru: 'Varlık', nesneKimligi: id, yeni: { mdm: m }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/varlik/:id/mdm', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { komut?: string; gerekce?: string };
    if (g.komut !== 'Kilitle' && g.komut !== 'Sil') return y.code(400).send({ hata: 'Kilitle veya Sil seçiniz.' });
    if (!UUID.test(id) || !(await rolde(o.kullanici, g.komut === 'Sil' ? [BTM] : [BTM, 'İdari İşler Uzmanı']))) return yok(y);
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    const sonuc = await mdmKomutGonder(b.db, id, g.komut, g.gerekce.trim(), o.kullanici);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `MDM ${g.komut}`, nesneTuru: 'Varlık', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: sonuc === 'Gönderildi' ? 'Başarılı' : 'Başarısız', adres: i.ip, iliski: i.id });
    return sonuc === 'Gönderildi' ? { sonuc } : y.code(502).send({ hata: 'MDM komutu iletilemedi; Ticari İşler Direktörlüğü MDM panelinden uygulamalıdır.' });
  });
  s.get('/varlik/:id/mdm', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id) || !(await rolde(i.oturum!.kullanici, [...YETKILI, BTM]))) return yok(y);
    return (await b.db.query(`SELECT m.komut, m.gerekce, m.sonuc, m.zaman, h.ad_soyad veren FROM varlik_mdm_komutu m JOIN kullanici_hesabi h ON h.kimlik = m.veren_ref WHERE m.varlik_ref = $1 ORDER BY m.zaman DESC LIMIT 20`, [id])).rows;
  });
  s.get('/varlik', oturumlu, async (i, y) => {
    if (!(await yetkili(i.oturum!.kullanici))) return yok(y);
    return {
      varliklar: (await b.db.query(`SELECT v.kimlik, v.varlik_no, v.tur, v.tur_aciklama, v.ad, v.seri_no, v.durum, h.ad_soyad zimmetli FROM varlik v LEFT JOIN personel_zimmet z ON z.varlik_ref = v.kimlik AND z.iade_zamani IS NULL LEFT JOIN kullanici_hesabi h ON h.kimlik = z.personel_ref ORDER BY v.varlik_no`)).rows,
      personel: (await b.db.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif' AND ${onizlemeDegil('kimlik')} ORDER BY ad_soyad`)).rows,
    };
  });
  /** CEO 18.12.2026: Demirbaş ve Cihaz (ör. dizüstü) cihaz kurallarına da tabidir (MDM, kayıp veri ihlali bildirimi). */
  const VARLIK_TURLERI = ['Demirbaş', 'Cihaz', 'Demirbaş ve Cihaz', 'Diğer'];
  s.post('/varlik', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await yetkili(o.kullanici))) return yok(y);
    const g = (i.body ?? {}) as { tur?: string; ad?: string; seri?: string; turAciklama?: string };
    if (!VARLIK_TURLERI.includes(g.tur ?? '') || !g.ad?.trim()) return y.code(400).send({ hata: 'Tür ve ad zorunludur.' });
    if (g.tur === 'Diğer' && !g.turAciklama?.trim()) return y.code(400).send({ hata: 'Diğer seçildiğinde varlığın ne olduğunu yazınız.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const no = `LGM-VR-${String(await sayac(c, 'varlik')).padStart(5, '0')}`;
      const k = (await c.query(`INSERT INTO varlik (varlik_no, tur, ad, seri_no, kaydeden_ref, tur_aciklama) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [no, g.tur, g.ad.trim(), g.seri?.trim() || null, o.kullanici, g.tur === 'Diğer' ? g.turAciklama!.trim().slice(0, 200) : null])).rows[0].kimlik as string;
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Varlık Kaydı', nesneTuru: 'Varlık', nesneKimligi: k, yeni: { no }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: k, no };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.post('/varlik/:id/teslim', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { personel?: string };
    if (!UUID.test(id) || !(await yetkili(o.kullanici))) return yok(y);
    const v = (await b.db.query(`SELECT ad, seri_no, durum FROM varlik WHERE kimlik = $1`, [id])).rows[0]; if (!v) return yok(y);
    if (v.durum !== 'Depoda') return y.code(409).send({ hata: 'Varlık depoda değildir.' });
    if (!g.personel || !(await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif'`, [g.personel])).rowCount) return y.code(400).send({ hata: 'Personeli seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const z = (await c.query(`INSERT INTO personel_zimmet (personel_ref, ekipman, seri_no, teslim_tarihi, varlik_ref) VALUES ($1,$2,$3,(now() AT TIME ZONE 'Europe/Istanbul')::date,$4) RETURNING kimlik`, [g.personel, v.ad, v.seri_no, id])).rows[0].kimlik;
      await c.query(`INSERT INTO varlik_hareketi (varlik_ref, tur, personel_ref, zimmet_ref, yapan_ref) VALUES ($1,'Teslim',$2,$3,$4)`, [id, g.personel, z, o.kullanici]);
      await c.query(`UPDATE varlik SET durum = 'Zimmette' WHERE kimlik = $1`, [id]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Varlık Zimmet Teslimi', nesneTuru: 'Varlık', nesneKimligi: id, yeni: { personel: g.personel }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { zimmet: z };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.post('/varlik/:id/iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await yetkili(o.kullanici))) return yok(y);
    const z = (await b.db.query(`SELECT kimlik, personel_ref FROM personel_zimmet WHERE varlik_ref = $1 AND iade_zamani IS NULL`, [id])).rows[0];
    if (!z) return y.code(409).send({ hata: 'Varlık zimmette değildir.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`UPDATE personel_zimmet SET iade_zamani = now(), iade_alan_ref = $2 WHERE kimlik = $1`, [z.kimlik, o.kullanici]);
      await c.query(`INSERT INTO varlik_hareketi (varlik_ref, tur, personel_ref, zimmet_ref, yapan_ref) VALUES ($1,'İade',$2,$3,$4)`, [id, z.personel_ref, z.kimlik, o.kullanici]);
      await c.query(`UPDATE varlik SET durum = 'Depoda' WHERE kimlik = $1`, [id]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Varlık Zimmet İadesi', nesneTuru: 'Varlık', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}
