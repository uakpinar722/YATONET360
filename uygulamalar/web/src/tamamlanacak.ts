/**
 * EKP-1 ve NET-1 (CEO 30.12.2026): Dosya sayfasının üstündeki eksik bilgi satırları tek "Tamamlanacak Bilgiler" panelinde toplanır. Bu dosya panelin saf kuralıdır:
 * hangi grup hangi sırayla, hangi simgeyle, neyi engellediği ve nereye gidildiği. Engel cümleleri yalnız gerçek kurala dayanır:
 * - Yat bilgisi: Teklif aşaması kapısı marka, boy, gövde ve tahriki ister (api dosya.ts yatEksikleri, YG-065); boy ve gövde girilmeden Teknik Uzman atanmaz (EkipToplu).
 * - Acil açılış: tamamlama tarihi geçtiyse süresi geçmiş sayılır (api acilAcilisSatiri asildi).
 * - Belgeler, klas ve kullanım, malik ve dosya bilgisi bir geçişi engellemez; yalnız tamamlanması istenir.
 */
export type EksikGirdisi = {
  eksikBelge?: string[]; eksikYat?: string[]; eksikKlas?: string[]; eksikDosya?: string[]; eksikMalik?: string[];
  acilAcilis?: { gerekce: string | null; hedef: string | null; asildi: boolean } | null;
};
export type TamamlanacakSatir = { grup: string; tur: 'gecmis' | 'engel' | 'diger'; eksik: string; neden?: string; bolum: string; dugme: string; /** NET-1 B: eksik alanlar çip olarak */ alanlar?: string[] };

/** "a, b ve c" biçiminde birleştirir. */
export const veIle = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} ve ${l[l.length - 1]}`);
/** NET-1 C (CEO 30.12.2026): alan adı cümle içinde de ekran etiketi biçiminde yazılır (kelime başları büyük; ve, ile, veya küçük; kısaltmalar korunur). */
export const etiketAdi = (x: string) => x.trim().split(/\s+/).map((k, n) => (n > 0 && ['ve', 'ile', 'veya'].includes(k.toLocaleLowerCase('tr')) ? k.toLocaleLowerCase('tr') : /^[A-ZÇĞİÖŞÜ]{2,}$/.test(k) ? k : k.charAt(0).toLocaleUpperCase('tr') + k.slice(1))).join(' ');
const gunAy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const bas = (x: string) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);

export function tamamlanacakSatirlari(d: EksikGirdisi): TamamlanacakSatir[] {
  const l: TamamlanacakSatir[] = [];
  const a = d.acilAcilis;
  if (a) l.push({ grup: 'Acil açılış', tur: a.asildi ? 'gecmis' : 'diger', bolum: 'Yat', dugme: 'Tamamla',
    eksik: a.hedef ? (a.asildi ? `Süre ${gunAy(a.hedef)} tarihinde doldu` : `${gunAy(a.hedef)} tarihine kadar tamamlanır`) : 'Acil açılış eksikleri tamamlanır',
    neden: `${a.gerekce ? `${bas(a.gerekce)}; ` : ''}paneldeki diğer eksikler girilince bu satır kalkar.` });
  const yat = d.eksikYat ?? [];
  if (yat.length) {
    const bg = yat.some((x) => x === 'boy' || x === 'gövde malzemesi');
    l.push({ grup: 'Yat bilgisi', tur: 'engel', bolum: 'Yat', dugme: 'Tamamla', eksik: veIle(yat.map(etiketAdi)), alanlar: yat,
      neden: bg ? 'Teknik Uzman ataması ve Teklif aşamasına geçiş bunu bekler; ruhsattan, ruhsat yoksa kaptana veya yat sahibine telefonla sorunuz.' : 'Teklif aşamasına geçiş bunu bekler.' });
  }
  if (d.eksikBelge?.length) l.push({ grup: 'Belgeler', tur: 'diger', bolum: 'Belgeler', dugme: 'Tamamla', eksik: d.eksikBelge.join(', '), alanlar: d.eksikBelge });
  if (d.eksikKlas?.length) l.push({ grup: 'Klas ve kullanım', tur: 'diger', bolum: 'Yat', dugme: 'Tamamla', eksik: veIle(d.eksikKlas.map(etiketAdi)), alanlar: d.eksikKlas });
  for (const m of d.eksikMalik ?? []) l.push({ grup: 'Malik', tur: 'diger', bolum: m.startsWith('Yat belgesindeki') ? 'Taraflar' : 'Yat Malikleri', dugme: 'Tamamla', eksik: m });
  if (d.eksikDosya?.length) l.push({ grup: 'Dosya bilgisi', tur: 'diger', bolum: 'Taraflar', dugme: 'Tamamla', eksik: veIle(d.eksikDosya.map(etiketAdi)), alanlar: d.eksikDosya });
  const sira = { gecmis: 0, engel: 1, diger: 2 } as const;
  return l.map((x, n) => ({ x, n })).sort((p, q) => sira[p.x.tur] - sira[q.x.tur] || p.n - q.n).map((p) => p.x);
}

/** Paneldeki toplam eksik sayısı (acil açılış satırı kendi başına eksik sayılmaz; altındaki eksikler sayılır). */
export const eksikSayisi = (d: EksikGirdisi) => (d.eksikYat?.length ?? 0) + (d.eksikBelge?.length ?? 0) + (d.eksikKlas?.length ?? 0) + (d.eksikMalik?.length ?? 0) + (d.eksikDosya?.length ?? 0);
