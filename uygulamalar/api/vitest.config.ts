import { defineConfig } from 'vitest/config';

// TT-1b: çalıştırma bitince test veri tabanları kaldırılır (test/vt_temizlik.ts); incelemek için TEST_VT_KORU=1.
export default defineConfig({ test: { fileParallelism: false, testTimeout: 30_000, hookTimeout: 120_000, globalSetup: ['./test/vt_temizlik.ts'] } });
