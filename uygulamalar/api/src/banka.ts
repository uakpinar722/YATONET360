import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { birKez } from './bildirim.js';
import { izYaz } from './denetim.js';
import { rolId } from './ihbar.js';
import { kartAc } from './is_motoru.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { faturaTahsilatIsle } from './ticari.js';
import { webhookIsleyicisiEkle } from './webhook.js';
import { R2 } from './para.js';
import { istanbulBugun } from './yat.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-905, YG-1322: banka ekstresi içe aktarımı ve tahsilat eşleştirmesi. Bankanın verdiği ekstre dosyası (CSV; noktalı virgül, virgül veya sekme ayraçlı)
 * aktarılır; her alacak hareketi için sistem açık faturayı önerir (tutar, fatura/proforma veya dosya numarası, ödeyen adı). Eşleşmeyi Muhasebe ve
 * Finans Müdürü onaylar; onayla tahsilat faturaya yazılır. Giden hareketler tahsilat kapsamı dışındadır. Ay sonunda eşleşmeyen alacak hareketleri raporlanır.
 */
type Db = Pool | PoolClient;
const MFM = 'Muhasebe ve Finans Uzmanı';
const GORUR = [MFM, 'Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];

export type EkstreSatiri = { tarih: string; tutar: number; aciklama: string; karsiTaraf: string | null; karsiIban: string | null; referans: string | null };

/** "1.234,56" / "1234.56" / "-1.234,56 TL" → sayı. */
export function tutarOku(s: string): number | null {
  let x = s.replace(/[^\d,.-]/g, '');
  if (!x || !/\d/.test(x)) return null;
  if (x.includes(',') && x.includes('.')) x = x.lastIndexOf(',') > x.lastIndexOf('.') ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
  else if (x.includes(',')) x = /,\d{1,2}$/.test(x) ? x.replace(',', '.') : x.replace(/,/g, '');
  else if ((x.match(/\./g) ?? []).length > 1) x = x.replace(/\./g, '');
  const n = Number(x); return Number.isFinite(n) ? n : null;
}
/** "31.12.2026", "31/12/2026", "2026-12-31" → "2026-12-31". */
export function tarihOku(s: string): string | null {
  const t = s.trim(); let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/); if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return null;
}
const sade = (x: string) => x.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/** Başlık satırından sütunları tanır; tutar tek sütun ya da Borç/Alacak ayrı olabilir. */
export function ekstreAyristir(icerik: string): { satirlar: EkstreSatiri[]; hatalar: string[] } {
  const metin = icerik.replace(/^﻿/, ''); const satirlar = metin.split(/\r?\n/).filter((x) => x.trim());
  if (!satirlar.length) return { satirlar: [], hatalar: ['Dosya boştur.'] };
  const ayrac = [';', '\t', ','].map((a) => [a, satirlar[0]!.split(a).length] as const).sort((x, y) => y[1] - x[1])[0]![0];
  const bol = (s: string) => { const r: string[] = []; let k = ''; let t = false; for (const ch of s) { if (ch === '"') t = !t; else if (ch === ayrac && !t) { r.push(k.trim()); k = ''; } else k += ch; } r.push(k.trim()); return r; };
  const bas = bol(satirlar[0]!).map(sade);
  const bul = (...a: string[]) => bas.findIndex((h) => a.some((x) => h.includes(x)));
  const iTarih = bul('islemtarihi', 'valor', 'tarih', 'date'); const iTutar = bul('tutar', 'amount', 'islemtutari'); const iBorc = bul('borc', 'debit'); const iAlacak = bul('alacak', 'credit');
  const iAcik = bul('aciklama', 'description', 'islemaciklamasi'); const iKarsi = bul('karsitaraf', 'gonderen', 'alici', 'unvan', 'counterparty'); const iIban = bul('iban'); const iRef = bul('referans', 'dekont', 'fisno', 'reference');
  if (iTarih < 0 || (iTutar < 0 && iAlacak < 0)) return { satirlar: [], hatalar: ['Başlık satırında Tarih ve Tutar (veya Borç/Alacak) sütunu bulunamadı.'] };
  const sonuc: EkstreSatiri[] = []; const hatalar: string[] = [];
  satirlar.slice(1).forEach((s, n) => {
    const h = bol(s); const tarih = tarihOku(h[iTarih] ?? '');
    let tutar = iTutar >= 0 ? tutarOku(h[iTutar] ?? '') : null;
    if (tutar === null && (iAlacak >= 0 || iBorc >= 0)) { const a = iAlacak >= 0 ? tutarOku(h[iAlacak] ?? '') ?? 0 : 0; const b = iBorc >= 0 ? tutarOku(h[iBorc] ?? '') ?? 0 : 0; tutar = R2(Math.abs(a) - Math.abs(b)); }
    if (!tarih || tutar === null || tutar === 0) { hatalar.push(`${n + 2}. satır okunamadı.`); return; }
    sonuc.push({ tarih, tutar: R2(tutar), aciklama: (iAcik >= 0 ? h[iAcik] : '')?.slice(0, 500) ?? '', karsiTaraf: iKarsi >= 0 ? h[iKarsi]?.slice(0, 200) || null : null, karsiIban: iIban >= 0 ? h[iIban]?.replace(/\s/g, '').slice(0, 34) || null : null, referans: iRef >= 0 ? h[iRef]?.slice(0, 100) || null : null });
  });
  return { satirlar: sonuc, hatalar };
}

