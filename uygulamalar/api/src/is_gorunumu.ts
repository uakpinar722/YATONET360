import { izYaz } from './denetim.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { kullaniciIzinleri } from './yetki.js';
import { haftaAnahtari } from './uyum_tarama.js';
import { UUID, istanbulBugun } from './yat.js';
import { uygunsuzlukGuncelleDirektorSorumluBirim } from './kalite_arayuz.js';
import { ETKIN_ROL_ATAMASI, onizlemeDegil } from './etkin_rol.js';
import { OPERASYON_EKIBI, SPI_BIRIMI, TEKNIK_EKIBI, TOD_BIRIMI } from './birim.js';

type Rol = { rol_adi: string; kademe: string; birim: string };
const TEDARIK = ['Tedarik Uzmanı'];
const BITMIS = ['Tamamlandı', 'Kapalı', 'İptal', 'Yerine Geçti'];
const BASLAMAMIS = ['Taslak', 'İç Onayda', 'Kabul Bekliyor', 'Başlangıç Kontrolünde'];
const GUN = 86_400_000;
const roller = async (db: Pool, k: string): Promise<Rol[]> => (await db.query(`SELECT r.rol_adi, r.kademe, r.rol_sahibi_birim birim FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows;
const ustYonetim = (r: Rol) => r.birim === 'Üst Yönetim' || r.kademe === 'Direktör' || r.rol_adi === 'Genel Müdür Yardımcısı' || r.rol_adi === 'CEO';
/** YG-811, YG-364: firma adı yalnız Firma Yönetimi, Operasyon ekibi (Operasyon Müdürü, Dosya Sorumlusu) ve üst yönetime görünür. ORG-B1: ekip rol listesiyle korunur. */
export const firmaAdiGorur = (l: Rol[]) => l.some((r) => r.birim === SPI_BIRIMI || OPERASYON_EKIBI.includes(r.rol_adi) || ustYonetim(r) || r.rol_adi === 'Strateji ve Paydaş İlişkileri Direktörü');
const tumIsler = (l: Rol[]) => l.some((r) => r.birim === SPI_BIRIMI || OPERASYON_EKIBI.includes(r.rol_adi) || TEKNIK_EKIBI.includes(r.rol_adi) || ustYonetim(r));
const tarihStr = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);

/** YG-812, YG-813: planlanan konum; izin, nöbet ve keşif kayıtlarından kendiliğinden oluşur, elle girilmez. Anlık GPS kullanılmaz. */
export async function konumPlani(db: Pool, kisiler: string[], bugun = new Date()): Promise<{ kimlik: string; ad: string; gunler: { tarih: string; konum: string; tatil?: string | null }[] }[]> {
  const gunler = Array.from({ length: 7 }, (_, n) => tarihStr(new Date(bugun.getTime() + n * GUN)));
  const ilk = gunler[0]!; const son = gunler[6]!;
  const ad = (await db.query(`SELECT kimlik, ad_soyad FROM kullanici_hesabi WHERE kimlik = ANY($1) ORDER BY ad_soyad`, [kisiler])).rows;
  const izin = (await db.query(`SELECT personel_ref k, baslangic::text b, bitis::text s FROM izin_talebi WHERE durum = 'Onaylandı' AND personel_ref = ANY($1) AND bitis >= $2::date AND baslangic <= $3::date`, [kisiler, ilk, son])).rows;
  const nobet = (await db.query(`SELECT v.kullanici_ref k, (v.baslangic AT TIME ZONE 'Europe/Istanbul')::date::text b, (v.bitis AT TIME ZONE 'Europe/Istanbul')::date::text s FROM nobet_vardiyasi v JOIN nobet_cizelgesi c ON c.kimlik = v.cizelge_ref WHERE c.durum = 'Yürürlükte' AND v.aktif AND v.kullanici_ref = ANY($1) AND v.bitis >= $2::date AND v.baslangic < $3::date + 1`, [kisiler, ilk, son])).rows;
  const kesif = (await db.query(`SELECT k.sorumlu_ref k, (k.planlanan_baslangic AT TIME ZONE 'Europe/Istanbul')::date::text b, (k.planlanan_bitis AT TIME ZONE 'Europe/Istanbul')::date::text s, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.konum FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.durum <> 'Durduruldu' AND k.sorumlu_ref = ANY($1) AND k.planlanan_bitis >= $2::date AND k.planlanan_baslangic < $3::date + 1 ORDER BY k.planlanan_baslangic`, [kisiler, ilk, son])).rows;
  const icinde = (t: string, x: { b: string; s: string }) => x.b <= t && t <= x.s;
  // CEO 11.12.2026: resmî tatil günü ekranda ayrı renkte ve adıyla gösterilir.
  const tatil = new Map((await db.query(`SELECT tarih::text t, ad FROM resmi_tatil WHERE tarih BETWEEN $1::date AND $2::date`, [ilk, son])).rows.map((r) => [r.t as string, r.ad as string]));
  return ad.map((p) => ({
    kimlik: p.kimlik, ad: p.ad_soyad,
    gunler: gunler.map((t) => {
      const tt = tatil.get(t) ?? null;
      if (izin.some((x) => x.k === p.kimlik && icinde(t, x))) return { tarih: t, konum: 'İzinli', tatil: tt }; // yalnız İzinli yazar
      const ks = kesif.filter((x) => x.k === p.kimlik && icinde(t, x));
      const parca = ks.map((x) => (x.b < t && t < x.s ? `Yolda · ${x.dosya_no}` : `${x.konum} · ${x.dosya_no}`));
      if (nobet.some((x) => x.k === p.kimlik && icinde(t, x))) parca.push('Nöbetçi');
      // CEO 11.12.2026: aksine kayıt (keşif, nöbet, izin) yoksa cumartesi, pazar ve resmî tatilde konum Tatil yazar.
      const haftaSonu = [0, 6].includes(new Date(`${t}T12:00:00Z`).getUTCDay());
      return { tarih: t, konum: parca.length ? parca.join(' / ') : haftaSonu || tt ? 'Tatil' : 'Merkez Ofis', tatil: tt };
    }),
  }));
}

/** YG-1584: Dosya Sorumlusu atama kuyruğu; öncelik sınıfı, sonra hizmet süresinin dolmasına en az kalan, sonra geliş sırası. */
const OP_KUYRUK = `SELECT d.kimlik, d.dosya_no, d.oncelik, y.yat_adi, d.olusturma_zamani, (SELECT min(s.bitis) FROM dosya_sure s WHERE s.dosya_ref = d.kimlik AND s.tamamlanma IS NULL) son FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref
        WHERE d.statu = 'Açılış Kontrolünde' AND NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Dosya Sorumlusu' AND a.bitis_zamani IS NULL)
        ORDER BY CASE d.oncelik WHEN 'Kritik' THEN 0 WHEN 'Yüksek' THEN 1 WHEN 'Normal' THEN 2 ELSE 3 END, son NULLS LAST, d.olusturma_zamani LIMIT 50`;
/** YG-1588: teknik atama kuyruğu (Teknik Uzman veya Teknik Müdür eksik dosyalar). */
const TEK_KUYRUK = `SELECT d.kimlik, d.dosya_no, d.oncelik, y.yat_adi, (SELECT min(s.bitis) FROM dosya_sure s WHERE s.dosya_ref = d.kimlik AND s.tamamlanma IS NULL) son,
        array_remove(ARRAY[CASE WHEN NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND a.bitis_zamani IS NULL) THEN 'Teknik Uzman' END,
          CASE WHEN NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL) THEN 'Teknik Müdür' END], NULL) eksik
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.statu = 'Açılış Kontrolünde'
        AND (NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol IN ('Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND a.bitis_zamani IS NULL) OR NOT EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL))
      ORDER BY CASE d.oncelik WHEN 'Kritik' THEN 0 WHEN 'Yüksek' THEN 1 WHEN 'Normal' THEN 2 ELSE 3 END, son NULLS LAST, d.olusturma_zamani LIMIT 50`;

export function isGorunumuYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  // YG-814–817: iş birimi iş emri; tedarik kolunda sipariş. Listeler iş emri başlangıç, kabul/teslim ve sipariş kayıtlarından oluşur.
  // YG-1685: Kalite Uzmanının atandığı dosyalardaki açık kontrol noktaları ve Kritik uygunsuzluklar (acil kart; kontrol noktası kapatılmaz).
  s.get('/kalite-pano', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = await roller(b.db, o.kullanici);
    if (!l.some((r) => r.rol_adi === 'Kalite Uzmanı')) return yok(y);
    const kapsam = `EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = e.dosya_ref AND a.kullanici_ref = $1 AND a.rol = 'Kalite Uzmanı' AND a.bitis_zamani IS NULL)`;
    const noktalar = (await b.db.query(`SELECT n.kimlik, n.kontrol_noktasi_no, n.nokta_turu, n.kalem, n.kontrol_ozelligi, n.planlanan_zaman, n.sonuc, e.is_emri_no, d.dosya_no, e.kabul_sinifi
      FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE n.serbest_birakma_zamani IS NULL AND ${kapsam} ORDER BY n.planlanan_zaman LIMIT 100`, [o.kullanici])).rows;
    const kritik = (await b.db.query(`SELECT u.kimlik, u.uygunsuzluk_no, d.dosya_no, u.gercek_durum FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref JOIN is_emri e ON e.dosya_ref = d.kimlik WHERE u.sinif = 'Kritik' AND u.statu NOT IN ('Kapalı', 'Geçersiz') AND ${kapsam} GROUP BY u.kimlik, u.uygunsuzluk_no, d.dosya_no, u.gercek_durum`, [o.kullanici])).rows;
    return { noktalar, kritik };
  });
  // YG-1691, YG-1693: Kalite Uzmanı ve Hukuk, Risk ve Uyum Direktörüne tüm açık Kritik uygunsuzluklar acil kart olarak (karar seviyesi; günlük izleme).
  s.get('/kalite/kritik-uygunsuzluklar', oturumlu, async (i, y) => {
    const rl = (await roller(b.db, i.oturum!.kullanici)).map((r) => r.rol_adi as string);
    // KAT4-T1, KLT-2 (a): Direktör yokken Genel Müdür Yardımcısı Direktör makamında karar verir (vekâleten).
    if (!rl.includes('Hukuk, Risk ve Uyum Direktörü') && (await (await import('./kalite_ortak.js')).direktorMakami(b.db, i.oturum!.kullanici)).vekaleten) rl.push('Hukuk, Risk ve Uyum Direktörü');
    if (!rl.some((r) => ['Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'Teknik Müdür'].includes(r))) return rl.includes('Genel Müdür Yardımcısı') ? [] : yok(y); // EKS-8 (KLT-1): Teknik Müdür ortak karar makamıdır. DNT-12: Direktör varken GMY'nin bölümü boş liste alır (404 değil; Direktörün dolu olup olmadığını ekran bilemez).
    const l = (await b.db.query(`SELECT u.ortak_karar_turu, u.kimlik, u.uygunsuzluk_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, u.gercek_durum, u.statu, u.sinif, u.emniyet_isareti, u.olusturma_zamani, u.direktor_sorumlu_birim, u.direktor_hedef_tarihi::text direktor_hedef FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE (u.sinif = 'Kritik' OR u.emniyet_isareti) AND u.statu NOT IN ('Kapalı', 'Geçersiz') ORDER BY u.olusturma_zamani LIMIT 50`)).rows;
    // EKS-8: iki makamın ortak karar durumu; sıra kişinin makamındaysa ve kişi bu turda başka makamda karar vermediyse siraBende.
    const { ortakKararOku } = await import('./kalite_ortak.js');
    return Promise.all(l.map(async ({ ortak_karar_turu: t, ...u }) => { const ok = await ortakKararOku(b.db, 'Kritik Uygunsuzluk Kararı', u.kimlik, t); return { ...u, ortakKarar: ok.durum, siraBende: !ok.karar_verenler.includes(i.oturum!.kullanici) && ok.durum.sira.some((m) => rl.includes(m)) }; }));
  });
  // YG-1694: Kritik ve emniyet işaretli uygunsuzlukta Hukuk, Risk ve Uyum Direktörü kapanış için sorumlu birimi ve hedef tarihi "Kararı Kaydet" ile tanımlar.
  s.post('/uygunsuzluk/:id/direktor-karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { birim?: string; hedef?: string; not?: string };
    if (!/^[0-9a-f-]{36}$/i.test(id) || !(await roller(b.db, o.kullanici)).some((r) => r.rol_adi === 'Hukuk, Risk ve Uyum Direktörü')) return yok(y);
    if (!g.birim?.trim() || !g.hedef || !/^\d{4}-\d{2}-\d{2}$/.test(g.hedef)) return y.code(400).send({ hata: 'Sorumlu birimi ve hedef tarihi giriniz.' });
    const u = (await uygunsuzlukGuncelleDirektorSorumluBirim(b.db, [id, g.birim.trim(), g.hedef, g.not?.trim() || null, o.kullanici])).rows[0];
    if (!u) return y.code(409).send({ hata: 'Karar yalnız açık Kritik veya emniyet işaretli uygunsuzlukta kaydedilir.' });
    const { bildir } = await import('./bildirim.js'); const { rolSahipleri } = await import('./makam.js');
    const km = (await b.db.query(`SELECT kimlik FROM rol WHERE rol_adi = ANY($1::text[])`, [['Hukuk, Risk ve Uyum Direktörü', 'Teknik Müdür']])).rows.map((r) => r.kimlik as string);
    const al: string[] = []; for (const r of km) al.push(...await rolSahipleri(b.db, r));
    await bildir(b.db, { olay: `rkd-karar:${id}:${Date.now()}`, kullanicilar: al, baslik: `Direktör Kararı: ${u.uygunsuzluk_no}`, ozet: `Sorumlu: ${g.birim.trim()} · Hedef: ${g.hedef.split('-').reverse().join('.')}${g.not?.trim() ? ` · ${g.not.trim()}` : ''}`, oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kritik Uygunsuzluk Direktör Kararı', nesneTuru: 'Uygunsuzluk', nesneKimligi: id, yeni: { birim: g.birim.trim(), hedef: g.hedef }, gerekce: g.not?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-1585: Raporlarım; hazırlanan teknik raporların durumu yalnız "[Makam] Kontrolünde", "Onaylandı" (son 30 gün) veya "İade Edildi" olarak gösterilir; ara onaylar ayrıca bildirilmez.
  s.get('/raporlarim', oturumlu, async (i) => {
    const o = i.oturum!;
    return (await b.db.query(`SELECT r.kimlik, r.rapor_no, r.rapor_turu, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, CASE r.durum WHEN 'Onaylı' THEN 'Onaylandı' WHEN 'Kontrolde' THEN coalesce((SELECT x.rol_adi FROM is_karti k JOIN rol x ON x.kimlik = k.zincir[k.kademe + 1] WHERE k.tur = 'Teknik Rapor' AND k.nesne_kimligi = r.kimlik::text AND k.durum = 'Bekliyor' ORDER BY k.olusturma_zamani DESC LIMIT 1), 'Onay Makamı') || ' Kontrolünde' ELSE r.durum END durum
      FROM teknik_rapor r JOIN dosya d ON d.kimlik = r.dosya_ref WHERE r.hazirlayan_ref = $1 AND (r.durum IN ('Kontrolde', 'İade Edildi') OR (r.durum = 'Onaylı' AND r.olusturma_zamani > now() - interval '30 days')) ORDER BY r.olusturma_zamani DESC LIMIT 30`, [o.kullanici])).rows;
  });
  // YG-1586, YG-1587: teknik gözetim panosu. Teknik Müdür tüm açık dosyaları kapsar; Teknik Uzman yükü gösterilmez.
  s.get('/teknik-pano', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = await roller(b.db, o.kullanici);
    const mudur = l.some((r) => ['Teknik Müdür'].includes(r.rol_adi)); const ty = l.some((r) => r.rol_adi === 'Teknik Müdür');
    if (!mudur && !ty) return yok(y);
    const dosyalar = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.oncelik, d.statu, y.yat_adi,
        (SELECT CASE WHEN r.durum = 'Kontrolde' THEN coalesce((SELECT x.rol_adi FROM is_karti k JOIN rol x ON x.kimlik = k.zincir[k.kademe + 1] WHERE k.tur = 'Teknik Rapor' AND k.nesne_kimligi = r.kimlik::text AND k.durum = 'Bekliyor' LIMIT 1), 'Makam') || ' Kontrolünde' ELSE r.durum END FROM teknik_rapor r WHERE r.dosya_ref = d.kimlik ORDER BY r.olusturma_zamani DESC LIMIT 1) rapor
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND ($1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.rol = 'Teknik Müdür' AND a.bitis_zamani IS NULL))
      ORDER BY CASE d.oncelik WHEN 'Kritik' THEN 0 WHEN 'Yüksek' THEN 1 WHEN 'Normal' THEN 2 ELSE 3 END, d.dosya_no LIMIT 200`, [mudur, o.kullanici])).rows;
    const { sahaSorumlusuGerekceleri, sahaSorumlusuHedefi, SS_IKAZ } = await import('./dosya.js'); const uyarilar: { dosya: string; dosya_no: string; tur: string; ozet: string; oncelik?: string; hedef?: string | null; baslangic?: string | null; ikazlar?: { tur: string; zaman: string; alici: string }[] }[] = [];
    for (const d of dosyalar) {
      if (!(await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [d.kimlik])).rowCount) { const g = await sahaSorumlusuGerekceleri(b.db, d.kimlik); if (g.length) { const h = await sahaSorumlusuHedefi(b.db, d.kimlik); const iz = (await b.db.query(`SELECT ad, zaman FROM zamanlanmis_is WHERE anahtar = $1 AND ad = ANY($2)`, [d.kimlik, [SS_IKAZ.onUyari, SS_IKAZ.asim]])).rows; // SSU-1
          uyarilar.push({ dosya: d.kimlik, dosya_no: d.dosya_no, tur: 'Saha Koordinatörü Gerekiyor', ozet: g.join(', '), oncelik: d.oncelik, hedef: h?.bitis.toISOString() ?? null, baslangic: h?.baslangic.toISOString() ?? null,
            ikazlar: iz.map((x) => ({ tur: x.ad === SS_IKAZ.asim ? 'Süre aşımı bildirildi' : 'Ön uyarı gönderildi', zaman: x.zaman, alici: x.ad === SS_IKAZ.asim ? 'Teknik Müdür ve Teknik ve Operasyon Direktörü' : 'Teknik Müdür' })) }); } }
    }
    for (const u of (await b.db.query(`SELECT u.dosya_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, u.uygunsuzluk_no, u.sinif FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE u.statu NOT IN ('Kapalı', 'Geçersiz') AND u.sinif IN ('Majör', 'Kritik') AND u.dosya_ref = ANY($1::uuid[])`, [dosyalar.map((d) => d.kimlik)])).rows)
      uyarilar.push({ dosya: u.dosya_ref, dosya_no: u.dosya_no, tur: `${u.sinif} Uygunsuzluk`, ozet: u.uygunsuzluk_no });
    // YG-1588: Teknik Müdürde ciddi tehlikeyle durdurulan dosyalar (Karar Seviyesi: Siz) ve teknik atama kuyruğu (öncelik → kalan süre → geliş).
    const tm = l.some((r) => r.rol_adi === 'Teknik Müdür');
    const durdurulan = !tm ? [] : (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, (SELECT e.durdurma_nedeni FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu = 'Durduruldu' LIMIT 1) neden FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.calisma_durduruldu AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')`)).rows;
    const kuyruk = tm ? (await b.db.query(TEK_KUYRUK)).rows : undefined; // YG-1587: Teknik Müdür vekili atamayı yalnız vekâlette Atama sayfasında yapar
    await notEkle(dosyalar, 'Teknik Müdür');
    // YG-1588: zorluk katsayısı bekleyen dosyalar (teklif onayından 8 saat) Teknik Müdür panosunda ayrı bölümde.
    const zorluk = !tm ? [] : (await b.db.query(`SELECT k.nesne_kimligi kimlik, d.dosya_no, y.yat_adi, k.son_zaman son FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi JOIN yat y ON y.kimlik = d.yat_ref WHERE k.tur = 'Zorluk Katsayısı Girişi' AND k.durum = 'Bekliyor' ORDER BY k.son_zaman NULLS LAST LIMIT 50`)).rows;
    // YG-1588: Onarım Yöntem Raporu onayı ve muadil parça eşdeğerliği Teknik Müdür ekranında ayrı bölümlerde; onay kartı Onayınızı Bekleyenler'de kalır.
    const yontem = !tm ? [] : (await b.db.query(`SELECT r.kimlik, r.rapor_no, r.dosya_ref, d.dosya_no, y.yat_adi, r.muadil_parcalar, r.olusturma_zamani, k.kimlik kart, k.son_zaman son
        FROM yontem_raporu r JOIN dosya d ON d.kimlik = r.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN is_karti k ON k.nesne_kimligi = r.kimlik::text AND k.nesne_turu = 'Onarım Yöntem Raporu' AND k.durum = 'Bekliyor'
       WHERE r.durum = 'Onayda' ORDER BY r.olusturma_zamani LIMIT 100`)).rows;
    const muadil = !tm ? [] : (await b.db.query(`SELECT DISTINCT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, r.rapor_no, p muadil, EXISTS (SELECT 1 FROM onayli_parca o WHERE o.muadil_parca_no = p) listede
        FROM yontem_raporu r JOIN dosya d ON d.kimlik = r.dosya_ref, unnest(r.muadil_parcalar) p WHERE r.durum IN ('Onayda', 'Onaylı') AND d.statu NOT IN ('Kapalı') ORDER BY listede, d.dosya_no LIMIT 200`)).rows;
    // Gezinme düğmeleri yalnız işi yapan role: atama POST /dosya/:id/ekip izniyle (dosya.ata.teknik), katsayı POST /dosya/:id/zorluk ile aynı rol (Teknik Müdür).
    const atar = (await kullaniciIzinleri(b.db, o.kullanici)).includes('dosya.ata.teknik');
    return { dosyalar, uyarilar, mudur, durdurulan, kuyruk, zorluk, yontem, muadil, atar, zorlukGirer: tm };
  });
  // YG-1690: aktif iş emri olan dosyada eksik kalite planı (onaylı), kabul matrisi (gereklilik satırı) veya muayene ve test planı (kontrol noktası).
  const KALITE_MD = ['Kalite Uzmanı'];
  s.get('/kalite/eksik-planlar', oturumlu, async (i, y) => {
    if (!(await roller(b.db, i.oturum!.kullanici)).some((r) => KALITE_MD.includes(r.rol_adi))) return yok(y);
    return (await b.db.query(`SELECT * FROM (SELECT d.kimlik, d.dosya_no, y.yat_adi,
        NOT EXISTS (SELECT 1 FROM kalite_plani p WHERE p.dosya_ref = d.kimlik AND p.durum = 'Onaylı') plan_yok,
        NOT EXISTS (SELECT 1 FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = d.kimlik) matris_yok,
        NOT EXISTS (SELECT 1 FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref WHERE e.dosya_ref = d.kimlik) itp_yok,
        (SELECT max(z.olay_zamani) FROM denetim_izi z WHERE z.eylem = 'Kalite Eksikliği Bildirildi' AND z.nesne_kimligi = d.kimlik::text) bildirim
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.statu NOT IN ('İptal', 'Yerine Geçti', 'Tamamlandı'))) x
      WHERE plan_yok OR matris_yok OR itp_yok ORDER BY dosya_no LIMIT 100`)).rows;
  });
  s.post('/dosya/:id/kalite-eksikligi-bildir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await roller(b.db, o.kullanici)).some((r) => KALITE_MD.includes(r.rol_adi))) return yok(y);
    const d = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0]; if (!d) return yok(y);
    const e = (await b.db.query(`SELECT NOT EXISTS (SELECT 1 FROM kalite_plani p WHERE p.dosya_ref = $1 AND p.durum = 'Onaylı') plan_yok, NOT EXISTS (SELECT 1 FROM gereklilik_satiri g JOIN kalite_plani p ON p.kimlik = g.plan_ref WHERE p.dosya_ref = $1) matris_yok, NOT EXISTS (SELECT 1 FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref WHERE e.dosya_ref = $1) itp_yok`, [id])).rows[0];
    const eksik = [e.plan_yok && 'kalite planı', e.matris_yok && 'kabul matrisi', e.itp_yok && 'muayene ve test planı'].filter(Boolean) as string[];
    if (!eksik.length) return y.code(409).send({ hata: 'Dosyada eksik kalite belgesi yoktur.' });
    const alici = (await b.db.query(`SELECT DISTINCT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol IN ('Teknik Uzman', 'Teknik Müdür')`, [id])).rows.map((r) => r.kullanici_ref as string);
    if (!alici.length) return y.code(409).send({ hata: 'Dosyada Teknik Uzman veya Teknik Müdür ataması yoktur.' });
    const { bildir } = await import('./bildirim.js'); const { izYaz } = await import('./denetim.js');
    await bildir(b.db, { olay: `kalite-eksik:${id}:${Date.now()}`, kullanicilar: alici, baslik: `${d.dosya_no} · Kalite Belgesi Eksik`, ozet: `İş emri açılan dosyada ${eksik.join(', ')} eksiktir; tamamlamanızı rica ederiz.`, oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kalite Eksikliği Bildirildi', nesneTuru: 'Dosya', nesneKimligi: id, gerekce: eksik.join(', '), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { eksik };
  });
  // YG-1586: dosyaya atanmış Teknik Müdür Saha Koordinatörü ihtiyacını bildirir; atama ayrı onay aranmadan Teknik Müdürdedir.
  s.post('/dosya/:id/saha-sorumlusu-bildir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!/^[0-9a-f-]{36}$/.test(id) || !(await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount) return yok(y);
    const d = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    const g = await (await import('./dosya.js')).sahaSorumlusuGerekceleri(b.db, id);
    const { bildir } = await import('./bildirim.js'); const { rolSahipleri } = await import('./makam.js'); const { rolId } = await import('./ihbar.js');
    await bildir(b.db, { olay: `ss-bildir:${id}:${istanbulBugun()}`, kullanicilar: await rolSahipleri(b.db, await rolId(b.db, 'Teknik Müdür')), baslik: `${d.dosya_no} · Saha Koordinatörü Gerekiyor`, ozet: g.length ? g.join(', ') : 'Teknik Müdür bildirimi', oncelik: 'Yüksek' });
    return { tamam: true };
  });
  // YG-1582, YG-1586: haftalık gözetim notu; dosyada etkin Operasyon Müdürü veya Teknik Müdür olan yazar, hafta içinde günceller.
  const hafta = () => haftaAnahtari(new Date(Date.now() + 3 * 3_600_000));
  const notEkle = async (l: { kimlik: string; gozetim_notu?: string | null }[], rol: string) => {
    if (!l.length) return;
    const n = new Map((await b.db.query(`SELECT dosya_ref::text, notu FROM gozetim_notu WHERE rol = $1 AND hafta = $2 AND dosya_ref = ANY($3::uuid[])`, [rol, hafta(), l.map((x) => x.kimlik)])).rows.map((r) => [r.dosya_ref as string, r.notu as string]));
    for (const x of l) x.gozetim_notu = n.get(x.kimlik) ?? null;
  };
  s.post('/dosya/:id/gozetim-notu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const notu = String(((i.body ?? {}) as { notu?: string }).notu ?? '').trim();
    if (!UUID.test(id)) return yok(y);
    const rol = (await b.db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol IN ('Operasyon Müdürü', 'Teknik Müdür') AND bitis_zamani IS NULL ORDER BY rol LIMIT 1`, [id, o.kullanici])).rows[0]?.rol as string | undefined;
    if (!rol) return yok(y);
    if (!notu) return y.code(400).send({ hata: 'Gözetim notunu yazmanızı rica ederiz.' });
    await b.db.query(`INSERT INTO gozetim_notu (dosya_ref, rol, hafta, notu, yazan_ref) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (dosya_ref, rol, hafta) DO UPDATE SET notu = EXCLUDED.notu, yazan_ref = EXCLUDED.yazan_ref, zaman = now()`, [id, rol, hafta(), notu, o.kullanici]);
    return { tamam: true };
  });
  // YG-1582, YG-1583: Operasyon panosu. Operasyon Müdürü tüm aktif dosyaları kapsar.
  /**
   * YG-1583, YG-1587: Atama sayfası vekile yalnız vekâlette görünür: Operasyon Müdürü vekâletinde Dosya Sorumlusu, Teknik Müdür vekâletinde
   * Teknik Uzman, Teknik Müdür ve Saha Koordinatörü ataması. YATONET önerisi en düşük yüklü ve dolu olmayan kişidir; atama kabul adımı olmadan yürürlüğe girer.
   */
  s.get('/atama-sayfasi', oturumlu, async (i) => {
    const o = i.oturum!;
    const v = (await b.db.query(`SELECT r.rol_adi FROM vekalet v JOIN rol r ON r.kimlik = v.rol_ref WHERE v.vekil_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date`, [o.kullanici])).rows.map((r) => r.rol_adi as string);
    if (!v.includes('Operasyon Müdürü') && !v.includes('Teknik Müdür')) return {};
    const { kapasiteYuku, kapasiteSiniri } = await import('./dosya.js');
    const ekip = async (rol: string) => {
      const l = (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad ad FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND r.rol_adi = $1 AND h.hesap_durumu = 'Aktif' AND h.kimlik <> $2 AND NOT EXISTS (SELECT 1 FROM vekalet v WHERE v.asil_ref = h.kimlik AND v.durum = 'Aktif' AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)` /* R01: vekâlet bırakan (izinli) asıl, dosya rolüne önerilmez */, [rol, o.kullanici])).rows as { kimlik: string; ad: string; yuk: number; ust: number | null }[];
      for (const e of l) { e.yuk = Number(await kapasiteYuku(b.db, e.kimlik, rol)); e.ust = (await kapasiteSiniri(b.db, rol)) ?? null; }
      return l.sort((a, c) => a.yuk - c.yuk || a.ad.localeCompare(c.ad, 'tr'));
    };
    const oneri = (l: { kimlik: string; yuk: number; ust: number | null }[]) => l.find((e) => e.ust === null || e.yuk < e.ust)?.kimlik ?? null;
    const sonuc: Record<string, unknown> = {};
    if (v.includes('Operasyon Müdürü')) {
      const ds = await ekip('Dosya Sorumlusu');
      sonuc.operasyon = { vekaletRolu: 'Operasyon Müdürü', ekip: { 'Dosya Sorumlusu': ds }, kuyruk: (await b.db.query(OP_KUYRUK)).rows.map((k) => ({ ...k, eksik: ['Dosya Sorumlusu'], oneri: { 'Dosya Sorumlusu': oneri(ds) } })) };
    }
    if (v.includes('Teknik Müdür')) {
      const e = { 'Teknik Uzman': await ekip('Teknik Uzman'), 'Teknik Müdür': await ekip('Teknik Müdür'), 'Saha Koordinatörü': await ekip('Saha Koordinatörü') };
      sonuc.teknik = { vekaletRolu: 'Teknik Müdür', ekip: e, kuyruk: (await b.db.query(TEK_KUYRUK)).rows.map((k) => ({ ...k, oneri: Object.fromEntries((k.eksik as string[]).map((r) => [r, oneri(e[r as keyof typeof e] ?? [])])) })) };
    }
    return sonuc;
  });
  s.get('/operasyon-pano', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = await roller(b.db, o.kullanici);
    const mudur = l.some((r) => ['Operasyon Müdürü'].includes(r.rol_adi)); const oy = l.some((r) => r.rol_adi === 'Operasyon Müdürü');
    if (!mudur && !oy) return yok(y);
    const kapsam = `d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND ($1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.rol = 'Operasyon Müdürü' AND a.bitis_zamani IS NULL))`;
    const dosyalar = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.oncelik, d.statu, d.asama, y.yat_adi, h.ad_soyad dosya_sorumlusu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE ${kapsam} ORDER BY CASE d.oncelik WHEN 'Kritik' THEN 0 WHEN 'Yüksek' THEN 1 WHEN 'Normal' THEN 2 ELSE 3 END, d.dosya_no LIMIT 200`, [mudur, o.kullanici])).rows;
    const ids = dosyalar.map((x) => x.kimlik as string);
    const mudahale = [
      ...(await b.db.query(`SELECT k.baslik, k.son_zaman, 'Gecikmiş Görev' tur FROM is_karti k WHERE k.durum = 'Bekliyor' AND k.son_zaman < now() AND k.nesne_turu = 'Dosya' AND k.nesne_kimligi = ANY($1::text[]) AND k.tur <> 'İlerleme Özetini Gönder' ORDER BY k.son_zaman LIMIT 50`, [ids])).rows,
      ...(await b.db.query(`SELECT k.baslik, k.son_zaman, 'Gönderilmemiş İlerleme Özeti' tur FROM is_karti k WHERE k.durum = 'Bekliyor' AND k.tur = 'İlerleme Özetini Gönder' AND k.son_zaman < now() AND k.nesne_kimligi = ANY($1::text[]) LIMIT 50`, [ids])).rows,
      ...(await b.db.query(`SELECT d.dosya_no || ' · Beklemede ' || (current_date - x.olusturma_zamani::date) || '. gün · ' || x.neden baslik, x.hedef_tarih::text son_zaman, 'Beklemede 10. Gün' tur FROM beklemede_isareti x JOIN dosya d ON d.kimlik = x.dosya_ref WHERE x.kaldirilma_zamani IS NULL AND x.olusturma_zamani <= now() - interval '10 days' AND x.dosya_ref = ANY($1::uuid[])`, [ids])).rows,
    ];
    // YG-1484: önemli (Kritik veya Yüksek öncelikli) açık şikâyet Operasyon ekibince izlenir.
    if (mudur) mudahale.push(...(await b.db.query(`SELECT d.dosya_no || ' · ' || g.kayit_no || ' · ' || coalesce(g.sikayet_konusu, '') baslik, g.yanit_son::text son_zaman, 'Önemli Şikâyet' tur FROM garanti_sikayet g JOIN dosya d ON d.kimlik = g.dosya_ref
      WHERE g.statu <> 'Kapalı' AND g.oncelik IN ('Kritik', 'Yüksek') AND EXISTS (SELECT 1 FROM unnest(g.kayit_turu) x WHERE x ILIKE 'şik%' OR x ILIKE 'Şik%') ORDER BY g.olusturma_zamani LIMIT 20`)).rows);
    const ekip = (await b.db.query(`SELECT DISTINCT h.kimlik, h.ad_soyad FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} AND r.rol_adi = 'Dosya Sorumlusu' AND h.hesap_durumu = 'Aktif' ORDER BY h.ad_soyad`)).rows;
    const { kapasiteYuku, kapasiteSiniri } = await import('./dosya.js'); const ust = (await kapasiteSiniri(b.db, 'Dosya Sorumlusu')) ?? 25;
    for (const e of ekip) e.yuk = await kapasiteYuku(b.db, e.kimlik, 'Dosya Sorumlusu');
    const dolu = ekip.filter((e) => e.yuk >= ust * 0.8); const bos = ekip.filter((e) => e.yuk <= ust * 0.5).sort((a, c) => a.yuk - c.yuk);
    const oneri = dolu.length && bos.length ? `${dolu.map((e) => e.ad_soyad).join(', ')} kapasitesinin %80'ine ulaştı; yeni dosyalar ${bos.slice(0, 2).map((e) => e.ad_soyad).join(', ')} üzerinden dengelenebilir (öneri Operasyon Müdürüne).` : null;
    // YG-1584: atama kuyruğu (yalnız Müdürlük); öncelik sınıfı, sonra hizmet süresinin dolmasına en az kalan, sonra geliş sırası; önerilen Dosya Sorumlusu en düşük yüklü ve %100 olmayan kişi.
    const kuyruk = l.some((r) => r.rol_adi === 'Operasyon Müdürü') ? (await b.db.query(OP_KUYRUK)).rows : undefined; // YG-1583: Operasyon Müdürü vekili atamayı yalnız vekâlette Atama sayfasında yapar
    // CEO 11.12.2026: atamayı yapan kişi kendini atayamaz (görev ayrılığı); öneri en düşük yüklü başka Dosya Sorumlusudur.
    const oneriKisi = ekip.filter((e) => e.yuk < ust && e.kimlik !== i.oturum!.kullanici).sort((a, c) => a.yuk - c.yuk)[0];
    const onerilen = oneriKisi?.ad_soyad ?? null; const onerilenKimlik = oneriKisi?.kimlik ?? null;
    await notEkle(dosyalar, 'Operasyon Müdürü');
    // YG-1583: Kapanış Bekleyenler (yalnız Müdürlük); nihai kapanış özeti onayda/iadede veya koşullu kabulde açık iş kalemi bulunan dosyalar, en yakın koşul bitişi önce.
    const kapanis = !mudur ? [] : (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, n.durum ozet_durumu, k.kosul_bitis::text kosul_bitis, (k.kosul_bitis - current_date) kalan_gun, k.acik
      FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN nihai_kapanis_ozeti n ON n.dosya_ref = d.kimlik AND n.durum IN ('Onayda', 'İade')
      LEFT JOIN LATERAL (SELECT a.kosul_bitis, (SELECT count(*)::int FROM acik_is_kalemi p WHERE p.kabul_ref = a.kimlik AND p.kapanis_zamani IS NULL) acik FROM kabul_kaydi a WHERE a.dosya_ref = d.kimlik AND a.kabul_turu = 'Koşullu Kabul' AND EXISTS (SELECT 1 FROM acik_is_kalemi p WHERE p.kabul_ref = a.kimlik AND p.kapanis_zamani IS NULL) ORDER BY a.kosul_bitis LIMIT 1) k ON true
      WHERE d.statu NOT IN ('Kapalı', 'Teknik Kapalı') AND (n.dosya_ref IS NOT NULL OR k.kosul_bitis IS NOT NULL) ORDER BY k.kosul_bitis NULLS LAST, d.dosya_no LIMIT 50`)).rows;
    return { dosyalar, mudur, kapanis, mudahale, ekip: ekip.map((e) => ({ ad: e.ad_soyad, yuk: e.yuk, ust })), oneri, kuyruk: kuyruk?.map((k) => ({ ...k, onerilen, onerilenKimlik })) };
  });
  s.get('/is-listeleri', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const l = await roller(b.db, o.kullanici); const adGorur = firmaAdiGorur(l);
    const tedarik = l.some((r) => TEDARIK.includes(r.rol_adi));
    const ortalamaKesifDakika = Number((await b.db.query(`SELECT round(avg(extract(epoch FROM saha_cikis_zamani - kesif_tarihi) / 60))::int d FROM kesif WHERE durum = 'Tamamlandı' AND kesif_tarihi IS NOT NULL AND saha_cikis_zamani > kesif_tarihi`)).rows[0].d ?? 0) || null; // YG-818
    if (tedarik) {
      const sp = (await b.db.query(`SELECT s.kimlik, s.siparis_no, d.dosya_no, x.yat_adi, k.ticari_unvan tedarikci, s.statu, s.teslim_tarihi::text, (SELECT max(m.bekletme_baslangic) FROM malzeme_giris_kabulu m WHERE m.siparis_ref = s.kimlik) teslim_zamani, h.ad_soyad sorumlu FROM tedarik_siparisi s JOIN dosya d ON d.kimlik = s.dosya_ref JOIN yat x ON x.kimlik = d.yat_ref JOIN kurulus k ON k.kimlik = s.kurulus_ref JOIN kullanici_hesabi h ON h.kimlik = s.hazirlayan_ref WHERE s.statu <> 'İptal' ORDER BY s.teslim_tarihi`)).rows;
      const simdi = Date.now();
      return {
        tur: 'Sipariş', ortalamaKesifDakika,
        tamamlanan: sp.filter((x) => ['Teslim Alındı', 'Kapalı'].includes(x.statu) && x.teslim_zamani && simdi - +new Date(x.teslim_zamani) <= 3 * GUN),
        devamEden: sp.filter((x) => ['Verildi', 'Kısmi Teslim'].includes(x.statu)).map((x) => ({ ...x, gecikti: x.teslim_tarihi < tarihStr(new Date()) })).sort((a, c) => Number(c.gecikti) - Number(a.gecikti)),
        planli: sp.filter((x) => ['Taslak', 'Onay Bekliyor'].includes(x.statu)),
      };
    }
    const tum = tumIsler(l) || (await kullaniciIzinleri(b.db, o.kullanici)).includes('dosya.tum');
    const ie = (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.statu, d.dosya_no, d.kimlik dosya, x.yat_adi, k.ticari_unvan cozum_ortagi, d.ana_teknik_brans brans, h.ad_soyad sorumlu, e.baslangic_tarihi::text baslangic, e.hedef_bitis_tarihi::text hedef,
        coalesce((SELECT max(a.olusturma_zamani) FROM kabul_kaydi a WHERE a.is_emri_ref = e.kimlik AND a.kabul_turu IN ('Teknik Kabul', 'Koşullu Kabul', 'Nihai Kabul')), (SELECT max(t.teslim_zamani) FROM teslim_kaydi t WHERE t.dosya_ref = d.kimlik AND t.durum LIKE 'Teslim Edildi%'), e.kapanis_zamani) tamamlanma
      FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat x ON x.kimlik = d.yat_ref JOIN kurulus k ON k.kimlik = e.kurulus_ref LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref
      WHERE e.statu NOT IN ('İptal', 'Yerine Geçti') AND NOT EXISTS (SELECT 1 FROM is_emri n WHERE n.is_emri_no = e.is_emri_no AND n.surum > e.surum)
        AND ($1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.bitis_zamani IS NULL) OR d.dosya_sorumlusu_ref = $2
          OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a JOIN rol_atamasi ra ON ra.kullanici_ref = a.kullanici_ref AND ra.atama_durumu = 'Aktif' JOIN rol r ON r.kimlik = ra.rol_ref WHERE a.dosya_ref = d.kimlik AND a.bitis_zamani IS NULL AND r.rol_sahibi_birim = ANY($3::text[])))`, [tum, o.kullanici, l.filter((r) => r.kademe === 'Müdür').map((r) => r.birim)])).rows // YG-1084: müdür birimindeki personelin dosyalarını görür
      .map((x) => ({ ...x, cozum_ortagi: adGorur ? x.cozum_ortagi : null }));
    const bugun = tarihStr(new Date()); const simdi = Date.now();
    return {
      tur: 'İş Emri', ortalamaKesifDakika,
      tamamlanan: ie.filter((x) => BITMIS.includes(x.statu) && x.tamamlanma && simdi - +new Date(x.tamamlanma) <= 3 * GUN).sort((a, c) => +new Date(c.tamamlanma) - +new Date(a.tamamlanma)), // YG-815
      devamEden: ie.filter((x) => !BITMIS.includes(x.statu) && !BASLAMAMIS.includes(x.statu) && x.baslangic && x.baslangic <= bugun).map((x) => ({ ...x, gecikti: Boolean(x.hedef && x.hedef < bugun) })).sort((a, c) => Number(c.gecikti) - Number(a.gecikti) || String(a.hedef).localeCompare(String(c.hedef))), // YG-816
      planli: ie.filter((x) => !BITMIS.includes(x.statu) && (BASLAMAMIS.includes(x.statu) || !x.baslangic || x.baslangic > bugun)).sort((a, c) => (a.baslangic ? (c.baslangic ? a.baslangic.localeCompare(c.baslangic) : -1) : 1)), // YG-817: belirsiz olanlar sonda
    };
  });

  // YG-812: kişinin kendisi, amirleri (aynı birimde Müdür ve üstü), Teknik ve Operasyon Direktörlüğü personeli (ORG-B1), GMY, CEO ve CEO Asistanı görür; dış kullanıcı göremez.
  // YG-1631: kişinin kendi 7 günlük konum planı (Bugün şeridi).
  s.get('/konum-plani/ben', oturumlu, async (i, y) => i.oturum!.grup !== 'LGM İç Rolü' ? yok(y) : (await konumPlani(b.db, [i.oturum!.kullanici]))[0]?.gunler ?? []);
  s.get('/konum-plani', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const l = await roller(b.db, o.kullanici);
    const genel = l.some((r) => r.birim === TOD_BIRIMI ||r.rol_adi === 'Genel Müdür Yardımcısı' || r.rol_adi === 'CEO' || r.rol_adi === 'CEO Asistanı'); // KNM-2 (CEO 24.12.2026): CEO Asistanı da tüm personelin planını görür
    const amirBirim = l.filter((r) => ['Müdür', 'Direktör'].includes(r.kademe)).map((r) => r.birim);
    const kisiler = (await b.db.query(`SELECT DISTINCT h.kimlik FROM kullanici_hesabi h JOIN rol_atamasi a ON a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif' AND ${onizlemeDegil('a.kullanici_ref')} JOIN rol r ON r.kimlik = a.rol_ref WHERE h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif' AND ($1 OR h.kimlik = $2 OR r.rol_sahibi_birim = ANY($3::text[]))`, [genel, o.kullanici, amirBirim])).rows.map((r) => r.kimlik as string);
    // YG-1694: İç Denetim personelinin 7 günlük konum planı Direktör ekranında gösterilmez; yalnız izin durumu görünür (bağımsızlık).
    const gizli = l.some((r) => r.rol_adi === 'Hukuk, Risk ve Uyum Direktörü') && !genel ? new Set((await b.db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND r.rol_sahibi_birim = 'Hukuk, Risk ve Uyum Direktörlüğü' AND a.kullanici_ref <> $1`, [o.kullanici])).rows.map((r) => r.kullanici_ref as string)) : new Set<string>();
    const plan = await konumPlani(b.db, kisiler.length ? kisiler : [o.kullanici]);
    // YG-1690: Risk Uzmanı görevini asıl rolüyle birlikte taşıyan kişi ekip sayfasında "İkiz Görev" etiketiyle gösterilir.
    const ikiz = new Set((await b.db.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND r.rol_adi = 'Risk Uzmanı' AND a.kullanici_ref = ANY($1) AND EXISTS (SELECT 1 FROM rol_atamasi b2 JOIN rol r2 ON r2.kimlik = b2.rol_ref WHERE b2.kullanici_ref = a.kullanici_ref AND b2.atama_durumu = 'Aktif' AND r2.rol_adi <> 'Risk Uzmanı')`, [plan.map((p) => p.kimlik)])).rows.map((r) => r.kullanici_ref as string));
    return { kisiler: plan.map((p) => ({ ...p, ikiz: ikiz.has(p.kimlik) })).map((p) => gizli.has(p.kimlik) ? { ...p, gizli: true, gunler: p.gunler.map((x) => ({ tarih: x.tarih, konum: x.konum === 'İzinli' ? 'İzinli' : 'Görevde' })) } : p) };
  });

  // YG-810, YG-811: dosya haritası; konum bağlama noktasıyla eşleşir, bölge özetleri ve dosya özet kartı. Sigorta kullanıcısı yalnız kendi dosyalarını görür.
  s.get('/dosya-haritasi', oturumlu, async (i, y) => {
    const o = i.oturum!;
    let kosul = 'false'; const p: unknown[] = [];
    if (o.grup === 'LGM İç Rolü') {
      const l = await roller(b.db, o.kullanici);
      const tum = tumIsler(l) || (await kullaniciIzinleri(b.db, o.kullanici)).includes('dosya.tum');
      p.push(tum, o.kullanici); kosul = `($1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.bitis_zamani IS NULL))`;
    } else if (o.grup.startsWith('Sigorta')) {
      const sir = (await b.db.query(`SELECT sigortaci_adi FROM sigorta_kullanici WHERE kullanici_ref = $1`, [o.kullanici])).rows[0]?.sigortaci_adi ?? '';
      p.push(sir, o.kullanici); kosul = `(lower(s.sigortaci_adi) = lower($1) OR EXISTS (SELECT 1 FROM dosya_tarafi e WHERE e.dosya_ref = d.kimlik AND e.taraf_rolu = 'Eksper' AND e.kullanici_ref = $2 AND e.aktif))`;
    } else return yok(y);
    const lgm = o.grup === 'LGM İç Rolü';
    const rows = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.statu, d.oncelik, d.tahmini_teslim_tarihi::text hedef, h.ad_soyad sorumlu, d.guncelleme_zamani son_islem,
        EXISTS (SELECT 1 FROM beklemede_isareti x WHERE x.dosya_ref = d.kimlik AND x.kaldirilma_zamani IS NULL) beklemede, n.ad nokta, n.bolge, n.enlem::float8 enlem, n.boylam::float8 boylam
      FROM dosya d LEFT JOIN dosya_sigorta_kaydi s ON s.dosya_ref = d.kimlik LEFT JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref
        LEFT JOIN LATERAL (SELECT ad, bolge, enlem, boylam FROM baglama_noktasi n WHERE n.enlem IS NOT NULL AND (n.mukerrer_karari IS DISTINCT FROM 'Birleştirildi') AND (lower(d.konum) LIKE '%' || lower(n.ad) || '%' OR lower(n.ad) LIKE '%' || lower(d.konum) || '%') ORDER BY length(n.ad) DESC LIMIT 1) n ON true
      WHERE d.statu IN ('Açılış Kontrolünde', 'Aktif', 'Kontrollü Askıda') AND ${kosul}`, p)).rows;
    const bolgeler = new Map<string, { bolge: string; devamEden: number; beklemede: number; oncelik: Record<string, number> }>();
    // CEO 16.12.2026: dosyası olmayan bölge de 0 sayılarla gösterilir; bölgeler numara sırasıyla.
    for (const r of (await b.db.query(`SELECT DISTINCT bolge FROM baglama_noktasi WHERE bolge IS NOT NULL`)).rows) bolgeler.set(r.bolge, { bolge: r.bolge, devamEden: 0, beklemede: 0, oncelik: {} });
    for (const r of rows) {
      const k = r.bolge ?? 'Konumu Eşleşmeyen'; const x = bolgeler.get(k) ?? { bolge: k, devamEden: 0, beklemede: 0, oncelik: {} as Record<string, number> };
      x.devamEden++; if (r.beklemede) x.beklemede++; x.oncelik[String(r.oncelik)] = (x.oncelik[String(r.oncelik)] ?? 0) + 1; bolgeler.set(k, x);
    }
    return {
      bolgeler: [...bolgeler.values()].sort((a, c) => (parseInt(a.bolge, 10) || 99) - (parseInt(c.bolge, 10) || 99) || a.bolge.localeCompare(c.bolge, 'tr')),
      dosyalar: rows.filter((r) => r.enlem != null).map((r) => ({ kimlik: r.kimlik, dosyaNo: r.dosya_no, statu: r.beklemede ? 'Beklemede' : r.statu, oncelik: r.oncelik, sorumlu: lgm ? r.sorumlu : null, sonIslem: r.son_islem, hedef: r.hedef, nokta: r.nokta, bolge: r.bolge, enlem: r.enlem, boylam: r.boylam })),
    };
  });
}
