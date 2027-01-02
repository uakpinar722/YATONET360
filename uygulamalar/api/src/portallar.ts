import { randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir } from './bildirim.js';
import { dosyaErisimi } from './dosya.js';
import { izYaz } from './denetim.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { coz, totpDogrula } from './kripto.js';
import { isoGunMu, metinGetir, digerDenetle, digerAd } from './metin.js';
import { disNumara } from './sure.js';
import { UUID, istanbulBugun, sayiGirdi } from './yat.js';
import { hesapGuncelle } from './kimlik_arayuz.js';
import { esit, tedarikciFaturasiKayitEkle } from './odeme_arayuz.js';
import { tedarikSiparisiKayitGuncelle } from './tedarik_arayuz.js';
import { teslimKaydiKayitGuncelle } from './teslim_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const TALEP = ['Saha Girişi', 'Çalışma İzni', 'Çekek Randevusu', 'Kalış Uzatma'];

/**
 * YG-1447: iş emri yayımlanınca (onay) iş programından tesis işlemleri satırları açılır: başlangıç tarihinde saha girişi, çalışma izni
 * gerekiyorsa çalışma izni. Yat dosyada kayıtlı bulunduğu tesisteyse satır o tesise açılır; tesis veya başlangıç tarihi yoksa satır açılmaz.
 * Satırlar Dosya Sorumlusunun takip listesidir; tesise bildirim gitmez (talep firmanın kendi adına ve kanalından yapılır). Aynı satır ikinci kez açılmaz.
 */
export async function isProgramiTesisSatirlari(c: PoolClient, e: { kimlik: string; is_emri_no: string; dosya_ref: string }): Promise<number> {
  const x = (await c.query(`SELECT ie.baslangic_tarihi::text bas, ie.calisma_izni_gerekli izin, ie.hazirlayan_ref, t.kurulus_ref tesis FROM is_emri ie JOIN dosya d ON d.kimlik = ie.dosya_ref
      JOIN firma_tesisi t ON t.kimlik = d.bulundugu_tesis_ref JOIN kurulus k ON k.kimlik = t.kurulus_ref AND 'Tesis' = ANY(k.kayit_rolleri) WHERE ie.kimlik = $1`, [e.kimlik])).rows[0];
  if (!x?.bas) return 0;
  let n = 0;
  for (const tur of ['Saha Girişi', ...(x.izin ? ['Çalışma İzni'] : [])])
    n += (await c.query(`INSERT INTO tesis_talebi (dosya_ref, kurulus_ref, tur, hedef_tarih, aciklama, olusturan_ref) SELECT $1,$2,$3,$4,$5,$6
      WHERE NOT EXISTS (SELECT 1 FROM tesis_talebi WHERE dosya_ref = $1 AND kurulus_ref = $2 AND tur = $3 AND hedef_tarih = $4)`, [e.dosya_ref, x.tesis, tur, x.bas, `${e.is_emri_no} iş programı`, x.hazirlayan_ref])).rowCount ?? 0;
  return n;
}
const kurulusum = async (db: Db, k: string) => (await db.query(`SELECT k.kurulus_ref, u.kayit_rolu, u.kayit_rolleri FROM kurulus_kullanici k JOIN kurulus u ON u.kimlik = k.kurulus_ref WHERE k.kullanici_ref = $1 LIMIT 1`, [k])).rows[0] as { kurulus_ref: string; kayit_rolu: string; kayit_rolleri: string[] } | undefined;

