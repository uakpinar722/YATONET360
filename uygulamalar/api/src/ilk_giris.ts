import type { FastifyInstance } from 'fastify';
import { COOKIE_ADI, KURAL } from './ayarlar.js';
import { aydinlatmaKodu, dilKodu, disKullanici, eksikAdimlar, gerekliEgitimler, izinAdimiVar, rehberAdimiVar, rizaBicimi, sonSurum } from './adimlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { parolaKuraliHatasi, parolaOzetle } from './parola.js';
import { SIMDI, hesapGuncelle, hesapOlustur, oturumAc, parolaYaz } from './kimlik_arayuz.js';
import { rolAtaAdla } from './erisim_arayuz.js';
import { akademiBeyanKayitEkle } from './akademi_arayuz.js';
import { acikRizaKayitEkle } from './hesabim_arayuz.js';

const DAVET_GUN = 7; // G2-1
const AMACLAR = ['Bakım ve sezon hatırlatmaları', 'Hizmet ve kampanya tanıtımları'];
const KANALLAR = ['SMS', 'E-posta', 'Telefon']; // WA-PZR-1: WhatsApp ticari ileti kanalı değildir
const OZEL_GUN = ['Özel gün – Doğum günü paylaşımı', 'Özel gün – Evlilik yıl dönümü paylaşımı', 'Özel gün – İşe giriş yıl dönümü paylaşımı'];

const GECERSIZ = 'Bu davet bağlantısı geçersiz veya süresi dolmuştur; davet gönderen birimden yenilemesini isteyiniz.';

export interface DavetGirdisi { /** EKS-A: Sigorta Eksperi hesabı yalnız e-postayla açılabilir; ad ilk girişte tamamlanır. */ adSonra?: boolean; adSoyad: string; eposta: string; telefon?: string; grup: string; rol: string; yontem?: string; olusturan?: string | null; ilkKurulum?: boolean; rolsuz?: boolean }

/** YG-1005: hesap açma talebinde kimlik (ad soyad), kurumsal ilişki, görev (rol) ve talebi açan sorumlu zorunludur; yalnız e-postayla hesap açılmaz. */
export function hesapAcmaEksigi(d: DavetGirdisi): string | null {
  const ad = (d.adSoyad ?? '').trim();
  if (d.adSonra && !ad && (d.eposta ?? '').trim()) { /* EKS-A (CEO 29.12.2026): eksper adı isteğe bağlı */ } else if (!ad || ad.includes('@') || ad.toLocaleLowerCase('tr') === (d.eposta ?? '').trim().toLocaleLowerCase('tr')) return 'Hesap açmak için kişinin adı ve soyadı zorunludur; yalnız e-posta adresiyle hesap açılmaz.';
  if (!d.grup?.trim() || !d.rol?.trim()) return 'Hesap açmak için kurumsal ilişki (kullanıcı grubu) ve görev (rol) zorunludur.';
  if (!d.olusturan && !d.ilkKurulum) return 'Hesap açma talebini açan sorumlu (yönetici veya kurum sponsoru) kaydedilmelidir.';
  return null;
}

/** Hesap ve 7 gün geçerli davet açar. Belirtecin yalnız özeti saklanır; bağlantı bir kez üretilir. */
export async function davetOlustur(db: { query: Baglam['db']['query'] }, d: DavetGirdisi) {
  const eksik = hesapAcmaEksigi(d);
  if (eksik) throw Object.assign(new Error(eksik), { statusCode: 400 });
  const belirtec = rastgeleBelirtec();
  const yontem = d.yontem ?? 'Doğrulama uygulaması (6 haneli kod)';
  const kimlik = await hesapOlustur(db, { hesap_turu: d.grup === 'LGM İç Rolü' ? 'İç Kullanıcı' : 'Müşteri/Kurum', kullanici_grubu: d.grup, ad_soyad: d.adSoyad.trim() || null, kullanici_adi: d.eposta, e_posta: d.eposta, cep_telefonu: d.telefon ?? null, dogrulama_yontemi: yontem });
  // YG-1003: İK işe giriş kaydından açılan iç hesapta görev rolü Erişim Talebi onayıyla atanır (unvan rolü kendiliğinden doğurmaz).
  if (!d.rolsuz) { if (!(await rolAtaAdla(db, kimlik, d.rol))) throw new Error(`Rol bulunamadı: ${d.rol}`); }
  await db.query(`INSERT INTO davet (kullanici_ref, belirtec_ozeti, son_gecerlilik, olusturan) VALUES ($1,$2, now() + make_interval(days => $3), $4)`, [kimlik, ozet(belirtec), DAVET_GUN, d.olusturan ?? null]);
  return { kimlik, belirtec };
}

