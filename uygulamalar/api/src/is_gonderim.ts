/**
 * SDL-3 (CEO 31.12.2026): "İş kime gitti?" görünürlüğü. Yeni basamak, onay ya da kontrol eklemez; yalnız işin gittiği yeri gösterir.
 * 1. Gönderen: istekte açılan ya da yeni makama geçen iş kartları (kartAc, karar ucu) ve dış kullanıcıya giden bildirimler istek bağlamında toplanır;
 *    ortak onSend kancası başarılı JSON yanıtına `gonderildi: [{ rol, kisi, baslik, ... }]` ekler. Kişi adı: kart kişiye verilmişse o kişi, değilse rolün tek
 *    etkin sahibi; birden çok sahip varsa yalnız rol adı. Geri alınan (ROLLBACK) kart veritabanında bulunmadığından listeye girmez.
 * 2. Alıcı: GET /is/yeni?son=<zaman> son zamandan sonra kişiye düşen işleri döner (mevcut bildirim tablosundan; yeni tablo yok). Web kabuğu 20 saniyede bir sorar.
 */
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { istekBaglami } from './denetim.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';

/** Kart istek içinde açıldı ya da yeni makama geçti. */
export function acilanKartKaydet(kimlik: string): void {
  const st = istekBaglami.getStore(); if (st?.acilanKartlar && !st.acilanKartlar.includes(kimlik)) st.acilanKartlar.push(kimlik);
}
/** Bildirim bir kullanıcıya yazıldı; yanıtta yalnız dış kullanıcılar (firma, sigorta, yat sahibi) gösterilir. */
export function disAliciKaydet(kullanici: string, baslik: string): void {
  const st = istekBaglami.getStore(); if (st?.disAlicilar && st.disAlicilar.length < 50) st.disAlicilar.push({ kullanici, baslik });
}

/**
 * SDL-K8 (CEO 31.12.2026): arka planda yürüyen ve dosyanın akışını durdurmayan kartlar işlemi yapana "iş kime gitti" diye gösterilmez (dosya elle girilen
 * değerle ilerler). Kart alıcısına (Marka Model Onayı: Operasyon Müdürü, MRK-3) bugünkü gibi düşer.
 */
export const ARKA_PLAN_KARTLARI = ['Marka Model Onayı'];

export interface Gonderilen { rol: string; kisi: string | null; baslik: string; kart?: string; tur?: string; dosyaNo?: string | null; yat?: string | null; bende?: boolean; benimRolum?: string | null }

const DIS_GRUP: [RegExp, string][] = [[/Birliği Firması/, 'Çözüm Ortağı'], [/Eksper/, 'Sigorta Eksperi'] /* K35 (U1-016) */, [/Sigorta/, 'Sigorta Şirketi'], [/Yat/, 'Yat Sahibi'], [/Broker/, 'Broker']];
const disGrupAdi = (g: string) => DIS_GRUP.find(([d]) => d.test(g))?.[1] ?? g;

