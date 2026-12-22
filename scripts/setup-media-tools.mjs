import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const binDir = path.join(rootDir, 'bin');
fs.mkdirSync(binDir, { recursive: true });

const isWin = process.platform === 'win32';
const ytdlpName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
const ytdlpDest = path.join(binDir, ytdlpName);
const ytdlpUrl = isWin
  ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
  : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

async function downloadFile(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed (${res.status}) from ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  if (!isWin) fs.chmodSync(dest, 0o755);
}

function hasCommand(cmd) {
  try {
    execFileSync(isWin ? 'where' : 'which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!fs.existsSync(ytdlpDest)) {
    console.log(`Downloading ${ytdlpName} into ${binDir}...`);
    await downloadFile(ytdlpUrl, ytdlpDest);
    console.log(`Installed ${ytdlpDest}`);
  } else {
    console.log(`yt-dlp already installed at ${ytdlpDest}`);
  }

  const aria2Dest = path.join(binDir, isWin ? 'aria2c.exe' : 'aria2c');
  if (fs.existsSync(aria2Dest) || hasCommand('aria2c')) {
    console.log('aria2c detected — fast multi-connection downloads enabled.');
  } else {
    console.log(
      'Optional: install aria2c for faster parallel background downloads:\n' +
        '  Linux (Debian/Ubuntu): sudo apt-get install -y aria2\n' +
        '  macOS (Homebrew):      brew install aria2\n' +
        '  Windows (winget):      winget install aria2.aria2',
    );
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
