import { zorunluFormlar } from './zorunlu_form.js';
import { KL_SONUC, klSonuc } from './kontrol_listesi.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { izYaz } from './denetim.js';
import { dosyaErisimi, statuYaz } from './dosya.js';
import { dilKod, rolId, ONCELIK_SIRA, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartKapat, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { garantiKarneIsle } from './karne.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { onayTalebiAc } from './onay.js';
import { altNumara, saatBul, sureBitir, sureKur, talepNumarasi, sureleriBirlestir } from './sure.js';
import { UUID } from './yat.js';
import { izinGerekli, izinKapsamda, kullaniciIzinleri } from './yetki.js';
import { aramaKelimesi } from './taraf_secim.js';
import { birKez, bildir } from './bildirim.js';
import { sigortaAdresiBekleniyor, sigortayaHazirla } from './sigorta_gonderim.js';
import { metinGetir, tutar } from './metin.js';
import { rolSahipleri, rolSahibiMi, zinciriDuzelt } from './makam.js';
import { SIMDI, dosyaAlanYaz, dosyaOlustur, dosyaTeslimTarihiYaz, dosyaYenidenAcildi, dosyaTaraflariniKopyala, statuGecmisiEkle, acikKonuKayitEkle, esit, acikKonuEkleSaha } from './dosya_arayuz.js';
import { onayTalebiGuncelle } from './onay_arayuz.js';
import { dosyaPaylasimlariniIptalEt } from './belge_arayuz.js';
import { talepKayitGuncelle } from './ihbar_arayuz.js';
import { kokNedenAnaliziKayitEkle } from './kalite_arayuz.js';
import { hakedisMahsubuKayitEkle } from './odeme_arayuz.js';
import { gonderimGuncelleDurum } from './bildirim_arayuz.js';
import { talepKopyala } from './ihbar_arayuz.js';
import { ETKIN_ROL_ATAMASI, onizlemeHesabiMi } from './etkin_rol.js';

const ONEM_ONCELIK: Record<string, string> = { Kritik: 'Kritik', Yüksek: 'Yüksek', Orta: 'Normal', Düşük: 'Planlı', Gözlem: 'Planlı' };
const BAGLAMSIZ = /^(sağ|sol|ön|arka|sancak|iskele|baş|kıç|üst|alt)(\s+taraf(ı|ta)?)?$/i;
const KANIT_ZORUNLU = ['Bölge – Geniş Plan', 'Bölge – Yakın Plan (Ölçekli)'];
const GENEL_KALEMLER = ['Genel – Baş', 'Genel – Kıç', 'Genel – Sancak', 'Genel – İskele', 'Genel – Güverte', 'Kimlik – Yat Adı'];

/** Teknik kapılar: kapanış kontrolü YG-078'i, açık konuları ve keşfi denetler. Mali kapılar ilgili modülden eklenir (YG-067). */
/**
 * YG-135, YG-613, DNT-29, S7: kontrol listesinin onayı (hazırlayan dışındaki kişi). Hata varsa [kod, ileti] döner. Uç (POST /kontrol-listesi/:id/tamamla) ve
 * F4 teknik kabul onayı (teknik_kabul.ts) aynı kuralı kullanır.
 */
export async function kontrolListesiTamamla(db: Baglam['db'] | PoolClient, id: string, kullanici: string, eksikler?: string, nihaiKabul = false): Promise<[number, string] | null> {
  const k = (await db.query(`SELECT dosya_ref, hazirlayan_ref, statu FROM kontrol_listesi_kaydi WHERE kimlik = $1`, [id])).rows[0];
  if (!k) return [404, 'Kayıt bulunamadı veya erişim yetkiniz yok.'];
  if (k.statu === 'İptal') return [409, 'Kontrol listesi iptal edilmiştir.']; // S7
  // SDL-K5: riskli olmayan dosyada Teknik Uzmanın teknik kabulü nihai kabuldür; liste hazırlayanın kabulüyle tamamlanır (nihaiKabul).
  if (k.hazirlayan_ref === kullanici && !nihaiKabul) return [403, 'Onayın hazırlayan dışında bir kişi tarafından verilmesini rica ederiz.'];
  const m = (await db.query(`SELECT sonuc FROM kontrol_listesi_maddesi WHERE kayit_ref = $1`, [id])).rows;
  if (m.some((x) => !x.sonuc)) return [409, 'Tüm maddeleri yanıtlayınız.'];
  if (m.some((x) => x.sonuc === 'Hayır') && !eksikler?.trim()) return [400, 'Hayır yanıtlı madde varken eksikler alanı zorunludur.'];
  // YG-613: hazırlayan dışındaki onaylayan, kanıtlı maddelerin kanıtını kontrol etmiş olarak kayda geçer.
  if ((await db.query(`SELECT 1 FROM kontrol_listesi_maddesi WHERE kayit_ref = $1 AND sonuc = 'Evet' AND (kanit_tanimi IS NOT NULL OR kritik) AND kanit_belge_ref IS NULL LIMIT 1`, [id])).rowCount) return [409, 'Kanıtı eksik Evet yanıtlı madde var.'];
  await db.query(`UPDATE kontrol_listesi_maddesi SET kanit_kontrol_eden_ref = $2, kanit_kontrol_zamani = now() WHERE kayit_ref = $1 AND kanit_belge_ref IS NOT NULL`, [id, kullanici]);
  // DNT-29: tamamlanmış liste yeniden onaylanmaz; onaylayan ezilmez.
  if (!(await db.query(`UPDATE kontrol_listesi_kaydi SET statu = 'Tamamlandı', eksikler = $2, onaylayan_ref = $3, onay_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak'`, [id, eksikler?.trim() || null, kullanici])).rowCount) return [409, 'Kontrol listesi onaylanmış veya iptal edilmiştir.']; // S7: iptal edilen liste onaylanmaz
  return null;
}

export async function kapanisEksikleri(db: PoolClient | Baglam['db'], d: { kimlik: string; dosya_niteligi?: string; kapanma_nedeni?: string | null }, neden: string | null) {
  const l: string[] = [];
  if ((await db.query(`SELECT 1 FROM acik_konu WHERE dosya_ref = $1 AND statu NOT IN ('Kapalı', 'Geçersiz') LIMIT 1`, [d.kimlik])).rowCount) l.push('Açık Görev');
  if ((await db.query(`SELECT 1 FROM beklemede_isareti WHERE dosya_ref = $1 AND kaldirilma_zamani IS NULL LIMIT 1`, [d.kimlik])).rowCount) l.push('Beklemede işareti açık');
  // YG-1465: dışa verilen sözden doğan görev kapanmadan dosya kapanmaz.
  // DGV-1 (CEO 24.12.2026): kaynak işi gerçekleşmiş görev önce kendiliğinden kapanır; kalan görevlerin adları yazılır (teknik kapanış ekranında listelenir, sahibi veya Dosya Sorumlusu kapatır).
  await (await import('./ihbar.js')).doganGorevEsitle(db, d.kimlik);
  const dogan = (await db.query(`SELECT baslik FROM is_karti WHERE tur = 'Doğan Görev' AND nesne_kimligi = $1::text AND durum IN ('Bekliyor', 'İade Edildi') ORDER BY olusturma_zamani`, [d.kimlik])).rows.map((r) => String(r.baslik).replace(/^LGM-\d{4}-\d{2}-\d{4} · /, ''));
  if (dogan.length) l.push(`Açık Doğan Görev (${[...new Set(dogan)].join(', ')})`); // madde biçimi sözleşmedir (DGV-1); ne yapılacağı kapanış hatasında yazılır (TST-03)
  if ((await db.query(`SELECT 1 FROM tedarik_siparisi WHERE dosya_ref = $1 AND statu IN ('Onay Bekliyor', 'Verildi', 'Kısmi Teslim') LIMIT 1`, [d.kimlik])).rowCount) l.push('Açık Tedarik Siparişi'); // YG-416
  // KOD-1 (CEO 26.12.2026): Teklif kapısındaki gibi keşif, Teknik Uzmanın tamamlanmış keşif kaydıyla VEYA ortak onaylı keşif paketiyle tamamlanmış sayılır.
  if (neden === 'Tamamlandı' && !(await db.query(`SELECT 1 FROM kesif WHERE dosya_ref = $1 AND durum = 'Tamamlandı' UNION ALL SELECT 1 FROM kesif_paketi WHERE dosya_ref = $1 AND durum = 'Onaylandı' LIMIT 1`, [d.kimlik])).rowCount) l.push('Teknik Eksik');
  if (neden === 'Tamamlandı' && (await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') LIMIT 1`, [d.kimlik])).rowCount && !(await db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [d.kimlik])).rowCount) l.push('Kabul Bekliyor'); // YG-148
  // YG-079: tam ziyada üzerinde iş yapılmış yat teslim adımıyla bırakılır; teslim kaydı olmadan dosya kapanmaz.
  if ((neden === 'Tam Ziya' || neden === 'Hükmi Tam Ziya') && (await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND statu <> 'İptal' LIMIT 1`, [d.kimlik])).rowCount && !(await db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [d.kimlik])).rowCount) l.push('Tam Ziya Teslimi Bekliyor');
  return l;
}

// YG-1416: 5.000,00 EUR üstü kapsam kararı Teknik Müdür onaylayınca yazılır; ret veya iadede bekleyen karar düşer.
kapanisKaydet('Garanti Kapsam Onayı', async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return;
  const s = (await c.query(`SELECT dosya_ref, onay_bekleyen_karar, onay_bekleyen_maliyet FROM garanti_sikayet WHERE kimlik = $1::uuid`, [k.nesne_kimligi])).rows[0];
  if (!s?.onay_bekleyen_karar) return;
  if (karar === 'Onayla') {
    await c.query(`UPDATE garanti_sikayet SET karar = onay_bekleyen_karar, duzeltme_maliyeti = onay_bekleyen_maliyet, karar_veren_ref = $2, statu = 'Karar', karar_zamani = coalesce(karar_zamani, now()), yanit_zamani = coalesce(yanit_zamani, now()), onay_bekleyen_karar = NULL, onay_bekleyen_maliyet = NULL WHERE kimlik = $1::uuid`, [k.nesne_kimligi, yapan]);
    if (s.onay_bekleyen_karar === 'Garanti') await garantiKarneIsle(c, s.dosya_ref); // Ek I §7.5
  } else await c.query(`UPDATE garanti_sikayet SET statu = 'Açık', onay_bekleyen_karar = NULL, onay_bekleyen_maliyet = NULL WHERE kimlik = $1::uuid`, [k.nesne_kimligi]);
});

// YG-1699 (A52-S3): vekilin kendi hazırladığı şikâyet sonucu Direktör onayıyla yazılır.
kapanisKaydet('Şikâyet Sonuç Kararı', async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return;
  if (karar === 'Onayla') await c.query(`UPDATE garanti_sikayet SET sikayet_sonucu = onay_bekleyen_karar, karar_veren_ref = $2, statu = 'Karar', karar_zamani = coalesce(karar_zamani, now()), onay_bekleyen_karar = NULL WHERE kimlik = $1::uuid AND onay_bekleyen_karar IS NOT NULL`, [k.nesne_kimligi, yapan]);
  else await c.query(`UPDATE garanti_sikayet SET statu = 'Açık', onay_bekleyen_karar = NULL WHERE kimlik = $1::uuid`, [k.nesne_kimligi]);
});

kapanisKaydet('İyi Niyet Kararı', async (c, k, karar, yapan) => {
  if (!['Onayla', 'Reddet', 'Gerekçeyle İade Et'].includes(karar)) return; // ara kademe geçişi kaydı değiştirmez
  if (karar === 'Onayla') await c.query(`UPDATE garanti_sikayet SET karar = 'İyi Niyet', statu = 'Karar', karar_veren_ref = $2, yanit_zamani = coalesce(yanit_zamani, now()) WHERE kimlik = $1`, [k.nesne_kimligi, yapan]);
  else await c.query(`UPDATE garanti_sikayet SET statu = 'Açık', iyi_niyet_orani = NULL WHERE kimlik = $1`, [k.nesne_kimligi]);
});

kapanisKaydet('Dosya İşlemi', async (c, k, karar, yapan) => {
  const t = (await c.query(`SELECT t.*, d.statu, d.asama, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM dosya_islem_tutanagi t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t || t.durum !== 'Onayda') return;
  if (karar === 'Reddet') { await c.query(`UPDATE dosya_islem_tutanagi SET durum = 'Reddedildi', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]); return; }
  if (karar !== 'Onayla') return;
  await c.query(`UPDATE dosya_islem_tutanagi SET durum = 'Onaylandı', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  const d = { kimlik: t.dosya_ref, statu: t.statu, asama: t.asama };
  if (t.islem_turu === 'Askı') await statuYaz(c, d, { statu: 'Kontrollü Askıda', asama: t.asama }, t.gerekce, yapan, 'Operasyon Müdürü');
  else {
    await dosyaAlanYaz(c, t.dosya_ref, { kapanma_nedeni: t.kapanis_nedeni, kapanis_zamani: SIMDI });
    await statuYaz(c, d, { statu: 'Kapalı', asama: t.asama }, t.gerekce, yapan);
    await bld42(c, t.dosya_ref, t.kapanis_nedeni); // YG-1501
    if (t.islem_turu === 'İptal' || t.islem_turu === 'Devir') await yatSahibineKapanis(c, t.dosya_ref, 'BLD-11', `bld11:${t.dosya_ref}`, t.islem_turu === 'Devir' ? ['devredilmiştir', 'transferred'] : ['iptal edilmiştir', 'cancelled']); // YG-1446
  }
});

/** YG-1501, K-214: yalnız bireysel dosyada yanıtsız teklif kapanışında yat sahibine onaylı BLD-42 gider. */
async function bld42(c: PoolClient, dosya: string, neden: string | null) {
  if (neden !== 'Müşteri Vazgeçti – Yanıt Alınamadı') return;
  const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.musteri_turu, d.yazisma_dili, d.vefat_isareti, t.telefon, t.eposta FROM dosya d LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d || d.musteri_turu !== 'Bireysel Müşteri' || d.vefat_isareti || (!d.telefon && !d.eposta)) return;
  await yatTarafinaYaz(c, { olay: `bld42:${dosya}`, kod: 'BLD-42', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Dosya Kapanışı`, telefon: d.telefon, eposta: d.eposta, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no } });
}

/** YG-1446: kapanışta yat sahibine onaylı BLD-09 / BLD-11 gider (sigortaya kapanış yalnız BLD-77 – K-185); doğan görev yatTarafinaYaz ile açılır. */
async function yatSahibineKapanis(c: PoolClient, dosya: string, kod: 'BLD-09' | 'BLD-11', olay: string, durum?: [string, string]) {
  const d = (await c.query(`SELECT d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili, d.vefat_isareti, t.telefon, t.eposta FROM dosya d LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE d.kimlik = $1 LIMIT 1`, [dosya])).rows[0];
  if (!d || d.vefat_isareti || (!d.telefon && !d.eposta)) return;
  const alanlar: Record<string, string> = { 'Dosya No': d.dosya_no, 'File No': d.dosya_no };
  if (durum) { alanlar['iptal edilmiştir / devredilmiştir'] = durum[0]; alanlar['cancelled / transferred'] = durum[1]; }
  await yatTarafinaYaz(c, { olay, kod, dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} Dosya Kapanışı`, telefon: d.telefon, eposta: d.eposta, alanlar });
}

kapanisKaydet('Dosya Kapanışı', async (c, k, karar, yapan) => {
  const t = (await c.query(`SELECT t.*, d.statu, d.asama FROM kapanis_kontrolu t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t || t.durum !== 'Hazırlandı') return;
  if (karar === 'Reddet') { await c.query(`UPDATE kapanis_kontrolu SET durum = 'Reddedildi' WHERE kimlik = $1`, [t.kimlik]); return; }
  if (karar !== 'Onayla') return;
  // T3-229, T3-204: Kapanış Özeti onaya gittikten sonra çıkan açık iş, uygunsuzluk veya kart onay anında yeniden denetlenir.
  if (t.cikis_statusu === 'Teknik Kapalı' && t.tek_onay) {
    const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [t.dosya_ref])).rows[0];
    const eksik = await teknikKapanisEksikleri(c, d);
    if (eksik.length) throw Object.assign(new Error(`Kapanış onaya gönderildikten sonra yeni eksik çıktı: ${eksik.join('; ')}. Gerekçeyle iade ediniz; Dosya Sorumlusu eksikleri giderip yeniden gönderir.`), { statusCode: 409 });
  }
  await c.query(`UPDATE kapanis_kontrolu SET durum = 'Onaylandı', onaylayan_ref = $2, kapanis_zamani = now() WHERE kimlik = $1`, [t.kimlik, yapan]);
  if (t.cikis_statusu === 'Kapalı') await kapaliEtkileri(c, t);
  // YG-086: kanuni sorumluluk bitişi teslim + 24 ay; elle değiştirilmez.
  // YG-086: teslim tarihi teslim kaydından (yoksa teknik kapanış günü); kanuni sorumluluk bitişi teslim + 24 ay, elle değişmez.
  if (t.cikis_statusu === 'Teknik Kapalı') await dosyaTeslimTarihiYaz(c, t.dosya_ref);
  await statuYaz(c, { kimlik: t.dosya_ref, statu: t.statu, asama: t.asama }, { statu: t.cikis_statusu, asama: t.asama }, `Kapanış onayı${t.kapanma_nedeni ? `: ${t.kapanma_nedeni}` : ''}`, yapan);
  // F4 (CEO 26.12.2026): Kapanış Özeti tek onayı: özet onaylanır, sigortaya kapanış e-postası Dosya Sorumlusunun çift teyidine hazırlanır, performans değerlendirmesi
  // kendiliğinden yapılır ve finansal koşullar tamamsa dosya hemen, değilse koşullar tamamlanınca kendiliğinden Kapalı olur (ikinci kapanış onayı istenmez).
  if (t.cikis_statusu === 'Teknik Kapalı' && t.tek_onay) await (await import('./kapanis_ozeti.js')).tekOnayKapanisSonrasi(c, t.dosya_ref, t.kimlik, yapan);
  else if (t.cikis_statusu === 'Teknik Kapalı') await (await import('./ticari.js')).maliKapanisGorevi(c, t.dosya_ref); // DNT-140: tahsilat ve ödemeler önceden bittiyse
  else await kartlariKapat(c, { tur: 'Mali Kapanış Hazır', nesne: t.dosya_ref, durum: ['Bekliyor'] });
});

/** Dosya Kapalı olurken çalışan işler (kapanma nedeni ve zamanı, YG-1501 BLD-42, YG-1446 BLD-09, YG-416 dış paylaşımların kapanması). Onay kancası ve F4 kendiliğinden kapanış kullanır. */
export async function kapaliEtkileri(c: PoolClient, t: { dosya_ref: string; kapanma_nedeni: string | null }): Promise<void> {
  await dosyaAlanYaz(c, t.dosya_ref, { kapanma_nedeni: t.kapanma_nedeni, kapanis_zamani: SIMDI });
  await bld42(c, t.dosya_ref, t.kapanma_nedeni); // YG-1501
  // YG-1446: teklif onaylanmadığı için kapanan dosyada (son teklif kararı Ret) yat sahibine BLD-09.
  if (t.kapanma_nedeni === 'Müşteri Vazgeçti' && (await c.query(`SELECT karar FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu = 'Karar' ORDER BY karar_zamani DESC NULLS LAST LIMIT 1`, [t.dosya_ref])).rows[0]?.karar === 'Ret') await yatSahibineKapanis(c, t.dosya_ref, 'BLD-09', `bld09:${t.dosya_ref}`);
  await dosyaPaylasimlariniIptalEt(c, t.dosya_ref); // YG-416
}

/** F4: Kapalı çıkışının kapıları (açık görev, beklemede işareti, tedarik, tahsilat ve firma ödemesi vb.; YG-067). Boş liste: dosya Kapalı olabilir. */
export async function kapaliEksikleri(c: PoolClient, d: Record<string, any>, neden: string | null): Promise<string[]> {
  const l = await kapanisEksikleri(c, d as { kimlik: string }, neden);
  for (const k of KAPILAR_KAPANIS) { const h = await k(c as never, d, 'Kapalı'); if (h) l.push(h); }
  return [...new Set(l)];
}
/** F4: kapanış kontrolü kaydı (tablonun sahibi bu modüldür; Kapanış Özeti ve kendiliğinden kapanış bu işlevle yazar, YG-1143). Kimlik döner. */
const KAPANIS_SUTUNLARI = ['dosya_ref', 'hazirlayan_ref', 'yetki_kapsam_kontrolu', 'uygulama_kontrolu', 'test_kabul_kontrolu', 'acik_konu_kontrolu', 'garanti_kontrolu', 'arsiv_kontrolu', 'yazisma_beyani', 'cikis_statusu', 'kapanma_nedeni', 'onaylayan_ref', 'durum', 'kapanis_zamani', 'tek_onay', 'bilgi_iadesi', 'bilgi_iadesi_aciklama', 'eksiklik_isaretleri'];
export async function kapanisKontroluEkle(c: PoolClient, v: Record<string, unknown>): Promise<string> {
  const s = KAPANIS_SUTUNLARI.filter((k) => k in v);
  return (await c.query(`INSERT INTO kapanis_kontrolu (${s.join(', ')}) VALUES (${s.map((_, n) => `$${n + 1}`).join(',')}) RETURNING kimlik`, s.map((k) => v[k]))).rows[0].kimlik as string;
}
/** F4: Teknik Kapalı çıkışının kapıları (Kapanış Özeti ekranı ve onaya gönderim aynı kuralı kullanır). */
export async function teknikKapanisEksikleri(db: Baglam['db'] | PoolClient, d: Record<string, any>): Promise<string[]> {
  const l = await kapanisEksikleri(db, d as { kimlik: string }, null);
  for (const k of KAPILAR_KAPANIS) { const h = await k(db as never, d, 'Teknik Kapalı'); if (h) l.push(h); }
  return [...new Set(l)];
}

kapanisKaydet('Dosya Yeniden Açma', async (c, k, karar, yapan) => {
  const t = (await c.query(`SELECT t.*, d.statu, d.asama FROM dosya_yeniden_acma t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE t.kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!t || t.durum !== 'Onayda') return;
  if (karar === 'Reddet') { await c.query(`UPDATE dosya_yeniden_acma SET durum = 'Reddedildi', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]); return; }
  if (karar !== 'Onayla') return;
  await c.query(`UPDATE dosya_yeniden_acma SET durum = 'Onaylandı', karar_zamani = now() WHERE kimlik = $1`, [t.kimlik]);
  // YG-080: yeni çevrim; önceki kararlar, teslim ve mali etkiler korunur, kapanış nedeni geçmişte kalır.
  await statuYaz(c, { kimlik: t.dosya_ref, statu: t.statu, asama: t.asama }, { statu: 'Aktif', asama: t.asama ?? 'Keşif' }, `Yeniden açıldı (${t.gerekce_turu}): ${t.gerekce}`, yapan, 'Dosya Sorumlusu');
  await dosyaYenidenAcildi(c, t.dosya_ref, t.gerekce); // YG-080: çevrim sayacı
});

// F2a (CEO 25.12.2026): firmanın keşif paketi ortak onayla kabul edildiyse keşif tamamlanmış sayılır.
// KŞF-1 (K34): Teklif aşamasının keşif kapısı dosya.ts kesifTamamEngeli'ne taşındı (teklif hazırlama ucu da aynı işlevi kullanır; Kritik istisnası korunur).
// YG-1452: hasar bölgesi fotoğrafı olmadan keşif kapanmaz.
export async function fotoEksikleri(db: Baglam['db'] | PoolClient, dosya: string, asama = 'Keşif'): Promise<string[]> {
  const kayit = (await db.query(`SELECT cekim_kalemi, bolge_kodu FROM gorsel_kanit WHERE dosya_ref = $1 AND asama = $2`, [dosya, asama])).rows as { cekim_kalemi: string; bolge_kodu: string | null }[];
  const eksik = GENEL_KALEMLER.filter((k) => !kayit.some((x) => x.cekim_kalemi === k));
  const bolgeler = (await db.query(`SELECT DISTINCT bolge_kodu FROM bulgu WHERE dosya_ref = $1 AND bolge_kodu IS NOT NULL`, [dosya])).rows.map((r) => r.bolge_kodu as string);
  for (const b of bolgeler) for (const k of KANIT_ZORUNLU) if (!kayit.some((x) => x.cekim_kalemi === k && x.bolge_kodu === b)) eksik.push(`${k} · ${b}`);
  return eksik;
}

/** YG-056: Keşif aşamasındaki dosyada, açık keşfin izinli işlemlerinde olmayan söküm veya numune alma kaydedilemez (onarım iş emrine bağlı kayıt hariç). */
export async function kesifIzinEngeli(db: { query: PoolClient['query'] }, dosya: string, islem: string): Promise<string | null> {
  const k = (await db.query(`SELECT k.izinli_islemler FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.dosya_ref = $1 AND k.durum = 'Planlandı' AND d.asama = 'Keşif' ORDER BY k.olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0];
  return k && !((k.izinli_islemler ?? []) as string[]).includes(islem) ? `Keşif planında "${islem}" izni yoktur; bu işlem keşifte yapılamaz, onarım iş emriyle yapılır.` : null;
}

const IYELIK: Record<string, string> = { 'Teknik Müdür': 'Teknik Müdürünün', 'Teknik ve Operasyon Direktörü': 'Teknik ve Operasyon Direktörünün', 'Genel Müdür Yardımcısı': 'Genel Müdür Yardımcısının', CEO: "CEO'nun" };
/** KSF-2: keşif planını onaylayacak makam. kullanici doluysa onay o kişidedir (dosyanın Teknik Müdürü); boşsa rolün gerçek sahiplerindedir. rolun ekran yazısıdır. */
export interface PlanOnayMakami { kullanici: string | null; rol: string; rolAdi: string; ust: boolean; rolun: string }
/**
 * YG-055, KSF-2 (R01 §9, CEO 24.12.2026: "makamda hazırlayandan başka kimse yoksa onay bir üst makama çıkar"): keşif planı dosyanın Teknik Müdürüne gider.
 * Dosyanın Teknik Müdürü planı hazırlayan kişiyse veya dosya ekibinde Teknik Müdür yoksa makam Teknik Müdür rolüdür ve görev ayrılığı zinciriyle bulunur
 * (makam.ts zinciriDuzelt, onayMakami silsilesi): rolde hazırlayandan başka gerçek sahip yoksa Teknik ve Operasyon Direktörü, o da aynı kişiyse Genel Müdür
 * Yardımcısı, o da aynı kişiyse CEO. Görev ayrılığında yalnız planı hazırlayan ayrıktır; Dosya Sorumlusu planı hazırlamadıysa onay makamında kalır (YG-055 ve
 * YG-1034 yalnız hazırlayanı ayırır). Plan onayı engeli, plan-onay ucu, kart açılışı, ONY-1 yazısı ve eşitleme bu tek kuralı kullanır.
 */
export async function kesifPlanOnayMakami(db: Pool | PoolClient, k: { dosya_ref: string; olusturan_ref: string | null }): Promise<PlanOnayMakami> {
  const tm = await rolId(db, 'Teknik Müdür');
  const ty = (await db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL LIMIT 1`, [k.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
  if (ty && ty !== k.olusturan_ref) return { kullanici: ty, rol: tm, rolAdi: 'Teknik Müdür', ust: false, rolun: 'dosyanın Teknik Müdürünün' };
  const rol = (await zinciriDuzelt(db, [tm], k.olusturan_ref))[0] ?? tm;
  const rolAdi = rol === tm ? 'Teknik Müdür' : ((await db.query(`SELECT rol_adi FROM rol WHERE kimlik = $1`, [rol])).rows[0].rol_adi as string);
  return { kullanici: null, rol, rolAdi, ust: rol !== tm, rolun: IYELIK[rolAdi] ?? `${rolAdi} makamının` };
}

/** KSF-2: Keşif Planı Onayı kartını kural makamına açar; makam üste çıktıysa görev ayrılığı izi yazılır. */
async function kesifPlanKartiAc(c: Pool | PoolClient, k: { kimlik: string; dosya_ref: string; olusturan_ref: string | null }, d: { dosya_no: string; oncelik: string }, ozet: string, aktor: string | null): Promise<string> {
  const m = await kesifPlanOnayMakami(c, k);
  const not = m.ust ? `Görev ayrılığı: planı hazırlayan onaylayamaz; onay ${m.rolAdi} makamındadır. ` : '';
  const id = await kartAc(c, { tur: 'Keşif Planı Onayı', kategori: 'gorev', baslik: `${d.dosya_no} · Keşif Planı Onayı`, ozet: (not + ozet).slice(0, 300), oncelik: d.oncelik === 'Yüksek' ? 'Yüksek' : 'Normal', ...(m.kullanici ? { sahipKullanici: m.kullanici } : { sahipRol: m.rol }) /* DNT-20f: rol kimliği */, nesneTuru: 'Keşif', nesneKimligi: k.kimlik });
  if (m.ust) await izYaz(c, { aktor, eylem: 'Görev Ayrılığı Kademe Atlaması', nesneTuru: 'Keşif Planı Onayı', nesneKimligi: id, yeni: { makam: m.rolAdi, kesif: k.kimlik }, gerekce: 'R01 §9: planı hazırlayan Teknik Müdür makamında tek kişi olduğundan onay bir üst makama çıktı (KSF-2).', sonuc: 'Başarılı' });
  return id;
}

/**
 * KSF-2 (CEO 24.12.2026): plan onayı bekleyen keşiflerin (Aktif dosyada, Planlandı, plan onaysız) Keşif Planı Onayı kartını eşitler; kurulumda her çalıştırmada
 * yürür, tekrar çalıştırılabilir, kayıt silmez. Açık kart yoksa kural makamına (kesifPlanOnayMakami) yeniden açılır; açık kart görev ayrılığına takılan kişide
 * (planı hazırlayan) ya da üst makama çıkması gereken Teknik Müdür rolünde duruyorsa doğru makama geçer.
 */
export async function kesifPlanKartlariniEsitle(db: Pool | PoolClient): Promise<{ acilan: number; tasinan: number }> {
  const l = (await db.query(`SELECT k.kimlik::text kimlik, k.dosya_ref, k.olusturan_ref, k.amac_kapsam, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.oncelik FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref
    WHERE k.durum = 'Planlandı' AND k.plan_onay_zamani IS NULL AND d.statu = 'Aktif' ORDER BY k.olusturma_zamani`)).rows;
  let acilan = 0; let tasinan = 0;
  for (const k of l) {
    const acik = (await db.query(`SELECT kimlik, sahip_kullanici_ref, sahip_rol_ref FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [k.kimlik])).rows;
    if (!acik.length) { await kesifPlanKartiAc(db, k, k, String(k.amac_kapsam ?? ''), null); acilan++; continue; }
    const m = await kesifPlanOnayMakami(db, k);
    const yanlis = acik.filter((x) => (k.olusturan_ref && x.sahip_kullanici_ref === k.olusturan_ref) || (m.ust && !x.sahip_kullanici_ref && x.sahip_rol_ref !== m.rol)).map((x) => x.kimlik as string);
    if (yanlis.length) tasinan += await kartGuncelle(db, { kimlik: yanlis, durum: ['Bekliyor'] }, m.kullanici ? { sahipKullanici: m.kullanici, sahipRol: null } : { sahipKullanici: null, sahipRol: m.rol });
  }
  return { acilan, tasinan };
}

/**
 * Keşif planı kaydı ve ona bağlı işler (YG-042, YG-055, YG-552, K-213): keşif süresi, Teknik Uzmana bildirim, sigortasız dosyada yat sahibinin keşif izni (ONY-01),
 * randevu bildirimi (yat sahibi, sigorta iki teyitle, eksper davetle) ve plan onayı. Dosya Sorumlusu / Teknik Uzman planlamasıyla firmanın keşif iş emrini kabul ederken
 * girdiği keşif tarihi (F2b) aynı işlevi kullanır. planOnayli: F2b (CEO 26.12.2026) firmanın girdiği tarihle kurulan planda Teknik Müdür onayı adımı yoktur.
 */
/** DMO-1 (28.12.2026): yurt içi dosyada iptal edilmemiş keşif iş emri (KN) yoksa LGM keşif planı açılamaz; önce keşif iş emri oluşturulur. */
export const KESIF_IS_EMRI_ONCE = 'Keşfi çözüm ortağı yapar; önce İş Emirleri bölümünden keşif iş emri oluşturun.';
export async function kesifIsEmriGerekir(db: Pool | PoolClient, d: { kimlik: string; yurt_disi: boolean | null }): Promise<boolean> {
  if (d.yurt_disi) return false;
  return !(await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [d.kimlik])).rowCount;
}

/**
 * DMO-1 (28.12.2026): yurt içi Aktif dosyada keşif iş emri (KN) yokken açılmış bekleyen LGM keşif planları ve bunların bekleyen "Keşif Planı Onayı" kartları
 * silinmeden "Yerine Geçti" ile kapanır (RK2-A kalıbı). Planın açıldığı ana kadar oluşturulmuş, iptal edilmemiş KN iş emri olan plan dokunulmaz. Tekrar çalıştırılınca 0.
 */
export async function dmo1KesifPlanlariniEsitle(c: Pool | PoolClient): Promise<{ plan: number; kart: number }> {
  const l = (await c.query(`SELECT k.kimlik::text kimlik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref
    WHERE k.durum = 'Planlandı' AND NOT coalesce(d.yurt_disi, false) AND d.statu = 'Aktif'
      AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = k.dosya_ref AND e.is_emri_turu = 'KN' AND e.statu NOT IN ('İptal', 'Yerine Geçti') AND e.olusturma_zamani <= k.olusturma_zamani + interval '1 minute')`)).rows;
  if (!l.length) return { plan: 0, kart: 0 };
  const kimlikler = l.map((r) => r.kimlik as string);
  const plan = (await c.query(`UPDATE kesif SET durum = 'Yerine Geçti' WHERE kimlik = ANY($1::uuid[]) AND durum = 'Planlandı'`, [kimlikler])).rowCount ?? 0;
  const kartlar = (await c.query(`SELECT kimlik FROM is_karti WHERE tur = 'Keşif Planı Onayı' AND nesne_kimligi = ANY($1) AND durum IN ('Bekliyor', 'İade Edildi')`, [kimlikler])).rows.map((r) => r.kimlik as string);
  const kart = kartlar.length ? await kartlariKapat(c, { kimlik: kartlar, durum: ['Bekliyor', 'İade Edildi'] }, 'Yerine Geçti') : 0;
  for (const r of l) await izYaz(c, { eylem: 'Keşif Planı Yerine Geçti', nesneTuru: 'Keşif', nesneKimligi: r.kimlik, yeni: { dosya: r.dosya_no, durum: 'Yerine Geçti' }, gerekce: 'DMO-1 (28.12.2026): yurt içi dosyada keşfi çözüm ortağı keşif iş emriyle yapar; plan keşif iş emri yokken açılmıştı.', sonuc: 'Başarılı', kanal: 'Sistem' });
  return { plan, kart };
}

export async function kesifPlaniKur(c: PoolClient, b: Pick<Baglam, 'webAdresi' | 'depo'>, d: Record<string, any>, g: { amac: string; sorular?: string; izinli: string[]; kisit?: string; baslangic: string; bitis: string; bulusma?: string; guvenlik?: string; km?: number; sorumlu: string; olusturan: string; planOnayli: boolean }): Promise<{ kimlik: string }> {
  const id = d.kimlik as string;
  if (await firmaSokumBeyani(c, id)) g = { ...g, izinli: [...new Set([...g.izinli, ...SOKUM_NUMUNE])] }; // AÇ-4: firmanın söküm/numune beyanı plana girer
  const k = (await c.query(`INSERT INTO kesif (dosya_ref, amac_kapsam, teknik_sorular, izinli_islemler, erisim_kisitlari, planlanan_baslangic, planlanan_bitis, bulusma_noktasi, sorumlu_ref, guvenlik_hazirligi, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik`,
    [id, g.amac, g.sorular?.trim() || null, g.izinli, g.kisit?.trim() || null, g.baslangic, g.bitis, g.bulusma?.trim() || null, g.sorumlu, g.guvenlik?.trim() || null, g.olusturan])).rows[0];
  await sureBitir(c, { tur: 'Randevu İletişimi', dosya: id });
  // YG-042, KSF-1: keşif iş emri firmaya gönderilmişse süre o andan işler; firmasız keşifte planlamayla başlar, gönderim gelirse yeniden kurulur.
  await c.query(`UPDATE kesif SET km = $2 WHERE kimlik = $1`, [k.kimlik, g.km ?? null]);
  const gn = (await c.query(`SELECT min(yayim_zamani) z FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN'`, [id])).rows[0].z as Date | null;
  await sureKur(c, { tur: 'Keşif', oncelik: d.oncelik, baslangic: gn ? new Date(gn) : new Date(), dosya: id, km: g.km });
  await bildir(c, { olay: `kesif:${k.kimlik}`, kullanicilar: [g.sorumlu].filter((x) => x !== g.olusturan), baslik: `Keşif Görevi: ${d.dosya_no}`, ozet: g.amac.slice(0, 200), oncelik: d.oncelik, eposta: true });
  // K-213: keşif ve söküm izni yalnız sigortasız dosyada aranır; sigortalıda yat sahibi onayı alınmaz.
  if (d.dosya_niteligi !== 'Sigorta bağlantılı') {
    const t = (await c.query(`SELECT t.kimlik, t.kisi_adi_soyadi, t.telefon, t.eposta, t.kullanici_ref, y.yat_adi FROM dosya_tarafi t JOIN yat y ON y.kimlik = $2 WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif LIMIT 1`, [id, d.yat_ref])).rows[0];
    if (t?.telefon || t?.eposta) await onayTalebiAc(c, { dosya: id, ony: 'ONY-01', dil: d.yazisma_dili === 'İngilizce' ? 'en' : 'tr', alanlar: { Yat: t.yat_adi, Yacht: t.yat_adi, 'Dosya No': d.dosya_no, 'File No': d.dosya_no }, taraf: t.kimlik, kullanici: t.kullanici_ref, aliciAd: t.kisi_adi_soyadi, telefon: t.telefon, eposta: t.eposta, belgeAdi: 'Keşif ve Söküm İzni', hazirlayan: g.olusturan, sigortaHatirlat: true, webAdresi: b.webAdresi, nesneTuru: 'Keşif', nesneKimligi: k.kimlik });
  }
  // YG-552: randevu bildirimi; sigortaya giden yazı iki teyitle gider (Dosya Sorumlusuna "Dış Gönderim Teyidi" kartı). F2b (CEO 26.12.2026): firmanın girdiği
  // tarihle kurulan planda randevu sigortaya ve/veya eksperine tek çift teyitli gönderimle gider (randevu bilgisi firmanın tarihinden dolu gelir).
  await (await import('./randevu.js')).randevuBildir(c, b, { dosya: id, tur: 'Keşif', zaman: new Date(g.baslangic), yer: g.bulusma?.trim() || d.konum, yapan: g.olusturan, ciftTeyit: g.planOnayli });
  // YG-055: keşif planı dosyanın Teknik Müdürünün onayına gider; Kritik dosyada beklenmez (onay sonradan da verilebilir).
  // KSF-2: kart, görev ayrılığı kuralıyla bulunan makama açılır (kesifPlanOnayMakami). F2b: firmanın girdiği tarihle kurulan planda onay adımı yoktur.
  if (g.planOnayli || d.oncelik === 'Kritik') await c.query(`UPDATE kesif SET plan_onay_zamani = now() WHERE kimlik = $1`, [k.kimlik]);
  else await kesifPlanKartiAc(c, { kimlik: k.kimlik, dosya_ref: id, olusturan_ref: g.olusturan }, d as { dosya_no: string; oncelik: string }, g.amac, g.olusturan);
  return k;
}

/** AÇ-4 (CEO 26.12.2026): firmanın "Keşifte söküm veya numune alma gerekir" beyanıyla keşif planına giren izinli işlemler (LST_KESIF_IZINLI_ISLEM değerleri, YG-056). */
export const SOKUM_NUMUNE = ['Söküm', 'Numune alma'];
/** AÇ-4: dosyanın geçerli keşif iş emrinde firma söküm veya numune alma gerektiğini beyan etti mi. */
async function firmaSokumBeyani(db: Pool | PoolClient, dosya: string): Promise<boolean> {
  return Boolean((await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND kesif_sokum_numune AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [dosya])).rowCount);
}
/**
 * AÇ-4 (CEO 26.12.2026): firma keşif iş emrini kabul ederken "Keşifte söküm veya numune alma gerekir" kutusunu işaretlediyse (beyan iş emrine yazılmıştır) dosyanın
 * planlı keşfinin izinli işlem listesine Söküm ve Numune alma eklenir (plan yeni kurulduysa kesifPlaniKur zaten ekler; önceden kurulmuş planda burada eklenir).
 * Plan henüz yoksa (Teknik Uzman atanmamış) bekleyen "Keşfi Planla" görevine not düşer; plan kurulunca liste kendiliğinden eklenir. Teknik Müdüre bilgi bildirimi gider.
 */
export async function firmaSokumNumuneBildir(c: PoolClient, e: { kimlik: string; dosya_ref: string; is_emri_no: string }, aciklama: string | null, firmaKullanici: string): Promise<void> {
  const d = (await c.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
  const k = (await c.query(`SELECT kimlik FROM kesif WHERE dosya_ref = $1 AND durum = 'Planlandı' ORDER BY olusturma_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0];
  if (k) await c.query(`UPDATE kesif SET izinli_islemler = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(coalesce(izinli_islemler, '{}'::text[]) || $2::text[]) x) WHERE kimlik = $1`, [k.kimlik, SOKUM_NUMUNE]);
  const not = ` Firma keşifte söküm veya numune alma gerektiğini bildirdi${aciklama ? `: ${aciklama}` : ''}.`;
  if (!k) await kartGuncelle(c, { tur: 'Keşfi Planla', nesne: e.dosya_ref, durum: ['Bekliyor'] }, { ozetEk: not.slice(0, 200) });
  const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL`, [e.dosya_ref])).rows.map((r) => r.kullanici_ref as string);
  const kisiler = tm.length ? tm : await rolSahipleri(c, await rolId(c, 'Teknik Müdür'));
  await bildir(c, { olay: `kesif-sokum:${e.kimlik}`, kullanicilar: kisiler, baslik: `${d.dosya_no} · Keşifte Söküm veya Numune Alma Gerekir`, ozet: `${e.is_emri_no}:${not}${k ? ' Keşif planının izinli işlemlerine Söküm ve Numune alma eklendi.' : ' Keşif planı kurulunca izinli işlemlere eklenir.'}`.slice(0, 300) });
  await izYaz(c, { aktor: firmaKullanici, eylem: 'Keşifte Söküm veya Numune Alma Beyanı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { aciklama, kesif: k?.kimlik ?? null, izinli: SOKUM_NUMUNE }, sonuc: 'Başarılı', kanal: 'Firma Portalı' });
}

/** F2b: firmanın keşif iş emrini kabul ederken keşif tarihini girmesi gerekir mi (dosyada planlı veya tamamlanmış keşif yoksa evet). */
export async function firmaKesifTarihiGerekir(db: Pool | PoolClient, dosya: string): Promise<boolean> {
  // U2-008 (K37): keşifsiz teklif izni verilmiş dosyada keşif yapılmaz; firmadan keşif tarihi istenmez, Dosya Sorumlusuna Keşfi Planla görevi düşmez.
  if ((await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND kesifsiz_teklif_izni IS NOT NULL`, [dosya])).rowCount) return false;
  return !(await db.query(`SELECT 1 FROM kesif WHERE dosya_ref = $1 AND durum IN ('Planlandı', 'Tamamlandı') LIMIT 1`, [dosya])).rowCount;
}

/**
 * F2b (CEO 26.12.2026): firma keşif iş emrini kabul ederken keşif tarihini ve saatini girer; Dosya Sorumlusunun "Keşfi Planla" adımı bununla birleşir, Teknik Müdürün
 * "Keşif Planını Onayla" adımı kalkar. Plan dosyanın Teknik Uzmanı sorumluluğunda kurulur; Teknik Uzman atanmamışsa plan kurulamaz, tarih Dosya Sorumlusuna
 * "Keşfi Planla" göreviyle iletilir (Teknik Uzman atanınca plan aynı tarihle girilir). AÇ-4: firma "Keşifte söküm veya numune alma gerekir" dediyse plan izinli işlemlere Söküm ve Numune alma ile kurulur (YG-056).
 */
export async function firmaKesifPlani(c: PoolClient, b: Pick<Baglam, 'webAdresi' | 'depo'>, e: { kimlik: string; dosya_ref: string; is_emri_no: string; kapsam: string; uygulama_yeri: string }, zaman: Date, firmaKullanici: string): Promise<{ kesif: string | null }> {
  const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
  const tu = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Uzman') AND bitis_zamani IS NULL ORDER BY rol DESC LIMIT 1`, [e.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
  const sure = (await import('./randevu.js')).SURE_DK['Keşif']!;
  const zamanMetni = zaman.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  if (!tu || d.statu !== 'Aktif' || d.asama !== 'Keşif') {
    if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Keşfi Planla', kategori: 'gorev', baslik: `${d.dosya_no} · Keşfi Planla`, ozet: `Firma ${e.is_emri_no} keşif iş emrini kabul etti. Keşif tarihi: ${zamanMetni}.${tu ? '' : ' Teknik Uzman atanınca keşfi bu tarihle planlayınız.'}`.slice(0, 300), oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: e.dosya_ref });
    return { kesif: null };
  }
  const ilk = e.kapsam.split('\n')[0]!.trim();
  const k = await kesifPlaniKur(c, b, d, { amac: `Keşif iş emri ${e.is_emri_no}: ${ilk}`.slice(0, 500), izinli: [], baslangic: zaman.toISOString(), bitis: new Date(zaman.getTime() + sure * 60_000).toISOString(), bulusma: e.uygulama_yeri, sorumlu: tu, olusturan: firmaKullanici, planOnayli: true });
  await izYaz(c, { aktor: firmaKullanici, eylem: 'Keşif Tarihi Firmaca Girildi', nesneTuru: 'Dosya', nesneKimligi: e.dosya_ref, yeni: { isEmri: e.is_emri_no, zaman: zaman.toISOString(), kesif: k.kimlik }, sonuc: 'Başarılı', kanal: 'Firma Portalı' });
  return { kesif: k.kimlik };
}

export function sahaYollari(s: FastifyInstance, b: Baglam) {
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Dosya bulunamadı veya erişim yetkiniz yok.' });
  const getir = async (id: string, k: string) => (UUID.test(id) && await dosyaErisimi(b.db, k, id) ? (await b.db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0] : undefined);
  const ekipRolleri = async (id: string, k: string) => (await b.db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND bitis_zamani IS NULL`, [id, k])).rows.map((r) => r.rol as string);
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };

  // OND-11 (29.12.2026): firma kabul ettiği keşif iş emrinin keşif tarihini gerekçeyle değiştirir (keşif başlamadıysa); plan yeni saate taşınır,
  // Dosya Sorumlusuna bilgi kartı açılır. Keşif henüz planlanmadıysa (Keşfi Planla kartı) yeni tarih kartla Dosya Sorumlusuna iletilir.
  s.post('/firma-portal/is-emri/:id/kesif-zamani', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { zaman?: string; neden?: string };
    const e = UUID.test(id) ? (await b.db.query(`SELECT e.* FROM is_emri e JOIN kurulus_kullanici k ON k.kurulus_ref = e.kurulus_ref WHERE e.kimlik = $1 AND k.kullanici_ref = $2`, [id, o.kullanici])).rows[0] : undefined;
    if (!e) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (e.is_emri_turu !== 'KN' || !['Başlangıç Kontrolünde', 'Aktif'].includes(e.statu)) return y.code(409).send({ hata: 'Keşif tarihi kabul edilmiş keşif iş emrinde değiştirilir.' });
    const z = g.zaman ? new Date(g.zaman) : null;
    if (!z || Number.isNaN(z.getTime()) || z.getTime() < Date.now() - 3_600_000) return y.code(400).send({ hata: 'Yeni keşif tarihini ve saatini (geçmiş olmayan) giriniz.' });
    if (!g.neden?.trim() || g.neden.trim().length < 5) return y.code(400).send({ hata: 'Değişiklik nedenini yazınız.' });
    return islem(async (c) => {
      const k = (await c.query(`SELECT kimlik, planlanan_baslangic, planlanan_bitis FROM kesif WHERE dosya_ref = $1 AND durum = 'Planlandı' ORDER BY olusturma_zamani DESC LIMIT 1 FOR UPDATE`, [e.dosya_ref])).rows[0];
      if (k) { const sure = new Date(k.planlanan_bitis).getTime() - new Date(k.planlanan_baslangic).getTime(); await c.query(`UPDATE kesif SET planlanan_baslangic = $2, planlanan_bitis = $3 WHERE kimlik = $1`, [k.kimlik, z, new Date(z.getTime() + Math.max(sure, 3_600_000))]); }
      const d = (await c.query(`SELECT dosya_no, dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
      const zm = z.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
      if (d?.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Firma Keşif Tarihini Değiştirdi', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma Keşif Tarihini Değiştirdi`, ozet: `Yeni keşif tarihi: ${zm} · Neden: ${g.neden!.trim().slice(0, 150)}${k ? ' · Keşif planı yeni saate taşındı; Teknik Uzman ve yat tarafına bilgi veriniz.' : ' · Keşif henüz planlanmadı; planlarken bu tarihi kullanınız.'}`, sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, ayrik: [z.toISOString()] });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Tarihi Firmaca Değiştirildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, eski: k ? { zaman: k.planlanan_baslangic } : undefined, yeni: { zaman: z.toISOString() }, gerekce: g.neden!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
      return { tamam: true, planTasindi: Boolean(k) };
    });
  });
  // YG-056: keşif görevi onarımdan ayrı kayıt ve kapıdır. YG-049: Teknik Uzman atanmadan keşif başlamaz.
  s.get('/kesif-izinli-islemler', oturumlu, async (i, y) => i.oturum!.grup !== 'LGM İç Rolü' ? y.code(404).send({ hata: 'Bulunamadı.' }) : (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_KESIF_IZINLI_ISLEM' ORDER BY deger`)).rows.map((r) => r.deger as string));
  s.post('/dosya/:id/kesif', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { amac?: string; sorular?: string; izinli?: string[]; kisit?: string; baslangic?: string; bitis?: string; bulusma?: string; guvenlik?: string; km?: number };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.statu !== 'Aktif' || d.asama !== 'Keşif') return y.code(409).send({ hata: 'Keşif yalnız Aktif dosyanın Keşif aşamasında planlanır.' });
    // DMO-1 (28.12.2026): yurt içi dosyada keşfi çözüm ortağı keşif iş emriyle yapar; iptal edilmemiş keşif iş emri yokken LGM keşif planı açılmaz. Yurt dışında keşfi LGM Teknik Uzmanı yapar (YG-1486).
    if (await kesifIsEmriGerekir(b.db, d)) return y.code(409).send({ hata: KESIF_IS_EMRI_ONCE, islem: 'İş Emrine Git', hedef: 'e-t' });
    const roller = await ekipRolleri(id, o.kullanici);
    if (!roller.includes('Dosya Sorumlusu') && !roller.includes('Teknik Uzman') && !roller.includes('Sorumlu Teknik Uzman (Koordinatör)')) return y.code(403).send({ hata: 'Keşfi Dosya Sorumlusu veya Teknik Uzman planlar.' });
    if (!g.amac?.trim()) return y.code(400).send({ hata: 'Keşfin amacı ve kapsamı zorunludur.' });
    if (!g.baslangic || !g.bitis || new Date(g.bitis) <= new Date(g.baslangic)) return y.code(400).send({ hata: 'Planlanan başlangıç ve bitişi giriniz.' });
    const tu = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol IN ('Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Uzman') AND bitis_zamani IS NULL ORDER BY rol DESC LIMIT 1`, [id])).rows[0];
    if (!tu) return y.code(409).send({ hata: 'Keşif için Teknik Uzman ataması bekleniyor.', islem: 'Teknik Uzman Ata', hedef: 'e-r' }); // YG-1386
    const liste = (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_KESIF_IZINLI_ISLEM'`)).rows.map((r) => r.deger as string);
    if ((g.izinli ?? []).some((x) => !liste.includes(x))) return y.code(400).send({ hata: 'İzinli işlem listeden seçilir.' });
    const r = await islem(async (c) => {
      const k = await kesifPlaniKur(c, b, d, { amac: g.amac!.trim(), sorular: g.sorular, izinli: g.izinli ?? [], kisit: g.kisit, baslangic: g.baslangic!, bitis: g.bitis!, bulusma: g.bulusma, guvenlik: g.guvenlik, km: g.km, sorumlu: tu.kullanici_ref, olusturan: o.kullanici, planOnayli: false });
      await kartKapat(c, 'Keşfi Planla', id); // F2b: firmanın girdiği tarih Teknik Uzman yokken Dosya Sorumlusuna görev olarak gelmişti
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Görevi Açıldı', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return k;
    });
    return r;
  });

  // YG-055, KSF-2: keşif planını kesifPlanOnayMakami kuralının makamı onaylar (dosyanın Teknik Müdürü; hazırlayan oysa veya ekipte yoksa görev ayrılığı zinciri).
  // YK-1: aynı denetim keşif listesindeki "Planı Onayla" düğmesinin gösterilmesinde kullanılır.
  const planOnayEngeli = async (k: { dosya_ref: string; olusturan_ref: string | null }, kullanici: string): Promise<string | null> => {
    const m = await kesifPlanOnayMakami(b.db, k);
    if (!(m.kullanici ? m.kullanici === kullanici : await rolSahibiMi(b.db, m.rol, kullanici))) return m.ust ? `Görev ayrılığı gereği planı hazırlayan onaylayamaz; keşif planını ${m.rolAdi} onaylar.` : 'Keşif planını dosyanın Teknik Müdürü onaylar.';
    if (onizlemeHesabiMi((await b.db.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0]?.e_posta)) return 'Önizlemede onay verilemez; ilgili kişinin girişiyle onaylayınız.'; // ONY-1, DNT-20a
    if (k.olusturan_ref === kullanici) return 'Planın, hazırlayan dışında bir yetkili tarafından onaylanmasını rica ederiz.';
    return null;
  };
  // ONY-1 (CEO 24.12.2026), KSF-2: onayı bekleyen kişinin adı ve makamı planOnayEngeli ile aynı kuraldan (kesifPlanOnayMakami) gelir; rolde planı hazırlayan ve önizleme hesabı sayılmaz.
  const planOnaylayan = async (k: { dosya_ref: string; olusturan_ref: string | null }, kullanici: string): Promise<{ ad: string; ben: boolean; rolun: string }> => {
    const m = await kesifPlanOnayMakami(b.db, k);
    const l = m.kullanici ? [m.kullanici] : (await rolSahipleri(b.db, m.rol)).filter((x) => x !== k.olusturan_ref);
    const adlar = l.length ? (await b.db.query(`SELECT ad_soyad FROM kullanici_hesabi WHERE kimlik = ANY($1::text[]) ORDER BY ad_soyad`, [l])).rows.map((r) => r.ad_soyad as string) : [];
    return { ad: adlar.join(', ') || 'atanmamış', ben: l.includes(kullanici), rolun: m.rolun };
  };
  s.post('/kesif/:id/plan-onay', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.kimlik, k.dosya_ref, k.olusturan_ref, k.plan_onay_zamani, k.durum FROM kesif k WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    const engel = await planOnayEngeli(k, o.kullanici); if (engel) return y.code(403).send({ hata: engel });
    if (k.plan_onay_zamani || k.durum !== 'Planlandı') return y.code(409).send({ hata: 'Keşif planı onay beklemiyor.' });
    // DNT-57: onay yalnız onay bekleyen plana yazılır; eşzamanlı ikinci onay onaylayanı değiştirmez.
    if (!(await b.db.query(`UPDATE kesif SET plan_onaylayan_ref = $2, plan_onay_zamani = now() WHERE kimlik = $1 AND plan_onay_zamani IS NULL AND durum = 'Planlandı'`, [id, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Keşif planı onay beklemiyor.' });
    await kartlariKapat(b.db, { tur: 'Keşif Planı Onayı', nesne: id, durumDisi: ['Tamamlandı', 'İptal'] });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Planı Onayı', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, yeni: { kesif: id }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-056, YG-111, YG-1529, YG-1452: tamamlanırken erişilemeyen alan açık konu olur; asbest/TBT şüphesi işi durdurur; katalog değeri teyit edilir; zorunlu fotoğraf eksiksizdir.
  s.post('/kesif/:id/tamamla', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { tarih?: string; katilimcilar?: string; baslangicDurumu?: string; incelenen?: string; erisilemeyen?: string; hedefTarih?: string; cikis?: string; supheli?: string; kanitSayimi?: boolean; yapilan?: string[] };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yat_ref, d.oncelik FROM kesif k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.sorumlu_ref !== o.kullanici) return y.code(403).send({ hata: 'Keşfi sorumlu Teknik Uzman tamamlar.' });
    if (k.durum !== 'Planlandı') return y.code(409).send({ hata: 'Keşif sonuçlanmıştır.' });
    if (!k.plan_onay_zamani) return y.code(409).send({ hata: 'Keşif planı Teknik Müdür onayı bekliyor.' }); // YG-055
    if (!g.incelenen?.trim() || !g.tarih) return y.code(400).send({ hata: 'Keşif tarihi ve incelenen alanlar zorunludur.' });
    if (!['Hazır', 'Koşullu', 'Açık'].includes(g.cikis ?? '')) return y.code(400).send({ hata: 'Çıkış durumunu seçiniz.' });
    if (!['Hayır', 'Evet', 'Bilinmiyor'].includes(g.supheli ?? '')) return y.code(400).send({ hata: 'Asbest ve eski TBT boyası sorusunu yanıtlayınız.' });
    if (!g.kanitSayimi) return y.code(400).send({ hata: 'Kanıt sayımını doğrulayınız.' });
    { const iz = (k.izinli_islemler ?? []) as string[]; const disi = (Array.isArray(g.yapilan) ? g.yapilan : []).filter((x) => !iz.includes(x)); // YG-056
      if (disi.length) return y.code(409).send({ hata: `Keşif planında izni olmayan işlem kaydedilemez: ${disi.join(', ')}. Bu işlemler onarım iş emriyle yapılır.` }); }
    if (g.erisilemeyen?.trim() && !g.hedefTarih) return y.code(400).send({ hata: 'Erişilemeyen alan için hedef tarih giriniz; açık konu açılır.' });
    const yat = (await b.db.query(`SELECT katalog_teyit FROM yat WHERE kimlik = $1`, [k.yat_ref])).rows[0];
    if (yat.katalog_teyit === 'Katalogdan – teyit bekliyor') return y.code(409).send({ hata: 'Katalogdan gelen boy ve gövde bilgisini teyit ediniz veya düzeltiniz.' });
    const eksik = await fotoEksikleri(b.db, k.dosya_ref);
    if (eksik.length) return y.code(409).send({ hata: `Eksik fotoğraf: ${eksik.join(', ')}.`, eksik });
    const durdu = g.supheli !== 'Hayır';
    await islem(async (c) => {
      await c.query(`UPDATE kesif SET yapilan_islemler = $2 WHERE kimlik = $1`, [id, Array.isArray(g.yapilan) ? [...new Set(g.yapilan)] : []]); // YG-056
      // DNT-82: keşif yalnız Planlandı iken sonuçlanır; eşzamanlı ikinci tamamlama ikinci açık konu açmaz.
      if (!(await c.query(`UPDATE kesif SET durum = $2, kesif_tarihi = $3, katilimcilar = $4, baslangic_durumu = $5, incelenen_alanlar = $6, erisilemeyen_alanlar = $7, cikis_durumu = $8, supheli_malzeme = $9, kanit_sayimi = true, saha_cikis_zamani = now(), durdurma_kaydi = $10, guncelleme_zamani = now() WHERE kimlik = $1 AND durum = 'Planlandı'`,
        [id, durdu ? 'Durduruldu' : 'Tamamlandı', g.tarih, g.katilimcilar?.trim() || null, g.baslangicDurumu?.trim() || null, g.incelenen!.trim(), g.erisilemeyen?.trim() || null, g.cikis, g.supheli, durdu ? 'Asbest veya eski TBT boyası şüphesi; numune ve analiz yönlendirmesi' : null])).rowCount)
        throw Object.assign(new Error('Keşif sonuçlanmıştır.'), { statusCode: 409 });
      if (!durdu) await sureBitir(c, { tur: 'Keşif', dosya: k.dosya_ref });
      if (g.erisilemeyen?.trim()) await acikKonuKayitEkle(c, { konu_no: await altNumara(c, k.dosya_no, 'AK'), dosya_ref: k.dosya_ref, baslik: 'Erişilemeyen Alan', aciklama: g.erisilemeyen.trim(), kaynak: 'Keşif', sahip_ref: o.kullanici, hedef_tarih: g.hedefTarih, olusturan_ref: o.kullanici }, []);
      if (durdu) await acikKonuEkleSaha(c, [await altNumara(c, k.dosya_no, 'AK'), k.dosya_ref, `Cevap: ${g.supheli}. İş durduruldu; numune ve analiz yapılacak.`, o.kullanici]);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: durdu ? 'Keşif Durduruldu' : 'Keşif Tamamlandı', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, yeni: { cikis: g.cikis, supheli: g.supheli }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    });
    return { durum: durdu ? 'Durduruldu' : 'Tamamlandı' };
  });

  // YG-037, YG-130: önem bulguya verilir; dosya önceliği en ağır bulgudan önerilir. Konum bağlamsız olamaz.
  // YG-128: teyit bekleyen bulgu Teknik Uzman veya Dosya Sorumlusunca ayrıştırılır; yeni bilgi türü ve gerekçe izde kalır.
  s.post('/bulgu/:id/teyit', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { bilgiTuru?: string; gerekce?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    const bu = (await b.db.query(`SELECT dosya_ref, bilgi_turu FROM bulgu WHERE kimlik = $1 AND teyit_bekliyor`, [id])).rows[0];
    if (!bu || !(await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)') AND bitis_zamani IS NULL`, [bu.dosya_ref, o.kullanici])).rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!['Doğrulanmış Olgu', 'Beyan', 'İlk Gözlem', 'Teknik Varsayım'].includes(g.bilgiTuru ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Ayrıştırılan bilgi türünü ve teyit gerekçesini giriniz.' });
    // DNT-57: teyit yalnız teyit bekleyen bulguya yazılır; eşzamanlı ikinci teyit ilkinin bilgi türünü değiştirmez.
    if (!(await b.db.query(`UPDATE bulgu SET bilgi_turu = $2, teyit_bekliyor = false, teyit_eden_ref = $3, teyit_zamani = now() WHERE kimlik = $1 AND teyit_bekliyor`, [id, g.bilgiTuru, o.kullanici])).rowCount) return y.code(409).send({ hata: 'Bulgu teyit beklemiyor.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bulgu Teyidi', nesneTuru: 'Bulgu', nesneKimligi: id, eski: { bilgiTuru: bu.bilgi_turu }, yeni: { bilgiTuru: g.bilgiTuru }, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  s.post('/dosya/:id/bulgu', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { konum?: string; bolge?: string; aciklama?: string; etiket?: string; bilgiTuru?: string; onem?: string; islevEtkisi?: string; brans?: string; yonlendirme?: string; sorumlu?: string; hedefTarih?: string; beyanlaCelisen?: boolean; tamZiya?: boolean; anaBulgu?: string; ekipman?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (!(await ekipRolleri(id, o.kullanici)).some((r) => ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü', 'Teknik Müdür'].includes(r))) return y.code(403).send({ hata: 'Bulguyu teknik ekip girer.' });
    if (!g.konum?.trim() || BAGLAMSIZ.test(g.konum.trim())) return y.code(400).send({ hata: 'Konum referansını bölge veya referans hattına göre yazmanızı rica ederiz.' });
    if (!g.aciklama?.trim()) return y.code(400).send({ hata: 'Bulgu açıklaması zorunludur.' });
    { const h = await (await import('./brans.js')).bransHatasi(b.db, g.brans?.trim()); if (h) return y.code(400).send({ hata: h }); } // YG-664
    if (!(await (await import('./yat_ekipman.js')).ekipmanYataAit(b.db, id, g.ekipman))) return y.code(400).send({ hata: 'Ekipman bu yatta kayıtlı değildir.' }); // YG-001
    const lst = async (k: string, v?: string) => Boolean((await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = $1 AND deger = $2`, [k, v ?? ''])).rowCount);
    if (!(await lst('LST_BULGU_ETIKETI', g.etiket)) || !(await lst('LST_BILGI_TURU', g.bilgiTuru)) || !(await lst('LST_HASAR_ONEMI', g.onem)) || !(await lst('LST_BULGU_YONLENDIRME', g.yonlendirme))) return y.code(400).send({ hata: 'Etiket, bilgi türü, önem ve yönlendirme listeden seçilir.' });
    if (!g.sorumlu || !g.hedefTarih || !(await dosyaErisimi(b.db, g.sorumlu, id))) return y.code(400).send({ hata: 'Yönlendirme sorumlusu ve hedef tarihi zorunludur.' });
    const r = await islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, 'B', 3);
      const k = (await c.query(`INSERT INTO bulgu (bulgu_no, dosya_ref, kesif_ref, konum_referansi, bolge_kodu, ana_bulgu_ref, aciklama, bulgu_etiketi, bilgi_turu, hasar_onem_derecesi, islev_etkisi, teknik_brans, yonlendirme, yonlendirme_sorumlu_ref, yonlendirme_hedef_tarihi, beyanla_celisen, tam_ziya_onerisi, olusturan_ref)
        VALUES ($1,$2,(SELECT kimlik FROM kesif WHERE dosya_ref = $2 AND durum = 'Planlandı' ORDER BY olusturma_zamani DESC LIMIT 1),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING kimlik, bulgu_no`,
        [no, id, g.konum!.trim(), g.bolge?.trim() || null, g.anaBulgu || null, g.aciklama!.trim(), g.etiket, g.bilgiTuru, g.onem, g.islevEtkisi?.trim() || null, g.brans?.trim() || null, g.yonlendirme, g.sorumlu, g.hedefTarih, Boolean(g.beyanlaCelisen), Boolean(g.tamZiya), o.kullanici])).rows[0];
      if (g.ekipman) await c.query(`UPDATE bulgu SET ekipman_ref = $2 WHERE bulgu_no = $1 AND dosya_ref = $3`, [no, g.ekipman, id]); // YG-001
      const oneriS = ONEM_ONCELIK[g.onem!]!;
      const mevcut = d.onerilen_oncelik;
      if (!mevcut || ONCELIK_SIRA.indexOf(oneriS) > ONCELIK_SIRA.indexOf(mevcut)) await dosyaAlanYaz(c, id, { onerilen_oncelik: oneriS });
      // YG-129: beyanla çelişen bulgu tarafsız kaydedilir ve sigortaya bildirilmek üzere Dosya Sorumlusuna düşer. Bulgu Tam Ziya önerisi de sigortacıya gider.
      if ((g.beyanlaCelisen || g.tamZiya) && d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Sigorta Bildirimi', kategori: 'gorev', baslik: `${d.dosya_no} · ${g.tamZiya ? 'Tam Ziya Önerisi' : 'Beyanla Çelişen Bulgu'} Sigortaya Bildirilecek`, ozet: k.bulgu_no, oncelik: 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Bulgu', nesneKimligi: k.kimlik });
      // YG-128: beyan ile gözlem ayrıştırılamıyorsa (Çelişkili Bilgi) kayıt teyit bekler.
      if (g.bilgiTuru === 'Çelişkili Bilgi') await c.query(`UPDATE bulgu SET teyit_bekliyor = true WHERE kimlik = $1`, [k.kimlik]);
      if (g.onem === 'Kritik') await (await import('./kritik_bulgu.js')).kritikBulguBildir(c, { dosya: id, dosyaNo: d.dosya_no, bulgu: k.kimlik, bulguNo: k.bulgu_no, aciklama: g.aciklama!.trim(), yapan: o.kullanici }); // YG-545
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Bulgu Kaydedildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { no: k.bulgu_no, onem: g.onem }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: k.kimlik, bulguNo: k.bulgu_no, onerilenOncelik: oneriS };
    });
    return r;
  });

  /** FOT-2: kalem başına fotoğraf sınırı; parametre yoksa 10. */
  const fotoKalemSiniri = async (db: typeof b.db) => { const v = Number((await db.query(`SELECT deger FROM sistem_parametresi WHERE kod = 'foto_kalem_siniri'`)).rows[0]?.deger); return Number.isFinite(v) && v > 0 ? v : 10; };
  // YG-503, YG-1452: yönlendirmeli fotoğraf. Numara Dosya no-Gnnnn; çekilemeyen kare neden ister, hasar bölgesi karesi geçilemez.
  s.post('/dosya/:id/gorsel', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { belge?: string; asama?: string; kalem?: string; tur?: string; bolge?: string; zaman?: string; konum?: string; olcek?: string; bulgu?: string; aciklama?: string; cekilemedi?: string; cekilemediAciklama?: string; cihazZamani?: string; yerelSira?: number; cevrimDisi?: boolean; isKalemi?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    const lst = async (k: string, v?: string) => Boolean((await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = $1 AND deger = $2`, [k, v ?? ''])).rowCount);
    if (!(await lst('LST_FOTO_ASAMA', g.asama)) || !(await lst('LST_FOTO_CEKIM_KALEMI', g.kalem))) return y.code(400).send({ hata: 'Aşama ve çekim kalemi listeden seçilir.' });
    const bolgeKalemi = KANIT_ZORUNLU.includes(g.kalem!);
    if (bolgeKalemi && !g.bolge?.trim()) return y.code(400).send({ hata: 'Bölge kalemlerinde bölge kodu zorunludur.' });
    if (g.cekilemedi) {
      if (bolgeKalemi) return y.code(400).send({ hata: 'Hasar veya iş bölgesi fotoğrafını eklemenizi rica ederiz.' });
      if (!(await lst('LST_FOTO_CEKILEMEDI_NEDENI', g.cekilemedi))) return y.code(400).send({ hata: 'Çekilememe nedenini seçiniz.' });
      if (g.cekilemedi === 'Diğer' && !g.cekilemediAciklama?.trim()) return y.code(400).send({ hata: 'Çekilemedi nedeni Diğer seçildiğinde Açıklama zorunludur. Eksik: Açıklama.', eksik: ['Açıklama'] }); // İZL-7, ZOR-1
      await b.db.query(`INSERT INTO gorsel_kanit (dosya_ref, asama, cekim_kalemi, ceken_ref, cekilemedi_nedeni, cekilemedi_aciklama) VALUES ($1,$2,$3,$4,$5,$6)`, [id, g.asama, g.kalem, o.kullanici, g.cekilemedi, g.cekilemediAciklama?.trim() || null]);
      return { tamam: true };
    }
    if (g.kalem === 'Bölge – Yakın Plan (Ölçekli)' && !g.olcek?.trim()) return y.code(400).send({ hata: 'Yakın planda ölçek referansı zorunludur.' });
    if (!g.belge || !UUID.test(g.belge) || !(await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2`, [g.belge, id])).rowCount) return y.code(400).send({ hata: 'Fotoğrafı dosyaya yükleyip seçiniz.' });
    // YG-1271: saha fotoğrafı yalnız uygulama içi kamerayla çekilmiş olur; galeriden yüklenen dosya kabul edilmez. Konum çekimden gelir.
    const ck = (await b.db.query(`SELECT kamera_cekimi, cekim_enlem, cekim_boylam FROM belge_surum WHERE belge_ref = $1 ORDER BY surum_no DESC LIMIT 1`, [g.belge])).rows[0];
    if (!ck?.kamera_cekimi) return y.code(409).send({ hata: 'Saha fotoğrafı uygulama içinden "Fotoğraf Çek" ile çekilmelidir; galeriden yüklenen dosya kabul edilmez.', islem: 'Fotoğraf Çek', hedef: 'gr-c' });
    if (!g.konum && ck.cekim_enlem !== null) g.konum = `${Number(ck.cekim_enlem)}, ${Number(ck.cekim_boylam)}`;
    // YG-381: iş kalemi dosyanın teklifinden seçilir; aynı görsel başka iş kaleminin kanıtı olamaz.
    if (g.isKalemi) {
      if (!UUID.test(g.isKalemi) || !(await b.db.query(`SELECT 1 FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi f ON f.kimlik = k.teklif_ref WHERE k.kimlik = $1 AND f.dosya_ref = $2`, [g.isKalemi, id])).rowCount) return y.code(400).send({ hata: 'İş kalemi bu dosyanın teklifinden seçilir.' });
      if ((await b.db.query(`SELECT 1 FROM gorsel_kanit WHERE belge_ref = $1 AND is_kalemi_ref IS NOT NULL AND is_kalemi_ref <> $2 LIMIT 1`, [g.belge, g.isKalemi])).rowCount) return y.code(409).send({ hata: 'Bu görsel başka bir iş kaleminin kanıtıdır; bu iş için ayrı bir görsel yüklemenizi rica ederiz.' });
    }
    const rol = (await ekipRolleri(id, o.kullanici))[0] ?? null;
    // YG-503: çekim zamanı sunucu saatine göre doğrulanır. Cihaz gönderim anındaki saatini bildirir; fark 5 dakikayı aşarsa çekim zamanı farkla düzeltilir.
    const simdi = Date.now(); const yerelSira = Number.isInteger(g.yerelSira) ? g.yerelSira! : null;
    const cz = g.cihazZamani ? new Date(g.cihazZamani).getTime() : NaN; const z = g.zaman ? new Date(g.zaman).getTime() : NaN;
    if ((g.zaman && Number.isNaN(z)) || (g.cihazZamani && Number.isNaN(cz))) return y.code(400).send({ hata: 'Çekim ve cihaz zamanı geçerli tarih-saat olmalıdır.' });
    const fark = Number.isNaN(cz) ? null : Math.round((simdi - cz) / 1000);
    const cekim = Number.isNaN(z) ? simdi : z + (fark !== null && Math.abs(fark) > 300 ? fark * 1000 : 0);
    const dogrulama = Number.isNaN(z) ? 'Sunucu Saati' : fark === null ? 'Doğrulanamadı' : Math.abs(fark) > 300 ? 'Sapma Düzeltildi' : 'Doğrulandı';
    if (cekim > simdi + 300_000) return y.code(400).send({ hata: 'Çekim zamanı ileri bir tarih görünmektedir; cihaz saatini kontrol etmenizi rica ederiz.' });
    if (yerelSira !== null) { // çevrim dışı kuyruk yeniden gönderirse aynı kayıt döner
      const v = (await b.db.query(`SELECT gorsel_no FROM gorsel_kanit WHERE dosya_ref = $1 AND ceken_ref = $2 AND yerel_sira_no = $3`, [id, o.kullanici, yerelSira])).rows[0];
      if (v) return { gorselNo: v.gorsel_no, tekrar: true };
    }
    // FOT-2 (CEO onaylı): bir kaleme aynı aşamada birden çok fotoğraf eklenir; üst sınır sistem parametresidir (foto_kalem_siniri, varsayılan 10).
    const sinir = await fotoKalemSiniri(b.db);
    if (Number((await b.db.query(`SELECT count(*) AS n FROM gorsel_kanit WHERE dosya_ref = $1 AND asama = $2 AND cekim_kalemi = $3 AND gorsel_no IS NOT NULL`, [id, g.asama, g.kalem])).rows[0].n) >= sinir) return y.code(409).send({ hata: `Bu çekim kalemine bu aşamada en çok ${sinir} fotoğraf eklenir.` });
    return islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, 'G', 4);
      const k = (await c.query(`INSERT INTO gorsel_kanit (gorsel_no, dosya_ref, belge_ref, cekim_zamani, ceken_ref, ceken_rol, konum, asama, cekim_kalemi, cekim_turu, bolge_kodu, olcek_referansi, bulgu_ref, aciklama, cihaz_saati_farki_sn, saat_dogrulamasi, yerel_sira_no, senkron_zamani) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING gorsel_no`,
        [no, id, g.belge, new Date(cekim), o.kullanici, rol, g.konum ?? null, g.asama, g.kalem, g.tur ?? null, g.bolge?.trim() || null, g.olcek?.trim() || null, g.bulgu || null, g.aciklama?.trim() || null, fark, dogrulama, yerelSira, g.cevrimDisi || yerelSira !== null ? new Date(simdi) : null])).rows[0];
      if (g.isKalemi) await c.query(`UPDATE gorsel_kanit SET is_kalemi_ref = $2 WHERE gorsel_no = $1`, [k.gorsel_no, g.isKalemi]); // YG-381
      return { gorselNo: k.gorsel_no, saatDogrulamasi: dogrulama };
    });
  });

  s.get('/dosya/:id/is-kalemleri', oturumlu, async (i, y) => { // YG-381: fotoğrafın bağlanacağı iş kalemleri
    const { id } = i.params as { id: string };
    if (!(await getir(id, i.oturum!.kullanici))) return yok(y);
    return (await b.db.query(`SELECT k.kimlik, f.teklif_no, k.sira_no, k.aciklama FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi f ON f.kimlik = k.teklif_ref WHERE f.dosya_ref = $1 AND k.bedel_turu <> 'Masraf' ORDER BY f.teklif_no, k.sira_no`, [id])).rows;
  });

  // YG-134: numune devir zinciri. İlk devirde numune numarası (Dosya no-NMnnn) verilir; sonraki el değiştirmeler önceki devre bağlanır. Kayıt silinmez.
  s.post('/dosya/:id/numune-devri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { numune?: string; tanim?: string; bolge?: string; teslimAlan?: string; amac?: string; aciklama?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (!(await ekipRolleri(id, o.kullanici)).length) return y.code(403).send({ hata: 'Numune devrini dosya ekibi kaydeder.' });
    if (!g.teslimAlan?.trim() || !g.amac?.trim()) return y.code(400).send({ hata: 'Teslim alan ve devir amacı zorunludur.' });
    if (!g.numune) { const ke = await kesifIzinEngeli(b.db, id, 'Numune alma'); if (ke) return y.code(409).send({ hata: ke }); } // YG-056: yeni numune
    return islem(async (c) => {
      if (g.numune) {
        const s = (await c.query(`SELECT kimlik, numune_tanimi, alindigi_bolge FROM numune_devri WHERE dosya_ref = $1 AND numune_no = $2 ORDER BY devir_zamani DESC LIMIT 1`, [id, g.numune])).rows[0];
        if (!s) throw Object.assign(new Error('Numune bulunamadı.'), { statusCode: 404 });
        await c.query(`INSERT INTO numune_devri (numune_no, dosya_ref, numune_tanimi, alindigi_bolge, teslim_eden_ref, teslim_alan, amac, onceki_ref, aciklama) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [g.numune, id, s.numune_tanimi, s.alindigi_bolge, o.kullanici, g.teslimAlan!.trim(), g.amac!.trim(), s.kimlik, g.aciklama?.trim() || null]);
        return { numuneNo: g.numune };
      }
      if (!g.tanim?.trim()) throw Object.assign(new Error('Numune tanımı zorunludur.'), { statusCode: 400 });
      const no = await altNumara(c, d.dosya_no, 'NM', 3);
      await c.query(`INSERT INTO numune_devri (numune_no, dosya_ref, numune_tanimi, alindigi_bolge, teslim_eden_ref, teslim_alan, amac, aciklama) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [no, id, g.tanim.trim(), g.bolge?.trim() || null, o.kullanici, g.teslimAlan!.trim(), g.amac!.trim(), g.aciklama?.trim() || null]);
      return { numuneNo: no };
    });
  });
  s.get('/dosya/:id/numune-devri', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    if (!(await getir(id, o.kullanici))) return yok(y);
    return (await b.db.query(`SELECT n.numune_no, n.numune_tanimi, n.alindigi_bolge, k.ad_soyad teslim_eden, n.teslim_alan, n.amac, n.aciklama, n.devir_zamani FROM numune_devri n JOIN kullanici_hesabi k ON k.kimlik = n.teslim_eden_ref WHERE n.dosya_ref = $1 ORDER BY n.numune_no, n.devir_zamani`, [id])).rows;
  });

  // YG-134: ham veri korunur; kalibrasyonu uygun olmayan cihaz kesin değer sayılmaz; sınır dışı sonuçta ikinci doğrulayan zorunlu.
  s.post('/dosya/:id/olcum', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { nokta?: string; buyukluk?: string; birim?: string; yontem?: string; cihaz?: string; kalibrasyon?: string; ham?: string; deger?: number; nominal?: number; tolerans?: number; gecerlilik?: string; ikinci?: string; zaman?: string; bulgu?: string; onceki?: string; gerekce?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (!g.nokta?.trim() || !g.buyukluk?.trim() || !g.birim?.trim() || !g.yontem?.trim() || !g.cihaz?.trim() || !g.ham?.trim() || typeof g.deger !== 'number') return y.code(400).send({ hata: 'Ölçüm noktası, büyüklük, birim, yöntem, cihaz, ham veri ve değer zorunludur.' });
    if (!['Geçerli', 'Saha doğrulaması', 'Süresi geçmiş'].includes(g.kalibrasyon ?? '')) return y.code(400).send({ hata: 'Kalibrasyon durumunu seçiniz.' });
    if (!['Geçerli', 'Sınırlı', 'Geçersiz'].includes(g.gecerlilik ?? '')) return y.code(400).send({ hata: 'Geçerliliği seçiniz.' });
    if (g.kalibrasyon === 'Süresi geçmiş' && g.gecerlilik === 'Geçerli') return y.code(400).send({ hata: 'Kalibrasyonu geçmiş cihaz sonucu kesin değer olarak değil, bilgi olarak kaydedilir.' });
    const sinirDisi = g.nominal !== undefined && g.tolerans !== undefined && Math.abs(g.deger - g.nominal) > g.tolerans;
    if (sinirDisi && (!g.ikinci || g.ikinci === o.kullanici)) return y.code(400).send({ hata: 'Sınır dışı sonuçta farklı bir ikinci doğrulayan zorunludur.' });
    if (g.gecerlilik === 'Geçersiz' && !g.gerekce?.trim()) return y.code(400).send({ hata: 'Geçersizlik gerekçesi zorunludur.' });
    if (!(await (await import('./is_emri_bag.js')).isEmriGecerli(b.db, id, ((i.body ?? {}) as { isEmri?: string }).isEmri))) return y.code(400).send({ hata: 'İş emri bu dosyada bulunamadı veya geçerli değildir.' }); // YG-384
    return islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, 'OL', 3);
      await c.query(`INSERT INTO olcum_kaydi (olcum_no, dosya_ref, bulgu_ref, olcum_noktasi, olculen_buyukluk, birim, yontem, cihaz, kalibrasyon_durumu, ham_veri, ozet_deger, nominal_deger, tolerans, gecerlilik, sinir_disi, ikinci_dogrulayan_ref, olcum_zamani, olcen_ref, onceki_ref, gecersizlik_gerekcesi) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [no, id, g.bulgu || null, g.nokta!.trim(), g.buyukluk!.trim(), g.birim!.trim(), g.yontem!.trim(), g.cihaz!.trim(), g.kalibrasyon, g.ham, g.deger, g.nominal ?? null, g.tolerans ?? null, g.gecerlilik, sinirDisi, g.ikinci ?? null, g.zaman ? new Date(g.zaman) : new Date(), o.kullanici, g.onceki ?? null, g.gerekce?.trim() || null]);
      { const ie = ((i.body ?? {}) as { isEmri?: string }).isEmri; if (ie) await c.query(`UPDATE olcum_kaydi SET is_emri_ref = $2 WHERE olcum_no = $1`, [no, ie]); } // YG-384 (yukarıda doğrulandı)
      return { olcumNo: no, sinirDisi };
    });
  });

  // YG-132: hasar bölgesi; altlık çizim ve yeni sürüm. Önceki sınır silinmez (YG-131).
  s.post('/dosya/:id/bolge', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { kod?: string; gorunus?: string[]; isaret?: unknown; hat?: string; boyuna?: string; enine?: string; miktar?: number; birim?: string; incelenmedi?: boolean };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (!/^[A-Z]{1,2}[0-9]{1,3}$/.test(g.kod ?? '')) return y.code(400).send({ hata: 'Bölge kodu S1, P1 biçiminde olmalıdır.' });
    if (!g.gorunus?.length || !g.isaret || !g.hat?.trim() || !g.boyuna?.trim()) return y.code(400).send({ hata: 'Görünüş, çizim, referans hat ve boyuna konum zorunludur.' });
    const r = await b.db.query(`INSERT INTO hasar_bolgesi (dosya_ref, bolge_kodu, gorunus, cizim_isaret, referans_hat, boyuna_konum_m, enine_konum_cm, alan_miktar, birim, surum, incelenmedi, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,(SELECT coalesce(max(surum), 0) + 1 FROM hasar_bolgesi WHERE dosya_ref = $1 AND bolge_kodu = $2),$10,$11) RETURNING surum`,
      [id, g.kod, g.gorunus, JSON.stringify(g.isaret), g.hat.trim(), g.boyuna.trim(), g.enine?.trim() || null, g.miktar ?? null, g.birim ?? null, Boolean(g.incelenmedi), o.kullanici]);
    return { surum: r.rows[0].surum };
  });

  // YG-135: Uygun değilse açıklama; kritik maddede kanıt. Onayın hazırlayan dışında bir kişi tarafından verilmesini rica ederiz.
  s.post('/dosya/:id/kontrol-listesi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { kod } = (i.body ?? {}) as { kod?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    const m = (await b.db.query(`SELECT deger, substring(aciklama FROM '(?:Kanıt|Kayıt/Kabul):\\s*(.+)$') kanit FROM deger_listesi WHERE liste_kodu = 'LST_KONTROL_LISTESI_MADDESI' AND deger LIKE $1 || ' / %' ORDER BY sira`, [kod ?? ''])).rows;
    if (!m.length) return y.code(400).send({ hata: 'Kontrol listesini seçiniz.' });
    return islem(async (c) => {
      const no = `${d.dosya_no}-${kod}-${String((await c.query(`SELECT count(*)::int + 1 n FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 AND kontrol_listesi = $2`, [id, kod])).rows[0].n).padStart(2, '0')}`;
      const k = (await c.query(`INSERT INTO kontrol_listesi_kaydi (kayit_no, dosya_ref, kontrol_listesi, hazirlayan_ref) VALUES ($1,$2,$3,$4) RETURNING kimlik`, [no, id, kod, o.kullanici])).rows[0];
      for (const r of m) await c.query(`INSERT INTO kontrol_listesi_maddesi (kayit_ref, madde, sorumlu_ref, kanit_tanimi) VALUES ($1,$2,$3,$4)`, [k.kimlik, r.deger, o.kullanici, r.kanit?.trim() || null]); // YG-613
      return { kimlik: k.kimlik, kayitNo: no, maddeler: m.map((r) => r.deger as string) };
    });
  });
  s.post('/kontrol-listesi/:id/madde', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { madde?: string; sonuc?: string; aciklama?: string; kanit?: string };
    g.sonuc = klSonuc(g.sonuc); // YG-685
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT dosya_ref, statu FROM kontrol_listesi_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.statu !== 'Taslak') return y.code(409).send({ hata: k.statu === 'İptal' ? 'Kontrol listesi iptal edilmiştir.' : 'Kayıt tamamlanmıştır.' });
    if (!(KL_SONUC as readonly string[]).includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçiniz: Evet, Hayır, Uygulanmaz.' });
    if (g.sonuc === 'Hayır' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Hayır yanıtında açıklama zorunludur.' });
    // YG-613: kanıt tanımlı maddede Uygun sonucu, dosyaya yüklenmiş kanıt belgesi olmadan kabul edilmez.
    const md = (await b.db.query(`SELECT kanit_tanimi, kanit_belge_ref, kritik FROM kontrol_listesi_maddesi WHERE kayit_ref = $1 AND madde = $2`, [id, g.madde])).rows[0];
    if (!md) return y.code(404).send({ hata: 'Madde bulunamadı.' });
    if (g.kanit && !(UUID.test(g.kanit) && (await b.db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Dosya' AND bag_kimligi = $2::text`, [g.kanit, k.dosya_ref])).rowCount)) return y.code(400).send({ hata: 'Kanıt bu dosyaya yüklenmiş bir belge olmalıdır.' });
    if (g.sonuc === 'Evet' && md.kritik && !md.kanit_tanimi && !g.kanit && !md.kanit_belge_ref) return y.code(400).send({ hata: 'Kritik madde kanıt ister; kutunun işaretlenmesi kanıt sayılmaz. Kanıt belgesini eklemenizi rica ederiz.' }); // YG-135
    if (g.sonuc === 'Evet' && md.kanit_tanimi && !g.kanit && !md.kanit_belge_ref) return y.code(400).send({ hata: `Bu madde kanıt ister (${md.kanit_tanimi}); kutunun işaretlenmesi kanıt sayılmaz. Kanıt belgesini ekleyiniz.` });
    const r = await b.db.query(`UPDATE kontrol_listesi_maddesi SET sonuc = $3, aciklama = $4, kanit_belge_ref = coalesce($5, kanit_belge_ref), kanit_kontrol_eden_ref = NULL, kanit_kontrol_zamani = NULL WHERE kayit_ref = $1 AND madde = $2`, [id, g.madde, g.sonuc, g.aciklama?.trim() || null, g.kanit || null]);
    if (!r.rowCount) return y.code(404).send({ hata: 'Madde bulunamadı.' });
    return { tamam: true };
  });
  s.post('/kontrol-listesi/:id/tamamla', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { eksikler } = (i.body ?? {}) as { eksikler?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT dosya_ref FROM kontrol_listesi_kaydi WHERE kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    const h = await kontrolListesiTamamla(b.db, id, o.kullanici, eksikler);
    return h ? y.code(h[0]).send({ hata: h[1] }) : { tamam: true };
  });
  // S7 (kılavuz yürüyüşü): yanlış açılan taslak liste Teslim kapısını kilitliyordu. Onaylanmamış listeyi Dosya Sorumlusu veya listeyi açan kişi gerekçeyle iptal eder; kayıt silinmez, durumu İptal olur.
  s.post('/kontrol-listesi/:id/iptal', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const gerekce = String((i.body as { gerekce?: string } | undefined)?.gerekce ?? '').trim();
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT k.dosya_ref, k.hazirlayan_ref, k.statu, k.kayit_no, d.dosya_sorumlusu_ref FROM kontrol_listesi_kaydi k JOIN dosya d ON d.kimlik = k.dosya_ref WHERE k.kimlik = $1`, [id])).rows[0];
    if (!k || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.hazirlayan_ref !== o.kullanici && k.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Kontrol listesini Dosya Sorumlusu veya listeyi açan kişi iptal eder.' });
    if (!gerekce) return y.code(400).send({ hata: 'İptal gerekçesini yazmanızı rica ederiz.' });
    if (!(await b.db.query(`UPDATE kontrol_listesi_kaydi SET statu = 'İptal', iptal_gerekcesi = $2, iptal_eden_ref = $3, iptal_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak'`, [id, gerekce.slice(0, 1000), o.kullanici])).rowCount) return y.code(409).send({ hata: k.statu === 'İptal' ? 'Kontrol listesi iptal edilmiştir.' : 'Onaylanmış kontrol listesi iptal edilmez.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Kontrol Listesi İptal Edildi', nesneTuru: 'Kontrol Listesi', nesneKimligi: id, eski: { statu: 'Taslak' }, yeni: { statu: 'İptal', kayitNo: k.kayit_no }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  s.get('/dosya/:id/saha', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    const q = (t: string) => b.db.query(t, [id]).then((r) => r.rows);
    const ustKademe = Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND (x.kademe = 'Direktör' OR x.rol_adi IN ('CEO', 'Genel Müdür Yardımcısı')) LIMIT 1`, [o.kullanici])).rowCount);
    return {
      onizlemede: onizlemeHesabiMi((await b.db.query(`SELECT e_posta FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.e_posta), // ONY-1: önizleme hesabında onay verilemez notu
      // YK-1: onaylar / tamamlar bayrakları kayıt uçlarının denetimiyle aynıdır; sorumlu ve hazırlayan kimliği ekrana gönderilmez.
      kesifler: await Promise.all((await b.db.query(`SELECT kimlik, amac_kapsam, durum, planlanan_baslangic, planlanan_bitis, cikis_durumu, supheli_malzeme, plan_onay_zamani, izinli_islemler, yapilan_islemler, dosya_ref, olusturan_ref, sorumlu_ref FROM kesif WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`, [id])).rows.map(async ({ dosya_ref, olusturan_ref, sorumlu_ref, ...k }) => ({ ...k, onaylar: k.durum === 'Planlandı' && !k.plan_onay_zamani && !(await planOnayEngeli({ dosya_ref, olusturan_ref }, o.kullanici)), onayBekleyen: k.durum === 'Planlandı' && !k.plan_onay_zamani ? await planOnaylayan({ dosya_ref, olusturan_ref }, o.kullanici) : null, tamamlar: sorumlu_ref === o.kullanici }))),
      bulgular: await q(`SELECT kimlik, bulgu_no, ekipman_ref, konum_referansi, bolge_kodu, aciklama, hasar_onem_derecesi, bulgu_etiketi, bilgi_turu, yonlendirme, tam_ziya_onerisi, beyanla_celisen, sigortaciya_bildirim_zamani, teyit_bekliyor FROM bulgu WHERE dosya_ref = $1 ORDER BY bulgu_no`),
      fotoKalemSiniri: await fotoKalemSiniri(b.db), // FOT-2
      gorseller: await q(`SELECT g.gorsel_no, g.asama, g.cekim_kalemi, g.bolge_kodu, g.cekilemedi_nedeni, g.cekim_zamani, g.belge_ref FROM gorsel_kanit g WHERE g.dosya_ref = $1 ORDER BY g.olusturma_zamani`),
      olcumler: await q(`SELECT olcum_no, olcum_noktasi, olculen_buyukluk, ozet_deger, birim, gecerlilik, sinir_disi FROM olcum_kaydi WHERE dosya_ref = $1 ORDER BY olcum_no`),
      bolgeler: await q(`SELECT DISTINCT ON (bolge_kodu) bolge_kodu, gorunus, referans_hat, boyuna_konum_m, enine_konum_cm, alan_miktar, birim, cizim_isaret, surum, incelenmedi FROM hasar_bolgesi WHERE dosya_ref = $1 ORDER BY bolge_kodu, surum DESC`),
      kontrolListeleri: await q(`SELECT kimlik, kayit_no, kontrol_listesi, statu FROM kontrol_listesi_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani`),
      fotoEksik: await fotoEksikleri(b.db, id),
      // U4 (K39, Y-07): keşfi firma yapıyorsa (açık keşif iş emri) LGM ekranında eksik fotoğraf uyarısı çıkmaz; fotoğrafları firma Teknik Raporda ekler.
      firmaKesfi: Boolean((await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('İptal', 'Yerine Geçti') LIMIT 1`, [id])).rowCount),
      kesifIsEmriGerekir: await kesifIsEmriGerekir(b.db, d), // DMO-1: yurt içinde keşif iş emri yokken plan formu yerine yönlendirme gösterilir
      garantiKayitlari: (await q(`SELECT kimlik, kayit_no, kayit_turu, statu, oncelik, yanit_son, karar, sikayet_sonucu FROM garanti_sikayet WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC`)).filter((g: { kayit_turu: string[] }) => ustKademe || !g.kayit_turu.some((x) => /ayıp/i.test(x))), // YG-1078
    };
  });

  // YG-075, YG-1436: askı, iptal, fesih ve devir tutanağı; Operasyon Müdürünün onayına düşer, imzasız iç onaydır.
  s.post('/dosya/:id/islem', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { tur?: string; neden?: string; gerekce?: string; talepEden?: string; yatDurumu?: string; yapilan?: string; bedel?: number; acik?: string; teslim?: string; devralan?: string; mucbir?: boolean };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Tutanağı Dosya Sorumlusu hazırlar.' });
    if (['Kapalı'].includes(d.statu)) return y.code(409).send({ hata: 'Dosya kapalıdır.' });
    if (!['Askı', 'İptal', 'Fesih', 'Devir'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'İşlem türünü seçiniz.' });
    if (!g.gerekce?.trim() || !g.talepEden?.trim() || !g.yatDurumu?.trim() || !g.yapilan?.trim() || !g.acik?.trim() || !g.teslim?.trim()) return y.code(400).send({ hata: 'Gerekçe, talep eden, yat durumu, yapılan işler, açık işler ve teslim edilenler zorunludur.' });
    if (g.tur !== 'Askı') {
      if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KAPANMA_NEDENI' AND deger = $1`, [g.neden ?? ''])).rowCount) return y.code(400).send({ hata: 'Kapanma nedenini seçiniz.' });
      if (g.tur === 'Devir' && (!g.devralan?.trim() || g.neden !== 'Devredildi')) return y.code(400).send({ hata: 'Devirde devralan taraf yazılır, neden Devredildi olur.' });
    }
    if ((await b.db.query(`SELECT 1 FROM dosya_islem_tutanagi WHERE dosya_ref = $1 AND durum = 'Onayda'`, [id])).rowCount) return y.code(409).send({ hata: 'Onayda bekleyen tutanak vardır.' });
    return islem(async (c) => {
      const t = (await c.query(`INSERT INTO dosya_islem_tutanagi (dosya_ref, islem_turu, kapanis_nedeni, gerekce, talep_eden, yat_durumu, yapilan_isler, yapilan_isler_bedeli, acik_isler, teslim_edilenler, devralan_taraf, mucbir_sebep, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING kimlik`,
        [id, g.tur, g.tur === 'Askı' ? null : g.neden, g.gerekce!.trim(), g.talepEden!.trim(), g.yatDurumu!.trim(), g.yapilan!.trim(), g.bedel ?? null, g.acik!.trim(), g.teslim!.trim(), g.devralan?.trim() || null, Boolean(g.mucbir), o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Dosya İşlemi', baslik: `${d.dosya_no} · ${g.tur} Tutanağı`, ozet: g.gerekce!.trim().slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Dosya İşlemi', nesneKimligi: t.kimlik });
      return { kimlik: t.kimlik, durum: 'Onaya Gönderildi' };
    });
  });

  // YG-148, YG-014: her Hayır eksiklik işareti üretir; zorunlu kayıt eksikken Kapalı olmaz. Aktarılmamış yazışma beyanı istenir. Onay Operasyon Müdüründe.
  // DGV-1 (CEO 24.12.2026): teknik kapanış ekranında açık doğan görevler; kaynak işi gerçekleşenler önce kapanır. Kartın sahibi veya Dosya Sorumlusu "Tamamlandı Olarak İşaretle" ile kapatır.
  s.get('/dosya/:id/dogan-gorevler', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await getir(id, o.kullanici); if (!d) return yok(y);
    await (await import('./ihbar.js')).doganGorevEsitle(b.db, id);
    const ds = d.dosya_sorumlusu_ref === o.kullanici;
    return (await b.db.query(`SELECT k.kimlik, regexp_replace(k.baslik, '^LGM-[0-9]{4}-[0-9]{2}-[0-9]{4} · ', '') ad, k.ozet, k.son_zaman,
        ($2 OR k.sahip_kullanici_ref = $3 OR EXISTS (SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a WHERE a.kullanici_ref = $3 AND a.atama_durumu = 'Aktif' AND a.rol_ref = k.sahip_rol_ref)) kapatabilir
      FROM is_karti k WHERE k.tur = 'Doğan Görev' AND k.nesne_kimligi = $1 AND k.durum IN ('Bekliyor', 'İade Edildi') ORDER BY k.olusturma_zamani`, [id, ds, o.kullanici])).rows;
  });
  s.post('/dosya/:id/kapanis', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { cikis?: string; neden?: string; yetkiKapsam?: boolean; uygulama?: boolean; testKabul?: boolean; acikKonu?: boolean; garanti?: boolean; arsiv?: boolean; yazismaBeyani?: boolean };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'Kapanış kontrolünü Dosya Sorumlusu hazırlar.' });
    if (!g.yazismaBeyani) return y.code(400).send({ hata: '"Bu dosyayla ilgili aktarılmamış yazışma yok" beyanını işaretleyiniz.' });
    if (!['Teknik Kapalı', 'Kapalı'].includes(g.cikis ?? '')) return y.code(400).send({ hata: 'Çıkış statüsünü seçiniz.' });
    if (g.cikis === 'Teknik Kapalı' && d.statu !== 'Aktif') return y.code(409).send({ hata: 'Teknik kapanış Aktif dosyada yapılır.' });
    if (g.cikis === 'Kapalı' && d.statu !== 'Teknik Kapalı') return y.code(409).send({ hata: 'Kapalı statüsüne Teknik Kapalı üzerinden geçilir; erken sonlandırmada tutanak düzenlenir.' });
    if (g.cikis === 'Kapalı' && !(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KAPANMA_NEDENI' AND deger = $1`, [g.neden ?? ''])).rowCount) return y.code(400).send({ hata: 'Kapanma nedenini seçiniz.' });
    const isaret: string[] = [];
    if (!g.yetkiKapsam) isaret.push('Kapanış Bekliyor');
    // YG-076: ON/EK iş emri yayımlanmadan kapanan dosyada uygulama, kabul ve garanti işaretleri aranmaz.
    const onVar = Boolean((await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK') AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal') LIMIT 1`, [id])).rowCount);
    if (!g.uygulama && onVar) isaret.push('Teknik Eksik');
    // DNT-137 (CEO 17.12.2026): onarım yapılmış dosyada yat teslim edilmeden (onaylı, onaysız, ıslak imzalı veya tam ziya teslim) teknik kapanış verilmez.
    if (g.cikis === 'Teknik Kapalı' && onVar && !(await b.db.query(`SELECT 1 FROM teslim_kaydi WHERE dosya_ref = $1 AND durum LIKE 'Teslim Edildi%' LIMIT 1`, [id])).rowCount) isaret.push('Teslim Bekliyor');
    if (!g.testKabul && onVar) isaret.push('Kabul Bekliyor');
    if (!g.acikKonu) isaret.push('Açık Görev');
    if (!g.garanti && onVar) isaret.push('Garanti Bağı Eksik');
    if (!g.arsiv && g.cikis === 'Kapalı') isaret.push('Arşiv Bekliyor');
    const kapi = await kapanisEksikleri(b.db, d, g.neden ?? null);
    for (const k of KAPILAR_KAPANIS) { const h = await k(b.db, d, g.cikis!); if (h) kapi.push(h); }
    if (isaret.length || kapi.length) return y.code(409).send({ hata: `Kapanış için eksikler: ${[...new Set([...isaret, ...kapi])].join(', ')}.${kapi.some((x) => x.startsWith('Açık Doğan Görev')) ? ' Açık doğan görevleri Bugün sayfasındaki kartlarında işi yapıp Tamamlandı diyerek kapatınız.' : ''}`, eksikler: [...new Set([...isaret, ...kapi])] });
    return islem(async (c) => {
      // DNT-115: aynı dosyada onay bekleyen kapanış varken ikinci kapanış kontrolü (ve ikinci onay kartı) açılmaz.
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('kapanis:' || $1))`, [id]);
      if ((await c.query(`SELECT 1 FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Dosya Kapanışı' AND k.durum = 'Bekliyor' AND x.dosya_ref = $1 LIMIT 1`, [id])).rowCount) throw Object.assign(new Error('Bu dosyanın kapanışı zaten onay beklemektedir.'), { statusCode: 409 });
      // DNT-115: hazırlayana iade edilmiş eski kapanış kontrolü geri çekilir; eski karta "Yeniden Gönder" denip ikinci bekleyen kart oluşmaz.
      for (const x of (await c.query(`SELECT k.nesne_kimligi FROM is_karti k JOIN kapanis_kontrolu x ON x.kimlik::text = k.nesne_kimligi WHERE k.tur = 'Dosya Kapanışı' AND k.durum = 'İade Edildi' AND x.dosya_ref = $1`, [id])).rows)
        await kartlariKapat(c, { tur: 'Dosya Kapanışı', nesne: x.nesne_kimligi, durum: ['İade Edildi'] }, 'Geri Çekildi');
      const t = (await c.query(`INSERT INTO kapanis_kontrolu (dosya_ref, hazirlayan_ref, yetki_kapsam_kontrolu, uygulama_kontrolu, test_kabul_kontrolu, acik_konu_kontrolu, garanti_kontrolu, arsiv_kontrolu, yazisma_beyani, cikis_statusu, kapanma_nedeni) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9,$10) RETURNING kimlik`,
        [id, o.kullanici, Boolean(g.yetkiKapsam), Boolean(g.uygulama), Boolean(g.testKabul), Boolean(g.acikKonu), Boolean(g.garanti), Boolean(g.arsiv), g.cikis, g.cikis === 'Kapalı' ? g.neden : null])).rows[0]; // DNT-114: kayda kullanıcının işaretlediği yazılır
      { const fm = (await zorunluFormlar(c, id)).filter((x) => !x.var).map((x) => x.kod); if (fm.length) await c.query(`UPDATE kapanis_kontrolu SET eksiklik_isaretleri = $2 WHERE kimlik = $1`, [t.kimlik, fm]); } // YG-635: kayda geçer, kapanışı durdurmaz
      await kartAc(c, { tur: 'Dosya Kapanışı', baslik: `${d.dosya_no} · ${g.cikis} Onayı`, ozet: g.neden ?? 'Teslim ve kabul tamam', hazirlayan: o.kullanici, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Kapanış Kontrolü', nesneKimligi: t.kimlik });
      return { kimlik: t.kimlik, durum: 'Onaya Gönderildi' };
    });
  });

  // YG-080: yeni bilgi, hata veya müşteri bildirimiyle ve Operasyon Müdürü onayıyla. Yeni çevrim; önceki kayıtlar korunur. YG-081: garanti dosyayı yeniden açmaz.
  s.post('/dosya/:id/yeniden-ac', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; gerekce?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.statu !== 'Kapalı') return y.code(409).send({ hata: 'Yalnız kapalı dosya yeniden açılır.' });
    if (d.kapanma_nedeni === 'Birleştirildi') return y.code(409).send({ hata: 'Birleştirilen dosyanın işlemlerini ana dosyadan yürütmenizi rica ederiz.' });
    // YG-151: yanıt alınamadığı için kapanan dosya kapanıştan sonra 90 gün içinde yeniden açılabilir.
    if (d.kapanma_nedeni === 'Müşteri Vazgeçti – Yanıt Alınamadı' && d.kapanis_zamani && Date.now() - new Date(d.kapanis_zamani).getTime() > 90 * 86_400_000) return y.code(409).send({ hata: 'Yanıt alınamadığı için kapanan dosya 90 gün içinde yeniden açılabilir; yeni ihbar açınız.' });
    if (!['Yeni Bilgi', 'Hata', 'Müşteri Bildirimi'].includes(g.tur ?? '') || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe türü ve açıklama zorunludur.' });
    return islem(async (c) => {
      const t = (await c.query(`INSERT INTO dosya_yeniden_acma (dosya_ref, gerekce_turu, gerekce, onceki_nedeni, talep_eden_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [id, g.tur, g.gerekce!.trim(), d.kapanma_nedeni, o.kullanici])).rows[0];
      await kartAc(c, { tur: 'Dosya Yeniden Açma', baslik: `${d.dosya_no} · Yeniden Açma`, ozet: g.gerekce!.trim().slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(c, 'Operasyon Müdürü')], nesneTuru: 'Yeniden Açma', nesneKimligi: t.kimlik });
      return { durum: 'Onaya Gönderildi' };
    });
  });

  // YG-024: mükerrer dosya silinmez; Birleştirildi nedeniyle kapanır, eski numara ana dosyaya yönlendirir, açık sayaç ve bekleyen onaylar ana dosyaya geçer.
  // YG-003: ayrı yetki veya bütçe gerektiren iş alt dosyada yürür; yatın geçmişi tek dosyada toplanmaz. Alt dosya ana talepten türetilen yeni talep numarasını alır.
  s.post('/dosya/:id/alt-dosya', { preHandler: izinGerekli(b, 'dosya.ata.operasyon') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tanim?: string; gerekce?: string };
    if (!UUID.test(id)) return yok(y);
    if (!g.tanim?.trim() || !g.gerekce?.trim()) return y.code(400).send({ hata: 'Alt dosyanın kısa teknik tanımı ve ayrı dosya gerekçesi (yetki/bütçe) zorunludur.' });
    const tanim = g.tanim.trim(), gerekce = g.gerekce.trim();
    return islem(async (c) => {
      const a = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0];
      if (!a) throw Object.assign(new Error('Dosya bulunamadı.'), { statusCode: 404 });
      if (['Kapalı', 'Teknik Kapalı'].includes(a.statu)) throw Object.assign(new Error('Kapalı dosyaya alt dosya açılmaz.'), { statusCode: 409 });
      if (a.ana_dosya_ref) throw Object.assign(new Error('Alt dosyaya ayrıca alt dosya açılmaz; ana dosyadan açınız.'), { statusCode: 409 });
      const no = await talepNumarasi(c, new Date());
      const t = { kimlik: await talepKopyala(c, no, a.talep_ref) };
      const d = await dosyaOlustur(c, { dosya_no: no, talep_ref: t.kimlik, yat_ref: a.yat_ref, bildirim_tarihi: a.bildirim_tarihi, olay_tarihi: a.olay_tarihi, konum: a.konum, kisa_teknik_tanim: tanim, hizmet_turu: a.hizmet_turu,
        musteri_turu: a.musteri_turu, dosya_niteligi: a.dosya_niteligi, odeme_sorumlusu: a.odeme_sorumlusu, oncelik: a.oncelik, yazisma_dili: a.yazisma_dili, ana_dosya_ref: id, olusturan_ref: o.kullanici });
      await talepKayitGuncelle(c, { kimlik: esit(t.kimlik) }, { dosya_ref: d.kimlik });
      await dosyaTaraflariniKopyala(c, id, d.kimlik, o.kullanici);
      await c.query(`INSERT INTO dosya_iliskisi (kaynak_ref, hedef_ref, tur, gerekce, olusturan_ref) VALUES ($1,$2,'Ana-Alt',$3,$4)`, [id, d.kimlik, gerekce, o.kullanici]);
      await statuGecmisiEkle(c, { dosya_ref: d.kimlik, yeni_statu: 'Açılış Kontrolünde', gerekce: `Alt dosya: ana ${a.dosya_no}. ${gerekce}`, sonraki_sorumlu_rol: 'Operasyon Müdürü', olusturan_ref: o.kullanici });
      await kartAc(c, { tur: 'Dosya Ekibi Ataması', baslik: `${d.dosya_no} · Dosya Sorumlusu ve Operasyon Müdürü Ata`, ozet: `Alt dosya (ana ${a.dosya_no}): ${tanim.slice(0, 150)}`, sahipRol: await rolId(c, 'Operasyon Müdürü'), kategori: 'islem', nesneTuru: 'Dosya', nesneKimligi: d.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Alt Dosya Açıldı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { alt: d.dosya_no }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: d.kimlik, dosyaNo: d.dosya_no };
    });
  });

  // EKS4-T3-DN1 (CEO 21.12.2026): birleştirilecek ana dosyanın seçimi. Birleştirme ucunun denetimi (dosya.ata.operasyon izni ve dosyanın bölge ve durum kapsamı)
  // aynen uygulanır, yetkisi olmayana 404 döner. Liste: kullanıcının görebildiği, kapalı olmayan, bu dosyadan başka dosyalar; dosya no veya yat adıyla aranır. Yalnız okuma.
  s.get('/dosya/:id/birlestir/ara', oturumlu, async (i, y) => {
    const k = i.oturum!.kullanici; const { id } = i.params as { id: string }; const IZIN = 'dosya.ata.operasyon';
    if (!UUID.test(id) || !(await kullaniciIzinleri(b.db, k)).includes(IZIN) || !(await izinKapsamda(b.db, k, IZIN, id)) || !(await dosyaErisimi(b.db, k, id))) return yok(y);
    if ((await b.db.query(`SELECT statu FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.statu === 'Kapalı') return [];
    const q = aramaKelimesi(i); const l: { kimlik: string; dosya_no: string; yat_adi: string; statu: string }[] = [];
    for (const d of (await b.db.query(`SELECT d.kimlik, d.dosya_no, y.yat_adi, d.statu FROM dosya d JOIN yat y ON y.kimlik = d.yat_ref WHERE d.kimlik <> $1 AND d.statu <> 'Kapalı' AND ($2 = '' OR d.dosya_no ILIKE '%' || $2 || '%' OR y.yat_adi ILIKE '%' || $2 || '%') ORDER BY d.acilis_tarihi DESC NULLS LAST, d.dosya_no DESC LIMIT 200`, [id, q])).rows) {
      if (await dosyaErisimi(b.db, k, d.kimlik)) l.push(d); if (l.length >= 20) break;
    }
    return l;
  });
  s.post('/dosya/:id/birlestir', { preHandler: izinGerekli(b, 'dosya.ata.operasyon') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ana?: string; anaNo?: string; gerekce?: string };
    if (!g.ana && g.anaNo?.trim()) g.ana = (await b.db.query(`SELECT kimlik FROM dosya WHERE dosya_no = $1`, [g.anaNo.trim()])).rows[0]?.kimlik; // YG-024: ana dosya numarasıyla
    if (!UUID.test(id) || !g.ana || !UUID.test(g.ana) || id === g.ana) return y.code(400).send({ hata: 'Ana dosyayı seçiniz.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    return islem(async (c) => {
      const d = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id])).rows[0];
      const a = (await c.query(`SELECT * FROM dosya WHERE kimlik = $1`, [g.ana])).rows[0];
      if (!d || !a) throw Object.assign(new Error('Dosya bulunamadı.'), { statusCode: 404 });
      // DNT-169: seçim listesiyle (birlestir/ara) aynı kural: iki dosyayı da görebilmeli, ana dosya da birleştirme yetkisinin bölge ve durum kapsamında olmalı.
      if (!(await dosyaErisimi(c, o.kullanici, id)) || !(await dosyaErisimi(c, o.kullanici, g.ana!)) || !(await izinKapsamda(c, o.kullanici, 'dosya.ata.operasyon', g.ana!))) throw Object.assign(new Error('Dosya bulunamadı veya erişim yetkiniz yok.'), { statusCode: 404 });
      if (d.statu === 'Kapalı' || a.statu === 'Kapalı') throw Object.assign(new Error('Birleştirme açık dosyalarda yapılır.'), { statusCode: 409 });
      await dosyaAlanYaz(c, id, { birlestirilen_ana_dosya_ref: g.ana, kapanma_nedeni: 'Birleştirildi', kapanis_zamani: SIMDI });
      await statuYaz(c, d, { statu: 'Kapalı', asama: d.asama }, `Birleştirildi: ${a.dosya_no}. ${g.gerekce!.trim()}`, o.kullanici);
      await c.query(`INSERT INTO dosya_iliskisi (kaynak_ref, hedef_ref, tur, gerekce, olusturan_ref) VALUES ($1,$2,'Birleştirildi',$3,$4)`, [id, g.ana, g.gerekce!.trim(), o.kullanici]);
      await kartGuncelle(c, { nesne: id, durum: ['Bekliyor'] }, { nesneKimligi: g.ana });
      await onayTalebiGuncelle(c, { dosya_ref: id, durum: 'Bekliyor' }, { dosya_ref: g.ana });
      // YG-024: açık süre sayaçları ana dosyaya taşınır; aynı türde açık sayaç ana dosyada varsa birleştirilen dosyanınki kapanır.
      await sureleriBirlestir(c, id, g.ana!, d.dosya_no);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosya Birleştirildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { ana: a.dosya_no }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { anaNo: a.dosya_no };
    });
  });

  // YG-1477: vefat işareti otomatik mesajı ve onay bağlantılarını durdurur; DS'ye sıralı görevler açılır. Kurumsal müşteride tetiklenmez.
  s.post('/dosya/:id/vefat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tarih?: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici) return y.code(403).send({ hata: 'İşareti Dosya Sorumlusu girer.' });
    if (d.musteri_turu === 'Kurumsal Müşteri') return y.code(409).send({ hata: 'Kurumsal müşteride kurum yeni yetkili atar; vefat akışı bireysel yat sahipleri içindir.' });
    if (d.vefat_isareti) return y.code(409).send({ hata: 'İşaret girilmiştir.' });
    return islem(async (c) => {
      await dosyaAlanYaz(c, id, { vefat_isareti: true, vefat_tarihi: g.tarih || null, guncelleme_zamani: SIMDI });
      await onayTalebiGuncelle(c, { dosya_ref: id, durum: 'Bekliyor' }, { durum: 'Durduruldu' });
      await gonderimGuncelleDurum(c, [id]);
      const enErken = g.tarih ? new Date(new Date(g.tarih).getTime() + 96 * 3_600_000) : null;
      await kartAc(c, { tur: 'Vefat Görevi', kategori: 'gorev', baslik: `${d.dosya_no} · Aileyi Ara`, ozet: enErken ? `En erken arama tarihi: ${enErken.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}` : 'Ailenin yas sürecine saygı gösteriniz.', sonZaman: enErken, sahipKullanici: o.kullanici, nesneTuru: 'Dosya', nesneKimligi: id });
      await kartAc(c, { tur: 'Vefat Görevi', kategori: 'gorev', baslik: `${d.dosya_no} · Mirasçılık Belgesi ve Tek Temsilci`, ozet: 'Mirasçılık belgesini ve tek temsilciyi kaydediniz.', sahipKullanici: o.kullanici, nesneTuru: 'Dosya', nesneKimligi: id });
      await kartAc(c, { tur: 'Vefat Görevi', kategori: 'islem', baslik: `${d.dosya_no} · Vefat Değerlendirmesi`, ozet: 'Tahsilat askıda; alacak bu göreve bağlıdır.', sahipRol: await rolId(c, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Dosya', nesneKimligi: id });
      // BLD-45: sigortaya bekletme e-postası Dosya Sorumlusunun ikili teyidiyle gider (K-241); yat sahibine otomatik ileti durmuştur.
      const sg = (await c.query(`SELECT t.eposta FROM dosya_sigorta_kaydi s JOIN dosya_tarafi t ON t.kimlik = s.sigorta_taraf_ref WHERE s.dosya_ref = $1`, [id])).rows[0];
      if (sg?.eposta) await sigortayaHazirla(c, { dosya: id, tur: 'BLD-45', nesne: id, alici: sg.eposta, konu: `${d.dosya_no} Bilgilendirme`, metin: await metinGetir(c, 'BLD-45', 'tr', { 'Dosya No': d.dosya_no }), acil: true });
      else await sigortaAdresiBekleniyor(c, id);
      // YG-1477, BLD-46: açık iş emri olan firmalara vefat bilgisi içermeyen bekletme bildirimi otomatik gider (portal ve SMS).
      for (const e of (await c.query(`SELECT kimlik, is_emri_no, kurulus_ref FROM is_emri WHERE dosya_ref = $1 AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı', 'Tamamlandı')`, [id])).rows) {
        const kisiler = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
        if (kisiler.length) { await bildir(c, { olay: `bld46:${e.kimlik}`, kullanicilar: kisiler, baslik: `${e.is_emri_no} · İşlemler Bekletiliyor`, ozet: await metinGetir(c, 'BLD-46', 'tr', { 'İş Emri No': e.is_emri_no }), sms: true });
          await (await import('./ihbar.js')).doganGorevAc(c, 'BLD-46', d.dosya_no, `bld46:${e.kimlik}`); } // YG-1465
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Vefat İşareti', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true };
    });
  });

  // YG-1497: sigortalı dosyada yat sahibi itirazı çalışmaları geçici durdurur, onaylı bildirim gider, Dosya Sorumlusuna arama görevi açılır.
  s.post('/dosya/:id/itiraz', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    if (d.dosya_sorumlusu_ref !== o.kullanici && d.yedek_sorumlu_ref !== o.kullanici) return y.code(403).send({ hata: 'Yat sahibi itirazını Dosya Sorumlusu veya Yedek Sorumlu kaydeder.' }); // DNT-113
    if (d.dosya_niteligi !== 'Sigorta bağlantılı') return y.code(409).send({ hata: 'Bu kayıt sigortalı dosyada kullanılır.' });
    return islem(async (c) => {
      await dosyaAlanYaz(c, id, { yat_sahibi_itirazi: SIMDI, calisma_durduruldu: true });
      const t = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
      if (t) await yatTarafinaYaz(c, { olay: `bld40:${id}`, kod: 'BLD-40', dil: dilKod(d.yazisma_dili), konu: `${d.dosya_no} İtiraz`, telefon: t.telefon, eposta: t.eposta, acil: true, alanlar: { 'Dosya No': d.dosya_no, 'File No': d.dosya_no, 'bağlantı': b.webAdresi, link: b.webAdresi } });
      if (d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'İtiraz Araması', kategori: 'gorev', baslik: `${d.dosya_no} · Yat Sahibini Arayınız`, ozet: 'Kılavuz cümle: Dosyanızdaki işler sigorta şirketinizin onayıyla yürütülecektir; teklif ve gelişmeler size ayrıca bildirilecektir.', oncelik: 'Kritik', sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Dosya', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Yat Sahibi İtirazı', nesneTuru: 'Dosya', nesneKimligi: id, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { durduruldu: true };
    });
  });

  // YG-081, YG-085, YG-1423, YG-1424, YG-1425: garanti ve şikâyet ayrı kayıt; numara GKnn / SKnn; kapalı dosyayı açmaz. Şikâyette 10 iş günü nihai yanıt.
  s.post('/dosya/:id/garanti-sikayet', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { turler?: string[]; kanal?: string; bildirimZamani?: string; belirti?: string; konu?: string; oncelik?: string; tekrarlayan?: boolean; konum?: string; yurtDisi?: boolean; yerinde?: boolean };
    const d = await getir(id, o.kullanici);
    if (!d) return yok(y);
    const turler = g.turler ?? [];
    if (!turler.length || turler.some((x) => !['Garanti bildirimi', 'Şikâyet'].includes(x))) return y.code(400).send({ hata: 'Kayıt türünü seçiniz.' });
    if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_TALEP_KANALI' AND deger = $1`, [g.kanal ?? ''])).rowCount) return y.code(400).send({ hata: 'Kanalı seçiniz.' });
    if (!ONCELIK_SIRA.includes(g.oncelik ?? '')) return y.code(400).send({ hata: 'Önceliği seçiniz.' });
    const garanti = turler.includes('Garanti bildirimi'); const sikayet = turler.includes('Şikâyet');
    if (garanti && !g.belirti?.trim()) return y.code(400).send({ hata: 'Belirti zorunludur.' });
    if (g.yerinde && !(garanti && g.yurtDisi)) return y.code(400).send({ hata: 'Yerinde müdahale yalnız yurt dışı garanti talebinde seçilir.' });
    if (sikayet && !g.konu?.trim()) return y.code(400).send({ hata: 'Şikâyet konusu zorunludur.' });
    return islem(async (c) => {
      const no = await altNumara(c, d.dosya_no, garanti ? 'GK' : 'SK');
      const simdi = new Date();
      // YG-1417, YG-085: garanti keşfi genel Keşif hizmet süresine bağlıdır (parametre değişirse izler); Normal ve Planlı en geç 72 saat. Kritikte acil evre kuralı geçerlidir.
      const genel = g.oncelik === 'Kritik' ? undefined : await saatBul(c, 'Keşif', g.oncelik!);
      const saat = genel === undefined ? null : ['Normal', 'Planlı'].includes(g.oncelik!) ? Math.min(genel, 72) : genel;
      // YG-1422: yurt dışındaki yatta garanti Türkiye'de yerine getirilir; keşif süresi yat gelene kadar işlemez.
      const kesifSon = garanti && saat && !g.yurtDisi ? new Date(simdi.getTime() + saat * 3_600_000) : null;
      const takip = sikayet ? (await rolSahipleri(c, await rolId(c, 'Müşteri ve Paydaş Gelişim Uzmanı')))[0] : null;
      const sonuc = sikayet ? (await rolSahipleri(c, await rolId(c, 'Strateji ve Paydaş İlişkileri Direktörü')))[0] ?? null : null; // R01: şikâyet sonucunu Direktör verir (eski MPİ Müdürü); takip Uzmanda
      const yanitSon = sikayet ? await isGunuEkle(c, simdi, 10) : null;
      const k = (await c.query(`INSERT INTO garanti_sikayet (kayit_no, dosya_ref, kayit_turu, kanal, bildirim_zamani, konum, belirti, oncelik, tekrarlayan, sikayet_konusu, kesif_son, yanit_son, sikayet_takip_ref, sikayet_sonuc_ref, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING kimlik`,
        [no, id, turler, g.kanal, g.bildirimZamani ? new Date(g.bildirimZamani) : simdi, g.konum?.trim() || d.konum, g.belirti?.trim() || null, g.oncelik, Boolean(g.tekrarlayan), g.konu?.trim() || null, kesifSon, yanitSon, takip ?? null, sonuc ?? null, o.kullanici])).rows[0];
      if (g.yurtDisi && garanti) { await c.query(`UPDATE garanti_sikayet SET yurt_disi = true, yerinde_mudahale = $2 WHERE kimlik = $1`, [k.kimlik, Boolean(g.yerinde)]); if (g.yerinde) await kartAc(c, { tur: 'Fiyat Teklifi Hazırla', kategori: 'islem', baslik: `${no} · Yurt Dışı Yerinde Müdahale Teklifi`, ozet: 'Garanti Türkiye\'de yerine getirilir; yerinde müdahale ayrı teklifle yürür.', sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'Garanti Şikâyet', nesneKimligi: k.kimlik }); }
      await c.query(`UPDATE garanti_sikayet g SET kurulus_ref = (SELECT e.kurulus_ref FROM is_emri e WHERE e.dosya_ref = $2 AND e.is_emri_turu IN ('ON', 'EK') ORDER BY e.olusturma_zamani DESC LIMIT 1) WHERE g.kimlik = $1`, [k.kimlik, id]); // YG-335: ayıp bildirimi işi yapan firmaya bağlanır
      if (takip) await kartAc(c, { tur: 'Şikâyet Takibi', kategori: 'islem', baslik: `${no} · Şikâyet Kaydı ve İlk Teyit`, ozet: g.konu!.trim().slice(0, 200), sahipKullanici: takip, sonZaman: yanitSon, nesneTuru: 'Garanti Şikâyet', nesneKimligi: k.kimlik });
      if (garanti && d.dosya_sorumlusu_ref) await kartAc(c, { tur: 'Garanti Keşfi', kategori: 'gorev', baslik: `${no} · Garanti Keşfi`, ozet: g.belirti!.trim().slice(0, 200), oncelik: g.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sonZaman: kesifSon, sahipKullanici: d.dosya_sorumlusu_ref, nesneTuru: 'Garanti Şikâyet', nesneKimligi: k.kimlik });
      // YG-085: tekrarlayan garanti olayı Kalite Uzmanına kök neden incelemesi görevi açar (uygunsuzluk ve kök neden analizi kalite akışıyla yürür).
      if (garanti && g.tekrarlayan) await kartAc(c, { tur: 'Kök Neden İncelemesi', kategori: 'gorev', baslik: `${no} · Tekrarlayan Garanti Olayı · Kök Neden İncelemesi`, ozet: `${d.dosya_no} · ${(g.belirti ?? '').trim().slice(0, 160)}`, oncelik: 'Yüksek', sahipRol: await rolId(c, 'Kalite Uzmanı'), nesneTuru: 'Garanti Şikâyet', nesneKimligi: k.kimlik });
      // YG-1423, BLD-62, BLD-63: alındı bildirimi otomatik; gönderim kayda geçer. Metin alanları kataloğa göre doldurulur.
      const yt = (await c.query(`SELECT telefon, eposta FROM dosya_tarafi WHERE dosya_ref = $1 AND taraf_rolu = 'Yat Sahibi' AND aktif LIMIT 1`, [id])).rows[0];
      if (yt && !d.vefat_isareti) await yatTarafinaYaz(c, { olay: `alindi:${k.kimlik}`, kod: garanti ? 'BLD-62' : 'BLD-63', dil: dilKod(d.yazisma_dili), konu: `${no} Kaydınız Alındı`, telefon: yt.telefon, eposta: yt.eposta, alanlar: alindiAlanlari(no, d.dosya_no, simdi, (g.belirti ?? g.konu)!.trim().slice(0, 120), b.webAdresi) });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Garanti/Şikâyet Kaydı', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { no }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: k.kimlik, kayitNo: no };
    });
  });

  // YG-1685: Garanti Yeniden Doğrulama sonucu (Kalite Uzmanı); garanti kaydına bağlanır, Dosya Sorumlusu bilgilendirilir.
  s.post('/garanti-sikayet/:id/yeniden-dogrulama', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; aciklama?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT g.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.dosya_sorumlusu_ref FROM garanti_sikayet g JOIN dosya d ON d.kimlik = g.dosya_ref WHERE g.kimlik = $1`, [id])).rows[0];
    if (!k || k.karar !== 'Garanti') return yok(y);
    const yetkili = (await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol IN ('Kalite Uzmanı', 'Yedek Kalite Uzmanı') AND bitis_zamani IS NULL UNION SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $2 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Kalite Uzmanı'`, [k.dosya_ref, o.kullanici])).rowCount;
    if (!yetkili) return y.code(403).send({ hata: 'Garanti yeniden doğrulamasını Kalite Uzmanı yapar.' });
    if (!['Doğrulandı', 'Doğrulanmadı'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçmenizi rica ederiz.' });
    if (g.sonuc === 'Doğrulanmadı' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Doğrulanmadı sonucunda açıklama zorunludur.' });
    await b.db.query(`UPDATE garanti_sikayet SET yeniden_dogrulama_sonucu = $2, yeniden_dogrulama_notu = $3, yeniden_dogrulayan_ref = $4, yeniden_dogrulama_zamani = now() WHERE kimlik = $1`, [id, g.sonuc, g.aciklama?.trim() || null, o.kullanici]);
    await kartKapat(b.db, 'Garanti Yeniden Doğrulama', id);
    if (k.dosya_sorumlusu_ref) await bildir(b.db, { olay: `garanti-dogrulama:${id}:${Date.now()}`, kullanicilar: [k.dosya_sorumlusu_ref], baslik: `${k.kayit_no} · Garanti Yeniden Doğrulama: ${g.sonuc}`, ozet: g.aciklama?.trim() || undefined, oncelik: g.sonuc === 'Doğrulanmadı' ? 'Yüksek' : 'Normal' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Garanti Yeniden Doğrulama', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, yeni: { sonuc: g.sonuc }, gerekce: g.aciklama?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sonuc: g.sonuc };
  });

  // YG-1416, YG-1420: kapsam kararı Teknik Müdür; kök neden olmadan kapanmaz. Düzeltme maliyeti 5.000,00 EUR üstünde Teknik Müdür onayına gider. YG-1425: şikâyet sonucu listesi.
  // YG-1420: FR-UYG-004 tek form iki seviye. Tekrarlayan işaretli olayda Ayrıntılı, diğerlerinde Kısa seviye istenir.
  s.post('/garanti-sikayet/:id/kok-neden', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as Record<string, string | undefined>;
    const k = UUID.test(id) ? (await b.db.query(`SELECT kimlik, dosya_ref, tekrarlayan, kok_neden_ref, kayit_turu FROM garanti_sikayet WHERE kimlik = $1`, [id])).rows[0] : null;
    if (!k || !k.kayit_turu.includes('Garanti bildirimi') || !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref))) return yok(y);
    if (k.kok_neden_ref) return y.code(409).send({ hata: 'Bu garanti olayının kök neden analizi kayıtlıdır.' });
    const seviye = k.tekrarlayan ? 'Ayrıntılı' : 'Kısa';
    const alanlar = seviye === 'Kısa' ? ['problem', 'dogrudan', 'kokNeden'] : ['problem', 'dogrudan', 'katki', 'bariyer', 'kokNeden', 'tekrar'];
    { const AD: Record<string, string> = { problem: 'Problem Tanımı', dogrudan: 'Doğrudan Neden', katki: 'Katkı Faktörleri', bariyer: 'Bariyer Analizi', kokNeden: 'Kök Neden', tekrar: 'Tekrar Olasılığı' }; const eksik = alanlar.filter((a) => !g[a]?.trim()).map((a) => AD[a] ?? a); if (eksik.length) return y.code(400).send({ hata: `${seviye === 'Kısa' ? 'Kök neden analizinde' : 'Tekrarlayan olayın ayrıntılı analizinde'} eksik: ${eksik.join(', ')}.`, eksik }); } // ZOR-1
    if (/^\s*(dikkatsizlik|ihmal|personel hatası|kişi hatası)\s*\.?\s*$/i.test(g.kokNeden!)) return y.code(400).send({ hata: 'Kök nedeni kişi yerine süreç ve sistem etkenleriyle yazmanızı rica ederiz.' });
    const r = (await kokNedenAnaliziKayitEkle(b.db, { garanti_ref: id, seviye: seviye, problem_tanimi: g.problem!.trim(), dogrudan_neden: g.dogrudan!.trim(), katki_faktorleri: g.katki?.trim() || null, bariyer_analizi: g.bariyer?.trim() || null, kok_neden: g.kokNeden!.trim(), tekrar_olasiligi: g.tekrar?.trim() || null, analist_ref: o.kullanici }, ['kimlik'])).rows[0];
    await b.db.query(`UPDATE garanti_sikayet SET kok_neden_ref = $2, kok_neden_tamam = true WHERE kimlik = $1`, [id, r.kimlik]);
    return { kimlik: r.kimlik, seviye };
  });
  s.post('/garanti-sikayet/:id/karar', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { karar?: string; sikayetSonucu?: string; gerekce?: string; maliyet?: number; kokNeden?: boolean; kapat?: boolean; nedenArastirmasi?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT * FROM garanti_sikayet WHERE kimlik = $1`, [id])).rows[0];
    // YG-1699 (A52-Z1): şikâyet sonucu Strateji ve Paydaş İlişkileri Direktöründe (vekâlet dahil); dosya ekibinde olması gerekmez.
    const sonucMakami = Boolean(k && g.sikayetSonucu && k.kayit_turu.includes('Şikâyet') && (await rolSahibiMi(b.db, await rolId(b.db, 'Strateji ve Paydaş İlişkileri Direktörü'), o.kullanici)));
    if (!k || (!sonucMakami && !(await dosyaErisimi(b.db, o.kullanici, k.dosya_ref)))) return yok(y);
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Karar gerekçesi zorunludur.' });
    if (k.statu === 'Kapalı') return y.code(409).send({ hata: 'Kayıt kapanmıştır; yeniden karar verilemez.' }); // DNT-58
    const garanti = k.kayit_turu.includes('Garanti bildirimi');
    if (garanti) {
      if (!['Garanti', 'Üretici Garantisi', 'İyi Niyet', 'Ücretli İş', 'Kapsam Dışı'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçmenizi rica ederiz.' });
      const roller = await ekipRolleri(k.dosya_ref, o.kullanici);
      const izinler = await kullaniciIzinleri(b.db, o.kullanici);
      if (!roller.includes('Teknik Müdür') && !izinler.includes('dosya.ata.teknik')) return y.code(403).send({ hata: 'Kapsam kararını Teknik Müdür verir.' });
      const tmOnayi = (g.maliyet ?? 0) > 5000 && !izinler.includes('dosya.ata.teknik') && g.karar !== 'İyi Niyet'; // YG-1416: kart Teknik Müdüre gider
      if (g.kapat && !k.kok_neden_ref) return y.code(409).send({ hata: 'Kapanış için Kök neden analizi bekleniyor.', islem: 'Analizi Aç', hedef: `gkn-problem-${id}` }); // YG-1420: analiz formu kaydı
      // YG-083: arızanın nedeni araştırılıp yazılmadan kapsam kararı verilmez.
      if (!g.nedenArastirmasi?.trim() && !k.neden_arastirmasi) return y.code(409).send({ hata: 'Neden araştırması tamamlanmadan garanti kararı verilmez; bulunan nedeni yazınız.' });
      if (g.nedenArastirmasi?.trim()) await b.db.query(`UPDATE garanti_sikayet SET neden_arastirmasi = $2 WHERE kimlik = $1`, [id, g.nedenArastirmasi.trim()]);
      if (tmOnayi) {
        if (k.onay_bekleyen_karar) return y.code(409).send({ hata: 'Bu kayıt için Teknik Müdür onayı bekleniyor.' });
        if (!(await b.db.query(`UPDATE garanti_sikayet SET onay_bekleyen_karar = $2, onay_bekleyen_maliyet = $3, karar_gerekcesi = $4, statu = 'İncelemede' WHERE kimlik = $1 AND onay_bekleyen_karar IS NULL`, [id, g.karar, g.maliyet, g.gerekce.trim()])).rowCount) return y.code(409).send({ hata: 'Bu kayıt için Teknik Müdür onayı bekleniyor.' }); // DNT-29: çift onay kartı açılmaz
        await kartAc(b.db, { tur: 'Garanti Kapsam Onayı', baslik: `${k.kayit_no} · Garanti Kapsam Kararı (${g.karar})`, ozet: `Düzeltme maliyeti ${tutar(Number(g.maliyet))} EUR · ${g.gerekce.trim()}`, hazirlayan: o.kullanici, zincir: [await rolId(b.db, 'Teknik Müdür')], nesneTuru: 'Garanti Şikâyet', nesneKimligi: id });
        return { durum: 'Onay Bekleniyor', makam: 'Teknik Müdür' };
      }
    }
    // YG-175: iyi niyet fatura tutarının %5'ine kadar GMY, üzeri CEO; karar onaylanınca yazılır. Fatura yoksa oran hesaplanamaz, CEO'ya gider.
    if (garanti && g.karar === 'İyi Niyet') {
      if (!(Number(g.maliyet) > 0)) return y.code(400).send({ hata: 'İyi niyet tutarını yazmanızı rica ederiz.' });
      if (k.iyi_niyet_orani !== null || await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'İyi Niyet Kararı' AND nesne_kimligi = $1 AND durum NOT IN ('Tamamlandı', 'Reddedildi', 'İptal') LIMIT 1`, [id]).then((r) => r.rowCount)) return y.code(409).send({ hata: 'Bu kayıt için iyi niyet onayı bekleniyor.' });
      const fatura = Number((await b.db.query(`SELECT coalesce(sum(kdv_haric_eur), 0) t FROM musteri_faturasi WHERE dosya_ref = $1 AND durum IN ('Faturalandı', 'Kısmi Tahsil', 'Tahsil Edildi')`, [k.dosya_ref] /* YG-1731: yalnız düzenlenmiş fatura; proforma ve iç onaydaki kayıt sayılmaz */)).rows[0].t);
      const oran = fatura > 0 ? Math.round((Number(g.maliyet) / fatura) * 10000) / 100 : null;
      const tamOran = fatura > 0 ? Number(g.maliyet) / fatura : Infinity;
      const makam = tamOran <= 0.05 && Number(g.maliyet) <= 10000 ? 'Genel Müdür Yardımcısı' : 'CEO';
      const c = await b.db.connect();
      try {
        await c.query('BEGIN');
        await c.query(`UPDATE garanti_sikayet SET statu = 'İncelemede', iyi_niyet_orani = $2, duzeltme_maliyeti = $3, karar_gerekcesi = $4, kok_neden_tamam = kok_neden_tamam OR $5 WHERE kimlik = $1`, [id, oran ?? 100, g.maliyet, g.gerekce.trim(), Boolean(g.kokNeden)]);
        await kartAc(c, { tur: 'İyi Niyet Kararı', baslik: `${k.kayit_no} · İyi Niyet Kararı`, ozet: `${Number(g.maliyet).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR${oran === null ? ' · Fatura yok' : ` · Fatura tutarının %${String(oran).replace('.', ',')}'i`}`, hazirlayan: o.kullanici, zincir: [await rolId(c, makam)], nesneTuru: 'Garanti Kaydı', nesneKimligi: id });
        await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İyi Niyet Kararı Onaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        await c.query('COMMIT');
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
      return { durum: 'Onay Bekleniyor', makam };
    }
    if (k.kayit_turu.includes('Şikâyet') && g.sikayetSonucu && !['Haklı – Düzeltildi', 'Kısmen Haklı', 'Haklı Değil', 'Bilgilendirme'].includes(g.sikayetSonucu)) return y.code(400).send({ hata: 'Şikâyet sonucunu seçiniz.' });
    if (g.sikayetSonucu) {
      if (!sonucMakami) return y.code(403).send({ hata: 'Şikâyet sonucunu Strateji ve Paydaş İlişkileri Direktörü verir.' });
      if (k.onay_bekleyen_karar) return y.code(409).send({ hata: 'Bu kayıt için şikâyet sonucu onayı bekleniyor.' });
      // YG-1699 (A52-S3, Cilt II ¶1272): şikâyeti kendisi takip edip sonucu hazırlayan (vekâlette) kendi önerisini karara bağlayamaz; Direktöre gider.
      if (k.sikayet_takip_ref === o.kullanici) {
        const SKGD = 'Strateji ve Paydaş İlişkileri Direktörü';
        if (!(await b.db.query(`UPDATE garanti_sikayet SET onay_bekleyen_karar = $2, karar_gerekcesi = $3, statu = 'İncelemede' WHERE kimlik = $1 AND onay_bekleyen_karar IS NULL`, [id, g.sikayetSonucu, g.gerekce.trim()])).rowCount) return y.code(409).send({ hata: 'Bu kayıt için şikâyet sonucu onayı bekleniyor.' }); // DNT-29
        await kartAc(b.db, { tur: 'Şikâyet Sonuç Kararı', baslik: `${k.kayit_no} · Şikâyet Sonucu (${g.sikayetSonucu})`, ozet: g.gerekce.trim().slice(0, 200), hazirlayan: o.kullanici, zincir: [await rolId(b.db, SKGD)], nesneTuru: 'Garanti Şikâyet', nesneKimligi: id });
        await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Şikâyet Sonucu Onaya Gönderildi', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, gerekce: g.gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
        return { durum: 'Onay Bekleniyor', makam: SKGD };
      }
    }
    // DNT-58: karar yalnız kapanmamış ve onay beklemeyen kayda yazılır (kapalı kayıt yeniden açılmaz, karne işlemi tekrarlanmaz).
    if (!(await b.db.query(`UPDATE garanti_sikayet SET karar_zamani = coalesce(karar_zamani, now()) WHERE kimlik = $1 AND statu <> 'Kapalı' AND onay_bekleyen_karar IS NULL`, [id])).rowCount) return y.code(409).send({ hata: 'Kayıt kapanmış veya onay beklemektedir.' });
    await b.db.query(`UPDATE garanti_sikayet SET karar = coalesce($2, karar), sikayet_sonucu = coalesce($3, sikayet_sonucu), karar_gerekcesi = $4, karar_veren_ref = $5, duzeltme_maliyeti = coalesce($6, duzeltme_maliyeti), kok_neden_tamam = kok_neden_tamam OR $7, statu = $8, yanit_zamani = coalesce(yanit_zamani, now()) WHERE kimlik = $1`,
      [id, g.karar ?? null, g.sikayetSonucu ?? null, g.gerekce.trim(), o.kullanici, g.maliyet ?? null, Boolean(g.kokNeden), g.kapat ? 'Kapalı' : 'Karar']);
    if (g.karar === 'Garanti') {
      await garantiKarneIsle(b.db, k.dosya_ref); // Ek I §7.5
      // YG-1685: garanti düzeltmesi tamamlanınca Kalite Uzmanı yeniden doğrular; görev dosyanın Kalite Uzmanına, yoksa role.
      if (await birKez(b.db, 'garanti_yeniden_dogrulama', id)) { const kk = (await b.db.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Kalite Uzmanı' AND bitis_zamani IS NULL LIMIT 1`, [k.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
        await kartAc(b.db, { tur: 'Garanti Yeniden Doğrulama', kategori: 'gorev', baslik: `${k.kayit_no} · Garanti Yeniden Doğrulama`, ozet: 'Garanti düzeltmesi tamamlandığında yerinde doğrulayıp sonucu garanti kaydına işleyiniz.', ...(kk ? { sahipKullanici: kk } : { sahipRol: await rolId(b.db, 'Kalite Uzmanı') }), nesneTuru: 'Garanti Şikâyet', nesneKimligi: id }); }
      const gm = Number((await b.db.query(`SELECT coalesce(sum(f.tutar_eur), 0) t FROM tesis_faturasi f JOIN tesis_talebi s ON s.kimlik = f.talep_ref WHERE s.dosya_ref = $1 AND f.kalem = 'Çekek'`, [k.dosya_ref])).rows[0].t);
      // YG-1418: LGM'nin ödediği çekek tutarı firma hakedişinden mahsup önerisi olarak kendiliğinden açılır; onay zinciri elle açılan mahsupla aynıdır.
      const firma = k.kurulus_ref ?? (await b.db.query(`SELECT DISTINCT kurulus_ref FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu IN ('ON', 'EK')`, [k.dosya_ref])).rows.map((r) => r.kurulus_ref as string).find((_, _n, l) => l.length === 1);
      if (gm > 0 && firma && await birKez(b.db, 'garanti_mahsup', id)) {
        const { parasalZincir, sonMakam } = await import('./teklif.js'); // döngüsel içe aktarmayı önler
        const m = (await hakedisMahsubuKayitEkle(b.db, { kurulus_ref: firma, dosya_ref: k.dosya_ref, tur: 'Garanti Masrafı', tutar_eur: gm, aciklama: `${k.kayit_no} garanti kararı: LGM'nin ödediği çekek masrafı`, hazirlayan_ref: o.kullanici }, ['kimlik'])).rows[0];
        await kartAc(b.db, { tur: 'Hakediş Mahsubu', baslik: 'Garanti Masrafı · Hakediş Mahsubu', ozet: `${tutar(gm)} EUR · ${k.kayit_no} garanti kararı`, hazirlayan: o.kullanici, zincir: await parasalZincir(b.db, ['Ticari İşler Direktörü'], await sonMakam(b.db, gm)), nesneTuru: 'Hakediş Mahsubu', nesneKimligi: m.kimlik });
      }
      if (await birKez(b.db, 'garanti_masraf', id)) await kartAc(b.db, { tur: 'Garanti Masrafı', kategori: 'islem', baslik: `${k.kayit_no} · Garanti Yan Masrafı`, ozet: `Karaya alma, çekek ve ulaşım masrafını LGM ödediyse firma hakedişinden mahsup önermenizi rica ederiz.${gm > 0 ? ` Kayıtlı çekek faturaları: ${gm.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR.` : ''}`, sahipRol: await rolId(b.db, 'Muhasebe ve Finans Uzmanı'), nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref }); // YG-1418
    }
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Garanti/Şikâyet Kararı', nesneTuru: 'Dosya', nesneKimligi: k.dosya_ref, yeni: { karar: g.karar, sonuc: g.sikayetSonucu }, gerekce: g.gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
}

const alindiAlanlari = (no: string, dosya: string, zaman: Date, ozet: string, web: string): Record<string, string> => {
  const t = zaman.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  return { GKnn: no, SKnn: no, süre: '72 saat', period: '72 hours', 'Kayıt No': no, 'Record No': no, 'Dosya No': dosya, 'File No': dosya, 'tarih saat': t, 'date time': t, 'tarih, saat': t, 'date, time': t, tarih: t, date: t, özet: ozet, summary: ozet, 'talep özeti': ozet, 'request summary': ozet, 'bağlantı': web, link: web };
};

/** Kapanışa modül kapıları (tahsilat, firma ödemesi, mutabakat; YG-067). */
type KapanisKapisi = (db: Baglam['db'], d: Record<string, any>, cikis: string) => Promise<string | null>;
const KAPILAR_KAPANIS: KapanisKapisi[] = [];
export function kapanisKapisi(f: KapanisKapisi) { KAPILAR_KAPANIS.push(f); }

async function isGunuEkle(c: PoolClient, d: Date, gun: number): Promise<Date> { // D-001
  return (await import('./teklif.js')).isGunuSonu(c, d, gun);
}
