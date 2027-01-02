// Y6: Bütün iç rollerin Bugün ekranı ve ana menü sayfaları açılıyor; hata ve 4xx/5xx yok (yetkisiz istek 403 ayrıca işaretlenir).
// Altı deneme kişisi (R01 dağılımı) kendi girişiyle; her etkin iç rol, üst satırdaki "Rolü Önizle" seçimiyle (tek rollü önizleme hesabı).
import { bekle, Kaldi } from '../cerceve.mjs';
import { telefon } from '../davranis.mjs';
import * as ui from '../ui.mjs';
import { bulunamadiDenetle, menuGez } from './ekran_gezintisi.mjs';

const KISILER = [['gmy', 'GMY'], ['tod', 'TOD'], ['hud', 'HUD'], ['tid', 'TİD'], ['spd', 'SPD'], ['ceo', 'CEO']];

export default {
  kod: 'Y6', ad: 'İç roller: Bugün ekranı ve ana menü sayfaları',
  async calistir(Y, T) {
    for (const [k, ad] of KISILER) {
      await Y.adim(`${ad} (deneme kişisi) · Bugün ve menü`, async () => {
        const p = await Y.gir(k); await ui.anaSayfa(p); await bulunamadiDenetle(Y, 'Bugün');
        if (k === 'gmy') await telefon(Y, 'GMY Bugün');
        await menuGez(Y);
      }, { bagimsiz: true });
    }
    // Rol önizleme: CEO girişinde üst satırdaki seçim kutusu; her seçimde sayfa o rolün önizleme hesabıyla yeniden açılır.
    const p = await Y.gir('ceo');
    const roller = await p.locator('#rol-onizle option').evaluateAll((l) => l.filter((o) => o.value).map((o) => ({ e: o.value, ad: o.textContent.trim() })));
    if (!roller.length) { Y.takimHatasi('"Rolü Önizle" listesinde rol yok'); return; }
    for (const r of roller) {
      await Y.adim(`${r.ad} (rol önizleme) · Bugün ve menü`, async () => {
        const s = p.locator('#rol-onizle');
        if (!(await ui.bekleVar(s, 8000))) throw new Kaldi('üst satırda "Rolü Önizle" seçim kutusu yok');
        await s.selectOption(r.e); await bekle(1500); await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await bekle(800);
        Y.kisi = 'ceo'; // önizleme hesabı; çıkış yine üst satırdan
        await ui.anaSayfa(p); await bulunamadiDenetle(Y, `${r.ad} Bugün`);
        await menuGez(Y);
      }, { bagimsiz: true });
    }
  },
};
