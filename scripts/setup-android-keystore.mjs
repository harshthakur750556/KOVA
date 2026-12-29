import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const targetDir = path.join(os.homedir(), '.kova-signing');
const keystorePath = path.join(targetDir, 'kova-release.keystore');
const alias = 'kova';

fs.mkdirSync(targetDir, { recursive: true });

if (fs.existsSync(keystorePath)) {
  console.log(`Keystore already exists at ${keystorePath}`);
  console.log('To generate a fresh one, move or delete the existing file first.');
  process.exit(0);
}

const password = crypto.randomBytes(18).toString('base64url');

try {
  execFileSync(
    'keytool',
    [
      '-genkeypair',
      '-noprompt',
      '-storetype',
      'PKCS12',
      '-keystore',
      keystorePath,
      '-alias',
      alias,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      password,
      '-keypass',
      password,
      '-dname',
      'CN=KOVA, OU=Studio, O=xeno, L=Global, S=Global, C=US',
    ],
    { stdio: 'inherit' },
  );
} catch {
  console.error('Failed to run `keytool`. Ensure Java JDK 17+ is installed and on your PATH.');
  process.exit(1);
}

const b64 = fs.readFileSync(keystorePath).toString('base64');
const fingerprintOut = execFileSync(
  'keytool',
  ['-list', '-v', '-keystore', keystorePath, '-alias', alias, '-storepass', password],
  { encoding: 'utf8' },
);
const fingerprints = fingerprintOut
  .split(/\r?\n/)
  .filter((line) => /SHA1:|SHA256:/.test(line))
  .map((line) => line.trim());

console.log('\nCreated permanent KOVA Android release keystore (kept outside git):');
console.log(`  Path: ${keystorePath}\n`);
console.log('Add these 4 repository secrets in GitHub → Settings → Secrets and variables → Actions:');
console.log(`  ANDROID_KEYSTORE_BASE64   = <paste the line below>`);
console.log(`  ANDROID_KEYSTORE_PASSWORD = ${password}`);
console.log(`  ANDROID_KEY_ALIAS         = ${alias}`);
console.log(`  ANDROID_KEY_PASSWORD      = ${password}\n`);
console.log('ANDROID_KEYSTORE_BASE64:');
console.log(b64);
if (fingerprints.length > 0) {
  console.log('\nRegister BOTH SHA-1 and SHA-256 fingerprints in Firebase Console for BOTH Android apps:');
  console.log('  - com.xeno.kova (Stable)');
  console.log('  - com.xeno.kova.beta (Developer Beta)');
  for (const fp of fingerprints) console.log(`  ${fp}`);
}
console.log('\nImportant next steps:');
console.log(`  1. Back up ${keystorePath} and its password safely (losing it breaks future in-place APK upgrades).`);
console.log('  2. After the first CI build with persistentKeystore: true, do one final uninstall/reinstall on your device.');
console.log('  3. Optionally set GitHub repo variable KOVA_REQUIRE_PERSISTENT_KEYSTORE=true once the 4 secrets are saved so CI fails loudly if they are ever missing.');
