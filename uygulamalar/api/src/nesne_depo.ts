import { createHash, createHmac } from 'node:crypto';
import { connect } from 'node:net';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import type { Tarayici } from './depo.js';

/**
 * YG-1270, YG-1274: S3 uyumlu nesne depolama (Türkiye'de barındırılan sağlayıcı). İmza AWS Signature V4; yol biçimli adres.
 * Ortam: NESNE_DEPO_ADRESI (https://…), NESNE_DEPO_BOLGE, NESNE_DEPO_ERISIM_ANAHTARI, NESNE_DEPO_GIZLI_ANAHTAR; belge kovası NESNE_DEPO_KOVA,
 * silinemez yedek kovası YEDEK_KOVA (nesne kilidi açık), kilit süresi YEDEK_KILIT_GUN. Eksikse null döner, yerel depo kalır.
 */
/** DNT-111: nesne depolama isteği en çok 2 dakika bekler (büyük belge yüklemesi dahil). */
export const DEPO_ZAMAN_ASIMI_MS = 120_000;
export type Getir = (adres: string, s: { method: string; headers: Record<string, string>; body?: Buffer; signal?: AbortSignal }) => Promise<{ status: number; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string> }>;
export interface NesneDepo { koy(kova: string, anahtar: string, govde: Buffer, kilitBitis?: Date): Promise<void>; al(kova: string, anahtar: string): Promise<Buffer | null>; var(kova: string, anahtar: string): Promise<boolean> }

const sha = (x: Buffer | string) => createHash('sha256').update(x).digest('hex');
const hmac = (k: Buffer | string, x: string) => createHmac('sha256', k).update(x).digest();
const yolKodla = (x: string) => x.split('/').map((p) => encodeURIComponent(p)).join('/');

