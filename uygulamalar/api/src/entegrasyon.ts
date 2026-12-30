import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { sabitSureliEsit } from './kripto.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri } from './makam.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;
const HAZIRLAR = ['Bilgi İşlem Uzmanı']; const GORUR = [...HAZIRLAR, 'Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'CEO', 'Genel Müdür Yardımcısı'];
const TUR = 'Entegrasyon Üretime Açma Onayı';
const SINIF = ['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik'];
const ALAN = ['ad', 'gonderen', 'alan', 'kayitSahibi', 'tetikleyici', 'siklik', 'bilgiSinifi', 'hataSorumlusu', 'hizmetBeklentisi', 'amac'] as const;

kapanisKaydet(TUR, async (c, k, karar) => {
  if (karar === 'Onayla') await c.query(`UPDATE entegrasyon_tanimi SET durum = 'Üretimde', uretim_zamani = now() WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi]);
  else if (karar === 'Reddet' || karar === 'Gerekçeyle İade Et') await c.query(`UPDATE entegrasyon_tanimi SET durum = 'Taslak' WHERE kimlik = $1::uuid AND durum = 'Onayda'`, [k.nesne_kimligi]);
});

/** YG-1296: bağlantı yalnız onaylı ve askıda değilse çalışır; entegrasyon işleri gönderimden önce bunu sorar. */
export async function entegrasyonAcik(db: Db, ad: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM entegrasyon_tanimi WHERE ad = $1 AND durum = 'Üretimde'`, [ad])).rowCount);
}

/**
 * YG-1296: her entegrasyonun gönderen/alan sistemi, kayıt sahibi, tetikleyicisi, sıklığı, bilgi sınıfı, hata sorumlusu ve hizmet beklentisi tanımlanır;
 * paylaşım amacı Ticari İşler Direktörü ile Hukuk, Risk ve Uyum Direktörü onaylamadan bağlantı üretime açılmaz.
 * YG-1306: güvenlik olayı veya ciddi veri uyuşmazlığında bağlantı gerekçe, etkilenen işler, geçici yöntem, kullanıcı bildirimi ve yeniden açma ölçütüyle askıya alınır.
 */
