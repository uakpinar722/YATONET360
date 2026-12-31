import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import { bildir, disGonder } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { davetOlustur } from './ilk_giris.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { izinGerekli } from './yetki.js';
import { telefonE164 } from './sms.js';
import { bankaHesabiAc, ibanGecerli } from './ticari.js';
import { listeEngeli, listeTamamla } from './odeme.js';
import { dosyaErisimi } from './dosya.js';
import { UUID } from './yat.js';
import { SIMDI, kurulusGuncelle, kurulusKullaniciEkleKurumHesap } from './firma_arayuz.js';
import { hesapGuncelle, oturumlariSonlandir } from './kimlik_arayuz.js';
import { esit, tedarikciFaturasiKayitGuncelle } from './odeme_arayuz.js';
import { R2 } from './para.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const EPOSTA = { test: (x: string) => epostaGecerli(x) }; // EPS-1: ortak doğrulayıcı
const GRUPLAR: Record<string, { grup: string; rol: string }> = {
  'Çözüm Ortağı': { grup: 'İş Birliği Firması', rol: 'Firma Yetkilisi' },
  Tedarikçi: { grup: 'Tedarikçi', rol: 'Tedarikçi Kullanıcısı' },
  Tesis: { grup: 'Tesis Yetkilisi (Marina, Tersane, Çekek Sahası)', rol: 'Tesis Yetkilisi' },
};
const MUHASEBE = ['Muhasebe ve Finans Uzmanı'];
/** SDL-M10: kurum bilgi değişikliğinde onaya giden alanlar (vergi); diğerleri hemen geçerli. */
const ONAYLI_ALAN = ['vergi_no', 'vergi_dairesi'];
const ALAN_ADI: Record<string, string> = { kurumsal_eposta: 'Kurumsal E-posta', kurumsal_telefon: 'Kurumsal Telefon', il: 'İl', ilce: 'İlçe', vergi_no: 'Vergi Numarası', vergi_dairesi: 'Vergi Dairesi' };
const rolSahipleriAl = async (c: import('pg').PoolClient, rol: string) => (await import('./makam.js')).rolSahipleri(c, await rolId(c, rol));
let webAdresi = '';