/** İstekte açılan kartların ve dış alıcıların kime gittiği (aktör: işlemi yapan kişi; kendi başka rolüyle alıcıysa bende işaretlenir). */
export async function gonderilenler(db: Pool | PoolClient, kartlar: string[], dis: { kullanici: string; baslik: string }[], aktor: string | null): Promise<Gonderilen[]> {
  const l: Gonderilen[] = [];
  if (kartlar.length) {
    const { KART_DOSYA_NO } = await import('./is_motoru.js');
    const r = await db.query(`WITH k AS (SELECT k.*, ${KART_DOSYA_NO} dosya_no,
          CASE WHEN k.durum = 'İade Edildi' THEN NULL WHEN k.kategori = 'onay' AND cardinality(k.zincir) > 0 THEN k.zincir[k.kademe + 1] ELSE k.sahip_rol_ref END hedef_rol,
          CASE WHEN k.durum = 'İade Edildi' THEN k.hazirlayan_ref WHEN k.kategori <> 'onay' OR k.kademe = 0 THEN k.sahip_kullanici_ref END hedef_kisi
        FROM is_karti k WHERE k.kimlik = ANY($1::uuid[]) AND k.durum IN ('Bekliyor', 'İade Edildi') AND NOT k.tur = ANY($3::text[]))
      SELECT k.kimlik, k.tur, k.baslik, k.dosya_no, y.yat_adi, k.hedef_kisi,
        coalesce(x.rol_adi, (SELECT r.rol_adi FROM rol_atamasi ra JOIN rol r ON r.kimlik = ra.rol_ref WHERE ra.kullanici_ref = k.hedef_kisi AND ra.atama_durumu = 'Aktif'
          /* U2-029 (K37, U1-022): birden çok rolü olan kişide kartın işini yapan rol yazılır (ör. Firma Ödemesi: Muhasebe ve Finans Uzmanı; önceden ilk atanan rol, ör. CEO Asistanı) */
          ORDER BY (r.rol_adi = CASE k.tur WHEN 'Firma Ödemesi' THEN 'Muhasebe ve Finans Uzmanı' WHEN 'Fatura ve Tahsilat' THEN 'Muhasebe ve Finans Uzmanı' WHEN 'Teknik Kabul' THEN 'Teknik Uzman' WHEN 'Hakediş Doğrulama' THEN 'Dosya Sorumlusu' WHEN 'Keşif Paketi Kontrolü' THEN 'Teknik Müdür' WHEN 'İşe Başlama Kontrolü' THEN 'Teknik Müdür' WHEN 'Keşif Talebi Hazır' THEN 'Teknik Müdür' /* RHB-4 (karar 128) */ END) IS TRUE DESC,
            (r.kullanici_gruplari = 'LGM İç Rolü') DESC, ra.baslangic_tarihi LIMIT 1)) rol,
        coalesce(h.ad_soyad, (SELECT CASE WHEN count(DISTINCT a.kullanici_ref) = 1 THEN min(u.ad_soyad) END FROM ${ETKIN_ROL_ATAMASI} a JOIN kullanici_hesabi u ON u.kimlik = a.kullanici_ref WHERE a.rol_ref = x.kimlik AND a.atama_durumu = 'Aktif')) kisi,
        (k.hedef_kisi IS NOT NULL AND k.hedef_kisi = $2) OR (k.hedef_kisi IS NULL AND EXISTS (SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a WHERE a.rol_ref = x.kimlik AND a.kullanici_ref = $2 AND a.atama_durumu = 'Aktif')) bende
      FROM k LEFT JOIN rol x ON x.kimlik = k.hedef_rol LEFT JOIN kullanici_hesabi h ON h.kimlik = k.hedef_kisi
        LEFT JOIN dosya d ON d.dosya_no = k.dosya_no LEFT JOIN yat y ON y.kimlik = d.yat_ref
      ORDER BY array_position($1::uuid[], k.kimlik)`, [kartlar, aktor, ARKA_PLAN_KARTLARI]);
    for (const x of r.rows) l.push({ rol: x.rol ?? 'İlgili Makam', kisi: x.kisi ?? null, baslik: x.baslik, kart: x.kimlik, tur: x.tur, dosyaNo: x.dosya_no ?? null, yat: x.yat_adi ?? null, bende: Boolean(x.bende), benimRolum: x.bende ? x.rol ?? null : null });
  }
  if (dis.length) {
    const r = await db.query(`SELECT h.kimlik, h.kullanici_grubu, h.ad_soyad, coalesce((SELECT k.ticari_unvan FROM kurulus_kullanici kk JOIN kurulus k ON k.kimlik = kk.kurulus_ref WHERE kk.kullanici_ref = h.kimlik LIMIT 1), (SELECT sk.sigortaci_adi FROM sigorta_kullanici sk WHERE sk.kullanici_ref = h.kimlik)) unvan,
        EXISTS (SELECT 1 FROM sigorta_kullanici sk WHERE sk.kullanici_ref = h.kimlik) sirketli /* U2-029 (K41): sigorta grubunda şirkete bağlı hesap Sigorta Şirketi, bağlı olmayan Sigorta Eksperidir (T3-219) */
      FROM kullanici_hesabi h WHERE h.kimlik = ANY($1::text[]) AND h.kullanici_grubu NOT IN ('LGM İç Rolü', 'Sistem/Hizmet Hesabı')`, [[...new Set(dis.map((d) => d.kullanici))]]);
    const h = new Map(r.rows.map((x) => [x.kimlik as string, x]));
    const gorulen = new Set<string>();
    for (const d of dis) {
      const x = h.get(d.kullanici); if (!x) continue;
      const kisi = (x.unvan ?? x.ad_soyad ?? null) as string | null; const anahtar = `${kisi}|${d.baslik}`;
      if (gorulen.has(anahtar)) continue; gorulen.add(anahtar); // aynı firmanın birden çok kullanıcısına giden aynı iş tek satır
      l.push({ rol: /Sigorta/.test(String(x.kullanici_grubu)) ? (x.sirketli ? 'Sigorta Şirketi' : 'Sigorta Eksperi') : disGrupAdi(String(x.kullanici_grubu)), kisi, baslik: d.baslik });
    }
  }
  return l;
}