/** Sağlayıcı bağlantıları: kod hazırdır, ortam dosyasına hesap bilgisi girilince çalışır (V-1290). */
export const SAGLAYICILAR: { ad: string; gerekce: string; anahtarlar: string[] }[] = [
  { ad: 'SMS (NetGSM)', gerekce: 'YG-1006 doğrulama kodu (OTP), YG-1283', anahtarlar: ['NETGSM_API_ANAHTARI', 'SMS_BASLIK'] },
  { ad: 'SMS Teslim Raporu (NetGSM)', gerekce: 'YG-513', anahtarlar: ['NETGSM_RAPOR_ANAHTARI'] },
  { ad: 'Kurumsal E-posta (SMTP)', gerekce: 'YG-1538, YG-1327', anahtarlar: ['EPOSTA_SMTP_SUNUCU', 'EPOSTA_ALAN_ADI', 'EPOSTA_OPERASYON_KULLANICI', 'EPOSTA_OPERASYON_PAROLA'] },
  { ad: 'WhatsApp Business (Meta)', gerekce: 'YG-1330, YG-571', anahtarlar: ['WHATSAPP_TELEFON_KIMLIGI', 'WHATSAPP_ERISIM_JETONU', 'WHATSAPP_ISLETME_HESABI_KIMLIGI', 'WHATSAPP_UYGULAMA_SIRRI'] },
  { ad: 'Android Anlık Bildirim (FCM)', gerekce: 'YG-508', anahtarlar: ['FCM_PROJE_KIMLIGI', 'FCM_HIZMET_HESABI', 'FCM_OZEL_ANAHTAR'] },
  { ad: 'iOS Anlık Bildirim (APNs)', gerekce: 'YG-508', anahtarlar: ['APNS_ANAHTAR_KIMLIGI', 'APNS_TAKIM_KIMLIGI', 'APNS_OZEL_ANAHTAR', 'APNS_KONU'] },
  { ad: 'İleti Yönetim Sistemi (İYS, NetGSM üzerinden)', gerekce: 'YG-1208, YG-1211, YG-1329', anahtarlar: ['NETGSM_API_ANAHTARI', 'IYS_MARKA_KODU'] },
  { ad: 'Netsantral Karşılama (Custom API)', gerekce: 'YG-1509, YG-1510, YG-263', anahtarlar: ['NETSANTRAL_IVR_ANAHTARI'] },
  { ad: 'Netsantral Arama ve Kayıt API', gerekce: 'YG-1665, YG-1509 (NetGSM yanıtı bekleniyor)', anahtarlar: ['SANTRAL_WEBHOOK_SIRRI', 'SANTRAL_ARAMA_ADRESI'] },
  { ad: 'Virüs Tarayıcısı (ClamAV)', gerekce: 'YG-602, YG-1270', anahtarlar: ['CLAMAV_ADRESI'] },
  { ad: 'Nesne Depolama', gerekce: 'YG-1270', anahtarlar: ['NESNE_DEPO_ADRESI', 'NESNE_DEPO_ERISIM_ANAHTARI', 'NESNE_DEPO_GIZLI_ANAHTAR', 'NESNE_DEPO_KOVA'] },
  { ad: 'Silinemez Yedek Kovası', gerekce: 'YG-1274', anahtarlar: ['NESNE_DEPO_ADRESI', 'YEDEK_KOVA'] },
  { ad: 'Web Sitesi Formu ve Çerez Paneli', gerekce: 'YG-1543, YG-1214 (site kökeni)', anahtarlar: ['SITE_KOKENI'] },
  { ad: 'Sesli Arama (Santral)', gerekce: 'YG-525, YG-529', anahtarlar: ['SANTRAL_SESLI_ARAMA_ADRESI'] },
  { ad: 'Güvenli Kasa', gerekce: 'YG-1121', anahtarlar: ['KASA_ADRESI', 'KASA_BELIRTECI', 'KASA_YOLU'] },
  { ad: 'Piyasa Bilgi Kuru', gerekce: 'YG-1324', anahtarlar: ['PIYASA_KUR_ADRESI'] },
  { ad: 'Görüntülü Toplantı', gerekce: 'YG-588', anahtarlar: ['TOPLANTI_ADRESI'] },
  { ad: 'Yapay Zekâ', gerekce: 'Yapay zekâ görevleri', anahtarlar: ['ANTHROPIC_API_KEY', 'YZ_EGITIM_DISI_TEYIT'] },
  { ad: 'Muhasebe Programı (proforma aktarımı, fatura dönüşü)', gerekce: 'YG-1318, YG-1320, YG-884', anahtarlar: ['MUHASEBE_AKTARIM_ADRESI', 'WEBHOOK_SIRRI_MUHASEBE'] },
  { ad: 'Muhasebe Programı (bordro aktarımı)', gerekce: 'YG-1492', anahtarlar: ['MUHASEBE_BORDRO_ADRESI'] },
  { ad: 'e-Fatura / e-Arşiv Entegratörü', gerekce: 'YG-1321', anahtarlar: ['WEBHOOK_SIRRI_EFATURA'] },
  { ad: 'Ödeme Bağlantısı (Sanal POS, 3D Secure)', gerekce: 'YG-903, YG-1323', anahtarlar: ['ODEME_BAGLANTI_ADRESI', 'ODEME_ANAHTARI', 'WEBHOOK_SIRRI_ODEME'] },
  { ad: 'Banka Hesap Hareketleri', gerekce: 'YG-1307, YG-905', anahtarlar: ['WEBHOOK_SIRRI_BANKA'] },
  { ad: 'Mobil Cihaz Yönetimi (MDM)', gerekce: 'YG-499, YG-1200', anahtarlar: ['MDM_KOMUT_ADRESI', 'MDM_ANAHTARI'] },
  { ad: 'E-imza (yurt içi e-imza/mobil imza sağlayıcısı)', gerekce: 'YG-1334, YG-1335', anahtarlar: ['E_IMZA_IMZALAMA_ADRESI', 'E_IMZA_DOGRULAMA_ADRESI', 'E_IMZA_ANAHTARI', 'WEBHOOK_SIRRI_EIMZA'] },
];