export function ilkGirisYollari(s: FastifyInstance, b: Baglam) {
  const serbest = { preHandler: tamOturumGerekli(b, true) };

  async function davetBul(belirtec: unknown) {
    if (typeof belirtec !== 'string' || !belirtec) return null;
    const { rows } = await b.db.query(
      `SELECT d.kimlik AS davet, k.kimlik, k.ad_soyad, k.kullanici_grubu, k.hesap_durumu FROM davet d JOIN kullanici_hesabi k ON k.kimlik = d.kullanici_ref
        WHERE d.belirtec_ozeti = $1 AND d.kullanilma_zamani IS NULL AND d.son_gecerlilik > now()`, [ozet(belirtec)]);
    return rows[0]?.hesap_durumu === 'Aktif' ? rows[0] : null;
  }

  s.post('/ilk-giris/davet', async (i, y) => {
    const d = await davetBul((i.body as { belirtec?: string } | null)?.belirtec);
    if (!d) return y.code(410).send({ hata: GECERSIZ });
    return { adSoyad: d.ad_soyad, lgm: d.kullanici_grubu === 'LGM İç Rolü', gun: DAVET_GUN };
  });

  // G2-1, G2-2: dil ve parola. Bağlantı burada tüketilir, ardından doğrulama uygulaması kurulumuna geçilir.
  s.post('/ilk-giris/parola', async (i, y) => {
    const { belirtec, parola, dil } = (i.body ?? {}) as { belirtec?: string; parola?: string; dil?: string };
    const d = await davetBul(belirtec);
    if (!d) return y.code(410).send({ hata: GECERSIZ });
    const kural = parolaKuraliHatasi(parola ?? '');
    if (kural) return y.code(400).send({ hata: kural });
    const yeni = rastgeleBelirtec();
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = await c.query(`UPDATE davet SET kullanilma_zamani = now() WHERE kimlik = $1 AND kullanilma_zamani IS NULL`, [d.davet]);
      if (!t.rowCount) throw Object.assign(new Error('davet kullanıldı'), { statusCode: 410 });
      await parolaYaz(c, d.kimlik, await parolaOzetle(parola!), { tercih_dili: dil === 'en' ? 'İngilizce' : 'Türkçe', guncelleme_zamani: SIMDI });
      await oturumAc(c, { kullanici: d.kimlik, belirtecOzeti: ozet(yeni), asama: 'Kod Bekliyor', dakika: KURAL.kodAsamasiDk, adres: i.ip.slice(0, 100) });
      await izYaz(c, { aktor: d.kimlik, eylem: 'Davetle Parola Belirlendi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    y.setCookie(COOKIE_ADI, yeni, { path: '/', httpOnly: true, sameSite: 'strict', secure: b.guvenliCerez });
    return { asama: 'kod', dis: disKullanici(d.kullanici_grubu) };
  });

  // Tam metin aynı ekranda açılır (KVKK-10). Kullanıcının kendi grubuna ait olmayan metin verilmez.
  s.get('/ilk-giris/metin/:tur', serbest, async (i, y) => {
    const { tur } = i.params as { tur: string };
    const h = await grubuAl(i.oturum!.kullanici);
    const kod = tur === 'kosullar' ? 'PRT-01' : tur === 'aydinlatma' ? aydinlatmaKodu(h.kullanici_grubu) : tur === 'riza' ? 'KVKK-02' : null;
    if (!kod) return y.code(404).send({ hata: 'Metin bulunamadı.' });
    const surum = await sonSurum(b.db, kod); const iste = ((i.query ?? {}) as { dil?: string }).dil; const dil = iste === 'en' || iste === 'tr' ? iste : dilKodu(h.tercih_dili); // YG-1205: iki dil de sunulur
    const { rows } = await b.db.query(`SELECT kod, dil, surum, govde FROM hukuki_metin WHERE kod = $1 AND surum = $2 ORDER BY (dil = $3) DESC LIMIT 1`, [kod, surum, dil]);
    return rows[0];
  });

  async function grubuAl(kullanici: string) {
    const { rows } = await b.db.query(`SELECT kullanici_grubu, tercih_dili FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici]);
    return rows[0];
  }

  // YG-1396 (G2-7): Çözüm Ortağı portal rehberi; imza yok, "Okudum, anladım" beyanı kaydedilir.
  // YG-1396: gerekli eğitimler ilk giriş adımında okunur ve beyan edilir; imza alınmaz.
  s.get('/ilk-giris/egitim', serbest, async (i) => gerekliEgitimler(b.db, i.oturum!.kullanici));
  s.post('/ilk-giris/egitim/:id', serbest, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = (await gerekliEgitimler(b.db, o.kullanici)).find((x) => x.kimlik === id); if (!d) return y.code(404).send({ hata: 'Ders bulunamadı.' });
    await akademiBeyanKayitEkle(b.db, { ders_ref: id, surum: d.surum, personel_ref: o.kullanici }, [], { catismadaGec: true }); // AKD-Ö1: yeniden beyanın kanıtı aşağıdaki denetim izi kaydıdır
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Eğitim Katılım Beyanı', nesneTuru: 'Akademi', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { eksik: await eksikAdimlar(b.db, o.kullanici) };
  });

  s.post('/ilk-giris/rehber', serbest, async (i, y) => {
    const o = i.oturum!; const h = await grubuAl(o.kullanici);
    if (!rehberAdimiVar(h.kullanici_grubu)) return y.code(409).send({ hata: 'Bu adım hesabınız için gerekli değildir.' });
    if ((i.body as { okudum?: boolean } | undefined)?.okudum !== true) return y.code(400).send({ hata: 'Devam etmek için "Okudum, anladım." kutusunu işaretleyiniz.' });
    await hesapGuncelle(b.db, { kimlik: o.kullanici, portal_rehberi_beyani: null }, { portal_rehberi_beyani: SIMDI });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Portal Rehberi Beyanı', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { eksik: await eksikAdimlar(b.db, o.kullanici) };
  });

  s.post('/ilk-giris/kosullar', serbest, async (i, y) => {
    if ((i.body as { kabul?: unknown } | undefined)?.kabul !== true) return y.code(400).send({ hata: 'Kullanım Koşullarını açıp sonundaki kutucuğu işaretleyiniz.' });
    const o = i.oturum!; const h = await grubuAl(o.kullanici);
    if (!disKullanici(h.kullanici_grubu)) return y.code(409).send({ hata: 'Bu adım hesabınız için gerekli değildir.' });
    const surum = await sonSurum(b.db, 'PRT-01');
    await b.db.query(`INSERT INTO kullanim_kosullari_kabulu (kullanici_ref, prt_surumu, dil) VALUES ($1,$2,$3)`, [o.kullanici, surum, h.tercih_dili]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kullanım Koşulları Kabul Edildi', nesneKimligi: `PRT-01 ${surum}`, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { eksik: await eksikAdimlar(b.db, o.kullanici) };
  });

  s.post('/ilk-giris/aydinlatma', serbest, async (i, y) => {
    // CEO 16.12.2026: tam metnin sonundaki "okudum, bilgilendim" kutusu işaretlenmeden kayıt yazılmaz.
    if ((i.body as { bilgilendim?: unknown } | undefined)?.bilgilendim !== true) return y.code(400).send({ hata: 'Aydınlatma Metnini açıp sonundaki kutucuğu işaretleyiniz.' });
    const o = i.oturum!; const h = await grubuAl(o.kullanici);
    const kod = aydinlatmaKodu(h.kullanici_grubu); const surum = await sonSurum(b.db, kod);
    const grup = h.kullanici_grubu === 'LGM İç Rolü' ? 'Çalışan' : h.kullanici_grubu.startsWith('Bireysel') ? 'Müşteri' : 'İş ortağı (İş Birliği Firması, sigorta brokeri, sigorta acentesi)';
    await b.db.query(`INSERT INTO aydinlatma_kaydi (ilgili_kisi_ref, ilgili_kisi_grubu, aydinlatma_metni, metin_surumu, dil, sunum_kanali, onay_adimi, islem_amaci) VALUES ($1,$2,$3,$4,$5,'Web','İlk Giriş','YATONET 360 kullanımı')`, [o.kullanici, grup, kod, surum, h.tercih_dili]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Aydınlatma Bilgilendim', nesneKimligi: `${kod} ${surum}`, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { eksik: await eksikAdimlar(b.db, o.kullanici) };
  });

  /** Rıza isteğe bağlıdır; boş seçim de geçerlidir ve hizmeti etkilemez (YG-1207, KVKK-10). */
  s.post('/ilk-giris/izinler', serbest, async (i, y) => {
    const o = i.oturum!; const h = await grubuAl(o.kullanici);
    if (!izinAdimiVar(h.kullanici_grubu)) return y.code(409).send({ hata: 'Kurumsal kullanıcı için açık rıza adımı bulunmamaktadır.' });
    const g = (i.body ?? {}) as { amaclar?: string[]; kanallar?: string[]; ozelGunler?: string[] };
    const kayitlar: [string, string | null, string | null][] = [];
    if (rizaBicimi(h.kullanici_grubu) === 'pazarlama') {
      const amaclar = (g.amaclar ?? []).filter((a) => AMACLAR.includes(a));
      const kanallar = (g.kanallar ?? []).filter((k) => KANALLAR.includes(k));
      for (const a of amaclar) kayitlar.push(['Pazarlama açık rızası', a, null]);
      if (amaclar.length) for (const k of kanallar) kayitlar.push(['Ticari elektronik ileti onayı', null, k]);
    } else {
      for (const t of (g.ozelGunler ?? []).filter((x) => OZEL_GUN.includes(x))) kayitlar.push([t, null, null]);
    }
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      for (const [tur, amac, kanal] of kayitlar) await acikRizaKayitEkle(c, { ilgili_kisi_ref: o.kullanici, riza_turu: tur, amac: amac, kanal: kanal, kaynak: 'İlk Giriş Ekranı', metin_surumu: 'R00', onay_adimi: 'İlk Giriş' }, []);
      await hesapGuncelle(c, { kimlik: o.kullanici }, { izin_adimi_zamani: SIMDI });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İsteğe Bağlı İzinler', yeni: { adet: kayitlar.length }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    return { eksik: await eksikAdimlar(b.db, o.kullanici) };
  });
}
