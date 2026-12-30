import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { bildir, disGonder, mesaiIcinde } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { aktarimSonZamani, kritikSozcuk } from './gelen_ileti.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID, istanbulYil } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { rolAlicilari } from './makam.js';
import { OPERASYON_EKIBI } from './birim.js';

type Db = Pool | PoolClient;

/**
 * YG-1538, YG-568, YG-1508: kurumsal e-posta kutuları IMAP ile (sağlayıcıdan bağımsız) YATONET 360'a bağlanır.
 * Her kutu ilgili birimin personeline açıktır; operasyon@ mesai dışında nöbetçiye de açılır; portal@ kutusundaki güvenlik olayı
 * bildirimi yalnız Ticari İşler Direktörlüğüne görünür; birim yöneticisi cevapsız e-postaları görür; Teknik ve Operasyon Direktörü
 * operasyon@, teknik@ ve tedarik@ özetini salt okunur izler (YG-1668).
 * E-posta dosyaya aktarılırken ekleri dosyaya belge olarak bağlanır; alınma ve aktarım zamanı ayrı tutulur; aktarım süresi
 * Kritik ve Yüksek öncelikte ilk yanıt süresi, Normal ve Planlı öncelikte 24 saattir (YG-568). info@ kutusuna kayıtsız adresten
 * gelen ilk e-posta Gelen Talep açar ve onaylı karşılama (BLD-66 / BLD-66M) alır; İK'ya yönlendirilen başvuru kutudan silinir (YG-1508).
 */
export const KUTULAR = ['info', 'operasyon', 'ticari', 'teknik', 'tedarik', 'portal'] as const;
export type KutuKodu = typeof KUTULAR[number];
/** V-1291: portal@ kutusunda güvenlik olayı sayılan ifadeler. */
export const GUVENLIK_SOZCUKLERI = ['güvenlik', 'şüpheli giriş', 'yetkisiz', 'oltalama', 'phishing', 'security', 'unauthorized', 'suspicious', 'vulnerability', 'zafiyet', 'ihlal'];
const DOSYA_NO = /\bLGM-\d{4}-\d{2}-\d{4}\b/g;
const IZINLI_EK: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg' };
const EK_AZAMI = 16 * 1024 * 1024;
const BT = 'Ticari İşler Direktörlüğü';
/** YG-1466 (V-1292): sosyal medya platformlarının bildirim gönderdiği adresler. */
export const PLATFORMLAR: [RegExp, string][] = [[/@(.+\.)?facebookmail\.com$/, 'Facebook'], [/@(.+\.)?instagram\.com$/, 'Instagram'], [/@(.+\.)?linkedin\.com$/, 'LinkedIn'], [/@(.+\.)?(x|twitter)\.com$/, 'X'], [/@(.+\.)?youtube\.com$/, 'YouTube'], [/@(.+\.)?tiktok\.com$/, 'TikTok'], [/^businessprofile-noreply@google\.com$/, 'Google İşletme Profili']];
export const platformBul = (adres: string) => PLATFORMLAR.find(([d]) => d.test(adres.trim().toLowerCase()))?.[1] ?? null;

export interface GelenEposta { kutu: KutuKodu; uid?: number | null; mesajKimligi: string; gonderen: string; gonderenAdi?: string | null; konu?: string | null; metin?: string | null; zaman: Date; ekler?: { ad: string; tur: string; icerik: Buffer }[] }

export function guvenlikOlayi(konu: string | null | undefined, metin: string | null | undefined): boolean {
  const m = `${konu ?? ''} ${metin ?? ''}`.toLocaleLowerCase('tr-TR');
  return GUVENLIK_SOZCUKLERI.some((s) => m.includes(s));
}

