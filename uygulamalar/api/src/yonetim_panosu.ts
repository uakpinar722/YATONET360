import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { zorunluFormlar } from './zorunlu_form.js';
import { gostergeleriHesapla } from './gosterge.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';

type Gosterge = { kod: string; ad: string; deger: number; birim: string; birimAdi: string; uyari: boolean; esik?: number; kirilim?: { et: string; n: number }[]; soru?: string };
/** Göstergenin sahibi olan birim (ORG-B1: birim yalnız direktörlüktür); Müdür ve Direktör kendi biriminin, GMY ve CEO tümünün göstergelerini görür. */
const BAGLI: Record<string, string[]> = {
  'Teknik ve Operasyon Direktörü': ['Teknik ve Operasyon Direktörlüğü'],
  'Ticari İşler Direktörü': ['Ticari İşler Direktörlüğü'],
  'Hukuk, Risk ve Uyum Direktörü': ['Hukuk, Risk ve Uyum Direktörlüğü'],
  'Strateji ve Paydaş İlişkileri Direktörü': ['Strateji ve Paydaş İlişkileri Direktörlüğü'],
};

/**
 * YG-758, YG-759: yönetim panosu sistemce üretilir; açık dosya, süre aşımı, bütçe sapması, bekleyen onay, eksik belge, kalite, yeniden işleme,
 * firma performansı, tahsilat ve garanti geri dönüşleri. Müdür kendi biriminin, Direktör bağlı birimlerinin, GMY ve CEO tümünün göstergelerini görür.
 */
export function yonetimPanosuYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });

  s.get('/yonetim-panosu', oturumlu, async (i, y) => {
    const roller = (await b.db.query(`SELECT r.rol_adi, r.kademe, r.rol_sahibi_birim FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.kullanici_gruplari = 'LGM İç Rolü'`, [i.oturum!.kullanici])).rows as { rol_adi: string; kademe: string; rol_sahibi_birim: string }[];
    // YG-1029: CEO Asistanı üst yönetim toplantıları için panoyu salt okunur ve tüm kapsamla görür; hedef giremez.
    const tum = roller.some((r) => r.rol_adi === 'CEO' || r.rol_adi === 'Genel Müdür Yardımcısı' || r.rol_adi === 'CEO Asistanı');
    const birimler = new Set<string>(); for (const r of roller) { if (r.kademe === 'Müdür') birimler.add(r.rol_sahibi_birim); for (const x of BAGLI[r.rol_adi] ?? []) birimler.add(x); }
    if (!tum && !birimler.size) return yok(y);
    const ust = roller.some((r) => r.rol_adi === 'CEO' || r.rol_adi === 'Genel Müdür Yardımcısı');
    return { kapsam: tum ? 'Tümü' : [...birimler], gostergeler: await panoGostergeleri(b.db, tum, birimler), cilt1: await gostergeleriHesapla(b.db, (x) => tum || birimler.has(x)), hedefGirer: ust, uretim: new Date().toISOString() };
  });
}

