import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { birKez } from './bildirim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { isGunuSonu } from './teklif.js';
import { istanbulBugun, istanbulYil, istanbulAy } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

const FYM = 'Paydaş Yönetimi Uzmanı'; const BTD = 'Strateji ve Paydaş İlişkileri Direktörü'; const GMY = 'Genel Müdür Yardımcısı';
export type PoliceSatiri = { kimlik: string; ticari_unvan: string; sicil_no: string; bitis: string | null; limit_eur: string | null; gozetim: boolean | null; durum: 'Eksik' | 'Süresi Dolmuş' | 'Düşük' | 'Uygun'; tavsiye: boolean };

/** YG-1471: ağdaki Çözüm Ortaklarının son sorumluluk poliçesi; önerilen seviye LMT-1 parametresidir, ağa kabul şartı değildir. */
export async function policeListesi(db: Pool): Promise<PoliceSatiri[]> {
  const { rows } = await db.query(
    `SELECT u.kimlik, u.ticari_unvan, u.sicil_no, s.gecerlilik_bitis::text bitis, s.police_limit_eur limit_eur, s.gozetim_muhafaza gozetim, s.kimlik belge, (s.gecerlilik_bitis < current_date) dolmus, (s.police_limit_eur < coalesce((SELECT max(l.limit_eur) FROM firma_police_brans_limit l JOIN brans_yetkinligi y ON y.ana_brans = l.brans WHERE y.kurulus_ref = u.kimlik), (SELECT deger FROM sistem_parametresi WHERE kod = 'police_olay_basi_limit_eur'))) dusuk
       FROM kurulus u LEFT JOIN LATERAL (SELECT * FROM sicil_belgesi b WHERE b.kurulus_ref = u.kimlik AND b.tur ILIKE '%sigorta%' ORDER BY b.olusturma_zamani DESC LIMIT 1) s ON true
      WHERE 'Çözüm Ortağı' = ANY(u.kayit_rolleri) AND u.kayit_asamasi IN ('Onaylı', 'Koşullu Onaylı') AND u.ag_statusu IN ('Aktif', 'Kısıtlı') ORDER BY u.ticari_unvan LIMIT 2000`);
  return rows.map((r) => {
    const durum = !r.belge ? 'Eksik' as const : r.dolmus ? 'Süresi Dolmuş' as const : r.dusuk ? 'Düşük' as const : 'Uygun' as const;
    return { kimlik: r.kimlik, ticari_unvan: r.ticari_unvan, sicil_no: r.sicil_no, bitis: r.bitis, limit_eur: r.limit_eur, gozetim: r.gozetim, durum, tavsiye: r.gozetim !== true };
  });
}

/** YG-1471: üç ayda bir Paydaş Yönetimi Uzmanına görev; 10 iş günü; silsile Direktör ve GMY; süre aşımı onay kartlarının ortak yükseltmesiyle üst kademeye gider. */
export async function policeGozdenGecirIsle(db: Pool, simdi = new Date()): Promise<boolean> {
  const anahtar = `${istanbulYil(simdi)}-${Math.floor(istanbulAy(simdi) / 3) + 1}`;
  if (!(await birKez(db, 'firma_police_gozden_gecir', anahtar))) return false;
  const l = await policeListesi(db); const say = (d: string) => l.filter((x) => x.durum === d).length;
  await kartAc(db, { tur: 'Firma Poliçe Gözden Geçirme', baslik: `${anahtar} Firma Poliçe Gözden Geçirme`, ozet: `Eksik: ${say('Eksik')} · Süresi Dolmuş: ${say('Süresi Dolmuş')} · Düşük: ${say('Düşük')}`, zincir: [await rolId(db, BTD), await rolId(db, GMY)], sonZaman: await isGunuSonu(db, simdi, 10), nesneTuru: 'Firma Poliçe Listesi', nesneKimligi: anahtar });
  return true;
}

export function firmaPoliceYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  // YG-343: branşa göre asgari limit; tanımsız branşta LMT-1 geçerlidir.
  s.post('/firma/police-brans-limit', oturumlu, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { brans?: string; limit?: unknown }; const l = Number(g.limit);
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2 LIMIT 1`, [o.kullanici, BTD])).rowCount) return yok(y); // R01: branş asgari limiti (eski Firma Yönetimi Müdürü kararı) Strateji ve Paydaş İlişkileri Direktöründe
    if (!g.brans?.trim() || !(l > 0)) return y.code(400).send({ hata: 'Branş ve limit zorunludur.' });
    await b.db.query(`INSERT INTO firma_police_brans_limit (brans, limit_eur, giren_ref) VALUES ($1,$2,$3) ON CONFLICT (brans) DO UPDATE SET limit_eur = $2, giren_ref = $3, zaman = now()`, [g.brans.trim(), l, o.kullanici]);
    return { tamam: true };
  });
  // YG-1471 (BLD-95, CEO 17.11.2026): poliçe tavsiye hatırlatması; varyant listedeki duruma göre seçilir, aynı firmaya aynı gün bir kez.
  s.post('/firma/:id/police-hatirlat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2 LIMIT 1`, [o.kullanici, FYM])).rowCount) return yok(y);
    const s0 = (await policeListesi(b.db)).find((x) => x.kimlik === id); if (!s0) return yok(y);
    if (s0.durum === 'Uygun' && !s0.tavsiye) return y.code(409).send({ hata: 'Bu firmanın poliçesi uygun görünmektedir.' });
    const kod = s0.durum === 'Süresi Dolmuş' ? 'BLD-95S' : s0.durum === 'Düşük' ? 'BLD-95D' : 'BLD-95';
    const { metinGetir } = await import('./metin.js'); const { bildir, disGonder, birKez } = await import('./bildirim.js');
    if (!(await birKez(b.db, 'police-hatirlat', `${id}:${istanbulBugun()}`))) return y.code(409).send({ hata: 'Bu firmaya bugün hatırlatma gönderilmiştir.' });
    const metin = await metinGetir(b.db, kod, 'tr', { tarih: s0.bitis ? s0.bitis.split('-').reverse().join('.') : '', 'bağlantı': b.webAdresi });
    const kisi = (await b.db.query(`SELECT u.kullanici_ref, h.e_posta FROM kurulus_kullanici u JOIN kullanici_hesabi h ON h.kimlik = u.kullanici_ref WHERE u.kurulus_ref = $1`, [id])).rows;
    await bildir(b.db, { olay: `police-hatirlat:${id}:${Date.now()}`, kullanicilar: kisi.map((x) => x.kullanici_ref as string), baslik: 'Sorumluluk Poliçesi Hatırlatması', ozet: metin });
    for (const x of kisi) if (x.e_posta) await disGonder(b.db, { olay: `bld95:${id}:${x.kullanici_ref}:${istanbulBugun()}`, eposta: x.e_posta, konu: 'Sorumluluk Poliçesi Hatırlatması', metin });
    return { kod };
  });
  s.get('/firma/police-listesi', oturumlu, async (i, y) => {
    const yetkili = (await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = ANY($2::text[]) LIMIT 1`, [i.oturum!.kullanici, [FYM, BTD, GMY]])).rowCount;
    return yetkili ? policeListesi(b.db) : yok(y);
  });
}
