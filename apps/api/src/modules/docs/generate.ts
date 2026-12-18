import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildOpenApi } from './openapi';

/** Writes docs/openapi.json at the repository root. Run: pnpm --filter @fitcircle/api openapi */
const out = fileURLToPath(new URL('../../../../../docs/openapi.json', import.meta.url));
writeFileSync(
  out,
  `${JSON.stringify(buildOpenApi(process.env.APP_VERSION ?? '0.1.0'), null, 2)}\n`,
);
console.log(`Wrote ${out}`);
