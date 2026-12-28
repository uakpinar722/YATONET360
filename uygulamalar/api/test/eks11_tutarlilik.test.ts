// EKS-11 (CEO 19.12.2026), EKS3-T1 açık maddesi: konu sayfalarındaki bölüm rol listeleri (web, EKS-3) sunucunun okuma kuralıyla,
// menü erişim listeleri (menuKurgusu.ts KONU_ROLLERI) bölüm listeleriyle ve hızlı başvuru kartındaki rol menüleri gerçek menüyle tutarlıdır.
// Asıl yetki denetimi her uç noktada sunucudadır (YG-988); web listesi yalnız görünürlüktür. Bu test listelerin birbirinden kopmasını yakalar.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KONU_ROLLERI, lgmMenusu } from '../../web/src/menuKurgusu.js';
import { IC_ROLLER, rolMenusu } from '../araclar/kilavuz.js';
import { ortamKur, type Ortam } from './yardimci.js';

const oku = (f: string) => readFileSync(new URL(`../../web/src/${f}`, import.meta.url), 'utf8');

type Bolum = { sayfa: string; b: string; roller: string[] | null };
/** KonuSayfasi bölümlerini kaynaktan okur: { b: '…', el: <X />, roller: [...] | SABIT }. Rol kısaltmaları dosyadaki R nesnesi ve sabit listelerden çözülür. */
function bolumleriOku(f: string): Bolum[] {
  const s = oku(f);
  const ad: Record<string, string> = {};
  const r = s.match(/const R = \{([\s\S]*?)\} as const;/);
  if (r) for (const [, k, v] of r[1]!.matchAll(/(\w+): '([^']+)'/g)) ad[k!] = v!;
  const coz = (t: string): string[] => t.split(',').map((x) => x.trim()).filter(Boolean).flatMap((x) => (x.startsWith("'") ? [x.slice(1, -1)] : sabit[x] ?? (ad[x] ? [ad[x]!] : [`?${x}`])));
  const sabit: Record<string, string[]> = {};
  for (const [, k, l] of s.matchAll(/const (\w+) = \[([^\]]*)\];/g)) sabit[k!] = coz(l!);
  const l: Bolum[] = [];
  for (const m of s.matchAll(/<KonuSayfasi [^>]*?sayfa="(\w+)"[\s\S]*?\]\} \/>/g)) {
    for (const [, b, rol] of m[0].matchAll(/\{ b: '([^']+)', el: <[^>]*\/>(?:, roller: (\[[^\]]*\]|\w+))?/g)) {
      l.push({ sayfa: m[1]!, b: b!, roller: rol === undefined ? null : rol.startsWith('[') ? coz(rol.slice(1, -1)) : sabit[rol] ?? [`?${rol}`] });
    }
  }
  return l;
}
const BOLUMLER = [...bolumleriOku('Ticari.tsx'), ...bolumleriOku('TicariEkran.tsx')];
/** Konu sayfası → menü erişim listesi (menuKurgusu.ts). */
const SAYFA_KONU: Record<string, keyof typeof KONU_ROLLERI> = { ticgosterge: 'mali', ayarlar: 'ayarlar', bt: 'bt', hukuk: 'hukuk', yonetim: 'yonetim', ik: 'ik', paydas: 'paydas', tickapanis: 'tahsilat' };
/**
 * EKS-6: Muhasebe ve Finans Uzmanı bu bölümleri kendi dört sekmeli ekranında görür (MuhasebeFinans.tsx); Tahsilat ve Kapanış sayfası
 * menüsünde yoktur. Bu bölümlerde menü listesi dışındaki rol yalnız Muhasebe ve Finans Uzmanı olabilir.
 */
const MF_EKRANINDA = new Set(['Mali Erken Uyarılar', 'Faturasız İş Bildirimleri']);

