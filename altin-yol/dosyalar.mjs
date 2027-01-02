// Yollarda yüklenen deneme dosyaları (kamera ile çekilmiş JPG ve PDF). Git dışı .calisma/dosyalar altına yazılır.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CALISMA } from './ortam.mjs';

const DIZIN = join(CALISMA, 'dosyalar'); mkdirSync(DIZIN, { recursive: true });
let n = 0;
export const jpg = (ad) => { const y = join(DIZIN, `${ad}_${Date.now()}_${++n}.jpg`); writeFileSync(y, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(`${ad}${Math.random()}`)])); return y; };
export const pdf = (ad) => { const y = join(DIZIN, `${ad}_${Date.now()}_${++n}.pdf`); writeFileSync(y, `%PDF-1.4 ${ad} ${Math.random()}`); return y; };
