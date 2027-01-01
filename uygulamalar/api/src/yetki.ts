import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { dilKodu, eksikAdimlar, rizaBicimi } from './adimlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

/** Geçerli atamalar: durumu Aktif, tarih aralığında. Süresi biten atama kendiliğinden yetki vermez (YG-1008). */
const GECERLI = `a.atama_durumu = 'Aktif' AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND r.rol_durumu = 'Aktif'`;

export async function kullaniciRolleri(db: Pool, kullanici: string) {
  const { rows } = await db.query(
    `SELECT r.kimlik, r.rol_adi, r.rol_sahibi_birim, r.kademe, a.atama_turu FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref
      WHERE a.kullanici_ref = $1 AND ${GECERLI} ORDER BY (a.atama_turu <> 'Asıl'), r.kimlik`, [kullanici]); // ROL-1: asıl rol önce; ikiz/vekil türü ekranda gösterilir
  return rows as { kimlik: string; rol_adi: string; rol_sahibi_birim: string; kademe: string; atama_turu: string }[];
}

const GECERLI_VEKALET = `v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date`;

/** Kişinin asıl rolleri ve vekâlet ettiği roller. Vekâlet bitişte kendiliğinden düşer (YG-1056). */
export async function etkinRoller(db: Pool | PoolClient, kullanici: string, onay = false) {
  // YG-1058: onay için yalnız hazırlık vekâleti sayılmaz; o sürede makamın onayları GMY'ye düşer.
  const { rows } = await db.query(
    `SELECT r.kimlik, false AS vekalet FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND ${GECERLI}
     UNION SELECT v.rol_ref, true FROM vekalet v WHERE v.vekil_ref = $1 AND ${GECERLI_VEKALET} AND (NOT $2 OR NOT v.yalniz_hazirlik)
     UNION SELECT v.rol_ref, true FROM vekalet v WHERE $2 AND v.yalniz_hazirlik AND ${GECERLI_VEKALET} AND EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = 'Genel Müdür Yardımcısı' AND ${GECERLI} AND NOT EXISTS (SELECT 1 FROM vekalet gv2 WHERE gv2.asil_ref = a.kullanici_ref AND gv2.durum = 'Aktif' AND gv2.baslangic_tarihi <= current_date AND gv2.bitis_tarihi >= current_date))
     UNION SELECT v.rol_ref, true FROM vekalet v WHERE $2 AND v.yalniz_hazirlik AND ${GECERLI_VEKALET} AND EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = 'CEO' AND ${GECERLI}) AND NOT EXISTS (SELECT 1 FROM rol_atamasi ga JOIN rol gr ON gr.kimlik = ga.rol_ref JOIN kullanici_hesabi gh ON gh.kimlik = ga.kullanici_ref WHERE gr.rol_adi = 'Genel Müdür Yardımcısı' AND ga.atama_durumu = 'Aktif' AND gh.hesap_durumu = 'Aktif' AND NOT EXISTS (SELECT 1 FROM vekalet gv WHERE gv.asil_ref = ga.kullanici_ref AND gv.durum = 'Aktif' AND gv.baslangic_tarihi <= current_date AND gv.bitis_tarihi >= current_date))`, [kullanici, onay]); // YG-1697 (A41-S12): GMY de yoksa CEO
  const asil = new Set(rows.filter((r) => !r.vekalet).map((r) => r.kimlik));
  return rows.filter((r) => !r.vekalet || !asil.has(r.kimlik)) as { kimlik: string; vekalet: boolean }[];
}

export async function kullaniciIzinleri(db: Pool, kullanici: string) {
  const { rows } = await db.query(
    // YG-942: yüksek riskli (ayrıcalıklı) rolün izni, o role atanmış zorunlu ders beyan edilene kadar açılmaz.
    `SELECT DISTINCT z.izin FROM rol_izni z JOIN rol r ON r.kimlik = z.rol_ref WHERE z.rol_ref = ANY($1) AND (z.gecerlilik_bitis IS NULL OR z.gecerlilik_bitis >= current_date) AND NOT (r.ayricalikli_rol AND EXISTS (SELECT 1 FROM akademi_ders d WHERE d.aktif AND d.tur = 'Zorunlu' AND r.rol_adi = ANY(d.roller) AND NOT EXISTS (SELECT 1 FROM akademi_beyan b WHERE b.ders_ref = d.kimlik AND b.surum = d.surum AND b.personel_ref = $2))) ORDER BY z.izin`, [(await etkinRoller(db, kullanici)).map((r) => r.kimlik), kullanici]);
  return rows.map((r) => r.izin as string);
}

