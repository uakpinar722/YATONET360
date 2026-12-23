import type { FastifyInstance } from 'fastify';
import { belgeBagiKaydet } from './belge.js';
import { izYaz } from './denetim.js';
import { kapanisKaydet } from './kapanis.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayMakami, rolSahipleri } from './makam.js';
import { bildir } from './bildirim.js';
import { etkinRoller, kullaniciRolleri } from './yetki.js';
import { SIMDI, hesapGuncelle } from './kimlik_arayuz.js';
import { duyuruEkiniYururlugeAl } from './belge_arayuz.js';
import { onizlemeDegil } from './etkin_rol.js';

const UST_KADEME = new Set(['CEO', 'Genel Müdür Yardımcısı', 'Direktör', 'Müdür']);
const KAPSAM = ['LGM', 'Dış', 'Tümü'];

// YG-560: duyuru ekini yayımlayan yükler; yayındaki duyurunun hedefindeki kullanıcı görüntüler.
/** DNT-167: onaya giden duyurunun eki yalnız ilk makam karar vermeden önce ya da iadeden sonra değişir. */
const ekDegisir = (d: { is_karti_ref: string | null; durum: string; kart_durumu: string | null; kademe: number | null }) => !d.is_karti_ref || d.durum === 'İade Edildi' || (d.durum === 'Onay Bekliyor' && d.kart_durumu === 'Bekliyor' && d.kademe === 0);
belgeBagiKaydet('Duyuru', async (db, k, id, amac) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) return 'yok';
  const d = (await db.query(`SELECT d.yayimlayan_ref, d.durum, d.is_karti_ref, duyuru_hedefte(d.kimlik, $2) hedefte, k.zincir, k.durum AS kart_durumu, k.kademe FROM duyuru d LEFT JOIN is_karti k ON k.kimlik = d.is_karti_ref WHERE d.kimlik = $1`, [id, k])).rows[0];
  if (!d) return 'yok';
  if (amac === 'yukle') return d.yayimlayan_ref === k && ekDegisir(d) ? 'tamam' : 'yetkisiz'; // DNT-167: onaylanan duyuruya yeni ek ya da ekin yeni sürümü yüklenmez
  if (d.yayimlayan_ref === k || (d.durum === 'Yayında' && d.hedefte)) return 'tamam';
  // DNT-167: onay zincirindeki makam, onaylayacağı duyurunun ekini görür.
  if (d.zincir && (await etkinRoller(db, k, true)).some((r) => (d.zincir as string[]).includes(r.kimlik))) return 'tamam';
  return 'yetkisiz';
});

