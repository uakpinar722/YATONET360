// K42: U6 bulguları (U6-Y02 … U6-Y06) ve karar 127 ekran kuralları (ÖDF-Ö1, KUR-Ö1, U6-Y01). Kaynak taraması ve U6-Y06 için dosya yapılacaklar listesi.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KOK } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

const WEB = join(KOK, 'uygulamalar', 'web', 'src');
const oku = (f: string) => readFileSync(join(WEB, f), 'utf8');

describe('K42 ekran kuralları (kaynak)', () => {
  it('ÖDF-Ö1: seyrek alanlar kapalı Diğer İşlemler bölümünde, veri varsa açık; olağan fatura ve tahsilat üstte', () => {
    const t = oku('Ticari.tsx');
    const blok = t.slice(t.indexOf('<Blok baslik="Ödeme ve Fatura">'), t.indexOf('</Blok>}', t.indexOf('<Blok baslik="Ödeme ve Fatura">')));
    const diger = blok.indexOf('<DigerIslemler veri=');
    expect(diger).toBeGreaterThan(0);
    for (const x of ['<AlacakBolumu ', '<MahsupAvans ', '<KesifVeAyriKalem ']) { expect(blok.indexOf(x)).toBeGreaterThan(diger); expect(blok.indexOf(x)).toBeLessThan(blok.indexOf('</DigerIslemler>')); }
    for (const x of ['Havale Tahsilatı', 'Muhasebeye Gönder', 'Hakediş No', 'Teslimi Başlat']) expect(blok.indexOf(x)).toBeLessThan(diger);
    expect(t).toContain('<details className="katla diger-islemler" open={acik}'); expect(t).toMatch(/useDigerIslemVerisi\(Boolean\(v\?\.taahhutler\.length\)\)/);
    expect(oku('BolumAciklama.tsx')).toContain('"Diğer İşlemler (Ödeme ve Fatura)"');
  });
  it('KUR-Ö1: kur farkı faturası formu yok; eski kayıtlar yalnız okunur arşiv listesinde', () => {
    const b = oku('TicariBaglanti.tsx');
    expect(b).not.toContain('kur-farki-faturasi`'); expect(b).not.toContain('Kur Farkı Faturasını Kaydet'); expect(b).toContain('export function KurFarkiArsivi');
    expect(oku('Ticari.tsx')).toContain('<KurFarkiArsivi fatura={f.kimlik} />');
    const a = oku('BolumAciklama.tsx'); expect(a).toContain('"Kur Farkı Faturaları (Arşiv)"'); expect(a).not.toContain('Bu bölüm kapalıdır.');
  });
  it('U6-Y01: telefonda acil satırı daraltılmış (tek satır + Aç)', () => {
    const s = oku('SiradakiIslerim.tsx'); expect(s).toContain("si-acil-dar"); expect(s).toContain("(max-width: 560px)"); expect(s).toContain("{dar ? 'Aç' : 'Kapat'}");
    expect(oku('stil_kabuk.css')).toContain('.si-acil-dar .si-acil-icerik > .kart-sol > :not(.ust2) { display: none; }');
  });
  it('U6-Y02: keşifsiz iş emri liste ve ayrıntıda aynı durum', () => {
    const t = oku('Ticari.tsx'); expect(t).toContain('durum: firmaIeDurumu(e)'); expect(t).toContain('{firmaIeDurumu(acik)');
    expect(t).toMatch(/const firmaIeDurumu = [^\n]*e\.kesifsizIzin \? 'Teklif Bekleniyor'/);
  });
  it('U6-Y03: paket onayı iletisinde kod yerine tür adı', () => {
    const k = oku('KesifPaketi.tsx'); expect(k).toContain('${ozetAdli(r.teklif.teklifNo)'); expect(k).not.toContain('${r.teklif.teklifNo} fiyat teklifi');
  });
  it('U6-Y04: müşterinin onayından sonra nazik teşekkür; "talebiniz iletildi" yalnız talepte', () => {
    const g = oku('IsGonderim.tsx'); expect(g).toContain("'Onayınız için teşekkür ederiz.'"); expect(g).toContain("(l.yol ?? '').endsWith('/karar')");
    expect(oku('api.ts')).toContain('Object.assign([...j.gonderildi], { yol, karar:');
  });
  it('U6-Y05: sigorta dosya ayrıntısında boş tarih yok; teslim varken tahmini teslim yok', () => {
    const s = readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'sigorta.ts'), 'utf8');
    expect(s).toContain("['Tahmini Teslim', d.teslim || d.statu === 'Kapalı' ? null : d.tahmini_teslim]"); expect(s).toContain('.filter(([, tarih]) => Boolean(tarih))');
  });
});

let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_k42_u6', { ds: 'Dosya Sorumlusu' }); }, 240_000);
afterAll(async () => { await o?.kapat(); });

describe('U6-Y06 Bugün dışı izleme kartı iş sayılmaz', () => {
  it('Garanti İzleme kartı yapılacaklarda bilgi satırıdır; açık iş (durum özeti) sayılmaz; olağan iş kartı aynen iştir', async () => {
    const d = await o.dosyaAc();
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref, bugun_disi, son_zaman) VALUES ('Garanti İzleme', 'islem', $2 || ' · Garanti İzleme', 'Bekliyor', 'Dosya', $1, $3, true, now() + interval '1 day')`, [d.kimlik, d.dosyaNo, o.K.ds]);
    await o.sup.query(`INSERT INTO is_karti (tur, kategori, baslik, durum, nesne_turu, nesne_kimligi, sahip_kullanici_ref) VALUES ('K42 Deneme İşi', 'islem', 'K42 Deneme İşi', 'Bekliyor', 'Dosya', $1, $2)`, [d.kimlik, o.K.ds]);
    const { yapilacaklar } = await import('../src/dosya.js');
    const dd = (await o.sup.query(`SELECT kimlik, statu, asama, oncelik, dosya_niteligi, musteri_turu FROM dosya WHERE kimlik = $1`, [d.kimlik])).rows[0];
    const l = await yapilacaklar(o.db, dd);
    const g = l.find((x) => x.is.endsWith('Garanti İzleme')); const n = l.find((x) => x.is === 'K42 Deneme İşi');
    expect(g?.bilgi).toBe(true); expect(n?.bilgi).toBeUndefined();
    const c = await o.gir('ds');
    const r = await o.ist('GET', `/api/dosya/${d.kimlik}/durum-ozeti`, c);
    if (r.statusCode === 200) expect(JSON.stringify(r.json())).not.toContain('Garanti İzleme');
    const w = oku('Dosya.tsx'); expect(w).toContain("!x.is.startsWith('Form Bekleniyor: ') && !x.bilgi"); expect(w).toContain('sürüyor (otomatik).');
  });
});