/** YG-987, YG-1113: yetki sunucuda her istekte denetlenir; yetkisiz deneme izlenir. */
export function izinGerekli(b: Baglam, izin: string) {
  const oturum = tamOturumGerekli(b);
  return async (i: FastifyRequest, y: FastifyReply) => {
    await oturum(i, y);
    if (y.sent) return;
    const o = i.oturum!;
    if (!(await kullaniciIzinleri(b.db, o.kullanici)).includes(izin)) {
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkisiz Erişim Denemesi', nesneTuru: izin, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    }
    // YG-991: dosya izni rol izninde bölge ve dosya durumu ile sınırlanmışsa, işlem yapılan dosya bu sınırın içinde olmalıdır.
    const id = (i.params as { id?: string } | undefined)?.id;
    if (izin.startsWith('dosya.') && id && /^[0-9a-f-]{36}$/.test(id) && !(await izinKapsamda(b.db, o.kullanici, izin, id))) {
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkisiz Erişim Denemesi', nesneTuru: izin, nesneKimligi: id, gerekce: 'Bölge veya dosya durumu yetki kapsamı dışında', sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(403).send({ hata: 'Bu dosya, yetkinizin bölge veya durum kapsamı dışındadır.' });
    }
  };
}

/** EKS-9 (CEO 19.12.2026): salt okunur uçlarda izinlerden biri yeterlidir (ör. Firma Sicilini kayıt yapan Uzman da karar veren Direktör de görür); yetkisiz deneme izlenir. */
export function izinlerdenBiriGerekli(b: Baglam, izinler: string[]) {
  const oturum = tamOturumGerekli(b);
  return async (i: FastifyRequest, y: FastifyReply) => {
    await oturum(i, y);
    if (y.sent) return;
    const o = i.oturum!; const sahip = await kullaniciIzinleri(b.db, o.kullanici);
    if (!izinler.some((x) => sahip.includes(x))) {
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkisiz Erişim Denemesi', nesneTuru: izinler.join(' | '), sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    }
  };
}

/** YG-991: kişinin rollerinden herhangi birinde izin, dosyanın bölgesini ve durumunu kapsıyor mu (boş sınır tümünü kapsar; süresi biten izin sayılmaz). */
export async function izinKapsamda(db: Pool | PoolClient, kullanici: string, izin: string, dosya: string): Promise<boolean> {
  const d = (await db.query(`SELECT secilen_bolge, statu FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d) return true; // dosya değilse kapsam sınırı uygulanmaz
  return Boolean((await db.query(`SELECT 1 FROM rol_izni z WHERE z.rol_ref = ANY($1) AND z.izin = $2 AND (z.gecerlilik_bitis IS NULL OR z.gecerlilik_bitis >= current_date)
    AND (cardinality(z.bolgeler) = 0 OR $3::text = ANY(z.bolgeler)) AND (cardinality(z.dosya_durumlari) = 0 OR $4::text = ANY(z.dosya_durumlari)) LIMIT 1`,
    [(await etkinRoller(db, kullanici)).map((r) => r.kimlik), izin, d.secilen_bolge, d.statu])).rowCount);
}

export function yetkiYollari(s: FastifyInstance, b: Baglam) {
  s.get('/ben', { preHandler: tamOturumGerekli(b, true) }, async (i) => {
    const o = i.oturum!;
    const { rows } = await b.db.query(`SELECT tercih_dili, ilk_tur_bitti FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici]);
    return {
      kimlik: o.kullanici, adSoyad: o.adSoyad, grup: o.grup, dil: dilKodu(rows[0].tercih_dili), rizaBicimi: rizaBicimi(o.grup),
      eksik: await eksikAdimlar(b.db, o.kullanici), roller: await kullaniciRolleri(b.db, o.kullanici), izinler: await kullaniciIzinleri(b.db, o.kullanici), ilkTurBitti: Boolean(rows[0].ilk_tur_bitti), // K33 (U1-020): tanıtım turu hesap başına bir kez
    };
  });

  /** YG-991: izinlerin hak türü ve rollerdeki boyutları (bölge, dosya durumu, bitiş). */
  s.get('/yetki/izin-tanimlari', { preHandler: izinGerekli(b, 'rol_katalogu.goruntule') }, async () => ({
    izinler: (await b.db.query(`SELECT izin, hak_turu, nesne, aciklama FROM izin_tanimi ORDER BY nesne, hak_turu, izin`)).rows,
    roller: (await b.db.query(`SELECT r.rol_adi, z.izin, t.hak_turu, z.bolgeler, z.dosya_durumlari, z.gecerlilik_bitis::text FROM rol_izni z JOIN rol r ON r.kimlik = z.rol_ref JOIN izin_tanimi t ON t.izin = z.izin ORDER BY r.rol_adi, z.izin`)).rows,
  }));
  s.get('/yetki/roller', { preHandler: izinGerekli(b, 'rol_katalogu.goruntule') }, async () => {
    const { rows } = await b.db.query(`SELECT r.kimlik, r.rol_adi, r.rol_sahibi_birim, r.kademe, r.kullanici_gruplari, r.ayricalikli_rol, r.is_amaci, r.sahip_rol_ref, s.rol_adi sahip_rol, r.gozden_gecirme_ay FROM rol r LEFT JOIN rol s ON s.kimlik = r.sahip_rol_ref ORDER BY r.kimlik`);
    return rows;
  });

  // YG-1187: izi görüntüleme de kayda geçer.
  s.get('/denetim/izler', { preHandler: izinGerekli(b, 'denetim_izi.goruntule') }, async (i) => {
    const o = i.oturum!;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İşlem İzi Görüntülendi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    const { rows } = await b.db.query(
      `SELECT d.kimlik, d.olay_zamani, d.eylem, d.sonuc, d.gerekce, d.kaynak_kanal, k.ad_soyad AS aktor
         FROM denetim_izi d LEFT JOIN kullanici_hesabi k ON k.kimlik = d.aktor_ref ORDER BY d.kimlik DESC LIMIT 100`);
    return rows;
  });
}