describe('EKS-11: bölüm rol listeleri kaynaktan okunur ve menü erişimiyle uyumludur', () => {
  it('konu sayfalarının bölümleri ve rol listeleri okunur; bilinmeyen rol adı yok', () => {
    expect(BOLUMLER.length).toBeGreaterThan(90);
    expect(new Set(BOLUMLER.map((x) => x.sayfa))).toEqual(new Set(Object.keys(SAYFA_KONU)));
    const bilinmeyen = BOLUMLER.flatMap((x) => (x.roller ?? []).filter((r) => !IC_ROLLER.includes(r)).map((r) => `${x.b}: ${r}`));
    expect(bilinmeyen).toEqual([]);
  });

  it('bölümü gören her rol sayfayı açabilir; sayfayı açan her rol en az bir bölüm görür (boş sayfa yok)', () => {
    const disarida: string[] = []; const bos: string[] = [];
    for (const [sayfa, konu] of Object.entries(SAYFA_KONU)) {
      const erisim: readonly string[] = KONU_ROLLERI[konu];
      const l = BOLUMLER.filter((x) => x.sayfa === sayfa);
      for (const x of l) for (const r of x.roller ?? []) if (!erisim.includes(r) && !(MF_EKRANINDA.has(x.b) && r === 'Muhasebe ve Finans Uzmanı')) disarida.push(`${sayfa} · ${x.b}: ${r}`);
      for (const r of erisim) if (!l.some((x) => x.roller === null || x.roller.includes(r))) bos.push(`${sayfa}: ${r}`);
    }
    expect(disarida, 'bölüm rol listesindeki rol menü erişim listesinde (KONU_ROLLERI) yok').toEqual([]);
    expect(bos, 'menüden sayfayı açan rol hiçbir bölüm görmüyor').toEqual([]);
  });
});

// ── Sunucu ile karşılaştırma: her rol için bir deneme kullanıcısı ──
const KADRO = Object.fromEntries(IC_ROLLER.map((r, i) => [`e11r${i}`, r]));
const kim = (rol: string) => Object.entries(KADRO).find(([, r]) => r === rol)![0];
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_eks11', KADRO); }, 180_000);
afterAll(async () => { await o?.kapat(); });

const AY = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 7);
/**
 * Bölümün yüklenirken çağırdığı ilk okuma uç noktası (bileşen kaynağından; şablon alanları örnek değerle). Kayda özel uç noktası olan
 * (Müşteri Ana Kaydı: taraf numarası ister) bölüm bu karşılaştırmaya girmez.
 */
