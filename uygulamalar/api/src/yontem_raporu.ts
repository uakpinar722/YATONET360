import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { belgeUret } from './belge_uret.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, rolId } from './ihbar.js';
import { kartAc, kartGuncelle, kartKapat, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { metinGetir } from './metin.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { PROSES } from './proses.js';
import { UUID, anahtarla } from './yat.js';
import { prosesSiniriEkleYontemRaporu } from './proses_arayuz.js';

type Db = PoolClient | Baglam['db'];
const TU = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)']; const KART = 'Onarım Yöntem Raporu';
type Sinir = { tur: string; sicaklikMin: number | null; sicaklikMax: number | null; nemMin: number | null; nemMax: number | null };

/**
 * YNT-3 (CEO 01.01.2027, A; YNT-1 branş kuralının yerine): Onarım Yöntem Raporu hiçbir branşta kendiliğinden istenmez, varsayılan "Gerekmez".
 * Teknik Müdür keşif paketinin onay ekranında tek "Onarım yöntem raporu gerekli" kutusunu işaretlerse dosyada rapor istenir.
 */
export async function yontemIstendi(db: Db, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT yontem_raporu_gerekli FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]?.yontem_raporu_gerekli);
}

/** İş emrinin branş metni: formdan gelen branş ve onaylı teklif kalemlerinin kartela ana branşları. */
export async function isEmriBransMetni(db: Db, g: { brans?: string | null; teklif?: string | null; siralar?: number[] | null }): Promise<string> {
  const l = g.teklif ? (await db.query(`SELECT DISTINCT m.ana_brans FROM fiyat_teklifi_kalemi k JOIN kartela_kalemi m ON m.kod = k.kartela_kodu AND m.surum = k.kartela_surumu WHERE k.teklif_ref = $1 AND k.onay_durumu = 'Onaylandı' AND ($2::int[] IS NULL OR k.sira_no = ANY($2))`, [g.teklif, g.siralar ?? null])).rows.map((r) => r.ana_brans as string) : [];
  return [g.brans ?? '', ...l].filter(Boolean).join('; ');
}

/** İZL-5: rapor gerekirken hazırlanmamışsa dosyanın Teknik Uzmanına (yoksa Teknik Müdürüne) açılan görev; rapor onaya gidince kapanır. */
export const HAZIRLA_KART = 'Onarım Yöntem Raporunu Hazırla';
/** İZL-5: kim ne yapar; onarım iş emri taslağı rapor onaylanınca kendiliğinden onaya gider (yontemOnaySonrasiTaslak). */
export const YONTEM_YONLENDIRME = 'Onarım Yöntem Raporunu dosyanın Teknik Uzmanı hazırlar, Teknik Müdür onaylar; onaylanınca iş emri kendiliğinden onaya gider.';

