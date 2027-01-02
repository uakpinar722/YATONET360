// Y1: Hasar dosyası A, kayıtlı yat, 5.000,00 EUR altı; ihbardan Ödendi'ye ve Kapalı'ya. Roller kendi girişiyle: yat sahibi, GMY (OM/DS), firma, TOD (TM/TU), sigorta, MFU.
import * as H from './hasar_adimlari.mjs';

export default {
  kod: 'Y1', ad: 'Hasar dosyası A · kayıtlı yat · 5.000,00 EUR altı · ihbardan Kapalı\'ya',
  async calistir(Y, T) {
    await Y.adim('Yat sahibi ihbar eder (kayıtlı yat)', () => H.ihbar(Y, T, { yat: T.tohum.kayitliYat, kayitli: true, hasarNo: 'AY-Y1-HSR' }));
    await Y.adim('GMY dosyayı açar (ekip, yat değeri, keşif firması)', () => H.acilis(Y, T));
    await Y.adim('Firma keşif iş emrini kabul eder', () => H.kesifKabul(Y, T, { davranis: true }));
    await Y.adim('Firma Teknik Rapor ve Fiyat Teklifini gönderir', () => H.kesifPaketi(Y, T, { hedefToplam: 2000 }));
    await Y.adim('TOD keşif paketini onaylar (teklif kendiliğinden sigortaya)', () => H.paketOnay(Y, T));
    await Y.adim('Sigorta teklifi onaylar', () => H.sigortaOnay(Y, T));
    await Y.adim('Firma onarım iş emrini kabul eder (tüm ön koşullar sağlandı)', () => H.onarimKabul(Y, T));
    await Y.adim('Firma ilerlemeyi girer ve İş Tamamlandı der', () => H.onarimIlerleme(Y, T));
    await Y.adim('Firma nihai hakedişi gönderir', () => H.hakedisGonder(Y, T));
    await Y.adim('GMY hakedişi doğrular', () => H.hakedisDogrula(Y, T));
    await Y.adim('TOD teknik kabul verir', () => H.teknikKabul(Y, T));
    await Y.adim('Yat sahibi teslimi onaylar (e-posta kodu)', () => H.teslimOnayi(Y, T));
    await Y.adim('MFU fatura ve tahsilatı kaydeder', () => H.faturaTahsilat(Y, T));
    await Y.adim('Firma faturasını girer (ödeme talimatı kendiliğinden)', () => H.firmaFaturasi(Y, T));
    await Y.adim('Diğer MFU Ödendi Olarak Kaydet der, dosya Kapalı', () => H.odendi(Y, T));
  },
};