/** Ortak kanca: istek bağlamı her istekte açılır; başarılı JSON nesne yanıtına gonderildi alanı eklenir (uç kendisi verdiyse dokunulmaz). */
export function isGonderimKancasi(s: FastifyInstance, db: Pool) {
  s.addHook('onSend', async (i, y, govde) => {
    const st = i.isGonderimi; if (!st || (!st.acilanKartlar?.length && !st.disAlicilar?.length)) return govde;
    if (y.statusCode < 200 || y.statusCode >= 300 || typeof govde !== 'string' || !String(y.getHeader('content-type') ?? '').includes('json')) return govde;
    try {
      const j = JSON.parse(govde) as unknown;
      if (!j || typeof j !== 'object' || Array.isArray(j) || 'gonderildi' in j) return govde;
      const lgm = i.oturum?.grup === 'LGM İç Rolü';
      // Dış kullanıcı (firma, sigorta) yalnız işin gittiği LGM rolünü görür; kişi adı ve diğer dış alıcılar gösterilmez (sade ekran, kişisel veri yok).
      const l = (await gonderilenler(db, st.acilanKartlar ?? [], lgm ? st.disAlicilar ?? [] : [], i.oturum?.kullanici ?? null))
        .map((g) => (lgm ? g : { rol: g.rol, kisi: null, baslik: g.baslik }));
      return l.length ? JSON.stringify({ ...j, gonderildi: l }) : govde;
    } catch { return govde; }
  });
}

declare module 'fastify' { interface FastifyRequest { isGonderimi?: { acilanKartlar?: string[]; disAlicilar?: { kullanici: string; baslik: string }[] } } }

