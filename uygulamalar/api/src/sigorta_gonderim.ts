import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli, epostaNormal } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { dosyaTarafiEkle, dosyaTarafiGuncelle, sigortaKaydiGuncelle } from './dosya_arayuz.js';

type Db = Pool | PoolClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i; // belge.ts bu modülü yükler; yat.ts üzerinden döngü kurulmaz
export interface GonderimSatiri { kimlik: string; dosya_ref: string | null; tur: string; nesne_kimligi: string; alici: string | null; konu: string; metin: string | null; acil: boolean; veri: Record<string, unknown>; sorumlu_ref: string | null }
type Isleyici = (c: PoolClient, r: GonderimSatiri, kim: string) => Promise<{ metin?: string; ekli?: boolean; sonuc?: Record<string, unknown> } | void>;
const ISLEYICI = new Map<string, Isleyici>();
/** Gönderimin iş sonucu (teklifin Gönderildi olması gibi) yalnız ikinci teyitte çalışır. */
export function gonderimIsleyici(tur: string, f: Isleyici) { ISLEYICI.set(tur, f); }
/** AÇ-6 (CEO 26.12.2026): kart türü; eski adı "Sigortaya Gönderim Teyidi" (ileti sigortanın yanında eksperine de gidebildiğinden yeniden adlandırıldı, göç 0675). */
export const DIS_GONDERIM_TEYIDI = 'Dış Gönderim Teyidi';

/** E-posta bir dosyanın sigorta tarafına aitse kayıtlıdır; doğrudan gönderim engeli ve belge paylaşımı bunu kullanır. */
export async function sigortaAdresi(db: Db, eposta: string): Promise<{ dosya: string } | null> {
  const r = (await db.query(`SELECT s.dosya_ref FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE lower(t.eposta COLLATE "C") = lower($1::text COLLATE "C") ORDER BY s.olusturma_zamani DESC LIMIT 1`, [eposta])).rows[0];
  return r ? { dosya: r.dosya_ref } : null;
}

/**
 * K32 (U1-048; SDL-K1): dosyada sigorta adresi girilmemişse kullanılacak adres: sigorta şirketi kaydındaki kurumsal e-posta (ad kısa ad ya da tam unvanla eşlenir).
 * Yoksa null; Dosyayı Aç formu adresi bir kez zorunlu ister. (Portal kullanıcısının kişisel adresi kurumsal yazı alıcısı sayılmaz; portal bildirimi ayrıca gider.)
 */
export async function sigortaGenelEpostasi(db: Db, sigortaci: string | null | undefined): Promise<string | null> {
  const ad = sigortaci?.trim(); if (!ad) return null;
  const { listedekiSigorta } = await import('./sigorta_sirketi.js');
  const tam = await listedekiSigorta(db, ad);
  const g = (await db.query(`SELECT kurumsal_posta FROM sigorta_sirketi WHERE tam_unvan = $1 AND durum = 'Aktif' AND kurumsal_posta IS NOT NULL`, [tam ?? ad])).rows[0]?.kurumsal_posta as string | undefined;
  if (g && epostaGecerli(g)) return g;
  // K32 (Dosyayı Aç alan azaltma): şirket kaydında adres yoksa aynı sigorta şirketi için LGM'nin önceki dosyada girdiği sigorta adresi kullanılır (kurumsal yazışma adresi).
  const o = (await db.query(`SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.sigortaci_adi = ANY($1::text[]) AND t.eposta IS NOT NULL AND t.aktif ORDER BY s.olusturma_zamani DESC LIMIT 1`, [[ad, ...(tam ? [tam] : [])]])).rows[0]?.eposta as string | undefined;
  return o && epostaGecerli(o) ? o : null;
}

/**
 * K-241: sigortaya giden her şey önce buraya yazılır, gönderilmez. sorumlu verilirse son gönderen odur;
 * verilmezse (sistemin kendiliğinden ürettiği ileti) dosyanın Dosya Sorumlusu veya Yedek Sorumlusu teyit eder.
 */
