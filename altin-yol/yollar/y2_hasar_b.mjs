// Y2: Hasar dosyası B, yeni yat, 5.000,00 EUR üstü. Parasal onay TİD → GMY/CEO, firma "Sağlanmayan var" ile işe başlama kontrolü, ödeme talimatı onayı.
import { Kaldi } from '../cerceve.mjs';
import * as H from './hasar_adimlari.mjs';

export default {
  kod: 'Y2', ad: 'Hasar dosyası B · yeni yat · 5.000,00 EUR üstü · parasal onay, "Sağlanmayan var", talimat onayı',
  async calistir(Y, T) {
    const S = Y.S;
    await Y.adim('Yat sahibi ihbar eder (yeni yat)', () => H.ihbar(Y, T, { yat: `Meltem ${Date.now() % 100000}`, kayitli: false, hasarNo: 'AY-Y2-HSR', davranis: false }));
    await Y.adim('GMY dosyayı açar', () => H.acilis(Y, T, { davranis: false }));
    await Y.adim('Firma keşif iş emrini kabul eder', () => H.kesifKabul(Y, T));
    await Y.adim('Firma 5.000,00 EUR üstü Teknik Rapor ve Fiyat Teklifi gönderir', () => H.kesifPaketi(Y, T, { hedefToplam: 6000 }));
    await Y.adim('TOD keşif paketini onaylar', () => H.paketOnay(Y, T, { davranis: false }));
    await Y.adim('Parasal onay zinciri: TİD → GMY/CEO', async () => {
      const g = await H.zincirOnay(Y, T, { tur: 'Fiyat Teklifi', nesne: S.teklif, parca: 'Parasal Onay' });
      S.parasal = g;
      if (!g.length) throw new Kaldi('eşik üstü teklifte parasal onay kartı açılmadı');
      if (g[0] !== 'Ticari İşler Direktörü') Y.bulgu(`parasal onay ilk makamı ${g[0]}`, 'Ticari İşler Direktörü');
      if (!g.some((x) => ['Genel Müdür Yardımcısı', 'CEO'].includes(x))) Y.bulgu(`parasal onay zinciri ${g.join(' → ')}`, 'TİD → GMY ya da CEO');
      if (!(await (await import('../ui.mjs')).yokla(async () => (await H.teklifDurumu(T, S))?.statu === 'Gönderildi', 12))) throw new Kaldi(`parasal onaydan sonra teklif ${(await H.teklifDurumu(T, S))?.statu} (beklenen: Gönderildi)`);
    });
    await Y.adim('Sigorta teklifi onaylar', () => H.sigortaOnay(Y, T));
    await Y.adim('Firma onarımı "Sağlanmayan var" ile kabul eder', () => H.onarimKabul(Y, T, { saglanmayan: 'Güvenlik İzni' }));
    await Y.adim('TOD işe başlama kontrolü: Başlanabilir', () => H.iseBaslamaKontrolu(Y, T, { madde: 'Güvenlik İzni' }));
    await Y.adim('Firma ilerlemeyi girer ve İş Tamamlandı der', () => H.onarimIlerleme(Y, T));
    await Y.adim('Firma nihai hakedişi gönderir', () => H.hakedisGonder(Y, T));
    await Y.adim('GMY hakedişi doğrular', () => H.hakedisDogrula(Y, T));
    await Y.adim('TOD teknik kabul verir', () => H.teknikKabul(Y, T));
    await Y.adim('Yat sahibi teslimi onaylar', () => H.teslimOnayi(Y, T));
    await Y.adim('MFU fatura ve tahsilatı kaydeder', () => H.faturaTahsilat(Y, T));
    await Y.adim('Firma faturasını girer (5.000,00 EUR üstü talimat)', () => H.firmaFaturasi(Y, T));
    await Y.adim('Ödeme talimatı onayı (TİD)', async () => {
      if (S.talimatDurum === 'Onaylandı') { Y.bulgu('5.000,00 EUR üstü ödeme talimatı onaysız Onaylandı', 'Ticari İşler Direktörü onayı'); return; }
      const g = await H.zincirOnay(Y, T, { tur: 'Firma Ödeme Talimatı', nesne: S.talimat, parca: 'Ödeme Talimatı' });
      if (!g.length) throw new Kaldi(`talimat ${S.talimatDurum}; onay kartı yok`);
      if (g[0] !== 'Ticari İşler Direktörü') Y.bulgu(`talimat onayının ilk makamı ${g[0]}`, 'Ticari İşler Direktörü');
    });
    await Y.adim('Diğer MFU Ödendi Olarak Kaydet der, dosya Kapalı', () => H.odendi(Y, T));
  },
};
