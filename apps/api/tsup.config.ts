import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/database/scripts/init.ts', 'src/database/scripts/seed.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Bundle the TypeScript workspace package; keep real npm dependencies external.
  noExternal: ['@fitcircle/shared'],
});
