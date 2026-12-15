import { PAYDAS_TAM_SQL } from './paydas.js';
import { DURAK_SN } from './sure.js';

type Sorgu = { sql: string; kapsam?: string; olcek?: number; mutlak?: boolean };
const ONAY = `('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')`;
const ay = (alan: string) => `to_char(${alan} AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM') = $2`;
/** Dosya kapsamı: rolün ekip ataması veya müdürlük geneli. $1 kullanıcı, $2 dönem. */
const ekip = (rol: string) => `EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $1 AND a.rol = '${rol}')`;
const GENEL = `$1::text IS NOT NULL`;

const sure = (k: string, km: boolean): Sorgu => ({ kapsam: 'İlerleme raporu adımı henüz sayılmıyor.', sql: `SELECT sum(k) payda, coalesce(sum(k) FILTER (WHERE ok), 0) pay FROM (
  SELECT d.zorluk_katsayisi k, (s.tamamlanma IS NOT NULL AND s.tamamlanma <= s.bitis + make_interval(secs => ${DURAK_SN})) ok FROM dosya_sure s JOIN dosya d ON d.kimlik = s.dosya_ref WHERE ${k} AND ${ay('s.bitis')} AND (s.tamamlanma IS NOT NULL OR s.bitis < now())
  ${km ? `UNION ALL SELECT d.zorluk_katsayisi, (m.gerceklesme_tarihi IS NOT NULL AND m.gerceklesme_tarihi <= coalesce(m.guncel_tarih, m.baz_tarih)) FROM kilometre_tasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE ${k} AND to_char(coalesce(m.guncel_tarih, m.baz_tarih), 'YYYY-MM') = $2 AND (m.gerceklesme_tarihi IS NOT NULL OR coalesce(m.guncel_tarih, m.baz_tarih) < current_date)` : ''}) x` });
const kmUyum = (k: string): Sorgu => ({ sql: `SELECT sum(d.zorluk_katsayisi) payda, coalesce(sum(d.zorluk_katsayisi) FILTER (WHERE m.gerceklesme_tarihi IS NOT NULL AND m.gerceklesme_tarihi <= coalesce(m.guncel_tarih, m.baz_tarih)), 0) pay FROM kilometre_tasi m JOIN dosya d ON d.kimlik = m.dosya_ref WHERE ${k} AND to_char(coalesce(m.guncel_tarih, m.baz_tarih), 'YYYY-MM') = $2 AND (m.gerceklesme_tarihi IS NOT NULL OR coalesce(m.guncel_tarih, m.baz_tarih) < current_date)` });
const ilkKabul = (k: string, agirlik: boolean): Sorgu => { const a = agirlik ? 'd.zorluk_katsayisi' : '1'; return { sql: `SELECT sum(${a}) payda, coalesce(sum(${a}) FILTER (WHERE e.teknik_ret_sayisi = 0), 0) pay FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE ${k} AND EXISTS (SELECT 1 FROM kabul_kaydi x WHERE x.is_emri_ref = e.kimlik AND ${ay('x.olusturma_zamani')})` }; };
const kayit = (k: string): Sorgu => ({ sql: `SELECT count(*) payda, count(*) FILTER (WHERE cardinality(coalesce(c.eksiklik_isaretleri, '{}')) = 0) pay FROM kapanis_kontrolu c JOIN dosya d ON d.kimlik = c.dosya_ref WHERE ${k} AND c.durum = 'Onaylandı' AND c.cikis_statusu = 'Teknik Kapalı' AND ${ay('c.kapanis_zamani')}` });
const donusum: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE f.karar IN ${ONAY}) pay FROM fiyat_teklifi f WHERE ${GENEL} AND f.gonderim_zamani IS NOT NULL AND f.statu <> 'Yerine Geçti' AND ${ay('f.gonderim_zamani')}` };
const tahsilat = (k: string): Sorgu => ({ sql: `SELECT sum(f.toplam_eur) payda, coalesce(sum(f.toplam_eur) FILTER (WHERE f.tahsil_edilen_eur >= f.toplam_eur AND (SELECT max(t.tarih) FROM tahsilat t WHERE t.fatura_ref = f.kimlik) <= f.vade), 0) pay FROM musteri_faturasi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE ${k} AND f.fatura_no IS NOT NULL AND f.vade < current_date AND to_char(f.vade, 'YYYY-MM') = $2` });
const kritik = (k: string): Sorgu => ({ kapsam: 'Zamanında koşulu tanımlı olmadığından kanıtlı kapanış sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE n.serbest_birakma_zamani IS NOT NULL AND n.kanit_belge_ref IS NOT NULL) pay FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE ${k} AND n.nokta_turu = 'Bekletme' AND n.planlanan_zaman < now() AND ${ay('n.planlanan_zaman')}` });
const garanti = (k: string): Sorgu => ({ kapsam: 'Yeniden işlem sayısı henüz ayrılmıyor; yalnız geçerli garanti kararı sayılıyor.', sql: `SELECT (SELECT sum(d.zorluk_katsayisi) FROM dosya d WHERE ${k} AND to_char(d.teslim_tarihi, 'YYYY-MM') = $2) payda, (SELECT coalesce(sum(d.zorluk_katsayisi), 0) FROM garanti_sikayet g JOIN dosya d ON d.kimlik = g.dosya_ref WHERE ${k} AND g.karar = 'Garanti' AND ${ay('g.karar_zamani')}) pay` });

const TY = ekip('Teknik Yönetici'); const OY = ekip('Operasyon Yöneticisi'); const SS = ekip('Saha Sorumlusu'); const TU = ekip('Teknik Uzman');

// YG-960 (V-1135): Bilgi İşlem göstergeleri destek talebi, yedek, geri yükleme testi ve erişim incelemesi kayıtlarından.
const yanitUyum = (k: string): Sorgu => ({ sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.yanit_zamani IS NOT NULL AND t.yanit_zamani <= t.yanit_son) pay FROM destek_talebi t WHERE ${k} AND ${ay('t.olusturma_zamani')} AND (t.yanit_zamani IS NOT NULL OR t.yanit_son < now())` });
const cozumUyum = (k: string, sv: string[]): Sorgu => ({ sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.cozum_zamani <= t.cozum_son) pay FROM destek_talebi t WHERE ${k} AND t.seviye IN (${sv.map((x) => `'${x}'`).join(', ')}) AND t.cozum_zamani IS NOT NULL AND ${ay('t.cozum_zamani')}` });
const hizmetSeviyesi = (k: string): Sorgu => ({ sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.cozum_zamani <= t.cozum_son AND t.yanit_zamani IS NOT NULL AND t.yanit_zamani <= t.yanit_son) pay FROM destek_talebi t WHERE ${k} AND t.cozum_zamani IS NOT NULL AND ${ay('t.cozum_zamani')}` });
const yenidenAcilma = (k: string): Sorgu => ({ kapsam: 'Yeniden açılma, önceki talebe bağlanan yeni talep (ilgili talep) olarak sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM destek_talebi y WHERE y.ilgili_ref = t.kimlik AND y.olusturma_zamani <= t.cozum_zamani + interval '30 days')) pay FROM destek_talebi t WHERE ${k} AND t.cozum_zamani IS NOT NULL AND ${ay('t.cozum_zamani')}` });
const aylikTest: Sorgu = { sql: `SELECT 1 payda, CASE WHEN EXISTS (SELECT 1 FROM geri_yukleme_testi g WHERE ${GENEL} AND g.tur = 'Örnek Kayıt' AND ${ay('g.zaman')}) THEN 1 ELSE 0 END pay` };
const BI_DS = 't.atanan_ref = $1';
// YG-960 (V-1136): iş günüyle tanımlı göstergeler is_gunu_ekle ile (pazar ve tam gün resmi tatil hariç).
const AY_SONU = `(to_date($2, 'YYYY-MM') + interval '1 month' - interval '1 day')::date`;
const karneKapanis: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kapanis_zamani IS NOT NULL AND (k.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle(${AY_SONU}, 5)) pay FROM personel_karne_donem k WHERE ${GENEL} AND k.donem = $2 AND (k.kapanis_zamani IS NOT NULL OR is_gunu_ekle(${AY_SONU}, 5) < current_date)` };
const puantajAktarim: Sorgu = { sql: `SELECT CASE WHEN count(*) > 0 AND (bool_and(p.bordro_aktarim_zamani IS NOT NULL) OR is_gunu_ekle(${AY_SONU}, 3) < current_date) THEN 1 ELSE 0 END payda,
  CASE WHEN count(*) > 0 AND bool_and(p.bordro_aktarim_zamani IS NOT NULL AND (p.bordro_aktarim_zamani AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle(${AY_SONU}, 3)) THEN 1 ELSE 0 END pay FROM puantaj_kaydi p WHERE ${GENEL} AND to_char(p.tarih, 'YYYY-MM') = $2` };
const raporSuresi = (k: string): Sorgu => ({ kapsam: 'Onaya sunma, raporun kaydedildiği an (onay kartı aynı anda açılır) olarak sayılıyor.', sql: `SELECT sum(d.zorluk_katsayisi) payda, coalesce(sum(d.zorluk_katsayisi) FILTER (WHERE r.ilk IS NOT NULL AND (r.ilk AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle((e.saha_cikis_zamani AT TIME ZONE 'Europe/Istanbul')::date, 2)), 0) pay
  FROM kesif e JOIN dosya d ON d.kimlik = e.dosya_ref LEFT JOIN LATERAL (SELECT min(t.olusturma_zamani) ilk FROM teknik_rapor t WHERE t.dosya_ref = e.dosya_ref AND t.rapor_turu = 'İlk Rapor' AND t.olusturma_zamani >= e.saha_cikis_zamani) r ON true
  WHERE ${k} AND e.saha_cikis_zamani IS NOT NULL AND ${ay('e.saha_cikis_zamani')} AND (r.ilk IS NOT NULL OR is_gunu_ekle((e.saha_cikis_zamani AT TIME ZONE 'Europe/Istanbul')::date, 2) < current_date)` });
const raporIlkKabul = (k: string): Sorgu => ({ sql: `SELECT sum(d.zorluk_katsayisi) payda, coalesce(sum(d.zorluk_katsayisi) FILTER (WHERE NOT EXISTS (SELECT 1 FROM teknik_rapor y WHERE y.onceki_surum_ref = t.kimlik)), 0) pay FROM teknik_rapor t JOIN dosya d ON d.kimlik = t.dosya_ref WHERE ${k} AND t.onceki_surum_ref IS NULL AND ${ay('t.olusturma_zamani')}` });
// YG-960 (V-1135): müşteri ilişkileri ve İK göstergeleri şikâyet, memnuniyet anketi ve Akademi kayıtlarından.
const sikayetYanit: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE g.yanit_zamani IS NOT NULL AND g.yanit_zamani <= g.yanit_son) pay FROM garanti_sikayet g WHERE ${GENEL} AND 'Şikâyet' = ANY(g.kayit_turu) AND g.yanit_son IS NOT NULL AND ${ay('g.bildirim_zamani')} AND (g.yanit_zamani IS NOT NULL OR g.yanit_son < now())` };
const memnuniyet: Sorgu = { olcek: 5, sql: `SELECT count(*) payda, coalesce(sum(a.ortalama), 0) pay FROM memnuniyet_anketi a WHERE ${GENEL} AND a.cevap_zamani IS NOT NULL AND a.ortalama IS NOT NULL AND ${ay('a.cevap_zamani')}` };
const anketYanit: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE a.cevap_zamani IS NOT NULL) pay FROM memnuniyet_anketi a WHERE ${GENEL} AND a.gonderim_zamani IS NOT NULL AND ${ay('a.gonderim_zamani')}` };
const zorunluEgitim: Sorgu = { kapsam: 'Dönem sonu yerine güncel durum ölçülüyor; ders beyanı güncel sürüme göre aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM akademi_ders d WHERE d.aktif AND d.tur = 'Zorunlu'
  AND (cardinality(d.roller) = 0 OR d.roller && (SELECT array_agg(r.rol_adi) FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = h.kimlik AND a.atama_durumu = 'Aktif'))
  AND NOT EXISTS (SELECT 1 FROM akademi_beyan x WHERE x.ders_ref = d.kimlik AND x.surum = d.surum AND x.personel_ref = h.kimlik))) pay FROM kullanici_hesabi h WHERE ${GENEL} AND $2::text IS NOT NULL AND h.kullanici_grubu = 'LGM İç Rolü' AND h.hesap_durumu = 'Aktif'` };

