import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/** YG-1653 (1): her sayfa için tek cümlelik "Bu sayfada…" açıklaması. */
export const SAYFA_ACIKLAMA: Record<string, string> = {
  ceodiger: 'Bu sayfada Bugün ekranınızda gösterilmeyen onay dışı işleriniz, görevleriniz, toplantılarınız ve takip bölümleri önceliğe göre listelenir; bunları CEO Asistanı da izler.',
  belgelerim: 'Bu sayfada size ait veya sizinle paylaşılan belgeler listelenir; belgeyi açabilir, indirebilir ve geçerlilik tarihlerini izleyebilirsiniz.',
  yenitalep: 'Bu sayfada yeni hasar, arıza veya hizmet talebinizi oluşturursunuz. Bilgileri eksiksiz girip gönderdiğinizde talebiniz ilgili ekibe iletilir.',
  yetkilerim: 'Bu sayfada rolünüzün size verdiği yetkiler ve izinler listelenir. Eksik bir yetki gerektiğinde birim amirinize başvurunuz.',
  atama: 'Bu sayfada dosyalara ekip ataması yapılır; uygun adaylar iş yükü ve yetkinliğe göre önerilir. Atama yetkisi olan roller atamayı buradan kaydeder.',
  saha: 'Bu sayfada sahadaki işler, günlük saha kayıtları ve saha koordinasyonu izlenir. Sekme başlığındaki sayı o sekmede bekleyen işi gösterir.',
  ticgosterge: 'Bu sayfada ticari göstergeler ve bütçe gerçekleşmeleri dönemsel olarak gösterilir; Genel Müdür Yardımcısı dosyaların bölge özetli Operasyon Haritasını da burada görür. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.', // GMYB-T4
  // EKS-11 (CEO 19.12.2026): konu sayfalarının "?" açıklaması (bölüm listesi Ticari.tsx KonuSayfasi ile aynı)
  bt: 'Bu sayfada güvenlik alarmları, erişim envanteri ve erişim kapatma, yedek ve geri yükleme, entegrasyonlar, kesinti ve platform dışı işlem ile sistem izleme bölümleri yer alır. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.',
  hukuk: 'Bu sayfada kişisel veri envanteri, iç denetim, kilit roller, Resmî Gazete taraması, mevzuat uyum matrisi, sözleşme takibi ve hukuki metinler yer alır. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.',
  yonetim: 'Bu sayfada yönetim panosu, aylık yönetim raporu, firma ve operasyon haritaları, süre ve sapma analizi, kapasite ve veri kalitesi gibi rapor ve göstergeler yer alır; Genel Müdür Yardımcısı ve CEO ekibin 7 Günlük Konum Planını da burada görür. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.', // GMYB-T5
  ik: 'Bu sayfada ikiz görev ve geçici vekil atamaları, insan kaynakları yönetimi, idari işler, demirbaş ve cihazlar, geçiş ücretleri ve ücret bandı yer alır. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.',
  paydas: 'Bu sayfada müşteri ana kaydı, paydaş kayıtları, gelen ve kurumsal iletişim talepleri, memnuniyet görüşmeleri, sigorta ve panel ile firma poliçeleri yer alır. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.',
  ayarlar: 'Bu sayfada sistem ayarları ve parametreler yönetilir. Değişiklikler yetkili rolün onayıyla yürürlüğe girer ve kayıt altına alınır. Bölümler kapalı başlar; yalnız rolünüzün görebildiği bölümler listelenir.',
  tickapanis: 'Bu sayfada tahsilat durumu ve dosyaların mali kapanış adımları izlenir. Bölümler kapalı başlar.',
  periyodik: 'Bu sayfada belirli aralıklarla yapılması gereken işler ve son tarihleri listelenir.',
  egitim: 'Bu sayfada zorunlu ve seçimli eğitimler, eğitim planı ve katılım beyanları yer alır.',
  deneme: 'Bu sayfada deneme ortamında hesabınızla uygulanacak senaryolar yer alır. Adımları işaretler, sorun gördüğünüz adımda Sorun Bildir ile ekran görüntüsünü CEO\'ya iletirsiniz.',
  simulasyon: 'Bu sayfada rolünüze özgü eğitim senaryolarını gerçek veriye dokunmadan deneme ortamında çalışırsınız.',
  ek2: 'Bu sayfada sigorta şirketlerinin yetkilileri ve onay e-posta adresleri tutulur; onay yazışmaları bu adreslerle yürür.',
  firmaisemri: 'Bu sayfada firmanıza verilen iş emirleri durumlarıyla listelenir; iş emrini açıp yanıtlayabilir ve ilerlemesini bildirebilirsiniz.',
  sozsure: 'Bu sayfada sözleşmelerdeki süre ve hizmet şartları ile bunlara uyum durumu gösterilir.',
  kartela: 'Bu sayfada iş kalemlerinin fiyat kartelası ve geçerlilik dönemleri gösterilir.',
  teklifperf: 'Bu sayfada seçtiğiniz dönemin teklif sayıları, hazırlık ve karar süreleri, durum ve karar dağılımı ile altta tekliflerin statü geçişleri tarih sırasıyla yer alır.', // EKS-4: Teklif Statü Geçişleri aynı sayfada
  teklifgecis: 'Bu sayfada seçtiğiniz dönemin teklif sayıları, hazırlık ve karar süreleri, durum ve karar dağılımı ile altta tekliflerin statü geçişleri tarih sırasıyla yer alır.', // EKS-4: eski bağlantı birleşik sayfayı açar
  gunluk: 'Bu sayfada sahada yapılan işlerin günlük kaydı tutulur; her iş günü sonunda kaydı eksiksiz giriniz.',
  kullanicilarim: 'Bu sayfada kurumunuzun sistem kullanıcıları listelenir; kullanıcı ekleme ve kaldırma talepleri buradan yapılır.',
  yetkibelge: 'Bu sayfada yetki belgeleri ve geçerlilik süreleri izlenir; süresi dolmak üzere olan belgeleri yenileyiniz.',
  tedodeme: 'Bu sayfada Çözüm Ortağı ve tedarikçi ödemeleri vade ve durumlarıyla gösterilir.',
  // EKS-6 (CEO 19.12.2026): Muhasebe ve Finans ekranının sekmeleri
  mfteklif: 'Bu sekmede teklif ve proforma işleriniz ile sigorta onay tutarı kontrolü yer alır. Proformayı muhasebeciye siz gönderirsiniz, faturayı muhasebeci düzenler; onay Direktör ve Genel Müdür Yardımcısındadır.',
  mfodeme: 'Bu sekmede çözüm ortağı ve tedarikçi ödemeleri, masraf belge kontrolü, ödeme listesi ön kontrolü, IBAN teyidi ve ödeme takvimi yer alır. Ödemeyi siz hazırlarsınız; onayı Direktör ve Genel Müdür Yardımcısı verir.',
  mftahsilat: 'Bu sekmede vadesi geçen alacaklar, banka eşleştirme, sigorta toplu ödemesi, mutabakatlar, ön muhasebe ve KDV iade işleri yer alır. Bölüm başlığına basarak açınız.',
  tedsiparis: 'Bu sayfada size verilen siparişler, teslim tarihleri ve durumlarıyla listelenir.',
  tedteklif: 'Bu sayfada sizden istenen teklifler listelenir; teklifinizi süresi içinde buradan iletiniz.',
  kurum: 'Bu sayfada kurumunuzun hesap bilgileri, iletişim bilgileri ve kullanıcıları yer alır.',
  acil: 'Bu sayfada nöbetçiler, acil çağrı kaydı, ramak kala bildirimi, nöbet çağrıları ve devri, nöbet takvimi ve çizelge hazırlığı tek yerde yer alır; üst çubuktaki Ramak Kala Bildir bağlantısı bildirim formunu açar.', // EKS-1: Nöbet ve Acil tek sayfa
  karnepar: 'Bu sayfada Çözüm Ortağı performans karnesinin puan ve kesinti parametreleri alanlarına göre gruplu gösterilir. Teknik ve Operasyon Direktörü değer değişikliğini gerekçesiyle önerir; Genel Müdür Yardımcısı görüşü ve CEO onayıyla ertesi gün yürürlüğe girer. Geçmiş dönem puanları yeniden hesaplanmaz.',
  eskalasyon: 'Bu sayfada beklemedeki dosyalar gün sayısıyla izlenir. 10. günde Operasyon Müdürüne bildirim gider; 45. günde Operasyon Müdürüne Devam, Kontrollü Askıda veya Kapanış karar kartı açılır. Kararı Operasyon Müdürü dosyanın Beklemede İşareti bölümündeki Devam, Kontrollü Askıda veya Kapanış düğmesiyle verir. Engel kalkınca dosyadaki Beklemede satırında Kaldır ile bekleme kaldırılır.',
  ana: 'Bu sayfanın en üstündeki Sıradaki Adımınız kartı sizden beklenen en acil işi gösterir; altında Acil, Onay, İşlem, Süre ve Duyuru kutuları bu sırayla gelir, boş kutu gösterilmez.', // EKS-2
  dosya: 'Bu sayfada yetkili olduğunuz dosyaları arar, açar ve dosya işlemlerini yürütürsünüz. Açtığınız dosyada en üstte Bu Aşamada Yapılacaklar bölümü durur; bu aşamaya ait bölümler açık, diğerleri kapalıdır. Genel Müdür Yardımcısı iş emirlerinin İşler listesini de burada görür.', // GMYB-T4
  nobet: 'Bu sayfada nöbetçiler, acil çağrı kaydı, ramak kala bildirimi, nöbet çağrıları ve devri, nöbet takvimi ve çizelge hazırlığı tek yerde yer alır; üst çubuktaki Ramak Kala Bildir bağlantısı bildirim formunu açar.', // EKS-1: Nöbet ve Acil tek sayfa
  sicil: 'Bu sayfada Çözüm Ortağı ve aday firma sicil kayıtları incelenir ve güncellenir.',
  roller: 'Bu sayfada sistemdeki rollerin birimi, kademesi ve ayrıcalık durumu listelenir.',
  iz: 'Bu sayfada sistemde yapılan işlemlerin değiştirilemez kayıtları aranır; görüntüleme de kayda geçer.',
  erisimrol: 'Bu sayfada onaylı erişim taleplerinin uygulanması ve rol atamaları yürütülür.',
  kurtarma: 'Bu sayfada hesap kurtarma talepleri kimlik teyidiyle sonuçlandırılır.',
  erisim: 'Bu sayfada yeni bir rol veya yetki için erişim talebi açarsınız.',
  vekalet: 'Bu sayfada izin ve yokluklarınız için vekil tanımlarsınız; vekil süre içinde işlerinizi görür.',
  duyuru: 'Bu sayfada LGM içi veya dış kapsamlı duyuru hazırlanır ve yayımlanır.',
  toplanti: 'Bu sayfada toplantılar planlanır, gündem ve kararlar kayda geçer.',
  moduller: 'Bu sayfada YATONET 360 modülleri ve her birinin bulunduğu sayfa ile bölüm yer alır; düğme sizi doğrudan o bölüme götürür.',
  idari: 'Bu sayfanın ilk kutusu İdari Hizmet Talepleri: tür seçimiyle izin, masraf, özel araç, seyahat, yurt dışı görevlendirme, malzeme veya hizmet talebinizi açar ya da erişim talebi ve vekâlet sayfasına geçersiniz; altındaki Talepler tablosu talebinizin durumunu ve nerede beklediğini gösterir. Toplantılar, eğitim ve sol menüde olmayan diğer sayfalarınız kapalı Görev Alanı Sayfaları kutusunda, puantaj, zimmet ve karne gibi işleriniz kapalı Diğer Kişisel İşlemlerim kutusundadır.', // EKS-1, EKS-10 (EKS-11 güncel)
  kataloglar: 'Bu sayfada işlem kataloğu, belge kataloğu, veri sözlüğü ve durum sözlüğü salt okunur olarak yer alır; değişikliği yetkili rol Sistem Ayarları ve Parametreler sayfasından yapar.', // EKS12-T3
  kvkk: 'Bu sayfada veri ihlali kayıtları, ilgili kişi başvuruları, uyum görevleri, imha listeleri, saklama planı ve kapsamı, bilgi sınıfı politikası ve VERBİS eşik kontrolü yer alır. Bölümler kapalı başlar; bekleyen işi olan bölüm açık gelir ve yalnız rolünüzün görebildiği bölümler listelenir.', // EKSD-24
  bildirim: 'Bu sayfada size gelen bildirimler listelenir; okunanlar işaretlenir.',
  profil: 'Bu sayfada iletişim bilgileriniz, rolleriniz (Rollerim), doğum günü kaydınız, dil tercihiniz ve izinleriniz yer alır.', // GMYB-T6, T12
  mesaj: 'Bu sayfada dosya taraflarıyla yazışmalar yürütülür.',
  yardim: 'Bu sayfada destek talebi açar, kılavuzlara ulaşır ve ilk kullanım turunu yeniden başlatırsınız.',
  ara: 'Bu sayfada dosya numarası, yat adı veya taraf adıyla arama sonuçları listelenir.',
};
const SAKLA = 'yatonet-yonlendirme-acik';
const oku = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(SAKLA) ?? '{}'); } catch { return {}; } };