type Aday = { kimlik: string; fatura_no: string | null; proforma_no: string; dosya_no: string; muhatap_ad: string | null; kalan_eur: number; kur: number | null };
/** Alacak hareketi için en uygun açık faturayı puanlar (50 ve üstü öneri olur). */
export function eslesmePuani(h: { tutar: number; aciklama: string; karsiTaraf: string | null }, f: Aday, paraBirimi: 'EUR' | 'TRY'): { puan: number; gerekce: string[] } {
  const g: string[] = []; let puan = 0; const metin = `${h.aciklama} ${h.karsiTaraf ?? ''}`.toLocaleUpperCase('tr-TR');
  const kalan = paraBirimi === 'EUR' ? f.kalan_eur : f.kur ? R2(f.kalan_eur * f.kur) : null;
  if (kalan !== null && Math.abs(kalan - h.tutar) <= 0.01) { puan += 50; g.push('tutar kalan bakiyeye eşit'); }
  else if (kalan !== null && h.tutar < kalan && h.tutar > 0) { puan += 10; g.push('kısmi ödeme olabilir'); }
  if ((f.fatura_no && metin.includes(f.fatura_no.toLocaleUpperCase('tr-TR'))) || metin.includes(f.proforma_no.toLocaleUpperCase('tr-TR'))) { puan += 40; g.push('açıklamada fatura/proforma numarası'); }
  else if (metin.includes(f.dosya_no)) { puan += 30; g.push('açıklamada dosya numarası'); }
  const ad = sade(f.muhatap_ad ?? ''); if (ad.length >= 4 && sade(metin).includes(ad.slice(0, 12))) { puan += 10; g.push('ödeyen adı muhatapla uyumlu'); }
  return { puan, gerekce: g };
}

async function adaylar(db: Db): Promise<Aday[]> {
  return (await db.query(`SELECT f.kimlik, f.fatura_no, f.proforma_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, t.unvan_ad_soyad muhatap_ad, (f.acik_eur)::float8 kalan_eur, f.kur::float8 kur
    FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref LEFT JOIN taraf t ON t.kimlik = f.muhatap_taraf_ref WHERE f.durum IN ('Faturalandı', 'Kısmi Tahsil') AND f.acik_eur > 0`)).rows;
}

