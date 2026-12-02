import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { UUID } from './yat.js';

/**
 * Yapay Zekâ Öneri Kaydı (Alan Sözlüğü yz_oneri_kaydi; Cilt VIII ¶328). Yapay zekâ yalnız öneri üretir; her öneri bu kayda düşer ve insan kararı olmadan kullanılmaz.
 * Sağlayıcı bağlantısı (YG-1089–YG-1091) ayrı bir iştir; bağlantı hangi sağlayıcıyla kurulursa kurulsun öneri oneriKaydet ile girer ve aşağıdaki kurallar uygulanır:
 * YG-1092 kabul/ret karar veren, zaman ve gerekçeyle; YG-1099 düzeltmeler ayrı kayıtta, rapor taslağını yalnız dosyanın Teknik Uzmanı kendi adıyla kabul eder;
 * YG-1100 kaynakta olmayan ölçüm/sayı ya da teminat ve sorumluluk yorumu içeren metin kabul edilemez; YG-1101 taslak iç kayıttır, giden PDF'e girmez;
 * YG-1226 dosyaya bağlı öneri dosyanın saklama süresince tutulur ve dosyayla imha edilir (kvkk.ts).
 */
type Db = Pool | PoolClient;
export const RAPOR_TASLAGI = 'RP-RAP-002 Değerlendirme Taslağı';

/** YG-1089: sağlayıcıya gitmeden önce kişisel veri, firma adı, tutar ve kimlik numaraları maskelenir. Bilinen adlar (taraf, firma) ayrıca verilir. */
export function maskele(metin: string, bilinen: { adlar?: string[]; firmalar?: string[] } = {}): string {
  let m = metin;
  for (const [liste, et] of [[bilinen.firmalar ?? [], '[FİRMA]'], [bilinen.adlar ?? [], '[KİŞİ]']] as const)
    for (const a of [...liste].filter((x) => x && x.trim().length > 2).sort((x, y) => y.length - x.length)) m = m.split(a).join(et);
  return m
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[E-POSTA]')
    .replace(/\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, '[IBAN]')
    .replace(/(?:\+90|0)\s?\(?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g, '[TELEFON]')
    .replace(/\b[1-9]\d{10}\b/g, '[KİMLİK NO]')
    .replace(/\b\d{2}\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,4}\b/g, '[PLAKA]')
    .replace(/\b\d{1,3}(?:\.\d{3})*(?:,\d{2})?\s?(?:EUR|TL|USD|GBP|€|₺)\b/gi, '[TUTAR]');
}

const sayilar = (m: string) => new Set([...m.matchAll(/\d+(?:[.,]\d+)?/g)].map((x) => x[0].replace(',', '.')).filter((x) => x.includes('.') || x.length >= 2));
const YORUM = /teminat|muafiyet|sigorta kapsam|kusur|sorumlulu[ğk]|tazminat|kaçınılmaz|ihmal/i;
/** YG-1100: taslaktaki her ölçüm ve sayı kaynak kayıtta bulunmalı; teminat, sorumluluk ve kusur yorumu bulunmamalı. Boş dizi denetimden geçtiği anlamına gelir. */
export function taslakDenetle(taslak: string, kaynak: string): string[] {
  const k = sayilar(kaynak); const b: string[] = [];
  const yok = [...sayilar(taslak)].filter((x) => !k.has(x));
  if (yok.length) b.push(`Kaynak kayıtta bulunmayan ölçüm veya sayı: ${yok.join(', ')}`);
  const y = YORUM.exec(taslak); if (y) b.push(`Teminat, sorumluluk veya kusur yorumu içeriyor: "${y[0]}"`);
  return b;
}

export async function oneriKaydet(c: Db, g: { olusturan: string; bagliTur: string; bagliKayit: string; dosya?: string | null; konu: string; icerik: string; kaynak: string; saglayici?: string }): Promise<string> {
  return (await c.query(`INSERT INTO yz_oneri_kaydi (olusturan, bagli_tur, bagli_kayit, dosya_ref, oneri_konusu, oneri_icerigi, kaynak_metni, saglayici) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING kimlik`,
    [g.olusturan, g.bagliTur, g.bagliKayit, g.dosya ?? null, g.konu, g.icerik, g.kaynak, g.saglayici ?? null])).rows[0].kimlik as string;
}

/** YG-1226: dosya imhasında dosyaya bağlı öneriler, maskelenmiş kaynak ve düzeltme metinleri imha metniyle değiştirilir; teknik rapordaki taslak silinir. */
export async function dosyaOnerileriniImhaEt(c: Db, dosya: string, imhaMetni: string): Promise<void> {
  await c.query(`UPDATE yz_oneri_duzeltme SET onceki = $2, yeni = $2 WHERE oneri_ref IN (SELECT kimlik FROM yz_oneri_kaydi WHERE dosya_ref = $1)`, [dosya, imhaMetni]);
  await c.query(`UPDATE yz_oneri_kaydi SET oneri_icerigi = $2, kaynak_metni = '', duzeltilmis_icerik = NULL, imha_zamani = now() WHERE dosya_ref = $1 AND imha_zamani IS NULL`, [dosya, imhaMetni]);
  await (await import('./rapor.js')).raporTaslaginiImhaEt(c, dosya); // teknik_rapor rapor modülünündür (YG-1143)
}