async function gonderenBul(c: Db, adres: string) {
  const a = adres.trim().toLowerCase();
  if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta) = $1 AND kullanici_grubu = 'LGM İç Rolü' LIMIT 1`, [a])).rowCount) return { tur: 'Personel' as const, dosyalar: [] as string[] };
  const d = (await c.query(`SELECT DISTINCT t.dosya_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE lower(t.eposta) = $1 AND d.statu NOT IN ('Kapalı', 'Teknik Kapalı')`, [a])).rows.map((r) => r.dosya_ref as string);
  if (d.length) return { tur: 'Dosya Tarafı' as const, dosyalar: d };
  const kayitli = (await c.query(`SELECT 1 FROM dosya_tarafi WHERE lower(eposta) = $1 UNION ALL SELECT 1 FROM taraf WHERE lower(eposta) = $1 UNION ALL SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta) = $1 LIMIT 1`, [a])).rowCount;
  return { tur: (kayitli ? 'Kayıtlı Taraf' : 'Kayıtsız') as 'Kayıtlı Taraf' | 'Kayıtsız', dosyalar: [] as string[] };
}

/** Ekler içerik denetiminden geçerek depoya alınır; izinsiz tür ve sınırı aşan ek alınmaz, kaydında nedeni yazılır. */
async function ekleriAl(ekler: GelenEposta['ekler'], depoKok?: string) {
  const { Depo, icerikHatasi } = await import('./depo.js'); const depo = new Depo(depoKok);
  const l: { ad: string; tur: string; boyut: number; anahtar?: string; ozet?: string; red?: string }[] = [];
  for (const e of ekler ?? []) {
    const uzanti = IZINLI_EK[e.tur.split(';')[0]!.trim().toLowerCase()];
    const red = !uzanti ? 'Tür kabul edilmiyor' : e.icerik.length > EK_AZAMI ? 'Boyut sınırı aşıldı' : icerikHatasi(uzanti, e.icerik);
    if (red) { l.push({ ad: e.ad.slice(0, 150), tur: e.tur, boyut: e.icerik.length, red }); continue; }
    const al = await depo.al(Readable.from(e.icerik), EK_AZAMI + 1);
    l.push({ ad: e.ad.slice(0, 150), tur: e.tur, boyut: al.boyut, ozet: al.ozet, anahtar: depo.yerlestir(al.yol, al.ozet) });
  }
  return l;
}

export async function gelenEpostaIsle(c: PoolClient, g: GelenEposta, simdi = new Date(), depoKok?: string): Promise<{ kimlik: string; durum: string; gonderenTuru: string; tekrar?: boolean }> {
  const var_ = (await c.query(`SELECT kimlik, durum, gonderen_turu FROM gelen_eposta WHERE kutu = $1 AND mesaj_kimligi = $2`, [g.kutu, g.mesajKimligi])).rows[0];
  if (var_) return { kimlik: var_.kimlik, durum: var_.durum, gonderenTuru: var_.gonderen_turu, tekrar: true };
  const gonderen = g.gonderen.trim().toLowerCase();
  const k = await gonderenBul(c, gonderen);
  const metinler = `${g.konu ?? ''}\n${g.metin ?? ''}`;
  const numaralar = [...new Set(metinler.match(DOSYA_NO) ?? [])];
  const noDosya = numaralar.length ? (await c.query(`SELECT kimlik FROM dosya WHERE dosya_no = ANY($1)`, [numaralar])).rows.map((r) => r.kimlik as string) : [];
  const oneri = [...new Set([...noDosya, ...k.dosyalar])];
  const sozcuk = kritikSozcuk(metinler);
  const tek = oneri.length === 1 ? (await c.query(`SELECT oncelik FROM dosya WHERE kimlik = $1`, [oneri[0]])).rows[0]?.oncelik as string | undefined : undefined;
  const oncelik = sozcuk ? 'Kritik' : tek && ['Kritik', 'Yüksek', 'Normal', 'Planlı'].includes(tek) ? tek : 'Normal';
  const guvenlik = g.kutu === 'portal' && guvenlikOlayi(g.konu, g.metin);
  const ozet = (g.konu?.trim() || g.metin?.trim() || '(konusuz)').slice(0, 200);
  let durum = 'Bekliyor'; let talep: string | null = null; let yeniTalep = false;
  if (g.kutu === 'info' && k.tur === 'Kayıtsız') {
    durum = 'Gelen Talep';
    talep = (await c.query(`SELECT gelen_talep_ref FROM gelen_eposta WHERE kutu = 'info' AND gonderen = $1 AND gelen_talep_ref IS NOT NULL AND alinma_zamani > $2::timestamptz - interval '30 days' ORDER BY alinma_zamani DESC LIMIT 1`, [gonderen, simdi])).rows[0]?.gelen_talep_ref ?? null;
    if (!talep) {
      const { KONU_ROL, hedefeGorevAc } = await import('./gelen_talep.js');
      const konu = sozcuk ? 'Yat / hasar / bakım' : 'Diğer';
      const no = `GT-${istanbulYil(simdi)}-${String((await c.query(`SELECT nextval('gelen_talep_no') n`)).rows[0].n).padStart(4, '0')}`;
      talep = (await c.query(`INSERT INTO gelen_talep (talep_no, kanal, konu, ad_soyad, e_posta, mesaj) VALUES ($1,'E-posta',$2,$3,$4,$5) RETURNING kimlik`, [no, konu, (g.gonderenAdi?.trim() || gonderen).slice(0, 120), gonderen, `${g.konu ?? ''}\n${g.metin ?? ''}`.trim().slice(0, 4000)])).rows[0].kimlik as string;
      await hedefeGorevAc(c, { kimlik: talep, talep_no: no, konu, ozet }, KONU_ROL[konu]!, simdi);
      yeniTalep = true;
    }
  }
  // YG-1466: platform bildirimi Sosyal Medya Kutusuna aktarılır; e-posta kapatılmış olarak kaydedilir.
  const platform = platformBul(gonderen); let kapanis: string | null = null;
  if (platform) {
    const s = await (await import('./sosyal_medya.js')).platformBildirimiKaydet(c, { platform, baglanti: (g.metin ?? '').match(/https?:\/\/\S+/)?.[0] ?? null, ozet: ozet, tespit: g.zaman });
    durum = 'Kapatıldı'; kapanis = `Sosyal Medya Kutusuna aktarıldı: ${s.no}`;
  }
  const ekler = await ekleriAl(g.ekler, depoKok);
  const id = (await c.query(`INSERT INTO gelen_eposta (kutu, uid, mesaj_kimligi, gonderen, gonderen_adi, gonderen_turu, konu, metin, ekler, alinma_zamani, oncelik, kritik_sozcuk, guvenlik_olayi, onerilen_dosyalar, aktarim_son_zamani, durum, gelen_talep_ref, kapanis_gerekcesi)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING kimlik`,
    [g.kutu, g.uid ?? null, g.mesajKimligi.slice(0, 500), gonderen, g.gonderenAdi?.slice(0, 200) ?? null, k.tur, g.konu?.slice(0, 500) ?? null, g.metin?.slice(0, 20_000) ?? null, JSON.stringify(ekler), g.zaman, oncelik, sozcuk, guvenlik, oneri, aktarimSonZamani(g.zaman, oncelik), durum, talep, kapanis])).rows[0].kimlik as string;
  if (platform) return { kimlik: id, durum, gonderenTuru: k.tur };
  // YG-1664: dosya tarafı kullanıcısının e-posta yanıtı, tek açık dosyası varsa dosya yazışmasına düşer.
  if (k.tur === 'Dosya Tarafı' && k.dosyalar.length === 1) { const u = (await c.query(`SELECT kimlik FROM kullanici_hesabi WHERE lower(e_posta) = $1 LIMIT 1`, [gonderen])).rows[0]?.kimlik as string | undefined;
    if (u) await (await import('./dosya_yazisma.js')).disKanalYanitiYaz(c, { dosya: k.dosyalar[0]!, kullanici: u, metin: `${g.konu ? `${g.konu}\n` : ''}${g.metin ?? ''}`, kanal: 'E-posta' }); }
  if (g.kutu === 'operasyon' && !guvenlik) await ihbarTaslagiUret(c, id, gonderen, g.konu ?? null, g.metin ?? null); // YG-013
  // YG-1326: sözleşmede tanımlı kurumsal e-postadan (Ek-2/Ek-3 onay yetkilisi) gelen e-posta onay olarak işaretlenir; kararın 8 saat içinde kaydı için Dosya Sorumlusuna görev açılır.
  await ek2OnayGorevi(c, id, gonderen, oneri, g.zaman, ozet);
  if (yeniTalep) {
    const hat = await (await import('./acil_ek.js')).destekHatti(c);
    if (hat) { // BLD-66 metni 7/24 Destek Hattı numarasını içerir; numara girilmeden karşılama gönderilmez
      const kod = mesaiIcinde(simdi) ? 'BLD-66' : 'BLD-66M';
      const metin = await (await import('./metin.js')).metinGetir(c, kod, 'tr', { telefon: hat });
      if (await disGonder(c, { olay: `eposta-yanit:${id}`, eposta: gonderen, konu: 'LİMİT GLOBAL MARINE', metin, acil: true }, simdi)) await c.query(`UPDATE gelen_eposta SET otomatik_yanit = $2 WHERE kimlik = $1`, [id, kod]);
    }
  }
  const alicilar = new Set<string>(guvenlik ? await birimKullanicilari(c, [BT]) : []);
  if (!guvenlik && oneri.length) for (const r of (await c.query(`SELECT DISTINCT dosya_sorumlusu_ref FROM dosya WHERE kimlik = ANY($1) AND dosya_sorumlusu_ref IS NOT NULL`, [oneri])).rows) alicilar.add(r.dosya_sorumlusu_ref);
  if (g.kutu === 'operasyon' && !mesaiIcinde(simdi)) { const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi); if (n) alicilar.add(n); }
  if (sozcuk) for (const x of await birimKullanicilari(c, [], ['Operasyon Müdürü'])) alicilar.add(x);
  if (alicilar.size) await bildir(c, { olay: `eposta-gelen:${id}`, kullanicilar: [...alicilar], baslik: `${guvenlik ? '⚠ Güvenlik Olayı · ' : sozcuk ? '⚠ Kritik · ' : ''}${g.kutu}@ · ${ozet}`, ozet: gonderen, oncelik: sozcuk || guvenlik ? 'Kritik' : 'Yüksek', acil: Boolean(sozcuk) }, simdi);
  return { kimlik: id, durum, gonderenTuru: k.tur };
}

async function ek2OnayGorevi(c: PoolClient, id: string, gonderen: string, dosyalar: string[], gelis: Date, ozet: string) {
  const { onayYetkilileri } = await import('./sigorta_ek2.js'); const { kartAc } = await import('./is_motoru.js');
  for (const d of dosyalar) {
    const y = (await onayYetkilileri(c as unknown as Pool, d)).find((x) => x.eposta?.trim().toLowerCase() === gonderen);
    if (!y) continue;
    const r = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [d])).rows[0];
    if (!r?.dosya_sorumlusu_ref) continue;
    await kartAc(c, { tur: 'Kurumsal E-posta Onayı', kategori: 'gorev', baslik: `${r.dosya_no} · Kurumsal E-postadan Onay: ${y.ad}`, ozet: `${ozet} · E-postayı dosyaya aktarıp sigorta kararını "Sözleşmede Tanımlı Kurumsal E-posta" kanalıyla ve e-posta belgesiyle kaydediniz (Geliş: ${gelis.toISOString()})`.slice(0, 1500), oncelik: 'Yüksek', sahipKullanici: r.dosya_sorumlusu_ref, sonZaman: new Date(gelis.getTime() + 8 * 3_600_000), nesneTuru: 'gelen_eposta', nesneKimligi: id });
  }
}

/**
 * YG-013: sigorta bildirim e-postası şablon kurallarıyla (gönderen alan adı + alan başına düzenli ifade) ayrıştırılır ve dosya açılış taslağı olur.
 * Yapay zekâya gönderilmez. Zorunlu alanlar: Hasar Dosya No, Yat Adı, Olay Tarihi; bulunamayanlar taslakta eksik olarak görünür.
 */
export const TASLAK_ALANLARI = ['Hasar Dosya No', 'Yat Adı', 'Olay Tarihi', 'Olay Yeri', 'Sigortalı', 'Telefon', 'E-posta', 'Olay Açıklaması', 'Poliçe No'];
export const TASLAK_ZORUNLU = ['Hasar Dosya No', 'Yat Adı', 'Olay Tarihi'];
export function sablonlaAyristir(metin: string, kurallar: { alan: string; desen: string }[]): { alanlar: Record<string, string>; eksik: string[] } {
  const m = metin.slice(0, 20_000); const alanlar: Record<string, string> = {};
  for (const k of kurallar) {
    let r: RegExpExecArray | null = null; try { r = new RegExp(k.desen, 'iu').exec(m); } catch { r = null; }
    const v = (r?.[1] ?? r?.[0] ?? '').trim(); if (v) alanlar[k.alan] = v.slice(0, 500);
  }
  return { alanlar, eksik: TASLAK_ZORUNLU.filter((a) => !alanlar[a]) };
}
async function ihbarTaslagiUret(c: PoolClient, eposta: string, gonderen: string, konu: string | null, metin: string | null): Promise<string | null> {
  const alan = gonderen.split('@')[1]?.toLowerCase() ?? '';
  // V-1297: alan adına özgü kural önce; yoksa alan adı bilinen bir sigorta şirketine aitse genel ("*") kurallar.
  const sigorta = Boolean((await c.query(`SELECT 1 FROM sigorta_ek2_adres WHERE split_part(lower(eposta), '@', 2) = $1 UNION ALL SELECT 1 FROM sigorta_kullanici s JOIN kullanici_hesabi h ON h.kimlik = s.kullanici_ref WHERE split_part(lower(h.e_posta), '@', 2) = $1
    UNION ALL SELECT 1 FROM dosya_tarafi WHERE taraf_rolu = 'Sigorta Şirketi' AND split_part(lower(eposta), '@', 2) = $1 LIMIT 1`, [alan])).rowCount);
  const kurallar = (await c.query(`SELECT DISTINCT ON (alan) alan, desen FROM eposta_sablon_kurali WHERE aktif AND ($1 = gonderen_alan_adi OR $1 LIKE '%.' || gonderen_alan_adi OR (gonderen_alan_adi = '*' AND $2))
    ORDER BY alan, (gonderen_alan_adi = '*')`, [alan, sigorta])).rows as { alan: string; desen: string }[];
  if (!kurallar.length) return null;
  const { alanlar, eksik } = sablonlaAyristir(`${konu ?? ''}\n${metin ?? ''}`, kurallar);
  if (!Object.keys(alanlar).length) return null;
  const id = (await c.query(`INSERT INTO ihbar_taslagi (gelen_eposta_ref, gonderen_alan_adi, alanlar, eksik_alanlar) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [eposta, alan, JSON.stringify(alanlar), eksik])).rows[0].kimlik as string;
  const al = await birimKullanicilari(c, [], ['Operasyon Müdürü']);
  if (al.length) await bildir(c, { olay: `ihbar-taslagi:${id}`, kullanicilar: al, baslik: `Sigorta Bildiriminden Dosya Açılış Taslağı${alanlar['Yat Adı'] ? `: ${alanlar['Yat Adı']}` : ''}`, ozet: eksik.length ? `Eksik: ${eksik.join(', ')}` : 'Zorunlu alanlar tam', oncelik: 'Yüksek' });
  return id;
}

