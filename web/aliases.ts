import { fileURLToPath } from 'node:url';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** The shared package is read from its TypeScript source, so it is trimmed and never stale (research R2). */
export const aliases = [
  { find: '@two-cents/shared/contracts', replacement: path('../packages/shared/src/contracts/index.ts') },
  { find: '@two-cents/shared/domain', replacement: path('../packages/shared/src/domain/index.ts') },
  { find: /^@\//, replacement: `${path('./src')}/` },
];