// YG-1004: LGM teyidinde hesap ve 7 gün geçerli davet açılır; bağlantı yalnız kişinin e-postasına gider.
kapanisKaydet('Kurum Kullanıcı Teyidi', async (c, k, karar) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return; // ara kademe geçişi kaydı değiştirmez
  const t = (await c.query(`SELECT t.*, u.kayit_rolu, u.ticari_unvan FROM kurum_kullanici_talebi t JOIN kurulus u ON u.kimlik = t.kurulus_ref WHERE t.kimlik = $1 AND t.durum = 'Teyit Bekliyor'`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') {
    const g = GRUPLAR[t.kayit_rolu]!;
    const { kimlik, belirtec } = await davetOlustur(c, { adSoyad: t.ad_soyad, eposta: t.eposta, telefon: t.telefon ?? undefined, grup: g.grup, rol: g.rol, olusturan: t.talep_eden_ref });
    await kurulusKullaniciEkleKurumHesap(c, [t.kurulus_ref, kimlik]);
    await c.query(`UPDATE kurum_kullanici_talebi SET durum = 'Açıldı', kullanici_ref = $2, karar_zamani = now() WHERE kimlik = $1`, [t.kimlik, kimlik]);
    await disGonder(c, { olay: `kurum-davet:${t.kimlik}`, eposta: t.eposta, konu: 'YATONET 360 Hesabınız', metin: `LİMİT GLOBAL MARINE: ${t.ticari_unvan} adına YATONET 360 hesabınız açılmıştır. İlk girişinizi 7 gün içinde aşağıdaki bağlantıdan yapmanızı rica ederiz. ${webAdresi}/#davet=${belirtec}`, acil: true });
  } else await c.query(`UPDATE kurum_kullanici_talebi SET durum = 'Reddedildi', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  await bildir(c, { olay: `kurum-kullanici:${t.kimlik}`, kullanicilar: [t.talep_eden_ref], baslik: `Kullanıcı Talebi: ${t.ad_soyad}`, ozet: karar === 'Onayla' ? 'Hesap açıldı, davet gönderildi.' : 'Talep kabul edilmedi.' });
});

// YG-425: firma bilgi değişikliği Paydaş Yönetimi Uzmanı teyidiyle işlenir; önceki değer kayıtta kalır.
kapanisKaydet('Kurum Bilgi Değişikliği', async (c, k, karar) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return; // ara kademe geçişi kaydı değiştirmez
  const t = (await c.query(`SELECT * FROM kurum_bilgi_talebi WHERE kimlik = $1 AND durum = 'Teyit Bekliyor'`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') {
    const sutun = ({ kurumsal_eposta: 'kurumsal_eposta', kurumsal_telefon: 'kurumsal_telefon', il: 'il', ilce: 'ilce', vergi_no: 'vergi_no', vergi_dairesi: 'vergi_dairesi' } as Record<string, string>)[t.alan]!;
    await kurulusGuncelle(c, { kimlik: t.kurulus_ref }, { [sutun]: t.yeni_deger, guncelleme_zamani: SIMDI });
  }
  await c.query(`UPDATE kurum_bilgi_talebi SET durum = $2, karar_zamani = now() WHERE kimlik = $1`, [t.kimlik, karar === 'Onayla' ? 'İşlendi' : 'Reddedildi']);
  await bildir(c, { olay: `kurum-bilgi:${t.kimlik}`, kullanicilar: [t.talep_eden_ref], baslik: 'Bilgi Değişikliği Talebi', ozet: karar === 'Onayla' ? 'Talebiniz işlendi.' : 'Talebiniz kabul edilmedi.' });
});

// K-178: itirazı Genel Müdür Yardımcısı karara bağlar (R01: kabul kararını Strateji ve Paydaş İlişkileri Direktörü verir); kabulde başvuru yeniden incelemeye döner.
kapanisKaydet('Firma Kabul İtirazı', async (c, k, karar) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return; // ara kademe geçişi kaydı değiştirmez
  const t = (await c.query(`SELECT * FROM kurum_kabul_itirazi WHERE kimlik = $1 AND durum = 'İncelemede'`, [k.nesne_kimligi])).rows[0];
  if (!t) return;
  if (karar === 'Onayla') await kurulusGuncelle(c, { kimlik: t.kurulus_ref }, { kayit_asamasi: 'İncelemede', kabul_karar_zamani: null, guncelleme_zamani: SIMDI });
  await c.query(`UPDATE kurum_kabul_itirazi SET durum = $2, karar_zamani = now(), itiraz_karari = coalesce(itiraz_karari, $3) WHERE kimlik = $1`, [t.kimlik, karar === 'Onayla' ? 'Kabul Edildi' : 'Reddedildi', karar === 'Onayla' ? 'Kabul' : 'Ret']);
  await bildir(c, { olay: `kurum-itiraz:${t.kimlik}`, kullanicilar: [t.itiraz_eden_ref], baslik: 'Kabul Kararı İtirazı', ozet: karar === 'Onayla' ? 'İtirazınız kabul edildi; başvurunuz yeniden incelenecektir.' : 'İtirazınız kabul edilmedi.' });
});

/** YG-1660 (CEO 25.11.2026 düzeltmesi): kurum hesap talebi kurum türüne göre yönlenir; tedarikçi, marina, tersane ve çekek Strateji ve Paydaş İlişkileri Direktörlüğüne. Sigorta, broker, acente ve kurumsal müşteri talepleri Strateji ve Paydaş İlişkileri Direktörlüğünde (kurumsal.ts). */
// CEO 25.11.2026: tüm dış kaynak firmaların (tedarikçi dahil) kayıt ve sicil işlemleri Paydaş Yönetimi Uzmanındadır; tedarik işlemleri Tedarik Uzmanındadır.
const KURUM_YONLENDIRME: Record<string, string> = { 'Tedarikçi': 'Tedarik Uzmanı', 'Tesis': 'Paydaş Yönetimi Uzmanı' }; // R01 (CEO 19.12.2026): tedarikçi talebi Tedarik Uzmanına, çözüm ortağı ve tesis talebi Paydaş Yönetimi Uzmanına; Strateji ve Paydaş İlişkileri Direktörü ilk işlemi yapmaz, yalnız onaylar

export function kurumHesapYollari(s: FastifyInstance, b: Baglam) {
  webAdresi = b.webAdresi;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const kurumum = async (k: string) => (await b.db.query(`SELECT u.kimlik, u.sicil_no, u.ticari_unvan, u.kayit_rolu, u.kayit_rolleri, u.kayit_asamasi, u.kabul_karar_zamani, u.kurumsal_eposta, u.kurumsal_telefon, u.il, u.ilce, u.vergi_no, u.vergi_dairesi FROM kurulus_kullanici x JOIN kurulus u ON u.kimlik = x.kurulus_ref WHERE x.kullanici_ref = $1 LIMIT 1`, [k])).rows[0];

  // YG-425, YG-1574, YG-1575, YG-1577: firma bilgileri ve kullanıcılar; kurum yalnız kendini görür.
  s.get('/kurum/hesap', oturumlu, async (i, y) => {
    const u = await kurumum(i.oturum!.kullanici);
    if (!u) return yok(y);
    const kullanicilar = (await b.db.query(`SELECT h.kimlik, h.ad_soyad, h.e_posta, h.cep_telefonu, h.hesap_durumu FROM kurulus_kullanici x JOIN kullanici_hesabi h ON h.kimlik = x.kullanici_ref WHERE x.kurulus_ref = $1 ORDER BY h.hesap_durumu, h.ad_soyad`, [u.kimlik])).rows;
    const talepler = (await b.db.query(`SELECT kimlik, ad_soyad, eposta, durum FROM kurum_kullanici_talebi WHERE kurulus_ref = $1 AND durum <> 'Açıldı' ORDER BY olusturma_zamani DESC LIMIT 20`, [u.kimlik])).rows;
    const bankalar = (await b.db.query(`SELECT kimlik, iban, durum FROM banka_hesabi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani DESC`, [u.kimlik])).rows.map((x) => ({ kimlik: x.kimlik, iban: `${String(x.iban).slice(0, 4)} •••• ${String(x.iban).slice(-4)}`, durum: x.durum }));
    const bilgiTalepleri = (await b.db.query(`SELECT kimlik, alan, yeni_deger, durum FROM kurum_bilgi_talebi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 10`, [u.kimlik])).rows;
    const itiraz = (await b.db.query(`SELECT durum, olusturma_zamani FROM kurum_kabul_itirazi WHERE kurulus_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [u.kimlik])).rows[0] ?? null;
    const itirazEdilebilir = ['Reddedildi', 'Koşullu Onaylı'].includes(u.kayit_asamasi) && u.kabul_karar_zamani && Date.now() - new Date(u.kabul_karar_zamani).getTime() <= 15 * 86_400_000 && !itiraz;
    return { kurum: u, kullanicilar: kullanicilar.map((x) => ({ ...x, ben: x.kimlik === i.oturum!.kullanici })), talepler, bankalar, bilgiTalepleri, itiraz, itirazEdilebilir: Boolean(itirazEdilebilir) };
  });

  // COS-3 A (CEO 30.12.2026): LGM firmanın ilk portal kullanıcısını (Firma Yetkilisi) Firma Sicilinden açar. Yetki sicil kaydını yapan rolde (firma.kayit: Paydaş Yönetimi Uzmanı;
  // vekili etkinRoller ile dahil). Yalnız Çözüm Ortağı rolündeki, Onaylı (Koşullu Onaylı dahil) veya ağ statüsü Aktif firmaya. Hesap İş Birliği Firması grubunda, Firma Yetkilisi
  // rolüyle açılır, kuruluşa bağlanır ve standart davet iletisi (7 gün) disGonder ile gider; deneme ortamında ileti deneme kutusuna düşer (dis_koruma).
  const sicilYetkisi = { preHandler: izinGerekli(b, 'firma.kayit') };
  const yetkiliEngeli = (f: { kayit_asamasi: string; ag_statusu: string | null; kayit_rolleri: string[] }) => !f.kayit_rolleri.includes('Çözüm Ortağı') ? 'Firma Yetkilisi hesabı yalnız Çözüm Ortağı rolündeki firmaya açılır.'
    : ['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi) || f.ag_statusu === 'Aktif' ? null : `Firma Yetkilisi hesabı firma Onaylı veya Aktif olunca açılır; firmanın durumu: ${f.kayit_asamasi}.`;
  s.get('/firma/:id/yetkili-hesaplar', sicilYetkisi, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT kimlik, kayit_asamasi, ag_statusu, kayit_rolleri FROM kurulus WHERE kimlik = $1`, [id])).rows[0];
    if (!f) return yok(y);
    const kullanicilar = (await b.db.query(`SELECT h.kimlik, h.ad_soyad, h.e_posta, h.hesap_durumu, h.son_giris_zamani IS NOT NULL giris_yapti,
        (SELECT string_agg(r.rol_adi, ', ' ORDER BY r.rol_adi) FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif') roller
      FROM kurulus_kullanici x JOIN kullanici_hesabi h ON h.kimlik = x.kullanici_ref WHERE x.kurulus_ref = $1 ORDER BY h.hesap_durumu, h.ad_soyad`, [id])).rows;
    const engel = yetkiliEngeli(f);
    return { kullanicilar, acilabilir: !engel, neden: engel };
  });
  s.post('/firma/:id/yetkili-hesap', sicilYetkisi, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { adSoyad?: string; eposta?: string; telefon?: string };
    if (!UUID.test(id)) return yok(y);
    const ad = String(g.adSoyad ?? '').trim().replace(/\s+/g, ' '); const eposta = String(g.eposta ?? '').trim().toLowerCase(); const telHam = String(g.telefon ?? '').trim(); const tel = telHam ? telefonE164(telHam) : '';
    const eksik = [...(!ad ? ['Ad Soyad'] : []), ...(!eposta ? ['E-posta'] : [])];
    if (eksik.length) return y.code(400).send({ hata: `Eksik alan: ${eksik.join(', ')}.`, eksik });
    if (ad.length > 120) return y.code(400).send({ hata: 'Ad Soyad en çok 120 karakter olabilir.', eksik: ['Ad Soyad'] });
    if (!epostaGecerli(eposta)) return y.code(400).send({ hata: 'E-posta adresi geçerli değil; adresi kontrol ediniz.', eksik: ['E-posta'] });
    if (tel && !/^\+\d{10,15}$/.test(tel)) return y.code(400).send({ hata: 'Telefon 10 ile 15 rakam olmalıdır (isteğe bağlı alan).', eksik: ['Telefon'] });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const f = (await c.query(`SELECT kimlik, ticari_unvan, kayit_asamasi, ag_statusu, kayit_rolleri FROM kurulus WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      if (!f) { await c.query('ROLLBACK'); return yok(y); }
      const engel = yetkiliEngeli(f);
      if (engel) { await c.query('ROLLBACK'); return y.code(409).send({ hata: engel }); }
      if ((await c.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1::text COLLATE "C") LIMIT 1`, [eposta])).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Bu e-posta adresiyle açılmış bir hesap var; kişinin başka bir e-posta adresini yazınız.', eksik: ['E-posta'] }); }
      const g2 = GRUPLAR['Çözüm Ortağı']!;
      const { kimlik, belirtec } = await davetOlustur(c, { adSoyad: ad, eposta, telefon: tel || undefined, grup: g2.grup, rol: g2.rol, olusturan: o.kullanici });
      await kurulusKullaniciEkleKurumHesap(c, [id, kimlik]);
      await disGonder(c, { olay: `firma-yetkili-davet:${kimlik}`, eposta, konu: 'YATONET 360 Hesabınız', metin: `LİMİT GLOBAL MARINE: Sayın ${ad}, ${f.ticari_unvan} adına Firma Yetkilisi olarak YATONET 360 hesabınız açılmıştır. İlk girişinizi 7 gün içinde aşağıdaki bağlantıdan yapmanızı rica ederiz. ${webAdresi}/#davet=${belirtec}`, acil: true });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Yetkilisi Hesabı Açıldı', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { kullanici: kimlik }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik, durum: 'Davet Gönderildi' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-928, YG-1272: yeni hesap karantinada başlar; sicildeki numaradan geri aranıp Muhasebe ve Finans Uzmanı teyit etmeden geçerli olmaz.
  s.post('/kurum/banka', oturumlu, async (i, y) => {
    const o = i.oturum!; const u = await kurumum(o.kullanici); const iban = ((i.body ?? {}) as { iban?: string }).iban;
    if (!u) return yok(y);
    if (!iban || !ibanGecerli(iban)) return y.code(400).send({ hata: 'Geçerli bir IBAN girmenizi rica ederiz.' });
    const temiz = iban.replace(/\s/g, '').toUpperCase();
    if ((await b.db.query(`SELECT 1 FROM banka_hesabi WHERE kurulus_ref = $1 AND iban = $2`, [u.kimlik, temiz])).rowCount) return y.code(409).send({ hata: 'Bu IBAN kayıtlıdır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await bankaHesabiAc(c, { kurulus: u.kimlik, iban: temiz, giren: o.kullanici });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurum Banka Hesabı Bildirimi', nesneTuru: 'Kuruluş', nesneKimligi: u.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { durum: 'Karantina' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // SDL-M10 (CEO 31.12.2026, karar 105): yalnız vergi alanları (vergi numarası, vergi dairesi) Paydaş Yönetimi Uzmanının onayına gider; e-posta, telefon, il ve ilçe
  // hemen geçerli olur (önceki değer talep kaydında kalır, LGM'ye bilgi gider). Banka hesabı ayrı akıştadır (/kurum/banka, SDL-M2 tek kademe ve geri arama teyidi).
  s.post('/kurum/bilgi-degisikligi', oturumlu, async (i, y) => {
    const o = i.oturum!; const u = await kurumum(o.kullanici); const g = (i.body ?? {}) as { alan?: string; yeni?: string };
    if (!u) return yok(y);
    if (!['kurumsal_eposta', 'kurumsal_telefon', 'il', 'ilce', ...ONAYLI_ALAN].includes(g.alan ?? '') || !g.yeni?.trim()) return y.code(400).send({ hata: 'Alanı ve yeni değeri girmenizi rica ederiz.' });
    if (g.alan === 'kurumsal_eposta' && !EPOSTA.test(g.yeni.trim())) return y.code(400).send({ hata: 'Geçerli bir e-posta adresi girmenizi rica ederiz.' });
    if (g.alan === 'vergi_no' && !/^\d{10,11}$/.test(g.yeni.trim())) return y.code(400).send({ hata: 'Vergi numarası 10, T.C. kimlik numarası 11 rakam olmalıdır.' });
    const onayli = ONAYLI_ALAN.includes(g.alan!);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query(`INSERT INTO kurum_bilgi_talebi (kurulus_ref, alan, eski_deger, yeni_deger, talep_eden_ref, durum, karar_zamani) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING kimlik`, [u.kimlik, g.alan, u[g.alan!] ?? null, g.yeni.trim(), o.kullanici, onayli ? 'Teyit Bekliyor' : 'İşlendi', onayli ? null : new Date()])).rows[0];
      if (!onayli) {
        await kurulusGuncelle(c, { kimlik: u.kimlik }, { [g.alan!]: g.yeni.trim(), guncelleme_zamani: SIMDI });
        await bildir(c, { olay: `kurum-bilgi-bilgi:${t.kimlik}`, kullanicilar: await rolSahipleriAl(c, 'Paydaş Yönetimi Uzmanı'), baslik: `${u.ticari_unvan} · Kurum Bilgisi Güncellendi`, ozet: `${ALAN_ADI[g.alan!]}: ${u[g.alan!] ?? '—'} → ${g.yeni.trim()} (bilgi)`.slice(0, 300) });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurum Bilgisi Güncellendi', nesneTuru: 'Kuruluş', nesneKimligi: u.kimlik, eski: { [g.alan!]: u[g.alan!] ?? null }, yeni: { [g.alan!]: g.yeni.trim() }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
        await c.query('COMMIT');
        return { durum: 'İşlendi', talep: t.kimlik };
      }
      await kartAc(c, { tur: 'Kurum Bilgi Değişikliği', baslik: `${u.ticari_unvan} · Bilgi Değişikliği`, ozet: `${g.alan}: ${g.yeni.trim()}`.slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Paydaş Yönetimi Uzmanı')] /* R01: eski Sicil Sorumlusu teyidi */, nesneTuru: 'Kurum Bilgi Talebi', nesneKimligi: t.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurum Bilgi Değişikliği Talebi', nesneTuru: 'Kuruluş', nesneKimligi: u.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { durum: 'Teyit Bekliyor', talep: t.kimlik };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // K-178, YG-425: ağa kabul kararına 15 gün içinde bir kez itiraz.
  s.post('/kurum/kabul-itiraz', oturumlu, async (i, y) => {
    const o = i.oturum!; const u = await kurumum(o.kullanici); const gerekce = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!u) return yok(y);
    if (!gerekce) return y.code(400).send({ hata: 'İtiraz gerekçesini yazmanızı rica ederiz.' });
    if (!['Reddedildi', 'Koşullu Onaylı'].includes(u.kayit_asamasi) || !u.kabul_karar_zamani) return y.code(409).send({ hata: 'İtiraz, ret veya koşullu onay kararına yapılır.' });
    if (Date.now() - new Date(u.kabul_karar_zamani).getTime() > 15 * 86_400_000) return y.code(409).send({ hata: 'İtiraz süresi kararın 15. gününde sona ermiştir.' });
    if ((await b.db.query(`SELECT 1 FROM kurum_kabul_itirazi WHERE kurulus_ref = $1 LIMIT 1`, [u.kimlik])).rowCount) return y.code(409).send({ hata: 'Bu karara itiraz edilmiştir.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query(`INSERT INTO kurum_kabul_itirazi (kurulus_ref, karar_asamasi, gerekce, itiraz_eden_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [u.kimlik, u.kayit_asamasi, gerekce, o.kullanici])).rows[0];
      const gun = Number((await c.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'kabul_itirazi_karar_suresi_gun'`)).rows[0]?.deger ?? 0); // YG-1662
      await kartAc(c, { tur: 'Firma Kabul İtirazı', baslik: `${u.ticari_unvan} · Kabul Kararı İtirazı`, ozet: gerekce.slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Genel Müdür Yardımcısı')] /* R01: nihai kabul kararını Strateji ve Paydaş İlişkileri Direktörü verdiğinden itiraz GMY'ye çıkar (YG-1034) */, nesneTuru: 'Kurum Kabul İtirazı', nesneKimligi: t.kimlik, sonZaman: gun > 0 ? new Date(Date.now() + gun * 86_400_000) : null });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kabul Kararı İtirazı', nesneTuru: 'Kuruluş', nesneKimligi: u.kimlik, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { durum: 'İncelemede' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1662: itiraz kararı Kabul / Kısmi Kabul / Ret; Kabul ve Kısmi Kabulde başvuru yeniden incelemeye döner, kabul edilen kısım incelemeye yazılır.
  const BTD = 'Genel Müdür Yardımcısı'; // R01 (CEO 19.12.2026): firma kabul itirazı GMY'de
  const btdMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = $2`, [k, BTD])).rowCount);
  s.get('/kurum-kabul-itirazlari', oturumlu, async (i, y) => {
    if (!(await btdMi(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT t.kimlik, t.karar_asamasi, t.gerekce, t.olusturma_zamani, u.ticari_unvan, k.son_zaman FROM kurum_kabul_itirazi t JOIN kurulus u ON u.kimlik = t.kurulus_ref
      LEFT JOIN is_karti k ON k.tur = 'Firma Kabul İtirazı' AND k.nesne_kimligi = t.kimlik::text AND k.durum = 'Bekliyor' WHERE t.durum = 'İncelemede' ORDER BY t.olusturma_zamani`)).rows;
  });
  s.post('/kurum-kabul-itirazi/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { karar?: string; gerekce?: string; kabulEdilen?: string };
    if (!UUID.test(id) || !(await btdMi(o.kullanici))) return yok(y);
    if (!['Kabul', 'Kısmi Kabul', 'Ret'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçiniz: Kabul, Kısmi Kabul veya Ret.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Karar gerekçesini yazmanızı rica ederiz.' });
    if (g.karar === 'Kısmi Kabul' && !g.kabulEdilen?.trim()) return y.code(400).send({ hata: 'Kısmi kabulde itirazın kabul edilen kısmını yazınız.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query(`SELECT t.*, u.ticari_unvan FROM kurum_kabul_itirazi t JOIN kurulus u ON u.kimlik = t.kurulus_ref WHERE t.kimlik = $1 AND t.durum = 'İncelemede' FOR UPDATE OF t`, [id])).rows[0];
      if (!t) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'İtiraz karara bağlanmıştır.' }); }
      const kabul = g.karar !== 'Ret';
      await c.query(`UPDATE kurum_kabul_itirazi SET durum = $2, itiraz_karari = $3, kabul_edilen_kisim = $4, karar_gerekcesi = $5, karar_veren_ref = $6, karar_zamani = now() WHERE kimlik = $1`, [id, kabul ? 'Kabul Edildi' : 'Reddedildi', g.karar, g.kabulEdilen?.trim() || null, g.gerekce.trim(), o.kullanici]);
      if (kabul) {
        await kurulusGuncelle(c, { kimlik: t.kurulus_ref }, { kayit_asamasi: 'İncelemede', kabul_karar_zamani: null, guncelleme_zamani: SIMDI });
        await kartAc(c, { tur: 'İtiraz Sonrası Yeniden İnceleme', kategori: 'gorev', oncelik: 'Yüksek', baslik: `${t.ticari_unvan} · İtiraz Sonrası Yeniden İnceleme`, ozet: `${g.karar}${g.kabulEdilen?.trim() ? ` · Kabul edilen kısım: ${g.kabulEdilen.trim()}` : ''} · ${g.gerekce.trim()}`.slice(0, 1000), sahipRol: await rolId(c, 'Paydaş Yönetimi Uzmanı'), nesneTuru: 'Kuruluş', nesneKimligi: t.kurulus_ref });
      }
      await kartKapat(c, 'Firma Kabul İtirazı', id, kabul ? 'Onaylandı' : 'Reddedildi');
      await bildir(c, { olay: `kurum-itiraz:${id}`, kullanicilar: [t.itiraz_eden_ref], baslik: 'Kabul Kararı İtirazı', ozet: g.karar === 'Kabul' ? 'İtirazınız kabul edildi; başvurunuz yeniden incelenecektir.' : g.karar === 'Kısmi Kabul' ? `İtirazınız kısmen kabul edildi; başvurunuz kabul edilen kısım yönünden yeniden incelenecektir: ${g.kabulEdilen!.trim()}` : 'İtirazınız kabul edilmedi.' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kabul İtirazı Kararı', nesneTuru: 'Kuruluş', nesneKimligi: t.kurulus_ref, yeni: { karar: g.karar, kabulEdilen: g.kabulEdilen?.trim() }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: kabul ? 'Kabul Edildi' : 'Reddedildi' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-422, K-193: cari ekstre portalda; firma yalnız kendi hakedişini görür, müşteri adı ve müşteri fiyatı yazmaz.
  s.get('/firma-portal/cari', oturumlu, async (i, y) => {
    const u = await kurumum(i.oturum!.kullanici);
    if (!u) return yok(y);
    const satirlar = (await b.db.query(`SELECT h.hakedis_no, e.is_emri_no, CASE WHEN h.kumulatif >= e.firma_bedeli_eur THEN 'Nihai' ELSE 'Ara' END AS tur, h.bu_donem_brut, h.kesinti, h.net, h.statu, h.firma_fatura_no, t.planlanan_tarih::text, t.durum AS talimat, t.mahsup_eur, t.tutulan_eur, (SELECT max(x.tarih)::text FROM tahsilat x WHERE x.dosya_ref = h.dosya_ref) AS tahsilat_tarihi FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref LEFT JOIN LATERAL (SELECT * FROM odeme_talimati x WHERE x.hakedis_ref = h.kimlik ORDER BY x.olusturma_zamani DESC LIMIT 1) t ON true WHERE e.kurulus_ref = $1 ORDER BY h.olusturma_zamani DESC`, [u.kimlik])).rows;
    const mahsuplar = (await b.db.query(`SELECT tur, tutar_eur, kalan_eur, aciklama, olusturma_zamani::date::text AS tarih FROM hakedis_mahsubu WHERE kurulus_ref = $1 AND statu = 'Onaylandı' ORDER BY olusturma_zamani DESC`, [u.kimlik])).rows;
    const acik = satirlar.filter((x) => x.statu !== 'Reddedildi' && x.statu !== 'Ödendi').reduce((a, x) => a + Number(x.net), 0);
    return { satirlar, mahsuplar, acikNet: R2(acik) };
  });

  // YG-202: gerçekleşen teslimlerden parça bazında ortalama tedarik süresi; Dosya Sorumlusu teklifte tahmini süre olarak görür.
  s.get('/dosya/:id/tedarik-suresi', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string }; const q = ((i.query ?? {}) as { parca?: string }).parca?.trim();
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    if (!q || q.length < 2) return y.code(400).send({ hata: 'Parça numarası veya adını yazmanızı rica ederiz.' });
    const r = (await b.db.query(`SELECT k.uretici_parca_no, min(k.urun_tanimi) AS urun_tanimi, count(*)::int AS adet, round(avg(EXTRACT(EPOCH FROM (g.bekletme_baslangic - s.olusturma_zamani)) / 86400)::numeric, 1) AS gun FROM tedarik_siparisi_kalemi k JOIN tedarik_siparisi s ON s.kimlik = k.siparis_ref JOIN malzeme_giris_kabulu g ON g.siparis_ref = k.siparis_ref AND g.satir_no = k.satir_no WHERE (k.uretici_parca_no ILIKE $1 OR k.urun_tanimi ILIKE $1) AND g.kabul_karari = 'Kabul' GROUP BY k.uretici_parca_no ORDER BY adet DESC LIMIT 10`, [`%${q.replace(/[%_\\]/g, '\\$&')}%`])).rows;
    return r.map((x) => ({ parcaNo: x.uretici_parca_no, ad: x.urun_tanimi, adet: x.adet, gun: Number(x.gun) }));
  });

  s.post('/kurum/kullanici', oturumlu, async (i, y) => {
    const o = i.oturum!; const u = await kurumum(o.kullanici); const g = (i.body ?? {}) as { ad?: string; eposta?: string; telefon?: string };
    if (!u) return yok(y);
    const eposta = g.eposta?.trim();
    if (!g.ad?.trim() || !eposta || !EPOSTA.test(eposta)) return y.code(400).send({ hata: 'Ad soyad ve geçerli e-posta girmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM kullanici_hesabi WHERE lower(e_posta COLLATE "C") = lower($1::text COLLATE "C") LIMIT 1`, [eposta])).rowCount) return y.code(409).send({ hata: 'Bu e-posta adresiyle kayıtlı hesap bulunmaktadır; Paydaş Yönetimi Uzmanı ile görüşmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM kurum_kullanici_talebi WHERE lower(eposta COLLATE "C") = lower($1::text COLLATE "C") AND durum = 'Teyit Bekliyor'`, [eposta])).rowCount) return y.code(409).send({ hata: 'Bu adres için teyit bekleyen talep bulunmaktadır.' });
    // SDL-M10 (CEO 31.12.2026, karar 105): kurum yöneticisi kendi kurumuna kullanıcıyı doğrudan ekler; hesap ve 7 gün geçerli davet hemen açılır, teyit kartı açılmaz.
    // Kurumun sorumlu rolüne (tedarikçide Tedarik Uzmanı, diğerlerinde Paydaş Yönetimi Uzmanı) yalnız bilgi gider; kayıt talep tablosunda "Açıldı" olarak kalır.
    const g2 = GRUPLAR[u.kayit_rolu]; if (!g2) return y.code(409).send({ hata: 'Bu kurum türünde kullanıcıyı Paydaş Yönetimi Uzmanı ekler.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const telefon = g.telefon?.trim() || null;
      const t = (await c.query(`INSERT INTO kurum_kullanici_talebi (kurulus_ref, ad_soyad, eposta, telefon, talep_eden_ref, durum, karar_zamani) VALUES ($1,$2,$3,$4,$5,'Açıldı',now()) RETURNING kimlik`, [u.kimlik, g.ad.trim(), eposta, telefon, o.kullanici])).rows[0];
      const { kimlik, belirtec } = await davetOlustur(c, { adSoyad: g.ad.trim(), eposta, telefon: telefon ?? undefined, grup: g2.grup, rol: g2.rol, olusturan: o.kullanici });
      await kurulusKullaniciEkleKurumHesap(c, [u.kimlik, kimlik]);
      await c.query(`UPDATE kurum_kullanici_talebi SET kullanici_ref = $2 WHERE kimlik = $1`, [t.kimlik, kimlik]);
      await disGonder(c, { olay: `kurum-davet:${t.kimlik}`, eposta, konu: 'YATONET 360 Hesabınız', metin: `LİMİT GLOBAL MARINE: ${u.ticari_unvan} adına YATONET 360 hesabınız açılmıştır. İlk girişinizi 7 gün içinde aşağıdaki bağlantıdan yapmanızı rica ederiz. ${webAdresi}/#davet=${belirtec}`, acil: true });
      await bildir(c, { olay: `kurum-kullanici-eklendi:${t.kimlik}`, kullanicilar: await rolSahipleriAl(c, KURUM_YONLENDIRME[u.kayit_rolu] ?? 'Paydaş Yönetimi Uzmanı'), baslik: `${u.ticari_unvan} · Kurum Kullanıcısı Eklendi`, ozet: `${g.ad.trim()} · ${eposta} (bilgi)` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurum Kullanıcısı Eklendi', nesneTuru: 'Kuruluş', nesneKimligi: u.kimlik, yeni: { eposta, kullanici: kimlik }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { durum: 'Açıldı', talep: t.kimlik, kullanici: kimlik };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1053: dış taraf ayrılışı veya görev değişikliğini e-posta/telefon/yazıyla bildirdiyse Paydaş Yönetimi Uzmanı veya Müşteri ve Paydaş Gelişim Uzmanı kaydeder; hesap hemen kapanır, bildirim zamanı ve kanalı tutulur.
  s.post('/dis-kullanici/:id/ayrilis-bildirimi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; kanal?: string; bildirimZamani?: string; aciklama?: string };
    if (o.grup !== 'LGM İç Rolü' || !(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Paydaş Yönetimi Uzmanı', 'Müşteri ve Paydaş Gelişim Uzmanı')`, [o.kullanici])).rowCount) return yok(y);
    const h = (await b.db.query(`SELECT ad_soyad, hesap_durumu, kullanici_grubu FROM kullanici_hesabi WHERE kimlik = $1`, [id])).rows[0];
    if (!h || h.kullanici_grubu === 'LGM İç Rolü') return yok(y);
    if (!['Ayrılış', 'Görev Değişikliği'].includes(g.tur ?? '') || !['E-posta', 'Telefon', 'Yazı'].includes(g.kanal ?? '') || !g.bildirimZamani || Number.isNaN(Date.parse(g.bildirimZamani))) return y.code(400).send({ hata: 'Bildirim türü, kanalı ve bildirim zamanı zorunludur.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(`INSERT INTO dis_ayrilis_bildirimi (kullanici_ref, tur, kanal, bildirim_zamani, aciklama, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6)`, [id, g.tur, g.kanal, new Date(g.bildirimZamani), g.aciklama?.trim() || null, o.kullanici]);
      if (h.hesap_durumu !== 'Kapalı') {
        await hesapGuncelle(c, { kimlik: id }, { hesap_durumu: 'Kapalı' });
        await oturumlariSonlandir(c, { kullanici: id }, 'Güvenlik sınırlaması');
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dış Kullanıcı Ayrılış Bildirimi', nesneTuru: 'Kullanıcı', nesneKimligi: id, yeni: { tur: g.tur, kanal: g.kanal, bildirim: g.bildirimZamani }, gerekce: g.aciklama, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Kapalı', gecikmeSaat: Math.max(0, Math.round((Date.now() - Date.parse(g.bildirimZamani)) / 3_600_000)) };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  // YG-1004: kurum bildirdiğinde hesap hemen kapanır, oturumları biter; Paydaş Yönetimi Uzmanı 24 saat içinde kaydı gözden geçirir. Hesap yeni temsilciye devredilmez.
  s.post('/kurum/kullanici/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const u = await kurumum(o.kullanici); const gerekce = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!u) return yok(y);
    if (id === o.kullanici) return y.code(409).send({ hata: 'Kendi hesabınızı kapatmak için kurumunuzdan başka bir kullanıcı veya Paydaş Yönetimi Uzmanı ile görüşmenizi rica ederiz.' });
    const h = (await b.db.query(`SELECT h.ad_soyad, h.hesap_durumu FROM kurulus_kullanici x JOIN kullanici_hesabi h ON h.kimlik = x.kullanici_ref WHERE x.kurulus_ref = $1 AND x.kullanici_ref = $2`, [u.kimlik, id])).rows[0];
    if (!h) return yok(y);
    if (h.hesap_durumu === 'Kapalı') return y.code(409).send({ hata: 'Bu hesap kapalıdır.' });
    if (!gerekce) return y.code(400).send({ hata: 'Kapatma nedenini yazmanızı rica ederiz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      await hesapGuncelle(c, { kimlik: id }, { hesap_durumu: 'Kapalı' });
      await oturumlariSonlandir(c, { kullanici: id }, 'Güvenlik sınırlaması');
      const sicil = await rolId(c, 'Paydaş Yönetimi Uzmanı');
      await kartAc(c, { tur: 'Çalışan Ayrıldı Bildirimi', kategori: 'gorev', baslik: `${u.ticari_unvan} · Çalışan Ayrıldı Bildirimi`, ozet: `${h.ad_soyad} · ${gerekce}`.slice(0, 200), sahipRol: sicil, sonZaman: new Date(Date.now() + 24 * 3_600_000), nesneTuru: 'Kullanıcı', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kurum Kullanıcısı Kapatıldı', nesneTuru: 'Kullanıcı', nesneKimligi: id, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Portal' });
      await c.query('COMMIT');
      return { durum: 'Kapalı' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  const muhasebeMi = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = ANY($2::text[]) LIMIT 1`, [k, MUHASEBE])).rowCount);
  // YG-845: tedarikçi ödemesi tahsilattan bağımsız, faturadan 60 gün vadeli planlanır; üçlü eşleşme tamamlanmadan ödenmez.
  s.get('/tedarikci-odemeleri', oturumlu, async (i, y) => {
    if (!(await muhasebeMi(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT f.kimlik, f.fatura_no, f.tarih::text, f.tutar_eur, (f.tarih + 60)::text AS vade, u.ticari_unvan, s.siparis_no, (SELECT l.liste_no FROM odeme_listesi l WHERE l.kimlik = f.odeme_listesi_ref) AS liste_no, (SELECT l.durum FROM odeme_listesi l WHERE l.kimlik = f.odeme_listesi_ref) AS liste_durumu, (SELECT e.sonuc FROM uclu_eslestirme e WHERE e.siparis_ref = f.siparis_ref AND e.fatura_no = f.fatura_no AND e.fatura_tutari = f.tutar_eur LIMIT 1) AS eslestirme FROM tedarikci_faturasi f JOIN kurulus u ON u.kimlik = f.kurulus_ref JOIN tedarik_siparisi s ON s.kimlik = f.siparis_ref WHERE f.odeme_zamani IS NULL ORDER BY f.tarih`)).rows;
  });
  // YG-845: 60 gün vadeli ödeme planı; tedarikçi faturaları ile kurtarma, çekme ve dalış sağlayıcı faturaları müşteri tahsilatından bağımsız vadeye göre.
  s.get('/odeme-plani', oturumlu, async (i, y) => {
    if (!(await muhasebeMi(i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT 'Tedarikçi' kaynak, f.kimlik, f.fatura_no, u.ticari_unvan, f.tarih::text fatura_tarihi, (f.tarih + 60)::text vade, f.tutar_eur::float tutar, NULL dosya_no FROM tedarikci_faturasi f JOIN kurulus u ON u.kimlik = f.kurulus_ref WHERE f.odeme_zamani IS NULL
      UNION ALL SELECT 'Kurtarma Sağlayıcısı', f.kimlik, f.fatura_no, u.ticari_unvan, f.fatura_tarihi::text, (f.fatura_tarihi + 60)::text, f.tutar_eur::float, d.dosya_no FROM kurtarma_saglayici_faturasi f JOIN kurulus u ON u.kimlik = f.saglayici_ref JOIN dosya d ON d.kimlik = f.dosya_ref WHERE f.durum = 'Kontrolde'
      ORDER BY vade, fatura_no`)).rows;
  });
  s.post('/tedarikci-odemeleri/:id/odendi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await muhasebeMi(o.kullanici))) return yok(y);
    const f = (await b.db.query(`SELECT f.kimlik, f.fatura_no, f.kurulus_ref, f.odeme_zamani, f.odeme_listesi_ref, (SELECT e.sonuc FROM uclu_eslestirme e WHERE e.siparis_ref = f.siparis_ref AND e.fatura_no = f.fatura_no AND e.fatura_tutari = f.tutar_eur LIMIT 1) AS eslestirme FROM tedarikci_faturasi f WHERE f.kimlik = $1`, [id])).rows[0];
    if (!f) return yok(y);
    if (f.odeme_zamani) return y.code(409).send({ hata: 'Bu fatura ödenmiştir.' });
    if (f.eslestirme !== 'Eşleşti') return y.code(409).send({ hata: 'Üçlü eşleşme tamamlanmadan ödeme kaydedilmemektedir.' });
    { const bl = await (await import('./alacak.js')).blokeEngeli(b.db, f.kurulus_ref); if (bl) return y.code(409).send({ hata: bl }); } // DNT-157 (YG-915): haciz blokesi tedarikçi ödemesini de durdurur
    if (!(await b.db.query(`SELECT 1 FROM banka_hesabi WHERE kurulus_ref = $1 AND durum = 'Geçerli'`, [f.kurulus_ref])).rowCount) return y.code(409).send({ hata: 'Tedarikçinin teyitli banka hesabı bekleniyor.' }); // YG-928
    if ((await b.db.query(`SELECT 1 FROM banka_hesabi WHERE kurulus_ref = $1 AND durum = 'Karantina'`, [f.kurulus_ref])).rowCount) return y.code(409).send({ hata: 'Tedarikçinin banka hesabı değişikliği bağımsız kanaldan doğrulanıyor; doğrulama sonuçlanana kadar ödeme durdurulmuştur.' }); // YG-1590
    const le = await listeEngeli(b.db, o.kullanici, f.odeme_listesi_ref); if (le) return y.code(409).send({ hata: le }); // YG-830
    // DNT-157 (YG-830, V-131): ödeme banka işlem referansıyla kaydedilir; referans firma ve tedarikçi ödemelerinde tekildir.
    const referans = ((i.body ?? {}) as { referans?: string }).referans?.trim();
    if (!referans) return y.code(400).send({ hata: 'Banka işlem referansını yazmanızı rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM odeme_talimati WHERE banka_referansi = $1 UNION ALL SELECT 1 FROM tedarikci_faturasi WHERE banka_referansi = $1`, [referans])).rowCount) return y.code(409).send({ hata: 'Bu banka referansıyla kayıt vardır; mükerrer ödeme engellendi.' });
    if (!(await tedarikciFaturasiKayitGuncelle(b.db, { kimlik: esit(id), odeme_zamani: null }, { odeme_zamani: SIMDI, odeyen_ref: o.kullanici, banka_referansi: referans })).rowCount) return y.code(409).send({ hata: 'Bu fatura ödenmiştir.' }); // DNT-72
    await listeTamamla(b.db, f.odeme_listesi_ref);
    const kisiler = (await b.db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [f.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
    await bildir(b.db, { olay: `tedarikci-odeme:${id}`, kullanicilar: kisiler, baslik: `Fatura ${f.fatura_no} Ödendi` });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Tedarikçi Ödemesi', nesneTuru: 'Tedarikçi Faturası', nesneKimligi: id, yeni: { referans }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { durum: 'Ödendi' };
  });
}
