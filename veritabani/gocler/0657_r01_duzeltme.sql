-- R01 düzeltme (CEO 22.12.2026 denetim, DNT-195…DNT-204; CEO kararları R01D-K1, R01D-K3, 23.12.2026): göç 0646'nın eksik veya hatalı uyguladığı yerler. Kural değişmez (ORG-S, YG-3131, YG-3132, YG-3043).
-- Göç hem sıfırdan kurulumda hem 0646'dan geçmiş kurulumda çalışır; her adım yalnız beklenen eski değeri çevirir, ikinci kez çalıştırılınca değişiklik yapmaz.
-- Kayıt silinmez; yalnız onaylanmamış iki izin satırı kaldırılır (DNT-196). Kapanmış iş kartları, denetim izi ve geçmiş kayıtlar eski adla kalır.

-- 1) DNT-195: adı değişen beş kart türünde bekleyen ve iade edilmiş kart yeni türe geçer (kapanış işleyicisi ve kartKapat yeni adla arar). Kapanmış kart geçmiş olarak eski adla kalır.
CREATE TEMP TABLE r01d_kart (eski text PRIMARY KEY, yeni text NOT NULL) ON COMMIT DROP;
INSERT INTO r01d_kart VALUES
  ('Saha Sorumlusu Talebi', 'Saha Koordinatörü Talebi'),
  ('Saha Sorumlusu Anlaşmazlığı', 'Saha Koordinatörü Anlaşmazlığı'),
  ('Saha Sorumlusu Ataması', 'Saha Koordinatörü Ataması'),
  ('Kalite Kontrolör Ataması', 'Kalite Uzmanı Ataması'),
  ('Kalite Kontrolör Raporu', 'Kalite Uzmanı Raporu');
UPDATE is_karti k SET tur = t.yeni,
       baslik = replace(replace(replace(k.baslik, 'Saha Sorumlusunu', 'Saha Koordinatörünü'), 'Saha Sorumlusu', 'Saha Koordinatörü'), 'Kalite Kontrolör', 'Kalite Uzmanı')
  FROM r01d_kart t WHERE k.tur = t.eski AND k.durum IN ('Bekliyor', 'İade Edildi');

-- 2) DNT-196: göç, müdürün dosyaya atama iznini uzmana taşımıştı; sıfırdan kurulumda (kurulum.ts IZINLER) bu izinler yalnız Direktördedir.
--    Kurulum izin silmediğinden fark göçle kapatılır. İzin hiç onaylanmadığından rol_izni_kaldirilan kaydı yazılmaz.
DELETE FROM rol_izni i USING rol r
 WHERE r.kimlik = i.rol_ref AND ((r.rol_adi = 'Kalite Uzmanı' AND i.izin = 'dosya.ata.kalite') OR (r.rol_adi = 'Tedarik Uzmanı' AND i.izin = 'dosya.ata.tedarik'));

