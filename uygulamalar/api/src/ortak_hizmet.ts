import type { FastifyInstance, RouteOptions } from 'fastify';
import { ARAMA_SUZGECI, aramaYoluMu } from './arama_suzgeci.js';

type Sinif = 'Kurumsal' | 'Gizli' | 'Kritik';
export interface OrtakHizmet { hizmet: 'Arama' | 'Rapor'; amac: string; sinif: Sinif }

const A = (amac: string, sinif: Sinif): OrtakHizmet => ({ hizmet: 'Arama', amac, sinif });
const R = (amac: string, sinif: Sinif): OrtakHizmet => ({ hizmet: 'Rapor', amac, sinif });

/**
 * YG-1142: ortak arama ve rapor hizmetlerinin sözleşmesi. Her yol amacını ve döndürdüğü verinin bilgi sınıfını bildirir; kullanıcı ve
 * dosya doğrulaması yolun kendi erişim denetimindedir (arama için ARAMA_SUZGECI). Her çağrı görüntüleme izine hizmet, amaç ve sınıfla yazılır.
 * Bu listede olmayan bir arama veya rapor yolu eklenirse sunucu açılmaz.
 */
export const ORTAK_HIZMET: Record<string, OrtakHizmet> = {
  '/ara': A('Dosya, yat ve firma bulma', 'Gizli'),
  '/yat/ara': A('İhbar kaydında yat eşleştirme', 'Gizli'),
  '/taraf/ara': A('İhbar kaydında taraf eşleştirme', 'Gizli'),
  '/yat/marka': A('Yat marka seçimi', 'Kurumsal'),
  '/yat/model': A('Yat model seçimi', 'Kurumsal'),
  '/birlestirme/ara': A('Mükerrer kayıt birleştirme', 'Gizli'),
  '/portal/ara': A('Kullanıcının kendi dosyalarını bulma', 'Gizli'),
  '/sigorta/ara': A('Sigorta kullanıcısının dosyalarını bulma', 'Gizli'),
  '/kartela/ara': A('İşlem kalemi seçimi', 'Kurumsal'),
  '/yer/ara': A('Seyahat ve özel araç formunda yer seçimi', 'Kurumsal'),
  '/firma-portal/ara': A('Kuruma verilen iş emirlerini bulma', 'Gizli'),
  '/tedarikci-portal/ara': A('Kuruma verilen siparişleri bulma', 'Gizli'),
  '/denetim/arama': A('İşlem izi incelemesi', 'Kritik'),
  '/kvkk-basvuru/:id/arama': A('KVKK başvurusu kapsamında kişisel veri tespiti', 'Kritik'),
  '/kurum-talebi/taraf/ara': A('Kurumsal talep kararında kurumsal müşteri seçimi', 'Gizli'),
  '/kurumsal-kurum/ara': A('Kurumsal müşteri tanımında taraf seçimi', 'Gizli'),
  '/dosya/:id/malik/taraf/ara': A('Yat maliki kaydında taraf seçimi', 'Gizli'),
  '/yat/:id/sahip-devri/taraf/ara': A('Sahip devrinde yeni sahip seçimi', 'Gizli'),
  '/firma/:id/cikar-taraf/ara': A('Firma sicilinde çıkar çatışması tarafı seçimi', 'Gizli'),
  '/taraf-risk-olayi/ara': A('Yaptırım taraması ve risk olayında taraf seçimi', 'Gizli'),
  '/taraf-kdv-istisna/ara': A('KDV istisna yazısında taraf seçimi', 'Gizli'),
  '/dosya/:id/birlestir/ara': A('Mükerrer dosya birleştirmede ana dosya seçimi', 'Gizli'),
  '/ceo-raporu/belge': R('CEO dönem raporu', 'Gizli'),
  '/masraf/ceo-raporu': R('CEO masraf raporu', 'Gizli'),
  '/yonetim-raporu': R('Yönetim raporu', 'Gizli'),
  '/yonetim-raporu/belge': R('Yönetim raporu belgesi', 'Gizli'),
  '/dosya/:id/rapor-onerileri': R('Teknik rapor hazırlığı', 'Gizli'),
  '/dosya/:id/teknik-rapor': R('Dosya teknik raporu', 'Gizli'),
  '/dosya/:id/yontem-raporu': R('Dosya yöntem raporu', 'Gizli'),
  '/firma-portal/is-emri/:id/teknik-rapor': R('İş emri teknik raporu', 'Gizli'),
  '/firma-portal/is-emri/:id/yontem-raporu': R('İş emri yöntem raporu', 'Gizli'),
  '/portal/dosya/:id/ilerleme-raporu': R('Dosya ilerleme raporu (müşteri)', 'Gizli'),
  '/sigorta/dosya/:id/ilerleme-raporu': R('Dosya ilerleme raporu (sigorta)', 'Gizli'),
  '/sigorta/rapor/:id': R('Sigorta dosya raporu', 'Gizli'),
  '/kurumsal/rapor/:id': R('Kurumsal müşteri aylık raporu', 'Gizli'),
  '/kurumsal/rapor/:id/belge': R('Kurumsal müşteri aylık rapor belgesi', 'Gizli'),
  '/kurumsal-rapor/:id/belge': R('Kurumsal müşteri aylık rapor belgesi', 'Gizli'),
  '/rapor-katalogu': R('Rapor tanımlarının yönetimi', 'Kurumsal'),
  '/raporlarim': R('Kullanıcıya dağıtılan raporlar', 'Kurumsal'),
  '/rapor/firma-kapsama': R('Firma ağı kapsama raporu', 'Kurumsal'),
  '/rapor/gorev-ayriligi': R('Görev ayrılığı denetimi', 'Gizli'),
  '/rapor/yasal-ayip': R('Yasal ayıp süreleri raporu', 'Gizli'),
  '/rapor/yasal-ayip.csv': R('Yasal ayıp süreleri raporu (dosya)', 'Gizli'),
};

export const raporYoluMu = (url: string, yontem: string | string[]) => [yontem].flat().includes('GET') && /rapor/.test(url);
const yol = (url: string) => url.replace(/^\/api/, '');

/** YG-1142: çağrının yol kalıbına göre hizmet sözleşmesi (yoksa undefined). */
export const ortakHizmet = (url: string | undefined): OrtakHizmet | undefined => url ? ORTAK_HIZMET[yol(url)] : undefined;

export function ortakHizmetKancasi(s: FastifyInstance) {
  s.addHook('onRoute', (r: RouteOptions) => {
    const u = yol(r.url ?? '');
    if ((aramaYoluMu(u) || raporYoluMu(u, r.method)) && !ORTAK_HIZMET[u]) throw new Error(`Ortak hizmet yolu amaç ve veri sınıfı tanımlanmadan eklenemez: ${u}`);
    if (ORTAK_HIZMET[u]?.hizmet === 'Arama' && !ARAMA_SUZGECI[u]) throw new Error(`Arama yolu erişim süzgeci tanımlanmadan eklenemez: ${u}`);
  });
}
