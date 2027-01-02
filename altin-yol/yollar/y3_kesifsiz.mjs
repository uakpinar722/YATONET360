// Y3: Keşifsiz teklif izni (KŞF-Z1, karar 117). Dosya tohumda keşif firması seçilmeden açılır; Operasyon Müdürü (GMY) dosya sayfasında
// firmayı ve gerekçeyi yazıp "Keşifsiz Teklife İzin Ver" der; teklif isteği firmaya gider, firma keşif tarihi girmeden Teknik Rapor ve Fiyat Teklifini gönderir.
import { Kaldi, bekle } from '../cerceve.mjs';
import { bosForm, f5 } from '../davranis.mjs';
import * as ui from '../ui.mjs';
import * as H from './hasar_adimlari.mjs';

export default {
  kod: 'Y3', ad: 'Keşifsiz teklif izni (KŞF-Z1)',
  async calistir(Y, T) {
    const S = Y.S; Object.assign(S, { dosya: T.tohum.dosyalar.y3.kimlik, dosyaNo: T.tohum.dosyalar.y3.dosyaNo });
    await Y.adim('GMY dosya sayfasında keşifsiz teklif izni verir (firma seçerek)', async () => {
      const p = await Y.gir('gmy');
      await ui.dosyaAc(p, S.dosyaNo); Y.acikDosyaNo = S.dosyaNo;
      await f5(Y, S.dosyaNo, 'F5 (dosya sayfası)');
      const d = p.getByRole('button', { name: 'Keşifsiz Teklife İzin Ver', exact: true });
      if (!(await ui.bekleVar(d, 8000))) throw new Kaldi('dosya sayfasında "Keşifsiz Teklife İzin Ver" yok');
      await d.first().scrollIntoViewIfNeeded();
      await bosForm(Y, d, 'Keşifsiz Teklife İzin Ver (gerekçe boş)');
      const firma = await ui.alanBul(p, 'Teklif İstenecek Firma');
      const secili = await firma.evaluate((e) => e.selectedOptions[0]?.text ?? '');
      if (!secili.includes(T.tohum.firmaAdi)) { Y.bulgu(`"Teklif İstenecek Firma" önerisi dolu gelmedi ("${secili}")`, `${T.tohum.firmaAdi} önerilmeli`); await ui.doldur(p, 'Teklif İstenecek Firma', T.tohum.firmaAdi); }
      await ui.doldur(p, 'Gerekçe', 'Yat yurt dışında; yerinde keşif yapılamıyor, fotoğraf ve ekspertiz raporuyla teklif hazırlanacak.');
      await ui.tikla(p, 'Keşifsiz Teklife İzin Ver');
      const kn = await ui.yokla(() => T.q1(`SELECT kimlik, is_emri_no, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' ORDER BY olusturma_zamani DESC LIMIT 1`, [S.dosya]), 10);
      if (!kn) throw new Kaldi('izinden sonra teklif isteği (keşif iş emri) firmaya gitmedi');
      S.kesifIE = kn.kimlik; S.kesifNo = kn.is_emri_no;
      const d2 = await H.dosyaDurumu(T, S); if (d2.asama !== 'Teklif') Y.bulgu(`izinden sonra dosya aşaması ${d2.asama}`, 'Teklif');
    });
    await Y.adim('Firma keşif tarihi girmeden Teknik Rapor ve Fiyat Teklifini gönderir', async () => {
      const p = await Y.gir('firma');
      await ui.firmaIsEmri(p, S.dosyaNo, 'Keşif');
      if (await p.getByLabel(/^Keşif Tarihi ve Saati/).count()) Y.bulgu('keşifsiz izinli dosyada firmadan keşif tarihi isteniyor', 'keşif tarihi ve kabul istenmemeli (U2-008)');
      await bekle(300);
      await H.kesifPaketi(Y, T, { hedefToplam: 2000 });
    });
    await Y.adim('TOD paketi onaylar, teklif sigortaya gider', async () => {
      await H.paketOnay(Y, T, { davranis: false });
      if (!(await ui.yokla(async () => (await H.teklifDurumu(T, S))?.statu === 'Gönderildi', 12))) Y.bulgu(`teklif ${(await H.teklifDurumu(T, S))?.statu}`, 'Gönderildi');
    });
  },
};