/** Alıcı tarafı: son zamandan sonra kişiye düşen işler. LGM: bekleyen ve kişinin Bugün'ündeki kart bildirimleri; dış kullanıcı: okunmamış bildirimler. */
export function isGonderimYollari(s: FastifyInstance, b: Baglam) {
  isAcikYolu(s, b); // K33
  takipYolu(s, b); // TKP-1
  s.get('/is/yeni', { preHandler: tamOturumGerekli(b) }, async (i) => {
    const o = i.oturum!; const q = (i.query ?? {}) as { son?: string };
    const simdi = new Date(); const t = q.son ? new Date(q.son) : null;
    // İlk sorguda son yarım saat; sonrakilerde iki dakika örtüşmeyle (uzun işlemde bildirim satırının zamanı işlemin başlangıcıdır). Tekrarı istemci süzer.
    const son = t && !Number.isNaN(+t) ? new Date(Math.max(+t - 120_000, +simdi - 86_400_000)) : new Date(+simdi - 1_800_000);
    if (o.grup !== 'LGM İç Rolü') {
      // K34 (U1-056): kartın düğmesi işi doğrudan açsın diye dosya kimliği ve (çözüm ortağında) iş emri döner. İş emri sırası: bildirimin olay anahtarındaki
      // iş emri, başlıktaki iş emri numarası, yoksa aynı dosyada kuruma verilmiş en son iş emri (teklif sonucu, ödeme bildirimi).
      const r = await b.db.query(`SELECT n.kimlik, n.zaman, n.baslik, coalesce(d.dosya_no, dd.dosya_no) dosya_no, coalesce(d.kimlik, dd.kimlik) dosya_kimlik, ie.kimlik is_emri, ${(await import('./bildirim.js')).BILDIRIM_ISLEM_BEKLER('n')} islem /* K35 */,
          CASE WHEN n.baslik ILIKE '%onay%' THEN (SELECT t.kimlik FROM onay_talebi t WHERE t.dosya_ref = coalesce(d.kimlik, dd.kimlik) AND t.alici_kullanici_ref = $1 AND t.durum = 'Bekliyor' AND t.son_gecerlilik > now() ORDER BY t.olusturma_zamani LIMIT 1) END onay_talebi /* U2-005 (K37) */
        FROM bildirim n LEFT JOIN dosya d ON d.kimlik = n.dosya_ref
        LEFT JOIN dosya dd ON d.kimlik IS NULL AND dd.dosya_no = substring(n.baslik FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}')
        LEFT JOIN LATERAL (SELECT e.kimlik FROM is_emri e WHERE e.kurulus_ref IN (SELECT kk.kurulus_ref FROM kurulus_kullanici kk WHERE kk.kullanici_ref = $1)
            AND (e.kimlik::text = ANY(string_to_array(coalesce(n.olay_anahtari, ''), ':')) OR e.is_emri_no = substring(n.baslik FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}-[A-Z]+[0-9]+') OR e.dosya_ref = coalesce(d.kimlik, dd.kimlik))
          ORDER BY (e.kimlik::text = ANY(string_to_array(coalesce(n.olay_anahtari, ''), ':'))) DESC, (e.is_emri_no = substring(n.baslik FROM 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}-[A-Z]+[0-9]+')) IS TRUE DESC, e.olusturma_zamani DESC LIMIT 1) ie ON true
        WHERE n.kullanici_ref = $1 AND n.gizlenme_zamani IS NULL AND n.okunma_zamani IS NULL AND n.zaman > $2 ORDER BY n.zaman DESC LIMIT 20`, [o.kullanici, son]);
      const yat = await yatAdlari(b.db, r.rows.map((x) => x.dosya_no));
      return { simdi, isler: r.rows.map((x) => ({ kimlik: x.kimlik, zaman: x.zaman, baslik: x.baslik, dosyaNo: x.dosya_no ?? null, yat: yat.get(x.dosya_no) ?? null, isEmri: x.is_emri ?? null, dosyaKimlik: x.dosya_kimlik ?? null, islem: Boolean(x.islem), ...(x.onay_talebi ? { onayTalebi: x.onay_talebi } : {}) })) };
    }
    const { KART_DOSYA_NO } = await import('./is_motoru.js');
    const r = await b.db.query(`WITH r AS (SELECT a.rol_ref FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif')
      SELECT n.kimlik, n.zaman, k.kimlik kart, k.tur, k.kategori, k.baslik, k.nesne_turu, k.nesne_kimligi, coalesce(${KART_DOSYA_NO}, (SELECT nd.dosya_no FROM dosya nd WHERE nd.kimlik = n.dosya_ref) /* U1-022: bildirimin dosyası */, t.talep_no, substring(k.baslik FROM '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}')) dosya_no, ty.yat_adi talep_yat,
        coalesce(a.yapan_ref, k.hazirlayan_ref) hazirlayan, g.ref gonderen_ref, coalesce((SELECT x.rol_adi FROM rol x WHERE x.kimlik = a.rol_ref),
          (SELECT x.rol_adi FROM rol_atamasi ra JOIN rol x ON x.kimlik = ra.rol_ref WHERE ra.kullanici_ref = g.ref AND ra.atama_durumu = 'Aktif' ORDER BY (x.kullanici_gruplari = 'LGM İç Rolü') DESC, ra.baslangic_tarihi LIMIT 1)) gonderen_rol,
        (SELECT h.ad_soyad FROM kullanici_hesabi h WHERE h.kimlik = g.ref) gonderen_ad
      FROM bildirim n JOIN is_karti k ON k.kimlik = n.is_ref
        LEFT JOIN talep t ON k.nesne_turu = 'Talep' AND t.kimlik::text = k.nesne_kimligi LEFT JOIN yat ty ON ty.kimlik = t.yat_ref /* K33: ihbar kartında ihbar no ve yat adı */
        LEFT JOIN LATERAL (SELECT s.yapan_ref, s.rol_ref FROM is_karti_adim s WHERE s.is_ref = k.kimlik AND s.zaman <= n.zaman + interval '1 second' ORDER BY s.kimlik DESC LIMIT 1) a ON n.olay_anahtari LIKE 'kart-karar:%'
      /* U1-022: kendiliğinden açılan kartta (hazırlayan yok) gönderen, kartı açan isteğin işlem izindeki kişidir (firma, yat sahibi veya iç kullanıcı); dış kullanıcının rolü de yazılır. */
      LEFT JOIN LATERAL (SELECT coalesce(a.yapan_ref, k.hazirlayan_ref, (SELECT z.aktor_ref FROM denetim_izi z WHERE n.iliski_kimligi IS NOT NULL AND z.iliski_kimligi = n.iliski_kimligi AND z.aktor_ref IS NOT NULL ORDER BY z.kimlik LIMIT 1)) ref) g ON true
      WHERE n.kullanici_ref = $1 AND n.gizlenme_zamani IS NULL AND n.zaman > $2 AND (n.olay_anahtari LIKE 'kart-ac:%' OR n.olay_anahtari LIKE 'kart-karar:%')
        AND ((k.durum = 'Bekliyor' AND (k.sahip_kullanici_ref = $1 OR k.sahip_rol_ref IN (SELECT rol_ref FROM r) OR (k.kategori = 'onay' AND k.zincir[k.kademe + 1] IN (SELECT rol_ref FROM r))))
          OR (k.durum = 'İade Edildi' AND k.hazirlayan_ref = $1))
      ORDER BY n.zaman DESC LIMIT 20`, [o.kullanici, son]);
    const yat = await yatAdlari(b.db, r.rows.map((x) => x.dosya_no));
    return { simdi, isler: r.rows.filter((x) => x.hazirlayan !== o.kullanici).map((x) => ({ kimlik: x.kimlik, zaman: x.zaman, kart: x.kart, tur: x.tur, baslik: x.baslik, ...(x.kategori === 'onay' ? { onay: true } : {}) /* U2-003 (K37) */, ...(x.nesne_turu === 'Talep' ? { talep: x.nesne_kimligi } : {}), dosyaNo: x.dosya_no ?? null, yat: yat.get(x.dosya_no) ?? x.talep_yat ?? null,
      // U2-029 (K37): proforma ve onaylı talimattan program tarafından açılan kartlarda gönderen program yazılır (önceden tetikleyen yat sahibi yazıyordu).
      gonderen: x.gonderen_ref && x.gonderen_ref !== o.kullanici && !['Fatura ve Tahsilat', 'Firma Ödemesi'].includes(x.tur) ? { rol: x.gonderen_rol ?? null, ad: x.gonderen_ad ?? null } : null })) };
  });
}