/** Karne Gösterge Kataloğu: kayıtlardan hesaplanabilen göstergeler. Listede olmayan "Ölçüm Yok" kalır. */
export const EK_SORGU: Record<string, Record<string, Sorgu>> = {
  CEO: { 'İlk seferde kabul oranı (şirket)': ilkKabul(GENEL, false), 'Şirket teklif dönüşüm oranı': donusum, 'Sigorta tahsilat süresi uyumu': tahsilat(`${GENEL} AND d.musteri_turu = 'Sigorta Şirketi'`) },
  'Operasyon Müdürü': { 'Müdürlük hizmet süresi uyumu': sure(GENEL, false), 'Teklif dönüşümü': donusum, 'Kayıt bütünlüğü (müdürlük)': kayit(GENEL) },
  'Operasyon Yöneticisi': { 'Gözetim dosyalarında süre uyumu': sure(OY, true), 'Gözetim dosyalarında kayıt bütünlüğü': kayit(OY), 'Yönetici nöbeti yanıt süresi': { sql: `SELECT count(*) payda, count(*) FILTER (WHERE n.donus_zamani <= n.son_zaman) pay FROM nobet_cagrisi n WHERE (n.donen_ref = $1 OR n.sorumlu_ref = $1) AND ${ay('n.olusturma_zamani')}` } },
  'Teknik ve Operasyon Direktörü': { 'Garanti ve yeniden işlem oranı': garanti(GENEL) },
  'Teknik Müdür': { 'Müdürlük ilk seferde kabul oranı': ilkKabul(GENEL, true), 'Garanti ve yeniden işlem oranı': garanti(GENEL), 'Zorluk katsayısı disiplini': { sql: `SELECT count(DISTINCT f.dosya_ref) payda, count(DISTINCT f.dosya_ref) FILTER (WHERE EXISTS (SELECT 1 FROM dosya_zorluk_kaydi z WHERE z.dosya_ref = f.dosya_ref)) pay FROM fiyat_teklifi f WHERE ${GENEL} AND f.karar IN ${ONAY} AND ${ay('f.karar_zamani')}` } },
  'Teknik Yönetici': { 'Gözetim dosyalarında teknik rapor süresi': raporSuresi(TY), 'Gözetim dosyalarında ilk seferde kabul': ilkKabul(TY, true), 'Kritik kontrol tamlığı': kritik(TY) },
  'Teknik Uzman': { 'Garanti ve yeniden işlem oranı': garanti(TU) },
  'Saha Sorumlusu': { 'Saha kilometre taşı uyumu': kmUyum(SS), 'Saha günlüğü kapanışı': { sql: `SELECT count(*) payda, count(*) FILTER (WHERE (g.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date = g.tarih) pay FROM firma_gunluk_kaydi g JOIN is_emri e ON e.kimlik = g.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE ${SS} AND to_char(g.tarih, 'YYYY-MM') = $2` } },
  'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)': { 'Tahsilat süresi (portföy)': tahsilat('d.ticari_sorumlu_ref = $1'), 'Teklif iade oranı': { kapsam: 'Tüm iadeler sayılıyor; hata nedeni ayrılmıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM is_karti_adim a WHERE a.is_ref = k.kimlik AND a.karar = 'Gerekçeyle İade Et')) pay FROM is_karti k WHERE k.tur = 'Fiyat Teklifi' AND k.hazirlayan_ref = $1 AND ${ay('k.olusturma_zamani')}` } },
  'Kalite Müdürü': { 'İlk seferde kabul oranı': ilkKabul(GENEL, false), 'Kritik kontrol tamlığı': kritik(GENEL), 'Koşullu kabul kapanışı': { sql: `SELECT count(*) payda, count(*) FILTER (WHERE (a.kapanis_zamani AT TIME ZONE 'Europe/Istanbul')::date <= a.hedef_tarih) pay FROM acik_is_kalemi a WHERE ${GENEL} AND a.hedef_tarih < current_date AND to_char(a.hedef_tarih, 'YYYY-MM') = $2` } },
  'Bilgi İşlem Destek Sorumlusu': { 'İlk yanıt süresi uyumu': yanitUyum(BI_DS), 'Çözüm süresi uyumu': cozumUyum('t.cozen_ref = $1', ['D1', 'D2', 'D3']), 'Yeniden açılma oranı': yenidenAcilma('t.cozen_ref = $1') },
  'Bilgi İşlem Müdür Yardımcısı': { 'Destek hizmet seviyesi uyumu': hizmetSeviyesi(GENEL), 'Aylık geri yükleme testi': aylikTest, 'Tekrarlayan talep oranı': yenidenAcilma(GENEL) },
  'Bilgi İşlem Müdürü': {
    'Yedek başarı oranı': { kapsam: 'Döngüden çıkan yedek, hata kaydı yoksa başarılı sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE y.durum = 'Başarılı' OR (y.durum = 'Döngüden Çıktı' AND y.hata IS NULL)) pay FROM yedek_kaydi y WHERE ${GENEL} AND y.durum <> 'Sürüyor' AND ${ay('y.baslangic')}` },
    'Geri yükleme testi zamanlılığı': { ...aylikTest, kapsam: 'Yalnız aylık örnek test sayılıyor; 6 aylık tam test ve yıllık tatbikat takvimi henüz bağlanmadı.' },
    'Erişim incelemesi zamanlılığı': { sql: `SELECT count(*) payda, count(*) FILTER (WHERE e.durum = 'Tamamlandı' AND coalesce((SELECT max(k.karar_zamani) FROM erisim_inceleme_kalemi k WHERE k.inceleme_ref = e.kimlik), e.olusturma_zamani) <= e.son_zaman) pay FROM erisim_inceleme e WHERE ${GENEL} AND ${ay('e.son_zaman')} AND (e.durum = 'Tamamlandı' OR e.son_zaman < now())` },
    'Destek hizmet seviyesi uyumu': hizmetSeviyesi(GENEL) },
  'Bilgi Teknolojileri ve Firma Yönetimi Direktörü': { 'D1–D2 destek çözüm uyumu': cozumUyum(GENEL, ['D1', 'D2']) },
  'Müşteri ve Paydaş İlişkileri Müdürü': { 'Şikâyet ilk yanıt uyumu': sikayetYanit, 'Müşteri memnuniyet puanı': memnuniyet, 'Geri bildirim yanıt oranı': anketYanit },
  'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı': { 'Şikâyet ilk yanıt uyumu': sikayetYanit },
  'Strateji ve Kurumsal Gelişim Direktörü': { 'Şikâyet ilk yanıt uyumu': sikayetYanit, 'Müşteri memnuniyet puanı': memnuniyet },
  'İnsan Kaynakları Müdürü': { 'Karne dönem kapanış zamanlılığı': karneKapanis, 'Puantaj aktarım zamanlılığı': puantajAktarim, 'Zorunlu eğitim tamamlama oranı': zorunluEgitim },
  'İnsan Kaynakları Sorumlusu': { 'Karne kapanış zamanlılığı': karneKapanis, 'Puantaj aktarım zamanlılığı': puantajAktarim },
  'Teknik Müdür Yardımcısı': { 'Müdürlük teknik rapor süresi': raporSuresi(GENEL), 'Müdürlük teknik rapor ilk seferde kabul': raporIlkKabul(GENEL) },
  'Tedarik Sorumlusu': { 'Seçim gerekçesi tamlığı': { sql: `SELECT count(*) payda, count(*) FILTER (WHERE s.tedarikci_teklif_ref IS NOT NULL OR length(trim(coalesce(s.secim_gerekcesi, ''))) > 0) pay FROM tedarik_siparisi s WHERE s.hazirlayan_ref = $1 AND ${ay('s.olusturma_zamani')}` } },
};

// YG-960, YG-961 (CEO 01.12.2026 devam): katalogdaki aynı tanımlı göstergeler başka rollere de mevcut ölçümle bağlanır; yeni ölçümler yalnız kaydı bulunan göstergelerde.
const nobetYanit: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE n.donus_zamani <= n.son_zaman) pay FROM nobet_cagrisi n WHERE (n.donen_ref = $1 OR n.sorumlu_ref = $1) AND ${ay('n.olusturma_zamani')}` };
const secimGerekcesi = (k: string): Sorgu => ({ sql: `SELECT count(*) payda, count(*) FILTER (WHERE s.tedarikci_teklif_ref IS NOT NULL OR length(trim(coalesce(s.secim_gerekcesi, ''))) > 0) pay FROM tedarik_siparisi s WHERE ${k} AND ${ay('s.olusturma_zamani')}` });
const kvkkYanit: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE b.yanit_tarihi <= b.son_yanit_tarihi) pay FROM ilgili_kisi_basvurusu b WHERE ${GENEL} AND b.yanit_tarihi IS NOT NULL AND to_char(b.yanit_tarihi, 'YYYY-MM') = $2` };
const ihlalBildirim: Sorgu = { kapsam: 'Kurula bildirim kararı verilen ihlaller sayılıyor; süre öğrenme anından başlıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE v.kurul_bildirim_zamani IS NOT NULL AND v.kurul_bildirim_zamani <= v.ogrenme_zamani + interval '72 hours') pay FROM veri_ihlali v WHERE ${GENEL} AND v.bildirim_karari = 'Bildirilecek' AND ${ay('v.ogrenme_zamani')} AND (v.kurul_bildirim_zamani IS NOT NULL OR v.ogrenme_zamani + interval '72 hours' < now())` };
const hukukiGorus: Sorgu = { kapsam: 'Firma başvurusu hukuki görüş talepleri sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE g.gorus_zamani IS NOT NULL AND (g.gorus_zamani AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle((g.olusturma_zamani AT TIME ZONE 'Europe/Istanbul')::date, 3)) pay FROM firma_hukuk_gorusu g WHERE ${GENEL} AND ${ay('g.olusturma_zamani')} AND (g.gorus_zamani IS NOT NULL OR is_gunu_ekle((g.olusturma_zamani AT TIME ZONE 'Europe/Istanbul')::date, 3) < current_date)` };
const gazeteTarama: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE r.tarama_zamani IS NOT NULL) pay FROM resmi_gazete_tarama r WHERE ${GENEL} AND to_char(to_date(r.donem, 'IYYY-"W"IW'), 'YYYY-MM') = $2 AND (r.tarama_zamani IS NOT NULL OR to_date(r.donem, 'IYYY-"W"IW') + 7 <= current_date)` };
const sozlesmeTamlik: Sorgu = { kapsam: 'Sözleşme kaydında ayrı sürüm alanı olmadığından fesih bildirim son günü ve Sözleşme Sahibi sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE z.fesih_bildirim_son IS NOT NULL AND z.sozlesme_sahibi_ref IS NOT NULL) pay FROM sozlesme_kaydi z WHERE ${GENEL} AND ${ay('z.olusturma_zamani')}` };
const sozlesmeYenileme: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE z.karar_tarihi IS NOT NULL AND z.karar_tarihi <= z.fesih_bildirim_son - 45) pay FROM sozlesme_kaydi z WHERE ${GENEL} AND z.fesih_bildirim_son IS NOT NULL AND to_char(z.fesih_bildirim_son - 45, 'YYYY-MM') = $2 AND z.fesih_bildirim_son - 45 < current_date` };
const belgeGuncelligi: Sorgu = { kapsam: 'Dönem sonu yerine güncel durum ölçülüyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM sicil_belgesi s WHERE s.kurulus_ref = k.kimlik AND s.gecerlilik_bitis < current_date AND NOT EXISTS (SELECT 1 FROM sicil_belgesi y WHERE y.kurulus_ref = s.kurulus_ref AND y.tur = s.tur AND y.gecerlilik_bitis >= current_date))) pay FROM kurulus k WHERE ${GENEL} AND $2::text IS NOT NULL AND k.ag_statusu = 'Aktif'` };
const idariTalep: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.teslim_zamani IS NOT NULL AND (t.teslim_zamani AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle((t.olusturma_zamani AT TIME ZONE 'Europe/Istanbul')::date, 5)) pay FROM idari_talep t WHERE ${GENEL} AND ${ay('t.olusturma_zamani')} AND (t.teslim_zamani IS NOT NULL OR is_gunu_ekle((t.olusturma_zamani AT TIME ZONE 'Europe/Istanbul')::date, 5) < current_date)` };
const uygunsuzlukSure: Sorgu = { kapsam: 'Minör ve Majör uygunsuzlukta kaydın hedef zamanında kapanması sayılıyor; Majör plan sunma anı ayrı tutulmuyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE u.kapanis_zamani IS NOT NULL AND u.kapanis_zamani <= u.hedef_zamani) pay FROM uygunsuzluk u WHERE ${GENEL} AND u.sinif IN ('Minör', 'Majör') AND u.hedef_zamani IS NOT NULL AND ${ay('u.hedef_zamani')} AND (u.kapanis_zamani IS NOT NULL OR u.hedef_zamani < now())` };

