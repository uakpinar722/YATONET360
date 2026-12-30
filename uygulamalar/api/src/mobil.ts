import { createHmac, createSign, sign, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { belgeBagiKaydet } from './belge.js';
import { bildir, mesaiIcinde } from './bildirim.js';
import { izYaz } from './denetim.js';
import { sabitSureliEsit } from './kripto.js';
import { dosyaErisimi } from './dosya.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahibiMi } from './makam.js';
import { UUID, sayiGirdi } from './yat.js';
import { hesapGuncelle, oturumlariSonlandir } from './kimlik_arayuz.js';
import { SIMDI, acikRizaKayitGuncelle, esit } from './hesabim_arayuz.js';
import { yatYetkilisiKaydiKayitGuncelle } from './kalan_arayuz.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/** YG-1022: dosya veya iş emri üzerindeki başarılı işlemde cihaz konumu gönderildiyse işlem zamanıyla konum izi yazılır. */
/** YG-490: 1.2.3 biçimindeki sürümleri karşılaştırır (a < b → negatif). */
export function surumKarsilastir(a: string, b: string): number { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; }

export function konumIziKancasi(s: FastifyInstance, db: Pool) {
  s.addHook('onSend', async (i, y, govde) => { // yanıt gönderilmeden yazılır
    if (i.method !== 'POST' || y.statusCode >= 300 || !i.oturum) return govde;
    const k = (i.body as { konum?: { enlem?: unknown; boylam?: unknown } } | undefined)?.konum;
    if (!k || typeof k !== 'object' || typeof k.enlem !== 'number' || typeof k.boylam !== 'number' || Math.abs(k.enlem) > 90 || Math.abs(k.boylam) > 180) return govde;
    const url = i.routeOptions.url ?? ''; const id = (i.params as { id?: string; dosya?: string }).id ?? (i.params as { dosya?: string }).dosya;
    if (!id || !UUID.test(id)) return govde;
    try {
      const dosya = /^\/api\/dosya\/:(id|dosya)\//.test(url) || /^\/api\/acil\/:dosya\//.test(url) ? id : /^\/api\/is-emri\/:id\//.test(url) ? (await db.query(`SELECT dosya_ref FROM is_emri WHERE kimlik = $1`, [id])).rows[0]?.dosya_ref : null;
      if (dosya) await db.query(`INSERT INTO saha_konum_kaydi (kullanici_ref, dosya_ref, enlem, boylam) VALUES ($1,$2,$3,$4)`, [i.oturum.kullanici, dosya, k.enlem, k.boylam]);
    } catch { /* konum izi işlemi bozmaz */ }
    return govde;
  });
}

type Db = Pool | PoolClient;
const KONUM_GUN = 365;
/** YG-498: kilit ekranında içerik görünmez; ayrıntı uygulama açılınca okunur. */
export const KILIT_EKRANI_METNI = { tr: 'YATONET 360: Yeni bildiriminiz var.', en: 'YATONET 360: You have a new notification.' };
/** YG-494: çevrimdışı alınabilecek saha kayıtları ve çakışma ölçüsü olan nesne. */
const ESITLEME: { yol: RegExp; nesne: 'is_emri' | 'dosya' | null }[] = [
  { yol: /^\/firma-portal\/is-emri\/([0-9a-f-]{36})\/(gunluk|parca)$/, nesne: 'is_emri' },
  { yol: /^\/is-emri\/([0-9a-f-]{36})\/(sapma|denetim-bulgusu)$/, nesne: 'is_emri' },
  { yol: /^\/dosya\/([0-9a-f-]{36})\/(uygunsuzluk|gecici-onarim|kaldirma-tasima)$/, nesne: 'dosya' },
];

export const cihazIptal = (db: Db, kullanici: string, neden: string) => db.query(`UPDATE mobil_cihaz SET durum = 'İptal', iptal_nedeni = $2, iptal_zamani = now() WHERE kullanici_ref = $1 AND durum = 'Aktif'`, [kullanici, neden]);
export const oturumCihazIptal = (db: Db, oturum: string) => db.query(`UPDATE mobil_cihaz SET durum = 'İptal', iptal_nedeni = 'Oturum Kapanışı', iptal_zamani = now() WHERE oturum_ref = $1 AND durum = 'Aktif'`, [oturum]);
/** YG-500: saha konumu 1 yıl saklanır. */
export const konumTemizle = async (db: Db) => (await db.query(`DELETE FROM saha_konum_kaydi WHERE zaman < now() - make_interval(days => $1)`, [KONUM_GUN])).rowCount ?? 0;

/** YG-484: iletideki ret bağlantısı. */
export const retImzasi = (anahtar: string, kisi: string, kanal: string) => createHmac('sha256', anahtar).update(`ret:${kisi}:${kanal}`).digest('hex').slice(0, 32);
export const retBaglantisi = (web: string, anahtar: string, kisi: string, kanal: string) => `${web}/api/iletisim/ret?k=${encodeURIComponent(kisi)}&m=${encodeURIComponent(kanal)}&i=${retImzasi(anahtar, kisi, kanal)}`;
const pazarlamaGeriAl = (db: Db, kisi: string, kanal: string, nereden: string) => acikRizaKayitGuncelle(db, { ilgili_kisi_ref: esit(kisi), kanal: esit(kanal), durum: 'Verildi' }, { durum: 'Geri Alındı', geri_alma_zamani: SIMDI, geri_alma_kanali: nereden, gonderim_engeli: true });

// YG-1561: yat sahibi adına işlem yapan kullanıcı belgesini kendi kaydına yükler.
belgeBagiKaydet('Yat Yetkilisi', async (db, k, id) => { if (!(await db.query(`SELECT 1 FROM yat_yetkilisi_kaydi WHERE kullanici_ref = $1`, [id])).rowCount) return 'yok'; return k === id ? 'tamam' : 'yetkisiz'; });
// Ayrılış: istifa dilekçesini İnsan Kaynakları ekler.
belgeBagiKaydet('Personel', async (db, k, id) => { if (!(await db.query(`SELECT 1 FROM personel_karti WHERE kullanici_ref = $1`, [id])).rowCount) return 'yok'; return (await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'İnsan Kaynakları Uzmanı' LIMIT 1`, [k])).rowCount ? 'tamam' : 'yetkisiz'; });

export function mobilYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  // YG-498
  // YG-490: sürüm kontrolü oturum açılmadan yapılır (eski uygulama giriş ekranına gelmeden durdurulur). Değerleri Bilgi İşlem Uzmanı girer.
  s.get('/mobil/surum', async (i, y) => {
    const p = ((i.query ?? {}) as { platform?: string }).platform;
    const r = (await b.db.query(`SELECT en_az, guncel, magaza_baglantisi FROM mobil_surum WHERE platform = $1`, [p])).rows[0];
    return r ? { enAz: r.en_az, guncel: r.guncel, magaza: r.magaza_baglantisi } : y.code(404).send({ hata: 'Platform tanımlı değildir.' });
  });
  s.post('/mobil/surum', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { platform?: string; enAz?: string; guncel?: string; magaza?: string };
    if (!(await rolSahibiMi(b.db, await rolId(b.db, 'Bilgi İşlem Uzmanı'), o.kullanici))) return y.code(403).send({ hata: 'Mobil sürüm bilgisini Bilgi İşlem Uzmanı girer.' });
    const v = /^\d+\.\d+\.\d+$/; if (!v.test(g.enAz ?? '') || !v.test(g.guncel ?? '')) return y.code(400).send({ hata: 'Sürümleri 1.2.3 biçiminde yazınız.' });
    if (g.magaza?.trim() && !/^https:\/\//i.test(g.magaza.trim())) return y.code(400).send({ hata: 'Mağaza bağlantısı https:// ile başlamalıdır.' }); // DNT-10
    if (surumKarsilastir(g.enAz!, g.guncel!) > 0) return y.code(400).send({ hata: 'En düşük sürümü güncel sürüme eşit veya ondan küçük girmenizi rica ederiz.' });
    const r = await b.db.query(`UPDATE mobil_surum SET en_az = $2, guncel = $3, magaza_baglantisi = $4, giren_ref = $5, guncelleme_zamani = now() WHERE platform = $1`, [g.platform, g.enAz, g.guncel, g.magaza?.trim() || null, o.kullanici]);
    if (!r.rowCount) return y.code(400).send({ hata: 'Platform geçersizdir.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Mobil Sürüm Tanımı', nesneTuru: 'Mobil Sürüm', nesneKimligi: g.platform, yeni: { enAz: g.enAz, guncel: g.guncel }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/mobil/cihaz', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { platform?: string; belirtec?: string };
    if (!['iOS', 'Android'].includes(g.platform ?? '') || !g.belirtec?.trim()) return y.code(400).send({ hata: 'Platform ve bildirim belirteci zorunludur.' });
    // Devredilen cihazda eski alıcının mesajı görünmez: aynı belirteç yeni kullanıcıya geçer.
    const r = await b.db.query(`INSERT INTO mobil_cihaz (kullanici_ref, oturum_ref, platform, bildirim_belirteci) VALUES ($1,$2,$3,$4) ON CONFLICT (bildirim_belirteci) DO UPDATE SET kullanici_ref = EXCLUDED.kullanici_ref, oturum_ref = EXCLUDED.oturum_ref, durum = 'Aktif', iptal_nedeni = NULL, iptal_zamani = NULL, son_dogrulama = now() RETURNING kimlik`, [o.kullanici, o.oturum, g.platform, g.belirtec.trim()]);
    return { kimlik: r.rows[0].kimlik };
  });
  // YG-1198: uygulama cihazın durumunu sorar; kayıp, iptal (oturum kapanışı, ayrılış) durumunda cihazdaki çevrim dışı kuyruk ve yerel anahtar silinir. Oturum gerekmez: oturum kapanmış cihaz da öğrenir.
  s.get('/mobil/cihaz-durumu', async (i, y) => {
    const k = String((i.query as { belirtec?: string }).belirtec ?? '').trim();
    if (!k || k.length > 4096) return y.code(400).send({ hata: 'Belirteç zorunludur.' });
    const d = (await b.db.query(`SELECT durum FROM mobil_cihaz WHERE bildirim_belirteci = $1`, [k])).rows[0]?.durum as string | undefined;
    return { sil: d === 'Kayıp' || d === 'İptal' };
  });
  s.get('/mobil/cihazlarim', oturumlu, async (i) => (await b.db.query(`SELECT kimlik, platform, durum, olusturma_zamani FROM mobil_cihaz WHERE kullanici_ref = $1 ORDER BY olusturma_zamani DESC`, [i.oturum!.kullanici])).rows);
  s.post('/mobil/cihaz/:id/kayip', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const r = await b.db.query(`UPDATE mobil_cihaz SET durum = 'Kayıp', iptal_nedeni = 'Cihaz Kaybı', iptal_zamani = now() WHERE kimlik = $1 AND kullanici_ref = $2 AND durum <> 'Kayıp' RETURNING kimlik`, [id, o.kullanici]);
    if (!r.rowCount) return yok(y);
    await oturumlariSonlandir(b.db, { kullanici: o.kullanici, haric: o.oturum }, 'Güvenlik sınırlaması');
    const ol = await (await import('./kvkk.js')).ihlalAc(b.db, { ozet: 'Mobil cihaz kaybı veya çalınması', olayTuru: 'Cihaz kaybı veya çalınması', farkEden: o.kullanici });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Cihaz Kaybı', nesneTuru: 'Mobil Cihaz', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { olay: ol.kimlik };
  });

  // YG-494: kuyruktaki kayıt asıl yolundan aynı oturumla işlenir; tekrar gönderim yinelenmez; nesne değiştiyse sunucu kaydı esas alınır.
  s.post('/mobil/esitle', oturumlu, async (i, y) => {
    const o = i.oturum!; const l = ((i.body ?? {}) as { kayitlar?: { kimlik?: string; yol?: string; govde?: unknown; temelZaman?: string }[] }).kayitlar;
    if (!Array.isArray(l) || !l.length || l.length > 50) return y.code(400).send({ hata: 'En çok 50 kayıt gönderilir.' });
    const sonuc: { kimlik: string; durum: string; yanitKodu?: number; hata?: string; sunucuZamani?: string }[] = [];
    for (const k of l) {
      if (!k.kimlik || !UUID.test(k.kimlik) || !k.yol) return y.code(400).send({ hata: 'Kayıt kimliği ve yolu zorunludur.' });
      const once = (await b.db.query(`SELECT durum, yanit_kodu, yanit, kullanici_ref FROM mobil_esitleme WHERE istemci_kimlik = $1`, [k.kimlik])).rows[0];
      if (once) { if (once.kullanici_ref !== o.kullanici) return yok(y); sonuc.push({ kimlik: k.kimlik, durum: once.durum, yanitKodu: once.yanit_kodu, hata: once.durum === 'Uygulandı' ? undefined : once.yanit }); continue; }
      const t = ESITLEME.find((x) => x.yol.test(k.yol!));
      if (!t) return y.code(400).send({ hata: 'Bu kayıt türü için bağlantınızın sağlanmasını rica ederiz; çevrimdışı kaydedilmemektedir.' });
      const nid = t.yol.exec(k.yol)![1];
      let zaman: Date | null = null;
      if (t.nesne) zaman = (await b.db.query(`SELECT guncelleme_zamani z FROM ${t.nesne === 'is_emri' ? 'is_emri' : 'dosya'} WHERE kimlik = $1`, [nid])).rows[0]?.z ?? null;
      if (zaman && k.temelZaman && zaman > new Date(k.temelZaman)) {
        const h = 'Bu kayıt siz çevrimdışıyken değişti; sunucudaki kayıt esas alındı, kaydınız üzerine yazılmadı.';
        // YG-1369: çakışma süreç sahibine (dosyanın Dosya Sorumlusu, yoksa Operasyon Müdürü) çözüm görevi olarak düşer.
        const dr = (await b.db.query(`SELECT d.kimlik, d.dosya_no, d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = ${t.nesne === 'is_emri' ? '(SELECT dosya_ref FROM is_emri WHERE kimlik = $1)' : '$1'}`, [nid])).rows[0];
        await b.db.query(`INSERT INTO mobil_esitleme (istemci_kimlik, kullanici_ref, yol, govde, temel_zaman, durum, yanit, dosya_ref, sorumlu_ref) VALUES ($1,$2,$3,$4,$5,'Çakışma',$6,$7,$8)`, [k.kimlik, o.kullanici, k.yol, JSON.stringify(k.govde ?? {}), k.temelZaman, h, dr?.kimlik ?? null, dr?.dosya_sorumlusu_ref ?? null]);
        await kartAc(b.db, { tur: 'Çevrim Dışı Çakışma', kategori: 'gorev', baslik: `${dr?.dosya_no ?? 'Saha'} · Çevrim Dışı Kayıt Çakışması`, ozet: 'Saha kaydı, cihaz çevrim dışıyken platformda değişen bir kayda yöneliktir. Platform kaydını esas alınız veya cihaz kaydını uygulayınız.', sahipKullanici: dr?.dosya_sorumlusu_ref ?? undefined, sahipRol: dr?.dosya_sorumlusu_ref ? undefined : await rolId(b.db, 'Operasyon Müdürü'), sonZaman: new Date(Date.now() + 24 * 3_600_000), nesneTuru: 'mobil_esitleme', nesneKimligi: k.kimlik });
        sonuc.push({ kimlik: k.kimlik, durum: 'Çakışma', hata: h, sunucuZamani: zaman.toISOString() }); continue;
      }
      const r = await s.inject({ method: 'POST', url: `/api${k.yol}`, headers: { cookie: i.headers.cookie ?? '', 'content-type': 'application/json', 'x-yatonet': '1', 'x-forwarded-for': i.ip }, payload: JSON.stringify(k.govde ?? {}) });
      const tamam = r.statusCode < 300; const hata = tamam ? null : (() => { try { return JSON.parse(r.body).hata as string; } catch { return 'İşlenemedi.'; } })();
      await b.db.query(`INSERT INTO mobil_esitleme (istemci_kimlik, kullanici_ref, yol, govde, temel_zaman, durum, yanit_kodu, yanit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [k.kimlik, o.kullanici, k.yol, JSON.stringify(k.govde ?? {}), k.temelZaman ?? null, tamam ? 'Uygulandı' : 'Reddedildi', r.statusCode, hata]);
      sonuc.push({ kimlik: k.kimlik, durum: tamam ? 'Uygulandı' : 'Reddedildi', yanitKodu: r.statusCode, hata: hata ?? undefined });
    }
    return { sonuc };
  });

  // YG-1369: çakışma ekranı. Süreç sahibi (kaydın Dosya Sorumlusu) veya Operasyon Müdürü görür ve karar verir.
  const opMuduru = async (k: string) => (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Operasyon Müdürü'`, [k])).rowCount! > 0;
  s.get('/mobil/cakismalar', oturumlu, async (i) => {
    const k = i.oturum!.kullanici; const tum = await opMuduru(k);
    return (await b.db.query(`SELECT m.istemci_kimlik kimlik, m.yol, m.govde, m.temel_zaman, m.zaman, h.ad_soyad gonderen, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM mobil_esitleme m JOIN kullanici_hesabi h ON h.kimlik = m.kullanici_ref LEFT JOIN dosya d ON d.kimlik = m.dosya_ref
      WHERE m.durum = 'Çakışma' AND m.cozum IS NULL AND ($2 OR m.sorumlu_ref = $1) ORDER BY m.zaman`, [k, tum])).rows;
  });
  s.post('/mobil/cakisma/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    const m = (await b.db.query(`SELECT yol, govde, sorumlu_ref, cozum FROM mobil_esitleme WHERE istemci_kimlik = $1 AND durum = 'Çakışma'`, [id])).rows[0];
    if (!m || (m.sorumlu_ref !== o.kullanici && !(await opMuduru(o.kullanici)))) return yok(y);
    if (m.cozum) return y.code(409).send({ hata: 'Bu çakışma daha önce çözüldü.' });
    if (!['Platform Kaydı Esas', 'Cihaz Kaydı Uygulansın'].includes(g.karar ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Kararı ve gerekçeyi yazınız.' });
    if (g.karar === 'Cihaz Kaydı Uygulansın') {
      // Cihaz kaydı karar verenin yetkisiyle asıl yoldan uygulanır; kural engeli varsa kayıt uygulanmaz.
      const r = await s.inject({ method: 'POST', url: `/api${m.yol}`, headers: { cookie: i.headers.cookie ?? '', 'content-type': 'application/json', 'x-yatonet': '1', 'x-forwarded-for': i.ip }, payload: JSON.stringify(m.govde ?? {}) });
      if (r.statusCode >= 300) { let h = 'Cihaz kaydı uygulanamadı.'; try { h = JSON.parse(r.body).hata ?? h; } catch { /* düz metin */ } return y.code(409).send({ hata: h }); }
    }
    await b.db.query(`UPDATE mobil_esitleme SET cozum = $2, cozum_gerekcesi = $3, cozen_ref = $4, cozum_zamani = now() WHERE istemci_kimlik = $1`, [id, g.karar === 'Platform Kaydı Esas' ? 'Platform Kaydı Esas' : 'Cihaz Kaydı Uygulandı', g.gerekce.trim(), o.kullanici]);
    await kartKapat(b.db, 'Çevrim Dışı Çakışma', id);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Çevrim Dışı Çakışma Kararı', nesneTuru: 'Mobil Eşitleme', nesneKimligi: id, yeni: { karar: g.karar }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // MB-2 (CEO 30.11.2026): kamera ve konum izni aydınlatma metinleri onaylı metin kütüphanesinden (AYD-KAMERA, AYD-KONUM); kişinin izin durumu ile birlikte.
  const IZIN_METNI: Record<string, string> = { Konum: 'AYD-KONUM', Kamera: 'AYD-KAMERA' };
  const izinMetni = async (tur: string, dil: string) => (await b.db.query(`SELECT kod, surum, baslik, metin FROM sablon_metni WHERE kod = $1 AND dil = $2 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [IZIN_METNI[tur], dil])).rows[0] as { kod: string; surum: string; baslik: string; metin: string } | undefined;
  s.get('/mobil/izin', oturumlu, async (i) => {
    const o = i.oturum!; const dil = (i.query as { dil?: string }).dil === 'en' ? 'en' : 'tr';
    const var_ = new Map((await b.db.query(`SELECT tur, zaman FROM mobil_izin WHERE kullanici_ref = $1 AND geri_alma_zamani IS NULL`, [o.kullanici])).rows.map((r) => [r.tur as string, r.zaman]));
    const turler = o.grup === 'LGM İç Rolü' ? ['Kamera', 'Konum'] : ['Kamera']; // saha konumu yalnız LGM personelinden alınır
    return { izinler: await Promise.all(turler.map(async (t) => ({ tur: t, verildi: var_.has(t), zaman: var_.get(t) ?? null, aydinlatma: (await izinMetni(t, dil)) ?? null }))) };
  });
  // YG-500: izin aydınlatmayla istenir; yalnız iş amaçlı; izin olmadan konum alınmaz.
  s.post('/mobil/izin', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { tur?: string; aydinlatmaGosterildi?: boolean; ver?: boolean };
    if (!['Konum', 'Kamera'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'İzin türü geçersiz.' });
    if (g.ver === false) { await b.db.query(`UPDATE mobil_izin SET geri_alma_zamani = now() WHERE kullanici_ref = $1 AND tur = $2`, [o.kullanici, g.tur]); return { tamam: true }; }
    if (!g.aydinlatmaGosterildi) return y.code(400).send({ hata: 'İzin için aydınlatmanın gösterilmesi gerekir.' });
    const m = await izinMetni(g.tur!, 'tr'); // MB-2: gösterilen aydınlatmanın kodu ve sürümü izinle birlikte saklanır
    await b.db.query(`INSERT INTO mobil_izin (kullanici_ref, tur, metin_surumu) VALUES ($1,$2,$3) ON CONFLICT (kullanici_ref, tur) DO UPDATE SET zaman = now(), geri_alma_zamani = NULL, metin_surumu = EXCLUDED.metin_surumu`, [o.kullanici, g.tur, m ? `${m.kod} ${m.surum}` : 'KVKK-07']);
    return { tamam: true };
  });
  s.post('/mobil/saha-konum', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { dosya?: string; enlem?: number; boylam?: number };
    if (o.grup !== 'LGM İç Rolü') return yok(y);
    if (!g.dosya || !UUID.test(g.dosya) || !(await dosyaErisimi(b.db, o.kullanici, g.dosya))) return yok(y);
    if (!(Math.abs(Number(g.enlem)) <= 90) || !(Math.abs(Number(g.boylam)) <= 180)) return y.code(400).send({ hata: 'Konumu kontrol etmenizi rica ederiz.' });
    if (!(await b.db.query(`SELECT 1 FROM mobil_izin WHERE kullanici_ref = $1 AND tur = 'Konum' AND geri_alma_zamani IS NULL`, [o.kullanici])).rowCount) return y.code(409).send({ hata: 'Konum izni bekleniyor.' });
    if (!mesaiIcinde(new Date())) return y.code(409).send({ hata: 'Konum yalnız mesai saatinde kaydedilir.' }); // YG-1237
    await b.db.query(`INSERT INTO saha_konum_kaydi (kullanici_ref, dosya_ref, enlem, boylam) VALUES ($1,$2,$3,$4)`, [o.kullanici, g.dosya, g.enlem, g.boylam]);
    return { tamam: true };
  });

  // YG-492: hesap kapanır; dosya kayıtları yasal süre korunur. LGM personeli ayrılış akışına tabidir.
  s.post('/hesabim/kapatma-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { onay?: boolean };
    if (o.grup === 'LGM İç Rolü') return y.code(409).send({ hata: 'Personel hesabı ayrılış süreciyle kapanır.' });
    if (!g.onay) return y.code(400).send({ hata: 'Hesabınızın kapatılacağını onaylamanızı rica ederiz.' });
    const ds = (await b.db.query(`SELECT d.kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kullanici_ref = $1 AND d.statu NOT IN ('Kapalı') GROUP BY d.kimlik, d.dosya_no, d.dosya_sorumlusu_ref`, [o.kullanici])).rows;
    await b.db.query(`INSERT INTO hesap_kapatma_talebi (kullanici_ref, acik_dosya_sayisi) VALUES ($1,$2)`, [o.kullanici, ds.length]);
    // F5a-B9 (CEO 27.12.2026, A): "Portal Hesabı Kapatıldı" kart değil bildirimdir (Dosya Sorumlusuna, dosya başına).
    for (const d of ds) if (d.dosya_sorumlusu_ref) await bildir(b.db, { olay: `portal-hesabi-kapatildi:${o.kullanici}:${d.kimlik}`, kullanicilar: [d.dosya_sorumlusu_ref], baslik: `${d.dosya_no} · Müşteri Portal Hesabını Kapattı`, ozet: 'Dosya işlemleri için müşteriyle iletişim yolunu (telefon, e-posta) Taraflar bölümünden kontrol ediniz.', eposta: true });
    await cihazIptal(b.db, o.kullanici, 'Hesap Kapatma');
    await hesapGuncelle(b.db, { kimlik: o.kullanici }, { hesap_durumu: 'Kapalı' });
    await oturumlariSonlandir(b.db, { kullanici: o.kullanici }, 'Güvenlik sınırlaması');
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hesap Kapatma Talebi', nesneTuru: 'Kullanıcı', nesneKimligi: o.kullanici, yeni: { acikDosya: ds.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Kapatıldı', acikDosya: ds.length };
  });

  // YG-484: ret bağlantısı oturum istemez; imza kişiye ve kanala özeldir. İYS geri alması aynı işlemi yapar (entegrasyon anahtarıyla).
  s.get('/iletisim/ret', async (i, y) => {
    const { k, m, i: imza } = i.query as { k?: string; m?: string; i?: string };
    const dogru = k && m ? retImzasi(b.anahtar, k, m) : ''; const a = Buffer.from(imza ?? ''); const c = Buffer.from(dogru);
    if (!dogru || a.length !== c.length || !timingSafeEqual(a, c)) return y.code(400).send({ hata: 'Bağlantı geçersiz.' });
    await pazarlamaGeriAl(b.db, k!, m!, 'İleti Ret Bağlantısı');
    return { durum: 'İletişim izniniz geri alındı.' };
  });
  s.post('/iletisim/iys-ret', async (i, y) => {
    const g = (i.body ?? {}) as { kisi?: string; kanal?: string }; const anahtar = process.env.IYS_GIZLI;
    if (!sabitSureliEsit(i.headers['x-iys-anahtar'], anahtar)) return y.code(403).send({ hata: 'Yetkisiz.' }); // DNT-191
    if (!g.kisi || !g.kanal) return y.code(400).send({ hata: 'Kişi ve kanal zorunludur.' });
    await pazarlamaGeriAl(b.db, g.kisi, g.kanal, 'İYS');
    return { tamam: true };
  });

  // YG-1561, YG-1566: Yetkilerim; onay adımı yok, belge kontrolünü Müşteri ve Paydaş Gelişim Uzmanı yapar.
  s.get('/yetkilerim', oturumlu, async (i) => (await b.db.query(`SELECT rol, sahip_ad, belge_ref, belge_durumu, islem_turleri, ust_limit_eur, bitis_tarihi::text, odeme_yetkisi, bilgi_paylasim_izni FROM yat_yetkilisi_kaydi WHERE kullanici_ref = $1`, [i.oturum!.kullanici])).rows[0] ?? null);
  s.post('/yetkilerim/belge', oturumlu, async (i, y) => {
    const o = i.oturum!; const belge = ((i.body ?? {}) as { belge?: string }).belge;
    if (!belge || !UUID.test(belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Yat Yetkilisi' AND bag_kimligi = $2`, [belge, o.kullanici])).rowCount) return y.code(400).send({ hata: 'Yetki belgesini yüklemenizi rica ederiz.' });
    const r = await yatYetkilisiKaydiKayitGuncelle(b.db, { kullanici_ref: esit(o.kullanici) }, { belge_ref: belge, belge_durumu: 'Kontrolde' }, ['sahip_ad']);
    if (!r.rowCount) return yok(y);
    await kartAc(b.db, { tur: 'Yetki Belgesi Kontrolü', kategori: 'islem', baslik: `Yetki Belgesi Kontrolü · ${r.rows[0].sahip_ad}`, sahipRol: await rolId(b.db, 'Müşteri ve Paydaş Gelişim Uzmanı'), nesneTuru: 'Yat Yetkilisi', nesneKimligi: o.kullanici });
    return { durum: 'Kontrolde' };
  });
  s.post('/yat-yetkilisi/:id/dogrula', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { islemler?: string[]; limit?: number; bitis?: string; odeme?: boolean; bilgi?: boolean };
    if (!(await rolSahibiMi(b.db, await rolId(b.db, 'Müşteri ve Paydaş Gelişim Uzmanı'), o.kullanici))) return y.code(403).send({ hata: 'Kontrolü Müşteri ve Paydaş Gelişim Uzmanı yapar.' });
    if (!g.islemler?.length || !g.bitis || g.limit === undefined || !(sayiGirdi(g.limit) && Number(g.limit) >= 0) || !g.islemler.every((x) => /^ONY-\d{2}$/.test(x))) return y.code(400).send({ hata: 'Belgede yazılı işlem türleri, tek işlem limiti ve bitiş tarihini girmenizi rica ederiz; yetki yalnız belgede yazılı kapsamla tanımlanır.' }); // YG-1072
    const r = await yatYetkilisiKaydiKayitGuncelle(b.db, { kullanici_ref: esit(id), belge_durumu: 'Kontrolde' }, { belge_durumu: 'Geçerli', islem_turleri: g.islemler, ust_limit_eur: g.limit ?? null, bitis_tarihi: g.bitis, odeme_yetkisi: Boolean(g.odeme), bilgi_paylasim_izni: Boolean(g.bilgi), dogrulayan_ref: o.kullanici });
    if (!r.rowCount) return y.code(409).send({ hata: 'Kontrol bekleyen belge bulunmamaktadır.' });
    await kartKapat(b.db, 'Yetki Belgesi Kontrolü', id);
    await bildir(b.db, { olay: `yetki-belgesi:${id}:${Date.now()}`, kullanicilar: [id], baslik: 'Yetki Belgeniz Kaydedildi', ozet: 'Yetki belgeniz kaydedildi; yetki kaydınız tamamlandı.' });
    return { tamam: true };
  });
}

