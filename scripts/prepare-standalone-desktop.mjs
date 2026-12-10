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

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(standaloneSrc, outDir, { recursive: true, dereference: true });

const targetStatic = path.join(outDir, '.next', 'static');
fs.mkdirSync(path.dirname(targetStatic), { recursive: true });
fs.cpSync(staticSrc, targetStatic, { recursive: true, dereference: true });

if (fs.existsSync(publicSrc)) {
  fs.cpSync(publicSrc, path.join(outDir, 'public'), { recursive: true, dereference: true });
}

// Remove any giant unnecessary release binaries or test artifacts from bundled standalone payload
for (const junk of [
  path.join(outDir, 'dist-desktop'),
  path.join(outDir, 'dist-mobile'),
  path.join(outDir, '.playwright-cli'),
  path.join(outDir, 'android'),
]) {
  fs.rmSync(junk, { recursive: true, force: true });
}

console.log(`Prepared standalone desktop server bundle in ${outDir}`);