/**
 * K33 (U1-021): sağ alttaki Yeni İş kartı, işi biten kart için kendiliğinden kalkar. İstemci elindeki kart kimliklerini sorar; yanıt bunlardan hâlâ
 * bekleyenlerdir (Bekliyor ya da İade Edildi). Yalnız durum döner, içerik dönmez.
 */
export function isAcikYolu(s: FastifyInstance, b: Baglam) {
  s.post('/is/acik', { preHandler: tamOturumGerekli(b) }, async (i) => {
    // K34: dış kullanıcının Yeni Bildirim kartı ilgili iş ya da onay bitince kalkar. İstemci bildirim kimliklerini sorar; yanıt işi bitenlerdir.
    // İş doğuran bildirimler: yeni iş emri (kabul bekliyor), keşif paketi iadesi, fatura düzenleme bildirimi (firma faturası girilmemiş hakediş),
    // onay bağlantısı (bekleyen onay), eksper teklif onayı (sigorta onayı yok), teslime hazır (teslim yapılmamış). K35-Y5: bilgi bildirimi aynı dosyada daha yeni bir bildirim gelince ya da 24 saat sonra kendiliğinden kalkar.
    const bl = (((i.body ?? {}) as { bildirimler?: unknown }).bildirimler as unknown[] | undefined ?? []).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50);
    if (bl.length) {
      return { biten: (await b.db.query(`SELECT n.kimlik FROM bildirim n WHERE n.kimlik = ANY($1::uuid[]) AND n.kullanici_ref = $2 AND (
          (n.olay_anahtari LIKE 'is-emri:%' AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.kimlik::text = split_part(n.olay_anahtari, ':', 2) AND e.statu = 'Kabul Bekliyor'))
          OR (n.olay_anahtari LIKE 'kesif-paketi-iade:%' AND NOT EXISTS (SELECT 1 FROM kesif_paketi p WHERE p.kimlik::text = split_part(n.olay_anahtari, ':', 2) AND p.durum = 'İade Edildi'))
          OR (n.olay_anahtari LIKE 'bld80:%' AND NOT EXISTS (SELECT 1 FROM hakedis h WHERE h.is_emri_ref::text = split_part(n.olay_anahtari, ':', 3) AND h.statu <> 'Reddedildi' AND h.firma_fatura_no IS NULL))
          OR (n.olay_anahtari LIKE 'onay-bag:%' AND NOT EXISTS (SELECT 1 FROM onay_talebi t WHERE t.kimlik::text = split_part(n.olay_anahtari, ':', 2) AND t.durum = 'Bekliyor' AND t.son_gecerlilik > now()))
          OR (n.olay_anahtari LIKE 'teklif-eksper:%' AND EXISTS (SELECT 1 FROM sigorta_onayi s WHERE s.teklif_ref::text = split_part(n.olay_anahtari, ':', 2)))
          OR (n.olay_anahtari LIKE 'teslime-hazir:%' AND EXISTS (SELECT 1 FROM dosya d WHERE d.kimlik::text = split_part(n.olay_anahtari, ':', 2) AND d.teslim_tarihi IS NOT NULL))
          OR (n.olay_anahtari !~ '^(is-emri|kesif-paketi-iade|bld80|onay-bag|teklif-eksper|teslime-hazir):' AND (n.okunma_zamani IS NOT NULL OR n.zaman < now() - interval '24 hours' OR EXISTS (SELECT 1 FROM bildirim m WHERE m.kullanici_ref = n.kullanici_ref AND m.zaman > n.zaman AND substring(m.baslik from 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}') = substring(n.baslik from 'LGM-[0-9]{4}-[0-9]{2}-[0-9]{4}')))))`, [bl, i.oturum!.kullanici])).rows.map((x) => x.kimlik as string) };
    }
    const l =(((i.body ?? {}) as { kartlar?: unknown }).kartlar as unknown[] | undefined ?? []).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50);
    if (!l.length) return { acik: [] };
    return { acik: (await b.db.query(`SELECT kimlik FROM is_karti WHERE kimlik = ANY($1::uuid[]) AND durum IN ('Bekliyor', 'İade Edildi')`, [l])).rows.map((x) => x.kimlik as string) };
  });
}