-- 3) DNT-197 (YG-3132; iç denetim YG-1675, YG-1682): hazırlık durumlarının yetkili rolü hazırlığı yapan Uzmandır; onay durumu Direktörde kalır.
UPDATE durum_sozlugu d SET yetkili_rol = x.yeni FROM (VALUES
  ('degisiklik_bileti', 'Onayda', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'),
  ('dosya_performans', 'Onayda', 'Hukuk, Risk ve Uyum Direktörü', 'Kalite Uzmanı'),
  ('duzeltici_faaliyet', 'Kapalı', 'Hukuk, Risk ve Uyum Direktörü', 'Kalite Uzmanı'),
  ('ic_denetim', 'Açık', 'Hukuk, Risk ve Uyum Direktörü', 'Risk Uzmanı'),
  ('idari_talep', 'Müdürde', 'Ticari İşler Direktörü', 'İdari İşler Uzmanı'),
  ('idari_tedarikci', 'Aktif', 'Ticari İşler Direktörü', 'İdari İşler Uzmanı'),
  ('kurum_bilgi_talebi', 'İşlendi', 'Strateji ve Paydaş İlişkileri Direktörü', 'Paydaş Yönetimi Uzmanı'),
  ('kurum_bilgi_talebi', 'Reddedildi', 'Strateji ve Paydaş İlişkileri Direktörü', 'Paydaş Yönetimi Uzmanı'),
  ('personel_karne_donem', 'Kapalı', 'Ticari İşler Direktörü', 'İnsan Kaynakları Uzmanı'),
  ('rol_atamasi', 'Aktif', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'),
  ('sozlesme_kaydi', 'Taslak', 'Strateji ve Paydaş İlişkileri Direktörü', 'Paydaş Yönetimi Uzmanı'),
  ('tedarik_siparisi', 'Onay Bekliyor', 'Teknik ve Operasyon Direktörü', 'Tedarik Uzmanı'),
  ('tedarikci_teklif_talebi', 'Yanıt Bekliyor', 'Teknik ve Operasyon Direktörü', 'Tedarik Uzmanı'),
  ('toplu_duzeltme', 'Onayda', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'),
  ('uygunsuzluk', 'İşlemde', 'Hukuk, Risk ve Uyum Direktörü', 'Kalite Uzmanı'),
  ('yedek_islem_talebi', 'Onay Bekliyor', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı'),
  ('yetki_matrisi_talebi', 'Onay Bekliyor', 'Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı')
) x(kayit_turu, durum, eski, yeni) WHERE d.kayit_turu = x.kayit_turu AND d.durum = x.durum AND d.yetkili_rol = x.eski;

-- 4) DNT-198 (YG-3131, YG-3132): Durum Sözlüğü açıklamalarında eski rol adları (ekli biçimler dahil) yeni rollerle ve koddaki güncel onay zinciriyle yazılır.
--    Yalnız beklenen eski metin değişir; program içinden düzenlenmiş metne dokunulmaz.
CREATE TEMP TABLE r01d_metin (kayit_turu text, durum text, sutun text, eski text, yeni text) ON COMMIT DROP;
INSERT INTO r01d_metin VALUES
  ('alacak_duzeltmesi', 'Belge Bekleniyor', 'cikis_kosulu', 'Muhasebe ve Finans Müdürü belge numarasını ve tarihini girince', 'Muhasebe ve Finans Uzmanı belge numarasını ve tarihini girince'),
  ('alt_ortam_kopyasi', 'Aktif', 'otomatik_bildirim', 'Süre bitiminde Sistem Yöneticisine imha görevi', 'Süre bitiminde Bilgi İşlem Uzmanına imha görevi'),
  ('alt_ortam_kopyasi', 'Onayda', 'otomatik_bildirim', 'Veri sahibine ve Bilgi İşlem Müdürüne onay görevi', 'Veri sahibine ve Ticari İşler Direktörüne onay görevi'),
  ('banka_hareketi', 'Eşleşmedi', 'cikis_kosulu', 'Muhasebe ve Finans Müdürü faturayı seçip onaylayınca Onaylandı; tahsilat dışı hareketse Kapsam Dışı', 'Ticari İşler Direktörü faturayı seçip onaylayınca Onaylandı; tahsilat dışı hareketse Kapsam Dışı'),
  ('banka_hareketi', 'Kapsam Dışı', 'giris_kosulu', 'Muhasebe ve Finans Müdürü gerekçeyle işaretleyince', 'Muhasebe ve Finans Uzmanı gerekçeyle işaretleyince'),
  ('banka_hareketi', 'Onaylandı', 'giris_kosulu', 'Muhasebe ve Finans Müdürü eşleşmeyi onaylayınca; tahsilat faturaya yazılır', 'Ticari İşler Direktörü eşleşmeyi onaylayınca; tahsilat faturaya yazılır'),
  ('banka_hareketi', 'Önerildi', 'is_anlami', 'Sistem hareketin eşleşeceği faturayı önerdi; Muhasebe ve Finans Müdürü onayı bekleniyor.', 'Sistem hareketin eşleşeceği faturayı önerdi; Ticari İşler Direktörü onayı bekleniyor.'),
  ('banka_hareketi', 'Reddedildi', 'giris_kosulu', 'Muhasebe ve Finans Müdürü sistem önerisini gerekçeyle reddedince; hareket eşleşmeyi bekler', 'Ticari İşler Direktörü sistem önerisini gerekçeyle reddedince; hareket eşleşmeyi bekler'),
  ('banka_hesabi', 'İptal', 'otomatik_bildirim', 'Ret veya iadede firma kullanıcılarına: hesap kabul edilmedi, Sicil Sorumlusu ile görüşme', 'Ret veya iadede firma kullanıcılarına: hesap kabul edilmedi, Paydaş Yönetimi Uzmanı ile görüşme'),
  ('banka_hesabi', 'Karantina', 'otomatik_bildirim', 'Firma Yönetimi Müdür Yardımcısı, Firma Yönetimi Müdürü ve Muhasebe ve Finans Müdürü onay zinciri kartı; Muhasebe ve Finans Müdür Yardımcısına Banka Geri Arama Teyidi görevi', 'Strateji ve Paydaş İlişkileri Direktörü ve Ticari İşler Direktörü onay zinciri kartı; Muhasebe ve Finans Uzmanına Banka Geri Arama Teyidi görevi'),
  ('brans_yetkinligi', 'Aktif', 'giris_kosulu', 'Firma Yönetimi Müdürü firmaya branş eklediğinde varsayılan durum', 'Paydaş Yönetimi Uzmanı firmaya branş eklediğinde varsayılan durum'),
  ('brans_yetkinligi', 'Bekliyor', 'giris_kosulu', 'Sicil Sorumlusu veya Firma Yönetimi Müdürü branş için saha doğrulaması isteyince', 'Paydaş Yönetimi Uzmanı branş için saha doğrulaması isteyince'),
  ('butce_donemi', 'Hazırlık', 'otomatik_bildirim', 'Genel Müdür Yardımcısı, Direktörler, İnsan Kaynakları Müdürü, Bilgi İşlem Müdürü, Muhasebe ve Finans Müdürü ve Ticari İşler Direktörüne bütçe dönemi görevleri', 'Genel Müdür Yardımcısı, Direktörler, İnsan Kaynakları Uzmanı, Bilgi İşlem Uzmanı, Muhasebe ve Finans Uzmanı ve Ticari İşler Direktörüne bütçe dönemi görevleri'),
  ('cihaz_kaydi', 'Onay Bekliyor', 'otomatik_bildirim', 'Ayrıcalıklı rolün onay makamına (yoksa Bilgi İşlem Müdürüne) Yeni Cihaz Onayı kartı', 'Ayrıcalıklı rolün onay makamına (yoksa Ticari İşler Direktörüne) Yeni Cihaz Onayı kartı'),
  ('degisiklik_bileti', 'Onayda', 'giris_kosulu', 'Sistem Yöneticisi konu ve gerekçeyle veri tabanı müdahale bileti açınca', 'Bilgi İşlem Uzmanı konu ve gerekçeyle veri tabanı müdahale bileti açınca'),
  ('degisiklik_bileti', 'Onayda', 'cikis_kosulu', 'Bilgi İşlem Müdürü (kişisel veride ayrıca veri sahibi rol) onaylar veya reddeder', 'Ticari İşler Direktörü (kişisel veride ayrıca veri sahibi rol) onaylar veya reddeder'),
  ('degisiklik_bileti', 'Onayda', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne Yüksek öncelikli Değişiklik Bileti onay kartı', 'Ticari İşler Direktörüne Yüksek öncelikli Değişiklik Bileti onay kartı'),
  ('destek_talebi', 'Açık', 'otomatik_bildirim', 'Dosya Sorumlusuna veya Bilgi Teknolojileri ve Firma Yönetimi Direktörüne Destek Talebi görevi; D1 seviyesinde BT yöneticilerine bildirim', 'Dosya Sorumlusuna veya Ticari İşler Direktörüne Destek Talebi görevi; D1 seviyesinde bilgi işlem yönetimine bildirim'),
  ('dis_erisim_izni', 'Aktif', 'giris_kosulu', 'Talep eden dışındaki Bilgi İşlem Müdürü veya BT Direktörü bitiş zamanı geçmeden onaylayınca', 'Talep eden dışındaki Ticari İşler Direktörü bitiş zamanı geçmeden onaylayınca'),
  ('dis_erisim_izni', 'Onayda', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne Yüksek öncelikli Dış Erişim Onayı görevi', 'Ticari İşler Direktörüne Yüksek öncelikli Dış Erişim Onayı görevi'),
  ('dosya', 'Açılış Kontrolünde', 'cikis_kosulu', 'Dosya Sorumlusu, Operasyon Yöneticisi, Teknik Yönetici ve Teknik Uzman atanınca Aktif; askı tutanağıyla Kontrollü Askıda; birleştirme veya iptal, fesih, devir tutanağıyla Kapalı', 'Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür ve Teknik Uzman atanınca Aktif; askı tutanağıyla Kontrollü Askıda; birleştirme veya iptal, fesih, devir tutanağıyla Kapalı'),
  ('dosya_performans', 'İade', 'giris_kosulu', 'Kalite Müdürü gerekçeyle reddedince veya iade edince', 'Hukuk, Risk ve Uyum Direktörü gerekçeyle reddedince veya iade edince'),
  ('dosya_performans', 'İade', 'cikis_kosulu', 'Kalite Kontrolör yeniden girince Onayda', 'Kalite Uzmanı yeniden girince Onayda'),
  ('dosya_performans', 'Onayda', 'giris_kosulu', 'Kalite Kontrolör Teknik Kapalı veya Kapalı dosyada sapma nedeni, bulgular ve karne etkisini girince; iade sonrası yeniden girişte', 'Kalite Uzmanı Teknik Kapalı veya Kapalı dosyada sapma nedeni, bulgular ve karne etkisini girince; iade sonrası yeniden girişte'),
  ('dosya_performans', 'Onayda', 'cikis_kosulu', 'Kalite Müdürü onaylarsa Onaylandı; ret veya iade ile İade', 'Hukuk, Risk ve Uyum Direktörü onaylarsa Onaylandı; ret veya iade ile İade'),
  ('dosya_performans', 'Onayda', 'otomatik_bildirim', 'Kalite Müdürüne 2 iş günü süreli Dosya Performans Onayı kartı', 'Hukuk, Risk ve Uyum Direktörüne 2 iş günü süreli Dosya Performans Onayı kartı'),
  ('dosya_performans', 'Onaylandı', 'giris_kosulu', 'Kalite Müdürü onaylayınca', 'Hukuk, Risk ve Uyum Direktörü onaylayınca'),
  ('dosya_siniri_onerisi', 'Onayda', 'giris_kosulu', 'Bilgi İşlem Müdürü önerince', 'Bilgi İşlem Uzmanı önerince'),
  ('dosya_siniri_onerisi', 'Onayda', 'cikis_kosulu', 'BT ve Firma Yönetimi Direktörü onaylarsa Onaylandı, reddederse Reddedildi', 'Ticari İşler Direktörü onaylarsa Onaylandı, reddederse Reddedildi'),
  ('dosya_yat_degeri', 'Bekliyor', 'giris_kosulu', 'Dosyaya atanmış Operasyon Yöneticisi ve Teknik Yöneticiden yalnız biri değer görüşünü dayanakla yazınca', 'Dosyaya atanmış Operasyon Müdürü ve Teknik Müdürden yalnız biri değer görüşünü dayanakla yazınca'),
  ('dosya_yat_degeri', 'Gerekli – bekleniyor', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü poliçe belgesini kaydedince Sağlandı; değer limit altına inerse Gerekli değil', 'Hukuk, Risk ve Uyum Direktörü poliçe belgesini kaydedince Sağlandı; değer limit altına inerse Gerekli değil'),
  ('dosya_yat_degeri', 'Gerekli – bekleniyor', 'otomatik_bildirim', 'Hukuk ve Uyum Direktörüne Yüksek öncelikli Ek Poliçe işlem kartı', 'Hukuk, Risk ve Uyum Direktörüne Yüksek öncelikli Ek Poliçe işlem kartı'),
  ('dosya_yat_degeri', 'Kesin', 'giris_kosulu', 'Operasyon Yöneticisi ve Teknik Yönetici aynı değeri girince', 'Operasyon Müdürü ve Teknik Müdür aynı değeri girince'),
  ('dosya_yat_degeri', 'Kesin', 'otomatik_bildirim', 'Değer limiti aşıyorsa Hukuk ve Uyum Direktörüne Ek Poliçe işlem kartı', 'Değer limiti aşıyorsa Hukuk, Risk ve Uyum Direktörüne Ek Poliçe işlem kartı'),
  ('dosya_yat_degeri', 'Sağlandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü poliçe belgesini kaydedince', 'Hukuk, Risk ve Uyum Direktörü poliçe belgesini kaydedince'),
  ('duyuru_seridi', 'Onaylandı', 'cikis_kosulu', 'BT ve Firma Yönetimi yayımlayınca Yayında', 'Ticari İşler Direktörü yayımlayınca Yayında'),
  ('duzeltici_faaliyet', 'Kapalı', 'giris_kosulu', 'Kalite Kontrolör veya Kalite Müdürü tamamlanma kanıtıyla Etkili sonucunu girince', 'Kalite Uzmanı tamamlanma kanıtıyla Etkili sonucunu girince'),
  ('ek2_degisiklik_talebi', 'İade Edildi', 'cikis_kosulu', 'Kalite Müdürü yeni talep açar', 'Kalite Uzmanı yeni talep açar'),
  ('ek2_degisiklik_talebi', 'Onayda', 'giris_kosulu', 'Kalite Müdürü talebi gönderince', 'Kalite Uzmanı talebi gönderince'),
  ('ek2_degisiklik_talebi', 'Onayda', 'cikis_kosulu', 'Risk ve Kalite Direktörü kararıyla Onaylandı, Reddedildi veya İade Edildi', 'Hukuk, Risk ve Uyum Direktörü kararıyla Onaylandı, Reddedildi veya İade Edildi'),
  ('entegrasyon_anahtari', 'Aktif', 'giris_kosulu', 'Bilgi İşlem Müdürü anahtarı üretince', 'Bilgi İşlem Uzmanı anahtarı üretince'),
  ('entegrasyon_anahtari', 'İptal', 'giris_kosulu', 'Bilgi İşlem Müdürü veya güvenlik tedbiriyle iptal edilince', 'Bilgi İşlem Uzmanı veya güvenlik tedbiriyle iptal edilince'),
  ('entegrasyon_anahtari', 'Süresi Doldu', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne görev', 'Bilgi İşlem Uzmanına görev'),
  ('entegrasyon_kaydi', 'Karantina', 'otomatik_bildirim', 'Hata sorumlusu role (yoksa Bilgi İşlem Müdürüne) Yüksek öncelikli Entegrasyon Uzlaştırma işlem kartı', 'Hata sorumlusu role (yoksa Bilgi İşlem Uzmanına) Yüksek öncelikli Entegrasyon Uzlaştırma işlem kartı'),
  ('entegrasyon_kaydi', 'Uzlaştırıldı', 'giris_kosulu', 'Bilgi İşlem Müdürü, Sistem Yöneticisi veya BT Direktörü karar ve gerekçe girince', 'Bilgi İşlem Uzmanı veya Ticari İşler Direktörü karar ve gerekçe girince'),
  ('entegrasyon_tanimi', 'Askıda', 'cikis_kosulu', 'BT ve Firma Yönetimi Direktörü ölçütün karşılandığını gerekçeyle kaydedince Üretimde', 'Ticari İşler Direktörü ölçütün karşılandığını gerekçeyle kaydedince Üretimde'),
  ('entegrasyon_tanimi', 'Askıda', 'otomatik_bildirim', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü ile Hukuk ve Uyum Direktörüne Yüksek öncelikli Bağlantı Askıya Alındı bildirimi', 'Ticari İşler Direktörü ile Hukuk, Risk ve Uyum Direktörüne Yüksek öncelikli Bağlantı Askıya Alındı bildirimi'),
  ('entegrasyon_tanimi', 'İncelemede', 'otomatik_bildirim', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörüne inceleme görevi', 'Ticari İşler Direktörüne inceleme görevi'),
  ('entegrasyon_tanimi', 'Onayda', 'giris_kosulu', 'Bilgi İşlem Müdürü veya Sistem Yöneticisi tüm tanım alanları ve paylaşım amacıyla entegrasyonu tanımlayınca', 'Bilgi İşlem Uzmanı tüm tanım alanları ve paylaşım amacıyla entegrasyonu tanımlayınca'),
  ('entegrasyon_tanimi', 'Onayda', 'otomatik_bildirim', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü ile Hukuk ve Uyum Direktörü onay zinciri kartı', 'Ticari İşler Direktörü ile Hukuk, Risk ve Uyum Direktörü onay zinciri kartı'),
  ('erisim_inceleme', 'Açık', 'otomatik_bildirim', 'İnceleme makamına Erişim İncelemesi görevi; süre aşımında BT ve Firma Yönetimi Direktörüne bildirim', 'İnceleme makamına Erişim İncelemesi görevi; süre aşımında Ticari İşler Direktörüne bildirim'),
  ('erisim_inceleme', 'Onayda', 'giris_kosulu', 'Bilgi İşlem Müdür Yardımcısı tüm kalemlere öneri yazıp paketi "Onaya Gönder" ile gönderince', 'Bilgi İşlem Uzmanı tüm kalemlere öneri yazıp paketi "Onaya Gönder" ile gönderince'),
  ('erisim_inceleme', 'Onayda', 'cikis_kosulu', 'Bilgi İşlem Müdürü onaylayınca öneriler uygulanır ve Tamamlandı; iade veya retle Açık', 'Ticari İşler Direktörü onaylayınca öneriler uygulanır ve Tamamlandı; iade veya retle Açık'),
  ('erisim_inceleme', 'Onayda', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne onay kartı', 'Ticari İşler Direktörüne onay kartı'),
  ('firma_denetim_plani', 'Planlandı', 'giris_kosulu', 'Firma Yönetimi Müdür Yardımcısı veya Yöneticisi denetimi planlayınca; ertelemede gerekçe ve yeni tarihle aynı durumda kalır', 'Paydaş Yönetimi Uzmanı denetimi planlayınca; ertelemede gerekçe ve yeni tarihle aynı durumda kalır'),
  ('firma_fiyat_duzeltme', 'Onayda', 'cikis_kosulu', 'Muhasebe ve Finans Müdürü onaylayınca veya reddedince', 'Ticari İşler Direktörü onaylayınca veya reddedince'),
  ('firma_fiyat_duzeltme', 'Onayda', 'otomatik_bildirim', 'Muhasebe ve Finans Müdürüne Firma Fiyatı Düzeltme onay kartı', 'Ticari İşler Direktörüne Firma Fiyatı Düzeltme onay kartı'),
  ('firma_fiyat_duzeltme', 'Onaylandı', 'giris_kosulu', 'Muhasebe ve Finans Müdürü onaylayınca; kalem fiyatı güncellenir, eski fiyat saklanır ve teklife yansır', 'Ticari İşler Direktörü onaylayınca; kalem fiyatı güncellenir, eski fiyat saklanır ve teklife yansır'),
  ('firma_fiyat_duzeltme', 'Reddedildi', 'giris_kosulu', 'Muhasebe ve Finans Müdürü gerekçeyle reddedince', 'Ticari İşler Direktörü gerekçeyle reddedince'),
  ('firma_hukuk_gorusu', 'Bekliyor', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü görüş verince Verildi', 'Hukuk, Risk ve Uyum Direktörü görüş verince Verildi'),
  ('firma_hukuk_gorusu', 'Bekliyor', 'otomatik_bildirim', 'Hukuk ve Uyum Direktörüne Firma Hukuk Görüşü kartı', 'Hukuk, Risk ve Uyum Direktörüne Firma Hukuk Görüşü kartı'),
  ('firma_hukuk_gorusu', 'Verildi', 'giris_kosulu', 'Hukuk ve Uyum Direktörü kartı onaylayınca Uygun, reddedince Uygun Görülmedi görüşü yazılır', 'Hukuk, Risk ve Uyum Direktörü kartı onaylayınca Uygun, reddedince Uygun Görülmedi görüşü yazılır'),
  ('firma_karar_onerisi', 'İade Edildi', 'cikis_kosulu', 'Firma Yönetimi Yöneticisi yeni öneri hazırlar', 'Paydaş Yönetimi Uzmanı yeni öneri hazırlar'),
  ('firma_karar_onerisi', 'Onayda', 'giris_kosulu', 'Firma Yönetimi Yöneticisi puanlı karar önerisini "Onaya Gönder" ile gönderince', 'Paydaş Yönetimi Uzmanı puanlı karar önerisini "Onaya Gönder" ile gönderince'),
  ('firma_karar_onerisi', 'Onayda', 'cikis_kosulu', 'Firma Yönetimi Müdürü onaylayınca Onaylandı; retle Reddedildi; iadeyle İade Edildi', 'Strateji ve Paydaş İlişkileri Direktörü onaylayınca Onaylandı; retle Reddedildi; iadeyle İade Edildi'),
  ('firma_karar_onerisi', 'Onayda', 'otomatik_bildirim', 'Firma Yönetimi Müdür Yardımcısına onay kartı', 'Strateji ve Paydaş İlişkileri Direktörüne onay kartı'),
  ('firma_karar_onerisi', 'Onaylandı', 'giris_kosulu', 'Firma Yönetimi Müdürü onayı', 'Strateji ve Paydaş İlişkileri Direktörü onayı'),
  ('firma_karne_itirazi', 'İncelemede', 'cikis_kosulu', 'Firma Yönetimi Müdürü onaylarsa Kabul Edildi; ret veya iade ile Reddedildi', 'Strateji ve Paydaş İlişkileri Direktörü onaylarsa Kabul Edildi; ret veya iade ile Reddedildi'),
  ('firma_karne_itirazi', 'İncelemede', 'otomatik_bildirim', 'Firma Yönetimi Müdürüne 10 iş günü süreli Karne İtirazı kartı', 'Strateji ve Paydaş İlişkileri Direktörüne 10 iş günü süreli Karne İtirazı kartı'),
  ('firma_karne_itirazi', 'Kabul Edildi', 'giris_kosulu', 'Firma Yönetimi Müdürü onaylayınca puan kayıtlardan yeniden hesaplanır', 'Strateji ve Paydaş İlişkileri Direktörü onaylayınca puan kayıtlardan yeniden hesaplanır'),
  ('firma_karne_itirazi', 'Reddedildi', 'giris_kosulu', 'Firma Yönetimi Müdürü gerekçeyle reddedince veya iade edince', 'Strateji ve Paydaş İlişkileri Direktörü gerekçeyle reddedince veya iade edince'),
  ('firma_kimlik_aciklama', 'Onayda', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü onaylayınca veya reddedince', 'Hukuk, Risk ve Uyum Direktörü onaylayınca veya reddedince'),
  ('firma_kimlik_aciklama', 'Onayda', 'otomatik_bildirim', 'Hukuk ve Uyum Direktörüne Yüksek öncelikli Firma Kimliği Açıklama kartı', 'Hukuk, Risk ve Uyum Direktörüne Yüksek öncelikli Firma Kimliği Açıklama kartı'),
  ('firma_kimlik_aciklama', 'Onaylandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü onaylayınca', 'Hukuk, Risk ve Uyum Direktörü onaylayınca'),
  ('firma_kimlik_aciklama', 'Reddedildi', 'giris_kosulu', 'Hukuk ve Uyum Direktörü gerekçeyle reddedince', 'Hukuk, Risk ve Uyum Direktörü gerekçeyle reddedince'),
  ('garanti_sikayet', 'Karar', 'giris_kosulu', 'Teknik Yönetici gerekçeli kararı kapatma seçmeden kaydedince veya iyi niyet kararı onaylanınca', 'Teknik Müdür gerekçeli kararı kapatma seçmeden kaydedince veya iyi niyet kararı onaylanınca'),
  ('garanti_sikayet', 'Karar', 'otomatik_bildirim', 'Garanti kararında Garanti Masrafı görevi; LGM ödediği çekek varsa Hakediş Mahsubu onay kartı Muhasebe ve Finans Müdürü zincirine', 'Garanti kararında Garanti Masrafı görevi; LGM ödediği çekek varsa Hakediş Mahsubu onay kartı Ticari İşler Direktörü zincirine'),
  ('garanti_sikayet_yazisi', 'Onayda', 'giris_kosulu', 'Dosya Sorumlusu veya Müşteri ve Paydaş İlişkileri Müdür Yardımcısı yazıyı hazırlayınca', 'Dosya Sorumlusu veya Müşteri ve Paydaş Gelişim Uzmanı yazıyı hazırlayınca'),
  ('garanti_sikayet_yazisi', 'Onayda', 'cikis_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü onaylarsa Onaylı, reddederse Reddedildi', 'Strateji ve Paydaş İlişkileri Direktörü onaylarsa Onaylı, reddederse Reddedildi'),
  ('garanti_sikayet_yazisi', 'Onayda', 'otomatik_bildirim', 'Müşteri ve Paydaş İlişkileri Müdürüne onay kartı', 'Strateji ve Paydaş İlişkileri Direktörüne onay kartı'),
  ('garanti_sikayet_yazisi', 'Onaylı', 'giris_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü onaylayınca', 'Strateji ve Paydaş İlişkileri Direktörü onaylayınca'),
  ('garanti_sikayet_yazisi', 'Reddedildi', 'giris_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü reddedince', 'Strateji ve Paydaş İlişkileri Direktörü reddedince'),
  ('gecici_onarim', 'Açık', 'cikis_kosulu', 'Kapat işlemiyle Kapalı; Teknik Yönetici en çok 2 kez, toplam 60 güne kadar uzatabilir', 'Kapat işlemiyle Kapalı; Teknik Müdür en çok 2 kez, toplam 60 güne kadar uzatabilir'),
  ('gelen_eposta', 'Gelen Talep', 'is_anlami', 'Kayıtsız gönderenin iletisi Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.', 'Kayıtsız gönderenin iletisi Gelen Talep kaydına bağlandı; yönlendirme Strateji ve Paydaş İlişkileri Direktörlüğünde.'),
  ('gelen_ileti', 'Gelen Talep', 'is_anlami', 'Kayıtsız gönderenin iletisi Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.', 'Kayıtsız gönderenin iletisi Gelen Talep kaydına bağlandı; yönlendirme Strateji ve Paydaş İlişkileri Direktörlüğünde.'),
  ('gelen_talep', 'Yönlendirildi', 'giris_kosulu', 'Konu listesine göre kayıtta veya Müşteri ve Paydaş İlişkileri Müdürlüğünün seçimiyle', 'Konu listesine göre kayıtta veya Strateji ve Paydaş İlişkileri Direktörlüğünün seçimiyle'),
  ('gelen_talep', 'Yönlendirme bekliyor', 'is_anlami', 'Konusu belirsiz veya Diğer olan talep Müşteri ve Paydaş İlişkileri Müdürlüğünde birime yönlendirilmeyi bekliyor.', 'Konusu belirsiz veya Diğer olan talep Strateji ve Paydaş İlişkileri Direktörlüğünde birime yönlendirilmeyi bekliyor.'),
  ('gelen_talep', 'Yönlendirme bekliyor', 'cikis_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürlüğü birim seçince Yönlendirildi', 'Strateji ve Paydaş İlişkileri Direktörlüğü birim seçince Yönlendirildi'),
  ('goc_degisiklik', 'Uygun', 'cikis_kosulu', 'Gerçek göç yapıldıktan sonra Firma Yönetimi Müdürü veya Sistem Yöneticisi uygulandı kaydedince Uygulandı', 'Gerçek göç yapıldıktan sonra Paydaş Yönetimi Uzmanı veya Bilgi İşlem Uzmanı uygulandı kaydedince Uygulandı'),
  ('guvenlik_alarmi', 'Açık', 'otomatik_bildirim', 'Güvenlik Alarmı görevi Bilgi İşlem Müdürüne (önem derecesine göre öncelikli)', 'Güvenlik Alarmı görevi Bilgi İşlem Uzmanına (önem derecesine göre öncelikli)'),
  ('haciz_ihbari', 'Açık', 'giris_kosulu', 'Hukuk ve Uyum Direktörü ihbarname no, tebliğ zamanı ve cevap son gününü girince; firma carisi blokelenir', 'Hukuk, Risk ve Uyum Direktörü ihbarname no, tebliğ zamanı ve cevap son gününü girince; firma carisi blokelenir'),
  ('haciz_ihbari', 'Açık', 'otomatik_bildirim', 'Cari Bloke bildirimi Ticari İşler Direktörüne; Haciz İhbarı Cevabı görevi Hukuk ve Uyum Direktörüne', 'Cari Bloke bildirimi Ticari İşler Direktörüne; Haciz İhbarı Cevabı görevi Hukuk, Risk ve Uyum Direktörüne'),
  ('haciz_ihbari', 'Cevaplandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü cevabı yazınca; istenirse ve başka açık ihbar yoksa cari bloke kalkar', 'Hukuk, Risk ve Uyum Direktörü cevabı yazınca; istenirse ve başka açık ihbar yoksa cari bloke kalkar'),
  ('hakedis', 'Doğrulama Bekliyor', 'cikis_kosulu', 'Saha Sorumlusu (yoksa Dosya Sorumlusu) doğrularsa Doğrulandı, reddederse Reddedildi', 'Saha Koordinatörü (yoksa Dosya Sorumlusu) doğrularsa Doğrulandı, reddederse Reddedildi'),
  ('hakedis', 'Doğrulandı', 'giris_kosulu', 'Saha Sorumlusu veya Dosya Sorumlusu doğrulayınca; ödeme talimatı reddedilince veya kısmi ödemede kalan tutar için geri döner', 'Saha Koordinatörü veya Dosya Sorumlusu doğrulayınca; ödeme talimatı reddedilince veya kısmi ödemede kalan tutar için geri döner'),
  ('hakedis', 'Ödeme Talimatında', 'otomatik_bildirim', 'Firma Ödeme Talimatı onay kartı Muhasebe ve Finans Müdürü ve Ticari İşler Direktörü zincirine', 'Firma Ödeme Talimatı onay kartı Ticari İşler Direktörüne'),
  ('hakedis', 'Reddedildi', 'giris_kosulu', 'Saha Sorumlusu veya Dosya Sorumlusu doğrulamada reddedince', 'Saha Koordinatörü veya Dosya Sorumlusu doğrulamada reddedince'),
  ('hakedis_mahsubu', 'Onayda', 'otomatik_bildirim', 'Hakediş Mahsubu onay kartı Muhasebe ve Finans Müdürü ile tutara göre son makama', 'Hakediş Mahsubu onay kartı Ticari İşler Direktörü ile tutara göre son makama'),
  ('hesap_birlestirme', 'Ana Kayda Bağlandı', 'giris_kosulu', 'İnsan Kaynakları Müdürü ana hesabı seçip gerekçeyle birleştirince', 'İnsan Kaynakları Uzmanı ana hesabı seçip gerekçeyle birleştirince'),
  ('hesap_birlestirme', 'Geri Alındı', 'giris_kosulu', 'İnsan Kaynakları Müdürü birleştirmeyi geri alınca', 'İnsan Kaynakları Uzmanı birleştirmeyi geri alınca'),
  ('hesap_kurtarma', 'Teyit Bekliyor', 'otomatik_bildirim', 'Hesap Kurtarma onay kartı teyit makamına: iç kullanıcıda birim müdürü, firma/tedarikçi/tesiste Sicil Sorumlusu, kurumsal müşteri/sigorta/brokerde Müşteri ve Paydaş İlişkileri Müdür Yardımcısı (dış teyit 8 saat)', 'Hesap Kurtarma onay kartı teyit makamına: iç kullanıcıda birim müdürü, firma/tedarikçi/tesiste Paydaş Yönetimi Uzmanı, kurumsal müşteri/sigorta/brokerde Müşteri ve Paydaş Gelişim Uzmanı (dış teyit 8 saat)'),
  ('hizmet_hesabi', 'Onayda', 'cikis_kosulu', 'Kaydedenden farklı Bilgi İşlem Müdürü veya Bilgi Teknolojileri ve Firma Yönetimi Direktörü onaylayınca Aktif', 'Kaydedenden farklı Ticari İşler Direktörü onaylayınca Aktif'),
  ('hizmet_hesabi', 'Onayda', 'otomatik_bildirim', 'Hizmet Hesabı Onayı görevi Bilgi İşlem Müdürüne', 'Hizmet Hesabı Onayı görevi Ticari İşler Direktörüne'),
  ('hukuk_karari', 'Görüşte', 'giris_kosulu', 'Hukuk ve Uyum Direktörü, Ticari İşler Direktörü veya Muhasebe ve Finans Müdürü öneri girince ya da vadesi geçen alacakta sistem Alacak Yolu önerisi açınca', 'Hukuk, Risk ve Uyum Direktörü, Ticari İşler Direktörü veya Muhasebe ve Finans Uzmanı öneri girince ya da vadesi geçen alacakta sistem Alacak Yolu önerisi açınca'),
  ('hukuk_karari', 'Görüşte', 'otomatik_bildirim', 'Hukuk Kararı onay kartı Hukuk ve Uyum Direktörü, Genel Müdür Yardımcısı ve CEO zincirine', 'Hukuk Kararı onay kartı Hukuk, Risk ve Uyum Direktörü, Genel Müdür Yardımcısı ve CEO zincirine'),
  ('ic_denetim', 'Açık', 'giris_kosulu', 'İç Denetçi veya İç Denetim Müdürü süreç, kapsam ve çıkar çatışması beyanıyla denetim açınca; rapor reddedilir veya iade edilirse geri döner', 'Risk Uzmanı süreç, kapsam ve çıkar çatışması beyanıyla denetim açınca; rapor reddedilir veya iade edilirse geri döner'),
  ('ic_denetim', 'Raporda', 'otomatik_bildirim', 'İç Denetim Raporu onay kartı İç Denetim Müdürü ve CEO''ya; Müdür yürüttüyse veya yoksa doğrudan CEO''ya', 'İç Denetim Raporu onay kartı denetimi yürütmeyen Risk Uzmanı ve CEO''ya; başka Risk Uzmanı yoksa veya denetim vekâleten yürütüldüyse doğrudan CEO''ya'),
  ('ic_denetim_plani', 'CEO Onayında', 'giris_kosulu', 'İç Denetim Müdürü yıllık planı süreçlerle gönderince; reddedilen veya iade edilen plan yeniden gönderilince', 'Risk Uzmanı yıllık planı süreçlerle gönderince; reddedilen veya iade edilen plan yeniden gönderilince'),
  ('ic_denetim_plani', 'İade Edildi', 'cikis_kosulu', 'İç Denetim Müdürü planı yeniden gönderince CEO Onayında', 'Risk Uzmanı planı yeniden gönderince CEO Onayında'),
  ('ic_denetim_plani', 'İade Edildi', 'otomatik_bildirim', 'İç Denetim Müdürüne İade Edildi bildirimi', 'Risk Uzmanına İade Edildi bildirimi'),
  ('ic_denetim_plani', 'Reddedildi', 'cikis_kosulu', 'İç Denetim Müdürü aynı yıl için planı yeniden gönderirse CEO Onayında', 'Risk Uzmanı aynı yıl için planı yeniden gönderirse CEO Onayında'),
  ('ic_denetim_plani', 'Reddedildi', 'otomatik_bildirim', 'İç Denetim Müdürüne Reddedildi bildirimi', 'Risk Uzmanına Reddedildi bildirimi'),
  ('idari_butce', 'İade Edildi', 'cikis_kosulu', 'İdari İşler Müdürü yeniden gönderince TİD Onayında', 'İdari İşler Uzmanı yeniden gönderince TİD Onayında'),
  ('idari_butce', 'İade Edildi', 'otomatik_bildirim', 'İdari İşler Müdürüne iade bildirimi', 'İdari İşler Uzmanına iade bildirimi'),
  ('idari_butce', 'Taslak', 'giris_kosulu', 'İdari İşler Müdürü yıllık bütçe kalemlerini girince', 'İdari İşler Uzmanı yıllık bütçe kalemlerini girince'),
  ('idari_butce', 'TİD Onayında', 'giris_kosulu', 'İdari İşler Müdürü taslak veya iade edilen bütçeyi gönderince', 'İdari İşler Uzmanı taslak veya iade edilen bütçeyi gönderince'),
  ('idari_talep', 'İdari İşlerde', 'is_anlami', 'Onaylı ihtiyaç İdari İşler Sorumlusunda; teknik şart ve fiyat kartları hazırlanıyor.', 'Onaylı ihtiyaç İdari İşler Uzmanında; teknik şart ve fiyat kartları hazırlanıyor.'),
  ('idari_talep', 'İdari İşlerde', 'cikis_kosulu', 'İdari İşler Sorumlusu teknik şart, miktar ve fiyat kartlarını girince Müdürde', 'İdari İşler Uzmanı teknik şart, miktar ve fiyat kartlarını girince Müdürde'),
  ('idari_talep', 'İdari İşlerde', 'otomatik_bildirim', 'İdari Talep Hazırlığı görevi İdari İşler Sorumlusuna (8 saat)', 'İdari Talep Hazırlığı görevi İdari İşler Uzmanına (8 saat)'),
  ('idari_talep', 'Müdürde', 'is_anlami', 'Talep siparişe dönüştürülmek üzere İdari İşler Müdüründe.', 'Talep siparişe dönüştürülmek üzere İdari İşler Uzmanında.'),
  ('idari_talep', 'Müdürde', 'giris_kosulu', 'İdari İşler Sorumlusu teknik şart, miktar ve fiyat kartlarını girince', 'İdari İşler Uzmanı teknik şart, miktar ve fiyat kartlarını girince'),
  ('idari_talep', 'Sipariş Onayında', 'giris_kosulu', 'İdari İşler Müdürü fiyat kartını seçip siparişi sunduğunda (BT alımında şartname, 30 günlük bölünme kontrolü)', 'İdari İşler Uzmanı fiyat kartını seçip siparişi sunduğunda (BT alımında şartname, 30 günlük bölünme kontrolü)'),
  ('idari_talep', 'Sipariş Onaylandı', 'cikis_kosulu', 'İdari İşler Sorumlusu irsaliye ve fatura bilgisiyle teslimi kaydedince Teslim Alındı', 'İdari İşler Uzmanı irsaliye ve fatura bilgisiyle teslimi kaydedince Teslim Alındı'),
  ('idari_talep', 'Teslim Alındı', 'otomatik_bildirim', 'Fatura farkı varsa İdari İşler Müdürüne İdari Sipariş Fatura Farkı bildirimi', 'Fatura farkı varsa İdari İşler Uzmanına İdari Sipariş Fatura Farkı bildirimi'),
  ('idari_tedarikci', 'Aktif', 'giris_kosulu', 'İdari İşler Sorumlusu veya Müdürü tedarikçi kaydını girince varsayılan', 'İdari İşler Uzmanı tedarikçi kaydını girince varsayılan'),
  ('ilgili_kisi_basvurusu', 'İncelemede', 'giris_kosulu', 'Hukuk ve Uyum Uzmanı başvuruyu kaydedince; Hukuk ve Uyum Direktörü kararı reddederse geri döner', 'Hukuk ve Uyum Uzmanı başvuruyu kaydedince; Hukuk, Risk ve Uyum Direktörü kararı reddederse geri döner'),
  ('ilgili_kisi_basvurusu', 'Onayda', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü onaylarsa Onaylandı; reddederse İncelemede', 'Hukuk, Risk ve Uyum Direktörü onaylarsa Onaylandı; reddederse İncelemede'),
  ('ilgili_kisi_basvurusu', 'Onayda', 'otomatik_bildirim', 'KVKK Başvuru Kararı onay kartı Hukuk ve Uyum Direktörüne', 'KVKK Başvuru Kararı onay kartı Hukuk, Risk ve Uyum Direktörüne'),
  ('ilgili_kisi_basvurusu', 'Onaylandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü kararı onaylayınca (hazırlayan ile onaylayan farklı)', 'Hukuk, Risk ve Uyum Direktörü kararı onaylayınca (hazırlayan ile onaylayan farklı)'),
  ('imha_kalemi', 'İmha Edildi', 'giris_kosulu', 'İmha listesi Hukuk ve Uyum Direktörünce onaylanınca', 'İmha listesi Hukuk, Risk ve Uyum Direktörünce onaylanınca'),
  ('imha_listesi', 'Onayda', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü onaylarsa Uygulandı, reddederse Reddedildi (hazırlayan onaylayamaz)', 'Hukuk, Risk ve Uyum Direktörü onaylarsa Uygulandı, reddederse Reddedildi (hazırlayan onaylayamaz)'),
  ('imha_listesi', 'Onayda', 'otomatik_bildirim', 'İmha Onayı kartı Hukuk ve Uyum Direktörüne', 'İmha Onayı kartı Hukuk, Risk ve Uyum Direktörüne'),
  ('imha_listesi', 'Reddedildi', 'giris_kosulu', 'Hukuk ve Uyum Direktörü gerekçeyle reddedince', 'Hukuk, Risk ve Uyum Direktörü gerekçeyle reddedince'),
  ('imha_listesi', 'Uygulandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü onaylayınca listedeki kalemler imha edilir', 'Hukuk, Risk ve Uyum Direktörü onaylayınca listedeki kalemler imha edilir'),
  ('is_emri', 'İptal', 'otomatik_bildirim', 'Firma Değiştir görevi Dosya Sorumlusuna; firma bıraktıysa rücu ve mahsup bildirimi Muhasebe ve Finans Müdürüne', 'Firma Değiştir görevi Dosya Sorumlusuna; firma bıraktıysa rücu ve mahsup bildirimi Muhasebe ve Finans Uzmanına'),
  ('istifa_bildirimi', 'Açık', 'otomatik_bildirim', 'İnsan Kaynakları Sorumlusuna İstifa Bildirimi görevi', 'İnsan Kaynakları Uzmanına İstifa Bildirimi görevi'),
  ('izin_talebi', 'Birim Amirinde', 'cikis_kosulu', 'Birim amiri Onaya Gönder derse İK Kontrolünde; İnsan Kaynakları Sorumlusu tanımlı değilse amir onaylarsa Onaylandı, reddederse Reddedildi', 'Birim amiri Onaya Gönder derse İK Kontrolünde; İnsan Kaynakları Uzmanı tanımlı değilse Ticari İşler Direktörü onaylarsa Onaylandı, reddederse Reddedildi'),
  ('izin_talebi', 'İK Kontrolünde', 'cikis_kosulu', 'İnsan Kaynakları Sorumlusu onaylarsa Onaylandı, reddederse Reddedildi', 'İnsan Kaynakları Uzmanı kontrol edip onaya gönderince Ticari İşler Direktörü onaylarsa Onaylandı, reddederse Reddedildi'),
  ('izin_talebi', 'İK Kontrolünde', 'otomatik_bildirim', 'İzin Talebi onay kartı İnsan Kaynakları Sorumlusuna', 'İzin Talebi onay kartı İnsan Kaynakları Uzmanına (kontrol) ve Ticari İşler Direktörüne (onay)'),
  ('kalite_plani', 'Onay Bekliyor', 'cikis_kosulu', 'Teknik Yönetici (A sınıfında Teknik Müdür) onaylarsa Onaylı, reddederse Reddedildi', 'Teknik Müdür onaylarsa Onaylı, reddederse Reddedildi'),
  ('kalite_plani', 'Onay Bekliyor', 'otomatik_bildirim', 'Kalite Planı onay kartı Teknik Yöneticiye, A sınıfında Teknik Müdüre', 'Kalite Planı onay kartı Teknik Müdüre'),
  ('kapsam_cetveli', 'Onayda', 'cikis_kosulu', 'Teknik Yönetici onaylarsa Onaylı; red veya iadede durum değişmez', 'Teknik Müdür onaylarsa Onaylı; red veya iadede durum değişmez'),
  ('kapsam_cetveli', 'Onayda', 'otomatik_bildirim', 'Kapsam Cetveli onay kartı Teknik Yöneticiye', 'Kapsam Cetveli onay kartı Teknik Müdüre'),
  ('kapsam_cetveli', 'Onaylı', 'giris_kosulu', 'Teknik Yönetici onaylayınca; aynı dosyadaki önceki onaylı sürüm Yerine Geçti olur', 'Teknik Müdür onaylayınca; aynı dosyadaki önceki onaylı sürüm Yerine Geçti olur'),
  ('kapsamli_kok_neden', 'İade Edildi', 'cikis_kosulu', 'Kalite Müdürü düzeltip yeniden gönderince Onayda', 'Kalite Uzmanı düzeltip yeniden gönderince Onayda'),
  ('kapsamli_kok_neden', 'Onayda', 'giris_kosulu', 'Kalite Müdürü öneriyi gönderince veya iade sonrası yeniden gönderince', 'Kalite Uzmanı öneriyi gönderince veya iade sonrası yeniden gönderince'),
  ('kapsamli_kok_neden', 'Onayda', 'cikis_kosulu', 'Risk ve Kalite Direktörü Kararı Kaydet ile Karar Verildi; iade ile İade Edildi', 'Hukuk, Risk ve Uyum Direktörü Kararı Kaydet ile Karar Verildi; iade ile İade Edildi'),
  ('kesinti', 'Onayda', 'otomatik_bildirim', 'Platform Dışı İşlem İstisnası iş kartı; Bilgi Teknolojileri ve Firma Yönetimi Direktörüne Yeni İş bildirimi', 'Platform Dışı İşlem İstisnası iş kartı; Ticari İşler Direktörüne Yeni İş bildirimi'),
  ('kir_cam_erisim', 'Aktif', 'giris_kosulu', 'Bilgi İşlem Müdürü (talep eden Müdürse Direktör) onaylayınca; kişisel veride veri sahibi onayı kaydı zorunlu', 'Ticari İşler Direktörü (talep eden Ticari İşler Direktörüyse Genel Müdür Yardımcısı) onaylayınca; kişisel veride veri sahibi onayı kaydı zorunlu'),
  ('kir_cam_erisim', 'Aktif', 'otomatik_bildirim', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörüne Kritik Acil Erişim Kullanılıyor bildirimi', 'Ticari İşler Direktörüne Kritik Acil Erişim Kullanılıyor bildirimi'),
  ('kir_cam_erisim', 'Talep', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne (talep eden Müdürse Bilgi Teknolojileri ve Firma Yönetimi Direktörüne) Kritik Acil Erişim Talebi bildirimi', 'Ticari İşler Direktörüne (talep eden Ticari İşler Direktörüyse Genel Müdür Yardımcısına) Kritik Acil Erişim Talebi bildirimi'),
  ('kurtarma_ek1', 'Onayda', 'cikis_kosulu', 'Operasyon Yöneticisi kararıyla', 'Operasyon Müdürü kararıyla'),
  ('kurtarma_ek1', 'Onaylandı', 'giris_kosulu', 'Operasyon Yöneticisi onaylayınca', 'Operasyon Müdürü onaylayınca'),
  ('kurtarma_saglayici_faturasi', 'Kontrolde', 'cikis_kosulu', 'Muhasebe ve Finans Müdürü ödemeyi banka referansıyla kaydedince Ödendi; fatura reddedilince Reddedildi', 'Muhasebe ve Finans Uzmanı ödemeyi banka referansıyla kaydedince Ödendi; fatura reddedilince Reddedildi'),
  ('kurtarma_saglayici_faturasi', 'Ödendi', 'giris_kosulu', 'Muhasebe ve Finans Müdürü ödemeyi banka referansıyla kaydedince; LGM kurtarma fiyatıyla mahsup kaydı tutulur', 'Muhasebe ve Finans Uzmanı ödemeyi banka referansıyla kaydedince; LGM kurtarma fiyatıyla mahsup kaydı tutulur'),
  ('kurum_bilgi_talebi', 'İşlendi', 'giris_kosulu', 'Sicil Sorumlusu Onayla; yeni değer kuruluş kaydına yazılır', 'Paydaş Yönetimi Uzmanı Onayla; yeni değer kuruluş kaydına yazılır'),
  ('kurum_bilgi_talebi', 'Reddedildi', 'giris_kosulu', 'Sicil Sorumlusu Reddet veya Gerekçeyle İade Et (gerekçe zorunlu)', 'Paydaş Yönetimi Uzmanı Reddet veya Gerekçeyle İade Et (gerekçe zorunlu)'),
  ('kurum_bilgi_talebi', 'Teyit Bekliyor', 'cikis_kosulu', 'Sicil Sorumlusu Onayla ile İşlendi; Reddet veya Gerekçeyle İade Et ile Reddedildi', 'Paydaş Yönetimi Uzmanı Onayla ile İşlendi; Reddet veya Gerekçeyle İade Et ile Reddedildi'),
  ('kurum_bilgi_talebi', 'Teyit Bekliyor', 'otomatik_bildirim', 'Kurum Bilgi Değişikliği iş kartı; Sicil Sorumlusuna Yeni İş bildirimi', 'Kurum Bilgi Değişikliği iş kartı; Paydaş Yönetimi Uzmanına Yeni İş bildirimi'),
  ('kurum_kabul_itirazi', 'İncelemede', 'otomatik_bildirim', 'Firma Kabul İtirazı iş kartı; Bilgi Teknolojileri ve Firma Yönetimi Direktörüne Yeni İş bildirimi', 'Firma Kabul İtirazı iş kartı; Genel Müdür Yardımcısına Yeni İş bildirimi'),
  ('kurum_kullanici_talebi', 'Teyit Bekliyor', 'otomatik_bildirim', 'Kurum Kullanıcı Teyidi iş kartı; tedarikçide Tedarik Yönetimi Müdürüne, tesiste Firma Yönetimi Müdürüne, diğerlerinde Sicil Sorumlusuna Yeni İş bildirimi', 'Kurum Kullanıcı Teyidi iş kartı; tedarikçide Tedarik Uzmanına, tesiste ve diğerlerinde Paydaş Yönetimi Uzmanına Yeni İş bildirimi'),
  ('kurum_talebi', 'Yeni', 'cikis_kosulu', 'Firma Yönetimi Müdürü birime yönlendirince Yönlendirildi; doğrudan sonuç girilince Davet Edildi veya Kapatıldı', 'Paydaş Yönetimi Uzmanı birime yönlendirince Yönlendirildi; doğrudan sonuç girilince Davet Edildi veya Kapatıldı'),
  ('kurum_talebi', 'Yeni', 'otomatik_bildirim', 'Firma Yönetimi Müdürüne 1 iş günü süreli görev; Bilgi Teknolojileri ve Firma Yönetimi Direktörüne Yeni Kurumsal İletişim Talebi bildirimi', 'Paydaş Yönetimi Uzmanına 1 iş günü süreli görev; Strateji ve Paydaş İlişkileri Direktörüne Yeni Kurumsal İletişim Talebi bildirimi'),
  ('kurum_talebi', 'Yönlendirildi', 'giris_kosulu', 'Firma Yönetimi Müdürü LGM iç rolünü seçerek yönlendirince', 'Paydaş Yönetimi Uzmanı LGM iç rolünü seçerek yönlendirince'),
  ('kurumsal_ek2', 'Onay Bekliyor', 'giris_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü yeni Ek-2 sürümünü kaydedince (bekleyen sürüm yoksa ve kurum yetkilisinin cep telefonu kayıtlıysa)', 'Müşteri ve Paydaş Gelişim Uzmanı yeni Ek-2 sürümünü kaydedince (bekleyen sürüm yoksa ve kurum yetkilisinin cep telefonu kayıtlıysa)'),
  ('kurumsal_ek2', 'Reddedildi', 'otomatik_bildirim', 'Kaydeden Müşteri ve Paydaş İlişkileri Müdürüne sürüm kararı bildirimi', 'Kaydeden Müşteri ve Paydaş Gelişim Uzmanına sürüm kararı bildirimi'),
  ('kurumsal_ek2', 'Yürürlükte', 'otomatik_bildirim', 'Kaydeden Müşteri ve Paydaş İlişkileri Müdürüne sürüm kararı bildirimi', 'Kaydeden Müşteri ve Paydaş Gelişim Uzmanına sürüm kararı bildirimi'),
  ('mobil_cihaz', 'Kayıp', 'otomatik_bildirim', 'Veri İhlali Şüphesi iş kartı; Hukuk ve Uyum Direktörüne Kritik bildirim', 'Veri İhlali Şüphesi iş kartı; Hukuk, Risk ve Uyum Direktörüne Kritik bildirim'),
  ('musteri_faturasi', 'İç Onayda', 'otomatik_bildirim', 'Proforma iş kartı; Muhasebe ve Finans Müdürüne (tutara göre zincir) Yeni İş bildirimi', 'Proforma iş kartı; Ticari İşler Direktörüne (tutara göre zincir) Yeni İş bildirimi'),
  ('nihai_kapanis_ozeti', 'İade', 'giris_kosulu', 'Operasyon Yöneticisi veya Operasyon Müdür Yardımcısı Reddet ya da Gerekçeyle İade Et (gerekçe zorunlu)', 'Operasyon Müdürü Reddet ya da Gerekçeyle İade Et (gerekçe zorunlu)'),
  ('nihai_kapanis_ozeti', 'Onayda', 'cikis_kosulu', 'Operasyon Müdür Yardımcısı Onayla ile Onaylandı; herhangi kademede Reddet veya Gerekçeyle İade Et ile İade', 'Operasyon Müdürü Onayla ile Onaylandı; herhangi kademede Reddet veya Gerekçeyle İade Et ile İade'),
  ('nihai_kapanis_ozeti', 'Onayda', 'otomatik_bildirim', 'Nihai Kapanış Özeti iş kartı; Operasyon Yöneticisine Yeni İş bildirimi', 'Nihai Kapanış Özeti iş kartı; Operasyon Müdürüne Yeni İş bildirimi'),
  ('nihai_kapanis_ozeti', 'Onaylandı', 'giris_kosulu', 'Operasyon Müdür Yardımcısı Onayla; sigorta hasar dosyalı dosyada BLD-77 kapanış e-postası hazırlanır, diğerlerinde özet belgesi üretilir', 'Operasyon Müdürü Onayla; sigorta hasar dosyalı dosyada BLD-77 kapanış e-postası hazırlanır, diğerlerinde özet belgesi üretilir'),
  ('odeme_listesi', 'Onayda', 'otomatik_bildirim', 'Ödeme Listesi iş kartı; Muhasebe ve Finans Müdür Yardımcısına Yeni İş bildirimi', 'Ödeme Listesi iş kartı; Ticari İşler Direktörüne Yeni İş bildirimi'),
  ('odeme_talebi', 'İç Onayda', 'otomatik_bildirim', 'Ödeme Talebi iş kartı; Muhasebe ve Finans Müdürüne (tutara göre zincir) Yeni İş bildirimi', 'Ödeme Talebi iş kartı; Ticari İşler Direktörüne (tutara göre zincir) Yeni İş bildirimi'),
  ('odeme_talimati', 'İç Onayda', 'otomatik_bildirim', 'Firma Ödeme Talimatı iş kartı; Muhasebe ve Finans Müdürüne Yeni İş bildirimi (teknik kabulü veren onaylayamaz)', 'Firma Ödeme Talimatı iş kartı; Ticari İşler Direktörüne Yeni İş bildirimi (teknik kabulü veren onaylayamaz)'),
  ('ofis_sozlesmesi', 'Feshedildi', 'otomatik_bildirim', 'Öneren İdari İşler Müdürüne Onaylandı bildirimi (iş kartı, e-posta)', 'Öneren İdari İşler Uzmanına Onaylandı bildirimi (iş kartı, e-posta)'),
  ('ofis_sozlesmesi', 'Fesih Önerildi', 'giris_kosulu', 'İdari İşler Müdürü gerekçeli fesih önerisi girince', 'İdari İşler Uzmanı gerekçeli fesih önerisi girince'),
  ('ofis_sozlesmesi', 'Yenileme Önerildi', 'giris_kosulu', 'İdari İşler Müdürü gerekçeli yenileme önerisi girince', 'İdari İşler Uzmanı gerekçeli yenileme önerisi girince'),
  ('ofis_sozlesmesi', 'Yenilendi', 'otomatik_bildirim', 'Öneren İdari İşler Müdürüne Onaylandı bildirimi (iş kartı, e-posta)', 'Öneren İdari İşler Uzmanına Onaylandı bildirimi (iş kartı, e-posta)'),
  ('ofis_sozlesmesi', 'Yürürlükte', 'giris_kosulu', 'İdari İşler Müdürü sözleşmeyi kaydedince veya öneri reddedilip iade edilince', 'İdari İşler Uzmanı sözleşmeyi kaydedince veya öneri reddedilip iade edilince'),
  ('ofis_sozlesmesi', 'Yürürlükte', 'cikis_kosulu', 'İdari İşler Müdürü gerekçeli öneriyle Yenileme Önerildi ya da Fesih Önerildi', 'İdari İşler Uzmanı gerekçeli öneriyle Yenileme Önerildi ya da Fesih Önerildi'),
  ('olay_kaydi', 'Açık', 'otomatik_bildirim', 'Olay türüne göre ilk müdahale ve olay yöneticisine Kritik SMS, bilgilendirilecek rollere Yüksek bildirim; benzer alan adında Bilgi İşlem Müdürü, Sistem Yöneticisi ve Hukuk ve Uyum Direktörüne bildirim', 'Olay türüne göre ilk müdahale ve olay yöneticisine Kritik SMS, bilgilendirilecek rollere Yüksek bildirim; benzer alan adında Bilgi İşlem Uzmanı ve Hukuk, Risk ve Uyum Direktörüne bildirim'),
  ('on_bilgilendirme_cayma_kaydi', 'Ödeme Bekliyor', 'cikis_kosulu', 'Muhasebe ve Finans Müdürü iade ödemesini kaydedince Ödendi', 'Muhasebe ve Finans Uzmanı iade ödemesini kaydedince Ödendi'),
  ('on_bilgilendirme_cayma_kaydi', 'Ödeme Bekliyor', 'otomatik_bildirim', 'Muhasebe ve Finans Müdürüne Yüksek öncelikli Cayma İade Ödemesi işi', 'Muhasebe ve Finans Uzmanına Yüksek öncelikli Cayma İade Ödemesi işi'),
  ('on_bilgilendirme_cayma_kaydi', 'Ödendi', 'giris_kosulu', 'Muhasebe ve Finans Müdürü iade ödemesini kaydedince', 'Muhasebe ve Finans Uzmanı iade ödemesini kaydedince'),
  ('oncelik_talebi', 'Bekliyor', 'otomatik_bildirim', 'Öncelik Düşürme iş kartı; ilk kademede Operasyon Yöneticisi ve Teknik Yöneticiye Yeni İş bildirimi', 'Öncelik Düşürme iş kartı; ilk kademede Operasyon Müdürü ve Teknik Müdüre Yeni İş bildirimi'),
  ('personel_ayrilisi', 'Kapandı', 'otomatik_bildirim', 'İnsan Kaynakları Sorumlusuna 10 gün süreli SGK İşten Ayrılış Bildirgesi işi', 'İnsan Kaynakları Uzmanına 10 gün süreli SGK İşten Ayrılış Bildirgesi işi'),
  ('personel_karne_donem', 'Açık', 'cikis_kosulu', 'İnsan Kaynakları Sorumlusu geçmiş dönemi kapatınca Kapalı', 'İnsan Kaynakları Uzmanı geçmiş dönemi kapatınca Kapalı'),
  ('personel_karne_donem', 'Kapalı', 'giris_kosulu', 'İnsan Kaynakları Sorumlusu geçmiş dönemi kapatınca sistem puanı ve nihai puan hesaplanır', 'İnsan Kaynakları Uzmanı geçmiş dönemi kapatınca sistem puanı ve nihai puan hesaplanır'),
  ('rol_atamasi', 'Aktif', 'giris_kosulu', 'Sistem Yöneticisi onaylı erişim talebini uygular, kilit rol ataması CEO onayıyla yapılır veya geçici vekil atanır', 'Bilgi İşlem Uzmanı onaylı erişim talebini uygular, kilit rol ataması CEO onayıyla yapılır veya geçici vekil atanır'),
  ('rol_tanimi_talebi', 'Onay Bekliyor', 'giris_kosulu', 'Sistem Yöneticisi veya Bilgi İşlem Müdürü rolün iş amacını, sahip rolünü ve gözden geçirme dönemini hazırlayınca', 'Bilgi İşlem Uzmanı rolün iş amacını, sahip rolünü ve gözden geçirme dönemini hazırlayınca'),
  ('sapma_kaydi', 'Açık', 'giris_kosulu', 'Saha Sorumlusu, Teknik Uzman veya Kalite Kontrolör sapmayı tür, açıklama ve kararla kaydeder; düzeltmede hedef tarih zorunlu', 'Saha Koordinatörü, Teknik Uzman veya Kalite Uzmanı sapmayı tür, açıklama ve kararla kaydeder; düzeltmede hedef tarih zorunlu'),
  ('sapma_kaydi', 'Açık', 'otomatik_bildirim', 'Dosya Sorumlusuna Sapma Kaydı görevi; İşi Durdur kararında iş durdurma bildirimi; zarf genişlemesinde Operasyon Yöneticisine Ek İş İş Emri Gerekli görevi', 'Dosya Sorumlusuna Sapma Kaydı görevi; İşi Durdur kararında iş durdurma bildirimi; zarf genişlemesinde Operasyon Müdürüne Ek İş İş Emri Gerekli görevi'),
  ('sapma_kaydi', 'Kapalı', 'giris_kosulu', 'Kaydeden dışındaki Saha Sorumlusu, Teknik Uzman, Kalite Kontrolör veya Dosya Sorumlusu kapanış kanıtını yükler', 'Kaydeden dışındaki Saha Koordinatörü, Teknik Uzman, Kalite Uzmanı veya Dosya Sorumlusu kapanış kanıtını yükler'),
  ('sigorta_denetim_talebi', 'Hukuk Görüşünde', 'otomatik_bildirim', 'Hukuk ve Uyum Direktörüne görev', 'Hukuk, Risk ve Uyum Direktörüne görev'),
  ('sigorta_panel_basvurusu', 'Hazırlanıyor', 'giris_kosulu', 'Strateji ve Kurumsal Gelişim Direktörü başvuruyu açınca', 'Strateji ve Paydaş İlişkileri Direktörü başvuruyu açınca'),
  ('sigorta_performans_raporu', 'Hazırlanıyor', 'otomatik_bildirim', 'Müşteri ve Paydaş İlişkileri Müdürüne 5. iş günü 12:00 son süreli görev', 'Müşteri ve Paydaş Gelişim Uzmanına 5. iş günü 12:00 son süreli görev'),
  ('sigorta_performans_raporu', 'Onayda', 'otomatik_bildirim', 'Strateji ve Kurumsal Gelişim Direktörüne onay kartı', 'Strateji ve Paydaş İlişkileri Direktörüne onay kartı'),
  ('sigorta_performans_raporu', 'Onaylandı', 'giris_kosulu', 'Strateji ve Kurumsal Gelişim Direktörü onaylayınca', 'Strateji ve Paydaş İlişkileri Direktörü onaylayınca'),
  ('sigorta_performans_raporu', 'Veri Bekleniyor', 'otomatik_bildirim', 'Müşteri ve Paydaş İlişkileri Müdür Yardımcısına 3. iş günü 12:00 son süreli görev', 'Müşteri ve Paydaş Gelişim Uzmanına 3. iş günü 12:00 son süreli görev'),
  ('sigorta_sirketi', 'Aktif', 'giris_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü kaydı TSB kodu ve MERSİS unvan teyidiyle girer veya günceller; varsayılan Aktif', 'Müşteri ve Paydaş Gelişim Uzmanı kaydı TSB kodu ve MERSİS unvan teyidiyle girer veya günceller; varsayılan Aktif'),
  ('sozlesme_kaydi', 'Taslak', 'giris_kosulu', 'Sicil Sorumlusu veya Firma Yönetimi sözleşme türü ve yürürlük tarihiyle kaydı açar', 'Paydaş Yönetimi Uzmanı sözleşme türü ve yürürlük tarihiyle kaydı açar'),
  ('talep', 'Acil Eskalasyon', 'otomatik_bildirim', 'Kritik öncelikte Operasyon Yöneticisine Kritik Öncelik Teyidi onayı ve Operasyon Müdürüne acil ihbar bildirimi (SMS dahil)', 'Kritik öncelikte Operasyon Müdürüne Kritik Öncelik Teyidi onayı ve acil ihbar bildirimi (SMS dahil)'),
  ('tedarik_siparisi', 'Onay Bekliyor', 'giris_kosulu', 'Tedarik Sorumlusu onaylı ve aktif tedarikçiye, kalem, teslim, kabul ölçütü ve seçim gerekçesiyle siparişi hazırlar', 'Tedarik Uzmanı onaylı ve aktif tedarikçiye, kalem, teslim, kabul ölçütü ve seçim gerekçesiyle siparişi hazırlar'),
  ('tedarikci_teklif_talebi', 'Yanıt Bekliyor', 'giris_kosulu', 'Tedarik Sorumlusu tedarikçi, son zaman ve kalemlerle teklif talebi açar', 'Tedarik Uzmanı tedarikçi, son zaman ve kalemlerle teklif talebi açar'),
  ('teknik_cizim', 'Onayda', 'cikis_kosulu', 'Teknik Yönetici onaylarsa Onaylı, iade ederse Taslak', 'Teknik Müdür onaylarsa Onaylı, iade ederse Taslak'),
  ('teknik_cizim', 'Onayda', 'otomatik_bildirim', 'Teknik Yöneticiye onay kartı', 'Teknik Müdüre onay kartı'),
  ('teknik_cizim', 'Onaylı', 'giris_kosulu', 'Teknik Yönetici onaylayınca', 'Teknik Müdür onaylayınca'),
  ('teknik_rapor', 'Kontrolde', 'cikis_kosulu', 'Teknik Yönetici, Teknik Müdür Yardımcısı ve Teknik Müdür zincirinde onay, ret veya gerekçeyle iade', 'Teknik Müdür onaylar, reddeder veya gerekçeyle iade eder'),
  ('toplu_duzeltme', 'Onayda', 'giris_kosulu', 'Sistem Yöneticisi veya Bilgi İşlem Müdürü kapsam, gerekçe, örnek doğrulama, başarılı yedek, betik sürümü ve özetiyle hazırlar', 'Bilgi İşlem Uzmanı kapsam, gerekçe, örnek doğrulama, başarılı yedek, betik sürümü ve özetiyle hazırlar'),
  ('toplu_duzeltme', 'Onayda', 'cikis_kosulu', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü onaylar veya reddeder', 'Ticari İşler Direktörü onaylar veya reddeder'),
  ('ucuncu_kisi_odeme', 'Onayda', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü, ardından Ticari İşler Direktörü onaylar veya reddeder', 'Hukuk, Risk ve Uyum Direktörü, ardından Ticari İşler Direktörü onaylar veya reddeder'),
  ('ucuncu_kisi_odeme', 'Onayda', 'otomatik_bildirim', 'Hukuk ve Uyum Direktörüne Yeni İş bildirimi', 'Hukuk, Risk ve Uyum Direktörüne Yeni İş bildirimi'),
  ('uygunsuzluk', 'Açık', 'otomatik_bildirim', 'Dosya Sorumlusu ve Kalite Kontrolöre (iş durdurulduysa Kalite Müdürüne) uygunsuzluk bildirimi; iş emrindeki firmaya yanıt bildirimi', 'Dosya Sorumlusu ve Kalite Uzmanına (iş durdurulduysa ayrıca Hukuk, Risk ve Uyum Direktörüne) uygunsuzluk bildirimi; iş emrindeki firmaya yanıt bildirimi'),
  ('uygunsuzluk', 'İşlemde', 'giris_kosulu', 'Kalite Kontrolör (Kritik veya Emniyet işaretlide Kalite Müdürü) teknik tasarruf verir, sorumlu firma yanıt yazar veya yeniden kontrol Uygun çıkmaz', 'Kalite Uzmanı teknik tasarruf verir (Kritik veya Emniyet işaretlide son kararı Hukuk, Risk ve Uyum Direktörü verir), sorumlu firma yanıt yazar veya yeniden kontrol Uygun çıkmaz'),
  ('uygunsuzluk', 'Kapalı', 'giris_kosulu', 'Yeniden kontrol Uygun ve tespit kanıtından farklı kapanış kanıtı; Kritik veya Emniyet işaretlide Kalite Müdürü kapatır', 'Yeniden kontrol Uygun ve tespit kanıtından farklı kapanış kanıtı; Kritik veya Emniyet işaretlide Hukuk, Risk ve Uyum Direktörü kapatır'),
  ('uyum_kurali_bagi', 'Aktif', 'giris_kosulu', 'Hukuk ve Uyum Direktörü veya Uzmanı bağı ekleyince', 'Hukuk, Risk ve Uyum Direktörü veya Uzmanı bağı ekleyince'),
  ('uyum_kurali_bagi', 'Pasif', 'giris_kosulu', 'Hukuk ve Uyum Direktörü veya Uzmanı gerekçeyle kaldırınca', 'Hukuk, Risk ve Uyum Direktörü veya Uzmanı gerekçeyle kaldırınca'),
  ('varlik', 'Arızalı', 'otomatik_bildirim', 'Kritik cihaza 8 saat içinde yedek atanmazsa İdari İşler Müdürüne görev', 'Kritik cihaza 8 saat içinde yedek atanmazsa İdari İşler Uzmanına görev'),
  ('varlik', 'Kayıp', 'otomatik_bildirim', 'Cihazda Bilgi İşlem Müdürü ve Hukuk ve Uyum Direktörüne kritik Kayıp Cihaz Veri İhlali Bildirimi görevi', 'Cihazda Bilgi İşlem Uzmanı ve Hukuk, Risk ve Uyum Direktörüne kritik Kayıp Cihaz Veri İhlali Bildirimi görevi'),
  ('veri_ihlali', 'Açık', 'cikis_kosulu', 'Bildirim kararı ve gerekiyorsa Kurul bildirimi sonrası Hukuk ve Uyum Direktörü kök neden ve kanıtla kapatır', 'Bildirim kararı ve gerekiyorsa Kurul bildirimi sonrası Hukuk, Risk ve Uyum Direktörü kök neden ve kanıtla kapatır'),
  ('veri_ihlali', 'Açık', 'otomatik_bildirim', 'Bilgi İşlem Müdürü ve Hukuk ve Uyum Direktörüne kritik uyarı (SMS dahil); Veri İhlali Şüphesi görevi; karşı taraf varsa 12 saatlik ilk bildirim görevi', 'Bilgi İşlem Uzmanı ve Hukuk, Risk ve Uyum Direktörüne kritik uyarı (SMS dahil); Veri İhlali Şüphesi görevi; karşı taraf varsa 12 saatlik ilk bildirim görevi'),
  ('veri_ihlali', 'İmha', 'giris_kosulu', 'İmha listesi birim kontrolünden ve Hukuk ve Uyum Direktörü onayından sonra uygulanır', 'İmha listesi birim kontrolünden ve Hukuk, Risk ve Uyum Direktörü onayından sonra uygulanır'),
  ('whatsapp_sablonu', 'Onay Bekliyor', 'giris_kosulu', 'Bilgi İşlem Müdürü şablonu Onaya Gönder ile önerince', 'Bilgi İşlem Uzmanı şablonu Onaya Gönder ile önerince'),
  ('yardim_icerigi', 'Aktif', 'giris_kosulu', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğü içeriği ekleyince', 'Ticari İşler Direktörlüğü içeriği ekleyince'),
  ('yat_yetkilisi_kaydi', 'Geçerli', 'giris_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü belgeyi doğrular veya yat sahibi atamayı SMS kodlu ekranda onaylar', 'Müşteri ve Paydaş Gelişim Uzmanı belgeyi doğrular veya yat sahibi atamayı SMS kodlu ekranda onaylar'),
  ('yat_yetkilisi_kaydi', 'Kontrolde', 'cikis_kosulu', 'Müşteri ve Paydaş İlişkileri Müdürü işlem türleri, limit ve bitiş tarihiyle doğrulayınca Geçerli', 'Müşteri ve Paydaş Gelişim Uzmanı işlem türleri, limit ve bitiş tarihiyle doğrulayınca Geçerli'),
  ('yat_yetkilisi_kaydi', 'Kontrolde', 'otomatik_bildirim', 'Müşteri ve Paydaş İlişkileri Müdürüne Yetki Belgesi Kontrolü görevi', 'Müşteri ve Paydaş Gelişim Uzmanına Yetki Belgesi Kontrolü görevi'),
  ('yayin_seti', 'Onayda', 'cikis_kosulu', 'Hazırlayan dışındaki Bilgi İşlem Müdürü veya Direktör üretime alınca Üretimde', 'Hazırlayan dışındaki Ticari İşler Direktörü üretime alınca Üretimde'),
  ('yayin_seti', 'Onayda', 'otomatik_bildirim', 'Bilgi İşlem Müdürüne Üretime Alma Onayı görevi', 'Ticari İşler Direktörüne Üretime Alma Onayı görevi'),
  ('yayin_seti', 'Üretimde', 'otomatik_bildirim', 'Sistem Yöneticisine 2 gün süreli Üretim Sonrası İzleme görevi', 'Bilgi İşlem Uzmanına 2 gün süreli Üretim Sonrası İzleme görevi'),
  ('yedek_islem_talebi', 'Onay Bekliyor', 'giris_kosulu', 'Sistem Yöneticisi veya Bilgi İşlem Müdürü işlem ve gerekçeyle talep açınca', 'Bilgi İşlem Uzmanı işlem ve gerekçeyle talep açınca'),
  ('yedek_islem_talebi', 'Onay Bekliyor', 'cikis_kosulu', 'Bilgi İşlem Müdürü ve BT ve Firma Yönetimi Direktörü kararıyla Onaylandı veya Reddedildi', 'Ticari İşler Direktörü kararıyla Onaylandı veya Reddedildi'),
  ('yedek_kaydi', 'Başarısız', 'otomatik_bildirim', 'Sistem Yöneticisine 8 saat süreli kritik Başarısız Yedek İşi görevi', 'Bilgi İşlem Uzmanına 8 saat süreli kritik Başarısız Yedek İşi görevi'),
  ('yedek_kaydi', 'Eksik Set', 'otomatik_bildirim', 'Sistem Yöneticisine kritik Eksik Yedek Seti görevi (günde bir kez)', 'Bilgi İşlem Uzmanına kritik Eksik Yedek Seti görevi (günde bir kez)'),
  ('yediemin_talebi', 'Onay Bekliyor', 'cikis_kosulu', 'Hukuk ve Uyum Direktörü kararıyla Onaylandı veya Reddedildi', 'Hukuk, Risk ve Uyum Direktörü kararıyla Onaylandı veya Reddedildi'),
  ('yediemin_talebi', 'Onaylandı', 'giris_kosulu', 'Hukuk ve Uyum Direktörü onaylayınca', 'Hukuk, Risk ve Uyum Direktörü onaylayınca'),
  ('yetki_matrisi_talebi', 'Onay Bekliyor', 'giris_kosulu', 'Sistem Yöneticisi veya Bilgi İşlem Müdürü rol, izin, işlem, risk ve gerekçeyle talep hazırlayınca', 'Bilgi İşlem Uzmanı rol, izin, işlem, risk ve gerekçeyle talep hazırlayınca'),
  ('yetki_matrisi_talebi', 'Onay Bekliyor', 'cikis_kosulu', 'Rolün onay makamı ve BT ve Firma Yönetimi Direktörü kararıyla Onaylandı veya Reddedildi', 'Rolün onay makamı ve Ticari İşler Direktörü kararıyla Onaylandı veya Reddedildi'),
  ('yurt_disi_firma_talebi', 'Onayda', 'giris_kosulu', 'Operasyon Müdürü ülke, şehir, ana branş ve gerekçeyle talep açar; Firma Yönetimi Müdürü ve Hukuk ve Uyum Direktörü onayına ayrı ayrı gider', 'Operasyon Müdürü ülke, şehir, ana branş ve gerekçeyle talep açar; Strateji ve Paydaş İlişkileri Direktörü ve Hukuk, Risk ve Uyum Direktörü onayına ayrı ayrı gider'),
  ('yurt_disi_firma_talebi', 'Onayda', 'otomatik_bildirim', 'Firma Yönetimi Müdürü ve Hukuk ve Uyum Direktörüne Yeni İş bildirimi', 'Strateji ve Paydaş İlişkileri Direktörü ve Hukuk, Risk ve Uyum Direktörüne Yeni İş bildirimi'),
  ('yurt_disi_firma_talebi', 'Onaylandı', 'giris_kosulu', 'Firma Yönetimi Müdürü ve Hukuk ve Uyum Direktörü ayrı ayrı onaylar', 'Strateji ve Paydaş İlişkileri Direktörü ve Hukuk, Risk ve Uyum Direktörü ayrı ayrı onaylar');
UPDATE durum_sozlugu d SET is_anlami = m.yeni FROM r01d_metin m WHERE m.sutun = 'is_anlami' AND d.kayit_turu = m.kayit_turu AND d.durum = m.durum AND d.is_anlami = m.eski;
UPDATE durum_sozlugu d SET giris_kosulu = m.yeni FROM r01d_metin m WHERE m.sutun = 'giris_kosulu' AND d.kayit_turu = m.kayit_turu AND d.durum = m.durum AND d.giris_kosulu = m.eski;
UPDATE durum_sozlugu d SET cikis_kosulu = m.yeni FROM r01d_metin m WHERE m.sutun = 'cikis_kosulu' AND d.kayit_turu = m.kayit_turu AND d.durum = m.durum AND d.cikis_kosulu = m.eski;
UPDATE durum_sozlugu d SET otomatik_bildirim = m.yeni FROM r01d_metin m WHERE m.sutun = 'otomatik_bildirim' AND d.kayit_turu = m.kayit_turu AND d.durum = m.durum AND d.otomatik_bildirim = m.eski;

-- 5) DNT-199 (YG-3131): metin kütüphanesinin sahibi. Bilgi işlem veya güvenlik konusu ya da ipucu yoksa Ticari İşler Direktörü; firma, sicil, çözüm ortağı veya paydaş konusu
--    Strateji ve Paydaş İlişkileri Direktörü. Bağlam: kod ve başlık (parantez içindeki açıklama hariç). R01 öncesi her metnin sahibi sütun varsayılanıydı; göç 0646 bunları Ticari İşler Direktörüne çevirmişti.
--    Yeni metinler kurulumda aynı kuralla (kurulum.ts sablonSahibi) yazılır.
ALTER TABLE sablon_metni ALTER COLUMN sahip_rol SET DEFAULT 'Ticari İşler Direktörü';
CREATE OR REPLACE FUNCTION pg_temp.r01_sablon_sahip(kod text, baslik text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN coalesce(kod, '') || ' ' || regexp_replace(coalesce(baslik, ''), '\s*\(.*$', '') ~* '(firma|çözüm ortağ|çözüm ortak|Çözüm Ortağ|Çözüm Ortak|sicil|paydaş)' THEN 'Strateji ve Paydaş İlişkileri Direktörü' ELSE 'Ticari İşler Direktörü' END $$;
UPDATE sablon_metni SET sahip_rol = pg_temp.r01_sablon_sahip(kod, baslik)
 WHERE sahip_rol IN ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Ticari İşler Direktörü') AND sahip_rol IS DISTINCT FROM pg_temp.r01_sablon_sahip(kod, baslik);

-- 6) DNT-200: göçün atladığı sütun ve değerler (süreç sahibi Direktör, dolduran Uzman; YG-3132).
UPDATE entegrasyon_tanimi e SET kayit_sahibi = x.yeni FROM (VALUES
  ('Muhasebe Hizmeti (e-Fatura, e-Arşiv)', 'Muhasebe ve Finans Müdürü', 'Ticari İşler Direktörü'),
  ('E-posta', 'Bilgi İşlem Müdürü', 'Ticari İşler Direktörü'),
  ('SMS', 'Bilgi İşlem Müdürü', 'Ticari İşler Direktörü'),
  ('WhatsApp', 'Müşteri ve Paydaş İlişkileri Müdürü', 'Strateji ve Paydaş İlişkileri Direktörü'),
  ('KEP ve e-İmza', 'Hukuk ve Uyum Direktörü', 'Hukuk, Risk ve Uyum Direktörü'),
  ('İYS (İleti Yönetim Sistemi)', 'Müşteri ve Paydaş İlişkileri Müdürü', 'Strateji ve Paydaş İlişkileri Direktörü'),
  ('Banka', 'Muhasebe ve Finans Müdürü', 'Ticari İşler Direktörü'),
  ('TCMB Döviz Kuru', 'Muhasebe ve Finans Müdürü', 'Ticari İşler Direktörü'),
  ('Harita', 'Bilgi İşlem Müdürü', 'Ticari İşler Direktörü')
) x(ad, eski, yeni) WHERE e.ad = x.ad AND e.kayit_sahibi = x.eski;
UPDATE form_katalogu SET dolduran = regexp_replace(dolduran, 'Kalite Kontrolör(?![[:alpha:]])', 'Kalite Uzmanı', 'g') WHERE dolduran ~ 'Kalite Kontrolör(?![[:alpha:]])';
UPDATE form_katalogu SET onaylayan = 'Strateji ve Paydaş İlişkileri Direktörü' WHERE kod = 'FR-KLT-013' AND onaylayan = 'BT ve Firma Yönetimi Direktörü';
UPDATE form_katalogu SET goren = 'LGM (Strateji ve Paydaş İlişkileri Direktörlüğü), Çözüm Ortağı' WHERE kod = 'FR-SCL-001' AND goren = 'LGM (Firma Yönetimi), Çözüm Ortağı';
UPDATE toplanti_katalogu t SET katilimcilar = x.yeni FROM (VALUES
  ('TPL-07', 'Saha Koordinatörü, Firma Yetkilisi, Kalite Kontrolör', 'Saha Koordinatörü, Firma Yetkilisi, Kalite Uzmanı'),
  ('TPL-08', 'Teknik Uzman, Kalite Kontrolör, yat sahibi veya yetkilisi', 'Teknik Uzman, Kalite Uzmanı, yat sahibi veya yetkilisi'),
  ('TPL-11', 'CEO (açılışta), GMY, direktörler, Muhasebe ve Finans Uzmanı; talep toplantısında İnsan Kaynakları ve Bilgi İşlem Müdürleri', 'CEO (açılışta), GMY, direktörler, Muhasebe ve Finans Uzmanı; talep toplantısında İnsan Kaynakları Uzmanı ve Bilgi İşlem Uzmanı')
) x(kod, eski, yeni) WHERE t.kod = x.kod AND t.katilimcilar = x.eski;
UPDATE harita_katmani SET firma_adi_gorunur = 'Strateji ve Paydaş İlişkileri Direktörlüğü, Operasyon Müdürlüğü, üst yönetim' WHERE firma_adi_gorunur = 'Firma Yönetimi ve Operasyon Müdürlükleri, üst yönetim, Bilgi Teknolojileri ve Firma Yönetimi Direktörü';
UPDATE sistem_parametresi p SET aciklama = x.yeni FROM (VALUES
  ('saha_sorumlusu_esik_eur', 'Saha Sorumlusu zorunluluğu eşiği', 'Saha Koordinatörü zorunluluğu eşiği'),
  ('kabul_itirazi_karar_suresi_gun', 'Firma kabul kararı itirazının BT ve Firma Yönetimi Direktörünce karara bağlanma süresi (gün); 0 ise süre işlemez', 'Firma kabul kararı itirazının Genel Müdür Yardımcısınca karara bağlanma süresi (gün); 0 ise süre işlemez')
) x(kod, eski, yeni) WHERE p.kod = x.kod AND p.aciklama = x.eski;

-- 7) DNT-201 (YG-3131): 0646'daki ayrım "kapsam" sözcüğünü bilgi güvenliği metninde de paydaş saydı ve "Çözüm Ortakları" biçimini yakalamadı.
--    Düzeltilmiş kural (r01_bt) ile eski kural (r01_bt_0646) ayrışan açık kartlarda yanlış Direktör doğrusuyla değişir. MUM-043 (Çözüm Ortaklarının SGK ve vergi borcu yazısı)
--    paydaş konusudur. Kişisel veri kuralları için bkz. R01D-K1 bölümü.
CREATE OR REPLACE FUNCTION pg_temp.r01_bt_0646(baglam text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN coalesce(baglam, '') ~* '(firma|çözüm ortağ|cozum|sicil|statü|statu|askı|aski|kapsam|kuruluş|kurulus|paydaş|kabul|karne|aday|bölgesel)' THEN 'Strateji ve Paydaş İlişkileri Direktörü' ELSE 'Ticari İşler Direktörü' END $$;
CREATE OR REPLACE FUNCTION pg_temp.r01_bt(baglam text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN coalesce(baglam, '') ~* '(firma|çözüm ortağ|çözüm ortak|cozum ortag|cozum ortak|sicil|statü|statu|askı|aski|kapsama|kuruluş|kurulus|paydaş|paydas|kabul|karne|aday|bölgesel)'
    THEN 'Strateji ve Paydaş İlişkileri Direktörü' ELSE 'Ticari İşler Direktörü' END $$;
DO $$
DECLARE c record; spd text := (SELECT kimlik FROM rol WHERE rol_adi = 'Strateji ve Paydaş İlişkileri Direktörü'); tid text := (SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü');
BEGIN
  IF spd IS NULL OR tid IS NULL THEN RETURN; END IF;
  FOR c IN SELECT kimlik, tur, zincir, sahip_rol_ref, ust_rol_ref FROM is_karti
            WHERE durum IN ('Bekliyor', 'İade Edildi') AND (spd = ANY (zincir) OR sahip_rol_ref = spd OR ust_rol_ref = spd)
              AND pg_temp.r01_bt_0646(tur || ' ' || coalesce(baslik, '')) = 'Strateji ve Paydaş İlişkileri Direktörü' AND pg_temp.r01_bt(tur || ' ' || coalesce(baslik, '')) = 'Ticari İşler Direktörü' LOOP
    UPDATE is_karti SET zincir = array_replace(zincir, spd, tid), sahip_rol_ref = CASE WHEN sahip_rol_ref = spd THEN tid ELSE sahip_rol_ref END,
           ust_rol_ref = CASE WHEN ust_rol_ref = spd THEN tid ELSE ust_rol_ref END WHERE kimlik = c.kimlik;
    INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
    VALUES (NULL, 'R01 Makam Düzeltmesi', c.tur, c.kimlik::text, jsonb_build_object('zincir', to_jsonb(c.zincir), 'sahip', c.sahip_rol_ref, 'ust', c.ust_rol_ref),
            jsonb_build_object('zincir', to_jsonb(array_replace(c.zincir, spd, tid))), 'Sistem', 'Başarılı', 'DNT-201 (YG-3131): bilgi işlem konusu Ticari İşler Direktörüne (0657).', '');
  END LOOP;
END $$;
UPDATE uyum_kurali SET sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü' WHERE mum_no = 'MUM-043' AND sorumlu_rol = 'Ticari İşler Direktörü';
UPDATE uyum_gorevi SET sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü' WHERE mum_no = 'MUM-043' AND durum <> 'Kapalı' AND sorumlu_rol = 'Ticari İşler Direktörü';

-- 7a) R01D-K1 (CEO 23.12.2026, A; YG-3131 varsayılanı): kişisel veri kurallarında eski Bilgi Teknolojileri ve Firma Yönetimi Direktörünün yeri Ticari İşler Direktörüdür
--     (MUM-023 aydınlatma, MUM-024 işleme şartı ve açık rıza, MUM-025 yurt dışına aktarım, MUM-029 başvuru yanıtı: doğrulayan; MUM-028 saklama süresi dolan verinin silinmesi: sorumlu).
--     Sıfırdan kurulumda kurallar göçten sonra veri/uyum_kurallari.tsv'den aynı değerle yüklenir. Bu kuralların açık görevleri ve iş kartları da taşınır;
--     uyum_kurali, uyum_gorevi ve is_karti üzerindeki kayıt izi tetikleyicisi (kayit_iz) her değişikliği kayit_degisikligi tablosuna yazar.
UPDATE uyum_kurali SET dogrulayan_rol = 'Ticari İşler Direktörü' WHERE mum_no IN ('MUM-023', 'MUM-024', 'MUM-025', 'MUM-029') AND dogrulayan_rol = 'Strateji ve Paydaş İlişkileri Direktörü';
UPDATE uyum_kurali SET sorumlu_rol = 'Ticari İşler Direktörü' WHERE mum_no = 'MUM-028' AND sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü';
UPDATE is_karti k SET sahip_rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Ticari İşler Direktörü')
  FROM uyum_gorevi g WHERE k.nesne_turu = 'Uyum Görevi' AND k.nesne_kimligi = g.kimlik::text AND k.durum IN ('Bekliyor', 'İade Edildi')
   AND g.mum_no = 'MUM-028' AND g.durum <> 'Kapalı' AND g.sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü'
   AND k.sahip_rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Strateji ve Paydaş İlişkileri Direktörü');
UPDATE uyum_gorevi SET sorumlu_rol = 'Ticari İşler Direktörü' WHERE mum_no = 'MUM-028' AND durum <> 'Kapalı' AND sorumlu_rol = 'Strateji ve Paydaş İlişkileri Direktörü';
UPDATE uyum_gorevi SET dogrulayan_rol = 'Ticari İşler Direktörü' WHERE mum_no IN ('MUM-023', 'MUM-024', 'MUM-025', 'MUM-029') AND durum <> 'Kapalı' AND dogrulayan_rol = 'Strateji ve Paydaş İlişkileri Direktörü';

-- 8) DNT-204 (YG-3043, EKS6-T1): göçle taşınan açık onay kartında, makamın tek sahibi kaydı hazırlayan kişiyse makam bir üst makama çıkar (zinciriDuzelt kuralı:
--    rolSahipleri ve onayMakami ile aynı). Yalnız henüz karar verilmemiş kademeler değişir; aynı makam iki kez geçmez. Her yükseltme denetim izine yazılır.
CREATE OR REPLACE FUNCTION pg_temp.r01_sahipler(r text) RETURNS SETOF text LANGUAGE sql STABLE AS $$
  SELECT a.kullanici_ref FROM rol_atamasi a JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
   WHERE a.rol_ref = r AND a.atama_durumu = 'Aktif' AND a.baslangic_tarihi <= current_date AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date) AND h.hesap_durumu = 'Aktif'
  UNION
  SELECT v.vekil_ref FROM vekalet v JOIN kullanici_hesabi h ON h.kimlik = v.vekil_ref
   WHERE v.rol_ref = r AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date AND h.hesap_durumu = 'Aktif'
  UNION
  SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
   WHERE x.rol_adi = 'Genel Müdür Yardımcısı' AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif'
     AND NOT EXISTS (SELECT 1 FROM vekalet gv2 WHERE gv2.asil_ref = a.kullanici_ref AND gv2.durum = 'Aktif' AND gv2.baslangic_tarihi <= current_date AND gv2.bitis_tarihi >= current_date)
     AND EXISTS (SELECT 1 FROM vekalet v WHERE v.rol_ref = r AND v.durum = 'Aktif' AND v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)
  UNION
  SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol x ON x.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
   WHERE x.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' AND h.hesap_durumu = 'Aktif'
     AND EXISTS (SELECT 1 FROM vekalet v WHERE v.rol_ref = r AND v.durum = 'Aktif' AND v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date)
     AND NOT EXISTS (SELECT 1 FROM rol_atamasi ga JOIN rol gr ON gr.kimlik = ga.rol_ref JOIN kullanici_hesabi gh ON gh.kimlik = ga.kullanici_ref
                      WHERE gr.rol_adi = 'Genel Müdür Yardımcısı' AND ga.atama_durumu = 'Aktif' AND gh.hesap_durumu = 'Aktif'
                        AND NOT EXISTS (SELECT 1 FROM vekalet gv WHERE gv.asil_ref = ga.kullanici_ref AND gv.durum = 'Aktif' AND gv.baslangic_tarihi <= current_date AND gv.bitis_tarihi >= current_date))
  EXCEPT
  SELECT v.asil_ref FROM vekalet v WHERE v.rol_ref = r AND v.durum = 'Aktif' AND NOT v.yalniz_hazirlik AND v.baslangic_tarihi <= current_date AND v.bitis_tarihi >= current_date $$;
CREATE OR REPLACE FUNCTION pg_temp.r01_ust_makam(r text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN x.rol_sahibi_birim = 'Üst Yönetim' THEN (SELECT kimlik FROM rol WHERE rol_adi = 'CEO')
              WHEN x.kademe = 'Direktör' THEN (SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı')
              WHEN x.kademe = 'Müdür' AND x.rol_sahibi_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük') THEN (SELECT kimlik FROM rol WHERE rol_adi = 'Teknik ve Operasyon Direktörü')
              ELSE coalesce((SELECT m.kimlik FROM rol m WHERE m.rol_sahibi_birim = x.rol_sahibi_birim AND m.kademe = 'Müdür' AND m.kimlik <> x.kimlik AND m.rol_durumu <> 'Kapalı' ORDER BY m.kimlik LIMIT 1),
                            (SELECT m.kimlik FROM rol m WHERE m.rol_sahibi_birim = x.rol_sahibi_birim AND m.kademe = 'Direktör' AND m.kimlik <> x.kimlik AND m.rol_durumu <> 'Kapalı' ORDER BY m.kimlik LIMIT 1)) END
    FROM rol x WHERE x.kimlik = r $$;
DO $$
DECLARE c record; yeni text[]; r text; u text; n int; i int; s text[];
BEGIN
  FOR c IN SELECT kimlik, tur, zincir, kademe, hazirlayan_ref FROM is_karti WHERE kategori = 'onay' AND durum IN ('Bekliyor', 'İade Edildi') AND hazirlayan_ref IS NOT NULL ORDER BY kimlik LOOP
    yeni := c.zincir[1:c.kademe];
    FOR i IN c.kademe + 1 .. coalesce(cardinality(c.zincir), 0) LOOP
      r := c.zincir[i];
      FOR n IN 1 .. 6 LOOP
        s := ARRAY(SELECT pg_temp.r01_sahipler(r));
        EXIT WHEN NOT (cardinality(s) >= 1 AND s <@ ARRAY[c.hazirlayan_ref]);
        u := pg_temp.r01_ust_makam(r);
        EXIT WHEN u IS NULL OR u = r;
        r := u;
      END LOOP;
      IF NOT (r = ANY (yeni)) THEN yeni := yeni || r; END IF;
    END LOOP;
    IF yeni IS DISTINCT FROM c.zincir AND cardinality(yeni) > c.kademe THEN
      UPDATE is_karti SET zincir = yeni WHERE kimlik = c.kimlik;
      INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
      VALUES (NULL, 'Görev Ayrılığı Makamı Yükseltildi', c.tur, c.kimlik::text, jsonb_build_object('zincir', to_jsonb(c.zincir), 'kademe', c.kademe), jsonb_build_object('zincir', to_jsonb(yeni), 'kademe', c.kademe),
              'Sistem', 'Başarılı', 'DNT-204 (YG-3043): makamın tek sahibi kaydı hazırlayan kişi; karar bir üst makama çıktı (0657).', '');
    END IF;
  END LOOP;
END $$;

-- 9) R01D-K3 (CEO 23.12.2026, A): R01 öncesinden gelen kurulumda eski adlı tanım satırları silinmez; kapatılır, gizlenir veya yeni adla yazılır.
--    Sıfırdan kurulumda bu satırlar yoktur; adım boş geçer. İkinci uygulamada değişiklik yapmaz.
-- 9a) Eski adlı periyodik iş (demoda "Kalite Kontrolör Yetkinlik ve Eğitim İhtiyacı") yeni adlı ikiziyle birlikte görev açıyordu: pasif olur; soruları da pasif.
UPDATE gozden_gecirme_sorusu SET aktif = false WHERE aktif AND periyodik_ad IN (SELECT ad FROM periyodik_is WHERE ad ~ '(Bilgi Teknolojileri ve Firma|Firma Yönetimi|Risk ve Kalite Direktör|Hukuk ve Uyum Direktör|Strateji ve Kurumsal|Muhasebe ve Finans (Müdür|Yönetici|Sorumlu)|İnsan Kaynakları (Müdür|Sorumlu)|İdari İşler (Müdür|Sorumlu)|Bilgi İşlem (Müdür|Destek)|Sistem Yönetici|Sicil Sorumlu|Kalite (Müdür|Yönetici|Kontrolör)|İSG Sorumlu|İç Denetim Müdür|İç Denetçi|Müşteri ve Paydaş İlişkileri Müdür|Operasyon (Müdür Yardımcı|Yönetici)|Teknik (Müdür Yardımcı|Yönetici)|Saha Sorumlu|Tedarik (Yönetimi|Müdür|Yönetici|Sorumlu))');
UPDATE periyodik_is SET aktif = false WHERE aktif AND ad ~ '(Bilgi Teknolojileri ve Firma|Firma Yönetimi|Risk ve Kalite Direktör|Hukuk ve Uyum Direktör|Strateji ve Kurumsal|Muhasebe ve Finans (Müdür|Yönetici|Sorumlu)|İnsan Kaynakları (Müdür|Sorumlu)|İdari İşler (Müdür|Sorumlu)|Bilgi İşlem (Müdür|Destek)|Sistem Yönetici|Sicil Sorumlu|Kalite (Müdür|Yönetici|Kontrolör)|İSG Sorumlu|İç Denetim Müdür|İç Denetçi|Müşteri ve Paydaş İlişkileri Müdür|Operasyon (Müdür Yardımcı|Yönetici)|Teknik (Müdür Yardımcı|Yönetici)|Saha Sorumlu|Tedarik (Yönetimi|Müdür|Yönetici|Sorumlu))';
-- 9b) Değer listelerindeki 28 eski satır: tabloda etkinlik sütunu yoktur; 0646'daki kapalı işaretinin karşılığı olarak açıklama "Kapalı (R01, ...)" ile başlar ve yerine geçen değeri yazar.
--     Bu listeler (LST_BIRIM, LST_ORG_BIRIMI, LST_ROL, LST_DOSYA_EKIP_ROLU, LST_PERSONEL_ROLU) programda seçim listesi olarak okunmaz; LST_KRITIK_POZISYON_VEKILI eski satırları kapalı role eşleştiğinden kullanılmaz.
UPDATE deger_listesi d SET aciklama = 'Kapalı (R01, CEO 19.12.2026): yerine ' || x.yeni || ' kullanılır; seçimde gösterilmez.' FROM (VALUES
  ('LST_BIRIM', 'Bilgi İşlem Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_BIRIM', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_BIRIM', 'Hukuk ve Uyum Direktörlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_BIRIM', 'İç Denetim Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_BIRIM', 'İdari İşler Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_BIRIM', 'İnsan Kaynakları Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_BIRIM', 'Kalite Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_BIRIM', 'Muhasebe ve Finans Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_BIRIM', 'Müşteri ve Paydaş İlişkileri Müdürlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('LST_BIRIM', 'Strateji ve Kurumsal Gelişim Direktörlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('LST_BIRIM', 'Tedarik Yönetimi Müdürlüğü', 'Teknik ve Operasyon Direktörlüğü'),
  ('LST_DOSYA_EKIP_ROLU', 'Kalite Kontrolör', 'Kalite Uzmanı'),
  ('LST_KRITIK_POZISYON_VEKILI', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü → Bilgi İşlem Müdürü', 'Ticari İşler Direktörü → Muhasebe ve Finans Uzmanı'),
  ('LST_KRITIK_POZISYON_VEKILI', 'Risk ve Kalite Direktörü → Kalite Müdürü', 'Hukuk, Risk ve Uyum Direktörü → Hukuk ve Uyum Uzmanı'),
  ('LST_ORG_BIRIMI', 'Bilgi İşlem Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Hukuk ve Uyum Direktörlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'İç Denetim Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'İdari İşler Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'İnsan Kaynakları Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Kalite Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Muhasebe ve Finans Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Müşteri ve Paydaş İlişkileri Müdürlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Strateji ve Kurumsal Gelişim Direktörlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('LST_ORG_BIRIMI', 'Tedarik Yönetimi Müdürlüğü', 'Teknik ve Operasyon Direktörlüğü'),
  ('LST_PERSONEL_ROLU', 'Firma İSG Sorumlusu', 'Firma Risk Uzmanı'),
  ('LST_ROL', 'İç Denetçi', 'Risk Uzmanı'),
  ('LST_ROL', 'Kalite Kontrolör', 'Kalite Uzmanı')
) x(liste_kodu, deger, yeni) WHERE d.liste_kodu = x.liste_kodu AND d.deger = x.deger AND d.aciklama IS DISTINCT FROM 'Kapalı (R01, CEO 19.12.2026): yerine ' || x.yeni || ' kullanılır; seçimde gösterilmez.';
-- 9c) İşlem kataloğunda eski adla kalan 6 işlem yürürlüktedir; kapatılmaz, kurulum kaynağındaki (veri/islem_katalogu.tsv) yeni adla yazılır.
UPDATE brans_kodu b SET ad = x.yeni FROM (VALUES
  ('KURTARMA-01.04.04-I02', 'Yanaşma veya çekek alanına alma sırasında hatların çözülme sırasını, römorkör/yardımcı araç görevini, bağlama noktalarını ve personel güvenliğini Saha Sorumlusuyla koordine etmek.', 'Yanaşma veya çekek alanına alma sırasında hatların çözülme sırasını, römorkör/yardımcı araç görevini, bağlama noktalarını ve personel güvenliğini Saha Koordinatörüyle koordine etmek.'),
  ('HAVUZLAMA-01.01.02-I01', 'Üretici kaldırma çizimi, taşıyıcı yapı ve izin verilen sapan/askı noktalarını tekne kimliğiyle eşleştirip operatör ve Saha Sorumlusuna onaylı kopya vermek.', 'Üretici kaldırma çizimi, taşıyıcı yapı ve izin verilen sapan/askı noktalarını tekne kimliğiyle eşleştirip operatör ve Saha Koordinatörüne onaylı kopya vermek.'),
  ('HAVUZLAMA-01.02.03-I02', 'Kaldırma durduktan ve ağırlık sehpalara aktarıldıktan sonra her desteğin teması ve kilidini operatör/Saha Sorumlusu ile ikinci kez doğrulamak.', 'Kaldırma durduktan ve ağırlık sehpalara aktarıldıktan sonra her desteğin teması ve kilidini operatör/Saha Koordinatörü ile ikinci kez doğrulamak.'),
  ('HAVUZLAMA-01.04.01-I01', 'İskele, merdiven, çalışma platformu ve düşmeye karşı korumanın yat çevresi, çalışma yüksekliği, zemin ve yük kapasitesine uygun kurulduğunu Saha Sorumlusuna kontrol ettirmek.', 'İskele, merdiven, çalışma platformu ve düşmeye karşı korumanın yat çevresi, çalışma yüksekliği, zemin ve yük kapasitesine uygun kurulduğunu Saha Koordinatörüne kontrol ettirmek.'),
  ('HAVUZLAMA-01.05.04-I01', 'Yatın bağlama/onarım yerine emniyetli geçişini, çekme ihtiyacını, liman tesisi bildirimini ve hareket iznini kaptan ve Saha Sorumlusuyla koordine etmek.', 'Yatın bağlama/onarım yerine emniyetli geçişini, çekme ihtiyacını, liman tesisi bildirimini ve hareket iznini kaptan ve Saha Koordinatörüyle koordine etmek.'),
  ('LOJISTIK-01.03.02-I01', 'Örtü/kapalı çalışma alanı tasarımını rüzgâr yükü, yangın algılama, havalandırma, acil çıkış, su tahliyesi ve tekne donanımına erişim şartlarıyla Saha Sorumlusuna onaylatmak.', 'Örtü/kapalı çalışma alanı tasarımını rüzgâr yükü, yangın algılama, havalandırma, acil çıkış, su tahliyesi ve tekne donanımına erişim şartlarıyla Saha Koordinatörüne onaylatmak.')
) x(kod, eski, yeni) WHERE b.kod = x.kod AND b.ad = x.eski;
-- 9d) Arayüz metni kütüphanesindeki eski adlı metinler (demoda 46) olduğu gibi kalır: tabloda etkinlik veya gizleme sütunu yoktur, ekranlar bu metinleri kullanmaz.

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN sablon_metni.sahip_rol IS 'Metnin sahibi rol. R01 düzeltme (0657): varsayılan Ticari İşler Direktörü; firma, sicil, paydaş konusu Strateji ve Paydaş İlişkileri Direktörü (YG-3131).';
