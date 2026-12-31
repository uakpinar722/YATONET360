// F6-2 (CEO F4-K10, A): Akademi dersleri, eğitim senaryoları, deneme senaryoları ve kılavuz kaynağı F2–F5 sonrası akışı anlatır.
// Artık hiç açılmayan (kalkan) kartlar eğitimde kart olarak anlatılmaz; paketli dosyada Kapsam Hazırlık Toplantısı yalnız "yapılmaz" bilgisiyle geçer;
// Deneme Senaryoları ortak akışı 41 adımlık hasar kılavuzunun sırasını izler. Veritabanı gerekmez (yalnız dosya okur).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const KOK = join(__dirname, '..', '..', '..');
const json = <T>(f: string) => JSON.parse(readFileSync(join(KOK, 'veri', 'sablon', f), 'utf8')) as T;
type Ders = { kod: string; icerik: string; aktif?: boolean };
type Adim = { rol: string; durum: string; soru: string; aciklama: string; secenekler: { metin: string; durdurur?: string }[] };
type Senaryo = { kod: string; ad: string; ozet: string; aktif?: boolean; adimlar: Adim[] };
type Deneme = { grup: string; kisiler: { id: string; senaryolar: { kod: string; ad: string; zincir?: string; adimlar: string[]; beklenen: string }[] }[] }[];

/** Etkin ders ve senaryo metinleri, deneme senaryoları ve kılavuz kaynağı (ekran_yardim.json): [yer, metin]. */
function metinler(): [string, string][] {
  const l: [string, string][] = [];
  for (const d of json<Ders[]>('akademi_dersleri.json').filter((x) => x.aktif !== false)) for (const s of d.icerik.split('\n')) l.push([d.kod, s]);
  for (const s of json<Senaryo[]>('egitim_senaryolari.json').filter((x) => x.aktif !== false)) {
    l.push([s.kod, s.ad], [s.kod, s.ozet]);
    for (const a of s.adimlar) l.push([s.kod, a.durum], [s.kod, a.soru], [s.kod, a.aciklama], ...a.secenekler.flatMap((o) => [[s.kod, o.metin], [s.kod, o.durdurur ?? '']] as [string, string][]));
  }
  for (const g of json<Deneme>('deneme_senaryolari.json')) for (const k of g.kisiler) for (const s of k.senaryolar) l.push([s.kod, s.ad], [s.kod, s.beklenen], ...s.adimlar.map((a) => [s.kod, a] as [string, string]));
  l.push(['ekran_yardim', readFileSync(join(KOK, 'veri', 'sablon', 'ekran_yardim.json'), 'utf8')]);
  return l;
}

