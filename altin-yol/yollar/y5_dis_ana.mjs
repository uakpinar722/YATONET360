// Y5: Bütün dış kullanıcıların ana sayfası ve menü sayfaları TR ve EN açılıyor; sayfa hatası, 4xx/5xx, "bulunamadı" yok; EN'de Türkçe düğme/başlık kalmıyor (özel adlar hariç).
import { bekle } from '../cerceve.mjs';
import { telefon } from '../davranis.mjs';
import * as ui from '../ui.mjs';
import { bulunamadiDenetle, dilSec, ingilizceDenetle, menuGez } from './ekran_gezintisi.mjs';

const DIS = [['ys', 'Yat sahibi'], ['acente', 'Acente'], ['kurumsal', 'Kurumsal müşteri'], ['sigorta', 'Sigorta'], ['eksper', 'Eksper'], ['firma', 'Firma (çözüm ortağı)'], ['tesis', 'Tesis'], ['tedarikci', 'Tedarikçi'], ['muhasebe', 'Muhasebe hizmeti']];

export default {
  kod: 'Y5', ad: 'Dış kullanıcı ana sayfaları ve menüleri (TR ve EN)',
  async calistir(Y, T) {
    for (const [k, ad] of DIS) {
      await Y.adim(`${ad} · TR ana sayfa ve menü sayfaları`, async () => {
        const p = await Y.gir(k);
        await ui.anaSayfa(p); await bulunamadiDenetle(Y, 'Ana sayfa');
        await telefon(Y, `${ad} ana sayfa`);
        await menuGez(Y);
      }, { bagimsiz: true });
      await Y.adim(`${ad} · EN ana sayfa ve menü sayfaları`, async () => {
        const p = await Y.gir(k);
        try {
          await dilSec(Y, 'en');
          await ui.anaSayfa(p); await bulunamadiDenetle(Y, 'Home');
          await ingilizceDenetle(Y, T, 'Ana sayfa');
          const adlar = await menuGez(Y);
          // Deneme Senaryoları deneme ortamına özgü sayfadır; EN denetimine girmez.
          for (const m of adlar.filter((x) => !/^(Trial Scenarios|Deneme Senaryoları)$/.test(x))) { const d = p.locator('nav').getByRole('button', { name: m, exact: true }); if (!(await d.count())) continue; await d.first().click(); await p.waitForLoadState('networkidle').catch(() => {}); await bekle(500); await ingilizceDenetle(Y, T, `"${m}" sayfası`); }
        } finally { await dilSec(Y, 'tr').catch(() => Y.takimHatasi(`${ad}: dil Türkçeye geri alınamadı`)); }
      }, { bagimsiz: true });
    }
  },
};
