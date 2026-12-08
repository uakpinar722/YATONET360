import type { Pool } from 'pg';
import { bildir, birKez } from './bildirim.js';
import { rolId } from './ihbar.js';
import { rolSahipleri } from './makam.js';

/**
 * YG-961 (GÖS-1), CEO Asistanı "Yönetim eylemi takip oranı": hedef tarihi geçen ve görevi kapanmamış yönetim toplantısı kararları (TPL-03/04/05) için
 * vade + 1 iş günü içinde karar sahibine ve CEO'ya bir kez hatırlatma gider (olay: karar-gecikme:<karar>); gösterge bu kaydı sayar.
 */
export async function kararGecikmeHatirlat(db: Pool, simdi = new Date()): Promise<number> {
  const bugun = new Date(simdi.getTime() + 3 * 3_600_000).toISOString().slice(0, 10); let n = 0;
  const l = (await db.query(`SELECT tk.kimlik, tk.metin, tk.sorumlu_ref, tk.hedef_tarih::text hedef, t.konu FROM toplanti_karar tk JOIN toplanti t ON t.kimlik = tk.toplanti_ref LEFT JOIN is_karti k ON k.kimlik = tk.is_karti_ref
    WHERE t.tpl_kod IN ('TPL-03', 'TPL-04', 'TPL-05') AND t.durum <> 'İptal' AND tk.hedef_tarih IS NOT NULL AND tk.hedef_tarih < $1::date AND k.kapanma_zamani IS NULL`, [bugun])).rows;
  if (!l.length) return 0;
  const ceo = await rolSahipleri(db, await rolId(db, 'CEO'));
  for (const x of l) {
    if (!(await birKez(db, 'karar_gecikme', x.kimlik))) continue;
    await bildir(db, { olay: `karar-gecikme:${x.kimlik}`, kullanicilar: [...new Set([x.sorumlu_ref, ...ceo].filter(Boolean))], baslik: `Yönetim Kararı Gecikti · ${x.konu}`.slice(0, 150), ozet: `${String(x.metin).slice(0, 150)} · Hedef ${x.hedef.split('-').reverse().join('.')}`, oncelik: 'Yüksek' }, simdi); n++;
  }
  return n;
}
