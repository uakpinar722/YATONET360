/**
 * ISA-1 (CEO 29.12.2026): tek akıllı işlem arama kutusunun sunucu tarafı. LGM (/kartela/ara) ve firma (/firma-portal/is-emri/:id/kartela) aynı aramayı kullanır.
 * - Yazılan metin kelimelere bölünür; her kelime işlem adında herhangi bir sırada geçmelidir (kelime başı veya kelime içi; Türkçe harf farkı önemsiz, tr_norm).
 * - Eş anlamlılar (islem_es_anlami) kelime kelime tanınır: kelimenin kendisi veya eş anlamlısı yeter.
 * - Kodun başıyla arama yalnız LGM'dedir (kodla: true); firma kodu ve branşı görmez (FKL-K5).
 * - Sıra: sık seçilenler (LGM: kullanıcının tekliflerinde; firma: kendi keşif paketlerinde) → tam ifade → bütün kelimeler kelime başında → diğerleri.
 * Tek sorgu; N+1 yoktur. Salt okunur (yazma yok).
 */
type Sorgulayan = { query: (sql: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/** Aramada kelimeler: harf ve rakam dışı her şey ayırıcıdır (LIKE joker karakterleri de düşer); en çok 6 kelime. */
export function aramaKelimeleri(q: string): string[] {
  return q.split(/[^0-9A-Za-zÇĞİIÖŞÜçğıiöşüÂâÎîÛû]+/u).map((x) => x.trim()).filter(Boolean).slice(0, 6);
}

export interface IslemAramaGirdisi {
  q: string; surum: string; limit: number;
  /** Yalnız LGM: kod başıyla da bulur (tire, nokta ve boşluk farkı önemsiz). */
  kodla: boolean;
  /** LGM: teklif hazırlayan kullanıcının sık seçtikleri önde. */
  sikKullanici?: string;
  /** Firma: kendi keşif paketlerinde seçtiği kalemler önde. */
  sikKurulus?: string;
  ana?: string | null; alt?: string | null;
}

export async function islemAra(db: Sorgulayan, g: IslemAramaGirdisi): Promise<Record<string, unknown>[]> {
  const kelimeler = aramaKelimeleri(g.q);
  const kod = g.kodla ? g.q.replace(/[^0-9A-Za-z]/g, '') : '';
  if (!kelimeler.length && kod.length < 2) return [];
  const sik = g.sikKullanici
    ? `SELECT x.kartela_kodu kod, count(*) n FROM fiyat_teklifi_kalemi x JOIN fiyat_teklifi f ON f.kimlik = x.teklif_ref WHERE f.hazirlayan_ref = $7 AND x.kartela_kodu IS NOT NULL GROUP BY 1`
    : g.sikKurulus
      ? `SELECT ks.kartela_kodu kod, count(*) n FROM kesif_paketi p JOIN kapsam_satiri ks ON ks.cetvel_ref = p.cetvel_ref WHERE p.kurulus_ref = $7::uuid AND ks.kartela_kodu IS NOT NULL GROUP BY 1`
      : `SELECT NULL::text kod, 0::bigint n WHERE $7::text IS NULL`;
  return (await db.query(`WITH k AS (SELECT o, tr_norm(w) w FROM unnest($2::text[]) WITH ORDINALITY u(w, o)),
      es AS (SELECT o, w a FROM k
        UNION SELECT k.o, tr_norm(e.karsilik) FROM k JOIN islem_es_anlami e ON tr_norm(e.terim) = k.w OR (length(k.w) >= 4 AND tr_norm(e.terim) LIKE k.w || '%')
        UNION SELECT k.o, tr_norm(e.terim) FROM k JOIN islem_es_anlami e ON tr_norm(e.karsilik) = k.w OR (length(k.w) >= 4 AND tr_norm(e.karsilik) LIKE k.w || '%')
        /* çok kelimeli eş anlamlı ("kesik yatak" = "cutless"): ifade aramada geçiyorsa ifadenin her kelimesi karşılığıyla da sağlanır */
        UNION SELECT k.o, tr_norm(e.karsilik) FROM k JOIN islem_es_anlami e ON position(' ' || tr_norm(e.terim) || ' ' IN ' ' || tr_norm(array_to_string($2::text[], ' ')) || ' ') > 0 AND (' ' || tr_norm(e.terim) || ' ') LIKE '% ' || k.w || ' %'
        UNION SELECT k.o, tr_norm(e.terim) FROM k JOIN islem_es_anlami e ON position(' ' || tr_norm(e.karsilik) || ' ' IN ' ' || tr_norm(array_to_string($2::text[], ' ')) || ' ') > 0 AND (' ' || tr_norm(e.karsilik) || ' ') LIKE '% ' || k.w || ' %'),
      s AS (${sik}),
      aday AS (SELECT x.*, tr_norm(x.islem) n, ' ' || regexp_replace(tr_norm(x.islem), '[^a-z0-9]+', ' ', 'g') b FROM kartela_kalemi x
        WHERE x.surum = $1 AND ($5::text IS NULL OR x.ana_brans = $5) AND ($6::text IS NULL OR x.alt_brans = $6)
          AND ((cardinality($2::text[]) > 0 AND NOT EXISTS (SELECT 1 FROM k WHERE NOT EXISTS (SELECT 1 FROM es WHERE es.o = k.o AND tr_norm(x.islem) LIKE '%' || es.a || '%')))
            OR (length($3) >= 2 AND lower(regexp_replace(x.kod, '[^A-Za-z0-9]', '', 'g') COLLATE "C") LIKE lower($3 COLLATE "C") || '%')))
    SELECT a.kod, a.islem, a.birim, a.ana_brans, a.alt_brans, a.tali_brans, a.maliyet_eur, coalesce(s.n, 0)::int sik FROM aday a LEFT JOIN s ON s.kod = a.kod
    ORDER BY coalesce(s.n, 0) DESC,
      (cardinality($2::text[]) > 0 AND a.n LIKE '%' || tr_norm(array_to_string($2::text[], ' ')) || '%') DESC,
      (cardinality($2::text[]) > 0 AND NOT EXISTS (SELECT 1 FROM k WHERE NOT EXISTS (SELECT 1 FROM es WHERE es.o = k.o AND a.b LIKE '% ' || es.a || '%'))) DESC,
      length(a.islem), a.kod
    LIMIT $4`, [g.surum, kelimeler, kod, Math.max(10, g.limit), g.ana?.trim() || null, g.alt?.trim() || null, g.sikKullanici ?? g.sikKurulus ?? null])).rows;
}
