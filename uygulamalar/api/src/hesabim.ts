import type { Pool } from 'pg';
import { epostaGecerli } from './eposta.js';
import type { FastifyInstance } from 'fastify';
import { KURAL } from './ayarlar.js';
import { rizaBicimi } from './adimlar.js';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { kimlikNormalle } from './kimlik.js';
import { ozet, rastgeleBelirtec } from './kripto.js';
import { metinGetir } from './metin.js';
import { randomInt } from 'node:crypto';
import { parolaDogrula, parolaKuraliHatasi, parolaOzetle } from './parola.js';
import { SIMDI, hesapGuncelle, oturumlariSonlandir, parolaYaz } from './kimlik_arayuz.js';

const AMACLAR = ['Bakım ve sezon hatırlatmaları', 'Hizmet ve kampanya tanıtımları'];
const KANALLAR = ['SMS', 'E-posta', 'Telefon']; // WA-PZR-1: WhatsApp ticari ileti kanalı değildir (yalnız işlem bildirimi kanalı)
/** WA-PZR-1: daha önce verilmiş WhatsApp ticari ileti onayı profilde yalnız geri alınabilmek için görünür; yeni onay verilmez. */
const ESKI_WA = { tur: 'Ticari elektronik ileti onayı', amac: null, kanal: 'WhatsApp' };
const OZEL_GUN = ['Özel gün – Doğum günü paylaşımı', 'Özel gün – Evlilik yıl dönümü paylaşımı', 'Özel gün – İşe giriş yıl dönümü paylaşımı'];
const GENEL = 'Kayıtlı bir hesap varsa parola yenileme bağlantısı gönderilmiştir.';

/** Listede olan seçenek anahtarı: "tür|amaç|kanal". Liste sunucudadır; istemci başka rıza türü üretemez. */
function secenekler(grup: string): { tur: string; amac: string | null; kanal: string | null }[] {
  if (rizaBicimi(grup) === 'ozel_gun') return OZEL_GUN.map((tur) => ({ tur, amac: null, kanal: null }));
  return [
    ...AMACLAR.map((amac) => ({ tur: 'Pazarlama açık rızası', amac, kanal: null })),
    ...KANALLAR.map((kanal) => ({ tur: 'Ticari elektronik ileti onayı', amac: null, kanal })),
  ];
}