const EK_SORGU_2: Record<string, Record<string, Sorgu>> = {
  'Ticari İşler Direktörü': { 'Teklif dönüşüm oranı': donusum, 'Sigorta tahsilat süresi uyumu': tahsilat(`${GENEL} AND d.musteri_turu = 'Sigorta Şirketi'`) },
  'Risk ve Kalite Direktörü': { 'İlk seferde kabul oranı': ilkKabul(GENEL, false) },
  'Operasyon Müdür Yardımcısı': { 'Müdürlük hizmet süresi uyumu': sure(GENEL, false), 'Yönetici nöbeti yanıt süresi': nobetYanit, 'Kapanış paketi tamlığı': kayit(GENEL) },
  'Teknik Müdür Yardımcısı': { 'Kritik kontrol tamlığı': kritik(GENEL), 'Yönetici nöbeti yanıt süresi': nobetYanit },
  'Teknik ve Operasyon Direktörü': { 'Direktörlük hizmet süresi uyumu': sure(GENEL, true), 'Direktörlük ilk seferde kabul oranı': ilkKabul(GENEL, true) },
  'Teknik Uzman': { 'Keşif raporu süresi': raporSuresi(TU), 'Teknik rapor ilk seferde kabul': raporIlkKabul(TU) },
  'Tedarik Yöneticisi': { 'Seçim gerekçesi tamlığı': secimGerekcesi(GENEL) },
  'Hukuk ve Uyum Direktörü': { 'KVKK başvuru yanıt süresi': kvkkYanit, 'Veri ihlali bildirim süresi': ihlalBildirim, 'Hukuki görüş süresi': hukukiGorus, 'Sözleşme yenileme hazırlığı': sozlesmeYenileme },
  'Hukuk ve Uyum Uzmanı': { 'Resmî Gazete tarama sürekliliği': gazeteTarama, 'Sözleşme kaydı tamlığı': sozlesmeTamlik },
  'Firma Yönetimi Müdürü': { 'Belge güncelliği': belgeGuncelligi },
  'Sicil Sorumlusu': { 'Belge güncelliği': belgeGuncelligi },
  'İdari İşler Müdürü': { 'İdari talep karşılama süresi': idariTalep },
  'Kalite Müdürü': { 'Uygunsuzluk süre uyumu': uygunsuzlukSure },
};
for (const [r, m] of Object.entries(EK_SORGU_2)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

// YG-960, YG-961 (CEO 01.12.2026 devam, 3. parti): yeni kayıtlarla ölçülebilen göstergeler (banka ekstresi, teknik kabul zamanı, toplantı, iç denetim örneklemi,
// kalibrasyon, varlık sayımı, kontrol noktası). Hedef ve eşik tanımlanmadı; hedefler katalogdan gelir.
const IST = (z: string) => `(${z} AT TIME ZONE 'Europe/Istanbul')::date`;
const bankaEslestirme: Sorgu = { kapsam: 'Alacak hareketleri sayılıyor; karar (onay veya kapsam dışı) ertesi iş günü sonuna kadar.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE h.eslesme_durumu IN ('Onaylandı', 'Kapsam Dışı') AND h.karar_zamani IS NOT NULL AND ${IST('h.karar_zamani')} <= is_gunu_ekle(h.tarih, 1)) pay
  FROM banka_hareketi h WHERE ${GENEL} AND h.tutar > 0 AND to_char(h.tarih, 'YYYY-MM') = $2 AND (h.karar_zamani IS NOT NULL OR is_gunu_ekle(h.tarih, 1) < current_date)` };
const alacak30: Sorgu = { kapsam: 'Dönem sonu yerine güncel açık alacak ölçülüyor (EUR).', sql: `SELECT coalesce(sum(f.toplam_eur - f.tahsil_edilen_eur), 0) payda, coalesce(sum(f.toplam_eur - f.tahsil_edilen_eur) FILTER (WHERE f.vade < current_date - 30), 0) pay
  FROM musteri_faturasi f WHERE ${GENEL} AND $2::text IS NOT NULL AND f.durum IN ('Faturalandı', 'Kısmi Tahsil')` };
const kalibrasyon: Sorgu = { kapsam: 'Güncel durum; ara doğrulama aralığı tanımlı olmadığından yalnız kalibrasyon geçerliliği sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE c.kalibrasyon_tarihi IS NOT NULL AND (c.kalibrasyon_tarihi + make_interval(months => c.aralik_ay))::date >= current_date) pay
  FROM olcum_cihazi c WHERE ${GENEL} AND $2::text IS NOT NULL AND c.durum = 'Kullanımda'` };
const proforma = (k: string): Sorgu => ({ kapsam: 'Dosyadaki ilk teknik kabulden (garanti işi hariç) itibaren 2 iş günü içinde açılan proforma sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM musteri_faturasi f WHERE f.dosya_ref = x.kimlik AND ${IST('f.olusturma_zamani')} <= is_gunu_ekle(x.kabul, 2))) pay
  FROM (SELECT d.kimlik, min(${IST('e.teknik_kabul_zamani')}) kabul FROM dosya d JOIN is_emri e ON e.dosya_ref = d.kimlik WHERE ${k} AND e.teknik_kabul_zamani IS NOT NULL AND e.is_emri_turu <> 'GR' GROUP BY d.kimlik) x
  WHERE to_char(x.kabul, 'YYYY-MM') = $2 AND (is_gunu_ekle(x.kabul, 2) < current_date OR EXISTS (SELECT 1 FROM musteri_faturasi f WHERE f.dosya_ref = x.kimlik))` });
const YONETIM_TPL = `t.tpl_kod IN ('TPL-03', 'TPL-04', 'TPL-05', 'TPL-10') AND t.durum <> 'İptal'`;
const tutanak: Sorgu = { kapsam: 'Kapanış (tutanak) kaydı toplantı gününden sonraki 1 iş günü içinde sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.kapanis_zamani IS NOT NULL AND ${IST('t.kapanis_zamani')} <= is_gunu_ekle(${IST('t.baslangic')}, 1)) pay
  FROM toplanti t WHERE ${GENEL} AND ${YONETIM_TPL} AND ${ay('t.baslangic')} AND (t.kapanis_zamani IS NOT NULL OR is_gunu_ekle(${IST('t.baslangic')}, 1) < current_date)` };
const toplantiDuzen: Sorgu = { kapsam: 'Davet, gündemle birlikte toplantıdan en az 24 saat önce sistemde açılmış sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.olusturma_zamani <= t.baslangic - interval '24 hours' AND length(trim(coalesce(t.gundem, ''))) > 0) pay
  FROM toplanti t WHERE ${GENEL} AND ${YONETIM_TPL} AND ${ay('t.baslangic')} AND t.baslangic < now()` };
const orneklem: Sorgu = { kapsam: 'Dönemin örneklemi kapanan dosyaların %10\'u (en az 1) olarak seçilir; incelenen örnek sayılıyor.', sql: `SELECT CASE WHEN count(*) = 0 THEN 0 ELSE greatest(1, ceil(max(o.havuz) * 0.1))::int END payda, count(*) FILTER (WHERE o.inceleme_zamani IS NOT NULL) pay
  FROM ic_denetim_orneklemi o WHERE ${GENEL} AND o.donem = $2` };
const sayim = (k: string): Sorgu => ({ kapsam: 'Sayımda Bulundu sonucu kayıtla eşleşme sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE s.sonuc = 'Bulundu') pay FROM varlik_sayim s WHERE ${k} AND ${ay('s.zaman')}` });
const kontrolZamani = (k: string): Sorgu => ({ kapsam: 'Yapılma anı serbest bırakma veya onaya gönderme zamanı; planlanan gün içinde sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE coalesce(k.serbest_birakma_zamani, k.onaya_gonderme_zamani) IS NOT NULL AND ${IST('coalesce(k.serbest_birakma_zamani, k.onaya_gonderme_zamani)')} <= ${IST('k.planlanan_zaman')}) pay
  FROM kontrol_noktasi k WHERE ${k} AND k.planlanan_zaman IS NOT NULL AND ${ay('k.planlanan_zaman')} AND k.planlanan_zaman < now()` });

const EK_SORGU_3: Record<string, Record<string, Sorgu>> = {
  'Muhasebe ve Finans Müdür Yardımcısı': { 'Banka eşleştirme oranı': bankaEslestirme },
  'Genel Müdür Yardımcısı': { 'Vadesi 30 günü geçen alacak oranı': alacak30 },
  'Kalite Müdürü': { 'Kalibrasyon güncelliği': kalibrasyon },
  'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)': { 'Proforma süre uyumu': proforma('d.ticari_sorumlu_ref = $1') },
  'Muhasebe ve Finans Yöneticisi': { 'Proforma süre uyumu (ekip)': { ...proforma(GENEL), kapsam: 'Müdürlükteki tüm dosyalar sayılıyor; ilk teknik kabulden itibaren 2 iş günü içinde açılan proforma.' } },
  'CEO Asistanı': { 'Tutanak kayıt süresi': tutanak, 'Toplantı düzenleme uyumu': toplantiDuzen },
  'İç Denetim Müdürü': { 'Aylık dosya örneklemi gerçekleşmesi': orneklem },
  'İdari İşler Müdürü': { 'Zimmet kayıt tamlığı': sayim(GENEL) },
  'İdari İşler Sorumlusu': { 'Zimmet kayıt doğruluğu': sayim('s.sayan_ref = $1') },
  'Kalite Müdür Yardımcısı': { 'Kontrol noktası zamanlılığı': kontrolZamani(GENEL) },
  'Kalite Uzmanı (Kalite Kontrolör)': { 'Kontrol zamanlılığı': kontrolZamani('$1 = ANY(k.dogrulayanlar)') },
};
for (const [r, m] of Object.entries(EK_SORGU_3)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

// YG-960, YG-961 (4. parti): tedarik teslim ve giriş kabulü, tekrarlayan şikâyet, erişim talebi uygulama ve TPL-06 kayıtlarından.
const girisUygunluk: Sorgu = { kapsam: 'Giriş kabul kararı Kabul olan teslimler sayılıyor; Koşullu Kabul, karantina, ret ve iade uygun sayılmıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE m.kabul_karari = 'Kabul') pay
  FROM malzeme_giris_kabulu m WHERE ${GENEL} AND m.kabul_karari IS NOT NULL AND ${ay('coalesce(m.onay_zamani, m.olusturma_zamani)')}` };
const zamanindaTeslim = (k: string): Sorgu => ({ kapsam: 'Sipariş bazında: tüm kalemler ihtiyaç (teslim) tarihine kadar kabul edilmişse zamanında sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM tedarik_siparisi_kalemi x WHERE x.siparis_ref = s.kimlik AND x.teslim_alinan < x.miktar)
    AND (SELECT max(${IST('coalesce(m.onay_zamani, m.olusturma_zamani)')}) FROM malzeme_giris_kabulu m WHERE m.siparis_ref = s.kimlik AND m.kabul_karari IN ('Kabul', 'Koşullu Kabul')) <= s.teslim_tarihi) pay
  FROM tedarik_siparisi s WHERE ${k} AND s.statu NOT IN ('Taslak', 'Onay Bekliyor', 'İptal') AND s.teslim_tarihi IS NOT NULL AND to_char(s.teslim_tarihi, 'YYYY-MM') = $2 AND s.teslim_tarihi < current_date` });
const tekrarlayanSikayet: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE g.tekrarlayan) pay FROM garanti_sikayet g WHERE ${GENEL} AND 'Şikâyet' = ANY(g.kayit_turu) AND ${ay('g.bildirim_zamani')}` };
const erisimUygulama: Sorgu = { kapsam: 'İş onayından teknik atamaya 1 iş günü içinde geçen talep sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE e.teknik_atama_zamani IS NOT NULL AND ${IST('e.teknik_atama_zamani')} <= is_gunu_ekle(${IST('e.is_onayi_zamani')}, 1)) pay
  FROM erisim_talebi e WHERE ${GENEL} AND e.is_onayi_zamani IS NOT NULL AND ${ay('e.is_onayi_zamani')} AND (e.teknik_atama_zamani IS NOT NULL OR is_gunu_ekle(${IST('e.is_onayi_zamani')}, 1) < current_date)` };
const tpl06: Sorgu = { kapsam: 'Teklifi dönemde ilk kez gönderilen gözetim dosyalarında, gönderimden önce yapılmış TPL-06 toplantısı aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM toplanti t WHERE t.dosya_ref = x.kimlik AND t.tpl_kod = 'TPL-06' AND t.durum <> 'İptal' AND t.baslangic < x.ilk)) pay
  FROM (SELECT d.kimlik, min(f.gonderim_zamani) ilk FROM dosya d JOIN fiyat_teklifi f ON f.dosya_ref = d.kimlik WHERE ${TY} AND f.gonderim_zamani IS NOT NULL GROUP BY d.kimlik) x WHERE to_char(x.ilk AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM') = $2` };

const EK_SORGU_4: Record<string, Record<string, Sorgu>> = {
  'Tedarik Yönetimi Müdürü': { 'Giriş kabulünde ilk seferde uygunluk': girisUygunluk, 'Zamanında teslim oranı': zamanindaTeslim(GENEL) },
  'Tedarik Müdür Yardımcısı': { 'Zamanında teslim oranı (müdürlük)': zamanindaTeslim(GENEL) },
  'Tedarik Yöneticisi': { 'Ekip zamanında teslim oranı': zamanindaTeslim(GENEL) },
  'Tedarik Sorumlusu': { 'Zamanında teslim oranı': zamanindaTeslim('s.hazirlayan_ref = $1') },
  'Strateji ve Kurumsal Gelişim Direktörü': { 'Tekrarlayan şikâyet oranı': tekrarlayanSikayet },
  'Sistem Yöneticisi': { 'Erişim talebi uygulama süresi': erisimUygulama },
  'Teknik Yönetici': { 'TPL-06 uygulama oranı': tpl06 },
};
for (const [r, m] of Object.entries(EK_SORGU_4)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-960, YG-961: beşinci parti; kayıtta zaman damgası bulunan göstergeler. */
const kritikIlkYanit: Sorgu = { kapsam: 'Kritik öncelikli taleplerde bildirimin alınmasından ilk yanıta 30 dakika sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.ilk_yanit_zamani IS NOT NULL AND t.ilk_yanit_zamani <= t.bildirim_alinma_zamani + interval '30 minutes') pay
  FROM talep t WHERE ${GENEL} AND t.oncelik = 'Kritik' AND t.bildirim_alinma_zamani IS NOT NULL AND ${ay('t.bildirim_alinma_zamani')} AND (t.ilk_yanit_zamani IS NOT NULL OR t.bildirim_alinma_zamani + interval '30 minutes' < now())` };
const sigortaOnayKayit = (k: string): Sorgu => ({ kapsam: 'Onayın geliş günü ile kayıt günü (İstanbul saati) aynı olan sigorta onayı sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE ${IST('s.olusturma_zamani')} = ${IST('s.gelis_zamani')}) pay FROM sigorta_onayi s WHERE ${k} AND s.gelis_zamani IS NOT NULL AND ${ay('s.gelis_zamani')}` });
const ayrilisErisim: Sorgu = { kapsam: 'Ayrılış tarihi son iş günü sayılıyor; hesabın o gün sonuna kadar kapanması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE h.kapanma_zamani IS NOT NULL AND ${IST('h.kapanma_zamani')} <= p.ayrilis_tarihi) pay
  FROM personel_karti p JOIN kullanici_hesabi h ON h.kimlik = p.kullanici_ref WHERE ${GENEL} AND p.ayrilis_tarihi IS NOT NULL AND to_char(p.ayrilis_tarihi, 'YYYY-MM') = $2 AND (h.kapanma_zamani IS NOT NULL OR p.ayrilis_tarihi < current_date)` };
const direktorlukOrtalama: Sorgu = { olcek: 100, kapsam: 'Dönemde nihai puanı oluşmuş direktör karneleri sayılıyor.', sql: `SELECT count(*) payda, coalesce(sum(k.nihai_puan), 0) pay FROM personel_karne_donem k WHERE ${GENEL} AND k.donem = $2 AND k.rol_adi LIKE '% Direktörü' AND k.nihai_puan IS NOT NULL` };
const kalitePlaniTamlik: Sorgu = { kapsam: 'Dönemde ilk iş emri açılan dosyada, iş emrinden önce açılmış FR-KLT-014 kalite planı aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM kalite_plani q WHERE q.dosya_ref = x.dosya_ref AND q.olusturma_zamani <= x.ilk)) pay
  FROM (SELECT e.dosya_ref, min(e.olusturma_zamani) ilk FROM is_emri e GROUP BY e.dosya_ref) x WHERE ${GENEL} AND ${ay('x.ilk')}` };
const dfEtkinlik: Sorgu = { kapsam: 'Kapanan düzeltici ve önleyici faaliyetlerde hedef tarihte tamamlanma ve yeniden açılmama sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE f.tamamlanma_tarihi <= f.hedef_tarih AND f.yeniden_acilma = 0 AND f.etkinlik_sonucu IS DISTINCT FROM 'Etkisiz') pay
  FROM duzeltici_faaliyet f WHERE ${GENEL} AND f.statu = 'Kapalı' AND f.tamamlanma_tarihi IS NOT NULL AND to_char(f.tamamlanma_tarihi, 'YYYY-MM') = $2` };
const MAJOR_PLAN = `is_gunu_ekle(${IST('u.olusturma_zamani')}, 2)`;
const majorPlan: Sorgu = { kapsam: 'Plan, uygunsuzluğun kök neden analizine bağlı ilk düzeltici faaliyet kaydıdır.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE x.plan IS NOT NULL AND ${IST('x.plan')} <= x.son) pay FROM (
  SELECT u.kimlik, ${MAJOR_PLAN} son, (SELECT min(f.olusturma_zamani) FROM duzeltici_faaliyet f JOIN kok_neden_analizi k ON k.kimlik = f.kok_neden_ref WHERE k.uygunsuzluk_ref = u.kimlik) plan
  FROM uygunsuzluk u WHERE ${GENEL} AND u.sinif = 'Majör' AND u.statu <> 'Geçersiz' AND ${ay('u.olusturma_zamani')}) x WHERE x.plan IS NOT NULL OR x.son < current_date` };

const EK_SORGU_5: Record<string, Record<string, Sorgu>> = {
  'CEO': { 'Kritik dosya ilk yanıt uyumu': kritikIlkYanit },
  'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)': { 'Sigorta onayı kayıt süresi': sigortaOnayKayit('s.kaydi_yapan_ref = $1') },
  'Sistem Yöneticisi': { 'Ayrılışta erişim kapatma': ayrilisErisim },
  'Genel Müdür Yardımcısı': { 'Direktörlük karne ortalaması': direktorlukOrtalama },
  'Kalite Müdür Yardımcısı': { 'Kalite planı tamlığı': kalitePlaniTamlik },
  'Risk ve Kalite Direktörü': { 'Düzeltici faaliyet etkinliği': dfEtkinlik, 'Majör uygunsuzluk plan süresi': majorPlan },
};
for (const [r, m] of Object.entries(EK_SORGU_5)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-960, YG-961: altıncı parti. */
const geriBildirimTalebi: Sorgu = { kapsam: 'Dönemde kapanan tüm dosyalar sayılıyor; memnuniyet anketinin kapanıştan sonraki 3 iş günü içinde gönderilmesi aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM memnuniyet_anketi a WHERE a.dosya_ref = d.kimlik AND a.gonderim_zamani IS NOT NULL AND ${IST('a.gonderim_zamani')} <= is_gunu_ekle(${IST('d.kapanis_zamani')}, 3))) pay
  FROM dosya d WHERE ${GENEL} AND d.kapanis_zamani IS NOT NULL AND ${ay('d.kapanis_zamani')} AND (EXISTS (SELECT 1 FROM memnuniyet_anketi a WHERE a.dosya_ref = d.kimlik AND a.gonderim_zamani IS NOT NULL) OR is_gunu_ekle(${IST('d.kapanis_zamani')}, 3) < current_date)` };
const IMHA_BAS = `to_date($2, 'YYYY-MM')`;
const imhaListesi: Sorgu = { kapsam: 'Ocak ve Temmuz dönemlerinde, dönem başlamadan oluşturulmuş imha listesi aranıyor.', sql: `SELECT CASE WHEN right($2, 2) IN ('01', '07') AND ${IMHA_BAS} <= current_date THEN 1 ELSE 0 END payda,
  CASE WHEN EXISTS (SELECT 1 FROM imha_listesi l WHERE ${GENEL} AND l.yil = extract(year FROM ${IMHA_BAS})::int AND l.imha_donemi = CASE right($2, 2) WHEN '01' THEN 'Ocak' ELSE 'Temmuz' END AND ${IST('l.liste_olusturma_zamani')} < ${IMHA_BAS}) THEN 1 ELSE 0 END pay` };
const talepDagitim: Sorgu = { kapsam: 'Onaylanan teknik malzeme talebinin ilk Tedarik Sorumlusu atamasına kadar geçen süre; Kritik öncelikli dosyada 2 saat, diğerlerinde aynı iş günü.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE x.atama IS NOT NULL AND CASE WHEN x.oncelik = 'Kritik' THEN x.atama <= x.onay_zamani + interval '2 hours' ELSE ${IST('x.atama')} = ${IST('x.onay_zamani')} END) pay FROM (
  SELECT f.onay_zamani, d.oncelik, (SELECT min(t.zaman) FROM tedarik_dagitim t WHERE t.form_ref = f.kimlik) atama FROM form_kaydi f JOIN dosya d ON d.kimlik = f.dosya_ref
  WHERE ${GENEL} AND f.form_kodu = 'FR-MLZ-001' AND f.durum = 'Onaylı' AND f.onay_zamani IS NOT NULL AND ${ay('f.onay_zamani')}) x` };
const tpl01 = (k: string): Sorgu => ({ kapsam: 'Saha günü, firmanın günlük saha kaydı girdiği gündür; o gün dosyada açılmış TPL-01 toplantısı aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM toplanti t WHERE t.dosya_ref = g.dosya_ref AND t.tpl_kod = 'TPL-01' AND t.durum <> 'İptal' AND ${IST('t.baslangic')} = g.tarih)) pay
  FROM (SELECT DISTINCT e.dosya_ref, k.tarih FROM firma_gunluk_kaydi k JOIN is_emri e ON e.kimlik = k.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE ${k} AND to_char(k.tarih, 'YYYY-MM') = $2 AND k.tarih < current_date) g` });

const EK_SORGU_6: Record<string, Record<string, Sorgu>> = {
  'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı': { 'Geri bildirim talebi zamanlılığı': geriBildirimTalebi },
  'Hukuk ve Uyum Uzmanı': { 'İmha listesi zamanlılığı': imhaListesi },
  'Tedarik Yöneticisi': { 'Talep dağıtım süresi': talepDagitim },
  'Saha Sorumlusu': { 'TPL-01 kayıt düzenliliği': tpl01(SS) },
};
for (const [r, m] of Object.entries(EK_SORGU_6)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-960, YG-961: yedinci parti; 0551 olay zamanları (tedarikçi yanıtı, hakediş doğrulaması, firma aktivasyonu) ve teknik/mali kapanış. */
const siparisKabul = (k: string): Sorgu => ({ kapsam: 'Siparişin verilmesinden tedarikçinin kabulüne 2 iş günü; ret ve yanıtsız kalan sipariş uygun sayılmıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE s.tedarikci_kabul = 'Kabul' AND ${IST('s.tedarikci_yanit_zamani')} <= is_gunu_ekle(${IST('s.verilme_zamani')}, 2)) pay
  FROM tedarik_siparisi s WHERE ${k} AND s.verilme_zamani IS NOT NULL AND ${ay('s.verilme_zamani')} AND (s.tedarikci_yanit_zamani IS NOT NULL OR is_gunu_ekle(${IST('s.verilme_zamani')}, 2) < current_date)` });
const hakedisDogrulama = (k: string): Sorgu => ({ kapsam: 'Firma ilerleme bildirimi hakedişin açıldığı andır; doğrulama veya ret kararının 2 iş günü içinde verilmesi aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE h.dogrulama_zamani IS NOT NULL AND ${IST('h.dogrulama_zamani')} <= is_gunu_ekle(${IST('h.olusturma_zamani')}, 2)) pay
  FROM hakedis h JOIN dosya d ON d.kimlik = h.dosya_ref WHERE ${k} AND ${ay('h.olusturma_zamani')} AND (h.dogrulama_zamani IS NOT NULL OR is_gunu_ekle(${IST('h.olusturma_zamani')}, 2) < current_date)` });
const aktivasyon: Sorgu = { kapsam: 'Dönemde ilk kez aktive edilen firmalarda kabul kararından aktivasyona 10 iş günü sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kabul_karar_zamani IS NOT NULL AND ${IST('k.aktivasyon_zamani')} <= is_gunu_ekle(${IST('k.kabul_karar_zamani')}, 10)) pay
  FROM kurulus k WHERE ${GENEL} AND k.aktivasyon_zamani IS NOT NULL AND ${ay('k.aktivasyon_zamani')}` };
const IZLEME_SONU = `(k.aktivasyon_zamani + interval '90 days')`;
const erkenStatu: Sorgu = { kapsam: '90 günlük izleme süresi dönemde dolan firmalar sayılıyor; bu sürede ilk kez kısıtlanan veya askıya alınanlar oranlanıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.ilk_kisitlama_zamani IS NOT NULL AND k.ilk_kisitlama_zamani <= ${IZLEME_SONU}) pay
  FROM kurulus k WHERE ${GENEL} AND k.aktivasyon_zamani IS NOT NULL AND ${ay(IZLEME_SONU)} AND ${IZLEME_SONU} < now()` };
const maliKapanisSure: Sorgu = { kapsam: 'Teknik bitiş onaylı kapanış kontrolünün (Teknik Kapalı) zamanı, mali kapanış dosyanın Kapalı olduğu andır.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE ${IST('d.kapanis_zamani')} <= is_gunu_ekle(${IST('t.teknik')}, 10)) pay FROM dosya d
  JOIN LATERAL (SELECT min(c.kapanis_zamani) teknik FROM kapanis_kontrolu c WHERE c.dosya_ref = d.kimlik AND c.cikis_statusu = 'Teknik Kapalı' AND c.durum = 'Onaylandı' AND c.kapanis_zamani IS NOT NULL) t ON t.teknik IS NOT NULL
  WHERE ${GENEL} AND d.statu = 'Kapalı' AND d.kapanis_zamani IS NOT NULL AND ${ay('d.kapanis_zamani')}` };

const EK_SORGU_7: Record<string, Record<string, Sorgu>> = {
  'Tedarik Sorumlusu': { 'Tedarikçi sipariş kabul takibi': siparisKabul('s.hazirlayan_ref = $1') },
  'Tedarik Yönetimi Müdürü': { 'Tedarikçi sipariş kabul süresi': siparisKabul(GENEL) },
  'Saha Sorumlusu': { 'Hakediş doğrulama süresi': hakedisDogrulama(SS) },
  'Firma Yönetimi Müdürü': { 'Aktivasyon süresi': aktivasyon },
  'Firma Yönetimi Yöneticisi': { 'Erken statü değişikliği oranı': erkenStatu },
  'Operasyon Müdürü': { 'Teknik bitişten mali kapanışa süre': maliKapanisSure },
  'Ticari İşler Direktörü': { 'Mali kapanış süresi': maliKapanisSure },
};
for (const [r, m] of Object.entries(EK_SORGU_7)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-960, YG-961: sekizinci parti. */
const mutabakatGonderim: Sorgu = { kapsam: 'Son gönderim tarihi dönemde olan RP-TIC-001 mutabakat raporları sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE m.gonderim_zamani IS NOT NULL AND m.gonderim_zamani <= m.gonderim_son) pay
  FROM sigorta_mutabakat_raporu m WHERE ${GENEL} AND ${ay('m.gonderim_son')} AND (m.gonderim_zamani IS NOT NULL OR m.gonderim_son < now())` };
const performansHazir: Sorgu = { kapsam: 'Hazırlık son zamanı dönemde olan sigorta performans raporları; onayın bu zamana kadar verilmesi aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE p.onay_zamani IS NOT NULL AND p.onay_zamani <= p.hazir_son) pay
  FROM sigorta_performans_raporu p WHERE ${GENEL} AND ${ay('p.hazir_son')} AND (p.onay_zamani IS NOT NULL OR p.hazir_son < now())` };
const performansGonderim: Sorgu = { kapsam: 'Son gönderim tarihi dönemde olan mutabakat raporlarında, gönderimden önce onaylanmış performans raporuyla süresinde gönderim aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE m.gonderim_zamani IS NOT NULL AND m.gonderim_zamani <= m.gonderim_son AND EXISTS (SELECT 1 FROM sigorta_performans_raporu p WHERE lower(p.sigortaci_adi) = lower(m.sigortaci_adi) AND p.donem = m.donem AND p.durum = 'Onaylandı' AND p.onay_zamani <= m.gonderim_zamani)) pay
  FROM sigorta_mutabakat_raporu m WHERE ${GENEL} AND ${ay('m.gonderim_son')} AND (m.gonderim_zamani IS NOT NULL OR m.gonderim_son < now())` };
const yenidenIs: Sorgu = { kapsam: 'Teknik kabulü dönemde verilen iş emirlerinden en az bir kez teknik retle tekrarlananlar sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE e.teknik_ret_sayisi > 0) pay FROM is_emri e WHERE ${GENEL} AND e.teknik_kabul_zamani IS NOT NULL AND ${ay('e.teknik_kabul_zamani')}` };
const ilaveIs = (k: string): Sorgu => ({ kapsam: 'Dönemde teslim edilen dosyalarda onaylı İlave İş protokollerinin bedeli onaylı teklif bedeline oranlanıyor; müşteri tercihi ve önceden işaretlenmiş risk kaynağı ayrı kaydedilmediğinden ayıklanmıyor.', sql: `SELECT coalesce(sum(x.teklif), 0) payda, coalesce(sum(x.ilave), 0) pay FROM (
  SELECT (SELECT sum(f.genel_toplam_eur) FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.karar IN ${ONAY} AND f.statu <> 'Yerine Geçti') teklif,
    (SELECT coalesce(sum(p.bedel_farki_eur), 0) FROM degisiklik_protokolu p WHERE p.dosya_ref = d.kimlik AND p.tur = 'İlave İş' AND p.durum = 'Onaylandı') ilave
  FROM dosya d WHERE ${k} AND d.teslim_tarihi IS NOT NULL AND to_char(d.teslim_tarihi, 'YYYY-MM') = $2) x WHERE x.teklif > 0` });
const garantiDonusu: Sorgu = { kapsam: 'Kabul ayına göre: kişinin kaydettiği kabullerden, kabulden sonra geçerli (Garanti) kararı verilen bildirim alanlar sayılıyor; izleme süresince oran güncellenir.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM garanti_sikayet g WHERE g.dosya_ref = k.dosya_ref AND g.karar = 'Garanti' AND g.bildirim_zamani > k.olusturma_zamani)) pay
  FROM kabul_kaydi k WHERE k.kaydeden_ref = $1 AND ${ay('k.olusturma_zamani')}` };
const TEKLIF_GUN = `CASE d.oncelik WHEN 'Kritik' THEN 1 WHEN 'Yüksek' THEN 2 WHEN 'Normal' THEN 5 ELSE 7 END`;
const teklifSuresi = (k: string): Sorgu => ({ kapsam: 'Teklifin ilk sürümünün açılmasından gönderimine öncelik sınıfı süresi (Kritik 1, Yüksek 2, Normal 5, Planlı 7 iş günü) sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE ${IST('f.gonderim_zamani')} <= is_gunu_ekle(${IST('f.olusturma_zamani')}, ${TEKLIF_GUN})) pay
  FROM fiyat_teklifi f JOIN dosya d ON d.kimlik = f.dosya_ref WHERE ${k} AND f.onceki_surum_ref IS NULL AND f.gonderim_zamani IS NOT NULL AND ${ay('f.gonderim_zamani')}` });
const calismaIzni: Sorgu = { kapsam: 'Çalışma izni gerektiren ve dönemde yayımlanan iş emirlerinde, planlanan başlangıç gününe kadar yüklenmiş FR-ISG-001 izin belgesi aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM calisma_izni_belgesi c WHERE c.is_emri_ref = e.kimlik AND ${IST('c.olusturma_zamani')} <= coalesce(e.baslangic_tarihi, ${IST('e.yayim_zamani')}))) pay
  FROM is_emri e WHERE ${GENEL} AND e.calisma_izni_gerekli AND e.yayim_zamani IS NOT NULL AND ${ay('e.yayim_zamani')} AND coalesce(e.baslangic_tarihi, ${IST('e.yayim_zamani')}) <= current_date` };
const performansOnay: Sorgu = { kapsam: 'Teknik kapanışı (Teknik Kapalı) dönemde onaylanan dosyalarda Dosya Performans Değerlendirmesinin (FR-KLT-011) 2 iş günü içinde onaylanması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE p.onay_zamani IS NOT NULL AND ${IST('p.onay_zamani')} <= is_gunu_ekle(${IST('x.teknik')}, 2)) pay FROM (
  SELECT c.dosya_ref, min(c.kapanis_zamani) teknik FROM kapanis_kontrolu c WHERE c.cikis_statusu = 'Teknik Kapalı' AND c.durum = 'Onaylandı' AND c.kapanis_zamani IS NOT NULL GROUP BY c.dosya_ref) x
  LEFT JOIN dosya_performans p ON p.dosya_ref = x.dosya_ref WHERE ${GENEL} AND ${ay('x.teknik')} AND (p.onay_zamani IS NOT NULL OR is_gunu_ekle(${IST('x.teknik')}, 2) < current_date)` };
const kalitePlaniOnay: Sorgu = { kapsam: 'Dönemde ilk iş emri yayımlanan dosyalarda, yayımdan önce onaylanmış FR-KLT-014 kalite planı aranıyor (onay anı 0552 ile kaydedilir).', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM kalite_plani q WHERE q.dosya_ref = x.dosya_ref AND q.onay_zamani IS NOT NULL AND q.onay_zamani <= x.ilk)) pay
  FROM (SELECT e.dosya_ref, min(e.yayim_zamani) ilk FROM is_emri e WHERE e.yayim_zamani IS NOT NULL GROUP BY e.dosya_ref) x WHERE ${GENEL} AND ${ay('x.ilk')}` };

const EK_SORGU_8: Record<string, Record<string, Sorgu>> = {
  'Ticari İşler Direktörü': { 'RP-TIC-001 gönderim zamanlılığı': mutabakatGonderim },
  'Müşteri ve Paydaş İlişkileri Müdürü': { 'Sigorta performans raporu zamanlılığı': performansHazir },
  'Strateji ve Kurumsal Gelişim Direktörü': { 'Aylık sigorta performans raporu zamanlılığı': performansGonderim },
  'Risk ve Kalite Direktörü': { 'Yeniden iş oranı': yenidenIs },
  'Teknik Uzman': { 'Onay sonrası ilave iş oranı': ilaveIs(TU) },
  'Kalite Uzmanı (Kalite Kontrolör)': { 'Garanti dönüşü (kontrol ettiği işler)': garantiDonusu },
  'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)': { 'Teklif hazırlama süresi uyumu': teklifSuresi('f.hazirlayan_ref = $1') },
  'İSG Sorumlusu': { 'Çalışma izni uyumu': calismaIzni },
  'Kalite Müdürü': { 'FR-KLT-011 onay süresi': performansOnay },
  'Teknik Müdür': { 'Kalite planı zamanında onayı': kalitePlaniOnay },
};
for (const [r, m] of Object.entries(EK_SORGU_8)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-960, YG-961: dokuzuncu parti. */
const denetimPlani: Sorgu = { kapsam: 'Planlanan tarihi dönemde olan firma denetimlerinde planlanan gün içinde tamamlanma sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE p.tamamlanma_zamani IS NOT NULL AND ${IST('p.tamamlanma_zamani')} <= p.planlanan_tarih) pay
  FROM firma_denetim_plani p WHERE ${GENEL} AND to_char(p.planlanan_tarih, 'YYYY-MM') = $2 AND (p.tamamlanma_zamani IS NOT NULL OR p.planlanan_tarih < current_date)` };
const YIL_SONU = `(to_date($2, 'YYYY-MM') + interval '1 month')`;
const sahaDenetimKapsam: Sorgu = { kapsam: 'Yıl başından dönem sonuna kadar Saha ve Tesis denetimi tamamlanmış aktif İş Birliği Firması (Çözüm Ortağı) sayılıyor; oran yıl içinde birikir.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM firma_denetim_plani p WHERE p.kurulus_ref = k.kimlik AND p.tur = 'Saha ve Tesis' AND p.durum = 'Tamamlandı'
  AND p.tamamlanma_zamani >= date_trunc('year', to_date($2, 'YYYY-MM')) AND p.tamamlanma_zamani < ${YIL_SONU})) pay FROM kurulus k WHERE ${GENEL} AND 'Çözüm Ortağı' = ANY(k.kayit_rolleri) AND k.ag_statusu = 'Aktif'` };
const gozetimNotu = (rol: string, k: string): Sorgu => ({ kapsam: 'Dönemde başlayan ve tamamlanmış her haftada, o hafta açık olan gözetim dosyasının haftalık gözetim notu aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM gozetim_notu n WHERE n.dosya_ref = x.kimlik AND n.rol = '${rol}' AND n.hafta = to_char(x.pzt, 'IYYY-"W"IW'))) pay FROM (
  SELECT d.kimlik, h.pzt FROM dosya d CROSS JOIN LATERAL (SELECT g::date pzt FROM generate_series(date_trunc('week', to_date($2, 'YYYY-MM')), to_date($2, 'YYYY-MM') + interval '1 month' - interval '1 day', interval '7 days') g) h
  WHERE ${k} AND to_char(h.pzt, 'YYYY-MM') = $2 AND h.pzt + 7 <= current_date AND ${IST('d.olusturma_zamani')} < h.pzt + 7 AND (d.kapanis_zamani IS NULL OR ${IST('d.kapanis_zamani')} >= h.pzt)) x` });