// Portal belgesi kullanıcının kendi kuruluşuna bağlanır; LGM kullanıcısı için kayıt sahibi modül erişimi ayrıca denetler.
belgeBagiKaydet('Kuruluş', async (db, k, id, amac) => {
  if (!UUID.test(id)) return 'yok';
  if ((await db.query(`SELECT 1 FROM kurulus_kullanici WHERE kullanici_ref = $1 AND kurulus_ref = $2`, [k, id])).rowCount) return 'tamam';
  if (!(await db.query(`SELECT 1 FROM kurulus WHERE kimlik = $1`, [id])).rowCount) return 'yok';
  // BLG-1: imzalı sözleşme ve firma belgelerini firma sicili yetkisi olan LGM personeli de yükler ve görür; GMY de yükler ve görür (CEO 09.12.2026).
  void amac; if ((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Genel Müdür Yardımcısı' LIMIT 1`, [k])).rowCount) return 'tamam';
  if ((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Paydaş Yönetimi Uzmanı', 'Hukuk, Risk ve Uyum Direktörü') LIMIT 1`, [k])).rowCount) return 'tamam'; // firma sözleşmesini açabilen / gören roller
  return (await (await import('./yetki.js')).kullaniciIzinleri(db as import('pg').Pool, k)).includes('firma.kayit') ? 'tamam' : 'yetkisiz';
});

/** YG-554, BLD-24: teslim onayıyla serbest bırakma bildirimi tesise kendiliğinden gider; firma unvanı yazılmaz. */
export async function tesisSerbestBirak(c: PoolClient, dosya: string, teslimAlan: string): Promise<void> {
  const d = (await c.query(`SELECT d.dosya_no, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0];
  const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await teslimKaydiKayitGuncelle(c, { dosya_ref: esit(dosya), durum: 'Teslim Edildi' }, { serbest_birakma_kodu: kod });
  const alici = (await c.query(`SELECT DISTINCT u.kullanici_ref FROM tesis_talebi t JOIN kurulus_kullanici u ON u.kurulus_ref = t.kurulus_ref WHERE t.dosya_ref = $1`, [dosya])).rows.map((r) => r.kullanici_ref as string);
  if (!alici.length) return;
  await bildir(c, { olay: `bld24:${dosya}`, kullanicilar: alici, baslik: `${d.yat_adi} · Teslim Onayı`, ozet: await metinGetir(c, 'BLD-24', 'tr', { Yat: d.yat_adi, 'Dosya No': d.dosya_no, 'teslim alan': teslimAlan, kod }), eposta: true, sms: true });
}

/** YG-1447: hedefe 48 saat kala yanıtlanmamış (sarı) veya hedefi geçmiş / izin verilmemiş (kırmızı) tesis işlemi Dosya Sorumlusuna bir kez görev olarak düşer. */
export async function tesisTalepIsle(db: Pool): Promise<number> {
  const { birKez } = await import('./bildirim.js'); let n = 0;
  const { rows } = await db.query(`SELECT t.kimlik, t.tur, t.hedef_tarih::text hedef, t.durum, k.ticari_unvan, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.kimlik dosya, d.dosya_sorumlusu_ref, CASE WHEN t.durum = 'Onaylı' THEN 'Yeşil' WHEN t.durum = 'İzin Verilmedi' OR (t.durum = 'Yanıt Bekliyor' AND t.hedef_tarih < (now() AT TIME ZONE 'Europe/Istanbul')::date) THEN 'Kırmızı' WHEN t.durum = 'Yanıt Bekliyor' AND t.hedef_tarih <= (now() AT TIME ZONE 'Europe/Istanbul' + interval '48 hours')::date THEN 'Sarı' END renk FROM tesis_talebi t JOIN kurulus k ON k.kimlik = t.kurulus_ref JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.durum IN ('Yanıt Bekliyor', 'İzin Verilmedi') AND d.statu = 'Aktif' AND d.dosya_sorumlusu_ref IS NOT NULL`);
  for (const t of rows) {
    if (!t.renk || t.renk === 'Yeşil' || !(await birKez(db, 'tesis-talep-renk', `${t.kimlik}:${t.renk}`))) continue;
    await kartAc(db, { tur: 'Tesis İşlemi Uyarısı', kategori: 'gorev', baslik: `${t.dosya_no} · ${t.tur} (${t.renk})`, ozet: `${t.ticari_unvan}: ${t.durum === 'İzin Verilmedi' ? 'izin verilmedi' : `hedef ${t.hedef.split('-').reverse().join('.')}, tesis yanıtı yok`}. Firmaya sorunuz veya planı güncelleyiniz.`, oncelik: t.renk === 'Kırmızı' ? 'Yüksek' : 'Normal', sahipKullanici: t.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: t.dosya });
    n++;
  }
  return n;
}

export function tesisTedarikciYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  const rolBak = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [k, r])).rowCount);

  // YG-1447: tesis işlemini Dosya Sorumlusu açar. İlk talepte BLD-23 teslim ve taşıma kısıtı tesise gider.
  s.post('/dosya/:id/tesis-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tesis?: string; tur?: string; hedef?: string; aciklama?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const d = (await b.db.query(`SELECT d.dosya_no, d.dosya_sorumlusu_ref, y.yat_adi, h.cep_telefonu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.kimlik = $1`, [id])).rows[0];
    // YG-1032: Saha Koordinatörü atanmışsa tesis işlemini o açar; atanmamışsa Dosya Sorumlusu.
    const saha = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [id])).rows.map((x) => x.kullanici_ref as string);
    if (saha.length ? !saha.includes(o.kullanici) : d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: saha.length ? 'Tesis işlemini dosyanın Saha Koordinatörü açar.' : 'Tesis işlemini Dosya Sorumlusu açar.' });
    if (!g.tesis || !UUID.test(g.tesis) || !TALEP.includes(g.tur ?? '') || !g.hedef) return y.code(400).send({ hata: 'Tesis, işlem türü ve hedef tarihi seçiniz.' });
    const t = (await b.db.query(`SELECT kayit_rolu, kayit_rolleri FROM kurulus WHERE kimlik = $1`, [g.tesis])).rows[0];
    if (!t?.kayit_rolleri?.includes('Tesis')) return y.code(400).send({ hata: 'Seçilen kayıt tesis değildir.' });
    return islem(async (c) => {
      const ilk = !(await c.query(`SELECT 1 FROM tesis_talebi WHERE dosya_ref = $1 AND kurulus_ref = $2 LIMIT 1`, [id, g.tesis])).rowCount;
      const r = (await c.query(`INSERT INTO tesis_talebi (dosya_ref, kurulus_ref, tur, hedef_tarih, aciklama, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [id, g.tesis, g.tur, g.hedef, g.aciklama?.trim() || null, o.kullanici])).rows[0];
      const al = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [g.tesis])).rows.map((x) => x.kullanici_ref as string);
      await bildir(c, { olay: `tesis:${r.kimlik}`, kullanicilar: al, baslik: `${d.yat_adi} · ${g.tur} Talebi`, eposta: true });
      if (ilk) await bildir(c, { olay: `bld23:${id}:${g.tesis}`, kullanicilar: al, baslik: `${d.yat_adi} · Teslim Bilgisi`, ozet: await metinGetir(c, 'BLD-23', 'tr', { Yat: d.yat_adi, 'Dosya No': d.dosya_no, telefon: d.cep_telefonu ?? '' }), eposta: true, sms: true });
      return { kimlik: r.kimlik };
    });
  });
  s.get('/dosya/:id/tesis-talepleri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.tur, t.hedef_tarih::text, t.durum, t.tesis_izin_no, t.red_gerekcesi, k.ticari_unvan, (SELECT concat_ws(' · ', ft.izin_turu, ft.izin_no, to_char(ft.izin_gecerlilik, 'DD.MM.YYYY')) FROM firma_tesisi ft WHERE ft.kurulus_ref = t.kurulus_ref AND ft.izin_turu IS NOT NULL ORDER BY (ft.kimlik = (SELECT bulundugu_tesis_ref FROM dosya WHERE kimlik = t.dosya_ref)) DESC LIMIT 1) isletme_izni, CASE WHEN t.durum = 'Onaylı' THEN 'Yeşil' WHEN t.durum = 'İzin Verilmedi' OR (t.durum = 'Yanıt Bekliyor' AND t.hedef_tarih < (now() AT TIME ZONE 'Europe/Istanbul')::date) THEN 'Kırmızı' WHEN t.durum = 'Yanıt Bekliyor' AND t.hedef_tarih <= (now() AT TIME ZONE 'Europe/Istanbul' + interval '48 hours')::date THEN 'Sarı' END renk FROM tesis_talebi t JOIN kurulus k ON k.kimlik = t.kurulus_ref WHERE t.dosya_ref = $1 ORDER BY t.olusturma_zamani`, [id])).rows;
  });
  // YG-1447: firmadan veya tesisten gelen yazışmanın hızlı girişi; durum ve hedef tarih değişir, yazışma kaydı tutulur.
  s.post('/tesis-talebi/:id/yazisma', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kaynak?: string; ozet?: string; durum?: string; izinNo?: string; yeniHedef?: string; belge?: string };
    if (!UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT t.*, d.dosya_sorumlusu_ref FROM tesis_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    const saha = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [t.dosya_ref])).rows.map((x) => x.kullanici_ref as string);
    if (t.dosya_sorumlusu_ref !== o.kullanici && !saha.includes(o.kullanici)) return y.code(403).send({ hata: 'Yazışmayı Dosya Sorumlusu veya Saha Koordinatörü girer.' });
    if (t.durum === 'Geri Çekildi') return y.code(409).send({ hata: 'Bu işlem geri çekilmiştir; yazışmayı güncel işlem üzerinden yapmanızı rica ederiz.' });
    if (!['Firma', 'Tesis'].includes(g.kaynak ?? '') || !g.ozet?.trim()) return y.code(400).send({ hata: 'Yazışmanın kaynağını ve özetini yazınız.' });
    const durum = g.durum ?? t.durum;
    if (!['Yanıt Bekliyor', 'Onaylı', 'İzin Verilmedi'].includes(durum)) return y.code(400).send({ hata: 'Durumu seçiniz: Yanıt Bekliyor, Onaylı veya İzin Verilmedi.' });
    if (durum === 'Onaylı' && t.tur === 'Çalışma İzni' && !(g.izinNo?.trim() || t.tesis_izin_no)) return y.code(400).send({ hata: 'Onaylı çalışma izninde izin numarasını yazmanızı rica ederiz.' }); // YG-1339
    if (g.yeniHedef && !/^\d{4}-\d{2}-\d{2}$/.test(g.yeniHedef)) return y.code(400).send({ hata: 'Yeni hedef tarihi geçerli değildir.' });
    if (g.belge && (!UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.belge, t.dosya_ref])).rowCount)) return y.code(400).send({ hata: 'Ek, dosyaya yüklenmiş bir belge olmalıdır.' });
    return islem(async (c) => {
      await c.query(`UPDATE tesis_talebi SET durum = $2, tesis_izin_no = coalesce($3, tesis_izin_no), red_gerekcesi = CASE WHEN $2 = 'İzin Verilmedi' THEN $4 ELSE red_gerekcesi END, hedef_tarih = coalesce($5::date, hedef_tarih) WHERE kimlik = $1`, [id, durum, g.izinNo?.trim() || null, g.ozet!.trim(), g.yeniHedef || null]);
      await c.query(`INSERT INTO tesis_talebi_yazisma (talep_ref, kaynak, ozet, durum, eski_hedef, yeni_hedef, belge_ref, giren_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, g.kaynak, g.ozet!.trim(), durum, g.yeniHedef ? t.hedef_tarih : null, g.yeniHedef || null, g.belge || null, o.kullanici]);
      if (durum !== 'Yanıt Bekliyor' && !(await c.query(`SELECT 1 FROM tesis_talebi x WHERE x.dosya_ref = $1 AND x.durum = 'Yanıt Bekliyor' LIMIT 1`, [t.dosya_ref])).rowCount) await kartlariKapat(c, { tur: 'Tesis İşlemi Uyarısı', nesne: String(t.dosya_ref), durum: ['Bekliyor'] });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Tesis Yazışması Girildi', nesneTuru: 'Tesis Talebi', nesneKimligi: id, eski: { durum: t.durum, hedef: t.hedef_tarih }, yeni: { durum, hedef: g.yeniHedef ?? null, kaynak: g.kaynak }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durum };
    });
  });
  // MTN-8 (CEO 26.11.2026): "Firmaya sor" hazır mesajı (BLD-107); dosyadaki açık iş emri firmasının kurumsal telefonuna Dosya Sorumlusunun WhatsApp'ından gönderilir.
  s.get('/tesis-talebi/:id/firmaya-sor', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const t = UUID.test(id) ? (await b.db.query(`SELECT t.dosya_ref, t.tur, d.dosya_no, y.yat_adi FROM tesis_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE t.kimlik = $1`, [id])).rows[0] : undefined;
    if (!t || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    const f = (await b.db.query(`SELECT k.ticari_unvan, k.kurumsal_telefon FROM is_emri e JOIN kurulus k ON k.kimlik = e.kurulus_ref WHERE e.dosya_ref = $1 AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı') ORDER BY e.olusturma_zamani DESC LIMIT 1`, [t.dosya_ref])).rows[0];
    if (!f) return y.code(409).send({ hata: 'Dosyada açık iş emri olan firma bulunmamaktadır.' });
    const metin = await (await import('./metin.js')).metinGetir(b.db, 'BLD-107', 'tr', { Yat: t.yat_adi, 'Dosya No': t.dosya_no, işlem: t.tur });
    return { firma: f.ticari_unvan, telefon: f.kurumsal_telefon, metin };
  });
  s.get('/tesis-talebi/:id/yazismalar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const t = UUID.test(id) ? (await b.db.query(`SELECT dosya_ref FROM tesis_talebi WHERE kimlik = $1`, [id])).rows[0] : undefined;
    if (!t || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, t.dosya_ref))) return yok(y);
    return (await b.db.query(`SELECT w.kaynak, w.ozet, w.durum, w.eski_hedef::text, w.yeni_hedef::text, w.belge_ref, w.zaman, h.ad_soyad giren FROM tesis_talebi_yazisma w JOIN kullanici_hesabi h ON h.kimlik = w.giren_ref WHERE w.talep_ref = $1 ORDER BY w.zaman DESC`, [id])).rows;
  });
  // YG-1447: dosyada açık iş emri olan firmanın son sicil belgesi süresi dolmuş veya 30 gün içinde doluyorsa uyarı.
  s.get('/dosya/:id/firma-belge-uyarilari', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT * FROM (SELECT DISTINCT ON (s.kurulus_ref, s.tur) k.ticari_unvan, s.tur, s.gecerlilik_bitis::text bitis, s.gecerlilik_bitis < (now() AT TIME ZONE 'Europe/Istanbul')::date dolmus
      FROM sicil_belgesi s JOIN kurulus k ON k.kimlik = s.kurulus_ref
      WHERE s.kurulus_ref IN (SELECT kurulus_ref FROM is_emri WHERE dosya_ref = $1 AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı')) AND s.gecerlilik_bitis IS NOT NULL
      ORDER BY s.kurulus_ref, s.tur, s.gecerlilik_bitis DESC) x WHERE x.bitis::date < (now() AT TIME ZONE 'Europe/Istanbul')::date + 30 ORDER BY x.bitis`, [id])).rows;
  });
  s.get('/tesis-listesi', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    return (await b.db.query(`SELECT kimlik, ticari_unvan FROM kurulus WHERE 'Tesis' = ANY(kayit_rolleri) AND ag_statusu = 'Aktif' ORDER BY ticari_unvan`)).rows;
  });

  const tesis = async (k: string) => { const f = await kurulusum(b.db, k); return f?.kayit_rolleri?.includes('Tesis') ? f.kurulus_ref : undefined; };
  // YG-297, YG-1575: firma unvanı, müşteri fiyatı, firma maliyeti ve teknik dosya görünmez. Onaylı işler "Onaylı" yazar.
  s.get('/tesis-portal/ana', oturumlu, async (i, y) => {
    const f = await tesis(i.oturum!.kullanici);
    if (!f) return yok(y);
    const q = (t: string) => b.db.query(t, [f]).then((r) => r.rows);
    return {
      kurulus: f,
      bekleyen: await q(`SELECT t.kimlik, t.tur, t.hedef_tarih::text, t.aciklama, y.yat_adi, y.tam_boy_m, y.tur AS yat_turu FROM tesis_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE t.kurulus_ref = $1 AND t.durum = 'Yanıt Bekliyor' ORDER BY t.hedef_tarih`),
      takvim: await q(`SELECT t.kimlik, t.tur, t.hedef_tarih::text, t.tesis_izin_no, y.yat_adi FROM tesis_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE t.kurulus_ref = $1 AND t.durum = 'Onaylı' ORDER BY t.hedef_tarih`),
      yatlar: await q(`SELECT DISTINCT ON (d.kimlik) d.kimlik AS dosya, y.yat_adi, k.durum AS teslim, k.serbest_birakma_kodu FROM tesis_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN teslim_kaydi k ON k.dosya_ref = d.kimlik AND k.durum = 'Teslim Edildi' WHERE t.kurulus_ref = $1 AND d.statu NOT IN ('Kapalı', 'İptal') ORDER BY d.kimlik`),
      kayitlar: await q(`SELECT kimlik, tur, baslik FROM tesis_kaydi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani DESC`),
      faturalar: await q(`SELECT kimlik, fatura_no, tarih::text, kalem, kalem_diger, gun, tutar_eur, durum FROM tesis_faturasi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani DESC`),
    };
  });
  s.post('/tesis-portal/talep/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tesis(o.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { izin?: boolean; izinNo?: string; gerekce?: string };
    if (!f || !UUID.test(id)) return yok(y);
    if (!g.izin && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    // YG-1339: tesisin işletme izni LGM'nin elle girdiği tesis kaydından gelir (firma-tesis/bilgi); tesisten ayrıca beyan istenmez. İzin numarası yalnız Çalışma İzni talebinde, tesisin verdiği iznin numarasıdır.
    const tur = (await b.db.query(`SELECT tur FROM tesis_talebi WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0]?.tur as string | undefined;
    if (g.izin && tur === 'Çalışma İzni' && !g.izinNo?.trim()) return y.code(400).send({ hata: 'Verdiğiniz çalışma izninin numarasını yazmanızı rica ederiz.' });
    return islem(async (c) => {
      const r = (await c.query(`UPDATE tesis_talebi SET durum = $3, tesis_izin_no = $4, red_gerekcesi = $5, yanit_veren_ref = $6, yanit_zamani = now() WHERE kimlik = $1 AND kurulus_ref = $2 AND durum = 'Yanıt Bekliyor' RETURNING dosya_ref, tur`, [id, f, g.izin ? 'Onaylı' : 'İzin Verilmedi', g.izinNo?.trim() ?? null, g.gerekce?.trim() ?? null, o.kullanici])).rows[0];
      if (!r) throw Object.assign(new Error('Bu talep yanıtlanmıştır.'), { statusCode: 409 });
      const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [r.dosya_ref])).rows[0];
      await bildir(c, { olay: `tesis-yanit:${id}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · ${r.tur}: ${g.izin ? 'Onaylı' : 'İzin Verilmedi'}` });
      return { durum: g.izin ? 'Onaylı' : 'İzin Verilmedi' };
    });
  });
  // YG-417: Teslim Talebi düğmesi; karar Dosya Sorumlusundadır.
  s.post('/tesis-portal/dosya/:id/teslim-talebi', oturumlu, async (i, y) => {
    const f = await tesis(i.oturum!.kullanici); const { id } = i.params as { id: string };
    if (!f || !UUID.test(id)) return yok(y);
    const d = (await b.db.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = $1 AND EXISTS (SELECT 1 FROM tesis_talebi t WHERE t.dosya_ref = d.kimlik AND t.kurulus_ref = $2)`, [id, f])).rows[0];
    if (!d) return yok(y);
    // DNT-61: firma portalındaki gibi; Dosya Sorumlusu yoksa ve açık talep varken yeni kart açılmaz.
    if (!d.dosya_sorumlusu_ref) return y.code(409).send({ hata: 'Dosya Sorumlusu ataması bekleniyor.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Teslim Talebi' AND nesne_kimligi = $1 AND durum = 'Bekliyor' AND baslik LIKE '%Tesisten%' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Teslim talebiniz iletilmiştir.' });
    await kartAc(b.db, { tur: 'Teslim Talebi', kategori: 'islem', baslik: `${d.dosya_no} · Tesisten Teslim Talebi`, sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
    return { tamam: true };
  });
  s.post('/tesis-portal/kayit', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tesis(o.kullanici); const g = (i.body ?? {}) as { tur?: string; baslik?: string; belge?: string };
    if (!f) return yok(y);
    if (!['Tesis Kuralı', 'Tarife'].includes(g.tur ?? '') || !g.baslik?.trim() || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Tür, başlık ve belgeyi eklemenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2::text AND imha_zamani IS NULL`, [g.belge, f])).rowCount) return y.code(400).send({ hata: 'Belgeyi yükleyip seçiniz.' }); // DNT-60: yalnız kuruluşun kendi yüklediği belge
    await b.db.query(`INSERT INTO tesis_kaydi (kurulus_ref, tur, baslik, belge_ref, yukleyen_ref) VALUES ($1,$2,$3,$4,$5)`, [f, g.tur, g.baslik.trim(), g.belge, o.kullanici]);
    return { tamam: true };
  });
  s.post('/tesis-portal/fatura', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tesis(o.kullanici); const g = (i.body ?? {}) as { talep?: string; no?: string; tarih?: string; kalem?: string; kalemDiger?: string; gun?: number; tutar?: number; belge?: string };
    if (!f) return yok(y);
    if (!g.talep || !UUID.test(g.talep) || !g.no?.trim() || !g.tarih || !(Number(g.tutar) > 0) || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Talep, fatura no, tarih, tutar ve belgeyi eklemenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2::text AND imha_zamani IS NULL`, [g.belge, f])).rowCount) return y.code(400).send({ hata: 'Belgeyi yükleyip seçiniz.' }); // DNT-60: yalnız kuruluşun kendi yüklediği belge
    if (!['Çekek', 'Barınma', 'Bekleme ve Muhafaza', 'Diğer'].includes(g.kalem ?? '')) return y.code(400).send({ hata: 'Kalemi seçmenizi rica ederiz.' });
    const dg = digerDenetle(g.kalem, g.kalemDiger, 'Kalem'); if (dg.hata) return y.code(400).send({ hata: dg.hata }); // DGR-1
    if (g.kalem === 'Bekleme ve Muhafaza' && !(Number(g.gun) > 0)) return y.code(400).send({ hata: 'Gün sayısını yazmanızı rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM tesis_talebi WHERE kimlik = $1 AND kurulus_ref = $2`, [g.talep, f])).rowCount) return yok(y);
    if ((await b.db.query(`SELECT 1 FROM tesis_faturasi WHERE kurulus_ref = $1 AND fatura_no = $2`, [f, g.no.trim()])).rowCount) return y.code(409).send({ hata: 'Bu fatura numarası kayıtlıdır.' });
    const tf = (await b.db.query(`INSERT INTO tesis_faturasi (kurulus_ref, talep_ref, fatura_no, tarih, kalem, gun, tutar_eur, belge_ref, giren_ref, kalem_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING kimlik`, [f, g.talep, g.no.trim(), g.tarih, g.kalem, g.gun ?? null, g.tutar, g.belge, o.kullanici, dg.deger])).rows[0];
    // YG-887: marina ve tesis faturasına itiraz süresi faturanın alınmasından itibaren 8 gündür; kontrol görevi bu sürede açılır.
    await kartAc(b.db, { tur: 'Tesis Faturası Kontrolü', kategori: 'gorev', baslik: `Tesis Faturası ${g.no.trim()} · Kontrol`, ozet: `${digerAd(g.kalem, dg.deger)} · ${Number(g.tutar).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} EUR · İtiraz süresi 8 gün`, sahipRol: (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Muhasebe ve Finans Uzmanı'`)).rows[0]?.kimlik, sonZaman: new Date(Date.now() + 8 * 86_400_000), nesneTuru: 'Tesis Faturası', nesneKimligi: tf.kimlik });
    return { tamam: true };
  });

  // Teklif talebi Tedarik Uzmanından; dosya kimliği ve müşteri tedarikçiye görünmez (YG-298).
  s.post('/dosya/:id/teklif-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tedarikci?: string; sonZaman?: string; kalemler?: { tanim?: string; parcaNo?: string; miktar?: number; birim?: string; satir?: string }[] };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await rolBak(o.kullanici, ['Tedarik Uzmanı']))) return y.code(403).send({ hata: 'Teklif talebini Tedarik Uzmanı açar.' });
    const kl = g.kalemler ?? [];
    if (!g.tedarikci || !UUID.test(g.tedarikci) || !g.sonZaman || !kl.length || kl.some((k) => !k.tanim?.trim() || !(Number(k.miktar) > 0) || !k.birim?.trim())) { const eksik = [!(g.tedarikci && UUID.test(g.tedarikci)) && 'Tedarikçi', !g.sonZaman && 'Son Zaman', !kl.length && 'En Az Bir Kalem', ...kl.flatMap((k, n) => [!k.tanim?.trim() && `${n + 1}. Kalem Tanımı`, !(Number(k.miktar) > 0) && `${n + 1}. Kalem Miktarı`, !k.birim?.trim() && `${n + 1}. Kalem Birimi`])].filter((x): x is string => Boolean(x)); return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    // T3-106: yanıt son zamanı geçerli bir zaman ve şimdiden sonra olmalı; geçmiş son zamanlı talep tedarikçide yanıtlanamaz.
    const sz = new Date(g.sonZaman);
    if (Number.isNaN(sz.getTime())) return y.code(400).send({ hata: 'Yanıt Son Zamanını tarih ve saat olarak seçiniz.', eksik: ['Son Zaman'] });
    if (sz.getTime() <= Date.now()) return y.code(400).send({ hata: 'Yanıt Son Zamanı şimdiden sonra olmalıdır; tedarikçinin yanıt verebileceği bir zaman seçiniz.', eksik: ['Son Zaman'] });
    const f = (await b.db.query(`SELECT kayit_rolu, kayit_rolleri FROM kurulus WHERE kimlik = $1`, [g.tedarikci])).rows[0];
    if (!f?.kayit_rolleri?.includes('Tedarikçi')) return y.code(400).send({ hata: 'Kayıt tedarikçi değildir.' });
    // YG-1427: kalem onaylı kapsamın bir satırına bağlanabilir; fiyatı o satırın teklif maliyeti olur.
    for (const k of kl) if (k.satir && (!UUID.test(k.satir) || !(await b.db.query(`SELECT 1 FROM kapsam_satiri s JOIN kapsam_cetveli c ON c.kimlik = s.cetvel_ref WHERE s.kimlik = $1 AND c.dosya_ref = $2 AND c.durum = 'Onaylı'`, [k.satir, id])).rowCount)) return y.code(400).send({ hata: 'Kalem onaylı kapsamda değildir.' });
    return islem(async (c) => {
      const no = await disNumara(c, 'TT'); // YG-298: dosya kimliği tedarikçiye görünmez
      const r = (await c.query(`INSERT INTO tedarikci_teklif_talebi (talep_no, dosya_ref, kurulus_ref, son_zaman, olusturan_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [no, id, g.tedarikci, g.sonZaman, o.kullanici])).rows[0];
      for (const k of kl) await c.query(`INSERT INTO tedarikci_teklif_kalemi (talep_ref, urun_tanimi, uretici_parca_no, miktar, birim, satir_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [r.kimlik, k.tanim!.trim(), k.parcaNo?.trim() ?? null, k.miktar, k.birim!.trim(), k.satir ?? null]);
      const al = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [g.tedarikci])).rows.map((x) => x.kullanici_ref as string);
      await bildir(c, { olay: `tt:${r.kimlik}`, kullanicilar: al, baslik: `${no} · Teklif Talebi`, eposta: true });
      return { kimlik: r.kimlik, talepNo: no };
    });
  });
  s.get('/dosya/:id/tedarik-satirlari', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id)) || !(await rolBak(o.kullanici, ['Tedarik Uzmanı']))) return yok(y);
    return (await b.db.query(`SELECT s.kimlik, s.satir_kodu, s.aciklama, s.miktar, s.birim FROM kapsam_satiri s JOIN kapsam_cetveli c ON c.kimlik = s.cetvel_ref WHERE c.dosya_ref = $1 AND c.durum = 'Onaylı' AND s.bedel_turu = 'Malzeme' ORDER BY s.satir_kodu`, [id])).rows;
  });

  s.get('/dosya/:id/teklif-talepleri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    // T3-154: siparişte teklif seçimi için tedarikçi kimliği ve parça no da döner.
    const t = (await b.db.query(`SELECT t.kimlik, t.talep_no, t.durum, t.gecerlilik::text, t.kurulus_ref, k.ticari_unvan FROM tedarikci_teklif_talebi t JOIN kurulus k ON k.kimlik = t.kurulus_ref WHERE t.dosya_ref = $1 ORDER BY t.olusturma_zamani`, [id])).rows;
    const kalem = (await b.db.query(`SELECT k.talep_ref, k.urun_tanimi, k.uretici_parca_no, k.miktar, k.birim, k.birim_fiyat_eur, k.teslim_suresi_gun FROM tedarikci_teklif_kalemi k JOIN tedarikci_teklif_talebi t ON t.kimlik = k.talep_ref WHERE t.dosya_ref = $1`, [id])).rows;
    return t.map((x) => ({ ...x, kalemler: kalem.filter((k) => k.talep_ref === x.kimlik) }));
  });

  const tedarikci = async (k: string) => { const f = await kurulusum(b.db, k); return f?.kayit_rolleri?.includes('Tedarikçi') ? f.kurulus_ref : undefined; };
  // YG-298, YG-1088, YG-1577: yalnız kendi kayıtları; müşteri ve dosya içeriği yoktur.
  s.get('/tedarikci-portal/ana', oturumlu, async (i, y) => {
    const f = await tedarikci(i.oturum!.kullanici);
    if (!f) return yok(y);
    const q = (t: string) => b.db.query(t, [f]).then((r) => r.rows);
    const talepler = await q(`SELECT kimlik, talep_no, son_zaman, durum FROM tedarikci_teklif_talebi WHERE kurulus_ref = $1 ORDER BY son_zaman DESC LIMIT 100`);
    const kalemler = await q(`SELECT k.kimlik, k.talep_ref, k.urun_tanimi, k.uretici_parca_no, k.miktar, k.birim, k.birim_fiyat_eur, k.teslim_suresi_gun FROM tedarikci_teklif_kalemi k JOIN tedarikci_teklif_talebi t ON t.kimlik = k.talep_ref WHERE t.kurulus_ref = $1`);
    const siparisler = await q(`SELECT kimlik, siparis_no, statu, kdv_haric_eur, toplam_eur, teslim_tarihi::text, teslim_yeri, tedarikci_kabul, tedarikci_teslim_tarihi::text, EXISTS (SELECT 1 FROM tedarik_sevki v WHERE v.siparis_ref = s.kimlik) AS sevk_var,
        (SELECT json_build_object('tarih', m.fatura_tarihi::text, 'kur', m.kur::float, 'kurTarihi', m.kur_tarihi::text) FROM musteri_faturasi m WHERE m.dosya_ref = s.dosya_ref AND m.fatura_no IS NOT NULL ORDER BY m.fatura_tarihi DESC LIMIT 1) AS fatura_kuru /* YG-1429: müşteri fatura tarihi ve TCMB kuru; müşteri bilgisi verilmez */ FROM tedarik_siparisi s WHERE kurulus_ref = $1 AND statu NOT IN ('Taslak', 'Onay Bekliyor') ORDER BY olusturma_zamani DESC LIMIT 100`);
    const skalem = await q(`SELECT k.siparis_ref, k.urun_tanimi, k.uretici_parca_no, k.miktar, k.birim, k.birim_bedel_eur FROM tedarik_siparisi_kalemi k JOIN tedarik_siparisi s ON s.kimlik = k.siparis_ref WHERE s.kurulus_ref = $1`);
    const faturalar = await q(`SELECT f.kimlik, f.fatura_no, f.tarih::text, f.tutar_eur, s.siparis_no, (f.tarih + 60)::text AS vade, f.odeme_zamani, (SELECT u.sonuc FROM uclu_eslestirme u WHERE u.siparis_ref = f.siparis_ref AND u.fatura_no = f.fatura_no AND u.fatura_tutari = f.tutar_eur LIMIT 1) AS eslestirme FROM tedarikci_faturasi f JOIN tedarik_siparisi s ON s.kimlik = f.siparis_ref WHERE f.kurulus_ref = $1 ORDER BY f.olusturma_zamani DESC`);
    return { kurulus: f, talepler: talepler.map((t) => ({ ...t, kalemler: kalemler.filter((k) => k.talep_ref === t.kimlik) })), siparisler: siparisler.map((t) => ({ ...t, kalemler: skalem.filter((k) => k.siparis_ref === t.kimlik) })), faturalar: faturalar.map((x) => ({ ...x, odeme_durumu: x.odeme_zamani ? 'Ödendi' : !x.eslestirme ? 'Kontrol Bekleniyor' : x.eslestirme === 'Eşleşti' ? 'Ödeme Planlandı' : 'Fark İnceleniyor' })) };
  });
  s.post('/tedarikci-portal/talep/:id/yanit', oturumlu, async (i, y) => {
    const f = await tedarikci(i.oturum!.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { duzeltme?: boolean; kalemler?: { kimlik?: string; fiyat?: number; sure?: number }[] };
    if (!f || !UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT son_zaman, durum FROM tedarikci_teklif_talebi WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0];
    if (!t) return yok(y);
    // T3-107: yanıt, son zamana kadar düzeltilebilir (yeniden gönderilen fiyatlar öncekinin yerine geçer ve Tedarik Uzmanına "Teklif Düzeltildi" bildirimi gider).
    // Düzeltme açıkça istenir (duzeltme: true); eşzamanlı iki ilk yanıttan ikincisi yine reddedilir (DNT-59).
    if (t.durum === 'Yanıtlandı' && !g.duzeltme) return y.code(409).send({ hata: 'Bu talep yanıtlanmıştır; değiştirmek için Düzeltilmiş Teklifi Gönder düğmesini kullanınız.' });
    if (!['Yanıt Bekliyor', 'Yanıtlandı'].includes(t.durum)) return y.code(409).send({ hata: 'Bu talep kapanmıştır; yanıt verilemez.' });
    if (new Date(t.son_zaman) < new Date()) return y.code(409).send({ hata: t.durum === 'Yanıtlandı' ? 'Yanıt son zamanı geçtiği için teklif düzeltilemez; düzeltme için Tedarik Uzmanıyla görüşmenizi rica ederiz.' : 'Yanıt süresi dolmuştur; Tedarik Uzmanıyla görüşmenizi rica ederiz.' });
    const mevcut = (await b.db.query(`SELECT kimlik FROM tedarikci_teklif_kalemi WHERE talep_ref = $1`, [id])).rows.map((r) => r.kimlik as string);
    const kl = g.kalemler ?? [];
    if (mevcut.some((m) => { const k = kl.find((x) => x.kimlik === m); return !k || !sayiGirdi(k.fiyat) || !sayiGirdi(k.sure) || !Number.isInteger(Number(k.sure)) || Number(k.sure) < 0; })) return y.code(400).send({ hata: 'Her kalem için birim fiyat ve teslim süresi yazmanızı rica ederiz.' });
    // T3-107: sıfır birim fiyat karşılaştırmada "En Düşük" teklif olur; birim fiyat sıfırdan büyük olmalıdır.
    if (kl.some((k) => mevcut.includes(k.kimlik!) && !(Number(k.fiyat) > 0))) return y.code(400).send({ hata: 'Birim fiyat sıfırdan büyük olmalıdır; ürünü ücretsiz verecekseniz Tedarik Uzmanına yazınız.' });
    return islem(async (c) => {
      // DNT-59: talep önce koşullu kapanır; eşzamanlı ikinci yanıt fiyatların üzerine yazmaz, süre işlem anında yeniden denetlenir.
      const r = (await c.query(`UPDATE tedarikci_teklif_talebi SET durum = 'Yanıtlandı', gecerlilik = (now() AT TIME ZONE 'Europe/Istanbul')::date + 30 WHERE kimlik = $1 AND durum = $2 AND son_zaman >= now() RETURNING olusturan_ref, talep_no, gecerlilik::text`, [id, t.durum])).rows[0];
      if (!r) throw Object.assign(new Error('Bu talep yanıtlanmıştır veya yanıt süresi dolmuştur.'), { statusCode: 409 });
      for (const k of kl) if (mevcut.includes(k.kimlik!)) await c.query(`UPDATE tedarikci_teklif_kalemi SET birim_fiyat_eur = $2, teslim_suresi_gun = $3 WHERE kimlik = $1`, [k.kimlik, k.fiyat, k.sure]);
      if (t.durum === 'Yanıtlandı') await bildir(c, { olay: `tt-duzeltme:${id}:${Date.now()}`, kullanicilar: [r.olusturan_ref], baslik: `${r.talep_no} · Teklif Düzeltildi` });
      else await bildir(c, { olay: `tt-yanit:${id}`, kullanicilar: [r.olusturan_ref], baslik: `${r.talep_no} · Teklif Geldi` });
      return { gecerlilik: r.gecerlilik, duzeltme: t.durum === 'Yanıtlandı' };
    });
  });
  // YG-1577: kabul teslim tarihi ve onay koduyla (V-68: firma ile aynı doğrulama kodu).
  s.post('/tedarikci-portal/siparis/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tedarikci(o.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kabul?: boolean; kod?: string; teslim?: string; gerekce?: string };
    if (!f || !UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT siparis_no, statu, tedarikci_kabul, hazirlayan_ref FROM tedarik_siparisi WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0];
    if (!t) return yok(y);
    if (t.statu !== 'Verildi' || t.tedarikci_kabul) return y.code(409).send({ hata: 'Bu sipariş yanıtlanmıştır.' });
    if (g.kabul) {
      if (!g.teslim) return y.code(400).send({ hata: 'Teslim tarihini yazmanızı rica ederiz.' });
      // T3-108: söz verilen teslim tarihi takvimde geçerli bir gün ve bugün veya sonrası olmalıdır.
      if (!isoGunMu(g.teslim)) return y.code(400).send({ hata: 'Teslim Tarihini takvimden gün olarak seçiniz.' });
      if (g.teslim < istanbulBugun()) return y.code(400).send({ hata: 'Teslim Tarihi bugün veya sonrası olmalıdır; geçmiş tarih söz verilemez.' });
      const h = (await b.db.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
      const adim = h.totp_gizli_sifreli && /^\d{6}$/.test(g.kod ?? '') ? totpDogrula(coz(h.totp_gizli_sifreli, b.anahtar), g.kod!, Number(h.totp_son_adim)) : null;
      // Statik 15: hesapta doğrulama uygulaması tanımlı değilse kod hiç tutmaz; kullanıcıya yanlış kod değil eksik kurulum söylenir (faktör kurulumu hesap kurtarma sürecindedir, YG-1156).
      if (!h.totp_gizli_sifreli) return y.code(409).send({ hata: 'Hesabınızda doğrulama uygulaması tanımlı olmadığından onay kodu üretilemez. Doğrulama uygulamasının hesabınıza tanımlanması için LGM ile iletişime geçiniz.' });
      if (!adim) return y.code(401).send({ hata: 'Onay kodu eşleşmedi; doğrulama uygulamanızdaki güncel kodu girmenizi rica ederiz.' /* U2-035 (K37): çözüm ortağına rica dili */ });
      await hesapGuncelle(b.db, { kimlik: o.kullanici }, { totp_son_adim: adim });
    } else if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçeyi yazmanızı rica ederiz.' });
    return islem(async (c) => {
      // DNT-59: yanıt yalnız yanıtlanmamış verilmiş siparişe yazılır; eşzamanlı Kabul/Ret birbirinin üzerine yazmaz.
      if (!(await tedarikSiparisiKayitGuncelle(c, { kimlik: esit(id), statu: 'Verildi', tedarikci_kabul: null }, { tedarikci_kabul: g.kabul ? 'Kabul' : 'Ret', tedarikci_teslim_tarihi: g.kabul ? g.teslim : null, tedarikci_red_gerekcesi: g.gerekce?.trim() ?? null })).rowCount) throw Object.assign(new Error('Bu sipariş yanıtlanmıştır.'), { statusCode: 409 });
      await bildir(c, { olay: `sp-yanit:${id}`, kullanicilar: [t.hazirlayan_ref], baslik: `${t.siparis_no} · Tedarikçi: ${g.kabul ? 'Kabul' : 'Kabul Edilmedi'}`, oncelik: g.kabul ? 'Normal' : 'Yüksek' });
      // T3-132: ret sonrası sipariş Verildi'de asılı kalmaz; hazırlayan Tedarik Uzmanına siparişi iptal edip başka tedarikçiye yönelme görevi açılır.
      if (!g.kabul) await kartAc(c, { tur: 'Sipariş Kabul Edilmedi', kategori: 'gorev', baslik: `${t.siparis_no} · Tedarikçi Kabul Etmedi`, ozet: `Gerekçe: ${g.gerekce!.trim()}. Siparişi iptal edip başka tedarikçiye yeni sipariş hazırlayınız.`, oncelik: 'Yüksek', sahipKullanici: t.hazirlayan_ref, nesneTuru: 'Sipariş', nesneKimligi: id });
      return { yanit: g.kabul ? 'Kabul' : 'Ret' };
    });
  });
  s.post('/tedarikci-portal/siparis/:id/sevk', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tedarikci(o.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tarih?: string; irsaliye?: string; tasiyici?: string; lot?: string; belge?: string; sertifika?: string };
    if (!f || !UUID.test(id)) return yok(y);
    if (g.sertifika && (!UUID.test(g.sertifika) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2::text`, [g.sertifika, f])).rowCount)) return y.code(400).send({ hata: 'Sertifika belgesini yükleyip seçiniz.' }); // YG-1088
    const t = (await b.db.query(`SELECT siparis_no, tedarikci_kabul, hazirlayan_ref FROM tedarik_siparisi WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0];
    if (!t) return yok(y);
    if (t.tedarikci_kabul !== 'Kabul') return y.code(409).send({ hata: 'Sevk bildirimi sipariş kabulünden sonra yapılır.' });
    if (!g.tarih || !g.irsaliye?.trim() || !g.tasiyici?.trim() || !g.lot?.trim() || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Sevk tarihi, irsaliye, taşıyıcı, lot ve belgeyi eklemenizi rica ederiz.' });
    // T3-108: sevk tarihi takvimde geçerli bir gün ve bugün veya öncesi olmalıdır (gelecekteki sevk bildirilmez).
    if (!isoGunMu(g.tarih)) return y.code(400).send({ hata: 'Sevk Tarihini takvimden gün olarak seçiniz.' });
    if (g.tarih > istanbulBugun()) return y.code(400).send({ hata: 'Sevk Tarihi bugün veya öncesi olmalıdır; sevk yapıldıktan sonra bildiriniz.' });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2::text AND imha_zamani IS NULL`, [g.belge, f])).rowCount) return y.code(400).send({ hata: 'Belgeyi yükleyip seçiniz.' }); // DNT-60: yalnız tedarikçinin kendi yüklediği belge
    return islem(async (c) => {
      // T3-109: aynı anda gelen iki gönderim sipariş satırı kilitlenerek sıraya girer; aynı irsaliyeyle ikinci sevk kaydı oluşmaz.
      await c.query(`SELECT 1 FROM tedarik_siparisi WHERE kimlik = $1 FOR UPDATE`, [id]);
      if ((await c.query(`SELECT 1 FROM tedarik_sevki WHERE siparis_ref = $1 AND lower(btrim(irsaliye_no)) = lower($2)`, [id, g.irsaliye!.trim()])).rowCount) throw Object.assign(new Error(`${g.irsaliye!.trim()} numaralı irsaliyeyle sevk bildirimi daha önce yapılmıştır.`), { statusCode: 409 });
      await c.query(`INSERT INTO tedarik_sevki (siparis_ref, sevk_tarihi, irsaliye_no, tasiyici, lot_no, belge_ref, giren_ref, sertifika_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, g.tarih, g.irsaliye!.trim(), g.tasiyici!.trim(), g.lot!.trim(), g.belge, o.kullanici, g.sertifika || null]);
      await bildir(c, { olay: `sevk:${id}:${g.irsaliye}`, kullanicilar: [t.hazirlayan_ref], baslik: `${t.siparis_no} · Sevk Edildi` });
      return { tamam: true };
    });
  });
  s.post('/tedarikci-portal/siparis/:id/fatura', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await tedarikci(o.kullanici); const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { no?: string; tarih?: string; tutar?: number; belge?: string };
    if (!f || !UUID.test(id)) return yok(y);
    const t = (await b.db.query(`SELECT tedarikci_kabul FROM tedarik_siparisi WHERE kimlik = $1 AND kurulus_ref = $2`, [id, f])).rows[0];
    if (!t) return yok(y);
    if (t.tedarikci_kabul !== 'Kabul') return y.code(409).send({ hata: 'Fatura sipariş kabulünden sonra girilir.' });
    if (!g.no?.trim() || !g.tarih || !(Number(g.tutar) > 0) || !g.belge || !UUID.test(g.belge)) return y.code(400).send({ hata: 'Fatura no, tarih, tutar ve belgeyi eklemenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2::text AND imha_zamani IS NULL`, [g.belge, f])).rowCount) return y.code(400).send({ hata: 'Fatura belgesini yükleyip seçiniz.' }); // DNT-60
    if ((await b.db.query(`SELECT 1 FROM tedarikci_faturasi WHERE kurulus_ref = $1 AND fatura_no = $2`, [f, g.no.trim()])).rowCount) return y.code(409).send({ hata: 'Bu fatura numarası kayıtlıdır.' });
    await tedarikciFaturasiKayitEkle(b.db, { siparis_ref: id, kurulus_ref: f, fatura_no: g.no.trim(), tarih: g.tarih, tutar_eur: g.tutar, belge_ref: g.belge, giren_ref: o.kullanici }, []);
    return { tamam: true };
  });
}