/** Rapor oluşturulurken kabul edilmiş taslak bağlanır; yalnız kararı veren Teknik Uzmanın kendi kabul ettiği, aynı dosyanın taslağı kullanılabilir (YG-1099). */
export async function kabulEdilenTaslak(c: Db, oneri: string, kullanici: string, dosya: string): Promise<string | null> {
  if (!UUID.test(oneri)) return null;
  const r = (await c.query(`SELECT coalesce(duzeltilmis_icerik, oneri_icerigi) metin FROM yz_oneri_kaydi WHERE kimlik = $1 AND dosya_ref = $2 AND oneri_konusu = $3 AND karar = 'Kabul' AND karar_veren_ref = $4 AND imha_zamani IS NULL`, [oneri, dosya, RAPOR_TASLAGI, kullanici])).rows[0];
  return (r?.metin as string | undefined) ?? null;
}

export function yapayZekaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const oneri = async (id: string) => (UUID.test(id) ? (await b.db.query(`SELECT * FROM yz_oneri_kaydi WHERE kimlik = $1 AND imha_zamani IS NULL`, [id])).rows[0] : undefined);
  /** Rapor taslağında karar ve düzeltme dosyanın Teknik Uzmanınındır; diğer önerilerde dosyaya erişen LGM personeli. */
  const yetkili = async (o: { kullanici: string; grup: string }, x: { dosya_ref: string | null; oneri_konusu: string }) => {
    if (o.grup !== 'LGM İç Rolü' || !x.dosya_ref || !(await dosyaErisimi(b.db, o.kullanici, x.dosya_ref))) return false;
    if (x.oneri_konusu !== RAPOR_TASLAGI) return true;
    return Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = 'Teknik Uzman' AND bitis_zamani IS NULL`, [x.dosya_ref, o.kullanici])).rowCount);
  };

  s.get('/dosya/:id/yz-oneriler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (o.grup !== 'LGM İç Rolü' || !UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    const l = (await b.db.query(`SELECT x.kimlik, x.oneri_konusu, x.oneri_icerigi, x.duzeltilmis_icerik, x.kaynak_metni, x.karar, x.karar_gerekcesi, x.karar_zamani, h.ad_soyad karar_veren, x.olusturma_zamani,
        (SELECT count(*)::int FROM yz_oneri_duzeltme z WHERE z.oneri_ref = x.kimlik) duzeltme_sayisi FROM yz_oneri_kaydi x LEFT JOIN kullanici_hesabi h ON h.kimlik = x.karar_veren_ref
        WHERE x.dosya_ref = $1 AND x.imha_zamani IS NULL ORDER BY x.olusturma_zamani DESC`, [id])).rows;
    return l.map(({ kaynak_metni, ...x }) => ({ ...x, denetim: taslakDenetle(x.duzeltilmis_icerik ?? x.oneri_icerigi, kaynak_metni) }));
  });

  s.post('/yz-oneri/:id/duzelt', oturumlu, async (i, y) => {
    const o = i.oturum!; const x = await oneri((i.params as { id: string }).id); if (!x || !(await yetkili(o, x))) return yok(y);
    if (x.karar) return y.code(409).send({ hata: 'Karar verilmiş öneri düzeltilemez.' });
    const yeni = String((i.body as { icerik?: unknown } | undefined)?.icerik ?? '').trim();
    if (!yeni) return y.code(400).send({ hata: 'Düzeltilmiş metni yazınız.' });
    const onceki = x.duzeltilmis_icerik ?? x.oneri_icerigi;
    if (yeni === onceki) return { tamam: true, denetim: taslakDenetle(yeni, x.kaynak_metni) };
    await b.db.query(`INSERT INTO yz_oneri_duzeltme (oneri_ref, onceki, yeni, yapan_ref) VALUES ($1,$2,$3,$4)`, [x.kimlik, onceki, yeni, o.kullanici]);
    await b.db.query(`UPDATE yz_oneri_kaydi SET duzeltilmis_icerik = $2, surum = surum + 1, guncelleme_zamani = now() WHERE kimlik = $1`, [x.kimlik, yeni]);
    return { tamam: true, denetim: taslakDenetle(yeni, x.kaynak_metni) };
  });

  s.post('/yz-oneri/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const x = await oneri((i.params as { id: string }).id); if (!x || !(await yetkili(o, x))) return yok(y);
    const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (x.karar) return y.code(409).send({ hata: 'Bu öneri için karar verilmiştir.' });
    if (g.karar !== 'Kabul' && g.karar !== 'Ret') return y.code(400).send({ hata: 'Kararı seçiniz: Kabul veya Ret.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Kararın gerekçesini yazınız.' });
    if (g.karar === 'Kabul') {
      const d = taslakDenetle(x.duzeltilmis_icerik ?? x.oneri_icerigi, x.kaynak_metni);
      if (d.length) return y.code(409).send({ hata: `Taslak kabul edilemez; önce düzeltiniz. ${d.join(' ')}`, denetim: d });
    }
    await b.db.query(`UPDATE yz_oneri_kaydi SET karar = $2, karar_veren_ref = $3, karar_zamani = now(), karar_gerekcesi = $4, guncelleme_zamani = now(), surum = surum + 1 WHERE kimlik = $1`, [x.kimlik, g.karar, o.kullanici, g.gerekce.trim()]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Yapay Zekâ Önerisi ${g.karar === 'Kabul' ? 'Kabul Edildi' : 'Reddedildi'}`, nesneTuru: 'Yapay Zekâ Önerisi', nesneKimligi: x.kimlik, sonuc: 'Başarılı', gerekce: g.gerekce.trim(), adres: i.ip, iliski: i.id });
    return { karar: g.karar };
  });
}
