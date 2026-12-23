import { createHmac, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { ortamOku } from './ayarlar.js';
import { bildir, mesaiIcinde, whatsappKuyrugaAl } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { webhookIsleyicisiEkle, webhookReddiYaz } from './webhook.js';
import { UUID, istanbulYil } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YG-012, YG-260, YG-566, YG-567, YG-1332, YG-1508: kurumsal WhatsApp hattından gelen ileti gelen kutusuna kendiliğinden düşer.
 * Gönderen numara sicilde aranır: LGM personeli (açık dosyası tekse doğrudan o dosyaya, birden fazlaysa "Hangi dosya?" sorusu),
 * açık dosyanın tarafı (dosya önerilir, Dosya Sorumlusunun kuyruğuna düşer), sicilde kayıtlı ama açık dosyası olmayan (Dosya Sorumluları kuyruğu)
 * ve kayıtsız (Gelen Talep kaydı, MPİ yönlendirme görevi ve onaylı BLD-66 / BLD-66M karşılaması).
 * Alınma zamanı sağlayıcının ileti zamanıdır; dosyaya aktarım zamanı ayrı tutulur. Kritik ve Yüksek öncelikte aktarım ilk yanıt süresinde,
 * Normal ve Planlı öncelikte 24 saatte yapılmalıdır; süresi geçen ileti için uyarı gider.
 */
export const KANAL = 'WhatsApp';
/** YG-260 (V-1289): katalogdaki "batma, yangın, su alıyor" ifadeleri ve çekimleri. */
export const KRITIK_SOZCUKLER = ['batıyor', 'batma', 'batmak', 'batıyoruz', 'yangın', 'yanıyor', 'su alıyor', 'su alıyoruz', 'su alma', 'su giriyor'];
const ILK_YANIT_SAAT: Record<string, number> = { Kritik: 0.5, Yüksek: 2 }; // ihbar.ts ile aynı ilk yanıt süreleri
const NORMAL_AKTARIM_SAAT = 24;
const OTOMATIK_YANIT_ARALIGI_SAAT = 12;
const KAPALI = `('Kapalı', 'Teknik Kapalı')`;

export type IcerikTuru = 'Metin' | 'Fotoğraf' | 'Video' | 'Ses' | 'Konum' | 'Belge' | 'Diğer';
export interface GelenIleti { saglayiciKimligi: string; gonderen: string; ad?: string | null; tur: IcerikTuru; metin?: string | null; medyaKimligi?: string | null; medyaAdi?: string | null; konum?: string | null; zaman: Date }

/** Numara yalnız rakamlarıyla tutulur; 0 ile başlayan yurt içi numara 90 ön ekini alır. */
export function telefonNormal(t: string): string {
  let r = (t ?? '').replace(/\D/g, '');
  if (r.startsWith('00')) r = r.slice(2);
  if (r.length === 11 && r.startsWith('0')) r = `90${r.slice(1)}`;
  if (r.length === 10 && r.startsWith('5')) r = `90${r}`;
  return r;
}
const son10 = (alan: string) => `right(regexp_replace(coalesce(${alan}, ''), '\\D', '', 'g'), 10)`;

export function kritikSozcuk(metin: string | null | undefined): string | null {
  const m = ` ${(metin ?? '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  return KRITIK_SOZCUKLER.find((s) => m.includes(` ${s} `)) ?? null;
}

export function aktarimSonZamani(alinma: Date, oncelik: string): Date {
  return new Date(alinma.getTime() + (ILK_YANIT_SAAT[oncelik] ?? NORMAL_AKTARIM_SAAT) * 3_600_000);
}

/** Meta WhatsApp Business Platform (Cloud API) webhook gövdesinden iletileri çıkarır; durum (teslim/okundu) olayları ayrı döner. */
export function metaIletileri(govde: unknown): { iletiler: GelenIleti[]; durumlar: { kimlik: string; durum: string; zaman: Date; hata?: string | null }[] } {
  const iletiler: GelenIleti[] = []; const durumlar: { kimlik: string; durum: string; zaman: Date; hata?: string | null }[] = [];
  const g = govde as { entry?: { changes?: { value?: { contacts?: { wa_id?: string; profile?: { name?: string } }[]; messages?: Record<string, unknown>[]; statuses?: { id?: string; status?: string; timestamp?: string }[] } }[] }[] };
  for (const e of g?.entry ?? []) for (const ch of e.changes ?? []) {
    const v = ch.value ?? {};
    const adlar = new Map((v.contacts ?? []).map((c) => [c.wa_id ?? '', c.profile?.name ?? null]));
    for (const m of v.messages ?? []) {
      const tip = String(m.type ?? ''); const from = String(m.from ?? ''); const id = String(m.id ?? '');
      if (!id || !from) continue;
      const zaman = new Date(Number(m.timestamp ?? 0) * 1000 || Date.now());
      const medya = (k: string) => (m[k] as { id?: string; filename?: string; caption?: string } | undefined);
      const tur: IcerikTuru = ({ text: 'Metin', image: 'Fotoğraf', video: 'Video', audio: 'Ses', voice: 'Ses', location: 'Konum', document: 'Belge', button: 'Metin', interactive: 'Metin' } as Record<string, IcerikTuru>)[tip] ?? 'Diğer';
      let metin: string | null = null; let medyaKimligi: string | null = null; let medyaAdi: string | null = null; let konum: string | null = null;
      if (tip === 'text') metin = (m.text as { body?: string } | undefined)?.body ?? null;
      else if (tip === 'button') metin = (m.button as { text?: string } | undefined)?.text ?? null;
      else if (tip === 'interactive') { const x = m.interactive as { button_reply?: { id?: string; title?: string }; list_reply?: { id?: string; title?: string } } | undefined; metin = x?.button_reply?.title ?? x?.list_reply?.title ?? null; }
      else if (tip === 'location') { const l = m.location as { latitude?: number; longitude?: number; name?: string } | undefined; if (l?.latitude !== undefined && l?.longitude !== undefined) konum = `${l.latitude},${l.longitude}`; metin = l?.name ?? null; }
      else if (medya(tip)) { medyaKimligi = medya(tip)!.id ?? null; medyaAdi = medya(tip)!.filename ?? null; metin = medya(tip)!.caption ?? null; }
      iletiler.push({ saglayiciKimligi: id, gonderen: from, ad: adlar.get(from) ?? null, tur, metin, medyaKimligi, medyaAdi, konum, zaman });
    }
    for (const s of v.statuses ?? []) if (s.id && s.status) durumlar.push({ kimlik: s.id, durum: s.status, zaman: new Date(Number(s.timestamp ?? 0) * 1000 || Date.now()), hata: (s as { errors?: { title?: string }[] }).errors?.[0]?.title ?? null });
  }
  return { iletiler, durumlar };
}

/** Meta imzası: X-Hub-Signature-256 = sha256=HMAC(uygulama sırrı, ham gövde). */
export function metaImzaDogrula(sir: string, imza: string | undefined, govde: string): boolean {
  if (!imza) return false;
  const beklenen = Buffer.from(`sha256=${createHmac('sha256', sir).update(govde).digest('hex')}`); const gelen = Buffer.from(imza);
  return beklenen.length === gelen.length && timingSafeEqual(beklenen, gelen);
}

async function gonderenBul(c: Db, numara: string) {
  const s = numara.slice(-10);
  const personel = (await c.query(`SELECT kimlik FROM kullanici_hesabi WHERE kullanici_grubu = 'LGM İç Rolü' AND hesap_durumu = 'Aktif' AND ${son10('cep_telefonu')} = $1 LIMIT 1`, [s])).rows[0]?.kimlik as string | undefined;
  if (personel) {
    const dosyalar = (await c.query(`SELECT DISTINCT d.kimlik, d.dosya_no FROM dosya d WHERE d.statu NOT IN ${KAPALI} AND (d.dosya_sorumlusu_ref = $1 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $1 AND a.bitis_zamani IS NULL)) ORDER BY d.dosya_no`, [personel])).rows;
    return { tur: 'Personel' as const, kullanici: personel, dosyalar };
  }
  const dosyalar = (await c.query(`SELECT DISTINCT d.kimlik, d.dosya_no, d.oncelik, d.dosya_sorumlusu_ref, t.kullanici_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE ${son10('t.telefon')} = $1 AND d.statu NOT IN ${KAPALI} ORDER BY d.dosya_no`, [s])).rows;
  if (dosyalar.length) return { tur: 'Dosya Tarafı' as const, kullanici: (dosyalar.find((x) => x.kullanici_ref)?.kullanici_ref as string | undefined) ?? null, dosyalar };
  const kayitli = (await c.query(`SELECT 1 FROM dosya_tarafi WHERE ${son10('telefon')} = $1 UNION ALL SELECT 1 FROM taraf WHERE ${son10('telefon')} = $1 UNION ALL SELECT 1 FROM firma_personeli WHERE ${son10('telefon')} = $1 LIMIT 1`, [s])).rowCount;
  return { tur: (kayitli ? 'Kayıtlı Taraf' : 'Kayıtsız') as 'Kayıtlı Taraf' | 'Kayıtsız', kullanici: null, dosyalar: [] as { kimlik: string; dosya_no: string }[] };
}

const rolKullanicilari = async (c: Db, rol: string) => (await c.query(`SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_adi = $1 AND a.atama_durumu = 'Aktif'`, [rol])).rows.map((r) => r.kullanici_ref as string);

/** Onaylı metin dış kuyruğa WhatsApp kanalıyla girer (sağlayıcı bağlanana kadar deneme kutusu); eğitim ortamında üretilmez. */
async function yanitKuyrugaAl(c: Db, ileti: string, numara: string, kod: string, simdi: Date, alanlar: Record<string, string> = {}): Promise<string | null> {
  if ((await import('./egitim.js')).egitimOrtami()) return null;
  const hat = await (await import('./acil_ek.js')).destekHatti(c);
  if (!hat) return null; // BLD-66 metni 7/24 Destek Hattı numarasını içerir; numara girilmeden karşılama gönderilmez
  const metin = await (await import('./metin.js')).metinGetir(c, kod, numara.startsWith('90') ? 'tr' : 'en', { telefon: hat, phone: hat, ...alanlar });
  await whatsappKuyrugaAl(c, { olay: `wa-yanit:${ileti}`, telefon: `+${numara}`, konu: kod, metin }, simdi);
  await c.query(`UPDATE gelen_ileti SET otomatik_yanit = $2 WHERE kimlik = $1`, [ileti, kod]);
  return kod;
}

/** Gelen iletiyi kaydeder ve yönlendirir. Aynı sağlayıcı kimliği ikinci kez gelirse yeni iş üretilmez. */
/** YG-573: "Evet" yanıtı (büyük/küçük harf, noktalama ve TR/EN fark etmez). */
export const evetMi = (m: string | null | undefined) => /^(evet|yes)$/i.test((m ?? '').trim().replace(/[.!\s]+$/u, '').toLocaleLowerCase('tr-TR'));

export async function gelenIletiIsle(c: PoolClient, g: GelenIleti, simdi = new Date(), webAdresi = ''): Promise<{ kimlik: string; durum: string; gonderenTuru: string; yanit: string | null; tekrar?: boolean }> {
  const numara = telefonNormal(g.gonderen);
  if (numara.length < 10) throw new Error('Gönderen numarası geçersiz');
  const var_ = (await c.query(`SELECT kimlik, durum, gonderen_turu FROM gelen_ileti WHERE kanal = $1 AND saglayici_kimligi = $2`, [KANAL, g.saglayiciKimligi])).rows[0];
  if (var_) return { kimlik: var_.kimlik, durum: var_.durum, gonderenTuru: var_.gonderen_turu, yanit: null, tekrar: true };
  const k = await gonderenBul(c, numara);
  const sozcuk = kritikSozcuk(g.metin);
  const tekDosya = k.tur !== 'Personel' && k.dosyalar.length === 1 ? (k.dosyalar[0] as { oncelik?: string }).oncelik : undefined;
  const oncelik = sozcuk ? 'Kritik' : (tekDosya && ['Kritik', 'Yüksek', 'Normal', 'Planlı'].includes(tekDosya) ? tekDosya : 'Normal');
  const oneri = k.dosyalar.map((d) => d.kimlik);
  let durum = 'Bekliyor'; let dosya: string | null = null;
  if (k.tur === 'Personel' && k.dosyalar.length === 1) { durum = 'Dosyaya Aktarıldı'; dosya = k.dosyalar[0]!.kimlik; }
  else if (k.tur === 'Personel' && k.dosyalar.length > 1) durum = 'Dosya Sorusu';
  const ozet = (g.metin ?? `[${g.tur}]`).slice(0, 200);
  // YG-1508: kayıtsız numaranın ilk iletisi Gelen Talep açar; aynı numaranın son 30 gündeki talebi varsa ileti ona eklenir.
  let talep: string | null = null; let yeniTalep = false; let hasarTalepNo: string | null = null;
  if (k.tur === 'Kayıtsız') {
    durum = 'Gelen Talep';
    talep = (await c.query(`SELECT gelen_talep_ref FROM gelen_ileti WHERE gonderen = $1 AND gelen_talep_ref IS NOT NULL AND alinma_zamani > $2::timestamptz - interval '30 days' ORDER BY alinma_zamani DESC LIMIT 1`, [numara, simdi])).rows[0]?.gelen_talep_ref ?? null;
    if (!talep) {
      const { KONU_ROL, hedefeGorevAc } = await import('./gelen_talep.js');
      const konu = sozcuk || (await import('./gelen_talep.js')).HASAR_SOZCUK.test(g.metin ?? '') ? 'Yat / hasar / bakım' : 'Diğer'; // YG-1553
      const no = `GT-${istanbulYil(simdi)}-${String((await c.query(`SELECT nextval('gelen_talep_no') n`)).rows[0].n).padStart(4, '0')}`;
      talep = (await c.query(`INSERT INTO gelen_talep (talep_no, kanal, konu, ad_soyad, telefon, mesaj) VALUES ($1,'WhatsApp',$2,$3,$4,$5) RETURNING kimlik`, [no, konu, (g.ad?.trim() || `+${numara}`).slice(0, 120), `+${numara}`, (g.metin ?? `[${g.tur}]`).slice(0, 4000)])).rows[0].kimlik as string;
      await hedefeGorevAc(c, { kimlik: talep, talep_no: no, konu, ozet }, KONU_ROL[konu]!, simdi);
      yeniTalep = true; if (konu === 'Yat / hasar / bakım') hasarTalepNo = no;
    }
  }
  const id = (await c.query(`INSERT INTO gelen_ileti (kanal, saglayici_kimligi, gonderen, gonderen_turu, kullanici_ref, icerik_turu, metin, medya_kimligi, medya_adi, konum, alinma_zamani, oncelik, kritik_sozcuk, onerilen_dosyalar, aktarim_son_zamani, durum, dosya_ref, aktarim_zamani, gelen_talep_ref)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING kimlik`,
    [KANAL, g.saglayiciKimligi.slice(0, 200), numara, k.tur, k.kullanici, g.tur, g.metin?.slice(0, 4000) ?? null, g.medyaKimligi ?? null, g.medyaAdi?.slice(0, 200) ?? null, g.konum ?? null, g.zaman, oncelik, sozcuk, oneri, aktarimSonZamani(g.zaman, oncelik), durum, dosya, dosya ? simdi : null, talep])).rows[0].kimlik as string;
  const acil = oncelik === 'Kritik';
  // YG-573: "Evet" yazan kişiye bekleyen onay talebinin bağlantısı yeniden gider.
  if (k.tur !== 'Personel' && evetMi(g.metin) && webAdresi && (await (await import('./onay.js')).onayBaglantisiYenile(c, numara, webAdresi))) {
    await c.query(`UPDATE gelen_ileti SET otomatik_yanit = 'Onay Bağlantısı' WHERE kimlik = $1`, [id]);
    return { kimlik: id, durum, gonderenTuru: k.tur, yanit: 'Onay Bağlantısı' };
  }
  if (k.tur === 'Personel') {
    if (durum === 'Dosya Sorusu') await bildir(c, { olay: `wa-hangi-dosya:${id}`, kullanicilar: [k.kullanici!], baslik: 'Hangi dosya?', ozet: `WhatsApp iletiniz için dosyayı seçiniz: ${k.dosyalar.map((d) => d.dosya_no).join(', ')}`, oncelik: acil ? 'Kritik' : 'Yüksek' }, simdi);
  } else if (k.tur === 'Dosya Tarafı') {
    if (k.kullanici && k.dosyalar.length === 1) await (await import('./dosya_yazisma.js')).disKanalYanitiYaz(c, { dosya: k.dosyalar[0]!.kimlik, kullanici: k.kullanici, metin: g.metin ?? `[${g.tur}]`, kanal: 'WhatsApp', konum: g.konum ?? null }); // YG-1664
    const ds = [...new Set(k.dosyalar.map((d) => (d as { dosya_sorumlusu_ref?: string }).dosya_sorumlusu_ref).filter((x): x is string => Boolean(x)))];
    if (ds.length) await bildir(c, { olay: `wa-gelen:${id}`, kullanicilar: ds, baslik: `${acil ? '⚠ Kritik ' : ''}WhatsApp İletisi: ${k.dosyalar.map((d) => d.dosya_no).join(', ')}`, ozet, oncelik: acil ? 'Kritik' : 'Yüksek', acil }, simdi);
  } else if (yeniTalep) {
    // YG-1446 (D-051): hasar içerikli dosyasız bildirime BLD-65 (kayıt numarasıyla), diğerine BLD-66/66M.
    const yanit = hasarTalepNo ? await yanitKuyrugaAl(c, id, numara, 'BLD-65', simdi, { 'Kayıt No': hasarTalepNo, 'Record No': hasarTalepNo }) : await yanitKuyrugaAl(c, id, numara, mesaiIcinde(simdi) ? 'BLD-66' : 'BLD-66M', simdi);
    if (acil) await kritikAlarm(c, id, numara, sozcuk!, simdi);
    else if (!mesaiIcinde(simdi)) await nobetciyeBildir(c, id, numara, ozet, simdi); // YG-1332
    return { kimlik: id, durum, gonderenTuru: k.tur, yanit };
  }
  if (acil) await kritikAlarm(c, id, numara, sozcuk!, simdi);
  else if (k.tur !== 'Personel' && !mesaiIcinde(simdi)) await nobetciyeBildir(c, id, numara, ozet, simdi); // YG-1332: mesai dışında yeni ileti nöbetçiye
  // YG-1489: Olağanüstü Olay Döneminde yat tarafının WhatsApp iletisine dönem başına bir kez onaylı BLD-60 otomatik yanıtı gider.
  if (k.tur === 'Dosya Tarafı') {
    const dn = (await c.query(`SELECT kimlik, bolge FROM olaganustu_donem WHERE bitis IS NULL ORDER BY baslangic DESC LIMIT 1`)).rows[0];
    if (dn && !(await c.query(`SELECT 1 FROM gelen_ileti WHERE gonderen = $1 AND otomatik_yanit = 'BLD-60' AND alinma_zamani >= (SELECT baslangic FROM olaganustu_donem WHERE kimlik = $2)`, [numara, dn.kimlik])).rowCount) {
      const y = await yanitKuyrugaAl(c, id, numara, 'BLD-60', simdi, { 'Bölge': dn.bolge ?? '', Region: dn.bolge ?? '' });
      if (y) return { kimlik: id, durum, gonderenTuru: k.tur, yanit: y };
    }
  }
  // YG-260: mesai dışında yazan kişiye (personel hariç) 12 saatte bir onaylı mesai dışı yanıtı gider.
  let yanit: string | null = null;
  if (k.tur !== 'Personel' && !mesaiIcinde(simdi) && !(await c.query(`SELECT 1 FROM gelen_ileti WHERE gonderen = $1 AND otomatik_yanit IS NOT NULL AND alinma_zamani > $2::timestamptz - make_interval(hours => $3) LIMIT 1`, [numara, simdi, OTOMATIK_YANIT_ARALIGI_SAAT])).rowCount)
    yanit = await yanitKuyrugaAl(c, id, numara, 'BLD-66M', simdi);
  return { kimlik: id, durum, gonderenTuru: k.tur, yanit };
}

/** YG-260: Kritik sözcük nöbetçi Dosya Sorumlusu, Operasyon Müdürü ve nöbetçi yöneticiye Kritik alarm olarak gider. */
async function kritikAlarm(c: Db, id: string, numara: string, sozcuk: string, simdi: Date) {
  const { nobetci } = await import('./acil.js');
  const al = new Set<string>(await rolKullanicilari(c, 'Operasyon Müdürü'));
  for (const katman of ['Dosya Sorumlusu', 'Operasyon Müdürü'] as const) { const n = await nobetci(c, katman, simdi); if (n) al.add(n); } // NBT-1
  if (al.size) await bildir(c, { olay: `wa-kritik:${id}`, kullanicilar: [...al], baslik: '⚠ Kritik WhatsApp İletisi', ozet: `+${numara} · "${sozcuk}" ifadesi · gelen kutusunda dosyaya aktarınız.`, oncelik: 'Kritik', acil: true, sms: true }, simdi);
}

/** YG-1332: mesai dışında gelen ileti nöbetçi Dosya Sorumlusuna düşer (nöbet devri oturum devriyle nöbetçiye geçer). */
async function nobetciyeBildir(c: Db, id: string, numara: string, ozet: string, simdi: Date) {
  const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi);
  if (n) await bildir(c, { olay: `wa-nobet:${id}`, kullanicilar: [n], baslik: 'Mesai Dışı WhatsApp İletisi', ozet: `+${numara} · ${ozet}`, oncelik: 'Yüksek' }, simdi);
}

/** YG-012: aktarım süresi geçen ileti için bir kez uyarı (önerilen dosyaların Dosya Sorumlusu, yoksa Operasyon Müdürü). */
export async function aktarilmamisIletiUyar(db: Db, simdi = new Date()): Promise<number> {
  let n = 0;
  for (const r of (await db.query(`SELECT i.kimlik, i.gonderen, i.oncelik, i.kullanici_ref, i.durum, (SELECT array_agg(DISTINCT d.dosya_sorumlusu_ref) FILTER (WHERE d.dosya_sorumlusu_ref IS NOT NULL) FROM dosya d WHERE d.kimlik = ANY(i.onerilen_dosyalar)) ds
    FROM gelen_ileti i WHERE i.durum IN ('Bekliyor', 'Dosya Sorusu') AND i.uyari_zamani IS NULL AND i.aktarim_son_zamani < $1`, [simdi])).rows) {
    const al = new Set<string>([...(r.ds ?? []), ...(r.durum === 'Dosya Sorusu' && r.kullanici_ref ? [r.kullanici_ref] : []), ...(await rolKullanicilari(db, 'Operasyon Müdürü'))]);
    if (al.size) await bildir(db, { olay: `wa-aktarim-gecikti:${r.kimlik}`, kullanicilar: [...al], baslik: '⚠ Dosyaya Aktarılmamış WhatsApp İletisi', ozet: `+${r.gonderen} · ${r.oncelik} · aktarım süresi geçti`, oncelik: r.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek' }, simdi);
    await db.query(`UPDATE gelen_ileti SET uyari_zamani = $2 WHERE kimlik = $1`, [r.kimlik, simdi]); n++;
  }
  return n;
}

const IZINLI_UZANTI: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'application/pdf': 'pdf' };
const MEDYA_AZAMI = 16 * 1024 * 1024;

/** YG-566: sağlayıcı erişim jetonu tanımlıysa medya Graph API'den indirilir ve dosyaya belge olarak bağlanır; çalıştırılabilir ve izinsiz tür alınmaz. */
export async function medyaIndir(c: PoolClient, i: { kimlik: string; medya_kimligi: string; medya_adi: string | null; icerik_turu: string }, dosya: string, yapan: string, getir: typeof fetch = fetch): Promise<string | null> {
  const jeton = ortamOku().WHATSAPP_ERISIM_JETONU; if (!jeton) return null;
  const meta = await (await getir(`https://graph.facebook.com/v21.0/${encodeURIComponent(i.medya_kimligi)}`, { headers: { authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(15_000) })).json() as { url?: string; mime_type?: string; file_size?: number };
  const uzanti = IZINLI_UZANTI[(meta.mime_type ?? '').split(';')[0]!.trim()];
  if (!meta.url || !uzanti) throw new Error('Medya türü kabul edilmiyor');
  if ((meta.file_size ?? 0) > MEDYA_AZAMI) throw new Error('Medya boyutu sınırı aşıyor');
  const v = Buffer.from(await (await getir(meta.url, { headers: { authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(60_000) })).arrayBuffer() /* DNT-149 */);
  const { Depo, icerikHatasi } = await import('./depo.js');
  const hata = icerikHatasi(uzanti, v); if (hata) throw new Error(hata);
  const depo = new Depo(); const al = await depo.al(Readable.from(v), MEDYA_AZAMI + 1); const anahtar = depo.yerlestir(al.yol, al.ozet);
  const { sistemBelgesiKaydet } = await import('./belge_arayuz.js');
  const ad = (i.medya_adi?.trim() || `WhatsApp ${i.icerik_turu}`).slice(0, 150);
  return (await sistemBelgesiKaydet(c, { ad, tur: 'WhatsApp Eki', bagTuru: 'Dosya', bagKimligi: dosya, olusturan: yapan, dosyaAdi: `${ad.replace(/[^\p{L}\p{N}._-]+/gu, '_')}.${uzanti}`, uzanti, boyut: al.boyut, ozet: al.ozet, anahtar })).belge;
}

async function iletiYetkisi(db: Db, kullanici: string, ileti: { kullanici_ref: string | null; onerilen_dosyalar: string[] }): Promise<boolean> {
  if (ileti.kullanici_ref === kullanici) return true;
  for (const d of ileti.onerilen_dosyalar ?? []) if (await dosyaErisimi(db, kullanici, d)) return true;
  return (await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Dosya Sorumlusu', 'Operasyon Müdürü') LIMIT 1`, [kullanici])).rowCount! > 0;
}

export function gelenIletiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const isle = async (g: GelenIleti) => {
    const c = await b.db.connect();
    try { await c.query('BEGIN'); const r = await gelenIletiIsle(c, g, new Date(), b.webAdresi); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  };

  // Sağlayıcı aracı (kendi imzalı webhook'umuz) üzerinden gelen ileti: olay türü "ileti", veri GelenIleti alanları.
  webhookIsleyicisiEkle('whatsapp', 'ileti', async (c, o) => {
    const v = (o.veri ?? {}) as Partial<Omit<GelenIleti, 'zaman'>> & { zaman?: string };
    if (!v.gonderen || !v.tur) throw new Error('gonderen ve tur zorunludur');
    await gelenIletiIsle(c, { saglayiciKimligi: o.olayKimligi, gonderen: v.gonderen, ad: v.ad ?? null, tur: v.tur, metin: v.metin ?? null, medyaKimligi: v.medyaKimligi ?? null, medyaAdi: v.medyaAdi ?? null, konum: v.konum ?? null, zaman: v.zaman ? new Date(v.zaman) : o.olusmaZamani });
  });

  // Meta resmî API doğrudan: abonelik doğrulaması ve imzalı ileti teslimi. Jeton ve sır yalnız ortam dosyasında (WHATSAPP_DOGRULAMA_JETONU, WHATSAPP_UYGULAMA_SIRRI).
  s.get('/webhook/whatsapp-meta', async (i, y) => {
    const q = i.query as Record<string, string | undefined>; const jeton = ortamOku().WHATSAPP_DOGRULAMA_JETONU;
    if (!jeton || q['hub.mode'] !== 'subscribe' || q['hub.verify_token'] !== jeton) return y.code(403).send({ hata: 'Doğrulama başarısız.' });
    return y.header('content-type', 'text/plain').send(q['hub.challenge'] ?? '');
  });
  s.register(async (w) => {
    w.addContentTypeParser('application/json', { parseAs: 'string' }, (_i, govde, bitti) => bitti(null, govde));
    w.post('/webhook/whatsapp-meta', async (i, y) => {
      const sir = ortamOku().WHATSAPP_UYGULAMA_SIRRI; const govde = typeof i.body === 'string' ? i.body : '';
      if (!sir) return y.code(404).send({ hata: 'Kaynak tanımlı değil.' });
      const imza = i.headers['x-hub-signature-256']; if (!metaImzaDogrula(sir, Array.isArray(imza) ? imza[0] : imza, govde)) {
        await webhookReddiYaz(b.db, 'whatsapp', 'İmza geçersiz', i.ip); return y.code(401).send({ hata: 'İmza geçersiz' });
      }
      let veri: unknown; try { veri = JSON.parse(govde); } catch { return y.code(400).send({ hata: 'Gövde JSON değil.' }); }
      const { iletiler, durumlar } = metaIletileri(veri); let n = 0;
      for (const g of iletiler) { await isle(g); n++; }
      const durum = durumlar.length ? await (await import('./whatsapp_gonderici.js')).whatsappDurumIsle(b.db, durumlar) : 0; // YG-513
      return { alinan: n, durum };
    });
  });

  s.get('/gelen-iletiler', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü') return yok(y);
    const genel = await iletiYetkisi(b.db, o.kullanici, { kullanici_ref: null, onerilen_dosyalar: [] });
    const r = (await b.db.query(`SELECT i.kimlik, i.gonderen, i.gonderen_turu, i.icerik_turu, i.metin, i.konum, i.medya_adi, i.alinma_zamani, i.oncelik, i.kritik_sozcuk, i.durum, i.aktarim_son_zamani, i.otomatik_yanit,
        coalesce((SELECT json_agg(json_build_object('kimlik', d.kimlik, 'dosyaNo', d.dosya_no) ORDER BY d.dosya_no) FROM dosya d WHERE d.kimlik = ANY(i.onerilen_dosyalar)), '[]') oneriler
      FROM gelen_ileti i WHERE i.durum IN ('Bekliyor', 'Dosya Sorusu') AND (i.kullanici_ref = $1 OR ($2 AND i.durum = 'Bekliyor'))
      ORDER BY (i.oncelik = 'Kritik') DESC, i.aktarim_son_zamani LIMIT 200`, [o.kullanici, genel])).rows;
    return { iletiler: r.map((x) => ({ ...x, gecikti: new Date(x.aktarim_son_zamani) < new Date() })) };
  });

  s.post('/gelen-ileti/:id/aktar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { dosya?: string; dosyaNo?: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü') return yok(y);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query(`SELECT * FROM gelen_ileti WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!t || !(await iletiYetkisi(c, o.kullanici, t))) { await c.query('ROLLBACK'); return yok(y); }
      if (!['Bekliyor', 'Dosya Sorusu'].includes(t.durum)) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'İleti dosyaya aktarılmıştır.' }); }
      const dosya = g.dosya && UUID.test(g.dosya) ? g.dosya : g.dosyaNo?.trim() ? (await c.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1`, [g.dosyaNo.trim()])).rows[0]?.kimlik as string | undefined : undefined;
      if (!dosya || !(await dosyaErisimi(c, o.kullanici, dosya))) { await c.query('ROLLBACK'); return y.code(400).send({ hata: 'Erişiminiz olan bir dosyayı seçiniz.' }); }
      let belge: string | null = null;
      if (t.medya_kimligi) { await c.query('SAVEPOINT medya'); try { belge = await medyaIndir(c, t, dosya, o.kullanici); } catch (e) { await c.query('ROLLBACK TO SAVEPOINT medya'); await c.query('COMMIT'); const em = (e as Error).message; i.log.warn({ hata: em.slice(0, 300), iliski: i.id }, 'WhatsApp eki alınamadı'); return y.code(422).send({ hata: /^(Medya |Güvenliğiniz |Dosyanın )/u.test(em) ? `Ek alınamadı: ${em.replace(/\.?$/, '.')}` : 'Ek alınamadı; bir süre sonra yeniden deneyiniz.' }); } } // EKS-5: ağ ve sağlayıcı hata metni günlükte
      await c.query(`UPDATE gelen_ileti SET durum = 'Dosyaya Aktarıldı', dosya_ref = $2, aktarim_zamani = now(), aktaran_ref = $3 WHERE kimlik = $1`, [id, dosya, o.kullanici]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'WhatsApp İletisi Dosyaya Aktarıldı', nesneTuru: 'gelen_ileti', nesneKimligi: id, yeni: { dosya, belge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Dosyaya Aktarıldı', dosya, belge, sureAsimi: new Date(t.aktarim_son_zamani) < new Date() };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/dosya/:id/whatsapp-iletileri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || o.grup !== 'LGM İç Rolü' || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    return (await b.db.query(`SELECT i.kimlik, i.gonderen, i.gonderen_turu, i.icerik_turu, i.metin, i.konum, i.medya_adi, i.alinma_zamani, i.aktarim_zamani, h.ad_soyad aktaran FROM gelen_ileti i LEFT JOIN kullanici_hesabi h ON h.kimlik = i.aktaran_ref WHERE i.dosya_ref = $1 ORDER BY i.alinma_zamani`, [id])).rows;
  });
}

/** KVKK dosya imhası: dosyaya aktarılmış iletilerin metin, konum ve medya bilgisi imha metniyle değiştirilir (ekler belge imhasıyla gider). */
export async function dosyaIletileriniImhaEt(c: Db, dosya: string, imhaMetni: string): Promise<void> {
  await c.query(`UPDATE gelen_ileti SET metin = $2, konum = NULL, medya_kimligi = NULL, medya_adi = NULL, gonderen = '0000000000' WHERE dosya_ref = $1`, [dosya, imhaMetni]);
}
