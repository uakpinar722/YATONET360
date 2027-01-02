// Y4: Teslim. (A) Dosya Sorumlusunun onaysız teslim istisnası: Tutanak Hatırlat → Teslim Alan, Teslim Fotoğrafı → Onaysız Teslimi Kaydet.
// (B) Yat sahibinin teslim onayı (e-posta kodu). İki dosya tohumda teslim aşamasına getirilmiştir (teslim kaydı: Onay Bekliyor).
import { Kaldi, bekle } from '../cerceve.mjs';
import { f5, geriTusu, telefon } from '../davranis.mjs';
import { jpg } from '../dosyalar.mjs';
import * as ui from '../ui.mjs';
import * as H from './hasar_adimlari.mjs';
import { bulunamadiDenetle } from './ekran_gezintisi.mjs';

const teslim = (T, d) => T.q1(`SELECT durum FROM teslim_kaydi WHERE dosya_ref = $1 ORDER BY olusturma_zamani DESC LIMIT 1`, [d]);

export default {
  kod: 'Y4', ad: 'Teslim: onaysız teslim istisnası ve yat sahibi onayı',
  async calistir(Y, T) {
    const S = Y.S; const A = T.tohum.dosyalar.y4a; const B = T.tohum.dosyalar.y4b;
    await Y.adim('A · GMY tutanağı hatırlatır ve onaysız teslimi kaydeder', async () => {
      Object.assign(S, { dosya: A.kimlik, dosyaNo: A.dosyaNo });
      const p = await Y.gir('gmy');
      await ui.dosyaAc(p, A.dosyaNo); Y.acikDosyaNo = A.dosyaNo;
      const b = await ui.bolum(p, 'Teslim');
      await ui.tikla(b, 'Tutanak Hatırlat');
      await ui.doldur(b, 'Teslim Alan Türü', 'Yat Sahibi');
      await ui.doldur(b, 'Teslim Alan', 'Deneme Yat Sahibi');
      const kaydet = b.getByRole('button', { name: 'Onaysız Teslimi Kaydet', exact: true });
      if (!(await kaydet.first().isDisabled())) Y.bulgu('teslim fotoğrafı seçilmeden "Onaysız Teslimi Kaydet" soluk değil', 'fotoğraf zorunlu');
      const foto = await ui.alanBul(b, 'Teslim Fotoğrafı');
      const tur = await foto.evaluate((e) => `${e.tagName}:${e.type}`);
      if (/file/.test(tur)) { await foto.setInputFiles(jpg('teslim')); await bekle(2500); }
      else if (/SELECT/.test(tur)) { const v = await foto.evaluate((e) => [...e.options].filter((o) => o.value).map((o) => o.value)); if (!v.length) throw new Kaldi('"Teslim Fotoğrafı" listesinde seçilecek belge yok'); await foto.selectOption(v[0]); }
      await ui.tikla(b, 'Onaysız Teslimi Kaydet');
      if (!(await ui.yokla(async () => (await teslim(T, A.kimlik))?.durum === 'Teslim Edildi - Onay Verilmedi', 10))) throw new Kaldi(`teslim kaydı ${(await teslim(T, A.kimlik))?.durum} (beklenen: Teslim Edildi - Onay Verilmedi)`);
      if ((await T.q1(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod = 'ONY-27' AND durum = 'Bekliyor'`, [A.kimlik]))) Y.bulgu('onaysız teslimden sonra yat sahibinin teslim onayı açık kaldı', 'kapanmalı');
      if (!(await ui.yokla(async () => (await H.dosyaDurumu(T, S)).statu === 'Teknik Kapalı', 20))) Y.bulgu(`onaysız teslimden sonra dosya ${(await H.dosyaDurumu(T, S)).statu}`, 'kendiliğinden Teknik Kapalı');
      // Şüphe 1 (K47): teslimi tamamlanan dosyada Dosya Sorumlusu "Teslimi Başlat" görmemeli (dosya yeniden açılır, bölüm güncel veriyle okunur).
      await ui.anaSayfa(p); await ui.dosyaAc(p, A.dosyaNo);
      await H.teslimiBaslatYok(Y, await ui.bolum(p, 'Ödeme ve Fatura'), A.dosyaNo);
    });
    await Y.adim('A · Yat sahibinin ekranında onaysız teslim edilen dosya için onay isteği kalmaz', async () => {
      const p = await Y.gir('ys'); await ui.anaSayfa(p);
      const satir = p.locator(':is(div, tr, li, section)').filter({ hasText: A.dosyaNo }).filter({ has: p.getByRole('button', { name: 'İncele ve Onayla', exact: true }) });
      if (await satir.count()) Y.bulgu(`onaysız teslimden sonra yat sahibinin ana sayfasında ${A.dosyaNo} için "İncele ve Onayla" duruyor`, 'onay isteği kalkmalı');
    });
    await Y.adim('B · Yat sahibi teslim tutanağını onaylar (F5, geri tuşu, telefon)', async () => {
      Object.assign(S, { dosya: B.kimlik, dosyaNo: B.dosyaNo });
      const p = await Y.gir('ys'); await ui.anaSayfa(p);
      await telefon(Y, 'yat sahibi ana sayfa (onay bekleyen)');
      await H.teslimOnayi(Y, T);
      // P-2: tarayıcının geri ve ileri tuşuyla tamamlanmış onay ekranına dönülür; hata (404, "bulunamadı") değil "Onayınız Alınmıştır" görünmeli.
      await p.goBack({ waitUntil: 'load' }).catch(() => null); await bekle(1500);
      await p.goForward({ waitUntil: 'load' }).catch(() => null); await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await bekle(1500);
      await bulunamadiDenetle(Y, 'P-2 tamamlanmış onaya geri dönüş');
      if (!(await ui.bekleVar(p.getByText(/Onayınız Alınmıştır|Onayınız alınmıştır/), 6000))) Y.bulgu('P-2: tamamlanmış onaya geri dönülünce "Onayınız Alınmıştır" görünümü çıkmadı', 'nazik "Onayınız alınmıştır" görünümü');
      await f5(Y, /Ana Sayfa|Dosyalarım|Hoş Geldiniz/, 'F5 (onaydan sonra)');
      await bulunamadiDenetle(Y, 'P-2 onaydan sonra F5');
      await geriTusu(Y, 'Geri tuşu (onaydan sonra)');
      await bulunamadiDenetle(Y, 'P-2 onaydan sonra geri tuşu');
    }, { bagimsiz: true });
  },
};