/** YG-561: dış kapsamlı duyuru üst kademe onayıyla yayımlanır. */
kapanisKaydet('Duyuru Yayımı', async (c, k, karar) => {
  const d = { Onayla: 'Yayında', Reddet: 'Reddedildi', 'Gerekçeyle İade Et': 'İade Edildi', 'Yeniden Gönder': 'Onay Bekliyor' }[karar];
  if (d) await c.query(`UPDATE duyuru SET durum = $2, yayim_zamani = CASE WHEN $2 = 'Yayında' THEN now() ELSE yayim_zamani END WHERE kimlik = $1`, [k.nesne_kimligi, d]);
  if (d === 'Yayında') { const ek = (await c.query(`SELECT ek_belge_ref FROM duyuru WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0]?.ek_belge_ref; if (ek) await duyuruEkiniYururlugeAl(c, ek); } // DNT-168
});

/**
 * SNR-K4 (CEO 22.12.2026): duyurunun onay zinciri. İlk makam hazırlayanın onay makamıdır; Uzmanın dış kullanıcıları kapsayan duyurusunda
 * ardından Genel Müdür Yardımcısı onaylar (sıralı iki adım). LGM içi Uzman duyurusu ve Müdür ve üstünün dış duyurusu tek adımdır.
 */
async function duyuruZinciri(db: Parameters<typeof onayMakami>[0], hazirlayanRol: string, uzman: boolean, kapsam: string): Promise<string[]> {
  const z = [await onayMakami(db, hazirlayanRol)];
  if (uzman && kapsam !== 'LGM') { const g = await rolId(db, 'Genel Müdür Yardımcısı'); if (g && !z.includes(g)) z.push(g); }
  return z;
}

export function iletisimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };

  // YG-560, YG-561: LGM içi duyuruyu Müdür ve üstü doğrudan yayımlar; dış kapsamda bir üst kademe onaylar; CEO onaysızdır.
  // SNR-K1 (CEO 21.12.2026, R01 dersleri): Uzman duyuru taslağını hazırlayıp onaya gönderir; her kapsamda bağlı olduğu Direktör onaylayınca yayımlanır.
  // SNR-K4 (CEO 22.12.2026): Uzmanın dış kullanıcıları kapsayan (Dış, Tümü) duyurusu sırayla iki onaydan geçer: önce birim Direktörü, sonra Genel Müdür Yardımcısı. LGM içi Uzman duyurusu yalnız Direktör onayıdır.
  // YG-1413, YG-1141: güncelleme sürüm kaydıyla birlikte sürüm notu olarak Duyuru'da yayımlanır (tüm kullanıcılar); acil platform değişikliği sonradan Ticari İşler Direktörü onayına sunulur.
  s.post('/surum-notu', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { surum?: string; notlar?: string; acil?: boolean; bilet?: string };
    const roller = await kullaniciRolleri(b.db, o.kullanici);
    if (o.grup !== 'LGM İç Rolü' || !roller.some((r) => ['Bilgi İşlem Uzmanı'].includes(r.rol_adi))) return y.code(403).send({ hata: 'Sürüm notunu Bilgi İşlem Uzmanı yayımlar.' });
    if (!g.surum?.trim() || !g.notlar?.trim()) return y.code(400).send({ hata: 'Sürüm numarası ve sürüm notu zorunludur.' });
    if (g.bilet && !/^[0-9a-f-]{36}$/i.test(g.bilet)) return y.code(400).send({ hata: 'Değişiklik bileti geçersizdir.' });
    if ((await b.db.query(`SELECT 1 FROM yazilim_surumu WHERE surum = $1`, [g.surum.trim()])).rowCount) return y.code(409).send({ hata: 'Bu sürüm numarası kayıtlıdır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`INSERT INTO duyuru (baslik, govde, zorunlu, kapsam, yayimlayan_ref, durum) VALUES ($1,$2,false,'Tümü',$3,'Yayında') RETURNING kimlik`, [`Sürüm ${g.surum.trim()}`, g.notlar.trim(), o.kullanici])).rows[0].kimlik;
      const r = (await c.query(`INSERT INTO yazilim_surumu (surum, notlar, acil, degisiklik_bileti_ref, duyuru_ref, sonradan_onay, yayimlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [g.surum.trim(), g.notlar.trim(), Boolean(g.acil), g.bilet ?? null, d, g.acil ? 'Onay Bekliyor' : null, o.kullanici])).rows[0].kimlik;
      if (g.acil) await kartAc(c, { tur: 'Acil Platform Değişikliği', baslik: `Sürüm ${g.surum.trim()} · Acil Değişiklik (Sonradan Onay)`, ozet: g.notlar.trim().slice(0, 200), oncelik: 'Yüksek', hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü')], nesneTuru: 'Yazılım Sürümü', nesneKimligi: r });
      await c.query('COMMIT');
      return { kimlik: r, duyuru: d };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.get('/surumler', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    return (await b.db.query(`SELECT surum, notlar, acil, sonradan_onay, zaman FROM yazilim_surumu ORDER BY zaman DESC LIMIT 50`)).rows;
  });
  s.post('/duyuru', oturumlu, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
    const { baslik, govde, zorunlu, kapsam, bitis, tur, hedefGruplar, hedefRoller, hedefBirimler, hedefBolgeler, yayinBaslangic, baslikEn, govdeEn } = (i.body ?? {}) as { baslik?: string; govde?: string; zorunlu?: boolean; kapsam?: string; bitis?: string; tur?: string; hedefGruplar?: string[]; hedefRoller?: string[]; hedefBirimler?: string[]; yayinBaslangic?: string; baslikEn?: string; govdeEn?: string; ekBelge?: string ; hedefBolgeler?: string[] };
    // YG-560: hedef grup, rol ve birim tanımlı değerlerden seçilir; rol adı kimliğe çevrilir.
    const liste = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.trim() !== '') : []);
    const hRol = liste(hedefRoller).length ? (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = ANY($1::text[])`, [liste(hedefRoller)])).rows.map((r) => r.kimlik as string) : [];
    if (hRol.length !== liste(hedefRoller).length) return y.code(400).send({ hata: 'Hedef rolleri listeden seçiniz.' });
    if (liste(hedefBirimler).length && (await b.db.query(`SELECT count(DISTINCT rol_sahibi_birim)::int n FROM rol WHERE rol_sahibi_birim = ANY($1::text[])`, [liste(hedefBirimler)])).rows[0].n !== new Set(liste(hedefBirimler)).size) return y.code(400).send({ hata: 'Hedef birimleri listeden seçiniz.' });
    if (yayinBaslangic && Number.isNaN(Date.parse(yayinBaslangic))) return y.code(400).send({ hata: 'Yayın başlangıcını kontrol ediniz.' });
    if (Boolean(baslikEn?.trim()) !== Boolean(govdeEn?.trim()) && govdeEn?.trim()) return y.code(400).send({ hata: 'İngilizce metin için İngilizce başlık da giriniz.' });
    if (tur !== undefined && !['Genel', 'Özel Gün', 'Diğer'].includes(tur)) return y.code(400).send({ hata: 'Duyuru türünü seçiniz.' }); // YG-563; CEO 11.12.2026: Diğer
    const turAciklamasi = (i.body as { turAciklamasi?: string }).turAciklamasi?.trim() || null;
    if (tur === 'Diğer' && (turAciklamasi?.length ?? 0) < 3) return y.code(400).send({ hata: 'Diğer seçildiğinde duyuru türünü yazınız.' });
    if (!baslik?.trim() || !kapsam || !KAPSAM.includes(kapsam)) return y.code(400).send({ hata: 'Başlık ve kapsam zorunludur.' });
    const roller = await kullaniciRolleri(b.db, o.kullanici);
    const ceo = roller.some((r) => r.rol_adi === 'CEO');
    const ust = roller.find((r) => UST_KADEME.has(r.kademe));
    const uzman = ust ? undefined : roller.find((r) => r.kademe === 'Uzman'); // SNR-K1: R01'de Müdür Yardımcısı kademesi yok
    const hazirlayan = ust ?? uzman;
    if (!hazirlayan) return y.code(403).send({ hata: 'Duyuru hazırlama yetkiniz bulunmamaktadır.' });
    const dogrudan = ceo || (kapsam === 'LGM' && Boolean(ust));
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `INSERT INTO duyuru (baslik, govde, zorunlu, kapsam, yayimlayan_ref, bitis_zamani, durum, tur, hedef_gruplar, hedef_roller, hedef_birimler, yayin_baslangic, baslik_en, govde_en, ek_belge_ref, hedef_bolgeler, tur_aciklamasi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING kimlik`,
        [baslik.trim(), govde?.trim() || null, Boolean(zorunlu), kapsam, o.kullanici, bitis || null, dogrudan ? 'Yayında' : 'Onay Bekliyor', tur ?? 'Genel', liste(hedefGruplar), hRol, liste(hedefBirimler), yayinBaslangic || null, baslikEn?.trim() || null, govdeEn?.trim() || null, null /* DNT-167: ek yalnız /duyuru/:id/ek ile, duyuruya yüklenmiş belgeden bağlanır */, liste(hedefBolgeler), tur === 'Diğer' ? turAciklamasi : null]); // YG-560
      const id = rows[0].kimlik as string;
      if (!dogrudan) {
        const zincir = await duyuruZinciri(c, hazirlayan.kimlik, Boolean(uzman), kapsam);
        const kart = await kartAc(c, { tur: 'Duyuru Yayımı', baslik: `${kapsam === 'LGM' ? 'Duyuru Onayı' : 'Dış Duyuru Onayı'} · ${baslik.trim()}`, ozet: govde?.trim() || undefined, hazirlayan: o.kullanici, zincir, nesneTuru: 'duyuru', nesneKimligi: id });
        await c.query(`UPDATE duyuru SET is_karti_ref = $2 WHERE kimlik = $1`, [id, kart]);
      }
      { const sahip = kapsam === 'LGM' ? 'İnsan Kaynakları Uzmanı' : 'Müşteri ve Paydaş Gelişim Uzmanı'; const sr = (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [sahip])).rows[0]?.kimlik; // YG-562
        const al = sr ? (await rolSahipleri(c, sr)).filter((x) => x !== o.kullanici) : []; if (al.length) await bildir(c, { olay: `duyuru-sahip:${id}`, kullanicilar: al, baslik: `Duyuru${dogrudan ? ' Yayımlandı' : ' Onaya Gönderildi'}: ${baslik.trim()}`, ozet: `Kapsam: ${kapsam}` }); }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: dogrudan ? 'Duyuru Yayımlandı' : 'Duyuru Onaya Gönderildi', nesneTuru: 'duyuru', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: id, durum: dogrudan ? 'Yayında' : 'Onay Bekliyor' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  // YG-560: ek, duyuru kaydına yüklenen belgedir; yalnız yayımlayan bağlar.
  // DNT-167: onaya giden duyurunun eki yalnız ilk makam karar vermeden önce ya da iadeden sonra değişir; onaylanan duyurunun eki sonradan değiştirilemez.
  s.post('/duyuru/:id/ek', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { belge } = (i.body ?? {}) as { belge?: string };
    const d = /^[0-9a-f-]{36}$/.test(id) ? (await b.db.query(`SELECT d.yayimlayan_ref, d.durum, d.is_karti_ref, k.durum AS kart_durumu, k.kademe FROM duyuru d LEFT JOIN is_karti k ON k.kimlik = d.is_karti_ref WHERE d.kimlik = $1`, [id])).rows[0] : null;
    if (!d || d.yayimlayan_ref !== o.kullanici) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!ekDegisir(d)) return y.code(409).send({ hata: 'Onay sürecine girmiş duyurunun eki değiştirilemez; yeni ek için yeni duyuru hazırlayınız.' });
    if (!belge || !/^[0-9a-f-]{36}$/.test(belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Duyuru' AND bag_kimligi = $2`, [belge, id])).rowCount) return y.code(400).send({ hata: 'Eki duyuruya yükleyip seçiniz.' });
    await b.db.query(`UPDATE duyuru SET ek_belge_ref = $2 WHERE kimlik = $1`, [id, belge]);
    if (d.durum === 'Yayında') await duyuruEkiniYururlugeAl(b.db, belge); // DNT-168: onaysız yayımlanan duyurunun eki hedef kitleye açılır
    return { tamam: true };
  });

  s.get('/duyuru/yetkim', oturumlu, async (i) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return { kapsamlar: [], onaysiz: [] };
    const roller = await kullaniciRolleri(b.db, o.kullanici);
    const ust = roller.find((r) => UST_KADEME.has(r.kademe));
    const uzman = ust ? undefined : roller.find((r) => r.kademe === 'Uzman');
    // YG-560: hedefleme seçenekleri (kullanıcı grubu, rol, birim).
    const secenek = { gruplar: (await b.db.query(`SELECT DISTINCT kullanici_grubu g FROM kullanici_hesabi WHERE kullanici_grubu <> 'Sistem/Hizmet Hesabı' ORDER BY 1`)).rows.map((r) => r.g as string),
      roller: (await b.db.query(`SELECT rol_adi FROM rol WHERE rol_durumu = 'Aktif' ORDER BY 1`)).rows.map((r) => r.rol_adi as string), birimler: (await b.db.query(`SELECT DISTINCT rol_sahibi_birim b FROM rol ORDER BY 1`)).rows.map((r) => r.b as string), bolgeler: (await b.db.query(`SELECT bolge FROM bolge_katsayisi ORDER BY bolge`)).rows.map((r) => r.bolge as string) }; // YG-560 bölgeler
    if (roller.some((r) => r.rol_adi === 'CEO')) return { kapsamlar: KAPSAM, onaysiz: KAPSAM, ...secenek };
    // SNR-K1: onaya giden duyurunun onay makamı ekranda adıyla yazılır (Uzman → bağlı Direktör; Direktör → Genel Müdür Yardımcısı).
    const makamAdi = async (rol: string) => (await b.db.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [await onayMakami(b.db, rol)])).rows[0]?.rol_adi as string;
    // SNR-K4: dış kapsamın onaylayanları ayrıca döner (Uzman: Direktör ve Genel Müdür Yardımcısı).
    const adlar = async (rol: string, uz: boolean) => (await b.db.query(`SELECT r.rol_adi FROM unnest($1::text[]) WITH ORDINALITY u(k, n) JOIN rol r ON r.kimlik = u.k ORDER BY u.n`, [await duyuruZinciri(b.db, rol, uz, 'Dış')])).rows.map((r) => r.rol_adi as string);
    if (ust) return { kapsamlar: KAPSAM, onaysiz: ['LGM'], onaylayan: await makamAdi(ust.kimlik), disOnaylayan: await makamAdi(ust.kimlik), ...secenek };
    if (uzman) return { kapsamlar: KAPSAM, onaysiz: [], onaylayan: await makamAdi(uzman.kimlik), disOnaylayan: (await adlar(uzman.kimlik, true)).join(' ve '), ...secenek };
    return { kapsamlar: [], onaysiz: [] };
  });

  // YG-560: okunma oranı. Hedef kitle zorunlu duyuruda kapsamdaki aktif hesaplardır.
  s.get('/duyuru/yayimlarim', oturumlu, async (i) => {
    const { rows } = await b.db.query(
      `SELECT d.kimlik, d.baslik, d.zorunlu, d.kapsam, d.durum, d.yayim_zamani, (SELECT count(*)::int FROM duyuru_okuma o WHERE o.duyuru_ref = d.kimlik) AS okuyan,
              (SELECT count(*)::int FROM kullanici_hesabi h WHERE h.hesap_durumu = 'Aktif' AND h.kullanici_grubu <> 'Sistem/Hizmet Hesabı' AND duyuru_hedefte(d.kimlik, h.kimlik)) AS hedef
         FROM duyuru d WHERE d.yayimlayan_ref = $1 ORDER BY d.yayim_zamani DESC LIMIT 50`, [i.oturum!.kullanici]);
    return rows;
  });

  // YG-1663: İç Mesajlar yalnız LGM personeli içindir; silinmez, düzeltilmez.
  const ic = async (i: { oturum?: { grup: string } }, y: { code: (n: number) => { send: (o: object) => unknown } }) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') { y.code(403).send({ hata: 'İç Mesajlar yalnız LGM personeline açıktır.' }); return false; }
    return true;
  };
  s.get('/mesaj/kisiler', oturumlu, async (i, y) => {
    if (!(await ic(i, y))) return y; // DNT-99: yanıt gönderildiyse işleyici yanıtı döndürür
    // CEO 14.12.2026: alıcı listesi roldür; parantezde rolü o sırada yürüten personel. Sıra: etkin vekâlet > asıl/olağan sahip > geçici vekil/ikiz görev.
    // Yürüteni olmayan rol en altta (kimlik null; seçilemez). Kendi yürüttüğünüz rol listede yer almaz.
    const { rows } = await b.db.query(`WITH aday AS (
        SELECT a.rol_ref rol, a.kullanici_ref k, CASE WHEN a.atama_turu IN ('Olağan', 'Asıl') THEN 2 ELSE 3 END oncelik, a.kullanici_ref asil
          FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
         WHERE a.atama_durumu = 'Aktif' AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif' AND h.kullanici_grubu = 'LGM İç Rolü' AND ${onizlemeDegil('a.kullanici_ref')}
        UNION ALL
        SELECT v.rol_ref, v.vekil_ref, 1, v.asil_ref FROM vekalet v JOIN kullanici_hesabi h ON h.kimlik = v.vekil_ref
         WHERE v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date AND h.hesap_durumu = 'Aktif' AND ${onizlemeDegil('v.vekil_ref')}
      ), yurutme AS (
        SELECT DISTINCT x.rol, x.k FROM aday x
         WHERE NOT (x.oncelik > 1 AND EXISTS (SELECT 1 FROM aday v WHERE v.rol = x.rol AND v.oncelik = 1 AND v.asil = x.k))
           AND NOT (x.oncelik = 3 AND EXISTS (SELECT 1 FROM aday s WHERE s.rol = x.rol AND s.oncelik < 3))
      )
      SELECT r.rol_adi rol, h.kimlik, h.ad_soyad FROM rol r LEFT JOIN yurutme y ON y.rol = r.kimlik LEFT JOIN kullanici_hesabi h ON h.kimlik = y.k
       WHERE r.kullanici_gruplari = 'LGM İç Rolü' AND r.rol_durumu = 'Aktif' AND (h.kimlik IS NULL OR h.kimlik <> $1)`, [i.oturum!.kullanici]);
    return (rows as { rol: string; kimlik: string | null; ad_soyad: string | null }[])
      .sort((x, z) => Number(!x.kimlik) - Number(!z.kimlik) || x.rol.localeCompare(z.rol, 'tr') || (x.ad_soyad ?? '').localeCompare(z.ad_soyad ?? '', 'tr'));
  });
  s.get('/mesaj/ic', oturumlu, async (i, y) => {
    if (!(await ic(i, y))) return y; // DNT-99: yanıt gönderildiyse işleyici yanıtı döndürür
    const k = i.oturum!.kullanici;
    const { rows } = await b.db.query(
      `SELECT m.kimlik, m.zaman, m.metin, m.okunma_zamani, m.gonderen_ref = $1 AS benden, g.ad_soyad AS gonderen, a.ad_soyad AS alici,
              CASE WHEN m.gonderen_ref = $1 THEN m.alici_ref ELSE m.gonderen_ref END AS karsi
         FROM ic_mesaj m JOIN kullanici_hesabi g ON g.kimlik = m.gonderen_ref JOIN kullanici_hesabi a ON a.kimlik = m.alici_ref
        WHERE $1 IN (m.gonderen_ref, m.alici_ref) ORDER BY m.zaman DESC LIMIT 200`, [k]);
    return rows;
  });
  s.post('/mesaj/ic', oturumlu, async (i, y) => {
    if (!(await ic(i, y))) return y; // DNT-99: yanıt gönderildiyse işleyici yanıtı döndürür
    const o = i.oturum!; const { alici, metin } = (i.body ?? {}) as { alici?: string; metin?: string };
    if (!alici || !metin?.trim()) return y.code(400).send({ hata: 'Alıcı ve mesaj zorunludur.' });
    if (metin.length > 4000) return y.code(400).send({ hata: 'Mesajın 4.000 karakter içinde kalmasını rica ederiz.' });
    if (alici === o.kullanici) return y.code(400).send({ hata: 'Mesaj için başka bir alıcı seçmenizi rica ederiz.' });
    const v = await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE kimlik = $1 AND kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif'`, [alici]);
    if (!v.rowCount) return y.code(400).send({ hata: 'Alıcı geçersizdir.' });
    const { rows } = await b.db.query(`INSERT INTO ic_mesaj (gonderen_ref, alici_ref, metin) VALUES ($1,$2,$3) RETURNING kimlik`, [o.kullanici, alici, metin.trim()]);
    return { kimlik: rows[0].kimlik };
  });
  s.post('/mesaj/ic/okundu', oturumlu, async (i, y) => {
    if (!(await ic(i, y))) return y; // DNT-99: yanıt gönderildiyse işleyici yanıtı döndürür
    const { karsi } = (i.body ?? {}) as { karsi?: string };
    await b.db.query(`UPDATE ic_mesaj SET okunma_zamani = now() WHERE alici_ref = $1 AND gonderen_ref = $2 AND okunma_zamani IS NULL`, [i.oturum!.kullanici, karsi]);
    return { tamam: true };
  });

  // YG-519: dış kullanıcı kanalını kendisi seçer; iş bildirimleri kapatılamaz (YG-520).
  s.post('/profil/kanal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { kanal } = (i.body ?? {}) as { kanal?: string };
    if (o.grup === 'LGM İç Rolü') return y.code(403).send({ hata: 'Kanal tercihi dış kullanıcılar içindir.' });
    if (!kanal || !['E-posta', 'SMS', 'WhatsApp'].includes(kanal)) return y.code(400).send({ hata: 'Geçersiz kanal.' });
    await hesapGuncelle(b.db, { kimlik: o.kullanici }, { bildirim_kanali: kanal, guncelleme_zamani: SIMDI });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bildirim Kanalı Değişti', yeni: { kanal }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}

/** YG-1413: acil platform değişikliğinin sonradan onayı. */
kapanisKaydet('Acil Platform Değişikliği', async (c, k, karar) => {
  if (karar !== 'Onayla' && karar !== 'Reddet') return;
  await c.query(`UPDATE yazilim_surumu SET sonradan_onay = $2 WHERE kimlik = $1`, [k.nesne_kimligi, karar === 'Onayla' ? 'Onaylandı' : 'Reddedildi']);
});
