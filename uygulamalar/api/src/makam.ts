import type { Pool, PoolClient } from 'pg';
import { ETKIN_ROL_ATAMASI, ROL_SAHIBI_ATAMASI, onizlemeDegil } from './etkin_rol.js';
import { EKIP_MUDURU } from './birim.js';

type Db = Pool | PoolClient;

/**
 * Cilt I ¶1030: Müdürün bağlı olduğu Direktör. R01 (CEO 19.12.2026), ORG-B1 A (CEO 24.12.2026): birim yalnız direktörlüklerdir; Operasyon Müdürü ve Teknik Müdür
 * Teknik ve Operasyon Direktörlüğü birimindedir ve Teknik ve Operasyon Direktörüne bağlıdır. Müdür, biriminin Direktörüne bağlıdır.
 * Dosya Sorumlusunun amiri Operasyon Müdürü, Teknik Uzman ve Saha Koordinatörünün amiri Teknik Müdürdür (EKIP_MUDURU).
 *
 * YG-1009, YG-1714 (ERS-1): ekip personeli → ekip Müdürü (EKIP_MUDURU); diğer birim personeli (R01 uzmanları) birimin Direktörü; Müdür → birimin Direktörü;
 * Direktör → Genel Müdür Yardımcısı; Üst Yönetim rolleri → CEO.
 */
