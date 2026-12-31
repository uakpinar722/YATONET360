/**
 * YON-1 (CEO 31.12.2026): uyarı iletisi kullanıcıyı sorunlu bölgeye götürür. Sık görülen engel iletilerine yapılacak işin adı (islem) ve ekrandaki hedef
 * (alan kimliği; bulunamazsa bölüm kimliği yedekHedef) eklenir. Uçlar kendi islem/hedef değerini gönderiyorsa (ör. aşama kapısı) dokunulmaz.
 * İstemci (web/src/api.ts → TakilanAdim) hedefi açar, oraya kaydırır, alanı vurgular ve iletide "… Git" düğmesini gösterir.
 */
export type EngelYonu = { islem: string; hedef: string; yedekHedef?: string };

/** Web'deki Blok kimliğiyle aynı kural (web/src/SiradakiAdim.tsx bolumKimligi). */
export const bolumKimligi = (b: string) => `bolum-${b.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '')}`;

const KURALLAR: { desen: RegExp; yon: (dosya: string | null) => EngelYonu }[] = [
  { desen: /bağlama noktasıyla eşleşmedi|Dosya Bölgesi/i, yon: (d) => ({ islem: 'Dosya Bölgesine Git', hedef: d ? `db-${d}` : bolumKimligi('Dosya Bölgesi'), yedekHedef: bolumKimligi('Dosya Bölgesi') }) },
  { desen: /yat değerinin .*girilmesi bekleniyor/i, yon: () => ({ islem: 'Yat Değerine Git', hedef: 'yd-d', yedekHedef: bolumKimligi('Yat Değeri') }) },
  { desen: /ek poliçe bekleniyor/i, yon: () => ({ islem: 'Ek Poliçeye Git', hedef: bolumKimligi('Yat Değeri') }) },
  { desen: /yat bilgisi eksik|boy ve gövde malzemesi bilgisini tamamla/i, yon: () => ({ islem: 'Yat Bilgisini Tamamla', hedef: 'y-b', yedekHedef: bolumKimligi('Yat') }) },
  { desen: /konum(u)? (bilgisi )?(eksik|girilmemiş)|Konumu giriniz/i, yon: (d) => ({ islem: 'Konuma Git', hedef: d ? `od-k-${d}` : bolumKimligi('Yat'), yedekHedef: bolumKimligi('Yat') }) },
];

/** Hata iletisine uygun yönlendirme; dosya kimliği istek adresinden (/dosya/:id/…) okunur. */
export function engelYonu(hata: string, url = ''): EngelYonu | null {
  const dosya = /\/dosya\/([0-9a-f-]{36})/i.exec(url)?.[1] ?? null;
  for (const k of KURALLAR) if (k.desen.test(hata)) return k.yon(dosya);
  return null;
}
