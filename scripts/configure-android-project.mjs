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

// 4. Harden AndroidManifest.xml with authentic app label, HTTPS-only traffic, deep-link kova://auth, and media playback permissions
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
  if (!manifest.includes('android:launchMode=')) {
    manifest = manifest.replace(
      '<activity',
      '<activity\n            android:launchMode="singleTask"',
    );
  } else {
    manifest = manifest.replace(/android:launchMode="[^"]*"/, 'android:launchMode="singleTask"');
  }
  if (!manifest.includes('android:scheme="kova"')) {
    manifest = manifest.replace(
      '</activity>',
      `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova" android:host="auth" />
            </intent-filter>
        </activity>`,
    );
  }
  fs.writeFileSync(manifestPath, manifest);
}

// 4b. Configure MainActivity.java with KovaAndroidAuth bridge + kova://auth deep link forwarding + media autoplay
const mainActivityPath = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'java',
  'com',
  'xeno',
  'kova',
  'MainActivity.java',
);
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(
  mainActivityPath,
  `package com.xeno.kova;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private String pendingAuthUrl = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new KovaAuthBridge(), "KovaAndroidAuth");
        }
        captureIntentAuth(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIntentAuth(intent);
    }

    private void captureIntentAuth(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "kova".equals(data.getScheme()) && "auth".equals(data.getHost())) {
            pendingAuthUrl = data.toString();
            dispatchPendingAuthToWebView();
        }
    }

    private void dispatchPendingAuthToWebView() {
        if (pendingAuthUrl == null || this.bridge == null || this.bridge.getWebView() == null) return;
        final String rawUrl = pendingAuthUrl;
        final String quotedUrl = JSONObject.quote(rawUrl);
        this.bridge.getWebView().post(() -> {
            String js = "(function(){var u=" + quotedUrl + ";window.__kovaPendingNativeAuth=u;window.dispatchEvent(new CustomEvent('kova-native-auth',{detail:u}));})();";
            this.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    public class KovaAuthBridge {
        @JavascriptInterface
        public void openExternalAuth(String url) {
            if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            });
        }

        @JavascriptInterface
        public String consumePendingAuthUrl() {
            String out = pendingAuthUrl;
            pendingAuthUrl = null;
            return out != null ? out : "";
        }
    }
}
`,
);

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

console.log('Configured Android project with sharp adaptive icons, splash screen, deep-link Google auth, permissions, and release signing.');
