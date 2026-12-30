import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: { proxy: { '/api': `http://localhost:${process.env.API_PORT ?? '4000'}` } },
  build: { outDir: '../dist', emptyOutDir: true },
  test: { environment: 'node', include: ['../server/src/**/*.test.ts'], exclude: ['node_modules', 'dist'], pool: 'threads', maxWorkers: 1, minWorkers: 1 },
});