/**
 * TKP-1 A (CEO 01.01.2027, uygulayıcı bildirimi): Bugün'de Sıradaki İşlerim'in altında salt bilgi "Takipteki Dosyalarım" listesi. İzin listesi (K32) yüzünden iş başkasındayken
 * kişinin kendi dosyaları Bugün'den kayboluyordu. Kişinin dosya sorumlusu olduğu ya da ekibinde (Operasyon Müdürü dahil) bulunduğu açık dosyalar; her satırda aşama,
 * işin kimde olduğu (SDL-3: rol ve kişi; LGM kartı yoksa iş emri süren çözüm ortağı) ve kaç gündür beklediği. En uzun bekleyen üstte. Kart değildir, bildirim gitmez.
 */
export function takipYolu(s: FastifyInstance, b: Baglam) {
  s.get('/is/takip', { preHandler: tamOturumGerekli(b) }, async (i) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return { dosyalar: [] };
    const r = await b.db.query(`WITH d AS (SELECT d.kimlik, d.dosya_no, d.asama, d.guncelleme_zamani, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref
        WHERE d.statu = 'Aktif' AND d.birlestirilen_ana_dosya_ref IS NULL
          AND (d.dosya_sorumlusu_ref = $1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $1 AND a.bitis_zamani IS NULL)))
      SELECT d.kimlik, d.dosya_no, d.yat_adi, d.asama, k.baslik is_adi,
        coalesce(x.rol_adi, (SELECT r.rol_adi FROM rol_atamasi ra JOIN rol r ON r.kimlik = ra.rol_ref WHERE ra.kullanici_ref = k.hedef_kisi AND ra.atama_durumu = 'Aktif'
          /* U2-029 (K37, U1-022): birden çok rolü olan kişide kartın işini yapan rol yazılır (ör. Firma Ödemesi: Muhasebe ve Finans Uzmanı; önceden ilk atanan rol, ör. CEO Asistanı) */
          ORDER BY (r.rol_adi = CASE k.tur WHEN 'Firma Ödemesi' THEN 'Muhasebe ve Finans Uzmanı' WHEN 'Fatura ve Tahsilat' THEN 'Muhasebe ve Finans Uzmanı' WHEN 'Teknik Kabul' THEN 'Teknik Uzman' WHEN 'Hakediş Doğrulama' THEN 'Dosya Sorumlusu' WHEN 'Keşif Paketi Kontrolü' THEN 'Teknik Müdür' WHEN 'İşe Başlama Kontrolü' THEN 'Teknik Müdür' WHEN 'Keşif Talebi Hazır' THEN 'Teknik Müdür' /* RHB-4 (karar 128) */ END) IS TRUE DESC,
            (r.kullanici_gruplari = 'LGM İç Rolü') DESC, ra.baslangic_tarihi LIMIT 1)) rol,
        coalesce(h.ad_soyad, (SELECT CASE WHEN count(DISTINCT a.kullanici_ref) = 1 THEN min(u.ad_soyad) END FROM ${ETKIN_ROL_ATAMASI} a JOIN kullanici_hesabi u ON u.kimlik = a.kullanici_ref WHERE a.rol_ref = x.kimlik AND a.atama_durumu = 'Aktif')) kisi,
        (k.hedef_kisi = $1) bende, f.ticari_unvan firma, f.is_emri_no,
        greatest(0, floor(extract(epoch FROM now() - coalesce(k.bekleme, f.zaman, d.guncelleme_zamani)) / 86400))::int gun
      FROM d
      LEFT JOIN LATERAL (SELECT k.baslik, k.tur /* Y-02 (K38): rol sırası kartın türüne bakar; sütun seçilmediği için sorgu 500 veriyordu */, coalesce(k.kademe_zamani, k.olusturma_zamani) bekleme,
          CASE WHEN k.kategori = 'onay' AND cardinality(k.zincir) > 0 THEN k.zincir[k.kademe + 1] ELSE k.sahip_rol_ref END hedef_rol,
          CASE WHEN k.kategori <> 'onay' OR k.kademe = 0 THEN k.sahip_kullanici_ref END hedef_kisi
        FROM is_karti k WHERE k.durum = 'Bekliyor' AND NOT coalesce(k.bugun_disi, false)
          AND ((k.nesne_turu IN ('Dosya', 'dosya') AND k.nesne_kimligi = d.kimlik::text) OR k.baslik LIKE d.dosya_no || ' %')
        ORDER BY coalesce(k.kademe_zamani, k.olusturma_zamani) LIMIT 1) k ON true
      LEFT JOIN rol x ON x.kimlik = k.hedef_rol LEFT JOIN kullanici_hesabi h ON h.kimlik = k.hedef_kisi
      LEFT JOIN LATERAL (SELECT u.ticari_unvan, e.is_emri_no, e.guncelleme_zamani zaman FROM is_emri e JOIN kurulus u ON u.kimlik = e.kurulus_ref
        WHERE k.baslik IS NULL AND e.dosya_ref = d.kimlik AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu') ORDER BY e.guncelleme_zamani LIMIT 1) f ON true
      ORDER BY gun DESC, d.dosya_no LIMIT 100`, [o.kullanici]);
    return { dosyalar: r.rows.map((x) => ({ kimlik: x.kimlik, dosyaNo: x.dosya_no, yat: x.yat_adi, asama: x.asama, gun: x.gun, isAdi: x.is_adi ?? null,
      kimde: x.is_adi ? (x.bende ? 'Sizde' : x.rol ? (x.kisi ? `${x.rol} (${x.kisi})` : x.rol) : 'İlgili Makam') : x.firma ? `Çözüm Ortağı (${x.firma})` : null })) };
  });
}

async function yatAdlari(db: Pool, nolar: (string | null)[]): Promise<Map<string, string>> {
  const l = [...new Set(nolar.filter((x): x is string => Boolean(x)))]; if (!l.length) return new Map();
  return new Map((await db.query(`SELECT d.dosya_no, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.dosya_no = ANY($1::text[])`, [l])).rows.map((x) => [x.dosya_no as string, x.yat_adi as string]));
}
