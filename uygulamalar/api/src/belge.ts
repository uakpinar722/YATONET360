import { kuralEksigi, tanimliKapali } from './belge_kural.js';
import { epostaGecerli } from './eposta.js';
import { paylasimHatasi } from './bilgi_sinifi.js';
import { randomBytes, randomInt } from 'node:crypto';
import { appendFileSync, createReadStream, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { gonderimIsleyici, sigortaAdresi, sigortayaHazirla } from './sigorta_gonderim.js';
import { BoyutAsimi, Depo, basiniOku, denemeTarayici, icerikHatasi, type Tarayici } from './depo.js';
import { kapanisKaydet } from './kapanis.js';
import { kartAc, kartlariKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { onayMakami } from './makam.js';
import { etkinRoller, kullaniciRolleri } from './yetki.js';
import { istanbulBugun } from './yat.js';

type Db = Pool | PoolClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KANAL = ['WhatsApp', 'E-posta', 'Elden', 'Firma Portalı', 'Sistem', 'Diğer']; // KAN-1 (0697): Diğer seçilince kanalDiger zorunlu
const SINIF = ['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik'];
/** YG-496: parçalı yüklemede tek parçanın azami boyutu (4 MB). */
export const PARCA = 4 * 1024 * 1024;

/**
 * YG-609, YG-1075: ana dosyaya erişim içindeki her belge türünü indirme hakkı vermez. Dış kullanıcı Kurumsal sınıftaki belgeyi
 * ve kendi grubuna kapalı türleri göremez (kendi yüklediği hariç): firma, tedarikçi ve tesis müşteri/fiyat belgelerini; müşteri ve sigorta iş emrini görmez.
 */
const MUSTERI_BELGESI = ['Fiyat Teklifi', 'Teknik Rapor', 'Onay Belgesi', 'Sigorta Onay Belgesi', 'Proforma', 'Ödeme Talebi', 'Ödeme Sorumluluğu', 'Mutabakat Raporu', 'Ön Bilgilendirme Formu', 'Operasyon Sonuç Bilgilendirmesi'];
/** DNT-Ö8 (CEO 22.12.2026): müşteri belgeleri (fiyat, ödeme, müşteri onayı, yat sahibi nüshası); portalda yalnız Yat Sahibi ve Yetkili Temsilci görür,
 *  Kaptan, İşletmeci ve Yat Yönetim Şirketi görmez. Teknik Rapor operasyonel belgedir, bu sınıfta değildir. */
export const YAT_SAHIBI_BELGESI = MUSTERI_BELGESI.filter((t) => t !== 'Teknik Rapor');
/** YG-2086 KLN-2: yat sahibi nüshası hizmet sağlayıcıya ve sigorta şirketine (KLN2-S3) kapalıdır. */
const YAT_SAHIBI_NUSHASI = ['Operasyon Sonuç Bilgilendirmesi'];
/** KLN2-K1 (CEO 21.12.2026): sağlayıcı nüshası (sağlayıcı adı ve satır 22 masrafları) yat sahibine/müşteriye kapalıdır; yat sahibi yalnız kendi nüshasını görür. */
const SAGLAYICI_NUSHASI = ['Kurtarma Sonuç Tutanağı'];
export function disKapaliTurler(grup: string): string[] {
  if (grup === 'LGM İç Rolü') return [];
  const firma = grup === 'İş Birliği Firması' || grup === 'Tedarikçi' || grup.startsWith('Tesis');
  // DMO-12 / S2-003: çözüm ortağının LGM'ye verdiği teknik rapor ve fiyat teklifi yalnız LGM ve firmaya açıktır; müşteri ve sigorta yalnız LGM belgelerini görür.
  const coIc = ['Çözüm Ortağı Fiyat Teklifi', 'Çözüm Ortağı Teknik Raporu'];
  return firma ? [...MUSTERI_BELGESI, 'Uyuşmazlık Paketi'] : grup.startsWith('Sigorta') ? ['İş Emri', 'Uyuşmazlık Paketi', ...coIc, ...YAT_SAHIBI_NUSHASI] : /^(Bireysel|Kurumsal) Müşteri/.test(grup) ? ['İş Emri', 'Uyuşmazlık Paketi', ...coIc, ...SAGLAYICI_NUSHASI] : ['İş Emri', 'Uyuşmazlık Paketi', ...coIc];
}
export function disTurEngeli(grup: string, e: { belge_turu: string; bilgi_sinifi: string }): boolean {
  if (grup === 'LGM İç Rolü') return false;
  return e.bilgi_sinifi === 'Kurumsal' || disKapaliTurler(grup).includes(e.belge_turu) || tanimliKapali(grup, e.belge_turu); // YG-605
}
const KOD_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PAYLASIM_KOD_DK = 10; const PAYLASIM_HATA = 5;

/** YG-606: belge bir kayda bağlanmadan resmî sayılmaz. Modüller kendi kayıt türünü burada tanıtır (Yat, Taraf, Dosya, İş Emri, Ödeme). */
/** amac: 'yukle' belge eklerken, 'gor' okurken; yalnız görme yetkisi olan rol (ör. GMY sözleşmelerde) yükleyemez. */
type Bag = (db: Db, kullanici: string, kimlik: string, amac?: 'yukle' | 'gor') => Promise<'yok' | 'yetkisiz' | 'tamam'>;
const BAGLAR = new Map<string, Bag>();
export function belgeBagiKaydet(tur: string, f: Bag) { BAGLAR.set(tur, f); }

let webAdresiPaylasim = '';
gonderimIsleyici('Belge Paylaşımı', async (c, r, kim) => {
  const v = r.veri as { surum: string; alici: string; izin: string; gun: number };
  const belirtec = rastgeleBelirtec();
  await c.query(`INSERT INTO paylasim_baglantisi (surum_ref, belirtec_ozeti, alici_eposta, izin, son_gecerlilik, olusturan_ref) VALUES ($1,$2,lower($3 COLLATE "C"),$4,now() + make_interval(days => $5),$6)`, [v.surum, ozet(belirtec), v.alici, v.izin, v.gun, kim]);
  return { sonuc: { baglanti: `${webAdresiPaylasim}/#paylasim=${belirtec}` } };
});

/** YG-609, DNT-4: belgeye erişim kuralının tek kaynağı. Kritik belgeyi yalnız yükleyen ve erişim grubu görür; diğerlerinde bağlı kayda erişim gerekir. */
export async function belgeErisimi(db: Db, kullanici: string, grup: string, id: string): Promise<{ e: Record<string, any>; tum: boolean } | null> {
  if (!UUID.test(id)) return null;
  const e = (await db.query(`SELECT * FROM belge WHERE kimlik = $1`, [id])).rows[0];
  if (!e) return null;
  if (e.olusturan_ref === kullanici) return { e, tum: true };
  if (disTurEngeli(grup, e)) return null;
  if (e.bilgi_sinifi === 'Kritik' && !(await db.query(`SELECT 1 FROM belge_erisim_grubu WHERE belge_ref = $1 AND kullanici_ref = $2`, [id, kullanici])).rowCount) return null; // YG-1160
  const bag = BAGLAR.get(e.bag_turu);
  if (!bag || (await bag(db, kullanici, e.bag_kimligi)) !== 'tamam') {
    // KLN2 (CEO 21.12.2026): dış kullanıcı portal listesinde gördüğü belgeyi açar; liste ve indirme aynı kuraldan (portal.ts portalBelgesiAcik). Personel yolu değişmez.
    if (grup !== 'LGM İç Rolü' && await (await import('./portal.js')).portalBelgesiAcik(db, kullanici, grup, id)) return { e, tum: false };
    return null;
  }
  return { e, tum: grup === 'LGM İç Rolü' };
}

/** DNT-11: dış kullanıcının kanıt olarak gösterdiği belge aynı iş emrine veya o iş emrinin dosyasına bağlı olmalıdır; başka işin belgesi kanıt sayılmaz. */
/** DNT-69: belge bu dosyaya, dosyanın bir iş emrine veya dosyanın müşteri faturasına yüklenmiş ve imha edilmemiş olmalıdır. */
export async function dosyaBelgesiMi(db: Db, belge: unknown, dosya: string): Promise<boolean> {
  return typeof belge === 'string' && UUID.test(belge) && UUID.test(dosya) && Boolean((await db.query(`SELECT 1 FROM belge x WHERE x.kimlik = $1 AND x.imha_zamani IS NULL AND (
    (x.bag_turu = 'Dosya' AND x.bag_kimligi = $2::text)
    OR (x.bag_turu = 'İş Emri' AND EXISTS (SELECT 1 FROM is_emri e WHERE e.kimlik::text = x.bag_kimligi AND e.dosya_ref = $2::uuid))
    OR (x.bag_turu = 'Müşteri Faturası' AND EXISTS (SELECT 1 FROM musteri_faturasi f WHERE f.kimlik::text = x.bag_kimligi AND f.dosya_ref = $2::uuid)))`, [belge, dosya])).rowCount);
}

export async function isEmriBelgesiMi(db: Db, belge: unknown, isEmri: string): Promise<boolean> {
  return typeof belge === 'string' && UUID.test(belge) && UUID.test(isEmri) && Boolean((await db.query(`SELECT 1 FROM belge x JOIN is_emri e ON e.kimlik = $2 WHERE x.kimlik = $1 AND x.imha_zamani IS NULL AND ((x.bag_turu = 'İş Emri' AND x.bag_kimligi::text = e.kimlik::text) OR (x.bag_turu = 'Dosya' AND x.bag_kimligi::text = e.dosya_ref::text))`, [belge, isEmri])).rowCount);
}

const kartBagi: Bag = async (db, k, id) => {
  if (!UUID.test(id)) return 'yok';
  const r = (await db.query(`SELECT hazirlayan_ref, sahip_kullanici_ref, sahip_rol_ref, zincir FROM is_karti WHERE kimlik = $1`, [id])).rows[0];
  if (!r) return 'yok';
  if (r.hazirlayan_ref === k || r.sahip_kullanici_ref === k) return 'tamam';
  const roller = (await etkinRoller(db, k)).map((x) => x.kimlik);
  return roller.includes(r.sahip_rol_ref) || (r.zincir as string[]).some((z) => roller.includes(z)) ? 'tamam' : 'yetkisiz';
};
belgeBagiKaydet('Görev', kartBagi);
belgeBagiKaydet('Onay', kartBagi);

/** YG-691: doğrulama kodu okunaklıdır, karışan harfleri içermez: 7KQ4-M2XD. */
export function dogrulamaKodu() {
  const b = randomBytes(8); let s = '';
  for (let i = 0; i < 8; i++) s += (i === 4 ? '-' : '') + KOD_ABC[b[i]! % KOD_ABC.length];
  return s;
}

/** YG-593: yürürlükte tek sürüm olur; önceki sürüm silinmez, Yerine Geçti görünür. */
async function yururlugeAl(c: Db, belge: string, surum: string) {
  await c.query(`UPDATE belge_surum SET durum = 'Yerine Geçti' WHERE belge_ref = $1 AND durum = 'Yürürlükte' AND kimlik <> $2`, [belge, surum]);
  await c.query(`UPDATE belge_surum SET durum = 'Yürürlükte' WHERE kimlik = $1`, [surum]);
}

/** YG-597: ileri tarihli onaylı sürüm tarihi gelince yürürlüğe girer. */
export async function belgeYururlukIsle(db: Pool): Promise<number> {
  const { rows } = await db.query(`SELECT kimlik, belge_ref FROM belge_surum WHERE durum = 'Onaylı' AND yururluk_tarihi <= (now() AT TIME ZONE 'Europe/Istanbul')::date ORDER BY surum_no`);
  for (const r of rows) await yururlugeAl(db, r.belge_ref, r.kimlik);
  return rows.length;
}

/** YG-594, YG-595, YG-596: inceleme kararı ve gerekçesi kart adımlarında kalır; hazırlayan kendi belgesini onaylayamaz. */
kapanisKaydet('Belge Onayı', async (c, k, karar, yapan) => {
  const id = k.nesne_kimligi!;
  if (karar === 'Onayla') {
    const s = (await c.query(`UPDATE belge_surum SET durum = 'Onaylı', onaylayan_ref = $2, onay_zamani = now(), dogrulama_kodu = $3 WHERE kimlik = $1 AND durum = 'İncelemede' RETURNING belge_ref, yururluk_tarihi, (yururluk_tarihi IS NULL OR yururluk_tarihi <= (now() AT TIME ZONE 'Europe/Istanbul')::date) AS bugun`, [id, yapan, dogrulamaKodu()])).rows[0];
    if (s?.bugun) await yururlugeAl(c, s.belge_ref, id); // DNT-35: yeni sürümle iptal edilmiş sürüm onaylanmaz
  } else if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') await c.query(`UPDATE belge_surum SET durum = 'Taslak' WHERE kimlik = $1 AND durum = 'İncelemede'`, [id]);
  else if (karar === 'Yeniden Gönder') await c.query(`UPDATE belge_surum SET durum = 'İncelemede' WHERE kimlik = $1 AND durum = 'Taslak'`, [id]);
});

const dosyaAdi = (ad: string) => `filename*=UTF-8''${encodeURIComponent(ad)}`;

export function belgeYollari(s: FastifyInstance, b: Baglam) {
  webAdresiPaylasim = b.webAdresi;
  if (b.guvenliCerez && !b.tarayici) throw new Error('Üretimde gerçek virüs tarayıcısı bağlanmadan belge yükleme açılamaz (YG-602).');
  const depo = b.depo ?? new Depo();
  const tarayici: Tarayici = b.tarayici ?? denemeTarayici;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  // Dosya bellekte toplanmaz; sınır depo.al içinde akış sırasında uygulanır.
  s.addContentTypeParser('application/octet-stream', (_i, govde, bitti) => bitti(null, govde));

  /** YG-609: Kritik belgeyi yalnız yükleyen görür; diğerlerinde bağlı kayda erişim gerekir. Dış kullanıcı yalnız yürürlükteki sürümü görür (YG-598). */
  const erisim = (kullanici: string, grup: string, id: string) => belgeErisimi(b.db, kullanici, grup, id);
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Belge bulunamadı veya erişim yetkiniz yok.' });

  // YG-496: parçalı (sürdürülebilir) yükleme. İstemci parçaları sırayla gönderir; bağlantı kesilirse alınan bayttan devam eder.
  const parcaliYol = (id: string) => join(depo.kok, 'gecici', `parcali-${id}`);
  const parcali = async (kullanici: string, id: string) => UUID.test(id) ? (await b.db.query(`SELECT * FROM parcali_yukleme WHERE kimlik = $1 AND kullanici_ref = $2 AND tamamlanma_zamani IS NULL`, [id, kullanici])).rows[0] : undefined;
  s.post('/belge/parcali', oturumlu, async (i, y) => {
    const g = (i.body ?? {}) as { dosya?: string; boyut?: number }; const boyut = Number(g.boyut);
    if (!g.dosya?.trim() || !Number.isInteger(boyut) || boyut < 1) return y.code(400).send({ hata: 'Dosya adı ve boyutu zorunludur.' });
    const uzanti = g.dosya.includes('.') ? g.dosya.split('.').pop()!.toLowerCase() : '';
    const sinir = (await b.db.query(`SELECT azami_bayt FROM dosya_siniri WHERE $1 = ANY(uzantilar)`, [uzanti])).rows[0];
    if (!sinir) return y.code(400).send({ hata: 'Bu dosya türü yüklenemez.' });
    if (boyut > Number(sinir.azami_bayt)) return y.code(413).send({ hata: 'Dosya, bu tür için izin verilen boyutu aşmaktadır.' });
    for (const x of (await b.db.query(`DELETE FROM parcali_yukleme WHERE tamamlanma_zamani IS NULL AND coalesce(son_parca_zamani, olusturma_zamani) < now() - interval '24 hours' RETURNING kimlik`)).rows) rmSync(parcaliYol(x.kimlik), { force: true });
    // Parçalı yükleme yalnız kullanıcının kendi baytlarını geçici tutar; belgeye dönüşürken /belge/yukle grup ve kayıt yetkisini uygular. Açık yükleme sayısı sınırlıdır.
    if ((await b.db.query(`SELECT count(*)::int n FROM parcali_yukleme WHERE kullanici_ref = $1 AND tamamlanma_zamani IS NULL`, [i.oturum!.kullanici])).rows[0].n >= 5) return y.code(429).send({ hata: 'Tamamlanmamış en çok 5 yükleme olabilir; önce bunları tamamlayınız.' });
    const r = (await b.db.query(`INSERT INTO parcali_yukleme (kullanici_ref, dosya_adi, toplam_bayt) VALUES ($1,$2,$3) RETURNING kimlik`, [i.oturum!.kullanici, g.dosya.trim(), boyut])).rows[0];
    writeFileSync(parcaliYol(r.kimlik), Buffer.alloc(0));
    return { kimlik: r.kimlik, alinan: 0, parca: PARCA };
  });
  s.get('/belge/parcali/:id', oturumlu, async (i, y) => {
    const p = await parcali(i.oturum!.kullanici, (i.params as { id: string }).id); if (!p) return y.code(404).send({ hata: 'Yükleme bulunamadı.' });
    return { alinan: Number(p.alinan_bayt), toplam: Number(p.toplam_bayt) };
  });
  s.post('/belge/parcali/:id/parca', { ...oturumlu, bodyLimit: PARCA + 1024 }, async (i, y) => {
    const akis = i.body as Readable; const p = await parcali(i.oturum!.kullanici, (i.params as { id: string }).id);
    if (!p) { akis?.resume?.(); return y.code(404).send({ hata: 'Yükleme bulunamadı.' }); }
    const alinan = Number(p.alinan_bayt); const toplam = Number(p.toplam_bayt);
    if (Number((i.query as { ofset?: string }).ofset) !== alinan) { akis?.resume?.(); return y.code(409).send({ hata: 'Parça sırası uyuşmuyor; alınan bayttan devam ediniz.', alinan }); }
    const parcalar: Buffer[] = []; let n = 0;
    for await (const x of akis as AsyncIterable<Buffer>) { n += x.length; if (n > PARCA || alinan + n > toplam) return y.code(413).send({ hata: 'Parça boyutu sınırı aşıldı.', alinan }); parcalar.push(x); }
    // Önceki kesik denemeden kalan fazlalık kesilir; dosya her zaman alınan bayt kadardır.
    // DNT-35: zaman aşımından sonra yinelenen aynı parça, ilki sürerken dosyaya ikinci kez eklenmez; yazım satır kilidi altında ve ofset yeniden denetlenerek yapılır.
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const g = (await c.query(`SELECT alinan_bayt FROM parcali_yukleme WHERE kimlik = $1 AND tamamlanma_zamani IS NULL FOR UPDATE`, [p.kimlik])).rows[0];
      if (!g || Number(g.alinan_bayt) !== alinan) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Parça sırası uyuşmuyor; alınan bayttan devam ediniz.', alinan: g ? Number(g.alinan_bayt) : alinan }); }
      const yol = parcaliYol(p.kimlik); truncateSync(yol, alinan); appendFileSync(yol, Buffer.concat(parcalar));
      await c.query(`UPDATE parcali_yukleme SET alinan_bayt = $2, son_parca_zamani = now() WHERE kimlik = $1`, [p.kimlik, alinan + n]);
      await c.query('COMMIT');
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
    return { alinan: alinan + n, toplam };
  });

  // YG-602, YG-1269, YG-1270: tür, boyut, içerik ve virüs denetimi; özgün dosya özetiyle saklanır. YG-592: aynı adla yükleme yeni sürüm açar.
  s.post('/belge/yukle', { ...oturumlu, bodyLimit: Number.MAX_SAFE_INTEGER }, async (i, y) => {
    const o = i.oturum!; let akis = i.body as Readable;
    const q = i.query as Record<string, string | undefined>;
    const red = (kod: number, hata: string) => { akis?.resume?.(); return y.code(kod).send({ hata }); };
    // YG-1440: yat sahibi belge yüklemez; belgeleri Dosya Sorumlusu girer, onarım kanıtını firma portalı yükler.
    // YG-1562: tek istisna, hasar bildirimine en fazla 5 fotoğraf.
    const bildirimFoto = q.bagTuru === 'Talep'; // YG-1562, YG-017: ihbara yalnız fotoğraf, en çok 5
    // YG-1570: Sigorta Eksperi görevli olduğu dosyaya yalnız ekspertiz raporunu (isteğe bağlı) yükler.
    const eksperRaporu = o.grup === 'Sigorta Şirketi / Eksper' && q.bagTuru === 'Dosya' && q.tur === 'Ekspertiz Raporu' && await (await import('./eksper.js')).eksperDosyasi(b.db, o.kullanici, q.bagKimligi ?? '');
    // OND-01/02 (29.12.2026): yat sahibi yetkilisi kendi yetki belgesini (bag: Yat Yetkilisi = kendisi), broker/acente/kaptan taraf olduğu dosyaya yetki belgesini yükler.
    const yetkiliBelgesi = q.bagTuru === 'Yat Yetkilisi' && q.bagKimligi === o.kullanici && Boolean((await b.db.query(`SELECT 1 FROM yat_yetkilisi_kaydi WHERE kullanici_ref = $1`, [o.kullanici])).rowCount);
    const brokerBelgesi = o.grup === 'Broker, Acente, Yat Brokeri, Kaptan' && q.bagTuru === 'Dosya' && UUID.test(q.bagKimligi ?? '') && Boolean((await b.db.query(`SELECT 1 FROM dosya_tarafi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND aktif`, [q.bagKimligi, o.kullanici])).rowCount);
    if ((yetkiliBelgesi || brokerBelgesi) && !/yetki/i.test(q.tur ?? '')) return red(400, 'Bu alana yalnız yetki belgesi yüklenir.');
    if (bildirimFoto) {
      if (!['jpg', 'jpeg', 'png', 'heic'].includes((q.dosya ?? '').split('.').pop()?.toLowerCase() ?? '')) return red(400, 'Yalnız fotoğraf eklenebilir.');
      if ((await b.db.query(`SELECT count(*)::int n FROM belge WHERE bag_turu = 'Talep' AND bag_kimligi = $1`, [q.bagKimligi])).rows[0].n >= 5) return red(409, 'En fazla 5 fotoğraf ekleyebilirsiniz.');
    } else if (!eksperRaporu && !yetkiliBelgesi && !brokerBelgesi && o.grup !== 'LGM İç Rolü' && o.grup !== 'İş Birliği Firması' && o.grup !== 'Tedarikçi' && !o.grup.startsWith('Tesis Yetkilisi')) return red(403, 'Belgeleriniz Dosya Sorumlunuz tarafından sisteme eklenir.');
    // YG-496: parçalı yüklemesi tamamlanan dosya aynı denetimlerden geçer.
    const pk = q.parcali ? await parcali(o.kullanici, q.parcali) : undefined;
    if (q.parcali) {
      if (!pk) return red(404, 'Yükleme bulunamadı.');
      if (Number(pk.alinan_bayt) !== Number(pk.toplam_bayt)) return red(409, 'Dosyanın tamamı henüz alınmadı.');
      akis?.resume?.(); akis = createReadStream(parcaliYol(pk.kimlik));
    }
    if (!akis || typeof akis.resume !== 'function') return y.code(400).send({ hata: 'Dosya gönderilmedi.' });
    const { ad, tur, bagTuru, bagKimligi, kaynak, sinif, gerekce, dosya } = q; let { kaynakKisi, belgeTarihi } = q;
    if (!ad?.trim() || !tur?.trim() || !dosya?.trim()) return red(400, 'Belge adı, türü ve dosya zorunludur.');
    if (!bagTuru || !bagKimligi) return red(400, 'Belgenin bağlanacağı kayıt seçilmelidir.');
    if (!kaynak || !KANAL.includes(kaynak)) return red(400, 'Kaynak kanalı seçilmelidir.');
    const kanalDiger = kaynak === 'Diğer' ? (q.kanalDiger ?? '').trim().slice(0, 80) : '';
    if (kaynak === 'Diğer' && !kanalDiger) return red(400, 'Diğer seçildiğinde kanalın adını yazınız (Diğer Kanal).');
    if (sinif && !SINIF.includes(sinif)) return red(400, 'Geçersiz bilgi sınıfı.');
    const bag = BAGLAR.get(bagTuru);
    const durum = eksperRaporu ? 'tamam' : bag ? await bag(b.db, o.kullanici, bagKimligi, 'yukle') : 'yok';
    if (durum === 'yok') return red(400, 'Bağlanacak kayıt bulunamadı.');
    if (durum === 'yetkisiz') return red(403, 'Bu kayda belge ekleme yetkiniz yok.');
    // TST2-03: cihazdan yüklenen fotoğrafta (paylaşımdan veya portaldan) kaynak kişi yükleyen kişi, belge tarihi bugündür; yükleme ekranları bu alanları sormaz.
    if (['jpg', 'jpeg', 'png', 'heic'].includes((dosya ?? '').split('.').pop()?.toLowerCase() ?? '')) {
      if (!kaynakKisi?.trim()) kaynakKisi = (await b.db.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.ad_soyad ?? undefined;
      if (!belgeTarihi?.trim()) belgeTarihi = istanbulBugun();
    }
    { const ke = await kuralEksigi(b.db, tur.trim(), { belge_tarihi: belgeTarihi, kaynak_kisi: kaynakKisi }); if (ke) return red(400, ke); } // YG-603, YG-605
    // YG-606 (PKT-1): belge iş paketine (iş emri) ve üreten kuruluşa bağlanır. İş emrine yüklenen belge o iş emrine; dosyaya yüklenende iş emri isteğe bağlıdır.
    // Dış kullanıcının yüklediği belgenin üreteni kendi kuruluşudur; LGM personeli dosyadaki iş emri firmalarından birini üreten olarak seçebilir, seçmezse üreten LGM'dir.
    let isEmriRef: string | null = bagTuru === 'İş Emri' && UUID.test(bagKimligi) ? bagKimligi : null;
    if (q.isEmri) {
      if (bagTuru !== 'Dosya' || !UUID.test(q.isEmri) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND dosya_ref::text = $2 AND statu NOT IN ('İptal', 'Yerine Geçti')`, [q.isEmri, bagKimligi])).rowCount) return red(400, 'İş emri bu dosyada bulunamadı veya geçerli değildir.');
      isEmriRef = q.isEmri;
    }
    let uretenRef: string | null = null;
    if (o.grup !== 'LGM İç Rolü') uretenRef = (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 ORDER BY kurulus_ref LIMIT 1`, [o.kullanici])).rows[0]?.kurulus_ref ?? null;
    else if (q.ureten) {
      const dosyaKimligi = bagTuru === 'Dosya' ? bagKimligi : isEmriRef ? (await b.db.query(`SELECT dosya_ref::text FROM is_emri WHERE kimlik = $1`, [isEmriRef])).rows[0]?.dosya_ref : null;
      if (!UUID.test(q.ureten) || !dosyaKimligi || !(await b.db.query(`SELECT 1 FROM is_emri WHERE kurulus_ref = $1 AND dosya_ref::text = $2`, [q.ureten, dosyaKimligi])).rowCount) return red(400, 'Üreten kuruluş bu dosyanın iş emri firmalarından seçilmelidir.');
      uretenRef = q.ureten;
    }
    const uzanti = dosya.includes('.') ? dosya.split('.').pop()!.toLowerCase() : '';
    const sinir = (await b.db.query(`SELECT azami_bayt FROM dosya_siniri WHERE $1 = ANY(uzantilar)`, [uzanti])).rows[0];
    if (!sinir) return red(400, 'Bu dosya türü yüklenemez.');
    let al;
    try { al = await depo.al(akis, Number(sinir.azami_bayt)); if (pk) { await b.db.query(`UPDATE parcali_yukleme SET tamamlanma_zamani = now() WHERE kimlik = $1`, [pk.kimlik]); rmSync(parcaliYol(pk.kimlik), { force: true }); } } catch (e) {
      if (e instanceof BoyutAsimi) return red(413, 'Dosya, bu tür için izin verilen boyutu aşmaktadır.');
      throw e;
    }
    const ic = icerikHatasi(uzanti, basiniOku(al.yol));
    if (ic) { depo.vazgec(al.yol); return y.code(400).send({ hata: ic }); }
    // YG-602: tarayıcıya ulaşılamazsa dosya karantinaya alınır ve taranana kadar kullanılamaz.
    let temiz: boolean | null; try { temiz = await tarayici.temizMi(al.yol); } catch { temiz = null; }
    const karantina = temiz === null && sinif !== 'Kritik';
    if (temiz === null && !karantina) { depo.vazgec(al.yol); return y.code(503).send({ hata: 'Zararlı içerik taraması şu an yapılamıyor; Kritik belgeyi daha sonra yükleyiniz.' }); }
    if (temiz === false) {
      depo.vazgec(al.yol);
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Zararlı Dosya Engellendi', nesneKimligi: dosya, sonuc: 'Başarısız', adres: i.ip, iliski: i.id });
      return y.code(422).send({ hata: 'Dosyada zararlı içerik bulundu; yüklenmedi.' });
    }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      // Aynı kayda aynı adla eşzamanlı yükleme sıraya girer; sürüm numarası çakışmaz.
      await c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`belge:${bagTuru}:${bagKimligi}:${ad.trim().toLocaleLowerCase('tr-TR')}`]);
      let e = (await c.query(`SELECT kimlik FROM belge WHERE bag_turu = $1 AND bag_kimligi = $2 AND lower(ad) = lower($3)`, [bagTuru, bagKimligi, ad.trim()])).rows[0];
      let no = 1; let adSon = ad.trim();
      // TST2-03 (CEO, TST2-F A): fotoğraf (jpg, jpeg, png, heic) her zaman yeni belgedir. Aynı kayıtta aynı ad varsa "ad (2).jpg", "ad (3).jpg" diye adlandırılır;
      // aynı içerik (aynı özet) yine 409 "zaten kayıtlı" döner. Diğer dosyalarda sürüm ve gerekçe kuralı sürer.
      if (e && ['jpg', 'jpeg', 'png', 'heic'].includes(uzanti) && !gerekce?.trim()) {
        const ayniFoto = (await c.query(`SELECT b.kimlik, s.surum_no FROM belge b JOIN belge_surum s ON s.belge_ref = b.kimlik WHERE b.bag_turu = $1 AND b.bag_kimligi = $2 AND s.ozet_sha256 = $3 LIMIT 1`, [bagTuru, bagKimligi, al.ozet])).rows[0];
        if (ayniFoto) { await c.query('ROLLBACK'); depo.vazgec(al.yol); return y.code(409).send({ hata: 'Bu fotoğraf zaten kayıtlıdır.', belge: ayniFoto.kimlik, mevcut: true }); }
        const m = /^(.*?)(\.[^.]+)?$/.exec(adSon)!; const kok = m[1] || adSon; const uz = m[2] ?? '';
        let n = 2; while ((await c.query(`SELECT 1 FROM belge WHERE bag_turu = $1 AND bag_kimligi = $2 AND lower(ad) = lower($3)`, [bagTuru, bagKimligi, `${kok} (${n})${uz}`])).rowCount) n++;
        adSon = `${kok} (${n})${uz}`; e = undefined;
      }
      if (e) {
        const onceki = (await c.query(`SELECT surum_no, ozet_sha256 FROM belge_surum WHERE belge_ref = $1 ORDER BY surum_no DESC`, [e.kimlik])).rows;
        const ayni = onceki.find((x) => x.ozet_sha256 === al.ozet);
        if (ayni) { await c.query('ROLLBACK'); depo.vazgec(al.yol); return y.code(409).send({ hata: `Bu dosya zaten ${ayni.surum_no}. sürüm olarak kayıtlıdır.`, belge: e.kimlik, mevcut: true }); } // TST-08: istemci var olan belgeyi seçer
        if (!gerekce?.trim()) { await c.query('ROLLBACK'); depo.vazgec(al.yol); return y.code(400).send({ hata: 'Yeni sürüm için değişiklik gerekçesi zorunludur.' }); }
        no = onceki[0].surum_no + 1;
      } else {
        e = (await c.query(`INSERT INTO belge (ad, belge_turu, bilgi_sinifi, bag_turu, bag_kimligi, kaynak_kanali, kaynak_kisi, belge_tarihi, olusturan_ref, is_emri_ref, ureten_kurulus_ref, kaynak_kanali_diger) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING kimlik`,
          [adSon, tur.trim(), sinif ?? 'Gizli', bagTuru, bagKimligi, kaynak, kaynakKisi?.trim() || null, belgeTarihi || null, o.kullanici, isEmriRef, uretenRef, kanalDiger || null])).rows[0];
      }
      const anahtar = sinif === 'Kritik' ? depo.yerlestirKritik(al.yol, al.ozet) : depo.yerlestir(al.yol, al.ozet); // DEP-1a
      // YG-1271: uygulama içi kamerayla çekilen fotoğrafta çekim zamanı sunucu saatiyle, konum cihazdan yazılır; sonradan değiştirilemez.
      const kamera = q.kamera === '1' && ['jpg', 'jpeg', 'png', 'heic'].includes(uzanti);
      const enlem = kamera && q.enlem !== undefined && Math.abs(Number(q.enlem)) <= 90 ? Number(q.enlem) : null; const boylam = kamera && q.boylam !== undefined && Math.abs(Number(q.boylam)) <= 180 ? Number(q.boylam) : null;
      const r = (await c.query(`INSERT INTO belge_surum (belge_ref, surum_no, dosya_adi, uzanti, boyut, ozet_sha256, depo_anahtari, tarama_kaynagi, degisiklik_gerekcesi, yukleyen_ref, durum, kamera_cekimi, cekim_zamani, cekim_enlem, cekim_boylam) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, $11, $12, CASE WHEN $12 THEN now() END, $13, $14) RETURNING kimlik`,
        [e.kimlik, no, dosya.trim(), uzanti, al.boyut, al.ozet, anahtar, karantina ? 'Bekliyor' : tarayici.ad, gerekce?.trim() || null, o.kullanici, karantina ? 'Karantina' : 'Taslak', kamera, enlem, boylam])).rows[0];
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge Yüklendi', nesneTuru: 'belge', nesneKimligi: e.kimlik, yeni: { surum: no, ozet: al.ozet, boyut: al.boyut }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      // YG-156: onaydaki önceki sürümün onayı yeni içeriğe taşınmaz; düşer ve makama bildirilir. Yeni sürüm ayrıca onaya gönderilir.
      let onayDustu = false;
      if (no > 1) for (const x of (await c.query(`SELECT s.kimlik, s.surum_no, k.kimlik kart, k.zincir[k.kademe + 1] makam FROM belge_surum s JOIN is_karti k ON k.kimlik = s.is_karti_ref WHERE s.belge_ref = $1 AND s.durum = 'İncelemede' AND k.durum IN ('Bekliyor', 'İade Edildi')`, [e.kimlik])).rows) {
        await c.query(`UPDATE belge_surum SET durum = 'İptal' WHERE kimlik = $1`, [x.kimlik]);
        await kartlariKapat(c, { kimlik: x.kart }, 'Geri Çekildi');
        const { rolSahipleri } = await import('./makam.js');
        await (await import('./bildirim.js')).bildir(c, { olay: `onay-dustu:${x.kart}`, kullanicilar: x.makam ? await rolSahipleri(c, x.makam) : [], baslik: `Onay Düştü: ${ad.trim()} ${x.surum_no}. sürüm`, ozet: `Belgenin ${no}. sürümü yüklendi; önceki sürüm için onay gerekmez. Yeni sürüm onaya gönderildiğinde listenize düşer.`, isRef: x.kart });
        onayDustu = true;
      }
      if (eksperRaporu) { // YG-1570: ekspertiz raporu Dosya Sorumlusuna bildirilir; tutarlar eksper karşılaştırmasına Dosya Sorumlusunca girilir (YG-203).
        const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik::text = $1`, [bagKimligi])).rows[0];
        if (d?.dosya_sorumlusu_ref) await (await import('./bildirim.js')).bildir(c, { olay: `ekspertiz-raporu:${r.kimlik}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Ekspertiz Raporu Yüklendi`, ozet: `${ad.trim()} · ${no}. sürüm`, eposta: true });
      }
      if (bagTuru === 'Dosya') await (await import('./portal.js')).ruhsatKimlikGoreviniKapat(c, bagKimligi); // F2b: ruhsat ve kimlik yüklenince görev kapanır
      // YG-1656: acil talebe eklenen fotoğraf nöbetçiye (ilk sorumlu ve dosya sorumlusu) anında Kritik bildirimle gider.
      if (bildirimFoto) {
        const tl = (await c.query(`SELECT t.talep_no, t.acil_durum, t.ilk_sorumlu_ref, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM talep t LEFT JOIN dosya d ON d.talep_ref = t.kimlik WHERE t.kimlik::text = $1`, [bagKimligi])).rows[0];
        if (tl?.acil_durum) await (await import('./bildirim.js')).bildir(c, { olay: `acil-foto:${r.kimlik}`, kullanicilar: [tl.ilk_sorumlu_ref, tl.dosya_sorumlusu_ref].filter((x): x is string => Boolean(x) && x !== o.kullanici), baslik: `Acil İhbara Fotoğraf Eklendi: ${tl.dosya_no ?? tl.talep_no}`, ozet: dosya.trim(), oncelik: 'Kritik', acil: true });
      }
      await c.query('COMMIT');
      return { belge: e.kimlik, surum: no, surumKimligi: r.kimlik, ...(onayDustu ? { onayDustu: true, uyari: 'Önceki sürümün onayı düştü; yeni sürümü onaya gönderiniz.' } : {}), ...(karantina ? { karantina: true, uyari: 'Dosya karantinaya alındı; tarama tamamlanınca kullanılabilir.' } : {}) };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); depo.vazgec(al.yol); throw x; } finally { c.release(); }
  });

  // YG-591, YG-593, YG-598: varsayılan görünüm güncel sürüm; geçmiş ve gerekçeler yalnız LGM personeline.
  s.get('/belge', oturumlu, async (i, y) => {
    const o = i.oturum!; const { bagTuru, bagKimligi } = i.query as { bagTuru?: string; bagKimligi?: string };
    const bag = bagTuru ? BAGLAR.get(bagTuru) : null;
    if (!bag || !bagKimligi || (await bag(b.db, o.kullanici, bagKimligi)) !== 'tamam') return yok(y);
    const lgm = o.grup === 'LGM İç Rolü';
    const { rows } = await b.db.query(
      `SELECT e.kimlik, e.ad, e.belge_turu, e.bilgi_sinifi, e.kaynak_kanali, e.belge_tarihi, e.olusturan_ref = $3 AS benim, e.hassas_icerik, e.maskeli_kaynak_ref,
              (SELECT is_emri_no FROM is_emri WHERE kimlik = e.is_emri_ref) AS is_emri_no, coalesce((SELECT ticari_unvan FROM kurulus WHERE kimlik = e.ureten_kurulus_ref), 'LGM') AS ureten,
              CASE e.bilgi_sinifi WHEN 'Kritik' THEN 'Erişim Grubu' WHEN 'Kurumsal' THEN 'Yalnız LGM' WHEN 'Kamuya Açık' THEN 'Herkese Açık' ELSE 'Dosya Tarafları' END AS paylasim,
              coalesce(json_agg(json_build_object('no', s.surum_no, 'kapsam', s.yururluk_kapsami, 'gecis', s.gecis_kurali, 'dosya', s.dosya_adi, 'boyut', s.boyut, 'durum', s.durum, 'yukleme', s.yukleme_zamani, 'yururluk', s.yururluk_tarihi, 'gerekce', CASE WHEN $4 THEN s.degisiklik_gerekcesi END) ORDER BY s.surum_no DESC), '[]') AS surumler
         FROM belge e JOIN belge_surum s ON s.belge_ref = e.kimlik
        WHERE e.bag_turu = $1 AND e.bag_kimligi = $2 AND (e.bilgi_sinifi <> 'Kritik' OR e.olusturan_ref = $3) AND ($4 OR e.olusturan_ref = $3 OR s.durum = 'Yürürlükte')
          AND ($4 OR e.olusturan_ref = $3 OR (e.bilgi_sinifi <> 'Kurumsal' AND NOT e.belge_turu = ANY($5)))
          AND ($4 OR NOT e.hassas_icerik) -- YG-1165: hassas özgün dış kullanıcıya görünmez
        GROUP BY e.kimlik ORDER BY e.olusturma_zamani DESC`, [bagTuru, bagKimligi, o.kullanici, lgm, disKapaliTurler(o.grup)]);
    return rows;
  });

  s.get('/belge/:id/surum/:no/indir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, no } = i.params as { id: string; no: string };
    const a = await erisim(o.kullanici, o.grup, id);
    if (!a) return yok(y);
    if (await (await import('./ses_kaydi.js')).sesKaydiBelgesi(b.db, id)) return yok(y); // YG-1511: ses kaydı yalnız yetkili dinleme yolundan açılır
    const r = (await b.db.query(`SELECT dosya_adi, depo_anahtari, boyut, durum FROM belge_surum WHERE belge_ref = $1 AND surum_no = $2`, [id, Number(no) || 0])).rows[0];
    if (!r || (!a.tum && r.durum !== 'Yürürlükte') || ['Karantina', 'İptal'].includes(r.durum)) return yok(y); // YG-602
    if ((await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND imha_zamani IS NOT NULL`, [id])).rowCount) return yok(y); // YG-1233
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge İndirildi', nesneTuru: 'belge', nesneKimligi: id, yeni: { surum: Number(no), bilgiSinifi: a.e.bilgi_sinifi /* YG-1176: indirme izi sınıfıyla */ }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; ${dosyaAdi(r.dosya_adi)}`).header('x-content-type-options', 'nosniff').send(depo.bagla(r.depo_anahtari));
  });

  /**
   * YG-602, YG-1270: ön izleme. Görsel ve PDF tarayıcıda açılır; ön izleme özgün dosyanın kendisinden akar, ayrı ve dönüştürülmüş kopya üretilmez,
   * özgün içerik bütünlük değeriyle (SHA-256) saklı kalır ve yanıtta bildirilir. Karantinadaki dosya açılmaz.
   */
  const ONIZLEME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8' };
  s.get('/belge/:id/surum/:no/onizleme', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, no } = i.params as { id: string; no: string };
    const a = await erisim(o.kullanici, o.grup, id);
    if (!a || await (await import('./ses_kaydi.js')).sesKaydiBelgesi(b.db, id)) return yok(y);
    const r = (await b.db.query(`SELECT dosya_adi, uzanti, depo_anahtari, ozet_sha256, durum FROM belge_surum WHERE belge_ref = $1 AND surum_no = $2`, [id, Number(no) || 0])).rows[0];
    if (!r || (!a.tum && r.durum !== 'Yürürlükte') || ['Karantina', 'İptal'].includes(r.durum)) return yok(y);
    if ((await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND imha_zamani IS NOT NULL`, [id])).rowCount) return yok(y);
    const tip = ONIZLEME[String(r.uzanti).toLowerCase()]; if (!tip) return y.code(415).send({ hata: 'Bu dosya türü ön izlenemez; indirerek açınız.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge Ön İzlendi', nesneTuru: 'belge', nesneKimligi: id, yeni: { surum: Number(no), bilgiSinifi: a.e.bilgi_sinifi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', tip).header('content-disposition', `inline; ${dosyaAdi(r.dosya_adi)}`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox")
      .header('x-yatonet-ozet', r.ozet_sha256).send(depo.bagla(r.depo_anahtari));
  });

  // YG-594, YG-597: Taslak → İncelemede; onay kart motorundan geçer.
  s.post('/belge/:id/surum/:no/onaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, no } = i.params as { id: string; no: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id)) return yok(y);
    const { yururluk, kapsam, gecis } = (i.body ?? {}) as { yururluk?: string; kapsam?: string; gecis?: string };
    if (yururluk && !/^\d{4}-\d{2}-\d{2}$/.test(yururluk)) return y.code(400).send({ hata: 'Geçersiz yürürlük tarihi.' });
    // YG-597: ileri tarihli sürümde kapsam ve geçiş kuralı zorunludur.
    const ileri = Boolean(yururluk && yururluk > new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10));
    if (ileri && !['Yürürlükten sonra açılan kayıtlar', 'Açık kayıtlar dahil'].includes(kapsam ?? '')) return y.code(400).send({ hata: 'İleri tarihli sürümde kapsamı seçiniz: yürürlükten sonra açılan kayıtlar veya açık kayıtlar dahil.' });
    if (ileri && !gecis?.trim()) return y.code(400).send({ hata: 'İleri tarihli sürümde geçiş kuralını yazınız (doldurulmuş kayıtlar geriye dönük değişmez; açık işe ek kontrol veya geçiş formuyla uygulanır).' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = (await c.query(`SELECT s.kimlik, s.durum, s.yukleyen_ref, e.ad FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE s.belge_ref = $1 AND s.surum_no = $2 FOR UPDATE OF s`, [id, Number(no) || 0])).rows[0];
      if (!r || r.yukleyen_ref !== o.kullanici) { await c.query('ROLLBACK'); return yok(y); }
      if (r.durum !== 'Taslak') { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu sürüm onaya uygun durumda değildir.' }); }
      const rol = (await kullaniciRolleri(b.db, o.kullanici))[0];
      if (!rol) { await c.query('ROLLBACK'); return y.code(403).send({ hata: 'Aktif rolünüz bulunmamaktadır.' }); }
      const kart = await kartAc(c, { tur: 'Belge Onayı', baslik: `Belge Onayı · ${r.ad}`, ozet: `${no}. sürüm${yururluk ? ` · Yürürlük: ${yururluk.split('-').reverse().join('.')}` : ''}${ileri ? ` · Kapsam: ${kapsam} · Geçiş: ${gecis!.trim()}` : ''}`, hazirlayan: o.kullanici, zincir: [await onayMakami(c, rol.kimlik)], nesneTuru: 'belge_surum', nesneKimligi: r.kimlik });
      await c.query(`UPDATE belge_surum SET durum = 'İncelemede', yururluk_tarihi = $2, is_karti_ref = $3, yururluk_kapsami = $4, gecis_kurali = $5 WHERE kimlik = $1`, [r.kimlik, yururluk ?? null, kart, ileri ? kapsam : null, ileri ? gecis!.trim() : null]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge Onaya Gönderildi', nesneTuru: 'belge', nesneKimligi: id, yeni: { surum: Number(no) }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kart };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });

  // YG-691: M7 doğrulaması. Giriş istemez; yalnız kimlik bilgisi döner, içerik dönmez.
  s.get('/dogrula/:kod', async (i, y) => {
    const kod = (i.params as { kod: string }).kod.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(kod)) return y.code(404).send({ hata: 'Bu kodla kayıtlı belge bulunamadı.' });
    const r = (await b.db.query(`SELECT e.ad, s.surum_no, s.durum, s.onay_zamani, s.ozet_sha256 FROM belge_surum s JOIN belge e ON e.kimlik = s.belge_ref WHERE s.dogrulama_kodu = $1`, [kod])).rows[0];
    if (!r) return y.code(404).send({ hata: 'Bu kodla kayıtlı belge bulunamadı.' });
    return { ad: r.ad, surum: r.surum_no, durum: r.durum, onayZamani: r.onay_zamani, ozet: r.ozet_sha256 };
  });

  // YG-611: alıcısı, süresi (varsayılan 7, en çok 30 gün) ve izni belli bağlantı. Güvenliğiniz için Kritik belgeler bağlantıyla paylaşılmıyor.
  s.post('/belge/:id/surum/:no/paylas', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id, no } = i.params as { id: string; no: string };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    const a = await erisim(o.kullanici, o.grup, id);
    if (!a) return yok(y);
    if (a.e.bilgi_sinifi === 'Kritik') return y.code(403).send({ hata: paylasimHatasi('Kritik', 1, 'Görüntüle')! }); // YG-1176: POLITIKA
    if (a.e.bag_turu === 'Dosya' && (await b.db.query(`SELECT 1 FROM dosya WHERE kimlik::text = $1 AND arsiv_zamani IS NOT NULL`, [a.e.bag_kimligi])).rowCount) return y.code(403).send({ hata: 'Arşivdeki dosyanın belgesi güvenliğiniz için dışarıyla paylaşılmamaktadır.' }); // YG-1236
    const { alici, gun = 7, izin = 'Görüntüle' } = (i.body ?? {}) as { alici?: string; gun?: number; izin?: string };
    if (!alici || !epostaGecerli(alici)) return y.code(400).send({ hata: 'Alıcı e-posta adresi zorunludur.' });
    if (!Number.isInteger(gun) || gun < 1 || gun > 30) return y.code(400).send({ hata: 'Bağlantı süresi 1 ile 30 gün arasında olmalıdır.' });
    if (izin !== 'Görüntüle' && izin !== 'İndir') return y.code(400).send({ hata: 'Geçersiz izin.' });
    const ph = paylasimHatasi(a.e.bilgi_sinifi, gun, izin); if (ph) return y.code(400).send({ hata: ph }); // YG-1176: sınıfın paylaşım süresi ve izni
    const s2 = (await b.db.query(`SELECT kimlik FROM belge_surum WHERE belge_ref = $1 AND surum_no = $2`, [id, Number(no) || 0])).rows[0];
    if (!s2) return yok(y);
    // K-241: sigorta adresine bağlantı ancak son gönderenin ikili teyidinden sonra üretilir.
    const sg = await sigortaAdresi(b.db, alici);
    // YG-451: sigorta hasar dosya numarası girilmeden sigortaya belge veya rapor paylaşılmaz; önce numara girilir.
    if (sg && !(await b.db.query(`SELECT 1 FROM dosya_sigorta_kaydi WHERE dosya_ref = $1 AND sigorta_hasar_dosya_no IS NOT NULL`, [sg.dosya])).rowCount) return y.code(409).send({ hata: 'Sigorta hasar dosya numarasını girdikten sonra paylaşım yapılır; numarayı dosya ayrıntısından girmenizi rica ederiz.' });
    if (sg) return { gonderim: await sigortayaHazirla(b.db, { dosya: sg.dosya, tur: 'Belge Paylaşımı', nesne: `${s2.kimlik}:${alici.toLowerCase()}`, alici: null, konu: `${a.e.ad} · ${alici}`, sorumlu: o.kullanici, veri: { surum: s2.kimlik, belge: id, alici, izin, gun } }), durum: 'Teyit Bekliyor' };
    { const he = await (await import('./yetki_ek.js')).hasarPaylasimEngeli(b.db, a.e.bag_turu, a.e.bag_kimligi, alici); if (he) return y.code(409).send({ hata: he }); }
    const belirtec = rastgeleBelirtec();
    const r = (await b.db.query(`INSERT INTO paylasim_baglantisi (surum_ref, belirtec_ozeti, alici_eposta, izin, son_gecerlilik, olusturan_ref) VALUES ($1,$2,lower($3 COLLATE "C"),$4,now() + make_interval(days => $5),$6) RETURNING kimlik, son_gecerlilik`, [s2.kimlik, ozet(belirtec), alici, izin, gun, o.kullanici])).rows[0];
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Belge Paylaşıldı', nesneTuru: 'belge', nesneKimligi: id, yeni: { alici, gun, izin }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.kimlik, baglanti: `${b.webAdresi}/#paylasim=${belirtec}`, sonGecerlilik: r.son_gecerlilik };
  });
  s.post('/paylasim/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const r = await b.db.query(`UPDATE paylasim_baglantisi SET iptal_zamani = now() WHERE kimlik = $1 AND olusturan_ref = $2 AND iptal_zamani IS NULL`, [id, o.kullanici]);
    if (!r.rowCount) return yok(y);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Paylaşım İptal Edildi', nesneTuru: 'paylasim', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  const GECERSIZ = 'Bu bağlantı geçersiz veya süresi dolmuştur.';
  const baglantiBul = async (belirtec: unknown) => (await b.db.query(
    `SELECT p.*, e.ad, e.kimlik AS belge, s.dosya_adi, s.depo_anahtari FROM paylasim_baglantisi p JOIN belge_surum s ON s.kimlik = p.surum_ref JOIN belge e ON e.kimlik = s.belge_ref
      WHERE p.belirtec_ozeti = $1 AND p.iptal_zamani IS NULL AND p.son_gecerlilik > now()
        AND e.imha_zamani IS NULL AND e.bilgi_sinifi <> 'Kritik' AND s.durum NOT IN ('Karantina', 'İptal')`, [ozet(String(belirtec ?? ''))])).rows[0]; // DNT-35: paylaşımdan sonra imha edilen, karantinaya alınan veya Kritik sınıfa geçen belge bağlantıyla açılmaz
  // Bağlantı anonim açılmaz: kayıtlı alıcıya tek kullanımlık kod gider.
  // DNT-164: yeni kod istemek yanlış deneme sayacını sıfırlamaz; sınır bağlantının ömrü boyunca toplamdır (kod yenileyerek sınırsız deneme önlendi).
  s.post('/paylasim/kod', async (i, y) => {
    const { belirtec } = (i.body ?? {}) as { belirtec?: string };
    const p = await baglantiBul(belirtec);
    if (!p) return y.code(410).send({ hata: GECERSIZ });
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const t = await b.db.query(`UPDATE paylasim_baglantisi SET kod_ozeti = $2, kod_bitis = now() + make_interval(mins => $3::int) WHERE kimlik = $1 AND iptal_zamani IS NULL AND (kod_bitis IS NULL OR kod_bitis < now() + make_interval(mins => $3::int - 1))`, [p.kimlik, ozet(kod), PAYLASIM_KOD_DK]);
    if (t.rowCount) { const ke = await import('./kod_eposta.js'); const e = await ke.kodEpostasi(b.db, { kod, uslup: 'musteri', amac: 'belge', gecerlilikDk: PAYLASIM_KOD_DK }); await b.eposta.gonder(p.alici_eposta, e.metin, undefined, e.konu); } // KOD-2: paylaşım alıcısı dış taraftır; en nazik dil
    const [ad, alan] = p.alici_eposta.split('@');
    return { belge: p.ad, alici: `${ad.slice(0, 2)}***@${alan}`, izin: p.izin };
  });
  s.post('/paylasim/ac', async (i, y) => {
    const { belirtec, kod } = (i.body ?? {}) as { belirtec?: string; kod?: string };
    const p = await baglantiBul(belirtec);
    if (!p) return y.code(410).send({ hata: GECERSIZ });
    // DNT-35: deneme hakkı karşılaştırmadan önce tek sorguyla düşülür; eşzamanlı denemeler beş hata sınırını aşamaz.
    const hak = (await b.db.query(`UPDATE paylasim_baglantisi SET hatali_deneme = hatali_deneme + 1 WHERE kimlik = $1 AND iptal_zamani IS NULL AND hatali_deneme < $2::int RETURNING hatali_deneme`, [p.kimlik, PAYLASIM_HATA])).rows[0];
    if (!hak) return y.code(410).send({ hata: GECERSIZ });
    if (!p.kod_ozeti || new Date(p.kod_bitis) < new Date() || p.kod_ozeti !== ozet(String(kod ?? ''))) {
      if (hak.hatali_deneme >= PAYLASIM_HATA) await b.db.query(`UPDATE paylasim_baglantisi SET iptal_zamani = now() WHERE kimlik = $1 AND iptal_zamani IS NULL`, [p.kimlik]);
      return y.code(401).send({ hata: 'Kod hatalı veya süresi dolmuş.' });
    }
    await b.db.query(`UPDATE paylasim_baglantisi SET hatali_deneme = greatest(hatali_deneme - 1, 0) WHERE kimlik = $1`, [p.kimlik]); // doğru kod hata sayılmaz
    await izYaz(b.db, { eylem: 'Paylaşılan Belge Açıldı', nesneTuru: 'belge', nesneKimligi: p.belge, yeni: { alici: p.alici_eposta }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    const tip = p.izin === 'İndir' ? 'attachment' : 'inline';
    return y.header('content-type', 'application/octet-stream').header('content-disposition', `${tip}; ${dosyaAdi(p.dosya_adi)}`).header('x-content-type-options', 'nosniff').header('x-yatonet-izin', encodeURIComponent(p.izin)).send(depo.bagla(p.depo_anahtari));
  });
}