export function hesabimYollari(s: FastifyInstance, b: Baglam) {
  // YG-1156. Yanıt her durumda aynıdır; hesabın varlığı anlaşılmaz.
  s.post('/kimlik/parola-talep', async (i) => {
    const n = kimlikNormalle(String(((i.body ?? {}) as { kimlik?: string }).kimlik ?? ''));
    const { rows } = n.eposta || n.telefon
      ? await b.db.query(`SELECT kimlik, e_posta, cep_telefonu, hesap_durumu FROM kullanici_hesabi WHERE ${n.eposta ? 'lower(e_posta COLLATE "C") = $1' : 'cep_telefonu = $1'}`, [n.eposta ?? n.telefon])
      : { rows: [] as any[] };
    const h = rows[0];
    if (!h || h.hesap_durumu !== 'Aktif') return { mesaj: GENEL };
    const son = await b.db.query(`SELECT 1 FROM parola_sifirlama WHERE kullanici_ref = $1 AND olusturma_zamani > now() - make_interval(secs => $2)`, [h.kimlik, KURAL.smsYenidenGonderimSn]);
    if (son.rowCount) return { mesaj: GENEL };
    const belirtec = rastgeleBelirtec();
    await b.db.query(`INSERT INTO parola_sifirlama (kullanici_ref, belirtec_ozeti, son_gecerlilik) VALUES ($1,$2, now() + make_interval(mins => $3))`, [h.kimlik, ozet(belirtec), KURAL.parolaSifirlamaDk]);
    const baglanti = `${b.webAdresi}/#parola=${belirtec}`;
    const metin = `YATONET 360 parola yenileme bağlantınız (${KURAL.parolaSifirlamaDk} dakika geçerlidir): ${baglanti} Bu talebi siz yapmadıysanız dikkate almamanızı rica ederiz. LGM parolanızı sormaz.`;
    if (h.e_posta) await b.eposta.gonder(h.e_posta, metin); else await b.sms.gonder(h.cep_telefonu, metin);
    await izYaz(b.db, { aktor: h.kimlik, eylem: 'Parola Yenileme Talebi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { mesaj: GENEL };
  });

  // İkinci faktör değişmez; yeni parolayla girişte doğrulama kodu yine istenir.
  s.post('/kimlik/parola-yenile', async (i, y) => {
    const { belirtec, parola } = (i.body ?? {}) as { belirtec?: string; parola?: string };
    const kural = parolaKuraliHatasi(parola ?? '');
    if (kural) return y.code(400).send({ hata: kural });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = await c.query(
        `UPDATE parola_sifirlama SET kullanilma_zamani = now() WHERE belirtec_ozeti = $1 AND kullanilma_zamani IS NULL AND son_gecerlilik > now() RETURNING kullanici_ref`, [ozet(String(belirtec ?? ''))]);
      if (!t.rowCount) { await c.query('ROLLBACK'); return y.code(410).send({ hata: 'Bu bağlantı geçersiz veya süresi dolmuştur; yeniden talep ediniz.' }); }
      const k = t.rows[0].kullanici_ref as string;
      const h = await parolaYaz(c, k, await parolaOzetle(parola!), { basarisiz_giris_sayisi: 0, kilit_bitis_zamani: null, guncelleme_zamani: SIMDI }, ['e_posta', 'cep_telefonu']);
      await oturumlariSonlandir(c, { kullanici: k }, 'Güvenlik sınırlaması');
      await izYaz(c, { aktor: k, eylem: 'Parola Yenilendi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      const bildirim = `YATONET 360 parolanız değiştirilmiştir. Bu işlemi siz yapmadıysanız ${(await (await import('./sirket_bilgisi.js')).kurumsalHatMetni(b.db))} arayınız.`; // DSH-1
      if (h.rows[0].e_posta) await b.eposta.gonder(h.rows[0].e_posta, bildirim); else await b.sms.gonder(h.rows[0].cep_telefonu, bildirim);
      return { tamam: true };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  const oturumlu = { preHandler: tamOturumGerekli(b) };

  s.get('/profil', oturumlu, async (i) => {
    const o = i.oturum!;
    const { rows } = await b.db.query(`SELECT ad_soyad, e_posta, cep_telefonu, tercih_dili, bildirim_kanali FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici]);
    const r = await b.db.query(`SELECT riza_turu, amac, kanal FROM acik_riza WHERE ilgili_kisi_ref = $1 AND durum = 'Verildi'`, [o.kullanici]);
    const izinVar = o.grup === 'LGM İç Rolü' || o.grup.startsWith('Bireysel');
    const gecmis = (await b.db.query(`SELECT tur, deger, gecerli, to_char(olusturma_zamani AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY') baslangic, to_char(gecersiz_zamani AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY') bitis FROM ana_iletisim_gecmisi WHERE kayit_turu = 'Kullanıcı' AND kayit_ref = $1 AND NOT gecerli ORDER BY gecersiz_zamani DESC`, [o.kullanici])).rows;
    return { iletisimGecmisi: gecmis,
      adSoyad: rows[0].ad_soyad, ePosta: rows[0].e_posta, telefon: rows[0].cep_telefonu, dil: rows[0].tercih_dili === 'İngilizce' ? 'en' : 'tr', kanal: rows[0].bildirim_kanali, dis: o.grup !== 'LGM İç Rolü',
      izinler: izinVar ? [...secenekler(o.grup), ...(r.rows.some((v) => v.riza_turu === ESKI_WA.tur && v.kanal === ESKI_WA.kanal) ? [ESKI_WA] : [])].map((x) => ({ ...x, verildi: r.rows.some((v) => v.riza_turu === x.tur && v.amac === x.amac && v.kanal === x.kanal) })) : [],
    };
  });

  // K33 (U1-020): ilk kullanım turu bitirildi ya da atlandı; hesapta işaretlenir, başka cihazda yeniden açılmaz.
  s.post('/profil/ilk-tur', oturumlu, async (i) => {
    const bitti = ((i.body ?? {}) as { bitti?: unknown }).bitti !== false;
    await hesapGuncelle(b.db, { kimlik: i.oturum!.kullanici }, { ilk_tur_bitti: bitti, guncelleme_zamani: SIMDI });
    return { bitti };
  });

  // CEO 16.12.2026: hatırlatma kutusu ayarı (açık/kapalı, toplantıdan ve işin son tarihinden kaç dakika önce).
  s.post('/profil/hatirlatma', oturumlu, async (i, y) => {
    const g = (i.body ?? {}) as { acik?: unknown; toplantiDk?: unknown; isDk?: unknown };
    const tam = (x: unknown, a: number, z: number) => typeof x === 'number' && Number.isInteger(x) && x >= a && x <= z;
    if (typeof g.acik !== 'boolean' || !tam(g.toplantiDk, 5, 120) || !tam(g.isDk, 15, 1440)) return y.code(400).send({ hata: 'Hatırlatma ayarını kontrol ediniz: toplantı için 5–120 dakika, iş için 15–1.440 dakika.' });
    const ayar = { acik: g.acik, toplantiDk: g.toplantiDk, isDk: g.isDk };
    await hesapGuncelle(b.db, { kimlik: i.oturum!.kullanici }, { hatirlatma_ayari: JSON.stringify(ayar), guncelleme_zamani: SIMDI });
    return { ayar };
  });

  s.post('/profil/dil', oturumlu, async (i, y) => {
    const { dil } = (i.body ?? {}) as { dil?: string };
    if (dil !== 'tr' && dil !== 'en') return y.code(400).send({ hata: 'Geçersiz dil.' });
    await hesapGuncelle(b.db, { kimlik: i.oturum!.kullanici }, { tercih_dili: dil === 'en' ? 'İngilizce' : 'Türkçe', guncelleme_zamani: SIMDI });
    return { tamam: true };
  });

  // YG-1211: tek adımda verilir veya geri alınır; önceki kayıt silinmez (YG-1210).
  // YG-1156, EP-M1: kod yeni adrese, uyarı eski adrese.
  s.post('/profil/eposta-talep', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { yeni?: string; parola?: string };
    if (!g.yeni || !epostaGecerli(g.yeni)) return y.code(400).send({ hata: 'E-posta adresini kontrol etmenizi rica ederiz.' });
    const h = (await b.db.query(`SELECT e_posta, cep_telefonu, parola_ozeti FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
    if (h.parola_ozeti && !(await parolaDogrula(h.parola_ozeti, g.parola ?? ''))) { await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Değişikliği Talebi', sonuc: 'Başarısız', adres: i.ip, iliski: i.id }); return y.code(403).send({ hata: 'Parola doğrulanamadı.' }); }
    if ((await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1 COLLATE "C")`, [g.yeni])).rowCount) return y.code(409).send({ hata: 'Bu e-posta adresiyle işlem yapılamıyor; başka bir adres girmenizi rica ederiz.' });
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await b.db.query(`INSERT INTO eposta_degisikligi (kullanici_ref, yeni_eposta, kod_ozeti, son_gecerlilik) VALUES ($1,$2,$3, now() + interval '15 minutes') ON CONFLICT (kullanici_ref) DO UPDATE SET yeni_eposta = EXCLUDED.yeni_eposta, kod_ozeti = EXCLUDED.kod_ozeti, son_gecerlilik = EXCLUDED.son_gecerlilik, deneme = 0`, [o.kullanici, g.yeni, ozet(`${o.kullanici}${kod}`)]);
    await b.eposta.gonder(g.yeni, await metinGetir(b.db, 'BLD-89', 'tr', { Kod: kod }));
    const uyari = await metinGetir(b.db, 'BLD-90', 'tr'); if (h.e_posta) await b.eposta.gonder(h.e_posta, uyari); else if (h.cep_telefonu) await b.sms.gonder(h.cep_telefonu, uyari);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Değişikliği Talebi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/profil/eposta-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const kod = ((i.body ?? {}) as { kod?: string }).kod ?? '';
    const r = (await b.db.query(`SELECT yeni_eposta, kod_ozeti, deneme FROM eposta_degisikligi WHERE kullanici_ref = $1 AND son_gecerlilik > now()`, [o.kullanici])).rows[0];
    if (!r || r.deneme >= 5) return y.code(400).send({ hata: 'Kod hatalı veya süresi dolmuş.' });
    if (ozet(`${o.kullanici}${kod}`) !== r.kod_ozeti) { await b.db.query(`UPDATE eposta_degisikligi SET deneme = deneme + 1 WHERE kullanici_ref = $1`, [o.kullanici]); return y.code(400).send({ hata: 'Kod hatalı veya süresi dolmuş.' }); }
    await hesapGuncelle(b.db, { kimlik: o.kullanici }, { e_posta: r.yeni_eposta });
    await b.db.query(`DELETE FROM eposta_degisikligi WHERE kullanici_ref = $1`, [o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'E-posta Değiştirildi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // OND-06 (29.12.2026): dış kullanıcı cep telefonunu değiştirir. Yeni numaraya 6 haneli SMS kodu gider (15 dakika, 5 deneme); eski numaraya uyarı SMS'i gider.
  // Kod doğrulanınca hesabın telefonu, kullanıcı adı eski telefonsa kullanıcı adı da güncellenir; eski ve yeni numara denetim izine yazılır.
  s.post('/profil/telefon-talep', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup === 'LGM İç Rolü') return y.code(403).send({ hata: 'LGM personelinin telefonu İnsan Kaynakları kaydından güncellenir.' });
    const n = kimlikNormalle(((i.body ?? {}) as { yeni?: string }).yeni ?? '');
    if (!n.telefon) return y.code(400).send({ hata: 'Cep telefonu numarasını başında ülke kodu olacak şekilde giriniz (Örnek: +90 5xx xxx xx xx).' });
    const h = (await b.db.query(`SELECT cep_telefonu FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
    if (h?.cep_telefonu === n.telefon) return y.code(400).send({ hata: 'Bu numara zaten hesabınızda kayıtlıdır.' });
    if ((await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE cep_telefonu = $1 OR kullanici_adi = $1`, [n.telefon])).rowCount) return y.code(409).send({ hata: 'Bu numarayla işlem yapılamıyor; başka bir numara girmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM telefon_degisikligi WHERE kullanici_ref = $1 AND son_gecerlilik > now() + interval '14 minutes'`, [o.kullanici])).rowCount) return y.code(429).send({ hata: 'Yeni kod için bir dakika bekleyiniz.' });
    const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await b.db.query(`INSERT INTO telefon_degisikligi (kullanici_ref, yeni_telefon, kod_ozeti, son_gecerlilik) VALUES ($1,$2,$3, now() + interval '15 minutes') ON CONFLICT (kullanici_ref) DO UPDATE SET yeni_telefon = EXCLUDED.yeni_telefon, kod_ozeti = EXCLUDED.kod_ozeti, son_gecerlilik = EXCLUDED.son_gecerlilik, deneme = 0`, [o.kullanici, n.telefon, ozet(`${o.kullanici}${kod}`)]);
    await b.sms.gonder(n.telefon, `YATONET 360 telefon değişikliği doğrulama kodunuz: ${kod}. Kodu kimseyle paylaşmayınız; LGM sizden kod istemez.`);
    if (h?.cep_telefonu) await b.sms.gonder(h.cep_telefonu, 'YATONET 360 hesabınızdaki cep telefonu için değişiklik talebi alındı. Bu talep size ait değilse bizimle hemen iletişime geçiniz.');
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Telefon Değişikliği Talebi', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/profil/telefon-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const kod = ((i.body ?? {}) as { kod?: string }).kod ?? '';
    const r = (await b.db.query(`SELECT yeni_telefon, kod_ozeti, deneme FROM telefon_degisikligi WHERE kullanici_ref = $1 AND son_gecerlilik > now()`, [o.kullanici])).rows[0];
    if (!r || r.deneme >= 5) return y.code(400).send({ hata: 'Kod hatalı veya süresi dolmuş.' });
    if (ozet(`${o.kullanici}${kod}`) !== r.kod_ozeti) { await b.db.query(`UPDATE telefon_degisikligi SET deneme = deneme + 1 WHERE kullanici_ref = $1`, [o.kullanici]); return y.code(400).send({ hata: 'Kod hatalı veya süresi dolmuş.' }); }
    const h = (await b.db.query(`SELECT cep_telefonu, kullanici_adi FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
    await hesapGuncelle(b.db, { kimlik: o.kullanici }, { cep_telefonu: r.yeni_telefon, ...(h.cep_telefonu && h.kullanici_adi === h.cep_telefonu ? { kullanici_adi: r.yeni_telefon } : {}) });
    await b.db.query(`DELETE FROM telefon_degisikligi WHERE kullanici_ref = $1`, [o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Telefon Değiştirildi', nesneTuru: 'Kullanıcı', nesneKimligi: o.kullanici, eski: { cep_telefonu: h.cep_telefonu }, yeni: { cep_telefonu: r.yeni_telefon }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/profil/izin', oturumlu, async (i, y) => {
    const o = i.oturum!;
    const { tur, amac, kanal, ver } = (i.body ?? {}) as { tur?: string; amac?: string | null; kanal?: string | null; ver?: boolean };
    const sec = [...secenekler(o.grup), ...(ver ? [] : [ESKI_WA])].find((x) => x.tur === tur && x.amac === (amac ?? null) && x.kanal === (kanal ?? null));
    if (!sec || !(o.grup === 'LGM İç Rolü' || o.grup.startsWith('Bireysel'))) return y.code(400).send({ hata: 'Geçersiz izin.' });
    const kos = `ilgili_kisi_ref = $1 AND riza_turu = $2 AND amac IS NOT DISTINCT FROM $3 AND kanal IS NOT DISTINCT FROM $4 AND durum = 'Verildi'`;
    const prm = [o.kullanici, sec.tur, sec.amac, sec.kanal];
    if (ver) {
      if (!(await b.db.query(`SELECT 1 FROM acik_riza WHERE ${kos}`, prm)).rowCount) {
        await b.db.query(`INSERT INTO acik_riza (ilgili_kisi_ref, riza_turu, amac, kanal, kaynak, metin_surumu, onay_adimi) VALUES ($1,$2,$3,$4,'Profil','R00','Profil')`, prm);
      }
    } else {
      await b.db.query(`UPDATE acik_riza SET durum = 'Geri Alındı', geri_alma_zamani = now(), geri_alma_kanali = 'YATONET 360 profili', gonderim_engeli = true WHERE ${kos}`, prm);
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: ver ? 'İzin Verildi' : 'İzin Geri Alındı', nesneKimligi: [sec.tur, sec.amac, sec.kanal].filter(Boolean).join(' · '), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}

/**
 * YG-1208, YG-1211, YG-1329: ticari elektronik ileti onayları ve geri almaları İYS'ye bildirilir (İYS hizmet sağlayıcı API'si).
 * SMS ve WhatsApp MESAJ, E-posta EPOSTA, Telefon ARAMA türüne gider; geri alma RET olarak bildirilir. İYS'den gelen geri alma geri bildirilmez.
 * Ortam: IYS_KULLANICI, IYS_PAROLA, IYS_KODU, IYS_MARKA_KODU, isteğe bağlı IYS_API_ADRESI (varsayılan https://api.iys.org.tr); eksikse çalışmaz.
 */
export const IYS_TURU: Record<string, string> = { SMS: 'MESAJ', WhatsApp: 'MESAJ', 'E-posta': 'EPOSTA', Telefon: 'ARAMA' };
type IysGetir = (adres: string, s: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ status: number; text(): Promise<string> }>;
const iysZaman = (z: Date) => new Date(z.getTime() + 3 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
export function iysTelefon(t: string | null): string | null {
  const r = (t ?? '').replace(/\D/g, ''); const n = r.startsWith('90') ? r.slice(2) : r.startsWith('0') ? r.slice(1) : r;
  return /^5\d{9}$/.test(n) ? `+90${n}` : null;
}
export async function iysBildirimIsle(db: Pool, e: Record<string, string | undefined>, getir: IysGetir = fetch as unknown as IysGetir): Promise<{ gonderilen: number; atlanan: number; hata: number }> {
  const s = { gonderilen: 0, atlanan: 0, hata: 0 };
  // NetGSM üzerinden (LGM'nin İYS yolu, CEO 04.12.2026): NETGSM_API_ANAHTARI ve IYS_MARKA_KODU yeterlidir. NGS-1: LGM reklam iletisi göndermediğinden İYS alınmadı; marka kodu yoksa çalışmaz.
  if (e.NETGSM_API_ANAHTARI && e.IYS_MARKA_KODU) return iysNetgsmIsle(db, e, getir as never);
  if (!e.IYS_KULLANICI || !e.IYS_PAROLA || !e.IYS_KODU || !e.IYS_MARKA_KODU) return s;
  const kok = (e.IYS_API_ADRESI || 'https://api.iys.org.tr').replace(/\/$/, '');
  const { rows } = await db.query(`SELECT r.kimlik, r.kanal, r.durum, r.onay_zamani, r.geri_alma_zamani, r.geri_alma_kanali, h.e_posta, h.cep_telefonu FROM acik_riza r JOIN kullanici_hesabi h ON h.kimlik = r.ilgili_kisi_ref
    WHERE r.riza_turu = 'Ticari elektronik ileti onayı' AND r.imha_zamani IS NULL AND (r.iys_bildirim_zamani IS NULL OR (r.durum = 'Geri Alındı' AND r.geri_alma_zamani > r.iys_bildirim_zamani)) ORDER BY coalesce(r.geri_alma_zamani, r.onay_zamani) LIMIT 200`);
  if (!rows.length) return s;
  let jeton: string | null = null;
  for (const r of rows) {
    const tur = IYS_TURU[r.kanal as string]; const alici = tur === 'EPOSTA' ? (r.e_posta as string | null)?.trim().toLowerCase() || null : iysTelefon(r.cep_telefonu);
    if (!tur || !alici || (r.durum === 'Geri Alındı' && r.geri_alma_kanali === 'İYS')) { await db.query(`UPDATE acik_riza SET iys_bildirim_zamani = now() WHERE kimlik = $1`, [r.kimlik]); s.atlanan++; continue; }
    try {
      if (!jeton) {
        const t = await getir(`${kok}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: e.IYS_KULLANICI, password: e.IYS_PAROLA, grant_type: 'password' }), signal: AbortSignal.timeout(15_000) }); // DNT-149
        if (t.status !== 200) throw new Error(`İYS yetkilendirme ${t.status}`);
        jeton = (JSON.parse(await t.text()) as { access_token: string }).access_token;
      }
      const ret = r.durum === 'Geri Alındı';
      const y = await getir(`${kok}/sps/${encodeURIComponent(e.IYS_KODU)}/brands/${encodeURIComponent(e.IYS_MARKA_KODU)}/consents`, { method: 'POST', signal: AbortSignal.timeout(15_000), headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
        body: JSON.stringify({ consentDate: iysZaman(new Date(ret ? r.geri_alma_zamani : r.onay_zamani)), source: 'HS_WEB', recipient: alici, recipientType: 'BIREYSEL', status: ret ? 'RET' : 'ONAY', type: tur }) });
      if (y.status < 200 || y.status >= 300) throw new Error(`İYS ${y.status}: ${(await y.text()).slice(0, 200)}`);
      await db.query(`UPDATE acik_riza SET iys_bildirim_zamani = now() WHERE kimlik = $1`, [r.kimlik]); s.gonderilen++;
    } catch { s.hata++; }
  }
  return s;
}

/** NetGSM İYS API'si (/iys/v1/consents; en çok 500 izin; path SMSAPI, source HS_WEB). İYS'nin reddettiği kayıt (erroritem) bildirilmemiş kalır. */
async function iysNetgsmIsle(db: Pool, e: Record<string, string | undefined>, getir: import('./sms.js').Getirici): Promise<{ gonderilen: number; atlanan: number; hata: number }> {
  const s = { gonderilen: 0, atlanan: 0, hata: 0 };
  const { rows } = await db.query(`SELECT r.kimlik, r.kanal, r.durum, r.onay_zamani, r.geri_alma_zamani, r.geri_alma_kanali, h.e_posta, h.cep_telefonu FROM acik_riza r JOIN kullanici_hesabi h ON h.kimlik = r.ilgili_kisi_ref
    WHERE r.riza_turu = 'Ticari elektronik ileti onayı' AND r.imha_zamani IS NULL AND (r.iys_bildirim_zamani IS NULL OR (r.durum = 'Geri Alındı' AND r.geri_alma_zamani > r.iys_bildirim_zamani)) ORDER BY coalesce(r.geri_alma_zamani, r.onay_zamani) LIMIT 500`);
  const gidecek: { kimlik: string; izin: object }[] = [];
  for (const r of rows) {
    const tur = IYS_TURU[r.kanal as string]; const alici = tur === 'EPOSTA' ? (r.e_posta as string | null)?.trim().toLowerCase() || null : iysTelefon(r.cep_telefonu);
    if (!tur || !alici || (r.durum === 'Geri Alındı' && r.geri_alma_kanali === 'İYS')) { await db.query(`UPDATE acik_riza SET iys_bildirim_zamani = now() WHERE kimlik = $1`, [r.kimlik]); s.atlanan++; continue; }
    const ret = r.durum === 'Geri Alındı';
    gidecek.push({ kimlik: r.kimlik, izin: { recipient: alici, recipientType: 'BIREYSEL', type: tur, source: 'HS_WEB', status: ret ? 'RET' : 'ONAY', consentDate: iysZaman(new Date(ret ? r.geri_alma_zamani : r.onay_zamani)) } });
  }
  if (!gidecek.length) return s;
  try {
    const { netgsmIstek } = await import('./sms.js'); const { randomUUID } = await import('node:crypto');
    const y = await netgsmIstek(e, getir, '/iys/v1/consents', { brandCode: Number(e.IYS_MARKA_KODU), path: 'SMSAPI', refId: randomUUID(), permissions: gidecek.map((x) => x.izin) });
    const j = y.json as { success?: boolean; data?: { erroritem?: { index: number }[] } };
    if (y.status < 200 || y.status >= 300 || j.success === false) { s.hata += gidecek.length; return s; }
    const red = new Set((j.data?.erroritem ?? []).map((x) => x.index));
    for (const [i, x] of gidecek.entries()) { if (red.has(i)) { s.hata++; continue; } await db.query(`UPDATE acik_riza SET iys_bildirim_zamani = now() WHERE kimlik = $1`, [x.kimlik]); s.gonderilen++; }
  } catch { s.hata += gidecek.length; }
  return s;
}