const yedekHatasi: Sorgu = { kapsam: 'Başarısız, eksik set veya döngüden çıkan yedek işinin başladığı gün içinde olay kaydına bağlanması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM olay_kaydi o WHERE o.kimlik = y.olay_ref AND ${IST('o.olusturma_zamani')} = ${IST('y.baslangic')})) pay
  FROM yedek_kaydi y WHERE ${GENEL} AND y.durum IN ('Başarısız', 'Eksik Set', 'Döngüden Çıktı') AND ${ay('y.baslangic')}` };
const periyodikKart: Sorgu = { kapsam: 'Kişiye açılan Periyodik Gözden Geçirme görevlerinden son zamanı dönemde olanların zamanında kapanması sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kapanma_zamani IS NOT NULL AND k.kapanma_zamani <= k.son_zaman) pay
  FROM is_karti k WHERE k.tur = 'Periyodik Gözden Geçirme' AND k.sahip_kullanici_ref = $1 AND k.son_zaman IS NOT NULL AND ${ay('k.son_zaman')} AND (k.kapanma_zamani IS NOT NULL OR k.son_zaman < now())` };

const EK_SORGU_9: Record<string, Record<string, Sorgu>> = {
  'Firma Yönetimi Müdür Yardımcısı': { 'Denetim planı gerçekleşmesi': denetimPlani },
  'İç Denetim Müdürü': { 'Firma saha denetim kapsamı': sahaDenetimKapsam },
  'Operasyon Yöneticisi': { 'Gözetim kaydı düzenliliği': gozetimNotu('Operasyon Yöneticisi', OY) },
  'Sistem Yöneticisi': { 'Yedek hatası çözüm süresi': yedekHatasi },
  'Firma Yönetimi Müdürü': { 'Firma ilk seferde kabul ortalaması': ilkKabul(GENEL, false) },
  'Teknik Müdür': { 'Periyodik teknik gözden geçirmeler': periyodikKart },
  'Tedarik Yönetimi Müdürü': { 'Periyodik tedarik gözden geçirmeleri': periyodikKart },
};
for (const [r, m] of Object.entries(EK_SORGU_9)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: onuncu parti. */
const kararKapanis: Sorgu = { kapsam: 'TPL-03/04/05 kararlarının eylemi, karara bağlı görev kartının hedef tarihte kapanmasıyla sayılıyor; kartı olmayan eylem kapanmamış sayılır.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kapanma_zamani IS NOT NULL AND ${IST('k.kapanma_zamani')} <= tk.hedef_tarih) pay
  FROM toplanti_karar tk JOIN toplanti t ON t.kimlik = tk.toplanti_ref LEFT JOIN is_karti k ON k.kimlik = tk.is_karti_ref
  WHERE ${GENEL} AND t.tpl_kod IN ('TPL-03', 'TPL-04', 'TPL-05') AND t.durum <> 'İptal' AND tk.hedef_tarih IS NOT NULL AND to_char(tk.hedef_tarih, 'YYYY-MM') = $2 AND (k.kapanma_zamani IS NOT NULL OR tk.hedef_tarih < current_date)` };
const ucluEslestirme = (k: string): Sorgu => ({ kapsam: 'Sonuçlanan üçlü eşleştirmelerden Eşleştirildi olanlar sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE u.sonuc = 'Eşleştirildi') pay FROM uclu_eslestirme u WHERE ${k} AND u.sonuc <> 'Teyit Bekliyor' AND ${ay('u.olusturma_zamani')}` });
const GECMIS = (tablo: string, bitis: string) => `EXISTS (SELECT 1 FROM ${tablo} s WHERE s.personel_ref = p.kullanici_ref AND s.${bitis} < current_date AND NOT EXISTS (SELECT 1 FROM ${tablo} y WHERE y.personel_ref = s.personel_ref AND y.ad = s.ad AND y.${bitis} >= current_date))`;
const yetkinlik: Sorgu = { kapsam: 'Güncel durum: aktif Teknik Uzman ve Saha Sorumlusu rolündeki kişilerde süresi dolmuş ve yenilenmemiş sertifika ya da eğitim bulunmaması.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE NOT ${GECMIS('personel_sertifikasi', 'gecerlilik_bitis')} AND NOT ${GECMIS('egitim_kaydi', 'gecerlilik_sonu')}) pay
  FROM (SELECT DISTINCT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.atama_durumu = 'Aktif' AND r.rol_adi IN ('Teknik Uzman', 'Saha Sorumlusu')) p WHERE ${GENEL} AND $2::text IS NOT NULL` };
const isgEgitim: Sorgu = { kapsam: 'Güncel durum: ayrılmamış LGM personelinde geçerli İSG eğitimi (tür İSG, geçerlilik bugün veya sonrası) aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM egitim_kaydi e WHERE e.personel_ref = p.kullanici_ref AND e.tur = 'İSG' AND (e.gecerlilik_sonu IS NULL OR e.gecerlilik_sonu >= current_date))) pay
  FROM personel_karti p WHERE ${GENEL} AND $2::text IS NOT NULL AND (p.ayrilis_tarihi IS NULL OR p.ayrilis_tarihi >= current_date)` };
