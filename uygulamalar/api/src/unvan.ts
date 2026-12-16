/**
 * CEO 16.12.2026: Türkçe ekranlarda tüm harfler ve kelimeler Türkçe karakterlerle yazılır. Kaynaktan (ana veri dosyası, başvuru formu)
 * Türkçe karaktersiz gelen firma unvanlarındaki bilinen kelimeler düzeltilir: DENIZCILIK → DENİZCİLİK, STI → ŞTİ., A.S. → A.Ş.
 * Büyük "I" Türkçede hem I hem İ olabildiğinden harf harf çevrilmez; yalnız sözlükteki kelimeler değişir, özel adlar ve bilinmeyen kelimeler olduğu gibi kalır.
 * Kelime, Türkçe harfleri ASCII'ye indirgenmiş hâliyle aranır (MÜHENDISLIK → MUHENDISLIK → MÜHENDİSLİK).
 */
const SOZLUK: Record<string, string> = {
  DENIZCILIK: 'DENİZCİLİK', DENIZ: 'DENİZ', GEMI: 'GEMİ', GEMICILIK: 'GEMİCİLİK', SANAYI: 'SANAYİ', SANAYII: 'SANAYİİ', TICARET: 'TİCARET', TIC: 'TİC', STI: 'ŞTİ',
  SIRKETI: 'ŞİRKETİ', LIMITED: 'LİMİTED', ANONIM: 'ANONİM', IMALATI: 'İMALATI', IMALAT: 'İMALAT', IMALATHANESI: 'İMALATHANESİ', IMALATCISI: 'İMALATÇISI', TURIZM: 'TURİZM', TURZ: 'TURİZM',
  YATCILIK: 'YATÇILIK', TERSANESI: 'TERSANESİ', TERSANECILIK: 'TERSANECİLİK', MOBILYA: 'MOBİLYA', INS: 'İNŞ', INSAAT: 'İNŞAAT', ISLETMECILIGI: 'İŞLETMECİLİĞİ',
  ISLETMESI: 'İŞLETMESİ', ISLETMECILIK: 'İŞLETMECİLİK', IHR: 'İHR', IHRACAT: 'İHRACAT', ITH: 'İTH', ITHALAT: 'İTHALAT', TEKNECILIK: 'TEKNECİLİK', TEKNELERI: 'TEKNELERİ',
  KARDESLER: 'KARDEŞLER', TAS: 'TAŞ', TASIMACILIK: 'TAŞIMACILIK', NAKLIYAT: 'NAKLİYAT', NAKLIYE: 'NAKLİYE', KERESTECILIK: 'KERESTECİLİK', MUHENDISLIK: 'MÜHENDİSLİK',
  HIZMETLERI: 'HİZMETLERİ', HIZMET: 'HİZMET', DIS: 'DIŞ', ELEKTRIK: 'ELEKTRİK', ELEKTRONIK: 'ELEKTRONİK', MAKINE: 'MAKİNE', MAKINA: 'MAKİNA', SERVIS: 'SERVİS', TEKNIK: 'TEKNİK',
  KIMYA: 'KİMYA', ISKELE: 'İSKELE', MARIN: 'MARİN', CEKEK: 'ÇEKEK', GUVERTE: 'GÜVERTE', IZMIR: 'İZMİR', ISTANBUL: 'İSTANBUL', MUGLA: 'MUĞLA', FETHIYE: 'FETHİYE',
  GOCEK: 'GÖCEK', MARMARIS: 'MARMARİS', DATCA: 'DATÇA', CESME: 'ÇEŞME', KUSADASI: 'KUŞADASI', DIDIM: 'DİDİM', ATOLYESI: 'ATÖLYESİ', ATOLYE: 'ATÖLYE', SITESI: 'SİTESİ',
  PLASTIK: 'PLASTİK', KAYIGI: 'KAYIĞI', IC: 'İÇ', ICMIM: 'İÇMİM', NALBURIYE: 'NALBURİYE', TAAHHUT: 'TAAHHÜT', URUNLERI: 'ÜRÜNLERİ', URUN: 'ÜRÜN', UR: 'ÜR', URETIM: 'ÜRETİM',
  ALI: 'ALİ', ILKAY: 'İLKAY', BILAL: 'BİLAL', ERTAC: 'ERTAÇ', HACIOGLU: 'HACIOĞLU', SABIROGLU: 'SABIROĞLU', KARAKAS: 'KARAKAŞ', BAHRIYELI: 'BAHRİYELİ', TURKOGLU: 'TÜRKOĞLU',
  CETINKAYA: 'ÇETİNKAYA', ISMAIL: 'İSMAİL', IBRAHIM: 'İBRAHİM', HUSEYIN: 'HÜSEYİN', OZTURK: 'ÖZTÜRK', CELIK: 'ÇELİK', GUNES: 'GÜNEŞ', SAHIN: 'ŞAHİN',
  SIGORTA: 'SİGORTA', ACENTESI: 'ACENTESİ', ACENTELIGI: 'ACENTELİĞİ', MUSAVIRLIK: 'MÜŞAVİRLİK', DANISMANLIK: 'DANIŞMANLIK', FIBER: 'FİBER', FIBERGLAS: 'FİBERGLAS', TICARI: 'TİCARİ',
  ARIF: 'ARİF', YERI: 'YERİ', KARAKEDILER: 'KARAKEDİLER', GOKMARIN: 'GÖKMARİN', CELEBIOGULLARI: 'ÇELEBİOĞULLARI', HAYALOGULLARI: 'HAYALOĞULLARI', OZEKIN: 'ÖZEKİN', TURIZIM: 'TURİZM',
  KOOPERATIFI: 'KOOPERATİFİ', MIMARLIK: 'MİMARLIK', ARACLARI: 'ARAÇLARI', BOYA: 'BOYA', YELKEN: 'YELKEN', MOTOR: 'MOTOR', TEKSTIL: 'TEKSTİL', ISLERI: 'İŞLERİ',
};
const ASCII: Record<string, string> = { Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U', ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
const indir = (s: string) => s.replace(/[ÇĞİÖŞÜçğıöşü]/g, (h) => ASCII[h]!).toUpperCase();
const buyukMu = (s: string) => s === s.toLocaleUpperCase('tr') && /\p{Lu}/u.test(s);

export function unvanTurkce(unvan: string): string {
  let s = unvan.replace(/(?<!\p{L})A\.\s?[SŞ]\.?(?!\p{L})/gu, 'A.Ş.');
  s = s.replace(/\p{L}+/gu, (k) => {
    const v = SOZLUK[indir(k)]; if (!v) return k;
    if (buyukMu(k)) return v;
    const kucuk = v.toLocaleLowerCase('tr');
    if (k === k.toLocaleLowerCase('tr')) return kucuk;
    return kucuk.charAt(0).toLocaleUpperCase('tr') + kucuk.slice(1); // "Denizcilik", "Şti"
  });
  // "LTD.STI" ve "Ltd Şti" → "LTD. ŞTİ." / "Ltd. Şti."
  return s.replace(/(LTD|Ltd)\.?\s*(ŞTİ|Şti)\.?/gu, (_m, l, st) => `${l}. ${st}.`).replace(/\s{2,}/g, ' ').trim();
}