async function birimKullanicilari(c: Db, birimler: string[], roller: string[] = []): Promise<string[]> {
  return rolAlicilari(c, roller, birimler); // DNT-19c: rolün yürürlükteki tam vekili de alır
}

/** Kişinin görebildiği kutular: tam erişim (birim, ek rol, operasyon@ için mesai dışı nöbetçi), salt okunur (özet) ve yöneticilik. */
/** GMYB-T11 (CEO 21.12.2026): roller, kutuya erişimi veren rollerinizdir; çok rollü kişinin Bugün sayfasında kutu bu rolün panosunda gösterilir (yetki değişmez). */
export async function kutuErisimi(c: Db, kullanici: string, simdi = new Date()): Promise<Record<string, { tam: boolean; yonetici: boolean; bt: boolean; roller: string[] }>> {
  const roller = (await c.query(`SELECT r.rol_adi, r.rol_sahibi_birim FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [kullanici])).rows as { rol_adi: string; rol_sahibi_birim: string }[];
  const nobetci = !mesaiIcinde(simdi) && (await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi)) === kullanici;
  const s: Record<string, { tam: boolean; yonetici: boolean; bt: boolean; roller: string[] }> = {};
  for (const k of (await c.query(`SELECT * FROM eposta_kutusu ORDER BY kod`)).rows) {
    const tam = roller.some((r) => k.birimler.includes(r.rol_sahibi_birim) || k.ek_roller.includes(r.rol_adi)) || (k.kod === 'operasyon' && nobetci);
    const ozet = roller.some((r) => k.salt_okunur_roller.includes(r.rol_adi));
    const veren = [...new Set([...roller.filter((r) => k.birimler.includes(r.rol_sahibi_birim) || k.ek_roller.includes(r.rol_adi) || k.salt_okunur_roller.includes(r.rol_adi)).map((r) => r.rol_adi), ...(k.kod === 'operasyon' && nobetci ? ['Dosya Sorumlusu'] : [])])];
    if (tam || ozet) s[k.kod] = { tam, yonetici: roller.some((r) => k.yonetici_rolleri.includes(r.rol_adi)), bt: roller.some((r) => r.rol_sahibi_birim === BT), roller: veren };
  }
  return s;
}

/** YG-568: aktarım süresi geçen e-posta için bir kez uyarı (önerilen dosyanın Dosya Sorumlusu ve kutunun yöneticisi). */
export async function aktarilmamisEpostaUyar(db: Db, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const r of (await db.query(`SELECT e.kimlik, e.kutu, e.konu, e.oncelik, k.yonetici_rolleri, (SELECT array_agg(DISTINCT d.dosya_sorumlusu_ref) FILTER (WHERE d.dosya_sorumlusu_ref IS NOT NULL) FROM dosya d WHERE d.kimlik = ANY(e.onerilen_dosyalar)) ds
    FROM gelen_eposta e JOIN eposta_kutusu k ON k.kod = e.kutu WHERE e.durum = 'Bekliyor' AND NOT e.guvenlik_olayi AND e.uyari_zamani IS NULL AND e.aktarim_son_zamani < $1`, [simdi])).rows) {
    const al = new Set<string>([...(r.ds ?? []), ...(await birimKullanicilari(db, [], r.yonetici_rolleri))]);
    if (al.size) await bildir(db, { olay: `eposta-aktarim-gecikti:${r.kimlik}`, kullanicilar: [...al], baslik: `⚠ Dosyaya Aktarılmamış E-posta · ${r.kutu}@`, ozet: `${(r.konu ?? '').slice(0, 120)} · ${r.oncelik} · aktarım süresi geçti`, oncelik: r.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek' }, simdi);
    await db.query(`UPDATE gelen_eposta SET uyari_zamani = $2 WHERE kimlik = $1`, [r.kimlik, simdi]); n++;
  }
  return n;
}

/** YG-1508: İK'ya yönlendirilen iş başvurusu info@ kutusundan silinir; kayıt yalnız İK'daki Gelen Talepte kalır. */
export async function ikBasvurusuKutudanCikar(c: Db, talep: string): Promise<number> {
  return (await c.query(`UPDATE gelen_eposta SET silinecek = true, metin = NULL, ekler = '[]'::jsonb WHERE kutu = 'info' AND gelen_talep_ref = $1 AND NOT silinecek`, [talep])).rowCount ?? 0;
}

/** IMAP istemcisinin kullanılan bölümü (imapflow); testte sahte istemci verilir. */
export interface ImapIstemci {
  connect(): Promise<void>; logout(): Promise<void>;
  mailboxOpen(yol: string): Promise<{ uidValidity: bigint | number }>;
  fetch(aralik: string, sorgu: { uid?: boolean; source?: boolean; flags?: boolean }, secenek: { uid: true }): AsyncIterable<{ uid: number; source?: Buffer; flags?: Set<string> }>;
  messageDelete(aralik: string, secenek: { uid: true }): Promise<boolean>;
}
export type ImapUretici = (kutu: KutuKodu) => Promise<ImapIstemci | null>;

/** Ortam dosyasında kutu bilgisi varsa gerçek IMAP istemcisi kurulur (EPOSTA_IMAP_SUNUCU, EPOSTA_IMAP_PORT, EPOSTA_<KOD>_KULLANICI, EPOSTA_<KOD>_PAROLA). */
export const ortamImap: ImapUretici = async (kutu) => {
  const e = ortamOku(); const K = kutu.toUpperCase();
  if (!e.EPOSTA_IMAP_SUNUCU || !e[`EPOSTA_${K}_KULLANICI`] || !e[`EPOSTA_${K}_PAROLA`]) return null;
  const { ImapFlow } = await import('imapflow');
  return new ImapFlow({ host: e.EPOSTA_IMAP_SUNUCU, port: Number(e.EPOSTA_IMAP_PORT || 993), secure: true, auth: { user: e[`EPOSTA_${K}_KULLANICI`]!, pass: e[`EPOSTA_${K}_PAROLA`]! }, logger: false }) as unknown as ImapIstemci;
};

/** Kutuları eşitler: yeni iletiler alınır, yanıtlanma (\\Answered) işareti güncellenir, silinecek başvurular kutudan silinir. Bağlantı hatası kutuya yazılır, diğer kutular sürer. */
export async function epostaEsitle(db: Pool, uretici: ImapUretici = ortamImap, simdi = new Date(), depoKok?: string): Promise<number> {
  const { simpleParser } = await import('mailparser'); let n = 0;
  for (const k of (await db.query(`SELECT * FROM eposta_kutusu ORDER BY kod`)).rows) {
    const im = await uretici(k.kod); if (!im) continue;
    try {
      await im.connect();
      const kutu = await im.mailboxOpen('INBOX'); const gecerlilik = Number(kutu.uidValidity);
      const bas = k.uid_gecerlilik && Number(k.uid_gecerlilik) === gecerlilik ? Number(k.son_uid) + 1 : 1;
      let son = Number(k.son_uid);
      for await (const m of im.fetch(`${bas}:*`, { uid: true, source: true }, { uid: true })) {
        if (m.uid < bas || !m.source) continue;
        const p = await simpleParser(m.source);
        const from = p.from?.value?.[0];
        const c = await db.connect();
        try {
          await c.query('BEGIN');
          const r = await gelenEpostaIsle(c, { kutu: k.kod, uid: m.uid, mesajKimligi: p.messageId ?? `uid:${gecerlilik}:${m.uid}`, gonderen: from?.address ?? 'bilinmiyor', gonderenAdi: from?.name || null, konu: p.subject ?? null, metin: p.text ?? null, zaman: p.date ?? simdi,
            ekler: (p.attachments ?? []).map((a) => ({ ad: a.filename ?? 'ek', tur: a.contentType ?? 'application/octet-stream', icerik: a.content })) }, simdi, depoKok);
          await c.query('COMMIT'); if (!r.tekrar) n++;
        } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
        son = Math.max(son, m.uid);
      }
      // Yanıtlanma işareti son 30 günün cevapsız e-postaları için okunur (birim yöneticisinin cevapsız görünümü).
      const bekleyen = (await db.query(`SELECT uid FROM gelen_eposta WHERE kutu = $1 AND NOT yanitlandi AND uid IS NOT NULL AND alinma_zamani > $2::timestamptz - interval '30 days'`, [k.kod, simdi])).rows.map((r) => Number(r.uid));
      if (bekleyen.length) for await (const m of im.fetch(bekleyen.join(','), { uid: true, flags: true }, { uid: true })) if (m.flags?.has('\\Answered')) await db.query(`UPDATE gelen_eposta SET yanitlandi = true WHERE kutu = $1 AND uid = $2`, [k.kod, m.uid]);
      for (const r of (await db.query(`SELECT kimlik, uid FROM gelen_eposta WHERE kutu = $1 AND silinecek AND silinme_zamani IS NULL AND uid IS NOT NULL`, [k.kod])).rows) {
        await im.messageDelete(String(r.uid), { uid: true });
        await db.query(`UPDATE gelen_eposta SET silinme_zamani = $2 WHERE kimlik = $1`, [r.kimlik, simdi]);
      }
      await db.query(`UPDATE eposta_kutusu SET son_uid = $2, uid_gecerlilik = $3, son_esitleme = $4, son_hata = NULL WHERE kod = $1`, [k.kod, son, gecerlilik, simdi]);
    } catch (e) {
      await db.query(`UPDATE eposta_kutusu SET son_hata = $2 WHERE kod = $1`, [k.kod, String((e as Error)?.message ?? e).slice(0, 300)]);
    } finally { await im.logout().catch(() => {}); }
  }
  return n;
}

/** KVKK dosya imhası: dosyaya aktarılmış e-postaların metni ve ek bilgisi imha metniyle değiştirilir (ekler belge imhasıyla gider). */
export async function dosyaEpostalariniImhaEt(c: Db, dosya: string, imhaMetni: string): Promise<void> {
  await c.query(`UPDATE gelen_eposta SET metin = $2, konu = $2, ekler = '[]'::jsonb, gonderen = 'imha', gonderen_adi = NULL WHERE dosya_ref = $1`, [dosya, imhaMetni]);
}

export function gelenEpostaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const gorunur = (e: { guvenlik_olayi: boolean; silinecek: boolean }, h: { bt: boolean }) => !e.silinecek && (!e.guvenlik_olayi || h.bt);

  // YG-1668, YG-1579: kutu başına yeni, cevapsız ve en eski bekleyen; tam erişimde liste ayrıca alınır.
  s.get('/eposta-kutulari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const er = await kutuErisimi(b.db, o.kullanici); const kodlar = Object.keys(er);
    if (!kodlar.length) return [];
    const r = (await b.db.query(`SELECT k.kod, k.son_esitleme, k.son_hata IS NOT NULL baglanti_hatasi,
        count(e.*) FILTER (WHERE e.durum = 'Bekliyor' AND NOT e.silinecek AND (NOT e.guvenlik_olayi OR $2)) yeni,
        count(e.*) FILTER (WHERE NOT e.yanitlandi AND NOT e.silinecek AND e.durum <> 'Kapatıldı' AND (NOT e.guvenlik_olayi OR $2)) cevapsiz,
        min(e.alinma_zamani) FILTER (WHERE e.durum = 'Bekliyor' AND NOT e.silinecek AND (NOT e.guvenlik_olayi OR $2)) en_eski
      FROM eposta_kutusu k LEFT JOIN gelen_eposta e ON e.kutu = k.kod WHERE k.kod = ANY($1) GROUP BY k.kod, k.son_esitleme, k.son_hata ORDER BY k.kod`, [kodlar, Object.values(er).some((x) => x.bt)])).rows;
    return r.map((x) => ({ ...x, yeni: Number(x.yeni), cevapsiz: Number(x.cevapsiz), tam: er[x.kod]!.tam, yonetici: er[x.kod]!.yonetici, roller: er[x.kod]!.roller }));
  });

  s.get('/eposta-kutusu/:kod', oturumlu, async (i, y) => {
    const o = i.oturum!; const { kod } = i.params as { kod: string }; const q = i.query as { cevapsiz?: string };
    const h = (await kutuErisimi(b.db, o.kullanici))[kod];
    if (o.grup !== 'LGM İç Rolü' || !h?.tam) return yok(y);
    if (q.cevapsiz === '1' && !h.yonetici) return y.code(403).send({ hata: 'Cevapsız e-posta görünümü birim yöneticisinindir.' });
    const l = (await b.db.query(`SELECT e.kimlik, e.gonderen, e.gonderen_adi, e.gonderen_turu, e.konu, left(e.metin, 2000) metin, e.ekler, e.alinma_zamani, e.oncelik, e.kritik_sozcuk, e.guvenlik_olayi, e.durum, e.aktarim_son_zamani, e.yanitlandi, e.silinecek,
        coalesce((SELECT json_agg(json_build_object('kimlik', d.kimlik, 'dosyaNo', d.dosya_no, 'yat', (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref)) ORDER BY d.dosya_no) FROM dosya d WHERE d.kimlik = ANY(e.onerilen_dosyalar)), '[]') oneriler
      FROM gelen_eposta e WHERE e.kutu = $1 AND ($2 OR e.durum = 'Bekliyor') AND (NOT $2 OR (NOT e.yanitlandi AND e.durum <> 'Kapatıldı'))
      ORDER BY (e.oncelik = 'Kritik') DESC, e.alinma_zamani LIMIT 200`, [kod, q.cevapsiz === '1'])).rows;
    return l.filter((e) => gorunur(e, h)).map(({ ekler, ...e }) => ({ ...e, ekler: (ekler as { ad: string; red?: string }[]).map((x) => ({ ad: x.ad, red: x.red ?? null })), gecikti: e.durum === 'Bekliyor' && new Date(e.aktarim_son_zamani) < new Date() }));
  });

  const tek = async (id: string, kullanici: string) => {
    if (!UUID.test(id)) return null;
    const e = (await b.db.query(`SELECT * FROM gelen_eposta WHERE kimlik = $1`, [id])).rows[0];
    const h = e ? (await kutuErisimi(b.db, kullanici))[e.kutu] : undefined;
    return e && h?.tam && gorunur(e, h) ? e : null;
  };

  s.post('/gelen-eposta/:id/aktar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { dosya?: string; dosyaNo?: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const e = await tek(id, o.kullanici); if (!e) return yok(y);
    if (e.durum !== 'Bekliyor') return y.code(409).send({ hata: 'E-posta dosyaya aktarılmış veya kapatılmıştır.' });
    const dosya = g.dosya && UUID.test(g.dosya) ? g.dosya : g.dosyaNo?.trim() ? (await b.db.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1`, [g.dosyaNo.trim()])).rows[0]?.kimlik as string | undefined : undefined;
    if (!dosya || !(await dosyaErisimi(b.db, o.kullanici, dosya))) return y.code(400).send({ hata: 'Erişiminiz olan bir dosyayı seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const { sistemBelgesiKaydet } = await import('./belge_arayuz.js'); const belgeler: string[] = [];
      { // YG-1326, YG-443: e-postanın kendisi (gönderen, zaman, konu, metin) dosyaya belge olarak kaydedilir; onay belgesi olarak seçilebilir.
        const { Depo } = await import('./depo.js'); const depo = new Depo(); const v = Buffer.from(`Gönderen: ${e.gonderen_adi ? `${e.gonderen_adi} <${e.gonderen}>` : e.gonderen}\nKutu: ${e.kutu}@\nAlınma: ${new Date(e.alinma_zamani).toISOString()}\nKonu: ${e.konu ?? ''}\n\n${e.metin ?? ''}`, 'utf8');
        const al = await depo.al(Readable.from(v), v.length + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
        belgeler.push((await sistemBelgesiKaydet(c, { ad: `E-posta: ${(e.konu ?? '(konusuz)').slice(0, 120)}`, tur: 'Gelen E-posta', bagTuru: 'Dosya', bagKimligi: dosya, olusturan: o.kullanici, dosyaAdi: 'eposta.txt', uzanti: 'txt', boyut: al.boyut, ozet: al.ozet, anahtar })).belge);
      }
      for (const x of e.ekler as { ad: string; boyut: number; anahtar?: string; ozet?: string; red?: string }[]) {
        if (!x.anahtar || x.red) continue;
        const uz = x.ad.includes('.') ? x.ad.split('.').pop()!.toLowerCase().slice(0, 8) : 'bin';
        belgeler.push((await sistemBelgesiKaydet(c, { ad: x.ad, tur: 'E-posta Eki', bagTuru: 'Dosya', bagKimligi: dosya, olusturan: o.kullanici, dosyaAdi: x.ad, uzanti: uz, boyut: x.boyut, ozet: x.ozet!, anahtar: x.anahtar })).belge);
      }
      const r = await c.query(`UPDATE gelen_eposta SET durum = 'Dosyaya Aktarıldı', dosya_ref = $2, aktarim_zamani = now(), aktaran_ref = $3 WHERE kimlik = $1 AND durum = 'Bekliyor'`, [id, dosya, o.kullanici]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'E-posta dosyaya aktarılmış veya kapatılmıştır.' }); }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Dosyaya Aktarıldı', nesneTuru: 'gelen_eposta', nesneKimligi: id, yeni: { dosya, belgeler }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Dosyaya Aktarıldı', dosya, belgeler, sureAsimi: new Date(e.aktarim_son_zamani) < new Date() };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });

  s.post('/gelen-eposta/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const e = await tek(id, o.kullanici); if (!e) return yok(y);
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'Kapatma gerekçesini yazınız.' });
    const r = await b.db.query(`UPDATE gelen_eposta SET durum = 'Kapatıldı', kapanis_gerekcesi = $2, aktaran_ref = $3, aktarim_zamani = now() WHERE kimlik = $1 AND durum = 'Bekliyor'`, [id, gerekce.trim().slice(0, 500), o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'E-posta dosyaya aktarılmış veya kapatılmıştır.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Kapatıldı', nesneTuru: 'gelen_eposta', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Kapatıldı' };
  });

  // YG-013: şablon kurallarını Operasyon Müdürü tanımlar; Operasyon ekibi (Operasyon Müdürü, Dosya Sorumlusu) görür (ORG-B1).
  const opBirimi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, OPERASYON_EKIBI])).rowCount);
  const opMuduru = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü' LIMIT 1`, [k])).rowCount);
  s.get('/eposta-sablon-kurallari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await opBirimi(o.kullanici))) return yok(y);
    return { alanlar: TASLAK_ALANLARI, duzenler: await opMuduru(o.kullanici), kurallar: (await b.db.query(`SELECT kimlik, gonderen_alan_adi, alan, desen, aktif FROM eposta_sablon_kurali ORDER BY gonderen_alan_adi, alan`)).rows };
  });
  s.post('/eposta-sablon-kurali', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { gonderenAlanAdi?: string; alan?: string; desen?: string; aktif?: boolean };
    if (o.grup !== 'LGM İç Rolü' || !(await opMuduru(o.kullanici))) return yok(y);
    const alan = g.gonderenAlanAdi?.trim().toLowerCase() ?? '';
    if ((alan !== '*' && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(alan)) || !TASLAK_ALANLARI.includes(g.alan ?? '') || !g.desen?.trim() || g.desen.length > 300) return y.code(400).send({ hata: 'Gönderen alan adı, alan ve en çok 300 karakterlik desen zorunludur.' });
    try { new RegExp(g.desen, 'iu'); } catch { return y.code(400).send({ hata: 'Desen geçerli bir düzenli ifade değildir.' }); }
    await b.db.query(`INSERT INTO eposta_sablon_kurali (gonderen_alan_adi, alan, desen, aktif, tanimlayan_ref) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (gonderen_alan_adi, alan) DO UPDATE SET desen = EXCLUDED.desen, aktif = EXCLUDED.aktif, tanimlayan_ref = EXCLUDED.tanimlayan_ref`, [alan, g.alan, g.desen, g.aktif !== false, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Şablon Kuralı', nesneTuru: 'eposta_sablon_kurali', nesneKimligi: `${alan}|${g.alan}`, yeni: { desen: g.desen }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.get('/ihbar-taslaklari', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await opBirimi(o.kullanici))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.gonderen_alan_adi, t.alanlar, t.eksik_alanlar, t.olusturma_zamani, e.konu, e.gonderen, e.alinma_zamani FROM ihbar_taslagi t JOIN gelen_eposta e ON e.kimlik = t.gelen_eposta_ref WHERE t.durum = 'Taslak' ORDER BY t.olusturma_zamani`)).rows;
  });
  // Taslaktan açılan ihbar bağlanır (talep no) veya taslak gerekçeyle kapatılır.
  s.post('/ihbar-taslagi/:id/sonuc', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { talepNo?: string; gerekce?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await opBirimi(o.kullanici))) return yok(y);
    const talep = g.talepNo?.trim() ? (await b.db.query(`SELECT kimlik FROM talep WHERE talep_no = $1`, [g.talepNo.trim()])).rows[0]?.kimlik as string | undefined : undefined;
    if (g.talepNo?.trim() && !talep) return y.code(400).send({ hata: 'Talep numarası bulunamadı.' });
    if (!talep && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Açılan ihbarın talep numarasını veya kapatma gerekçesini yazınız.' });
    const r = await b.db.query(`UPDATE ihbar_taslagi SET durum = $2, talep_ref = $3, isleyen_ref = $4, islem_zamani = now() WHERE kimlik = $1 AND durum = 'Taslak'`, [id, talep ? 'İhbara Dönüştü' : 'Kapatıldı', talep ?? null, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Taslak işlenmiştir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: talep ? 'İhbar Taslağı İhbara Dönüştü' : 'İhbar Taslağı Kapatıldı', nesneTuru: 'ihbar_taslagi', nesneKimligi: id, yeni: { talep, gerekce: g.gerekce?.trim() || null }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: talep ? 'İhbara Dönüştü' : 'Kapatıldı' };
  });

  s.get('/dosya/:id/epostalar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT e.kimlik, e.kutu, e.gonderen, e.konu, left(e.metin, 2000) metin, e.alinma_zamani, e.aktarim_zamani, h.ad_soyad aktaran FROM gelen_eposta e LEFT JOIN kullanici_hesabi h ON h.kimlik = e.aktaran_ref WHERE e.dosya_ref = $1 ORDER BY e.alinma_zamani`, [id])).rows;
  });
}
