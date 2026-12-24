import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { acilisKancasi } from './dosya.js';
import { onayMakami, rolSahipleri } from './makam.js';
import { EKIP_MUDURU } from './birim.js';

type Db = Pool | PoolClient;
// DNT-206: R01'de Yönetici ve Müdür Yardımcısı kademesi yoktur (kurulum.ts kademeBul); birimdeki tek ara kademe Müdürdür.
const SIRA: Record<string, number> = { 'Müdür': 3, 'Direktör': 4 };

/** YG-1555: rolün üstündeki dolu kademeler (birim Müdürü, bağlı Direktör); boş kademe atlanır. */
export async function silsileUstleri(db: Db, rol: string, dahil = false): Promise<string[]> {
  const r = (await db.query(`SELECT rol_adi, rol_sahibi_birim, kademe FROM rol WHERE kimlik = $1`, [rol])).rows[0]; if (!r) return [];
  const sira = SIRA[r.kademe] ?? 0; const roller: string[] = dahil ? [rol] : [];
  // ORG-B1 (CEO 24.12.2026): birim direktörlüktür; ekip üyesinin Müdürü EKIP_MUDURU'dan gelir (Dosya Sorumlusu → Operasyon Müdürü; Teknik Uzman, Saha Koordinatörü → Teknik Müdür).
  const ekipMuduru = EKIP_MUDURU[r.rol_adi] ? (await db.query(`SELECT kimlik FROM rol WHERE rol_adi = $1 AND rol_durumu = 'Aktif'`, [EKIP_MUDURU[r.rol_adi]])).rows[0]?.kimlik as string | undefined : undefined;
  if (ekipMuduru && SIRA['Müdür']! > sira) roller.push(ekipMuduru);
  if (sira < 4) {
    const mudur = r.kademe === 'Müdür' ? rol : ekipMuduru;
    // R01: Müdürlüğü olmayan birimde (uzmanlar) bağlı Direktör doğrudan bilgilenir.
    const d = mudur ? await onayMakami(db, mudur).catch(() => null) : ['Uzman', 'Uygulama', 'Sorumlu'].includes(r.kademe) ? await onayMakami(db, rol).catch(() => null) : null;
    if (d && d !== rol) roller.push(d);
  }
  const kisiler = new Set<string>();
  for (const x of roller) for (const k of await rolSahipleri(db, x)) kisiler.add(k);
  return [...kisiler];
}

/** Bilgi bildirimidir, onay adımı değildir. */
export async function silsileBildir(db: Db, rol: string, g: { olay: string; baslik: string; ozet?: string | null; oncelik?: string }, haric: string[] = []): Promise<number> {
  const k = (await silsileUstleri(db, rol)).filter((x) => !haric.includes(x));
  if (k.length) await bildir(db, { olay: g.olay, kullanicilar: k, baslik: g.baslik, ozet: g.ozet ?? null, oncelik: g.oncelik });
  return k.length;
}

// YG-1555: yeni dosyada Normal ve Planlı öncelikte Operasyon Müdürü ve Teknik Müdüre; Kritik ve Yüksekte iki silsilenin tamamına bilgi.
acilisKancasi(async (c, dosya, _web, yapan) => {
  const d = (await c.query(`SELECT dosya_no, oncelik, kisa_teknik_tanim FROM dosya WHERE kimlik = $1`, [dosya])).rows[0]; if (!d) return;
  const rol = async (ad: string) => (await c.query(`SELECT kimlik FROM rol WHERE rol_adi = $1`, [ad])).rows[0]?.kimlik as string | undefined;
  const oy = await rol('Operasyon Müdürü'); const ty = await rol('Teknik Müdür');
  const kisiler = new Set<string>();
  for (const r of [oy, ty]) if (r) {
    for (const k of await rolSahipleri(c, r)) kisiler.add(k);
    if (d.oncelik === 'Kritik' || d.oncelik === 'Yüksek') for (const k of await silsileUstleri(c, r)) kisiler.add(k);
  }
  kisiler.delete(yapan);
  if (kisiler.size) await bildir(c, { olay: `yeni-dosya-bilgi:${dosya}`, kullanicilar: [...kisiler], baslik: `Yeni Dosya: ${d.dosya_no}`, ozet: d.kisa_teknik_tanim ? String(d.kisa_teknik_tanim).slice(0, 120) : null, oncelik: d.oncelik });
});
