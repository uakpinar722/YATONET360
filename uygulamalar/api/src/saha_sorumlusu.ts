import type { FastifyInstance, FastifyReply } from 'fastify';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1609 (A23, telefon öncelikli; YG-506): Saha Koordinatörü ana ekranı. Sahalarım (en fazla 3 saha; TPL-01 Günlük Saha Koordinasyonu kaydı; yeni/gizli hasar
 * bildirimi Dosya Sorumlusu ve Teknik Uzmana, 8 saat), Saha Günlüğü (günlük kayıt; eksik zorunlu alanlar listelenir), Çalışma İzni Takibi (FR-ISG-001; 12 saat
 * geçerlilik; "İzin Belgesi Yok" / "İzin Süresi Doldu"), Giriş Kabulü (FR-MLZ-003; karar ve "Tedarik Uzmanına Gönder"), Hakediş Doğrulama (kanıtsız kalem
 * işaretli; Onayla / Gerekçeyle İade Et) ve Yeni Görevler (Kapsam Hazırlık Toplantısına "Toplantıya Katıl").
 */
const SS = 'Saha Koordinatörü';
export const SAHA_SINIRI = 3; const IZIN_SAAT = 12; const HASAR_SAAT = 8;
const GUNLUK_ALANLARI: [string, string][] = [['faaliyet', 'Faaliyet'], ['olcumler', 'Ölçümler'], ['engel', 'Engel'], ['sonraki_plan', 'Sonraki Plan'], ['sorumlu', 'Sorumlu']];