const ayrilisTalebi: Sorgu = { kapsam: 'Ayrılış tarihi son iş günü sayılıyor; o gün sonuna kadar hesap kapatma talebi açılması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM hesap_kapatma_talebi h WHERE h.kullanici_ref = p.kullanici_ref AND ${IST('h.zaman')} <= p.ayrilis_tarihi)) pay
  FROM personel_karti p WHERE ${GENEL} AND p.ayrilis_tarihi IS NOT NULL AND to_char(p.ayrilis_tarihi, 'YYYY-MM') = $2 AND (p.ayrilis_tarihi < current_date OR EXISTS (SELECT 1 FROM hesap_kapatma_talebi h WHERE h.kullanici_ref = p.kullanici_ref))` };
const idariSozlesme: Sorgu = { kapsam: 'Sözleşme Sahibi rolü İdari İşler Müdürü olan sözleşmeler sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE z.karar_tarihi IS NOT NULL AND z.karar_tarihi <= z.fesih_bildirim_son - 45) pay FROM sozlesme_kaydi z
  WHERE ${GENEL} AND z.sozlesme_sahibi_rolu = 'İdari İşler Müdürü' AND z.fesih_bildirim_son IS NOT NULL AND to_char(z.fesih_bildirim_son - 45, 'YYYY-MM') = $2 AND z.fesih_bildirim_son - 45 < current_date` };
const firmaOdeme: Sorgu = { kapsam: 'Tutar bazında: Çözüm Ortağı ödeme talimatı planlanan tarihte (45/120 gün kuralıyla kurulur), tedarikçi faturası fatura tarihinden 60 gün içinde ödenmiş sayılıyor.', sql: `SELECT coalesce(sum(x.t), 0) payda, coalesce(sum(x.t) FILTER (WHERE x.ok), 0) pay FROM (
  SELECT o.tutar_eur t, o.odeme_zamani IS NOT NULL AND ${IST('o.odeme_zamani')} <= o.planlanan_tarih ok FROM odeme_talimati o WHERE o.planlanan_tarih IS NOT NULL AND to_char(o.planlanan_tarih, 'YYYY-MM') = $2 AND (o.odeme_zamani IS NOT NULL OR o.planlanan_tarih < current_date)
  UNION ALL SELECT f.tutar_eur, f.odeme_zamani IS NOT NULL AND ${IST('f.odeme_zamani')} <= f.tarih + 60 FROM tedarikci_faturasi f WHERE to_char(f.tarih + 60, 'YYYY-MM') = $2 AND (f.odeme_zamani IS NOT NULL OR f.tarih + 60 < current_date)) x WHERE ${GENEL}` };
const gecikmisGorev = (k: string): Sorgu => ({ kapsam: 'Gecikmiş görev: son zamanı açıkken geçen görev kartı. Son zamandan sonraki 2 iş günü içinde gerekçeli yeni tarih (erteleme) verilmesi aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE x.zaman IS NOT NULL AND ${IST('x.zaman')} <= is_gunu_ekle(${IST('x.son')}, 2)) pay FROM (
  SELECT coalesce(e.eski_son, k.son_zaman) son, e.zaman FROM is_karti k LEFT JOIN LATERAL (SELECT eski_son, zaman FROM is_karti_erteleme e WHERE e.is_ref = k.kimlik AND e.eski_son < e.zaman AND length(trim(coalesce(e.gerekce, ''))) > 0 ORDER BY e.zaman LIMIT 1) e ON true
  WHERE k.kategori = 'gorev' AND ${k} AND (e.zaman IS NOT NULL OR (k.durum = 'Bekliyor' AND k.son_zaman < now()))) x WHERE ${ay('x.son')} AND (x.zaman IS NOT NULL OR is_gunu_ekle(${IST('x.son')}, 2) < current_date)` });
const OY_GOZETIM = `k.nesne_turu = 'Dosya' AND EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref::text = k.nesne_kimligi AND a.kullanici_ref = $1 AND a.rol = 'Operasyon Yöneticisi')`;
const eskalasyonGmy: Sorgu = { kapsam: 'Süresi aşılarak Genel Müdür Yardımcısına taşınan görevlerin taşındıktan sonra 2 iş günü içinde kapanması sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kapanma_zamani IS NOT NULL AND ${IST('k.kapanma_zamani')} <= is_gunu_ekle(${IST('k.ust_kademe_zamani')}, 2)) pay
  FROM is_karti k JOIN rol r ON r.kimlik = k.ust_rol_ref WHERE ${GENEL} AND r.rol_adi = 'Genel Müdür Yardımcısı' AND k.ust_kademe_zamani IS NOT NULL AND ${ay('k.ust_kademe_zamani')} AND (k.kapanma_zamani IS NOT NULL OR is_gunu_ekle(${IST('k.ust_kademe_zamani')}, 2) < current_date)` };
const KONTROL_ANI = 'coalesce(n.serbest_birakma_zamani, n.onaya_gonderme_zamani)';
const kontrolTamlik = (k: string): Sorgu => ({ kapsam: 'Kontrol kaydı: dönemde serbest bırakılan veya onaya gönderilen kontrol noktası. Fotoğraf/kanıt belgesi bağlı ve iş emrinde kontrolden önce cihaz kimliğiyle alınmış ölçüm kaydı bulunan kayıt tam sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE n.kanit_belge_ref IS NOT NULL
    AND EXISTS (SELECT 1 FROM olcum_kaydi m WHERE m.is_emri_ref = n.is_emri_ref AND length(trim(coalesce(m.cihaz, ''))) > 0 AND m.olcum_zamani <= ${KONTROL_ANI})) pay
  FROM kontrol_noktasi n WHERE ${k} AND ${KONTROL_ANI} IS NOT NULL AND ${ay(KONTROL_ANI)}` });
const ssZorunluAtama: Sorgu = { kapsam: 'Zorunlu koşul oluşunca açılan Saha Sorumlusu Ataması görevlerinde dosyaya Saha Sorumlusu atanması sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref::text = k.nesne_kimligi AND a.rol = 'Saha Sorumlusu')) pay
  FROM is_karti k WHERE ${GENEL} AND k.tur = 'Saha Sorumlusu Ataması' AND ${ay('k.olusturma_zamani')}` };
const kontrolorAtama: Sorgu = { kapsam: 'Dönemde açılan kontrol noktasında dosyanın Kalite Kontrolörü açılıştan sonraki 1 iş günü (Kritik dosyada aynı gün) içinde atanmış olmalı; önceden atanmış kontrolör uygun sayılır.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.rol = 'Kalite Kontrolör'
    AND ${IST('a.atama_zamani')} <= CASE WHEN d.oncelik = 'Kritik' THEN ${IST('n.olusturma_zamani')} ELSE is_gunu_ekle(${IST('n.olusturma_zamani')}, 1) END)) pay
  FROM kontrol_noktasi n JOIN is_emri e ON e.kimlik = n.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref WHERE ${GENEL} AND ${ay('n.olusturma_zamani')} AND is_gunu_ekle(${IST('n.olusturma_zamani')}, 1) < current_date` };

const EK_SORGU_10: Record<string, Record<string, Sorgu>> = {
  'CEO': { 'Yönetim kararı kapanış oranı': kararKapanis },
  'Tedarik Sorumlusu': { 'Üçlü eşleştirme doğruluğu': ucluEslestirme('u.kontrol_eden_ref = $1') },
  'Tedarik Yönetimi Müdürü': { 'Üçlü eşleştirme doğruluğu': ucluEslestirme(GENEL) },
  'Teknik Müdür Yardımcısı': { 'Teknik personel yetkinlik güncelliği': yetkinlik },
  'İSG Sorumlusu': { 'İSG eğitim güncelliği': isgEgitim },
  'İnsan Kaynakları Müdürü': { 'Ayrılışta erişim kapatma süresi': ayrilisTalebi },
  'İdari İşler Müdürü': { 'Sözleşme yenileme hazırlığı': idariSozlesme },
  'Muhasebe ve Finans Müdürü': { 'Firma ödeme takvimi uyumu': firmaOdeme },
  'Operasyon Müdür Yardımcısı': { 'Gecikmiş görev çözüm hızı': gecikmisGorev(GENEL) },
  'Operasyon Yöneticisi': { 'Gecikme müdahale hızı': gecikmisGorev(OY_GOZETIM) },
  'Genel Müdür Yardımcısı': { 'Eskalasyon kapanış süresi': eskalasyonGmy },
  'Kalite Uzmanı (Kalite Kontrolör)': { 'Kontrol kaydı tamlığı': kontrolTamlik('n.onaya_gonderen_ref = $1') },
  'Kalite Yöneticisi': { 'Kalite kayıt tamlığı (ekip)': kontrolTamlik(GENEL), 'Kontrolör atama süresi': kontrolorAtama },
  'Teknik Müdür': { 'Saha Sorumlusu zorunlu atama uyumu': ssZorunluAtama },
};
for (const [r, m] of Object.entries(EK_SORGU_10)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on birinci parti; mutlak değerli göstergeler (adet, saat) mutlakPuan ile puanlanır (V-1286). */
const mukerrerSicil: Sorgu = { mutlak: true, kapsam: 'Dönemde yapılan ve geri alınmayan kuruluş kaydı birleştirmeleri (mükerrer tespit) sayılıyor.', sql: `SELECT 1 payda, count(*) FILTER (WHERE b.geri_alma_zamani IS NULL) pay FROM kayit_birlestirme b WHERE ${GENEL} AND b.tur ILIKE 'Kurulu%' AND ${ay('b.zaman')}` };
const onaysizDegisiklik: Sorgu = { mutlak: true, kapsam: 'Üretim ortamında ilk kurulumdan sonra değişiklik bileti olmadan uygulanan göç (dağıtım kaydı) sayılıyor (YG-1118).', sql: `SELECT 1 payda, count(*) FILTER (WHERE x.bilet_ref IS NULL AND x.goc_sayisi > 0 AND x.sira > 1) pay
  FROM (SELECT d.*, row_number() OVER (ORDER BY d.zaman) sira FROM dagitim_kaydi d WHERE d.ortam = 'uretim') x WHERE ${GENEL} AND ${ay('x.zaman')}` };
const kritikKesinti: Sorgu = { mutlak: true, kapsam: 'Dönemde açılan Kritik önemli olay kayıtlarında açılıştan kapanışa (kapanmamışsa bugüne) en uzun süre, saat.', sql: `SELECT CASE WHEN count(*) > 0 THEN 1 ELSE 0 END payda, coalesce(max(extract(epoch FROM coalesce(o.kapanis_zamani, now()) - o.olusturma_zamani) / 3600), 0)::numeric(10,1) pay
  FROM olay_kaydi o WHERE ${GENEL} AND o.onem = 'Kritik' AND ${ay('o.olusturma_zamani')}` };
const kdvIadeDosyasi: Sorgu = { kapsam: 'Her ay için o döneme ait KDV iade dosyasının açılmış olması aranıyor (dönem bitince ölçülür).', sql: `SELECT CASE WHEN (to_date($2, 'YYYY-MM') + interval '1 month')::date <= current_date THEN 1 ELSE 0 END payda,
  CASE WHEN EXISTS (SELECT 1 FROM kdv_iade_dosyasi k WHERE ${GENEL} AND k.donem = $2) THEN 1 ELSE 0 END pay` };
const ACIK_AVANS = `(a.tutar_eur - coalesce((SELECT sum(t.mahsup_eur) FROM odeme_talimati t WHERE t.avans_ref = a.kimlik), 0))`;
const acikAvansYasi: Sorgu = { kapsam: 'Güncel durum, tutar bazında: ödenmiş Çözüm Ortağı malzeme avanslarından hakedişte mahsup edilmeyen kısmın 30 günü aşanı.', sql: `SELECT coalesce(sum(${ACIK_AVANS}), 0) payda, coalesce(sum(${ACIK_AVANS}) FILTER (WHERE a.olusturma_zamani < now() - interval '30 days'), 0) pay
  FROM firma_malzeme_avansi a WHERE ${GENEL} AND $2::text IS NOT NULL AND a.durum = 'Ödendi' AND ${ACIK_AVANS} > 0` };
const IADE = `EXISTS (SELECT 1 FROM is_karti_adim x WHERE x.is_ref = k.kimlik AND x.karar = 'Gerekçeyle İade Et')`;
const teklifIadeHazirlayan: Sorgu = { kapsam: 'Dönemde onaya sunulan Fiyat Teklifi onaylarından silsilede gerekçeyle iade edilenler.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE ${IADE}) pay FROM is_karti k WHERE k.tur = 'Fiyat Teklifi' AND k.kategori = 'onay' AND k.hazirlayan_ref = $1 AND ${ay('k.olusturma_zamani')} AND (k.durum <> 'Bekliyor' OR ${IADE})` };
const teklifIadeKademe: Sorgu = { kapsam: 'Kişinin dönemde uygun gördüğü (Onayla) Fiyat Teklifi onaylarından sonraki kademede gerekçeyle iade edilenler.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM is_karti_adim x WHERE x.is_ref = a.is_ref AND x.karar = 'Gerekçeyle İade Et' AND x.kademe > a.kademe AND x.zaman > a.zaman)) pay
  FROM is_karti_adim a JOIN is_karti k ON k.kimlik = a.is_ref WHERE k.tur = 'Fiyat Teklifi' AND a.karar = 'Onayla' AND a.yapan_ref = $1 AND ${ay('a.zaman')}` };

const EK_SORGU_11: Record<string, Record<string, Sorgu>> = {
  'Sicil Sorumlusu': { 'Mükerrer sicil kaydı': mukerrerSicil },
  'Sistem Yöneticisi': { 'Onaysız değişiklik sayısı': onaysizDegisiklik },
  'Bilgi İşlem Müdürü': { 'Kritik süreç kesinti süresi': kritikKesinti },
  'Muhasebe ve Finans Müdürü': { 'Tevkifat KDV iade dosyası zamanlılığı': kdvIadeDosyasi },
  'Muhasebe ve Finans Müdür Yardımcısı': { 'Açık avans yaşı': acikAvansYasi },
  'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)': { 'Teklif iade oranı': teklifIadeHazirlayan },
  'Muhasebe ve Finans Yöneticisi': { 'Teklif iade oranı': teklifIadeKademe },
};
for (const [r, m] of Object.entries(EK_SORGU_11)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on ikinci parti (V-1287). */
const durdurmaKapanis = (k: string, j = ''): Sorgu => ({ kapsam: 'İşi durduran ve dönemde kapanan uygunsuzluklarda kapanış kanıtı (doğrulanmış tedbir) ve kapanış yetkilisinin yeniden başlatma onayı aranıyor; kayıtsız kapanış uygun sayılmaz.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE u.kapanis_kaniti_ref IS NOT NULL AND u.kapanis_yetkilisi_ref IS NOT NULL) pay FROM uygunsuzluk u ${j} WHERE ${k} AND u.is_durduruldu AND u.statu = 'Kapalı' AND ${ay('u.kapanis_zamani')}` });
const kvkkHazirlik: Sorgu = { kapsam: 'Başvurunun alınmasından itibaren 20 gün içinde karar taslağının Hukuk ve Uyum Direktörü onayına sunulması aranıyor; süresi dolan ve sunulmayan başvuru uygun sayılmaz.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE x.sunum IS NOT NULL AND ${IST('x.sunum')} <= x.alinma_tarihi + 20) pay
  FROM (SELECT b.*, (SELECT min(k.olusturma_zamani) FROM is_karti k WHERE k.tur = 'KVKK Başvuru Kararı' AND k.nesne_kimligi = b.kimlik::text) sunum FROM ilgili_kisi_basvurusu b) x
  WHERE (x.hazirlayan_ref = $1 OR x.hazirlayan_ref IS NULL) AND to_char(x.alinma_tarihi + 20, 'YYYY-MM') = $2 AND (x.sunum IS NOT NULL OR x.alinma_tarihi + 20 < current_date)` };
const duyuruOnay: Sorgu = { kapsam: 'Dönemde dış kullanıcılara (Dış veya Tümü kapsamı) yayımlanan duyurular; üst kademe onay kartıyla yayımlanan veya CEO tarafından yayımlanan uygun sayılıyor. Değişiklik biletine bağlı sürüm notları hariç.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE d.is_karti_ref IS NOT NULL OR EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = d.yayimlayan_ref AND r.rol_adi = 'CEO')) pay
  FROM duyuru d WHERE ${GENEL} AND d.kapsam <> 'LGM' AND d.durum = 'Yayında' AND d.yayim_zamani IS NOT NULL AND ${ay('d.yayim_zamani')} AND NOT EXISTS (SELECT 1 FROM yazilim_surumu s WHERE s.duyuru_ref = d.kimlik)` };