/** Başlığın yanında sabit "?" simgesi; açıklama varsayılan kapalı, kullanıcının tercihi sayfa başına hatırlanır. */
export function SayfaAciklama({ sayfa }: { sayfa: string }) {
  const [acik, setAcik] = useState(() => Boolean(oku()[sayfa]));
  const metin = SAYFA_ACIKLAMA[sayfa];
  // EKSD-23 (CEO 22.12.2026): "?" ayrı satırda değil, sayfa başlığının (main içindeki ilk h1) sağındadır. Başlık sonradan çizilir veya yeniden yazılırsa yeniden bağlanır.
  const [yer, setYer] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const main = document.querySelector('main'); if (!metin || !main) return undefined;
    let host: HTMLSpanElement | null = null;
    const bagla = () => {
      if (host?.isConnected) return;
      const h1 = main.querySelector('h1'); if (!h1) { setYer(null); return; }
      host = document.createElement('span'); host.className = 'sa-yer'; h1.appendChild(host); setYer(host);
    };
    bagla(); const g = new MutationObserver(bagla); g.observe(main, { childList: true, subtree: true });
    return () => { g.disconnect(); host?.remove(); };
  }, [sayfa, metin]);
  if (!metin) return null;
  const degistir = () => { const y = !acik; setAcik(y); try { localStorage.setItem(SAKLA, JSON.stringify({ ...oku(), [sayfa]: y })); } catch { /* tarayıcı depolaması kapalı */ } };
  const dugme = <button type="button" className="soru-isareti" aria-expanded={acik} aria-label="Bu sayfa hakkında" onClick={degistir}>?</button>;
  // EKSD-23: başlık bulunduysa "?" ve açıklama başlığın içinde (yanında ve altında); başlıksız sayfada eski yerinde kalır.
  if (yer) return createPortal(<>{dugme}{acik && <span className="sa-metin">{metin}</span>}</>, yer);
  return <div className="sayfa-aciklama">{dugme}{acik && <span className="not">{metin}</span>}</div>;
}

