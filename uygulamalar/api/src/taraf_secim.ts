import type { FastifyRequest } from 'fastify';
import type { Pool } from 'pg';

export type TarafSecenegi = { taraf_no: string; unvan_ad_soyad: string; musteri_turu: string | null; pasif: boolean };

/**
 * EKS4-T3-TN1 (CEO 21.12.2026): Taraf No yazılan alanların yerine seçim kutusu. Müşteri Ana Kaydı aramasıyla (GET /taraf/ara) aynı arama:
 * ad soyad veya unvanın bir bölümü, vergi no veya TCKN'nin tamamı; en çok 20 satır. Arama boşsa ilk 20 kayıt ada göre gelir.
 * Forma önceki değer (taraf no) gider. TCKN ve vergi no yanıtta dönmez. Yalnız okuma yapar ve yetki vermez: çağıran uç, formun kayıt
 * ucundaki yetki denetimini aynen uygular ve kayıt ucunun kabul etmeyeceği tarafları süzgeçle dışarıda bırakır.
 */
export async function tarafSecenekleri(db: Pool, q: string, s: { kurumsalTanimsiz?: boolean; aktif?: boolean; haric?: string | null } = {}): Promise<TarafSecenegi[]> {
  return (await db.query(`SELECT t.taraf_no, t.unvan_ad_soyad, t.musteri_turu, coalesce(t.pasif, false) pasif FROM taraf t
     WHERE ($1 = '' OR lower(t.unvan_ad_soyad) LIKE '%' || lower($1) || '%' OR t.vergi_no = $1 OR t.tckn = $1)
       AND (NOT $2 OR (t.musteri_turu = 'Kurumsal Müşteri' AND NOT EXISTS (SELECT 1 FROM kurumsal_kurum k WHERE k.taraf_ref = t.kimlik)))
       AND (NOT $3 OR t.durum = 'Aktif') AND ($4::uuid IS NULL OR t.kimlik IS DISTINCT FROM $4::uuid)
     ORDER BY lower(t.unvan_ad_soyad) LIMIT 20`, [q, Boolean(s.kurumsalTanimsiz), Boolean(s.aktif), s.haric ?? null])).rows;
}

/** Sorgu dizgisindeki arama kelimesi (q); boşluklar kırpılır. */
export const aramaKelimesi = (i: FastifyRequest) => String(((i.query ?? {}) as { q?: string }).q ?? '').trim().slice(0, 100);