/** Ekstreyi kaydeder, hareketleri yazar ve alacak hareketleri için öneri üretir. */
export async function ekstreAktar(c: PoolClient, g: { hesap: string; paraBirimi: 'EUR' | 'TRY'; dosyaAdi: string; icerik: string; yukleyen: string | null }) {
  const ozet = createHash('sha256').update(g.icerik).digest('hex');
  if ((await c.query(`SELECT 1 FROM banka_ekstresi WHERE ozet_sha256 = $1`, [ozet])).rowCount) throw Object.assign(new Error('Bu ekstre daha önce aktarılmıştır.'), { statusCode: 409 });
  const { satirlar, hatalar } = ekstreAyristir(g.icerik);
  if (!satirlar.length) throw Object.assign(new Error(hatalar[0] ?? 'Ekstrede okunabilir hareket yok.'), { statusCode: 400 });
  const t = satirlar.map((x) => x.tarih).sort();
  const e = (await c.query(`INSERT INTO banka_ekstresi (banka_hesabi, para_birimi, dosya_adi, ozet_sha256, ilk_tarih, son_tarih, hareket_sayisi, yukleyen_ref, kaynak) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kimlik`,
    [g.hesap, g.paraBirimi, g.dosyaAdi.slice(0, 200), ozet, t[0], t[t.length - 1], satirlar.length, g.yukleyen, g.yukleyen ? 'Dosya' : 'Banka Bağlantısı'])).rows[0].kimlik as string;
  const aday = await adaylar(c); let onerilen = 0;
  for (const [i, h] of satirlar.entries()) {
    let durum = 'Eşleşmedi'; let fatura: string | null = null; let puan: number | null = null; let gerekce: string | null = null;
    if (h.tutar < 0) { durum = 'Kapsam Dışı'; gerekce = 'Giden hareket; tahsilat değildir.'; }
    else {
      const en = aday.map((f) => ({ f, ...eslesmePuani(h, f, g.paraBirimi) })).sort((x, y) => y.puan - x.puan)[0];
      if (en && en.puan >= 50) { durum = 'Önerildi'; fatura = en.f.kimlik; puan = en.puan; gerekce = en.gerekce.join('; '); onerilen++; }
    }
    await c.query(`INSERT INTO banka_hareketi (ekstre_ref, sira, tarih, tutar, aciklama, karsi_taraf, karsi_iban, referans, eslesme_durumu, onerilen_fatura_ref, oneri_puani, oneri_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [e, i + 1, h.tarih, h.tutar, h.aciklama, h.karsiTaraf, h.karsiIban, h.referans, durum, fatura, puan, gerekce]);
  }
  return { kimlik: e, hareket: satirlar.length, onerilen, okunamayan: hatalar };
}

/** Ay sonu: önceki ayın eşleşmeyen alacak hareketleri Muhasebe ve Finans Uzmanına görev olarak düşer (ayda bir kez). */
export async function bankaAySonuIsle(db: Pool, simdi = new Date()): Promise<boolean> {
  const y = new Date(simdi.getTime() + 3 * 3_600_000); const once = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth() - 1, 1)); const donem = once.toISOString().slice(0, 7);
  const r = (await db.query(`SELECT count(*)::int n, coalesce(sum(tutar), 0)::float8 t FROM banka_hareketi WHERE tutar > 0 AND eslesme_durumu IN ('Eşleşmedi', 'Önerildi', 'Reddedildi') AND to_char(tarih, 'YYYY-MM') = $1`, [donem])).rows[0];
  if (!r.n || !(await birKez(db, 'banka-ay-sonu', donem))) return false;
  await kartAc(db, { tur: 'Eşleşmeyen Banka Hareketleri', kategori: 'gorev', baslik: `${donem} · Eşleşmeyen Banka Hareketleri (${r.n})`, ozet: `${donem} döneminde tahsilata eşleşmemiş ${r.n} alacak hareketi var. Tahsilat ve Mutabakat sekmesindeki Banka Ekstresi bölümünde eşleştiriniz veya kapsam dışı işaretleyiniz.`, oncelik: 'Normal', sahipRol: await rolId(db, MFM), nesneTuru: 'Banka Ekstresi', nesneKimligi: `banka:${donem}` });
  return true;
}

/**
 * YG-1307, YG-905: banka bağlantısı (webhook kaynağı "banka", olay_turu "ekstre"; veri: hesap, paraBirimi EUR/TRY, dosyaAdi, icerik) hesap hareketlerini
 * dosya yüklemesiyle aynı biçimde aktarır; eşleşme önerileri üretilir, onayı Muhasebe ve Finans Uzmanı verir. Aynı içerik ikinci kez aktarılmaz.
 */
webhookIsleyicisiEkle('banka', 'ekstre', async (c, o) => {
  const v = (o.veri ?? {}) as { hesap?: unknown; paraBirimi?: unknown; dosyaAdi?: unknown; icerik?: unknown };
  if (typeof v.hesap !== 'string' || !v.hesap.trim() || (v.paraBirimi !== 'EUR' && v.paraBirimi !== 'TRY') || typeof v.icerik !== 'string' || !v.icerik.trim() || v.icerik.length > 5_000_000) throw new Error('hesap, paraBirimi (EUR/TRY) ve icerik zorunludur.');
  await ekstreAktar(c, { hesap: v.hesap.trim().slice(0, 100), paraBirimi: v.paraBirimi, dosyaAdi: typeof v.dosyaAdi === 'string' && v.dosyaAdi.trim() ? v.dosyaAdi.trim() : `banka-${o.olayKimligi}.csv`, icerik: v.icerik, yukleyen: null });
});

export function bankaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const roller = async (k: string) => (await b.db.query(`SELECT r.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [k])).rows.map((x) => x.rol_adi as string);
  const yok = { hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' };

  s.post('/banka/ekstre', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await roller(o.kullanici)).includes(MFM)) return y.code(404).send(yok);
    const g = (i.body ?? {}) as { hesap?: string; paraBirimi?: string; dosyaAdi?: string; icerik?: string };
    if (!g.hesap?.trim() || !['EUR', 'TRY'].includes(g.paraBirimi ?? '') || !g.icerik?.trim()) return y.code(400).send({ hata: 'Banka hesabı, para birimi ve ekstre dosyası zorunludur.' });
    if (g.icerik.length > 5_000_000) return y.code(400).send({ hata: 'Ekstre dosyası çok büyüktür; dönemi bölerek aktarınız.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const r = await ekstreAktar(c, { hesap: g.hesap.trim().slice(0, 100), paraBirimi: g.paraBirimi as 'EUR' | 'TRY', dosyaAdi: g.dosyaAdi?.trim() || 'ekstre.csv', icerik: g.icerik, yukleyen: o.kullanici });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Banka Ekstresi Aktarıldı', nesneTuru: 'Banka Ekstresi', nesneKimligi: r.kimlik, yeni: { hareket: r.hareket, onerilen: r.onerilen }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT'); return r;
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  });

  s.get('/banka/hareketler', oturumlu, async (i, y) => {
    const o = i.oturum!; const r = await roller(o.kullanici); if (!r.some((x) => GORUR.includes(x))) return y.code(404).send(yok);
    const q = i.query as { durum?: string };
    const hareketler = (await b.db.query(`SELECT h.kimlik, h.tarih::text, h.tutar::float8, e.para_birimi, e.banka_hesabi, h.aciklama, h.karsi_taraf, h.referans, h.eslesme_durumu, h.oneri_puani, h.oneri_gerekcesi, h.karar_notu, h.tahsilat_eur::float8,
        f.kimlik fatura, coalesce(f.fatura_no, f.proforma_no) fatura_no, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, (f.acik_eur)::float8 kalan_eur
      FROM banka_hareketi h JOIN banka_ekstresi e ON e.kimlik = h.ekstre_ref LEFT JOIN musteri_faturasi f ON f.kimlik = h.onerilen_fatura_ref LEFT JOIN dosya d ON d.kimlik = f.dosya_ref
      WHERE ($1::text IS NULL AND h.eslesme_durumu IN ('Önerildi', 'Eşleşmedi', 'Reddedildi') OR h.eslesme_durumu = $1) ORDER BY h.tarih DESC, h.sira LIMIT 300`, [q.durum || null])).rows;
    return { hareketler, karar: r.includes(MFM) };
  });

  s.post('/banka/hareket/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; if (!(await roller(o.kullanici)).includes(MFM) || !/^[0-9a-f-]{36}$/.test(id)) return y.code(404).send(yok);
    const g = (i.body ?? {}) as { karar?: string; fatura?: string; not?: string };
    if (!['Onayla', 'Reddet', 'Kapsam Dışı'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Onayla, Reddet veya Kapsam Dışı seçiniz.' });
    if (g.karar !== 'Onayla' && !g.not?.trim()) return y.code(400).send({ hata: 'Gerekçe yazınız.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const h = (await c.query(`SELECT h.*, h.tarih::text tarih_m, e.para_birimi FROM banka_hareketi h JOIN banka_ekstresi e ON e.kimlik = h.ekstre_ref WHERE h.kimlik = $1 FOR UPDATE OF h`, [id])).rows[0];
      if (!h) { await c.query('ROLLBACK'); return y.code(404).send(yok); }
      if (['Onaylandı', 'Kapsam Dışı'].includes(h.eslesme_durumu)) throw Object.assign(new Error('Bu hareket için karar verilmiştir.'), { statusCode: 409 });
      let tahsilat: number | null = null; let fatura: string | null = h.onerilen_fatura_ref;
      if (g.karar === 'Onayla') {
        fatura = g.fatura && /^[0-9a-f-]{36}$/.test(g.fatura) ? g.fatura : h.onerilen_fatura_ref;
        if (!fatura) throw Object.assign(new Error('Eşleşecek faturayı seçiniz.'), { statusCode: 400 });
        if (Number(h.tutar) <= 0) throw Object.assign(new Error('Giden hareket tahsilata eşleşmez.'), { statusCode: 409 });
        const f = (await c.query(`SELECT kur::float8 kur FROM musteri_faturasi WHERE kimlik = $1`, [fatura])).rows[0];
        if (!f) throw Object.assign(new Error('Fatura bulunamadı.'), { statusCode: 404 });
        if (h.para_birimi === 'TRY' && !f.kur) throw Object.assign(new Error('Faturada kur yok; TL hareket EUR tahsilata çevrilemez.'), { statusCode: 409 });
        tahsilat = h.para_birimi === 'EUR' ? Number(h.tutar) : R2(Number(h.tutar) / f.kur);
        await faturaTahsilatIsle(c, { fatura, tutar: tahsilat, tarih: h.tarih_m, kanal: 'Havale', referans: (h.referans ?? `Banka ekstresi ${h.sira}`).slice(0, 100), giren: o.kullanici });
      }
      const durum = g.karar === 'Onayla' ? 'Onaylandı' : g.karar === 'Reddet' ? 'Reddedildi' : 'Kapsam Dışı';
      await c.query(`UPDATE banka_hareketi SET eslesme_durumu = $2, onerilen_fatura_ref = $3, karar_veren_ref = $4, karar_zamani = now(), karar_notu = $5, tahsilat_eur = $6 WHERE kimlik = $1`, [id, durum, g.karar === 'Reddet' ? null : fatura, o.kullanici, g.not?.trim() || null, tahsilat]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Banka Hareketi Kararı', nesneTuru: 'Banka Hareketi', nesneKimligi: id, eski: { durum: h.eslesme_durumu }, yeni: { durum, fatura, tahsilat }, gerekce: g.not?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT'); return { durum, tahsilat };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  });

  /** Ay sonu raporu: dönemde eşleşmeyen alacak hareketleri ve toplamları (para birimine göre). */
  s.get('/banka/eslesmeyen', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await roller(o.kullanici)).some((x) => GORUR.includes(x))) return y.code(404).send(yok);
    const donem = (i.query as { donem?: string }).donem ?? istanbulBugun().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(donem)) return y.code(400).send({ hata: 'Dönem YYYY-AA biçiminde olmalıdır.' });
    const hareketler = (await b.db.query(`SELECT h.tarih::text, h.tutar::float8, e.para_birimi, e.banka_hesabi, h.aciklama, h.karsi_taraf, h.referans, h.eslesme_durumu FROM banka_hareketi h JOIN banka_ekstresi e ON e.kimlik = h.ekstre_ref
      WHERE h.tutar > 0 AND h.eslesme_durumu IN ('Eşleşmedi', 'Önerildi', 'Reddedildi') AND to_char(h.tarih, 'YYYY-MM') = $1 ORDER BY h.tarih, h.sira`, [donem])).rows;
    const toplam: Record<string, number> = {}; for (const h of hareketler) toplam[h.para_birimi] = R2((toplam[h.para_birimi] ?? 0) + h.tutar);
    return { donem, adet: hareketler.length, toplam, hareketler };
  });
}
