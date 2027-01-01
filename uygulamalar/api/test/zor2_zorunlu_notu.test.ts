import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** ZOR-2 (CEO 30.12.2026): * işaretinin anlamı her form bloğunda bir kez yazılır; koşullu zorunlulukta kuralın kendi cümlesi. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');
describe('ZOR-2 zorunlu alan açıklaması', () => {
  it('ortak bileşen: zorunlu işaret varsa görünür, alt kutunun alanları üst kutuya sayılmaz, Aciklama biçiminde', () => {
    const z = oku('ZorunluNotu.tsx');
    expect(z).toContain("metin = '* işaretli alanlar zorunludur.'");
    expect(z).toContain("'label + :is(input, select, textarea)[required], .zorunlu-yildiz'");
    expect(z).toContain("el.parentElement?.closest('[data-zk]') === kap");
    expect(z).toContain('<Aciklama etiket="Not">{metin}</Aciklama>');
    // ZOR-3 (01.01.2027): not sayfada bir kez; uygun notların belge sırasındaki ilki (kapalı kutudaki sayılmaz) çizilir.
    expect(z).toContain("document.querySelectorAll('.zorunlu-notu[data-uygun=\"1\"]')"); expect(z).toContain("!x.closest('details:not([open])')");
  });
  it('her kutudaki talimat ve Blok bileşeni notu kendiliğinden taşır; Eksik Yat Bilgileri koşullu cümleyle', () => {
    expect(oku('BolumAciklama.tsx')).toContain('</div><ZorunluNotu /></>;');
    expect(oku('BolumAciklama.tsx')).toContain('if (!metin) return <ZorunluNotu />;');
    const s = oku('SiradakiAdim.tsx');
    expect(s).toContain('<div className="ozet"><ZorunluNotu />{children}</div>'); expect(s).toContain('<div className="blok-duz"><ZorunluNotu />{children}</div>');
    expect(oku('Dosya.tsx')).toContain('Eksik Yat Bilgileri" /></legend><ZorunluNotu metin="* Teknik Uzman ataması için gerekli." />');
  });
});