export async function onayMakami(db: Db, rolId: string): Promise<string> {
  const { rows } = await db.query(`SELECT rol_adi, rol_sahibi_birim, kademe FROM rol WHERE kimlik = $1`, [rolId]);
  const r = rows[0];
  const bul = async (ad: string) => (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
  if (r.rol_sahibi_birim === 'Üst Yönetim') return bul('CEO');
  if (r.kademe === 'Direktör') return bul('Genel Müdür Yardımcısı');
  if (r.kademe === 'Müdür') {
    const d = (await db.query(`SELECT kimlik FROM rol WHERE rol_sahibi_birim = $1 AND kademe = 'Direktör' AND rol_durumu <> 'Kapalı' LIMIT 1`, [r.rol_sahibi_birim])).rows[0];
    if (!d) throw new Error(`Bağlı Direktör tanımsız: ${r.rol_sahibi_birim}`);
    return d.kimlik;
  }
  const mudur = EKIP_MUDURU[r.rol_adi];
  if (mudur) { const m = (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1 AND rol_durumu <> 'Kapalı'`, [mudur])).rows[0]; if (m) return m.kimlik; }
  // Ekip dışındaki birim personeli (R01 uzmanları, Tedarik Uzmanı) biriminin Direktörüne bağlıdır; Müdürler yalnız kendi ekiplerinin amiridir.
  const m = await db.query(`SELECT kimlik FROM rol WHERE rol_sahibi_birim = $1 AND kademe = 'Direktör' AND kimlik <> $2 AND rol_durumu <> 'Kapalı' LIMIT 1`, [r.rol_sahibi_birim, rolId]);
  if (m.rows[0]) return m.rows[0].kimlik;
  throw new Error(`Onay makamı tanımsız: ${r.rol_adi}`);
}

/**
 * EKS6-T1 (CEO 20.12.2026, R01 "uzmanlar onay vermez"): onay zincirinin son (karar veren) makamı Uzman kademesindeki bir rolse uzman son onayı vermez;
 * zincirin sonuna rolün bağlı olduğu makam (onayMakami: aynı birimin Müdürü, yoksa Direktörü; ör. Muhasebe ve Finans Uzmanı → Ticari İşler Direktörü) eklenir.
 * Uzman ara kademede kontrolünü (Onaya Gönder / Uygundur, Gerekçeyle İade Et) yapmaya devam eder. Eklenen makam zincirde daha önce varsa oradan alınıp sona taşınır
 * (aynı makam iki kademede karar vermez). Görev ayrılığı ardından zinciriDuzelt ile uygulanır (Direktör hazırlayansa makam Genel Müdür Yardımcısına çıkar).
 */
export async function uzmanSonMakamDuzelt(db: Db, zincir: string[]): Promise<string[]> {
  const son = zincir[zincir.length - 1]; if (!son) return zincir;
  const r = (await db.query(`SELECT kademe FROM rol WHERE kimlik = $1`, [son])).rows[0];
  if (r?.kademe !== 'Uzman') return zincir;
  const ust = await onayMakami(db, son);
  return [...zincir.filter((x) => x !== ust), ust];
}

/**
 * Geçerli sahipler: rolün asıl sahipleri ve o rolde vekâlet yürütenler.
 * DNT-20a (R01 §9): "Rolü Önizle" hesapları (rol-…@deneme.yatonet.local) yönlendirme, onay, alıcı, aday ve atama sahibi sayılmaz; varsayılan olarak çıkarılır.
 * Oturumdaki kişinin rolü taşıyıp taşımadığı (ekran ve işlem yetkisi) rolSahibiMi ile sorulur; önizleme hesabı orada sayılır.
 */
export async function rolSahipleri(db: Db, rol: string, onizlemeDahil = false): Promise<string[]> {
  const oz = (ref: string) => (onizlemeDahil ? '' : ` AND ${onizlemeDegil(ref)}`);
  const { rows } = await db.query(
    `SELECT a.kullanici_ref k FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
      WHERE a.rol_ref = $1 AND a.atama_durumu = 'Aktif' AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif'${oz('a.kullanici_ref')}
     UNION
     SELECT v.vekil_ref FROM vekalet v JOIN kullanici_hesabi h ON h.kimlik = v.vekil_ref
      WHERE v.rol_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date AND h.hesap_durumu = 'Aktif'${oz('v.vekil_ref')}
     UNION
     SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
      WHERE r.rol_adi = 'Genel Müdür Yardımcısı' AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif'${oz('a.kullanici_ref')} AND NOT EXISTS (SELECT 1 FROM vekalet gv2 WHERE gv2.asil_ref = a.kullanici_ref AND gv2.durum = 'Aktif' AND gv2.baslangic_tarihi <= current_date AND gv2.bitis_tarihi >= current_date) AND EXISTS (SELECT 1 FROM vekalet v WHERE v.rol_ref = $1 AND v.durum = 'Aktif' AND v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)
     UNION
     SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
      WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif'${oz('a.kullanici_ref')} AND EXISTS (SELECT 1 FROM vekalet v WHERE v.rol_ref = $1 AND v.durum = 'Aktif' AND v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)
        AND NOT EXISTS (SELECT 1 FROM rol_atamasi ga JOIN rol gr ON gr.kimlik = ga.rol_ref JOIN kullanici_hesabi gh ON gh.kimlik = ga.kullanici_ref WHERE gr.rol_adi = 'Genel Müdür Yardımcısı' AND ga.atama_durumu = 'Aktif' AND gh.hesap_durumu = 'Aktif'${oz('ga.kullanici_ref')} AND NOT EXISTS (SELECT 1 FROM vekalet gv WHERE gv.asil_ref = ga.kullanici_ref AND gv.durum = 'Aktif' AND gv.baslangic_tarihi <= current_date AND gv.bitis_tarihi >= current_date))`, [rol]); // YG-1058: yalnız hazırlık vekâletinde onay GMY'ye; YG-1697 (A41-S12): GMY de yoksa CEO'ya
  return rows.map((r) => r.k as string);
}

/** DNT-20a: verilen kişi (oturumdaki kullanıcı) rolün geçerli sahibi mi; ekran ve işlem yetkisi denetimi. Önizleme hesabı kendi rolünde sayılır (rolünün ekranlarını görür). */
export async function rolSahibiMi(db: Db, rol: string, kullanici: string | null | undefined): Promise<boolean> {
  return Boolean(kullanici) && (await rolSahipleri(db, rol, true)).includes(kullanici!);
}

/**
 * DNT-20e: role düşen işi tek kişiye verirken seçilen sahip; sıra belirlidir: Asıl (Olağan) sahip, sonra vekil (yürürlükteki vekâlet veya Geçici Vekil ataması),
 * sonra ikiz görev sahibi, sonra en erken atama. Vekâlet vermiş (yokta olan) asıl ve önizleme hesapları (DNT-20a) seçilmez. Sahip yoksa null.
 */
export async function rolBirSahibi(db: Db, rol: string): Promise<string | null> {
  const yokta = (await db.query(`SELECT asil_ref FROM vekalet WHERE rol_ref = $1 AND durum = 'Aktif' AND NOT yalniz_hazirlik AND baslangic_tarihi <= current_date AND bitis_tarihi >= current_date`, [rol])).rows.map((r) => r.asil_ref as string);
  const tum = await rolSahipleri(db, rol);
  const sahipler = tum.filter((k) => !yokta.includes(k));
  const aday = sahipler.length ? sahipler : tum;
  if (!aday.length) return null;
  const r = (await db.query(`SELECT x.k FROM (
      SELECT a.kullanici_ref k, CASE WHEN a.atama_turu IN ('Asıl', 'Olağan') THEN 1 WHEN a.atama_turu = 'Geçici Vekil' THEN 2 WHEN a.atama_turu = 'İkiz Görev' THEN 3 ELSE 4 END s, a.baslangic_tarihi t, a.olusturma_zamani z
        FROM rol_atamasi a WHERE a.rol_ref = $1 AND a.atama_durumu = 'Aktif' AND a.kullanici_ref = ANY($2::text[])
      UNION ALL
      SELECT v.vekil_ref, 2, v.baslangic_tarihi, v.olusturma_zamani FROM vekalet v WHERE v.rol_ref = $1 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik
        AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date AND v.vekil_ref = ANY($2::text[])) x
    ORDER BY x.s, x.t, x.z, x.k LIMIT 1`, [rol, aday])).rows[0];
  return (r?.k as string | undefined) ?? [...aday].sort()[0]!;
}

/**
 * DNT-20b (R01 §9, CEO 19.12.2026: "kimse kendini atayamaz"; "makamda hazırlayandan başka kimse yoksa onay bir üst makama çıkar"): dosya ekibi atama izninin
 * (dosya.ata.operasyon, dosya.ata.teknik, dosya.ata.kalite, dosya.ata.tedarik) sahibi rollerinden, gerçek tek sahibi atanacak kişi olan rolün üst makamları.
 * Üst makam görev ayrılığı zinciriyle (zinciriDuzelt; onayMakami silsilesi) bulunur: Operasyon Müdürü ve Teknik Müdür → Teknik ve Operasyon Direktörü,
 * o da aynı kişiyse → Genel Müdür Yardımcısı → CEO; Hukuk, Risk ve Uyum Direktörü → Genel Müdür Yardımcısı. Rolün atanacak kişiden başka gerçek sahibi varsa
 * o rol için üst makam doğmaz (atamayı o kişi yapar). Dönen değer rol kimlikleridir.
 */
export async function atamaUstMakamlari(db: Db, izin: string, atanan: string): Promise<string[]> {
  const roller = (await db.query(`SELECT DISTINCT r.kimlik FROM rol_izni z JOIN rol r ON r.kimlik = z.rol_ref WHERE z.izin = $1 AND r.rol_durumu = 'Aktif' AND (z.gecerlilik_bitis IS NULL OR z.gecerlilik_bitis >= current_date)`, [izin])).rows.map((r) => r.kimlik as string);
  const ust: string[] = [];
  for (const r of roller) {
    const e = (await zinciriDuzelt(db, [r], atanan))[0];
    if (e && e !== r && !roller.includes(e) && !ust.includes(e)) ust.push(e);
  }
  return ust;
}

/**
 * YG-1034: hazırlayan kendi kaydını onaylayamaz. Makamda ondan başka kimse yoksa kayıt bir sonraki yetkiliye düşer; zincirin sonunda CEO kalır.
 */
export async function zinciriDuzelt(db: Db, zincir: string[], hazirlayan?: string | null, ayrik: string[] = []): Promise<string[]> {
  const kisiler = [...(hazirlayan ? [hazirlayan] : []), ...ayrik];
  if (!kisiler.length) return zincir;
  const sonuc: string[] = [];
  for (let rol of zincir) {
    for (let i = 0; i < 6; i++) {
      // YG-1647: vekâlet veren asil makamda sayılmaz; kalan sahiplerin tamamı görev ayrılığına takılıyorsa (ör. vekil kendi hazırladığı iş) makam üste çıkar.
      const yokta = (await db.query(`SELECT asil_ref FROM vekalet WHERE rol_ref = $1 AND durum = 'Aktif' AND NOT yalniz_hazirlik AND baslangic_tarihi <= current_date AND bitis_tarihi >= current_date`, [rol])).rows.map((r) => r.asil_ref as string);
      const s = (await rolSahipleri(db, rol)).filter((k) => !yokta.includes(k));
      if (!(s.length >= 1 && s.every((k) => kisiler.includes(k)))) break; // YG-828: tek sahibi görev ayrılığına takılan makam üste çıkar
      const ust = await onayMakami(db, rol);
      if (ust === rol) break;
      rol = ust;
    }
    if (!sonuc.includes(rol)) sonuc.push(rol);
  }
  return sonuc;
}

/** Kişinin rolü kendi atamasıyla (asıl, ikiz görev, geçici vekil; tarih aralığında, rol Aktif) taşıyıp taşımadığı. Vekâlet sayılmaz. */
export async function kendiRoluVar(db: Db, kullanici: string, rolAdi: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND r.rol_adi = $2 AND a.atama_durumu = 'Aktif'
      AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND r.rol_durumu = 'Aktif' LIMIT 1`, [kullanici, rolAdi])).rowCount);
}