/** F3, F4, F5a ve ADM-4 ile kalkan kart adları (kart olarak hiç açılmaz). Bildirime dönenler yalnız "kart" sözcüğüyle birlikte yasaktır. */
const KALKAN = [
  'Eksik Yat Bilgisi', 'Eksik Klas ve Kullanım Bilgisi', 'Eksik Dosya Bilgisi', 'Boy ve Gövde Malzemesini Tamamla', 'Acil Açılış Eksikleri',
  'Taraf Yat Belgesindeki Malik', 'Yetkili Malik Atanacak', 'Malikler Farklı Seçti', 'Ruhsat ve Kimlik Belgelerini Yükle',
  'Liste Dışı Sigorta Şirketi', 'Liste Dışı Yer', 'Sigorta Performans Verisi', 'Teslim Süresi Değerlendirmesi Gecikti', 'Uygunsuzluk Süre Aşımı',
  'Teknik Ekip Ataması', 'Teslim Tarihi · Dış Gönderim Teyidi',
];
const BILDIRIME_DONEN = /(?:İç İlerleme Raporu|Yeniden Değerlendirme Yanıtı|Portal Hesabı Kapatıldı|Teslim Süresi Değerlendirilmedi)["”]? kart/;

describe('F6-2: eğitim içeriği yeni akışı anlatır (F4-K10)', () => {
  it('kalkan kart adları ders, senaryo, deneme senaryosu ve kılavuz kaynağında geçmez', () => {
    const bulgu = metinler().flatMap(([yer, m]) => [...KALKAN.filter((k) => m.includes(k)), ...(BILDIRIME_DONEN.exec(m) ?? [])].map((k) => `${yer}: ${k}`));
    expect(bulgu).toEqual([]);
  });

  it('Kapsam Hazırlık Toplantısı yalnız paketli dosyada yapılmadığı ya da eski dosyalara özgü olduğu bilgisiyle geçer', () => {
    // Ders satır satır; senaryo adım adım (durum, seçenekler, durdurma iletisi ve açıklama birlikte) değerlendirilir.
    const parca: [string, string][] = [
      ...json<Ders[]>('akademi_dersleri.json').filter((x) => x.aktif !== false).flatMap((d) => d.icerik.split('\n').map((s) => [d.kod, s] as [string, string])),
      ...json<Senaryo[]>('egitim_senaryolari.json').filter((x) => x.aktif !== false).flatMap((s) => [[s.kod, `${s.ad} ${s.ozet}`] as [string, string], ...s.adimlar.map((a) => [s.kod, [a.durum, a.soru, a.aciklama, ...a.secenekler.flatMap((o) => [o.metin, o.durdurur ?? ''])].join(' ')] as [string, string])]),
      ...metinler().filter(([yer]) => /^[A-Z]{2}-\d+$/.test(yer)),
    ];
    const bulgu = parca.filter(([, m]) => /Kapsam Hazırlık|kapsam hazırlık/.test(m) && !/yapılmaz|eski dosya/.test(m)).map(([yer, m]) => `${yer}: ${m.slice(0, 120)}`);
    expect(bulgu).toEqual([]);
    expect(readFileSync(join(KOK, 'veri', 'sablon', 'ekran_yardim.json'), 'utf8')).toContain('Keşif paketli dosyada bu toplantı yapılmaz');
  });

  it('sigortalı hasarda teklif onayı eksper veya sigortada; ders ve senaryo "yat sahibi teklifi onaylar" yerine bunu öğretir', () => {
    const d = json<Ders[]>('akademi_dersleri.json');
    const ds = d.find((x) => x.kod === 'AKD-ORY-R01-18')!.icerik;
    expect(ds).toContain('## Hasar Dosyasında Güncel Akış');
    expect(ds).toContain('Eksper veya sigorta şirketinden birinin onayı yeterlidir');
    const uc = json<Senaryo[]>('egitim_senaryolari.json').find((x) => x.kod === 'EGT-06')!;
    expect(uc.adimlar.map((a) => a.rol)).toEqual(['Operasyon Müdürü', 'Operasyon Müdürü', 'Operasyon Müdürü', 'Teknik Müdür', 'Dosya Sorumlusu', 'Dosya Sorumlusu']);
    expect(JSON.stringify(uc)).not.toMatch(/Teklifi yat sahibine onaya gönderirim/);
    for (const k of ['AKD-ORY-R01-17', 'AKD-ORY-R01-19', 'AKD-ORY-R01-20', 'AKD-ORY-R01-05', 'AKD-ORY-R01-12']) expect(d.find((x) => x.kod === k)!.icerik, k).toContain('## Hasar Dosyasında Güncel Akış');
  });

  it('nöbeti yalnız Nöbetçi Dosya Sorumlusu ve Nöbetçi Teknik Uzman tutar; Operasyon Müdürü ve Teknik Müdür adımında "nöbettesiniz" yazmaz (NBT-1)', () => {
    const bulgu = json<Senaryo[]>('egitim_senaryolari.json').filter((s) => s.aktif !== false)
      .flatMap((s) => s.adimlar.filter((a) => ['Operasyon Müdürü', 'Teknik Müdür'].includes(a.rol) && /Nöbettesiniz|nöbetçi olduğunuz/.test(a.durum)).map(() => s.kod));
    expect(bulgu).toEqual([]);
  });

  it('Deneme Senaryoları ortak akışı 1–12 sırasız boşluk bırakmaz ve ekrandaki açıklamayla aynı sayıdadır', () => {
    const z = json<Deneme>('deneme_senaryolari.json').flatMap((g) => g.kisiler.flatMap((k) => k.senaryolar)).filter((s) => s.zincir).map((s) => Number(/(\d+)\. Sıra/.exec(s.zincir!)![1]));
    expect([...z].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    const web = readFileSync(join(KOK, 'uygulamalar', 'web', 'src', 'DenemeSenaryolari.tsx'), 'utf8');
    const ortak = /const ORTAK_AKIS = '([^']+)'/.exec(web)![1]!;
    expect(ortak.match(/(?:^|\s)\d+\. /g)!.length).toBe(12);
    expect(ortak).not.toMatch(/Yat Sahibi teklifi onaylar/);
    const ys1 = json<Deneme>('deneme_senaryolari.json')[0]!.kisiler.find((k) => k.id === 'ys')!.senaryolar.find((s) => s.kod === 'YS-1')!;
    expect(ys1.ad).toBe('Hasar İhbarı Açma'); // deneme_senaryo.test.ts bu adı ve 3. adımı kullanır
    expect(ys1.adimlar.length).toBeGreaterThanOrEqual(3);
  });
});

