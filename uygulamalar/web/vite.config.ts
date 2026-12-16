import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // DNM-2 (CEO 10.12.2026): yerel deneme ortamı ngrok tüneliyle diğer kişilere açılabilir; yalnız geliştirme sunucusu içindir.
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:3001' }, allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.trycloudflare.com'] },
});
