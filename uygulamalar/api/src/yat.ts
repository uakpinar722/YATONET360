import { kartKapat } from './is_motoru.js';
import { epostaGecerli } from './eposta.js';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { sayac } from './sure.js';
import { izinGerekli, kullaniciIzinleri } from './yetki.js';
import { yatMarkaModelEkleYat, yatMarkaModelKayitGuncelle } from './marka_arayuz.js';
import { aramaKelimesi, tarafSecenekleri } from './taraf_secim.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { yatGeciciKaydiKaldir } from './yat_arayuz.js';

type Db = Pool | PoolClient;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** DNT-89: zorunlu sayı girdisi; boş/null/true Number() ile 0 ya da 1 sayılmaz (web boş alanı null gönderir). */
export const sayiGirdi = (x: unknown): boolean => (typeof x === 'number' ? Number.isFinite(x) : typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)));
/** DNT-93: istekten gelen değer düz nesnede anahtar olarak aranırken yalnız nesnenin kendi anahtarı kabul edilir (constructor, __proto__, toString değil). */
export const anahtarla = <T>(t: Record<string, T>, k: unknown): T | undefined => (typeof k === 'string' && Object.hasOwn(t, k) ? t[k] : undefined);
/** İstanbul takvim günü (YYYY-AA-GG); 'bugün' denetimleri UTC gününe değil buna göre yapılır (DNT-94). */
export const istanbulBugun = (t = new Date()) => t.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
/** İstanbul takvim yılı ve ayı (ay 0–11); numara yılı ve dönem hesapları UTC'ye değil buna göre yapılır (DNT-97). */
export const istanbulYil = (t = new Date()) => Number(istanbulBugun(t).slice(0, 4));
export const istanbulAy = (t = new Date()) => Number(istanbulBugun(t).slice(5, 7)) - 1;

/** Ana verideki tür sütunu LST_TEKNE_TURU ile birebir değil; yalnız kesin eşleşenler yat kaydına geçer. */
const TUR_ESLE: [RegExp, string][] = [
  [/^motoryat$|^motor yat$/i, 'Motor Yat'], [/^(kabinli )?yelkenli( yat)?$/i, 'Yelkenli Yat'], [/katamaran.*yelken|yelkenli katamaran/i, 'Katamaran (Yelkenli)'],
  [/katamaran.*motor|motorlu katamaran/i, 'Katamaran (Motorlu)'], [/^gulet$/i, 'Gulet'], [/^trawler$/i, 'Trawler'], [/^sürat teknesi/i, 'Sürat Teknesi'], [/bot \/ rib|şişme bot|\(rib\)/i, 'Şişme Bot / RIB'],
];
export const anaVeriTuru = (t: string | null): string | null => (t ? TUR_ESLE.find(([r]) => r.test(t))?.[1] ?? null : null);

/** YG-926: TCKN algoritması. */
export function tcknGecerli(t: string): boolean {
  if (!/^[1-9][0-9]{10}$/.test(t)) return false;
  const h = [...t].map(Number);
  const tek = h[0]! + h[2]! + h[4]! + h[6]! + h[8]!; const cift = h[1]! + h[3]! + h[5]! + h[7]!;
  return ((tek * 7 - cift) % 10 + 10) % 10 === h[9] && h.slice(0, 10).reduce((a, x) => a + x, 0) % 10 === h[10];
}

/** YG-926: vergi numarası kontrol hanesi. */
export function vergiNoGecerli(v: string): boolean {
  if (!/^[0-9]{10}$/.test(v)) return false;
  let top = 0;
  for (let i = 0; i < 9; i++) {
    const x = (Number(v[i]) + 9 - i) % 10;
    const k = x === 9 ? 9 : (x * 2 ** (9 - i)) % 9;
    top += x === 0 ? 0 : k === 0 ? 9 : k;
  }
  return (10 - (top % 10)) % 10 === Number(v[9]);
}

/** COS-5 A (CEO 30.12.2026): firmanın vergi numarası 10 haneli VKN (kontrol hanesi) veya şahıs işletmesinde 11 haneli TC Kimlik No (resmî TCKN algoritması). Maskelenmez. */
export const firmaVergiNoGecerli = (v: string): boolean => vergiNoGecerli(v) || tcknGecerli(v);

/** YG-1164: kimlik numarası ekranda maskelidir. */
export const maskeTckn = (t: string | null) => (t ? `${t.slice(0, 2)}*******${t.slice(-2)}` : null);

export async function tarafNo(c: Db): Promise<string> { return `TR-${String(await sayac(c, 'taraf')).padStart(6, '0')}`; }

export interface YatGirdisi {
  yatId?: string; adi?: string; tur?: string; markaModelId?: string; markaDiger?: string; modelDiger?: string; boy?: number | null; govde?: string; bayrak?: string;
  kullanim?: string; klas?: string; klasKurulusu?: string; uretimYili?: number | null; turkiyeKalisBitis?: string; govdeNo?: string; imoNo?: string; sicil?: string;
}

/**
 * YG-023, YG-090, YG-1467, YG-1529, YG-1531: tekillik ad yerine gövde no / IMO ile. Eşleşme yoksa geçici kayıt açılır.
 * Modelde kayıtlı boy ve gövde ana veriden "Katalogdan – teyit bekliyor" ile gelir.
 */
