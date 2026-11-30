import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { gunAy } from './metin.js';
import type { BelgeTanim, Bolum } from './pdf.js';
import { UUID } from './yat.js';

/**
 * YG-665, YG-667: kendi kayıt tablosu olan Ek II formları (test, uygunsuzluk, kontrol noktası, hakediş, kontrol listesi vb.) ortak kurumsal A4 şablonla,
 * kutu düzeninde PDF olarak indirilir. Form kodunun kayıt tablosu form kataloğundaki sistem karşılığından okunur; etiketler alan sözlüğünden gelir,
 * sistem alanları (kimlik, bağ kimlikleri, kayıt zamanları ve "Gösterilmez" işaretli alanlar) basılmaz. Form kayıtları iç kayıttır.
 */
const TABLO = /^[a-z][a-z0-9_]*$/;
const GIZLI = (s: string) => s === 'kimlik' || s.endsWith('_ref') || ['olusturma_zamani', 'guncelleme_zamani', 'kayit_surumu', 'parola_ozeti', 'depo_anahtari'].includes(s) || /(_ozeti|_sha256|belirtec)/.test(s);
const insan = (s: string) => s.split('_').map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ');

export async function formTablosu(db: Pool, kod: string): Promise<{ ad: string; tablo: string; surum: string } | null> {
  const f = (await db.query(`SELECT ad, sistem_karsiligi, surum FROM form_katalogu WHERE kod = $1`, [kod])).rows[0];
  if (!f?.sistem_karsiligi || !String(f.sistem_karsiligi).includes(' · ')) return null;
  const tablo = String(f.sistem_karsiligi).split(' · ')[0]!.split(',')[0]!.trim();
  if (!TABLO.test(tablo) || !(await db.query(`SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'kimlik'`, [tablo])).rowCount) return null;
  return { ad: f.ad, tablo, surum: f.surum ?? 'R00' };
}

const yaz = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'boolean') return v ? 'Evet' : 'Hayır';
  if (v instanceof Date) return gunAy(v);
  if (Array.isArray(v)) return v.length ? v.map((x) => yaz(x) ?? '').filter(Boolean).join(', ') : null;
  if (typeof v === 'object') return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${insan(k)}: ${yaz(x) ?? '—'}`).join('; ') || null;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return gunAy(s);
  if (/^-?\d+\.\d+$/.test(s)) return Number(s).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return s;
};

export async function kayitPdfTanimi(db: Pool, kod: string, id: string): Promise<{ t: BelgeTanim; dosya: string | null } | null> {
  const ft = await formTablosu(db, kod); if (!ft) return null;
  const r = (await db.query(`SELECT * FROM ${ft.tablo} WHERE kimlik::text = $1`, [id])).rows[0] as Record<string, unknown> | undefined; if (!r) return null;
  let dosya = (r.dosya_ref as string | undefined) ?? null;
  if (!dosya && r.is_emri_ref) dosya = (await db.query(`SELECT dosya_ref FROM is_emri WHERE kimlik = $1`, [r.is_emri_ref])).rows[0]?.dosya_ref ?? null;
  const d = dosya ? (await db.query(`SELECT d.dosya_no, y.yat_adi FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik = $1`, [dosya])).rows[0] : null;
  const { aracAlanlari } = await import('./form_katalogu.js'); const { alanlar } = await import('./veri_sozlugu.js');
  const ozel = aracAlanlari(kod, ft.ad); const genel = alanlar();
  const etiket = (s: string) => ozel.find((a) => a.teknik === s)?.alan ?? genel.find((a) => a.teknik === s && !/^Gösterilmez/.test(a.ekran ?? ''))?.alan ?? insan(s);
  const gizlenen = new Set(genel.filter((a) => /^Gösterilmez/.test(a.ekran ?? '')).map((a) => a.teknik));
  const alan = Object.entries(r).filter(([k]) => !GIZLI(k) && !(gizlenen.has(k) && !ozel.some((a) => a.teknik === k))).map(([k, v]) => { const x = yaz(v); return { et: etiket(k), deger: x ?? '---', genis: (x?.length ?? 0) > 60 }; });
  const bolumler: Bolum[] = [{ baslik: ft.ad, tur: 'alanlar', alanlar: alan }];
  // Kontrol listelerinde maddeler ve yanıtları tablo olarak basılır.
  if (ft.tablo === 'kontrol_listesi_kaydi') {
    const m = (await db.query(`SELECT * FROM kontrol_listesi_maddesi WHERE kayit_ref = $1 ORDER BY 1`, [id]).catch(() => ({ rows: [] as Record<string, unknown>[] }))).rows as Record<string, unknown>[];
    if (m.length) { const s = Object.keys(m[0]!).filter((k) => !GIZLI(k)); bolumler.push({ baslik: 'Maddeler', tur: 'tablo', sutunlar: s.map((k) => ({ ad: etiket(k) })), satirlar: m.map((x) => s.map((k) => yaz(x[k]) ?? '—')) } as Bolum); }
  }
  const no = String(r.kayit_no ?? r.uygunsuzluk_no ?? r.test_no ?? r.hakedis_no ?? r.siparis_no ?? r.kontrol_noktasi_no ?? r.no ?? `${kod}-${id.slice(0, 8)}`);
  const tarih = gunAy((r.olusturma_zamani ?? r.zaman ?? r.tarih ?? new Date()) as string);
  return { t: { ad: ft.ad, kod, no, dosyaNo: d?.dosya_no, yat: d?.yat_adi, tarih, surum: ft.surum, dil: 'tr', icKayit: true, bolumler }, dosya };
}

export function kayitPdfYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/form-pdf/:kod/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const { kod, id } = i.params as { kod: string; id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !/^[A-Z]{2}-[A-Z]{3}-\d{3}$/.test(kod)) return yok(y);
    const k = await kayitPdfTanimi(b.db, kod, id); if (!k) return yok(y);
    if (k.dosya && !(await dosyaErisimi(b.db, o.kullanici, k.dosya))) return yok(y);
    const pdf = await (await import('./pdf.js')).pdfUret(k.t);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Form PDF İndirildi', nesneTuru: kod, nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return y.header('content-type', 'application/pdf').header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${k.t.no}.pdf`)}`).header('x-content-type-options', 'nosniff').send(pdf);
  });
}
