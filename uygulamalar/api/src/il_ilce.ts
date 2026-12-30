import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { KOK } from './ayarlar.js';

/**
 * LST-1 (CEO 30.12.2026, K4, K5): il ve ilçe listesi resmî kaynaktan (T.C. İçişleri Bakanlığı Mülki İdare Envanteri) veri/il_ilce.tsv dosyasındadır; ilçe ile
 * bağlıdır (Seçenek B). Adlar Türkçe ilk harf büyük yazılır ("İstanbul", "Kemalpaşa"). Dosya açılışta bir kez okunur; il plaka sırasıyla, ilçe il içi sırasıyla.
 * Liste genele açıktır (çözüm ortağı başvurusu oturumsuz doldurulur).
 */
type IlIlce = { iller: string[]; ilceler: Map<string, string[]> };
let onbellek: IlIlce | null = null;
export function ilIlce(): IlIlce {
  if (onbellek) return onbellek;
  const iller: string[] = []; const ilceler = new Map<string, string[]>();
  for (const l of readFileSync(join(KOK, 'veri', 'il_ilce.tsv'), 'utf8').split(/\r?\n/).slice(1)) {
    const [, il, ilce] = l.split('\t'); if (!il || !ilce) continue;
    if (!ilceler.has(il)) { iller.push(il); ilceler.set(il, []); }
    ilceler.get(il)!.push(ilce);
  }
  return (onbellek = { iller, ilceler });
}
/** Türkçe büyük / küçük harf duyarsız karşılaştırma anahtarı. */
export const trAnahtar = (x: string) => x.trim().toLocaleUpperCase('tr').replace(/\s+/g, ' ');
/** Yazılan il adının listedeki yazımı (bulunamazsa null). */
export function ilBul(x: string | null | undefined): string | null { const a = trAnahtar(x ?? ''); return ilIlce().iller.find((il) => trAnahtar(il) === a) ?? null; }

export function ilIlceYollari(s: FastifyInstance) {
  // GET /il-ilce → { iller }; GET /il-ilce?il=İzmir → { il, ilceler } (il adı büyük / küçük harf duyarsız; bilinmeyen ilde boş liste).
  s.get('/il-ilce', async (i) => {
    const q = (i.query ?? {}) as { il?: string }; const v = ilIlce();
    if (!q.il) return { iller: v.iller };
    const il = ilBul(q.il); return { il, ilceler: il ? v.ilceler.get(il)! : [] };
  });
}