/** YG-1454: onaysız ON iş emri açılmaz; muadil parçada yat sahibi onayı (ONY-07) aranır. taslak: onarım iş emri taslağı (rapor onaylanınca kendiliğinden gider). */
export async function yontemEngeli(db: Db, dosya: string, taslak = false): Promise<string | null> {
  const r = (await db.query(`SELECT muadil_parcalar FROM yontem_raporu WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY onay_zamani DESC LIMIT 1`, [dosya])).rows[0];
  if (!r) {
    if ((await db.query(`SELECT 1 FROM yontem_raporu WHERE dosya_ref = $1 AND durum = 'Onayda'`, [dosya])).rowCount) return `Bu iş için Onarım Yöntem Raporu gereklidir; rapor Teknik Müdür onayındadır.${taslak ? ' Onaylanınca iş emri kendiliğinden onaya gider.' : ' Onaylanınca iş emrini veriniz.'}`;
    return `Bu iş için Teknik Müdürün onayladığı Onarım Yöntem Raporu gereklidir. ${taslak ? YONTEM_YONLENDIRME : 'Onarım Yöntem Raporunu dosyanın Teknik Uzmanı hazırlar, Teknik Müdür onaylar.'}`;
  }
  for (const p of r.muadil_parcalar as string[]) if (!(await db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-07' AND durum = 'Onaylandı' AND metin LIKE '%' || $2 || '%' LIMIT 1`, [dosya, p])).rowCount) return `Muadil parça için yat sahibi onayı bekleniyor: ${p}.`;
  return null;
}

/** Onaylı rapordaki proses sınırları ON iş emrine aktarılır; dayanak rapor numarasıdır. */
export async function yontemSinirAktar(c: PoolClient, isEmri: string, dosya: string): Promise<void> {
  const r = (await c.query(`SELECT rapor_no, sinirlar, hazirlayan_ref FROM yontem_raporu WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY onay_zamani DESC LIMIT 1`, [dosya])).rows[0];
  if (!r) return;
  for (const s of r.sinirlar as Sinir[]) await prosesSiniriEkleYontemRaporu(c, [isEmri, s.tur, s.sicaklikMin, s.sicaklikMax, s.nemMin, s.nemMax, `Onarım Yöntem Raporu ${r.rapor_no}`, r.hazirlayan_ref]);
}

/**
 * İZL-5: rapor gerekiyor ve dosyada Onaylı ya da Onayda rapor yoksa dosyanın Teknik Uzmanına (yoksa Teknik Müdürüne, o da yoksa Teknik Müdür rolüne)
 * "Onarım Yöntem Raporunu Hazırla" görevi açılır; aynı dosyada açık görev varsa ikincisi açılmaz. Açıldıysa true.
 */
export async function yontemHazirlaKartiAc(c: Db, dosya: string): Promise<boolean> {
  if (!(await yontemIstendi(c, dosya))) return false; // YNT-3: kart yalnız Teknik Müdür "Onarım yöntem raporu gerekli" kutusunu işaretlediyse açılır
  if ((await c.query(`SELECT 1 FROM yontem_raporu WHERE dosya_ref = $1 AND durum IN ('Onaylı', 'Onayda')`, [dosya])).rowCount) return false;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Bekliyor', 'İade Edildi')`, [HAZIRLA_KART, dosya])).rowCount) return false;
  const d = (await c.query(`SELECT dosya_no, oncelik FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; if (!d) return false;
  const kisi = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND bitis_zamani IS NULL AND rol = ANY($2) ORDER BY array_position($2, rol), olusturma_zamani DESC LIMIT 1`, [dosya, [...TU, 'Teknik Müdür']])).rows[0]?.kullanici_ref as string | undefined;
  await kartAc(c as PoolClient, { tur: HAZIRLA_KART, kategori: 'gorev', baslik: `${d.dosya_no} · Onarım Yöntem Raporunu Hazırla`, ozet: `Teknik Müdür bu dosyada Onarım Yöntem Raporu istedi. ${YONTEM_YONLENDIRME}`, oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', ...(kisi ? { sahipKullanici: kisi } : { sahipRol: await rolId(c as PoolClient, 'Teknik Müdür') }), nesneTuru: 'Dosya', nesneKimligi: dosya });
  return true;
}

/**
 * İZL-5: rapor onaylanınca yöntem raporu yüzünden onaya gidemeyen onarım iş emri taslağı, dosyanın Teknik Müdürü adına kendiliğinden onaya gönderilir
 * (bütün iş emri denetimleri yine çalışır). Başka bir engel çıkarsa taslak kalır ve kontrol görevinin özeti yeni engelle güncellenir. Gönderildiyse true.
 */
export async function yontemOnaySonrasiTaslak(c: PoolClient, dosya: string): Promise<boolean> {
  const om = await import('./firma_onarim.js');
  const t = await om.onarimTaslagi(c, dosya); if (!t) return false;
  const kart = (await c.query(`SELECT kimlik, ozet FROM is_karti WHERE tur = $1 AND nesne_kimligi = $2 AND durum = 'Bekliyor' ORDER BY olusturma_zamani DESC LIMIT 1`, [om.ONARIM_KONTROL, t.kimlik])).rows[0];
  if (!kart) return false;
  const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0]?.kullanici_ref as string | undefined;
  const ic = (await import('./firma.js')).isEmriIcCagri;
  if (!tm || !ic) return false;
  await c.query('SAVEPOINT izl5_onarim_gonder');
  const r = await ic(c, tm, dosya, { taslak: t.kimlik });
  if (r.kod === 200) {
    await c.query('RELEASE SAVEPOINT izl5_onarim_gonder');
    await izYaz(c, { aktor: null, eylem: 'Onarım İş Emri Kendiliğinden Onaya Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: t.kimlik, yeni: { no: t.is_emri_no, neden: 'Onarım Yöntem Raporu onaylandı' }, sonuc: 'Başarılı', kanal: 'Sistem' });
    return true;
  }
  await c.query('ROLLBACK TO SAVEPOINT izl5_onarim_gonder');
  const engel = String(r.govde.hata ?? 'İş emri kendiliğinden onaya gönderilemedi.');
  const { kartGuncelle } = await import('./is_motoru.js');
  const yeni = String(kart.ozet ?? '').replace(/Kendiliğinden onaya gönderilemedi: .*? Eksiği giderip/, `Kendiliğinden onaya gönderilemedi: Onarım Yöntem Raporu onaylandı; kalan engel: ${engel} Eksiği giderip`);
  await kartGuncelle(c, { kimlik: kart.kimlik }, { ozet: yeni });
  return false;
}

/**
 * YNT-3 (CEO 01.01.2027, karar 108): yöntem raporu gerekli işaretlenmemiş dosyalarda YNT-3 öncesinden kalan açık "Onarım Yöntem Raporunu Hazırla" kartları
 * "Gerekmez (YNT-3)" notuyla kapanır (özet başına not yazılır, kart Tamamlandı olur, iz kaydı düşer). Zamanlanmış işte dakikada bir çalışır; kapanan sayısını döner.
 */
export async function ynt3BosKartlariKapat(db: Db): Promise<number> {
  const l = (await db.query(`SELECT k.kimlik, k.ozet FROM is_karti k LEFT JOIN dosya d ON d.kimlik::text = k.nesne_kimligi WHERE k.tur = $1 AND k.durum IN ('Bekliyor', 'İade Edildi') AND NOT coalesce(d.yontem_raporu_gerekli, false)`, [HAZIRLA_KART])).rows as { kimlik: string; ozet: string | null }[];
  for (const k of l) {
    await kartGuncelle(db as PoolClient, { kimlik: k.kimlik }, { ozet: `Gerekmez (YNT-3): Teknik Müdür bu dosyada yöntem raporu istemedi. ${k.ozet ?? ''}`.trim() });
    await kartlariKapat(db as PoolClient, { kimlik: k.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Tamamlandı');
    await izYaz(db as PoolClient, { aktor: null, eylem: 'Yöntem Raporu Görevi Kapatıldı', nesneTuru: 'İş Kartı', nesneKimligi: k.kimlik, yeni: { not: 'Gerekmez (YNT-3)' }, sonuc: 'Başarılı', kanal: 'Sistem' });
  }
  return l.length;
}

/** İZL-5 kurulum eşitlemesi (tekrar çalıştırılabilir): yöntem raporu engeliyle bekleyen onarım taslaklarının dosyasında Hazırla görevi yoksa açılır. Açılan sayısı. */
export async function izl5Esitle(c: PoolClient): Promise<number> {
  const l = (await c.query(`SELECT DISTINCT e.dosya_ref FROM is_emri e JOIN is_karti k ON k.nesne_kimligi = e.kimlik::text AND k.tur = 'Onarım İş Emrini Kontrol Et' AND k.durum = 'Bekliyor'
    WHERE e.is_emri_turu = 'ON' AND e.statu = 'Taslak' AND e.yayim_zamani IS NULL AND k.ozet LIKE '%Onarım Yöntem Raporu gereklidir%'`)).rows;
  let n = 0; for (const x of l) if (await yontemHazirlaKartiAc(c, x.dosya_ref)) n++;
  return n;
}

/** YNT-2, K-192: onaylanan rapor yat sahibine bilgi PDF'i olarak gider; e-posta yoksa Dosya Sorumlusu iletir; vefat işaretli dosyada gönderilmez. */
async function bilgiNushasiGonder(c: PoolClient, rapor: string, dosya: string): Promise<void> {
  const d = (await c.query(`SELECT d.dosya_no, d.yazisma_dili, d.vefat_isareti, d.dosya_sorumlusu_ref, y.yat_adi, t.eposta FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d || d.vefat_isareti) return;
  const metin = await metinGetir(c, 'BLD-91', dilKod(d.yazisma_dili), { Yat: d.yat_adi, Yacht: d.yat_adi });
  await belgeUret(c, { tur: 'Yöntem Bilgi Nüshası', nesne: rapor, dosya, gonder: d.eposta ? { olay: `bld91:${rapor}`, eposta: d.eposta, konu: `${d.dosya_no} Onarım Yöntemi`, metin } : undefined });
  if (!d.eposta && d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Yöntem Bilgi Nüshası İletimi', kategori: 'gorev', baslik: `${d.dosya_no} · Yöntem Bilgi Nüshası`, ozet: 'Yat sahibinin e-postası kayıtlı değil; nüshayı dosya belgelerinden alıp iletiniz.', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

kapanisKaydet(KART, async (c, k, karar, yapan) => {
  const r = (await c.query(`SELECT kimlik, dosya_ref FROM yontem_raporu WHERE kimlik = $1 AND durum = 'Onayda'`, [k.nesne_kimligi])).rows[0];
  if (!r) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE yontem_raporu SET durum = 'Yerine Geçti' WHERE dosya_ref = $1 AND durum = 'Onaylı'`, [r.dosya_ref]);
    await c.query(`UPDATE yontem_raporu SET durum = 'Onaylı', onaylayan_ref = $2, onay_zamani = now() WHERE kimlik = $1`, [r.kimlik, yapan]);
    await bilgiNushasiGonder(c, r.kimlik, r.dosya_ref); // YNT-2
    await yontemOnaySonrasiTaslak(c, r.dosya_ref); // İZL-5: bekleyen onarım taslağı kendiliğinden onaya gider
  } else if (karar === 'Reddet') {
    await c.query(`UPDATE yontem_raporu SET durum = 'Reddedildi' WHERE kimlik = $1`, [r.kimlik]);
    if (await (await import('./firma_onarim.js')).onarimTaslagi(c, r.dosya_ref)) await yontemHazirlaKartiAc(c, r.dosya_ref); // İZL-5: taslak hâlâ rapor bekliyor
  }
  else if (karar === 'Gerekçeyle İade Et') await c.query(`UPDATE yontem_raporu SET durum = 'İade Edildi' WHERE kimlik = $1`, [r.kimlik]);
});

export function yontemRaporuYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const ALANLAR = `kimlik, rapor_no, durum, kapsam, malzeme_tablosu, uygulama_sirasi, eszamanli_yapilamaz, muadil_parcalar, sinirlar, onay_zamani, (SELECT coalesce(jsonb_agg(jsonb_build_object('malzeme', f->>'malzeme', 'bolge', f->>'bolge')), '[]') FROM jsonb_array_elements(coalesce(veri_foyleri, '[]'::jsonb)) f) veri_foyleri`;

  s.get('/dosya/:id/yontem-raporu', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (i.oturum!.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    const raporlar = (await b.db.query(`SELECT ${ALANLAR} FROM yontem_raporu WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`, [id])).rows;
    // YNT-3: ekran bölümü yalnız Teknik Müdür rapor istediyse veya rapor varsa görünür; hazırlayabilir bilgisi ekipteki Teknik Uzmanlıktan gelir (sunucu kuralıyla aynı).
    if ((i.query as { ozet?: string }).ozet === '1') return { gerekli: await yontemIstendi(b.db, id), raporlar, hazirlar: Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [id, i.oturum!.kullanici, TU])).rowCount) };
    return raporlar;
  });

  // K-192: firmaya ON iş emrinin bağlayıcı eki olarak görünür; yalnız onaylı son sürüm.
  s.get('/firma-portal/is-emri/:id/yontem-raporu', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    const e = (await b.db.query(`SELECT e.dosya_ref, e.is_emri_turu FROM is_emri e JOIN kurulus_kullanici x ON x.kurulus_ref = e.kurulus_ref WHERE e.kimlik = $1 AND x.kullanici_ref = $2 AND e.statu NOT IN ('Taslak', 'İç Onayda', 'İptal')`, [id, i.oturum!.kullanici])).rows[0];
    if (!e) return yok(y);
    return (await b.db.query(`SELECT rapor_no, kapsam, malzeme_tablosu, uygulama_sirasi, eszamanli_yapilamaz, sinirlar, (SELECT coalesce(jsonb_agg(jsonb_build_object('malzeme', f->>'malzeme', 'bolge', f->>'bolge')), '[]') FROM jsonb_array_elements(coalesce(veri_foyleri, '[]'::jsonb)) f) veri_foyleri FROM yontem_raporu WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY onay_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0] ?? null;
  });

  s.post('/dosya/:id/yontem-raporu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kapsam?: string; malzeme?: string; sira?: string; eszamanli?: string; cizim?: string; muadil?: string[]; sinirlar?: Partial<Sinir>[]; veriFoyleri?: { malzeme?: string; bolge?: string; belge?: string }[] };
    if (!UUID.test(id)) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [id, o.kullanici, TU])).rowCount) return y.code(403).send({ hata: 'Onarım Yöntem Raporunu dosyanın ekibindeki Teknik Uzman hazırlar; bu dosyada Teknik Uzman olarak atanmadığınız için rapor ekleyemezsiniz.' });
    { const eksik = [!g.kapsam?.trim() && 'Yöntem Kapsamı', !g.sira?.trim() && 'Uygulama Sırası', !g.malzeme?.trim() && 'Malzeme Tablosu'].filter((x): x is string => Boolean(x)); if (eksik.length) return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    if (g.cizim && !UUID.test(g.cizim)) return y.code(400).send({ hata: 'Çizim belgesi geçersizdir.' });
    // YG-133: her malzeme için veri föyü; föy dosyaya yüklenmiş belge olmalıdır.
    const foyler = (g.veriFoyleri ?? []).map((x) => ({ malzeme: String(x.malzeme ?? '').trim(), bolge: String(x.bolge ?? '').trim() || null, belge: String(x.belge ?? '') }));
    { const eksik = !foyler.length ? ['Malzeme Veri Föyü'] : foyler.flatMap((x, n) => [!x.malzeme && `Malzeme ${n + 1}`, !UUID.test(x.belge) && `Veri Föyü ${n + 1}`].filter((z): z is string => Boolean(z)));
      if (eksik.length) return y.code(400).send({ hata: `Uygulanacak her malzeme için malzeme veri föyünü (dosyaya yüklenmiş belge) seçiniz. Eksik: ${eksik.join(', ')}.`, eksik }); }
    if (Number((await b.db.query(`SELECT count(DISTINCT kimlik) n FROM belge WHERE kimlik = ANY($1::uuid[]) AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [foyler.map((x) => x.belge), id])).rows[0].n) !== new Set(foyler.map((x) => x.belge)).size) return y.code(400).send({ hata: 'Veri föyü bu dosyaya yüklenmiş bir belge olmalıdır.' });
    const n = (x: unknown) => (x === undefined || x === null || x === '' ? null : Number(x));
    const sinirlar: Sinir[] = (g.sinirlar ?? []).map((x) => ({ tur: x.tur ?? '', sicaklikMin: n(x.sicaklikMin), sicaklikMax: n(x.sicaklikMax), nemMin: n(x.nemMin), nemMax: n(x.nemMax) }));
    for (const x of sinirlar) {
      const v = [x.sicaklikMin, x.sicaklikMax, x.nemMin, x.nemMax];
      if (!anahtarla(PROSES, x.tur) || v.every((a) => a === null) || v.some((a) => a !== null && Number.isNaN(a)) || (x.sicaklikMin !== null && x.sicaklikMax !== null && x.sicaklikMin > x.sicaklikMax) || (x.nemMin !== null && x.nemMax !== null && x.nemMin > x.nemMax)) return y.code(400).send({ hata: 'Proses sınırları geçersizdir.' });
    }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if ((await c.query(`SELECT 1 FROM yontem_raporu WHERE dosya_ref = $1 AND durum = 'Onayda'`, [id])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Onay bekleyen rapor vardır.' }); }
      const nn = String(Number((await c.query(`SELECT count(*) n FROM yontem_raporu WHERE dosya_ref = $1`, [id])).rows[0].n) + 1).padStart(2, '0');
      const r = (await c.query(`INSERT INTO yontem_raporu (rapor_no, dosya_ref, kapsam, malzeme_tablosu, uygulama_sirasi, eszamanli_yapilamaz, cizim_belge_ref, muadil_parcalar, sinirlar, hazirlayan_ref, veri_foyleri) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik, rapor_no`,
        [`${d.dosya_no}-FR-ONR-001-${nn}`, id, g.kapsam!.trim(), g.malzeme!.trim(), g.sira!.trim(), g.eszamanli?.trim() || null, g.cizim ?? null, (g.muadil ?? []).map((x) => String(x).trim()).filter(Boolean), JSON.stringify(sinirlar), o.kullanici, JSON.stringify(foyler)])).rows[0];
      await kartAc(c, { tur: KART, baslik: `${r.rapor_no} · Onarım Yöntem Raporu`, ozet: g.kapsam!.trim().slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Teknik Müdür')], nesneTuru: 'Onarım Yöntem Raporu', nesneKimligi: r.kimlik });
      await kartKapat(c, HAZIRLA_KART, id); // İZL-5
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Onarım Yöntem Raporu Hazırlandı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { no: r.rapor_no }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: r.kimlik, raporNo: r.rapor_no };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
}