/** Adres yoksa ileti sessizce atlanmaz: Dosya Sorumlusuna bir kez görev açılır, adres girilince kapanır. */
export async function sigortaAdresiBekleniyor(c: Db, dosya: string): Promise<void> {
  const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [dosya])).rows[0];
  if (!d?.dosya_sorumlusu_ref) return;
  if ((await c.query(`SELECT 1 FROM is_karti WHERE tur = 'Sigorta Adresi Bekleniyor' AND nesne_kimligi = $1 AND durum <> 'Tamamlandı' LIMIT 1`, [dosya])).rowCount) return;
  await kartAc(c, { tur: 'Sigorta Adresi Bekleniyor', kategori: 'gorev', baslik: `${d.dosya_no} · Sigorta E-posta Adresi Bekleniyor`, ozet: 'Sigorta şirketine ileti gönderilemedi; adresi dosya ayrıntısından girmenizi rica ederiz.', oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: dosya });
}

export async function sigortayaHazirla(c: Db, g: { dosya?: string | null; tur: string; nesne: string; alici?: string | null; konu: string; metin?: string | null; acil?: boolean; veri?: object; sorumlu?: string | null; sonZaman?: Date | null }): Promise<string> {
  const var_ = (await c.query(`SELECT kimlik FROM sigorta_gonderim WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit')`, [g.tur, g.nesne])).rows[0];
  if (var_) return var_.kimlik;
  // DNT-50: eşzamanlı iki hazırlıkta tekil dizin çakışması isteği düşürmez; bekleyen kayıt döner.
  const r = (await c.query(`INSERT INTO sigorta_gonderim (dosya_ref, tur, nesne_kimligi, alici, konu, metin, acil, veri, sorumlu_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (tur, nesne_kimligi) WHERE durum IN ('Teyit Bekliyor', 'Birinci Teyit') DO NOTHING RETURNING kimlik`, [g.dosya ?? null, g.tur, g.nesne, g.alici ?? null, g.konu, g.metin ?? null, Boolean(g.acil), JSON.stringify(g.veri ?? {}), g.sorumlu ?? null])).rows[0];
  if (!r) return (await c.query(`SELECT kimlik FROM sigorta_gonderim WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit')`, [g.tur, g.nesne])).rows[0].kimlik as string;
  const sahip = g.sorumlu ?? (g.dosya ? (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0]?.dosya_sorumlusu_ref : null);
  // YG-1465: şablonun tanımlı doğan görevi sigorta kanalında da açılır.
  if (/^BLD-\d/.test(g.tur) && g.dosya) { const no = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [g.dosya])).rows[0]?.dosya_no; if (no) await (await import('./ihbar.js')).doganGorevAc(c, g.tur, no, `sigorta:${g.tur}:${g.nesne}`); }
  // AÇ-6: kart başlığında alıcılar (Sigorta / Eksper / Yat Sahibi) yazar; konuda yazmıyorsa veri.alicilar listesinden eklenir (e-posta konusu değişmez).
  const alicilar = (g.veri as { alicilar?: string[] } | undefined)?.alicilar;
  const aliciEk = alicilar?.length && !g.konu.includes('Alıcı:') ? ` · Alıcı: ${alicilar.length > 1 ? `${alicilar.slice(0, -1).join(', ')} ve ${alicilar[alicilar.length - 1]}` : alicilar[0]}` : ''; // ADM45-K2: üç alıcıda "Sigorta, Eksper ve Acente"
  // SDL-K1 (CEO 31.12.2026): programın ürettiği şablon yazı çift teyitsiz kendiliğinden gider; Dış Gönderim Teyidi kartı açılmaz, Dosya Sorumlusuna "gönderildi" bilgisi
  // ve geri çekme süresi düşer. Ön denetim: alıcı adresi ve metin var, sorumlu belli. Denetim tutmazsa veya gönderim işleyicisi hata verirse eski çift teyit kartı açılır.
  if (sahip && sablonYazi(g.tur) && g.alici && g.metin) {
    // Havuzla (zamanlayıcıdan) çağrılırsa gönderim kendi işleminde yapılır; işlem içindeyse kayıt noktasıyla.
    const havuz = !('release' in c);
    const k = havuz ? await (c as Pool).connect() : (c as PoolClient);
    let gitti = false; let bekle = false;
    try {
      // İşlem dışındaki istemcide (SAVEPOINT reddedilir) gönderim kendi işlemiyle yapılır.
      let ayri = havuz;
      if (!ayri) { try { await k.query('SAVEPOINT sdl_k1'); } catch { ayri = true; } }
      if (ayri) await k.query('BEGIN');
      try {
        const satir = (await k.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1 FOR UPDATE`, [r.kimlik])).rows[0];
        await gonderimiTamamla(k, satir, sahip, true);
        await k.query(ayri ? 'COMMIT' : 'RELEASE SAVEPOINT sdl_k1'); gitti = true;
      } catch (h) { await k.query(ayri ? 'ROLLBACK' : 'ROLLBACK TO SAVEPOINT sdl_k1'); bekle = Boolean((h as { bekle?: boolean }).bekle); }
    } finally { if (havuz) k.release(); }
    if (gitti) {
      const dk = await geriCekmeDakika(c);
      const { bildir } = await import('./bildirim.js');
      await bildir(c, { olay: `sdl-k1:${r.kimlik}`, kullanicilar: [sahip], baslik: `Gönderildi: ${g.konu}${aliciEk}`, ozet: `Yazı kendiliğinden gönderildi. Yanlışsa ${dk} dakika içinde Dosya sayfasındaki Dış Gönderimler bölümünden Geri Çek diyebilirsiniz.` });
      return r.kimlik;
    }
    // K32 (U1-054): ek belge henüz üretilmediyse (kuyrukta) teyit kartı açılmaz; belge üretilince gönderim kendiliğinden tamamlanır (belgeUretildiGonder).
    if (bekle) return r.kimlik;
  }
  if (sahip) await kartAc(c, { tur: DIS_GONDERIM_TEYIDI, kategori: 'islem', baslik: `${g.konu}${aliciEk} · ${DIS_GONDERIM_TEYIDI}`, oncelik: 'Yüksek', sahipKullanici: sahip, sonZaman: g.sonZaman ?? undefined, nesneTuru: 'Sigorta Gönderimi', nesneKimligi: r.kimlik });
  return r.kimlik;
}

/**
 * K32 (U1-054): ekli belgesi kuyrukta olduğu için bekletilen şablon yazı, belge üretilince kendiliğinden gönderilir (teyit kartı açılmamışsa).
 * belgeKuyruguIsle çağırır; gönderilen satır sayısı döner.
 */
export async function belgeUretildiGonder(c: PoolClient, tur: string, nesne: string): Promise<number> {
  let n = 0;
  for (const satir of (await c.query(`SELECT g.* FROM sigorta_gonderim g WHERE g.tur = $1 AND g.nesne_kimligi = $2 AND g.durum = 'Teyit Bekliyor' AND g.alici IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = $3 AND k.nesne_kimligi = g.kimlik::text) FOR UPDATE`, [tur, nesne, DIS_GONDERIM_TEYIDI])).rows) {
    const sahip = satir.sorumlu_ref ?? (satir.dosya_ref ? (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [satir.dosya_ref])).rows[0]?.dosya_sorumlusu_ref : null);
    if (!sahip || !sablonYazi(satir.tur)) continue;
    await gonderimiTamamla(c, satir, sahip, true); n++;
  }
  return n;
}

/**
 * SDL-K1 (CEO 31.12.2026): kendiliğinden giden şablon yazılar. Elle yazılmış ya da serbest metin içeren yazılar (görevlendirme reddi gerekçesi BLD-70, belge paylaşımı,
 * mutabakat raporu, yeniden değerlendirme gerekçesi) çift teyitle kalır.
 */
const SABLON_TUR = new Set(['Fiyat Teklifi', 'Sigorta Onay Belgesi E-postası', 'İlerleme Özeti', 'Kapanış E-postası', 'Randevu Bildirimi']);
const SERBEST_BLD = new Set(['BLD-70']);
export function sablonYazi(tur: string): boolean { return SABLON_TUR.has(tur) || (/^BLD-\d/.test(tur) && !SERBEST_BLD.has(tur)); }
export async function geriCekmeDakika(db: Db): Promise<number> { const v = Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'dis_gonderim_geri_cekme_dk'`)).rows[0]?.deger); return v > 0 ? v : 60; }

