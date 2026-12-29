import type { FastifyInstance, FastifyReply } from 'fastify';
import { epostaGecerli } from './eposta.js';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Db = Pool | PoolClient;

/**
 * YG-1698 (A52 Paydaşlar): CRM paydaş kayıtları. Tür ayrıdır: sigorta şirketi (tam kurumsal unvan sigorta şirketi listesinden — YG-1557),
 * sigorta brokeri, sigorta acentesi, kurumsal müşteri, yat sahibi, yat brokeri. Kaydı Strateji ve Paydaş İlişkileri Direktörlüğü tutar;
 * zorunlu alan tamlığı kayıtta gösterilir ve karnede ölçülür (CRM kayıt tamlığı).
 */
export const PAYDAS_TURLERI = ['Sigorta Şirketi', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Sigorta Eksperi', 'Kurumsal Müşteri', 'Yat Sahibi', 'Yat Yetkilisi', 'Yat Brokeri'] as const; // CEO 14.12.2026: eksper ve yat yetkilisi
const BIRIM = 'Strateji ve Paydaş İlişkileri Direktörlüğü';
const EPOSTA = { test: (x: string) => epostaGecerli(x) }; // EPS-1: ortak doğrulayıcı

export type Paydas = { tur: string; unvan: string; kisi_turu: string; sigorta_tsb_kodu?: string | null; vergi_no?: string | null; yetkili_ad?: string | null; telefon?: string | null; eposta?: string | null; il?: string | null };

/** V-1292: zorunlu alanlar — tür, unvan veya ad soyad, kişi türü, telefon veya e-posta, il; tüzel kişide vergi numarası ve yetkili kişi; sigorta şirketinde TSB kodu. */
export function paydasEksikleri(p: Paydas): string[] {
  const e: string[] = []; const v = (x: string | null | undefined) => Boolean(x?.trim());
  if (!PAYDAS_TURLERI.includes(p.tur as typeof PAYDAS_TURLERI[number])) e.push('Tür');
  if (!v(p.unvan)) e.push(p.kisi_turu === 'Gerçek kişi' ? 'Ad soyad' : 'Unvan');
  if (!['Gerçek kişi', 'Tüzel kişi'].includes(p.kisi_turu)) e.push('Kişi türü');
  if (!v(p.telefon) && !v(p.eposta)) e.push('Telefon veya e-posta');
  if (v(p.eposta) && !EPOSTA.test(p.eposta!.trim())) e.push('Geçerli e-posta');
  if (!v(p.il)) e.push('İl');
  if (p.kisi_turu === 'Tüzel kişi') { if (!v(p.vergi_no)) e.push('Vergi numarası'); if (!v(p.yetkili_ad)) e.push('Yetkili kişi'); }
  if (p.tur === 'Sigorta Şirketi' && !v(p.sigorta_tsb_kodu)) e.push('Sigorta şirketi (TSB kodu)');
  return e;
}
/** Aynı kural SQL'de (karne CRM kayıt tamlığı). */
export const PAYDAS_TAM_SQL = (p: string) => `(length(trim(${p}.unvan)) > 0 AND (coalesce(trim(${p}.telefon), '') <> '' OR coalesce(trim(${p}.eposta), '') <> '') AND coalesce(trim(${p}.il), '') <> ''
  AND (${p}.kisi_turu <> 'Tüzel kişi' OR (coalesce(trim(${p}.vergi_no), '') <> '' AND coalesce(trim(${p}.yetkili_ad), '') <> '')) AND (${p}.tur <> 'Sigorta Şirketi' OR ${p}.sigorta_tsb_kodu IS NOT NULL))`;

async function birimde(db: Db, kullanici: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_sahibi_birim = $2 LIMIT 1`, [kullanici, BIRIM])).rowCount);
}

export function paydasYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  s.get('/paydaslar', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await birimde(b.db, o.kullanici))) return yok(y);
    const l = (await b.db.query(`SELECT p.*, s.tam_unvan sigorta_unvani FROM paydas_kaydi p LEFT JOIN sigorta_sirketi s ON s.tsb_kodu = p.sigorta_tsb_kodu ORDER BY p.tur, p.unvan`)).rows;
    const kayitlar = l.map((p) => ({ ...p, eksikler: paydasEksikleri(p) }));
    const tam = kayitlar.filter((p) => p.durum === 'Aktif' && !p.eksikler.length).length; const aktif = kayitlar.filter((p) => p.durum === 'Aktif').length;
    return { turler: PAYDAS_TURLERI, sigortaSirketleri: (await b.db.query(`SELECT tsb_kodu, tam_unvan FROM sigorta_sirketi WHERE durum = 'Aktif' ORDER BY tam_unvan`)).rows, kayitlar, tamlik: aktif ? Math.round((tam / aktif) * 1000) / 10 : null };
  });

  // "Paydaş Kaydını Kaydet": yeni kayıt veya güncelleme (kimlik verilirse). Sigorta şirketinde unvan sigorta şirketi listesindeki tam kurumsal unvandır.
  s.post('/paydas', oturumlu, async (i, y) => {
    const o = i.oturum!; if (o.grup !== 'LGM İç Rolü' || !(await birimde(b.db, o.kullanici))) return yok(y);
    const g = (i.body ?? {}) as Paydas & { kimlik?: string; yetkili_gorev?: string; adres?: string; notlar?: string; durum?: string };
    if (!PAYDAS_TURLERI.includes(g.tur as typeof PAYDAS_TURLERI[number]) || !['Gerçek kişi', 'Tüzel kişi'].includes(g.kisi_turu)) return y.code(400).send({ hata: 'Paydaş türünü ve kişi türünü seçiniz.' });
    if (g.tur === 'Sigorta Şirketi') {
      const s = g.sigorta_tsb_kodu ? (await b.db.query(`SELECT tam_unvan FROM sigorta_sirketi WHERE tsb_kodu = $1`, [g.sigorta_tsb_kodu])).rows[0] : null;
      if (!s) return y.code(400).send({ hata: 'Sigorta şirketini listeden seçiniz.' });
      g.unvan = s.tam_unvan; g.kisi_turu = 'Tüzel kişi';
    } else g.sigorta_tsb_kodu = null;
    if (!g.unvan?.trim()) return y.code(400).send({ hata: 'Unvan veya ad soyad zorunludur.' });
    if (g.eposta?.trim() && !EPOSTA.test(g.eposta.trim())) return y.code(400).send({ hata: 'E-posta adresini kontrol ediniz.' });
    const d = { tur: g.tur, unvan: g.unvan.trim().slice(0, 300), sigorta_tsb_kodu: g.sigorta_tsb_kodu ?? null, kisi_turu: g.kisi_turu, vergi_no: g.vergi_no?.trim() || null, yetkili_ad: g.yetkili_ad?.trim() || null, yetkili_gorev: g.yetkili_gorev?.trim() || null, telefon: g.telefon?.trim() || null, eposta: g.eposta?.trim().toLowerCase() || null, adres: g.adres?.trim() || null, il: g.il?.trim() || null, notlar: g.notlar?.trim() || null };
    let kimlik = g.kimlik;
    if (kimlik) {
      if (!UUID.test(kimlik)) return yok(y);
      const durum = g.durum === 'Pasif' ? 'Pasif' : 'Aktif';
      const r = await b.db.query(`UPDATE paydas_kaydi SET tur = $2, unvan = $3, sigorta_tsb_kodu = $4, kisi_turu = $5, vergi_no = $6, yetkili_ad = $7, yetkili_gorev = $8, telefon = $9, eposta = $10, adres = $11, il = $12, notlar = $13, durum = $14, guncelleme_zamani = now() WHERE kimlik = $1`,
        [kimlik, d.tur, d.unvan, d.sigorta_tsb_kodu, d.kisi_turu, d.vergi_no, d.yetkili_ad, d.yetkili_gorev, d.telefon, d.eposta, d.adres, d.il, d.notlar, durum]);
      if (!r.rowCount) return yok(y);
    } else {
      const no = `PDS-${String((await b.db.query(`SELECT nextval('paydas_no') n`)).rows[0].n).padStart(5, '0')}`;
      kimlik = (await b.db.query(`INSERT INTO paydas_kaydi (paydas_no, tur, unvan, sigorta_tsb_kodu, kisi_turu, vergi_no, yetkili_ad, yetkili_gorev, telefon, eposta, adres, il, notlar, kaydeden_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING kimlik`,
        [no, d.tur, d.unvan, d.sigorta_tsb_kodu, d.kisi_turu, d.vergi_no, d.yetkili_ad, d.yetkili_gorev, d.telefon, d.eposta, d.adres, d.il, d.notlar, o.kullanici])).rows[0].kimlik as string;
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: g.kimlik ? 'Paydaş Kaydı Güncellendi' : 'Paydaş Kaydı Açıldı', nesneTuru: 'paydas_kaydi', nesneKimligi: kimlik!, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik, eksikler: paydasEksikleri(d) };
  });
}
