import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { bildir, birKez, disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import type { Baglam } from './kimlik.js';
import { rolAlicilari, rolSahipleri } from './makam.js';
import { epostaKapanisi, metinGetir, type Dil } from './metin.js';
import { sureBaslat, sureBitir, talepNumarasi } from './sure.js';
import { UUID, tarafNo, yatBulVeyaAc, type YatGirdisi } from './yat.js';
import { izinGerekli, kullaniciIzinleri } from './yetki.js';
import { tamOturumGerekli } from './kimlik.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { tarafOlustur, tarafGuncelle, esit, yatKayitGuncelle, yatGeciciKaydiKaldir } from './yat_arayuz.js';

type Db = Pool | PoolClient;
export const ONCELIK_SIRA = ['Planlı', 'Normal', 'Yüksek', 'Kritik'];
const IZLEME_ROLLERI = ['Sigorta Şirketi', 'Sigorta Brokeri / Acentesi'];
export const rolId = async (db: Db, ad: string) => (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0].kimlik as string;
export const dilKod = (d: string): Dil => (d === 'İngilizce' ? 'en' : 'tr');

async function liste(db: Db, kod: string) {
  return (await db.query(`SELECT deger, aciklama FROM deger_listesi WHERE liste_kodu = $1 ORDER BY sira`, [kod])).rows as { deger: string; aciklama: string | null }[];
}

/**
 * YG-033: evet olan en üst sınıf; emin olunamazsa üst öncelik (Bilinmiyor riskli sayılır); yanıtlanmayan soru hayırdır.
 * Hiçbir sorunun evet olmadığı ihbar Normal önerilir. YG-038: acil durum Kritiktir.
 */
export async function oncelikOner(db: Db, cevaplar: Record<string, string>, acil: boolean): Promise<string> {
  if (acil) return 'Kritik';
  let en = -1;
  for (const s of await liste(db, 'LST_IHBAR_ONCELIK_SORUSU')) {
    const c = cevaplar[s.deger];
    if (c !== 'Evet' && c !== 'Bilinmiyor') continue;
    const sinif = ONCELIK_SIRA.findIndex((o) => s.aciklama?.includes(o));
    if (sinif > en) en = sinif;
  }
  return en < 0 ? 'Normal' : ONCELIK_SIRA[en]!;
}

/** Portal hesabı olmayan yat sahibi/yetkilisine dosya metni (YG-022, YG-1423). Vefat işaretinde otomatik ileti durur (YG-1477). */
export async function yatTarafinaYaz(c: Db, g: { olay: string; kod: string; dil: Dil; alanlar: Record<string, string | string[]>; telefon?: string | null; eposta?: string | null; konu: string; oncelik?: string; acil?: boolean; ekler?: string[] }) {
  const no = g.alanlar['Dosya No'] ?? g.alanlar['File No'];
  const ek = typeof no === 'string' && no ? await (await import('./aydinlatma_acik.js')).mirasciAydinlatmaEki(c, no, g.dil === 'en' ? 'en' : 'tr') : ''; // YG-1477
  const govde = await metinGetir(c, g.kod, g.dil, g.alanlar);
  // YG-692: e-postada katalog yerleşimine göre M6 (aydınlatma bağlantısı), M8 (Dosya Sorumlusu ve 7/24 Destek Hattı), M9 türevi kapanış.
  let epostaEki = '';
  if (g.eposta) {
    const ds = typeof no === 'string' && no ? (await c.query(`SELECT h.cep_telefonu, h.e_posta FROM dosya d JOIN kullanici_hesabi h ON h.kimlik = d.dosya_sorumlusu_ref WHERE d.dosya_no = $1`, [no])).rows[0] : undefined;
    const iletisim = [ds?.cep_telefonu, ds?.e_posta].filter(Boolean).join(' / '); const hat = await (await import('./acil_ek.js')).destekHatti(c);
    const bag = (await import('./aydinlatma_acik.js')).aydinlatmaBaglantisi();
    const a: Record<string, string> = {}; if (bag) Object.assign(a, { bağlantı: bag, link: bag }); if (iletisim && hat) Object.assign(a, { 'telefon / e-posta': iletisim, 'phone / e-mail': iletisim, telefon: hat, phone: hat });
    epostaEki = await epostaKapanisi(c, g.kod, g.dil, govde, a, ek ? ['M6'] : []);
  }
  const r = await disGonder(c, { olay: g.olay, telefon: g.telefon, eposta: g.eposta, konu: g.konu, metin: govde + ek, epostaEki, whatsappKod: g.kod, smsDe: ['BLD-12', 'BLD-14'].includes(g.kod), oncelik: g.oncelik, acil: g.acil, ekler: g.ekler });
  if (typeof no === 'string' && no) {
    await doganGorevAc(c, g.kod, no, g.olay);
    const pk = (await c.query(`SELECT DISTINCT t.kullanici_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE d.dosya_no = $1 AND t.aktif AND t.kullanici_ref IS NOT NULL AND t.taraf_rolu <> 'Sigorta Şirketi'
      AND ((t.telefon IS NOT NULL AND t.telefon = $2) OR (t.eposta IS NOT NULL AND lower(t.eposta) = lower($3)))`, [no, g.telefon ?? '', g.eposta ?? ''])).rows.map((x) => x.kullanici_ref as string);
    if (pk.length) await (await import('./bildirim.js')).bildir(c, { olay: `portal:${g.olay}`, kullanicilar: pk, baslik: g.konu, ozet: govde.slice(0, 400) }); // YG-548: portal kaydı
  }
  return r;
}

const EKIP_ROLLERI = ['Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü', 'Teknik Uzman', 'Teknik Müdür', 'Saha Koordinatörü', 'Kalite Uzmanı', 'Tedarik Uzmanı'];
const ROL_ADI: Record<string, string> = { 'Muhasebe ve Finans Uzmanı': 'Muhasebe ve Finans Uzmanı' };
const ILK_YANIT_SAAT: Record<string, number> = { Kritik: 0.5, Yüksek: 2, Normal: 4, Planlı: 8 };
/** BGN-1: talebin açık İlk Yanıt süresinin bitişi (sureBaslat ile yazılan dosya_sure kaydı); kayıt yoksa null. */
export async function ilkYanitSonu(c: Db0, talep: string): Promise<Date | null> {
  return ((await c.query(`SELECT bitis FROM dosya_sure WHERE talep_ref = $1 AND tur = 'İlk Yanıt' AND tamamlanma IS NULL ORDER BY bitis LIMIT 1`, [talep])).rows[0]?.bitis as Date | undefined) ?? null;
}

/**
 * DGV-1 (CEO 24.12.2026): doğan görevin kaynak işi. Kart başlığında iç kod yerine işin kısa adı yazar; kaynak iş gerçekleşince kart kendiliğinden kapanır.
 * Kaynak iş iki yoldan bilinir: (1) BLD tanımında anılan ileti (ör. BLD-37 → BLD-38 veya BLD-39) veya burada sayılan ileti dosyadan gönderilince;
 * (2) kayıt koşulu (teklif sigortaya gönderildi, sigorta kararı kaydedildi, ilerleme özeti gönderildi). Eşlenemeyen görevi sahibi veya Dosya Sorumlusu kapatır.
 */
type Db0 = Pool | PoolClient;
/**
 * BGN-2 (30.12.2026): işi program kendisi yapan doğan görevler açılmaz. BLD-37 (teklif sigortaya gönderildi bilgisi) görevi "sigorta kararı kayda girilince
 * BLD-38 veya BLD-39'u göndermek"tir; karar kaydedilince program BLD-38/BLD-39'u kendiliğinden gönderir (teklif.ts), kart da aynı anda kapanıyordu:
 * Dosya Sorumlusunun yapacağı bir iş yoktur, Bugün'de bekleyen gürültü olarak kalıyordu.
 */
export const SISTEM_YAPAR = new Set(['BLD-37']);
/**
 * SDL-K9 (CEO 31.12.2026): "Teklif Gönderimini İzle" (BLD-68) ve "İşe Başlamayı Bildir" (BLD-38) doğan görevleri kart olarak açılmaz. Teklif gönderimini program
 * yapar ve kayıt oluşunca durum dosya sayfasında görünür; işe başlama yazısı firma kabulüyle kendiliğinden gider. Eski açık kartlara dokunulmaz (kurulum eşitlemesi yok).
 */
export const SDL_K9_ACILMAZ = new Set(['BLD-68', 'BLD-38']);
/** SDL-K14 (CEO 31.12.2026): "Müşteri İlerleme Özetini Gönder" doğan görevi (BLD-02, BLD-93) kart olarak açılmaz; haftalık özeti program yazar ve gönderir. */
export const SDL_K14_ACILMAZ = new Set(['BLD-02', 'BLD-93']);
/** BGN-2 kurulum eşitlemesi: bekleyen BLD-37 doğan görevleri Yerine Geçti ile kapanır. */
export async function bgn2DoganEsitle(c: Db0): Promise<number> {
  return (await import('./is_motoru.js')).kartlariKapat(c, { kaynakKod: [...SISTEM_YAPAR], durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
}
const DOGAN_IS: Record<string, { ad: string; kapatan?: string[]; yapildi: string; kosul?: string }> = {
  // TST2-02: sapma ve ek bulgudan doğan görevler işi yapılınca kendiliğinden kapanır (ad boşsa görevin adı metninden; diğer rollerin BLD-04 görevlerine dokunulmaz).
  'BLD-04': { ad: '', yapildi: 'Ek bulgu iletisi yat sahibine ve sigortaya gönderildi',
    kosul: `k.ozet ILIKE '%iletimi%' AND (EXISTS (SELECT 1 FROM sigorta_gonderim g WHERE g.dosya_ref::text = k.nesne_kimligi AND g.tur = 'BLD-04' AND g.durum = 'Gönderildi') OR (NOT EXISTS (SELECT 1 FROM dosya x WHERE x.kimlik::text = k.nesne_kimligi AND x.dosya_niteligi = 'Sigorta bağlantılı') AND EXISTS (SELECT 1 FROM gonderim g JOIN dosya x ON x.kimlik::text = k.nesne_kimligi WHERE g.olay_anahtari LIKE 'bld04:%' AND g.konu LIKE x.dosya_no || '%')))` },
  'BLD-79': { ad: '', yapildi: 'Durdurulan iş için karar verildi (iş yeniden başladı veya iş emri kapandı)',
    kosul: `k.ozet ILIKE '%talimat%' AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref::text = k.nesne_kimligi AND e.statu = 'Durduruldu')` },
  'BLD-68': { ad: 'Teklif Gönderimini İzle', kapatan: ['BLD-71', 'BLD-37'], yapildi: 'Teknik Rapor ve Fiyat Teklifi sigortaya gönderildi',
    kosul: `EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref::text = k.nesne_kimligi AND f.gonderim_zamani >= k.olusturma_zamani - interval '1 minute')` },
  'BLD-37': { ad: 'Sigortaya Bilgi Ver', kapatan: ['BLD-38', 'BLD-39', 'BLD-73'], yapildi: 'Sigorta kararı kaydedildi ve yat sahibine bildirildi',
    kosul: `EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref::text = k.nesne_kimligi AND f.karar_zamani >= k.olusturma_zamani - interval '1 minute')` },
  // İlerleme özeti dosyada gönderilmişse veya yat teslim edildiyse (özet artık gerekmez) iş yapılmış sayılır.
  'BLD-02': { ad: 'Müşteri İlerleme Özetini Gönder', kapatan: ['BLD-93'], yapildi: 'Müşteri İlerleme Özeti gönderildi veya yat teslim edildi',
    kosul: `(EXISTS (SELECT 1 FROM zamanlanmis_is z WHERE z.ad = 'dogan_gorev' AND z.anahtar LIKE 'bld93:' || k.nesne_kimligi || ':%') OR EXISTS (SELECT 1 FROM teslim_kaydi t WHERE t.dosya_ref::text = k.nesne_kimligi AND t.durum LIKE 'Teslim Edildi%'))` },
  'BLD-93': { ad: 'Müşteri İlerleme Özetini Gönder', kapatan: ['BLD-93'], yapildi: 'Müşteri İlerleme Özeti gönderildi veya yat teslim edildi',
    kosul: `(EXISTS (SELECT 1 FROM zamanlanmis_is z WHERE z.ad = 'dogan_gorev' AND z.anahtar LIKE 'bld93:' || k.nesne_kimligi || ':%' AND z.zaman > k.olusturma_zamani + interval '1 minute') OR EXISTS (SELECT 1 FROM teslim_kaydi t WHERE t.dosya_ref::text = k.nesne_kimligi AND t.durum LIKE 'Teslim Edildi%'))` },
  'BLD-38': { ad: 'İşe Başlamayı Bildir', kapatan: ['BLD-02'], yapildi: 'İşe başlama yat sahibine bildirildi' },
  'BLD-39': { ad: 'Teklifi Yat Sahibine İlet', kapatan: ['BLD-41'], yapildi: 'Teklif yat sahibine iletildi' },
  'BLD-57': { ad: 'Sigorta Kararını Kayda Gir', kapatan: ['BLD-58'], yapildi: 'Sigorta kararı yat sahibine bildirildi' },
  'BLD-71': { ad: 'Onarım Planlamasına Başla', kapatan: ['BLD-73'], yapildi: 'Onarım planlamasına başlandığı bildirildi' },
  'BLD-33': { ad: 'Planlanan Tarihleri Bildir', kapatan: ['BLD-34'], yapildi: 'Güncel plan iletildi' },
  'BLD-54': { ad: 'Acil Tedbir Gelişmelerini Bildir', kapatan: ['BLD-55'], yapildi: 'Tedbir sonu bildirimi gönderildi' },
  'BLD-74': { ad: 'Acil Tedbir Bildirimini Gönder', kapatan: ['BLD-55'], yapildi: 'Tedbir sonu bildirimi gönderildi' },
  'ONY-23': { ad: 'İş Planlamasını Başlat', kapatan: ['BLD-01'], yapildi: 'İş planlaması başlatıldı' },
};
const DIS_KOD = /\b(?:BLD|ONY)-\d+[A-Z]?\b/g;
/** Görev metninden kısa ad (eşlemesi olmayan kaynak için): parantez ve süre ifadeleri atılır, ilk iş cümlesi baş harfleri büyük yazılır. */
/** TST-03: sapma ve ek bulgu iletilerinden doğan görevlerin anlaşılır adları (iş metninden). */
const IS_ADI: [RegExp, string][] = [[/^iletimi yürütmek/i, 'Ek Bulgu İletisini Yat Sahibine ve Sigortaya Gönder'], [/sonraki adım talimatını/i, 'Durdurulan İş İçin Firmaya Talimat Ver']];
/** T3-148: doğan görev tanımı ';' ile ayrılır; parantez içindeki ';' (ör. silsile ve limit üstü açıklaması) ayırıcı sayılmaz. */
export function parantezDisiBol(t: string): string[] {
  const l: string[] = []; let d = 0; let b = 0;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); else if (ch === ';' && d === 0) { l.push(t.slice(b, i)); b = i + 1; } }
  l.push(t.slice(b)); return l;
}
export function doganGorevAdi(kod: string, is: string): string {
  { const x = IS_ADI.find(([re]) => re.test(is.trim())); if (x) return x[1]; }
  if (DOGAN_IS[kod]?.ad) return DOGAN_IS[kod]!.ad;
  const s = is.replace(/\([^)]*\)/g, '').replace(/\([^)]*$/, '') /* T3-148: kapanmamış parantez başlığa girmez */.replace(/en kısa sürede|1 iş günü içinde|geldiği gün|koşul gerçekleşince|talep gelirse|yanıt gelince/giu, '').split(/[;:,]/)[0]!.replace(/\s+/g, ' ').trim();
  const ad = s.split(' ').map((w) => (['ve', 'ile', 'veya', 'için'].includes(w) ? w : w.replace(/^\p{L}/u, (h) => h.toLocaleUpperCase('tr-TR')))).join(' ');
  return (ad || 'Takip Görevi').slice(0, 60);
}
/** Kaynağın kapatan iletileri: eşleme listesi ve görev metninde anılan diğer ileti kodları. */
async function kapatanKodlar(c: Db0, kaynak: string): Promise<string[]> {
  const tanim = (await c.query(`SELECT dogan_gorev FROM sablon_metni WHERE kod = $1 AND dil = 'tr' AND dogan_gorev IS NOT NULL LIMIT 1`, [kaynak])).rows[0]?.dogan_gorev as string | undefined;
  return [...new Set([...(DOGAN_IS[kaynak]?.kapatan ?? []), ...(tanim?.match(DIS_KOD) ?? []).filter((x) => x !== kaynak)])];
}
async function doganKapat(c: Db0, k: { kimlik: string; kaynak_kod: string | null }, neden: string): Promise<void> {
  const { kartGuncelle } = await import('./is_motoru.js');
  if (!(await kartlariKapat(c, { kimlik: k.kimlik, durum: ['Bekliyor', 'İade Edildi'] }))) return;
  await kartGuncelle(c, { kimlik: k.kimlik }, { ozetEk: ` · İş yapıldı: ${neden}` });
  await izYaz(c, { eylem: 'Doğan Görev Kendiliğinden Kapandı', nesneTuru: 'Doğan Görev', nesneKimligi: k.kimlik, yeni: { kaynak: k.kaynak_kod }, gerekce: `İş yapıldı: ${neden}`, sonuc: 'Başarılı' });
}
/** Dosyadan `kod` iletisi gönderildi: bu iletinin tamamladığı açık doğan görevler kapanır. */
export async function doganGorevIletiKapat(c: Db0, kod: string, dosyaNo: string): Promise<number> {
  const acik = (await c.query(`SELECT k.kimlik, k.kaynak_kod FROM is_karti k JOIN dosya d ON d.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Doğan Görev' AND k.durum IN ('Bekliyor', 'İade Edildi') AND d.dosya_no = $1 AND k.kaynak_kod IS NOT NULL`, [dosyaNo])).rows as { kimlik: string; kaynak_kod: string }[];
  let n = 0;
  for (const k of acik) if ((await kapatanKodlar(c, k.kaynak_kod)).includes(kod)) { await doganKapat(c, k, DOGAN_IS[k.kaynak_kod]?.yapildi ?? `${kod} iletisi gönderildi`); n++; }
  return n;
}
/** Kayıt koşuluyla eşitleme: kaynak işi gerçekleşmiş açık doğan görevler kapanır (teknik kapanış kapısı ve kurulum eşitlemesi). Başlıktaki iç kod kısa ada çevrilir. */
export async function doganGorevEsitle(c: Db0, dosya?: string): Promise<number> {
  const { kartGuncelle } = await import('./is_motoru.js');
  const l = (await c.query(`SELECT k.kimlik, k.kaynak_kod, k.baslik, k.ozet, k.nesne_kimligi FROM is_karti k WHERE k.tur = 'Doğan Görev' AND k.durum IN ('Bekliyor', 'İade Edildi') AND k.kaynak_kod IS NOT NULL AND ($1::text IS NULL OR k.nesne_kimligi = $1)`, [dosya ?? null])).rows as { kimlik: string; kaynak_kod: string; baslik: string; ozet: string | null }[];
  let n = 0;
  for (const k of l) {
    const ic = /^(.*) · (\S+) Sonrası Görev$/.exec(k.baslik);
    if (ic) await kartGuncelle(c, { kimlik: k.kimlik }, { baslik: `${ic[1]} · ${doganGorevAdi(k.kaynak_kod, k.ozet ?? '')}` });
    const t = DOGAN_IS[k.kaynak_kod];
    if (t?.kosul && (await c.query(`SELECT ${t.kosul} AS v FROM is_karti k WHERE k.kimlik = $1`, [k.kimlik])).rows[0]?.v) { await doganKapat(c, k, t.yapildi); n++; }
  }
  return n;
}