/**
 * Gönderimin tamamlanması (ikinci teyit ve SDL-K1 kendiliğinden gönderim aynı işlevi kullanır): gönderim işleyicisi iş sonucunu yazar (teklifin Gönderildi olması gibi),
 * e-posta gider, kayıt Gönderildi olur, teyit kartı ve iletinin tamamladığı doğan görevler kapanır.
 */
export async function gonderimiTamamla(c: PoolClient, r: GonderimSatiri, kim: string, otomatik: boolean, iz: { oturum?: string; adres?: string; iliski?: string } = {}): Promise<{ teslim: string; sonuc?: Record<string, unknown> }> {
  const is = await ISLEYICI.get(r.tur)?.(c, r, kim);
  const metin = is?.metin ?? r.metin;
  if (r.alici && metin && !is?.ekli) await disGonder(c, { olay: `sigorta:${r.kimlik}`, eposta: r.alici, konu: r.konu, metin, acil: r.acil, sigortaTeyitli: true });
  // T3-009, SGB-1: adres yoksa e-posta gitmez; yazı yalnız sigorta portalına düşer ve kayıt bunu gösterir ("Gönderildi" e-postayla gitti anlamına gelmez).
  const teslim = r.alici ? 'E-posta ve Portal' : 'Yalnız Portal';
  await c.query(`UPDATE sigorta_gonderim SET durum = 'Gönderildi', metin = $2, ikinci_teyit_zamani = now(), teslim_kanali = $3, otomatik = $4 WHERE kimlik = $1`, [r.kimlik, metin, teslim, otomatik]);
  await kartlariKapat(c, { tur: DIS_GONDERIM_TEYIDI, nesne: r.kimlik, durumDisi: ['Tamamlandı'] });
  if (r.dosya_ref) await (await import('./ihbar.js')).doganGorevEsitle(c, r.dosya_ref); // TST2-02: iletisi gönderilen doğan görev kapanır
  await izYaz(c, { aktor: otomatik ? undefined : kim, oturum: iz.oturum, eylem: otomatik ? 'Sigorta Gönderimi Kendiliğinden' : 'Sigorta Gönderimi İkinci Teyit', nesneTuru: r.tur, nesneKimligi: r.nesne_kimligi, yeni: { alici: r.alici, ...(otomatik ? { sorumlu: kim } : {}) }, sonuc: 'Başarılı', adres: iz.adres, iliski: iz.iliski });
  return { teslim, sonuc: is?.sonuc };
}