export function nesneDeposu(e: Record<string, string | undefined>, getir: Getir = fetch as unknown as Getir): NesneDepo | null {
  const kok = e.NESNE_DEPO_ADRESI?.replace(/\/$/, ''); const bolge = e.NESNE_DEPO_BOLGE || 'tr-1'; const ak = e.NESNE_DEPO_ERISIM_ANAHTARI; const gk = e.NESNE_DEPO_GIZLI_ANAHTAR;
  if (!kok || !ak || !gk || !/^https:\/\//.test(kok)) return null;
  const host = new URL(kok).host;
  const istek = async (method: string, kova: string, anahtar: string, govde?: Buffer, ek: Record<string, string> = {}) => {
    const simdi = new Date(); const tarih = simdi.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); const gun = tarih.slice(0, 8);
    const yol = `/${encodeURIComponent(kova)}/${yolKodla(anahtar)}`; const ozet = sha(govde ?? '');
    const basliklar: Record<string, string> = { host, 'x-amz-content-sha256': ozet, 'x-amz-date': tarih, ...ek };
    const adlar = Object.keys(basliklar).map((x) => x.toLowerCase()).sort();
    const kanonik = [method, yol, '', ...adlar.map((x) => `${x}:${String(basliklar[Object.keys(basliklar).find((k) => k.toLowerCase() === x)!]).trim()}`), '', adlar.join(';'), ozet].join('\n');
    const kapsam = `${gun}/${bolge}/s3/aws4_request`;
    const imzalanacak = ['AWS4-HMAC-SHA256', tarih, kapsam, sha(kanonik)].join('\n');
    const anahtarI = hmac(hmac(hmac(hmac(`AWS4${gk}`, gun), bolge), 's3'), 'aws4_request');
    const imza = createHmac('sha256', anahtarI).update(imzalanacak).digest('hex');
    const { host: _h, ...gidecek } = basliklar;
    return getir(`${kok}${yol}`, { method, headers: { ...gidecek, authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${kapsam}, SignedHeaders=${adlar.join(';')}, Signature=${imza}` }, body: govde, signal: AbortSignal.timeout(DEPO_ZAMAN_ASIMI_MS) }); // DNT-111: yanıt vermeyen depo eşitleme turunu kilitlemez
  };
  return {
    async koy(kova, anahtar, govde, kilitBitis) {
      const ek: Record<string, string> = { 'content-type': 'application/octet-stream' };
      if (kilitBitis) Object.assign(ek, { 'content-md5': createHash('md5').update(govde).digest('base64'), 'x-amz-object-lock-mode': 'COMPLIANCE', 'x-amz-object-lock-retain-until-date': kilitBitis.toISOString().replace(/\.\d{3}Z$/, 'Z') });
      const r = await istek('PUT', kova, anahtar, govde, ek);
      if (r.status < 200 || r.status >= 300) throw new Error(`Nesne depolama ${r.status}: ${(await r.text()).slice(0, 200)}`);
    },
    async al(kova, anahtar) { const r = await istek('GET', kova, anahtar); if (r.status === 404) return null; if (r.status !== 200) throw new Error(`Nesne depolama ${r.status}`); return Buffer.from(await r.arrayBuffer()); },
    async var(kova, anahtar) { const r = await istek('HEAD', kova, anahtar); return r.status === 200; },
  };
}

/** YG-1270: yerel içerik adresli depodaki belgeler nesne depolamaya eşitlenir (aynı anahtar, üzerine yazılmaz); eşitlenen anahtar kaydedilir. */
export async function depoEsitle(db: import('pg').Pool, e: Record<string, string | undefined>, depoKok: string, nd: NesneDepo | null = nesneDeposu(e)): Promise<number> {
  if (!nd || !e.NESNE_DEPO_KOVA) return 0;
  const { join } = await import('node:path');
  const l = (await db.query(`SELECT DISTINCT s.depo_anahtari FROM belge_surum s WHERE s.depo_anahtari IS NOT NULL AND NOT EXISTS (SELECT 1 FROM nesne_depo_kaydi n WHERE n.anahtar = s.depo_anahtari) LIMIT 200`)).rows.map((r) => r.depo_anahtari as string);
  let n = 0;
  for (const a of l) {
    const yol = join(depoKok, a); if (!existsSync(yol)) continue;
    if (!(await nd.var(e.NESNE_DEPO_KOVA, a))) await nd.koy(e.NESNE_DEPO_KOVA, a, readFileSync(yol));
    await db.query(`INSERT INTO nesne_depo_kaydi (anahtar, kova) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [a, e.NESNE_DEPO_KOVA]); n++;
  }
  return n;
}

/**
 * YG-602, YG-1270: gerçek virüs tarayıcısı (ClamAV clamd, INSTREAM). CLAMAV_ADRESI = sunucu:port. Bağlantı kurulamazsa dosya temiz sayılmaz
 * (yükleme karantinada kalır). Tanımlı değilse null; deneme tarayıcısı kalır.
 */
export function clamavTarayicisi(e: Record<string, string | undefined>): Tarayici | null {
  const m = /^([\w.-]+):(\d{2,5})$/.exec(e.CLAMAV_ADRESI ?? ''); if (!m) return null;
  return {
    ad: 'ClamAV',
    temizMi: (yol) => new Promise((ok) => {
      const s = connect(Number(m[2]), m[1]!); let yanit = ''; let bitti = false; const son = (v: boolean) => { if (!bitti) { bitti = true; s.destroy(); ok(v); } };
      s.setTimeout(60_000, () => son(false)); s.on('error', () => son(false)); s.on('data', (d) => { yanit += d.toString('latin1'); });
      s.on('end', () => son(/stream: OK/.test(yanit))); s.on('close', () => son(/stream: OK/.test(yanit)));
      s.on('connect', () => {
        s.write('zINSTREAM\0'); const a = createReadStream(yol, { highWaterMark: 64 * 1024 });
        a.on('data', (p) => { const b = Buffer.isBuffer(p) ? p : Buffer.from(p); const u = Buffer.alloc(4); u.writeUInt32BE(b.length); s.write(Buffer.concat([u, b])); });
        a.on('end', () => s.write(Buffer.alloc(4))); a.on('error', () => son(false));
      });
    }),
  };
}