/**
 * YG-508, YG-498: anlık bildirim. Android FCM HTTP v1 (hizmet hesabıyla OAuth), iOS APNs (belirteç tabanlı JWT, HTTP/2).
 * Kilit ekranında yalnız KILIT_EKRANI_METNI görünür; bildirim içeriği uygulama açılınca oturumla okunur (veri: bildirim kimliği).
 * Ortam: FCM_PROJE_KIMLIGI, FCM_HIZMET_HESABI, FCM_OZEL_ANAHTAR; APNS_ANAHTAR_KIMLIGI, APNS_TAKIM_KIMLIGI, APNS_OZEL_ANAHTAR, APNS_KONU, APNS_ORTAM (sandbox/production).
 */
export type AnlikSonuc = 'Gönderildi' | 'Geçersiz Belirteç';
export interface AnlikGonderici { gonder(platform: string, belirtec: string, baslik: string, veri: Record<string, string>): Promise<AnlikSonuc> }
export type Tasima = (adres: string, istek: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; metin: string }>;
const b64u = (x: Buffer | string) => Buffer.from(x).toString('base64url');
const pem = (x: string) => x.replace(/\\n/g, '\n');
const varsayilanTasima: Tasima = async (adres, istek) => {
  if (/^https:\/\/api\.(sandbox\.)?push\.apple\.com\//.test(adres)) {
    const { connect } = await import('node:http2'); const u = new URL(adres);
    return await new Promise((ok, red) => {
      const c = connect(u.origin); c.on('error', red);
      const r = c.request({ ':method': istek.method, ':path': u.pathname, ...istek.headers }); let st = 0; let m = '';
      r.on('response', (h) => { st = Number(h[':status']); }); r.setEncoding('utf8'); r.on('data', (d) => { m += d; });
      r.on('end', () => { c.close(); ok({ status: st, metin: m }); }); r.on('error', (x) => { c.close(); red(x); }); r.end(istek.body);
    });
  }
  const r = await fetch(adres, { ...istek, signal: AbortSignal.timeout(15_000) }); return { status: r.status, metin: await r.text() };
};
export function anlikGondericisi(e: Record<string, string | undefined>, tasima: Tasima = varsayilanTasima): AnlikGonderici | null {
  const fcm = Boolean(e.FCM_PROJE_KIMLIGI && e.FCM_HIZMET_HESABI && e.FCM_OZEL_ANAHTAR);
  const apns = Boolean(e.APNS_ANAHTAR_KIMLIGI && e.APNS_TAKIM_KIMLIGI && e.APNS_OZEL_ANAHTAR && e.APNS_KONU);
  if (!fcm && !apns) return null;
  let fcmJeton: { deger: string; bitis: number } | null = null; let apnsJeton: { deger: string; zaman: number } | null = null;
  const fcmErisim = async () => {
    if (fcmJeton && fcmJeton.bitis > Date.now() + 60_000) return fcmJeton.deger;
    const t = Math.floor(Date.now() / 1000);
    const govde = `${b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64u(JSON.stringify({ iss: e.FCM_HIZMET_HESABI, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 }))}`;
    const imza = createSign('RSA-SHA256').update(govde).sign(pem(e.FCM_OZEL_ANAHTAR!));
    const r = await tasima('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${govde}.${b64u(imza)}` });
    if (r.status !== 200) throw new Error(`FCM yetkilendirme ${r.status}`);
    const j = JSON.parse(r.metin) as { access_token: string; expires_in?: number };
    fcmJeton = { deger: j.access_token, bitis: Date.now() + (j.expires_in ?? 3600) * 1000 }; return j.access_token;
  };
  const apnsYetki = () => {
    if (apnsJeton && apnsJeton.zaman > Date.now() - 50 * 60_000) return apnsJeton.deger;
    const govde = `${b64u(JSON.stringify({ alg: 'ES256', kid: e.APNS_ANAHTAR_KIMLIGI }))}.${b64u(JSON.stringify({ iss: e.APNS_TAKIM_KIMLIGI, iat: Math.floor(Date.now() / 1000) }))}`;
    apnsJeton = { deger: `${govde}.${b64u(sign('sha256', Buffer.from(govde), { key: pem(e.APNS_OZEL_ANAHTAR!), dsaEncoding: 'ieee-p1363' }))}`, zaman: Date.now() }; return apnsJeton.deger;
  };
  return {
    async gonder(platform, belirtec, baslik, veri) {
      if (platform === 'Android') {
        if (!fcm) throw new Error('FCM tanımlı değil');
        const r = await tasima(`https://fcm.googleapis.com/v1/projects/${e.FCM_PROJE_KIMLIGI}/messages:send`, { method: 'POST', headers: { authorization: `Bearer ${await fcmErisim()}`, 'content-type': 'application/json' },
          body: JSON.stringify({ message: { token: belirtec, notification: { title: 'YATONET 360', body: baslik }, data: veri, android: { priority: 'HIGH', notification: { visibility: 'PRIVATE' } } } }) });
        if (r.status === 200) return 'Gönderildi';
        if (r.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(r.metin)) return 'Geçersiz Belirteç';
        throw new Error(`FCM ${r.status}: ${r.metin.slice(0, 200)}`);
      }
      if (!apns) throw new Error('APNs tanımlı değil');
      const kok = e.APNS_ORTAM === 'sandbox' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
      const r = await tasima(`${kok}/3/device/${encodeURIComponent(belirtec)}`, { method: 'POST', headers: { authorization: `bearer ${apnsYetki()}`, 'apns-topic': e.APNS_KONU!, 'apns-push-type': 'alert', 'apns-priority': '10', 'content-type': 'application/json' },
        body: JSON.stringify({ aps: { alert: { title: 'YATONET 360', body: baslik }, sound: 'default' }, ...veri }) });
      if (r.status === 200) return 'Gönderildi';
      if (r.status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(r.metin)) return 'Geçersiz Belirteç';
      throw new Error(`APNs ${r.status}: ${r.metin.slice(0, 200)}`);
    },
  };
}

/** Son bir saatte oluşan, okunmamış ve henüz gönderilmemiş sistem içi bildirimler etkin cihazlara gider; geçersiz belirteçli cihaz iptal edilir. */
export async function anlikBildirimIsle(db: Pool, g: AnlikGonderici | null): Promise<number> {
  if (!g) return 0;
  const { rows } = await db.query(`SELECT b.kimlik bildirim, c.kimlik cihaz, c.platform, c.bildirim_belirteci, h.tercih_dili FROM bildirim b JOIN mobil_cihaz c ON c.kullanici_ref = b.kullanici_ref AND c.durum = 'Aktif'
    JOIN kullanici_hesabi h ON h.kimlik = b.kullanici_ref WHERE b.zaman > now() - interval '1 hour' AND b.okunma_zamani IS NULL AND b.gizlenme_zamani IS NULL
    AND NOT EXISTS (SELECT 1 FROM mobil_anlik_bildirim m WHERE m.bildirim_ref = b.kimlik AND m.cihaz_ref = c.kimlik) ORDER BY b.zaman LIMIT 500`);
  let n = 0;
  for (const r of rows) {
    let durum: AnlikSonuc | 'Hata'; let hata: string | null = null;
    try { durum = await g.gonder(r.platform, r.bildirim_belirteci, r.tercih_dili === 'İngilizce' ? KILIT_EKRANI_METNI.en : KILIT_EKRANI_METNI.tr, { bildirim: String(r.bildirim) }); } catch (x) { durum = 'Hata'; hata = (x as Error).message.slice(0, 300); }
    await db.query(`INSERT INTO mobil_anlik_bildirim (bildirim_ref, cihaz_ref, durum, hata) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [r.bildirim, r.cihaz, durum, hata]);
    if (durum === 'Geçersiz Belirteç') await db.query(`UPDATE mobil_cihaz SET durum = 'İptal', iptal_nedeni = 'Geçersiz Belirteç', iptal_zamani = now() WHERE kimlik = $1 AND durum = 'Aktif'`, [r.cihaz]);
    if (durum === 'Gönderildi') n++;
  }
  return n;
}