export function sahaSorumlusuYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const sahalarim = async (k: string) => (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu = 'Durduruldu') durdu FROM dosya_ekibi_atamasi a JOIN dosya d ON d.kimlik = a.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE a.kullanici_ref = $1 AND a.rol = $2 AND a.bitis_zamani IS NULL AND d.statu <> 'Kapalı' ORDER BY d.dosya_no`, [k, SS])).rows as { kimlik: string; dosya_no: string; yat_adi: string; durdu: boolean }[];
  const sahaSorumlusu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [k, SS])).rowCount);

  s.get('/saha-sorumlusu/ana', oturumlu, async (i, y) => {
    const k = i.oturum!.kullanici; if (!(await sahaSorumlusu(k))) return yok(y);
    const sahalar = await sahalarim(k); const d = sahalar.map((x) => x.kimlik);
    const koord = new Set((await b.db.query(`SELECT dosya_ref FROM saha_koordinasyon_kaydi WHERE dosya_ref = ANY($1::uuid[]) AND tarih = (now() AT TIME ZONE 'Europe/Istanbul')::date`, [d])).rows.map((r) => r.dosya_ref as string));
    const isler = (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.dosya_ref, e.calisma_izni_gerekli, x.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = x.yat_ref) yat_adi,
        z.izin_turu, z.tesis, z.izin_no, z.baslangic, least(z.bitis, z.baslangic + make_interval(hours => ${IZIN_SAAT})) gecerlilik_sonu, z.belge_ref,
        g.durum gunluk_durumu, ${GUNLUK_ALANLARI.map(([a]) => `g.${a}`).join(', ')}, cardinality(coalesce(g.fotograflar, '{}')) foto
      FROM is_emri e JOIN dosya x ON x.kimlik = e.dosya_ref
      LEFT JOIN LATERAL (SELECT * FROM calisma_izni_belgesi c WHERE c.is_emri_ref = e.kimlik AND c.kapanis_zamani IS NULL ORDER BY c.baslangic DESC LIMIT 1) z ON true
      LEFT JOIN firma_gunluk_kaydi g ON g.is_emri_ref = e.kimlik AND g.tarih = (now() AT TIME ZONE 'Europe/Istanbul')::date
      WHERE e.dosya_ref = ANY($1::uuid[]) AND e.statu = 'Aktif' ORDER BY x.dosya_no, e.is_emri_no`, [d])).rows;
    const simdi = Date.now();
    return {
      sahalar: sahalar.map((x) => ({ ...x, koordinasyon: koord.has(x.kimlik) })), sahaSiniri: SAHA_SINIRI,
      izinler: isler.filter((e) => e.calisma_izni_gerekli).map((e) => {
        const son = e.gecerlilik_sonu ? new Date(e.gecerlilik_sonu).getTime() : null;
        return { isEmri: e.kimlik, isEmriNo: e.is_emri_no, dosyaNo: e.dosya_no, yat: e.yat_adi, izinTuru: e.izin_turu, tesis: e.tesis, izinNo: e.izin_no, belge: e.belge_ref, gecerlilikSonu: e.gecerlilik_sonu,
          durum: son === null ? 'İzin Belgesi Yok' : son <= simdi ? 'İzin Süresi Doldu' : 'Geçerli', kalanDk: son && son > simdi ? Math.floor((son - simdi) / 60_000) : 0 };
      }),
      gunluk: isler.map((e) => ({ isEmri: e.kimlik, isEmriNo: e.is_emri_no, dosyaNo: e.dosya_no, yat: e.yat_adi, durum: e.gunluk_durumu ?? 'Kayıt Yok',
        eksikler: e.gunluk_durumu === 'Kapatıldı' ? [] : [...GUNLUK_ALANLARI.filter(([a]) => !String(e[a] ?? '').trim()).map(([, ad]) => ad), ...(Number(e.foto) ? [] : ['Fotoğraf'])] })),
      girisler: (await b.db.query(`SELECT m.kimlik, m.kayit_no, s.siparis_no, s.dosya_ref, m.miktar, m.lot_no, m.irsaliye_no, m.kabul_karari FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE m.kontrol_eden_ref = $1 AND (m.kabul_karari IS NULL OR m.kabul_karari = 'Karantina') ORDER BY m.olusturma_zamani`, [k])).rows,
      hakedisler: (await b.db.query(`SELECT h.kimlik, h.hakedis_no, e.is_emri_no, h.bu_donem_brut, h.kumulatif, (h.kanit_belge_ref IS NULL) kanitsiz FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref WHERE h.statu = 'Doğrulama Bekliyor' AND h.dosya_ref = ANY($1::uuid[]) ORDER BY h.olusturma_zamani`, [d])).rows,
      toplantilar: (await b.db.query(`SELECT t.kimlik, t.konu, t.baslangic, t.gorusme_baglantisi FROM toplanti t JOIN toplanti_katilimci p ON p.toplanti_ref = t.kimlik WHERE p.kullanici_ref = $1 AND t.tpl_kod = 'TPL-06' AND t.kapanis_zamani IS NULL AND t.baslangic > now() - interval '2 hours' ORDER BY t.baslangic LIMIT 10`, [k])).rows,
    };
  });

  // TPL-01: sahada iş olan her gün; düzenleyen Saha Koordinatörü (dosyada Saha Koordinatörü yoksa Dosya Sorumlusu).
  s.post('/saha-sorumlusu/koordinasyon', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { dosya?: string; katilimcilar?: string; gununIsleri?: string; riskler?: string; kararlar?: string };
    if (!g.dosya || !UUID.test(g.dosya)) return yok(y);
    const ss = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL LIMIT 1`, [g.dosya, SS])).rows[0]?.kullanici_ref;
    const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0]?.dosya_sorumlusu_ref;
    if (o.kullanici !== (ss ?? ds)) return y.code(403).send({ hata: `Günlük Saha Koordinasyonunu ${ss ? 'Saha Koordinatörü' : 'Dosya Sorumlusu'} düzenler.` });
    if (!g.katilimcilar?.trim() || !g.gununIsleri?.trim()) return y.code(400).send({ hata: 'Katılımcılar ve günün işleri zorunludur.' });
    const r = (await b.db.query(`INSERT INTO saha_koordinasyon_kaydi (dosya_ref, tarih, katilimcilar, gunun_isleri, riskler, kararlar, duzenleyen_ref) VALUES ($1, (now() AT TIME ZONE 'Europe/Istanbul')::date, $2, $3, $4, $5, $6)
      ON CONFLICT (dosya_ref, tarih) DO UPDATE SET katilimcilar = EXCLUDED.katilimcilar, gunun_isleri = EXCLUDED.gunun_isleri, riskler = EXCLUDED.riskler, kararlar = EXCLUDED.kararlar RETURNING kimlik`, [g.dosya, g.katilimcilar.trim(), g.gununIsleri.trim(), g.riskler?.trim() || null, g.kararlar?.trim() || null, o.kullanici])).rows[0].kimlik;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Günlük Saha Koordinasyonu', nesneTuru: 'Dosya', nesneKimligi: g.dosya, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r };
  });

  // Yeni veya gizli hasar: fotoğraflarla Dosya Sorumlusu ve Teknik Uzmana; 8 saat içinde değerlendirilir.
  s.post('/saha-sorumlusu/hasar-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { dosya?: string; aciklama?: string; gizli?: boolean; fotograflar?: string[] };
    if (!g.dosya || !UUID.test(g.dosya) || !(await sahalarim(o.kullanici)).some((x) => x.kimlik === g.dosya)) return yok(y);
    if (!g.aciklama?.trim()) return y.code(400).send({ hata: 'Hasarı açıklayınız.' });
    const fot = (g.fotograflar ?? []).filter((x) => UUID.test(x));
    if (fot.length && (await b.db.query(`SELECT count(*)::int n FROM belge WHERE kimlik = ANY($1::uuid[]) AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [fot, g.dosya])).rows[0].n !== fot.length) return y.code(400).send({ hata: 'Fotoğrafları bu dosyaya yükleyiniz.' });
    const d = (await b.db.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0];
    const al = [...new Set([d.dosya_sorumlusu_ref, ...(await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [g.dosya])).rows.map((r) => r.kullanici_ref)].filter(Boolean))] as string[];
    if (!al.length) return y.code(409).send({ hata: 'Dosyada Dosya Sorumlusu veya Teknik Uzman bulunmamaktadır.' });
    const tur = g.gizli ? 'Gizli Hasar Bildirimi' : 'Yeni Hasar Bildirimi'; const son = new Date(Date.now() + HASAR_SAAT * 3_600_000);
    for (const k of al) await kartAc(b.db, { tur, kategori: 'gorev', baslik: `${d.dosya_no} · ${tur}`, ozet: `${g.aciklama.trim()}${fot.length ? ` · ${fot.length} fotoğraf` : ''}`.slice(0, 300), oncelik: 'Yüksek', sahipKullanici: k, sonZaman: son, nesneTuru: 'Dosya', nesneKimligi: g.dosya });
    await bildir(b.db, { olay: `saha-hasar:${g.dosya}:${Date.now()}`, kullanicilar: al, baslik: `${d.dosya_no} · ${tur}`, ozet: g.aciklama.trim().slice(0, 200), oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: tur, nesneTuru: 'Dosya', nesneKimligi: g.dosya, yeni: { fotograflar: fot }, gerekce: g.aciklama.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { gonderilen: al.length, sonZaman: son };
  });

  // FR-MLZ-003: giriş kontrolü sonucu ve fotoğraflar Tedarik Uzmanına (kaydı hazırlayan) iletilir.
  s.post('/malzeme-giris/:id/tedarige-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { not?: string; fotograflar?: string[] };
    if (!UUID.test(id)) return yok(y);
    const m = (await b.db.query(`SELECT m.kayit_no, m.kabul_karari, m.kontrol_eden_ref, m.hazirlayan_ref, s.siparis_no FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE m.kimlik = $1`, [id])).rows[0];
    if (!m || m.kontrol_eden_ref !== o.kullanici) return yok(y);
    if (!m.kabul_karari) return y.code(409).send({ hata: 'Önce giriş kontrolü kararını veriniz.' });
    const fot = (g.fotograflar ?? []).filter((x) => UUID.test(x));
    await bildir(b.db, { olay: `giris-sonucu:${id}:${Date.now()}`, kullanicilar: [m.hazirlayan_ref], baslik: `${m.kayit_no} · Giriş Kontrolü: ${m.kabul_karari}`, ozet: `${m.siparis_no}${g.not?.trim() ? ` · ${g.not.trim()}` : ''}${fot.length ? ` · ${fot.length} fotoğraf` : ''}`.slice(0, 200), oncelik: ['Ret', 'Karantina', 'İade Edildi'].includes(m.kabul_karari) ? 'Yüksek' : 'Normal' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Giriş Kontrolü Tedarik Uzmanına Gönderildi', nesneTuru: 'Malzeme', nesneKimligi: id, yeni: { karar: m.kabul_karari, fotograflar: fot }, gerekce: g.not?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
