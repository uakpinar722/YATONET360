// ALTIN YOL web sunucusu: uygulamalar/web kaynağı, 127.0.0.1:5175, /api → 127.0.0.1:3012. Demo yapılandırmasına (vite.config.ts, 5173 → 3001) dokunmaz.
// Önbellek takımın git dışı klasörüne yazılır (node_modules bağlantısı üzerinden başka depoya yazılmaz).
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { API_PORT, CALISMA, KOK_DIZIN, WEB_PORT } from './ortam.mjs';

export default {
  root: join(KOK_DIZIN, 'uygulamalar', 'web'),
  cacheDir: join(CALISMA, 'vite-onbellek'),
  plugins: [react()],
  logLevel: 'warn',
  server: { host: '127.0.0.1', port: WEB_PORT, strictPort: true, proxy: { '/api': `http://127.0.0.1:${API_PORT}` }, fs: { strict: false } },
};
