import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const apiDir = path.join(rootDir, 'app', 'api');
const stashedApiDir = path.join(rootDir, '.kova-stashed-api');
const middlewareFile = path.join(rootDir, 'middleware.ts');
const stashedMiddlewareFile = path.join(rootDir, '.kova-stashed-middleware.ts');
const outDir = path.join(rootDir, 'out');
const mobileOutDir = path.join(rootDir, 'dist-mobile');

const apiOrigin = (process.env.NEXT_PUBLIC_KOVA_API_ORIGIN || 'https://kova.harshthakur750556.workers.dev')
  .trim()
  .replace(/\/+$/, '');

if (fs.existsSync(stashedApiDir) || fs.existsSync(stashedMiddlewareFile)) {
  console.error('Found leftover stashed API or middleware file; aborting to avoid overwriting.');
  process.exit(1);
}

let stashed = false;
let stashedMw = false;
try {
  // Static Next.js export cannot compile server-only app/api route handlers or edge middleware; stash temporarily
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, stashedApiDir);
    stashed = true;
  }
  if (fs.existsSync(middlewareFile)) {
    fs.renameSync(middlewareFile, stashedMiddlewareFile);
    stashedMw = true;
  }

  fs.rmSync(path.join(rootDir, '.next'), { recursive: true, force: true });
  fs.rmSync(path.join(rootDir, 'tsconfig.tsbuildinfo'), { force: true });
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.rmSync(mobileOutDir, { recursive: true, force: true });

const isBetaClone =
  process.env.KOVA_BETA_CLONE === '1' ||
  process.env.KOVA_BETA_CLONE === 'true' ||
  process.env.NEXT_PUBLIC_KOVA_BETA_BUILD === '1';

  console.log(`Building standalone Android web bundle with API origin: ${apiOrigin}${isBetaClone ? ' (BETA CLONE)' : ''}`);
  execSync('npx next build', {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      KOVA_MOBILE_EXPORT: '1',
      NEXT_PUBLIC_KOVA_APP_TARGET: 'android',
      NEXT_PUBLIC_KOVA_API_ORIGIN: apiOrigin,
      NEXT_PUBLIC_KOVA_BETA_BUILD: isBetaClone ? '1' : '0',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  });

  if (!fs.existsSync(path.join(outDir, 'index.html'))) {
    throw new Error('Static mobile export did not produce out/index.html');
  }

  fs.cpSync(outDir, mobileOutDir, { recursive: true });
  console.log(`Prepared standalone mobile web bundle in ${mobileOutDir}`);
} finally {
  if (stashed && fs.existsSync(stashedApiDir)) {
    fs.renameSync(stashedApiDir, apiDir);
  }
  if (stashedMw && fs.existsSync(stashedMiddlewareFile)) {
    fs.renameSync(stashedMiddlewareFile, middlewareFile);
  }
}
