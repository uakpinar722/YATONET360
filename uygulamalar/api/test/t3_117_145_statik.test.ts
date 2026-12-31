import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** TST-3 denetim satırları T3-117, T3-120, T3-126, T3-136, T3-145, T3-153 için düzeltme denetimi (statik). */
const K = join(import.meta.dirname, '..', '..');
const oku = (y: string) => readFileSync(join(K, y), 'utf8');

describe('T3-117/120/126/136/145/153', () => {
  it('T3-117: aynı açıklamalı teklif kalemleri iş emrinde sıra numarasıyla ayrılır', () => {
    const s = oku('api/src/firma.ts');
    expect(s).toContain('SELECT k.kimlik, k.sira_no, k.aciklama');
    expect(s).toContain('k.aciklama = `${k.aciklama.trim()} (Kalem ${k.sira_no})`');
  });
  it('T3-120, T3-136, T3-145: özet tek işlemde, Yedek Sorumlu gönderebilir, aynı gün düzeltme özeti', () => {
    const s = oku('api/src/teslim_ek.ts');
    expect(s).toContain("rol = 'Yedek Sorumlu' AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'İlerleme Özetini Dosya Sorumlusu veya Yedek Sorumlu gönderir.' })");
    expect(s).toContain('const gonderim = await islem(async (c) => {');
    expect(s).toContain("await kartKapat(c, 'İlerleme Özetini Gönder', id);");
    expect(s).toContain('return ilerlemeOzetiDisAlicilara(c, id, d, ek, o.kullanici');
    expect(s).toContain("const olay = onceki ? `${gun}:${onceki + 1}` : gun; const konuEki = onceki ? ' (Düzeltilmiş)' : '';");
  });
  it('T3-126: hazırlayan kendi kaydında makam adını söyleyen görev ayrılığı iletisini görür', () => {
    expect(oku('api/src/is_motoru.ts')).toContain("if (k.kategori === 'onay' && k.hazirlayan_ref === o.kullanici) return dur(403, `Kendi hazırladığınız kaydı onaylayamazsınız; onay ${await makamAdi()} makamındadır");
  });
  it('T3-126, T3-153: form bölümü kodsuz; kayıt iletisi form kapandıktan sonra yazılır', () => {
    const s = oku('web/src/GenelForm.tsx');
    expect(s).not.toContain('`${a.kod} · ${a.ad}`');
    expect(s).not.toContain('`${t.kod} · ${t.ad} · R${t.surum}`');
    expect(s).toContain("data-bolum={dis ? undefined : 'Sözlükten Üretilen Formlar'}");
    expect(s).toMatch(/\.then\(\(\) => \{ ac\(''\); setM\(/);
  });
});