/** YG-1653 (2): ilk girişte 5 adımlık tur; "Atla" serbest; Yardım sayfasından yeniden başlatılır. */
const TUR = [
  { b: 'Sıradaki İşlerim', m: 'Tarih-kur şeridi ve Duyuru Panosunun altındaki bu liste sizden beklenen bütün işleri aciliyet sırasıyla tek tabloda gösterir; ilk satır Sıradaki İştir ve açık gelir. Satırdaki düğme sizi doğrudan işin yapılacağı yere götürür; onay işlerinde kartı açar.' }, // SDE-1 (CEO 01.01.2027)
  { b: 'Son Tarih', m: 'Listede her işin son tarihi yazar; süresi geçen işler kırmızıyla ve listenin üstünde, ardından Kritik ve süresi yaklaşan işler gelir.' },
  { b: 'Sol Menü ve Kurumsal Hizmetler', m: 'Sol menüde yalnız rolünüzün asıl işi vardır. İzin, masraf ve seyahat gibi taleplerinizi üst çubuktaki Kurumsal Hizmetler\'den açarsınız; toplantılar, vekâlet, erişim talebi, eğitim ve ara sıra kullandığınız sayfalar da oradadır.' }, // EKS-1, EKS-10
  { b: '"?" Simgesi', m: 'Her sayfa başlığının yanındaki "?" simgesi o sayfanın ne işe yaradığını tek cümleyle açıklar.' }, // EKSD-23: simge artık gerçekten başlığın yanında
  { b: 'Yardım ve Vekâlet', m: 'Sağ üstteki Yardım düğmesiyle destek alırsınız; izne çıkarken Kurumsal Hizmetler altındaki Vekâlet sayfasından vekil tanımlarsınız.' }, // EKS-1
];
const TUR_ANAHTAR = 'yatonet-ilk-tur-bitti';
/**
 * EKS3-T (CEO 20.12.2026): ilk kullanım turu ile Hatırlatma penceresi aynı anda açılmaz; tur açıkken hatırlatma bekler, tur bitince veya atlanınca açılır.
 * Durum modül düzeyinde tutulur ve 'ilk-tur-durum' olayıyla duyurulur; hiçbir hatırlatma kaybolmaz.
 */
