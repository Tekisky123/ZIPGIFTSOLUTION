import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

let hasClient = false;
try {
  const pkgPath = require.resolve('@prisma/client/package.json');
  const dotPrismaDts = path.resolve(path.dirname(pkgPath), '../../.prisma/client/index.d.ts');
  hasClient = fs.existsSync(dotPrismaDts);
} catch {
  hasClient = false;
}

// Always regenerate Prisma Client on Linux/Railway builds, or when missing on Windows
if (process.platform !== 'win32' || !hasClient) {
  execSync('pnpm exec prisma generate', { stdio: 'inherit' });
}