const UC: Record<string, string> = {
  'Göstergeler ve Bütçe Özeti': `/ticari/gostergeler?donem=${AY}`, 'Sigorta Mutabakat Raporları': '/mutabakat', 'Mali Hareketler': '/mali-hareket', 'Ön Muhasebe': '/on-muhasebe/hesaplar',
  'Aylık Mutabakat': `/on-muhasebe/mutabakat?donem=${AY}`, 'Atama Bekleyenler': '/ticari-atama', 'Sigorta Toplu Ödemesi': '/sigorta-toplu-odeme?sigortaci=', 'KDV İade Dosyaları': '/kdv-iade',
  '13 Haftalık Nakit Tahmini ve Sigortacı Kârlılığı': '/nakit-tahmini', 'Ön Muhasebe Raporları': `/on-muhasebe/kdv-ozeti?donem=${AY}`, 'YATONET 360 İşletme Giderleri': '/yatonet-giderleri',
  'Teslim Edilecek Fiş Asılları': '/masraf/asil-bekleyen', 'Bütçe Dönemi': `/butce/${AY.slice(0, 4)}`, 'Kurumsal Belgeler': '/kurum-belgesi', 'IBAN Teyidi': '/banka-hesabi/bekleyen',
  'Banka Hesapları': '/lgm-banka-hesaplari', 'Mali Parametreler': '/parametreler', 'Kartela Maliyetleri': '/kartela/maliyet?q=', 'Katalog Geliştirme Kuyruğu': '/katalog-gelistirme', 'Kartela Önerileri': '/kartela-onerileri', // FKL-K6
  'Resmî / Klas Onayı Etiketi': '/kartela/resmi-onay', 'Gösterge Ölçüm Kapsamı': '/personel-karne/olcum-kapsami', 'Yetki Matrisi': '/yetki-matrisi', 'Arayüz Metinleri (İngilizce)': '/arayuz-metni/yonetim',
  'Bölge Katsayıları': '/bolge-katsayisi', 'Görev Türü Eşikleri': '/gorev-esigi', 'Kartela İşçilik Normu ve Fire Oranı': '/kartela/norm?q=',
  'Güvenlik Alarmları': '/guvenlik', 'Problem ve Denetim Bulguları': '/problem-kayitlari', 'Erişim Envanteri': '/erisim-inceleme/envanter', 'Değişiklik Biletleri': '/degisiklik-biletleri',
  'Sistem Öz Denetimi': '/oz-denetim', 'Erişim Kapatma': '/erisim-kapatma', 'Gerçek Geri Yükleme Kaydı': '/yedekler', 'Yedek İşlemi Talebi': '/yedekler', 'E-posta Hesapları': '/eposta-hesabi', 'Entegrasyonlar': '/entegrasyon',
  'Sağlayıcı Bağlantıları': '/entegrasyon/saglayicilar', 'Santral Dahilileri': '/santral/dahililer', 'Entegrasyon Karantinası': '/entegrasyon/karantina', 'Toplu Veri Düzeltme': '/toplu-duzeltme',
  'Kesinti ve Platform Dışı İşlem': '/kesinti', 'Veri Profilleme': '/veri-profili/dosya', 'Sürüm ve Test Kayıtları': '/surum-hizmet', 'Sistem İzleme': '/sistem-izleme', 'Entegrasyon Envanteri': '/entegrasyon-envanteri',
  'Süreklilik Testleri ve Alt Ortam Verisi': '/sureklilik-ortam',
  'Kişisel Veri Envanteri': '/veri-envanteri', 'İç Denetim': '/ic-denetim', 'Kilit Roller': '/kilit-rol', 'İç Denetim Planı ve Bulgu Takibi': '/ic-denetim/ek', 'Resmî Gazete Taraması': '/resmi-gazete',
  'Sabit Hukuki Metinler': '/hukuki-metinler', 'Onay Gerekçe Metinleri': '/neden-metinleri', 'İç Denetim Örneklemi': '/ic-denetim/orneklem', 'Mevzuat Uyum Matrisi': '/uyum-matrisi',
  'Sözleşme Takibi': '/sozlesme-takip', 'Menfaat Bildirimleri': '/menfaat-bildirimleri', 'Yasal Ayıp ve Rücu Kayıtları': '/rapor/yasal-ayip',
  'CEO Yazışmaları': '/ceo-yazisma', 'Toplu Dışa Aktarma': '/disa-aktarim', 'Yönetim Panosu': '/yonetim-panosu', 'Aylık Yönetim Raporu': '/yonetim-raporu', 'Yönetim Raporu Ekleri': `/yonetim-ekleri?donem=${AY}`,
  'Rapor ve Gösterge Kataloğu': '/rapor-katalogu', 'Süre ve Sapma Analizi': `/analiz?bas=${AY}-01&son=${AY}-15`, 'Sigortacı Aylık Performans Raporları': '/sigorta-performans',
  'Satış Görüşmeleri': `/satis-gorusmeleri?donem=${AY}`, 'Yönetim Değerlendirmesi Girdi Seti': '/yonetim-degerlendirmesi', 'Kapasite Analizi': '/kapasite', 'Veri Kalitesi': '/veri-kalitesi',
  'Firma Kapsama Raporu': '/rapor/firma-kapsama',
  'İnsan Kaynakları Yönetimi': '/ik/personel', 'İdari İşler': '/idari-ana', 'Ücret Bandı ve Teklifleri': '/ucret-bandi', 'Demirbaş ve Cihazlar': '/varlik',
  'Kurumsal Müşteri Yetkilileri ve Onay Adresleri': '/kurumsal-kurumlar', 'Firma Poliçe Listesi': '/firma/police-listesi', 'Memnuniyet Görüşmeleri': '/anket-gorusme',
  'Kurumsal İletişim Talepleri': '/kurum-talebi', 'Gelen Talepler': '/gelen-talepler', 'Paydaş Kayıtları': '/paydaslar', 'Sigorta ve Panel': '/sigorta-panel', 'Yurt Dışı Yerel Firma Talepleri': '/firma/yurt-disi-talep',
  'Mali Erken Uyarılar': '/mali-erken-uyarilar', 'Faturasız İş Bildirimleri': '/faturasiz-is',
  'Karne Parametreleri': '/karne-parametre', // F5-M4: Sistem Ayarları bölümü
};
const KAYDA_OZEL = new Set(['Müşteri Ana Kaydı']);
/**
 * F5-M4 (CEO 27.12.2026): Sözleşme Şartları Sistem Ayarları sayfasının bölümüdür. Okuma ucu (/sozlesme-hedef-sureleri) her LGM rolüne açıktır, bölümün
 * rol listesi yazma kuralıdır (YG-147: Müşteri ve Paydaş Gelişim Uzmanı, Ticari İşler Direktörü); bu yüzden okuma karşılaştırmasına girmez.
 */
