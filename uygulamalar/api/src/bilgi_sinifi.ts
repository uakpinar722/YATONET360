import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { saklamaKapsami } from './saklama_kapsami.js';

export type BilgiSinifi = 'Kamuya Açık' | 'Kurumsal' | 'Gizli' | 'Kritik';
export const SINIFLAR: BilgiSinifi[] = ['Kamuya Açık', 'Kurumsal', 'Gizli', 'Kritik'];

/**
 * YG-1176, TN-29 (CEO 30.11.2026, öneri kabul): bilgi sınıfı gösterim, indirme, paylaşım, günlükleme, şifreleme, yedek ve imha davranışını tek tablodan belirler.
 * Üçüncü Taraf ayrı sınıf değildir; kaynağı gösteren işarettir (belge.kaynak_kanali). Kurallar belge, paylaşım, yedek ve imha modüllerinde bu tablodan okunur.
 */
export const POLITIKA: Record<BilgiSinifi, { gosterim: string; indirme: string; paylasimGun: number; paylasimIzni: ('Görüntüle' | 'İndir')[]; gunluk: string; sifreleme: string; yedek: string; imha: string }> = {
  'Kamuya Açık': {
    gosterim: 'Herkese açık; dış kullanıcı görür.', indirme: 'Erişimi olan herkes indirir.', paylasimGun: 30, paylasimIzni: ['Görüntüle', 'İndir'],
    gunluk: 'İndirme denetim izine yazılır.', sifreleme: 'Sunucu diski ve iletim (TLS) şifrelemesi.', yedek: 'Şifreli yedek (AES-256-GCM).', imha: 'Saklama grubunun süresi sonunda listeyle imha.',
  },
  Kurumsal: {
    gosterim: 'Yalnız LGM personeli görür; dış kullanıcıya kapalı.', indirme: 'Yalnız LGM personeli indirir.', paylasimGun: 30, paylasimIzni: ['Görüntüle', 'İndir'],
    gunluk: 'İndirme denetim izine yazılır.', sifreleme: 'Sunucu diski ve iletim (TLS) şifrelemesi.', yedek: 'Şifreli yedek (AES-256-GCM).', imha: 'Saklama grubunun süresi sonunda listeyle imha.',
  },
  Gizli: {
    gosterim: 'Dosya tarafları ve yetkili roller görür; hassas özgün dış kullanıcıya gösterilmez.', indirme: 'Yetkili roller ve dosya tarafları indirir.', paylasimGun: 30, paylasimIzni: ['Görüntüle', 'İndir'],
    gunluk: 'Görüntüleme ve indirme izine sınıfıyla yazılır.', sifreleme: 'Sunucu diski ve iletim (TLS) şifrelemesi.', yedek: 'Şifreli yedek (AES-256-GCM).', imha: 'Saklama süresi sonunda listeyle imha; dosya içeriği fiziksel silinir.',
  },
  Kritik: {
    gosterim: 'Yalnız erişim grubundaki kişiler görür.', indirme: 'Yalnız erişim grubu indirir.', paylasimGun: 0, paylasimIzni: [],
    gunluk: 'Görüntüleme ve indirme izine sınıfıyla yazılır.', sifreleme: 'Dosya içeriği uygulama düzeyinde ayrıca şifrelenir (AES-256-GCM, ayrı anahtar).', yedek: 'Yedekte de şifreli içerik olarak tutulur (çift katman).', imha: 'Saklama süresi sonunda listeyle imha; şifreli içerik fiziksel silinir.',
  },
};

/** Bağlantıyla paylaşım kuralı: sınıfın izin verdiği gün ve izin. Kritik belge bağlantıyla paylaşılmaz. */
export function paylasimHatasi(sinif: string, gun: number, izin: string): string | null {
  const p = POLITIKA[sinif as BilgiSinifi] ?? POLITIKA.Gizli;
  if (!p.paylasimGun) return 'Güvenliğiniz için Kritik belgeler bağlantıyla paylaşılmıyor.';
  if (gun > p.paylasimGun) return `${sinif} sınıfındaki belge en çok ${p.paylasimGun} gün paylaşılabilir.`;
  if (!p.paylasimIzni.includes(izin as 'İndir')) return `${sinif} sınıfındaki belge için "${izin}" izni verilemez.`;
  return null;
}

/** Saklama grubuna göre kayıt türünün varsayılan sınıfı: ihlal, sağlık ve özel nitelikli kayıtlar Kritik; kişisel veri taşıyan kayıtlar Gizli; tanım verisi Kurumsal. */
const KRITIK_GRUP = new Set(['IHL-10']);
const KRITIK_TABLO = /^(saglik_|is_kazasi|veri_ihlali|disiplin|adli_|kimlik_belgesi)/;
export function kayitSinifi(tablo: string, grup: string | null, dayanak: string): BilgiSinifi {
  if (KRITIK_TABLO.test(tablo) || (grup && KRITIK_GRUP.has(grup))) return 'Kritik';
  if (dayanak === 'Tanım Verisi') return 'Kurumsal';
  return 'Gizli'; // YG-1177: kişisel veri taşıyan kayıt varsayılan Gizli; hiçbir kayıt türü kendiliğinden Kamuya Açık olmaz.
}

export async function kayitSiniflari(db: Pool) {
  return (await saklamaKapsami(db)).map((k) => ({ tablo: k.tablo, grup: k.grup, dayanak: k.dayanak, sinif: k.dayanak === 'Belge Türüne Göre' ? 'Belgenin sınıfı' : kayitSinifi(k.tablo, k.grup, k.dayanak) }));
}

export function bilgiSinifiYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  s.get('/bilgi-sinifi/politika', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return yok(y);
    const k = await kayitSiniflari(b.db);
    const sayim = Object.fromEntries(SINIFLAR.map((x) => [x, k.filter((r) => r.sinif === x).length]));
    return { politika: SINIFLAR.map((x) => ({ sinif: x, ...POLITIKA[x] })), kayitlar: k, sayim };
  });
}