export function entegrasyonYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const rolVar = async (k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [k, r])).rowCount);

  s.get('/entegrasyon', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, GORUR))) return yok(y);
    return { hazirlar: await rolVar(i.oturum!.kullanici, HAZIRLAR), siniflar: SINIF, kayitlar: (await b.db.query(`SELECT e.*, (SELECT json_agg(json_build_object('neden', a.neden, 'zaman', a.askiya_alma_zamani, 'acilis', a.acilis_zamani) ORDER BY a.askiya_alma_zamani DESC) FROM entegrasyon_askisi a WHERE a.entegrasyon_ref = e.kimlik) askilar FROM entegrasyon_tanimi e ORDER BY e.ad`)).rows };
  });
  // YG-1327 ve sağlayıcı bağlantıları: ortam dosyasında hangi sağlayıcının tanımlı olduğu (yalnız var/yok; değer gösterilmez) ve gönderim alan adının SPF/DKIM/DMARC denetimi.
  s.get('/entegrasyon/saglayicilar', oturumlu, async (i, y) => {
    if (!(await rolVar(i.oturum!.kullanici, GORUR))) return yok(y);
    const e = process.env; const var_ = (...k: string[]) => k.every((x) => Boolean(e[x]?.trim()));
    return { saglayicilar: SAGLAYICILAR.map((x) => ({ ad: x.ad, gerekce: x.gerekce, anahtarlar: x.anahtarlar, tanimli: var_(...x.anahtarlar) })), epostaAlanAdi: await (await import('./sms.js')).epostaAlanAdiDenetle(e) };
  });
  // NetGSM SMS teslim raporu webhook'u (imzasız; kayıtta verilen başlık doğrulanır) ve kaydı (Bilgi İşlem).
  s.post('/webhook/netgsm-sms-rapor', async (i, y) => {
    const k = (await import('./ayarlar.js')).ortamOku().NETGSM_RAPOR_ANAHTARI; const h = i.headers['x-yatonet-rapor'];
    if (!sabitSureliEsit(Array.isArray(h) ? h[0] : h, k)) { /* DNT-191 */ await (await import('./webhook.js')).webhookReddiYaz(b.db, 'netgsm-sms', 'Başlık geçersiz', i.ip); return y.code(401).send({ hata: 'Yetkisiz' }); }
    const g = (i.body ?? {}) as { numbers?: { jobid?: string; number?: string; status?: number; deliveredDate?: string; errorCode?: number }[] };
    return { islenen: await (await import('./bildirim.js')).smsRaporIsle(b.db, (g.numbers ?? []).slice(0, 5000)) };
  });
  s.post('/entegrasyon/netgsm-rapor-webhook', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await rolVar(o.kullanici, HAZIRLAR))) return yok(y);
    const { adres } = (i.body ?? {}) as { adres?: string }; if (!adres || !/^https:\/\//.test(adres)) return y.code(400).send({ hata: 'Sistemin dışarıdan erişilen HTTPS adresini yazınız (…/api/webhook/netgsm-sms-rapor).' });
    const r = await (await import('./sms.js')).netgsmRaporWebhookKaydet((await import('./ayarlar.js')).ortamOku(), adres);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'NetGSM Rapor Webhook Kaydı', nesneTuru: 'Entegrasyon', nesneKimligi: 'netgsm-sms-rapor', yeni: { adres, durum: r.status }, sonuc: r.status < 300 ? 'Başarılı' : 'Başarısız', adres: i.ip, iliski: i.id });
    return r.status < 300 ? { tamam: true } : y.code(409).send({ hata: r.status === 409 ? 'NetGSM hesabında kayıtlı rapor adresi var.' : 'NetGSM rapor adresi kaydını kabul etmedi; bir süre sonra yeniden deneyiniz.' } /* EKS-5: durum kodu işlem izinde */);
  });
  s.post('/entegrasyon', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await rolVar(o.kullanici, HAZIRLAR))) return yok(y);
    const g = (i.body ?? {}) as Partial<Record<(typeof ALAN)[number], string>>;
    { const AD: Record<string, string> = { ad: 'Bağlantı Adı', gonderen: 'Gönderen Sistem', alan: 'Alan Sistem', kayitSahibi: 'Kayıt Sahibi', tetikleyici: 'Tetikleyici', siklik: 'Sıklık', bilgiSinifi: 'Bilgi Sınıfı', hataSorumlusu: 'Hata Sorumlusu', hizmetBeklentisi: 'Hizmet Beklentisi', amac: 'Veri Paylaşım Amacı' }; const eksik = ALAN.filter((a) => !String(g[a] ?? '').trim()).map((a) => AD[a]!); if (eksik.length) return y.code(400).send({ hata: `Eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    if (!SINIF.includes(g.bilgiSinifi!)) return y.code(400).send({ hata: 'Bilgi sınıfını seçiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const k = (await c.query(`INSERT INTO entegrasyon_tanimi (ad, gonderen_sistem, alan_sistem, kayit_sahibi, tetikleyici, siklik, bilgi_sinifi, hata_sorumlusu, hizmet_beklentisi, paylasim_amaci, durum, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Onayda',$11) RETURNING kimlik`, [...ALAN.map((a) => g[a]!.trim()), o.kullanici])).rows[0].kimlik as string;
      await kartAc(c, { tur: TUR, baslik: `${TUR}: ${g.ad!.trim()}`, ozet: `${g.gonderen!.trim()} → ${g.alan!.trim()} · ${g.bilgiSinifi} · ${g.amac!.trim()}`.slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü'), await rolId(c, 'Hukuk, Risk ve Uyum Direktörü')], nesneTuru: 'Entegrasyon', nesneKimligi: k });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Tanımı', nesneTuru: 'Entegrasyon', nesneKimligi: k, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { kimlik: k };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  // CEO 14.12.2026: Taslak (hazır tanım veya iade edilen) bağlantı üretime açma onayına buradan gönderilir; zincir yeni tanımla aynıdır.
  s.post('/entegrasyon/:id/onaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await rolVar(o.kullanici, HAZIRLAR))) return yok(y);
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const e = (await c.query(`UPDATE entegrasyon_tanimi SET durum = 'Onayda' WHERE kimlik = $1 AND durum = 'Taslak' RETURNING ad, gonderen_sistem, alan_sistem, bilgi_sinifi, paylasim_amaci`, [id])).rows[0];
      if (!e) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'Yalnız Taslak durumundaki bağlantı onaya gönderilir.' }); }
      await kartAc(c, { tur: TUR, baslik: `${TUR}: ${e.ad}`, ozet: `${e.gonderen_sistem} → ${e.alan_sistem} · ${e.bilgi_sinifi} · ${e.paylasim_amaci}`.slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Ticari İşler Direktörü'), await rolId(c, 'Hukuk, Risk ve Uyum Direktörü')], nesneTuru: 'Entegrasyon', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Onaya Gönderildi', nesneTuru: 'Entegrasyon', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT'); return { tamam: true };
    } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); }
  });
  s.post('/entegrasyon/:id/askiya-al', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { neden?: string; aciklama?: string; etkilenen?: string; geciciYontem?: string; kullaniciBildirimi?: string; olcut?: string };
    if (!UUID.test(id) || !(await rolVar(o.kullanici, [...HAZIRLAR, 'Ticari İşler Direktörü']))) return yok(y);
    if (g.neden !== 'Güvenlik Olayı' && g.neden !== 'Ciddi Veri Uyuşmazlığı') return y.code(400).send({ hata: 'Askıya alma nedenini seçiniz.' });
    if (![g.aciklama, g.etkilenen, g.geciciYontem, g.kullaniciBildirimi, g.olcut].every((x) => x?.trim())) return y.code(400).send({ hata: 'Açıklama, etkilenen işler, geçici yöntem, kullanıcı bildirimi ve yeniden açma ölçütü zorunludur.' });
    const e = (await b.db.query(`UPDATE entegrasyon_tanimi SET durum = 'Askıda' WHERE kimlik = $1 AND durum = 'Üretimde' RETURNING ad`, [id])).rows[0];
    if (!e) return y.code(409).send({ hata: 'Yalnız üretimdeki bağlantı askıya alınır.' });
    await b.db.query(`INSERT INTO entegrasyon_askisi (entegrasyon_ref, neden, aciklama, etkilenen_isler, gecici_yontem, kullanici_bildirimi, yeniden_acma_olcutu, askiya_alan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, g.neden, g.aciklama!.trim(), g.etkilenen!.trim(), g.geciciYontem!.trim(), g.kullaniciBildirimi!.trim(), g.olcut!.trim(), o.kullanici]);
    const al: string[] = []; for (const r of ['Ticari İşler Direktörü', 'Hukuk, Risk ve Uyum Direktörü']) al.push(...await rolSahipleri(b.db, await rolId(b.db, r)));
    await bildir(b.db, { olay: `entegrasyon-aski:${id}:${Date.now()}`, kullanicilar: al.filter((x) => x !== o.kullanici), baslik: `Bağlantı Askıya Alındı: ${e.ad}`, ozet: `${g.neden} · ${g.geciciYontem!.trim()}`.slice(0, 200), oncelik: 'Yüksek' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Askıya Alındı', nesneTuru: 'Entegrasyon', nesneKimligi: id, gerekce: g.aciklama!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/entegrasyon/:id/yeniden-ac', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { olcutKarsilandi?: boolean; gerekce?: string };
    if (!UUID.test(id) || !(await rolVar(o.kullanici, ['Ticari İşler Direktörü']))) return yok(y);
    if (g.olcutKarsilandi !== true || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Yeniden açma ölçütünün karşılandığını gerekçesiyle kaydediniz.' });
    const a = (await b.db.query(`UPDATE entegrasyon_askisi SET acilis_zamani = now(), acan_ref = $2, acilis_gerekcesi = $3 WHERE entegrasyon_ref = $1 AND acilis_zamani IS NULL RETURNING kimlik`, [id, o.kullanici, g.gerekce.trim()])).rows[0];
    if (!a) return y.code(409).send({ hata: 'Bağlantı askıda değildir.' });
    await b.db.query(`UPDATE entegrasyon_tanimi SET durum = 'Üretimde' WHERE kimlik = $1`, [id]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Entegrasyon Yeniden Açıldı', nesneTuru: 'Entegrasyon', nesneKimligi: id, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
