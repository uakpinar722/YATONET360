import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** FOT-2 (CEO 30.12.2026): ortak fotoğraf listesi kare ızgara, ekleme kutusu, önizleme ve yükleme durumları (FOT-1 kuralları korunur). */
const t = readFileSync(join(import.meta.dirname, '..', '..', 'web', 'src', 'FotografListesi.tsx'), 'utf8');

describe('FOT-2 fotoğraf ızgarası', () => {
  it('kare küçük resim, köşede onaylı kaldırma, dokununca önizleme', () => {
    expect(t).toContain('className="fl-kaldir"'); expect(t).toContain('Kaldırılsın mı?'); expect(t).toContain('className="fl-onizleme" role="dialog"');
    expect(t).toContain('/api/belge/${k}/surum/1/onizleme');
  });
  it('son hücre "+ Fotoğraf Ekle" kutusu; çoklu seçim, sürükle-bırak, sınırda kalkar; kamera korunur', () => {
    expect(t).toMatch(/\{kalan > 0 && <li className=\{`fl-kare fl-ekle-kutu/); expect(t).toContain('onDrop={birak}'); expect(t).toMatch(/type="file" accept=\{kabul\} multiple/); expect(t).toContain('capture="environment"');
  });
  it('başlıkta sayaç, altta tek satır açıklama; hata durumunda neden, Tekrar Dene ve Kaldır', () => {
    expect(t).toMatch(/ · \{sayi\}\{p\.azami \? ` \/ \$\{p\.azami\}` : ''\}/); expect(t).toContain('JPG, PNG veya HEIC');
    expect(t).toContain('>Tekrar Dene</button>'); expect(t).toContain('Bu fotoğraf zaten eklendi.'); expect(t).toContain('Yalnız JPG, PNG veya HEIC fotoğraf eklenebilir.');
  });
});
