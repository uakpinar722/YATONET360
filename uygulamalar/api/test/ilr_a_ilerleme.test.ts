import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agirlikliIlerleme } from '../src/ilerleme_hesap.js';

/** İLR-A (CEO 31.12.2026, T3-113): fiziksel ilerleme kalem oranlarının iş emri tutarıyla ağırlıklı ortalaması; tek ortak işlev. */
const K = join(import.meta.dirname, '..', 'src');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('İLR-A tutar ağırlıklı ilerleme', () => {
  it('CEO örneği: boya 100/100 m², pervane 0/1 adet ve pervane tutarın %80\'i ise %20', () => {
    expect(agirlikliIlerleme([
      { miktar: 100, gerceklesen: 100, tutar: 2_000, bekletmede: false },
      { miktar: 1, gerceklesen: 0, tutar: 8_000, bekletmede: false },
    ])).toBe(20);
  });
  it('farklı birimler ham toplanmaz (eski hesap 52/76 = %68,42 verirdi)', () => {
    const y = agirlikliIlerleme([
      { miktar: 1, gerceklesen: 1, tutar: 1_000, bekletmede: false },
      { miktar: 25, gerceklesen: 1, tutar: 1_000, bekletmede: false },
      { miktar: 50, gerceklesen: 50, tutar: 1_000, bekletmede: false },
    ]);
    expect(y).toBe(68); // (1 + 0,04 + 1) / 3 = %68,00
  });
  it('tutarı olmayan kalem eşit ağırlık alır; hiçbirinde tutar yoksa bütün kalemler eşit', () => {
    expect(agirlikliIlerleme([
      { miktar: 10, gerceklesen: 10, tutar: null, bekletmede: false },
      { miktar: 4, gerceklesen: 0, tutar: null, bekletmede: false },
    ])).toBe(50);
    // tutarsız kalem tutarlı kalemlerin ortalaması (3.000) kadar sayılır: (1.000·1 + 5.000·0 + 3.000·1) / 9.000 = %44,44
    expect(agirlikliIlerleme([
      { miktar: 1, gerceklesen: 1, tutar: 1_000, bekletmede: false },
      { miktar: 1, gerceklesen: 0, tutar: 5_000, bekletmede: false },
      { miktar: 2, gerceklesen: 2, tutar: null, bekletmede: false },
    ])).toBe(44.44);
  });
  it('YG-071: bekletmedeki kalem sayılmaz; miktarı aşan gerçekleşen sınırlanır; aşağı yuvarlanır; kalem yoksa 0', () => {
    expect(agirlikliIlerleme([
      { miktar: 10, gerceklesen: 10, tutar: 500, bekletmede: true },
      { miktar: 10, gerceklesen: 20, tutar: 500, bekletmede: false },
    ])).toBe(50);
    expect(agirlikliIlerleme([{ miktar: 3, gerceklesen: 2, tutar: 100, bekletmede: false }])).toBe(66.66);
    expect(agirlikliIlerleme([])).toBe(0);
  });
  it('dosya yüzdesi, Ara Ödeme, İç İlerleme Raporu ve hakediş tavanı aynı ortak işlevi kullanır', () => {
    expect(oku('firma.ts')).toContain("fizikselIlerleme(c, { dosya })");
    expect(oku('ticari.ts')).toContain("fizikselIlerleme(b.db, { dosya: t.dosya_ref })");
    expect(oku('ic_ilerleme.ts')).toContain('agirlikliIlerleme(fk)');
    expect(oku('hakedis_limit.ts')).toContain('fizikselIlerleme(db, { isEmri })');
    expect(oku('firma.ts')).not.toContain('coalesce(sum(k.miktar), 0) m, coalesce(sum(least(k.gerceklesen_miktar, k.miktar))');
  });
});
