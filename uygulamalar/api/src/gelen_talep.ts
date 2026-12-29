import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { bildir, mesaiIcinde } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc, kartKapat } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { rolSahipleri, rolSahibiMi } from './makam.js';
import { UUID, anahtarla, istanbulYil } from './yat.js';

type Db = Pool | PoolClient;
const EPOSTA = { test: (x: string) => epostaGecerli(x) }; // EPS-1: ortak doğrulayıcı
const MPM = 'Müşteri ve Paydaş Gelişim Uzmanı'; const MPY = 'Müşteri ve Paydaş Gelişim Uzmanı';
const TUR = 'Gelen Talep';

/**
 * YG-1543, YG-1554, YG-1508 (K-211, D-054): web formundan gelen talep konuya göre doğrudan ilgili role yönlendirilir.
 * Basında sözcülüğü atamaya kadar Genel Müdür Yardımcısı yürütür (K-235). "Diğer" ve konusu belirsiz talep Strateji ve Paydaş İlişkileri Direktörlüğünde yönlendirilir.
 */
export const KONU_ROL: Record<string, string> = {
  'Yat / hasar / bakım': 'Operasyon Müdürü',
  'Firma / tedarikçi': 'Paydaş Yönetimi Uzmanı',
  'İş başvurusu': 'İnsan Kaynakları Uzmanı',
  'Basın': 'Genel Müdür Yardımcısı',
  'Fatura / ödeme': 'Muhasebe ve Finans Uzmanı',
  'Garanti veya şikâyet bildirimi': MPY,
  'Kişisel veri başvurusu': 'Hukuk, Risk ve Uyum Direktörü',
  'Diğer': MPM,
};
const YONLENDIRILEBILIR = [...new Set(Object.values(KONU_ROL)), 'Teknik Müdür', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'];

/** Hedef rolde görev açar; kişisel veri başvurusunda 30 gün, diğerlerinde mesai içi 1 saat, mesai dışı ertesi mesai başlangıcından 1 saat. */
export async function hedefeGorevAc(c: Db, t: { kimlik: string; talep_no: string; konu: string; ozet: string }, rol: string, simdi = new Date()) {
  let son: Date;
  if (t.konu === 'Kişisel veri başvurusu') son = new Date(simdi.getTime() + 30 * 86_400_000);
  else if (mesaiIcinde(simdi)) son = new Date(simdi.getTime() + 3_600_000);
  else { const { bitisKaydir, tatilGunleri } = await import('./sure.js'); son = bitisKaydir(new Date(simdi.getTime() + 3_600_000), 'Normal', await tatilGunleri(c)).bitis; }
  await kartAc(c, { tur: TUR, kategori: 'gorev', baslik: `${t.talep_no} · ${t.konu}`, ozet: t.ozet.slice(0, 300), sahipRol: await rolId(c, rol), sonZaman: son, nesneTuru: TUR, nesneKimligi: t.kimlik });
  // YG-1555: görevi alan rolün üstündeki dolu silsileye bilgi bildirimi (onay adımı değil).
  await (await import('./silsile.js')).silsileBildir(c, await rolId(c, rol), { olay: `gelen-talep-silsile:${t.kimlik}:${rol}`, baslik: `Birime Yönlendirilen Talep: ${t.talep_no}`, ozet: `${t.konu} · ${rol}` });
  await c.query(`UPDATE gelen_talep SET durum = $2, yonlenen_rol = $3 WHERE kimlik = $1`, [t.kimlik, rol === MPM && t.konu === 'Diğer' ? 'Yönlendirme bekliyor' : 'Yönlendirildi', rol]);
}

/** YG-1553: hasar, arıza veya acil içerik; bu içerikteki talep hangi kanaldan gelirse gelsin Operasyona düşer. */
export const HASAR_SOZCUK = /(hasar|arıza|ariza|kaza|çarp|carp|batı|bati|batma|su al|yangın|yangin|sürükl|surukl|karaya|motor çalışmıyor|damage|accident|sinking|fire|leak)/i;
export async function kanaldanGelenTalep(c: Db, g: { kanal: 'Telefon' | 'WhatsApp'; telefon: string; adSoyad: string; mesaj: string; hasar?: boolean }, simdi = new Date()): Promise<{ talepNo: string; konu: string; rol: string }> {
  const konu = g.hasar || HASAR_SOZCUK.test(g.mesaj) ? 'Yat / hasar / bakım' : 'Diğer';
  const no = `GT-${istanbulYil(simdi)}-${String((await c.query(`SELECT nextval('gelen_talep_no') n`)).rows[0].n).padStart(4, '0')}`;
  const id = (await c.query(`INSERT INTO gelen_talep (talep_no, kanal, konu, ad_soyad, telefon, mesaj) VALUES ($1,$2,$3,$4,$5,$6) RETURNING kimlik`, [no, g.kanal, konu, g.adSoyad.slice(0, 120), g.telefon.slice(0, 30), g.mesaj.slice(0, 4000)])).rows[0].kimlik as string;
  await hedefeGorevAc(c, { kimlik: id, talep_no: no, konu, ozet: g.mesaj }, KONU_ROL[konu]!, simdi);
  if (konu === 'Yat / hasar / bakım' && !mesaiIcinde(simdi)) {
    const n = await (await import('./acil.js')).nobetci(c, 'Dosya Sorumlusu', simdi);
    if (n) await (await import('./bildirim.js')).bildir(c, { olay: `gelen-talep-nobet:${id}`, kullanicilar: [n], baslik: `Gelen Talep (Mesai Dışı, ${g.kanal}): ${no}`, ozet: g.mesaj.slice(0, 200), oncelik: 'Yüksek', acil: true }, simdi);
  }
  return { talepNo: no, konu, rol: KONU_ROL[konu]! };
}

export function gelenTalepYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const mpi = async (k: string) => (await rolSahibiMi(b.db, await rolId(b.db, MPM), k)) || (await rolSahibiMi(b.db, await rolId(b.db, MPY), k));
  // YG-1699 (A52-S2): yönlendirme Müdürde; rolSahipleri vekâleti de kapsadığından Müdür Yardımcısı yalnız vekâlette yönlendirir.
  const yonlendirir = async (k: string) => (await rolSahibiMi(b.db, await rolId(b.db, MPM), k));
  const HASAR = ['Yat / hasar / bakım', 'Garanti veya şikâyet bildirimi', 'Diğer'];

  /**
   * YG-1543: web sitesi formu bu uca doğrudan gönderir; yalnız SITE_KOKENI (ör. https://www.alanadi.com.tr; virgülle birden çok) kökenine izin verilir.
   * Site, istekte x-yatonet: 1 başlığını gönderir (ön kontrol bu başlığa izin verir). Gönderim kişisel veri içerdiğinden köken dışı istek reddedilmez ama yanıtı okunamaz.
   */
  const kokenIzni = (i: { headers: Record<string, string | string[] | undefined> }, y: FastifyReply) => {
    const k = String(i.headers.origin ?? ''); const izinli = (process.env.SITE_KOKENI ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    if (k && izinli.includes(k)) y.header('access-control-allow-origin', k).header('vary', 'Origin').header('access-control-allow-methods', 'POST, OPTIONS').header('access-control-allow-headers', 'content-type, x-yatonet').header('access-control-max-age', '600');
  };
  s.options('/iletisim/gelen-talep', async (i, y) => { kokenIzni(i, y); return y.code(204).send(); });
  s.get('/iletisim/gelen-talep-konulari', async (i, y) => { kokenIzni(i, y); return Object.keys(KONU_ROL); });
  // Herkese açık (web sitesi formu); saatte 5'ten fazla talep aynı adresten kabul edilmez.
  s.post('/iletisim/gelen-talep', async (i, y) => {
    kokenIzni(i, y);
    const g = (i.body ?? {}) as { konu?: string; adSoyad?: string; eposta?: string; telefon?: string; mesaj?: string; dosyaNo?: string };
    const konu = anahtarla(KONU_ROL, g.konu) ? g.konu! : 'Diğer';
    const ad = (g.adSoyad ?? '').trim(); const ep = (g.eposta ?? '').trim(); const mesaj = (g.mesaj ?? '').trim();
    if (!ad || !EPOSTA.test(ep) || !mesaj) return y.code(400).send({ hata: 'Ad soyad, e-posta ve mesaj zorunludur.' });
    if (konu === 'Garanti veya şikâyet bildirimi' && !g.dosyaNo?.trim()) return y.code(400).send({ hata: 'Garanti veya şikâyet bildiriminde dosya numarasını yazmanızı rica ederiz.' });
    if (Number((await b.db.query(`SELECT count(*) n FROM gelen_talep WHERE adres = $1 AND olusturma_zamani > now() - interval '1 hour'`, [i.ip])).rows[0].n) >= 5) return y.code(429).send({ hata: 'Çok sayıda talep gönderildi; lütfen daha sonra tekrar deneyiniz.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const no = `GT-${istanbulYil()}-${String((await c.query(`SELECT nextval('gelen_talep_no') n`)).rows[0].n).padStart(4, '0')}`;
      const t = (await c.query(`INSERT INTO gelen_talep (talep_no, kanal, konu, ad_soyad, e_posta, telefon, mesaj, dosya_no, adres) VALUES ($1,'Web Formu',$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`,
        [no, konu, ad.slice(0, 120), ep, (g.telefon ?? '').trim().slice(0, 30) || null, mesaj.slice(0, 4000), g.dosyaNo?.trim().slice(0, 40) || null, i.ip])).rows[0].kimlik as string;
      await hedefeGorevAc(c, { kimlik: t, talep_no: no, konu, ozet: mesaj }, KONU_ROL[konu]!);
      await c.query('COMMIT');
      return { tamam: true, talepNo: no };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });

  s.get('/gelen-talepler', oturumlu, async (i, y) => {
    if (!(await mpi(i.oturum!.kullanici))) return yok(y);
    return { roller: YONLENDIRILEBILIR, yonlendirir: await yonlendirir(i.oturum!.kullanici), hasarKonulari: HASAR, talepler: (await b.db.query(`SELECT kimlik, talep_no, kanal, konu, ad_soyad, e_posta, telefon, mesaj, dosya_no, durum, yonlenen_rol, olusturma_zamani FROM gelen_talep ORDER BY olusturma_zamani DESC LIMIT 100`)).rows };
  });
  // YG-1699 (A52-S2): Müşteri ve Paydaş Gelişim Uzmanı hasar içerikli talebi Operasyon Müdürüne aktarır.
  s.post('/gelen-talep/:id/operasyona-aktar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await mpi(o.kullanici))) return yok(y);
    const t = (await b.db.query(`SELECT kimlik, talep_no, konu, mesaj, yonlenen_rol FROM gelen_talep WHERE kimlik = $1`, [id])).rows[0]; if (!t) return yok(y);
    if (!HASAR.includes(t.konu)) return y.code(409).send({ hata: 'Operasyona Aktar yalnız hasar içerikli talepte kullanılır.' });
    if (t.yonlenen_rol === 'Operasyon Müdürü') return y.code(409).send({ hata: 'Talep Operasyon Müdürüne aktarılmıştır.' });
    await kartKapat(b.db, TUR, id);
    await hedefeGorevAc(b.db, { kimlik: id, talep_no: t.talep_no, konu: t.konu, ozet: t.mesaj }, 'Operasyon Müdürü');
    await b.db.query(`UPDATE gelen_talep SET durum = 'Yönlendirildi', yonlendiren_ref = $2 WHERE kimlik = $1`, [id, o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gelen Talep Operasyona Aktarıldı', nesneTuru: TUR, nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // "Diğer" veya yanlış konudaki talep Strateji ve Paydaş İlişkileri Direktörlüğünce seçilen role yönlendirilir.
  s.post('/gelen-talep/:id/yonlendir', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { rol } = (i.body ?? {}) as { rol?: string };
    if (!UUID.test(id) || !(await mpi(o.kullanici))) return yok(y);
    if (!(await yonlendirir(o.kullanici))) return y.code(403).send({ hata: 'Gelen talebi Müşteri ve Paydaş Gelişim Uzmanı yönlendirir; hasar içerikli talepte "Operasyona Aktar"ı kullanınız.' });
    if (!YONLENDIRILEBILIR.includes(rol ?? '')) return y.code(400).send({ hata: 'Yönlendirilecek birimi seçiniz.' });
    const t = (await b.db.query(`SELECT kimlik, talep_no, konu, mesaj FROM gelen_talep WHERE kimlik = $1`, [id])).rows[0];
    if (!t) return yok(y);
    await kartKapat(b.db, TUR, id);
    await hedefeGorevAc(b.db, { kimlik: id, talep_no: t.talep_no, konu: t.konu, ozet: t.mesaj }, rol!);
    if (rol === 'İnsan Kaynakları Uzmanı') await (await import('./gelen_eposta.js')).ikBasvurusuKutudanCikar(b.db, id); // YG-1508: başvuru info@ kutusundan silinir, kayıt İK'da kalır
    await b.db.query(`UPDATE gelen_talep SET durum = 'Yönlendirildi', yonlendiren_ref = $2 WHERE kimlik = $1`, [id, o.kullanici]);
    await bildir(b.db, { olay: `gelen-talep-yon:${id}:${rol}`, kullanicilar: await rolSahipleri(b.db, await rolId(b.db, rol!)), baslik: `Gelen Talep Yönlendirildi: ${t.talep_no}`, ozet: t.konu });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Gelen Talep Yönlendirildi', nesneTuru: TUR, nesneKimligi: id, yeni: { rol }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}