const idariButce: Sorgu = { kapsam: 'Yılbaşından dönem sonuna kadar teslim alınan idari siparişlerin fatura tutarı (fatura yoksa sipariş tutarı), onaylı yıllık idari bütçenin geçen aylara düşen payına oranlanıyor.', sql: `SELECT coalesce((SELECT sum(b.tutar_eur) FROM idari_butce b WHERE b.yil = substr($2, 1, 4)::int AND b.durum = 'Onaylandı'), 0) * substr($2, 6, 2)::int / 12.0 payda,
  coalesce((SELECT sum(coalesce(t.fatura_tutar_eur, t.siparis_tutar_eur)) FROM idari_talep t WHERE ${GENEL} AND t.teslim_zamani >= date_trunc('year', to_date($2, 'YYYY-MM')) AND t.teslim_zamani < ${YIL_SONU}), 0) pay` };
const siparisTeslim: Sorgu = { kapsam: 'Planlanan teslim tarihi dönemde olan idari siparişlerde teslimin plan tarihine kadar kaydedilmesi aranıyor; plan tarihi geçip teslim kaydı olmayan sipariş uygun sayılmaz.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE t.teslim_zamani IS NOT NULL AND ${IST('t.teslim_zamani')} <= t.teslim_plan) pay
  FROM idari_talep t WHERE ${GENEL} AND t.siparis_no IS NOT NULL AND t.teslim_plan IS NOT NULL AND to_char(t.teslim_plan, 'YYYY-MM') = $2 AND (t.teslim_zamani IS NOT NULL OR t.teslim_plan < current_date)` };
const yenidenKontrol: Sorgu = { kapsam: 'Dosyasında Kalite Kontrolör olduğu uygunsuzluklarda düzeltme bildiriminden itibaren 2 iş günü içinde yeniden kontrol sonucunun girilmesi aranıyor (olay zamanları 0558 ile tutulmaya başladı).', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE u.yeniden_kontrol_zamani >= u.duzeltme_bildirim_zamani AND ${IST('u.yeniden_kontrol_zamani')} <= is_gunu_ekle(${IST('u.duzeltme_bildirim_zamani')}, 2)) pay
  FROM uygunsuzluk u JOIN dosya d ON d.kimlik = u.dosya_ref WHERE ${ekip('Kalite Kontrolör')} AND u.duzeltme_bildirim_zamani IS NOT NULL AND ${ay('u.duzeltme_bildirim_zamani')}
  AND (u.yeniden_kontrol_zamani >= u.duzeltme_bildirim_zamani OR is_gunu_ekle(${IST('u.duzeltme_bildirim_zamani')}, 2) < current_date)` };