/**
 * YG-443: sigorta şirketinin e-posta adresini yazar (çağıranın işlemi içinde); bekleyen gönderimler yeni adrese yeniden teyit ister, "Sigorta Adresi Bekleniyor" kartı kapanır.
 * Dosya sayfası (POST /dosya/:id/sigorta-eposta) ve F3 açılış ekranı aynı işlevi kullanır. Dosyanın sigorta kaydı yoksa false döner.
 */
export async function sigortaEpostaYaz(c: PoolClient, dosya: string, eposta: string, yapan: { kullanici: string; oturum?: string; adres?: string; iliski?: string }): Promise<boolean> {
  const k = (await c.query(`SELECT sigorta_taraf_ref, sigortaci_adi FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 FOR UPDATE`, [dosya])).rows[0];
  if (!k) return false;
  if (k.sigorta_taraf_ref) await dosyaTarafiGuncelle(c, { kimlik: k.sigorta_taraf_ref }, { eposta });
  else {
    const t = await dosyaTarafiEkle(c, { dosya_ref: dosya, taraf_rolu: 'Sigorta Şirketi', kisi_adi_soyadi: k.sigortaci_adi ?? 'Sigorta Şirketi', eposta, olusturan_ref: yapan.kullanici });
    await sigortaKaydiGuncelle(c, dosya, { sigorta_taraf_ref: t.kimlik });
  }
  // ADM45-K2: sigorta adresi yokken eksper veya acente/broker birincil alıcı olarak hazırlanan İlerleme Özetinde o adres düşmez; ek alıcılara geçer, başlıktaki listeye Sigorta eklenir.
  await c.query(`UPDATE sigorta_gonderim SET veri = veri || jsonb_build_object('ekAlicilar', jsonb_build_array(alici) || coalesce(veri->'ekAlicilar', '[]'::jsonb), 'alicilar', '["Sigorta"]'::jsonb || coalesce(veri->'alicilar', '[]'::jsonb), 'aliciSigorta', true)
    WHERE dosya_ref = $1 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit') AND tur = 'İlerleme Özeti' AND veri->>'aliciSigorta' = 'false' AND alici IS NOT NULL`, [dosya]);
  await c.query(`UPDATE sigorta_gonderim SET alici = $2, durum = 'Teyit Bekliyor', birinci_teyit_ref = NULL, birinci_teyit_zamani = NULL WHERE dosya_ref = $1 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit') AND tur <> 'Belge Paylaşımı'`, [dosya, eposta]);
  await kartlariKapat(c, { tur: 'Sigorta Adresi Bekleniyor', nesne: dosya, durumDisi: ['Tamamlandı'] });
  await izYaz(c, { aktor: yapan.kullanici, oturum: yapan.oturum, eylem: 'Sigorta E-posta Adresi Girildi', nesneTuru: 'Dosya', nesneKimligi: dosya, yeni: { eposta }, sonuc: 'Başarılı', adres: yapan.adres, iliski: yapan.iliski });
  return true;
}