/**
 * VKL-K1, DNT-17: kişi rolü yalnız yürürlükteki vekâletle (vekalet tablosu, yalnız hazırlık olmayan; ETKIN_ROL_ATAMASI'nın vekâlet kısmı) taşıyor, kendi ataması yok.
 * Aynı roldeki diğer kişi vekil olduğunda rolü kendi atamasıyla da taşıdığından vekâleten sayılmaz.
 */
export async function yalnizVekaletle(db: Db, kullanici: string, rolAdi: string): Promise<boolean> {
  const v = (await db.query(`SELECT 1 FROM vekalet v JOIN rol r ON r.kimlik = v.rol_ref WHERE v.vekil_ref = $1 AND r.rol_adi = $2 AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik
      AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date LIMIT 1`, [kullanici, rolAdi])).rowCount;
  return Boolean(v) && !(await kendiRoluVar(db, kullanici, rolAdi));
}

/**
 * VKL-K1 (CEO 23.12.2026, A; K9C-K4R istisnası): Risk Uzmanına vekâlet eden Kalite Uzmanı (Risk Uzmanı rolü yalnız vekâletle, Kalite Uzmanı rolü kendi atamasıyla),
 * "Kalite süreci" işaretli iç denetim kaydında işlem yapamaz; bu kayıtları CEO'nun görevlendirdiği kişi yürütür. CEO görevlendirmesiyle vekil olan başka rol bu kurala girmez.
 */