const EK_SORGU_12: Record<string, Record<string, Sorgu>> = {
  'İSG Sorumlusu': { 'İş durdurma kapanış uyumu': durdurmaKapanis(GENEL) },
  'Risk ve Kalite Direktörü': { 'İş durdurma kapanış uyumu': durdurmaKapanis(GENEL) },
  'Saha Sorumlusu': { 'Güvenli yeniden başlatma': durdurmaKapanis(SS, 'JOIN dosya d ON d.kimlik = u.dosya_ref') },
  'Hukuk ve Uyum Uzmanı': { 'KVKK başvuru hazırlık süresi': kvkkHazirlik },
  'Müşteri ve Paydaş İlişkileri Müdürü': { 'Duyuru onay uyumu': duyuruOnay },
  'İdari İşler Müdürü': { 'İdari bütçe uyumu': idariButce },
  'İdari İşler Sorumlusu': { 'Sipariş teslim takibi': siparisTeslim },
  'Kalite Uzmanı (Kalite Kontrolör)': { 'Uygunsuzluk yeniden kontrol süresi': yenidenKontrol },
};
for (const [r, m] of Object.entries(EK_SORGU_12)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on üçüncü parti (V-1288); sistemin açtığı görev kartlarının son zamanları kullanılır. */
const kartSuresi = (turler: string[], kapsam: string): Sorgu => ({ kapsam, sql: `SELECT count(*) payda, count(*) FILTER (WHERE k.kapanma_zamani IS NOT NULL AND k.kapanma_zamani <= k.son_zaman) pay
  FROM is_karti k WHERE ${GENEL} AND k.tur IN (${turler.map((x) => `'${x}'`).join(', ')}) AND k.son_zaman IS NOT NULL AND ${ay('k.son_zaman')} AND (k.kapanma_zamani IS NOT NULL OR k.son_zaman < now())` });
const TEDARIKCI_NCR = `EXISTS (SELECT 1 FROM kurulus f WHERE f.kimlik = u.sorumlu_firma_ref AND 'Tedarikçi' = ANY(f.kayit_rolleri))`;
const tedarikciNcrYanit: Sorgu = { kapsam: 'Dönemde açılan tedarikçi uygunsuzluklarında ilk yanıt ve düzeltici plan için sistemin gecikme görevi açmamış olması aranıyor (Süreler sistem parametresi: ilk yanıt 48 saat, plan 10 gün); plan süresi dolmamış kayıt beklenir.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur IN ('Tedarikçi Uygunsuzluk Yanıtı Gecikti', 'Tedarikçi Düzeltici Plan Gecikti') AND k.nesne_kimligi = u.kimlik::text)) pay
  FROM uygunsuzluk u WHERE ${GENEL} AND ${TEDARIKCI_NCR} AND ${ay('u.olusturma_zamani')} AND (u.statu IN ('Kapalı', 'Geçersiz') OR u.olusturma_zamani < now() - interval '10 days')` };
const sicilVeriKalitesi: Sorgu = { kapsam: 'Güncel durum: aday olmayan kuruluş kayıtlarından yürürlükteki firma veri kalitesi kurallarında açık hatası bulunmayanlar.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM veri_hatasi h JOIN kalite_kurali r ON r.kod = h.kural_kod AND r.durum = 'Yürürlükte' WHERE r.kume_ref = 'FIRMA' AND h.durum = 'Açık' AND h.kayit_kimligi = f.kimlik::text)) pay
  FROM kurulus f WHERE ${GENEL} AND $2::text IS NOT NULL AND f.kayit_asamasi <> 'Aday'` };
const icDenetimRapor: Sorgu = { kapsam: 'Denetim bitimi raporun sunulduğu an sayılıyor (YG-1672); raporun 120 saat içinde CEO kademesine ulaşması veya karara bağlanması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE (k.kapanma_zamani IS NOT NULL AND k.kapanma_zamani <= k.son_zaman) OR (k.kademe + 1 >= array_length(k.zincir, 1) AND coalesce(k.kademe_zamani, k.olusturma_zamani) <= k.son_zaman)) pay
  FROM is_karti k WHERE ${GENEL} AND k.tur = 'İç Denetim Raporu' AND ${ay('k.olusturma_zamani')} AND (k.kapanma_zamani IS NOT NULL OR k.kademe + 1 >= array_length(k.zincir, 1) OR k.son_zaman < now())` };
const basvuruDegerlendirme: Sorgu = { kapsam: 'Tam dosya, Başvuru Ön İnceleme görevinin açıldığı an sayılıyor; görevin son zamanına kadar karar önerisinin onaya sunulması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM firma_karar_onerisi o WHERE o.kurulus_ref::text = k.nesne_kimligi AND o.olusturma_zamani >= k.olusturma_zamani AND o.olusturma_zamani <= k.son_zaman)) pay
  FROM is_karti k WHERE ${GENEL} AND k.tur = 'Başvuru Ön İnceleme' AND k.son_zaman IS NOT NULL AND ${ay('k.son_zaman')} AND (k.kapanma_zamani IS NOT NULL OR k.son_zaman < now())` };

const EK_SORGU_13: Record<string, Record<string, Sorgu>> = {
  'Tedarik Müdür Yardımcısı': {
    'Tedarikçi uygunsuzluk yanıt takibi': tedarikciNcrYanit,
    'Karantina ve iade kapanış süresi': kartSuresi(['Karantina Kararı'], 'Karantinaya alınan ürün için açılan 10 günlük karar görevinin süresinde kapanması (kabul, ret veya iade kararı) aranıyor.'),
  },
  'Sicil Sorumlusu': { 'Sicil veri kalitesi': sicilVeriKalitesi },
  'İç Denetim Müdürü': { 'Rapor zamanlılığı': icDenetimRapor },
  'Hukuk ve Uyum Direktörü': { 'Periyodik gözden geçirme zamanlılığı': kartSuresi(['Resmî Gazete Taraması', 'Uyum Matrisi Gözden Geçirme', 'İmha Dönemi Hazırlığı'], 'Son zamanı dönemde olan Resmî Gazete taraması, uyum matrisi gözden geçirmesi ve imha dönemi hazırlığı görevlerinin zamanında kapanması aranıyor.') },
  'Firma Yönetimi Yöneticisi': { 'Başvuru değerlendirme süresi': basvuruDegerlendirme },
  'Firma Yönetimi Müdürü': { 'Periyodik sicil gözden geçirme zamanlılığı': kartSuresi(['Kayıt Yıldönümü Gözden Geçirme', 'Koşullu Kuruluş Koşul Belgeleri', 'Üç Aylık Karne Özeti Hazırlığı'], 'Takvimdeki yıllık kayıt yıldönümü, üç aylık koşullu kuruluş ve üç aylık karne özeti gözden geçirme görevlerinin süresinde kapanması aranıyor.') },
};
for (const [r, m] of Object.entries(EK_SORGU_13)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on dördüncü parti; CRM paydaş kayıtları (YG-1698) güncel durumda zorunlu alan tamlığıyla ölçülür (V-1292). */
const EK_SORGU_14: Record<string, Record<string, Sorgu>> = {
  'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı': { 'CRM kayıt tamlığı': { kapsam: 'Güncel durum: aktif paydaş kayıtlarından zorunlu alanları (unvan, telefon veya e-posta, il; tüzel kişide vergi no ve yetkili; sigorta şirketinde TSB kodu) eksiksiz olanlar.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE ${PAYDAS_TAM_SQL('p')}) pay FROM paydas_kaydi p WHERE ${GENEL} AND $2::text IS NOT NULL AND p.durum = 'Aktif'` } },
};
for (const [r, m] of Object.entries(EK_SORGU_14)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on beşinci parti (V-1294); YG-917 aylık mutabakat kaydı: ay kapanışından itibaren 5 iş günü içinde (fark varsa sınıflandırılmış) mutabakat. */
const CARI_HESAP = `SELECT DISTINCT 'Cari' tur, cari_turu || ':' || cari_ref anahtar FROM hesap_hareketi WHERE cari_ref IS NOT NULL AND tarih <= ${AY_SONU}`;
const MUTABAKAT_HESAP = (cari: boolean) => `(${cari ? CARI_HESAP : `SELECT DISTINCT hesap_turu tur, hesap_adi anahtar FROM hesap_hareketi WHERE hesap_turu IN ('Banka', 'Kasa') AND tarih <= ${AY_SONU} UNION ${CARI_HESAP}`})`;
const mutabakatSorgu = (cari: boolean): Sorgu => ({ kapsam: `Dönem sonuna kadar hareket görmüş ${cari ? 'cari hesaplar' : 'banka, kasa ve cari hesaplar'}; ay kapanışından itibaren 5 iş günü içinde mutabakatı kaydedilen (fark varsa sınıflandırılmış) hesap uygun sayılıyor.`, sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM aylik_mutabakat m WHERE m.donem = $2 AND m.hesap_turu = h.tur AND m.hesap_anahtari = h.anahtar AND (m.tamamlanma_zamani AT TIME ZONE 'Europe/Istanbul')::date <= is_gunu_ekle(${AY_SONU}, 5))) pay
  FROM ${MUTABAKAT_HESAP(cari)} h WHERE ${GENEL} AND is_gunu_ekle(${AY_SONU}, 5) < current_date` });
const EK_SORGU_15: Record<string, Record<string, Sorgu>> = {
  'Muhasebe ve Finans Müdürü': { 'Aylık mutabakat tamamlama': mutabakatSorgu(false) },
  'Muhasebe ve Finans Müdür Yardımcısı': { 'Cari mutabakat zamanlılığı': mutabakatSorgu(true) },
};
for (const [r, m] of Object.entries(EK_SORGU_15)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on altıncı parti (V-1295); izin, firma statü önerisi, dönem kartı kaydı, firma düzeltici faaliyeti ve ramak kala kayıtlarından. */
const IST_GUN = (a: string) => `(${a} AT TIME ZONE 'Europe/Istanbul')::date`;
const izinKontrol: Sorgu = { kapsam: 'Başlangıcı dönemde olan izin talepleri (iptal edilenler hariç); onay kartının (birim amiri ve İK bakiye kontrolü) izin başlamadan kapanması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'İzin Talebi' AND k.nesne_kimligi = t.kimlik::text AND k.kapanma_zamani IS NOT NULL AND ${IST_GUN('k.kapanma_zamani')} < t.baslangic)) pay
  FROM izin_talebi t WHERE ${GENEL} AND to_char(t.baslangic, 'YYYY-MM') = $2 AND t.durum <> 'İptal'
  AND (t.baslangic <= current_date OR EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'İzin Talebi' AND k.nesne_kimligi = t.kimlik::text AND k.kapanma_zamani IS NOT NULL))` };
const firmaStatuKarar: Sorgu = { kapsam: 'Dönemde açılan firma statü (askı veya çıkarma) önerileri; öneriden itibaren 5 iş günü içinde karara bağlanması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE k.kapanma_zamani IS NOT NULL AND ${IST_GUN('k.kapanma_zamani')} <= is_gunu_ekle(${IST_GUN('k.olusturma_zamani')}, 5)) pay
  FROM is_karti k WHERE ${GENEL} AND k.tur = 'Firma Statü Önerisi' AND ${ay('k.olusturma_zamani')} AND (k.kapanma_zamani IS NOT NULL OR is_gunu_ekle(${IST_GUN('k.olusturma_zamani')}, 5) < current_date)` };
const donemKarti: Sorgu = { kapsam: 'Dönem sonu bu ayda olan firma dönem puanları; dönem kartlarının dönem sonundan itibaren 10 iş günü içinde kaydedilmesi aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM firma_donem_karti_kaydi r WHERE r.donem_sonu = p.donem_sonu AND ${IST_GUN('r.zaman')} <= is_gunu_ekle(p.donem_sonu, 10))) pay
  FROM performans_donem_puani p WHERE ${GENEL} AND to_char(p.donem_sonu, 'YYYY-MM') = $2
  AND (is_gunu_ekle(p.donem_sonu, 10) < current_date OR EXISTS (SELECT 1 FROM firma_donem_karti_kaydi r WHERE r.donem_sonu = p.donem_sonu))` };
const firmaFaaliyet: Sorgu = { kapsam: 'Hedef tarihi dönemde olan ve sorumlu firması bulunan uygunsuzluklardan doğan düzeltici faaliyetler; hedef tarihe kadar tamamlanması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE f.tamamlanma_tarihi IS NOT NULL AND f.tamamlanma_tarihi <= f.hedef_tarih) pay
  FROM duzeltici_faaliyet f JOIN kok_neden_analizi a ON a.kimlik = f.kok_neden_ref JOIN uygunsuzluk u ON u.kimlik = a.uygunsuzluk_ref
  WHERE ${GENEL} AND u.sorumlu_firma_ref IS NOT NULL AND to_char(f.hedef_tarih, 'YYYY-MM') = $2 AND (f.tamamlanma_tarihi IS NOT NULL OR f.hedef_tarih < current_date)` };
const ramakKala: Sorgu = { kapsam: 'Dönemde kaydedilen ramak kala bildirimleri; İSG Sorumlusunun bildirimden itibaren 120 saat içinde önlem faaliyetini (sorumlu ve hedef tarihle) ataması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE r.onlem_atama_zamani IS NOT NULL AND r.onlem_atama_zamani <= r.zaman + interval '120 hours') pay FROM ramak_kala r WHERE ${GENEL} AND ${ay('r.zaman')} AND (r.onlem_atama_zamani IS NOT NULL OR r.zaman + interval '120 hours' < now())` };
const ilkIsGunu = (g: string) => `is_gunu_ekle(${g} - 1, 1)`;
const tahsilatBasamagi: Sorgu = { kapsam: 'Dönemde açılan alacak takip basamakları (vade +1, 15, 30, 60 gün); basamağın Alacak Takibi görevinin aynı iş günü (tatilde izleyen ilk iş günü) kapanması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE x.kapanis IS NOT NULL AND x.kapanis <= ${ilkIsGunu('x.gun')}) pay
  FROM (SELECT ${IST_GUN('a.zaman')} gun, (SELECT min(${IST_GUN('k.kapanma_zamani')}) FROM is_karti k WHERE k.tur = 'Alacak Takibi' AND k.nesne_kimligi = a.fatura_ref::text AND k.baslik LIKE '%: ' || a.basamak) kapanis
    FROM alacak_takip_adimi a WHERE ${GENEL} AND ${ay('a.zaman')}) x WHERE x.kapanis IS NOT NULL OR ${ilkIsGunu('x.gun')} < current_date` };
const personelKaydi: Sorgu = { kapsam: 'Güncel durum: ayrılmamış personelin kartında işe giriş tarihi, doğum tarihi ve brüt ücretin dolu olması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE p.dogum_tarihi IS NOT NULL AND p.brut_aylik_tl IS NOT NULL) pay FROM personel_karti p WHERE ${GENEL} AND $2::text IS NOT NULL AND p.personel_durumu <> 'Ayrıldı'` };
const EK_SORGU_16: Record<string, Record<string, Sorgu>> = {
  'İnsan Kaynakları Sorumlusu': { 'İzin kontrol zamanlılığı': izinKontrol, 'Personel kayıt tamlığı': personelKaydi },
  'Muhasebe ve Finans Yöneticisi': { 'Tahsilat basamağı uyumu': tahsilatBasamagi },
  'Bilgi Teknolojileri ve Firma Yönetimi Direktörü': { 'Firma statü kararı süresi': firmaStatuKarar },
  'Firma Yönetimi Müdür Yardımcısı': { 'Dönem kartı zamanlılığı': donemKarti, 'Firma faaliyeti kapanış süresi': firmaFaaliyet },
  'İSG Sorumlusu': { 'Ramak kala faaliyet süresi': ramakKala },
};
for (const [r, m] of Object.entries(EK_SORGU_16)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on yedinci parti (V-1299); dosya kapanış bütçe görüntüsü (dosya_butcesi, KR-16) ile bütçe sapması ±%5. */
const butceUyum = (kapanis: 'mali' | 'teknik', agirlik: boolean): Sorgu => { const a = agirlik ? 'd.zorluk_katsayisi' : '1'; const z = kapanis === 'mali' ? 'b.mali_kapanis_tarihi' : 'b.teknik_bitis_tarihi';
  return { kapsam: `${kapanis === 'mali' ? 'Dönemde mali kapanışı yapılan' : 'Dönemde teknik kapanan'} dosyaların kapanış bütçe görüntüsünde bitiş maliyetinin güncel bütçeye göre ±%5 içinde kalması aranıyor${agirlik ? ' (zorluk katsayısıyla ağırlıklı)' : ''}; dış neden kodlu sapmalar orana katılmaz, Kapanan Dosya Bütçeleri listesinde ayrı gösterilir.`,
    sql: `SELECT coalesce(sum(${a}), 0) payda, coalesce(sum(${a}) FILTER (WHERE abs(b.sapma_orani) <= 5), 0) pay FROM dosya_butcesi b JOIN dosya d ON d.kimlik = b.dosya_ref WHERE ${GENEL} AND b.butce_turu = 'Kapanış' AND to_char(${z}, 'YYYY-MM') = $2 AND b.sapma_nedeni_turu IS DISTINCT FROM 'Dış Neden'` }; };
const EK_SORGU_17: Record<string, Record<string, Sorgu>> = {
  'Genel Müdür Yardımcısı': { 'Bütçe sapması uyumu': butceUyum('mali', false) },
  'Ticari İşler Direktörü': { 'Bütçe sapması uyumu': butceUyum('mali', false) },
  'Teknik ve Operasyon Direktörü': { 'Dosya bütçe uyumu': butceUyum('teknik', true) },
};
for (const [r, m] of Object.entries(EK_SORGU_17)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961: on sekizinci parti (V-1305); iç denetim, beklemede kuralı, çalışma izni, kalite verisi, şikâyet, kapasite istisnası, mükerrer ödeme ve sigorta paydaşı. */
const atanmisDenetim: Sorgu = { kapsam: 'Takvim sonu, denetçinin erişim bitiş tarihi olarak sayılıyor; bu tarihi dönemde dolan atanmış denetimlerin raporlanmış (Raporda/Sonuçlandı) olması aranıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE d.durum IN ('Raporda', 'Sonuçlandı')) pay
  FROM ic_denetim d WHERE d.denetci_ref = $1 AND d.erisim_bitis IS NOT NULL AND ${ay('d.erisim_bitis')} AND (d.durum <> 'Açık' OR d.erisim_bitis < now())` };
const yillikPlan: Sorgu = { kapsam: 'Yılın en son iç denetim planındaki süreçlerden yıl içinde sonuçlanmış denetimi olanlar sayılıyor (yıl başından döneme kümülatif).', sql: `SELECT coalesce(max(x.payda), 0) payda, coalesce(max(x.pay), 0) pay FROM (SELECT cardinality(p.surecler) payda,
  (SELECT count(DISTINCT s) FROM unnest(p.surecler) s WHERE EXISTS (SELECT 1 FROM ic_denetim d WHERE d.surec = s AND d.durum = 'Sonuçlandı' AND EXTRACT(YEAR FROM d.kapanis_zamani) = p.yil AND to_char(d.kapanis_zamani AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM') <= $2)) pay
  FROM ic_denetim_plani p WHERE ${GENEL} AND p.yil = substr($2, 1, 4)::int ORDER BY p.olusturma_zamani DESC LIMIT 1) x` };
const beklemedeKurali: Sorgu = { kapsam: '10. günü dönemde dolan beklemede işaretlerinde eskalasyonun 10. gün (en geç ertesi gün) yapılması aranıyor; 45. gün kararı ayrıca sayılmıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE b.eskalasyon_zamani IS NOT NULL AND b.eskalasyon_zamani <= b.olusturma_zamani + interval '11 days') pay
  FROM beklemede_isareti b WHERE ${GENEL} AND ${ay("(b.olusturma_zamani + interval '10 days')")} AND (b.kaldirilma_zamani IS NULL OR b.kaldirilma_zamani > b.olusturma_zamani + interval '10 days')` };
const izinTamligi: Sorgu = { kapsam: 'Saha Sorumlusu olduğu dosyalarda çalışma izni gereken işin ilk günlük kaydı gününde geçerli FR-ISG-001 izin belgesi aranıyor; KL-ISG-001 kontrol listesi henüz ayrıca sayılmıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM calisma_izni_belgesi z WHERE z.is_emri_ref = e.kimlik AND ${IST_GUN('z.baslangic')} <= g.ilk AND ${IST_GUN('z.bitis')} >= g.ilk)) pay
  FROM is_emri e JOIN LATERAL (SELECT min(t.tarih) ilk FROM firma_gunluk_kaydi t WHERE t.is_emri_ref = e.kimlik) g ON g.ilk IS NOT NULL
  WHERE e.calisma_izni_gerekli AND to_char(g.ilk, 'YYYY-MM') = $2 AND EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = e.dosya_ref AND a.kullanici_ref = $1 AND a.rol = 'Saha Sorumlusu')` };
const kaliteTamligi: Sorgu = { kapsam: 'Dönemde açılan uygunsuzluk kayıtlarında dayanak ölçüt, gerçek durum, kanıt, sınıf ve hedef zamanın dolu olması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE coalesce(trim(u.dayanak_olcut), '') <> '' AND coalesce(trim(u.gercek_durum), '') <> '' AND u.kanit_belge_ref IS NOT NULL AND u.sinif IS NOT NULL AND u.hedef_zamani IS NOT NULL) pay
  FROM uygunsuzluk u WHERE ${GENEL} AND ${ay('u.olusturma_zamani')}` };
const sikayetTeyit: Sorgu = { kapsam: 'Dönemde açılan şikâyetlerde ilk yanıtın süresinde verilmesi, kaydın kapanması ve çözümün yeniden doğrulanması birlikte aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE g.yanit_zamani IS NOT NULL AND g.yanit_zamani <= g.yanit_son AND g.statu = 'Kapalı' AND g.yeniden_dogrulama_sonucu = 'Doğrulandı') pay
  FROM garanti_sikayet g WHERE ${GENEL} AND 'Şikâyet' = ANY(g.kayit_turu) AND ${ay('g.olusturma_zamani')}` };
const sikayetKapanis: Sorgu = { kapsam: 'Dönemde açılan şikâyetlerden çözümü yeniden doğrulanarak kapananlar sayılıyor; tekrarlayan işaretliler ayrıca raporlanır.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE g.statu = 'Kapalı' AND g.yeniden_dogrulama_sonucu = 'Doğrulandı') pay FROM garanti_sikayet g WHERE ${GENEL} AND 'Şikâyet' = ANY(g.kayit_turu) AND ${ay('g.olusturma_zamani')}` };
const kapasiteKarari: Sorgu = { kapsam: 'Bileşik göstergenin kapasite istisnası kısmı ölçülüyor: dönemde istenen kapasite istisnalarında kararın 1 iş günü içinde verilmesi.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE k.karar_zamani IS NOT NULL AND ${IST_GUN('k.karar_zamani')} <= is_gunu_ekle(${IST_GUN('k.talep_zamani')}, 1)) pay
  FROM kapasite_istisnasi k WHERE ${GENEL} AND ${ay('k.talep_zamani')} AND (k.karar_zamani IS NOT NULL OR is_gunu_ekle(${IST_GUN('k.talep_zamani')}, 1) < current_date)` };
const mukerrerOdeme: Sorgu = { mutlak: true, kapsam: 'Dönemde aynı hakedişe aynı tutarla birden çok kez ödenen talimatlar mükerrer sayılıyor.', sql: `SELECT 1 payda, count(*) pay FROM (SELECT t.hakedis_ref FROM odeme_talimati t
  WHERE ${GENEL} AND t.hakedis_ref IS NOT NULL AND t.odeme_zamani IS NOT NULL AND ${ay('t.odeme_zamani')} GROUP BY t.hakedis_ref, t.tutar_eur HAVING count(*) > 1) x` };
const sigortaArtisi: Sorgu = { mutlak: true, kapsam: 'Aktif sigorta şirketi paydaş kayıtlarının dönem sonu ile dönem başı sayısı farkı (kayıt tarihine göre).', sql: `SELECT 1 payda,
  (SELECT count(*) FROM paydas_kaydi p WHERE p.tur = 'Sigorta Şirketi' AND p.durum = 'Aktif' AND ${IST_GUN('p.olusturma_zamani')} <= ${AY_SONU}) - (SELECT count(*) FROM paydas_kaydi p WHERE p.tur = 'Sigorta Şirketi' AND p.durum = 'Aktif' AND ${IST_GUN('p.olusturma_zamani')} < to_date($2, 'YYYY-MM')) pay WHERE ${GENEL}` };
const EK_SORGU_18: Record<string, Record<string, Sorgu>> = {
  'İç Denetçi': { 'Atanmış denetim tamamlama': atanmisDenetim },
  'İç Denetim Müdürü': { 'Yıllık plan gerçekleşmesi': yillikPlan },
  'Operasyon Müdürü': { 'Beklemede ve uzatma kuralına uyum': beklemedeKurali },
  'Saha Sorumlusu': { 'Çalışma izni ve İSG kontrol tamlığı': izinTamligi },
  'Kalite Müdür Yardımcısı': { 'Kalite verisi tamlığı': kaliteTamligi },
  'Operasyon Müdür Yardımcısı': { 'Şikâyet ilk teyit ve kapanışı': sikayetTeyit },
  'Teknik ve Operasyon Direktörü': { 'Müşteri şikâyet ve kapanış performansı': sikayetKapanis, 'Periyodik görev ve kapasite yönetimi': kapasiteKarari },
  'Muhasebe ve Finans Müdürü': { 'Mükerrer ödeme sayısı': mukerrerOdeme },
  'Strateji ve Kurumsal Gelişim Direktörü': { 'Aktif sigorta şirketi sayısı artışı': sigortaArtisi },
};
for (const [r, m] of Object.entries(EK_SORGU_18)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };

/** YG-961 (GÖS-1, V-1306): on dokuzuncu parti; kalan göstergeler, 0598 kayıt noktaları ve mevcut kayıtlardan. */
const AY_BAS = `to_date($2, 'YYYY-MM')`;
const surumKabul: Sorgu = { kapsam: 'Planlanan yayın tarihi dönemde olan üretim setlerinden bu tarihte veya önce üretime alınanlar sayılıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE y.uretim_zamani IS NOT NULL AND ${IST_GUN('y.uretim_zamani')} <= y.planlanan_tarih) pay FROM yayin_seti y
  WHERE ${GENEL} AND y.ortam = 'Üretim' AND y.planlanan_tarih IS NOT NULL AND to_char(y.planlanan_tarih, 'YYYY-MM') = $2 AND (y.uretim_zamani IS NOT NULL OR y.planlanan_tarih < current_date)` };
const erisilebilirlik: Sorgu = { kapsam: 'Dönem süresinden onaylı istisna (planlı bakım) dışındaki kesinti kayıtlarının süresi düşülüyor; dönem bitmemişse bugüne kadar.', sql: `SELECT extract(epoch FROM least(now(), (${AY_SONU} + 1)::timestamptz) - ${AY_BAS}::timestamptz) / 60 payda,
  extract(epoch FROM least(now(), (${AY_SONU} + 1)::timestamptz) - ${AY_BAS}::timestamptz) / 60 - coalesce((SELECT sum(extract(epoch FROM least(coalesce(k.bitis, now()), (${AY_SONU} + 1)::timestamptz, now()) - greatest(k.baslangic, ${AY_BAS}::timestamptz)) / 60)
    FROM kesinti k WHERE k.tur = 'Kesinti' AND k.durum IN ('Açık', 'Kapandı') AND k.baslangic < (${AY_SONU} + 1)::timestamptz AND coalesce(k.bitis, now()) > ${AY_BAS}::timestamptz), 0) pay
  WHERE ${GENEL} AND ${AY_BAS} <= current_date` };
const alternatifKapasite: Sorgu = { kapsam: 'Aktif yetkinliği olan her branş-bölge çifti sayılıyor (kritik ayrımı katalogda yok); sahada doğrulanmış en az iki aktif firması olan çiftler yedek kapasiteli sayılıyor.', sql: `SELECT count(*) payda, count(*) FILTER (WHERE x.dogrulanmis >= 2) pay
  FROM (SELECT b.ana_brans, b.bolge, count(*) FILTER (WHERE b.saha_dogrulama_durumu = 'Uygun Bulundu') dogrulanmis FROM brans_yetkinligi b WHERE b.durum = 'Aktif' AND b.bolge IS NOT NULL GROUP BY b.ana_brans, b.bolge) x WHERE ${GENEL} AND $2::text IS NOT NULL` };
const yonetimEylemi: Sorgu = { kapsam: "Dönemde hedef tarihi geçen ve hedefte kapanmayan TPL-03/04/05 kararlarında karar sahibine ve CEO'ya hatırlatmanın vade + 1 iş günü içinde kaydı aranıyor.", sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM bildirim n WHERE n.olay_anahtari = 'karar-gecikme:' || tk.kimlik AND ${IST_GUN('n.zaman')} <= is_gunu_ekle(tk.hedef_tarih, 1))) pay
  FROM toplanti_karar tk JOIN toplanti t ON t.kimlik = tk.toplanti_ref LEFT JOIN is_karti k ON k.kimlik = tk.is_karti_ref
  WHERE ${GENEL} AND t.tpl_kod IN ('TPL-03', 'TPL-04', 'TPL-05') AND t.durum <> 'İptal' AND tk.hedef_tarih IS NOT NULL AND to_char(tk.hedef_tarih, 'YYYY-MM') = $2 AND is_gunu_ekle(tk.hedef_tarih, 1) < current_date
    AND (k.kapanma_zamani IS NULL OR ${IST_GUN('k.kapanma_zamani')} > tk.hedef_tarih)` };
const yazismaAktarim: Sorgu = { sql: `SELECT count(*) payda, count(*) FILTER (WHERE c.kayit_zamani <= c.gelis_zamani + interval '24 hours') pay FROM ceo_yazisma c WHERE ${GENEL} AND ${ay('c.gelis_zamani')}` };
const taslakRapor: Sorgu = { kapsam: 'İnceleme bitimi, denetçinin erişim bitiş tarihi olarak sayılıyor; raporun bu tarihten sonra 3 iş günü içinde sunulması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE d.rapor_zamani IS NOT NULL AND ${IST_GUN('d.rapor_zamani')} <= is_gunu_ekle(${IST_GUN('d.erisim_bitis')}, 3)) pay
  FROM ic_denetim d WHERE d.denetci_ref = $1 AND d.erisim_bitis IS NOT NULL AND ${ay('d.erisim_bitis')} AND (d.rapor_zamani IS NOT NULL OR is_gunu_ekle(${IST_GUN('d.erisim_bitis')}, 3) < current_date)` };
const bulguKanit: Sorgu = { sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE coalesce(trim(b.kosul), '') <> '' AND coalesce(trim(b.olcut), '') <> '' AND coalesce(trim(b.neden), '') <> '' AND coalesce(trim(b.etki), '') <> '' AND EXISTS (SELECT 1 FROM ic_denetim_kanit k WHERE k.denetim_ref = b.denetim_ref)) pay
  FROM ic_denetim_bulgu b JOIN ic_denetim d ON d.kimlik = b.denetim_ref WHERE d.denetci_ref = $1 AND ${ay('b.zaman')}` };
const bulguKapanis: Sorgu = { kapsam: 'Hedef tarihi dönemde dolan bulgularda bu tarihe kadar takip (kapanış durumu) kaydı aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ic_denetim_bulgu_takip t WHERE t.bulgu_ref = b.kimlik AND ${IST_GUN('t.zaman')} <= b.hedef_tarih)) pay
  FROM ic_denetim_bulgu b WHERE ${GENEL} AND b.hedef_tarih IS NOT NULL AND to_char(b.hedef_tarih, 'YYYY-MM') = $2 AND b.hedef_tarih < current_date` };
const idariKayit: Sorgu = { kapsam: 'Talebin kayda alınması, açılışından sonraki ilk işlem (durum veya içerik değişikliği) olarak sayılıyor; aynı iş günü aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE x.ilk IS NOT NULL AND ${IST_GUN('x.ilk')} <= ${ilkIsGunu(IST_GUN('t.olusturma_zamani'))}) pay
  FROM idari_talep t LEFT JOIN LATERAL (SELECT min(k.zaman) ilk FROM kayit_degisikligi k WHERE k.tablo = 'idari_talep' AND k.nesne = t.kimlik::text) x ON true
  WHERE ${GENEL} AND ${ay('t.olusturma_zamani')} AND (x.ilk IS NOT NULL OR ${ilkIsGunu(IST_GUN('t.olusturma_zamani'))} < current_date)` };
const oryantasyon: Sorgu = { kapsam: 'İlk dosya ataması dönemde olan LGM personelinde, bu atamadan önce oryantasyon dersi beyanı ve en az 3 geçilmiş simülasyon aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM akademi_beyan b JOIN akademi_ders r ON r.kimlik = b.ders_ref WHERE b.personel_ref = p.kullanici_ref AND r.tur IN ('Oryantasyon', 'Saha Oryantasyonu') AND b.beyan_zamani < p.ilk)
    AND (SELECT count(*) FROM egitim_denemesi e WHERE e.kullanici_ref = p.kullanici_ref AND e.durum = 'Geçti' AND e.bitis < p.ilk) >= 3) pay
  FROM (SELECT a.kullanici_ref, min(a.atama_zamani) ilk FROM dosya_ekibi_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref WHERE h.kullanici_grubu = 'LGM İç Rolü' GROUP BY a.kullanici_ref) p
  WHERE ${GENEL} AND ${ay('p.ilk')}` };
const ucretOdeme: Sorgu = { kapsam: 'Ödeme takvimindeki dönem maaş satırının izleyen ayın ilk iş gününe kadar ödendi işaretlenmesi aranıyor (1/0).', sql: `SELECT CASE WHEN count(*) > 0 THEN 1 ELSE 0 END payda,
  CASE WHEN count(*) > 0 AND bool_and(m.odenme_zamani IS NOT NULL AND ${IST_GUN('m.odenme_zamani')} <= is_gunu_ekle(${AY_SONU}, 1)) THEN 1 ELSE 0 END pay
  FROM odeme_takvimi_kalemi m WHERE ${GENEL} AND m.tur = 'Maaş' AND m.vade > ${AY_SONU} AND m.vade <= ${AY_SONU} + 7 AND (m.odenme_zamani IS NOT NULL OR is_gunu_ekle(${AY_SONU}, 1) < current_date)` };
const masrafGunu: Sorgu = { kapsam: "Ödeme takvimindeki masraf satırlarının vadesinde (ayın 7'si veya 21'i; tatilde sonraki iş günü) ödendi işaretlenmesi aranıyor.", sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE m.odenme_zamani IS NOT NULL AND ${IST_GUN('m.odenme_zamani')} <= m.vade) pay FROM odeme_takvimi_kalemi m WHERE ${GENEL} AND m.tur = 'Masraf' AND to_char(m.vade, 'YYYY-MM') = $2 AND (m.odenme_zamani IS NOT NULL OR m.vade < current_date)` };
const araBilgi: Sorgu = { kapsam: 'Dönem sonunda 7 günden uzun yanıtsız kalan şikâyetlerde dönem içinde en az bir Ara Bilgilendirme yazısı aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM garanti_sikayet_yazisi y WHERE y.kayit_ref = g.kimlik AND y.varyant = 'Ara Bilgilendirme' AND ${ay('y.olusturma_zamani')})) pay
  FROM garanti_sikayet g WHERE ${GENEL} AND 'Şikâyet' = ANY(g.kayit_turu) AND ${IST_GUN('g.olusturma_zamani')} <= ${AY_SONU} - 7 AND (g.yanit_zamani IS NULL OR ${IST_GUN('g.yanit_zamani')} > ${AY_SONU} - 7) AND ${AY_SONU} - 7 <= current_date` };
const atamaSuresi: Sorgu = { kapsam: 'Zorluk katsayısıyla ağırlıklı: Dosya Sorumlusunun ilk yanıt süresi dolmadan atanması; kapasite dengesi ayrıca sayılmıyor.', sql: `SELECT coalesce(sum(coalesce(d.zorluk_katsayisi, 1)), 0) payda,
  coalesce(sum(coalesce(d.zorluk_katsayisi, 1)) FILTER (WHERE a.ilk IS NOT NULL AND a.ilk <= s.bitis), 0) pay
  FROM dosya d JOIN dosya_sure s ON s.dosya_ref = d.kimlik AND s.tur = 'İlk Yanıt' LEFT JOIN LATERAL (SELECT min(x.atama_zamani) ilk FROM dosya_ekibi_atamasi x WHERE x.dosya_ref = d.kimlik AND x.rol = 'Dosya Sorumlusu') a ON true
  WHERE ${GENEL} AND ${ay('s.baslangic')} AND (a.ilk IS NOT NULL OR s.bitis < now())` };
const teknikAtama: Sorgu = { kapsam: 'Zorluk katsayısıyla ağırlıklı: Teknik Uzman ataması süresinin içinde tamamlanması; nöbet ataması onayı ayrıca sayılmıyor.', sql: `SELECT coalesce(sum(coalesce(d.zorluk_katsayisi, 1)), 0) payda,
  coalesce(sum(coalesce(d.zorluk_katsayisi, 1)) FILTER (WHERE s.tamamlanma IS NOT NULL AND s.tamamlanma <= s.bitis), 0) pay
  FROM dosya_sure s JOIN dosya d ON d.kimlik = s.dosya_ref WHERE ${GENEL} AND s.tur = 'Teknik Uzman Ataması' AND ${ay('s.bitis')} AND (s.tamamlanma IS NOT NULL OR s.bitis < now())` };
const belgeUyari: Sorgu = { kapsam: 'Dönemde Sicil Sorumlusuna düşen 30 gün belge uyarılarında firmaya da 2 iş günü içinde bildirim kaydı aranıyor.', sql: `SELECT count(DISTINCT n.olay_anahtari) payda,
  count(DISTINCT n.olay_anahtari) FILTER (WHERE EXISTS (SELECT 1 FROM bildirim f JOIN kurulus_kullanici kk ON kk.kullanici_ref = f.kullanici_ref WHERE f.olay_anahtari = n.olay_anahtari AND ${IST_GUN('f.zaman')} <= is_gunu_ekle(${IST_GUN('n.zaman')}, 2))) pay
  FROM bildirim n WHERE n.kullanici_ref = $1 AND n.olay_anahtari LIKE 'sicil-belge-30:%' AND ${ay('n.zaman')}` };
const izlenebilirlik: Sorgu = { kapsam: 'Dönemde kabul edilen malzeme girişlerinde lot/seri numarası, sevkte sertifika ve dosya bağı aranıyor; Kalite ve Emniyet Kritik ayrımı ve montaj yeri bağı ayrıca sayılmıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE coalesce(trim(m.lot_no), '') <> '' AND s.dosya_ref IS NOT NULL AND EXISTS (SELECT 1 FROM tedarik_sevki v WHERE v.siparis_ref = m.siparis_ref AND v.sertifika_ref IS NOT NULL)) pay
  FROM malzeme_giris_kabulu m JOIN tedarik_siparisi s ON s.kimlik = m.siparis_ref WHERE ${GENEL} AND m.kabul_karari IN ('Kabul', 'Koşullu Kabul') AND m.onay_zamani IS NOT NULL AND ${ay('m.onay_zamani')}` };
const talepSiparis: Sorgu = { kapsam: 'Dosyadaki tedarikçi teklif talebinden ilk siparişin onaya arzına kadar: Kritik/Yüksek öncelikte 1, diğerlerinde 3 iş günü.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE x.ilk IS NOT NULL AND ${IST_GUN('x.ilk')} <= is_gunu_ekle(${IST_GUN('t.olusturma_zamani')}, CASE WHEN d.oncelik IN ('Kritik', 'Yüksek') THEN 1 ELSE 3 END)) pay
  FROM tedarikci_teklif_talebi t JOIN dosya d ON d.kimlik = t.dosya_ref LEFT JOIN LATERAL (SELECT min(s.olusturma_zamani) ilk FROM tedarik_siparisi s WHERE s.dosya_ref = t.dosya_ref AND s.olusturma_zamani >= t.olusturma_zamani) x ON true
  WHERE ${GENEL} AND ${ay('t.olusturma_zamani')} AND (x.ilk IS NOT NULL OR is_gunu_ekle(${IST_GUN('t.olusturma_zamani')}, 3) < current_date)` };
const talepBolme: Sorgu = { mutlak: true, kapsam: 'Aynı dosyada aynı tedarikçiye aynı gün açılan birden çok sipariş bölünme şüphesi sayılıyor.', sql: `SELECT 1 payda, count(*) pay FROM (SELECT s.dosya_ref FROM tedarik_siparisi s
  WHERE ${GENEL} AND ${ay('s.olusturma_zamani')} AND s.statu <> 'İptal' GROUP BY s.dosya_ref, s.kurulus_ref, ${IST_GUN('s.olusturma_zamani')} HAVING count(*) > 1) x` };
const tedarikButce: Sorgu = { kapsam: 'Dönemde mali kapanışı yapılan tedarikli dosyalarda kapanış bütçe sapmasının ±%5 içinde kalması aranıyor (kur ve üretici kararı kaynaklı dış neden hariç).', sql: `SELECT count(*) payda, count(*) FILTER (WHERE abs(b.sapma_orani) <= 5) pay
  FROM dosya_butcesi b JOIN dosya d ON d.kimlik = b.dosya_ref WHERE ${GENEL} AND b.butce_turu = 'Kapanış' AND to_char(b.mali_kapanis_tarihi, 'YYYY-MM') = $2 AND b.sapma_nedeni_turu IS DISTINCT FROM 'Dış Neden' AND EXISTS (SELECT 1 FROM tedarik_siparisi s WHERE s.dosya_ref = d.kimlik AND s.statu <> 'İptal')` };
const ssIhtiyac: Sorgu = { kapsam: 'Koşulun oluştuğu gün, sahada işin başladığı ilk gün (ilk günlük kaydı) sayılıyor; Teknik Müdüre Saha Sorumlusu bildiriminin o gün veya önce yapılması aranıyor.', sql: `SELECT count(*) payda,
  count(*) FILTER (WHERE x.bildirim IS NOT NULL AND x.bildirim <= x.basla) pay
  FROM (SELECT d.kimlik, (SELECT min(g.tarih) FROM firma_gunluk_kaydi g JOIN is_emri e ON e.kimlik = g.is_emri_ref WHERE e.dosya_ref = d.kimlik) basla,
      (SELECT min(${IST_GUN('n.zaman')}) FROM bildirim n WHERE n.olay_anahtari LIKE 'ss-bildir:' || d.kimlik || ':%') bildirim
    FROM dosya d WHERE ${TY} AND EXISTS (SELECT 1 FROM bildirim n WHERE n.olay_anahtari LIKE 'ss-bildir:' || d.kimlik || ':%')) x WHERE x.basla IS NOT NULL AND to_char(x.basla, 'YYYY-MM') = $2` };
const ekIsOrani: Sorgu = { kapsam: 'Teknik Yöneticinin dosyalarında onaylı ek fiyat tekliflerinin onaylı ana teklife oranı, zorluk katsayısıyla ağırlıklı; müşteri tercihi kaynaklı ilave iş ayrımı kayıtta yok.', sql: `SELECT coalesce(sum(x.k * x.ana), 0) payda, coalesce(sum(x.k * x.ek), 0) pay FROM (SELECT coalesce(d.zorluk_katsayisi, 1) k,
    (SELECT coalesce(sum(f.genel_toplam_eur), 0) FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.teklif_turu IS DISTINCT FROM 'Ek Fiyat Teklifi' AND f.karar IN ${ONAY} AND f.statu <> 'Yerine Geçti') ana,
    (SELECT coalesce(sum(f.genel_toplam_eur), 0) FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.teklif_turu = 'Ek Fiyat Teklifi' AND f.karar IN ${ONAY} AND f.statu <> 'Yerine Geçti') ek
  FROM dosya d WHERE ${TY} AND EXISTS (SELECT 1 FROM fiyat_teklifi f WHERE f.dosya_ref = d.kimlik AND f.teklif_turu = 'Ek Fiyat Teklifi' AND f.karar IN ${ONAY} AND ${ay('f.karar_zamani')})) x` };
const EK_SORGU_19: Record<string, Record<string, Sorgu>> = {
  'Bilgi Teknolojileri ve Firma Yönetimi Direktörü': { 'Sürüm kabul zamanlılığı': surumKabul, 'Sistem erişilebilirliği': erisilebilirlik, 'Alternatif kapasite kapsamı': alternatifKapasite },
  'Firma Yönetimi Müdürü': { 'Alternatif kapasite kapsamı': alternatifKapasite },
  'CEO Asistanı': { 'Yönetim eylemi takip oranı': yonetimEylemi, 'Yazışma aktarım süresi': yazismaAktarim },
  'İç Denetçi': { 'Taslak rapor süresi': taslakRapor, 'Bulgu kanıt tamlığı': bulguKanit },
  'İç Denetim Müdürü': { 'Bulgu kapanış takibi': bulguKapanis },
  'İdari İşler Sorumlusu': { 'Talep kayıt süresi': idariKayit },
  'İnsan Kaynakları Müdürü': { 'Oryantasyon ve simülasyon uyumu': oryantasyon },
  'Muhasebe ve Finans Müdürü': { 'Ücret ödeme zamanlılığı': ucretOdeme, 'Masraf ödeme günü uyumu': masrafGunu },
  'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı': { 'Ara bilgilendirme uyumu': araBilgi },
  'Operasyon Müdürü': { 'Atama süresi ve kapasite dengesi': atamaSuresi, 'Müşteri şikâyet performansı': sikayetKapanis },
  'Sicil Sorumlusu': { 'Belge uyarısı işleme süresi': belgeUyari },
  'Tedarik Müdür Yardımcısı': { 'Kritik kalem izlenebilirliği': izlenebilirlik },
  'Tedarik Sorumlusu': { 'Talepten siparişe süre': talepSiparis, 'İzlenebilirlik ve belge tamlığı': izlenebilirlik },
  'Tedarik Yöneticisi': { 'Talep bölme ve sipariş revizyon disiplini': talepBolme },
  'Tedarik Yönetimi Müdürü': { 'Tedarik kaynaklı bütçe sapması': tedarikButce, 'İzlenebilirlik tamlığı': izlenebilirlik },
  'Teknik Müdür': { 'Teknik atama ve süre uyumu': teknikAtama },
  'Teknik Yönetici': { 'Saha Sorumlusu ihtiyaç bildirimi': ssIhtiyac, 'Gözetim dosyalarında onay sonrası ilave iş oranı': ekIsOrani },
};
for (const [r, m] of Object.entries(EK_SORGU_19)) EK_SORGU[r] = { ...EK_SORGU[r], ...m };
