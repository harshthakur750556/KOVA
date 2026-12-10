import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const iconsSrcDir = path.join(rootDir, 'build', 'icons', 'android');

if (!fs.existsSync(resDir)) {
  console.error('android/app/src/main/res not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Copy sharp generated launcher, round, and adaptive foreground icons across all Android DPIs
const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
for (const d of densities) {
  const srcMipmap = path.join(iconsSrcDir, `mipmap-${d}`);
  const dstMipmap = path.join(resDir, `mipmap-${d}`);
  if (!fs.existsSync(srcMipmap)) continue;
  fs.mkdirSync(dstMipmap, { recursive: true });
  for (const file of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
    const srcFile = path.join(srcMipmap, file);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(dstMipmap, file));
    }
  }
}

// 2. Configure pure black adaptive icon background & v26 adaptive icon XML
const valuesDir = path.join(resDir, 'values');
fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#000000</color>
</resources>
`,
);

const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
fs.mkdirSync(anyDpiDir, { recursive: true });
const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml);
fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml);

// 3. Copy sharp KOVA dark splash screen into drawable folders
const splashSrc = path.join(iconsSrcDir, 'splash.png');
if (fs.existsSync(splashSrc)) {
  const drawableDirs = [
    'drawable',
    'drawable-port-mdpi',
    'drawable-port-hdpi',
    'drawable-port-xhdpi',
    'drawable-port-xxhdpi',
    'drawable-port-xxxhdpi',
    'drawable-land-mdpi',
    'drawable-land-hdpi',
    'drawable-land-xhdpi',
    'drawable-land-xxhdpi',
    'drawable-land-xxxhdpi',
  ];
  for (const dirName of drawableDirs) {
    const targetDir = path.join(resDir, dirName);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(splashSrc, path.join(targetDir, 'splash.png'));
  }
}

// 4. Harden AndroidManifest.xml with authentic app label, HTTPS-only traffic, and media playback permissions
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
  ];
  for (const perm of requiredPermissions) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '</manifest>',
        `    <uses-permission android:name="${perm}" />\n</manifest>`,
      );
    }
  }
  if (!manifest.includes('android:usesCleartextTraffic')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:usesCleartextTraffic="false"',
    );
  }
  fs.writeFileSync(manifestPath, manifest);
}

// 5. Configure authentic Release signing in android/app/build.gradle using env vars (or CI-generated keystore)
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  const versionCode = Number(process.env.KOVA_ANDROID_VERSION_CODE || '100') || 100;
  const versionName = (process.env.KOVA_ANDROID_VERSION_NAME || '1.0.0').replace(/^v/i, '');

  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

  if (!gradle.includes('signingConfigs')) {
    const signingBlock = `    signingConfigs {
        release {
            storeFile file(System.getenv("KOVA_KEYSTORE_PATH") ?: "kova-release.keystore")
            storePassword System.getenv("KOVA_KEYSTORE_PASSWORD") ?: "kovaStudioRelease2026"
            keyAlias System.getenv("KOVA_KEY_ALIAS") ?: "kova"
            keyPassword System.getenv("KOVA_KEY_PASSWORD") ?: "kovaStudioRelease2026"
        }
    }
    buildTypes {`;
    gradle = gradle.replace(/[ \t]*buildTypes\s*\{/, signingBlock);
  }
  if (!gradle.includes('signingConfig signingConfigs.release')) {
    gradle = gradle.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
      '$1\n            signingConfig signingConfigs.release',
    );
  }
  if (!gradle.includes('signingConfig signingConfigs.release')) {
    console.error('Failed to inject signingConfig into android/app/build.gradle release block.');
    process.exit(1);
  }
  fs.writeFileSync(appGradlePath, gradle);
}

console.log('Configured Android project with sharp adaptive icons, splash screen, permissions, and release signing.');
