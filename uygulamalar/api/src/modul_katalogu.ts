import type { FastifyInstance } from 'fastify';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { kullaniciIzinleri } from './yetki.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

/**
 * YG-1349: YATONET 360 ekran ve modül kataloğu (Cilt VIII §2.8). Modüller ayrı menü girişi değil, mevcut sayfaların içindeki bölümlerdir;
 * katalog her modülün kullanıcının hangi sayfasında ve hangi bölümünde bulunduğunu tek yerden verir. Görünürlük yalnız gezinme kolaylığıdır,
 * asıl yetki denetimi her uç noktada sunucudadır (YG-988).
 */
export interface ModulHedefi { sayfa: string; ad: string; bolum?: string; roller?: string[]; izin?: string }
export interface Modul { kod: string; ad: string; aciklama: string; hedefler: ModulHedefi[]; dosyaIci?: string[]; mobil?: boolean }

const TICARI = ['Ticari İşler Direktörü', 'Genel Müdür Yardımcısı', 'CEO'];
/** EKS-1 (CEO 19.12.2026): Duyuru Yayımla yalnız Müdür ve üstü kademeye açık (iletisim.ts UST_KADEME); rol adlarıyla. */
const DUYURU_YAYIMLAYAN = ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü', 'Teknik Müdür'];
const MF = ['Muhasebe ve Finans Uzmanı']; // EKS-6 (CEO 19.12.2026): MF Uzmanının dört sekmeli ekranı
const TEKLIF_IZLEME = ['CEO', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü'];

export const MODUL_KATALOGU: Modul[] = [
  { kod: 'M01', ad: 'Ana Sayfa', aciklama: 'Günün işleri, onay bekleyenler, süre uyarıları ve bildirim özeti.', hedefler: [{ sayfa: 'ana', ad: 'Bugün' }] },
  { kod: 'M02', ad: 'İhbar ve Dosya', aciklama: 'İhbar kaydı, açılış kararı, dosya ekibi, durum geçmişi ve dosya belgeleri.', hedefler: [{ sayfa: 'dosya', ad: 'Dosyalar' }, { sayfa: 'nobet', ad: 'Nöbet ve Acil' }] }, // EKS-1: Nöbet ve Acil tek sayfa
  { kod: 'M03', ad: 'Keşif', aciklama: 'Keşif planı, bulgular, yönlendirmeli fotoğraf ve hasar bölgeleri.', hedefler: [{ sayfa: 'dosya', ad: 'Dosyalar' }], dosyaIci: ['Keşif', 'Bulgular', 'Yönlendirmeli Fotoğraf'] },
  { kod: 'M04', ad: 'Fiyat Teklifi', aciklama: 'Firma fiyat teklifleri, karşılaştırma, kartela kalemleri ve teklif statü geçişleri.', hedefler: [{ sayfa: 'dosya', ad: 'Dosyalar' }, { sayfa: 'mfteklif', ad: 'Teklif ve Proforma', roller: MF }, { sayfa: 'teklifperf', ad: 'Teklif Performansı', roller: TEKLIF_IZLEME }] /* EKS-4: Teklif Statü Geçişleri bu sayfanın bölümü */, dosyaIci: ['Fiyat Teklifleri', 'Firma Fiyat Teklifi'] },
  { kod: 'M05', ad: 'Onay', aciklama: 'Onay makamına gelen işler, koşullu onay ve onay geçmişi.', hedefler: [{ sayfa: 'ana', ad: 'Bugün', bolum: 'Sıradaki İşlerim' }, { sayfa: 'eskalasyon', ad: 'Beklemede Eskalasyonları', roller: ['CEO', 'Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü'] }], dosyaIci: ['Koşullu Onay'] },
  { kod: 'M06', ad: 'İş Emri ve Firma Portalı', aciklama: 'İş emri, onarım alanı teslimi, hakediş ve iş birliği firmasının portal kayıtları.', hedefler: [{ sayfa: 'dosya', ad: 'Dosyalar' }], dosyaIci: ['Onarım Alanı Teslimi ve İşe Başlama (FR-ONR-002)', 'Hakedişler'] },
  { kod: 'M07', ad: 'Mobil Saha', aciklama: 'Sahada fotoğraf, kontrol noktası, çevrimdışı kayıt ve konum; YATONET 360 mobil uygulamasından kullanılır.', hedefler: [], mobil: true },
  { kod: 'M08', ad: 'Kalite Test ve Kabul', aciklama: 'Kalite planı, kontrol listeleri, deniz denemesi ve kabul kararı.', hedefler: [{ sayfa: 'dosya', ad: 'Dosyalar' }], dosyaIci: ['Kalite Planı', 'Kontrol Listeleri', 'Deniz Denemesi ve Kaptan'] },
  { kod: 'M09', ad: 'Fatura ve Tahsilat', aciklama: 'Proforma, fatura, tahsilat vadesi ve kapanış.', hedefler: [{ sayfa: 'tickapanis', ad: 'Tahsilat ve Kapanış', roller: TICARI }, { sayfa: 'mftahsilat', ad: 'Tahsilat ve Mutabakat', roller: MF }, { sayfa: 'dosya', ad: 'Dosyalar' }], dosyaIci: ['Ödeme ve Fatura', 'Proforma ve Faturalar'] },
  { kod: 'M10', ad: 'Firma Sicili ve Harita', aciklama: 'İş birliği firmaları, branş yetkinliği, saha doğrulama ve firma haritası.', hedefler: [{ sayfa: 'sicil', ad: 'Firma Sicili', izin: 'firma.kayit' }, { sayfa: 'idari', ad: 'Kurumsal Hizmetler', bolum: 'Firma Haritası' }] },
  { kod: 'M11', ad: 'Toplantılar', aciklama: 'Toplantı daveti, katılımcılar, kararlar ve tutanak.', hedefler: [{ sayfa: 'toplanti', ad: 'Toplantılar' }] },
  { kod: 'M12', ad: 'Akademi ve Karne', aciklama: 'Eğitimler, sertifikalar, personel karnesi ve gösterge ölçüm kapsamı.', hedefler: [{ sayfa: 'egitim', ad: 'Eğitim ve Akademi' }, { sayfa: 'simulasyon', ad: 'Simülasyon' }, { sayfa: 'idari', ad: 'Kurumsal Hizmetler', bolum: 'Karnem' }] },
  { kod: 'M13', ad: 'Masraf', aciklama: 'Masraf fişi, günlük harcırah ve masraf belge kontrolü.', hedefler: [{ sayfa: 'idari', ad: 'İdari Hizmet Talepleri', bolum: 'Masraf Fişi' }, { sayfa: 'mfodeme', ad: 'Ödeme Hazırlığı', bolum: 'Masraf Belge Kontrolü', roller: MF }] },
  { kod: 'M14', ad: 'İzin', aciklama: 'İzin talebi, bölünmüş izin ve bakiye kontrolü.', hedefler: [{ sayfa: 'idari', ad: 'İdari Hizmet Talepleri', bolum: 'İzin Talebi' }] },
  { kod: 'M15', ad: 'Duyurular', aciklama: 'Kurum içi duyuru yayımlama ve okuma onayı.', hedefler: [{ sayfa: 'duyuru', ad: 'Duyuru Yayımla', roller: DUYURU_YAYIMLAYAN }] }, // EKS-1: yalnız yayımlama yetkisi olan kademe
  { kod: 'M16', ad: 'Raporlar ve Yönetim', aciklama: 'Yönetim panosu, rapor ve gösterge kataloğu, göstergeler ve bütçe.', hedefler: [{ sayfa: 'ticgosterge', ad: 'Göstergeler ve Bütçe', roller: TICARI }, { sayfa: 'idari', ad: 'Kurumsal Hizmetler', bolum: 'Yönetim Panosu' }, { sayfa: 'idari', ad: 'Kurumsal Hizmetler', bolum: 'Rapor ve Gösterge Kataloğu' }] },
];

/** Kullanıcının rol ve izinlerine göre her modülün açılabilir hedeflerini süzer; hiç hedefi kalmayan ekran modülü erişimsiz döner. */
export function kullaniciKatalogu(roller: string[], izinler: string[]) {
  return MODUL_KATALOGU.map((m) => {
    const hedefler = m.hedefler.filter((h) => (!h.roller || h.roller.some((r) => roller.includes(r))) && (!h.izin || izinler.includes(h.izin))).map(({ sayfa, ad, bolum }) => ({ sayfa, ad, bolum: bolum ?? null }));
    return { kod: m.kod, ad: m.ad, aciklama: m.aciklama, hedefler, dosyaIci: m.dosyaIci ?? [], mobil: Boolean(m.mobil), erisim: hedefler.length > 0 || Boolean(m.mobil) };
  });
}

export function modulKataloguYollari(s: FastifyInstance, b: Baglam) {
  s.get('/modul-katalogu', { preHandler: tamOturumGerekli(b) }, async (i, y) => {
    const o = i.oturum!;
    if (o.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Modül kataloğu LGM iç rolleri içindir.' });
    const roller = (await b.db.query(`SELECT DISTINCT x.rol_adi FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif'`, [o.kullanici])).rows.map((r) => r.rol_adi as string);
    return { moduller: kullaniciKatalogu(roller, await kullaniciIzinleri(b.db, o.kullanici)) };
  });
}