export async function kaliteVekiliMi(db: Db, kullanici: string): Promise<boolean> {
  return (await yalnizVekaletle(db, kullanici, 'Risk Uzmanı')) && (await kendiRoluVar(db, kullanici, 'Kalite Uzmanı'));
}

/**
 * DNT-17 (R01 §8 ve §9, CEO 19.12.2026): Bilgi İşlem Uzmanının yaptığı yetki değişikliklerinde ikinci onay Ticari İşler Direktöründedir; aynı kişi olduğunda
 * onay Genel Müdür Yardımcısına çıkar ("Ticari İşler Direktörü (yetki değişikliklerinde ikinci onay Genel Müdür Yardımcısında)", vekil sütunu).
 * Bilgi İşlem Uzmanı adımını yapan kişi rolü yalnız vekâletle taşıyorsa (vekalet tablosu; kendi ataması yok) ya da kendisi Ticari İşler Direktörü rolünü taşıyorsa
 * (R01 §8: Bilgi İşlem Uzmanı rolü boşken Ticari İşler Direktörü ikiz görevle yürütür) Ticari İşler Direktörünün denetimi bağımsız değildir; ikinci onay Genel Müdür Yardımcısındadır.
 */
export async function yetkiIkinciOnayGmyde(db: Db, kullanici: string): Promise<boolean> {
  if (await yalnizVekaletle(db, kullanici, 'Bilgi İşlem Uzmanı')) return true;
  return Boolean((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Ticari İşler Direktörü' LIMIT 1`, [kullanici])).rowCount);
}

/**
 * DNT-19a (R01 §9, CEO 19.12.2026): "Bilgi İşlem Uzmanının yaptığı yetki değişikliklerinde ikinci onay Ticari İşler Direktöründedir; aynı kişi olduğunda onay
 * Genel Müdür Yardımcısına çıkar." Bilgi İşlem Uzmanı adımını yapan kişi için ikinci onay makamının rol adı:
 * - adımı Ticari İşler Direktörü yürütüyorsa (vekâlet ya da ikiz görev; yetkiIkinciOnayGmyde) Genel Müdür Yardımcısı (DNT-17);
 * - kendi rolüyle Bilgi İşlem Uzmanında Ticari İşler Direktörü; talebin iş onayını Ticari İşler Direktörü (rolün geçerli sahibi ya da vekili) verdiyse
 *   DNT-19d (§9 "aynı kişi olduğunda onay Genel Müdür Yardımcısına çıkar", dört göz ilkesi): ikinci onay yine istenir ve Genel Müdür Yardımcısına gider.
 * Görev ayrılığı onay motorunda (zinciriDuzelt: hazırlayan ve ayrık kişiler) uygulanır; makamda başka kimse yoksa onay bir üste çıkar.
 */
export async function yetkiIkinciOnayMakami(db: Db, kullanici: string, isOnayiVeren?: string | null): Promise<string | null> {
  if (await yetkiIkinciOnayGmyde(db, kullanici)) return 'Genel Müdür Yardımcısı';
  const tid = (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü'`)).rows[0]?.kimlik as string | undefined;
  if (!tid) return null;
  if (isOnayiVeren && (await rolSahibiMi(db, tid, isOnayiVeren))) return 'Genel Müdür Yardımcısı';
  return 'Ticari İşler Direktörü';
}

/**
 * DNT-19c (DNT12-K3 sonucu): role yönelik bildirimin alıcıları. Rolün bugün geçerli asıl sahipleri ile yürürlükteki tam vekâletle (yalnız hazırlık değil) rolü
 * yürüten vekiller (ETKIN_ROL_ATAMASI); vekâlet veren asıl da almaya devam eder. Aynı kişi bir kez döner. roller rol adlarıdır; birimler verilirse o birimlerin
 * rolleri de eklenir. Atama adayı listeleri bu işlevi kullanmaz (gerçek sahipler). DNT-20a: önizleme hesapları alıcı sayılmaz (ROL_SAHIBI_ATAMASI).
 */
export async function rolAlicilari(db: Db, roller: string[], birimler: string[] = []): Promise<string[]> {
  return (await db.query(`SELECT DISTINCT a.kullanici_ref k FROM ${ROL_SAHIBI_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND (r.rol_adi = ANY($1::text[]) OR r.rol_sahibi_birim = ANY($2::text[]))`, [roller, birimler])).rows.map((r) => r.k as string);
}