// F6-3a (F6-K1, F6-K2): Görev Tanımım ekranı (rol_gorev_tanimlari.json) yeni hasar akışını anlatır; eski akış yalnız "keşif paketi olmayan eski dosyalarda"
// işaretiyle geçer. Ek kapsamın Ek Teknik Raporu ek keşif paketiyle kendiliğinden oluşur; "Ek Teknik Rapor 24 saat" kuralı doğru bilgi olarak hiçbir yerde geçmez.
describe('F6-3a: rol görev tanımları ve ek rapor kuralı yeni akışı anlatır (F6-K1, F6-K2)', () => {
  type Blok = { t: string; m: string };
  const gorev = json<Record<string, Blok[]>>('rol_gorev_tanimlari.json');
  const satirlar = Object.entries(gorev).flatMap(([rol, b]) => b.map((x, i) => [`${rol} ${i}`, x.m] as [string, string]));

  it('kalkan kart adları görev tanımlarında geçmez', () => {
    expect(satirlar.flatMap(([yer, m]) => KALKAN.filter((k) => m.includes(k)).map((k) => `${yer}: ${k}`))).toEqual([]);
  });

  it('Kapsam Hazırlık, TPL-06, metraj ve elle teknik rapor anlatımı yalnız eski dosya işaretiyle ya da yapılmadığı bilgisiyle geçer', () => {
    const bulgu = satirlar.filter(([, m]) => /Kapsam Hazırlık|TPL-06|metraj|Metraj|Firmaya Gönder/.test(m) && !/eski dosya|yapılmaz|çıkarmaz|yazmaz/.test(m)).map(([yer, m]) => `${yer}: ${m.slice(0, 120)}`);
    expect(bulgu).toEqual([]);
    const tu = gorev['Teknik Uzman']!.map((x) => x.m).join('\n');
    expect(tu).toContain('LGM Teknik Raporu, kapsam cetveli ve kalite planı paketin Teknik Müdür onayıyla kendiliğinden oluşur (SDL-K11)');
    expect(gorev['Teknik Müdür']!.some((x) => x.m.startsWith('Yalnız keşif paketi olmayan eski dosyalarda teklif öncesi Kapsam Hazırlık Toplantısına'))).toBe(true);
    expect(gorev['Operasyon Müdürü']!.some((x) => x.m.startsWith('Keşif paketini Dosya sayfasında görür; paketi yalnız dosyanın Teknik Müdürü onaylar'))).toBe(true);
  });

  it('"Ek Teknik Rapor 24 saat" kuralı görev tanımı, ders ve senaryonun doğru bilgisinde geçmez; BLD-04 ek rapor görevi yalnız eski dosyada açılır', () => {
    const kural = /Ek Teknik Rapor[^.;]{0,80}(24 saat|1 iş günü)/;
    expect(satirlar.filter(([, m]) => kural.test(m)).map(([yer]) => yer)).toEqual([]);
    expect(json<Ders[]>('akademi_dersleri.json').filter((d) => d.aktif !== false && kural.test(d.icerik)).map((d) => d.kod)).toEqual([]);
    // Senaryoda yanlış seçenek olarak geçebilir; durum, doğru seçenek ve açıklamada geçmez (eski dosya bilgisi hariç).
    const sen = json<Senaryo[]>('egitim_senaryolari.json').filter((s) => s.aktif !== false)
      .flatMap((s) => s.adimlar.flatMap((a) => [a.durum, a.aciklama, ...a.secenekler.filter((x) => (x as { dogru?: boolean }).dogru).map((x) => x.metin)].map((m) => [s.kod, m] as [string, string])))
      .filter(([, m]) => kural.test(m) && !/eski dosya/.test(m)).map(([k]) => k);
    expect(sen).toEqual([]);
    const tk36 = json<Senaryo[]>('egitim_senaryolari.json').find((s) => s.kod === 'EGT-TK-36')!;
    expect(tk36.ad).toBe('Söküm Sonrası Gizli Hasar ve Ek Keşif Paketi');
    const bld04 = readFileSync(join(KOK, 'veri', 'sablon', 'bildirim_katalog.tsv'), 'utf8').split('\n').find((l) => l.startsWith('BLD-04\t'))!.split('\t')[7]!;
    for (const p of bld04.split(';').filter((x) => /^\s*(Teknik Uzman|Muhasebe ve Finans Uzmanı) –/.test(x))) expect(p).toContain('yalnız keşif paketi olmayan eski dosyalarda');
    expect(readFileSync(join(KOK, 'uygulamalar', 'api', 'src', 'ihbar.ts'), 'utf8')).toMatch(/PAKETLI_ATLANAN[^=]*= \{ 'BLD-04': \['Teknik Uzman', 'Muhasebe ve Finans Uzmanı'\] \}/);
  });
});
