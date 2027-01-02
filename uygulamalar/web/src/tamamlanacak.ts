/**
 * EKP-1 ve NET-1 (CEO 30.12.2026): Dosya sayfasının üstündeki eksik bilgi satırları tek "Tamamlanacak Bilgiler" panelinde toplanır. Bu dosya panelin saf kuralıdır:
 * hangi grup hangi sırayla, hangi simgeyle, neyi engellediği ve nereye gidildiği. Engel cümleleri yalnız gerçek kurala dayanır:
 * - Yat bilgisi: Teklif aşaması kapısı marka, boy, gövde ve tahriki ister (api dosya.ts yatEksikleri, YG-065); boy ve gövde girilmeden Teknik Uzman atanmaz (EkipToplu).
 * - Acil açılış: tamamlama tarihi geçtiyse süresi geçmiş sayılır (api acilAcilisSatiri asildi).
 * - Belgeler, klas ve kullanım, malik ve dosya bilgisi bir geçişi engellemez; yalnız tamamlanması istenir.
 */
import { etkinDil, yerel, type Dil } from './ceviri.js';

export type EksikGirdisi = {
  eksikBelge?: string[]; eksikYat?: string[]; eksikKlas?: string[]; eksikDosya?: string[]; eksikMalik?: string[];
  acilAcilis?: { gerekce: string | null; hedef: string | null; asildi: boolean } | null;
};
export type TamamlanacakSatir = { grup: string; tur: 'gecmis' | 'engel' | 'diger'; eksik: string; neden?: string; bolum: string; dugme: string; /** NET-1 B: eksik alanlar çip olarak */ alanlar?: string[] };

/** "a, b ve c" biçiminde birleştirir. ÇEV-2 A (K44, karar 130): İngilizce ekranda alan adları kütüphanedeki karşılığıyla ve "and" ile ("a, b and c"). */
export const veIle = (l: string[], dil: Dil = etkinDil()) => { const y = l.map((x) => yerel(x, dil)); return y.length <= 1 ? y.join('') : `${y.slice(0, -1).join(', ')} ${dil === 'en' ? 'and' : 've'} ${y[y.length - 1]}`; };
/** NET-1 C (CEO 30.12.2026): alan adı cümle içinde de ekran etiketi biçiminde yazılır (kelime başları büyük; ve, ile, veya küçük; kısaltmalar korunur). */
export const etiketAdi = (x: string) => x.trim().split(/\s+/).map((k, n) => (n > 0 && ['ve', 'ile', 'veya'].includes(k.toLocaleLowerCase('tr')) ? k.toLocaleLowerCase('tr') : /^[A-ZÇĞİÖŞÜ]{2,}$/.test(k) ? k : k.charAt(0).toLocaleUpperCase('tr') + k.slice(1))).join(' ');
const gunAy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const bas = (x: string) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);
/**
 * ÇEV-K44-Ö3 (K45, karar 130 tamamlayıcısı): grup adı ve neden cümlesi İngilizce ekranda kütüphane karşılığıyla yazılır (önceden .ts dosyası taranmadığından
 * kütüphanede yoktu, Türkçe kalıyordu). Türkçe ekranda metin aynen. Acil açılış gerekçesi kullanıcının yazdığı serbest metindir; çevrilmez.
 */
const y = (tr: string, dil: Dil) => yerel(tr, dil);

export function tamamlanacakSatirlari(d: EksikGirdisi, dil: Dil = etkinDil()): TamamlanacakSatir[] {
  const l: TamamlanacakSatir[] = [];
  const a = d.acilAcilis;
  if (a) l.push({ grup: y('Acil açılış', dil), tur: a.asildi ? 'gecmis' : 'diger', bolum: 'Yat', dugme: 'Tamamla',
    // ÇEV-2 A: tarih ifadesi dile göre (tarih biçimi GG.AA.YYYY kalır).
    eksik: a.hedef ? (a.asildi ? (dil === 'en' ? `Deadline passed on ${gunAy(a.hedef)}` : `Süre ${gunAy(a.hedef)} tarihinde doldu`) : (dil === 'en' ? `To be completed by ${gunAy(a.hedef)}` : `${gunAy(a.hedef)} tarihine kadar tamamlanır`)) : (dil === 'en' ? 'Emergency opening deficiencies to be completed' : 'Acil açılış eksikleri tamamlanır'),
    // K45 yürüyüşü: gerekçe yoksa cümle büyük harfle başlar (önceden Türkçe ekranda "paneldeki …" küçük harfle başlıyordu).
    neden: a.gerekce ? `${bas(a.gerekce)}; ${y('paneldeki diğer eksikler girilince bu satır kalkar.', dil)}` : bas(y('paneldeki diğer eksikler girilince bu satır kalkar.', dil)) });
  const yat = d.eksikYat ?? [];
  if (yat.length) {
    const bg = yat.some((x) => x === 'boy' || x === 'gövde malzemesi');
    l.push({ grup: y('Yat bilgisi', dil), tur: 'engel', bolum: 'Yat', dugme: 'Tamamla', eksik: veIle(yat.map(etiketAdi), dil), alanlar: yat,
      neden: y(bg ? 'Teknik Uzman ataması ve Teklif aşamasına geçiş bunu bekler; ruhsattan, ruhsat yoksa kaptana veya yat sahibine telefonla sorunuz.' : 'Teklif aşamasına geçiş bunu bekler.', dil) });
  }
  if (d.eksikBelge?.length) l.push({ grup: y('Belgeler', dil), tur: 'diger', bolum: 'Belgeler', dugme: 'Tamamla', eksik: d.eksikBelge.map((x) => yerel(x, dil)).join(', '), alanlar: d.eksikBelge });
  if (d.eksikKlas?.length) l.push({ grup: y('Klas ve kullanım', dil), tur: 'diger', bolum: 'Yat', dugme: 'Tamamla', eksik: veIle(d.eksikKlas.map(etiketAdi), dil), alanlar: d.eksikKlas });
  for (const m of d.eksikMalik ?? []) l.push({ grup: y('Malik', dil), tur: 'diger', bolum: m.startsWith('Yat belgesindeki') ? 'Taraflar' : 'Yat Malikleri', dugme: 'Tamamla', eksik: m }); // sunucu cümlesi; ekranda kütüphane kalıbıyla çevrilir
  if (d.eksikDosya?.length) l.push({ grup: y('Dosya bilgisi', dil), tur: 'diger', bolum: 'Taraflar', dugme: 'Tamamla', eksik: veIle(d.eksikDosya.map(etiketAdi), dil), alanlar: d.eksikDosya });
  const sira = { gecmis: 0, engel: 1, diger: 2 } as const;
  return l.map((x, n) => ({ x, n })).sort((p, q) => sira[p.x.tur] - sira[q.x.tur] || p.n - q.n).map((p) => p.x);
}

/** Paneldeki toplam eksik sayısı (acil açılış satırı kendi başına eksik sayılmaz; altındaki eksikler sayılır). */
export const eksikSayisi = (d: EksikGirdisi) => (d.eksikYat?.length ?? 0) + (d.eksikBelge?.length ?? 0) + (d.eksikKlas?.length ?? 0) + (d.eksikMalik?.length ?? 0) + (d.eksikDosya?.length ?? 0);