/** Pano göstergeleri; aylık CEO raporu da bunu kullanır. */
export async function panoGostergeleri(db: Pool, tum: boolean, birimler: Set<string> = new Set()): Promise<Gosterge[]> {
  const n = async (sql: string, p: unknown[] = []) => Number((await db.query(sql, p)).rows[0].n ?? 0);
    const gor = (birim: string) => tum || birimler.has(birim);
    const l: Gosterge[] = [];
    const ekle = async (kod: string, ad: string, birim: string, f: () => Promise<number>, br = 'adet', esik = 0) => { if (!gor(birim)) return; const d = await f(); l.push({ kod, ad, deger: d, birim: br, birimAdi: birim, uyari: d > esik }); };
    const OP = 'Teknik ve Operasyon Direktörlüğü'; // ORG-B1: Operasyon ve Teknik göstergelerinin sahibi birim
    await ekle('acik', 'Açık Dosya', OP, () => n(`SELECT count(*) n FROM dosya WHERE statu NOT IN ('Kapalı', 'Teknik Kapalı')`), 'adet', Number.MAX_SAFE_INTEGER);
    await ekle('kritik', 'Kritik ve Yüksek Öncelikli Açık Dosya', OP, () => n(`SELECT count(*) n FROM dosya WHERE statu NOT IN ('Kapalı', 'Teknik Kapalı') AND oncelik IN ('Kritik', 'Yüksek')`), 'adet', Number.MAX_SAFE_INTEGER);
    await ekle('sure', 'Süresi Aşılan Süreç Adımı', OP, () => n(`SELECT count(*) n FROM dosya_sure WHERE tamamlanma IS NULL AND bitis < now()`));
    await ekle('beklemede', 'Beklemede İşaretli Dosya', OP, () => n(`SELECT count(DISTINCT dosya_ref) n FROM beklemede_isareti WHERE kaldirilma_zamani IS NULL`), 'adet', Number.MAX_SAFE_INTEGER);
    await ekle('butce', 'Bütçe Sapması Uyarısı (Açık)', OP, () => n(`SELECT count(*) n FROM is_karti WHERE tur = 'Bütçe Erken Uyarısı' AND durum = 'Bekliyor'`));
    await ekle('onay', 'Süresi Geçmiş Bekleyen Onay', OP, () => n(`SELECT count(*) n FROM is_karti WHERE kategori = 'onay' AND durum = 'Bekliyor' AND son_zaman < now()`));
    if (gor('Hukuk, Risk ve Uyum Direktörlüğü')) {
      const acik = (await db.query(`SELECT kimlik FROM dosya WHERE statu NOT IN ('Kapalı', 'Teknik Kapalı') ORDER BY olusturma_zamani DESC LIMIT 200`)).rows;
      let eksik = 0; for (const d of acik) if ((await zorunluFormlar(db, d.kimlik)).some((f) => !f.var)) eksik++;
      l.push({ kod: 'eksik', ad: 'Zorunlu Formu Eksik Açık Dosya', deger: eksik, birim: 'adet', birimAdi: 'Hukuk, Risk ve Uyum Direktörlüğü', uyari: eksik > 0 });
    }
    await ekle('uygunsuzluk', 'Açık Uygunsuzluk', 'Hukuk, Risk ve Uyum Direktörlüğü', () => n(`SELECT count(*) n FROM uygunsuzluk WHERE statu NOT IN ('Kapalı', 'Geçersiz')`));
    await ekle('yeniden', 'Yeniden İşleme (Son 90 Gün Başarısız Test)', 'Hukuk, Risk ve Uyum Direktörlüğü', () => n(`SELECT count(*) n FROM test_kaydi WHERE sonuc = 'Başarısız' AND olusturma_zamani > now() - interval '90 days'`));
    await ekle('firma', 'Yakın İzlemedeki Firma', 'Strateji ve Paydaş İlişkileri Direktörlüğü', () => n(`SELECT count(*) n FROM kurulus WHERE risk_derecesi = 'Yakın İzleme'`));
    await ekle('tahsilat', 'Vadesi Geçmiş Alacak', 'Ticari İşler Direktörlüğü', () => n(`SELECT coalesce(sum(acik_eur), 0) n FROM musteri_faturasi WHERE durum IN ('Faturalandı', 'Kısmi Tahsil') AND vade < current_date`), 'EUR');
    // YG-1358: elle doldurulan belge en aza indirilir; son 30 günde sistemin ürettiği ve elle yüklenen belge sayısı ile elle yükleme oranı izlenir (hedef tanımlı olmadığından uyarı vermez).
    await ekle('sistem_belge', 'Sistemce Üretilen Belge (Son 30 Gün)', 'Hukuk, Risk ve Uyum Direktörlüğü', () => n(`SELECT count(*) n FROM belge WHERE kaynak_kanali = 'Sistem' AND olusturma_zamani > now() - interval '30 days'`), 'adet', Number.MAX_SAFE_INTEGER);
    await ekle('elle_belge', 'Elle Yüklenen Belge (Son 30 Gün)', 'Hukuk, Risk ve Uyum Direktörlüğü', () => n(`SELECT count(*) n FROM belge WHERE kaynak_kanali <> 'Sistem' AND olusturma_zamani > now() - interval '30 days'`), 'adet', Number.MAX_SAFE_INTEGER);
    await ekle('elle_oran', 'Elle Yükleme Oranı (Son 30 Gün)', 'Hukuk, Risk ve Uyum Direktörlüğü', () => n(`SELECT round(100.0 * count(*) FILTER (WHERE kaynak_kanali <> 'Sistem') / nullif(count(*), 0), 1) n FROM belge WHERE olusturma_zamani > now() - interval '30 days'`), '%', Number.MAX_SAFE_INTEGER);
    await ekle('garanti', 'Garanti Geri Dönüşü (Son 90 Gün)', OP, () => n(`SELECT count(*) n FROM garanti_sikayet WHERE olusturma_zamani > now() - interval '90 days'`));
    // Uyarı veren göstergelerde kırılım (ilk 3) ve konuşulacak soru.
    const KIRILIM: Record<string, string> = {
      sure: `SELECT tur et, count(*)::int n FROM dosya_sure WHERE tamamlanma IS NULL AND bitis < now() GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      onay: `SELECT coalesce((SELECT r.rol_adi FROM rol r WHERE r.kimlik = k.zincir[k.kademe + 1]), 'Bilinmeyen Makam') et, count(*)::int n FROM is_karti k WHERE k.kategori = 'onay' AND k.durum = 'Bekliyor' AND k.son_zaman < now() GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      butce: `SELECT baslik et, 1 n FROM is_karti WHERE tur = 'Bütçe Erken Uyarısı' AND durum = 'Bekliyor' ORDER BY olusturma_zamani LIMIT 3`,
      uygunsuzluk: `SELECT sinif et, count(*)::int n FROM uygunsuzluk WHERE statu NOT IN ('Kapalı', 'Geçersiz') GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      yeniden: `SELECT coalesce(test_grubu, 'Diğer') et, count(*)::int n FROM test_kaydi WHERE sonuc = 'Başarısız' AND olusturma_zamani > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      firma: `SELECT coalesce(il, 'İl Bilinmiyor') et, count(*)::int n FROM kurulus WHERE risk_derecesi = 'Yakın İzleme' GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      tahsilat: `SELECT coalesce(muhatap, 'Muhatap Belirtilmemiş') et, round(sum(acik_eur))::int n FROM musteri_faturasi WHERE durum IN ('Faturalandı', 'Kısmi Tahsil') AND vade < current_date GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
      garanti: `SELECT coalesce((SELECT k.ticari_unvan FROM kurulus k WHERE k.kimlik = g.kurulus_ref), 'Firma Belirtilmemiş') et, count(*)::int n FROM garanti_sikayet g WHERE g.olusturma_zamani > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 3`,
    };
    const SORU: Record<string, string> = {
      sure: 'Süresi aşılan adımlar en çok hangi süreçte birikiyor; hangi rol, hangi tarihe kadar kapatacak?',
      onay: 'Süresi geçen onaylar hangi makamda bekliyor; vekil veya öncelik düzenlemesi gerekiyor mu?',
      butce: 'Bütçe sapması uyarısı veren dosyalarda maliyet artışının nedeni ne; teklif revizyonu gerekiyor mu?',
      eksik: 'Zorunlu formu eksik dosyalarda eksik form hangi aşamada kalıyor; sorumlu kim?',
      uygunsuzluk: 'Açık uygunsuzlukların kapanış tarihleri gerçekçi mi; tekrarlayan kök neden var mı?',
      yeniden: 'Başarısız testler hangi test grubunda yoğunlaşıyor; firma veya yöntem kaynaklı mı?',
      firma: 'Yakın izlemedeki firmalar için gelişim görüşmesi veya erken denetim planlandı mı?',
      tahsilat: 'Vadesi geçen alacaklar için hatırlatma ve tahsilat adımları ne durumda; hukuki takip gerekiyor mu?',
      garanti: 'Garanti geri dönüşleri hangi firmada yoğunlaşıyor; kök neden ve düzeltici faaliyet açıldı mı?',
    };
    for (const g of l) {
      if (!g.uyari) continue;
      g.soru = SORU[g.kod]; g.esik = 0;
      const q = KIRILIM[g.kod]; if (q) { try { g.kirilim = (await db.query(q)).rows.map((r) => ({ et: String(r.et), n: Number(r.n) })); } catch { g.kirilim = []; } }
    }
    return l;
}