export async function yatBulVeyaAc(c: Db, g: YatGirdisi, kullanici: string): Promise<{ kimlik: string; yeni: boolean } | { hata: string }> {
  if (g.yatId) {
    if (!UUID.test(g.yatId) || !(await c.query(`SELECT 1 FROM yat WHERE kimlik = $1`, [g.yatId])).rowCount) return { hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' };
    return { kimlik: g.yatId, yeni: false };
  }
  if (!g.adi?.trim()) return { hata: 'Yat adı zorunludur.' };
  // YG-090: gövde no, IMO veya sicil bilgisi aynıysa mevcut yat kaydı kullanılır (ad tekillik anahtarı değildir).
  const es = g.govdeNo || g.imoNo || g.sicil?.trim() ? await c.query(`SELECT kimlik FROM yat WHERE lower(govde_no) = lower($1) OR imo_no = $2 OR ($3::text <> '' AND tr_norm(trim(sicil_bilgisi)) = tr_norm(trim($3))) LIMIT 1`, [g.govdeNo ?? null, g.imoNo ?? null, g.sicil?.trim() ?? '']) : null;
  if (es?.rows[0]) return { kimlik: es.rows[0].kimlik, yeni: false };
  let mm: { kimlik: string; boy_m: string | null; govde_malzemesi: string | null; tahrik_turu: string | null; tekne_turu: string | null; dogrulama?: string } | undefined;
  if (g.markaModelId) {
    if (!UUID.test(g.markaModelId)) return { hata: 'Marka veya model bulunamadı.' };
    mm = (await c.query(`SELECT kimlik, boy_m, govde_malzemesi, tahrik_turu, tekne_turu, dogrulama FROM yat_marka_model WHERE kimlik = $1`, [g.markaModelId])).rows[0];
    if (!mm) return { hata: 'Marka veya model bulunamadı.' };
    // YMM-K2 A: kaynakla doğrulanmamış katalog satırının boy, gövde, tahrik ve tekne türü yat kaydına kopyalanmaz; bağ (marka_model_ref) kurulur, değerler beyandan gelir.
    if (mm.dogrulama !== 'Doğrulandı') mm = { kimlik: mm.kimlik, boy_m: null, govde_malzemesi: null, tahrik_turu: null, tekne_turu: null, dogrulama: mm.dogrulama };
  } else if (g.markaDiger === undefined && g.modelDiger === undefined) return { hata: 'Marka ve model seçiniz; listede yoksa "Diğer" ile yazınız.' };
  const anaBoy = mm?.boy_m ? Number(mm.boy_m) : null; const anaGovde = mm?.govde_malzemesi ?? null;
  const boy = anaBoy ?? g.boy ?? null; const govde = anaGovde ?? g.govde ?? 'Bilinmiyor';
  const { rows } = await c.query(
    `INSERT INTO yat (yat_adi, tur, bayrak, kullanim_amaci, klas_durumu, klas_kurulusu, turkiye_kalis_bitis, sicil_bilgisi, govde_no, imo_no, marka_model_ref, marka_diger, model_diger, diger_onay_durumu, katalog_teyit, uretim_yili, tam_boy_m, govde_malzemesi, tahrik_turu, boy_kaynagi, govde_kaynagi, gecici_kayit, olusturan_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,true,$22) RETURNING kimlik`,
    [g.adi.trim(), g.tur ?? anaVeriTuru(mm?.tekne_turu ?? null), g.bayrak ?? null, g.kullanim ?? null, g.klas ?? null, g.klasKurulusu ?? null, g.turkiyeKalisBitis ?? null, g.sicil ?? null, g.govdeNo ?? null, g.imoNo ?? null,
      mm?.kimlik ?? null, g.markaDiger ?? null, g.modelDiger ?? null, mm ? null : 'Bekliyor', mm && (anaBoy !== null || anaGovde || mm.tahrik_turu) ? 'Katalogdan – teyit bekliyor' : null /* YG-094: katalogdan gelen tahrik de teyit bekler */, g.uretimYili ?? null, boy, govde, mm?.tahrik_turu ?? null,
      boy === null ? null : anaBoy !== null ? 'Ana veri (katalog)' : 'İhbar beyanı', govde === 'Bilinmiyor' ? null : anaGovde ? 'Ana veri (katalog)' : 'İhbar beyanı', kullanici]);
  // YG-093: listede olmayan model geçici kayıttır; elle yazılan değer hemen geçerlidir. SDL-M6: kayıt başına kart açılmaz, haftalık toplu onay listesine girer.
  return { kimlik: rows[0].kimlik, yeni: true };
}

/**
 * SDL-M6 (CEO 31.12.2026, karar 105): elle yazılan ("Diğer") marka ve model hemen geçerlidir; kayıt başına kart açılmaz. Listeye ekleme Operasyon Müdürünün
 * haftalık toplu bakımıdır: bekleyen adlar (aynı marka ve model tek satır) tek ekranda listelenir, Ekle ile olduğu gibi, Düzelt ile düzeltilmiş adla ya da
 * listedeki bir modele bağlanarak seçim listesine Doğrulandı olarak girer (YMM-K2). "Bilinmiyor" yazılan ad listeye girmez. Kendi girdiği ad için onay veremez (MRK-3 aynen).
 */
const BEKLEYEN_MM = `SELECT min(trim(y.marka_diger)) marka, min(trim(y.model_diger)) model, count(*)::int yat_sayisi, (array_agg(y.yat_adi ORDER BY y.olusturma_zamani))[1:5] yatlar,
    array_agg(DISTINCT coalesce((SELECT z.aktor_ref FROM denetim_izi z WHERE z.nesne_kimligi = y.kimlik::text AND z.eylem = 'Yat Marka ve Modeli Girildi' ORDER BY z.olay_zamani DESC LIMIT 1), y.olusturan_ref)) girenler
  FROM yat y WHERE y.marka_model_ref IS NULL AND y.diger_onay_durumu = 'Bekliyor' AND nullif(trim(y.marka_diger), '') IS NOT NULL AND nullif(trim(y.model_diger), '') IS NOT NULL
    AND lower(trim(y.marka_diger)) <> 'bilinmiyor' AND lower(trim(y.model_diger)) <> 'bilinmiyor'
  GROUP BY lower(trim(y.marka_diger)), lower(trim(y.model_diger)) ORDER BY 1, 2`;
export type BekleyenMarkaModel = { marka: string; model: string; yat_sayisi: number; yatlar: string[]; girenler: string[] };
export async function bekleyenMarkaModeller(db: Db): Promise<BekleyenMarkaModel[]> { return (await db.query(BEKLEYEN_MM)).rows; }

/** SDL-M6: elle yazılan ad (md / mo) listeye girer ve o adı kullanan yatlar bağlanır. hedef: düzeltilmiş ad ya da listedeki modelin kimliği; verilmezse ad olduğu gibi eklenir. */
export async function markaModelListeyeEkle(c: Db, md: string, mo: string, hedef: { marka?: string; model?: string; markaModelId?: string } = {}): Promise<string> {
  let id = hedef.markaModelId ?? null;
  if (!id) {
    const hm = (hedef.marka ?? md).trim(); const ho = (hedef.model ?? mo).trim();
    const mk = (await c.query(`SELECT marka_kodu FROM yat_marka_model WHERE tr_norm(marka) = tr_norm($1) LIMIT 1`, [hm])).rows[0]?.marka_kodu
      ?? `MRK-${String(Number((await c.query(`SELECT coalesce(max(substring(marka_kodu from 5)::int), 0) n FROM yat_marka_model WHERE marka_kodu ~ '^MRK-[0-9]+$'`)).rows[0].n) + 1).padStart(4, '0')}`;
    id = (await yatMarkaModelEkleYat(c, [mk, hm, ho])).rows[0].kimlik as string;
    // YMM-K4 (CEO 24.12.2026), MRK-3: onaylanan ad seçim listesine Doğrulandı olarak girer (YMM-K2); kaynağı yatın ruhsatı ve Operasyon Müdürü onayıdır.
    await yatMarkaModelKayitGuncelle(c, { kimlik: id }, { dogrulama: 'Doğrulandı' });
  }
  await c.query(`UPDATE yat SET marka_model_ref = $3, diger_onay_durumu = 'Onaylandı' WHERE marka_model_ref IS NULL AND lower(trim(marka_diger)) = lower($1) AND lower(trim(model_diger)) = lower($2)`, [md.trim(), mo.trim(), id]);
  return id;
}

/** SDL-M6: her pazartesi (İstanbul) bekleyen ad varsa Operasyon Müdürüne tek "Marka/Model Toplu Onayı" görevi; eski tekil "Marka Model Onayı" kartları ve önceki haftanın açık kartı Yerine Geçti olur. */
export async function markaModelTopluOnayIsle(db: Pool, simdi = new Date()): Promise<boolean> {
  if (new Date(simdi.getTime() + 3 * 3_600_000).getUTCDay() !== 1) return false;
  const { haftaAnahtari } = await import('./uyum_tarama.js'); const { birKez } = await import('./bildirim.js'); const { kartAc, kartlariKapat } = await import('./is_motoru.js');
  const hafta = haftaAnahtari(simdi);
  if (!(await birKez(db, 'marka-model-toplu', hafta))) return false;
  const l = await bekleyenMarkaModeller(db); if (!l.length) return false;
  const eski = (await db.query(`SELECT kimlik FROM is_karti WHERE tur IN ('Marka Model Onayı', 'Marka/Model Toplu Onayı') AND durum IN ('Bekliyor', 'İade Edildi')`)).rows.map((r) => r.kimlik as string);
  if (eski.length) await kartlariKapat(db, { kimlik: eski, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
  const rol = (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = 'Operasyon Müdürü'`)).rows[0]?.kimlik as string | undefined; if (!rol) return false;
  await kartAc(db, { tur: 'Marka/Model Toplu Onayı', kategori: 'gorev', baslik: `${hafta} · Marka/Model Toplu Onayı`, ozet: `${l.length} marka/model · ${l.reduce((t, x) => t + x.yat_sayisi, 0)} yat. Tek ekranda listeye ekleyiniz veya düzeltiniz.`, sahipRol: rol, nesneTuru: 'Marka Model Listesi', nesneKimligi: hafta, simdi });
  return true;
}

// Eski tekil kartlar (SDL-M6 öncesi açılmış) karar verilirse aynı işlevle sonuçlanır.
kapanisKaydet('Marka Model Onayı', async (c, k, karar) => {
  const [md, mo] = String(k.ozet ?? '').split(' / ').map((x) => x.trim());
  if (!md || !mo) return;
  if (karar === 'Reddet') { await c.query(`UPDATE yat SET diger_onay_durumu = 'Onaylanmadı – serbest metin' WHERE marka_model_ref IS NULL AND lower(marka_diger) = lower($1) AND lower(model_diger) = lower($2)`, [md, mo]); return; } // YG-1528
  if (karar !== 'Onayla') return;
  await markaModelListeyeEkle(c, md, mo);
});

/** YG-094: teknik alan değişiminde kaynak tutulur; YG-090: tarihçe denetim izinde. */
export const DUZELTILEBILIR: Record<string, string> = {
  yat_adi: 'yat_adi', tur: 'tur', bayrak: 'bayrak', kullanim_amaci: 'kullanim_amaci', klas_durumu: 'klas_durumu', klas_kurulusu: 'klas_kurulusu', tabi_kod: 'tabi_kod', sicil_bilgisi: 'sicil_bilgisi', sicil_limani: 'sicil_limani', govde_no: 'govde_no', imo_no: 'imo_no',
  mmsi: 'mmsi', motor_adedi: 'motor_adedi', motor_marka_model: 'motor_marka_model', motor_gucu_hp: 'motor_gucu_hp', // YG-091
  uretim_yili: 'uretim_yili', tam_boy_m: 'tam_boy_m', genislik_m: 'genislik_m', derinlik_m: 'derinlik_m', tonaj: 'tonaj', govde_tipi: 'govde_tipi', govde_malzemesi: 'govde_malzemesi', tahrik_turu: 'tahrik_turu', turkiye_kalis_bitis: 'turkiye_kalis_bitis', kislama_yeri: 'kislama_yeri', yabanci_yat_belgesi: 'yabanci_yat_belgesi', yabanci_yat_belge_no: 'yabanci_yat_belge_no', yabanci_yat_belge_gecerlilik: 'yabanci_yat_belge_gecerlilik', gecici_ithalat_bitis: 'gecici_ithalat_bitis', cagri_isareti: 'cagri_isareti',
};
const KAYNAKLAR = ['Ruhsat', 'Telefon (kaptan / yat sahibi)', 'Teknik Uzman keşfi', 'İhbar beyanı'];

export function yatYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const ihbarci = { preHandler: izinGerekli(b, 'ihbar.kaydet') };
  const yonetici = { preHandler: izinGerekli(b, 'yat.duzelt') };
  const q = (x: unknown) => String(x ?? '').trim();

  // YG-1527: yazdıkça daralan liste. YMM-K2 A (CEO 24.12.2026): seçim listesinde yalnız kaynakla doğrulanmış (Doğrulandı) marka ve model görünür; diğerleri silinmez.
  s.get('/yat/marka', oturumlu, async (i) => {
    const a = q((i.query as { q?: string }).q);
    return (await b.db.query(`SELECT marka, min(marka_kodu) AS kod, count(*)::int AS model_sayisi FROM yat_marka_model WHERE dogrulama = 'Doğrulandı' AND ($1 = '' OR tr_norm(marka) LIKE tr_norm($1) || '%' OR tr_norm(marka) LIKE '%' || tr_norm($1) || '%') GROUP BY marka ORDER BY CASE WHEN tr_norm(marka) LIKE tr_norm($1) || '%' THEN 0 WHEN tr_norm(marka) LIKE '% ' || tr_norm($1) || '%' OR tr_norm(marka) LIKE '%-' || tr_norm($1) || '%' THEN 1 ELSE 2 END, tr_norm(marka) LIMIT CASE WHEN $1 = '' THEN 2000 ELSE 100 END` /* MRK-1 (CEO 18.12.2026): boş aramada tüm markalar listelenir */ /* YG-1558: baştan, kelime başı, içeren */, [a])).rows;
  });
  s.get('/yat/model', oturumlu, async (i) => {
    const { marka, q: a } = i.query as { marka?: string; q?: string };
    const lgm = i.oturum!.grup === 'LGM İç Rolü'; // YG-1532
    return (await b.db.query(`SELECT kimlik, model, tekne_turu, boy_m, govde_malzemesi FROM yat_marka_model WHERE dogrulama = 'Doğrulandı' AND tr_norm(marka) = tr_norm($1) AND ($2 = '' OR tr_norm(model) LIKE '%' || tr_norm($2) || '%') ORDER BY CASE WHEN tr_norm(model) LIKE tr_norm($2) || '%' THEN 0 WHEN tr_norm(model) LIKE '% ' || tr_norm($2) || '%' OR tr_norm(model) LIKE '%-' || tr_norm($2) || '%' THEN 1 ELSE 2 END, nullif(substring(model from '^[0-9]+'), '')::int NULLS LAST, tr_norm(model) LIMIT 500` /* YMM-K1: sayısal sıra, markanın tüm modelleri */ /* YG-1558 */, [q(marka), q(a)])).rows.map((r) => (lgm ? { ...r, tur: anaVeriTuru(r.tekne_turu), tekne_turu: undefined, boy_m: r.boy_m === null ? null : Number(r.boy_m) } : { kimlik: r.kimlik, model: r.model }));
  });
  // SDL-M6: Marka/Model Toplu Onayı ekranı (Operasyon Müdürü). Satır başına Ekle (olduğu gibi) veya Düzelt (düzeltilmiş ad ya da listedeki model).
  const omMu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü' LIMIT 1`, [k])).rowCount);
  s.get('/yat/marka-model/toplu', oturumlu, async (i, y) => {
    const k = i.oturum!.kullanici; if (!(await omMu(k))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return { satirlar: (await bekleyenMarkaModeller(b.db)).map((x) => ({ marka: x.marka, model: x.model, yat_sayisi: x.yat_sayisi, yatlar: x.yatlar, kendi: x.girenler.length === 1 && x.girenler[0] === k })) };
  });
  s.post('/yat/marka-model/toplu', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await omMu(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const g = (i.body ?? {}) as { satirlar?: { marka?: string; model?: string; islem?: string; yeniMarka?: string; yeniModel?: string; markaModelId?: string }[] };
    const satirlar = Array.isArray(g.satirlar) ? g.satirlar : [];
    if (!satirlar.length) return y.code(400).send({ hata: 'İşlenecek satırı seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const bekleyen = new Map((await bekleyenMarkaModeller(c)).map((x) => [`${x.marka.toLowerCase()}|${x.model.toLowerCase()}`, x]));
      let n = 0;
      for (const x of satirlar) {
        const b0 = bekleyen.get(`${String(x.marka ?? '').trim().toLowerCase()}|${String(x.model ?? '').trim().toLowerCase()}`);
        const dur = async (h: string) => { await c.query('ROLLBACK'); return y.code(409).send({ hata: h }); };
        if (!b0) return dur(`${x.marka ?? ''} / ${x.model ?? ''} bekleyen listede yoktur; sayfayı yenileyiniz.`);
        if (b0.girenler.length === 1 && b0.girenler[0] === o.kullanici) return dur(`${b0.marka} / ${b0.model} adını siz girdiniz; listeye eklemeyi başka bir Operasyon Müdürü yapar.`);
        if (x.islem === 'Ekle') await markaModelListeyeEkle(c, b0.marka, b0.model);
        else if (x.islem === 'Düzelt') {
          if (x.markaModelId) { if (!UUID.test(x.markaModelId) || !(await c.query(`SELECT 1 FROM yat_marka_model WHERE kimlik = $1 AND dogrulama = 'Doğrulandı'`, [x.markaModelId])).rowCount) return dur('Listedeki modeli seçiniz.'); await markaModelListeyeEkle(c, b0.marka, b0.model, { markaModelId: x.markaModelId }); }
          else { if (!x.yeniMarka?.trim() || !x.yeniModel?.trim() || /^bilinmiyor$/i.test(x.yeniMarka.trim()) || /^bilinmiyor$/i.test(x.yeniModel.trim())) { await c.query('ROLLBACK'); return y.code(400).send({ hata: `${b0.marka} / ${b0.model} için düzeltilmiş marka ve modeli yazınız ya da listeden seçiniz.` }); } await markaModelListeyeEkle(c, b0.marka, b0.model, { marka: x.yeniMarka, model: x.yeniModel }); }
        } else { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Her satır için Ekle veya Düzelt seçiniz.' }); }
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Marka/Model Toplu Onayı', nesneTuru: 'Yat Marka-Model', nesneKimligi: `${b0.marka} / ${b0.model}`.slice(0, 200), yeni: { islem: x.islem, yeniMarka: x.yeniMarka ?? null, yeniModel: x.yeniModel ?? null, markaModelId: x.markaModelId ?? null, yat: b0.yat_sayisi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        n++;
      }
      // Bekleyen kalmadıysa haftalık kart kapanır.
      if (!(await bekleyenMarkaModeller(c)).length) { const { kartlariKapat } = await import('./is_motoru.js'); await kartlariKapat(c, { tur: ['Marka/Model Toplu Onayı', 'Marka Model Onayı'], durum: ['Bekliyor', 'İade Edildi'] }); }
      await c.query('COMMIT');
      return { islenen: n };
    } catch (h) { await c.query('ROLLBACK').catch(() => {}); throw h; } finally { c.release(); }
  });
  // YG-090: aynı adlı yat uyarısı için arama.
  s.get('/yat/ara', ihbarci, async (i) => {
    const a = q((i.query as { q?: string }).q);
    if (a.length < 2) return [];
    return (await b.db.query(`SELECT y.kimlik, y.yat_adi, y.tur, y.bayrak, y.govde_no, y.sicil_bilgisi, y.tam_boy_m, y.genislik_m, y.derinlik_m, y.govde_malzemesi, y.gecici_kayit, coalesce(m.marka, y.marka_diger) AS marka, coalesce(m.model, y.model_diger) AS model, t.unvan_ad_soyad AS yat_sahibi
      FROM yat y LEFT JOIN yat_marka_model m ON m.kimlik = y.marka_model_ref LEFT JOIN taraf t ON t.kimlik = y.yat_sahibi_ref
      WHERE lower(y.yat_adi) LIKE '%' || lower($1) || '%' OR lower(y.govde_no) = lower($1) OR y.imo_no = $1 ORDER BY lower(y.yat_adi) LIMIT 20`, [a])).rows;
  });
  // YG-091: yat satışında sahip devri. Yeni sahip kayıtlı taraf olmalıdır; önceki sahip geçmişte kalır. Açık dosyalar mevcut taraflarıyla sürer, Dosya Sorumlusuna gözden geçirme görevi düşer.
  s.get('/yat/:id/sahip-gecmisi', yonetici, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return y.code(404).send({ hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    return (await b.db.query(`SELECT g.devir_tarihi::text devir_tarihi, o.unvan_ad_soyad onceki, n.unvan_ad_soyad yeni, g.dayanak FROM yat_sahip_gecmisi g LEFT JOIN taraf o ON o.kimlik = g.onceki_sahip_ref JOIN taraf n ON n.kimlik = g.yeni_sahip_ref WHERE g.yat_ref = $1 ORDER BY g.devir_tarihi DESC, g.zaman DESC`, [id])).rows;
  });
  // EKS4-T3-TN1 (CEO 21.12.2026): yeni sahibin seçimi; kayıt ucuyla aynı denetim (yat.duzelt izni; izni olmayana 404). Kayıt ucunun kabul ettiği taraflar: aktif taraf, yatın mevcut sahibi hariç. Yalnız okuma.
  s.get('/yat/:id/sahip-devri/taraf/ara', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; const izinli = (await kullaniciIzinleri(b.db, i.oturum!.kullanici)).includes('yat.duzelt');
    const yt = izinli && UUID.test(id) ? (await b.db.query(`SELECT yat_sahibi_ref FROM yat WHERE kimlik = $1`, [id])).rows[0] : undefined;
    if (!yt) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return tarafSecenekleri(b.db, aramaKelimesi(i), { aktif: true, haric: yt.yat_sahibi_ref });
  });
  s.post('/yat/:id/sahip-devri', yonetici, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tarafNo?: string; devirTarihi?: string; dayanak?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!g.tarafNo?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(g.devirTarihi ?? '') || !g.dayanak?.trim()) return y.code(400).send({ hata: 'Yeni sahibin taraf numarası, devir tarihi ve dayanak belge (satış sözleşmesi, ruhsat vb.) zorunludur.' });
    if (g.devirTarihi! > istanbulBugun()) return y.code(400).send({ hata: 'Devir tarihini bugün veya geçmiş bir tarih olarak girmenizi rica ederiz.' });
    const t = (await b.db.query(`SELECT kimlik, unvan_ad_soyad FROM taraf WHERE taraf_no = $1 AND durum = 'Aktif'`, [g.tarafNo.trim()])).rows[0];
    if (!t) return y.code(400).send({ hata: 'Bu numarada aktif taraf kaydı bulunamadı.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // DNT-173: yatın sahibi kilitle okunur; eşzamanlı iki devirde ikincisi önceki sahibi bayat değerle yazmaz.
      const yt = (await c.query(`SELECT yat_adi, yat_sahibi_ref FROM yat WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!yt) { await c.query('ROLLBACK'); return y.code(404).send({ hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' }); }
      if (t.kimlik === yt.yat_sahibi_ref) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Seçilen taraf zaten yatın sahibidir.' }); }
      await c.query(`INSERT INTO yat_sahip_gecmisi (yat_ref, onceki_sahip_ref, yeni_sahip_ref, devir_tarihi, dayanak, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [id, yt.yat_sahibi_ref, t.kimlik, g.devirTarihi, g.dayanak.trim(), o.kullanici]);
      await c.query(`UPDATE yat SET yat_sahibi_ref = $2, yetkili_malik_ref = NULL, guncelleme_zamani = now() WHERE kimlik = $1`, [id, t.kimlik]);
      const acik = (await c.query(`SELECT kimlik, dosya_no, dosya_sorumlusu_ref FROM dosya WHERE yat_ref = $1 AND statu NOT IN ('Kapalı', 'İptal')`, [id])).rows;
      const { kartAc } = await import('./is_motoru.js');
      for (const d of acik) if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Yat Sahibi Değişti', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Sahibi Değişti`, ozet: `${yt.yat_adi} ${g.devirTarihi!.split('-').reverse().join('.')} tarihinde ${t.unvan_ad_soyad} adına devredildi. Dosyadaki taraf, onay ve ödeme sorumlusunu gözden geçiriniz.`, sahipKullanici: d.dosya_sorumlusu_ref, sonZaman: new Date(Date.now() + 2 * 86_400_000), nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Sahip Devri', nesneTuru: 'Yat', nesneKimligi: id, eski: { yat_sahibi_ref: yt.yat_sahibi_ref }, yeni: { yat_sahibi_ref: t.kimlik, devir: g.devirTarihi }, gerekce: g.dayanak.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { acikDosya: acik.length };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.post('/yat/:id/duzelt', yonetici, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const { alanlar, kaynak, gerekce } = (i.body ?? {}) as { alanlar?: Record<string, unknown>; kaynak?: string; gerekce?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Değişiklik gerekçesi zorunludur.' });
    if (kaynak && !KAYNAKLAR.includes(kaynak) && !/^Diğer: S/.test(kaynak)) return y.code(400).send({ hata: 'Bilgi kaynağı geçersiz.' });
    const ad = Object.keys(alanlar && typeof alanlar === 'object' ? alanlar : {}).filter((a) => anahtarla(DUZELTILEBILIR, a)); // DNT-173: "constructor", "toString" gibi nesne yöntemi adları alan sayılmaz (sütun adı olarak SQL'e gidip 500 veriyordu)
    if (!ad.length) return y.code(400).send({ hata: 'Düzeltilecek alan yok.' });
    if (alanlar!.mmsi && !/^[0-9]{9}$/.test(String(alanlar!.mmsi))) return y.code(400).send({ hata: 'MMSI 9 haneli rakam olmalıdır.' }); // YG-091 // Yat değeri ve mülkiyet burada değişmez (YG-116, YG-476).
    const eski = (await b.db.query(`SELECT ${ad.join(',')} FROM yat WHERE kimlik = $1`, [id])).rows[0];
    if (!eski) return y.code(404).send({ hata: 'Yat kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    // YG-1245: eksik teknik bilgi kaynaksız doldurulmaz.
    if (!kaynak && ['tam_boy_m', 'govde_malzemesi', 'tahrik_turu'].some((a) => ad.includes(a) && (eski[a] === null || eski[a] === 'Bilinmiyor') && alanlar![a] !== '' && alanlar![a] != null)) return y.code(400).send({ hata: 'Eksik bilgiyi tamamlarken bilgi kaynağını seçmenizi rica ederiz.' });
    const kume = ad.map((a, n) => `${a} = $${n + 2}`);
    const degerler: unknown[] = ad.map((a) => alanlar![a] === '' ? null : alanlar![a]);
    if (kaynak && ad.includes('tam_boy_m')) { degerler.push(kaynak); kume.push(`boy_kaynagi = $${degerler.length + 1}`); }
    if (kaynak && ad.includes('govde_malzemesi')) { degerler.push(kaynak); kume.push(`govde_kaynagi = $${degerler.length + 1}`); }
    await b.db.query(`UPDATE yat SET ${kume.join(', ')}, guncelleme_zamani = now() WHERE kimlik = $1`, [id, ...degerler]);
    await yatGeciciKaydiKaldir(b.db, id); // DNT-22a: düzeltme kimliği tamamlarsa (mükerrerlik kontrolü yapılmışsa) geçici yat kaydı kalkar
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Kaydı Düzeltildi', nesneTuru: 'Yat', nesneKimligi: id, eski, yeni: alanlar, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    if (!(await (await import('./dosya.js')).yatEksikleri(b.db, id)).length) await kartKapat(b.db, 'Eksik Yat Bilgisi', id); // YG-1245
    // YG-096: bayrak, kullanım ve klas bilgisi tamamlanınca görev kapanır.
    if (!(await b.db.query(`SELECT 1 FROM yat WHERE kimlik = $1 AND (bayrak IS NULL OR kullanim_amaci IS NULL OR klas_durumu IS NULL OR (klas_durumu = 'Evet' AND klas_kurulusu IS NULL))`, [id])).rowCount) await kartKapat(b.db, 'Eksik Klas ve Kullanım Bilgisi', id);
    return { tamam: true };
  });

  s.get('/taraf/ara', ihbarci, async (i) => {
    const a = q((i.query as { q?: string }).q);
    if (a.length < 2) return [];
    return (await b.db.query(`SELECT kimlik, taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, telefon, eposta, durum, tckn, vergi_no FROM taraf WHERE lower(unvan_ad_soyad) LIKE '%' || lower($1) || '%' OR vergi_no = $1 OR tckn = $1 ORDER BY lower(unvan_ad_soyad) LIMIT 20`, [a])).rows.map((r) => ({ ...r, tckn: maskeTckn(r.tckn) }));
  });
  // YG-518: taraf ana kaydının telefon ve e-posta geçmişi; güncel değer bildirim hedefidir, eski değerler kanıt olarak kalır.
  s.get('/taraf/:no/iletisim-gecmisi', ihbarci, async (i, y) => {
    const { no } = i.params as { no: string };
    const t = (await b.db.query(`SELECT kimlik::text FROM taraf WHERE taraf_no = $1`, [no])).rows[0];
    if (!t) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    return (await b.db.query(`SELECT tur, deger, kaynak, gecerli, bildirim_hedefi, olusturma_zamani, gecersiz_zamani FROM ana_iletisim_gecmisi WHERE kayit_turu = 'Taraf' AND kayit_ref = $1 ORDER BY tur, bildirim_hedefi DESC, olusturma_zamani DESC`, [t.kimlik])).rows;
  });
  // YG-106: Müşteri Ana Kaydı; kimlik, vergi/MERSİS, KEP, sözleşmeler, sistemce hesaplanan açık alacak, yetki belgeleri, yatlar ve dosyalar.
  s.get('/taraf/:no/ana-kayit', ihbarci, async (i, y) => {
    const { no } = i.params as { no: string };
    const t = (await b.db.query(`SELECT kimlik, taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, tckn, vergi_dairesi, vergi_no, mersis_no, kep_adresi, adres, il, ulke, telefon, eposta, kurumsal_onay_epostasi, durum, pasif, pasif_gerekcesi, tarama_sonucu, tarama_tarihi::text FROM taraf WHERE taraf_no = $1`, [no])).rows[0];
    if (!t) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const { acikAlacak } = await import('./alacak.js');
    const q = async (sql: string) => (await b.db.query(sql, [t.kimlik])).rows;
    return {
      kimlik: { ...t, kimlik: undefined, tckn: maskeTckn(t.tckn) },
      acikAlacakEur: await acikAlacak(b.db, t.kimlik),
      faturalar: await q(`SELECT f.fatura_no, f.proforma_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, f.toplam_eur, f.tahsil_edilen_eur, f.vade::text, f.durum FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE y.yat_sahibi_ref = $1 AND f.muhatap <> 'Sigorta Şirketi' AND f.durum IN ('Faturalandı', 'Kısmi Tahsil') ORDER BY f.vade NULLS LAST`),
      sozlesmeler: await q(`SELECT sozlesme_no, sozlesme_turu, yururluk::text, bitis::text, durum FROM sozlesme_kaydi WHERE taraf_ref = $1 ORDER BY yururluk DESC`),
      yetkiBelgeleri: await q(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, k.yetki_dayanagi_turu, k.belge_duzenleyen, k.belge_tarihi::text, k.gecerlilik_bitisi::text, k.yetkili_islemler FROM yetki_kaydi k JOIN dosya_tarafi t ON t.kimlik = k.dosya_tarafi_ref JOIN dosya d ON d.kimlik = k.dosya_ref WHERE t.taraf_ref = $1 ORDER BY k.belge_tarihi DESC`),
      yetkililer: t.telefon ? (await b.db.query(`SELECT h.ad_soyad, k.rol, k.belge_durumu, k.bitis_tarihi::text FROM yat_yetkilisi_kaydi k JOIN kullanici_hesabi h ON h.kimlik = k.kullanici_ref WHERE k.sahip_telefon = $1 ORDER BY h.ad_soyad`, [t.telefon])).rows : [],
      yatlar: await q(`SELECT y.kimlik, y.yat_adi, y.tur, y.bayrak, y.tam_boy_m, (SELECT count(*)::int FROM dosya d WHERE d.yat_ref = y.kimlik AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')) acik_dosya FROM yat y WHERE y.yat_sahibi_ref = $1 ORDER BY y.yat_adi`),
      dosyalar: await q(`SELECT DISTINCT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.statu, d.olusturma_zamani FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik WHERE y.yat_sahibi_ref = $1 OR t.taraf_ref = $1 ORDER BY d.olusturma_zamani DESC LIMIT 50`),
    };
  });
  // YG-926: taraf pasife alınır (gerekçeyle); pasif yat sahibiyle yeni dosya açılmaz. Operasyon Müdürü veya Müşteri ve Paydaş Gelişim Uzmanı.
  s.post('/taraf/:no/pasif', ihbarci, async (i, y) => {
    const o = i.oturum!; const { no } = i.params as { no: string }; const g = (i.body ?? {}) as { pasif?: boolean; gerekce?: string };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Operasyon Müdürü', 'Müşteri ve Paydaş Gelişim Uzmanı')`, [o.kullanici])).rowCount) return y.code(403).send({ hata: 'Tarafı Operasyon Müdürü veya Müşteri ve Paydaş Gelişim Uzmanı pasife alır.' });
    if (typeof g.pasif !== 'boolean' || (g.pasif && !g.gerekce?.trim())) return y.code(400).send({ hata: 'Durum ve gerekçe zorunludur.' });
    const r = await b.db.query(`UPDATE taraf SET pasif = $2, pasif_gerekcesi = $3, pasif_yapan_ref = $4, pasif_zamani = now() WHERE taraf_no = $1 RETURNING kimlik`, [no, g.pasif, g.gerekce?.trim() || null, o.kullanici]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.pasif ? 'Taraf Pasife Alındı' : 'Taraf Aktifleştirildi', nesneTuru: 'Taraf', nesneKimligi: r.rows[0].kimlik, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/taraf', ihbarci, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { kisiTuru?: string; musteriTuru?: string; ad?: string; tckn?: string; vergiNo?: string; vergiDairesi?: string; telefon?: string; eposta?: string; adres?: string; il?: string; ulke?: string; roller?: string[] };
    if (!['Gerçek kişi', 'Tüzel kişi'].includes(g.kisiTuru ?? '')) return y.code(400).send({ hata: 'Kişi türünü seçiniz.' });
    if (!g.ad?.trim()) return y.code(400).send({ hata: 'Ad soyad veya unvan zorunludur.' });
    // YG-1378: telefon veya e-postadan en az biri; e-posta ve telefon biçimi denetlenir.
    if (!g.telefon?.trim() && !g.eposta?.trim()) return y.code(400).send({ hata: 'Telefon veya e-postadan en az birini giriniz.' });
    if (g.eposta?.trim() && !epostaGecerli(g.eposta.trim())) return y.code(400).send({ hata: 'E-posta adresini kontrol etmenizi rica ederiz.' });
    if (g.telefon?.trim() && !/^\+?[0-9 ()-]{10,20}$/.test(g.telefon.trim())) return y.code(400).send({ hata: 'Telefon numarası geçersiz.' });
    if (g.tckn && !tcknGecerli(g.tckn)) return y.code(400).send({ hata: 'T.C. Kimlik Numarası geçersiz.' });
    if (g.vergiNo && !vergiNoGecerli(g.vergiNo)) return y.code(400).send({ hata: 'Vergi numarasını kontrol etmenizi rica ederiz.' });
    const es = await b.db.query(`SELECT taraf_no FROM taraf WHERE vergi_no = $1 OR tckn = $2 LIMIT 1`, [g.vergiNo ?? null, g.tckn ?? null]);
    if (es.rows[0]) return y.code(409).send({ hata: `Bu kimlik bilgisiyle kayıt mevcuttur: ${es.rows[0].taraf_no}`, tarafNo: es.rows[0].taraf_no });
    // YG-926: tüzel kişide aynı unvanla (büyük-küçük harf ve Türkçe karakter farkı gözetmeden) ikinci kayıt açılmaz.
    if (g.kisiTuru === 'Tüzel kişi') { const u = (await b.db.query(`SELECT taraf_no FROM taraf WHERE kisi_turu = 'Tüzel kişi' AND tr_norm(trim(unvan_ad_soyad)) = tr_norm(trim($1)) LIMIT 1`, [g.ad.trim()])).rows[0];
      if (u) return y.code(409).send({ hata: `Bu unvanla kayıt mevcuttur: ${u.taraf_no}`, tarafNo: u.taraf_no }); }
    const { rows } = await b.db.query(
      `INSERT INTO taraf (taraf_no, kisi_turu, musteri_turu, unvan_ad_soyad, tckn, vergi_no, vergi_dairesi, telefon, eposta, adres, il, ulke, taraf_rolleri, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING kimlik, taraf_no`,
      [await tarafNo(b.db), g.kisiTuru, g.musteriTuru ?? null, g.ad.trim(), g.tckn ?? null, g.vergiNo ?? null, g.vergiDairesi ?? null, g.telefon ?? null, g.eposta ?? null, g.adres ?? null, g.il ?? null, g.ulke ?? 'TR', g.roller ?? [], o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Taraf Kaydı Açıldı', nesneTuru: 'Taraf', nesneKimligi: rows[0].kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return rows[0];
  });
}