/** F6-K2: keşif paketli dosyada açılmayan doğan görev rolleri (ileti kodu → rol). BLD-04: ek bulgu; Ek Teknik Rapor ve Ek Fiyat Teklifi ek keşif paketiyle gelir. */
export const PAKETLI_ATLANAN: Record<string, string[]> = { 'BLD-04': ['Teknik Uzman', 'Muhasebe ve Finans Uzmanı'] };
/** YG-1465: şablon kataloğundaki "doğan görev" (Rol – iş; noktalı virgülle birden çok) gönderimle birlikte dosya ekibindeki kişiye, yoksa role açılır.
 *  "En kısa sürede" denen işin üst sınırı dosyanın öncelik ilk yanıt süresidir; "1 iş günü" 24 saattir (pazar, tatil ve gece kaydırmalı). Dışa giden metne süre yazılmaz. */
export async function doganGorevAc(c: Db, kod: string, dosyaNo: string, olay: string, simdi = new Date()): Promise<number> {
  await doganGorevIletiKapat(c, kod, dosyaNo); // DGV-1: bu iletinin tamamladığı açık doğan görevler kapanır (yeni görev açılmadan önce)
  if (SISTEM_YAPAR.has(kod) || SDL_K9_ACILMAZ.has(kod) || SDL_K14_ACILMAZ.has(kod)) return 0; // BGN-2, SDL-K9, SDL-K14
  const tanim = (await c.query(`SELECT dogan_gorev FROM sablon_metni WHERE kod = $1 AND dil = 'tr' AND dogan_gorev IS NOT NULL AND dogan_gorev !~ '^\\s*[—-]?\\s*$' LIMIT 1`, [kod])).rows[0]?.dogan_gorev as string | undefined;
  if (!tanim) return 0;
  const d = (await c.query(`SELECT kimlik, oncelik, dosya_sorumlusu_ref FROM dosya WHERE dosya_no = $1`, [dosyaNo])).rows[0];
  if (!d) return 0;
  // F5a-B1 (CEO 27.12.2026, A): dosyada bekleyen ilerleme özeti kartı varken (periyodik veya doğan görev) yeni ilerleme özeti görevi açılmaz.
  if ((kod === 'BLD-02' || kod === 'BLD-93') && await (await import('./hatirlatma_ek.js')).acikIlerlemeKarti(c, d.kimlik)) return 0;
  // F6-K2 (CEO 28.12.2026): keşif paketli dosyada ek kapsamın Ek Teknik Raporu ve Ek Fiyat Teklifi firmanın ek keşif paketiyle kendiliğinden oluşur;
  // LGM'ye elle ek rapor (1 iş günü) ve ek teklif görevi açılmaz. Paketsiz eski dosyada görevler katalogdaki gibi açılır.
  const atla = PAKETLI_ATLANAN[kod]?.length && await (await import('./teklif_kesif.js')).paketliAkis(c, d.kimlik) ? PAKETLI_ATLANAN[kod]! : [];
  let n = 0;
  for (const [i, parca] of parantezDisiBol(tanim).map((x) => x.trim()).filter(Boolean).entries()) { // T3-148: parantez içindeki ';' görevi bölmez
    const m = parca.match(/^([^–]+?)\s+–\s+(.+)$/); if (!m) continue;
    const rol = m[1]!.trim(); const is = m[2]!.trim();
    if (atla.includes(rol)) continue;
    if (!(await birKez(c, 'dogan_gorev', `${olay}:${i}`))) continue;
    let kisi: string | undefined;
    if (rol === 'Dosya Sorumlusu' && d.dosya_sorumlusu_ref) kisi = d.dosya_sorumlusu_ref;
    else if (EKIP_ROLLERI.includes(rol)) kisi = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = $2 AND bitis_zamani IS NULL ORDER BY atama_zamani DESC LIMIT 1`, [d.kimlik, rol])).rows[0]?.kullanici_ref;
    const rolKimlik = kisi ? undefined : (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ROL_ADI[rol] ?? rol])).rows[0]?.kimlik as string | undefined;
    if (!kisi && !rolKimlik) continue;
    let son: Date | undefined;
    if (/(gelince|girilince|gerçekleşince|değiştiğinde)/i.test(is)) son = undefined; // koşula bağlı iş: süre koşul gerçekleşince sahibince izlenir
    else if (/en kısa sürede/i.test(is)) son = new Date(simdi.getTime() + (ILK_YANIT_SAAT[d.oncelik] ?? 4) * 3_600_000);
    else if (/1 iş günü/i.test(is)) { const { bitisKaydir, tatilGunleri } = await import('./sure.js'); son = bitisKaydir(new Date(simdi.getTime() + 24 * 3_600_000), d.oncelik, await tatilGunleri(c)).bitis; }
    // TST2-18: görev metnindeki iç ileti kodları (BLD-38 gibi) iletinin adıyla yazılır.
    let isMetni = is;
    for (const kx of [...new Set(is.match(/BLD-\d+/g) ?? [])]) { const bs = (await c.query(`SELECT baslik FROM sablon_metni WHERE kod = $1 AND dil = 'tr' AND baslik IS NOT NULL LIMIT 1`, [kx])).rows[0]?.baslik as string | undefined; isMetni = isMetni.replace(new RegExp(`${kx}(['’][a-zçğıöşü]+)?`, 'g') /* T3-148: katalogda tipografik kesme (’) de kullanılır */, (_m: string, ek?: string) => `«${bs ?? 'ilgili'}» iletisi${ek ? 'ni' : ''}`); }
    await kartAc(c, { tur: 'Doğan Görev', kategori: 'gorev', baslik: `${dosyaNo} · ${doganGorevAdi(kod, is)}`, kaynakKod: kod, /* DGV-1: başlıkta iç kod yok */ ozet: isMetni.replace(/\s*\(üst sınır: öncelik ilk yanıt süresi\)/, '').replace(/^\p{L}/u, (h) => h.toLocaleUpperCase('tr-TR')), /* CEO 11.12.2026: başlıkta kelime baş harfleri, açıklamada ilk harf büyük */ oncelik: d.oncelik, sahipKullanici: kisi, sahipRol: kisi ? undefined : rolKimlik, sonZaman: son, nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
    n++;
  }
  return n;
}

/** YG-1465: doğan görevde sürenin yarısında sahibine uyarı; süre dolunca Operasyon Müdürüne bildirim (görev listede gecikmiş görünür). Her eşik bir kez. */
export async function doganGorevIsle(db: Pool, simdi = new Date()): Promise<number> {
  const { rows } = await db.query(`SELECT kimlik, baslik, ozet, oncelik, olusturma_zamani, son_zaman, sahip_kullanici_ref, sahip_rol_ref FROM is_karti WHERE tur = 'Doğan Görev' AND durum IN ('Bekliyor', 'İade Edildi') AND son_zaman IS NOT NULL`);
  let n = 0;
  for (const k of rows) {
    const bas = new Date(k.olusturma_zamani).getTime(); const son = new Date(k.son_zaman).getTime(); const t = simdi.getTime();
    if (t >= son) {
      if (!(await birKez(db, 'dogan_gorev_doldu', k.kimlik))) continue;
      const om = await rolSahipleri(db, await rolId(db, 'Operasyon Müdürü'));
      if (om.length) await bildir(db, { olay: `dogan-doldu:${k.kimlik}`, kullanicilar: om, baslik: `Süresi Dolan Görev: ${k.baslik}`, ozet: k.ozet, isRef: k.kimlik, oncelik: k.oncelik }, simdi);
      n++;
    } else if (son > bas && t >= bas + (son - bas) / 2) {
      if (!(await birKez(db, 'dogan_gorev_yari', k.kimlik))) continue;
      const kisiler = k.sahip_kullanici_ref ? [k.sahip_kullanici_ref as string] : k.sahip_rol_ref ? await rolSahipleri(db, k.sahip_rol_ref) : [];
      if (kisiler.length) await bildir(db, { olay: `dogan-yari:${k.kimlik}`, kullanicilar: kisiler, baslik: `Görev Süresinin Yarısı Doldu: ${k.baslik}`, ozet: k.ozet, isRef: k.kimlik, oncelik: k.oncelik }, simdi);
      n++;
    }
  }
  return n;
}

interface IhbarGirdisi {
  bildirimZamani?: string; kanal?: string; sahibiAdi?: string; sahibiTuru?: string; sahibiTuruAciklama?: string; yetkiDurumu?: string; sifat?: string; telefon?: string; eposta?: string; yetkiBeyani?: string;
  yat?: YatGirdisi; yatSahibi?: { ad?: string; telefon?: string; eposta?: string; kisiTuru?: string };
  olayTarihi?: string; olayYeri?: string; konum?: string; yatDurumu?: string; ihtiyac?: string; acil?: boolean; cevaplar?: Record<string, string>; oncelik?: string; hedefTarih?: string;
  sigortaci?: string; policeNo?: string; hasarNo?: string; ozgun?: string; dil?: string; varyant?: string; iletisimKisileri?: string; oncelikGerekcesi?: string;
  /** SDL-K7: ihbar formunda yat sahibinin mülkiyet ve takyidat beyanı (ONY-11 formuyla aynı alanlar). */ beyan?: Record<string, unknown>;
}

/** Ortak kayıt: personel ihbar ekranı ve portal kısa formu aynı yoldan geçer (YG-011: her kanaldan tek kayıt). */
export async function ihbarKaydet(c: PoolClient, g: IhbarGirdisi, kullanici: string, baglam: { ilkSorumlu: string }, simdi = new Date()): Promise<{ hata: string } | { kimlik: string; talepNo: string; oncelik: string; onerilen: string }> {
  const kanallar = (await liste(c, 'LST_TALEP_KANALI')).map((x) => x.deger);
  const turler = (await liste(c, 'LST_TALEP_SAHIBI_TURU')).map((x) => x.deger);
  const yetkiler = (await liste(c, 'LST_IHBAR_YETKI_DURUMU')).map((x) => x.deger);
  if (!kanallar.includes(g.kanal ?? '')) return { hata: 'Bildirim kanalını seçiniz.' };
  if (!g.sahibiAdi?.trim()) return { hata: 'İhbar edenin adı zorunludur.' };
  if (!turler.includes(g.sahibiTuru ?? '')) return { hata: 'İhbar edenin rolünü seçiniz.' };
  if (g.sahibiTuru === 'Diğer' && !g.sahibiTuruAciklama?.trim()) return { hata: '"Diğer" seçildiğinde kim olduğu yazılmalıdır.' }; // YG-020
  if (!g.telefon?.trim() && !g.eposta?.trim()) return { hata: 'Telefon veya e-postadan en az biri zorunludur.' };
  if (g.eposta && !epostaGecerli(g.eposta)) return { hata: 'E-posta adresini kontrol etmenizi rica ederiz.' };
  const durum = yetkiler.includes(g.yetkiDurumu ?? '') ? g.yetkiDurumu! : 'Beyan · Doğrulama Bekliyor'; // YG-021
  if (!g.konum?.trim()) return { hata: 'Yatın mevcut konumu zorunludur.' };
  if (!g.yatDurumu?.trim()) return { hata: 'Yatın mevcut durumu zorunludur.' };
  if (!g.ihtiyac?.trim()) return { hata: 'Olay özeti zorunludur.' };
  const bildirimZamani = new Date(g.bildirimZamani ?? simdi);
  if (Number.isNaN(+bildirimZamani)) return { hata: 'Bildirim zamanı geçersiz.' };
  if (bildirimZamani > simdi) return { hata: 'Bildirim zamanının kayda geçiş zamanından önce olmasını rica ederiz.' }; // YG-040
  const olay = g.olayTarihi ? new Date(g.olayTarihi) : null;
  if (olay && (Number.isNaN(+olay) || olay > bildirimZamani)) return { hata: 'Olay tarihinin bildirim zamanından önce olmasını rica ederiz.' };
  // SDL-K7 (CEO 31.12.2026): mülkiyet beyanı ihbar formunda alınır; yalnız yat sahibi bildirirse. Acente veya başkası bildirirse beyan açılışta bugünkü gibi ayrı istenir.
  if (g.beyan) { if (g.sahibiTuru !== 'Yat Sahibi') return { hata: 'Mülkiyet beyanını yat sahibi verir; ihbar eden yat sahibi değilse beyan dosya açılınca yat sahibinden ayrıca istenir.' };
    const bh = (await import('./portal.js')).mulkiyetFormHatasi(g.beyan); if (bh) return { hata: bh }; }
  const cevaplar = g.cevaplar ?? {};
  const onerilen = await oncelikOner(c, cevaplar, Boolean(g.acil));
  const oncelik = g.oncelik ?? onerilen;
  if (!ONCELIK_SIRA.includes(oncelik)) return { hata: 'Önceliği listeden seçmenizi rica ederiz.' };
  // YG-036: yükseltme serbest; önerinin altına inmek ancak açılıştan sonra gerekçe ve iki onayla olur.
  if (ONCELIK_SIRA.indexOf(oncelik) < ONCELIK_SIRA.indexOf(onerilen)) return { hata: 'Öncelik düşürme, dosya açıldıktan sonra gerekçeyle talep edilir; sistemin önerdiği öncelik korunmuştur.' };
  // YG-032: öncelik etki ve aciliyet sorularından gelir; önerilenin üstü ancak gerekçeyle seçilir (her işi acil işaretleme engellenir).
  const yukseltme = ONCELIK_SIRA.indexOf(oncelik) > ONCELIK_SIRA.indexOf(onerilen);
  if (yukseltme && !g.oncelikGerekcesi?.trim()) return { hata: `Sistemin önerdiği öncelik ${onerilen}; daha yüksek öncelik için gerekçe yazınız (güvenlik, hizmet kesintisi, yat programı, müşteri etkisi veya mali sonuç).` };
  const yat = await yatBulVeyaAc(c, g.yat ?? {}, kullanici);
  if ('hata' in yat) return yat;
  if (g.yatSahibi?.ad?.trim()) {
    const var_ = (await c.query(`SELECT yat_sahibi_ref FROM yat WHERE kimlik = $1`, [yat.kimlik])).rows[0];
    if (!var_.yat_sahibi_ref) {
      const t = await tarafOlustur(c, { taraf_no: await tarafNo(c), kisi_turu: g.yatSahibi.kisiTuru === 'Tüzel kişi' ? 'Tüzel kişi' : 'Gerçek kişi', unvan_ad_soyad: g.yatSahibi.ad.trim(), telefon: g.yatSahibi.telefon ?? null, eposta: g.yatSahibi.eposta ?? null, taraf_rolleri: ['Yat Sahibi'], olusturan_ref: kullanici });
      await yatKayitGuncelle(c, { kimlik: esit(yat.kimlik) }, { yat_sahibi_ref: t.kimlik });
    }
  }
  const no = await talepNumarasi(c, simdi);
  const statu = g.acil || oncelik === 'Kritik' ? 'Acil Eskalasyon' : durum === 'Doğrulandı' ? 'Yeni Talep' : 'Doğrulama Bekliyor';
  const varyant = g.varyant ?? (g.acil ? 'Acil Müdahale' : 'Hasar');
  const dil = g.dil === 'İngilizce' ? 'İngilizce' : 'Türkçe';
  const { rows } = await c.query(
    `INSERT INTO talep (talep_no, bildirim_alinma_zamani, kayda_gecis_zamani, ihbar_alindi_varyanti, bildirim_kanali, talebi_alan_ref, talep_sahibi_adi, talep_sahibi_turu, talep_sahibi_turu_aciklama, ihbar_yetki_durumu, talep_sahibi_sifat, talep_sahibi_telefon, talep_sahibi_eposta, yetki_dayanagi_beyani, yat_ref, olay_tarihi, olay_yeri, yat_mevcut_konumu, yat_mevcut_durumu, ihtiyac_tanimi, acil_durum, oncelik_cevaplari, onerilen_oncelik, oncelik, musteri_hedef_tarihi, sigortaci_beyan, police_no_beyan, sigorta_hasar_dosya_no_beyan, ozgun_bildirim, statu, yazisma_dili, ilk_sorumlu_ref, olusturan_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$6) RETURNING kimlik`,
    [no, bildirimZamani, simdi, varyant, g.kanal, kullanici, g.sahibiAdi.trim(), g.sahibiTuru, g.sahibiTuruAciklama ?? null, durum, g.sifat ?? null, g.telefon?.trim() || null, g.eposta?.trim() || null, g.yetkiBeyani ?? null, yat.kimlik, olay, g.olayYeri ?? null, g.konum.trim(), g.yatDurumu.trim(), g.ihtiyac.trim(), Boolean(g.acil), JSON.stringify(cevaplar), onerilen, oncelik, g.hedefTarih || null, g.sigortaci ?? null, g.policeNo ?? null, g.hasarNo ?? null, g.ozgun?.trim() || g.ihtiyac.trim(), statu, dil, baglam.ilkSorumlu]);
  const id = rows[0].kimlik as string;
  if (g.iletisimKisileri?.trim()) await c.query(`UPDATE talep SET iletisim_kisileri = $2 WHERE kimlik = $1`, [id, g.iletisimKisileri.trim()]); // YG-018
  if (yukseltme) await c.query(`UPDATE talep SET oncelik_yukseltme_gerekcesi = $2 WHERE kimlik = $1`, [id, g.oncelikGerekcesi!.trim()]); // YG-032
  // SDL-K7: portalda beyan eden yat sahibinin hesabıdır; LGM ihbar formunda beyan telefonla alınır, kaydı alan personel aktör olarak yazılır.
  if (g.beyan) await c.query(`UPDATE talep SET mulkiyet_beyani = $2 WHERE kimlik = $1`, [id, JSON.stringify({ form: g.beyan, zaman: simdi.toISOString(), beyanEden: g.kanal === 'Portal' ? kullanici : null, aktor: kullanici, kanal: g.kanal })]);
  // YG-002: ilk durum — acil veya Kritik ise Acil; kayıtta bilgi eksikse Eksik; ihbar edenin yetkisi doğrulanmamışsa İncelemede; değilse Yeni.
  const eksik: string[] = [];
  if (!olay) eksik.push('Olay tarihi');
  if (!g.olayYeri?.trim()) eksik.push('Olay yeri');
  // K32 (U1-009): yat sahibi kendi portal hesabından bildirdiyse ve yatın sahip kaydı yoksa sahip kaydı bildirenden kendiliğinden kurulur; "Yat sahibi" eksik sayılmaz.
  if (g.kanal === 'Portal' && g.sahibiTuru === 'Yat Sahibi' && !(await c.query(`SELECT yat_sahibi_ref FROM yat WHERE kimlik = $1`, [yat.kimlik])).rows[0]?.yat_sahibi_ref) {
    const { kimlikNormalle } = await import('./kimlik.js');
    const yeni = await tarafOlustur(c, { taraf_no: await tarafNo(c), kisi_turu: 'Gerçek kişi', unvan_ad_soyad: g.sahibiAdi.trim(), telefon: g.telefon?.trim() ? kimlikNormalle(g.telefon.trim()).telefon ?? null : null, eposta: g.eposta?.trim() || null, taraf_rolleri: ['Yat Sahibi'], olusturan_ref: kullanici });
    await yatKayitGuncelle(c, { kimlik: esit(yat.kimlik) }, { yat_sahibi_ref: yeni.kimlik });
  }
  if (!(await c.query(`SELECT yat_sahibi_ref FROM yat WHERE kimlik = $1`, [yat.kimlik])).rows[0]?.yat_sahibi_ref) eksik.push('Yat sahibi');
  if (g.sigortaci?.trim() && !g.hasarNo?.trim()) eksik.push('Sigorta hasar dosya numarası');
  const ilkDurum = statu === 'Acil Eskalasyon' ? 'Acil' : eksik.length ? 'Eksik' : durum !== 'Doğrulandı' ? 'İncelemede' : 'Yeni';
  await c.query(`UPDATE talep SET ilk_siniflandirma = $2, eksik_bilgiler = $3 WHERE kimlik = $1`, [id, ilkDurum, eksik]);
  await sureBaslat(c, { tur: 'İlk Yanıt', oncelik, baslangic: bildirimZamani, talep: id });
  // YG-012: e-posta veya telefonla gelen ihbar Kritik ve Yüksek öncelikte ilk yanıt süresinde, Normal ve Planlı öncelikte 24 saatte kayda aktarılır; aşım Operasyon Müdürüne bildirilir.
  if (['E-posta', 'Telefon'].includes(g.kanal ?? '') && (await import('./gelen_ileti.js')).aktarimSonZamani(bildirimZamani, oncelik) < simdi) {
    const om = await rolAlicilari(c, ['Operasyon Müdürü']); // DNT-19c
    if (om.length) await bildir(c, { olay: `ihbar-aktarim-gecikti:${id}`, kullanicilar: om, baslik: `İhbar Geç Kayda Alındı: ${no}`, ozet: `${g.kanal} · ${oncelik} · alındığı saat ile kayda aktarıldığı saat arasındaki süre aktarım süresini aştı`, oncelik: 'Yüksek' }, simdi);
  }
  // F5a-B2 (CEO 27.12.2026, A): ihbar aşamasında "Liste Dışı Sigorta Şirketi" ve "Liste Dışı Yer" ana veri kartları açılmaz. Sigorta şirketi dosya açılışında
  // listeden seçilir; listede yoksa adı yazılır ve aynı ad için bir kez "Sigorta Şirketini Listeye Ekle" kartı düşer (sigorta_sirketi.ts listeDisiSigortaKarti).
  // YG-240: mesai dışında dış kanaldan (portal, sigorta, telefonla başkası adına) gelen ihbar nöbet düzenine yönlenir; görevi nöbetçi Dosya Sorumlusu alır.
  let acilisSahibi = baglam.ilkSorumlu;
  if (baglam.ilkSorumlu !== kullanici) {
    const { mesaiIcinde } = await import('./bildirim.js');
    if (!mesaiIcinde(simdi)) { const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi); if (n) acilisSahibi = n; }
  }
  // BGN-1 (CEO 29.12.2026): kartın son zamanı ihbarın İlk Yanıt süresidir (dosya_sure kaydından; sure.ts saatBul ve tatil kaydırmasıyla aynı kaynak).
  const ilkYanitSon = await ilkYanitSonu(c, id);
  await kartAc(c, { tur: 'İhbar Açılış Kontrolü', kategori: 'gorev', baslik: `${no} · Mükerrerlik ve Açılış Kontrolü`, ...(ilkYanitSon ? { sonZaman: ilkYanitSon } : {}), ozet: [`İlk Durum: ${ilkDurum}`, eksik.length ? `Eksik Bilgi: ${eksik.join(', ')}` : '', `İhtiyaç: ${g.ihtiyac.trim()}`].filter(Boolean).join(' · ').slice(0, 300) /* KRT-1: etiketli kısa satırlar */, oncelik: oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: acilisSahibi, hazirlayan: kullanici, nesneTuru: 'Talep', nesneKimligi: id });
  // YG-525: yeni talep Operasyon Müdürünün talep kuyruğuna sistem içi bildirimle düşer; mesai dışında nöbetçi Dosya Sorumlusu da bilgilendirilir (Kritikte SMS).
  { const { mesaiIcinde } = await import('./bildirim.js'); const mesaiDisi = !mesaiIcinde(simdi);
    const om = await rolSahipleri(c, await rolId(c, 'Operasyon Müdürü'));
    await bildir(c, { olay: `yeni-talep:${id}`, kullanicilar: om.filter((x) => x !== kullanici), baslik: `Yeni Talep: ${no}`, ozet: `${oncelik} · ${g.ihtiyac.trim().slice(0, 160)}`, oncelik: oncelik === 'Kritik' ? 'Kritik' : 'Normal' }, simdi);
    if (mesaiDisi) { const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi);
      if (n && n !== kullanici) await bildir(c, { olay: `yeni-talep-nobet:${id}`, kullanicilar: [n], baslik: `Yeni Talep (Mesai Dışı): ${no}`, ozet: `${oncelik} · ${g.ihtiyac.trim().slice(0, 160)}`, oncelik: oncelik === 'Kritik' ? 'Kritik' : 'Normal', sms: oncelik === 'Kritik', acil: oncelik === 'Kritik' }, simdi); }
    // YG-525: Kritik talepte Operasyon Müdürü (mesai dışında nöbetçi Dosya Sorumlusu da) telefonla aranır.
    if (oncelik === 'Kritik') { const al = [...om]; if (mesaiDisi) { const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi); if (n) al.push(n); }
      await (await import('./santral.js')).sesliArama(c, { olay: `kritik-talep:${id}`, kullanicilar: al.filter((x) => x !== kullanici), metin: `LİMİT GLOBAL MARINE YATONET 360: Kritik yeni talep ${no}. Lütfen sistemi kontrol ediniz.` }); } }
  // YG-026: Kritik öncelikte son onay Operasyon Müdüründedir.
  if (oncelik === 'Kritik') {
    await kartAc(c, { tur: 'Kritik Öncelik Teyidi', baslik: `${no} · Kritik Öncelik Teyidi`, ozet: g.ihtiyac.trim().slice(0, 200), oncelik: 'Kritik', hazirlayan: kullanici, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Talep', nesneKimligi: id });
    await bildir(c, { olay: `acil-ihbar:${id}`, kullanicilar: await rolSahipleri(c, await rolId(c, 'Operasyon Müdürü')), baslik: `Acil İhbar: ${no}`, ozet: g.ihtiyac.trim().slice(0, 200), oncelik: 'Kritik', acil: true, sms: true, isRef: null }, simdi);
  }
  return { kimlik: id, talepNo: no, oncelik, onerilen };
}

/** F5a-B8: İhbar Alındı bilgilendirmesi gönderilemediğinde ihbarın eksik bilgi listesine yazılan satır. */
export const IHBAR_ILETISIM_EKSIK = 'Yat sahibi iletişim bilgisi (İhbar Alındı gönderilemedi)';
export async function ihbarIletisimEksikYaz(c: Db, talep: string): Promise<number> {
  return (await c.query(`UPDATE talep SET eksik_bilgiler = array_append(coalesce(eksik_bilgiler, '{}'::text[]), $2) WHERE kimlik = $1 AND NOT ($2 = ANY (coalesce(eksik_bilgiler, '{}'::text[])))`, [talep, IHBAR_ILETISIM_EKSIK])).rowCount ?? 0;
}

/** YG-022, BLD-35: ihbar eden kim olursa olsun yat sahibine/yetkilisine alındı bilgisi gider. Marina, sigorta ve yabancı sigortacı muhatap sayılmaz. */
export async function ihbarAlindiGonder(c: Db, talepId: string, web: string) {
  const t = (await c.query(
    `SELECT t.*, y.yat_adi, y.tur, o.telefon AS sahip_telefon, o.eposta AS sahip_eposta FROM talep t JOIN yat y ON y.kimlik = t.yat_ref LEFT JOIN taraf o ON o.kimlik = y.yat_sahibi_ref WHERE t.kimlik = $1`, [talepId])).rows[0];
  const yatTarafi = !IZLEME_ROLLERI.includes(t.talep_sahibi_turu) && !['Marina / Tesis', 'Yabancı Sigortacı / Sörveyör', 'Diğer'].includes(t.talep_sahibi_turu);
  const telefon = t.sahip_telefon ?? (yatTarafi ? t.talep_sahibi_telefon : null); const eposta = t.sahip_eposta ?? (yatTarafi ? t.talep_sahibi_eposta : null);
  if (!telefon && !eposta) {
    // F5a-B8 (CEO 27.12.2026, A): "Yat Sahibi İletişim Bilgisi Eksik" kartı açılmaz; eksik, ihbarın eksik bilgi listesine yazılır ve İhbarlar listesinde
    // ile açılış ekranında (İhbar Açılış Kontrolü kartının sahibi aynı kişi) tek satır olarak görünür.
    await ihbarIletisimEksikYaz(c, talepId);
    return false;
  }
  // YG-723, K-205: bakım ve planlı hizmette "geçmiş olsun" içermeyen BLD-35P varyantı seçilir.
  const planli = t.oncelik === 'Planlı' || /planlı|bakım/i.test(t.ihbar_alindi_varyanti ?? '');
  // YG-1437: yat sahibi kurumsal müşteriyse İhbar Alındı, Ek-2'de yetkili olarak tanımlı kurum kullanıcılarının e-postasına gider (yat sahibi kişisel kanalı yerine).
  const kurum = (await c.query(`SELECT DISTINCT h.e_posta FROM yat y JOIN kurumsal_kurum k ON k.taraf_ref = y.yat_sahibi_ref JOIN kurumsal_kullanici u ON u.kurum_ref = k.kimlik AND u.yetkili JOIN kullanici_hesabi h ON h.kimlik = u.kullanici_ref WHERE y.kimlik = $1 AND h.hesap_durumu = 'Aktif' AND h.e_posta IS NOT NULL`, [t.yat_ref])).rows.map((r) => r.e_posta as string);
  if (kurum.length) {
    let n = false;
    for (const e of kurum) n = (await yatTarafinaYaz(c, { olay: `bld35:${talepId}:${e}`, kod: planli ? 'BLD-35P' : 'BLD-35', dil: dilKod(t.yazisma_dili), konu: `${t.talep_no} İhbar Alındı`, eposta: e, oncelik: t.oncelik, acil: t.acil_durum,
      alanlar: { 'Tekne türü + Yat': [t.tur, t.yat_adi].filter(Boolean).join(' '), 'Boat type + Yacht': [t.tur, t.yat_adi].filter(Boolean).join(' '), 'Dosya No': t.talep_no, 'File No': t.talep_no, 'bağlantı': web, link: web } })) || n;
    return n;
  }
  return yatTarafinaYaz(c, { olay: `bld35:${talepId}`, kod: planli ? 'BLD-35P' : 'BLD-35', dil: dilKod(t.yazisma_dili), konu: `${t.talep_no} İhbar Alındı`, telefon, eposta, oncelik: t.oncelik, acil: t.acil_durum,
    alanlar: { 'Tekne türü + Yat': [t.tur, t.yat_adi].filter(Boolean).join(' '), 'Boat type + Yacht': [t.tur, t.yat_adi].filter(Boolean).join(' '), 'Dosya No': t.talep_no, 'File No': t.talep_no, 'bağlantı': web, link: web } });
}

/**
 * DNT-24 (CEO 24.12.2026): talebe ait bekleyen (durum 'Bekliyor') iş kartının sahibi, ihbar.kaydet izni olmasa da kart sahibi olarak yetki duvarına çarpmaz.
 * Sahiplik: kartın kişisi (sahip_kullanici_ref); kişisiz kartta sahip rolün (sahip_rol_ref), onay kartında sıradaki makamın etkin sahibi
 * (ETKIN_ROL_ATAMASI: tarih aralığındaki asıl atama ve yürürlükteki vekâlet; rolSahibiMi ile aynı kural). turler verilirse yalnız o türdeki kartlar sayılır.
 */
export async function talepKartSahibiMi(db: Db, talep: string, kullanici: string, turler?: string[]): Promise<boolean> {
  if (!UUID.test(talep) || !kullanici) return false;
  return Boolean((await db.query(
    `SELECT 1 FROM is_karti k WHERE k.nesne_turu = 'Talep' AND k.nesne_kimligi = $1 AND k.durum = 'Bekliyor' AND ($3::text[] IS NULL OR k.tur = ANY($3::text[]))
        AND (k.sahip_kullanici_ref = $2 OR (k.sahip_kullanici_ref IS NULL AND EXISTS (SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $2 AND a.atama_durumu = 'Aktif'
          AND a.rol_ref = CASE WHEN k.kategori = 'onay' THEN k.zincir[k.kademe + 1] ELSE k.sahip_rol_ref END))) LIMIT 1`, [talep, kullanici, turler ?? null])).rowCount);
}

/** DNT-24: açılış kontrolü işlemlerinin kartı; sahibi ihbarı açar, mükerrerlik, yetki doğrulaması, ilk yanıt ve açılış kararını verir. */
export const ACILIS_KARTI = ['İhbar Açılış Kontrolü'];

/**
 * DNT-24: ihbar.kaydet izni olan herkes geçer; izni olmayan LGM iç kullanıcısı, ihbara ait bekleyen kartın sahibiyse (turler verilirse o türdeki kartın) geçer.
 * Diğer herkese 403 aynen döner ve yetkisiz deneme izlenir.
 */
export function ihbarciVeyaKartSahibi(b: Baglam, turler?: string[]) {
  const oturum = tamOturumGerekli(b);
  return async (i: FastifyRequest, y: FastifyReply) => {
    await oturum(i, y);
    if (y.sent) return;
    const o = i.oturum!;
    if ((await kullaniciIzinleri(b.db, o.kullanici)).includes('ihbar.kaydet')) return;
    const id = (i.params as { id?: string } | undefined)?.id;
    if (o.grup === 'LGM İç Rolü' && id && (await talepKartSahibiMi(b.db, id, o.kullanici, turler))) return;
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yetkisiz Erişim Denemesi', nesneTuru: 'ihbar.kaydet', nesneKimligi: id && UUID.test(id) ? id : undefined, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
    return y.code(403).send({ hata: 'Bu işlem için yetkiniz bulunmamaktadır.' });
  };
}

/** YG-023: olası mükerrer kayıtlar (aynı yat veya aynı yat adıyla açık dosya). F3 (CEO 26.12.2026): açılış bu listeyi kendisi denetler; liste boşsa "Mükerrer değil" kendiliğinden yazılır. */
export async function mukerrerAdaylari(db: Db, yatRef: string, yatAdi: string | null): Promise<{ kimlik: string; dosya_no: string; statu: string; oncelik: string; konum: string; kisa_teknik_tanim: string; yat_adi: string; neden: string }[]> {
  return (await db.query(
    `SELECT d.kimlik, d.dosya_no, d.statu, d.oncelik, d.konum, d.kisa_teknik_tanim, y.yat_adi, CASE WHEN d.yat_ref = $1 THEN 'Aynı Yat' ELSE 'Benzer Yat Adı' END AS neden
       FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.statu <> 'Kapalı' AND (d.yat_ref = $1 OR lower(y.yat_adi) = lower($2)) ORDER BY d.acilis_tarihi DESC LIMIT 10`, [yatRef, yatAdi ?? ''])).rows;
}

export function ihbarYollari(s: FastifyInstance, b: Baglam) {
  const ihbarci = { preHandler: izinGerekli(b, 'ihbar.kaydet') };
  // DNT-24: ihbar ekranı bekleyen kartın sahibine, açılış kontrolü işlemleri İhbar Açılış Kontrolü kartının sahibine de açıktır.
  const ihbarGoren = { preHandler: ihbarciVeyaKartSahibi(b) };
  const acilisci = { preHandler: ihbarciVeyaKartSahibi(b, ACILIS_KARTI) };

  s.get('/ihbar/secenek', ihbarci, async () => {
    const [kanallar, turler, yetki, sorular, tekneTuru, govde, klas, sifat] = await Promise.all(['LST_TALEP_KANALI', 'LST_TALEP_SAHIBI_TURU', 'LST_IHBAR_YETKI_DURUMU', 'LST_IHBAR_ONCELIK_SORUSU', 'LST_TEKNE_TURU', 'LST_GOVDE_MALZEMESI', 'LST_KLAS_DURUMU', 'LST_SIFAT'].map((k) => liste(b.db, k)));
    return { kanallar: kanallar!.map((x) => x.deger), turler: turler!.map((x) => x.deger), yetki: yetki!.map((x) => x.deger), sorular: sorular!.map((x) => x.deger), tekneTuru: tekneTuru!.map((x) => x.deger), govde: govde!.map((x) => x.deger), klas: klas!.map((x) => x.deger), sifat: sifat!.map((x) => x.deger), oncelikler: [...ONCELIK_SIRA].reverse() };
  });

  // YG-033: form doldurulurken önerilen öncelik.
  // YG-278: kesinti öncesi nöbet için numaralı alternatif kayıt formu bloğu; numaralar tekildir, boş formlar PDF olarak yazdırılır.
  s.post('/alternatif-form/blok', ihbarci, async (i, y) => {
    const adet = Number(((i.body ?? {}) as { adet?: number }).adet ?? 10);
    if (!Number.isInteger(adet) || adet < 1 || adet > 50) return y.code(400).send({ hata: 'Adet 1 ile 50 arasında olmalıdır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN'); await c.query(`SELECT pg_advisory_xact_lock(hashtext('alternatif_form_blogu'))`);
      const yil = Number(new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 4));
      const bas = Number((await c.query(`SELECT coalesce(max(bitis), 0) n FROM alternatif_form_blogu WHERE yil = $1`, [yil])).rows[0].n) + 1;
      if (bas + adet - 1 > 9999) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu yılın numara aralığı dolmuştur.' }); }
      const k = (await c.query(`INSERT INTO alternatif_form_blogu (yil, baslangic, bitis, veren_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [yil, bas, bas + adet - 1, i.oturum!.kullanici])).rows[0].kimlik;
      await izYaz(c, { aktor: i.oturum!.kullanici, oturum: i.oturum!.oturum, eylem: 'Alternatif Form Bloğu', nesneTuru: 'Alternatif Form Bloğu', nesneKimligi: k, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      const no = (n: number) => `ALT-${yil}-${String(n).padStart(4, '0')}`;
      return { kimlik: k, ilk: no(bas), son: no(bas + adet - 1) };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.get('/alternatif-form/blok/:id/pdf', ihbarci, async (i, y) => {
    const { id } = i.params as { id: string };
    const k = UUID.test(id) ? (await b.db.query(`SELECT yil, baslangic, bitis FROM alternatif_form_blogu WHERE kimlik = $1`, [id])).rows[0] : null;
    if (!k) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const bos = '________________________________';
    const alan = ['Bildirim Tarihi ve Saati', 'Kanal (Telefon / WhatsApp / E-posta)', 'Bildiren Adı Soyadı ve Sıfatı', 'Bildiren Telefonu', 'Yat Adı', 'Yatın Konumu', 'Olay ve İhtiyaç', 'Can, Çevre veya Batma Riski (Evet / Hayır)', 'Alınan İlk Önlem', 'Kaydı Alan (Rol)'];
    const bolumler = [] as import('./pdf.js').Bolum[];
    for (let n = k.baslangic; n <= k.bitis; n++) bolumler.push({ baslik: `Form No: ALT-${k.yil}-${String(n).padStart(4, '0')}`, tur: 'alanlar', alanlar: alan.map((et) => ({ et, deger: bos, genis: true })) });
    const ilk = `ALT-${k.yil}-${String(k.baslangic).padStart(4, '0')}`;
    const pdf = await (await import('./pdf.js')).pdfUret({ ad: 'Alternatif Kayıt Formu', no: ilk, tarih: (await import('./metin.js')).gunAy(new Date()), surum: 'Rev.0', dil: 'tr', bolumler });
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="${ilk}.pdf"`).send(pdf);
  });

  s.post('/ihbar/oncelik-oner', ihbarci, async (i) => {
    const g = (i.body ?? {}) as { cevaplar?: Record<string, string>; acil?: boolean };
    return { onerilen: await oncelikOner(b.db, g.cevaplar ?? {}, Boolean(g.acil)) };
  });

  s.post('/ihbar', ihbarci, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as IhbarGirdisi;
    // U2-041 (K37): telefon biçimi LGM ihbar formunda denetlenir (içten çağrılar kendi kaynağının biçimini korur) (0XXXXXXXXXX ya da +ülke kodu); harfli ya da eksik numara belgeye ve bildirime geçmez.
    { const { kimlikNormalle } = await import('./kimlik.js');
      if (g.telefon?.trim() && !kimlikNormalle(g.telefon).telefon) return y.code(400).send({ hata: 'Telefon numarasını 0 ile başlayan 11 haneli numara ya da ülke koduyla (ör. +90 5XX XXX XX XX) yazmanızı rica ederiz.' });
      if (g.yatSahibi?.telefon?.trim() && !kimlikNormalle(g.yatSahibi.telefon).telefon) return y.code(400).send({ hata: 'Yat sahibinin telefonunu 0 ile başlayan 11 haneli numara ya da ülke koduyla (ör. +90 5XX XXX XX XX) yazmanızı rica ederiz.' }); }
    // YG-278: kesintide alternatif formla alınan ihbar; form numarası ve formdaki gerçek bildirim zamanı zorunlu, aynı form iki kez aktarılmaz.
    const alt = ((i.body as { alternatifFormNo?: string }).alternatifFormNo ?? '').trim();
    if (alt) {
      if (!g.bildirimZamani) return y.code(400).send({ hata: 'Alternatif formdaki bildirim zamanını giriniz.' });
      if ((await b.db.query(`SELECT talep_no FROM talep WHERE lower(alternatif_form_no) = lower($1)`, [alt])).rowCount) return y.code(409).send({ hata: 'Bu alternatif form daha önce aktarılmıştır.' });
      const an = /^ALT-(\d{4})-(\d{4})$/i.exec(alt); // YG-278: sistemden alınan numara verilmiş bir blokta olmalıdır
      if (an && !(await b.db.query(`SELECT 1 FROM alternatif_form_blogu WHERE yil = $1 AND $2 BETWEEN baslangic AND bitis`, [Number(an[1]), Number(an[2])])).rowCount) return y.code(409).send({ hata: 'Bu numara verilmiş bir alternatif form bloğunda değildir.' });
    }
    // YG-1438: Dosya Sorumlusu bayrak, özel/ticari kullanım ve klas durumunu girer; yabancı bayrakta Türkiye'de kalış bitişi sorulur.
    if (!g.yat?.yatId && (!g.yat?.bayrak?.trim() || !['Özel', 'Ticari'].includes(g.yat?.kullanim ?? '') || !['Evet', 'Hayır', 'Bilinmiyor'].includes(g.yat?.klas ?? ''))) return y.code(400).send({ hata: 'Bayrak, kullanım (Özel/Ticari) ve klas durumunu (Evet/Hayır/Bilinmiyor) giriniz.' });
    if (g.yat?.klas === 'Evet' && !g.yat.klasKurulusu?.trim() && !g.yat?.yatId) return y.code(400).send({ hata: 'Klaslı yatta klas kuruluşunu yazınız.' });
    if (!g.yat?.yatId && !g.yat?.markaModelId && (!g.yat?.markaDiger?.trim() || !g.yat?.modelDiger?.trim())) return y.code(400).send({ hata: '"Diğer" seçildiğinde marka ve modeli yazınız; bilinmiyorsa "Bilinmiyor" yazınız.' }); // YG-018
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await ihbarKaydet(c, g, o.kullanici, { ilkSorumlu: o.kullanici });
      if ('hata' in r) { await c.query('ROLLBACK'); return y.code(400).send({ hata: r.hata }); }
      if (alt) await c.query(`UPDATE talep SET alternatif_form_no = $2 WHERE kimlik = $1`, [r.kimlik, alt]); // YG-278
      await ihbarAlindiGonder(c, r.kimlik, b.webAdresi);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İhbar Kaydedildi', nesneTuru: 'Talep', nesneKimligi: r.kimlik, yeni: { no: r.talepNo, oncelik: r.oncelik }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return r;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/ihbar', ihbarci, async () => (await b.db.query(
    `SELECT t.kimlik, t.talep_no, t.statu, t.ilk_siniflandirma, t.eksik_bilgiler, t.oncelik, t.ihtiyac_tanimi, t.iletisim_kisileri, t.yat_mevcut_konumu, t.bildirim_alinma_zamani, t.ilk_yanit_zamani, t.talep_sahibi_adi, t.talep_sahibi_turu, y.yat_adi, u.bitis AS ilk_yanit_son
       FROM talep t JOIN yat y ON y.kimlik = t.yat_ref LEFT JOIN dosya_sure u ON u.talep_ref = t.kimlik AND u.tur = 'İlk Yanıt'
      WHERE ${ACILIS_BEKLEYEN_KOSULU} ORDER BY array_position(ARRAY['Kritik','Yüksek','Normal','Planlı'], t.oncelik), t.bildirim_alinma_zamani LIMIT 200`)).rows);

  s.get('/ihbar/:id', ihbarGoren, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const t = (await b.db.query(
      `SELECT t.*, y.yat_adi, y.tur AS yat_turu, y.tam_boy_m, y.govde_malzemesi, y.tahrik_turu, y.bayrak, y.kullanim_amaci, y.gecici_kayit, y.katalog_teyit, coalesce(m.marka, y.marka_diger) AS marka, coalesce(m.model, y.model_diger) AS model, o.unvan_ad_soyad AS yat_sahibi, u.bitis AS ilk_yanit_son, d.dosya_no AS bagli_dosya, a.dosya_no AS mukerrer_dosya_no
         FROM talep t JOIN yat y ON y.kimlik = t.yat_ref LEFT JOIN yat_marka_model m ON m.kimlik = y.marka_model_ref LEFT JOIN taraf o ON o.kimlik = y.yat_sahibi_ref LEFT JOIN dosya_sure u ON u.talep_ref = t.kimlik AND u.tur = 'İlk Yanıt' LEFT JOIN dosya d ON d.kimlik = t.dosya_ref LEFT JOIN dosya a ON a.kimlik = t.mukerrer_dosya_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    // YG-023: olası mükerrer kayıtlar listelenir; birleştirme kullanıcı kararıyladır.
    const adaylar = await mukerrerAdaylari(b.db, t.yat_ref, t.yat_adi);
    // F3 (CEO 26.12.2026): benzer dosya yoksa mükerrerlik sorulmaz; açılışta program kendiliğinden "Mükerrer değil" yazar.
    // YDÖ-1 (CEO 01.01.2027): kayıtlı yatta önceki dosyanın yat değeri öneri olarak; yalnız yat değerini görebilen role (Operasyon Müdürü ve üstü).
    const ydm = await import('./yat_degeri.js');
    const ydGorur = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2) LIMIT 1`, [i.oturum!.kullanici, ydm.YAT_DEGERI_GORUR])).rowCount);
    const oncekiYatDegeri = ydGorur ? await ydm.oncekiYatDegeri(b.db, t.yat_ref) : null;
    return { ...t, adaylar, mukerrerKendiliginden: !t.mukerrerlik_sonucu && adaylar.length === 0, oncekiYatDegeri };
  });

  /**
   * IEK-2 (CEO 31.12.2026): ihbar ekranındaki "Bu ihbarda n bilgi eksik" satırından eksikler satır içi formla girilir: olay tarihi, olay yeri, yat sahibi
   * (adı yoksa ad) ve iletişim bilgisi. Girilen eksik, ihbarın eksik bilgi listesinden düşer; ilk sınıflandırma Eksik ise ve eksik kalmadıysa Yeni/İncelemede olur.
   * Sigorta hasar dosya numarası açılış formundaki Sigorta Bilgileri alanından girilir (burada değil).
   */
  s.post('/ihbar/:id/eksik-tamamla', acilisci, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { olayTarihi?: string; olayYeri?: string; sahipAdi?: string; sahipTelefon?: string; sahipEposta?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const t = (await b.db.query(`SELECT t.kimlik, t.yat_ref, t.eksik_bilgiler, t.ilk_siniflandirma, t.ihbar_yetki_durumu, y.yat_sahibi_ref FROM talep t LEFT JOIN yat y ON y.kimlik = t.yat_ref WHERE t.kimlik = $1`, [id])).rows[0];
    if (!t) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (g.olayTarihi && (!/^\d{4}-\d{2}-\d{2}$/.test(g.olayTarihi) || g.olayTarihi > new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }))) return y.code(400).send({ hata: 'Olay tarihi geçerli ve bugünden ileri olmayan bir tarih olmalıdır.' });
    const ep = g.sahipEposta?.trim() || null;
    // K32 (U1-013): telefon biçimi var olan kimlik yardımcısıyla denetlenir (0XXXXXXXXXX ya da +ülke kodu); geçersiz numara kaydedilmez, SMS ve WhatsApp'a alıcı olmaz.
    const telHam = g.sahipTelefon?.trim() || null; const tel = telHam ? (await import('./kimlik.js')).kimlikNormalle(telHam).telefon ?? null : null;
    if (telHam && !tel) return y.code(400).send({ hata: 'Yat sahibinin telefonunu 0 ile başlayan 11 haneli numara ya da ülke koduyla (ör. +90 5XX XXX XX XX) yazmanızı rica ederiz.' });
    if (ep && !epostaGecerli(ep)) return y.code(400).send({ hata: 'Yat sahibi e-posta adresini kontrol ediniz.' });
    if (!g.olayTarihi && !g.olayYeri?.trim() && !g.sahipAdi?.trim() && !tel && !ep) return y.code(400).send({ hata: 'En az bir eksik bilgiyi giriniz.' });
    const duser: string[] = [];
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      if (g.olayTarihi) { await c.query(`UPDATE talep SET olay_tarihi = $2 WHERE kimlik = $1`, [id, g.olayTarihi]); duser.push('Olay tarihi'); }
      if (g.olayYeri?.trim()) { await c.query(`UPDATE talep SET olay_yeri = $2 WHERE kimlik = $1`, [id, g.olayYeri.trim().slice(0, 200)]); duser.push('Olay yeri'); }
      if (t.yat_sahibi_ref && (tel || ep)) { await tarafGuncelle(c, { kimlik: esit(t.yat_sahibi_ref) }, { ...(tel ? { telefon: tel } : {}), ...(ep ? { eposta: ep } : {}) }); duser.push(IHBAR_ILETISIM_EKSIK, 'Yat sahibi'); } // K32 (U1-009): girilen bilgi eksiği kapatır
      else if (!t.yat_sahibi_ref && g.sahipAdi?.trim() && t.yat_ref) {
        const yeni = await tarafOlustur(c, { taraf_no: await tarafNo(c), kisi_turu: 'Gerçek kişi', unvan_ad_soyad: g.sahipAdi.trim(), telefon: tel, eposta: ep, taraf_rolleri: ['Yat Sahibi'], olusturan_ref: o.kullanici });
        await yatKayitGuncelle(c, { kimlik: esit(t.yat_ref) }, { yat_sahibi_ref: yeni.kimlik }); duser.push('Yat sahibi'); if (tel || ep) duser.push(IHBAR_ILETISIM_EKSIK);
      }
      const kalan = ((t.eksik_bilgiler ?? []) as string[]).filter((x) => !duser.includes(x));
      const sinif = t.ilk_siniflandirma === 'Eksik' && !kalan.length ? (t.ihbar_yetki_durumu !== 'Doğrulandı' ? 'İncelemede' : 'Yeni') : t.ilk_siniflandirma;
      await c.query(`UPDATE talep SET eksik_bilgiler = $2, ilk_siniflandirma = $3, guncelleme_zamani = now() WHERE kimlik = $1`, [id, kalan, sinif]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İhbar Eksik Bilgisi Tamamlandı', nesneTuru: 'Talep', nesneKimligi: id, eski: { eksik: t.eksik_bilgiler }, yeni: { eksik: kalan, girilen: duser }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kalan };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.post('/ihbar/:id/ilk-yanit', acilisci, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    const r = await b.db.query(`UPDATE talep SET ilk_yanit_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND ilk_yanit_zamani IS NULL RETURNING kimlik`, [id]);
    if (!r.rowCount) return y.code(409).send({ hata: 'İlk yanıt daha önce kaydedilmiştir.' });
    await sureBitir(b.db, { tur: 'İlk Yanıt', talep: id });
    // BGN-1: ilk yanıt verilince kartın süresi durur; talepte başka açık süre varsa onun bitişine, yoksa süresiz olur (kırmızı kalmaz).
    { const sonraki = (await b.db.query(`SELECT min(bitis) b FROM dosya_sure WHERE talep_ref = $1 AND tamamlanma IS NULL`, [id])).rows[0]?.b as Date | null;
      await (await import('./is_motoru.js')).kartGuncelle(b.db, { tur: 'İhbar Açılış Kontrolü', nesne: id, durum: ['Bekliyor', 'İade Edildi'] }, { sonZaman: sonraki ?? null }); }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İlk Yanıt Kaydedildi', nesneTuru: 'Talep', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  s.post('/ihbar/:id/yetki', acilisci, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { durum?: string; dayanak?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!(await liste(b.db, 'LST_IHBAR_YETKI_DURUMU')).some((x) => x.deger === g.durum)) return y.code(400).send({ hata: 'Yetki durumunu seçiniz.' });
    if (g.durum === 'Doğrulandı' && !g.dayanak?.trim()) return y.code(400).send({ hata: 'Doğrulamanın dayanağını yazınız.' });
    const r = await b.db.query(`UPDATE talep SET ihbar_yetki_durumu = $2, yetki_dayanagi_beyani = coalesce($3, yetki_dayanagi_beyani), statu = CASE WHEN statu = 'Doğrulama Bekliyor' AND $2 = 'Doğrulandı' THEN 'Teknik Ön İnceleme' ELSE statu END, guncelleme_zamani = now() WHERE kimlik = $1 AND dosya_ref IS NULL RETURNING kimlik`, [id, g.durum, g.dayanak?.trim() || null]);
    if (!r.rowCount) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İhbar Yetki Durumu', nesneTuru: 'Talep', nesneKimligi: id, yeni: { durum: g.durum }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-023, YG-007: kontrol tamamlanmadan ilk kayıt tamamlanmış sayılmaz; ikinci ihbar ilk dosyaya bağlanır, yat sahibine ilk dosyanın numarası bildirilir.
  s.post('/ihbar/:id/mukerrerlik', acilisci, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; dosya?: string; gerekce?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'İhbar kaydı bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (!['Mükerrer değil', 'Mevcut dosyaya bağlandı', 'Ayrı olay (gerekçeli)'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Kontrol sonucunu seçiniz.' });
    if (g.sonuc === 'Ayrı olay (gerekçeli)' && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Ayrım gerekçesi zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const dur = async (k: number, h: string) => { await c.query('ROLLBACK'); return y.code(k).send({ hata: h }); };
      const t = (await c.query(`SELECT * FROM talep WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!t) return dur(404, 'İhbar bulunamadı.');
      if (t.dosya_ref || ['Birleştirildi', 'Kapsam Dışı / Yönlendirme'].includes(t.statu)) return dur(409, 'Bu ihbar sonuçlanmıştır.');
      let hedef: { kimlik: string; dosya_no: string } | undefined;
      if (g.sonuc === 'Mevcut dosyaya bağlandı') {
        if (!g.dosya || !UUID.test(g.dosya)) return dur(400, 'Bağlanacak dosyayı seçiniz.');
        // DNT-48: birleştirilmiş dosya yerine ana dosyaya bağlanır; kapalı dosyaya bağlanmaz (aday listesiyle aynı kural).
        const h = (await c.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.statu, a.kimlik ana_kimlik, a.dosya_no ana_no, a.statu ana_statu FROM dosya d LEFT JOIN dosya a ON a.kimlik = d.birlestirilen_ana_dosya_ref WHERE d.kimlik = $1`, [g.dosya])).rows[0];
        if (!h) return dur(404, 'Dosya bulunamadı.');
        hedef = h.ana_kimlik ? { kimlik: h.ana_kimlik, dosya_no: h.ana_no } : { kimlik: h.kimlik, dosya_no: h.dosya_no };
        if ((h.ana_kimlik ? h.ana_statu : h.statu) === 'Kapalı') return dur(409, 'Kapalı dosyaya bağlanamaz; yeni dosya açınız veya ayrı olay seçiniz.');
      }
      await c.query(`UPDATE talep SET mukerrerlik_sonucu = $2, mukerrer_dosya_ref = $3, ayrim_gerekcesi = $4, statu = CASE WHEN $3::uuid IS NOT NULL THEN 'Birleştirildi' ELSE statu END, guncelleme_zamani = now() WHERE kimlik = $1`, [id, g.sonuc, hedef?.kimlik ?? null, g.gerekce?.trim() || null]);
      // DNT-22a (YG-023): mükerrerlik kontrolüyle ilk kayıt tamamlanır; yat kimliği de tamamsa geçici yat kaydı burada, değilse kimlik tamamlanınca kalkar.
      if (!hedef) await yatGeciciKaydiKaldir(c, t.yat_ref);
      if (hedef) {
        await sureBitir(c, { tur: 'İlk Yanıt', talep: id });
        await kartlariKapat(c, { nesne: id, durum: ['Bekliyor'] });
        await disGonder(c, { olay: `birlesti:${id}`, telefon: t.talep_sahibi_telefon, eposta: t.talep_sahibi_eposta, konu: `${hedef.dosya_no} Dosya Bilgisi`, metin: `LİMİT GLOBAL MARINE: Bildiriminiz ${hedef.dosya_no} numaralı mevcut dosyanızla birleştirilmiştir. Bundan sonraki işlemlerde bu numarayı kullanınız.` });
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Mükerrerlik Kontrolü', nesneTuru: 'Talep', nesneKimligi: id, yeni: { sonuc: g.sonuc, dosya: hedef?.dosya_no }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { tamam: true, dosyaNo: hedef?.dosya_no ?? null };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
}

/** K33 (uygulayıcı bildirimi 01.01.2027): Dosyalar sayfasının "Açılış Bekleyen İhbarlar" listesiyle aynı koşul (GET /ihbar). */
export const ACILIS_BEKLEYEN_KOSULU = `t.statu NOT IN ('Dosyaya Dönüştü', 'Birleştirildi', 'Kapsam Dışı / Yönlendirme')`;
/**
 * K33 (uygulayıcı bildirimi 01.01.2027): açılış bekleyen her ihbarın Operasyon Müdürünün (ve vekilinin) Bugün'ünde bir açılış kartı olur.
 * Kartı hiç açılmamış ya da açılmadan kapanmış ihbara kart açılır; kart Operasyon Müdürü ya da Dosya Sorumlusu rolü olmayan birinde kalmışsa
 * (eski kayıt) Operasyon Müdürüne devredilir. Son zaman İlk Yanıt süresidir. İkinci çalıştırmada 0 döner; zamanlayıcı 5 dakikada bir çalıştırır.
 */
export async function ihbarAcilisKartlariTamamla(db: Db0): Promise<number> {
  const om = await (await import('./makam.js')).rolBirSahibi(db as Pool, await rolId(db, 'Operasyon Müdürü'));
  if (!om) return 0;
  let n = 0;
  const eksik = (await db.query(`SELECT t.kimlik, t.talep_no, t.oncelik, t.ihtiyac_tanimi, t.ilk_siniflandirma, t.eksik_bilgiler FROM talep t
      WHERE ${ACILIS_BEKLEYEN_KOSULU} AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'İhbar Açılış Kontrolü' AND k.nesne_kimligi = t.kimlik::text AND k.durum IN ('Bekliyor', 'İade Edildi'))`)).rows;
  for (const t of eksik) {
    const son = await ilkYanitSonu(db, t.kimlik);
    await kartAc(db, { tur: 'İhbar Açılış Kontrolü', kategori: 'gorev', baslik: `${t.talep_no} · Mükerrerlik ve Açılış Kontrolü`, ...(son ? { sonZaman: son } : {}),
      ozet: [t.ilk_siniflandirma ? `İlk Durum: ${t.ilk_siniflandirma}` : '', t.eksik_bilgiler?.length ? `Eksik Bilgi: ${t.eksik_bilgiler.join(', ')}` : '', `İhtiyaç: ${t.ihtiyac_tanimi ?? ''}`].filter(Boolean).join(' · ').slice(0, 300),
      oncelik: t.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: om, nesneTuru: 'Talep', nesneKimligi: t.kimlik });
    await izYaz(db, { aktor: null, eylem: 'İhbar Açılış Kartı Tamamlandı', kanal: 'Sistem', nesneTuru: 'Talep', nesneKimligi: t.kimlik, gerekce: 'Açılış bekleyen ihbarın açık açılış kartı yoktu; Operasyon Müdürüne açıldı (K33).', sonuc: 'Başarılı' });
    n++;
  }
  const yanlis = (await db.query(`SELECT k.kimlik, k.nesne_kimligi FROM is_karti k JOIN talep t ON t.kimlik::text = k.nesne_kimligi
      WHERE k.tur = 'İhbar Açılış Kontrolü' AND k.durum = 'Bekliyor' AND ${ACILIS_BEKLEYEN_KOSULU} AND k.sahip_kullanici_ref IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = k.sahip_kullanici_ref AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Operasyon Müdürü', 'Dosya Sorumlusu'))`)).rows;
  if (yanlis.length) {
    const { kartDevret } = await import('./is_motoru.js');
    await kartDevret(db, { kartlar: yanlis.map((k) => k.kimlik as string), yeniSahip: om, sureYeniden: false });
    for (const k of yanlis) await izYaz(db, { aktor: null, eylem: 'İhbar Açılış Kartı Devredildi', kanal: 'Sistem', nesneTuru: 'Talep', nesneKimligi: k.nesne_kimligi, gerekce: 'Kart Operasyon Müdürü ya da Dosya Sorumlusu rolü olmayan kişideydi; Operasyon Müdürüne devredildi (K33).', sonuc: 'Başarılı' });
    n += yanlis.length;
  }
  return n;
}

/** BGN-1 kurulum eşitlemesi: son zamansız açık "Mükerrerlik ve Açılış Kontrolü" kartları, ilk yanıtı verilmemiş ihbarda İlk Yanıt süresinin bitişini alır (ikinci çalıştırmada 0). */
export async function bgn1IhbarKartlariEsitle(c: Db0): Promise<number> {
  const { kartGuncelle } = await import('./is_motoru.js'); const { saatBul } = await import('./sure.js');
  let n = 0;
  for (const k of (await c.query(`SELECT k.kimlik, t.kimlik talep, t.oncelik, t.bildirim_alinma_zamani FROM is_karti k JOIN talep t ON t.kimlik::text = k.nesne_kimligi
      WHERE k.tur = 'İhbar Açılış Kontrolü' AND k.durum IN ('Bekliyor', 'İade Edildi') AND k.son_zaman IS NULL AND k.baslik LIKE '%Mükerrerlik ve Açılış Kontrolü' AND t.ilk_yanit_zamani IS NULL`)).rows) {
    const saat = await saatBul(c, 'İlk Yanıt', k.oncelik);
    const son = (await ilkYanitSonu(c, k.talep)) ?? (saat !== undefined ? new Date(new Date(k.bildirim_alinma_zamani).getTime() + saat * 3_600_000) : null);
    if (son && await kartGuncelle(c, { kimlik: k.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, { sonZaman: son })) n++;
  }
  return n;
}
