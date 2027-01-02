import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** YAN-1 (CEO 30.12.2026): alan–değer blokları duyarlı ızgara (3 / 2 / 1), etiket üstte, boşta soluk "Girilmedi" (özette gizli), eksikte tek sarı satır + Eksikleri Gir. */
const WEB = join(import.meta.dirname, '..', '..', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');
describe('YAN-1 alan–değer ızgarası', () => {
  it('ortak bileşen ve stil', () => {
    const a = oku('AlanDeger.tsx');
    expect(a).toContain('<span className="ad-girilmedi">Girilmedi</span>'); expect(a).toContain("ad-genis"); expect(a).toContain('>Eksikleri Gir</button>');
    const c = oku('stil_kabuk.css');
    expect(c).toMatch(/\.ad-izgara, :where\(div, section, details, fieldset, li\):has\(> \.ad \+ \.ad\) \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(c).toMatch(/@media \(max-width: 560px\) \{ \.ad-izgara, [^{]*\{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
    expect(c).toContain(':is(.ozet-kart, .oz-liste) .ad.ad-bos { display: none; }');
  });
  it('Yat bölümü ızgarada; Geçici Yat Kaydı rozetinde ? açıklaması', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain('<AlanIzgara sinif="yat-kart" bosRozet eksikTamamla={yatEksikTamamla}><AD et="Yat Tipi">'); // CEO 31.12.2026: yat kart ızgarası; EKS-Y: eksik hücre Yat bilgisi formunu açar
    { const a = readFileSync(join(WEB, 'AlanDeger.tsx'), 'utf8'); expect(a).toContain('Eksik · Girilmesi Gerekiyor'); expect(a).toContain('className="ad-tamamla"'); expect(a).toContain('>Tamamla</button>'); }
    expect(d).toContain('title="Yat ruhsatla doğrulanana kadar geçici kayıttır.">Geçici Yat Kaydı<span className="rz-soru"');
  });
  it('YAN-1 kalanı: sigorta portalı dosya ayrıntısı, firma kurum bilgileri ve iş emri ayrıntısı ızgarada', () => {
    expect(oku('SigortaIhbar.tsx')).toContain('<AlanIzgara><AD et="Dosya No">{dosyaEt(v.dosyaNo, v.yat)}</AD>');
    expect(oku('Portallar.tsx')).toContain('<AlanIzgara><AD et="Ticari Unvan" genis>');
    expect(oku('Ticari.tsx')).toContain('<div className="ie-bas"><span className="ie-kimlik"><b title={e.is_emri_no}>{isEmriAdi(e.is_emri_no)'); // İŞE-1 (K39): numara ipucunda, ekranda tür adı // IEK-1 (CEO 31.12.2026): iş emri kartı
    expect(oku('Ticari.tsx')).toContain('className="btn2 kucuk hayir cerceve" onClick={kapat}>İş Emrini Kapat</button>'); expect(oku('Ticari.tsx')).not.toContain('<summary>İzlenebilirlik</summary>');
    expect(oku('Ticari.tsx')).not.toContain('<span>{e.is_emri_no} · {e.firma} · {e.statu}');
  });
  it('DSB-1 (CEO 31.12.2026): Dosya bilgisi formu sade; tanım çok satırlı, Konum ve Müşteri Türü yan yana, eksik çipi alana götürür, düğmeler sağda', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain('<textarea id={`od-t-${id}`} rows={3}'); expect(d).toContain('<div className="form-iki od-satir"><div><label htmlFor={`od-k-${id}`}>Konum</label>');
    expect(d).toContain('<EksikSatiri cipGit eksik={gEksik} eylem="Dosya bilgisi kaydedilemez"');
    expect(oku('Eksik.tsx')).toContain('if (cipGit && alanlar?.length && kucuk)'); expect(oku('DurumSatiri.tsx')).toContain('className="ds-cip-git"');
  });
  it('KUL-1 (CEO 31.12.2026): Yat bilgisi formunda ve yeni ihbarda Kullanım: Özel (Private) / Ticari (Charter); özet ızgarasında Kullanım hücresi', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain("[['Özel', 'Özel (Private)'], ['Ticari', 'Ticari (Charter)']]"); expect(d).toContain('<label htmlFor="y-ku">Kullanım</label>');
    expect(d).toContain('<Aciklama>Ticari kullanım vergi uygulamasını etkiler.</Aciklama>'); expect(d).toContain('<AD et="Kullanım">');
    expect(d).toContain('<select id="i-kull" value={kullanim} onChange={(e) => setKullanim(e.target.value)}>{KULLANIMLAR.map(');
  });
  it('BLS-1/2 (CEO 31.12.2026): belge satırları kart; İndir, Ön İzle, Paylaş üç renkte ve açıklamalı', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain('className="bk-dugme bk-pdf"'); expect(d).toContain('title="Belgeyi bilgisayarınıza indirir"');
    expect(d).toContain('className="bk-dugme bk-goz"'); expect(d).toContain('title="Belgeyi yeni sekmede açar"');
    expect(d).toContain('className="bk-dugme bk-paylas" title="Belgeyi seçtiğiniz kişiyle paylaşır"'); expect(d).toContain('<details className="bk-eski"><summary>Önceki Revizyonlar (');
    expect(oku('IcKayitlar.tsx')).toContain('<span>A4 Çıktı</span>');
  });
  it('IEK-2 (CEO 31.12.2026): ihbar eksikleri satır içi formla girilir; hasar dosya no çipi açılış formuna götürür', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain('function IhbarEksikFormu('); expect(d).toContain('<IhbarEksikFormu id={id} eksik={l} yenile={yukle} />');
    expect(d).toContain("ilkEksigeGit([{ ad: 'Sigorta hasar dosya no', id: 'a-hn', dolu: false }])");
    expect(d).toContain('<label htmlFor="ief-t">Olay Tarihi</label>'); expect(d).toContain('<label htmlFor="ief-tel">Yat Sahibi Telefon</label>');
  });
  it('KYB-1 (CEO 31.12.2026): keşif bandında düğme yalnız Teknik Müdüre; diğerlerine işin kimde olduğu yazılır', () => {
    const d = oku('Dosya.tsx');
    expect(d).toContain('>Keşif İş Emri Oluştur</button>'); expect(d).toContain("'Keşif için çözüm ortağına keşif iş emri veriniz. '");
    expect(d).toContain('Keşif iş emri bekleniyor. Dosyanın Teknik Müdürü'); expect(d).not.toContain('>İş Emrine Git</button></div>}');
    expect(oku('IcKayitlar.tsx')).toContain(String.raw`/^LGM-\d{4}-\d{2}-\d{4}$/.test(k.etiket)`); // dosya no satırda tekrar edilmez
  });
});
