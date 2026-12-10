import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const standaloneSrc = path.join(rootDir, '.next', 'standalone');
const staticSrc = path.join(rootDir, '.next', 'static');
const publicSrc = path.join(rootDir, 'public');
const outDir = path.join(rootDir, 'dist-standalone');

if (!fs.existsSync(path.join(standaloneSrc, 'server.js'))) {
  console.error('Error: .next/standalone/server.js not found. Run `npm run build` first.');
  process.exit(1);
}

const SKIP_SEGMENTS = new Set([
  'dist-desktop',
  'dist-mobile',
  'dist-standalone',
  '.playwright-cli',
  'android',
  '.git',
  'build',
  '.bin',
]);

function shouldCopyEntry(srcPath) {
  const base = path.basename(srcPath);
  if (SKIP_SEGMENTS.has(base)) return false;
  try {
    const stat = fs.lstatSync(srcPath);
    if (stat.isSymbolicLink()) {
      // Skip broken symlinks so dereference:true never fails on Windows or Linux
      fs.statSync(srcPath);
    }
    return true;
  } catch {
    return false;
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(standaloneSrc, outDir, {
  recursive: true,
  dereference: true,
  filter: shouldCopyEntry,
});

const targetStatic = path.join(outDir, '.next', 'static');
fs.mkdirSync(path.dirname(targetStatic), { recursive: true });
fs.cpSync(staticSrc, targetStatic, { recursive: true, dereference: true });

if (fs.existsSync(publicSrc)) {
  fs.cpSync(publicSrc, path.join(outDir, 'public'), {
    recursive: true,
    dereference: true,
    filter: shouldCopyEntry,
  });
}

console.log(`Prepared standalone desktop server bundle in ${outDir}`);