/**
 * ADM-4 A ve ADM-5 A (CEO 27.12.2026): yeni akışta açılmayan bekleyen dış gönderimler kurulumda kapanır, kayıt silinmez: iş başlangıcındaki ayrı teslim tarihi
 * gönderimi (BLD-02; tarih artık ilk İlerleme Özetiyle gider) ve teklifi sigorta şirketinin kendisi onayladığı dosyada onay belgesi gönderimi. Gönderim gerekçeyle
 * İptal, Dış Gönderim Teyidi kartı "Yerine Geçti" olur. Tekrar çalıştırılabilir; kapanan kart sayılarını döner.
 */
/** T3-002, T3-019: bekleyen dış gönderim (tur + nesne) iptal edilir, teyit kartı Yerine Geçti olur; teklif revize istenince veya yeni sürümle yer değiştirince. Kapanan sayı. */
export async function bekleyenGonderimiIptalEt(c: Db, tur: string, nesne: string, gerekce: string): Promise<number> {
  const l = (await c.query(`UPDATE sigorta_gonderim SET durum = 'İptal', iptal_gerekcesi = $3 WHERE tur = $1 AND nesne_kimligi = $2 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit') RETURNING kimlik`, [tur, nesne, gerekce])).rows;
  for (const g of l) { await kartlariKapat(c, { tur: DIS_GONDERIM_TEYIDI, nesne: g.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti'); await izYaz(c, { eylem: 'Dış Gönderim İptal Edildi', nesneTuru: 'Sigorta Gönderimi', nesneKimligi: g.kimlik, yeni: { durum: 'İptal' }, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' }); }
  return l.length;
}