const YAZMA_KURALLI = new Set(['Sözleşme Şartları']);
/**
 * Uç noktası kişisel kısımla ortak olan bölüm: GET /kesinti her LGM kullanıcısına kendi geçici referanslarını döner (İdari Talebim, EKS-4);
 * yönetim kısmı yanıttaki yonetir bayrağıyla açılır. Bu bölümde açıklık, bayrağın değeridir.
 */
const BAYRAK: Record<string, (j: { yonetir?: boolean }) => boolean> = { 'Kesinti ve Platform Dışı İşlem': (j) => j.yonetir === true };
/** Kapalı sayılan yanıt: oturum yok, yetki yok veya "kayıt yok / erişim yok". */
const kapali = (k: number) => [401, 403, 404].includes(k);

describe('EKS-11: web bölüm rol listesi ile sunucu okuma kuralı', () => {
  it('her bölümün okuma uç noktası tanımlıdır', () => {
    const eksik = BOLUMLER.filter((x) => x.roller && !UC[x.b] && !KAYDA_OZEL.has(x.b) && !YAZMA_KURALLI.has(x.b)).map((x) => x.b);
    expect(eksik).toEqual([]);
  });

  it('bölümü gören rol için uç nokta açık, görmeyen rol için kapalıdır', async () => {
    const kirik: string[] = []; const gizli: string[] = [];
    for (const x of BOLUMLER.filter((y) => y.roller && UC[y.b])) {
      for (const rol of IC_ROLLER) {
        const y = await o.ist('GET', `/api${UC[x.b]}`, await o.gir(kim(rol))); const k = y.statusCode;
        const acik = !kapali(k) && (!BAYRAK[x.b] || BAYRAK[x.b]!(y.json()));
        if (x.roller!.includes(rol) && !acik) kirik.push(`${x.b} · ${rol} (${k})`);
        if (!x.roller!.includes(rol) && acik) gizli.push(`${x.b} · ${rol} (${k})`);
      }
    }
    expect(kirik, 'web bölümü gösteriyor ama sunucu kapalı (bölüm hata verir)').toEqual([]);
    expect(gizli, 'sunucu açık ama web bölümü gizliyor (liste eksik)').toEqual([]);
  }, 300_000);
});

describe('EKS-11: rol kartındaki menü gerçek menüyle aynıdır', () => {
  it('hızlı başvuru kartının sol menüsü ve İdari Talebim sayfaları, sunucudaki izin ve kademeyle kurulan menüyle aynıdır', async () => {
    const fark: string[] = [];
    for (const rol of IC_ROLLER) {
      const ben = (await o.ist('GET', '/api/ben', await o.gir(kim(rol)))).json() as { roller: { rol_adi: string; kademe: string }[]; izinler: string[] };
      const m = lgmMenusu({ roller: ben.roller, izinler: ben.izinler });
      const gercek = { ana: m.ana.map((x) => x.ad).sort(), idari: m.idari.map((x) => x.ad) };
      const kart = rolMenusu(rol);
      if (JSON.stringify(gercek) !== JSON.stringify({ ana: [...kart.ana].sort(), idari: kart.idari })) fark.push(`${rol}: ${JSON.stringify(gercek)} ≠ ${JSON.stringify(kart)}`);
    }
    expect(fark).toEqual([]);
  }, 120_000);
});
