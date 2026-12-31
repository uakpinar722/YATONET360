import { describe, expect, it } from 'vitest';
import { engelYonu } from '../src/engel_yonu.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** YON-1 (CEO 31.12.2026): sık görülen engel iletileri yapılacak işin adı ve ekrandaki hedefle döner; istemci hedefe kendiliğinden gider. */
const D = '11111111-2222-3333-4444-555555555555';
describe('YON-1 engel yönlendirmesi', () => {
  it('konum, yat değeri, ek poliçe ve eksik yat bilgisi iletileri hedefe bağlanır', () => {
    expect(engelYonu('Dosya konumu bir bağlama noktasıyla eşleşmedi; Dosya sayfasındaki Dosya Bölgesi kutusundan bölgeyi seçip kaydedin.', `/api/dosya/${D}/is-emri`)).toEqual({ islem: 'Dosya Bölgesine Git', hedef: `db-${D}`, yedekHedef: 'bolum-dosya-bölgesi' });
    expect(engelYonu('Bu işlem için yat değerinin Operasyon Müdürü tarafından girilmesi bekleniyor.')).toMatchObject({ islem: 'Yat Değerine Git', hedef: 'yd-d', yedekHedef: 'bolum-yat-değeri' });
    expect(engelYonu('Onarım iş emri için dosyaya özel ek poliçe bekleniyor; belgeyi Hukuk, Risk ve Uyum Direktörü Yat Değeri bölümünden yükler.')).toMatchObject({ islem: 'Ek Poliçeye Git' });
    expect(engelYonu('Teklife geçmek için yat bilgisi eksik: boy.')).toMatchObject({ hedef: 'y-b' });
    expect(engelYonu('Firmayı seçiniz.')).toBeNull();
  });
  it('sunucu 4xx yanıtına yönlendirmeyi ekler, istemci hedefe kendiliğinden gider ve alanı vurgular', () => {
    const s = readFileSync(join(import.meta.dirname, '..', 'src', 'sunucu.ts'), 'utf8');
    expect(s).toContain("const { engelYonu } = await import('./engel_yonu.js');");
    const w = readFileSync(join(import.meta.dirname, '..', '..', 'web', 'src', 'TakilanAdim.tsx'), 'utf8');
    expect(w).toContain("if (d.oto && d.hedef) window.setTimeout(() => hedefeGit(d.hedef, d.yedekHedef), 50);"); expect(w).toContain("classList.add('hedef-vurgu')");
  });
});