let turAcikDurum = false;
export const turAcikMi = () => turAcikDurum;
const turDurumu = (acik: boolean) => { if (turAcikDurum === acik) return; turAcikDurum = acik; window.dispatchEvent(new CustomEvent('ilk-tur-durum', { detail: acik })); };
export const turYenidenBaslat = () => { try { localStorage.removeItem(TUR_ANAHTAR); } catch { /* yok */ } window.dispatchEvent(new Event('ilk-tur')); };
export function IlkKullanimTuru({ hesaptaBitti = false }: { hesaptaBitti?: boolean }) {
  // K33 (U1-020): tur hesap başına bir kez; hesapta bitmişse başka cihazda ya da yeni oturumda yeniden açılmaz (tarayıcı kaydı yalnız hızlandırır).
  const bitti = () => { if (hesaptaBitti) return true; try { return localStorage.getItem(TUR_ANAHTAR) === '1'; } catch { return true; } };
  const [adim, setAdim] = useState<number | null>(() => (bitti() ? null : 0));
  useEffect(() => { const f = () => setAdim(0); window.addEventListener('ilk-tur', f); return () => window.removeEventListener('ilk-tur', f); }, []);
  useEffect(() => { turDurumu(adim !== null); return () => turDurumu(false); }, [adim]);
  if (adim === null) return null;
  const kapat = () => { try { localStorage.setItem(TUR_ANAHTAR, '1'); } catch { /* yok */ } setAdim(null); void fetch('/api/profil/ilk-tur', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-yatonet': '1' }, body: JSON.stringify({ bitti: true }) }).catch(() => { /* sonraki kapatmada yeniden denenir */ }); };
  const a = TUR[adim]!;
  return <div className="ilk-tur" role="dialog" aria-label="İlk kullanım turu"><b>{a.b}</b><p>{a.m}</p><div className="dugmeler">
    <button className="btn2 kucuk" onClick={kapat}>Atla</button>
    {adim < TUR.length - 1 ? <button className="btn2 kucuk btn-olumlu" onClick={() => setAdim(adim + 1)}>İleri ({adim + 1}/{TUR.length})</button> : <button className="btn2 kucuk btn-olumlu cerceve" onClick={kapat}>Bitir</button>}</div></div>;
}

/** YG-1653 (3): işlem düğmesine basınca ne olacağını anlatan tek satır; fiilden türetilir (web'de üzerine gelince, telefonda düğme altında). */
const OZEL: Record<string, string> = {
  'Gözden Geçirme Sonucu': 'Dönemin kararını (Sürdür, Koşullu Sürdür, Değiştir, Askıya Al) ve açıklamasını kaydeder; Askıya Al dışında sonraki tarih kendiliğinden ilerler.',
  'Gözden Geçirme Paketi': 'Karar için gereken verileri (açık uygunsuzluklar, şikâyetler, önceki karar) tek pakette derleyip gösterir; kayıt değiştirmez.',
  'Pasife Al': 'Periyodik işi durdurur; yeni dönem görevi açılmaz. Önce yukarıya durum değişikliği gerekçesi yazılır.',
  'Etkinleştir': 'Pasif periyodik işi yeniden başlatır; sonraki tarihte görev açılır. Önce durum değişikliği gerekçesi yazılır.',
  'Onaya Gönder': 'Kayıt onay zincirindeki makama gider; karar verilene kadar değiştirilemez.',
  'Kontrole Gönder': 'Kayıt kontrol eden role gider; sonuçlanana kadar değiştirilemez.',
  'Gerekçeyle İade Et': 'Kayıt gerekçeyle hazırlayana geri döner.',
  'İptal Et': 'Kayıt iptal edilir; iptal geri alınamaz.',
  'Geri Çek': 'Gönderdiğiniz kayıt karar verilmeden geri alınır.',
  Vazgeç: 'Form kapanır; kayıt değişmez. Yazdıklarınız taslak olarak saklanır.', // T3-027
  Atla: 'Turu kapatır; Yardım sayfasından yeniden başlatabilirsiniz.',
  Kapat: 'Pencere kapanır; kayıt değişmez.',
  // EKS-7 (CEO 19.12.2026): Sıradaki Adım ve ana sayfa düğmeleri yalnız ilgili ekrana götürür; fiilden türeyen açıklama yanıltmasın.
  'Acil Durum Bildir': 'Acil durum formu açılır; türü, yatı ve konumu yazıp Acil Durum düğmesiyle nöbetçiye iletirsiniz.',
  'Talep / Hasar Bildir': 'Talep veya hasar bildirim formu açılır; bildirim türünü formun içinde seçersiniz.',
  'İş Emrini Aç': 'İş emri ayrıntısı açılır; sıradaki adımı oradan tamamlarsınız.',
  'İzni İncele': 'Onayınızı bekleyen yata erişim ve kurtarma izni kartına gidilir.',
  'Fatura Bilgisini Gir': 'Fatura bilgisi bekleyen proformanın giriş alanlarına gidilir.',
  'Yetki Belgesini Yükle': 'Yetki Belgeleri sayfası açılır; belgeyi oradan yüklersiniz.',
  'Yetki Belgesini Yenile': 'Yetki Belgeleri sayfası açılır; yenilenmiş belgeyi oradan yüklersiniz.',
  // EKS-2 (CEO 19.12.2026): Sıradaki Adımınız kartının düğmeleri yalnız ilgili kutuya götürür; kayıt değişmez.
  'Nöbet Devrine Git': 'Size devredilen nöbetin kartına gidilir; Devraldım dediğinizde nöbet üzerinize geçer.',
  'Çağrıya Git': 'Size yükselen nöbet çağrısının kartına gidilir; arayana döndükten sonra görüşme notunu yazarsınız.',
  'Olaya Git': 'Olay yöneticisi olduğunuz açık olayın kartına gidilir.',
  'Acil İşe Git': 'Sıradaki İşlerim listesinde kritik öncelikli işin satırı açılır.',
  'Onaya Git': 'Sıradaki İşlerim listesinde onayınızı bekleyen işin satırı açılır; kararı kartın düğmeleriyle verirsiniz.',
  'İşleme Git': 'Sıradaki İşlerim listesinde işleminizi bekleyen işin satırı açılır.',
  'Süre Uyarısına Git': 'Sıradaki İşlerim listesinde süresi geçen veya yaklaşan işin satırı açılır.',
  'Duyuruyu Oku': 'Duyuru panosuna gidilir; zorunlu duyuruyu okuyup Okudum dersiniz.',
  'Eğitime Git': 'Okumanız gereken eğitimlerin listesine gidilir; Derse Git ile dersi açarsınız.',
  'İadeye Git': 'İade edilen kayıtlarınızın bulunduğu kutuya gidilir; düzeltip yeniden onaya gönderirsiniz.',
  'Göreve Git': 'Sıradaki İşlerim listesinde görevinizin satırı açılır.',
  // EKS-3 (CEO 19.12.2026): büyük sayfalardaki tek satır yönlendirme ve dosya ayrıntısındaki aşama düğmeleri kayıt değiştirmez.
  'Bölüme Git': 'İlgili bölüm açılır ve sayfa o bölüme kayar; kayıt değişmez.',
  'Sekmeye Git': 'İşin beklediği sekme açılır; kayıt değişmez.',
  'Formu Aç': 'Yapılacak işin formu açılır ve ilk alana gidilir; kayıt değişmez.',
  'Diğer Bölümleri Göster': 'Dosyanın bu aşamaya ait olmayan bölümleri de kapalı başlıklar olarak gösterilir; tercihiniz hatırlanır.',
  'Yalnız Bu Aşamayı Göster': 'Bu aşamaya ait olmayan kapalı bölümler yeniden gizlenir; tercihiniz hatırlanır.',
};
const FIIL: [RegExp, string][] = [
  [/Sayfasını Aç$/, 'İlgili sayfa açılır; kayıt değişmez.'], // EKS-2: Sıradaki Adımınız kartının İlk Adım düğmesi
  [/Kaydet$/, 'Girilen bilgiler kayda geçer.'],
  [/Gönder$/, 'Kayıt ilgili kişiye veya makama iletilir ve iz kaydına geçer.'],
  [/Onayla$/, 'Onayınız kayda geçer; kayıt bir sonraki adıma ilerler.'],
  [/Reddet$/, 'Kayıt reddedilir; gerekçe kayda geçer.'],
  [/İade Et$/, 'Kayıt hazırlayana geri döner.'],
  [/^Aç$/, 'Kayıt açılır; ayrıntısını görür ve işlem yaparsınız.'], // TST-21: tek başına Aç mevcut kaydı açar
  [/(Aç|Oluştur)$/, 'Yeni kayıt açılır.'],
  [/Ekle$/, 'Listeye yeni kalem eklenir.'],
  [/(Kaldır|Çıkar)$/, 'Kalem listeden kaldırılır; işlem iz kaydına geçer.'],
  [/Kapat$/, 'Kayıt kapanır; kapanış bilgileri kayda geçer.'],
  [/Bildir$/, 'Bildirim ilgili role iletilir.'],
  [/İste$/, 'Talep ilgili kişiye iletilir; yanıt beklenir.'],
  [/Öner$/, 'Öneri karar verecek role iletilir.'],
  [/Doğrula$/, 'Bilgi doğrulanır; sonuç kayda geçer.'],
  [/Başlat$/, 'İşlem başlatılır.'],
  [/Durdur$/, 'İşlem durdurulur; gerekçe kayda geçer.'],
  [/(Güncelle|Değiştir|Düzenle|Düzelt)$/, 'Kayıt güncellenir; önceki değer iz kaydında kalır.'],
  [/(Göster|Ara|İncele)$/, 'Sonuçlar ekranda gösterilir; kayıt değişmez.'],
  [/Yükle$/, 'Seçilen dosya kayda eklenir.'],
  [/(Bağla|Seç)$/, 'Seçilen kayıt bu kayda bağlanır.'],
  [/(Planla)$/, 'Planlanan tarih kayda geçer ve ilgililere bildirilir.'],
  [/(Ver|Al|Gir|Yap|İşle|Uygula|İşaretle|Tanımla)$/, 'İşlem kayda geçer.'],
  [/^←|Dön$/, 'Önceki ekrana döner.'],
];
export const dugmeAciklamasi = (ad: string): string | null => OZEL[ad] ?? FIIL.find(([r]) => r.test(ad))?.[1] ?? null;
export function DugmeAciklamalari() {
  useEffect(() => {
    const isle = (dugmeler: Iterable<HTMLButtonElement>) => {
      for (const b of dugmeler) {
        const ad = (b.textContent ?? '').trim();
        if (!ad || b.dataset.aciklamaAd === ad || b.classList.contains('soru-isareti')) continue;
        b.dataset.aciklamaAd = ad; const a = dugmeAciklamasi(ad);
        if (!a) { if (b.dataset.aciklama) { b.removeAttribute('aria-label'); b.removeAttribute('aria-description'); if (b.dataset.aciklamaOto) { b.removeAttribute('title'); delete b.dataset.aciklamaOto; } } delete b.dataset.aciklama; continue; }
        b.dataset.aciklama = a; b.setAttribute('aria-label', ad); b.setAttribute('aria-description', a);
        if (!b.title || b.dataset.aciklamaOto) { b.title = a; b.dataset.aciklamaOto = '1'; }
      }
    };
    // Gözlemci değişiklikleri toplu verir; yalnız değişen bölgedeki düğmeler işlenir, ad görünen metinle aynı anda güncellenir.
    const g = new MutationObserver((kayitlar) => {
      const s = new Set<HTMLButtonElement>();
      for (const k of kayitlar) {
        const h = k.target instanceof Element ? k.target : k.target.parentElement; const d = h?.closest('button'); if (d) s.add(d);
        for (const n of Array.from(k.addedNodes)) if (n instanceof Element) { if (n instanceof HTMLButtonElement) s.add(n); n.querySelectorAll('button').forEach((x) => s.add(x)); }
      }
      if (s.size) isle(s);
    });
    isle(Array.from(document.querySelectorAll('button'))); g.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => g.disconnect();
  }, []);
  return null;
}