export async function adm45GonderimleriniEsitle(c: PoolClient): Promise<{ teslimTarihi: number; onayBelgesi: number }> {
  const kapat = async (kimlik: string, gerekce: string) => {
    await c.query(`UPDATE sigorta_gonderim SET durum = 'İptal', iptal_gerekcesi = $2 WHERE kimlik = $1 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit')`, [kimlik, gerekce]);
    const n = await kartlariKapat(c, { tur: DIS_GONDERIM_TEYIDI, nesne: kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti');
    await izYaz(c, { eylem: 'Dış Gönderim Yerine Geçti', nesneTuru: 'Sigorta Gönderimi', nesneKimligi: kimlik, yeni: { durum: 'İptal', kart: 'Yerine Geçti' }, gerekce, sonuc: 'Başarılı', kanal: 'Sistem' });
    return n;
  };
  let teslimTarihi = 0, onayBelgesi = 0;
  for (const r of (await c.query(`SELECT kimlik FROM sigorta_gonderim WHERE tur = 'BLD-02' AND durum IN ('Teyit Bekliyor', 'Birinci Teyit') ORDER BY olusturma_zamani`)).rows)
    teslimTarihi += await kapat(r.kimlik, 'ADM-4 A (CEO 27.12.2026): teslim tarihi sigortaya ilk İlerleme Özetiyle aynı çift teyitte gider');
  for (const r of (await c.query(`SELECT g.kimlik FROM sigorta_gonderim g JOIN sigorta_onayi o ON o.kimlik::text = g.nesne_kimligi WHERE g.tur = 'Sigorta Onay Belgesi E-postası' AND g.durum IN ('Teyit Bekliyor', 'Birinci Teyit') AND o.onaylayan_taraf = 'Sigorta Şirketi' ORDER BY g.olusturma_zamani`)).rows)
    onayBelgesi += await kapat(r.kimlik, 'ADM-5 A (CEO 27.12.2026): teklifi sigorta şirketi kendisi onayladı; onay belgesi gönderilmez');
  return { teslimTarihi, onayBelgesi };
}

export function sigortaGonderimYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const yetkili = async (r: { sorumlu_ref: string | null; dosya_ref: string | null }, k: string) => {
    if (r.sorumlu_ref) return r.sorumlu_ref === k;
    if (!r.dosya_ref) return false;
    const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref FROM dosya WHERE kimlik = $1`, [r.dosya_ref])).rows[0];
    return d?.dosya_sorumlusu_ref === k || d?.yedek_sorumlu_ref === k;
  };
  // İkili teyit veren kişi nelerin gideceğini görür (V-80).
  const ekListesi = async (r: { tur: string; nesne_kimligi: string; dosya_ref: string | null }) => {
    if (r.tur === 'Kapanış E-postası') return ['Nihai Kapanış Özeti.pdf'];
    if (r.tur === 'İlerleme Özeti') return ['Müşteri İlerleme Özeti.pdf']; // F4 (ADM-3 A)
    if (r.tur !== 'Fiyat Teklifi') return [] as string[];
    const t = (await b.db.query(`SELECT teklif_no FROM fiyat_teklifi WHERE kimlik = $1`, [r.nesne_kimligi])).rows[0];
    const ra = (await b.db.query(`SELECT e.ad FROM belge_uretim u JOIN belge e ON e.kimlik = u.belge_ref WHERE u.dosya_ref = $1 AND u.tur = 'Teknik Rapor' AND u.durum = 'Üretildi' ORDER BY u.olusturma_zamani DESC LIMIT 1`, [r.dosya_ref])).rows[0];
    return [`Fiyat Teklifi ${t?.teklif_no ?? ''}.pdf`, ...(ra ? [`${ra.ad}.pdf`] : [])];
  };
  const satirlar = async (k: string, dosya?: string, geriCek = false) => {
    const dk = await geriCekmeDakika(b.db); // SDL-K1: geriCek=1 ise süresi dolmamış kendiliğinden gönderimler de listelenir (Geri Çek düğmesi)
    const { rows } = await b.db.query(`SELECT kimlik, dosya_ref, tur, nesne_kimligi, alici, konu, metin, durum, sorumlu_ref, birinci_teyit_ref, veri, ikinci_teyit_zamani + make_interval(mins => $3::int) geri_cekme_son FROM sigorta_gonderim WHERE (durum IN ('Teyit Bekliyor', 'Birinci Teyit') OR ($2 AND durum = 'Gönderildi' AND otomatik AND ikinci_teyit_zamani > now() - make_interval(mins => $3::int))) AND ($1::uuid IS NULL OR dosya_ref = $1) ORDER BY olusturma_zamani`, [dosya ?? null, geriCek, dk]);
    const l = []; for (const r of rows) if (await yetkili(r, k)) l.push({ kimlik: r.kimlik, tur: r.tur, adresYok: !r.alici, /* SGB-1 */ alici: [r.alici ?? 'Sigorta Portalı' /* SGB-1: adres yokluğu adresYok ile uyarılır */, ...(((r.veri ?? {}).ekAlicilar as string[] | undefined) ?? [])].join(', '), alicilar: ((r.veri ?? {}).alicilar as string[] | undefined) ?? null /* F2b: Sigorta / Eksper */, konu: r.konu, metin: r.metin, durum: r.durum, benimBirinci: r.birinci_teyit_ref === k, ekler: await ekListesi(r), onizleme: r.tur === 'Fiyat Teklifi', ...(r.durum === 'Gönderildi' ? { geriCekmeSon: r.geri_cekme_son } : {}) });
    return l;
  };
  s.get('/sigorta-gonderim', oturumlu, async (i, y) => {
    const { dosya, geriCek } = i.query as { dosya?: string; geriCek?: string };
    if (dosya && !UUID.test(dosya)) return yok(y);
    return satirlar(i.oturum!.kullanici, dosya, geriCek === '1');
  });
  // Gönderimden önce teklif PDF'i görülür; önizleme dosyaya kaydedilmez, doğrulama kodu taşımaz.
  s.get('/sigorta-gonderim/:id/onizleme', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT kimlik, dosya_ref, tur, nesne_kimligi, sorumlu_ref FROM sigorta_gonderim WHERE kimlik = $1`, [id])).rows[0];
    if (!r || r.tur !== 'Fiyat Teklifi' || !(await yetkili(r, i.oturum!.kullanici))) return yok(y);
    const { teklifTanim } = await import('./belge_uret.js'); const { pdfUret } = await import('./pdf.js');
    const v = await teklifTanim(b.db, r.nesne_kimligi, 'ÖNİZLEME', b.webAdresi);
    return y.type('application/pdf').header('Content-Disposition', `inline; filename="onizleme.pdf"`).send(await pdfUret(v.t));
  });
  // YG-443: sigorta şirketinin e-posta adresini dosya sorumlusu girer; bekleyen gönderimler yeni adrese yeniden teyit ister.
  // K32 (U1-048): Dosyayı Aç formu sigorta şirketinin kayıtlı adresi olup olmadığını sorar; yoksa adres alanı bir kez zorunlu istenir.
  s.get('/sigorta-genel-eposta', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return { kayitli: Boolean(await sigortaGenelEpostasi(b.db, (i.query as { ad?: string }).ad)) };
  });
  s.post('/dosya/:id/sigorta-eposta', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const eposta0 = ((i.body ?? {}) as { eposta?: string }).eposta?.trim(); const eposta = epostaNormal(eposta0) ?? eposta0; // EPS-1
    // F3-K3 A (CEO 26.12.2026): Dosya Sorumlusu ve yedeğine ek olarak dosyanın Operasyon Müdürü de girer (eksper ekleme yetkisiyle aynı desen).
    const om = UUID.test(id) && Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Operasyon Müdürü' AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount);
    if (!UUID.test(id) || !(om || await yetkili({ dosya_ref: id, sorumlu_ref: null }, o.kullanici))) return yok(y);
    if (!eposta || !epostaGecerli(eposta)) return y.code(400).send({ hata: 'Geçerli bir e-posta adresi girmenizi rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      if (!(await sigortaEpostaYaz(c, id, eposta, { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id }))) { await c.query('ROLLBACK'); return yok(y); }
      await c.query('COMMIT');
      return { eposta };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  // K-241: birinci teyit göndermez; ikinci teyit aynı kişiden, ayrı istekle ve bekleme süresinden sonra gelir.
  s.post('/sigorta-gonderim/:id/teyit', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { adim } = (i.body ?? {}) as { adim?: number };
    if (!UUID.test(id) || (adim !== 1 && adim !== 2)) return y.code(400).send({ hata: 'Teyit adımı geçersizdir.' });
    const c = await b.db.connect();
    const dur = async (kod: number, hata: string) => { await c.query('ROLLBACK'); return y.code(kod).send({ hata }); };
    try {
      await c.query('BEGIN');
      const r = (await c.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!r || !(await yetkili(r, o.kullanici))) { await c.query('ROLLBACK'); return yok(y); }
      if (r.durum === 'Gönderildi' || r.durum === 'İptal') return dur(409, 'Bu gönderim sonuçlanmıştır.');
      if (adim === 1) {
        await c.query(`UPDATE sigorta_gonderim SET durum = 'Birinci Teyit', birinci_teyit_ref = $2, birinci_teyit_zamani = now() WHERE kimlik = $1`, [id, o.kullanici]);
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Gönderimi Birinci Teyit', nesneTuru: r.tur, nesneKimligi: r.nesne_kimligi, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
        return { durum: 'Birinci Teyit', alici: r.alici ?? 'Sigorta Portalı', konu: r.konu, metin: r.metin };
      }
      if (r.durum !== 'Birinci Teyit') return dur(409, 'Önce birinci teyit verilmelidir.');
      if (r.birinci_teyit_ref !== o.kullanici) return dur(403, 'İkinci teyidi birinci teyidi veren kişi verir.');
      const bekle = Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'sigorta_teyit_bekleme_sn'`)).rows[0]?.deger ?? 2);
      if ((Date.now() - new Date(r.birinci_teyit_zamani).getTime()) / 1000 < bekle) return dur(409, 'Metni okuyup yeniden teyit ediniz.');
      const { teslim, sonuc } = await gonderimiTamamla(c, r, o.kullanici, false, { oturum: o.oturum, adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Gönderildi', teslim, ...(sonuc ?? {}) };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  // SDL-K1: kendiliğinden giden şablon yazıyı Dosya Sorumlusu (veya yedeği) süre içinde gerekçeyle geri çeker; alıcılara "dikkate almayınız" yazısı gider.
  // İş sonucu (örneğin teklifin Gönderildi olması) kendiliğinden geri alınmaz; düzeltme ilgili bölümden yapılır ve yazı yeniden gider.
  s.post('/sigorta-gonderim/:id/geri-cek', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1`, [id])).rows[0];
    if (!r || !(await yetkili(r, o.kullanici))) return yok(y);
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Geri çekme gerekçesini yazınız.' });
    const dk = await geriCekmeDakika(b.db);
    const u = await b.db.query(`UPDATE sigorta_gonderim SET durum = 'Geri Çekildi', geri_cekme_zamani = now(), iptal_gerekcesi = $2 WHERE kimlik = $1 AND durum = 'Gönderildi' AND otomatik AND ikinci_teyit_zamani > now() - make_interval(mins => $3::int)`, [id, gerekce.trim(), dk]);
    if (!u.rowCount) return y.code(409).send({ hata: `Geri çekme süresi (${dk} dakika) dolmuştur veya bu yazı geri çekilemez.` });
    const alicilar = [r.alici, ...(((r.veri ?? {}).ekAlicilar as string[] | undefined) ?? [])].filter((x): x is string => Boolean(x));
    for (const [n, e] of alicilar.entries()) await disGonder(b.db, { olay: `sigorta-geri-cek:${id}:${n}`, eposta: e, konu: `Geri Çekildi: ${r.konu}`, sigortaTeyitli: true, metin: `Sayın İlgili,\n\n"${r.konu}" konulu yazımızı geri çekiyoruz; lütfen dikkate almayınız. Düzeltilmiş yazı ayrıca iletilecektir.\n\nSaygılarımızla,\nLimit Global Marine` });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Gönderimi Geri Çekildi', nesneTuru: r.tur, nesneKimligi: r.nesne_kimligi, yeni: { gerekce: gerekce.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Geri Çekildi' };
  });
  s.post('/sigorta-gonderim/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    const r = (await b.db.query(`SELECT * FROM sigorta_gonderim WHERE kimlik = $1`, [id])).rows[0];
    if (!r || !(await yetkili(r, o.kullanici))) return yok(y);
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    const u = await b.db.query(`UPDATE sigorta_gonderim SET durum = 'İptal', iptal_gerekcesi = $2 WHERE kimlik = $1 AND durum IN ('Teyit Bekliyor', 'Birinci Teyit')`, [id, gerekce.trim()]);
    if (!u.rowCount) return y.code(409).send({ hata: 'Bu gönderim sonuçlanmıştır.' });
    await kartlariKapat(b.db, { tur: DIS_GONDERIM_TEYIDI, nesne: id, durumDisi: ['Tamamlandı'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sigorta Gönderimi İptal', nesneTuru: r.tur, nesneKimligi: r.nesne_kimligi, yeni: { gerekce }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'İptal' };
  });
}
