import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const iconsSrcDir = path.join(rootDir, 'build', 'icons', 'android');
const isBetaClone =
  process.env.KOVA_BETA_CLONE === '1' ||
  process.env.KOVA_BETA_CLONE === 'true' ||
  process.env.NEXT_PUBLIC_KOVA_BETA_BUILD === '1';
const targetAppId = isBetaClone ? 'com.xeno.kova.beta' : 'com.xeno.kova';
const appDisplayName = isBetaClone ? 'KOVA Beta' : 'KOVA';
const widgetScheme = isBetaClone ? 'kova-beta' : 'kova';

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

// 2. Configure sunrise-to-sky pastel adaptive icon background & v26 adaptive icon XML
const valuesDir = path.join(resDir, 'values');
fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FDD8BE</color>
</resources>
`,
);
const drawableBaseDir = path.join(resDir, 'drawable');
fs.mkdirSync(drawableBaseDir, { recursive: true });
fs.writeFileSync(
  path.join(drawableBaseDir, 'ic_launcher_sunrise_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="270"
        android:startColor="#FDD8BE"
        android:centerColor="#E6EAEC"
        android:endColor="#BFE1F8"
        android:type="linear" />
</shape>
`,
);

// 2b. Patch strings.xml for KOVA vs side-by-side KOVA Beta Clone
const stringsXmlPath = path.join(valuesDir, 'strings.xml');
if (fs.existsSync(stringsXmlPath)) {
  let stringsXml = fs.readFileSync(stringsXmlPath, 'utf8');
  stringsXml = stringsXml
    .replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${appDisplayName}$2`)
    .replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/, `$1${appDisplayName}$2`)
    .replace(/(<string name="package_name">)[^<]*(<\/string>)/, `$1${targetAppId}$2`)
    .replace(/(<string name="custom_url_scheme">)[^<]*(<\/string>)/, `$1${widgetScheme}$2`);
  for (const [strKey, strVal] of [
    ['kova_turntable_description', 'KOVA Turntable · Adaptive Vinyl Player &amp; Queue'],
    ['kova_tiles_description', 'KOVA Tiles · Adaptive Bento Player, Equalizer &amp; Dock'],
    ['kova_mini_1x2_description', 'KOVA Mini · Compact 1×2 Playback Bar'],
    ['kova_square_2x2_description', 'KOVA Square · 2×2 Compact Bento Player'],
  ]) {
    const keyMarker = `name="${strKey}"`;
    if (stringsXml.includes(keyMarker)) {
      stringsXml = stringsXml.replace(
        new RegExp(`(<string name="${strKey}">)[^<]*(<\\/string>)`),
        `$1${strVal}$2`,
      );
    } else {
      stringsXml = stringsXml.replace(
        '</resources>',
        `    <string name="${strKey}">${strVal}</string>\n</resources>`,
      );
    }
  }
  stringsXml = stringsXml.replace(/\s*<string name="kova_widget_description">[^<]*<\/string>/g, '');
  fs.writeFileSync(stringsXmlPath, stringsXml);
}

const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
fs.mkdirSync(anyDpiDir, { recursive: true });
const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_sunrise_bg"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml);
fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml);

// 3. Copy sharp KOVA sunrise splash screen into drawable folders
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

// 3a-0. Avoid white/flash launch across Android 12+ (API 31+) and pre-31 using #000000 (KovaIntro)
const valuesV31Dir = path.join(resDir, 'values-v31');
fs.mkdirSync(valuesV31Dir, { recursive: true });
const stylesXmlPath = path.join(valuesDir, 'styles.xml');
let launchThemeParent = 'AppTheme.NoActionBar';
if (fs.existsSync(stylesXmlPath)) {
  let stylesXml = fs.readFileSync(stylesXmlPath, 'utf8');
  const launchParentMatch = stylesXml.match(
    /<style\s+name="AppTheme\.NoActionBarLaunch"[^>]*parent="([^"]+)"/,
  );
  if (launchParentMatch) {
    launchThemeParent = launchParentMatch[1];
  }
  if (stylesXml.includes('name="AppTheme.NoActionBarLaunch"')) {
    stylesXml = stylesXml.replace(
      /(<style\s+name="AppTheme\.NoActionBarLaunch"[^>]*>)([\s\S]*?)(<\/style>)/,
      (full, open, body, close) => {
        if (body.includes('android:windowBackground')) {
          return full.replace(
            /(<item name="android:windowBackground">)[^<]*(<\/item>)/,
            '$1#000000$2',
          );
        }
        return `${open}${body}        <item name="android:windowBackground">#000000</item>\n    ${close}`;
      },
    );
    fs.writeFileSync(stylesXmlPath, stylesXml);
  }
}
const v31PostSplashItem =
  launchThemeParent === 'Theme.SplashScreen'
    ? '\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>'
    : '';
fs.writeFileSync(
  path.join(valuesV31Dir, 'themes.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="${launchThemeParent}">
        <item name="android:windowSplashScreenBackground">#000000</item>
        <item name="android:windowBackground">#000000</item>${v31PostSplashItem}
    </style>
</resources>
`,
);

// 3a. Copy static widget picker preview & default sunset artwork PNGs (nodpi)
const drawableNodpiDir = path.join(resDir, 'drawable-nodpi');
fs.mkdirSync(drawableNodpiDir, { recursive: true });
for (const nodpiFile of [
  'kova_turntable_preview.png',
  'kova_tiles_preview.png',
  'kova_turntable_art_default.png',
  'kova_tiles_art_default.png',
]) {
  const srcNodpi = path.join(iconsSrcDir, 'drawable-nodpi', nodpiFile);
  if (fs.existsSync(srcNodpi)) {
    fs.copyFileSync(srcNodpi, path.join(drawableNodpiDir, nodpiFile));
  }
}

// 3b. Generate Android Home-Screen Widget drawables for the TWO exact variants: KOVA Turntable & KOVA Tiles
const drawableDir = path.join(resDir, 'drawable');
const layoutDir = path.join(resDir, 'layout');
const xmlDir = path.join(resDir, 'xml');
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(layoutDir, { recursive: true });
fs.mkdirSync(xmlDir, { recursive: true });

// Remove obsolete legacy widget files from prior builds/reruns
for (const obsoletePath of [
  path.join(drawableNodpiDir, 'kova_widget_preview.png'),
  path.join(drawableDir, 'kova_widget_item_active_bg.xml'),
  path.join(drawableDir, 'kova_ic_playlist_cycle.xml'),
  path.join(drawableDir, 'kova_widget_mini_bg.xml'),
  path.join(drawableDir, 'kova_widget_badge_bg.xml'),
  path.join(drawableDir, 'kova_widget_play_btn.xml'),
  path.join(drawableDir, 'kova_widget_progress.xml'),
  path.join(drawableDir, 'kova_ic_wave_fluid.xml'),
  path.join(drawableDir, 'kova_ic_wave_idle.xml'),
  path.join(drawableDir, 'kova_ic_music_badge.xml'),
  path.join(drawableDir, 'kova_ic_open.xml'),
  path.join(layoutDir, 'kova_widget_playlist_item.xml'),
  path.join(layoutDir, 'kova_app_widget.xml'),
  path.join(layoutDir, 'kova_app_widget_compact.xml'),
  path.join(layoutDir, 'kova_app_widget_mini.xml'),
  path.join(layoutDir, 'kova_app_widget_square.xml'),
  path.join(layoutDir, 'kova_widget_preview.xml'),
  path.join(xmlDir, 'kova_app_widget_info.xml'),
  path.join(xmlDir, 'kova_app_widget_mini_info.xml'),
  path.join(xmlDir, 'kova_app_widget_compact_info.xml'),
  path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova', 'KovaWidgetPlaylistService.java'),
  path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova', 'KovaCompactWidgetProvider.java'),
  path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova', 'KovaMiniWidgetProvider.java'),
  path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova', 'KovaAppWidgetProvider.java'),
]) {
  fs.rmSync(obsoletePath, { force: true });
}

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="28dp" />
    <solid android:color="#F5121217" />
    <stroke android:width="1dp" android:color="#1EFFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_ctrl_btn.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#24FFFFFF" />
    <stroke android:width="1dp" android:color="#2EFFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_pill_btn.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#1FFFFFFF" />
    <stroke android:width="1dp" android:color="#26FFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_pill_btn_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFEAE2D1" />
    <stroke android:width="1dp" android:color="#181F1C18" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_bg_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="30dp" />
    <solid android:color="#FFF5EFE1" />
    <stroke android:width="1dp" android:color="#141F1C18" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_bg_lime.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFE86F3F" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_bg_terracotta.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFE86F3F" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_repeat_slider_progress.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="999dp" />
            <solid android:color="#FF1E1E24" />
            <stroke android:width="1dp" android:color="#26FFFFFF" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="999dp" />
                <solid android:color="#FFE86F3F" />
            </shape>
        </clip>
    </item>
</layer-list>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_repeat_slider_progress_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="999dp" />
            <solid android:color="#FFE7DEC9" />
            <stroke android:width="1dp" android:color="#241F1C18" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="999dp" />
                <solid android:color="#FFE86F3F" />
            </shape>
        </clip>
    </item>
</layer-list>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_playlists.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFF5F4F8"
        android:pathData="M4,6h2v2H4V6zM4,11h2v2H4v-2zM4,16h2v2H4v-2zM8,6h12v2H8V6zM8,11h12v2H8v-2zM8,16h8v2H8v-2z" />
    <path
        android:fillColor="#FFDEFC5D"
        android:pathData="M19,14v4.18A2,2 0,1 0,20.5 20V16h2v-2H19z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_playlists_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M4,6h2v2H4V6zM4,11h2v2H4v-2zM4,16h2v2H4v-2zM8,6h12v2H8V6zM8,11h12v2H8v-2zM8,16h8v2H8v-2z" />
    <path
        android:fillColor="#FFCE3F1F"
        android:pathData="M19,14v4.18A2,2 0,1 0,20.5 20V16h2v-2H19z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_row_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#14FFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_row_bg_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#121F1C18" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_shell_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="28dp" />
    <solid android:color="#FF0D0D10" />
    <stroke android:width="1dp" android:color="#FF2A2A30" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_slider_track.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#1CFFFFFF" />
    <stroke android:width="1dp" android:color="#22FFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_slider_track_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFE7DEC9" />
    <stroke android:width="1dp" android:color="#1A1F1C18" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_slider_knob_active.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFFFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_slider_knob_active_cream.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFFFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_dot_lime.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
    <solid android:color="#FFE86F3F" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_dot_terracotta.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
    <solid android:color="#FFE86F3F" />
</shape>
`,
);


// === Turntable variant drawables ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_vinyl_disc.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item>
        <shape android:shape="oval">
            <solid android:color="#FF181715" />
        </shape>
    </item>
    <item android:left="9dp" android:top="9dp" android:right="9dp" android:bottom="9dp">
        <shape android:shape="oval">
            <solid android:color="#00000000" />
            <stroke android:width="1dp" android:color="#FF2B2926" />
        </shape>
    </item>
    <item android:left="17dp" android:top="17dp" android:right="17dp" android:bottom="17dp">
        <shape android:shape="oval">
            <solid android:color="#00000000" />
            <stroke android:width="1dp" android:color="#FF272522" />
        </shape>
    </item>
    <item android:left="25dp" android:top="25dp" android:right="25dp" android:bottom="25dp">
        <shape android:shape="oval">
            <solid android:color="#00000000" />
            <stroke android:width="1dp" android:color="#FF2D2B27" />
        </shape>
    </item>
</layer-list>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_turntable_ctrl_btn.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="16dp" />
    <solid android:color="#FFEAE2D1" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_turntable_play_btn.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="16dp" />
    <solid android:color="#FFCE3F1F" />
</shape>
`,
);

// === Adaptive Dark/Light Theme Drawables (auto-switch with mobile system theme) ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_turntable_bg_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <solid android:color="#FF121216" />
    <stroke android:width="1dp" android:color="#FF282830" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_turntable_ctrl_btn_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="16dp" />
    <solid android:color="#FF22222A" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_shell_bg_light.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <solid android:color="#FFF7F4EE" />
    <stroke android:width="1dp" android:color="#FFE1DBD0" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_dock_bg_light.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="16dp" />
    <solid android:color="#FFECE7DC" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_dock_btn_light.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="12dp" />
    <solid android:color="#FFDFD8CA" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_art_rounded_fallback_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#FF22222A" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_widget_art_rounded_fallback_light.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#FFE7E0D3" />
</shape>
`,
);

// === Tiles (C · Tiles) variant drawables ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_lime_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="28dp" />
    <solid android:color="#FFDEFC5D" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_lavender_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="28dp" />
    <solid android:color="#FFC2B2FF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_coral_pill.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="999dp" />
    <solid android:color="#FFFF784E" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_dock_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="28dp" />
    <solid android:color="#F218181D" />
    <stroke android:width="1dp" android:color="#1AFFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_dock_btn.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#14FFFFFF" />
    <stroke android:width="1dp" android:color="#10FFFFFF" />
</shape>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_eq_playing.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="120dp"
    android:height="56dp"
    android:viewportWidth="120"
    android:viewportHeight="56">
    <path android:fillColor="#FF1C144A" android:pathData="M9,14h8a3,3 0,0 1,3 3v26a3,3 0,0 1,-3 3H9a3,3 0,0 1,-3 -3V17a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M28,22h8a3,3 0,0 1,3 3v18a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V25a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M47,30h8a3,3 0,0 1,3 3v10a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V33a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M66,10h8a3,3 0,0 1,3 3v30a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V13a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M85,26h8a3,3 0,0 1,3 3v14a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V29a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M104,18h8a3,3 0,0 1,3 3v22a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V21a3,3 0,0 1,3 -3z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_eq_paused.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="120dp"
    android:height="56dp"
    android:viewportWidth="120"
    android:viewportHeight="56">
    <path android:fillColor="#FF1C144A" android:pathData="M9,24h8a3,3 0,0 1,3 3v6a3,3 0,0 1,-3 3H9a3,3 0,0 1,-3 -3v-6a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M28,22h8a3,3 0,0 1,3 3v10a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V25a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M47,25h8a3,3 0,0 1,3 3v4a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3v-4a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M66,20h8a3,3 0,0 1,3 3v14a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V23a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M85,24h8a3,3 0,0 1,3 3v6a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3v-6a3,3 0,0 1,3 -3z" />
    <path android:fillColor="#FF1C144A" android:pathData="M104,22h8a3,3 0,0 1,3 3v10a3,3 0,0 1,-3 3h-8a3,3 0,0 1,-3 -3V25a3,3 0,0 1,3 -3z" />
</vector>
`,
);

// === Shared white icons (notifications + dark dock + dark queue) ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_off.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#88FFFFFF"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4z" />
    <path
        android:fillColor="#00000000"
        android:strokeColor="#AAFFFFFF"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:pathData="M4,4 L20,20" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_all.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFDEFC5D"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_one.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFDEFC5D"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4zM13,15V9h-1l-2,1v1h1.5v4H13z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_close.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M18.3,5.71a1,1 0,0 0,-1.41 0L12,10.59 7.11,5.7a1,1 0,0 0,-1.41 1.41L10.59,12 5.7,16.89a1,1 0,0 0,1.41 1.41L12,13.41l4.89,4.89a1,1 0,0 0,1.41 -1.41L13.41,12l4.89,-4.89a1,1 0,0 0,0 -1.4z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_queue.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M3,6h14v2H3V6zM3,11h14v2H3v-2zM3,16h10v2H3v-2zM18,14l5,3 -5,3v-6z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_notif.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M12,3v10.55c-0.59,-0.34 -1.27,-0.55 -2,-0.55 -2.21,0 -4,1.79 -4,4s1.79,4 4,4 4,-1.79 4,-4V7h4V3h-6z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_play.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="22dp"
    android:height="22dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M8,5.5v13l11,-6.5z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_pause.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="22dp"
    android:height="22dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M7,5h3.8v14H7zM13.2,5H17v14h-3.8z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_prev.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M6,6h2.2v12H6zM18,6l-8.5,6L18,18z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_next.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M15.8,6H18v12h-2.2zM6,18l8.5,-6L6,6z" />
</vector>
`,
);

// === Dark icons (Turntable cream card) ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_prev_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M6,6h2.2v12H6zM18,6l-8.5,6L18,18z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_next_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M15.8,6H18v12h-2.2zM6,18l8.5,-6L6,6z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_play_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="22dp"
    android:height="22dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M8,5.5v13l11,-6.5z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_pause_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="22dp"
    android:height="22dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M7,5h3.8v14H7zM13.2,5H17v14h-3.8z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_queue_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF231F1A"
        android:pathData="M3,6h14v2H3V6zM3,11h14v2H3v-2zM3,16h10v2H3v-2zM18,14l5,3 -5,3v-6z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_off_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF7A7366"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4z" />
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FF7A7366"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:pathData="M4,4 L20,20" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_all_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFCE3F1F"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_repeat_one_dark.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFCE3F1F"
        android:pathData="M7,7h10v3l4,-4 -4,-4v3H5v6h2V7zM17,17H7v-3l-4,4 4,4v-3h12v-6h-2v4zM13,15V9h-1l-2,1v1h1.5v4H13z" />
</vector>
`,
);

// === Espresso icons (Tiles coral pill Play/Pause) ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_play_espresso.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="42dp"
    android:height="42dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF380E02"
        android:pathData="M8,5.5v13l11,-6.5z" />
</vector>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_ic_pause_espresso.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="42dp"
    android:height="42dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FF380E02"
        android:pathData="M6.8,5.2h3.6a1.1,1.1 0,0 1,1.1 1.1v11.4a1.1,1.1 0,0 1,-1.1 1.1H6.8a1.1,1.1 0,0 1,-1.1 -1.1V6.3a1.1,1.1 0,0 1,1.1 -1.1zM13.6,5.2h3.6a1.1,1.1 0,0 1,1.1 1.1v11.4a1.1,1.1 0,0 1,-1.1 1.1h-3.6a1.1,1.1 0,0 1,-1.1 -1.1V6.3a1.1,1.1 0,0 1,1.1 -1.1z" />
</vector>
`,
);

// Variant 0a: Queue row layout (48dp vertical row with q_title and q_artist)
fs.writeFileSync(
  path.join(layoutDir, 'queue_row.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/q_row"
    android:layout_width="match_parent"
    android:layout_height="48dp"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:background="@drawable/kova_widget_row_bg">

    <TextView
        android:id="@+id/q_title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Track"
        android:textColor="#FFF5F4F8"
        android:textSize="13sp"
        android:textStyle="bold"
        android:singleLine="true"
        android:ellipsize="end" />

    <TextView
        android:id="@+id/q_artist"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text=""
        android:textColor="#B0F5F4F8"
        android:textSize="11sp"
        android:singleLine="true"
        android:ellipsize="end" />
</LinearLayout>
`,
);

// Variant 0b: Inline Queue Section with Off / All / One repeat pills, capsule repeat count slider (1x/3x/5x/10x/15x/∞), Close button, Queue ListView (API 31+) + Legacy container (API 24-30), and Playlists button
fs.writeFileSync(
  path.join(layoutDir, 'queue_section.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/queue_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="10dp"
    android:background="@drawable/kova_widget_bg">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="34dp"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:layout_marginBottom="5dp">

        <TextView
            android:id="@+id/rep_off"
            android:layout_width="0dp"
            android:layout_weight="1"
            android:layout_height="30dp"
            android:layout_marginRight="4dp"
            android:gravity="center"
            android:text="Off"
            android:textSize="11sp"
            android:textStyle="bold"
            android:textColor="#FFF5F4F8"
            android:background="@drawable/kova_widget_pill_btn" />

        <TextView
            android:id="@+id/rep_all"
            android:layout_width="0dp"
            android:layout_weight="1"
            android:layout_height="30dp"
            android:layout_marginRight="4dp"
            android:gravity="center"
            android:text="All"
            android:textSize="11sp"
            android:textStyle="bold"
            android:textColor="#FFF5F4F8"
            android:background="@drawable/kova_widget_pill_btn" />

        <TextView
            android:id="@+id/rep_one"
            android:layout_width="0dp"
            android:layout_weight="1"
            android:layout_height="30dp"
            android:layout_marginRight="6dp"
            android:gravity="center"
            android:text="One"
            android:textSize="11sp"
            android:textStyle="bold"
            android:textColor="#FFF5F4F8"
            android:background="@drawable/kova_widget_pill_btn" />

        <ImageButton
            android:id="@+id/close_queue"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:background="@drawable/kova_widget_ctrl_btn"
            android:padding="7dp"
            android:scaleType="fitCenter"
            android:src="@drawable/kova_ic_close"
            android:contentDescription="Close queue" />
    </LinearLayout>

    <FrameLayout
        android:id="@+id/rep_slider_bar"
        android:layout_width="match_parent"
        android:layout_height="32dp"
        android:layout_marginBottom="6dp">

        <ProgressBar
            android:id="@+id/rep_slider_progress_dark"
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:max="1000"
            android:progress="1000"
            android:progressDrawable="@drawable/kova_repeat_slider_progress" />

        <ProgressBar
            android:id="@+id/rep_slider_progress_cream"
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:max="1000"
            android:progress="1000"
            android:progressDrawable="@drawable/kova_repeat_slider_progress_cream"
            android:visibility="gone" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:orientation="horizontal"
            android:gravity="center_vertical"
            android:padding="2dp">

            <TextView
                android:id="@+id/rep_cnt_1"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="1×"
                android:textSize="10sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />

            <TextView
                android:id="@+id/rep_cnt_3"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="3×"
                android:textSize="10sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />

            <TextView
                android:id="@+id/rep_cnt_5"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="5×"
                android:textSize="10sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />

            <TextView
                android:id="@+id/rep_cnt_10"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="10×"
                android:textSize="10sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />

            <TextView
                android:id="@+id/rep_cnt_15"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="15×"
                android:textSize="10sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />

            <TextView
                android:id="@+id/rep_cnt_inf"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="match_parent"
                android:gravity="center"
                android:text="∞"
                android:textSize="12sp"
                android:textStyle="bold"
                android:textColor="#FFF5F4F8" />
        </LinearLayout>
    </FrameLayout>

    <ListView
        android:id="@+id/queue"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:divider="@null"
        android:dividerHeight="4dp" />

    <LinearLayout
        android:id="@+id/queue_legacy_list"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="vertical"
        android:visibility="gone" />

    <TextView
        android:id="@+id/btn_switch_playlist"
        android:layout_width="match_parent"
        android:layout_height="32dp"
        android:layout_marginTop="5dp"
        android:gravity="center"
        android:text="Playlists"
        android:textSize="11sp"
        android:textStyle="bold"
        android:textColor="#FFF5F4F8"
        android:background="@drawable/kova_widget_pill_btn" />
</LinearLayout>
`,
);

// Variant 0c: Playlist picker row layout (46dp row with active indicator dot, name, track count)
fs.writeFileSync(
  path.join(layoutDir, 'playlist_row.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/pl_row"
    android:layout_width="match_parent"
    android:layout_height="46dp"
    android:orientation="horizontal"
    android:gravity="center_vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:background="@drawable/kova_widget_row_bg">

    <ImageView
        android:id="@+id/pl_active_dot"
        android:layout_width="7dp"
        android:layout_height="7dp"
        android:layout_marginRight="8dp"
        android:src="@drawable/kova_widget_dot_lime"
        android:visibility="invisible"
        android:contentDescription="Active playlist" />

    <LinearLayout
        android:layout_width="0dp"
        android:layout_weight="1"
        android:layout_height="wrap_content"
        android:orientation="vertical">

        <TextView
            android:id="@+id/pl_name"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Playlist"
            android:textColor="#FFF5F4F8"
            android:textSize="13sp"
            android:textStyle="bold"
            android:singleLine="true"
            android:ellipsize="end" />

        <TextView
            android:id="@+id/pl_count"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="0 tracks"
            android:textColor="#B0F5F4F8"
            android:textSize="11sp"
            android:singleLine="true"
            android:ellipsize="end" />
    </LinearLayout>
</LinearLayout>
`,
);

// Variant 0d: Full Playlist picker overlay (lets user pick any synced playlist right from either widget)
fs.writeFileSync(
  path.join(layoutDir, 'playlist_section.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/playlist_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="10dp"
    android:background="@drawable/kova_widget_bg">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="34dp"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:layout_marginBottom="6dp">

        <TextView
            android:id="@+id/btn_back_to_queue"
            android:layout_width="wrap_content"
            android:layout_height="30dp"
            android:paddingLeft="10dp"
            android:paddingRight="10dp"
            android:gravity="center"
            android:text="← Queue"
            android:textSize="11sp"
            android:textStyle="bold"
            android:textColor="#FFF5F4F8"
            android:background="@drawable/kova_widget_pill_btn" />

        <TextView
            android:id="@+id/playlist_heading"
            android:layout_width="0dp"
            android:layout_weight="1"
            android:layout_height="wrap_content"
            android:gravity="center"
            android:text="Playlists"
            android:textSize="12sp"
            android:textStyle="bold"
            android:textColor="#FFF5F4F8"
            android:singleLine="true"
            android:ellipsize="end" />

        <ImageButton
            android:id="@+id/close_playlists"
            android:layout_width="30dp"
            android:layout_height="30dp"
            android:background="@drawable/kova_widget_ctrl_btn"
            android:padding="7dp"
            android:scaleType="fitCenter"
            android:src="@drawable/kova_ic_close"
            android:contentDescription="Close playlists" />
    </LinearLayout>

    <ListView
        android:id="@+id/playlist_list"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:divider="@null"
        android:dividerHeight="4dp" />

    <LinearLayout
        android:id="@+id/playlist_legacy_list"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="vertical"
        android:visibility="gone" />
</LinearLayout>
`,
);



// === 8-frame animated EQ bar drawables for KOVA Tiles (synced to playback position + track hash) ===
const tilesEqFrames = [
  [36, 26, 14, 44, 18, 28],
  [28, 40, 22, 32, 30, 18],
  [16, 30, 42, 22, 38, 26],
  [30, 18, 32, 46, 20, 40],
  [42, 28, 18, 34, 42, 24],
  [24, 44, 30, 18, 28, 38],
  [18, 24, 40, 38, 16, 30],
  [34, 16, 26, 42, 34, 20],
];
tilesEqFrames.forEach((heights, idx) => {
  // Centered symmetrical 6-bar equalizer layout (all 6 bars identical 14dp width, centered vertically & horizontally)
  const xs = [6, 25, 44, 63, 82, 101];
  const barW = 14;
  const paths = heights
    .map((h, b) => {
      const clampedH = Math.max(10, Math.min(44, h));
      const yTop = Math.round((56 - clampedH) / 2);
      const inner = barW - 6;
      const bodyH = Math.max(0, clampedH - 6);
      return `    <path android:fillColor="#FF1C144A" android:pathData="M${xs[b] + 3},${yTop}h${inner}a3,3 0,0 1,3 3v${bodyH}a3,3 0,0 1,-3 3h-${inner}a3,3 0,0 1,-3 -3v-${bodyH}a3,3 0,0 1,3 -3z" />`;
    })
    .join('\n');
  fs.writeFileSync(
    path.join(drawableDir, `kova_tiles_eq_f${idx}.xml`),
    `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="120dp"
    android:height="56dp"
    android:viewportWidth="120"
    android:viewportHeight="56">
${paths}
</vector>
`,
  );
});

// === Timeline progress drawables for both widgets ===
fs.writeFileSync(
  path.join(drawableDir, 'kova_turntable_progress.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="999dp" />
            <solid android:color="#241F1C18" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="999dp" />
                <solid android:color="#FFCE3F1F" />
            </shape>
        </clip>
    </item>
</layer-list>
`,
);

fs.writeFileSync(
  path.join(drawableDir, 'kova_tiles_progress.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="999dp" />
            <solid android:color="#33FFFFFF" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="999dp" />
                <solid android:color="#FFDEFC5D" />
            </shape>
        </clip>
    </item>
</layer-list>
`,
);

// === Variant A: KOVA Turntable (4x2 warm cream card with rotating vinyl disc, terracotta play button & interactive timeline) ===
fs.writeFileSync(
  path.join(layoutDir, 'widget_turntable.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_widget_bg_cream"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:paddingTop="10dp"
    android:paddingBottom="8dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <FrameLayout
            android:id="@+id/widget_art_frame"
            android:layout_width="76dp"
            android:layout_height="76dp">

            <ImageView
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_vinyl_disc"
                android:scaleType="fitCenter"
                android:contentDescription="Vinyl record" />

            <ViewFlipper
                android:id="@+id/widget_art_flipper"
                android:layout_width="36dp"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:autoStart="true"
                android:flipInterval="95"
                android:visibility="visible">
                <ImageView android:id="@+id/widget_disc_f0" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 1" />
                <ImageView android:id="@+id/widget_disc_f1" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 2" />
                <ImageView android:id="@+id/widget_disc_f2" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 3" />
                <ImageView android:id="@+id/widget_disc_f3" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 4" />
                <ImageView android:id="@+id/widget_disc_f4" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 5" />
                <ImageView android:id="@+id/widget_disc_f5" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 6" />
                <ImageView android:id="@+id/widget_disc_f6" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 7" />
                <ImageView android:id="@+id/widget_disc_f7" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 8" />
                <ImageView android:id="@+id/widget_disc_f8" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 9" />
                <ImageView android:id="@+id/widget_disc_f9" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 10" />
            </ViewFlipper>

            <ImageView
                android:id="@+id/widget_art_paused"
                android:layout_width="36dp"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:src="@drawable/kova_turntable_art_default"
                android:scaleType="centerCrop"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical"
            android:paddingLeft="10dp">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="top">

                <LinearLayout
                    android:id="@+id/widget_info_box"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_weight="1"
                    android:orientation="vertical"
                    android:paddingRight="4dp">

                    <TextView
                        android:id="@+id/widget_track_title"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:text="KOVA Studio"
                        android:textColor="#FF1F1C18"
                        android:textSize="16sp"
                        android:textStyle="bold"
                        android:singleLine="true"
                        android:ellipsize="end" />

                    <TextView
                        android:id="@+id/widget_track_artist"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:layout_marginTop="1dp"
                        android:text="Tap play"
                        android:textColor="#FF6E685C"
                        android:textSize="11sp"
                        android:singleLine="true"
                        android:ellipsize="end" />
                </LinearLayout>

                <ImageButton
                    android:id="@+id/widget_btn_playlists"
                    android:layout_width="28dp"
                    android:layout_height="28dp"
                    android:background="@android:color/transparent"
                    android:padding="4dp"
                    android:scaleType="fitCenter"
                    android:src="@drawable/kova_ic_playlists_dark"
                    android:contentDescription="Select playlist" />

                <ImageButton
                    android:id="@+id/widget_btn_queue"
                    android:layout_width="28dp"
                    android:layout_height="28dp"
                    android:background="@android:color/transparent"
                    android:padding="4dp"
                    android:scaleType="fitCenter"
                    android:src="@drawable/kova_ic_queue_dark"
                    android:contentDescription="Open queue" />
            </LinearLayout>

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="40dp"
                android:layout_marginTop="8dp"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_prev"
                        android:layout_width="34dp"
                        android:layout_height="34dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_ctrl_btn"
                        android:padding="8dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_prev_dark"
                        android:contentDescription="Previous track" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1.15"
                    android:padding="1dp">
                    <ImageButton
                        android:id="@+id/widget_btn_play_pause"
                        android:layout_width="38dp"
                        android:layout_height="38dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_play_btn"
                        android:padding="9dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_play"
                        android:contentDescription="Play or pause" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_next"
                        android:layout_width="34dp"
                        android:layout_height="34dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_ctrl_btn"
                        android:padding="8dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_next_dark"
                        android:contentDescription="Next track" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="0.9"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_repeat"
                        android:layout_width="32dp"
                        android:layout_height="32dp"
                        android:layout_gravity="center"
                        android:background="@android:color/transparent"
                        android:padding="6dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_repeat_all_dark"
                        android:contentDescription="Cycle repeat mode" />
                </FrameLayout>
            </LinearLayout>
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="22dp"
        android:layout_marginTop="8dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/widget_time_elapsed"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FF6E685C"
            android:textSize="10sp"
            android:gravity="left|center_vertical" />

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="6dp"
            android:layout_marginRight="6dp">

            <ProgressBar
                android:id="@+id/widget_progress_bar"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="4dp"
                android:layout_gravity="center_vertical"
                android:max="1000"
                android:progress="0"
                android:progressDrawable="@drawable/kova_turntable_progress" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:orientation="horizontal">
                <ImageView
                    android:id="@+id/widget_seek_0"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 5%" />
                <ImageView
                    android:id="@+id/widget_seek_1"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 15%" />
                <ImageView
                    android:id="@+id/widget_seek_2"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 25%" />
                <ImageView
                    android:id="@+id/widget_seek_3"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 35%" />
                <ImageView
                    android:id="@+id/widget_seek_4"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 45%" />
                <ImageView
                    android:id="@+id/widget_seek_5"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 55%" />
                <ImageView
                    android:id="@+id/widget_seek_6"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 65%" />
                <ImageView
                    android:id="@+id/widget_seek_7"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 75%" />
                <ImageView
                    android:id="@+id/widget_seek_8"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 85%" />
                <ImageView
                    android:id="@+id/widget_seek_9"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 95%" />
            </LinearLayout>
        </FrameLayout>

        <TextView
            android:id="@+id/widget_time_total"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FF6E685C"
            android:textSize="10sp"
            android:gravity="right|center_vertical" />
    </LinearLayout>
</LinearLayout>
`,
);

// === Variant A Large: KOVA Turntable (4x3+ cream card with timeline + inline cream queue section underneath) ===
fs.writeFileSync(
  path.join(layoutDir, 'widget_turntable_large.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_widget_bg_cream"
    android:orientation="vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:paddingTop="10dp"
    android:paddingBottom="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <FrameLayout
            android:id="@+id/widget_art_frame"
            android:layout_width="72dp"
            android:layout_height="72dp">

            <ImageView
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_vinyl_disc"
                android:scaleType="fitCenter"
                android:contentDescription="Vinyl record" />

            <ViewFlipper
                android:id="@+id/widget_art_flipper"
                android:layout_width="34dp"
                android:layout_height="34dp"
                android:layout_gravity="center"
                android:autoStart="true"
                android:flipInterval="95"
                android:visibility="visible">
                <ImageView android:id="@+id/widget_disc_f0" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 1" />
                <ImageView android:id="@+id/widget_disc_f1" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 2" />
                <ImageView android:id="@+id/widget_disc_f2" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 3" />
                <ImageView android:id="@+id/widget_disc_f3" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 4" />
                <ImageView android:id="@+id/widget_disc_f4" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 5" />
                <ImageView android:id="@+id/widget_disc_f5" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 6" />
                <ImageView android:id="@+id/widget_disc_f6" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 7" />
                <ImageView android:id="@+id/widget_disc_f7" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 8" />
                <ImageView android:id="@+id/widget_disc_f8" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 9" />
                <ImageView android:id="@+id/widget_disc_f9" android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_turntable_art_default" android:scaleType="centerCrop" android:contentDescription="Vinyl frame 10" />
            </ViewFlipper>

            <ImageView
                android:id="@+id/widget_art_paused"
                android:layout_width="34dp"
                android:layout_height="34dp"
                android:layout_gravity="center"
                android:src="@drawable/kova_turntable_art_default"
                android:scaleType="centerCrop"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical"
            android:paddingLeft="10dp">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="top">

                <LinearLayout
                    android:id="@+id/widget_info_box"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_weight="1"
                    android:orientation="vertical"
                    android:paddingRight="4dp">

                    <TextView
                        android:id="@+id/widget_track_title"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:text="KOVA Studio"
                        android:textColor="#FF1F1C18"
                        android:textSize="16sp"
                        android:textStyle="bold"
                        android:singleLine="true"
                        android:ellipsize="end" />

                    <TextView
                        android:id="@+id/widget_track_artist"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:layout_marginTop="1dp"
                        android:text="Tap play"
                        android:textColor="#FF6E685C"
                        android:textSize="11sp"
                        android:singleLine="true"
                        android:ellipsize="end" />
                </LinearLayout>

                <ImageButton
                    android:id="@+id/widget_btn_playlists"
                    android:layout_width="28dp"
                    android:layout_height="28dp"
                    android:background="@android:color/transparent"
                    android:padding="4dp"
                    android:scaleType="fitCenter"
                    android:src="@drawable/kova_ic_playlists_dark"
                    android:contentDescription="Select playlist" />

                <ImageButton
                    android:id="@+id/widget_btn_queue"
                    android:layout_width="28dp"
                    android:layout_height="28dp"
                    android:background="@android:color/transparent"
                    android:padding="4dp"
                    android:scaleType="fitCenter"
                    android:src="@drawable/kova_ic_queue_dark"
                    android:contentDescription="Toggle queue" />
            </LinearLayout>

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="38dp"
                android:layout_marginTop="6dp"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_prev"
                        android:layout_width="34dp"
                        android:layout_height="34dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_ctrl_btn"
                        android:padding="8dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_prev_dark"
                        android:contentDescription="Previous track" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1.15"
                    android:padding="1dp">
                    <ImageButton
                        android:id="@+id/widget_btn_play_pause"
                        android:layout_width="36dp"
                        android:layout_height="36dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_play_btn"
                        android:padding="9dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_play"
                        android:contentDescription="Play or pause" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_next"
                        android:layout_width="34dp"
                        android:layout_height="34dp"
                        android:layout_gravity="center"
                        android:background="@drawable/kova_turntable_ctrl_btn"
                        android:padding="8dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_next_dark"
                        android:contentDescription="Next track" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="0.9"
                    android:padding="2dp">
                    <ImageButton
                        android:id="@+id/widget_btn_repeat"
                        android:layout_width="32dp"
                        android:layout_height="32dp"
                        android:layout_gravity="center"
                        android:background="@android:color/transparent"
                        android:padding="6dp"
                        android:scaleType="fitCenter"
                        android:src="@drawable/kova_ic_repeat_all_dark"
                        android:contentDescription="Cycle repeat mode" />
                </FrameLayout>
            </LinearLayout>
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="20dp"
        android:layout_marginTop="6dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/widget_time_elapsed"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FF6E685C"
            android:textSize="10sp"
            android:gravity="left|center_vertical" />

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="6dp"
            android:layout_marginRight="6dp">

            <ProgressBar
                android:id="@+id/widget_progress_bar"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="4dp"
                android:layout_gravity="center_vertical"
                android:max="1000"
                android:progress="0"
                android:progressDrawable="@drawable/kova_turntable_progress" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:orientation="horizontal">
                <ImageView
                    android:id="@+id/widget_seek_0"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 5%" />
                <ImageView
                    android:id="@+id/widget_seek_1"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 15%" />
                <ImageView
                    android:id="@+id/widget_seek_2"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 25%" />
                <ImageView
                    android:id="@+id/widget_seek_3"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 35%" />
                <ImageView
                    android:id="@+id/widget_seek_4"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 45%" />
                <ImageView
                    android:id="@+id/widget_seek_5"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 55%" />
                <ImageView
                    android:id="@+id/widget_seek_6"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 65%" />
                <ImageView
                    android:id="@+id/widget_seek_7"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 75%" />
                <ImageView
                    android:id="@+id/widget_seek_8"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 85%" />
                <ImageView
                    android:id="@+id/widget_seek_9"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 95%" />
            </LinearLayout>
        </FrameLayout>

        <TextView
            android:id="@+id/widget_time_total"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FF6E685C"
            android:textSize="10sp"
            android:gravity="right|center_vertical" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginTop="6dp"
        android:layout_marginBottom="8dp"
        android:background="#181F1C18"
        android:orientation="horizontal" />

    <LinearLayout
        android:id="@+id/queue_root"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="vertical">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="32dp"
            android:orientation="horizontal"
            android:gravity="center_vertical"
            android:layout_marginBottom="4dp">

            <TextView
                android:id="@+id/rep_off"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="28dp"
                android:layout_marginRight="4dp"
                android:gravity="center"
                android:text="Off"
                android:textSize="11sp"
                android:textStyle="bold"
                android:textColor="#FF231F1A"
                android:background="@drawable/kova_widget_pill_btn_cream" />

            <TextView
                android:id="@+id/rep_all"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="28dp"
                android:layout_marginRight="4dp"
                android:gravity="center"
                android:text="All"
                android:textSize="11sp"
                android:textStyle="bold"
                android:textColor="#FFFFFFFF"
                android:background="@drawable/kova_widget_bg_terracotta" />

            <TextView
                android:id="@+id/rep_one"
                android:layout_width="0dp"
                android:layout_weight="1"
                android:layout_height="28dp"
                android:layout_marginRight="6dp"
                android:gravity="center"
                android:text="One"
                android:textSize="11sp"
                android:textStyle="bold"
                android:textColor="#FF231F1A"
                android:background="@drawable/kova_widget_pill_btn_cream" />

            <ImageButton
                android:id="@+id/close_queue"
                android:layout_width="28dp"
                android:layout_height="28dp"
                android:background="@drawable/kova_turntable_ctrl_btn"
                android:padding="7dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_close"
                android:contentDescription="Hide queue" />
        </LinearLayout>

        <FrameLayout
            android:id="@+id/rep_slider_bar"
            android:layout_width="match_parent"
            android:layout_height="30dp"
            android:layout_marginBottom="5dp">

            <ProgressBar
                android:id="@+id/rep_slider_progress_cream"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:max="1000"
                android:progress="1000"
                android:progressDrawable="@drawable/kova_repeat_slider_progress_cream" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:orientation="horizontal"
                android:gravity="center_vertical"
                android:padding="2dp">

                <TextView
                    android:id="@+id/rep_cnt_1"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="1×"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />

                <TextView
                    android:id="@+id/rep_cnt_3"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="3×"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />

                <TextView
                    android:id="@+id/rep_cnt_5"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="5×"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />

                <TextView
                    android:id="@+id/rep_cnt_10"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="10×"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />

                <TextView
                    android:id="@+id/rep_cnt_15"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="15×"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />

                <TextView
                    android:id="@+id/rep_cnt_inf"
                    android:layout_width="0dp"
                    android:layout_weight="1"
                    android:layout_height="match_parent"
                    android:gravity="center"
                    android:text="∞"
                    android:textSize="12sp"
                    android:textStyle="bold"
                    android:textColor="#FF231F1A" />
            </LinearLayout>
        </FrameLayout>

        <ListView
            android:id="@+id/queue"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:divider="@null"
            android:dividerHeight="4dp" />

        <LinearLayout
            android:id="@+id/queue_legacy_list"
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:orientation="vertical"
            android:visibility="gone" />

        <TextView
            android:id="@+id/btn_switch_playlist"
            android:layout_width="match_parent"
            android:layout_height="30dp"
            android:layout_marginTop="5dp"
            android:gravity="center"
            android:text="Playlists"
            android:textSize="11sp"
            android:textStyle="bold"
            android:textColor="#FF231F1A"
            android:background="@drawable/kova_widget_pill_btn_cream" />
    </LinearLayout>
</LinearLayout>
`,
);

// === RemoteViews-safe static preview for Turntable (only LinearLayout, FrameLayout, ImageView, TextView, ProgressBar) ===
fs.writeFileSync(
  path.join(layoutDir, 'kova_turntable_preview.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_widget_bg_cream"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:paddingLeft="14dp"
    android:paddingRight="14dp"
    android:paddingTop="12dp"
    android:paddingBottom="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <FrameLayout
            android:layout_width="96dp"
            android:layout_height="96dp">

            <ImageView
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_vinyl_disc"
                android:scaleType="fitCenter"
                android:contentDescription="Vinyl record" />

            <ImageView
                android:layout_width="46dp"
                android:layout_height="46dp"
                android:layout_gravity="center"
                android:src="@drawable/kova_turntable_art_default"
                android:scaleType="centerCrop"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical"
            android:paddingLeft="14dp">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="top">

                <LinearLayout
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_weight="1"
                    android:orientation="vertical">

                    <TextView
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:text="Midnight drive"
                        android:textColor="#FF1F1C18"
                        android:textSize="18sp"
                        android:textStyle="bold"
                        android:singleLine="true"
                        android:ellipsize="end" />

                    <TextView
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:layout_marginTop="1dp"
                        android:text="Nova Lane"
                        android:textColor="#FF6E685C"
                        android:textSize="12sp"
                        android:singleLine="true"
                        android:ellipsize="end" />
                </LinearLayout>

                <ImageView
                    android:layout_width="28dp"
                    android:layout_height="28dp"
                    android:padding="5dp"
                    android:src="@drawable/kova_ic_queue_dark"
                    android:contentDescription="Queue" />
            </LinearLayout>

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="10dp"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <ImageView
                    android:layout_width="36dp"
                    android:layout_height="36dp"
                    android:background="@drawable/kova_turntable_ctrl_btn"
                    android:padding="9dp"
                    android:src="@drawable/kova_ic_prev_dark"
                    android:contentDescription="Previous" />

                <ImageView
                    android:layout_width="42dp"
                    android:layout_height="42dp"
                    android:layout_marginLeft="8dp"
                    android:layout_marginRight="8dp"
                    android:background="@drawable/kova_turntable_play_btn"
                    android:padding="11dp"
                    android:src="@drawable/kova_ic_pause"
                    android:contentDescription="Pause" />

                <ImageView
                    android:layout_width="36dp"
                    android:layout_height="36dp"
                    android:background="@drawable/kova_turntable_ctrl_btn"
                    android:padding="9dp"
                    android:src="@drawable/kova_ic_next_dark"
                    android:contentDescription="Next" />

                <ImageView
                    android:layout_width="30dp"
                    android:layout_height="30dp"
                    android:layout_marginLeft="6dp"
                    android:padding="6dp"
                    android:src="@drawable/kova_ic_repeat_all_dark"
                    android:contentDescription="Repeat" />
            </LinearLayout>
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="1:24"
            android:textColor="#FF6E685C"
            android:textSize="10sp" />

        <ProgressBar
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="0dp"
            android:layout_height="4dp"
            android:layout_weight="1"
            android:layout_marginLeft="8dp"
            android:layout_marginRight="8dp"
            android:max="1000"
            android:progress="420"
            android:progressDrawable="@drawable/kova_turntable_progress" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="3:20"
            android:textColor="#FF6E685C"
            android:textSize="10sp" />
    </LinearLayout>
</LinearLayout>
`,
);

// === Variant B: KOVA Tiles (C · Tiles 4-tile bento layout + timeline seek bar + dark dock: Queue | Prev | Next | Repeat) ===
fs.writeFileSync(
  path.join(layoutDir, 'widget_tiles.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_tiles_shell_bg"
    android:orientation="vertical"
    android:padding="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal"
        android:layout_marginBottom="8dp">

        <FrameLayout
            android:id="@+id/widget_art_frame"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginRight="4dp">

            <ImageView
                android:id="@+id/widget_art_img"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_tiles_art_default"
                android:scaleType="fitCenter"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:id="@+id/widget_info_box"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="4dp"
            android:background="@drawable/kova_tiles_lime_bg"
            android:orientation="vertical"
            android:gravity="bottom"
            android:paddingLeft="14dp"
            android:paddingRight="14dp"
            android:paddingTop="12dp"
            android:paddingBottom="14dp">

            <TextView
                android:id="@+id/widget_track_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="KOVA Studio"
                android:textColor="#FF161A06"
                android:textSize="17sp"
                android:textStyle="bold"
                android:maxLines="2"
                android:ellipsize="end" />

            <TextView
                android:id="@+id/widget_track_artist"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:text="Tap play"
                android:textColor="#FF3D4616"
                android:textSize="12sp"
                android:singleLine="true"
                android:ellipsize="end" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal"
        android:layout_marginBottom="6dp">

        <FrameLayout
            android:id="@+id/widget_eq_tile"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginRight="4dp"
            android:background="@drawable/kova_tiles_lavender_bg"
            android:paddingLeft="16dp"
            android:paddingRight="16dp"
            android:paddingTop="14dp"
            android:paddingBottom="14dp">

            <ViewFlipper
                android:id="@+id/widget_eq_flipper"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:layout_gravity="center"
                android:autoStart="true"
                android:flipInterval="110"
                android:visibility="visible">
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f0" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 1" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f1" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 2" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f2" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 3" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f3" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 4" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f4" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 5" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f5" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 6" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f6" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 7" />
                <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/kova_tiles_eq_f7" android:scaleType="fitCenter" android:contentDescription="Equalizer frame 8" />
            </ViewFlipper>

            <ImageView
                android:id="@+id/widget_eq_paused"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:layout_gravity="center"
                android:src="@drawable/kova_tiles_eq_paused"
                android:scaleType="fitCenter"
                android:contentDescription="Equalizer paused" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="4dp"
            android:background="@drawable/kova_tiles_coral_pill">

            <ImageButton
                android:id="@+id/widget_btn_play_pause"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:background="@android:color/transparent"
                android:scaleType="centerInside"
                android:src="@drawable/kova_ic_play_espresso"
                android:contentDescription="Play or pause" />
        </FrameLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="22dp"
        android:layout_marginBottom="6dp"
        android:paddingLeft="8dp"
        android:paddingRight="8dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/widget_time_elapsed"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FFDAD8E5"
            android:textSize="10sp"
            android:gravity="left|center_vertical" />

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="6dp"
            android:layout_marginRight="6dp">

            <ProgressBar
                android:id="@+id/widget_progress_bar"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="4dp"
                android:layout_gravity="center_vertical"
                android:max="1000"
                android:progress="0"
                android:progressDrawable="@drawable/kova_tiles_progress" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:orientation="horizontal">
                <ImageView
                    android:id="@+id/widget_seek_0"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 5%" />
                <ImageView
                    android:id="@+id/widget_seek_1"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 15%" />
                <ImageView
                    android:id="@+id/widget_seek_2"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 25%" />
                <ImageView
                    android:id="@+id/widget_seek_3"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 35%" />
                <ImageView
                    android:id="@+id/widget_seek_4"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 45%" />
                <ImageView
                    android:id="@+id/widget_seek_5"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 55%" />
                <ImageView
                    android:id="@+id/widget_seek_6"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 65%" />
                <ImageView
                    android:id="@+id/widget_seek_7"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 75%" />
                <ImageView
                    android:id="@+id/widget_seek_8"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 85%" />
                <ImageView
                    android:id="@+id/widget_seek_9"
                    android:layout_width="0dp"
                    android:layout_height="match_parent"
                    android:layout_weight="1"
                    android:background="@android:color/transparent"
                    android:contentDescription="Seek 95%" />
            </LinearLayout>
        </FrameLayout>

        <TextView
            android:id="@+id/widget_time_total"
            android:layout_width="32dp"
            android:layout_height="wrap_content"
            android:text="0:00"
            android:textColor="#FFDAD8E5"
            android:textSize="10sp"
            android:gravity="right|center_vertical" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_dock_row"
        android:layout_width="match_parent"
        android:layout_height="48dp"
        android:background="@drawable/kova_tiles_dock_bg"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingLeft="6dp"
        android:paddingRight="6dp">

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_playlists"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_playlists"
                android:contentDescription="Select playlist" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_queue"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_queue"
                android:contentDescription="Open queue" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_prev"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_prev"
                android:contentDescription="Previous track" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_next"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_next"
                android:contentDescription="Next track" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_repeat"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:layout_gravity="center"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="7dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_repeat_all"
                android:contentDescription="Cycle repeat mode" />
        </FrameLayout>
    </LinearLayout>
</LinearLayout>
`,
);

// === RemoteViews-safe static preview for Tiles (only LinearLayout, FrameLayout, ImageView, TextView, ProgressBar) ===
fs.writeFileSync(
  path.join(layoutDir, 'kova_tiles_preview.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_tiles_shell_bg"
    android:orientation="vertical"
    android:padding="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal"
        android:layout_marginBottom="8dp">

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginRight="4dp">

            <ImageView
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_tiles_art_default"
                android:scaleType="centerCrop"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="4dp"
            android:background="@drawable/kova_tiles_lime_bg"
            android:orientation="vertical"
            android:gravity="bottom"
            android:paddingLeft="14dp"
            android:paddingRight="14dp"
            android:paddingTop="12dp"
            android:paddingBottom="14dp">

            <TextView
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="Midnight drive"
                android:textColor="#FF161A06"
                android:textSize="17sp"
                android:textStyle="bold"
                android:maxLines="2"
                android:ellipsize="end" />

            <TextView
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:text="Nova Lane"
                android:textColor="#FF3D4616"
                android:textSize="12sp"
                android:singleLine="true"
                android:ellipsize="end" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal"
        android:layout_marginBottom="6dp">

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginRight="4dp"
            android:background="@drawable/kova_tiles_lavender_bg"
            android:paddingLeft="16dp"
            android:paddingRight="16dp"
            android:paddingTop="14dp"
            android:paddingBottom="14dp">

            <ImageView
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:layout_gravity="center"
                android:src="@drawable/kova_tiles_eq_playing"
                android:scaleType="fitCenter"
                android:contentDescription="Equalizer" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="4dp"
            android:background="@drawable/kova_tiles_coral_pill">

            <ImageView
                android:layout_width="42dp"
                android:layout_height="42dp"
                android:layout_gravity="center"
                android:src="@drawable/kova_ic_pause_espresso"
                android:contentDescription="Pause" />
        </FrameLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="6dp"
        android:paddingLeft="8dp"
        android:paddingRight="8dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="1:24"
            android:textColor="#FFDAD8E5"
            android:textSize="10sp" />

        <ProgressBar
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="0dp"
            android:layout_height="4dp"
            android:layout_weight="1"
            android:layout_marginLeft="8dp"
            android:layout_marginRight="8dp"
            android:max="1000"
            android:progress="420"
            android:progressDrawable="@drawable/kova_tiles_progress" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="3:20"
            android:textColor="#FFDAD8E5"
            android:textSize="10sp" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="48dp"
        android:background="@drawable/kova_tiles_dock_bg"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingLeft="10dp"
        android:paddingRight="10dp">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:gravity="center">

            <ImageView
                android:layout_width="42dp"
                android:layout_height="34dp"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="9dp"
                android:src="@drawable/kova_ic_queue"
                android:contentDescription="Queue" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:gravity="center">

            <ImageView
                android:layout_width="42dp"
                android:layout_height="34dp"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="9dp"
                android:src="@drawable/kova_ic_prev"
                android:contentDescription="Previous" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:gravity="center">

            <ImageView
                android:layout_width="42dp"
                android:layout_height="34dp"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="9dp"
                android:src="@drawable/kova_ic_next"
                android:contentDescription="Next" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:gravity="center">

            <ImageView
                android:layout_width="42dp"
                android:layout_height="34dp"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="9dp"
                android:src="@drawable/kova_ic_repeat_all"
                android:contentDescription="Repeat" />
        </LinearLayout>
    </LinearLayout>
</LinearLayout>
`,
);

// === Variant C: KOVA Mini (1x2 horizontal bar — resize-safe & theme-adaptive) ===
fs.writeFileSync(
  path.join(layoutDir, 'widget_mini_1x2.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_turntable_bg_dark"
    android:orientation="horizontal"
    android:gravity="center_vertical"
    android:paddingLeft="8dp"
    android:paddingRight="8dp"
    android:paddingTop="6dp"
    android:paddingBottom="6dp">

    <FrameLayout
        android:id="@+id/widget_art_frame"
        android:layout_width="40dp"
        android:layout_height="40dp">

        <ImageView
            android:id="@+id/widget_art_img"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:src="@drawable/kova_widget_art_rounded_fallback_dark"
            android:scaleType="fitCenter"
            android:contentDescription="Album artwork" />
    </FrameLayout>

    <LinearLayout
        android:id="@+id/widget_info_box"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:orientation="vertical"
        android:paddingLeft="8dp"
        android:paddingRight="6dp">

        <TextView
            android:id="@+id/widget_track_title"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="KOVA"
            android:textColor="#FFF5F4F0"
            android:textSize="13sp"
            android:textStyle="bold"
            android:singleLine="true"
            android:ellipsize="end" />

        <TextView
            android:id="@+id/widget_track_artist"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Tap play"
            android:textColor="#FFA6A5AC"
            android:textSize="11sp"
            android:singleLine="true"
            android:ellipsize="end" />
    </LinearLayout>

    <ImageButton
        android:id="@+id/widget_btn_play_pause"
        android:layout_width="34dp"
        android:layout_height="34dp"
        android:background="@drawable/kova_turntable_play_btn"
        android:padding="8dp"
        android:scaleType="fitCenter"
        android:src="@drawable/kova_ic_play"
        android:contentDescription="Play or pause" />

    <ImageButton
        android:id="@+id/widget_btn_next"
        android:layout_width="34dp"
        android:layout_height="34dp"
        android:layout_marginLeft="4dp"
        android:background="@drawable/kova_turntable_ctrl_btn_dark"
        android:padding="8dp"
        android:scaleType="fitCenter"
        android:src="@drawable/kova_ic_next"
        android:contentDescription="Next track" />
</LinearLayout>
`,
);

// === Variant D: KOVA Square (2x2 compact bento card — resize-safe, rounded art & theme-adaptive) ===
fs.writeFileSync(
  path.join(layoutDir, 'widget_square_2x2.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kova_tiles_shell_bg"
    android:orientation="vertical"
    android:padding="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:layout_marginBottom="8dp">

        <FrameLayout
            android:id="@+id/widget_art_frame"
            android:layout_width="52dp"
            android:layout_height="52dp">

            <ImageView
                android:id="@+id/widget_art_img"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:src="@drawable/kova_widget_art_rounded_fallback_dark"
                android:scaleType="fitCenter"
                android:contentDescription="Album artwork" />
        </FrameLayout>

        <LinearLayout
            android:id="@+id/widget_info_box"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical"
            android:paddingLeft="8dp">

            <TextView
                android:id="@+id/widget_track_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="KOVA"
                android:textColor="#FFF5F4F0"
                android:textSize="13sp"
                android:textStyle="bold"
                android:maxLines="2"
                android:ellipsize="end" />

            <TextView
                android:id="@+id/widget_track_artist"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:text="Tap play"
                android:textColor="#FFA6A5AC"
                android:textSize="11sp"
                android:singleLine="true"
                android:ellipsize="end" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_dock_row"
        android:layout_width="match_parent"
        android:layout_height="38dp"
        android:background="@drawable/kova_tiles_dock_bg"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingLeft="4dp"
        android:paddingRight="4dp">

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_prev"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_prev"
                android:contentDescription="Previous track" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1.25"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_play_pause"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:background="@drawable/kova_turntable_play_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_play"
                android:contentDescription="Play or pause" />
        </FrameLayout>

        <FrameLayout
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:padding="3dp">

            <ImageButton
                android:id="@+id/widget_btn_next"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:background="@drawable/kova_tiles_dock_btn"
                android:padding="8dp"
                android:scaleType="fitCenter"
                android:src="@drawable/kova_ic_next"
                android:contentDescription="Next track" />
        </FrameLayout>
    </LinearLayout>
</LinearLayout>
`,
);

fs.writeFileSync(
  path.join(xmlDir, 'kova_turntable_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="132dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="56dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:maxResizeWidth="500dp"
    android:maxResizeHeight="560dp"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:updatePeriodMillis="0"
    android:initialLayout="@layout/widget_turntable"
    android:previewLayout="@layout/kova_turntable_preview"
    android:previewImage="@drawable/kova_turntable_preview"
    android:description="@string/kova_turntable_description" />
`,
);

fs.writeFileSync(
  path.join(xmlDir, 'kova_tiles_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="208dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="56dp"
    android:targetCellWidth="4"
    android:targetCellHeight="3"
    android:maxResizeWidth="500dp"
    android:maxResizeHeight="560dp"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:updatePeriodMillis="0"
    android:initialLayout="@layout/widget_tiles"
    android:previewLayout="@layout/kova_tiles_preview"
    android:previewImage="@drawable/kova_tiles_preview"
    android:description="@string/kova_tiles_description" />
`,
);

fs.writeFileSync(
  path.join(xmlDir, 'kova_mini_1x2_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="128dp"
    android:minHeight="56dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="48dp"
    android:targetCellWidth="2"
    android:targetCellHeight="1"
    android:maxResizeWidth="420dp"
    android:maxResizeHeight="120dp"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:updatePeriodMillis="0"
    android:initialLayout="@layout/widget_mini_1x2"
    android:previewLayout="@layout/widget_mini_1x2"
    android:description="@string/kova_mini_1x2_description" />
`,
);

fs.writeFileSync(
  path.join(xmlDir, 'kova_square_2x2_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="128dp"
    android:minHeight="128dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:maxResizeWidth="320dp"
    android:maxResizeHeight="320dp"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:updatePeriodMillis="0"
    android:initialLayout="@layout/widget_square_2x2"
    android:previewLayout="@layout/widget_square_2x2"
    android:description="@string/kova_square_2x2_description" />
`,
);

// 4. Harden AndroidManifest.xml with authentic app label, extractNativeLibs (required for yt-dlp/aria2c), HTTPS traffic, kova://auth & kova://widget deep-links, Foreground Service & AppWidgetProvider
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.REQUEST_INSTALL_PACKAGES',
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
  if (manifest.includes('android:extractNativeLibs=')) {
    manifest = manifest.replace(/\s*android:extractNativeLibs="(?:true|false)"/g, '');
  }
  if (!manifest.includes('KovaMediaPlaybackService')) {
    manifest = manifest.replace(
      '</application>',
      `        <service
            android:name=".KovaMediaPlaybackService"
            android:enabled="true"
            android:exported="false"
            android:stopWithTask="false"
            android:foregroundServiceType="mediaPlayback" />
    </application>`,
    );
  }
  if (!manifest.includes('kovafileprovider')) {
    manifest = manifest.replace(
      '</application>',
      `        <provider
            android:name=".KovaUpdateFileProvider"
            android:authorities="\${applicationId}.kovafileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/kova_file_paths" />
        </provider>
    </application>`,
    );
  }
  if (!manifest.includes('application/vnd.android.package-archive')) {
    const apkQueryIntent = `        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="application/vnd.android.package-archive" />
        </intent>`;
    if (manifest.includes('</queries>')) {
      manifest = manifest.replace('</queries>', `${apkQueryIntent}\n    </queries>`);
    } else {
      manifest = manifest.replace(
        '</manifest>',
        `    <queries>\n${apkQueryIntent}\n    </queries>\n</manifest>`,
      );
    }
  }
  if (!manifest.includes('KovaInstallStatusReceiver')) {
    manifest = manifest.replace(
      '</application>',
      `        <receiver
            android:name=".KovaInstallStatusReceiver"
            android:exported="false" />
    </application>`,
    );
  }
  // Strip legacy widget service & duplicate receivers on reruns
  manifest = manifest
    .replace(/\s*<service\b[^>]*android:name="\.KovaWidgetPlaylistService"[^>]*\/>/g, '')
    .replace(/\s*<service\b[^>]*android:name="\.KovaWidgetPlaylistService"[^>]*>[\s\S]*?<\/service>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaCompactWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaMiniWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaAppWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaTurntableWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaTilesWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaMiniBarWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '')
    .replace(/\s*<receiver\b[^>]*android:name="\.KovaSquareWidgetProvider"[^>]*>[\s\S]*?<\/receiver>/g, '');
  manifest = manifest.replace(
    '</application>',
    `        <receiver
            android:name=".KovaTurntableWidgetProvider"
            android:exported="true"
            android:label="${appDisplayName} Turntable">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.CONFIGURATION_CHANGED" />
                <action android:name="com.xeno.kova.TOGGLE_QUEUE" />
                <action android:name="com.xeno.kova.ACTION_SET_REPEAT" />
                <action android:name="com.xeno.kova.ACTION_CYCLE_REPEAT" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/kova_turntable_widget_info" />
        </receiver>
        <receiver
            android:name=".KovaTilesWidgetProvider"
            android:exported="true"
            android:label="${appDisplayName} Tiles">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.CONFIGURATION_CHANGED" />
                <action android:name="com.xeno.kova.TOGGLE_QUEUE" />
                <action android:name="com.xeno.kova.ACTION_SET_REPEAT" />
                <action android:name="com.xeno.kova.ACTION_CYCLE_REPEAT" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/kova_tiles_widget_info" />
        </receiver>
        <receiver
            android:name=".KovaMiniBarWidgetProvider"
            android:exported="true"
            android:label="${appDisplayName} Mini (1×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.CONFIGURATION_CHANGED" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/kova_mini_1x2_widget_info" />
        </receiver>
        <receiver
            android:name=".KovaSquareWidgetProvider"
            android:exported="true"
            android:label="${appDisplayName} Square (2×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.CONFIGURATION_CHANGED" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/kova_square_2x2_widget_info" />
        </receiver>
    </application>`,
  );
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
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova" android:host="widget" />
            </intent-filter>${
              isBetaClone
                ? `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova-beta" android:host="auth" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova-beta" android:host="widget" />
            </intent-filter>`
                : ''
            }
        </activity>`,
    );
  } else if (!manifest.includes('android:host="widget"')) {
    manifest = manifest.replace(
      '</activity>',
      `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova" android:host="widget" />
            </intent-filter>${
              isBetaClone
                ? `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova-beta" android:host="auth" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kova-beta" android:host="widget" />
            </intent-filter>`
                : ''
            }
        </activity>`,
    );
  }
  fs.writeFileSync(manifestPath, manifest);
}

// 4.1 Scoped FileProvider paths strictly limited to cache/updates/ for in-place APK upgrades
const xmlResDir = path.join(resDir, 'xml');
fs.mkdirSync(xmlResDir, { recursive: true });
fs.writeFileSync(
  path.join(xmlResDir, 'kova_file_paths.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="kova_updates" path="updates/" />
</paths>
`,
);

let allowedApiHost = 'kova.harshthakur750556.workers.dev';
try {
  const rawApiOrigin =
    process.env.KOVA_API_ORIGIN ||
    process.env.NEXT_PUBLIC_KOVA_API_ORIGIN ||
    'https://kova.harshthakur750556.workers.dev';
  const parsed = new URL(rawApiOrigin);
  if (parsed.hostname && /^[a-z0-9.-]+$/i.test(parsed.hostname)) {
    allowedApiHost = parsed.hostname.toLowerCase();
  }
} catch {
  /* keep default host */
}

const javaPkgDir = path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova');
fs.mkdirSync(javaPkgDir, { recursive: true });

// 4.0a Dedicated FileProvider subclass for scoped cache/updates/ APK installs (avoids duplicate androidx.core.content.FileProvider manifest component)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaUpdateFileProvider.java'),
  `package com.xeno.kova;

import androidx.core.content.FileProvider;

public class KovaUpdateFileProvider extends FileProvider {
}
`,
);

// 4.0b PackageInstaller.Session status callback receiver (non-exported) for Android 14-16 structured install errors
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaInstallStatusReceiver.java'),
  `package com.xeno.kova;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

public class KovaInstallStatusReceiver extends BroadcastReceiver {
    public static final String ACTION_INSTALL_STATUS = "com.xeno.kova.ACTION_INSTALL_STATUS";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        int sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
        String pkg = intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME);
        String statusMsg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);

        switch (status) {
            case PackageInstaller.STATUS_PENDING_USER_ACTION: {
                try {
                    Intent confirmIntent = Build.VERSION.SDK_INT >= 33
                        ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                        : intent.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirmIntent != null) {
                        confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        KovaBetaLogger.log(context, "INFO", "UPDATER", "PackageInstaller STATUS_PENDING_USER_ACTION session=" + sessionId + " pkg=" + pkg);
                        MainActivity.emitUpdaterEvent("installing", 100, "Confirm update in the Android installer dialog...", null);
                        context.startActivity(confirmIntent);
                    } else {
                        KovaBetaLogger.log(context, "ERROR", "UPDATER", "STATUS_PENDING_USER_ACTION missing EXTRA_INTENT session=" + sessionId);
                        MainActivity.emitUpdaterEvent("error", 0, "Could not open the Android install confirmation dialog. Download directly using the APK link.", "INSTALL_FAILED");
                    }
                } catch (Exception err) {
                    KovaBetaLogger.log(context, "ERROR", "UPDATER", "Failed starting confirmation intent: " + err.getMessage());
                    MainActivity.emitUpdaterEvent("error", 0, "Could not launch the Android install confirmation dialog. Download directly using the APK link.", "INSTALL_FAILED");
                }
                break;
            }
            case PackageInstaller.STATUS_SUCCESS:
                KovaBetaLogger.log(context, "INFO", "UPDATER", "PackageInstaller STATUS_SUCCESS session=" + sessionId + " pkg=" + pkg);
                MainActivity.clearUpdaterCacheFiles(context);
                MainActivity.emitUpdaterEvent("installed", 100, "Update installed successfully.", null, 0L, 0L);
                break;
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "INSTALL_CONFLICT session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "Package conflicts with the existing installation. If the signing key changed, uninstall the current build and install this APK fresh.", "INSTALL_CONFLICT");
                break;
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "INSTALL_INCOMPATIBLE session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "This APK is not compatible with your device or Android version.", "INSTALL_INCOMPATIBLE");
                break;
            case PackageInstaller.STATUS_FAILURE_INVALID:
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "INVALID_APK session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "The update APK is invalid or corrupted. Please retry or download via browser.", "INVALID_APK");
                break;
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "STORAGE_LOW session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "Not enough free storage space to install this update.", "STORAGE_LOW");
                break;
            case PackageInstaller.STATUS_FAILURE_BLOCKED:
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "INSTALL_BLOCKED session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "Installation was blocked by Android or device policy.", "INSTALL_BLOCKED");
                break;
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                KovaBetaLogger.log(context, "INFO", "UPDATER", "CANCELLED session=" + sessionId + " msg=" + statusMsg);
                MainActivity.emitUpdaterEvent("error", 0, "Update installation was cancelled.", "CANCELLED");
                break;
            default: {
                KovaBetaLogger.log(context, "ERROR", "UPDATER", "INSTALL_FAILED status=" + status + " session=" + sessionId + " msg=" + statusMsg);
                String detailMsg = (statusMsg != null && !statusMsg.trim().isEmpty())
                    ? "Android package installer failed: " + statusMsg.trim()
                    : "Android package installer declined this update. Try downloading directly via browser.";
                MainActivity.emitUpdaterEvent("error", 0, detailMsg, "INSTALL_FAILED");
                break;
            }
        }
    }
}
`,
);

// 4.0 Thread-safe async unified JSONL diagnostic logger & Downloads exporter (Beta Testing Clone)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaBetaLogger.java'),
  `package com.xeno.kova;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Process;
import android.provider.MediaStore;
import android.util.Base64;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;

public final class KovaBetaLogger {
    private static final Object LOCK = new Object();
    private static final boolean BETA_BUILD = ${isBetaClone ? 'true' : 'false'};
    private static final String LOG_FILE_NAME = "kova-beta-native.log";
    private static final String JSONL_FILE_NAME = "kova-beta-native.jsonl";
    private static final String JSONL_PREV_FILE_NAME = "kova-beta-native.prev.jsonl";
    private static final long MAX_JSONL_BYTES = 50L * 1024L * 1024L; // 50 MB rotation
    private static final long MAX_TXT_BYTES = 4L * 1024L * 1024L;
    private static final long BOOT_AT_MS = System.currentTimeMillis();
    private static final String SESSION_ID = "nses_" + Long.toString(BOOT_AT_MS, 36);
    private static final AtomicLong SEQ = new AtomicLong(1L);
    private static final AtomicLong DROPPED = new AtomicLong(0L);
    private static final AtomicBoolean HOOKS_INSTALLED = new AtomicBoolean(false);
    private static final ExecutorService WRITER = Executors.newSingleThreadExecutor();

    private KovaBetaLogger() {}

    public static boolean isBetaBuild() {
        return BETA_BUILD;
    }

    private static File getLogFile(Context ctx) {
        return new File(ctx.getFilesDir(), LOG_FILE_NAME);
    }

    private static File getJsonlFile(Context ctx) {
        return new File(ctx.getFilesDir(), JSONL_FILE_NAME);
    }

    private static File getJsonlPrevFile(Context ctx) {
        return new File(ctx.getFilesDir(), JSONL_PREV_FILE_NAME);
    }

    private static String nowIsoUtc(long ms) {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date(ms));
    }

    /**
     * Redacts bearer tokens, cookies, API keys, emails, and signed URL secrets while
     * preserving host, path, HTTP status, itag, expiry, and error codes (e.g. code=unavailable).
     */
    public static String sanitize(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replace('\\r', ' ').replace('\\n', ' ');
        cleaned = cleaned.replaceAll("(?i)Bearer\\\\s+[A-Za-z0-9._\\\\-~+/=]+", "Bearer [REDACTED]");
        cleaned = cleaned.replaceAll("(?i)((?:^|[?&\\\\s\\\"'])(?:idToken|id_token|accessToken|access_token|refreshToken|refresh_token|token|auth|apikey|apiKey|api_key|key|secret|password|cookie|sig|signature|lsig|n|s)=)[^&#\\\\s\\\"']+", "$1[REDACTED]");
        cleaned = cleaned.replaceAll("\\\\b([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\\\\.[A-Za-z]{2,})\\\\b", "$1***@$2");
        if (cleaned.length() > 1400) {
            cleaned = cleaned.substring(0, 1400) + "...(truncated)";
        }
        return cleaned;
    }

    private static void rotateIfNeededLocked(File current, File prev, long maxBytes) {
        if (current.exists() && current.length() >= maxBytes) {
            if (prev.exists() && !prev.delete()) {
                DROPPED.incrementAndGet();
            }
            if (!current.renameTo(prev)) {
                DROPPED.incrementAndGet();
            }
        }
    }

    private static void appendLineSync(Context ctx, String txtLine, String jsonLine) {
        if (!BETA_BUILD || ctx == null) return;
        synchronized (LOCK) {
            try {
                File txtFile = getLogFile(ctx.getApplicationContext());
                rotateIfNeededLocked(txtFile, new File(ctx.getFilesDir(), LOG_FILE_NAME + ".prev"), MAX_TXT_BYTES);
                try (FileOutputStream fos = new FileOutputStream(txtFile, true)) {
                    fos.write((txtLine + "\\n").getBytes(StandardCharsets.UTF_8));
                }
            } catch (Throwable err) {
                DROPPED.incrementAndGet();
                System.err.println("[KovaBetaLogger] txt write failed: " + err.getMessage());
            }
            if (jsonLine != null && !jsonLine.isEmpty()) {
                try {
                    File jsonFile = getJsonlFile(ctx.getApplicationContext());
                    rotateIfNeededLocked(jsonFile, getJsonlPrevFile(ctx.getApplicationContext()), MAX_JSONL_BYTES);
                    try (FileOutputStream fos = new FileOutputStream(jsonFile, true)) {
                        fos.write((jsonLine + "\\n").getBytes(StandardCharsets.UTF_8));
                    }
                } catch (Throwable err) {
                    DROPPED.incrementAndGet();
                    System.err.println("[KovaBetaLogger] jsonl write failed: " + err.getMessage());
                }
            }
        }
    }

    private static String buildJsonlRecord(
        String level,
        String category,
        String event,
        String message,
        String traceId,
        String errorStr,
        String stackStr
    ) {
        long nowMs = System.currentTimeMillis();
        long seq = SEQ.getAndIncrement();
        JSONObject obj = new JSONObject();
        try {
            obj.put("id", seq);
            obj.put("seq", seq);
            obj.put("ts", nowIsoUtc(nowMs));
            obj.put("tsMs", nowMs);
            obj.put("elapsedMs", Math.max(0L, nowMs - BOOT_AT_MS));
            obj.put("level", level.toLowerCase(Locale.US));
            obj.put("category", category.toUpperCase(Locale.US));
            obj.put("event", event != null ? event : "log");
            obj.put("sessionId", SESSION_ID);
            obj.put("traceId", traceId != null ? traceId : JSONObject.NULL);
            obj.put("thread", Thread.currentThread().getName());
            obj.put("process", "android:" + Process.myPid());
            obj.put("source", "native");
            JSONObject data = new JSONObject();
            data.put("message", sanitize(message));
            obj.put("data", data);
            obj.put("error", errorStr != null ? sanitize(errorStr) : JSONObject.NULL);
            obj.put("stack", stackStr != null ? sanitize(stackStr) : JSONObject.NULL);
            return obj.toString();
        } catch (Throwable err) {
            System.err.println("[KovaBetaLogger] buildJsonlRecord failed: " + err.getMessage());
            return "";
        }
    }

    public static void log(Context ctx, String level, String tag, String message) {
        logWithTrace(ctx, level, tag, tag, message, null, null, false);
    }

    public static void logException(Context ctx, String tag, String contextMsg, Throwable error, boolean sync) {
        StringWriter sw = new StringWriter();
        if (error != null) {
            error.printStackTrace(new PrintWriter(sw));
        }
        String errStr = error != null ? (error.getClass().getSimpleName() + ": " + error.getMessage()) : "unknown";
        logWithTrace(ctx, "ERROR", tag, "exception", contextMsg, null, errStr + " | " + sw.toString(), sync);
    }

    public static void logWithTrace(
        final Context ctx,
        final String level,
        final String category,
        final String event,
        final String message,
        final String traceId,
        final String errorAndStack,
        boolean sync
    ) {
        if (!BETA_BUILD || ctx == null) return;
        final Context app = ctx.getApplicationContext();
        final String lvl = (level == null || level.isEmpty()) ? "INFO" : level.toUpperCase(Locale.US);
        final String cat = (category == null || category.isEmpty()) ? "NATIVE" : category.toUpperCase(Locale.US);
        final String ev = (event == null || event.isEmpty()) ? cat : event;
        final long nowMs = System.currentTimeMillis();
        final String tracePart = (traceId != null && !traceId.isEmpty()) ? " [trace=" + sanitize(traceId) + "]" : "";
        final String txtLine = "[" + nowIsoUtc(nowMs) + "] [" + lvl + "] [" + cat + "]" + tracePart + " " + sanitize(message);
        final String jsonLine = buildJsonlRecord(lvl, cat, ev, message, traceId, errorAndStack, null);
        if (sync) {
            appendLineSync(app, txtLine, jsonLine);
            return;
        }
        try {
            WRITER.execute(() -> appendLineSync(app, txtLine, jsonLine));
        } catch (Throwable err) {
            DROPPED.incrementAndGet();
            appendLineSync(app, txtLine, jsonLine);
        }
    }

    public static void appendBatchJsonl(final Context ctx, final String rawJsonl) {
        if (!BETA_BUILD || ctx == null || rawJsonl == null || rawJsonl.trim().isEmpty()) return;
        final Context app = ctx.getApplicationContext();
        try {
            WRITER.execute(() -> {
                synchronized (LOCK) {
                    try {
                        File jsonFile = getJsonlFile(app);
                        rotateIfNeededLocked(jsonFile, getJsonlPrevFile(app), MAX_JSONL_BYTES);
                        String[] lines = rawJsonl.split("\\\\r?\\\\n");
                        try (FileOutputStream fos = new FileOutputStream(jsonFile, true)) {
                            for (String ln : lines) {
                                if (ln == null || ln.trim().isEmpty()) continue;
                                String cleanLine = ln.replaceAll("(?i)Bearer\\\\s+[A-Za-z0-9._\\\\-~+/=]+", "Bearer [REDACTED]")
                                    .replaceAll("(?i)(token|id_token|idToken|access_token|accessToken|refresh_token|refreshToken|password|secret|apikey|api_key|apiKey|key|cookie|sig|signature|lsig)=[^&\\\\s\\\"']+", "$1=[REDACTED]")
                                    .replaceAll("\\\\b([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\\\\.[A-Za-z]{2,})\\\\b", "$1***@$2");
                                fos.write((cleanLine + "\\n").getBytes(StandardCharsets.UTF_8));
                            }
                        }
                    } catch (Throwable err) {
                        DROPPED.incrementAndGet();
                        System.err.println("[KovaBetaLogger] appendBatchJsonl failed: " + err.getMessage());
                    }
                }
            });
        } catch (Throwable err) {
            DROPPED.incrementAndGet();
            System.err.println("[KovaBetaLogger] batch executor failed: " + err.getMessage());
        }
    }

    public static void markBug(Context ctx, String note, String snapshotJson) {
        logWithTrace(
            ctx,
            "WARN",
            "BUG_MARK",
            "user_marked_bug",
            "note=" + sanitize(note) + " snapshot=" + sanitize(snapshotJson),
            "nb_" + Long.toString(System.currentTimeMillis(), 36),
            null,
            true
        );
    }

    public static void installCrashAndExitHooks(final Context ctx) {
        if (!BETA_BUILD || ctx == null || !HOOKS_INSTALLED.compareAndSet(false, true)) return;
        final Context app = ctx.getApplicationContext();

        // 1. Uncaught Java/Kotlin exception handler (writes synchronously before process dies)
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                StringWriter sw = new StringWriter();
                throwable.printStackTrace(new PrintWriter(sw));
                String msg = "FATAL uncaught exception on thread=" + thread.getName() + " " + throwable.getClass().getName() + ": " + throwable.getMessage();
                String jsonLine = buildJsonlRecord("ERROR", "CRASH", "uncaught_exception", msg, null, throwable.toString(), sw.toString());
                appendLineSync(app, "[" + nowIsoUtc(System.currentTimeMillis()) + "] [ERROR] [CRASH] " + sanitize(msg), jsonLine);
            } catch (Throwable ignored) {
                System.err.println("[KovaBetaLogger] crash handler write failed: " + ignored.getMessage());
            }
            if (previous != null) {
                previous.uncaughtException(thread, throwable);
            }
        });

        // 2. Android 11+ (API 30) ApplicationExitInfo capture (ANR, low memory, native crash)
        if (Build.VERSION.SDK_INT >= 30) {
            WRITER.execute(() -> {
                try {
                    ActivityManager am = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
                    if (am == null) return;
                    SharedPreferences prefs = app.getSharedPreferences("kova_beta_logger", Context.MODE_PRIVATE);
                    long lastSeenTs = prefs.getLong("last_seen_exit_ts", 0L);
                    long maxSeenTs = lastSeenTs;
                    List<ApplicationExitInfo> reasons = am.getHistoricalProcessExitReasons(app.getPackageName(), 0, 5);
                    if (reasons == null) return;
                    for (ApplicationExitInfo info : reasons) {
                        long ts = info.getTimestamp();
                        if (ts <= lastSeenTs) continue;
                        if (ts > maxSeenTs) maxSeenTs = ts;
                        String summary = "prevExit reason=" + info.getReason()
                            + " status=" + info.getStatus()
                            + " importance=" + info.getImportance()
                            + " ts=" + ts
                            + " desc=" + info.getDescription();
                        logWithTrace(app, info.getReason() == ApplicationExitInfo.REASON_EXIT_SELF ? "INFO" : "WARN", "CRASH", "app_exit_info", summary, null, null, false);
                    }
                    if (maxSeenTs > lastSeenTs) {
                        prefs.edit().putLong("last_seen_exit_ts", maxSeenTs).apply();
                    }
                } catch (Throwable err) {
                    System.err.println("[KovaBetaLogger] exit reasons read failed: " + err.getMessage());
                }
            });
        }
    }

    public static String collectRecentLogcat(int maxLines) {
        if (!BETA_BUILD) return "";
        StringBuilder sb = new StringBuilder();
        try {
            int safeLines = Math.max(20, Math.min(400, maxLines));
            ProcessBuilder pb = new ProcessBuilder("logcat", "-d", "--pid=" + Process.myPid(), "-t", String.valueOf(safeLines));
            java.lang.Process p = pb.start();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(sanitize(line)).append('\\n');
                }
            }
            p.destroy();
        } catch (Throwable err) {
            sb.append("(logcat unavailable: ").append(err.getMessage()).append(")\\n");
        }
        return sb.toString();
    }

    public static String readAll(Context ctx) {
        if (!BETA_BUILD || ctx == null) return "";
        synchronized (LOCK) {
            File f = getLogFile(ctx.getApplicationContext());
            if (!f.exists() || f.length() == 0L) return "";
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append('\\n');
                }
            } catch (Throwable err) {
                sb.append("(readAll error: ").append(err.getMessage()).append(")\\n");
            }
            return sb.toString();
        }
    }

    public static String readAllJsonl(Context ctx) {
        if (!BETA_BUILD || ctx == null) return "";
        synchronized (LOCK) {
            StringBuilder sb = new StringBuilder();
            File[] files = new File[]{getJsonlPrevFile(ctx.getApplicationContext()), getJsonlFile(ctx.getApplicationContext())};
            for (File f : files) {
                if (!f.exists() || f.length() == 0L) continue;
                try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line).append('\\n');
                    }
                } catch (Throwable err) {
                    System.err.println("[KovaBetaLogger] readAllJsonl error: " + err.getMessage());
                }
            }
            return sb.toString();
        }
    }

    public static String getStatsJson(Context ctx) {
        JSONObject obj = new JSONObject();
        int jsonlLines = 0;
        int txtLines = 0;
        long bytes = 0L;
        if (BETA_BUILD && ctx != null) {
            synchronized (LOCK) {
                File f = getJsonlFile(ctx.getApplicationContext());
                if (f.exists()) {
                    bytes = f.length();
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
                        while (br.readLine() != null) jsonlLines++;
                    } catch (Throwable err) {
                        System.err.println("[KovaBetaLogger] getStatsJson line count error: " + err.getMessage());
                    }
                }
                File txtFile = getLogFile(ctx.getApplicationContext());
                if (txtFile.exists()) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(txtFile), StandardCharsets.UTF_8))) {
                        while (br.readLine() != null) txtLines++;
                    } catch (Throwable err) {
                        System.err.println("[KovaBetaLogger] getStatsJson txt line count error: " + err.getMessage());
                    }
                }
            }
        }
        try {
            obj.put("bytes", bytes);
            obj.put("lineCount", jsonlLines);
            obj.put("droppedCount", DROPPED.get());
            obj.put("maxBytes", MAX_JSONL_BYTES);
            obj.put("nativeFileBytes", bytes);
            obj.put("nativeLineCount", jsonlLines);
            obj.put("nativeLines", jsonlLines);
            obj.put("nativeLogLines", txtLines);
            obj.put("nativeJsonlLines", jsonlLines);
            obj.put("isBetaClone", BETA_BUILD);
            obj.put("packageName", ctx != null ? ctx.getPackageName() : "");
        } catch (Exception err) {
            System.err.println("[KovaBetaLogger] getStatsJson error: " + err.getMessage());
        }
        return obj.toString();
    }

    public static void clear(Context ctx) {
        if (!BETA_BUILD || ctx == null) return;
        synchronized (LOCK) {
            DROPPED.set(0L);
            File[] targets = new File[]{
                getLogFile(ctx.getApplicationContext()),
                getJsonlFile(ctx.getApplicationContext()),
                getJsonlPrevFile(ctx.getApplicationContext()),
            };
            for (File f : targets) {
                if (f.exists() && !f.delete()) {
                    System.err.println("[KovaBetaLogger] Failed to delete " + f.getName());
                }
            }
        }
    }

    public static String saveToDownloads(Context ctx, String rawName, String content) {
        if (content == null) return "{\\"ok\\":false,\\"error\\":\\"Missing log content\\"}";
        return saveBytesToDownloads(ctx, rawName, content.getBytes(StandardCharsets.UTF_8), "text/plain", ".txt");
    }

    public static String saveBinaryToDownloads(Context ctx, String rawName, String base64Content, String mimeType) {
        try {
            byte[] payload = Base64.decode(base64Content != null ? base64Content : "", Base64.DEFAULT);
            String safeMime = (mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/zip";
            String ext = safeMime.contains("zip") ? ".zip" : ".bin";
            return saveBytesToDownloads(ctx, rawName, payload, safeMime, ext);
        } catch (Throwable err) {
            return "{\\"ok\\":false,\\"error\\":\\"" + sanitize(err.getMessage()) + "\\"}";
        }
    }

    private static String saveBytesToDownloads(Context ctx, String rawName, byte[] payload, String mimeType, String requiredExt) {
        JSONObject res = new JSONObject();
        try {
            if (!BETA_BUILD) {
                res.put("ok", false);
                res.put("error", "Diagnostic log export is only available in KOVA Beta developer builds");
                return res.toString();
            }
            if (ctx == null || payload == null) {
                res.put("ok", false);
                res.put("error", "Missing log payload or Android context");
                return res.toString();
            }
            String safeName = (rawName != null ? rawName : "kova-beta-diagnostic-log" + requiredExt)
                .replaceAll("[\\\\\\\\/:*?\\\"<>|\\\\p{Cntrl}]+", "_")
                .trim();
            if (safeName.isEmpty()) safeName = "kova-beta-diagnostic-log" + requiredExt;
            if (!safeName.toLowerCase(Locale.US).endsWith(requiredExt)) safeName += requiredExt;
            if (safeName.length() > 120) safeName = safeName.substring(0, 120 - requiredExt.length()) + requiredExt;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    ContentResolver resolver = ctx.getContentResolver();
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/KOVA");
                    cv.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri != null) {
                        try (OutputStream os = resolver.openOutputStream(uri)) {
                            if (os != null) {
                                os.write(payload);
                                os.flush();
                            }
                        }
                        cv.clear();
                        cv.put(MediaStore.Downloads.IS_PENDING, 0);
                        resolver.update(uri, cv, null, null);
                        res.put("ok", true);
                        res.put("fileName", safeName);
                        res.put("path", "Downloads/KOVA/" + safeName);
                        res.put("location", "Downloads/KOVA/" + safeName);
                        return res.toString();
                    }
                } catch (Throwable err) {
                    System.err.println("[KovaBetaLogger] MediaStore save failed: " + err.getMessage());
                }
            }

            try {
                File pubDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "KOVA");
                if (!pubDir.exists()) pubDir.mkdirs();
                File outFile = new File(pubDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                    fos.write(payload);
                    fos.flush();
                }
                res.put("ok", true);
                res.put("fileName", safeName);
                res.put("path", outFile.getAbsolutePath());
                res.put("location", outFile.getAbsolutePath());
                return res.toString();
            } catch (Throwable err) {
                System.err.println("[KovaBetaLogger] public dir save failed: " + err.getMessage());
            }

            File appDir = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (appDir != null) {
                if (!appDir.exists()) appDir.mkdirs();
                File fallbackFile = new File(appDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(fallbackFile, false)) {
                    fos.write(payload);
                    fos.flush();
                }
                res.put("ok", true);
                res.put("fileName", safeName);
                res.put("path", fallbackFile.getAbsolutePath());
                res.put("location", fallbackFile.getAbsolutePath());
                return res.toString();
            }

            res.put("ok", false);
            res.put("error", "Could not access Downloads folder on device");
        } catch (Throwable t) {
            try {
                res.put("ok", false);
                res.put("error", t.getMessage() != null ? t.getMessage() : "Write error");
            } catch (Exception err) {
                System.err.println("[KovaBetaLogger] JSON build error: " + err.getMessage());
            }
        }
        return res.toString();
    }
}
`,
);

// 4a. On-device Android yt-dlp + ffmpeg engine (youtubedl-android 0.18.1) with strict artist+title+duration verification
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaYtDlpEngine.java'),
  `package com.xeno.kova;

import android.content.Context;
import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import android.net.Uri;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public final class KovaYtDlpEngine {
    private static final long RESOLVE_TIMEOUT_MS = 45_000L;
    private static final long SEARCH_TIMEOUT_MS = 15_000L;
    private static final String SOCKET_TIMEOUT_SEC = "12";
    private static final long DEFAULT_CACHE_TTL_MS = 15L * 60L * 1000L;
    private static final int MAX_CANCELLED_REQUEST_IDS = 128;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final ExecutorService UPDATE_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "kova-ytdlp-updater");
        t.setDaemon(true);
        return t;
    });
    private static final ScheduledExecutorService TIMEOUT_SCHED = Executors.newSingleThreadScheduledExecutor();
    private static final Object CANCEL_LOCK = new Object();
    private static final ConcurrentHashMap<String, ActiveResolve> ACTIVE_BY_OWNER = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, ActiveResolve> ACTIVE_BY_REQUEST_ID = new ConcurrentHashMap<>();
    private static final LinkedHashMap<String, Boolean> CANCELLED_REQUEST_IDS = new LinkedHashMap<String, Boolean>(16, 0.75f, false) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
            return size() > MAX_CANCELLED_REQUEST_IDS;
        }
    };
    private static final ConcurrentHashMap<String, CachedResolve> RESOLVE_CACHE = new ConcurrentHashMap<>();
    private static final Pattern YT_ID_URL_RE = Pattern.compile("(?:v=|youtu\\\\.be/|/embed/|/shorts/)([a-zA-Z0-9_-]{11})");

    private static final class ActiveResolve {
        final String owner;
        final String requestId;
        final AtomicBoolean cancelled = new AtomicBoolean(false);
        final AtomicReference<String> procId = new AtomicReference<>(null);
        ActiveResolve(String owner, String requestId) {
            this.owner = normalizeOwner(owner);
            this.requestId = requestId != null ? requestId.trim() : "";
        }
    }

    private static final class CachedResolve {
        final String url;
        final long expiresAtMs;
        CachedResolve(String url, long expiresAtMs) {
            this.url = url;
            this.expiresAtMs = expiresAtMs;
        }
    }

    private static String normalizeOwner(String owner) {
        if (owner == null || owner.trim().isEmpty()) return "default";
        return owner.trim().toLowerCase(Locale.ROOT);
    }

    private static String makeCancelKey(String safeOwner, String cleanReqId) {
        return safeOwner + "\\u0000" + cleanReqId;
    }

    private static void destroyActiveResolve(ActiveResolve active) {
        if (active == null) return;
        active.cancelled.set(true);
        synchronized (CANCEL_LOCK) {
            ACTIVE_BY_OWNER.remove(active.owner, active);
            if (!active.requestId.isEmpty()) {
                ACTIVE_BY_REQUEST_ID.remove(makeCancelKey(active.owner, active.requestId), active);
            }
        }
        String pid = active.procId.getAndSet(null);
        if (pid != null && !pid.isEmpty()) {
            try {
                YoutubeDL.getInstance().destroyProcessById(pid);
            } catch (Throwable ignored) {}
        }
    }

    public static String extractUrlHostSafe(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return "none";
        try {
            Uri uri = Uri.parse(rawUrl.trim());
            String host = uri.getHost();
            return (host != null && !host.isEmpty()) ? host.toLowerCase(Locale.ROOT) : "unknown";
        } catch (Throwable ignored) {
            return "unknown";
        }
    }

    private static long parseExpireMs(String rawUrl) {
        long fallback = System.currentTimeMillis() + DEFAULT_CACHE_TTL_MS;
        if (rawUrl == null || rawUrl.isEmpty()) return fallback;
        try {
            String exp = Uri.parse(rawUrl).getQueryParameter("expire");
            if (exp != null && !exp.isEmpty()) {
                long sec = Long.parseLong(exp);
                if (sec > 1_000_000_000L) return (sec * 1000L) - 30_000L;
            }
        } catch (Throwable ignored) {}
        return fallback;
    }
    private static volatile boolean initialized = false;
    private static volatile boolean initAttempted = false;
    private static volatile boolean updateAttempted = false;
    private static final List<String> DISQUALIFY_TERMS = Arrays.asList(
        "remix", "nightcore", "slowed", "reverb", "8d", "8-d",
        "sped up", "speed up", "lofi", "lo-fi", "mashup", "parody",
        "cover", "karaoke", "instrumental", "ringtone", "reaction",
        "teaser", "trailer", "shorts"
    );

    private KovaYtDlpEngine() {}

    public static void ensureInitAsync(final Context appContext) {
        if (initialized || initAttempted) return;
        EXECUTOR.execute(() -> ensureInitBlocking(appContext));
    }

    public static synchronized boolean ensureInitBlocking(Context appContext) {
        if (initialized) return true;
        initAttempted = true;
        try {
            YoutubeDL.getInstance().init(appContext);
            initialized = true;
            KovaBetaLogger.log(appContext, "INFO", "YTDLP_INIT", "YoutubeDL initialized (native HTTP downloader, aria2c disabled)");
        } catch (Throwable err) {
            initialized = false;
            KovaBetaLogger.log(appContext, "ERROR", "YTDLP_INIT", "YoutubeDL init failed: " + err.getMessage());
            return false;
        }
        try {
            FFmpeg.getInstance().init(appContext);
        } catch (Throwable err) {
            KovaBetaLogger.log(appContext, "WARN", "YTDLP_INIT", "FFmpeg init skipped: " + err.getMessage());
        }
        if (!updateAttempted) {
            updateAttempted = true;
            UPDATE_EXECUTOR.execute(() -> {
                try {
                    Object status = invokeRuntimeYtDlpUpdate(appContext);
                    KovaBetaLogger.log(appContext, "INFO", "YTDLP_INIT", "yt-dlp runtime update status=" + String.valueOf(status));
                } catch (Throwable err) {
                    KovaBetaLogger.log(appContext, "WARN", "YTDLP_INIT", "yt-dlp runtime update skipped: " + err.getMessage());
                }
            });
        }
        return true;
    }

    private static Object invokeRuntimeYtDlpUpdate(Context appContext) throws Exception {
        YoutubeDL yt = YoutubeDL.getInstance();
        Class<?> ytCls = yt.getClass();
        Class<?> chCls = Class.forName("com.yausername.youtubedl_android.YoutubeDL$UpdateChannel");
        Object stableChannel = null;
        try {
            stableChannel = chCls.getField("STABLE").get(null);
        } catch (Throwable ignored) {}
        if (stableChannel == null) {
            try {
                Object companion = chCls.getField("Companion").get(null);
                stableChannel = companion.getClass().getMethod("getSTABLE").invoke(companion);
            } catch (Throwable ignored) {}
        }
        if (stableChannel == null) {
            try {
                Class<?> stableSub = Class.forName("com.yausername.youtubedl_android.YoutubeDL$UpdateChannel$_STABLE");
                stableChannel = stableSub.getField("INSTANCE").get(null);
            } catch (Throwable ignored) {}
        }
        if (stableChannel == null) {
            try {
                stableChannel = chCls.getConstructor(String.class).newInstance("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest");
            } catch (Throwable ignored) {}
        }
        if (stableChannel != null) {
            try {
                return ytCls.getMethod("updateYoutubeDL", Context.class, chCls).invoke(yt, appContext, stableChannel);
            } catch (Throwable ignored) {}
        }
        return ytCls.getMethod("updateYoutubeDL", Context.class).invoke(yt, appContext);
    }

    public static void cancelActiveResolve() {
        List<ActiveResolve> toDestroy = new ArrayList<>();
        synchronized (CANCEL_LOCK) {
            toDestroy.addAll(ACTIVE_BY_OWNER.values());
            toDestroy.addAll(ACTIVE_BY_REQUEST_ID.values());
            for (ActiveResolve active : toDestroy) {
                active.cancelled.set(true);
            }
        }
        for (ActiveResolve active : toDestroy) {
            destroyActiveResolve(active);
        }
    }

    public static boolean cancelActiveResolve(String owner) {
        String safeOwner = normalizeOwner(owner);
        ActiveResolve active;
        synchronized (CANCEL_LOCK) {
            active = ACTIVE_BY_OWNER.remove(safeOwner);
            if (active != null) {
                active.cancelled.set(true);
            }
        }
        if (active == null) return false;
        destroyActiveResolve(active);
        return true;
    }

    public static boolean cancelResolveForOwner(String owner, String requestId) {
        String safeOwner = normalizeOwner(owner);
        String cleanReqId = requestId != null ? requestId.trim() : "";
        if (!cleanReqId.isEmpty()) {
            String cancelKey = makeCancelKey(safeOwner, cleanReqId);
            List<ActiveResolve> matched = new ArrayList<>();
            synchronized (CANCEL_LOCK) {
                ActiveResolve byReq = ACTIVE_BY_REQUEST_ID.get(cancelKey);
                if (byReq != null) {
                    matched.add(byReq);
                } else if (safeOwner.equals("default")) {
                    for (ActiveResolve candidate : ACTIVE_BY_REQUEST_ID.values()) {
                        if (cleanReqId.equals(candidate.requestId)) {
                            matched.add(candidate);
                        }
                    }
                }
                if (matched.isEmpty()) {
                    CANCELLED_REQUEST_IDS.remove(cancelKey);
                    CANCELLED_REQUEST_IDS.put(cancelKey, Boolean.TRUE);
                    return false;
                }
                for (ActiveResolve active : matched) {
                    active.cancelled.set(true);
                }
            }
            for (ActiveResolve active : matched) {
                destroyActiveResolve(active);
            }
            return true;
        }
        return cancelActiveResolve(safeOwner);
    }

    private static String extractVideoIdFromTarget(String videoId, String targetUrl) {
        if (videoId != null && videoId.matches("^[a-zA-Z0-9_-]{11}$")) return videoId;
        if (targetUrl != null && !targetUrl.isEmpty()) {
            Matcher m = YT_ID_URL_RE.matcher(targetUrl);
            if (m.find()) return m.group(1);
        }
        return "";
    }

    private static String formatFullError(YoutubeDLResponse res, Throwable err) {
        StringBuilder sb = new StringBuilder();
        if (res != null) {
            int exitCode = res.getExitCode();
            sb.append("exit=").append(exitCode);
            String stderr = res.getErr();
            if (stderr != null && !stderr.trim().isEmpty()) {
                sb.append(" stderr=").append(stderr.trim().replaceAll("\\\\s+", " "));
            } else {
                String stdout = res.getOut();
                if (stdout != null && !stdout.trim().isEmpty()) {
                    String rawOut = stdout.trim();
                    if (rawOut.length() > 1200) rawOut = rawOut.substring(0, 1200);
                    String clippedOut = KovaBetaLogger.sanitize(rawOut).replaceAll("\\\\s+", " ").trim();
                    if (clippedOut.length() > 300) clippedOut = clippedOut.substring(0, 300) + "...";
                    sb.append(" stdout=").append(clippedOut);
                }
            }
        }
        if (err != null) {
            if (sb.length() > 0) sb.append(" ");
            sb.append("errClass=").append(err.getClass().getSimpleName());
            String msg = err.getMessage();
            if (msg != null && !msg.trim().isEmpty()) {
                sb.append(" err=").append(msg.trim().replaceAll("\\\\s+", " "));
            }
        }
        String out = sb.toString().trim();
        return out.length() > 1600 ? out.substring(0, 1600) : out;
    }

    public static boolean isAvailable() {
        return initialized;
    }

    public static String safeTrackFileKey(String raw) {
        if (raw == null || raw.isEmpty()) return "track";
        String cleaned = raw.replaceAll("[^a-zA-Z0-9_-]", "_");
        return cleaned.length() > 64 ? cleaned.substring(0, 64) : cleaned;
    }

    public static File getOfflineDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "kova-offline");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    public static File findCachedAudio(Context ctx, String trackId) {
        String key = safeTrackFileKey(trackId);
        File dir = getOfflineDir(ctx);
        File[] files = dir.listFiles();
        if (files == null) return null;
        for (File f : files) {
            if (f.isFile() && f.getName().startsWith(key + ".") && !f.getName().endsWith(".part") && !f.getName().endsWith(".aria2") && !f.getName().endsWith(".ytdl") && f.length() >= 262144L) {
                return f;
            }
        }
        return null;
    }

    public static boolean deleteCachedAudio(Context ctx, String trackId) {
        String key = safeTrackFileKey(trackId);
        File dir = getOfflineDir(ctx);
        File[] files = dir.listFiles();
        if (files == null) return false;
        boolean deletedAny = false;
        for (File f : files) {
            if (f.isFile() && f.getName().startsWith(key + ".")) {
                try {
                    if (f.delete()) deletedAny = true;
                } catch (Throwable ignored) {}
            }
        }
        return deletedAny;
    }

    private static void cleanupPartialFiles(Context ctx, String trackId) {
        String key = safeTrackFileKey(trackId);
        File dir = getOfflineDir(ctx);
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile() && f.getName().startsWith(key + ".") && (f.getName().endsWith(".part") || f.getName().endsWith(".aria2") || f.getName().endsWith(".ytdl"))) {
                try { f.delete(); } catch (Throwable ignored) {}
            }
        }
    }

    private static boolean isHlsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        String low = rawUrl.toLowerCase(Locale.ROOT);
        return low.contains(".m3u8") || low.contains("/manifest/hls");
    }

    public static String cleanTrackTitleForSearch(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return "";
        String cleaned = trimmed
            .replaceAll("\\\\[[^\\\\]]*\\\\]", " ")
            .replaceAll("(?i)\\\\([^)]*(?:\\\\bfeat\\\\.?|\\\\bft\\\\.?|\\\\bwith\\\\b|\\\\bfrom\\\\b|\\\\bofficial\\\\b|\\\\bremaster(?:ed)?\\\\b|\\\\bdeluxe\\\\b|\\\\boriginal\\\\s+motion\\\\s+picture\\\\b|\\\\bsoundtrack\\\\b)[^)]*\\\\)", " ")
            .replaceAll("(?i)\\\\s+[-\\u2013\\u2014]\\\\s*(?:from\\\\b.*|original\\\\s+motion\\\\s+picture.*|soundtrack\\\\b.*|theme\\\\s+from\\\\b.*)$", " ")
            .replaceAll("[\\\"\\u201c\\u201d]", " ")
            .replaceAll("\\\\s+[-\\u2013\\u2014]+\\\\s*$", " ")
            .replaceAll("^\\\\s*[-\\u2013\\u2014]+\\\\s+", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
        return cleaned.isEmpty() ? trimmed : cleaned;
    }

    private static String extractCoreTitleForSecondaryMatch(String cleanedTitle) {
        if (cleanedTitle == null || cleanedTitle.isEmpty()) return "";
        if (!cleanedTitle.contains("(")) return "";
        Matcher m = Pattern.compile("\\\\(([^)]*)\\\\)").matcher(cleanedTitle);
        while (m.find()) {
            String inner = m.group(1) != null ? m.group(1).toLowerCase(Locale.ROOT) : "";
            if (inner.matches(".*\\\\b(remix|live|acoustic|instrumental|slowed|sped|nightcore|cover|edit|ver|version|radio|part|pt|vol)\\\\b.*")) {
                return "";
            }
        }
        String core = cleanedTitle.replaceAll("\\\\([^)]*\\\\)", " ").replaceAll("\\\\s+", " ").trim();
        return (core.isEmpty() || core.equals(cleanedTitle)) ? "" : core;
    }

    private static final class RankedCandidate {
        final String url;
        final double score;
        final boolean isYouTube;
        RankedCandidate(String url, double score, boolean isYouTube) {
            this.url = url;
            this.score = score;
            this.isYouTube = isYouTube;
        }
    }

    private static String normalizeWords(String raw) {
        if (raw == null) return "";
        return cleanTrackTitleForSearch(raw).toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9\\\\s]+", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
    }

    private static List<String> significantTokens(String raw) {
        List<String> out = new ArrayList<>();
        for (String tok : normalizeWords(raw).split(" ")) {
            if (tok.length() >= 2 && !out.contains(tok)) {
                out.add(tok);
            }
        }
        return out;
    }

    private static final class ParsedQuery {
        String title = "";
        String artist = "";
        int durationSec = 0;
        String searchPhrase = "";
    }

    private static ParsedQuery parseQueryEnvelope(String rawQuery) {
        ParsedQuery pq = new ParsedQuery();
        if (rawQuery == null) return pq;
        String trimmed = rawQuery.trim();
        if (trimmed.startsWith("kova_q::")) {
            try {
                JSONObject obj = new JSONObject(trimmed.substring(8));
                pq.title = obj.optString("title", obj.optString("t", "")).trim();
                pq.artist = obj.optString("artist", obj.optString("a", "")).trim();
                int dur = obj.has("durationSec") ? obj.optInt("durationSec", 0) : obj.optInt("d", 0);
                pq.durationSec = Math.max(0, dur);
                pq.searchPhrase = obj.optString("q", "").trim();
            } catch (Exception ignored) {
                pq.searchPhrase = trimmed;
            }
        } else {
            pq.searchPhrase = trimmed;
        }
        if (pq.searchPhrase.isEmpty()) {
            pq.searchPhrase = ((pq.artist.isEmpty() ? "" : pq.artist + " - ") + pq.title).trim();
        }
        return pq;
    }

    private static String resolveVerifiedTargetUrl(String videoId, String rawQuery) {
        List<String> urls = resolveVerifiedTargetUrls(null, videoId, rawQuery, null, null);
        return urls.isEmpty() ? null : urls.get(0);
    }

    private static String resolveVerifiedTargetUrl(Context ctx, String videoId, String rawQuery, String traceId, ActiveResolve active) {
        List<String> urls = resolveVerifiedTargetUrls(ctx, videoId, rawQuery, traceId, active);
        return urls.isEmpty() ? null : urls.get(0);
    }

    private static List<String> resolveVerifiedTargetUrls(Context ctx, String videoId, String rawQuery, String traceId, ActiveResolve active) {
        if (videoId != null && videoId.matches("^[a-zA-Z0-9_-]{11}$")) {
            return Collections.singletonList("https://www.youtube.com/watch?v=" + videoId);
        }
        ParsedQuery pq = parseQueryEnvelope(rawQuery);
        String rawTitle = !pq.title.isEmpty() ? pq.title : pq.searchPhrase;
        String cleanTitle = cleanTrackTitleForSearch(rawTitle);
        String cleanSearchPhrase = !pq.title.isEmpty()
            ? (cleanTitle + (pq.artist.isEmpty() ? "" : " " + pq.artist)).trim()
            : cleanTrackTitleForSearch(pq.searchPhrase);
        if (cleanSearchPhrase.isEmpty()) return Collections.emptyList();

        List<String> titleTokens = significantTokens(cleanTitle);
        String coreTitle = extractCoreTitleForSecondaryMatch(cleanTitle);
        List<String> coreTitleTokens = !coreTitle.isEmpty() ? significantTokens(coreTitle) : Collections.emptyList();
        List<String> artistTokens = significantTokens(pq.artist);
        String expectedTitleLower = normalizeWords(cleanTitle);

        List<RankedCandidate> ranked = new ArrayList<>();
        String[] searchPrefixes = new String[]{"ytsearch5:", "scsearch5:"};
        for (String prefix : searchPrefixes) {
            if (active != null && active.cancelled.get()) return Collections.emptyList();
            final String probeProcId = "kova_srch_" + System.nanoTime();
            final AtomicBoolean searchTimedOut = new AtomicBoolean(false);
            final long searchStartMs = System.currentTimeMillis();
            if (active != null) {
                active.procId.set(probeProcId);
                if (active.cancelled.get()) {
                    active.procId.compareAndSet(probeProcId, null);
                    return Collections.emptyList();
                }
            }
            ScheduledFuture<?> searchWatchdog = TIMEOUT_SCHED.schedule(() -> {
                if (active != null && active.cancelled.get()) return;
                searchTimedOut.set(true);
                try {
                    YoutubeDL.getInstance().destroyProcessById(probeProcId);
                } catch (Throwable ignored) {}
                if (ctx != null) {
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "ANOMALY",
                        "YTDLP_TIMEOUT",
                        "search_timeout",
                        "Destroyed hung yt-dlp search after " + SEARCH_TIMEOUT_MS + "ms prefix=" + prefix + " procId=" + probeProcId,
                        traceId,
                        null,
                        false
                    );
                }
            }, SEARCH_TIMEOUT_MS, TimeUnit.MILLISECONDS);
            YoutubeDLResponse res = null;
            try {
                boolean isRemixOrSpecial = expectedTitleLower.contains("remix")
                    || expectedTitleLower.contains("cover")
                    || expectedTitleLower.contains("edit")
                    || expectedTitleLower.contains("ost")
                    || expectedTitleLower.contains("ver")
                    || expectedTitleLower.contains("live");
                String probeQuery = isRemixOrSpecial
                    ? (prefix + cleanSearchPhrase)
                    : (prefix + cleanSearchPhrase + " official audio");
                YoutubeDLRequest probeReq = new YoutubeDLRequest(probeQuery);
                probeReq.addOption("--dump-single-json");
                probeReq.addOption("--flat-playlist");
                probeReq.addOption("--no-warnings");
                probeReq.addOption("--no-playlist");
                probeReq.addOption("--socket-timeout", SOCKET_TIMEOUT_SEC);
                res = YoutubeDL.getInstance().execute(probeReq, probeProcId, null);
                if (active != null && active.cancelled.get()) return Collections.emptyList();
                String out = res != null ? res.getOut() : null;
                if (out == null || out.trim().isEmpty()) continue;

                JSONObject root = new JSONObject(out);
                JSONArray entries = root.optJSONArray("entries");
                if (entries == null || entries.length() == 0) continue;

                int foundThisPrefix = 0;
                int rejDur = 0;
                int rejTerm = 0;
                int rejTitle = 0;
                int rejArtist = 0;
                for (int i = 0; i < entries.length(); i++) {
                    JSONObject entry = entries.optJSONObject(i);
                    if (entry == null) continue;
                    if (entry.optBoolean("is_live", false)) { rejTerm++; continue; }
                    int dur = entry.optInt("duration", 0);
                    if (dur > 0 && dur < 65) { rejDur++; continue; }
                    if (pq.durationSec >= 65 && dur > 0 && Math.abs(dur - pq.durationSec) > 45) { rejDur++; continue; }

                    String candTitle = entry.optString("title", "");
                    String candUploader = entry.optString("uploader", entry.optString("channel", entry.optString("artist", "")));
                    String candTitleNorm = normalizeWords(candTitle);
                    String combined = (candTitleNorm + " " + normalizeWords(candUploader)).trim();
                    if (candTitleNorm.isEmpty()) continue;

                    boolean badTerm = false;
                    for (String term : DISQUALIFY_TERMS) {
                        if (candTitleNorm.contains(term) && !expectedTitleLower.contains(term)) {
                            badTerm = true;
                            break;
                        }
                    }
                    if (badTerm) { rejTerm++; continue; }

                    int titleMatches = 0;
                    for (String tok : titleTokens) {
                        if (candTitleNorm.contains(tok)) titleMatches++;
                    }
                    double titleRatio = titleTokens.isEmpty() ? 1.0 : ((double) titleMatches / (double) titleTokens.size());
                    boolean matchedCoreOnly = false;
                    if (titleRatio < 0.6) {
                        if (coreTitleTokens.size() >= 2) {
                            int coreMatches = 0;
                            for (String tok : coreTitleTokens) {
                                if (candTitleNorm.contains(tok)) coreMatches++;
                            }
                            double coreRatio = (double) coreMatches / (double) coreTitleTokens.size();
                            if (coreRatio >= 0.85) {
                                matchedCoreOnly = true;
                                titleRatio = coreRatio * 0.92;
                            } else {
                                rejTitle++;
                                continue;
                            }
                        } else {
                            rejTitle++;
                            continue;
                        }
                    }

                    double artistRatio = 1.0;
                    if (!artistTokens.isEmpty()) {
                        int artistMatches = 0;
                        for (String tok : artistTokens) {
                            if (combined.contains(tok)) artistMatches++;
                        }
                        artistRatio = (double) artistMatches / (double) artistTokens.size();
                        boolean highConfTitleDurOk = !matchedCoreOnly
                            && titleTokens.size() >= 3
                            && titleRatio >= 0.85
                            && pq.durationSec >= 65
                            && dur > 0
                            && Math.abs(dur - pq.durationSec) <= 15;
                        if (artistRatio < 0.5 && !highConfTitleDurOk) { rejArtist++; continue; }
                    }

                    double score = (titleRatio * 100.0) + (artistRatio * 80.0);
                    if (matchedCoreOnly) score -= 8.0;
                    if (candUploader.toLowerCase(Locale.ROOT).contains("topic")) score += 20.0;
                    if (candTitleNorm.contains("official")) score += 12.0;
                    if (pq.durationSec >= 65 && dur > 0) {
                        score -= Math.abs(dur - pq.durationSec) * 0.6;
                    }

                    String entryUrl = entry.optString("webpage_url", entry.optString("url", ""));
                    if (entryUrl == null || entryUrl.isEmpty()) {
                        String eid = entry.optString("id", "");
                        if (eid.matches("^[a-zA-Z0-9_-]{11}$")) {
                            entryUrl = "https://www.youtube.com/watch?v=" + eid;
                        }
                    } else if (entryUrl.matches("^[a-zA-Z0-9_-]{11}$")) {
                        entryUrl = "https://www.youtube.com/watch?v=" + entryUrl;
                    }
                    if (entryUrl != null && entryUrl.startsWith("https://")) {
                        String lowUrl = entryUrl.toLowerCase(Locale.ROOT);
                        boolean isYt = lowUrl.contains("youtube.com") || lowUrl.contains("youtu.be");
                        boolean duplicate = false;
                        for (RankedCandidate existing : ranked) {
                            if (existing.url.equals(entryUrl)) {
                                duplicate = true;
                                break;
                            }
                        }
                        if (!duplicate) {
                            ranked.add(new RankedCandidate(entryUrl, score, isYt));
                            foundThisPrefix++;
                        }
                    }
                }
                if (foundThisPrefix > 0 && "ytsearch5:".equals(prefix)) {
                    break;
                }
                if (foundThisPrefix == 0 && ctx != null) {
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "INFO",
                        "YTDLP_SEARCH",
                        "search_no_match",
                        "prefix=" + prefix + " entries=" + entries.length() + " rej(dur=" + rejDur + ",term=" + rejTerm + ",title=" + rejTitle + ",artist=" + rejArtist + ") q=" + cleanSearchPhrase,
                        traceId,
                        null,
                        false
                    );
                }
            } catch (Throwable err) {
                if (active != null && active.cancelled.get()) return Collections.emptyList();
                if (ctx != null) {
                    long elapsedMs = System.currentTimeMillis() - searchStartMs;
                    String errDetail = formatFullError(res, err);
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "WARN",
                        "YTDLP_SEARCH",
                        searchTimedOut.get() ? "search_aborted_timeout" : "search_failed",
                        "Search failed prefix=" + prefix + " timedOut=" + searchTimedOut.get() + " elapsedMs=" + elapsedMs
                            + (errDetail.isEmpty() ? "" : " " + errDetail),
                        traceId,
                        null,
                        false
                    );
                }
            } finally {
                searchWatchdog.cancel(false);
                if (active != null) {
                    active.procId.compareAndSet(probeProcId, null);
                }
            }
        }
        if (ranked.isEmpty()) return Collections.emptyList();
        Collections.sort(ranked, (a, b) -> {
            if (a.isYouTube != b.isYouTube) return a.isYouTube ? -1 : 1;
            return Double.compare(b.score, a.score);
        });
        List<String> outUrls = new ArrayList<>();
        int limit = Math.min(ranked.size(), 4);
        for (int i = 0; i < limit; i++) {
            outUrls.add(ranked.get(i).url);
        }
        return outUrls;
    }

    public static String resolveDirectStreamUrl(Context ctx, String videoId, String query) {
        return resolveDirectStreamUrl(ctx, videoId, query, null, "default", null);
    }

    public static String resolveDirectStreamUrl(Context ctx, String videoId, String query, String traceId) {
        return resolveDirectStreamUrl(ctx, videoId, query, traceId, "default", null);
    }

    public static String resolveDirectStreamUrl(Context ctx, String videoId, String query, String traceId, String owner, String requestId) {
        final String safeOwner = normalizeOwner(owner);
        final String safeReqId = requestId != null ? requestId.trim() : "";
        final String cancelKey = !safeReqId.isEmpty() ? makeCancelKey(safeOwner, safeReqId) : "";
        final ActiveResolve active = new ActiveResolve(safeOwner, safeReqId);
        ActiveResolve prevOwner = null;
        boolean preCancelled = false;
        synchronized (CANCEL_LOCK) {
            if (!cancelKey.isEmpty() && CANCELLED_REQUEST_IDS.remove(cancelKey) != null) {
                preCancelled = true;
            } else {
                prevOwner = ACTIVE_BY_OWNER.put(safeOwner, active);
                if (prevOwner != null && prevOwner != active) {
                    prevOwner.cancelled.set(true);
                }
                if (!cancelKey.isEmpty()) {
                    ACTIVE_BY_REQUEST_ID.put(cancelKey, active);
                }
            }
        }
        if (prevOwner != null && prevOwner != active) {
            destroyActiveResolve(prevOwner);
        }
        if (preCancelled) {
            String preVid = extractVideoIdFromTarget(videoId, null);
            KovaBetaLogger.logWithTrace(
                ctx,
                "INFO",
                "YTDLP_RESOLVE",
                "resolve_cancelled",
                "Stream resolve skipped (pre-cancelled) owner=" + safeOwner
                    + " requestId=" + safeReqId
                    + " videoId=" + (preVid.isEmpty() ? "NONE" : preVid),
                traceId,
                null,
                false
            );
            return null;
        }
        final long startedAtMs = System.currentTimeMillis();
        String resolvedVid = extractVideoIdFromTarget(videoId, null);
        try {
            if (!ensureInitBlocking(ctx)) return null;
            if (active.cancelled.get()) {
                KovaBetaLogger.logWithTrace(
                    ctx,
                    "INFO",
                    "YTDLP_RESOLVE",
                    "resolve_cancelled",
                    "Stream resolve cancelled before search owner=" + safeOwner + " elapsedMs=" + (System.currentTimeMillis() - startedAtMs)
                        + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid),
                    traceId,
                    null,
                    false
                );
                return null;
            }
            List<String> targets = resolveVerifiedTargetUrls(ctx, videoId, query, traceId, active);
            if (active.cancelled.get()) {
                KovaBetaLogger.logWithTrace(
                    ctx,
                    "INFO",
                    "YTDLP_RESOLVE",
                    "resolve_cancelled",
                    "Stream resolve cancelled during search owner=" + safeOwner + " elapsedMs=" + (System.currentTimeMillis() - startedAtMs)
                        + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid),
                    traceId,
                    null,
                    false
                );
                return null;
            }
            if (targets == null || targets.isEmpty()) {
                KovaBetaLogger.logWithTrace(
                    ctx,
                    "WARN",
                    "YTDLP_RESOLVE",
                    "resolve_start",
                    "owner=" + safeOwner + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid) + " target=NONE",
                    traceId,
                    null,
                    false
                );
                return null;
            }

            String fallbackHlsUrl = null;
            String fallbackHlsVid = "";
            String lastErrDetail = "";
            for (int ti = 0; ti < targets.size(); ti++) {
                if (active.cancelled.get()) {
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "INFO",
                        "YTDLP_RESOLVE",
                        "resolve_cancelled",
                        "Stream resolve cancelled between candidates owner=" + safeOwner + " elapsedMs=" + (System.currentTimeMillis() - startedAtMs)
                            + " cand=" + (ti + 1) + "/" + targets.size(),
                        traceId,
                        null,
                        false
                    );
                    return null;
                }
                String target = targets.get(ti);
                final String candVid = extractVideoIdFromTarget(videoId, target);
                resolvedVid = candVid;
                String cacheKey = !candVid.isEmpty()
                    ? ("vid:" + candVid)
                    : ("q:" + (query != null ? query.toLowerCase(Locale.ROOT).trim() : ""));
                if (!cacheKey.equals("q:")) {
                    CachedResolve cached = RESOLVE_CACHE.get(cacheKey);
                    if (cached != null) {
                        if (System.currentTimeMillis() < cached.expiresAtMs) {
                            boolean cachedIsHls = isHlsUrl(cached.url);
                            if (!cachedIsHls || "svc".equals(safeOwner)) {
                                KovaBetaLogger.logWithTrace(
                                    ctx,
                                    "INFO",
                                    "YTDLP_RESOLVE",
                                    "cache_hit",
                                    "Cache hit owner=" + safeOwner + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                                        + " urlHost=" + extractUrlHostSafe(cached.url)
                                        + " elapsedMs=" + (System.currentTimeMillis() - startedAtMs),
                                    traceId,
                                    null,
                                    false
                                );
                                return cached.url;
                            }
                        } else {
                            RESOLVE_CACHE.remove(cacheKey);
                        }
                    }
                }
                KovaBetaLogger.logWithTrace(
                    ctx,
                    "INFO",
                    "YTDLP_RESOLVE",
                    "resolve_start",
                    "owner=" + safeOwner + " cand=" + (ti + 1) + "/" + targets.size()
                        + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                        + " target=" + target,
                    traceId,
                    null,
                    false
                );

                final String activeProcId = "kova_res_" + safeOwner + "_" + (candVid.isEmpty() ? "q" : candVid) + "_" + System.nanoTime();
                active.procId.set(activeProcId);
                if (active.cancelled.get()) {
                    active.procId.compareAndSet(activeProcId, null);
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "INFO",
                        "YTDLP_RESOLVE",
                        "resolve_cancelled",
                        "Stream resolve cancelled before execute owner=" + safeOwner + " elapsedMs=" + (System.currentTimeMillis() - startedAtMs)
                            + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid),
                        traceId,
                        null,
                        false
                    );
                    return null;
                }
                final AtomicBoolean timedOut = new AtomicBoolean(false);
                ScheduledFuture<?> watchdog = TIMEOUT_SCHED.schedule(() -> {
                    if (active.cancelled.get()) return;
                    timedOut.set(true);
                    try {
                        YoutubeDL.getInstance().destroyProcessById(activeProcId);
                    } catch (Throwable ignored) {}
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "ANOMALY",
                        "YTDLP_TIMEOUT",
                        "resolve_timeout",
                        "Destroyed hung yt-dlp process after " + RESOLVE_TIMEOUT_MS + "ms owner=" + safeOwner + " videoId="
                            + (candVid.isEmpty() ? "NONE" : candVid) + " procId=" + activeProcId,
                        traceId,
                        null,
                        false
                    );
                }, RESOLVE_TIMEOUT_MS, TimeUnit.MILLISECONDS);
                YoutubeDLResponse res = null;
                try {
                    YoutubeDLRequest req = new YoutubeDLRequest(target);
                    req.addOption("--no-warnings");
                    req.addOption("--no-playlist");
                    req.addOption("--socket-timeout", SOCKET_TIMEOUT_SEC);
                    req.addOption("--match-filter", "duration >= 65 & !is_live");
                    req.addOption("-f", "bestaudio[ext=m4a][protocol=https]/bestaudio[protocol=https][ext=mp4]/140/bestaudio[protocol=https][protocol!=m3u8][protocol!=m3u8_native]/bestaudio[ext=m4a]/bestaudio");
                    req.addOption("-g");
                    res = YoutubeDL.getInstance().execute(req, activeProcId, null);
                    long elapsedMs = System.currentTimeMillis() - startedAtMs;
                    if (active.cancelled.get()) {
                        String errDetail = formatFullError(res, null);
                        KovaBetaLogger.logWithTrace(
                            ctx,
                            "INFO",
                            "YTDLP_RESOLVE",
                            "resolve_cancelled",
                            "Stream resolve cancelled owner=" + safeOwner + " elapsedMs=" + elapsedMs
                                + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                                + (errDetail.isEmpty() ? "" : " " + errDetail),
                            traceId,
                            null,
                            false
                        );
                        return null;
                    }
                    if (elapsedMs > RESOLVE_TIMEOUT_MS) {
                        KovaBetaLogger.logWithTrace(
                            ctx,
                            "ANOMALY",
                            "SLOW_RESOLVE",
                            "ytdlp_slow",
                            "Slow yt-dlp resolve owner=" + safeOwner + " elapsedMs=" + elapsedMs + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid),
                            traceId,
                            null,
                            false
                        );
                    }
                    String out = res != null ? res.getOut() : null;
                    if (out == null) {
                        lastErrDetail = formatFullError(res, null);
                        KovaBetaLogger.logWithTrace(
                            ctx,
                            "WARN",
                            "YTDLP_RESOLVE",
                            "empty_stdout",
                            "Empty stdout owner=" + safeOwner + " cand=" + (ti + 1) + "/" + targets.size() + " elapsedMs=" + elapsedMs + " timedOut=" + timedOut.get()
                                + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                                + (lastErrDetail.isEmpty() ? "" : " " + lastErrDetail),
                            traceId,
                            null,
                            false
                        );
                        continue;
                    }
                    for (String line : out.split("\\\\r?\\\\n")) {
                        String trimmed = line.trim();
                        if (!trimmed.startsWith("https://")) continue;
                        if (!isHlsUrl(trimmed)) {
                            String urlHost = extractUrlHostSafe(trimmed);
                            if (!cacheKey.equals("q:")) {
                                RESOLVE_CACHE.put(cacheKey, new CachedResolve(trimmed, parseExpireMs(trimmed)));
                            }
                            KovaBetaLogger.logWithTrace(
                                ctx,
                                "INFO",
                                "YTDLP_RESOLVE",
                                "resolve_ok",
                                "Resolved stream URL ok owner=" + safeOwner + " cand=" + (ti + 1) + "/" + targets.size()
                                    + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                                    + " urlHost=" + urlHost + " elapsedMs=" + elapsedMs,
                                traceId,
                                null,
                                false
                            );
                            return trimmed;
                        } else if (fallbackHlsUrl == null) {
                            fallbackHlsUrl = trimmed;
                            fallbackHlsVid = candVid;
                        }
                    }
                    lastErrDetail = formatFullError(res, null);
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        "INFO",
                        "YTDLP_RESOLVE",
                        "cand_no_progressive",
                        "Candidate returned no progressive https line owner=" + safeOwner + " cand=" + (ti + 1) + "/" + targets.size()
                            + " hasHls=" + (fallbackHlsUrl != null) + " elapsedMs=" + elapsedMs
                            + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid),
                        traceId,
                        null,
                        false
                    );
                } catch (Throwable err) {
                    long elapsedMs = System.currentTimeMillis() - startedAtMs;
                    boolean wasCancelled = active.cancelled.get();
                    lastErrDetail = formatFullError(res, err);
                    if (wasCancelled) {
                        KovaBetaLogger.logWithTrace(
                            ctx,
                            "INFO",
                            "YTDLP_RESOLVE",
                            "resolve_cancelled",
                            "Stream resolve cancelled owner=" + safeOwner + " elapsedMs=" + elapsedMs
                                + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                                + (lastErrDetail.isEmpty() ? "" : " " + lastErrDetail),
                            traceId,
                            null,
                            false
                        );
                        return null;
                    }
                    KovaBetaLogger.logWithTrace(
                        ctx,
                        timedOut.get() ? "WARN" : "ERROR",
                        "YTDLP_RESOLVE",
                        timedOut.get() ? "resolve_aborted_timeout" : "resolve_failed",
                        "Stream resolve failed owner=" + safeOwner + " cand=" + (ti + 1) + "/" + targets.size() + " timedOut=" + timedOut.get() + " elapsedMs=" + elapsedMs
                            + " videoId=" + (candVid.isEmpty() ? "NONE" : candVid)
                            + (lastErrDetail.isEmpty() ? "" : " " + lastErrDetail),
                        traceId,
                        null,
                        false
                    );
                } finally {
                    watchdog.cancel(false);
                    active.procId.compareAndSet(activeProcId, null);
                }
            }

            long totalElapsedMs = System.currentTimeMillis() - startedAtMs;
            if (fallbackHlsUrl != null && "svc".equals(safeOwner)) {
                KovaBetaLogger.logWithTrace(
                    ctx,
                    "INFO",
                    "YTDLP_RESOLVE",
                    "resolve_ok_hls_fallback",
                    "Resolved HLS fallback stream URL owner=svc videoId=" + (fallbackHlsVid.isEmpty() ? "NONE" : fallbackHlsVid)
                        + " urlHost=" + extractUrlHostSafe(fallbackHlsUrl) + " elapsedMs=" + totalElapsedMs,
                    traceId,
                    null,
                    false
                );
                return fallbackHlsUrl;
            }
            KovaBetaLogger.logWithTrace(
                ctx,
                "WARN",
                "YTDLP_RESOLVE",
                "no_progressive_url",
                "No progressive https stream line owner=" + safeOwner + " elapsedMs=" + totalElapsedMs
                    + " tried=" + targets.size() + " hasHls=" + (fallbackHlsUrl != null)
                    + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid)
                    + (lastErrDetail.isEmpty() ? "" : " " + lastErrDetail),
                traceId,
                null,
                false
            );
        } finally {
            synchronized (CANCEL_LOCK) {
                ACTIVE_BY_OWNER.remove(safeOwner, active);
                if (!cancelKey.isEmpty()) {
                    ACTIVE_BY_REQUEST_ID.remove(cancelKey, active);
                }
            }
        }
        return null;
    }

    private static String trySharedDirectResolverUrl(String query) {
        ParsedQuery pq = parseQueryEnvelope(query);
        String phrase = (!pq.artist.isEmpty() && !pq.title.isEmpty())
            ? (pq.artist + " " + pq.title).trim()
            : pq.searchPhrase;
        if (phrase == null || phrase.isEmpty()) return null;
        HttpURLConnection conn = null;
        try {
            String qEnc = URLEncoder.encode(phrase, "UTF-8");
            URL url = new URL("https://discoveryprovider.audius.co/v1/tracks/search?query=" + qEnc + "&app_name=KOVA");
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(4500);
            conn.setReadTimeout(5000);
            conn.setRequestProperty("Accept", "application/json");
            if (conn.getResponseCode() != 200) return null;
            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
            JSONObject obj = new JSONObject(sb.toString());
            JSONArray data = obj.optJSONArray("data");
            if (data == null || data.length() == 0) return null;
            List<String> titleToks = significantTokens(!pq.title.isEmpty() ? pq.title : phrase);
            List<String> artistToks = significantTokens(pq.artist);
            for (int i = 0; i < data.length(); i++) {
                JSONObject item = data.optJSONObject(i);
                if (item == null) continue;
                int dur = item.optInt("duration", 0);
                if (dur < 65) continue;
                if (pq.durationSec >= 65 && Math.abs(dur - pq.durationSec) > 35) continue;
                String candTitle = normalizeWords(item.optString("title", ""));
                JSONObject user = item.optJSONObject("user");
                String candArtist = normalizeWords(user != null ? user.optString("name", "") : "");
                int tMatch = 0;
                for (String t : titleToks) if (candTitle.contains(t)) tMatch++;
                if (!titleToks.isEmpty() && ((double) tMatch / titleToks.size()) < 0.7) continue;
                if (!artistToks.isEmpty()) {
                    int aMatch = 0;
                    for (String a : artistToks) if (candArtist.contains(a)) aMatch++;
                    if (((double) aMatch / artistToks.size()) < 0.5) continue;
                }
                String tid = item.optString("id", "").trim();
                if (!tid.isEmpty()) {
                    return "https://discoveryprovider.audius.co/v1/tracks/" + URLEncoder.encode(tid, "UTF-8") + "/stream?app_name=KOVA";
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return null;
    }

    public static File downloadAudioFile(Context ctx, String videoId, String query, String trackId) {
        if (!ensureInitBlocking(ctx)) return null;
        ParsedQuery pq = parseQueryEnvelope(query);
        long minExpectedBytes = pq.durationSec >= 60 ? Math.max(384000L, (long) (0.8 * pq.durationSec * 96000.0 / 8.0)) : 262144L;
        File existing = findCachedAudio(ctx, trackId);
        if (existing != null) {
            if (existing.length() >= minExpectedBytes) {
                KovaBetaLogger.log(ctx, "INFO", "YTDLP_DL", "Offline file cache hit trackId=" + trackId + " bytes=" + existing.length());
                return existing;
            }
            try { existing.delete(); } catch (Throwable ignored) {}
        }

        String target = resolveVerifiedTargetUrl(videoId, query);
        String resolvedVid = extractVideoIdFromTarget(videoId, target);
        if (target == null) {
            String directAudius = trySharedDirectResolverUrl(query);
            if (directAudius != null) {
                target = directAudius;
            }
        }
        KovaBetaLogger.log(ctx, target != null ? "INFO" : "WARN", "YTDLP_DL", "trackId=" + trackId + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid) + " target=" + (target != null ? target : "NONE"));
        if (target == null) return null;

        String key = safeTrackFileKey(trackId);
        String outTpl = new File(getOfflineDir(ctx), key + ".%(ext)s").getAbsolutePath();
        cleanupPartialFiles(ctx, trackId);
        String procId = "kova_dl_" + key + "_" + System.currentTimeMillis();
        YoutubeDLResponse dlRes = null;
        try {
            // Use yt-dlp's built-in HTTP downloader (no aria2c: YouTube CDN rejects multi-connection range probes with exit code 22).
            YoutubeDLRequest req = new YoutubeDLRequest(target);
            req.addOption("--no-warnings");
            req.addOption("--no-playlist");
            req.addOption("--no-part");
            req.addOption("--retries", "5");
            req.addOption("--fragment-retries", "5");
            req.addOption("--concurrent-fragments", "4");
            req.addOption("--match-filter", "duration >= 65 & !is_live");
            req.addOption("-f", "bestaudio[ext=m4a][protocol=https]/bestaudio[ext=m4a]/140/bestaudio");
            req.addOption("-o", outTpl);
            dlRes = YoutubeDL.getInstance().execute(req, procId, null);
            File done = findCachedAudio(ctx, trackId);
            if (done != null && done.length() < minExpectedBytes) {
                KovaBetaLogger.log(ctx, "WARN", "YTDLP_DL", "Deleting truncated download trackId=" + trackId + " bytes=" + done.length() + " min=" + minExpectedBytes);
                try { done.delete(); } catch (Throwable ignored) {}
                done = null;
            }
            KovaBetaLogger.log(ctx, done != null ? "INFO" : "WARN", "YTDLP_DL", "Download finished trackId=" + trackId + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid) + " ok=" + (done != null) + " bytes=" + (done != null ? done.length() : 0) + (done == null ? " " + formatFullError(dlRes, null) : ""));
            return done;
        } catch (Throwable err) {
            cleanupPartialFiles(ctx, trackId);
            KovaBetaLogger.log(ctx, "ERROR", "YTDLP_DL", "Download failed trackId=" + trackId + " videoId=" + (resolvedVid.isEmpty() ? "NONE" : resolvedVid) + " " + formatFullError(dlRes, err));
            return null;
        }
    }
}
`,
);

// 4b. Shared Widget Store (SharedPreferences + AppWidgetManager refresh across all 3 widget variants + bidirectional sync)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaWidgetStore.java'),
  `package com.xeno.kova;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class KovaWidgetStore {
    private static final String PREF = "kova_widget_store";
    private static final String KEY_JSON = "snapshot_json";
    private static final String SNAPSHOT_FILE = "kova-widget-snapshot.json";
    private static final Object SNAPSHOT_LOCK = new Object();
    private static final String KEY_PLAYING = "is_playing";
    private static final String KEY_INDEX = "current_index";
    private static final String KEY_TITLE = "current_title";
    private static final String KEY_ARTIST = "current_artist";
    private static final String KEY_PLAYLIST = "playlist_name";
    private static final String KEY_PLAYLIST_ID = "playlist_id";
    private static final String KEY_TRACK_ID = "current_track_id";
    private static final String KEY_STREAM_URL = "current_stream_url";
    private static final String KEY_POSITION_MS = "current_position_ms";
    private static final String KEY_DURATION_SEC = "current_duration_sec";
    private static final String KEY_SOURCE_LABEL = "source_label";
    private static final String KEY_COVER_URL = "current_cover_url";
    private static final String KEY_HEADLESS_ACTIVE = "headless_active";
    private static final String KEY_PLAY_INTENT = "play_intent";
    private static final String KEY_REPEAT_MODE = "repeat_mode";
    private static final String KEY_REPEAT_COUNT = "repeat_count";
    private static final String KEY_UPDATED_AT = "updated_at_ms";
    public static final int REPEAT_OFF = 0;
    public static final int REPEAT_ALL = 1;
    public static final int REPEAT_ONE = 2;
    private static String lastTracksSig = "";
    private static int lastNotifiedIndex = -1;

    private KovaWidgetStore() {}

    private static String readSnapshotJsonRaw(Context ctx) {
        synchronized (SNAPSHOT_LOCK) {
            try {
                File f = new File(ctx.getFilesDir(), SNAPSHOT_FILE);
                if (f.isFile() && f.length() > 0L) {
                    try (FileInputStream fis = new FileInputStream(f);
                         ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = fis.read(buf)) >= 0) {
                            if (n > 0) bos.write(buf, 0, n);
                        }
                        return bos.toString("UTF-8");
                    }
                }
            } catch (Throwable ignored) {}
        }
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_JSON, "");
    }

    private static void writeSnapshotJsonRaw(Context ctx, String json) {
        if (json == null) return;
        synchronized (SNAPSHOT_LOCK) {
            try {
                File target = new File(ctx.getFilesDir(), SNAPSHOT_FILE);
                File tmp = new File(ctx.getFilesDir(), SNAPSHOT_FILE + ".tmp");
                byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                try (FileOutputStream fos = new FileOutputStream(tmp)) {
                    fos.write(bytes);
                    fos.getFD().sync();
                }
                if (!tmp.renameTo(target)) {
                    try (FileOutputStream fos = new FileOutputStream(target)) {
                        fos.write(bytes);
                        fos.getFD().sync();
                    }
                    try { tmp.delete(); } catch (Throwable ignored) {}
                }
                // Drop legacy oversized SharedPreferences blob once persisted in filesDir.
                SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
                if (sp.contains(KEY_JSON)) {
                    sp.edit().remove(KEY_JSON).apply();
                }
                return;
            } catch (Throwable ignored) {}
        }
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString(KEY_JSON, json).apply();
    }

    private static String buildTracksSignature(JSONArray tracksArr) {
        if (tracksArr == null || tracksArr.length() == 0) return "";
        StringBuilder sigBuilder = new StringBuilder();
        sigBuilder.append(tracksArr.length()).append(':');
        for (int i = 0; i < tracksArr.length(); i++) {
            JSONObject item = tracksArr.optJSONObject(i);
            if (item != null) {
                sigBuilder.append(item.optString("id", "")).append(',');
            }
        }
        return sigBuilder.toString();
    }

    public static boolean isKnownPreviewUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        String low = rawUrl.toLowerCase(Locale.ROOT);
        return low.contains("p.scdn.co/mp3-preview")
            || low.contains("cdnt-preview.dzcdn.net")
            || low.contains("cdns-preview")
            || low.contains("dzcdn.net/media")
            || low.contains("audio-ssl.itunes.apple.com")
            || low.contains("/mp3-preview/")
            || low.contains("audiopreview");
    }

    private static int scrubPreviewUrlsFromArray(JSONArray arr) {
        if (arr == null) return 0;
        int removed = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject item = arr.optJSONObject(i);
            if (item == null) continue;
            String dUrl = item.optString("directUrl", "");
            if (isKnownPreviewUrl(dUrl)) {
                try {
                    item.put("directUrl", "");
                    removed++;
                } catch (Throwable ignored) {}
            }
        }
        return removed;
    }

    public static void saveSnapshot(Context ctx, String json) {
        if (json == null || json.isEmpty()) return;
        try {
            JSONObject obj = new JSONObject(json);
            SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
            JSONArray tracksArr = obj.optJSONArray("tracks");
            int nextTrackCount = tracksArr != null ? tracksArr.length() : 0;
            String existingRaw = readSnapshotJsonRaw(ctx);
            if (nextTrackCount == 0 && existingRaw != null && existingRaw.length() > 20) {
                try {
                    JSONObject prevObj = new JSONObject(existingRaw);
                    JSONArray prevTracks = prevObj.optJSONArray("tracks");
                    if (prevTracks != null && prevTracks.length() > 0) {
                        KovaBetaLogger.log(ctx, "INFO", "WIDGET_STORE", "Skipped empty saveSnapshot preserving existing tracks=" + prevTracks.length());
                        return;
                    }
                } catch (Throwable ignored) {}
            }
            int scrubbed = scrubPreviewUrlsFromArray(tracksArr);
            JSONArray playlistsArr = obj.optJSONArray("playlists");
            if (playlistsArr != null) {
                for (int pi = 0; pi < playlistsArr.length(); pi++) {
                    JSONObject pl = playlistsArr.optJSONObject(pi);
                    if (pl != null) scrubbed += scrubPreviewUrlsFromArray(pl.optJSONArray("tracks"));
                }
            }
            if (scrubbed > 0) {
                KovaBetaLogger.log(ctx, "WARN", "WIDGET_STORE", "Scrubbed preview URLs from widget snapshot count=" + scrubbed);
            }
            int nextIndex = obj.optInt("currentIndex", 0);
            String nextSig = buildTracksSignature(tracksArr);
            boolean listChanged = !nextSig.equals(lastTracksSig) || nextIndex != lastNotifiedIndex;
            lastTracksSig = nextSig;
            lastNotifiedIndex = nextIndex;
            long posMs = Math.round(obj.optDouble("currentTimeSec", 0.0) * 1000.0);
            int durSec = obj.optInt("durationSec", 0);
            String prevTrackId = sp.getString(KEY_TRACK_ID, "");
            int prevIdx = sp.getInt(KEY_INDEX, -1);
            String tid = obj.optString("trackId", obj.optString("currentTrackId", ""));
            boolean trackChanged = (!tid.isEmpty() && !prevTrackId.isEmpty() && !tid.equals(prevTrackId))
                || (tid.isEmpty() && prevIdx >= 0 && nextIndex != prevIdx);
            String cleanJson = scrubbed > 0 ? obj.toString() : json;
            writeSnapshotJsonRaw(ctx, cleanJson);
            SharedPreferences.Editor ed = sp.edit()
                .putBoolean(KEY_PLAYING, obj.optBoolean("isPlaying", false))
                .putInt(KEY_INDEX, nextIndex)
                .putString(KEY_TITLE, obj.optString("title", "KOVA"))
                .putString(KEY_ARTIST, obj.optString("artist", "Tap play"))
                .putString(KEY_PLAYLIST, obj.optString("playlistName", "Library"))
                .putString(KEY_PLAYLIST_ID, obj.optString("playlistId", ""))
                .putString(KEY_TRACK_ID, tid)
                .putLong(KEY_POSITION_MS, Math.max(0L, posMs))
                .putInt(KEY_DURATION_SEC, Math.max(0, durSec))
                .putString(KEY_SOURCE_LABEL, obj.optString("activeSourceLabel", ""))
                .putLong(KEY_UPDATED_AT, System.currentTimeMillis());
            if (obj.optBoolean("isPlaying", false)) {
                ed.putBoolean(KEY_PLAY_INTENT, true);
            }
            boolean repeatChanged = false;
            if (obj.has("repeatMode")) {
                int nextRep = Math.max(REPEAT_OFF, Math.min(REPEAT_ONE, obj.optInt("repeatMode", REPEAT_ALL)));
                repeatChanged = nextRep != sp.getInt(KEY_REPEAT_MODE, REPEAT_ALL);
                ed.putInt(KEY_REPEAT_MODE, nextRep);
            }
            if (obj.has("repeatCount")) {
                int rawCount = obj.optInt("repeatCount", -1);
                int normCount = (rawCount == 1 || rawCount == 3 || rawCount == 5 || rawCount == 10 || rawCount == 15) ? rawCount : -1;
                if (normCount != sp.getInt(KEY_REPEAT_COUNT, -1)) repeatChanged = true;
                ed.putInt(KEY_REPEAT_COUNT, normCount);
            }
            String coverUrl = obj.optString("coverUrl", "").trim();
            if (!coverUrl.isEmpty() && coverUrl.startsWith("https://")) {
                ed.putString(KEY_COVER_URL, coverUrl.length() > 512 ? coverUrl.substring(0, 512) : coverUrl);
            } else if (trackChanged) {
                ed.remove(KEY_COVER_URL);
            }
            if (trackChanged) {
                ed.remove(KEY_STREAM_URL);
            }
            ed.apply();
            if (listChanged) {
                KovaBetaLogger.log(
                    ctx,
                    "INFO",
                    "WIDGET_STORE",
                    "saveSnapshot listChanged idx=" + nextIndex
                        + " tracks=" + nextTrackCount
                        + " playing=" + obj.optBoolean("isPlaying", false)
                        + " title=" + obj.optString("title", "KOVA")
                        + " playlist=" + obj.optString("playlistName", "Library")
                );
            }
            notifyWidgets(ctx, listChanged || repeatChanged);
        } catch (Exception err) {
            KovaBetaLogger.log(ctx, "ERROR", "WIDGET_STORE", "saveSnapshot failed: " + err.getMessage());
        }
    }

    public static void updateState(Context ctx, boolean playing, int index, String title, String artist) {
        updateState(ctx, playing, index, title, artist, -1L);
    }

    public static void updateState(Context ctx, boolean playing, int index, String title, String artist, long explicitPositionMs) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String prevTrackId = sp.getString(KEY_TRACK_ID, "");
        int prevIdx = sp.getInt(KEY_INDEX, -1);
        SharedPreferences.Editor ed = sp.edit()
            .putBoolean(KEY_PLAYING, playing)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis());
        boolean indexChanged = index >= 0 && index != lastNotifiedIndex;
        boolean trackChanged = false;
        if (index >= 0) {
            ed.putInt(KEY_INDEX, index);
            lastNotifiedIndex = index;
        }
        if (title != null && !title.isEmpty()) ed.putString(KEY_TITLE, title);
        if (artist != null) ed.putString(KEY_ARTIST, artist);
        if (index >= 0) {
            JSONArray tracks = getTracks(ctx);
            JSONObject t = tracks.optJSONObject(index);
            if (t != null) {
                String tid = t.optString("id", "");
                int tdur = t.optInt("durationSec", 0);
                if (!tid.isEmpty()) {
                    trackChanged = !prevTrackId.isEmpty() && !tid.equals(prevTrackId);
                    ed.putString(KEY_TRACK_ID, tid);
                } else if (prevIdx >= 0 && index != prevIdx) {
                    trackChanged = true;
                    ed.putString(KEY_TRACK_ID, "");
                }
                if (tdur > 0) ed.putInt(KEY_DURATION_SEC, tdur);
                String tcover = t.optString("coverUrl", "").trim();
                if (!tcover.isEmpty() && tcover.startsWith("https://")) {
                    ed.putString(KEY_COVER_URL, tcover.length() > 512 ? tcover.substring(0, 512) : tcover);
                } else if (trackChanged) {
                    ed.remove(KEY_COVER_URL);
                }
            }
        }
        if (explicitPositionMs >= 0L) {
            ed.putLong(KEY_POSITION_MS, explicitPositionMs);
            if (trackChanged) {
                ed.remove(KEY_STREAM_URL);
            }
        } else if (trackChanged) {
            ed.putLong(KEY_POSITION_MS, 0L);
            ed.remove(KEY_STREAM_URL);
        }
        ed.apply();
        notifyWidgets(ctx, indexChanged || trackChanged);
    }

    public static void updateStreamContext(
        Context ctx,
        String trackId,
        String title,
        String artist,
        String streamUrl,
        long positionMs
    ) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String prevTrackId = sp.getString(KEY_TRACK_ID, "");
        boolean trackChanged = trackId != null && !trackId.isEmpty() && !prevTrackId.isEmpty() && !trackId.equals(prevTrackId);
        SharedPreferences.Editor ed = sp.edit().putLong(KEY_UPDATED_AT, System.currentTimeMillis());
        if (trackId != null && !trackId.isEmpty()) ed.putString(KEY_TRACK_ID, trackId);
        if (title != null && !title.isEmpty()) ed.putString(KEY_TITLE, title);
        if (artist != null) ed.putString(KEY_ARTIST, artist);
        if (streamUrl != null && streamUrl.startsWith("https://") && !streamUrl.contains("://localhost") && !isKnownPreviewUrl(streamUrl)) {
            ed.putString(KEY_STREAM_URL, streamUrl);
        } else if (trackChanged || isKnownPreviewUrl(streamUrl)) {
            ed.remove(KEY_STREAM_URL);
        }
        if (positionMs >= 0L) ed.putLong(KEY_POSITION_MS, positionMs);
        ed.apply();
    }

    public static void setHeadlessActive(Context ctx, boolean active) {
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_HEADLESS_ACTIVE, active)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    public static void setPlayIntent(Context ctx, boolean playIntent) {
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_PLAY_INTENT, playIntent)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    public static boolean getPlayIntent(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        return sp.getBoolean(KEY_PLAY_INTENT, sp.getBoolean(KEY_PLAYING, false));
    }

    public static boolean isHeadlessActive(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean(KEY_HEADLESS_ACTIVE, false);
    }

    public static String cyclePlaylistHeadless(Context ctx) {
        return cyclePlaylistHeadless(ctx, false);
    }

    public static String cyclePlaylistHeadless(Context ctx, boolean preservePlayback) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String raw = readSnapshotJsonRaw(ctx);
        if (raw == null || raw.isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            JSONArray pls = obj.optJSONArray("playlists");
            if (pls == null || pls.length() <= 1) return obj.optString("playlistName", "Library");
            String curId = sp.getString(KEY_PLAYLIST_ID, obj.optString("playlistId", ""));
            int curIdx = 0;
            for (int i = 0; i < pls.length(); i++) {
                JSONObject p = pls.optJSONObject(i);
                if (p != null && p.optString("id", "").equals(curId)) {
                    curIdx = i;
                    break;
                }
            }
            JSONObject nextPl = pls.optJSONObject((curIdx + 1) % pls.length());
            if (nextPl == null) return null;
            String nextId = nextPl.optString("id", "");
            String nextName = nextPl.optString("name", "Playlist");
            JSONArray nextTracks = nextPl.optJSONArray("tracks");
            if (nextTracks == null || nextTracks.length() == 0) return null;

            if (preservePlayback) {
                String curTrackId = sp.getString(KEY_TRACK_ID, "");
                int matchedIdx = 0;
                if (!curTrackId.isEmpty()) {
                    for (int i = 0; i < nextTracks.length(); i++) {
                        JSONObject item = nextTracks.optJSONObject(i);
                        if (item != null && curTrackId.equals(item.optString("id", ""))) {
                            matchedIdx = i;
                            break;
                        }
                    }
                }
                obj.put("playlistId", nextId);
                obj.put("playlistName", nextName);
                obj.put("tracks", nextTracks);
                obj.put("currentIndex", matchedIdx);
                lastNotifiedIndex = matchedIdx;
                lastTracksSig = buildTracksSignature(nextTracks);
                writeSnapshotJsonRaw(ctx, obj.toString());
                sp.edit()
                    .putString(KEY_PLAYLIST_ID, nextId)
                    .putString(KEY_PLAYLIST, nextName)
                    .putInt(KEY_INDEX, matchedIdx)
                    .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
                    .apply();
                notifyWidgets(ctx, true);
                return nextName;
            }

            JSONObject firstTrack = nextTracks.optJSONObject(0);
            obj.put("playlistId", nextId);
            obj.put("playlistName", nextName);
            obj.put("tracks", nextTracks);
            obj.put("currentIndex", 0);
            obj.put("currentTimeSec", 0);
            if (firstTrack != null) {
                obj.put("trackId", firstTrack.optString("id", ""));
                obj.put("title", firstTrack.optString("title", "KOVA Track"));
                obj.put("artist", firstTrack.optString("artist", ""));
                obj.put("durationSec", firstTrack.optInt("durationSec", 0));
            }
            saveSnapshot(ctx, obj.toString());
            return nextName;
        } catch (Exception ignored) {
            return null;
        }
    }

    public static String getSyncSnapshotJson(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        JSONObject out = new JSONObject();
        try {
            String tid = sp.getString(KEY_TRACK_ID, "");
            long posMs = sp.getLong(KEY_POSITION_MS, 0L);
            boolean isPlaying = sp.getBoolean(KEY_PLAYING, false);
            out.put("isPlaying", isPlaying);
            out.put("playIntent", sp.getBoolean(KEY_PLAY_INTENT, isPlaying));
            out.put("currentIndex", sp.getInt(KEY_INDEX, 0));
            out.put("trackId", tid);
            out.put("currentTrackId", tid);
            out.put("title", sp.getString(KEY_TITLE, "KOVA Studio"));
            out.put("artist", sp.getString(KEY_ARTIST, ""));
            out.put("playlistId", sp.getString(KEY_PLAYLIST_ID, ""));
            out.put("playlistName", sp.getString(KEY_PLAYLIST, "Library"));
            out.put("positionMs", posMs);
            out.put("positionSec", posMs / 1000.0);
            out.put("durationSec", sp.getInt(KEY_DURATION_SEC, 0));
            out.put("activeSourceLabel", sp.getString(KEY_SOURCE_LABEL, ""));
            out.put("coverUrl", sp.getString(KEY_COVER_URL, ""));
            out.put("headlessActive", sp.getBoolean(KEY_HEADLESS_ACTIVE, false));
            out.put("repeatMode", sp.getInt(KEY_REPEAT_MODE, REPEAT_ALL));
            out.put("repeatCount", sp.getInt(KEY_REPEAT_COUNT, -1));
            out.put("updatedAt", sp.getLong(KEY_UPDATED_AT, 0L));
        } catch (Exception ignored) {}
        return out.toString();
    }

    public static String getCoverUrl(Context ctx) {
        String url = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_COVER_URL, "");
        return (url != null && url.startsWith("https://")) ? url : "";
    }

    public static void setCoverUrl(Context ctx, String rawUrl) {
        String clean = rawUrl != null ? rawUrl.trim() : "";
        SharedPreferences.Editor ed = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit();
        if (!clean.isEmpty() && clean.startsWith("https://")) {
            ed.putString(KEY_COVER_URL, clean.length() > 512 ? clean.substring(0, 512) : clean);
        } else {
            ed.remove(KEY_COVER_URL);
        }
        ed.putLong(KEY_UPDATED_AT, System.currentTimeMillis()).apply();
    }

    public static void setDurationSec(Context ctx, int durationSec) {
        int clamped = Math.max(0, durationSec);
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_DURATION_SEC, clamped)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    public static String getRepeatLabel(int mode) {
        if (mode == REPEAT_OFF) return "Repeat: Off";
        if (mode == REPEAT_ONE) return "Repeat: One";
        return "Repeat: All";
    }

    public static int getRepeatMode(Context ctx) {
        int m = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getInt(KEY_REPEAT_MODE, REPEAT_ALL);
        return Math.max(REPEAT_OFF, Math.min(REPEAT_ONE, m));
    }

    public static void setRepeatMode(Context ctx, int mode) {
        int clamped = Math.max(REPEAT_OFF, Math.min(REPEAT_ONE, mode));
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_REPEAT_MODE, clamped)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    public static int cycleRepeatMode(Context ctx) {
        int cur = getRepeatMode(ctx);
        int next = (cur + 1) % 3;
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_REPEAT_MODE, next)
            .putInt(KEY_REPEAT_COUNT, -1)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
        return next;
    }

    public static int getRepeatCount(Context ctx) {
        int raw = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getInt(KEY_REPEAT_COUNT, -1);
        return (raw == 1 || raw == 3 || raw == 5 || raw == 10 || raw == 15) ? raw : -1;
    }

    public static void setRepeatCount(Context ctx, int count) {
        int norm = (count == 1 || count == 3 || count == 5 || count == 10 || count == 15) ? count : -1;
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_REPEAT_COUNT, norm)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    public static Integer nextOnComplete(int index, int n, int mode) {
        if (n <= 0) return null;
        if (mode == REPEAT_ONE) return index;
        if (mode == REPEAT_ALL) return (index + 1) % n;
        return (index + 1 < n) ? (index + 1) : null;
    }

    public static int getRepeatIconRes(int mode) {
        if (mode == REPEAT_OFF) return R.drawable.kova_ic_repeat_off;
        if (mode == REPEAT_ONE) return R.drawable.kova_ic_repeat_one;
        return R.drawable.kova_ic_repeat_all;
    }

    public static boolean isPlaying(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean(KEY_PLAYING, false);
    }

    public static int getCurrentIndex(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getInt(KEY_INDEX, 0);
    }

    public static String getCurrentTrackId(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_TRACK_ID, "");
    }

    public static String getCurrentStreamUrl(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String url = sp.getString(KEY_STREAM_URL, "");
        if (isKnownPreviewUrl(url)) {
            sp.edit().remove(KEY_STREAM_URL).apply();
            return "";
        }
        return url;
    }

    public static long getCurrentPositionMs(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getLong(KEY_POSITION_MS, 0L);
    }

    public static int getDurationSec(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getInt(KEY_DURATION_SEC, 0);
    }

    public static String getTitle(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_TITLE, "KOVA Studio");
    }

    public static String getArtist(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_ARTIST, "Tap play to start");
    }

    public static String getCurrentPlaylistId(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_PLAYLIST_ID, "");
    }

    public static String getPlaylistName(Context ctx) {
        return ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY_PLAYLIST, "KOVA");
    }

    public static JSONArray getPlaylists(Context ctx) {
        try {
            String raw = readSnapshotJsonRaw(ctx);
            if (raw == null || raw.isEmpty()) return new JSONArray();
            JSONObject obj = new JSONObject(raw);
            JSONArray pls = obj.optJSONArray("playlists");
            return pls != null ? pls : new JSONArray();
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static String selectPlaylistHeadless(Context ctx, String playlistId, int playlistIndex, boolean preservePlayback) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String raw = readSnapshotJsonRaw(ctx);
        if (raw == null || raw.isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            JSONArray pls = obj.optJSONArray("playlists");
            if (pls == null || pls.length() == 0) return null;
            JSONObject targetPl = null;
            if (playlistId != null && !playlistId.isEmpty()) {
                for (int i = 0; i < pls.length(); i++) {
                    JSONObject p = pls.optJSONObject(i);
                    if (p != null && playlistId.equals(p.optString("id", ""))) {
                        targetPl = p;
                        break;
                    }
                }
            }
            if (targetPl == null && playlistIndex >= 0 && playlistIndex < pls.length()) {
                targetPl = pls.optJSONObject(playlistIndex);
            }
            if (targetPl == null) return null;
            String nextId = targetPl.optString("id", "");
            String nextName = targetPl.optString("name", "Playlist");
            JSONArray nextTracks = targetPl.optJSONArray("tracks");
            if (nextTracks == null || nextTracks.length() == 0) return null;

            if (preservePlayback) {
                String curTrackId = sp.getString(KEY_TRACK_ID, "");
                int matchedIdx = 0;
                if (!curTrackId.isEmpty()) {
                    for (int i = 0; i < nextTracks.length(); i++) {
                        JSONObject item = nextTracks.optJSONObject(i);
                        if (item != null && curTrackId.equals(item.optString("id", ""))) {
                            matchedIdx = i;
                            break;
                        }
                    }
                }
                obj.put("playlistId", nextId);
                obj.put("playlistName", nextName);
                obj.put("tracks", nextTracks);
                obj.put("currentIndex", matchedIdx);
                lastNotifiedIndex = matchedIdx;
                lastTracksSig = buildTracksSignature(nextTracks);
                writeSnapshotJsonRaw(ctx, obj.toString());
                sp.edit()
                    .putString(KEY_PLAYLIST_ID, nextId)
                    .putString(KEY_PLAYLIST, nextName)
                    .putInt(KEY_INDEX, matchedIdx)
                    .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
                    .apply();
                notifyWidgets(ctx, true);
                return nextName;
            }

            JSONObject firstTrack = nextTracks.optJSONObject(0);
            obj.put("playlistId", nextId);
            obj.put("playlistName", nextName);
            obj.put("tracks", nextTracks);
            obj.put("currentIndex", 0);
            obj.put("currentTimeSec", 0);
            if (firstTrack != null) {
                obj.put("trackId", firstTrack.optString("id", ""));
                obj.put("title", firstTrack.optString("title", "KOVA Track"));
                obj.put("artist", firstTrack.optString("artist", ""));
                obj.put("durationSec", firstTrack.optInt("durationSec", 0));
            }
            saveSnapshot(ctx, obj.toString());
            return nextName;
        } catch (Exception ignored) {
            return null;
        }
    }

    public static JSONArray getTracks(Context ctx) {
        try {
            String raw = readSnapshotJsonRaw(ctx);
            if (raw == null || raw.isEmpty()) return new JSONArray();
            JSONObject obj = new JSONObject(raw);
            JSONArray arr = obj.optJSONArray("tracks");
            return arr != null ? arr : new JSONArray();
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static void notifyWidgets(Context ctx) {
        notifyWidgets(ctx, false);
    }

    public static void notifyWidgets(Context ctx, boolean listChanged) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] turntableIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaTurntableWidgetProvider.class));
            if (turntableIds != null && turntableIds.length > 0) {
                for (int id : turntableIds) {
                    KovaTurntableWidgetProvider.renderWidget(ctx, mgr, id);
                }
            }
            int[] tilesIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaTilesWidgetProvider.class));
            if (tilesIds != null && tilesIds.length > 0) {
                for (int id : tilesIds) {
                    KovaTilesWidgetProvider.renderWidget(ctx, mgr, id);
                }
            }
            int[] miniIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaMiniBarWidgetProvider.class));
            if (miniIds != null && miniIds.length > 0) {
                for (int id : miniIds) {
                    KovaMiniBarWidgetProvider.renderWidget(ctx, mgr, id);
                }
            }
            int[] squareIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaSquareWidgetProvider.class));
            if (squareIds != null && squareIds.length > 0) {
                for (int id : squareIds) {
                    KovaSquareWidgetProvider.renderWidget(ctx, mgr, id);
                }
            }
        } catch (Exception ignored) {}
    }
}
`,
);

// 4c. Shared renderer & broadcast helper for KOVA Turntable & KOVA Tiles widgets
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaWidgetHelper.java'),
  `package com.xeno.kova;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public final class KovaWidgetHelper {
    public static final String ACTION_TOGGLE_QUEUE = "com.xeno.kova.TOGGLE_QUEUE";
    public static final String ACTION_OPEN_PLAYLISTS = "com.xeno.kova.OPEN_PLAYLISTS";
    public static final String ACTION_BACK_TO_QUEUE = "com.xeno.kova.BACK_TO_QUEUE";
    public static final String ACTION_CLOSE_PANEL = "com.xeno.kova.CLOSE_PANEL";

    private static final String PANEL_PLAYER = "player";
    private static final String PANEL_QUEUE = "queue";
    private static final String PANEL_PLAYLISTS = "playlists";

    private static final int[] REPEAT_COUNT_STOPS = new int[] { 1, 3, 5, 10, 15, -1 };
    private static final int[] REPEAT_SLIDER_IDS = new int[] {
        R.id.rep_cnt_1, R.id.rep_cnt_3, R.id.rep_cnt_5,
        R.id.rep_cnt_10, R.id.rep_cnt_15, R.id.rep_cnt_inf
    };

    private static final int[] DISC_FRAME_IDS = new int[] {
        R.id.widget_disc_f0, R.id.widget_disc_f1, R.id.widget_disc_f2, R.id.widget_disc_f3, R.id.widget_disc_f4,
        R.id.widget_disc_f5, R.id.widget_disc_f6, R.id.widget_disc_f7, R.id.widget_disc_f8, R.id.widget_disc_f9
    };

    private static final int[] SEEK_ZONE_IDS = new int[] {
        R.id.widget_seek_0, R.id.widget_seek_1, R.id.widget_seek_2, R.id.widget_seek_3, R.id.widget_seek_4,
        R.id.widget_seek_5, R.id.widget_seek_6, R.id.widget_seek_7, R.id.widget_seek_8, R.id.widget_seek_9
    };

    private static volatile Bitmap cachedDefaultTurntableArt = null;
    private static volatile Bitmap cachedDiscSource = null;
    private static volatile Bitmap[] cachedDiscFrames = null;

    enum WidgetSize {
        MINI_1X2,
        SQUARE_2X2,
        COMPACT,
        LARGE
    }

    private KovaWidgetHelper() {}

    static boolean isSystemDarkMode(Context ctx) {
        if (ctx == null || ctx.getResources() == null) return true;
        Configuration cfg = ctx.getResources().getConfiguration();
        if (cfg == null) return true;
        return (cfg.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    static Bitmap createProportionalRoundedCover(Bitmap src, int widthDp, int heightDp, float cornerRatio) {
        if (src == null) return null;
        int w = Math.max(96, Math.min(480, Math.round(widthDp * 2f)));
        int h = Math.max(96, Math.min(480, Math.round(heightDp * 2f)));
        float radius = Math.max(12f, Math.min(w, h) * cornerRatio);
        return createCenterCropRoundedBitmap(src, w, h, radius);
    }

    static WidgetSize sizeOf(Bundle o, WidgetSize fallback) {
        if (o == null) return fallback;
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        if (w <= 0 && h <= 0) return fallback;
        if ((h > 0 && h < 92) || (w > 0 && w < 190 && h > 0 && h < 110)) return WidgetSize.MINI_1X2;
        if ((w > 0 && w < 235) || (h > 0 && h < 138)) return WidgetSize.SQUARE_2X2;
        if (h >= 240) return WidgetSize.LARGE;
        return WidgetSize.COMPACT;
    }

    static String getPanel(SharedPreferences prefs, int appWidgetId) {
        String p = prefs.getString("panel_" + appWidgetId, null);
        if (PANEL_QUEUE.equals(p) || PANEL_PLAYLISTS.equals(p) || PANEL_PLAYER.equals(p)) {
            return p;
        }
        return prefs.getBoolean("q" + appWidgetId, false) ? PANEL_QUEUE : PANEL_PLAYER;
    }

    static void setPanel(SharedPreferences prefs, int appWidgetId, String panel) {
        String norm = (PANEL_QUEUE.equals(panel) || PANEL_PLAYLISTS.equals(panel)) ? panel : PANEL_PLAYER;
        prefs.edit()
            .putString("panel_" + appWidgetId, norm)
            .putBoolean("q" + appWidgetId, PANEL_QUEUE.equals(norm))
            .apply();
    }

    static PendingIntent serviceActionIntent(Context ctx, String action, int reqCode) {
        Intent i = new Intent(ctx, KovaMediaPlaybackService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(ctx, reqCode, i, flags);
        }
        return PendingIntent.getService(ctx, reqCode, i, flags);
    }

    static PendingIntent seekToPermilleIntent(Context ctx, int permille, int reqCode) {
        Intent i = new Intent(ctx, KovaMediaPlaybackService.class);
        i.setAction(KovaMediaPlaybackService.ACTION_WIDGET_SEEK_TO);
        i.putExtra("seekPermille", permille);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(ctx, reqCode, i, flags);
        }
        return PendingIntent.getService(ctx, reqCode, i, flags);
    }

    static PendingIntent playIndexServiceIntent(Context ctx, int trackIndex, int reqCode) {
        Intent i = new Intent(ctx, KovaMediaPlaybackService.class);
        i.setAction(KovaMediaPlaybackService.ACTION_WIDGET_PLAY_INDEX);
        i.putExtra("index", trackIndex);
        i.putExtra("trackIndex", trackIndex);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(ctx, reqCode, i, flags);
        }
        return PendingIntent.getService(ctx, reqCode, i, flags);
    }

    static PendingIntent selectPlaylistServiceIntent(Context ctx, String playlistId, int playlistIndex, int appWidgetId, int reqCode) {
        Intent i = new Intent(ctx, KovaMediaPlaybackService.class);
        i.setAction(KovaMediaPlaybackService.ACTION_WIDGET_SELECT_PLAYLIST);
        i.putExtra("playlistId", playlistId != null ? playlistId : "");
        i.putExtra("playlistIndex", playlistIndex);
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(ctx, reqCode, i, flags);
        }
        return PendingIntent.getService(ctx, reqCode, i, flags);
    }

    // Broadcast repeat actions so tapping Repeat never throws ForegroundServiceDidNotStartInTimeException when idle
    static PendingIntent setRepeatIntent(Context ctx, int mode, int reqCode) {
        Intent i = new Intent(ctx, KovaTurntableWidgetProvider.class);
        i.setAction(KovaMediaPlaybackService.ACTION_SET_REPEAT);
        i.putExtra("mode", mode);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, reqCode, i, flags);
    }

    static PendingIntent setRepeatCountIntent(Context ctx, int mode, int count, int reqCode) {
        Intent i = new Intent(ctx, KovaTurntableWidgetProvider.class);
        i.setAction(KovaMediaPlaybackService.ACTION_SET_REPEAT);
        i.putExtra("mode", mode);
        i.putExtra("count", count);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, reqCode, i, flags);
    }

    static PendingIntent cycleRepeatIntent(Context ctx, int reqCode) {
        Intent i = new Intent(ctx, KovaTurntableWidgetProvider.class);
        i.setAction(KovaMediaPlaybackService.ACTION_CYCLE_REPEAT);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, reqCode, i, flags);
    }

    static PendingIntent panelBroadcastPi(Context ctx, Class<?> cls, String action, int appWidgetId, int reqOffset) {
        Intent i = new Intent(ctx, cls);
        i.setAction(action);
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, appWidgetId + reqOffset, i, flags);
    }

    static PendingIntent toggleQueuePi(Context ctx, Class<?> cls, int appWidgetId) {
        return panelBroadcastPi(ctx, cls, ACTION_TOGGLE_QUEUE, appWidgetId, 4000);
    }

    static boolean handleWidgetBroadcast(Context ctx, Intent intent) {
        if (intent == null || intent.getAction() == null) return false;
        String action = intent.getAction();
        if (Intent.ACTION_CONFIGURATION_CHANGED.equals(action)) {
            KovaWidgetStore.notifyWidgets(ctx, false);
            return true;
        }
        if (ACTION_TOGGLE_QUEUE.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                SharedPreferences p = ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE);
                String cur = getPanel(p, id);
                setPanel(p, id, PANEL_QUEUE.equals(cur) ? PANEL_PLAYER : PANEL_QUEUE);
            }
            KovaWidgetStore.notifyWidgets(ctx, true);
            return true;
        }
        if (ACTION_OPEN_PLAYLISTS.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                setPanel(ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE), id, PANEL_PLAYLISTS);
            }
            KovaWidgetStore.notifyWidgets(ctx, true);
            return true;
        }
        if (ACTION_BACK_TO_QUEUE.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                setPanel(ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE), id, PANEL_QUEUE);
            }
            KovaWidgetStore.notifyWidgets(ctx, true);
            return true;
        }
        if (ACTION_CLOSE_PANEL.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                setPanel(ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE), id, PANEL_PLAYER);
            }
            KovaWidgetStore.notifyWidgets(ctx, true);
            return true;
        }
        if (KovaMediaPlaybackService.ACTION_SET_REPEAT.equals(action)) {
            int mode = intent.getIntExtra("mode", KovaWidgetStore.REPEAT_ALL);
            if (intent.hasExtra("count")) {
                int reqCount = intent.getIntExtra("count", -1);
                if (reqCount == -1 && mode != KovaWidgetStore.REPEAT_OFF) {
                    mode = KovaWidgetStore.REPEAT_ONE;
                }
                KovaWidgetStore.setRepeatMode(ctx, mode);
                KovaWidgetStore.setRepeatCount(ctx, reqCount);
            } else {
                KovaWidgetStore.setRepeatMode(ctx, mode);
                // Reset stale finite repeat count when user switches mode pill directly (e.g. All -> One)
                KovaWidgetStore.setRepeatCount(ctx, -1);
            }
            int curCount = KovaWidgetStore.getRepeatCount(ctx);
            int curMode = KovaWidgetStore.getRepeatMode(ctx);
            KovaMediaPlaybackService.resetRepeatsAndRefreshNotificationIfRunning(ctx);
            KovaWidgetStore.notifyWidgets(ctx, true);
            if (MainActivity.isActiveInstanceAlive()) {
                MainActivity.notifyRepeatPreferenceChanged(curMode, curCount);
            }
            return true;
        }
        if (KovaMediaPlaybackService.ACTION_CYCLE_REPEAT.equals(action)) {
            int nextMode = KovaWidgetStore.cycleRepeatMode(ctx);
            int curCount = KovaWidgetStore.getRepeatCount(ctx);
            KovaMediaPlaybackService.resetRepeatsAndRefreshNotificationIfRunning(ctx);
            KovaWidgetStore.notifyWidgets(ctx, true);
            if (MainActivity.isActiveInstanceAlive()) {
                MainActivity.notifyRepeatPreferenceChanged(nextMode, curCount);
            }
            return true;
        }
        return false;
    }

    static PendingIntent openLibraryIntent(Context ctx, int reqCode) {
        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("${widgetScheme}://widget?open=library"), ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, reqCode, openIntent, openFlags);
    }

    static String formatSec(int totalSec) {
        if (totalSec <= 0) return "0:00";
        int m = totalSec / 60;
        int s = totalSec % 60;
        return m + ":" + (s < 10 ? "0" + s : s);
    }

    static int computeProgressPermille(long posMs, int durationSec) {
        if (durationSec <= 0 || posMs <= 0L) return 0;
        long totalMs = (long) durationSec * 1000L;
        return (int) Math.max(0L, Math.min(1000L, (posMs * 1000L) / totalMs));
    }

    static float computeDiscAngleDeg(long posMs) {
        if (posMs <= 0L) return 0f;
        return (float) (((posMs / 1000.0) * 36.0) % 360.0);
    }

    static int getRepeatIconDarkRes(int mode) {
        if (mode == KovaWidgetStore.REPEAT_OFF) return R.drawable.kova_ic_repeat_off_dark;
        if (mode == KovaWidgetStore.REPEAT_ONE) return R.drawable.kova_ic_repeat_one_dark;
        return R.drawable.kova_ic_repeat_all_dark;
    }

    static Bitmap createCenterCropRoundedBitmap(Bitmap src, int outW, int outH, float radiusPx) {
        if (src == null || outW <= 0 || outH <= 0) return null;
        try {
            Bitmap out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(out);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            RectF dst = new RectF(0f, 0f, (float) outW, (float) outH);
            canvas.drawRoundRect(dst, radiusPx, radiusPx, paint);
            paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));

            int sw = src.getWidth();
            int sh = src.getHeight();
            float scale = Math.max((float) outW / sw, (float) outH / sh);
            int cropW = Math.max(1, Math.round(outW / scale));
            int cropH = Math.max(1, Math.round(outH / scale));
            int sx = Math.max(0, (sw - cropW) / 2);
            int sy = Math.max(0, (sh - cropH) / 2);
            Rect srcRect = new Rect(sx, sy, Math.min(sw, sx + cropW), Math.min(sh, sy + cropH));
            canvas.drawBitmap(src, srcRect, dst, paint);
            paint.setXfermode(null);
            return out;
        } catch (Throwable ignored) {
            return null;
        }
    }

    static Bitmap createRotatedCircularBitmap(Bitmap src, int sizePx, float angleDeg) {
        if (src == null || sizePx <= 0) return null;
        try {
            Bitmap circle = createCenterCropRoundedBitmap(src, sizePx, sizePx, sizePx / 2f);
            if (circle == null) return null;
            Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(out);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            float c = sizePx / 2f;
            canvas.save();
            canvas.rotate(angleDeg, c, c);
            canvas.drawBitmap(circle, 0f, 0f, paint);
            canvas.restore();
            Paint spindlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            spindlePaint.setColor(0xFF181715);
            canvas.drawCircle(c, c, Math.max(3f, sizePx * 0.068f), spindlePaint);
            return out;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Bitmap getDefaultTurntableArt(Context ctx) {
        if (cachedDefaultTurntableArt != null) return cachedDefaultTurntableArt;
        try {
            Bitmap bmp = BitmapFactory.decodeResource(ctx.getResources(), R.drawable.kova_turntable_art_default);
            cachedDefaultTurntableArt = bmp;
            return bmp;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Bitmap[] getOrBuildDiscFrames(Context ctx) {
        Bitmap base = KovaMediaPlaybackService.getCachedArtworkForCurrent(ctx);
        if (base == null) {
            base = getDefaultTurntableArt(ctx);
        }
        if (base == null) return null;
        if (cachedDiscSource == base && cachedDiscFrames != null && cachedDiscFrames.length == DISC_FRAME_IDS.length) {
            return cachedDiscFrames;
        }
        // 10 frames × 80×80 ARGB_8888 = ~256 KB total (safely below Android's 1 MB Binder IPC cap)
        Bitmap[] frames = new Bitmap[DISC_FRAME_IDS.length];
        for (int i = 0; i < frames.length; i++) {
            float angle = (360f * i) / frames.length;
            frames[i] = createRotatedCircularBitmap(base, 80, angle);
            if (frames[i] == null) return null;
        }
        cachedDiscSource = base;
        cachedDiscFrames = frames;
        return frames;
    }

    private static void bindTurntableDisc(Context ctx, RemoteViews views, boolean playing) {
        Bitmap[] frames = getOrBuildDiscFrames(ctx);
        if (frames != null) {
            for (int i = 0; i < DISC_FRAME_IDS.length; i++) {
                views.setImageViewBitmap(DISC_FRAME_IDS[i], frames[i]);
            }
        }
        views.setViewVisibility(R.id.widget_art_flipper, View.VISIBLE);
        if (playing && frames != null) {
            views.setViewVisibility(R.id.widget_art_paused, View.GONE);
        } else {
            if (frames != null && frames[0] != null) {
                views.setImageViewBitmap(R.id.widget_art_paused, frames[0]);
            } else {
                views.setImageViewResource(R.id.widget_art_paused, R.drawable.kova_turntable_art_default);
            }
            views.setViewVisibility(R.id.widget_art_paused, View.VISIBLE);
        }
    }

    static void bindTimelineSeek(Context ctx, RemoteViews v, long posMs, int durationSec, int reqBase) {
        int permille = computeProgressPermille(posMs, durationSec);
        v.setProgressBar(R.id.widget_progress_bar, 1000, permille, false);
        v.setTextViewText(R.id.widget_time_elapsed, formatSec((int) (Math.max(0L, posMs) / 1000L)));
        v.setTextViewText(R.id.widget_time_total, formatSec(durationSec));
        for (int i = 0; i < SEEK_ZONE_IDS.length; i++) {
            int zonePermille = i * 100 + 50;
            v.setOnClickPendingIntent(SEEK_ZONE_IDS[i], seekToPermilleIntent(ctx, zonePermille, reqBase + i));
        }
    }

    static void bindRepeatPills(Context ctx, RemoteViews v, int mode, boolean light) {
        int[] ids = new int[] { R.id.rep_off, R.id.rep_all, R.id.rep_one };
        int activeBg = R.drawable.kova_widget_bg_terracotta;
        int activeText = 0xFF111113;
        int inactiveText = light ? 0xFF231F1A : 0xFFF5F4F8;
        int inactiveBg = light ? R.drawable.kova_widget_pill_btn_cream : R.drawable.kova_widget_pill_btn;
        for (int m = 0; m < ids.length; m++) {
            boolean on = mode == m;
            v.setInt(ids[m], "setBackgroundResource", on ? activeBg : inactiveBg);
            v.setTextColor(ids[m], on ? activeText : inactiveText);
            v.setOnClickPendingIntent(ids[m], setRepeatIntent(ctx, m, (light ? 320 : 220) + m));
        }
    }

    static int computeRepeatSliderProgress(int repeatCount, int mode) {
        if (mode == KovaWidgetStore.REPEAT_OFF && repeatCount == 1) return 0;
        if (repeatCount == 1) return 170;
        if (repeatCount == 3) return 335;
        if (repeatCount == 5) return 500;
        if (repeatCount == 10) return 665;
        if (repeatCount == 15) return 835;
        return 1000; // infinite
    }

    static void bindRepeatSlider(Context ctx, RemoteViews v, int mode, int repeatCount, boolean light, boolean hasDualBars) {
        int normCount = (repeatCount == 1 || repeatCount == 3 || repeatCount == 5 || repeatCount == 10 || repeatCount == 15) ? repeatCount : -1;
        int sliderPermille = computeRepeatSliderProgress(normCount, mode);
        if (hasDualBars) {
            v.setViewVisibility(R.id.rep_slider_progress_dark, light ? View.GONE : View.VISIBLE);
            v.setViewVisibility(R.id.rep_slider_progress_cream, light ? View.VISIBLE : View.GONE);
            v.setProgressBar(light ? R.id.rep_slider_progress_cream : R.id.rep_slider_progress_dark, 1000, sliderPermille, false);
        } else {
            v.setProgressBar(R.id.rep_slider_progress_cream, 1000, sliderPermille, false);
        }
        int activeIdx = REPEAT_COUNT_STOPS.length - 1;
        for (int i = 0; i < REPEAT_COUNT_STOPS.length; i++) {
            if (REPEAT_COUNT_STOPS[i] == normCount) {
                activeIdx = i;
                break;
            }
        }
        int selectedBg = light ? R.drawable.kova_widget_slider_knob_active_cream : R.drawable.kova_widget_slider_knob_active;
        int selectedText = 0xFF111113;
        int filledText = 0xFF111113;
        int emptyText = light ? 0xCC231F1A : 0xCCF5F4F8;
        for (int i = 0; i < REPEAT_SLIDER_IDS.length; i++) {
            int stopCount = REPEAT_COUNT_STOPS[i];
            boolean on = (i == activeIdx && (mode != KovaWidgetStore.REPEAT_OFF || repeatCount != 1));
            boolean insideFill = (i <= activeIdx && (mode != KovaWidgetStore.REPEAT_OFF || repeatCount != 1));
            int targetMode = (stopCount == -1) ? KovaWidgetStore.REPEAT_ONE : mode;
            v.setInt(REPEAT_SLIDER_IDS[i], "setBackgroundResource", on ? selectedBg : 0);
            v.setTextColor(REPEAT_SLIDER_IDS[i], on ? selectedText : insideFill ? filledText : emptyText);
            v.setOnClickPendingIntent(
                REPEAT_SLIDER_IDS[i],
                setRepeatCountIntent(ctx, targetMode, stopCount, (light ? 910 : 940) + i)
            );
        }
    }

    static void bindQueueRows(Context ctx, RemoteViews v, int mode, boolean light) {
        JSONArray tracks = KovaWidgetStore.getTracks(ctx);
        int n = tracks.length();
        int rawIdx = KovaWidgetStore.getCurrentIndex(ctx);
        int curIdx = n > 0 ? (((rawIdx % n) + n) % n) : 0;
        int titleColor = light ? 0xFF231F1A : 0xFFF5F4F8;
        int artistColor = light ? 0xB0231F1A : 0xB0F5F4F8;
        int rowBg = light ? R.drawable.kova_widget_row_bg_cream : R.drawable.kova_widget_row_bg;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            v.setViewVisibility(R.id.queue, View.VISIBLE);
            v.setViewVisibility(R.id.queue_legacy_list, View.GONE);
            RemoteViews.RemoteCollectionItems.Builder items = new RemoteViews.RemoteCollectionItems.Builder()
                .setHasStableIds(true)
                .setViewTypeCount(1);
            // Show full synced queue (earlier + current + upcoming, up to 250 tracks safely under Binder IPC limit)
            int maxRows = Math.min(250, n);
            for (int j = 0; j < maxRows; j++) {
                JSONObject item = tracks.optJSONObject(j);
                if (item == null) continue;
                boolean isCur = (j == curIdx);
                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.queue_row);
                row.setInt(R.id.q_row, "setBackgroundResource", rowBg);
                row.setTextViewText(R.id.q_title, item.optString("title", "Track"));
                row.setTextViewText(R.id.q_artist, item.optString("artist", ""));
                row.setTextColor(R.id.q_title, isCur ? 0xFFE86F3F : titleColor);
                row.setTextColor(R.id.q_artist, artistColor);
                Intent fill = new Intent();
                fill.putExtra("index", j);
                fill.putExtra("trackIndex", j);
                row.setOnClickFillInIntent(R.id.q_row, fill);
                items.addItem((long) j, row);
            }
            v.setRemoteAdapter(R.id.queue, items.build());

            Intent itemTemplate = new Intent(ctx, KovaMediaPlaybackService.class);
            itemTemplate.setAction(KovaMediaPlaybackService.ACTION_WIDGET_PLAY_INDEX);
            int itemFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE;
            PendingIntent itemPi = PendingIntent.getForegroundService(ctx, light ? 310 : 210, itemTemplate, itemFlags);
            v.setPendingIntentTemplate(R.id.queue, itemPi);
        } else {
            v.setViewVisibility(R.id.queue, View.GONE);
            v.setViewVisibility(R.id.queue_legacy_list, View.VISIBLE);
            v.removeAllViews(R.id.queue_legacy_list);
            int maxRows = Math.min(30, n);
            for (int j = 0; j < maxRows; j++) {
                JSONObject item = tracks.optJSONObject(j);
                if (item == null) continue;
                boolean isCur = (j == curIdx);
                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.queue_row);
                row.setInt(R.id.q_row, "setBackgroundResource", rowBg);
                row.setTextViewText(R.id.q_title, item.optString("title", "Track"));
                row.setTextViewText(R.id.q_artist, item.optString("artist", ""));
                row.setTextColor(R.id.q_title, isCur ? 0xFFE86F3F : titleColor);
                row.setTextColor(R.id.q_artist, artistColor);
                row.setOnClickPendingIntent(R.id.q_row, playIndexServiceIntent(ctx, j, (light ? 350 : 250) + j));
                v.addView(R.id.queue_legacy_list, row);
            }
        }
    }

    static void bindPlaylistControls(Context ctx, RemoteViews v, Class<?> cls, int appWidgetId, boolean light) {
        int titleColor = light ? 0xFF231F1A : 0xFFF5F4F8;
        int metaColor = light ? 0xB0231F1A : 0xB0F5F4F8;
        int rowBg = light ? R.drawable.kova_widget_row_bg_cream : R.drawable.kova_widget_row_bg;
        int dotRes = light ? R.drawable.kova_widget_dot_terracotta : R.drawable.kova_widget_dot_lime;
        String activeId = KovaWidgetStore.getCurrentPlaylistId(ctx);
        JSONArray playlists = KovaWidgetStore.getPlaylists(ctx);

        v.setInt(R.id.playlist_root, "setBackgroundResource", light ? R.drawable.kova_widget_bg_cream : R.drawable.kova_widget_bg);
        v.setInt(R.id.btn_back_to_queue, "setBackgroundResource", light ? R.drawable.kova_widget_pill_btn_cream : R.drawable.kova_widget_pill_btn);
        v.setTextColor(R.id.btn_back_to_queue, titleColor);
        v.setTextColor(R.id.playlist_heading, titleColor);
        v.setTextViewText(R.id.playlist_heading, "Playlists (" + playlists.length() + ")");
        v.setInt(R.id.close_playlists, "setColorFilter", titleColor);
        v.setInt(R.id.close_playlists, "setBackgroundResource", light ? R.drawable.kova_turntable_ctrl_btn : R.drawable.kova_widget_ctrl_btn);
        v.setOnClickPendingIntent(R.id.btn_back_to_queue, panelBroadcastPi(ctx, cls, ACTION_BACK_TO_QUEUE, appWidgetId, 4200));
        v.setOnClickPendingIntent(R.id.close_playlists, panelBroadcastPi(ctx, cls, ACTION_CLOSE_PANEL, appWidgetId, 4300));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            v.setViewVisibility(R.id.playlist_list, View.VISIBLE);
            v.setViewVisibility(R.id.playlist_legacy_list, View.GONE);
            RemoteViews.RemoteCollectionItems.Builder items = new RemoteViews.RemoteCollectionItems.Builder()
                .setHasStableIds(true)
                .setViewTypeCount(1);
            for (int i = 0; i < playlists.length(); i++) {
                JSONObject pl = playlists.optJSONObject(i);
                if (pl == null) continue;
                String plId = pl.optString("id", "");
                String plName = pl.optString("name", "Playlist");
                JSONArray plTracks = pl.optJSONArray("tracks");
                int count = plTracks != null ? plTracks.length() : 0;
                boolean isActive = !activeId.isEmpty() && activeId.equals(plId);

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.playlist_row);
                row.setInt(R.id.pl_row, "setBackgroundResource", rowBg);
                row.setTextViewText(R.id.pl_name, plName);
                row.setTextViewText(R.id.pl_count, count + (count == 1 ? " track" : " tracks"));
                row.setTextColor(R.id.pl_name, titleColor);
                row.setTextColor(R.id.pl_count, metaColor);
                row.setImageViewResource(R.id.pl_active_dot, dotRes);
                row.setViewVisibility(R.id.pl_active_dot, isActive ? View.VISIBLE : View.INVISIBLE);

                Intent fill = new Intent();
                fill.putExtra("playlistId", plId);
                fill.putExtra("playlistIndex", i);
                fill.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
                row.setOnClickFillInIntent(R.id.pl_row, fill);
                items.addItem((long) i, row);
            }
            v.setRemoteAdapter(R.id.playlist_list, items.build());

            Intent itemTemplate = new Intent(ctx, KovaMediaPlaybackService.class);
            itemTemplate.setAction(KovaMediaPlaybackService.ACTION_WIDGET_SELECT_PLAYLIST);
            int itemFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE;
            PendingIntent itemPi = PendingIntent.getForegroundService(ctx, light ? 370 : 270, itemTemplate, itemFlags);
            v.setPendingIntentTemplate(R.id.playlist_list, itemPi);
        } else {
            v.setViewVisibility(R.id.playlist_list, View.GONE);
            v.setViewVisibility(R.id.playlist_legacy_list, View.VISIBLE);
            v.removeAllViews(R.id.playlist_legacy_list);
            int maxRows = Math.min(24, playlists.length());
            for (int i = 0; i < maxRows; i++) {
                JSONObject pl = playlists.optJSONObject(i);
                if (pl == null) continue;
                String plId = pl.optString("id", "");
                String plName = pl.optString("name", "Playlist");
                JSONArray plTracks = pl.optJSONArray("tracks");
                int count = plTracks != null ? plTracks.length() : 0;
                boolean isActive = !activeId.isEmpty() && activeId.equals(plId);

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.playlist_row);
                row.setInt(R.id.pl_row, "setBackgroundResource", rowBg);
                row.setTextViewText(R.id.pl_name, plName);
                row.setTextViewText(R.id.pl_count, count + (count == 1 ? " track" : " tracks"));
                row.setTextColor(R.id.pl_name, titleColor);
                row.setTextColor(R.id.pl_count, metaColor);
                row.setImageViewResource(R.id.pl_active_dot, dotRes);
                row.setViewVisibility(R.id.pl_active_dot, isActive ? View.VISIBLE : View.INVISIBLE);
                row.setOnClickPendingIntent(
                    R.id.pl_row,
                    selectPlaylistServiceIntent(ctx, plId, i, appWidgetId, (light ? 1200 : 1400) + i)
                );
                v.addView(R.id.playlist_legacy_list, row);
            }
        }
    }

    static void bindQueueControls(Context ctx, RemoteViews v, Class<?> cls, int appWidgetId, boolean light, boolean setRootBg) {
        int mode = KovaWidgetStore.getRepeatMode(ctx);
        int repeatCount = KovaWidgetStore.getRepeatCount(ctx);
        int titleColor = light ? 0xFF231F1A : 0xFFF5F4F8;
        if (setRootBg) {
            v.setInt(R.id.queue_root, "setBackgroundResource", light ? R.drawable.kova_widget_bg_cream : R.drawable.kova_widget_bg);
        }
        v.setInt(R.id.close_queue, "setColorFilter", titleColor);
        v.setInt(R.id.close_queue, "setBackgroundResource", light ? R.drawable.kova_turntable_ctrl_btn : R.drawable.kova_widget_ctrl_btn);
        v.setInt(R.id.btn_switch_playlist, "setBackgroundResource", light ? R.drawable.kova_widget_pill_btn_cream : R.drawable.kova_widget_pill_btn);
        v.setTextColor(R.id.btn_switch_playlist, titleColor);
        v.setOnClickPendingIntent(R.id.close_queue, panelBroadcastPi(ctx, cls, ACTION_CLOSE_PANEL, appWidgetId, 4300));
        v.setOnClickPendingIntent(R.id.btn_switch_playlist, panelBroadcastPi(ctx, cls, ACTION_OPEN_PLAYLISTS, appWidgetId, 4100));
        bindRepeatPills(ctx, v, mode, light);
        bindRepeatSlider(ctx, v, mode, repeatCount, light, setRootBg);
        bindQueueRows(ctx, v, mode, light);
    }

    // Timeline-only tick: ViewFlipper handles smooth disc & EQ animation natively inside the launcher with zero per-frame Binder IPC
    public static void updateLiveTick(Context ctx, long posMs, int durationSec, boolean playing, String trackId) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            SharedPreferences prefs = ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE);
            int permille = computeProgressPermille(posMs, durationSec);
            String elapsed = formatSec((int) (Math.max(0L, posMs) / 1000L));
            String total = formatSec(durationSec);

            int[] turntableIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaTurntableWidgetProvider.class));
            if (turntableIds != null && turntableIds.length > 0) {
                for (int id : turntableIds) {
                    String panel = getPanel(prefs, id);
                    if (PANEL_PLAYLISTS.equals(panel)) continue;
                    WidgetSize size = sizeOf(mgr.getAppWidgetOptions(id), WidgetSize.COMPACT);
                    if (size == WidgetSize.MINI_1X2 || size == WidgetSize.SQUARE_2X2) continue;
                    if (size == WidgetSize.COMPACT && PANEL_QUEUE.equals(panel)) continue;
                    int layoutRes = (size == WidgetSize.LARGE && !PANEL_QUEUE.equals(panel))
                        ? R.layout.widget_turntable_large
                        : R.layout.widget_turntable;
                    RemoteViews pv = new RemoteViews(ctx.getPackageName(), layoutRes);
                    pv.setProgressBar(R.id.widget_progress_bar, 1000, permille, false);
                    pv.setTextViewText(R.id.widget_time_elapsed, elapsed);
                    pv.setTextViewText(R.id.widget_time_total, total);
                    mgr.partiallyUpdateAppWidget(id, pv);
                }
            }

            int[] tilesIds = mgr.getAppWidgetIds(new ComponentName(ctx, KovaTilesWidgetProvider.class));
            if (tilesIds != null && tilesIds.length > 0) {
                for (int id : tilesIds) {
                    if (!PANEL_PLAYER.equals(getPanel(prefs, id))) continue;
                    WidgetSize size = sizeOf(mgr.getAppWidgetOptions(id), WidgetSize.COMPACT);
                    if (size == WidgetSize.MINI_1X2 || size == WidgetSize.SQUARE_2X2) continue;
                    RemoteViews pv = new RemoteViews(ctx.getPackageName(), R.layout.widget_tiles);
                    pv.setProgressBar(R.id.widget_progress_bar, 1000, permille, false);
                    pv.setTextViewText(R.id.widget_time_elapsed, elapsed);
                    pv.setTextViewText(R.id.widget_time_total, total);
                    mgr.partiallyUpdateAppWidget(id, pv);
                }
            }
        } catch (Throwable ignored) {}
    }

    public static void renderMini1x2(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        boolean dark = isSystemDarkMode(ctx);
        boolean playing = KovaWidgetStore.isPlaying(ctx);
        String title = KovaWidgetStore.getTitle(ctx);
        String artist = KovaWidgetStore.getArtist(ctx);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_mini_1x2);
        views.setInt(R.id.widget_root, "setBackgroundResource", dark ? R.drawable.kova_turntable_bg_dark : R.drawable.kova_widget_bg_cream);
        views.setTextViewText(R.id.widget_track_title, title);
        views.setTextViewText(R.id.widget_track_artist, artist);
        views.setTextColor(R.id.widget_track_title, dark ? 0xFFF5F4F0 : 0xFF1F1C18);
        views.setTextColor(R.id.widget_track_artist, dark ? 0xFFA6A5AC : 0xFF6E685C);
        views.setImageViewResource(R.id.widget_btn_play_pause, playing ? R.drawable.kova_ic_pause : R.drawable.kova_ic_play);
        views.setInt(R.id.widget_btn_next, "setBackgroundResource", dark ? R.drawable.kova_turntable_ctrl_btn_dark : R.drawable.kova_turntable_ctrl_btn);
        views.setImageViewResource(R.id.widget_btn_next, dark ? R.drawable.kova_ic_next : R.drawable.kova_ic_next_dark);

        Bitmap art = KovaMediaPlaybackService.getCachedArtworkForCurrent(ctx);
        Bitmap rounded = art != null ? createProportionalRoundedCover(art, 44, 44, 0.22f) : null;
        if (rounded != null) {
            views.setImageViewBitmap(R.id.widget_art_img, rounded);
        } else {
            views.setImageViewResource(
                R.id.widget_art_img,
                dark ? R.drawable.kova_widget_art_rounded_fallback_dark : R.drawable.kova_widget_art_rounded_fallback_light
            );
        }

        PendingIntent openPi = openLibraryIntent(ctx, 910);
        views.setOnClickPendingIntent(R.id.widget_art_frame, openPi);
        views.setOnClickPendingIntent(R.id.widget_info_box, openPi);
        views.setOnClickPendingIntent(R.id.widget_btn_play_pause, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PLAY_PAUSE, 902));
        views.setOnClickPendingIntent(R.id.widget_btn_next, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_NEXT, 903));

        mgr.updateAppWidget(appWidgetId, views);
    }

    public static void renderSquare2x2(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        boolean dark = isSystemDarkMode(ctx);
        boolean playing = KovaWidgetStore.isPlaying(ctx);
        String title = KovaWidgetStore.getTitle(ctx);
        String artist = KovaWidgetStore.getArtist(ctx);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_square_2x2);
        views.setInt(R.id.widget_root, "setBackgroundResource", dark ? R.drawable.kova_tiles_shell_bg : R.drawable.kova_tiles_shell_bg_light);
        views.setInt(R.id.widget_dock_row, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_bg : R.drawable.kova_tiles_dock_bg_light);
        views.setTextViewText(R.id.widget_track_title, title);
        views.setTextViewText(R.id.widget_track_artist, artist);
        views.setTextColor(R.id.widget_track_title, dark ? 0xFFF5F4F0 : 0xFF1F1C18);
        views.setTextColor(R.id.widget_track_artist, dark ? 0xFFA6A5AC : 0xFF6E685C);
        views.setInt(R.id.widget_btn_prev, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setInt(R.id.widget_btn_next, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setImageViewResource(R.id.widget_btn_prev, dark ? R.drawable.kova_ic_prev : R.drawable.kova_ic_prev_dark);
        views.setImageViewResource(R.id.widget_btn_next, dark ? R.drawable.kova_ic_next : R.drawable.kova_ic_next_dark);
        views.setImageViewResource(R.id.widget_btn_play_pause, playing ? R.drawable.kova_ic_pause : R.drawable.kova_ic_play);

        Bitmap art = KovaMediaPlaybackService.getCachedArtworkForCurrent(ctx);
        Bitmap rounded = art != null ? createProportionalRoundedCover(art, 62, 62, 0.22f) : null;
        if (rounded != null) {
            views.setImageViewBitmap(R.id.widget_art_img, rounded);
        } else {
            views.setImageViewResource(
                R.id.widget_art_img,
                dark ? R.drawable.kova_widget_art_rounded_fallback_dark : R.drawable.kova_widget_art_rounded_fallback_light
            );
        }

        PendingIntent openPi = openLibraryIntent(ctx, 960);
        views.setOnClickPendingIntent(R.id.widget_art_frame, openPi);
        views.setOnClickPendingIntent(R.id.widget_info_box, openPi);
        views.setOnClickPendingIntent(R.id.widget_btn_prev, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PREV, 951));
        views.setOnClickPendingIntent(R.id.widget_btn_play_pause, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PLAY_PAUSE, 952));
        views.setOnClickPendingIntent(R.id.widget_btn_next, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_NEXT, 953));

        mgr.updateAppWidget(appWidgetId, views);
    }

    public static void renderTurntable(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        WidgetSize size = sizeOf(mgr.getAppWidgetOptions(appWidgetId), WidgetSize.COMPACT);
        if (size == WidgetSize.MINI_1X2) {
            renderMini1x2(ctx, mgr, appWidgetId);
            return;
        }
        if (size == WidgetSize.SQUARE_2X2) {
            renderSquare2x2(ctx, mgr, appWidgetId);
            return;
        }
        boolean dark = isSystemDarkMode(ctx);
        SharedPreferences prefs = ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE);
        String panel = getPanel(prefs, appWidgetId);
        boolean playing = KovaWidgetStore.isPlaying(ctx);
        String title = KovaWidgetStore.getTitle(ctx);
        String artist = KovaWidgetStore.getArtist(ctx);
        long posMs = KovaWidgetStore.getCurrentPositionMs(ctx);
        int durSec = KovaWidgetStore.getDurationSec(ctx);
        int repeatMode = KovaWidgetStore.getRepeatMode(ctx);

        if (PANEL_PLAYLISTS.equals(panel)) {
            RemoteViews pv = new RemoteViews(ctx.getPackageName(), R.layout.playlist_section);
            bindPlaylistControls(ctx, pv, KovaTurntableWidgetProvider.class, appWidgetId, !dark);
            mgr.updateAppWidget(appWidgetId, pv);
            return;
        }

        if (size == WidgetSize.COMPACT && PANEL_QUEUE.equals(panel)) {
            RemoteViews qv = new RemoteViews(ctx.getPackageName(), R.layout.queue_section);
            bindQueueControls(ctx, qv, KovaTurntableWidgetProvider.class, appWidgetId, !dark, true);
            mgr.updateAppWidget(appWidgetId, qv);
            return;
        }

        int layoutRes = (size == WidgetSize.LARGE && !PANEL_QUEUE.equals(panel))
            ? R.layout.widget_turntable_large
            : R.layout.widget_turntable;
        RemoteViews views = new RemoteViews(ctx.getPackageName(), layoutRes);

        views.setInt(R.id.widget_root, "setBackgroundResource", dark ? R.drawable.kova_turntable_bg_dark : R.drawable.kova_widget_bg_cream);
        views.setTextViewText(R.id.widget_track_title, title);
        views.setTextViewText(R.id.widget_track_artist, artist);
        views.setTextColor(R.id.widget_track_title, dark ? 0xFFF5F4F0 : 0xFF1F1C18);
        views.setTextColor(R.id.widget_track_artist, dark ? 0xFFA6A5AC : 0xFF6E685C);
        views.setTextColor(R.id.widget_time_elapsed, dark ? 0xFFC5C4CC : 0xFF6E685C);
        views.setTextColor(R.id.widget_time_total, dark ? 0xFFC5C4CC : 0xFF6E685C);
        views.setInt(R.id.widget_btn_prev, "setBackgroundResource", dark ? R.drawable.kova_turntable_ctrl_btn_dark : R.drawable.kova_turntable_ctrl_btn);
        views.setInt(R.id.widget_btn_next, "setBackgroundResource", dark ? R.drawable.kova_turntable_ctrl_btn_dark : R.drawable.kova_turntable_ctrl_btn);
        views.setImageViewResource(R.id.widget_btn_playlists, dark ? R.drawable.kova_ic_playlists : R.drawable.kova_ic_playlists_dark);
        views.setImageViewResource(R.id.widget_btn_queue, dark ? R.drawable.kova_ic_queue : R.drawable.kova_ic_queue_dark);
        views.setImageViewResource(R.id.widget_btn_prev, dark ? R.drawable.kova_ic_prev : R.drawable.kova_ic_prev_dark);
        views.setImageViewResource(R.id.widget_btn_next, dark ? R.drawable.kova_ic_next : R.drawable.kova_ic_next_dark);
        views.setImageViewResource(
            R.id.widget_btn_play_pause,
            playing ? R.drawable.kova_ic_pause : R.drawable.kova_ic_play
        );
        views.setImageViewResource(R.id.widget_btn_repeat, dark ? KovaWidgetStore.getRepeatIconRes(repeatMode) : getRepeatIconDarkRes(repeatMode));

        bindTurntableDisc(ctx, views, playing);
        bindTimelineSeek(ctx, views, posMs, durSec, 700);

        PendingIntent openPi = openLibraryIntent(ctx, 510);
        views.setOnClickPendingIntent(R.id.widget_art_frame, openPi);
        views.setOnClickPendingIntent(R.id.widget_info_box, openPi);
        views.setOnClickPendingIntent(R.id.widget_btn_playlists, panelBroadcastPi(ctx, KovaTurntableWidgetProvider.class, ACTION_OPEN_PLAYLISTS, appWidgetId, 4100));
        views.setOnClickPendingIntent(R.id.widget_btn_queue, toggleQueuePi(ctx, KovaTurntableWidgetProvider.class, appWidgetId));
        views.setOnClickPendingIntent(R.id.widget_btn_prev, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PREV, 501));
        views.setOnClickPendingIntent(R.id.widget_btn_play_pause, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PLAY_PAUSE, 502));
        views.setOnClickPendingIntent(R.id.widget_btn_next, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_NEXT, 503));
        views.setOnClickPendingIntent(R.id.widget_btn_repeat, cycleRepeatIntent(ctx, 504));

        if (layoutRes == R.layout.widget_turntable_large) {
            bindQueueControls(ctx, views, KovaTurntableWidgetProvider.class, appWidgetId, !dark, false);
        }

        mgr.updateAppWidget(appWidgetId, views);
    }

    public static void renderTiles(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        Bundle opts = mgr.getAppWidgetOptions(appWidgetId);
        WidgetSize size = sizeOf(opts, WidgetSize.COMPACT);
        if (size == WidgetSize.MINI_1X2) {
            renderMini1x2(ctx, mgr, appWidgetId);
            return;
        }
        if (size == WidgetSize.SQUARE_2X2) {
            renderSquare2x2(ctx, mgr, appWidgetId);
            return;
        }
        boolean dark = isSystemDarkMode(ctx);
        SharedPreferences prefs = ctx.getSharedPreferences("widgets", Context.MODE_PRIVATE);
        String panel = getPanel(prefs, appWidgetId);
        if (PANEL_PLAYLISTS.equals(panel)) {
            RemoteViews pv = new RemoteViews(ctx.getPackageName(), R.layout.playlist_section);
            bindPlaylistControls(ctx, pv, KovaTilesWidgetProvider.class, appWidgetId, !dark);
            mgr.updateAppWidget(appWidgetId, pv);
            return;
        }
        if (PANEL_QUEUE.equals(panel)) {
            RemoteViews qv = new RemoteViews(ctx.getPackageName(), R.layout.queue_section);
            bindQueueControls(ctx, qv, KovaTilesWidgetProvider.class, appWidgetId, !dark, true);
            mgr.updateAppWidget(appWidgetId, qv);
            return;
        }

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_tiles);
        boolean playing = KovaWidgetStore.isPlaying(ctx);
        String title = KovaWidgetStore.getTitle(ctx);
        String artist = KovaWidgetStore.getArtist(ctx);
        long posMs = KovaWidgetStore.getCurrentPositionMs(ctx);
        int durSec = KovaWidgetStore.getDurationSec(ctx);
        int repeatMode = KovaWidgetStore.getRepeatMode(ctx);

        views.setInt(R.id.widget_root, "setBackgroundResource", dark ? R.drawable.kova_tiles_shell_bg : R.drawable.kova_tiles_shell_bg_light);
        views.setInt(R.id.widget_dock_row, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_bg : R.drawable.kova_tiles_dock_bg_light);
        views.setTextViewText(R.id.widget_track_title, title);
        views.setTextViewText(R.id.widget_track_artist, artist);
        views.setTextColor(R.id.widget_time_elapsed, dark ? 0xFFDAD8E5 : 0xFF5D574C);
        views.setTextColor(R.id.widget_time_total, dark ? 0xFFDAD8E5 : 0xFF5D574C);
        views.setInt(R.id.widget_btn_playlists, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setInt(R.id.widget_btn_queue, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setInt(R.id.widget_btn_prev, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setInt(R.id.widget_btn_next, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setInt(R.id.widget_btn_repeat, "setBackgroundResource", dark ? R.drawable.kova_tiles_dock_btn : R.drawable.kova_tiles_dock_btn_light);
        views.setImageViewResource(R.id.widget_btn_playlists, dark ? R.drawable.kova_ic_playlists : R.drawable.kova_ic_playlists_dark);
        views.setImageViewResource(R.id.widget_btn_queue, dark ? R.drawable.kova_ic_queue : R.drawable.kova_ic_queue_dark);
        views.setImageViewResource(R.id.widget_btn_prev, dark ? R.drawable.kova_ic_prev : R.drawable.kova_ic_prev_dark);
        views.setImageViewResource(R.id.widget_btn_next, dark ? R.drawable.kova_ic_next : R.drawable.kova_ic_next_dark);
        views.setViewVisibility(R.id.widget_eq_flipper, View.VISIBLE);
        views.setViewVisibility(R.id.widget_eq_paused, playing ? View.GONE : View.VISIBLE);
        views.setImageViewResource(
            R.id.widget_btn_play_pause,
            playing ? R.drawable.kova_ic_pause_espresso : R.drawable.kova_ic_play_espresso
        );
        views.setImageViewResource(R.id.widget_btn_repeat, dark ? KovaWidgetStore.getRepeatIconRes(repeatMode) : getRepeatIconDarkRes(repeatMode));

        int estW = opts != null ? opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 280) : 280;
        int estH = opts != null ? opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 200) : 200;
        int tileW = Math.max(84, (estW - 28) / 2);
        int tileH = Math.max(64, (estH - 96) / 2);

        Bitmap art = KovaMediaPlaybackService.getCachedArtworkForCurrent(ctx);
        Bitmap roundedArt = art != null ? createProportionalRoundedCover(art, tileW, tileH, 0.22f) : null;
        if (roundedArt != null) {
            views.setImageViewBitmap(R.id.widget_art_img, roundedArt);
        } else {
            views.setImageViewResource(
                R.id.widget_art_img,
                dark ? R.drawable.kova_widget_art_rounded_fallback_dark : R.drawable.kova_widget_art_rounded_fallback_light
            );
        }

        bindTimelineSeek(ctx, views, posMs, durSec, 800);

        PendingIntent openPi = openLibraryIntent(ctx, 610);
        views.setOnClickPendingIntent(R.id.widget_art_frame, openPi);
        views.setOnClickPendingIntent(R.id.widget_info_box, openPi);
        views.setOnClickPendingIntent(R.id.widget_eq_tile, cycleRepeatIntent(ctx, 605));
        views.setOnClickPendingIntent(R.id.widget_btn_playlists, panelBroadcastPi(ctx, KovaTilesWidgetProvider.class, ACTION_OPEN_PLAYLISTS, appWidgetId, 4100));
        views.setOnClickPendingIntent(R.id.widget_btn_queue, toggleQueuePi(ctx, KovaTilesWidgetProvider.class, appWidgetId));
        views.setOnClickPendingIntent(R.id.widget_btn_prev, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PREV, 601));
        views.setOnClickPendingIntent(R.id.widget_btn_play_pause, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_PLAY_PAUSE, 602));
        views.setOnClickPendingIntent(R.id.widget_btn_next, serviceActionIntent(ctx, KovaMediaPlaybackService.ACTION_WIDGET_NEXT, 603));
        views.setOnClickPendingIntent(R.id.widget_btn_repeat, cycleRepeatIntent(ctx, 604));

        mgr.updateAppWidget(appWidgetId, views);
    }
}
`,
);

// 4d. Variant A Provider: KOVA Turntable
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaTurntableWidgetProvider.java'),
  `package com.xeno.kova;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class KovaTurntableWidgetProvider extends AppWidgetProvider {
    public static void renderWidget(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        KovaWidgetHelper.renderTurntable(ctx, mgr, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (KovaWidgetHelper.handleWidgetBroadcast(context, intent)) return;
        super.onReceive(context, intent);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        renderWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderWidget(context, appWidgetManager, id);
        }
    }
}
`,
);

// 4e-pre. Variant B Provider: KOVA Tiles
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaTilesWidgetProvider.java'),
  `package com.xeno.kova;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class KovaTilesWidgetProvider extends AppWidgetProvider {
    public static void renderWidget(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        KovaWidgetHelper.renderTiles(ctx, mgr, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (KovaWidgetHelper.handleWidgetBroadcast(context, intent)) return;
        super.onReceive(context, intent);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        renderWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderWidget(context, appWidgetManager, id);
        }
    }
}
`,
);

// 4e-mini. Variant C Provider: KOVA Mini (1x2)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaMiniBarWidgetProvider.java'),
  `package com.xeno.kova;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class KovaMiniBarWidgetProvider extends AppWidgetProvider {
    public static void renderWidget(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        KovaWidgetHelper.renderMini1x2(ctx, mgr, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (KovaWidgetHelper.handleWidgetBroadcast(context, intent)) return;
        super.onReceive(context, intent);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        renderWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderWidget(context, appWidgetManager, id);
        }
    }
}
`,
);

// 4e-square. Variant D Provider: KOVA Square (2x2)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaSquareWidgetProvider.java'),
  `package com.xeno.kova;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class KovaSquareWidgetProvider extends AppWidgetProvider {
    public static void renderWidget(Context ctx, AppWidgetManager mgr, int appWidgetId) {
        KovaWidgetHelper.renderSquare2x2(ctx, mgr, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (KovaWidgetHelper.handleWidgetBroadcast(context, intent)) return;
        super.onReceive(context, intent);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        renderWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderWidget(context, appWidgetManager, id);
        }
    }
}
`,
);

// 4e. Real Android Foreground Media Service (WebView continuity + headless MediaPlayer + prepare/buffer watchdogs + fast HTTP/Audius/yt-dlp resolver + handoff)
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaMediaPlaybackService.java'),
  `package com.xeno.kova;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Base64;
import android.util.LruCache;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import org.json.JSONArray;
import org.json.JSONObject;

public class KovaMediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "kova_media_playback_channel";
    public static final int NOTIFICATION_ID = 4109;
    public static final String ACTION_UPDATE = "com.xeno.kova.ACTION_BG_UPDATE";
    public static final String ACTION_PLAY = "com.xeno.kova.ACTION_MEDIA_PLAY";
    public static final String ACTION_PAUSE = "com.xeno.kova.ACTION_MEDIA_PAUSE";
    public static final String ACTION_PLAY_PAUSE = "com.xeno.kova.ACTION_MEDIA_PLAY_PAUSE";
    public static final String ACTION_NEXT = "com.xeno.kova.ACTION_MEDIA_NEXT";
    public static final String ACTION_PREV = "com.xeno.kova.ACTION_MEDIA_PREV";
    public static final String ACTION_STOP = "com.xeno.kova.ACTION_BG_STOP";
    public static final String ACTION_STOP_HEADLESS = "com.xeno.kova.ACTION_STOP_HEADLESS";
    public static final String ACTION_HANDOFF_PLAY = "com.xeno.kova.ACTION_HANDOFF_PLAY";
    public static final String ACTION_WIDGET_PLAY_PAUSE = "com.xeno.kova.ACTION_WIDGET_PLAY_PAUSE";
    public static final String ACTION_WIDGET_NEXT = "com.xeno.kova.ACTION_WIDGET_NEXT";
    public static final String ACTION_WIDGET_PREV = "com.xeno.kova.ACTION_WIDGET_PREV";
    public static final String ACTION_WIDGET_PLAY_INDEX = "com.xeno.kova.ACTION_WIDGET_PLAY_INDEX";
    public static final String ACTION_WIDGET_CYCLE_PLAYLIST = "com.xeno.kova.ACTION_WIDGET_CYCLE_PLAYLIST";
    public static final String ACTION_WIDGET_SELECT_PLAYLIST = "com.xeno.kova.ACTION_WIDGET_SELECT_PLAYLIST";
    public static final String ACTION_WIDGET_SEEK_TO = "com.xeno.kova.ACTION_WIDGET_SEEK_TO";
    public static final String ACTION_SET_REPEAT = "com.xeno.kova.ACTION_SET_REPEAT";
    public static final String ACTION_CYCLE_REPEAT = "com.xeno.kova.ACTION_CYCLE_REPEAT";
    public static final String ACTION_PLAY_NATIVE_STREAM = "com.xeno.kova.ACTION_PLAY_NATIVE_STREAM";
    public static final String CUSTOM_ACTION_CYCLE_REPEAT = "com.xeno.kova.CUSTOM_CYCLE_REPEAT";
    public static final String CUSTOM_ACTION_STOP = "com.xeno.kova.CUSTOM_STOP";
    private static final int ARTWORK_MAX_BYTES = 2 * 1024 * 1024;
    private static final int ARTWORK_MAX_EDGE_PX = 512;
    private static final LruCache<String, Bitmap> ARTWORK_CACHE = new LruCache<>(10);
    private volatile String pendingArtworkUrl = "";
    private volatile String lastNotifTitle = "KOVA Studio Audio";
    private volatile String lastNotifArtist = "";
    private volatile boolean lastNotifOngoing = false;
    private volatile boolean notifPosted = false;
    private static final String DEFAULT_API_HOST = "${allowedApiHost}";
    private static final long WIDGET_TOGGLE_DEBOUNCE_MS = 600L;
    private static final long DEFAULT_STREAM_CACHE_TTL_MS = 15L * 60L * 1000L;

    private static final class CachedStream {
        final String url;
        final long expiresAtMs;
        CachedStream(String url, long expiresAtMs) {
            this.url = url;
            this.expiresAtMs = expiresAtMs;
        }
    }
    private static final class ResolveResult {
        final String url;
        final String youtubeVideoId;
        final boolean fromYtDlp;
        final boolean fromOffline;
        ResolveResult(String url, String youtubeVideoId, boolean fromYtDlp, boolean fromOffline) {
            this.url = url;
            this.youtubeVideoId = youtubeVideoId != null ? youtubeVideoId : "";
            this.fromYtDlp = fromYtDlp;
            this.fromOffline = fromOffline;
        }
    }
    private static final long HOST_COOLDOWN_429_MS = 120_000L;
    private static final long HOST_COOLDOWN_429_MIN_MS = 30_000L;
    private static final long HOST_COOLDOWN_429_MAX_MS = 10L * 60L * 1000L;
    private static final long HOST_COOLDOWN_5XX_MS = 30_000L;
    private static final long HOST_COOLDOWN_LOG_INTERVAL_MS = 15_000L;
    private static final long JIOSAAVN_HIT_CACHE_TTL_MS = 15L * 60L * 1000L;
    private static final long JIOSAAVN_MISS_CACHE_TTL_MS = 2L * 60L * 1000L;
    private static final int JIOSAAVN_CACHE_MAX = 128;
    private static final class CachedJioSaavn {
        final String json;
        final long expiresAtMs;
        CachedJioSaavn(String json, long expiresAtMs) {
            this.json = json;
            this.expiresAtMs = expiresAtMs;
        }
    }
    private static volatile KovaMediaPlaybackService activeInstance = null;
    private static final ConcurrentHashMap<String, CachedStream> STREAM_URL_CACHE = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, Long> HOST_COOLDOWN_UNTIL_MS = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, Long> HOST_COOLDOWN_LAST_LOG_MS = new ConcurrentHashMap<>();
    private static final Object JIOSAAVN_CACHE_LOCK = new Object();
    private static final LinkedHashMap<String, CachedJioSaavn> JIOSAAVN_DIRECT_CACHE = new LinkedHashMap<String, CachedJioSaavn>(32, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, CachedJioSaavn> eldest) {
            return size() > JIOSAAVN_CACHE_MAX;
        }
    };
    private static final ConcurrentHashMap<String, Object> JIOSAAVN_IN_FLIGHT = new ConcurrentHashMap<>();
    private static final Set<String> PREFETCH_IN_FLIGHT = ConcurrentHashMap.newKeySet();
    private static final AtomicLong PREFETCH_GEN = new AtomicLong(0L);
    private static final ExecutorService PREFETCH_EXEC = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "kova-stream-prefetch");
        t.setDaemon(true);
        return t;
    });

    private static boolean isHostCoolingDown(String host) {
        if (host == null || host.isEmpty()) return false;
        Long until = HOST_COOLDOWN_UNTIL_MS.get(host);
        if (until == null) return false;
        long now = SystemClock.elapsedRealtime();
        if (now >= until.longValue()) {
            HOST_COOLDOWN_UNTIL_MS.remove(host, until);
            return false;
        }
        return true;
    }

    private static long getHostCooldownRemainingMs(String host) {
        if (host == null || host.isEmpty()) return 0L;
        Long until = HOST_COOLDOWN_UNTIL_MS.get(host);
        if (until == null) return 0L;
        long rem = until.longValue() - SystemClock.elapsedRealtime();
        if (rem <= 0L) {
            HOST_COOLDOWN_UNTIL_MS.remove(host, until);
            return 0L;
        }
        return rem;
    }

    private static boolean shouldLogCooldownSkip(String host) {
        long now = SystemClock.elapsedRealtime();
        Long last = HOST_COOLDOWN_LAST_LOG_MS.get(host);
        if (last == null || (now - last.longValue()) >= HOST_COOLDOWN_LOG_INTERVAL_MS) {
            HOST_COOLDOWN_LAST_LOG_MS.put(host, now);
            return true;
        }
        return false;
    }

    private static long parseRetryAfterMs(String retryAfterHeader) {
        if (retryAfterHeader == null) return HOST_COOLDOWN_429_MS;
        String trimmed = retryAfterHeader.trim();
        if (trimmed.isEmpty()) return HOST_COOLDOWN_429_MS;
        try {
            long sec = Long.parseLong(trimmed);
            if (sec > 0L) {
                long ms = sec * 1000L;
                if (ms < HOST_COOLDOWN_429_MIN_MS) return HOST_COOLDOWN_429_MIN_MS;
                if (ms > HOST_COOLDOWN_429_MAX_MS) return HOST_COOLDOWN_429_MAX_MS;
                return ms;
            }
        } catch (Throwable ignored) {}
        return HOST_COOLDOWN_429_MS;
    }

    private static long recordHostHttpFailure(String host, int code, String retryAfterHeader) {
        if (host == null || host.isEmpty()) return 0L;
        long durationMs = 0L;
        if (code == 429) {
            durationMs = parseRetryAfterMs(retryAfterHeader);
        } else if (code >= 500 && code < 600) {
            durationMs = HOST_COOLDOWN_5XX_MS;
        }
        if (durationMs > 0L) {
            HOST_COOLDOWN_UNTIL_MS.put(host, SystemClock.elapsedRealtime() + durationMs);
        }
        return durationMs;
    }

    private static JSONObject getCachedJioSaavn(String cacheKey) {
        if (cacheKey == null || cacheKey.isEmpty()) return null;
        CachedJioSaavn entry;
        synchronized (JIOSAAVN_CACHE_LOCK) {
            entry = JIOSAAVN_DIRECT_CACHE.get(cacheKey);
            if (entry != null && SystemClock.elapsedRealtime() >= entry.expiresAtMs) {
                JIOSAAVN_DIRECT_CACHE.remove(cacheKey);
                return null;
            }
        }
        if (entry == null) return null;
        try {
            return new JSONObject(entry.json);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static void putCachedJioSaavn(String cacheKey, JSONObject value, long ttlMs) {
        if (cacheKey == null || cacheKey.isEmpty() || value == null || ttlMs <= 0L) return;
        String serialized = value.toString();
        long expiresAt = SystemClock.elapsedRealtime() + ttlMs;
        synchronized (JIOSAAVN_CACHE_LOCK) {
            JIOSAAVN_DIRECT_CACHE.put(cacheKey, new CachedJioSaavn(serialized, expiresAt));
        }
    }

    public static void cancelPendingForForegroundResume() {
        KovaMediaPlaybackService inst = activeInstance;
        if (inst != null) {
            synchronized (inst.playerLock) {
                inst.activeRequestSeq += 1;
                inst.prepareGen.incrementAndGet();
            }
        }
        KovaYtDlpEngine.cancelActiveResolve("svc");
    }

    public static boolean isHeadlessRunning() {
        KovaMediaPlaybackService inst = activeInstance;
        return inst != null && (inst.headlessActive || inst.headlessPreparing || inst.hasActiveBackend());
    }

    private static boolean isHlsStreamUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        String low = rawUrl.toLowerCase(Locale.ROOT);
        return low.contains(".m3u8") || low.contains("/manifest/hls");
    }

    private final Object playerLock = new Object();
    private final ExecutorService bgExec = Executors.newCachedThreadPool();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicInteger prepareGen = new AtomicInteger(0);
    private Runnable prepareWatchdogRunnable;
    private Runnable bufferingWatchdogRunnable;
    private Runnable progressTickRunnable;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private MediaSession mediaSession;
    private MediaPlayer headlessPlayer;
    private ExoPlayer headlessExoPlayer;
    private Player.Listener activeExoListener;
    private volatile long lastKnownExoPosMs = 0L;
    private volatile long lastKnownExoDurMs = 0L;
    private volatile boolean isPlayingState = false;
    private volatile boolean headlessActive = false;
    private volatile boolean headlessPreparing = false;
    private volatile boolean headlessPrepared = false;
    private volatile boolean pendingPauseWhilePreparing = false;
    private volatile int consecutiveErrors = 0;
    private volatile int repeatsDoneForCurrent = 0;
    private volatile int activeRequestSeq = 0;
    private volatile int lastPrepareReqSeq = -1;
    private volatile int lastPrepareCountForReq = 0;
    private volatile long lastWidgetToggleAtMs = 0L;
    private volatile String activeTraceId = "";
    private volatile String playerState = "IDLE";
    private volatile String activeHeadlessTrackId = "";
    private volatile String activeNativeStreamTrackId = "";
    private volatile long activeNativeStreamStartedAtMs = 0L;
    private volatile long activeHandoffStartedAtMs = 0L;

    private boolean hasActiveBackend() {
        synchronized (playerLock) {
            return headlessPlayer != null || headlessExoPlayer != null;
        }
    }

    private void runOnMain(Runnable task) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
        } else {
            mainHandler.post(task);
        }
    }

    private boolean isBackendPlaying() {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null) {
            try { return mp.isPlaying(); } catch (Exception ignored) { return false; }
        }
        if (exo != null) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                try { return exo.isPlaying(); } catch (Exception ignored) { return false; }
            }
            return isPlayingState;
        }
        return false;
    }

    private long getBackendPositionMs() {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null && headlessPrepared) {
            try { return Math.max(0L, mp.getCurrentPosition()); } catch (Exception ignored) { return 0L; }
        }
        if (exo != null && headlessPrepared) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                try {
                    long cur = Math.max(0L, exo.getCurrentPosition());
                    lastKnownExoPosMs = cur;
                    return cur;
                } catch (Exception ignored) {}
            }
            return Math.max(0L, lastKnownExoPosMs);
        }
        return 0L;
    }

    private long getBackendDurationMs() {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null && headlessPrepared) {
            try {
                int d = mp.getDuration();
                return d > 0 ? d : 0L;
            } catch (Exception ignored) { return 0L; }
        }
        if (exo != null && headlessPrepared) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                try {
                    long d = exo.getDuration();
                    if (d != C.TIME_UNSET && d > 0L) {
                        lastKnownExoDurMs = d;
                        return d;
                    }
                } catch (Exception ignored) {}
            }
            return Math.max(0L, lastKnownExoDurMs);
        }
        return 0L;
    }

    private void pauseBackend() {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null) {
            try { if (mp.isPlaying()) mp.pause(); } catch (Exception ignored) {}
        }
        if (exo != null) {
            runOnMain(() -> {
                try {
                    if (exo == headlessExoPlayer) exo.pause();
                } catch (Exception ignored) {}
            });
        }
    }

    private void startBackend() throws Exception {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null) {
            mp.start();
        } else if (exo != null) {
            runOnMain(() -> {
                try {
                    if (exo == headlessExoPlayer) exo.play();
                } catch (Exception ignored) {}
            });
        }
    }

    private void seekBackend(final long clampedMs) {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null) {
            try { mp.seekTo((int) clampedMs); } catch (Exception ignored) {}
        } else if (exo != null) {
            lastKnownExoPosMs = clampedMs;
            runOnMain(() -> {
                try {
                    if (exo == headlessExoPlayer) exo.seekTo(clampedMs);
                } catch (Exception ignored) {}
            });
        }
    }

    private void setBackendVolume(final float vol) {
        final MediaPlayer mp;
        final ExoPlayer exo;
        synchronized (playerLock) {
            mp = headlessPlayer;
            exo = headlessExoPlayer;
        }
        if (mp != null) {
            try { mp.setVolume(vol, vol); } catch (Exception ignored) {}
        } else if (exo != null) {
            runOnMain(() -> {
                try {
                    if (exo == headlessExoPlayer) exo.setVolume(vol);
                } catch (Exception ignored) {}
            });
        }
    }

    private String nextTraceId(String prefix) {
        return prefix + "_" + System.currentTimeMillis() + "_" + (activeRequestSeq + 1);
    }

    private void transitionPlayerState(String traceId, String trackId, String nextState, String reason) {
        String prev = playerState;
        playerState = nextState;
        boolean playingToError = "PLAYING".equals(prev) && "ERROR".equals(nextState);
        KovaBetaLogger.logWithTrace(
            getApplicationContext(),
            playingToError ? "ANOMALY" : "INFO",
            "SVC_STATE",
            playingToError ? "playing_to_error" : "player_state",
            "state=" + prev + "->" + nextState + " trackId=" + (trackId != null ? trackId : "") + " reason=" + reason,
            traceId,
            null,
            false
        );
    }

    private static long parseStreamExpiryMs(String url) {
        long fallback = System.currentTimeMillis() + DEFAULT_STREAM_CACHE_TTL_MS;
        if (url == null || url.isEmpty()) return fallback;
        try {
            Uri uri = Uri.parse(url);
            String exp = uri.getQueryParameter("expire");
            if (exp != null && !exp.isEmpty()) {
                long sec = Long.parseLong(exp);
                if (sec > 1_000_000_000L) {
                    return (sec * 1000L) - 30_000L;
                }
            }
        } catch (Throwable ignored) {}
        return fallback;
    }

    private static String getCachedStreamUrl(String cacheKey) {
        if (cacheKey == null || cacheKey.isEmpty()) return null;
        CachedStream entry = STREAM_URL_CACHE.get(cacheKey);
        if (entry == null) return null;
        if (System.currentTimeMillis() >= entry.expiresAtMs || KovaWidgetStore.isKnownPreviewUrl(entry.url)) {
            STREAM_URL_CACHE.remove(cacheKey);
            return null;
        }
        return entry.url;
    }

    private static void putCachedStreamUrl(String cacheKey, String url) {
        if (cacheKey == null || cacheKey.isEmpty() || url == null || !url.startsWith("https://")) return;
        if (KovaWidgetStore.isKnownPreviewUrl(url)) return;
        STREAM_URL_CACHE.put(cacheKey, new CachedStream(url, parseStreamExpiryMs(url)));
    }

    private volatile boolean pausedByTransientFocus = false;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            if (headlessActive && hasActiveBackend()) {
                boolean wasPlaying = isPlayingState || headlessPreparing;
                if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT && wasPlaying) {
                    pausedByTransientFocus = true;
                } else {
                    pausedByTransientFocus = false;
                }
                if (headlessPrepared) {
                    pauseBackend();
                } else {
                    pendingPauseWhilePreparing = true;
                }
                isPlayingState = false;
                stopProgressTick();
                releaseLocks();
                KovaWidgetStore.updateState(getApplicationContext(), false, KovaWidgetStore.getCurrentIndex(getApplicationContext()), null, null);
                promoteForeground(KovaWidgetStore.getTitle(getApplicationContext()), KovaWidgetStore.getArtist(getApplicationContext()), false);
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
            if (headlessActive && hasActiveBackend() && headlessPrepared) {
                setBackendVolume(1.0f);
                if (pausedByTransientFocus) {
                    pausedByTransientFocus = false;
                    try {
                        startBackend();
                        isPlayingState = true;
                        KovaWidgetStore.setPlayIntent(getApplicationContext(), true);
                        acquireLocks();
                        int curIdx = KovaWidgetStore.getCurrentIndex(getApplicationContext());
                        String curTitle = KovaWidgetStore.getTitle(getApplicationContext());
                        String curArtist = KovaWidgetStore.getArtist(getApplicationContext());
                        KovaWidgetStore.updateState(getApplicationContext(), true, curIdx, null, null);
                        promoteForeground(curTitle, curArtist, true);
                        String curTid = (activeHeadlessTrackId != null && !activeHeadlessTrackId.isEmpty())
                            ? activeHeadlessTrackId
                            : KovaWidgetStore.getCurrentTrackId(getApplicationContext());
                        startProgressTick(activeRequestSeq, prepareGen.get(), curTid, curTitle, curArtist);
                    } catch (Exception ignored) {}
                }
            } else if (pausedByTransientFocus && headlessPreparing) {
                pausedByTransientFocus = false;
                pendingPauseWhilePreparing = false;
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            if (headlessActive && hasActiveBackend() && headlessPrepared) {
                setBackendVolume(0.25f);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        activeInstance = this;
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        ensureChannel();
        initMediaSession();
    }

    public static String captureResumeSnapshot(Context ctx) {
        KovaMediaPlaybackService svc = activeInstance;
        if (svc != null) {
            String liveTid = (svc.activeHeadlessTrackId != null && !svc.activeHeadlessTrackId.isEmpty())
                ? svc.activeHeadlessTrackId
                : KovaWidgetStore.getCurrentTrackId(ctx);
            boolean livePlayIntent = svc.isPlayingState
                || ((svc.headlessPreparing || (svc.hasActiveBackend() && !svc.headlessPrepared))
                    && !svc.pendingPauseWhilePreparing);
            long livePosMs = KovaWidgetStore.getCurrentPositionMs(ctx);
            if (svc.hasActiveBackend() && svc.headlessPrepared) {
                long cur = svc.getBackendPositionMs();
                if (cur > 0L) livePosMs = cur;
            }
            if (liveTid != null && !liveTid.isEmpty()) {
                KovaWidgetStore.updateStreamContext(ctx, liveTid, null, null, "", livePosMs);
            }
            KovaWidgetStore.setPlayIntent(ctx, livePlayIntent);
            String raw = KovaWidgetStore.getSyncSnapshotJson(ctx);
            try {
                JSONObject obj = new JSONObject(raw);
                obj.put("playIntent", livePlayIntent);
                obj.put("isPlaying", svc.isPlayingState || livePlayIntent);
                obj.put("positionMs", livePosMs);
                obj.put("positionSec", livePosMs / 1000.0);
                obj.put("headlessActive", false);
                obj.put("stoppedOnResume", true);
                obj.put("updatedAt", System.currentTimeMillis());
                return obj.toString();
            } catch (Exception ignored) {
                return raw;
            }
        }
        String raw = KovaWidgetStore.getSyncSnapshotJson(ctx);
        try {
            JSONObject obj = new JSONObject(raw);
            boolean storedPlay = obj.optBoolean("isPlaying", false);
            boolean storedIntent = obj.optBoolean("playIntent", storedPlay);
            obj.put("playIntent", storedIntent);
            obj.put("headlessActive", false);
            obj.put("stoppedOnResume", true);
            return obj.toString();
        } catch (Exception ignored) {
            return raw;
        }
    }

    public static void prefetchStreamForTrack(
        final Context ctx,
        final String trackId,
        final String title,
        final String artist,
        final String directUrl,
        final int expectedDurSec,
        final String youtubeVideoId
    ) {
        if (ctx == null) return;
        final Context app = ctx.getApplicationContext();
        final String safeTitle = title != null ? title.trim() : "";
        final String safeArtist = artist != null ? artist.trim() : "";
        final String safeTrackId = trackId != null ? trackId.trim() : "";
        if (safeTrackId.isEmpty() && safeTitle.isEmpty()) return;
        final String cacheKey = !safeTrackId.isEmpty()
            ? ("id:" + safeTrackId)
            : ("q:" + (safeTitle + "|" + safeArtist).toLowerCase(Locale.ROOT).trim());
        String cleanDirect = unwrapDirectCdnUrl(directUrl);
        if (cleanDirect.startsWith("https://") && !cleanDirect.contains("/api/ytdlp-audio")) {
            putCachedStreamUrl(cacheKey, cleanDirect);
            return;
        }
        if (getCachedStreamUrl(cacheKey) != null) return;
        if (KovaWidgetStore.isHeadlessActive(app)) return;
        if (!PREFETCH_IN_FLIGHT.add(cacheKey)) return;
        final long myGen = PREFETCH_GEN.incrementAndGet();
        PREFETCH_EXEC.execute(() -> {
            try {
                if (myGen != PREFETCH_GEN.get()) return;
                if (getCachedStreamUrl(cacheKey) != null || KovaWidgetStore.isHeadlessActive(app)) return;
                if (!safeTrackId.isEmpty() && KovaYtDlpEngine.findCachedAudio(app, safeTrackId) != null) return;
                String traceId = "pf_" + System.currentTimeMillis();
                String cleanTitle = KovaYtDlpEngine.cleanTrackTitleForSearch(safeTitle);
                if (cleanTitle.isEmpty()) cleanTitle = safeTitle;
                String cleanQuery = (cleanTitle + " " + safeArtist).trim();
                // Fast phone-IP JioSaavn 320K check BEFORE Worker or slow Python yt-dlp
                if (!cleanTitle.isEmpty()) {
                    try {
                        JSONObject jioObj = resolveDirectJioSaavnJson(app, cleanTitle, safeArtist, expectedDurSec, "original");
                        if (myGen != PREFETCH_GEN.get()) return;
                        if (jioObj != null && jioObj.optBoolean("ok", false)) {
                            String jioUrl = unwrapDirectCdnUrl(jioObj.optString("url", ""));
                            if (jioUrl.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(jioUrl)) {
                                putCachedStreamUrl(cacheKey, jioUrl);
                                KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", "prefetch_jiosaavn_hit", "Prefetched JioSaavn 320K trackId=" + safeTrackId + " host=" + KovaYtDlpEngine.extractUrlHostSafe(jioUrl), traceId, null, false);
                                return;
                            }
                        }
                    } catch (Throwable ignored) {}
                }
                if (myGen != PREFETCH_GEN.get()) return;
                String resolvedYtVid = isValidYoutubeVideoId(youtubeVideoId) ? youtubeVideoId.trim() : "";
                if (!cleanQuery.isEmpty()) {
                    try {
                        String tEnc = URLEncoder.encode(cleanTitle.isEmpty() ? cleanQuery : cleanTitle, "UTF-8");
                        String aEnc = URLEncoder.encode(safeArtist, "UTF-8");
                        String apiUrl = "https://" + DEFAULT_API_HOST + "/api/full-audio?title=" + tEnc + "&artist=" + aEnc
                            + (expectedDurSec > 20 ? "&duration=" + expectedDurSec : "");
                        String body = httpGetStringStatic(apiUrl, 5500, "prefetch_tier1", traceId, app);
                        if (myGen != PREFETCH_GEN.get()) return;
                        if (body != null && !body.isEmpty()) {
                            JSONObject obj = new JSONObject(body);
                            String tier1Vid = extractFirstYoutubeVideoId(obj);
                            if (resolvedYtVid.isEmpty() && !tier1Vid.isEmpty()) {
                                resolvedYtVid = tier1Vid;
                            }
                            JSONArray candidates = obj.optJSONArray("directAudioCandidates");
                            if (candidates != null && candidates.length() > 0) {
                                for (int ci = 0; ci < candidates.length(); ci++) {
                                    JSONObject first = candidates.optJSONObject(ci);
                                    String u = first != null ? first.optString("url", "") : candidates.optString(ci, "");
                                    u = unwrapDirectCdnUrl(u);
                                    if (u.startsWith("https://")) {
                                        putCachedStreamUrl(cacheKey, u);
                                        KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", "prefetch_tier1_hit", "Prefetched direct URL trackId=" + safeTrackId + " host=" + KovaYtDlpEngine.extractUrlHostSafe(u), traceId, null, false);
                                        return;
                                    }
                                }
                            }
                            String single = unwrapDirectCdnUrl(obj.optString("directAudioUrl", ""));
                            if (single.startsWith("https://")) {
                                putCachedStreamUrl(cacheKey, single);
                                KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", "prefetch_tier1_single", "Prefetched direct URL trackId=" + safeTrackId + " host=" + KovaYtDlpEngine.extractUrlHostSafe(single), traceId, null, false);
                                return;
                            }
                        }
                    } catch (Exception ignored) {}
                }
                if (myGen != PREFETCH_GEN.get() || KovaWidgetStore.isHeadlessActive(app)) return;
                // Only prefetch via on-device yt-dlp when we already have a verified videoId or search envelope.
                final String targetVid = resolvedYtVid.isEmpty() ? null : resolvedYtVid;
                final String pfReqId = "pf_" + System.currentTimeMillis();
                String ytdlpQuery = cleanQuery;
                try {
                    JSONObject envelope = new JSONObject();
                    envelope.put("title", cleanTitle);
                    envelope.put("artist", safeArtist);
                    envelope.put("durationSec", expectedDurSec);
                    envelope.put("t", cleanTitle);
                    envelope.put("a", safeArtist);
                    envelope.put("d", expectedDurSec);
                    envelope.put("q", cleanQuery);
                    ytdlpQuery = "kova_q::" + envelope.toString();
                } catch (Exception ignored) {}
                String ytdlpUrl = KovaYtDlpEngine.resolveDirectStreamUrl(app, targetVid, ytdlpQuery, traceId, "pf", pfReqId);
                if (ytdlpUrl != null && ytdlpUrl.startsWith("https://")) {
                    putCachedStreamUrl(cacheKey, ytdlpUrl);
                    KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", "prefetch_ytdlp_hit", "Prefetched yt-dlp URL trackId=" + safeTrackId + " videoId=" + (targetVid != null ? targetVid : "SEARCH") + " host=" + KovaYtDlpEngine.extractUrlHostSafe(ytdlpUrl), traceId, null, false);
                }
            } catch (Throwable ignored) {
            } finally {
                PREFETCH_IN_FLIGHT.remove(cacheKey);
            }
        });
    }

    private static String httpGetStringStatic(String urlStr, int timeoutMs, String stage, String traceId, Context app) {
        HttpURLConnection conn = null;
        try {
            URL u = new URL(urlStr);
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.ROOT) : "";
            if (isHostCoolingDown(host)) {
                if (app != null && shouldLogCooldownSkip(host)) {
                    KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", stage + "_cooldown", stage + " skipped host=" + host + " remMs=" + getHostCooldownRemainingMs(host), traceId, null, false);
                }
                return null;
            }
            conn = (HttpURLConnection) u.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "KOVA-Android/1.0");
            int code = conn.getResponseCode();
            if (code >= 200 && code < 300) {
                BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                br.close();
                return sb.toString();
            } else {
                long cdMs = recordHostHttpFailure(host, code, conn.getHeaderField("Retry-After"));
                if (app != null && cdMs > 0L) {
                    KovaBetaLogger.logWithTrace(app, "WARN", "PREFETCH", stage + "_http", stage + " http=" + code + " cooldownMs=" + cdMs, traceId, null, false);
                }
            }
        } catch (Throwable err) {
            if (app != null) {
                KovaBetaLogger.logWithTrace(app, "INFO", "PREFETCH", stage + "_err", stage + " err=" + err.getClass().getSimpleName(), traceId, null, false);
            }
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Throwable ignored) {}
            }
        }
        return null;
    }

    private void cancelHeadlessWatchdogs() {
        final Runnable prep;
        final Runnable buf;
        synchronized (playerLock) {
            prep = prepareWatchdogRunnable;
            buf = bufferingWatchdogRunnable;
            prepareWatchdogRunnable = null;
            bufferingWatchdogRunnable = null;
        }
        if (prep != null) mainHandler.removeCallbacks(prep);
        if (buf != null) mainHandler.removeCallbacks(buf);
    }

    private void stopProgressTick() {
        final Runnable tick;
        synchronized (playerLock) {
            tick = progressTickRunnable;
            progressTickRunnable = null;
        }
        if (tick != null) mainHandler.removeCallbacks(tick);
    }

    private void startProgressTick(final int reqSeq, final int myPrepareGen, final String trackId, final String title, final String artist) {
        stopProgressTick();
        final int[] tickCount = new int[] { 0 };
        final Runnable tick = new Runnable() {
            @Override
            public void run() {
                if (reqSeq != activeRequestSeq || myPrepareGen != prepareGen.get() || !headlessActive || !headlessPrepared || !isPlayingState || !hasActiveBackend()) return;
                if (isBackendPlaying()) {
                    long pos = getBackendPositionMs();
                    MainActivity.setLastActivePositionFromService(pos);
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    boolean screenOn = pm == null || pm.isInteractive();
                    int durSec = KovaWidgetStore.getDurationSec(getApplicationContext());
                    if (durSec <= 0) {
                        long rawDurMs = getBackendDurationMs();
                        if (rawDurMs > 0L) durSec = (int) Math.round(rawDurMs / 1000.0);
                    }
                    if (screenOn) {
                        KovaWidgetHelper.updateLiveTick(getApplicationContext(), pos, durSec, true, trackId);
                    }
                    // Persist live position + updatedAt every 1s tick so reopening the app or syncing widgets never lags by 4s
                    KovaWidgetStore.updateStreamContext(getApplicationContext(), trackId, title, artist, "", pos);
                    tickCount[0] += 1;
                    if (tickCount[0] % 4 == 0) {
                        updateMediaSession(title, artist, KovaWidgetStore.getPlaylistName(getApplicationContext()), true);
                    }
                }
                mainHandler.postDelayed(this, 1000L);
            }
        };
        synchronized (playerLock) {
            if (reqSeq != activeRequestSeq || myPrepareGen != prepareGen.get()) return;
            progressTickRunnable = tick;
        }
        mainHandler.postDelayed(tick, 1000L);
    }

    private boolean requestAudioFocusForPlayback() {
        try {
            if (audioManager == null) return true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                .build()
                        )
                        .setOnAudioFocusChangeListener(focusListener)
                        .build();
                }
                return audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
            return audioManager.requestAudioFocus(
                focusListener,
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } catch (Exception ignored) {
            return true;
        }
    }

    private void abandonAudioFocusSafe() {
        try {
            if (audioManager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(focusListener);
            }
        } catch (Exception ignored) {}
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "KovaStudioMediaSession");
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { handleCommand(ACTION_PLAY, -1); }
                @Override public void onPause() { handleCommand(ACTION_PAUSE, -1); }
                @Override public void onStop() { closePlaybackAndNotification(); }
                @Override public void onSkipToNext() { handleCommand(ACTION_WIDGET_NEXT, -1); }
                @Override public void onSkipToPrevious() { handleCommand(ACTION_WIDGET_PREV, -1); }
                @Override public void onSeekTo(long pos) {
                    if (headlessActive && hasActiveBackend() && headlessPrepared) {
                        seekHeadlessTo(pos);
                    } else if (MainActivity.isActiveInstanceAlive()) {
                        MainActivity.dispatchJsMediaSeek(pos);
                    }
                }
                @Override public void onCustomAction(String action, Bundle extras) {
                    if (CUSTOM_ACTION_CYCLE_REPEAT.equals(action)) {
                        int nextMode = KovaWidgetStore.cycleRepeatMode(getApplicationContext());
                        int curCount = KovaWidgetStore.getRepeatCount(getApplicationContext());
                        repeatsDoneForCurrent = 0;
                        KovaWidgetStore.notifyWidgets(getApplicationContext(), true);
                        resetRepeatsAndRefreshNotificationIfRunning(getApplicationContext());
                        if (MainActivity.isActiveInstanceAlive()) {
                            MainActivity.notifyRepeatPreferenceChanged(nextMode, curCount);
                        }
                    } else if (CUSTOM_ACTION_STOP.equals(action)) {
                        closePlaybackAndNotification();
                    }
                }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void releaseSingleMediaPlayerSafe(MediaPlayer mp) {
        if (mp == null) return;
        try { mp.setOnPreparedListener(null); } catch (Exception ignored) {}
        try { mp.setOnErrorListener(null); } catch (Exception ignored) {}
        try { mp.setOnCompletionListener(null); } catch (Exception ignored) {}
        try { mp.setOnInfoListener(null); } catch (Exception ignored) {}
        try { mp.stop(); } catch (Exception ignored) {}
        try { mp.reset(); } catch (Exception ignored) {}
        try { mp.release(); } catch (Exception ignored) {}
    }

    private void releaseSingleExoPlayerSafe(final ExoPlayer exo, final Player.Listener listener) {
        if (exo == null) return;
        runOnMain(() -> {
            try { if (listener != null) exo.removeListener(listener); } catch (Exception ignored) {}
            try { exo.stop(); } catch (Exception ignored) {}
            try { exo.clearMediaItems(); } catch (Exception ignored) {}
            try { exo.release(); } catch (Exception ignored) {}
        });
    }

    private void savePositionBeforeRelease(long livePos, String trackIdOverride) {
        if (livePos <= 0L) return;
        try {
            String curTid = (trackIdOverride != null && !trackIdOverride.isEmpty())
                ? trackIdOverride
                : activeHeadlessTrackId;
            if (curTid == null || curTid.isEmpty()) {
                curTid = KovaWidgetStore.getCurrentTrackId(getApplicationContext());
            }
            if (curTid != null && !curTid.isEmpty()) {
                KovaWidgetStore.updateStreamContext(getApplicationContext(), curTid, null, null, "", livePos);
            }
        } catch (Exception ignored) {}
    }

    private void releasePlayerOnly() {
        releasePlayerOnly("");
    }

    private void releasePlayerOnly(String trackIdOverride) {
        cancelHeadlessWatchdogs();
        stopProgressTick();
        final MediaPlayer mpToRelease;
        final ExoPlayer exoToRelease;
        final Player.Listener exoListenerToRemove;
        final boolean wasPrepared;
        synchronized (playerLock) {
            mpToRelease = headlessPlayer;
            exoToRelease = headlessExoPlayer;
            exoListenerToRemove = activeExoListener;
            wasPrepared = headlessPrepared;
            headlessPlayer = null;
            headlessExoPlayer = null;
            activeExoListener = null;
            headlessPrepared = false;
            lastKnownExoPosMs = 0L;
            lastKnownExoDurMs = 0L;
        }
        if (mpToRelease != null && wasPrepared) {
            try {
                savePositionBeforeRelease(Math.max(0L, mpToRelease.getCurrentPosition()), trackIdOverride);
            } catch (Exception ignored) {}
        } else if (exoToRelease != null && wasPrepared) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                try {
                    savePositionBeforeRelease(Math.max(0L, exoToRelease.getCurrentPosition()), trackIdOverride);
                } catch (Exception ignored) {}
            } else {
                savePositionBeforeRelease(Math.max(0L, lastKnownExoPosMs), trackIdOverride);
            }
        }
        if (mpToRelease != null) {
            releaseSingleMediaPlayerSafe(mpToRelease);
        }
        if (exoToRelease != null) {
            releaseSingleExoPlayerSafe(exoToRelease, exoListenerToRemove);
        }
    }

    private void stopHeadlessPlayer() {
        KovaYtDlpEngine.cancelActiveResolve("svc");
        boolean wasActive;
        final String capturedTrackId;
        synchronized (playerLock) {
            prepareGen.incrementAndGet();
            wasActive = headlessActive || headlessPreparing || headlessPlayer != null || headlessExoPlayer != null;
            capturedTrackId = activeHeadlessTrackId;
            headlessActive = false;
            headlessPreparing = false;
            pendingPauseWhilePreparing = false;
            activeHeadlessTrackId = "";
            activeNativeStreamTrackId = "";
            activeNativeStreamStartedAtMs = 0L;
            activeHandoffStartedAtMs = 0L;
        }
        final String stoppingTrackId = (capturedTrackId != null && !capturedTrackId.isEmpty())
            ? capturedTrackId
            : KovaWidgetStore.getCurrentTrackId(getApplicationContext());
        releasePlayerOnly(stoppingTrackId);
        KovaWidgetStore.setHeadlessActive(getApplicationContext(), false);
        abandonAudioFocusSafe();
        if (wasActive && !"STOPPED".equals(playerState) && !"IDLE".equals(playerState)) {
            transitionPlayerState(activeTraceId, stoppingTrackId, "STOPPED", "stopHeadlessPlayer");
        }
    }

    public static String unwrapDirectCdnUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return "";
        String cleaned = rawUrl.trim();
        if (cleaned.contains("/api/audio-proxy") && cleaned.contains("url=")) {
            try {
                Uri uri = Uri.parse(cleaned);
                String inner = uri.getQueryParameter("url");
                if (inner != null && inner.startsWith("https://")) {
                    cleaned = URLDecoder.decode(inner, "UTF-8");
                }
            } catch (Exception ignored) {}
        }
        if (cleaned.contains("://localhost") || cleaned.contains("://127.0.0.1")) {
            return "";
        }
        if (KovaWidgetStore.isKnownPreviewUrl(cleaned)) {
            return "";
        }
        return cleaned;
    }

    private static boolean isValidYoutubeVideoId(String raw) {
        return raw != null && raw.matches("^[a-zA-Z0-9_-]{11}$");
    }

    private static String extractFirstYoutubeVideoId(JSONObject obj) {
        if (obj == null) return "";
        String primary = obj.optString("primaryVideoId", "").trim();
        if (isValidYoutubeVideoId(primary)) return primary;
        JSONArray arr = obj.optJSONArray("videoIds");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String cand = arr.optString(i, "").trim();
                if (isValidYoutubeVideoId(cand)) return cand;
            }
        }
        return "";
    }

    private static String extractTrackYoutubeVideoId(JSONObject track) {
        if (track == null) return "";
        String vid = track.optString("youtubeVideoId", "").trim();
        return isValidYoutubeVideoId(vid) ? vid : "";
    }

    public static String findYoutubeVideoIdForTrack(Context ctx, String trackId) {
        if (ctx == null || trackId == null || trackId.isEmpty()) return "";
        try {
            JSONArray tracks = KovaWidgetStore.getTracks(ctx);
            for (int i = 0; i < tracks.length(); i++) {
                JSONObject item = tracks.optJSONObject(i);
                if (item != null && trackId.equals(item.optString("id", ""))) {
                    return extractTrackYoutubeVideoId(item);
                }
            }
        } catch (Throwable ignored) {}
        return "";
    }

    private String httpGetString(String urlStr, int timeoutMs) {
        return httpGetString(urlStr, timeoutMs, "http", null);
    }

    private String httpGetString(String urlStr, int timeoutMs, String label, String traceId) {
        HttpURLConnection conn = null;
        BufferedReader br = null;
        long startedAtMs = SystemClock.elapsedRealtime();
        try {
            URL u = new URL(urlStr);
            if (!"https".equalsIgnoreCase(u.getProtocol())) {
                KovaBetaLogger.logWithTrace(getApplicationContext(), "WARN", "SVC_RESOLVE", "http_skip", label + " skipped non-https", traceId, null, false);
                return null;
            }
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.ROOT) : "";
            if (isHostCoolingDown(host)) {
                if (shouldLogCooldownSkip(host)) {
                    KovaBetaLogger.logWithTrace(getApplicationContext(), "INFO", "SVC_RESOLVE", "http_cooldown_skip", label + " skipped host=" + host + " remMs=" + getHostCooldownRemainingMs(host), traceId, null, false);
                }
                return null;
            }
            conn = (HttpURLConnection) u.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "KOVA-Android/1.0");
            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                long cdMs = recordHostHttpFailure(host, code, conn.getHeaderField("Retry-After"));
                long elapsedMs = SystemClock.elapsedRealtime() - startedAtMs;
                KovaBetaLogger.logWithTrace(getApplicationContext(), "WARN", "SVC_RESOLVE", "http_status", label + " http=" + code + " elapsedMs=" + elapsedMs + (cdMs > 0L ? (" cooldownMs=" + cdMs) : ""), traceId, null, false);
                return null;
            }
            br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            char[] buf = new char[4096];
            int n;
            while ((n = br.read(buf)) != -1) {
                sb.append(buf, 0, n);
                if (sb.length() > 512000) break;
            }
            return sb.toString();
        } catch (Exception err) {
            long elapsedMs = SystemClock.elapsedRealtime() - startedAtMs;
            String msg = err.getMessage() != null ? err.getMessage().trim() : "";
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "WARN",
                "SVC_RESOLVE",
                "http_error",
                label + " err=" + err.getClass().getSimpleName() + (msg.isEmpty() ? "" : ":" + msg) + " elapsedMs=" + elapsedMs,
                traceId,
                null,
                false
            );
            return null;
        } finally {
            try { if (br != null) br.close(); } catch (Exception ignored) {}
            try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
        }
    }

    private static String normalizeMatch(String raw) {
        if (raw == null) return "";
        return KovaYtDlpEngine.cleanTrackTitleForSearch(raw).toLowerCase(Locale.ROOT)
            .replaceAll("\\\\((?:feat|ft|with|from|official|remaster|deluxe|version|audio|video|lyric)[^)]*\\\\)", " ")
            .replaceAll("\\\\[[^\\\\]]*\\\\]", " ")
            .replaceAll("[^a-z0-9]+", " ")
            .trim();
    }

    private static boolean isBlockedOfficialVariant(String candidateTitle, String expectedTitle, String language, String extra) {
        String hay = ((candidateTitle != null ? candidateTitle : "") + " " + (extra != null ? extra : "")).toLowerCase(Locale.ROOT);
        String expLow = expectedTitle != null ? expectedTitle.toLowerCase(Locale.ROOT) : "";
        String langLow = language != null ? language.toLowerCase(Locale.ROOT).trim() : "";
        if ("instrumental".equals(langLow) && !expLow.contains("instrumental")) return true;
        String[] blocked = new String[]{
            "karaoke", "instrumental", "ambient", "nightcore", "velocity", "slowed",
            "reverb", "8d audio", "lofi", "lo-fi", "music box", "lullaby", "ringtone",
            "cover", "tribute", "sped up", "speed up", "bass boosted", "backing track",
            "piano version", "guitar version", "acoustic cover", "flute cover", "violin cover",
            "zzang", "sing king", "karafun"
        };
        for (String term : blocked) {
            if (hay.contains(term) && !expLow.contains(term)) {
                return true;
            }
        }
        return false;
    }

    private static boolean matchesOfficialTrack(String candTitle, String candArtist, String expectedTitle, String expectedArtist) {
        String nt = normalizeMatch(candTitle);
        String et = normalizeMatch(expectedTitle);
        if (nt.isEmpty() || et.isEmpty()) return false;
        boolean titleOk = nt.equals(et) || (et.length() >= 3 && (nt.contains(et) || et.contains(nt)));
        if (!titleOk) return false;
        String ea = normalizeMatch(expectedArtist != null ? expectedArtist.split(",")[0] : "");
        if (ea.isEmpty()) return true;
        String na = normalizeMatch(candArtist);
        if (na.contains(ea) || ea.contains(na)) return true;
        for (String tok : ea.split(" ")) {
            if (tok.length() >= 3 && na.contains(tok)) return true;
        }
        return false;
    }

    private static final Pattern HTML_ENTITY_PATTERN = Pattern.compile("&(amp|quot|apos|lt|gt|nbsp|#0*39|#(\\\\d+)|#x([0-9a-fA-F]+));");

    private static String decodeHtmlEntities(String raw) {
        if (raw == null || raw.isEmpty() || raw.indexOf('&') < 0) return raw != null ? raw : "";
        Matcher m = HTML_ENTITY_PATTERN.matcher(raw);
        StringBuffer sb = new StringBuffer(raw.length());
        while (m.find()) {
            String entity = m.group(1);
            String replacement = m.group(0);
            if ("amp".equals(entity)) {
                replacement = "&";
            } else if ("quot".equals(entity)) {
                replacement = "\\"";
            } else if ("apos".equals(entity) || entity.startsWith("#0") || "#39".equals(entity)) {
                replacement = "'";
            } else if ("lt".equals(entity)) {
                replacement = "<";
            } else if ("gt".equals(entity)) {
                replacement = ">";
            } else if ("nbsp".equals(entity)) {
                replacement = " ";
            } else if (m.group(2) != null) {
                try {
                    int codePoint = Integer.parseInt(m.group(2));
                    if (codePoint > 0 && codePoint <= 0x10FFFF) {
                        replacement = new String(Character.toChars(codePoint));
                    }
                } catch (Exception ignored) {}
            } else if (m.group(3) != null) {
                try {
                    int codePoint = Integer.parseInt(m.group(3), 16);
                    if (codePoint > 0 && codePoint <= 0x10FFFF) {
                        replacement = new String(Character.toChars(codePoint));
                    }
                } catch (Exception ignored) {}
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(replacement));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static boolean matchesTitleAndArtistInTitle(String candTitle, String expectedTitle, String expectedArtist) {
        String nt = normalizeMatch(candTitle);
        String et = normalizeMatch(expectedTitle);
        if (nt.isEmpty() || et.isEmpty()) return false;
        boolean titleOk = nt.equals(et) || (et.length() >= 3 && nt.contains(et));
        if (!titleOk) return false;
        String ea = normalizeMatch(expectedArtist != null ? expectedArtist.split(",")[0] : "");
        if (ea.isEmpty()) return true;
        if (nt.contains(ea)) return true;
        int checkedTokens = 0;
        for (String tok : ea.split(" ")) {
            if (tok.length() < 2) continue;
            checkedTokens++;
            if (!nt.contains(tok)) return false;
        }
        return checkedTokens > 0;
    }

    private String pickBestSaavnUrl(String jsonBody, String expectedTitle, String expectedArtist, int expectedDurSec, StringBuilder diagOut) {
        if (jsonBody == null || jsonBody.isEmpty()) {
            if (diagOut != null) diagOut.append("empty_body");
            return null;
        }
        int rejDur = 0;
        int rejVar = 0;
        int rejMatch = 0;
        int rejNoUrl = 0;
        try {
            JSONObject root = new JSONObject(jsonBody);
            JSONObject data = root.optJSONObject("data");
            JSONArray results = data != null ? data.optJSONArray("results") : null;
            if (results == null || results.length() == 0) {
                if (diagOut != null) diagOut.append("results=0");
                return null;
            }
            int checked = Math.min(results.length(), 8);
            for (int i = 0; i < checked; i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null) continue;
                int dur = item.optInt("duration", 0);
                if (dur < 65
                    || (expectedDurSec >= 90 && dur < Math.max(65, (int) Math.round(expectedDurSec * 0.65)))
                    || (expectedDurSec >= 90 && dur > (int) Math.round(expectedDurSec * 1.45) + 25)) {
                    rejDur++;
                    continue;
                }
                String name = decodeHtmlEntities(item.optString("name", item.optString("title", "")));
                String lang = decodeHtmlEntities(item.optString("language", ""));
                String label = decodeHtmlEntities(item.optString("label", ""));
                StringBuilder artistBuf = new StringBuilder();
                JSONObject artistsObj = item.optJSONObject("artists");
                if (artistsObj != null) {
                    JSONArray primary = artistsObj.optJSONArray("primary");
                    if (primary != null) {
                        for (int k = 0; k < primary.length(); k++) {
                            JSONObject a = primary.optJSONObject(k);
                            if (a != null) artistBuf.append(decodeHtmlEntities(a.optString("name", ""))).append(" ");
                        }
                    }
                }
                if (isBlockedOfficialVariant(name, expectedTitle, lang, label)) {
                    rejVar++;
                    continue;
                }
                if (!matchesOfficialTrack(name, artistBuf.toString(), expectedTitle, expectedArtist)) {
                    rejMatch++;
                    continue;
                }
                JSONArray dl = item.optJSONArray("downloadUrl");
                if (dl != null && dl.length() > 0) {
                    String best = null;
                    for (int j = dl.length() - 1; j >= 0; j--) {
                        JSONObject d = dl.optJSONObject(j);
                        String link = d != null ? d.optString("url", d.optString("link", "")) : "";
                        if (link != null && link.startsWith("https://")) {
                            best = link;
                            if (d != null && d.optString("quality", "").contains("320")) {
                                return best;
                            }
                        }
                    }
                    if (best != null) return best;
                }
                rejNoUrl++;
            }
            if (diagOut != null) {
                diagOut.append("results=").append(results.length())
                    .append(" rej(dur=").append(rejDur)
                    .append(",var=").append(rejVar)
                    .append(",match=").append(rejMatch)
                    .append(",noUrl=").append(rejNoUrl).append(")");
            }
        } catch (Exception err) {
            if (diagOut != null) diagOut.append("parse_err=").append(err.getClass().getSimpleName());
        }
        return null;
    }

    private String pickBestAudiusUrl(String jsonBody, String expectedTitle, String expectedArtist, int expectedDurSec, StringBuilder diagOut) {
        if (jsonBody == null || jsonBody.isEmpty()) {
            if (diagOut != null) diagOut.append("empty_body");
            return null;
        }
        int rejDur = 0;
        int rejVar = 0;
        int rejMatch = 0;
        int rejOther = 0;
        String tier1BestUrl = null;
        boolean tier1BestVerified = false;
        long tier1BestPlays = -1L;
        String tier2BestUrl = null;
        long tier2BestPlays = -1L;
        int tier2BestDurDiff = Integer.MAX_VALUE;
        try {
            JSONObject root = new JSONObject(jsonBody);
            JSONArray data = root.optJSONArray("data");
            if (data == null || data.length() == 0) {
                if (diagOut != null) diagOut.append("results=0");
                return null;
            }
            int checked = Math.min(data.length(), 10);
            for (int i = 0; i < checked; i++) {
                JSONObject item = data.optJSONObject(i);
                if (item == null || !item.optBoolean("is_streamable", true)) {
                    rejOther++;
                    continue;
                }
                int dur = item.optInt("duration", 0);
                if (dur < 65 || (expectedDurSec >= 90 && dur < Math.max(65, (int) Math.round(expectedDurSec * 0.65)))) {
                    rejDur++;
                    continue;
                }
                String tid = item.optString("id", "");
                if (tid.isEmpty()) {
                    rejOther++;
                    continue;
                }
                String name = decodeHtmlEntities(item.optString("title", ""));
                String origFile = item.optString("orig_filename", "");
                JSONObject user = item.optJSONObject("user");
                String artistName = user != null ? decodeHtmlEntities(user.optString("name", "")) : "";
                boolean isVerified = user != null && user.optBoolean("is_verified", false);
                long playCount = item.optLong("play_count", 0L);

                if (isBlockedOfficialVariant(name, expectedTitle, "", origFile)) {
                    rejVar++;
                    continue;
                }

                boolean hasYtId = origFile.matches(".*\\\\[[a-zA-Z0-9_-]{11}\\\\].*")
                    || name.matches(".*\\\\[[a-zA-Z0-9_-]{11}\\\\].*");
                String streamUrl = "https://discoveryprovider.audius.co/v1/tracks/" + URLEncoder.encode(tid, "UTF-8") + "/stream?app_name=KOVA";

                // Tier 1: exact verified uploader / play_count >= 500 without [yt-id] rip marker
                if (!hasYtId && matchesOfficialTrack(name, artistName, expectedTitle, expectedArtist) && (isVerified || playCount >= 500L)) {
                    boolean better = tier1BestUrl == null
                        || (isVerified && !tier1BestVerified)
                        || (isVerified == tier1BestVerified && playCount > tier1BestPlays);
                    if (better) {
                        tier1BestUrl = streamUrl;
                        tier1BestVerified = isVerified;
                        tier1BestPlays = playCount;
                    }
                    continue;
                }

                // Tier 2 fallback: allow [11-char] yt-id when normalized title contains BOTH song title AND primary artist tokens, duration matches tightly, and noise/variant checks passed
                int durDiff = expectedDurSec >= 90 ? Math.abs(dur - expectedDurSec) : 0;
                boolean tier2DurOk = expectedDurSec < 90 || durDiff <= 12;
                if (tier2DurOk && matchesTitleAndArtistInTitle(name, expectedTitle, expectedArtist)) {
                    boolean better = tier2BestUrl == null
                        || durDiff < tier2BestDurDiff
                        || (durDiff == tier2BestDurDiff && playCount > tier2BestPlays);
                    if (better) {
                        tier2BestUrl = streamUrl;
                        tier2BestPlays = playCount;
                        tier2BestDurDiff = durDiff;
                    }
                    continue;
                }
                rejMatch++;
            }
            if (tier1BestUrl != null) return tier1BestUrl;
            if (tier2BestUrl != null) return tier2BestUrl;
            if (diagOut != null) {
                diagOut.append("results=").append(data.length())
                    .append(" rej(dur=").append(rejDur)
                    .append(",var=").append(rejVar)
                    .append(",match=").append(rejMatch)
                    .append(",other=").append(rejOther).append(")");
            }
        } catch (Exception err) {
            if (diagOut != null) diagOut.append("parse_err=").append(err.getClass().getSimpleName());
        }
        return null;
    }

    private static String decodeJioSaavnMediaUrl(String encryptedBase64, String quality) {
        if (encryptedBase64 == null || encryptedBase64.trim().isEmpty()) return null;
        try {
            byte[] data = Base64.decode(encryptedBase64.trim(), Base64.DEFAULT);
            if (data == null || data.length == 0 || data.length % 8 != 0) return null;
            byte[] keyBytes = "38346591".getBytes(StandardCharsets.UTF_8);
            SecretKeySpec keySpec = new SecretKeySpec(keyBytes, "DES");
            Cipher cipher = Cipher.getInstance("DES/ECB/PKCS5Padding");
            cipher.init(Cipher.DECRYPT_MODE, keySpec);
            byte[] decrypted = cipher.doFinal(data);
            String url = new String(decrypted, StandardCharsets.UTF_8).trim();
            if (url.startsWith("http://")) {
                url = "https://" + url.substring(7);
            }
            if (!url.startsWith("https://") || !url.toLowerCase(Locale.ROOT).contains("saavncdn.")) {
                return null;
            }
            String q = quality != null ? quality.toLowerCase(Locale.ROOT) : "original";
            if ("data_saver".equals(q)) {
                return url.replaceAll("_(96|160|320)\\\\.(mp4|m4a)$", "_96.mp4");
            }
            if ("high_320".equals(q) || "original".equals(q) || "lossless_16".equals(q)) {
                return url.replaceAll("_(96|160|320)\\\\.(mp4|m4a)$", "_320.mp4");
            }
            return url.replaceAll("_(96|160|320)\\\\.(mp4|m4a)$", "_160.mp4");
        } catch (Throwable ignored) {
            return null;
        }
    }

    static JSONObject resolveDirectJioSaavnJson(String title, String artist, int expectedDurSec, String quality) {
        Context logCtx = activeInstance != null ? activeInstance.getApplicationContext() : null;
        return resolveDirectJioSaavnJson(logCtx, title, artist, expectedDurSec, quality);
    }

    static JSONObject resolveDirectJioSaavnJson(Context ctx, String title, String artist, int expectedDurSec, String quality) {
        JSONObject out = new JSONObject();
        try {
            String safeTitle = title != null ? title.trim() : "";
            String safeArtist = artist != null ? artist.trim() : "";
            String cleanTitle = KovaYtDlpEngine.cleanTrackTitleForSearch(safeTitle);
            if (cleanTitle.isEmpty()) cleanTitle = safeTitle;
            String primaryArtist = safeArtist.split(",")[0].trim();
            String query = (cleanTitle + " " + primaryArtist).trim();
            if (query.isEmpty()) {
                out.put("ok", false);
                return out;
            }
            String normQuality = (quality != null && !quality.trim().isEmpty())
                ? quality.trim().toLowerCase(Locale.ROOT)
                : "original";
            int durBucket = expectedDurSec > 0 ? Math.round(expectedDurSec / 5.0f) * 5 : 0;
            String cacheKey = cleanTitle.toLowerCase(Locale.ROOT) + "|"
                + primaryArtist.toLowerCase(Locale.ROOT) + "|"
                + durBucket + "|"
                + normQuality;

            JSONObject cachedHit = getCachedJioSaavn(cacheKey);
            if (cachedHit != null) {
                return cachedHit;
            }

            final String host = "www.jiosaavn.com";
            final Object newLock = new Object();
            Object existingLock = JIOSAAVN_IN_FLIGHT.putIfAbsent(cacheKey, newLock);
            final Object flightLock = existingLock != null ? existingLock : newLock;
            boolean ownsFlight = (existingLock == null);
            try {
                synchronized (flightLock) {
                    cachedHit = getCachedJioSaavn(cacheKey);
                    if (cachedHit != null) {
                        return cachedHit;
                    }
                    if (isHostCoolingDown(host)) {
                        long remMs = getHostCooldownRemainingMs(host);
                        if (ctx != null && shouldLogCooldownSkip(host)) {
                            KovaBetaLogger.log(ctx, "INFO", "SVC_RESOLVE", "jiosaavn_direct skipped (host cooldown) remMs=" + remMs + " track=" + cleanTitle);
                        }
                        out.put("ok", false);
                        out.put("reason", "host_cooldown");
                        return out;
                    }
                    String apiUrl = "https://" + host + "/api.php?__call=search.getResults&q="
                        + URLEncoder.encode(query, "UTF-8")
                        + "&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=10";
                    HttpURLConnection conn = null;
                    BufferedReader br = null;
                    String body = null;
                    int httpCode = 0;
                    long reqStartMs = SystemClock.elapsedRealtime();
                    try {
                        URL u = new URL(apiUrl);
                        conn = (HttpURLConnection) u.openConnection();
                        conn.setRequestMethod("GET");
                        conn.setConnectTimeout(4200);
                        conn.setReadTimeout(4200);
                        conn.setInstanceFollowRedirects(true);
                        conn.setRequestProperty("Accept", "application/json");
                        conn.setRequestProperty("Referer", "https://www.jiosaavn.com/");
                        conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36");
                        httpCode = conn.getResponseCode();
                        if (httpCode == HttpURLConnection.HTTP_OK) {
                            br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                            StringBuilder sb = new StringBuilder();
                            char[] buf = new char[4096];
                            int n;
                            while ((n = br.read(buf)) != -1) {
                                sb.append(buf, 0, n);
                                if (sb.length() > 512000) break;
                            }
                            body = sb.toString();
                        } else {
                            long cdMs = recordHostHttpFailure(host, httpCode, conn.getHeaderField("Retry-After"));
                            long elapsedMs = SystemClock.elapsedRealtime() - reqStartMs;
                            if (ctx != null) {
                                KovaBetaLogger.log(ctx, "WARN", "SVC_RESOLVE", "jiosaavn_direct http=" + httpCode + " elapsedMs=" + elapsedMs + (cdMs > 0L ? (" cooldownMs=" + cdMs) : "") + " track=" + cleanTitle);
                            }
                            out.put("ok", false);
                            out.put("reason", "http_" + httpCode);
                            out.put("httpStatus", httpCode);
                            return out;
                        }
                    } finally {
                        try { if (br != null) br.close(); } catch (Exception ignored) {}
                        try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
                    }
                    if (body == null || body.isEmpty()) {
                        out.put("ok", false);
                        out.put("reason", "empty_body");
                        putCachedJioSaavn(cacheKey, out, JIOSAAVN_MISS_CACHE_TTL_MS);
                        return out;
                    }
                    JSONObject root = new JSONObject(body);
                    JSONArray results = root.optJSONArray("results");
                    if (results == null || results.length() == 0) {
                        out.put("ok", false);
                        out.put("reason", "no_results");
                        putCachedJioSaavn(cacheKey, out, JIOSAAVN_MISS_CACHE_TTL_MS);
                        return out;
                    }
                    for (int i = 0; i < Math.min(results.length(), 10); i++) {
                        JSONObject item = results.optJSONObject(i);
                        if (item == null) continue;
                        JSONObject more = item.optJSONObject("more_info");
                        if (more == null) continue;
                        int dur = 0;
                        try {
                            dur = Integer.parseInt(String.valueOf(more.opt("duration")).trim());
                        } catch (Throwable ignored) {}
                        if (dur < 65 || (expectedDurSec >= 90 && dur < Math.max(65, (int) Math.round(expectedDurSec * 0.65)))) {
                            continue;
                        }
                        String itemTitle = item.optString("title", "");
                        String lang = item.optString("language", "");
                        String label = more.optString("label", "");
                        StringBuilder artistBuf = new StringBuilder();
                        JSONObject artistMap = more.optJSONObject("artistMap");
                        if (artistMap != null) {
                            JSONArray primary = artistMap.optJSONArray("primary_artists");
                            if (primary != null) {
                                for (int k = 0; k < primary.length(); k++) {
                                    JSONObject a = primary.optJSONObject(k);
                                    if (a != null) artistBuf.append(a.optString("name", "")).append(" ");
                                }
                            }
                        }
                        String artistStr = artistBuf.toString().trim();
                        if (artistStr.isEmpty()) {
                            String sub = item.optString("subtitle", "");
                            int dash = sub.indexOf(" - ");
                            artistStr = dash > 0 ? sub.substring(0, dash).trim() : sub;
                        }
                        if (isBlockedOfficialVariant(itemTitle, cleanTitle, lang, label)) {
                            continue;
                        }
                        if (!matchesOfficialTrack(itemTitle, artistStr, cleanTitle, primaryArtist)) {
                            continue;
                        }
                        String encrypted = more.optString("encrypted_media_url", "");
                        String decodedUrl = decodeJioSaavnMediaUrl(encrypted, quality);
                        if (decodedUrl != null && decodedUrl.startsWith("https://")) {
                            String bitrateTag = decodedUrl.contains("_320.") ? "320K" : (decodedUrl.contains("_96.") ? "96K" : "160K");
                            out.put("ok", true);
                            out.put("url", decodedUrl);
                            out.put("durationSec", dur);
                            out.put("bitrateTag", bitrateTag);
                            out.put("title", itemTitle);
                            out.put("artist", artistStr);
                            putCachedJioSaavn(cacheKey, out, JIOSAAVN_HIT_CACHE_TTL_MS);
                            return out;
                        }
                    }
                    out.put("ok", false);
                    out.put("reason", "no_verified_match");
                    out.put("resultsCount", results.length());
                    putCachedJioSaavn(cacheKey, out, JIOSAAVN_MISS_CACHE_TTL_MS);
                }
            } finally {
                if (ownsFlight) {
                    JIOSAAVN_IN_FLIGHT.remove(cacheKey, flightLock);
                }
            }
        } catch (Throwable err) {
            try {
                out.put("ok", false);
                out.put("reason", err.getClass().getSimpleName());
            } catch (Throwable ignored) {}
        }
        return out;
    }

    private ResolveResult resolveDirectStreamUrlFast(
        final int reqSeq,
        final String traceId,
        String trackId,
        String title,
        String artist,
        String directUrl,
        int expectedDurSec,
        boolean allowDirectUrl
    ) {
        return resolveDirectStreamUrlFast(reqSeq, traceId, trackId, title, artist, directUrl, expectedDurSec, allowDirectUrl, "", false);
    }

    private ResolveResult resolveDirectStreamUrlFast(
        final int reqSeq,
        final String traceId,
        String trackId,
        String title,
        String artist,
        String directUrl,
        int expectedDurSec,
        boolean allowDirectUrl,
        String knownYoutubeVideoId
    ) {
        return resolveDirectStreamUrlFast(reqSeq, traceId, trackId, title, artist, directUrl, expectedDurSec, allowDirectUrl, knownYoutubeVideoId, false);
    }

    private ResolveResult resolveDirectStreamUrlFast(
        final int reqSeq,
        final String traceId,
        String trackId,
        String title,
        String artist,
        String directUrl,
        int expectedDurSec,
        boolean allowDirectUrl,
        String knownYoutubeVideoId,
        boolean skipDirectAndMirrors
    ) {
        if (reqSeq != activeRequestSeq) return null;
        Context app = getApplicationContext();
        String resolvedYoutubeVideoId = isValidYoutubeVideoId(knownYoutubeVideoId) ? knownYoutubeVideoId.trim() : "";
        if (trackId != null && !trackId.isEmpty()) {
            File cached = KovaYtDlpEngine.findCachedAudio(app, trackId);
            if (cached != null) {
                KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier0_offline_hit", "Tier 0 native offline file hit trackId=" + trackId, traceId, null, false);
                return new ResolveResult(cached.getAbsolutePath(), resolvedYoutubeVideoId, false, true);
            }
        }
        if (reqSeq != activeRequestSeq) return null;
        String safeTitle = title != null ? title : "";
        String safeArtist = artist != null ? artist : "";
        String streamCacheKey = (trackId != null && !trackId.isEmpty())
            ? ("id:" + trackId)
            : ("q:" + (safeTitle + "|" + safeArtist).toLowerCase(Locale.ROOT).trim());
        String unwrappedDirect = unwrapDirectCdnUrl(directUrl);
        if (!skipDirectAndMirrors && allowDirectUrl && unwrappedDirect.startsWith("https://") && !unwrappedDirect.contains("/api/ytdlp-audio")) {
            putCachedStreamUrl(streamCacheKey, unwrappedDirect);
            KovaBetaLogger.logWithTrace(
                app,
                "INFO",
                "SVC_RESOLVE",
                "tier0b_direct_url",
                "Tier 0b reused direct CDN URL trackId=" + trackId + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(unwrappedDirect),
                traceId,
                null,
                false
            );
            return new ResolveResult(unwrappedDirect, resolvedYoutubeVideoId, false, false);
        }
        if (!skipDirectAndMirrors && allowDirectUrl) {
            String cachedResolved = getCachedStreamUrl(streamCacheKey);
            if (cachedResolved != null && !cachedResolved.isEmpty()) {
                KovaBetaLogger.logWithTrace(
                    app,
                    "INFO",
                    "SVC_RESOLVE",
                    "tier0c_cache_hit",
                    "Tier 0c stream URL cache hit trackId=" + trackId + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(cachedResolved),
                    traceId,
                    null,
                    false
                );
                return new ResolveResult(cachedResolved, resolvedYoutubeVideoId, false, false);
            }
        }
        int expectedDur = expectedDurSec > 0 ? expectedDurSec : KovaWidgetStore.getDurationSec(app);
        String cleanTitle = KovaYtDlpEngine.cleanTrackTitleForSearch(safeTitle);
        if (cleanTitle.isEmpty()) cleanTitle = safeTitle;
        String cleanQuery = (cleanTitle + " " + safeArtist).trim();
        if (!cleanQuery.isEmpty() && (!skipDirectAndMirrors || resolvedYoutubeVideoId.isEmpty())) {
            String workerHlsFallback = null;
            // 1. Direct phone-IP JioSaavn 320K FIRST (matches app handoff speed; bypasses US Worker geo-filter & SoundCloud HLS latency)
            if (!skipDirectAndMirrors) {
                if (reqSeq != activeRequestSeq) return null;
                try {
                    long directJioStart = SystemClock.elapsedRealtime();
                    JSONObject directJio = resolveDirectJioSaavnJson(app, cleanTitle, safeArtist, expectedDur, "original");
                    long directJioMs = SystemClock.elapsedRealtime() - directJioStart;
                    if (reqSeq != activeRequestSeq) return null;
                    String directJioUrl = directJio.optString("url", "");
                    if (directJio.optBoolean("ok", false) && directJioUrl.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(directJioUrl)) {
                        putCachedStreamUrl(streamCacheKey, directJioUrl);
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier1_jiosaavn_direct", "Direct JioSaavn matched first elapsedMs=" + directJioMs + " bitrate=" + directJio.optString("bitrateTag", "") + " track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(directJioUrl), traceId, null, false);
                        return new ResolveResult(directJioUrl, resolvedYoutubeVideoId, false, false);
                    }
                    KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier1_jiosaavn_direct_miss", "Direct JioSaavn miss elapsedMs=" + directJioMs + " reason=" + directJio.optString("reason", "none") + " track=" + cleanTitle, traceId, null, false);
                } catch (Exception err) {
                    KovaBetaLogger.logWithTrace(app, "WARN", "SVC_RESOLVE", "tier1_jiosaavn_error", "Direct JioSaavn error: " + err.getClass().getSimpleName() + ":" + err.getMessage(), traceId, null, false);
                }
            }

            // 2. Official KOVA /api/full-audio resolver (strict official verification; prefer progressive over HLS)
            if (reqSeq != activeRequestSeq) return null;
            try {
                long t1Start = SystemClock.elapsedRealtime();
                String tEnc = URLEncoder.encode(cleanTitle.isEmpty() ? cleanQuery : cleanTitle, "UTF-8");
                String aEnc = URLEncoder.encode(safeArtist, "UTF-8");
                String apiUrl = "https://" + DEFAULT_API_HOST + "/api/full-audio?title=" + tEnc + "&artist=" + aEnc
                    + (expectedDur > 20 ? "&duration=" + expectedDur : "");
                String body = httpGetString(apiUrl, 5500, "tier1_full_audio", traceId);
                long t1Elapsed = SystemClock.elapsedRealtime() - t1Start;
                if (reqSeq != activeRequestSeq) return null;
                int ytCount = 0;
                String tier1Vid = "";
                if (body != null && !body.isEmpty()) {
                    JSONObject obj = new JSONObject(body);
                    tier1Vid = extractFirstYoutubeVideoId(obj);
                    JSONArray ytIds = obj.optJSONArray("videoIds");
                    ytCount = ytIds != null ? ytIds.length() : (!tier1Vid.isEmpty() ? 1 : 0);
                    if (resolvedYoutubeVideoId.isEmpty() && !tier1Vid.isEmpty()) {
                        resolvedYoutubeVideoId = tier1Vid;
                    }
                    if (!skipDirectAndMirrors) {
                        JSONArray candidates = obj.optJSONArray("directAudioCandidates");
                        if (candidates != null && candidates.length() > 0) {
                            for (int ci = 0; ci < candidates.length(); ci++) {
                                JSONObject first = candidates.optJSONObject(ci);
                                String u = first != null ? first.optString("url", "") : candidates.optString(ci, "");
                                u = unwrapDirectCdnUrl(u);
                                if (!u.startsWith("https://")) continue;
                                if (isHlsStreamUrl(u)) {
                                    if (workerHlsFallback == null) workerHlsFallback = u;
                                    continue;
                                }
                                putCachedStreamUrl(streamCacheKey, u);
                                KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier1_candidate", "Tier 1 /api/full-audio candidate[" + ci + "] track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(u), traceId, null, false);
                                return new ResolveResult(u, resolvedYoutubeVideoId, false, false);
                            }
                        }
                        String single = unwrapDirectCdnUrl(obj.optString("directAudioUrl", ""));
                        if (single.startsWith("https://")) {
                            if (isHlsStreamUrl(single)) {
                                if (workerHlsFallback == null) workerHlsFallback = single;
                            } else {
                                putCachedStreamUrl(streamCacheKey, single);
                                KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier1_single", "Tier 1 /api/full-audio single url track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(single), traceId, null, false);
                                return new ResolveResult(single, resolvedYoutubeVideoId, false, false);
                            }
                        }
                    }
                }
                if (workerHlsFallback != null) {
                    KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier1_hls_deferred", "Deferred Worker HLS candidate until progressive mirrors checked elapsedMs=" + t1Elapsed + " host=" + KovaYtDlpEngine.extractUrlHostSafe(workerHlsFallback) + " track=" + cleanTitle, traceId, null, false);
                } else if (ytCount > 0 || !tier1Vid.isEmpty()) {
                    KovaBetaLogger.logWithTrace(
                        app,
                        "INFO",
                        "SVC_RESOLVE",
                        "tier1_yt_only",
                        "Tier 1 /api/full-audio directCount=0 ytCount=" + ytCount + " primaryVideoId=" + (tier1Vid.isEmpty() ? "NONE" : tier1Vid) + " elapsedMs=" + t1Elapsed + " track=" + cleanTitle,
                        traceId,
                        null,
                        false
                    );
                } else {
                    KovaBetaLogger.logWithTrace(
                        app,
                        "WARN",
                        "SVC_RESOLVE",
                        "tier1_empty",
                        "Tier 1 /api/full-audio returned no HTTPS candidate or videoIds elapsedMs=" + t1Elapsed + " track=" + cleanTitle,
                        traceId,
                        null,
                        false
                    );
                }
            } catch (Exception err) {
                KovaBetaLogger.logWithTrace(app, "WARN", "SVC_RESOLVE", "tier1_error", "Tier 1 /api/full-audio error: " + err.getClass().getSimpleName() + ":" + err.getMessage(), traceId, null, false);
            }

            // 3. Fallback: Progressive Saavn Vercel, saavn.sumit.co, and Audius mirrors with strict official verification
            if (!skipDirectAndMirrors) {
                if (reqSeq != activeRequestSeq) return null;
                try {
                    String qEnc = URLEncoder.encode(cleanQuery, "UTF-8");
                    long vercelSaavnStart = SystemClock.elapsedRealtime();
                    String vercelSaavnBody = httpGetString("https://jiosavan-api-with-playlist.vercel.app/api/search/songs?query=" + qEnc + "&limit=8", 4500, "tier2_saavn_vercel", traceId);
                    StringBuilder vercelSaavnDiag = new StringBuilder();
                    String foundVercel = pickBestSaavnUrl(vercelSaavnBody, cleanTitle, safeArtist, expectedDur, vercelSaavnDiag);
                    long vercelSaavnMs = SystemClock.elapsedRealtime() - vercelSaavnStart;
                    if (reqSeq != activeRequestSeq) return null;
                    if (foundVercel != null && foundVercel.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(foundVercel)) {
                        putCachedStreamUrl(streamCacheKey, foundVercel);
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_saavn_vercel", "Tier 2 Saavn Vercel mirror matched elapsedMs=" + vercelSaavnMs + " track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(foundVercel), traceId, null, false);
                        return new ResolveResult(foundVercel, resolvedYoutubeVideoId, false, false);
                    }
                    if (vercelSaavnBody != null) {
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_saavn_vercel_miss", "Tier 2 Saavn Vercel miss elapsedMs=" + vercelSaavnMs + " " + vercelSaavnDiag + " track=" + cleanTitle, traceId, null, false);
                    }

                    long saavnStart = SystemClock.elapsedRealtime();
                    String saavnBody = httpGetString("https://saavn.sumit.co/api/search/songs?query=" + qEnc + "&limit=8", 5000, "tier2_saavn", traceId);
                    StringBuilder saavnDiag = new StringBuilder();
                    String found = pickBestSaavnUrl(saavnBody, cleanTitle, safeArtist, expectedDur, saavnDiag);
                    long saavnMs = SystemClock.elapsedRealtime() - saavnStart;
                    if (reqSeq != activeRequestSeq) return null;
                    if (found != null && found.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(found)) {
                        putCachedStreamUrl(streamCacheKey, found);
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_saavn", "Tier 2 Saavn matched elapsedMs=" + saavnMs + " track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(found), traceId, null, false);
                        return new ResolveResult(found, resolvedYoutubeVideoId, false, false);
                    }
                    if (saavnBody != null) {
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_saavn_miss", "Tier 2 Saavn miss elapsedMs=" + saavnMs + " " + saavnDiag + " track=" + cleanTitle, traceId, null, false);
                    }
                    long audiusStart = SystemClock.elapsedRealtime();
                    String audiusBody = httpGetString("https://discoveryprovider.audius.co/v1/tracks/search?query=" + qEnc + "&app_name=KOVA", 4500, "tier2_audius", traceId);
                    StringBuilder audiusDiag = new StringBuilder();
                    String audiusFound = pickBestAudiusUrl(audiusBody, cleanTitle, safeArtist, expectedDur, audiusDiag);
                    long audiusMs = SystemClock.elapsedRealtime() - audiusStart;
                    if (reqSeq != activeRequestSeq) return null;
                    if (audiusFound != null && audiusFound.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(audiusFound)) {
                        putCachedStreamUrl(streamCacheKey, audiusFound);
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_audius", "Tier 2 Audius matched elapsedMs=" + audiusMs + " track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(audiusFound), traceId, null, false);
                        return new ResolveResult(audiusFound, resolvedYoutubeVideoId, false, false);
                    }
                    if (audiusBody != null) {
                        KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_audius_miss", "Tier 2 Audius miss elapsedMs=" + audiusMs + " " + audiusDiag + " track=" + cleanTitle, traceId, null, false);
                    }
                } catch (Exception err) {
                    KovaBetaLogger.logWithTrace(app, "WARN", "SVC_RESOLVE", "tier2_error", "Tier 2 mirror error: " + err.getClass().getSimpleName() + ":" + err.getMessage(), traceId, null, false);
                }

                // 3b. If no progressive mirror hit, play the deferred Worker HLS stream via Media3 ExoPlayer!
                if (workerHlsFallback != null && workerHlsFallback.startsWith("https://") && !KovaWidgetStore.isKnownPreviewUrl(workerHlsFallback)) {
                    putCachedStreamUrl(streamCacheKey, workerHlsFallback);
                    KovaBetaLogger.logWithTrace(app, "INFO", "SVC_RESOLVE", "tier2_hls_fallback", "Using Worker HLS candidate via ExoPlayer track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(workerHlsFallback), traceId, null, false);
                    return new ResolveResult(workerHlsFallback, resolvedYoutubeVideoId, false, false);
                }
            }
        }

        // 3. On-device yt-dlp official audio extraction (full track, phone IP)
        if (reqSeq != activeRequestSeq) return null;
        KovaYtDlpEngine.cancelActiveResolve("pf");
        final String targetVid = resolvedYoutubeVideoId.isEmpty() ? null : resolvedYoutubeVideoId;
        final String svcReqId = "svc_" + reqSeq;
        try {
            JSONObject envelope = new JSONObject();
            envelope.put("title", cleanTitle);
            envelope.put("artist", safeArtist);
            envelope.put("durationSec", expectedDur);
            envelope.put("t", cleanTitle);
            envelope.put("a", safeArtist);
            envelope.put("d", expectedDur);
            envelope.put("q", cleanQuery);
            String ytdlpUrl = KovaYtDlpEngine.resolveDirectStreamUrl(app, targetVid, "kova_q::" + envelope.toString(), traceId, "svc", svcReqId);
            if (reqSeq != activeRequestSeq) return null;
            if (ytdlpUrl != null && ytdlpUrl.startsWith("https://")) {
                putCachedStreamUrl(streamCacheKey, ytdlpUrl);
            }
            KovaBetaLogger.logWithTrace(app, ytdlpUrl != null ? "INFO" : "WARN", "SVC_RESOLVE", "tier3_ytdlp", "Tier 3 on-device yt-dlp ok=" + (ytdlpUrl != null) + " skipDirect=" + skipDirectAndMirrors + " videoId=" + (targetVid != null ? targetVid : "SEARCH") + " track=" + cleanTitle + " urlHost=" + KovaYtDlpEngine.extractUrlHostSafe(ytdlpUrl), traceId, null, false);
            return (ytdlpUrl != null && !ytdlpUrl.isEmpty())
                ? new ResolveResult(ytdlpUrl, resolvedYoutubeVideoId, true, false)
                : null;
        } catch (Exception err) {
            if (reqSeq != activeRequestSeq) return null;
            String ytdlpUrl = KovaYtDlpEngine.resolveDirectStreamUrl(app, targetVid, cleanQuery, traceId, "svc", svcReqId);
            if (ytdlpUrl != null && ytdlpUrl.startsWith("https://")) {
                putCachedStreamUrl(streamCacheKey, ytdlpUrl);
            }
            return (ytdlpUrl != null && !ytdlpUrl.isEmpty())
                ? new ResolveResult(ytdlpUrl, resolvedYoutubeVideoId, true, false)
                : null;
        }
    }

    private void retryOrFailHeadless(
        final int reqSeq,
        final int expectedPrepareGen,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final int expectedDurSec,
        final long posMs,
        final boolean allowRetryWithoutDirect,
        final String knownYoutubeVideoId
    ) {
        final int retryPrepareGen;
        synchronized (playerLock) {
            if (reqSeq != activeRequestSeq || expectedPrepareGen != prepareGen.get()) return;
            retryPrepareGen = prepareGen.incrementAndGet();
        }
        releasePlayerOnly(trackId);
        String streamCacheKey = (trackId != null && !trackId.isEmpty())
            ? ("id:" + trackId)
            : ("q:" + ((title != null ? title : "") + "|" + (artist != null ? artist : "")).toLowerCase(Locale.ROOT).trim());
        STREAM_URL_CACHE.remove(streamCacheKey);
        if (allowRetryWithoutDirect) {
            headlessPreparing = true;
            transitionPlayerState(traceId, trackId, "RESOLVING", "retry_skip_direct_and_mirrors");
            bgExec.execute(() -> {
                if (reqSeq != activeRequestSeq || retryPrepareGen != prepareGen.get()) return;
                ResolveResult fresh = resolveDirectStreamUrlFast(reqSeq, traceId, trackId, title, artist, "", expectedDurSec, false, knownYoutubeVideoId, true);
                if (reqSeq != activeRequestSeq || retryPrepareGen != prepareGen.get()) return;
                if (fresh != null && fresh.url != null && !fresh.url.isEmpty()) {
                    startHeadlessSource(reqSeq, traceId, idx, trackId, title, artist, fresh.url, expectedDurSec, posMs, false, fresh.youtubeVideoId);
                } else {
                    handleTrackFailure(idx, trackId, title);
                }
            });
        } else {
            handleTrackFailure(idx, trackId, title);
        }
    }

    private void startHeadlessSource(
        final int reqSeq,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String source,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect
    ) {
        startHeadlessSourceWithHeaders(reqSeq, traceId, idx, trackId, title, artist, source, expectedDurSec, startPositionMs, allowRetryWithoutDirect, null, false, "");
    }

    private void startHeadlessSource(
        final int reqSeq,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String source,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect,
        final String knownYoutubeVideoId
    ) {
        startHeadlessSourceWithHeaders(reqSeq, traceId, idx, trackId, title, artist, source, expectedDurSec, startPositionMs, allowRetryWithoutDirect, null, false, knownYoutubeVideoId);
    }

    private void startHeadlessSourceWithHeaders(
        final int reqSeq,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String source,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect,
        final String headersJson,
        final boolean markNativeStreamHandoff
    ) {
        startHeadlessSourceWithHeaders(reqSeq, traceId, idx, trackId, title, artist, source, expectedDurSec, startPositionMs, allowRetryWithoutDirect, headersJson, markNativeStreamHandoff, "");
    }

    private void startHeadlessSourceWithHeaders(
        final int reqSeq,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String source,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect,
        final String headersJson,
        final boolean markNativeStreamHandoff,
        final String knownYoutubeVideoId
    ) {
        if (reqSeq != activeRequestSeq) return;
        if (Looper.myLooper() != Looper.getMainLooper()) {
            mainHandler.post(() -> startHeadlessSourceWithHeadersOnMain(
                reqSeq, traceId, idx, trackId, title, artist, source, expectedDurSec, startPositionMs,
                allowRetryWithoutDirect, headersJson, markNativeStreamHandoff, knownYoutubeVideoId
            ));
            return;
        }
        startHeadlessSourceWithHeadersOnMain(
            reqSeq, traceId, idx, trackId, title, artist, source, expectedDurSec, startPositionMs,
            allowRetryWithoutDirect, headersJson, markNativeStreamHandoff, knownYoutubeVideoId
        );
    }

    private void scheduleSinglePrepareWatchdog(
        final int reqSeq,
        final int myPrepareGen,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String urlHost,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect,
        final String knownYoutubeVideoId
    ) {
        cancelHeadlessWatchdogs();
        final Runnable watchdog = () -> {
            if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) return;
            synchronized (playerLock) {
                prepareWatchdogRunnable = null;
            }
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "WARN",
                "SVC_PLAYER",
                "prepare_timeout",
                "Prepare timeout (20s) gen=" + myPrepareGen + " track=" + title + " urlHost=" + urlHost + " retry=" + allowRetryWithoutDirect,
                traceId,
                null,
                false
            );
            retryOrFailHeadless(reqSeq, myPrepareGen, traceId, idx, trackId, title, artist, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
        };
        synchronized (playerLock) {
            if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) return;
            prepareWatchdogRunnable = watchdog;
        }
        mainHandler.postDelayed(watchdog, 20000L);
    }

    private void scheduleBufferingWatchdog(
        final int reqSeq,
        final int myPrepareGen,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final int expectedDurSec,
        final long resumePos,
        final boolean allowRetryWithoutDirect,
        final String knownYoutubeVideoId
    ) {
        final Runnable prev;
        final Runnable watchdog = () -> {
            if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || !isPlayingState) return;
            synchronized (playerLock) {
                bufferingWatchdogRunnable = null;
            }
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "WARN",
                "SVC_PLAYER",
                "buffering_timeout",
                "Buffering watchdog fired (18s) gen=" + myPrepareGen + " recovering title=" + title + " posMs=" + resumePos,
                traceId,
                null,
                false
            );
            retryOrFailHeadless(reqSeq, myPrepareGen, traceId, idx, trackId, title, artist, expectedDurSec, resumePos, allowRetryWithoutDirect, knownYoutubeVideoId);
        };
        synchronized (playerLock) {
            prev = bufferingWatchdogRunnable;
            if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) {
                bufferingWatchdogRunnable = null;
                if (prev != null) mainHandler.removeCallbacks(prev);
                return;
            }
            bufferingWatchdogRunnable = watchdog;
        }
        if (prev != null) mainHandler.removeCallbacks(prev);
        mainHandler.postDelayed(watchdog, 18000L);
    }

    private void clearBufferingWatchdog() {
        final Runnable prev;
        synchronized (playerLock) {
            prev = bufferingWatchdogRunnable;
            bufferingWatchdogRunnable = null;
        }
        if (prev != null) mainHandler.removeCallbacks(prev);
    }

    private void startHeadlessSourceWithHeadersOnMain(
        final int reqSeq,
        final String traceId,
        final int idx,
        final String trackId,
        final String title,
        final String artist,
        final String source,
        final int expectedDurSec,
        final long startPositionMs,
        final boolean allowRetryWithoutDirect,
        final String headersJson,
        final boolean markNativeStreamHandoff,
        final String knownYoutubeVideoId
    ) {
        final String urlHost = KovaYtDlpEngine.extractUrlHostSafe(source);
        final long expectedMs = expectedDurSec > 0 ? expectedDurSec * 1000L : 0L;
        final boolean useExoHls = isHlsStreamUrl(source);
        final int myPrepareGen;
        final int prepAttempt;
        final boolean wasAlreadyActive;
        final String effectiveTraceId = traceId != null ? traceId : nextTraceId("svc");

        synchronized (playerLock) {
            if (reqSeq != activeRequestSeq) return;
            wasAlreadyActive = headlessPreparing || headlessPlayer != null || headlessExoPlayer != null;
            if (reqSeq == lastPrepareReqSeq) {
                lastPrepareCountForReq += 1;
            } else {
                lastPrepareReqSeq = reqSeq;
                lastPrepareCountForReq = 1;
            }
            prepAttempt = lastPrepareCountForReq;
            myPrepareGen = prepareGen.incrementAndGet();
        }
        if (prepAttempt > 1) {
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "ANOMALY",
                "SVC_PLAYER",
                "duplicate_prepare",
                "Multiple prepares for one request reqSeq=" + reqSeq + " attempt=" + prepAttempt
                    + " gen=" + myPrepareGen + " wasActive=" + wasAlreadyActive
                    + " trackId=" + (trackId != null ? trackId : "") + " urlHost=" + urlHost + " hls=" + useExoHls,
                effectiveTraceId,
                null,
                false
            );
        }

        try {
            boolean preservePendingPause = pendingPauseWhilePreparing;
            releasePlayerOnly();
            synchronized (playerLock) {
                if (reqSeq != activeRequestSeq || myPrepareGen != prepareGen.get()) return;
                pendingPauseWhilePreparing = preservePendingPause;
                activeHeadlessTrackId = trackId != null ? trackId : "";
                if (markNativeStreamHandoff) {
                    activeNativeStreamTrackId = trackId != null ? trackId : "";
                    activeNativeStreamStartedAtMs = SystemClock.elapsedRealtime();
                }
                activeTraceId = effectiveTraceId;
                headlessActive = true;
                headlessPreparing = true;
                headlessPrepared = false;
            }
            KovaWidgetStore.setHeadlessActive(getApplicationContext(), true);
            transitionPlayerState(effectiveTraceId, trackId, "PREPARING", "gen=" + myPrepareGen + " hls=" + useExoHls + " urlHost=" + urlHost + " expectedMs=" + expectedMs);
            requestAudioFocusForPlayback();

            if (useExoHls) {
                final ExoPlayer exo = new ExoPlayer.Builder(getApplicationContext()).build();
                exo.setWakeMode(C.WAKE_MODE_NETWORK);
                androidx.media3.common.AudioAttributes exoAudioAttrs = new androidx.media3.common.AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build();
                exo.setAudioAttributes(exoAudioAttrs, false);

                final boolean[] readyHandled = new boolean[] { false };
                final Player.Listener listener = new Player.Listener() {
                    @Override
                    public void onPlaybackStateChanged(int playbackState) {
                        if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || exo != headlessExoPlayer) return;
                        if (playbackState == Player.STATE_READY) {
                            if (!readyHandled[0]) {
                                readyHandled[0] = true;
                                cancelHeadlessWatchdogs();
                                long rawDur = C.TIME_UNSET;
                                try { rawDur = exo.getDuration(); } catch (Exception ignored) {}
                                long actualMs = (rawDur != C.TIME_UNSET && rawDur > 0L) ? rawDur : 0L;
                                lastKnownExoDurMs = actualMs;
                                boolean isShortClip = (expectedMs >= 65_000L && actualMs > 0L && actualMs < (expectedMs * 9L) / 10L)
                                    || (actualMs > 0L && actualMs < 65_000L);
                                if (isShortClip) {
                                    String cacheKey = (trackId != null && !trackId.isEmpty())
                                        ? ("id:" + trackId)
                                        : ("q:" + ((title != null ? title : "") + "|" + (artist != null ? artist : "")).toLowerCase(Locale.ROOT).trim());
                                    STREAM_URL_CACHE.remove(cacheKey);
                                    KovaBetaLogger.logWithTrace(
                                        getApplicationContext(),
                                        "ANOMALY",
                                        "SHORT_CLIP",
                                        "short_clip_rejected",
                                        "Rejected short HLS clip trackId=" + trackId + " title=" + title
                                            + " urlHost=" + urlHost + " expectedMs=" + expectedMs + " actualMs=" + actualMs
                                            + " retrySkipDirect=" + allowRetryWithoutDirect,
                                        effectiveTraceId,
                                        null,
                                        false
                                    );
                                    transitionPlayerState(effectiveTraceId, trackId, "ERROR", "short_clip_hls actualMs=" + actualMs + " expectedMs=" + expectedMs);
                                    retryOrFailHeadless(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
                                    return;
                                }
                                consecutiveErrors = 0;
                                headlessActive = true;
                                headlessPreparing = false;
                                headlessPrepared = true;
                                KovaWidgetStore.setHeadlessActive(getApplicationContext(), true);
                                KovaBetaLogger.logWithTrace(
                                    getApplicationContext(),
                                    "INFO",
                                    "SVC_PLAYER",
                                    "prepared",
                                    "Headless ExoPlayer HLS prepared gen=" + myPrepareGen + " idx=" + idx + " trackId=" + trackId + " title=" + title
                                        + " urlHost=" + urlHost + " expectedMs=" + expectedMs + " actualMs=" + actualMs + " seekMs=" + startPositionMs,
                                    effectiveTraceId,
                                    null,
                                    false
                                );
                                if (startPositionMs > 1500L && actualMs > 0L && startPositionMs < (actualMs - 1000L)) {
                                    try {
                                        exo.seekTo(startPositionMs);
                                        lastKnownExoPosMs = startPositionMs;
                                    } catch (Exception ignored) {}
                                }
                                if (pendingPauseWhilePreparing) {
                                    pendingPauseWhilePreparing = false;
                                    isPlayingState = false;
                                    try { exo.pause(); } catch (Exception ignored) {}
                                    KovaWidgetStore.setPlayIntent(getApplicationContext(), false);
                                    releaseLocks();
                                    transitionPlayerState(effectiveTraceId, trackId, "PAUSED", "pendingPauseWhilePreparing_hls");
                                    KovaWidgetStore.updateState(getApplicationContext(), false, idx, title, artist);
                                    promoteForeground(title, artist, false);
                                    return;
                                }
                                isPlayingState = true;
                                KovaWidgetStore.setPlayIntent(getApplicationContext(), true);
                                applyBackendRepeatMode();
                                try { exo.play(); } catch (Exception ignored) {}
                                transitionPlayerState(effectiveTraceId, trackId, "PLAYING", "hls urlHost=" + urlHost + " actualMs=" + actualMs);
                                if (source.startsWith("https://")) {
                                    KovaWidgetStore.updateStreamContext(getApplicationContext(), trackId, title, artist, source, startPositionMs);
                                }
                                KovaWidgetStore.updateState(getApplicationContext(), true, idx, title, artist);
                                promoteForeground(title, artist, true);
                                startProgressTick(reqSeq, myPrepareGen, trackId, title, artist);
                            } else {
                                clearBufferingWatchdog();
                            }
                        } else if (playbackState == Player.STATE_BUFFERING && readyHandled[0] && isPlayingState) {
                            long curPos = 0L;
                            try { curPos = Math.max(0L, exo.getCurrentPosition()); } catch (Exception ignored) {}
                            lastKnownExoPosMs = curPos;
                            KovaBetaLogger.logWithTrace(getApplicationContext(), "WARN", "SVC_PLAYER", "buffering_start", "HLS buffering stall start gen=" + myPrepareGen + " title=" + title + " posMs=" + curPos, effectiveTraceId, null, false);
                            scheduleBufferingWatchdog(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, curPos, allowRetryWithoutDirect, knownYoutubeVideoId);
                        } else if (playbackState == Player.STATE_ENDED) {
                            cancelHeadlessWatchdogs();
                            stopProgressTick();
                            consecutiveErrors = 0;
                            KovaBetaLogger.logWithTrace(getApplicationContext(), "INFO", "SVC_PLAYER", "completed", "Completed HLS idx=" + idx + " title=" + title + " resolving repeat transition", effectiveTraceId, null, false);
                            advanceOnTrackComplete(idx, trackId, title, artist, reqSeq, myPrepareGen);
                        }
                    }

                    @Override
                    public void onPlayerError(PlaybackException error) {
                        if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || exo != headlessExoPlayer) return;
                        cancelHeadlessWatchdogs();
                        stopProgressTick();
                        long curPos = startPositionMs;
                        try { curPos = Math.max(startPositionMs, exo.getCurrentPosition()); } catch (Exception ignored) {}
                        String errCodeName = error != null ? error.getErrorCodeName() : "UNKNOWN";
                        int errCode = error != null ? error.errorCode : -1;
                        transitionPlayerState(effectiveTraceId, trackId, "ERROR", "exo_error code=" + errCode + " name=" + errCodeName);
                        KovaBetaLogger.logWithTrace(getApplicationContext(), "ERROR", "SVC_PLAYER", "exo_error", "ExoPlayer HLS error code=" + errCode + " name=" + errCodeName + " gen=" + myPrepareGen + " title=" + title + " urlHost=" + urlHost + " retry=" + allowRetryWithoutDirect, effectiveTraceId, null, false);
                        retryOrFailHeadless(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, curPos, allowRetryWithoutDirect, knownYoutubeVideoId);
                    }
                };

                synchronized (playerLock) {
                    if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) {
                        releaseSingleExoPlayerSafe(exo, null);
                        return;
                    }
                    headlessExoPlayer = exo;
                    activeExoListener = listener;
                }
                exo.addListener(listener);
                scheduleSinglePrepareWatchdog(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, urlHost, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
                MediaItem mediaItem = new MediaItem.Builder()
                    .setUri(Uri.parse(source))
                    .setMimeType(MimeTypes.APPLICATION_M3U8)
                    .build();
                exo.setMediaItem(mediaItem);
                exo.setPlayWhenReady(false);
                exo.prepare();
                return;
            }

            final MediaPlayer mp = new MediaPlayer();
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );
            Map<String, String> headers = new HashMap<>();
            if (headersJson != null && !headersJson.trim().isEmpty()) {
                try {
                    JSONObject obj = new JSONObject(headersJson);
                    Iterator<String> keys = obj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = obj.optString(k, "");
                        if (k != null && !k.trim().isEmpty() && v != null && !v.trim().isEmpty()) {
                            headers.put(k, v);
                        }
                    }
                } catch (Throwable ignored) {}
            }
            if (!headers.isEmpty() && source.startsWith("http")) {
                mp.setDataSource(getApplicationContext(), Uri.parse(source), headers);
            } else if (!source.startsWith("http") && new File(source).isFile()) {
                try (FileInputStream fis = new FileInputStream(source)) {
                    mp.setDataSource(fis.getFD());
                }
            } else {
                mp.setDataSource(source);
            }

            final MediaPlayer.OnCompletionListener completionListener = player -> {
                if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || player != headlessPlayer) return;
                cancelHeadlessWatchdogs();
                stopProgressTick();
                consecutiveErrors = 0;
                KovaBetaLogger.logWithTrace(getApplicationContext(), "INFO", "SVC_PLAYER", "completed", "Completed idx=" + idx + " title=" + title + " resolving repeat transition", effectiveTraceId, null, false);
                advanceOnTrackComplete(idx, trackId, title, artist, reqSeq, myPrepareGen);
            };

            mp.setOnPreparedListener(player -> {
                if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || player != headlessPlayer) {
                    releaseSingleMediaPlayerSafe(player);
                    return;
                }
                cancelHeadlessWatchdogs();
                int actualMs = 0;
                try { actualMs = player.getDuration(); } catch (Exception ignored) {}
                boolean isShortClip = (expectedMs >= 65_000L && actualMs > 0 && actualMs < (expectedMs * 9L) / 10L)
                    || (actualMs > 0 && actualMs < 65_000L);
                if (isShortClip) {
                    String cacheKey = (trackId != null && !trackId.isEmpty())
                        ? ("id:" + trackId)
                        : ("q:" + ((title != null ? title : "") + "|" + (artist != null ? artist : "")).toLowerCase(Locale.ROOT).trim());
                    STREAM_URL_CACHE.remove(cacheKey);
                    KovaBetaLogger.logWithTrace(
                        getApplicationContext(),
                        "ANOMALY",
                        "SHORT_CLIP",
                        "short_clip_rejected",
                        "Rejected short clip trackId=" + trackId + " title=" + title
                            + " urlHost=" + urlHost + " expectedMs=" + expectedMs + " actualMs=" + actualMs
                            + " retrySkipDirect=" + allowRetryWithoutDirect,
                        effectiveTraceId,
                        null,
                        false
                    );
                    transitionPlayerState(effectiveTraceId, trackId, "ERROR", "short_clip actualMs=" + actualMs + " expectedMs=" + expectedMs);
                    retryOrFailHeadless(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
                    return;
                }
                consecutiveErrors = 0;
                headlessActive = true;
                headlessPreparing = false;
                headlessPrepared = true;
                player.setOnCompletionListener(completionListener);
                KovaWidgetStore.setHeadlessActive(getApplicationContext(), true);
                KovaBetaLogger.logWithTrace(
                    getApplicationContext(),
                    "INFO",
                    "SVC_PLAYER",
                    "prepared",
                    "Headless prepared gen=" + myPrepareGen + " idx=" + idx + " trackId=" + trackId + " title=" + title
                        + " urlHost=" + urlHost + " expectedMs=" + expectedMs + " actualMs=" + actualMs + " seekMs=" + startPositionMs,
                    effectiveTraceId,
                    null,
                    false
                );
                if (startPositionMs > 1500L && actualMs > 0 && startPositionMs < (actualMs - 1000L)) {
                    try {
                        player.seekTo((int) startPositionMs);
                    } catch (Exception ignored) {}
                }
                if (pendingPauseWhilePreparing) {
                    pendingPauseWhilePreparing = false;
                    isPlayingState = false;
                    KovaWidgetStore.setPlayIntent(getApplicationContext(), false);
                    releaseLocks();
                    transitionPlayerState(effectiveTraceId, trackId, "PAUSED", "pendingPauseWhilePreparing");
                    KovaWidgetStore.updateState(getApplicationContext(), false, idx, title, artist);
                    promoteForeground(title, artist, false);
                    return;
                }
                isPlayingState = true;
                KovaWidgetStore.setPlayIntent(getApplicationContext(), true);
                applyBackendRepeatMode();
                player.start();
                transitionPlayerState(effectiveTraceId, trackId, "PLAYING", "urlHost=" + urlHost + " actualMs=" + actualMs);
                if (source.startsWith("https://")) {
                    KovaWidgetStore.updateStreamContext(getApplicationContext(), trackId, title, artist, source, startPositionMs);
                }
                KovaWidgetStore.updateState(getApplicationContext(), true, idx, title, artist);
                promoteForeground(title, artist, true);
                startProgressTick(reqSeq, myPrepareGen, trackId, title, artist);
            });
            mp.setOnInfoListener((player, what, extra) -> {
                if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || player != headlessPlayer) return false;
                if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
                    long curPos = 0L;
                    try { curPos = Math.max(0L, player.getCurrentPosition()); } catch (Exception ignored) {}
                    KovaBetaLogger.logWithTrace(getApplicationContext(), "WARN", "SVC_PLAYER", "buffering_start", "Buffering stall start gen=" + myPrepareGen + " title=" + title + " posMs=" + curPos, effectiveTraceId, null, false);
                    scheduleBufferingWatchdog(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, curPos, allowRetryWithoutDirect, knownYoutubeVideoId);
                } else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
                    clearBufferingWatchdog();
                }
                return false;
            });
            mp.setOnCompletionListener(completionListener);
            mp.setOnErrorListener((player, what, extra) -> {
                if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq || player != headlessPlayer) return true;
                cancelHeadlessWatchdogs();
                stopProgressTick();
                long curPos = startPositionMs;
                try { curPos = Math.max(startPositionMs, player.getCurrentPosition()); } catch (Exception ignored) {}
                transitionPlayerState(effectiveTraceId, trackId, "ERROR", "mp_error what=" + what + " extra=" + extra);
                KovaBetaLogger.logWithTrace(getApplicationContext(), "ERROR", "SVC_PLAYER", "mp_error", "MediaPlayer error what=" + what + " extra=" + extra + " gen=" + myPrepareGen + " title=" + title + " urlHost=" + urlHost + " retry=" + allowRetryWithoutDirect, effectiveTraceId, null, false);
                retryOrFailHeadless(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, curPos, allowRetryWithoutDirect, knownYoutubeVideoId);
                return true;
            });
            synchronized (playerLock) {
                if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) {
                    releaseSingleMediaPlayerSafe(mp);
                    return;
                }
                headlessPlayer = mp;
            }
            scheduleSinglePrepareWatchdog(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, urlHost, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
            mp.prepareAsync();
        } catch (Exception err) {
            if (myPrepareGen != prepareGen.get() || reqSeq != activeRequestSeq) return;
            cancelHeadlessWatchdogs();
            transitionPlayerState(effectiveTraceId, trackId, "ERROR", "start_exception=" + err.getMessage());
            KovaBetaLogger.logWithTrace(getApplicationContext(), "ERROR", "SVC_PLAYER", "start_exception", "startHeadlessSource exception=" + err.getMessage(), effectiveTraceId, null, false);
            retryOrFailHeadless(reqSeq, myPrepareGen, effectiveTraceId, idx, trackId, title, artist, expectedDurSec, startPositionMs, allowRetryWithoutDirect, knownYoutubeVideoId);
        }
    }

    private void handleTrackFailure(int idx, String trackId, String title) {
        cancelHeadlessWatchdogs();
        stopProgressTick();
        headlessPreparing = false;
        consecutiveErrors += 1;
        String safeTrackId = (trackId != null && !trackId.isEmpty())
            ? trackId
            : KovaWidgetStore.getCurrentTrackId(getApplicationContext());
        transitionPlayerState(activeTraceId, safeTrackId, "ERROR", "handleTrackFailure consecutive=" + consecutiveErrors);
        KovaBetaLogger.logWithTrace(
            getApplicationContext(),
            "ERROR",
            "SVC_PLAYER",
            "track_failure",
            "handleTrackFailure idx=" + idx + " trackId=" + safeTrackId + " title=" + title + " consecutive=" + consecutiveErrors,
            activeTraceId,
            null,
            false
        );
        if (consecutiveErrors < 3) {
            repeatsDoneForCurrent = 0;
            playHeadlessTrackAt(idx + 1, 0L, true);
            return;
        }
        consecutiveErrors = 0;
        repeatsDoneForCurrent = 0;
        isPlayingState = false;
        headlessActive = false;
        activeHeadlessTrackId = "";
        KovaWidgetStore.setHeadlessActive(getApplicationContext(), false);
        releaseLocks();
        KovaWidgetStore.updateState(getApplicationContext(), false, idx, title, "Tap play to retry");
        promoteForeground(title, "Tap play to retry", false);
    }

    private void stopQueueAtEnd(int idx, String title) {
        repeatsDoneForCurrent = 0;
        isPlayingState = false;
        headlessActive = false;
        headlessPreparing = false;
        activeHeadlessTrackId = "";
        KovaWidgetStore.setHeadlessActive(getApplicationContext(), false);
        KovaWidgetStore.setPlayIntent(getApplicationContext(), false);
        releaseLocks();
        KovaWidgetStore.updateState(getApplicationContext(), false, idx, title, "Queue finished");
        promoteForeground(title, "Queue finished", false);
    }

    private void advanceOnTrackComplete(int idx, String trackId, String title) {
        advanceOnTrackComplete(idx, trackId, title, KovaWidgetStore.getArtist(this), activeRequestSeq, prepareGen.get());
    }

    private void advanceOnTrackComplete(final int idx, final String trackId, final String title, final String artist, final int reqSeq, final int myPrepareGen) {
        int n = KovaWidgetStore.getTracks(getApplicationContext()).length();
        if (n <= 0) {
            stopQueueAtEnd(idx, title);
            return;
        }
        int mode = KovaWidgetStore.getRepeatMode(getApplicationContext());
        int count = KovaWidgetStore.getRepeatCount(getApplicationContext());
        if (mode == KovaWidgetStore.REPEAT_ONE) {
            if (count < 0 || repeatsDoneForCurrent < count) {
                if (count >= 0) repeatsDoneForCurrent += 1;
                final boolean sameTrack = trackId != null && !trackId.isEmpty() && trackId.equals(activeHeadlessTrackId);
                final ExoPlayer exo;
                final MediaPlayer mp;
                synchronized (playerLock) {
                    exo = headlessExoPlayer;
                    mp = headlessPlayer;
                }
                if (sameTrack && (exo != null || mp != null)) {
                    boolean replayed = false;
                    if (exo != null) {
                        try {
                            isPlayingState = true;
                            headlessActive = true;
                            headlessPreparing = false;
                            headlessPrepared = true;
                            lastKnownExoPosMs = 0L;
                            KovaWidgetStore.updateState(getApplicationContext(), true, idx, title, artist, 0L);
                            runOnMain(() -> {
                                try {
                                    if (exo == headlessExoPlayer && reqSeq == activeRequestSeq && myPrepareGen == prepareGen.get()) {
                                        exo.seekTo(0L);
                                        exo.setPlayWhenReady(true);
                                        exo.play();
                                        promoteForeground(title, artist, true, true);
                                        startProgressTick(reqSeq, myPrepareGen, trackId, title, artist);
                                    }
                                } catch (Throwable err) {
                                    KovaBetaLogger.logWithTrace(getApplicationContext(), "WARN", "SVC_PLAYER", "repeat_one_exo_replay_err", "Falling back to full reload err=" + err.getMessage(), activeTraceId, null, false);
                                    playHeadlessTrackAt(idx, 0L, true);
                                }
                            });
                            replayed = true;
                            KovaBetaLogger.logWithTrace(getApplicationContext(), "INFO", "SVC_PLAYER", "repeat_one_instant_replay", "Instant ExoPlayer replay idx=" + idx + " done=" + repeatsDoneForCurrent + " count=" + count, activeTraceId, null, false);
                        } catch (Throwable err) {
                            replayed = false;
                        }
                    } else if (mp != null) {
                        try {
                            mp.seekTo(0);
                            mp.start();
                            isPlayingState = true;
                            headlessActive = true;
                            headlessPreparing = false;
                            headlessPrepared = true;
                            KovaWidgetStore.updateState(getApplicationContext(), true, idx, title, artist, 0L);
                            promoteForeground(title, artist, true, true);
                            startProgressTick(reqSeq, myPrepareGen, trackId, title, artist);
                            replayed = true;
                            KovaBetaLogger.logWithTrace(getApplicationContext(), "INFO", "SVC_PLAYER", "repeat_one_instant_replay", "Instant MediaPlayer replay idx=" + idx + " done=" + repeatsDoneForCurrent + " count=" + count, activeTraceId, null, false);
                        } catch (Throwable err) {
                            replayed = false;
                        }
                    }
                    if (replayed) {
                        return;
                    }
                }
                playHeadlessTrackAt(idx, 0L, true);
                return;
            }
            repeatsDoneForCurrent = 0;
            if (idx + 1 < n) {
                playHeadlessTrackAt(idx + 1, 0L, true);
            } else {
                stopQueueAtEnd(idx, title);
            }
            return;
        }
        if (mode == KovaWidgetStore.REPEAT_ALL) {
            if (idx >= n - 1) {
                if (count >= 0 && repeatsDoneForCurrent >= count) {
                    stopQueueAtEnd(idx, title);
                    return;
                }
                if (count >= 0) repeatsDoneForCurrent += 1;
            }
            Integer next = KovaWidgetStore.nextOnComplete(idx, n, KovaWidgetStore.REPEAT_ALL);
            if (next == null) {
                stopQueueAtEnd(idx, title);
            } else {
                playHeadlessTrackAt(next, 0L, true);
            }
            return;
        }
        repeatsDoneForCurrent = 0;
        Integer next = KovaWidgetStore.nextOnComplete(idx, n, KovaWidgetStore.REPEAT_OFF);
        if (next == null) {
            stopQueueAtEnd(idx, title);
        } else {
            playHeadlessTrackAt(next, 0L, true);
        }
    }

    private void playHeadlessTrackAt(final int targetIdx, final long startPositionMs, final boolean allowDirect) {
        final JSONArray tracks = KovaWidgetStore.getTracks(this);
        if (tracks.length() == 0) {
            isPlayingState = false;
            headlessActive = false;
            headlessPreparing = false;
            KovaWidgetStore.setHeadlessActive(this, false);
            KovaWidgetStore.setPlayIntent(this, false);
            releaseLocks();
            promoteForeground(KovaWidgetStore.getTitle(this), "Open KOVA to load songs", false);
            return;
        }
        final int idx = ((targetIdx % tracks.length()) + tracks.length()) % tracks.length();
        final JSONObject track = tracks.optJSONObject(idx);
        if (track == null) return;

        final String id = track.optString("id", "");
        final String title = track.optString("title", "KOVA Track");
        final String artist = track.optString("artist", "");
        final int expectedDurSec = track.optInt("durationSec", KovaWidgetStore.getDurationSec(this));
        final String knownYoutubeVideoId = extractTrackYoutubeVideoId(track);
        String savedDirect = track.optString("directUrl", "");
        if ((savedDirect == null || !savedDirect.startsWith("https://"))
            && id.equals(KovaWidgetStore.getCurrentTrackId(this))) {
            savedDirect = KovaWidgetStore.getCurrentStreamUrl(this);
        }
        savedDirect = unwrapDirectCdnUrl(savedDirect);
        final String finalDirect = savedDirect;
        final int reqSeq;
        synchronized (playerLock) {
            reqSeq = ++activeRequestSeq;
            prepareGen.incrementAndGet();
        }
        final String traceId = nextTraceId("wgt");
        activeTraceId = traceId;
        KovaYtDlpEngine.cancelActiveResolve("svc");
        KovaYtDlpEngine.cancelActiveResolve("pf");

        isPlayingState = false;
        activeHeadlessTrackId = id != null ? id : "";
        headlessActive = true;
        headlessPreparing = true;
        headlessPrepared = false;
        pendingPauseWhilePreparing = false;
        KovaWidgetStore.setHeadlessActive(this, true);
        KovaWidgetStore.setPlayIntent(this, true);
        acquireLocks();
        transitionPlayerState(traceId, id, "RESOLVING", "playHeadlessTrackAt idx=" + idx + " expectedDurSec=" + expectedDurSec);
        KovaWidgetStore.updateState(this, false, idx, title, "Loading…");
        promoteForeground(title, "Loading…", false);

        bgExec.execute(() -> {
            if (reqSeq != activeRequestSeq) return;
            ResolveResult res = resolveDirectStreamUrlFast(reqSeq, traceId, id, title, artist, finalDirect, expectedDurSec, allowDirect, knownYoutubeVideoId, false);
            if (reqSeq != activeRequestSeq) return;
            if (res == null || res.url == null || res.url.isEmpty()) {
                handleTrackFailure(idx, id, title);
                return;
            }
            boolean canRetryViaYtDlp = !res.fromYtDlp && !res.fromOffline;
            startHeadlessSource(reqSeq, traceId, idx, id, title, artist, res.url, expectedDurSec, startPositionMs, canRetryViaYtDlp, res.youtubeVideoId);
        });
    }

    private void startHandoffPlayback(Intent intent) {
        if (intent != null) {
            if (intent.hasExtra("repeatMode")) {
                KovaWidgetStore.setRepeatMode(this, intent.getIntExtra("repeatMode", KovaWidgetStore.getRepeatMode(this)));
            }
            if (intent.hasExtra("repeatCount")) {
                KovaWidgetStore.setRepeatCount(this, intent.getIntExtra("repeatCount", KovaWidgetStore.getRepeatCount(this)));
            }
        }
        final String trackId = intent != null && intent.getStringExtra("trackId") != null
            ? intent.getStringExtra("trackId")
            : KovaWidgetStore.getCurrentTrackId(this);
        int resolvedIdx = KovaWidgetStore.getCurrentIndex(this);
        int expectedDurSec = KovaWidgetStore.getDurationSec(this);
        String knownYtVid = intent != null ? intent.getStringExtra("youtubeVideoId") : "";
        if (!isValidYoutubeVideoId(knownYtVid)) knownYtVid = "";
        if (trackId != null && !trackId.isEmpty()) {
            JSONArray tracks = KovaWidgetStore.getTracks(this);
            for (int i = 0; i < tracks.length(); i++) {
                JSONObject item = tracks.optJSONObject(i);
                if (item != null && trackId.equals(item.optString("id", ""))) {
                    resolvedIdx = i;
                    int tdur = item.optInt("durationSec", 0);
                    if (tdur > 0) expectedDurSec = tdur;
                    if (knownYtVid.isEmpty()) {
                        knownYtVid = extractTrackYoutubeVideoId(item);
                    }
                    break;
                }
            }
        }
        final int curIdx = resolvedIdx;
        final int finalExpectedDurSec = expectedDurSec;
        final String finalKnownYtVid = knownYtVid;
        final String title = intent != null && intent.getStringExtra("title") != null && !intent.getStringExtra("title").isEmpty()
            ? intent.getStringExtra("title")
            : KovaWidgetStore.getTitle(this);
        final String artist = intent != null && intent.getStringExtra("artist") != null
            ? intent.getStringExtra("artist")
            : KovaWidgetStore.getArtist(this);
        String rawStream = intent != null && intent.getStringExtra("streamUrl") != null && intent.getStringExtra("streamUrl").startsWith("https://")
            ? intent.getStringExtra("streamUrl")
            : KovaWidgetStore.getCurrentStreamUrl(this);
        final String streamUrl = unwrapDirectCdnUrl(rawStream);
        final long storedPosMs = KovaWidgetStore.getCurrentPositionMs(this);
        final String storedTid = KovaWidgetStore.getCurrentTrackId(this);
        final long intentPosMs = intent != null ? intent.getLongExtra("positionMs", storedPosMs) : storedPosMs;
        final long posMs = (intentPosMs <= 0L && trackId != null && trackId.equals(storedTid) && storedPosMs > 0L)
            ? storedPosMs
            : Math.max(0L, intentPosMs);

        final int reqSeq;
        final String traceId;
        synchronized (playerLock) {
            reqSeq = ++activeRequestSeq;
            prepareGen.incrementAndGet();
            traceId = nextTraceId("ho");
            activeTraceId = traceId;
            activeHeadlessTrackId = trackId != null ? trackId : "";
            repeatsDoneForCurrent = 0;
            isPlayingState = false;
            headlessActive = true;
            headlessPreparing = true;
            headlessPrepared = false;
            pendingPauseWhilePreparing = false;
        }
        KovaYtDlpEngine.cancelActiveResolve("svc");
        KovaYtDlpEngine.cancelActiveResolve("pf");
        KovaYtDlpEngine.cancelActiveResolve("wv");
        boolean hasNativeOffline = trackId != null && !trackId.isEmpty() && KovaYtDlpEngine.findCachedAudio(this, trackId) != null;
        boolean hasImmediateStream = hasNativeOffline || (streamUrl != null && streamUrl.startsWith("https://"));
        KovaWidgetStore.setHeadlessActive(this, true);
        KovaWidgetStore.setPlayIntent(this, true);
        acquireLocks();
        transitionPlayerState(traceId, trackId, "RESOLVING", "handoff hasImmediate=" + hasImmediateStream + " offline=" + hasNativeOffline + " expectedDurSec=" + finalExpectedDurSec);
        String initialSub = hasNativeOffline ? (artist.isEmpty() ? "Offline Cache" : artist) : "Loading…";
        promoteForeground(title, initialSub, hasNativeOffline);
        KovaWidgetStore.updateState(this, hasNativeOffline, curIdx, title, initialSub, Math.max(0L, posMs));

        bgExec.execute(() -> {
            if (reqSeq != activeRequestSeq) return;
            ResolveResult res = resolveDirectStreamUrlFast(reqSeq, traceId, trackId, title, artist, streamUrl, finalExpectedDurSec, true, finalKnownYtVid, false);
            if (reqSeq != activeRequestSeq) return;
            if (res == null || res.url == null || res.url.isEmpty()) {
                handleTrackFailure(curIdx, trackId, title);
                return;
            }
            boolean canRetryViaYtDlp = !res.fromYtDlp && !res.fromOffline;
            startHeadlessSource(reqSeq, traceId, curIdx, trackId, title, artist, res.url, finalExpectedDurSec, posMs, canRetryViaYtDlp, res.youtubeVideoId);
        });
    }

    private void seekHeadlessTo(long posMs) {
        long clamped = Math.max(0L, posMs);
        if (hasActiveBackend() && headlessPrepared) {
            try {
                seekBackend(clamped);
                String curTid = (activeHeadlessTrackId != null && !activeHeadlessTrackId.isEmpty())
                    ? activeHeadlessTrackId
                    : KovaWidgetStore.getCurrentTrackId(getApplicationContext());
                if (curTid != null && !curTid.isEmpty()) {
                    KovaWidgetStore.updateStreamContext(getApplicationContext(), curTid, null, null, "", clamped);
                }
                updateMediaSession(
                    KovaWidgetStore.getTitle(this),
                    KovaWidgetStore.getArtist(this),
                    KovaWidgetStore.getPlaylistName(this),
                    isPlayingState
                );
            } catch (Exception ignored) {}
        }
    }

    private void handleCommand(String action, int explicitIndex) {
        if (ACTION_WIDGET_CYCLE_PLAYLIST.equals(action)) {
            if (MainActivity.isForegroundVisible() && !headlessActive) {
                MainActivity.dispatchJsMediaEvent("kova-widget-cycle-playlist");
                return;
            }
            boolean keepAudioPlaying = headlessActive && (isPlayingState || headlessPreparing || hasActiveBackend());
            String nextName = KovaWidgetStore.cyclePlaylistHeadless(this, keepAudioPlaying);
            if (nextName != null && !keepAudioPlaying) {
                playHeadlessTrackAt(0, 0L, true);
            }
            return;
        }

        // Route commands to WebView when it is genuinely alive and owning playback (foreground OR backgrounded WebView session).
        if (!headlessActive && MainActivity.isActiveInstanceAlive() && (MainActivity.isForegroundVisible() || isPlayingState || ACTION_PAUSE.equals(action))) {
            if (ACTION_WIDGET_PLAY_PAUSE.equals(action) || ACTION_PLAY_PAUSE.equals(action)) {
                MainActivity.dispatchJsMediaEvent("kova-media-play-pause");
            } else if (ACTION_PLAY.equals(action)) {
                MainActivity.dispatchJsMediaEvent("kova-media-play");
            } else if (ACTION_PAUSE.equals(action)) {
                MainActivity.dispatchJsMediaEvent("kova-media-pause");
                isPlayingState = false;
                releaseLocks();
                promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), false);
            } else if (ACTION_WIDGET_NEXT.equals(action) || ACTION_NEXT.equals(action)) {
                MainActivity.dispatchJsMediaEvent("kova-media-next");
            } else if (ACTION_WIDGET_PREV.equals(action) || ACTION_PREV.equals(action)) {
                MainActivity.dispatchJsMediaEvent("kova-media-prev");
            } else if (ACTION_WIDGET_PLAY_INDEX.equals(action) && explicitIndex >= 0) {
                String plId = KovaWidgetStore.getCurrentPlaylistId(this);
                String tId = "";
                try {
                    JSONArray wTracks = KovaWidgetStore.getTracks(this);
                    JSONObject wObj = wTracks.optJSONObject(explicitIndex);
                    if (wObj != null) tId = wObj.optString("id", "");
                } catch (Throwable ignored) {}
                KovaWidgetStore.updateState(this, true, explicitIndex, null, null);
                MainActivity.dispatchJsWidgetPlayIndex(explicitIndex, tId, plId);
            }
            return;
        }

        // Headless mode: plays reliably from Android widgets/notification even when app is closed!
        int curIdx = KovaWidgetStore.getCurrentIndex(this);
        consecutiveErrors = 0;
        if (ACTION_WIDGET_PLAY_INDEX.equals(action) && explicitIndex >= 0) {
            repeatsDoneForCurrent = 0;
            playHeadlessTrackAt(explicitIndex, 0L, true);
        } else if (ACTION_WIDGET_NEXT.equals(action) || ACTION_NEXT.equals(action)) {
            repeatsDoneForCurrent = 0;
            playHeadlessTrackAt(curIdx + 1, 0L, true);
        } else if (ACTION_WIDGET_PREV.equals(action) || ACTION_PREV.equals(action)) {
            repeatsDoneForCurrent = 0;
            playHeadlessTrackAt(curIdx - 1, 0L, true);
        } else if (ACTION_PAUSE.equals(action)) {
            pausedByTransientFocus = false;
            if (hasActiveBackend() && headlessPrepared) {
                pauseBackend();
            } else if (hasActiveBackend() || headlessPreparing) {
                pendingPauseWhilePreparing = true;
            }
            isPlayingState = false;
            KovaWidgetStore.setPlayIntent(this, false);
            stopProgressTick();
            releaseLocks();
            KovaWidgetStore.updateState(this, false, curIdx, null, null);
            promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), false);
        } else if (ACTION_WIDGET_PLAY_PAUSE.equals(action) || ACTION_PLAY_PAUSE.equals(action) || ACTION_PLAY.equals(action)) {
            long nowElapsed = SystemClock.elapsedRealtime();
            if (ACTION_WIDGET_PLAY_PAUSE.equals(action) || ACTION_PLAY_PAUSE.equals(action)) {
                if (nowElapsed - lastWidgetToggleAtMs < WIDGET_TOGGLE_DEBOUNCE_MS) {
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_CMD", "Debounced rapid play/pause tap action=" + action);
                    return;
                }
                lastWidgetToggleAtMs = nowElapsed;
            }
            if (headlessPreparing || (hasActiveBackend() && !headlessPrepared)) {
                boolean playWhenReady;
                if (ACTION_PLAY.equals(action)) {
                    pendingPauseWhilePreparing = false;
                    playWhenReady = true;
                } else {
                    pendingPauseWhilePreparing = !pendingPauseWhilePreparing;
                    playWhenReady = !pendingPauseWhilePreparing;
                }
                KovaWidgetStore.setPlayIntent(this, playWhenReady);
                String statusLabel = playWhenReady ? "Loading…" : "Paused (loading…)";
                KovaBetaLogger.logWithTrace(
                    getApplicationContext(),
                    "INFO",
                    "SVC_CMD",
                    "toggled_play_when_ready",
                    "Toggled playWhenReady=" + playWhenReady + " while loading action=" + action,
                    activeTraceId,
                    null,
                    false
                );
                KovaWidgetStore.updateState(this, false, curIdx, KovaWidgetStore.getTitle(this), statusLabel);
                promoteForeground(KovaWidgetStore.getTitle(this), statusLabel, false, playWhenReady);
            } else if (hasActiveBackend()) {
                boolean currentlyPlaying = isBackendPlaying();
                if (currentlyPlaying && !ACTION_PLAY.equals(action)) {
                    pausedByTransientFocus = false;
                    pauseBackend();
                    isPlayingState = false;
                    KovaWidgetStore.setPlayIntent(this, false);
                    stopProgressTick();
                    releaseLocks();
                    KovaWidgetStore.updateState(this, false, curIdx, null, null);
                    promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), false);
                } else {
                    try {
                        pausedByTransientFocus = false;
                        requestAudioFocusForPlayback();
                        startBackend();
                        isPlayingState = true;
                        KovaWidgetStore.setPlayIntent(this, true);
                        acquireLocks();
                        KovaWidgetStore.updateState(this, true, curIdx, null, null);
                        promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), true);
                        String curTid = (activeHeadlessTrackId != null && !activeHeadlessTrackId.isEmpty())
                            ? activeHeadlessTrackId
                            : KovaWidgetStore.getCurrentTrackId(this);
                        startProgressTick(activeRequestSeq, prepareGen.get(), curTid, KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this));
                    } catch (Exception ignored) {
                        playHeadlessTrackAt(curIdx, 0L, true);
                    }
                }
            } else {
                playHeadlessTrackAt(curIdx, KovaWidgetStore.getCurrentPositionMs(this), true);
            }
        }
    }

    private static boolean isPrivateOrDisallowedIp(InetAddress addr) {
        if (addr == null) return true;
        if (addr.isLoopbackAddress() || addr.isAnyLocalAddress() || addr.isLinkLocalAddress()
            || addr.isSiteLocalAddress() || addr.isMulticastAddress()) {
            return true;
        }
        byte[] b = addr.getAddress();
        if (b != null && b.length == 4) {
            int o0 = b[0] & 0xFF;
            int o1 = b[1] & 0xFF;
            // 0.0.0.0/8, 100.64.0.0/10 (CGNAT), 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16, 10.0.0.0/8
            if (o0 == 0 || o0 == 10 || o0 == 127) return true;
            if (o0 == 100 && o1 >= 64 && o1 <= 127) return true;
            if (o0 == 169 && o1 == 254) return true;
            if (o0 == 172 && o1 >= 16 && o1 <= 31) return true;
            if (o0 == 192 && o1 == 168) return true;
        } else if (b != null && b.length == 16) {
            // IPv6 unique local fc00::/7
            if ((b[0] & 0xFE) == 0xFC) return true;
        }
        return false;
    }

    private static boolean isSafeArtworkUrlAndHost(String rawUrl, boolean resolveDns) {
        if (rawUrl == null) return false;
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || trimmed.length() > 2048 || !trimmed.startsWith("https://")) return false;
        try {
            URI uri = new URI(trimmed);
            String scheme = uri.getScheme();
            if (scheme == null || !"https".equalsIgnoreCase(scheme)) return false;
            if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) return false;
            String host = uri.getHost();
            if (host == null || host.isEmpty()) return false;
            String low = host.toLowerCase(Locale.ROOT);
            if ("localhost".equals(low) || low.endsWith(".localhost") || low.endsWith(".local")
                || "127.0.0.1".equals(low) || "::1".equals(low) || "[::1]".equals(low)) {
                return false;
            }
            if (resolveDns) {
                InetAddress[] addrs = InetAddress.getAllByName(host);
                if (addrs == null || addrs.length == 0) return false;
                for (InetAddress addr : addrs) {
                    if (isPrivateOrDisallowedIp(addr)) return false;
                }
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static Bitmap decodeSampledArtwork(byte[] data, int maxEdgePx) {
        if (data == null || data.length == 0) return null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, bounds);
            int w = bounds.outWidth;
            int h = bounds.outHeight;
            if (w <= 0 || h <= 0) return null;
            int inSample = 1;
            int longest = Math.max(w, h);
            while ((longest / inSample) > maxEdgePx && inSample < 64) {
                inSample *= 2;
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = inSample;
            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            return BitmapFactory.decodeByteArray(data, 0, data.length, opts);
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static Bitmap getCachedArtworkForCurrent(Context ctx) {
        if (ctx == null) return null;
        String coverUrl = KovaWidgetStore.getCoverUrl(ctx);
        if (coverUrl == null || coverUrl.isEmpty()) return null;
        return ARTWORK_CACHE.get(coverUrl);
    }

    private Bitmap getCachedArtworkForCurrent() {
        return getCachedArtworkForCurrent(getApplicationContext());
    }

    private void ensureArtworkLoaded(final String coverUrl) {
        if (coverUrl == null || coverUrl.isEmpty()) return;
        if (!isSafeArtworkUrlAndHost(coverUrl, false)) return;
        if (ARTWORK_CACHE.get(coverUrl) != null) return;
        if (coverUrl.equals(pendingArtworkUrl)) return;
        pendingArtworkUrl = coverUrl;
        bgExec.execute(() -> {
            Bitmap decoded = null;
            try {
                String currentUrl = coverUrl;
                for (int hop = 0; hop <= 3; hop++) {
                    if (!isSafeArtworkUrlAndHost(currentUrl, true)) {
                        currentUrl = null;
                        break;
                    }
                    HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    conn.setRequestProperty("User-Agent", "KOVA-Android/1.0");
                    try {
                        int code = conn.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String loc = conn.getHeaderField("Location");
                            if (loc == null || loc.trim().isEmpty()) {
                                currentUrl = null;
                                break;
                            }
                            URI nextUri = new URI(currentUrl).resolve(loc.trim());
                            currentUrl = nextUri.toString();
                            continue;
                        }
                        if (code != HttpURLConnection.HTTP_OK) {
                            currentUrl = null;
                            break;
                        }
                        int contentLen = conn.getContentLength();
                        if (contentLen > ARTWORK_MAX_BYTES) {
                            currentUrl = null;
                            break;
                        }
                        try (InputStream is = conn.getInputStream();
                             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                            byte[] buf = new byte[8192];
                            int total = 0;
                            int n;
                            while ((n = is.read(buf)) >= 0) {
                                total += n;
                                if (total > ARTWORK_MAX_BYTES) {
                                    total = -1;
                                    break;
                                }
                                if (n > 0) bos.write(buf, 0, n);
                            }
                            if (total > 0) {
                                decoded = decodeSampledArtwork(bos.toByteArray(), ARTWORK_MAX_EDGE_PX);
                            }
                        }
                        break;
                    } finally {
                        try { conn.disconnect(); } catch (Throwable ignored) {}
                    }
                }
            } catch (Throwable ignored) {}
            final Bitmap finalBmp = decoded;
            runOnMain(() -> {
                if (coverUrl.equals(pendingArtworkUrl)) {
                    pendingArtworkUrl = "";
                }
                if (finalBmp == null) return;
                ARTWORK_CACHE.put(coverUrl, finalBmp);
                String activeCover = KovaWidgetStore.getCoverUrl(getApplicationContext());
                if (!coverUrl.equals(activeCover)) return;
                KovaWidgetStore.notifyWidgets(getApplicationContext(), false);
                if (activeInstance != this || !notifPosted) return;
                String t = lastNotifTitle != null && !lastNotifTitle.isEmpty()
                    ? lastNotifTitle
                    : KovaWidgetStore.getTitle(getApplicationContext());
                String a = lastNotifArtist != null ? lastNotifArtist : KovaWidgetStore.getArtist(getApplicationContext());
                updateMediaSession(t, a, KovaWidgetStore.getPlaylistName(getApplicationContext()), isPlayingState);
                try {
                    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.notify(NOTIFICATION_ID, buildNotification(t, a, isPlayingState, lastNotifOngoing));
                    }
                } catch (Throwable ignored) {}
            });
        });
    }

    private void applyBackendRepeatMode() {
        final int mode = KovaWidgetStore.getRepeatMode(getApplicationContext());
        final int count = KovaWidgetStore.getRepeatCount(getApplicationContext());
        final boolean nativeLoopOne = (mode == KovaWidgetStore.REPEAT_ONE && count < 0);
        final ExoPlayer exo;
        final MediaPlayer mp;
        synchronized (playerLock) {
            exo = headlessExoPlayer;
            mp = headlessPlayer;
        }
        if (exo != null) {
            runOnMain(() -> {
                try {
                    if (exo == headlessExoPlayer) {
                        exo.setRepeatMode(nativeLoopOne ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
                    }
                } catch (Throwable ignored) {}
            });
        }
        if (mp != null) {
            try {
                mp.setLooping(nativeLoopOne);
            } catch (Throwable ignored) {}
        }
    }

    public static void resetRepeatsAndRefreshNotificationIfRunning(Context ctx) {
        KovaMediaPlaybackService inst = activeInstance;
        if (inst == null) return;
        inst.repeatsDoneForCurrent = 0;
        inst.applyBackendRepeatMode();
        inst.runOnMain(() -> {
            try {
                if (activeInstance != inst) return;
                Context safeCtx = ctx != null ? ctx : inst.getApplicationContext();
                String t = inst.lastNotifTitle != null && !inst.lastNotifTitle.isEmpty()
                    ? inst.lastNotifTitle
                    : KovaWidgetStore.getTitle(safeCtx);
                String a = inst.lastNotifArtist != null ? inst.lastNotifArtist : KovaWidgetStore.getArtist(safeCtx);
                inst.updateMediaSession(t, a, KovaWidgetStore.getPlaylistName(safeCtx), inst.isPlayingState);
                if (inst.notifPosted) {
                    NotificationManager nm = (NotificationManager) inst.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.notify(NOTIFICATION_ID, inst.buildNotification(t, a, inst.isPlayingState, inst.lastNotifOngoing));
                    }
                }
            } catch (Throwable ignored) {}
        });
    }

    private void closePlaybackAndNotification() {
        synchronized (playerLock) {
            activeRequestSeq += 1;
            prepareGen.incrementAndGet();
        }
        pausedByTransientFocus = false;
        repeatsDoneForCurrent = 0;
        isPlayingState = false;
        notifPosted = false;
        stopHeadlessPlayer();
        KovaWidgetStore.setPlayIntent(getApplicationContext(), false);
        KovaWidgetStore.updateState(getApplicationContext(), false, -1, null, null);
        if (MainActivity.isActiveInstanceAlive()) {
            MainActivity.dispatchJsMediaEvent("kova-media-pause");
        }
        releaseLocks();
        if (mediaSession != null) {
            try { mediaSession.setActive(false); } catch (Exception ignored) {}
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    private void updateMediaSession(String title, String artist, String album, boolean isPlaying) {
        if (mediaSession == null) return;
        try {
            long durMs = Math.max(0L, KovaWidgetStore.getDurationSec(this) * 1000L);
            long posMs = KovaWidgetStore.getCurrentPositionMs(this);
            if (hasActiveBackend() && headlessPrepared) {
                long cur = getBackendPositionMs();
                if (cur >= 0L) posMs = cur;
                long d = getBackendDurationMs();
                if (d > 0L) durMs = d;
            }
            String safeTitle = title != null && !title.isEmpty() ? title : "KOVA Studio Audio";
            String safeArtist = artist != null && !artist.isEmpty() ? artist : "KOVA";
            String safeAlbum = album != null && !album.isEmpty() ? album : "KOVA";
            MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, safeTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, safeArtist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, safeAlbum);
            if (durMs > 0L) {
                meta.putLong(MediaMetadata.METADATA_KEY_DURATION, durMs);
            }
            Bitmap art = getCachedArtworkForCurrent();
            if (art != null) {
                meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
                meta.putBitmap(MediaMetadata.METADATA_KEY_ART, art);
            }
            mediaSession.setMetadata(meta.build());

            long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_STOP
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SEEK_TO;
            int pbState = isPlaying
                ? PlaybackState.STATE_PLAYING
                : (headlessPreparing ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PAUSED);
            int repMode = KovaWidgetStore.getRepeatMode(this);
            PlaybackState.CustomAction repeatAction = new PlaybackState.CustomAction.Builder(
                CUSTOM_ACTION_CYCLE_REPEAT,
                KovaWidgetStore.getRepeatLabel(repMode),
                KovaWidgetStore.getRepeatIconRes(repMode)
            ).build();
            PlaybackState.CustomAction stopAction = new PlaybackState.CustomAction.Builder(
                CUSTOM_ACTION_STOP,
                "Close",
                R.drawable.kova_ic_close
            ).build();
            PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .addCustomAction(repeatAction)
                .addCustomAction(stopAction)
                .setState(pbState, posMs >= 0L ? posMs : PlaybackState.PLAYBACK_POSITION_UNKNOWN, isPlaying ? 1.0f : 0.0f)
                .build();
            mediaSession.setPlaybackState(state);
            if (!mediaSession.isActive()) {
                mediaSession.setActive(true);
            }
        } catch (Exception ignored) {}
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "KOVA Background Audio",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Keeps KOVA music playing while screen is off or app is closed");
            channel.setShowBadge(false);
            channel.setSound(null, null);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    private void acquireLocks() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "KOVA:MediaPlaybackWakeLock");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null) {
                // Re-acquire with fresh 60-minute lease so long background sessions never silently drop CPU wake lock.
                wakeLock.acquire(60L * 60L * 1000L);
            }
        } catch (Exception ignored) {}

        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "KOVA:MediaWifiLock");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseLocks() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) {}
        try { if (wifiLock != null && wifiLock.isHeld()) wifiLock.release(); } catch (Exception ignored) {}
    }

    private PendingIntent actionPendingIntent(String action, int reqCode) {
        return actionPendingIntent(action, reqCode, false);
    }

    private PendingIntent actionPendingIntent(String action, int reqCode, boolean closeNotification) {
        Intent i = new Intent(this, KovaMediaPlaybackService.class);
        i.setAction(action);
        if (closeNotification) {
            i.putExtra("closeNotification", true);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(this, reqCode, i, flags);
        }
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private PendingIntent repeatBroadcastPendingIntent(int reqCode) {
        Intent i = new Intent(this, KovaTurntableWidgetProvider.class);
        i.setAction(ACTION_CYCLE_REPEAT);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(this, reqCode, i, flags);
    }

    private Notification buildNotification(String title, String artist, boolean isPlaying, boolean ongoing) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) openFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 100, openIntent, openFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        int repMode = KovaWidgetStore.getRepeatMode(this);
        Bitmap art = getCachedArtworkForCurrent();

        builder.setContentTitle(title != null && !title.isEmpty() ? title : "KOVA Studio Audio")
            .setContentText(artist != null && !artist.isEmpty() ? artist : (isPlaying ? "Playing in background" : (ongoing ? "Loading…" : "Paused")))
            .setSmallIcon(R.drawable.kova_ic_notif)
            .setColor(0xFFE86F3F)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false)
            .setContentIntent(contentIntent)
            .setOngoing(ongoing)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(R.drawable.kova_ic_prev, "Prev", actionPendingIntent(ACTION_PREV, 101)).build())
            .addAction(new Notification.Action.Builder(
                isPlaying ? R.drawable.kova_ic_pause : R.drawable.kova_ic_play,
                isPlaying ? "Pause" : "Play",
                actionPendingIntent(isPlaying ? ACTION_PAUSE : ACTION_PLAY, isPlaying ? 102 : 104)
            ).build())
            .addAction(new Notification.Action.Builder(R.drawable.kova_ic_next, "Next", actionPendingIntent(ACTION_NEXT, 103)).build())
            .addAction(new Notification.Action.Builder(
                KovaWidgetStore.getRepeatIconRes(repMode),
                KovaWidgetStore.getRepeatLabel(repMode),
                repeatBroadcastPendingIntent(105)
            ).build())
            .addAction(new Notification.Action.Builder(
                R.drawable.kova_ic_close,
                "Close",
                actionPendingIntent(ACTION_STOP_HEADLESS, 106, true)
            ).build());

        if (art != null) {
            builder.setLargeIcon(art);
        }
        if (mediaSession != null) {
            builder.setStyle(new Notification.MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        }
        return builder.build();
    }

    private void promoteForeground(String title, String artist, boolean isPlaying) {
        promoteForeground(title, artist, isPlaying, isPlaying || headlessPreparing);
    }

    private void promoteForeground(String title, String artist, boolean isPlaying, boolean ongoing) {
        lastNotifTitle = title != null && !title.isEmpty() ? title : KovaWidgetStore.getTitle(this);
        lastNotifArtist = artist != null ? artist : KovaWidgetStore.getArtist(this);
        lastNotifOngoing = ongoing;
        ensureArtworkLoaded(KovaWidgetStore.getCoverUrl(this));
        updateMediaSession(lastNotifTitle, lastNotifArtist, KovaWidgetStore.getPlaylistName(this), isPlaying);
        Notification notif = buildNotification(lastNotifTitle, lastNotifArtist, isPlaying, ongoing);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notif);
            }
            notifPosted = true;
        } catch (Throwable err) {
            KovaBetaLogger.log(getApplicationContext(), "WARN", "SVC_STATE", "startForeground failed: " + err.getClass().getSimpleName() + ":" + err.getMessage());
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            boolean shouldResume = KovaWidgetStore.getPlayIntent(this);
            KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_CMD", "null intent restart shouldResume=" + shouldResume);
            if (shouldResume) {
                promoteForeground(KovaWidgetStore.getTitle(this), "Resuming…", false, true);
                playHeadlessTrackAt(KovaWidgetStore.getCurrentIndex(this), KovaWidgetStore.getCurrentPositionMs(this), true);
                return START_STICKY;
            }
            releaseLocks();
            stopSelf();
            return START_NOT_STICKY;
        }
        String action = intent.getAction() != null ? intent.getAction() : ACTION_UPDATE;
        KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_CMD", "action=" + action + " fgVisible=" + MainActivity.isForegroundVisible() + " headless=" + headlessActive);
        if (ACTION_STOP.equals(action)) {
            boolean fromApp = intent.getBooleanExtra("fromApp", false);
            long stopHandoffAgeMs = SystemClock.elapsedRealtime() - activeHandoffStartedAtMs;
            boolean stopInFreshHandoff = activeHandoffStartedAtMs > 0L && stopHandoffAgeMs < 5_000L;
            if (headlessActive || headlessPreparing || stopInFreshHandoff || (!fromApp && isPlayingState)) return START_STICKY;
            isPlayingState = false;
            pausedByTransientFocus = false;
            notifPosted = false;
            releaseLocks();
            if (mediaSession != null) {
                try { mediaSession.setActive(false); } catch (Exception ignored) {}
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_STOP_HEADLESS.equals(action)) {
            if (intent.getBooleanExtra("closeNotification", false)) {
                promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), false, false);
                closePlaybackAndNotification();
                return START_NOT_STICKY;
            }
            synchronized (playerLock) {
                activeRequestSeq += 1;
                prepareGen.incrementAndGet();
            }
            pausedByTransientFocus = false;
            stopHeadlessPlayer();
            return START_STICKY;
        }
        if (ACTION_HANDOFF_PLAY.equals(action)) {
            synchronized (playerLock) {
                activeHandoffStartedAtMs = SystemClock.elapsedRealtime();
            }
            String hTitle = intent.getStringExtra("title");
            if (hTitle == null || hTitle.isEmpty()) hTitle = KovaWidgetStore.getTitle(this);
            boolean hasStream = intent.getStringExtra("streamUrl") != null && intent.getStringExtra("streamUrl").startsWith("https://");
            promoteForeground(hTitle, hasStream ? (intent.getStringExtra("artist") != null ? intent.getStringExtra("artist") : KovaWidgetStore.getArtist(this)) : "Loading stream…", false, true);
            startHandoffPlayback(intent);
            return START_STICKY;
        }
        if (ACTION_PLAY_NATIVE_STREAM.equals(action)) {
            String streamUrl = intent.getStringExtra("streamUrl");
            String trackId = intent.getStringExtra("trackId");
            String title = intent.getStringExtra("title") != null ? intent.getStringExtra("title") : KovaWidgetStore.getTitle(this);
            String artist = intent.getStringExtra("artist") != null ? intent.getStringExtra("artist") : KovaWidgetStore.getArtist(this);
            String headersJson = intent.getStringExtra("headersJson");
            long posMs = intent.getLongExtra("positionMs", 0L);
            if (streamUrl != null && streamUrl.startsWith("https://")) {
                int resolvedIdx = KovaWidgetStore.getCurrentIndex(this);
                int expectedDurSec = KovaWidgetStore.getDurationSec(this);
                String knownYtVid = "";
                if (trackId != null && !trackId.isEmpty()) {
                    JSONArray tracks = KovaWidgetStore.getTracks(this);
                    for (int i = 0; i < tracks.length(); i++) {
                        JSONObject item = tracks.optJSONObject(i);
                        if (item != null && trackId.equals(item.optString("id", ""))) {
                            resolvedIdx = i;
                            int tdur = item.optInt("durationSec", 0);
                            if (tdur > 0) expectedDurSec = tdur;
                            knownYtVid = extractTrackYoutubeVideoId(item);
                            break;
                        }
                    }
                }
                int reqSeq;
                String traceId;
                synchronized (playerLock) {
                    reqSeq = ++activeRequestSeq;
                    prepareGen.incrementAndGet();
                    traceId = nextTraceId("nat");
                    activeTraceId = traceId;
                }
                KovaYtDlpEngine.cancelActiveResolve("svc");
                KovaYtDlpEngine.cancelActiveResolve("pf");
                KovaWidgetStore.setPlayIntent(this, true);
                acquireLocks();
                promoteForeground(title, "Loading…", false, true);
                startHeadlessSourceWithHeaders(reqSeq, traceId, resolvedIdx, trackId, title, artist, streamUrl, expectedDurSec, posMs, true, headersJson, true, knownYtVid);
            }
            long launchGen = intent.getLongExtra("launchGen", 0L);
            MainActivity.clearPendingNativeStreamLaunch(launchGen);
            return START_STICKY;
        }
        if (ACTION_WIDGET_SEEK_TO.equals(action)) {
            promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), isPlayingState, isPlayingState || headlessPreparing);
            int permille = intent.getIntExtra("seekPermille", -1);
            if (permille >= 0) {
                int durSec = KovaWidgetStore.getDurationSec(this);
                if (durSec <= 0 && hasActiveBackend() && headlessPrepared) {
                    long rawDur = getBackendDurationMs();
                    if (rawDur > 0L) durSec = (int) Math.round(rawDur / 1000.0);
                }
                if (durSec > 0) {
                    long clampedPermille = Math.max(0L, Math.min(1000L, (long) permille));
                    long targetMs = ((long) durSec * 1000L * clampedPermille) / 1000L;
                    if (headlessActive && hasActiveBackend() && headlessPrepared) {
                        seekHeadlessTo(targetMs);
                        KovaWidgetHelper.updateLiveTick(getApplicationContext(), targetMs, durSec, isPlayingState, KovaWidgetStore.getCurrentTrackId(this));
                    } else if (MainActivity.isActiveInstanceAlive()) {
                        MainActivity.dispatchJsMediaSeek(targetMs);
                        KovaWidgetStore.updateStreamContext(getApplicationContext(), KovaWidgetStore.getCurrentTrackId(this), null, null, "", targetMs);
                        KovaWidgetHelper.updateLiveTick(getApplicationContext(), targetMs, durSec, isPlayingState, KovaWidgetStore.getCurrentTrackId(this));
                    } else {
                        KovaWidgetStore.updateStreamContext(getApplicationContext(), KovaWidgetStore.getCurrentTrackId(this), null, null, "", targetMs);
                        KovaWidgetHelper.updateLiveTick(getApplicationContext(), targetMs, durSec, false, KovaWidgetStore.getCurrentTrackId(this));
                    }
                }
            }
            if (!isPlayingState && !headlessActive && !headlessPreparing && !MainActivity.isActiveInstanceAlive()) {
                notifPosted = false;
                releaseLocks();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
                else stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }
        if (ACTION_WIDGET_PLAY_INDEX.equals(action)) {
            promoteForeground(KovaWidgetStore.getTitle(this), "Loading…", false, true);
            int idx = intent.getIntExtra("trackIndex", intent.getIntExtra("index", -1));
            handleCommand(action, idx);
            return START_STICKY;
        }
        if (ACTION_WIDGET_SELECT_PLAYLIST.equals(action)) {
            String plId = intent.getStringExtra("playlistId");
            int plIdx = intent.getIntExtra("playlistIndex", -1);
            int widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                getSharedPreferences("widgets", Context.MODE_PRIVATE).edit().putString("panel_" + widgetId, "player").putBoolean("q" + widgetId, false).apply();
            }
            if (MainActivity.isForegroundVisible() && !headlessActive && plId != null && !plId.isEmpty()) {
                MainActivity.dispatchJsWidgetSelectPlaylist(plId);
                KovaWidgetStore.notifyWidgets(this, true);
                return START_STICKY;
            }
            promoteForeground(KovaWidgetStore.getTitle(this), "Loading playlist…", false, true);
            String chosenName = KovaWidgetStore.selectPlaylistHeadless(this, plId, plIdx, false);
            if (chosenName != null) {
                repeatsDoneForCurrent = 0;
                consecutiveErrors = 0;
                playHeadlessTrackAt(0, 0L, true);
            } else {
                KovaWidgetStore.notifyWidgets(this, true);
            }
            return START_STICKY;
        }
        if (ACTION_SET_REPEAT.equals(action)) {
            int mode = intent.getIntExtra("mode", KovaWidgetStore.REPEAT_ALL);
            if (intent.hasExtra("count")) {
                int reqCount = intent.getIntExtra("count", -1);
                if (reqCount == -1 && mode != KovaWidgetStore.REPEAT_OFF) {
                    mode = KovaWidgetStore.REPEAT_ONE;
                }
                KovaWidgetStore.setRepeatMode(this, mode);
                KovaWidgetStore.setRepeatCount(this, reqCount);
            } else {
                KovaWidgetStore.setRepeatMode(this, mode);
                KovaWidgetStore.setRepeatCount(this, -1);
            }
            int curCount = KovaWidgetStore.getRepeatCount(this);
            repeatsDoneForCurrent = 0;
            applyBackendRepeatMode();
            KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_CMD", "set_repeat mode=" + mode + " count=" + curCount);
            promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), isPlayingState, isPlayingState || headlessPreparing);
            KovaWidgetStore.notifyWidgets(this, true);
            if (MainActivity.isActiveInstanceAlive()) {
                MainActivity.notifyRepeatPreferenceChanged(KovaWidgetStore.getRepeatMode(this), curCount);
            }
            if (!isPlayingState && !headlessActive && !headlessPreparing && !MainActivity.isActiveInstanceAlive()) {
                notifPosted = false;
                releaseLocks();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
                else stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }
        if (ACTION_CYCLE_REPEAT.equals(action)) {
            int nextMode = KovaWidgetStore.cycleRepeatMode(this);
            int curCount = KovaWidgetStore.getRepeatCount(this);
            repeatsDoneForCurrent = 0;
            applyBackendRepeatMode();
            KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_CMD", "cycle_repeat mode=" + nextMode + " count=" + curCount);
            promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), isPlayingState, isPlayingState || headlessPreparing);
            KovaWidgetStore.notifyWidgets(this, true);
            if (MainActivity.isActiveInstanceAlive()) {
                MainActivity.notifyRepeatPreferenceChanged(nextMode, curCount);
            }
            if (!isPlayingState && !headlessActive && !headlessPreparing && !MainActivity.isActiveInstanceAlive()) {
                notifPosted = false;
                releaseLocks();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
                else stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }
        if (ACTION_PLAY.equals(action) || ACTION_PAUSE.equals(action) || ACTION_PLAY_PAUSE.equals(action)
            || ACTION_NEXT.equals(action) || ACTION_PREV.equals(action)
            || ACTION_WIDGET_PLAY_PAUSE.equals(action) || ACTION_WIDGET_NEXT.equals(action)
            || ACTION_WIDGET_PREV.equals(action) || ACTION_WIDGET_CYCLE_PLAYLIST.equals(action)) {
            boolean showPlayingInNotif = isPlayingState && !ACTION_PAUSE.equals(action);
            promoteForeground(KovaWidgetStore.getTitle(this), KovaWidgetStore.getArtist(this), showPlayingInNotif);
            handleCommand(action, -1);
            return START_STICKY;
        }

        // App WebView explicitly synced active playback -> preserve recent matching native stream OR fresh/background headless handoff!
        String updateTrackId = intent.getStringExtra("trackId");
        boolean isPlaying = intent.getBooleanExtra("isPlaying", true);
        boolean fgVisibleNow = MainActivity.isForegroundVisible();
        boolean inFreshHandoff;
        boolean matchesRecentNativeStream;
        boolean headlessNow;
        synchronized (playerLock) {
            long nativeAgeMs = SystemClock.elapsedRealtime() - activeNativeStreamStartedAtMs;
            long handoffAgeMs = SystemClock.elapsedRealtime() - activeHandoffStartedAtMs;
            headlessNow = headlessActive || headlessPreparing;
            matchesRecentNativeStream = !activeNativeStreamTrackId.isEmpty()
                && activeNativeStreamStartedAtMs > 0L
                && ((updateTrackId != null && !updateTrackId.isEmpty() && activeNativeStreamTrackId.equals(updateTrackId) && nativeAgeMs < 10_000L)
                    || ((updateTrackId == null || updateTrackId.isEmpty()) && nativeAgeMs < 2_500L));
            inFreshHandoff = activeHandoffStartedAtMs > 0L
                && handoffAgeMs < 6_000L
                && (headlessNow || !fgVisibleNow);
        }
        if (inFreshHandoff || (!fgVisibleNow && headlessNow)) {
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "INFO",
                "SVC_STATE",
                "ignored_update_during_handoff",
                "Preserving headless handoff fresh=" + inFreshHandoff + " headless=" + headlessNow + " fgVisible=" + fgVisibleNow,
                activeTraceId,
                null,
                false
            );
            return START_STICKY;
        }
        if (headlessActive && isPlaying && matchesRecentNativeStream) {
            KovaBetaLogger.logWithTrace(
                getApplicationContext(),
                "INFO",
                "SVC_STATE",
                "ignored_update_during_native_stream",
                "Preserving active native stream trackId=" + activeNativeStreamTrackId + " updateTrackId=" + (updateTrackId != null ? updateTrackId : ""),
                activeTraceId,
                null,
                false
            );
            return START_STICKY;
        }
        synchronized (playerLock) {
            activeRequestSeq += 1;
            prepareGen.incrementAndGet();
        }
        if (headlessActive || hasActiveBackend()) {
            stopHeadlessPlayer();
        }
        String title = intent.getStringExtra("title") != null ? intent.getStringExtra("title") : KovaWidgetStore.getTitle(this);
        String artist = intent.getStringExtra("artist") != null ? intent.getStringExtra("artist") : KovaWidgetStore.getArtist(this);
        String coverExtra = intent.getStringExtra("coverUrl");
        if (coverExtra != null && !coverExtra.trim().isEmpty()) {
            KovaWidgetStore.setCoverUrl(this, coverExtra);
        }
        if (intent.hasExtra("durationSec")) {
            int durExtra = intent.getIntExtra("durationSec", 0);
            if (durExtra > 0) {
                KovaWidgetStore.setDurationSec(this, durExtra);
            }
        }
        isPlayingState = isPlaying;
        if (isPlaying) acquireLocks();
        else releaseLocks();
        promoteForeground(title, artist, isPlaying);
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_TASK", "onTaskRemoved isPlayingState=" + isPlayingState + " headlessActive=" + headlessActive + " preparing=" + headlessPreparing);
        if ((isPlayingState || KovaWidgetStore.getPlayIntent(this)) && !headlessActive && !headlessPreparing) {
            activeHandoffStartedAtMs = SystemClock.elapsedRealtime();
            startHandoffPlayback(null);
        } else if (!isPlayingState && !headlessActive && !headlessPreparing && !MainActivity.isActiveInstanceAlive()) {
            releaseLocks();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(Service.STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        synchronized (playerLock) {
            activeRequestSeq += 1;
            prepareGen.incrementAndGet();
        }
        stopHeadlessPlayer();
        releaseLocks();
        bgExec.shutdownNow();
        if (mediaSession != null) {
            try { mediaSession.setActive(false); mediaSession.release(); } catch (Exception ignored) {}
            mediaSession = null;
        }
        notifPosted = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`,
);

// 4f. MainActivity.java with KovaAndroidAuth + KovaAndroidBackground (widget sync!) + KovaAndroidYtDlp (on-device yt-dlp + aria2c!)
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
fs.writeFileSync(
  mainActivityPath,
  `package com.xeno.kova;

import android.Manifest;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.net.Uri;
import java.lang.ref.WeakReference;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.ZipFile;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int RC_GOOGLE_SIGN_IN = 9412;
    private static volatile MainActivity activeInstance = null;
    private static volatile boolean foregroundVisible = false;
    private static volatile long lastHandoffDispatchedAtMs = 0L;
    private static final AtomicLong headlessLaunchGen = new AtomicLong(0L);
    private static final AtomicLong pendingNativeStreamGen = new AtomicLong(0L);
    private static final ConcurrentHashMap<String, File> offlineStagingPartFiles = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, File> offlineStagingFinalFiles = new ConcurrentHashMap<>();
    private final ExecutorService ytdlpInteractiveExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService ytdlpDownloadExecutor = Executors.newSingleThreadExecutor();
    private String pendingAuthUrl = null;
    private String pendingWidgetIntent = null;
    private volatile boolean backgroundPlaybackActive = false;
    private volatile boolean serviceStartedByApp = false;
    private volatile String lastActiveTrackId = "";
    private volatile String lastActiveTitle = "";
    private volatile String lastActiveArtist = "";
    private volatile String lastActiveStreamUrl = "";
    private volatile long lastActivePositionMs = 0L;
    private final Handler bgHandler = new Handler(Looper.getMainLooper());

    private static volatile WeakReference<WebView> updaterWebViewRef = null;
    private static volatile boolean pendingInstallPermissionResume = false;
    private static volatile boolean updaterDownloading = false;
    private static volatile boolean updaterCancelRequested = false;
    private static volatile HttpURLConnection activeUpdaterConnection = null;
    private static volatile int lastUpdaterPercent = 0;
    private static volatile long lastUpdaterReceivedBytes = 0L;
    private static volatile long lastUpdaterTotalBytes = 0L;
    private static volatile String lastDownloadedVersionName = "";
    private static volatile String lastUpdaterErrorCode = "";
    private static volatile String lastUpdaterErrorMessage = "";

    public static boolean consumePendingPermissionResume() {
        if (pendingInstallPermissionResume) {
            pendingInstallPermissionResume = false;
            return true;
        }
        return false;
    }

    static String buildSafeUpdateFileName(String versionName) {
        String prefix = KovaBetaLogger.isBetaBuild() ? "KOVA-beta-android-v" : "KOVA-android-v";
        String raw = versionName != null ? versionName.trim() : "";
        if (raw.startsWith("v") || raw.startsWith("V")) {
            raw = raw.substring(1).trim();
        }
        String sanitized = raw.replaceAll("[^A-Za-z0-9._-]+", "-")
            .replaceAll("-{2,}", "-")
            .replaceAll("^[._-]+|[._-]+$", "");
        if (sanitized.isEmpty()) sanitized = "update";
        return prefix + sanitized + ".apk";
    }

    static File findCachedUpdateApkFile(Context ctx) {
        if (ctx == null) return new File("kova-update.apk");
        File updatesDir = new File(ctx.getCacheDir(), "updates");
        String prefix = KovaBetaLogger.isBetaBuild() ? "KOVA-beta-android-v" : "KOVA-android-v";
        File[] files = updatesDir.listFiles();
        File best = null;
        File bestPrefixed = null;
        if (files != null) {
            for (File f : files) {
                if (f == null || !f.isFile()) continue;
                String name = f.getName();
                if (!name.endsWith(".apk")) continue;
                if (best == null || f.lastModified() > best.lastModified()) {
                    best = f;
                }
                if (name.startsWith(prefix) && (bestPrefixed == null || f.lastModified() > bestPrefixed.lastModified())) {
                    bestPrefixed = f;
                }
            }
        }
        if (bestPrefixed != null) return bestPrefixed;
        if (best != null) return best;
        return new File(updatesDir, buildSafeUpdateFileName(lastDownloadedVersionName));
    }

    public static void clearUpdaterCacheFiles(Context ctx) {
        if (ctx == null) return;
        try {
            File updatesDir = new File(ctx.getCacheDir(), "updates");
            File[] files = updatesDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    if (f == null || !f.isFile()) continue;
                    String name = f.getName();
                    if (name.endsWith(".apk") || name.endsWith(".part")) {
                        f.delete();
                    }
                }
            }
            lastDownloadedVersionName = "";
        } catch (Throwable ignored) {}
    }

    public static void emitUpdaterEvent(String status, int percent, String message, String code) {
        emitUpdaterEvent(status, percent, message, code, lastUpdaterReceivedBytes, lastUpdaterTotalBytes);
    }

    public static void emitUpdaterEvent(String status, int percent, String message, String code, long receivedBytes, long totalBytes) {
        lastUpdaterPercent = percent;
        lastUpdaterReceivedBytes = Math.max(0L, receivedBytes);
        lastUpdaterTotalBytes = Math.max(0L, totalBytes);
        if ("error".equals(status)) {
            lastUpdaterErrorCode = code != null ? code : "INSTALL_FAILED";
            lastUpdaterErrorMessage = message != null ? message : "";
        } else if ("downloading".equals(status) || "verifying".equals(status) || "installing".equals(status) || "installed".equals(status)) {
            lastUpdaterErrorCode = "";
            lastUpdaterErrorMessage = "";
        }
        WeakReference<WebView> ref = updaterWebViewRef;
        WebView wv = ref != null ? ref.get() : null;
        if (wv == null) return;
        try {
            JSONObject detail = new JSONObject();
            detail.put("status", status != null ? status : "");
            detail.put("percent", percent);
            detail.put("receivedBytes", Math.max(0L, receivedBytes));
            detail.put("totalBytes", Math.max(0L, totalBytes));
            if (message != null && !message.isEmpty()) detail.put("message", message);
            if (code != null && !code.isEmpty()) detail.put("code", code);
            final String json = detail.toString();
            wv.post(() -> {
                try {
                    String js = "window.dispatchEvent(new CustomEvent('kova-apk-update-progress',{detail:" + json + "}));";
                    wv.evaluateJavascript(js, null);
                } catch (Throwable ignored) {}
            });
        } catch (Throwable ignored) {}
    }

    public static void clearPendingNativeStreamLaunch(long launchGen) {
        if (launchGen > 0L) {
            pendingNativeStreamGen.compareAndSet(launchGen, 0L);
        }
    }

    public static boolean isActiveInstanceAlive() {
        MainActivity inst = activeInstance;
        return inst != null && !inst.isDestroyed();
    }

    public static boolean isForegroundVisible() {
        MainActivity inst = activeInstance;
        return inst != null && !inst.isDestroyed() && foregroundVisible;
    }

    public static void dispatchJsMediaEvent(final String eventName) {
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null) return;
        inst.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('" + eventName + "'));";
            inst.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    public static void dispatchJsWidgetPlayIndex(final int index) {
        dispatchJsWidgetPlayIndex(index, "", "");
    }

    public static void dispatchJsWidgetPlayIndex(final int index, final String trackId, final String playlistId) {
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null) return;
        final String quotedTrack = JSONObject.quote(trackId != null ? trackId : "");
        final String quotedPl = JSONObject.quote(playlistId != null ? playlistId : "");
        inst.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('kova-widget-play-index',{detail:{index:" + index + ",trackId:" + quotedTrack + ",playlistId:" + quotedPl + "}}));";
            inst.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    public static void dispatchJsWidgetSelectPlaylist(final String playlistId) {
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null || playlistId == null || playlistId.isEmpty()) return;
        final String quotedId = JSONObject.quote(playlistId);
        inst.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('kova-widget-select-playlist',{detail:{playlistId:" + quotedId + "}}));";
            inst.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    public static void notifyRepeatPreferenceChanged(final int mode, final int count) {
        if (!isActiveInstanceAlive()) return;
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null) return;
        final int clampedMode = Math.max(KovaWidgetStore.REPEAT_OFF, Math.min(KovaWidgetStore.REPEAT_ONE, mode));
        final int normCount = (count == 1 || count == 3 || count == 5 || count == 10 || count == 15) ? count : -1;
        inst.bridge.getWebView().post(() -> {
            try {
                if (!isActiveInstanceAlive() || inst.bridge == null || inst.bridge.getWebView() == null) return;
                String js = "window.dispatchEvent(new CustomEvent('kova-repeat-sync',{detail:{repeatMode:" + clampedMode + ",repeatCount:" + normCount + "}}));";
                inst.bridge.getWebView().evaluateJavascript(js, null);
            } catch (Throwable ignored) {}
        });
    }

    public static void dispatchJsMediaSeek(final long positionMs) {
        if (!isActiveInstanceAlive()) return;
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null) return;
        final long clampedPos = Math.max(0L, positionMs);
        inst.bridge.getWebView().post(() -> {
            try {
                if (!isActiveInstanceAlive() || inst.bridge == null || inst.bridge.getWebView() == null) return;
                String js = "window.dispatchEvent(new CustomEvent('kova-media-seek',{detail:{positionMs:" + clampedPos + "}}));";
                inst.bridge.getWebView().evaluateJavascript(js, null);
            } catch (Throwable ignored) {}
        });
    }

    private static volatile String pendingResumeSnapshotJson = null;

    public static void setLastActivePositionFromService(long posMs) {
        MainActivity inst = activeInstance;
        if (inst != null && posMs >= 0L) {
            inst.lastActivePositionMs = posMs;
        }
    }

    private void keepWebViewActiveInBackground(boolean notifyRecover) {
        if (!backgroundPlaybackActive || this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        webView.onResume();
        webView.resumeTimers();
        bgHandler.removeCallbacksAndMessages(null);
        Runnable assertActive = () -> {
            if (!backgroundPlaybackActive || this.bridge == null || this.bridge.getWebView() == null) return;
            WebView wv = this.bridge.getWebView();
            wv.onResume();
            wv.resumeTimers();
        };
        webView.post(() -> {
            assertActive.run();
            if (notifyRecover) {
                dispatchJsMediaEvent("kova-bg-recover");
            }
        });
        if (notifyRecover) {
            bgHandler.postDelayed(() -> {
                assertActive.run();
                dispatchJsMediaEvent("kova-bg-recover");
            }, 350L);
        }
        bgHandler.postDelayed(assertActive, 1200L);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = this;
        KovaBetaLogger.installCrashAndExitHooks(getApplicationContext());
        KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "MainActivity onCreate pkg=" + getPackageName() + " beta=" + KovaBetaLogger.isBetaBuild());

        // Lazily initialize on-device yt-dlp + ffmpeg + aria2c on background thread
        KovaYtDlpEngine.ensureInitAsync(getApplicationContext());

        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4109);
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (backgroundPlaybackActive) {
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "Back pressed during active background playback -> moveTaskToBack");
                    moveTaskToBack(true);
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
                } catch (Throwable ignored) {}
            }
            webView.addJavascriptInterface(new KovaAuthBridge(), "KovaAndroidAuth");
            webView.addJavascriptInterface(new KovaBackgroundBridge(), "KovaAndroidBackground");
            webView.addJavascriptInterface(new KovaYtDlpBridge(), "KovaAndroidYtDlp");
            KovaUpdaterBridge updaterBridge = new KovaUpdaterBridge();
            updaterWebViewRef = new WeakReference<>(webView);
            webView.addJavascriptInterface(updaterBridge, "KovaAndroidUpdater");
            webView.addJavascriptInterface(new KovaBetaLoggerBridge(), "KovaBetaLogger");
            new Thread(updaterBridge::cleanupStaleApkIfNeeded).start();
        }
        captureIntentAuth(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        foregroundVisible = true;
        lastHandoffDispatchedAtMs = 0L;
        bgHandler.removeCallbacksAndMessages(null);
        boolean wasHeadless = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
        boolean stoppedOnResume = false;
        String capturedSnapJson = null;
        KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "MainActivity onResume bgActive=" + backgroundPlaybackActive + " wasHeadless=" + wasHeadless);
        if (wasHeadless) {
            try {
                KovaMediaPlaybackService.cancelPendingForForegroundResume();
                capturedSnapJson = KovaMediaPlaybackService.captureResumeSnapshot(getApplicationContext());
                if (capturedSnapJson != null && !capturedSnapJson.isEmpty()) {
                    pendingResumeSnapshotJson = capturedSnapJson;
                }
                Intent stopHeadless = new Intent(getApplicationContext(), KovaMediaPlaybackService.class);
                stopHeadless.setAction(KovaMediaPlaybackService.ACTION_STOP_HEADLESS);
                startService(stopHeadless);
                KovaWidgetStore.setHeadlessActive(getApplicationContext(), false);
                stoppedOnResume = true;
                KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_STATE", "Stopped headless player on MainActivity onResume (captured resume snapshot)");
            } catch (Throwable err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "SVC_STATE", "onResume stopHeadless failed: " + err.getMessage());
            }
        }
        dispatchWidgetSyncSnapshot(stoppedOnResume, capturedSnapJson);
        if ((backgroundPlaybackActive || stoppedOnResume) && this.bridge != null && this.bridge.getWebView() != null) {
            final boolean fgStopped = stoppedOnResume;
            this.bridge.getWebView().post(() -> {
                String js = "window.dispatchEvent(new CustomEvent('kova-bg-foreground',{detail:{stoppedOnResume:" + fgStopped + "}}));";
                this.bridge.getWebView().evaluateJavascript(js, null);
            });
        }
        try {
            if (consumePendingPermissionResume() && this.bridge != null && this.bridge.getWebView() != null) {
                final boolean canInstallNow = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls();
                final WebView resumeWv = this.bridge.getWebView();
                resumeWv.post(() -> {
                    try {
                        String js = "window.dispatchEvent(new CustomEvent('kova-updater-resume',{detail:{canInstall:" + canInstallNow + "}}));";
                        resumeWv.evaluateJavascript(js, null);
                    } catch (Throwable ignored) {}
                });
            }
        } catch (Throwable ignored) {}
    }

    private void dispatchWidgetSyncSnapshot(boolean stoppedOnResume, String preCapturedSnapJson) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        final String rawSnapJson = (preCapturedSnapJson != null && !preCapturedSnapJson.isEmpty())
            ? preCapturedSnapJson
            : KovaWidgetStore.getSyncSnapshotJson(getApplicationContext());
        if (rawSnapJson == null || rawSnapJson.isEmpty()) return;
        String finalSnapJson = rawSnapJson;
        if (stoppedOnResume) {
            try {
                JSONObject obj = new JSONObject(rawSnapJson);
                obj.put("headlessActive", false);
                obj.put("stoppedOnResume", true);
                finalSnapJson = obj.toString();
            } catch (Exception ignored) {}
        }
        final String snapJson = finalSnapJson;
        this.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('kova-widget-state-sync',{detail:" + snapJson + "}));";
            this.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        keepWebViewActiveInBackground(false);
    }

    private void handoffToNativeServiceIfNeeded(String reason) {
        boolean alreadyHeadless = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
        long sinceLastHandoffMs = lastHandoffDispatchedAtMs > 0L ? (SystemClock.elapsedRealtime() - lastHandoffDispatchedAtMs) : Long.MAX_VALUE;
        if (isChangingConfigurations() || !backgroundPlaybackActive || alreadyHeadless || sinceLastHandoffMs < 2_000L) {
            return;
        }
        lastHandoffDispatchedAtMs = SystemClock.elapsedRealtime();
        serviceStartedByApp = true;
        try {
            final String tid = lastActiveTrackId != null ? lastActiveTrackId : "";
            if (this.bridge != null && this.bridge.getWebView() != null) {
                final String quotedTid = JSONObject.quote(tid);
                this.bridge.getWebView().post(() -> {
                    String js = "window.dispatchEvent(new CustomEvent('kova-bg-handoff-started',{detail:{trackId:" + quotedTid + ",reason:" + JSONObject.quote(reason) + "}}));";
                    this.bridge.getWebView().evaluateJavascript(js, null);
                });
            }
            KovaWidgetStore.setPlayIntent(getApplicationContext(), true);
            Intent handoff = new Intent(getApplicationContext(), KovaMediaPlaybackService.class);
            handoff.setAction(KovaMediaPlaybackService.ACTION_HANDOFF_PLAY);
            handoff.putExtra("trackId", tid);
            handoff.putExtra("title", lastActiveTitle != null ? lastActiveTitle : "");
            handoff.putExtra("artist", lastActiveArtist != null ? lastActiveArtist : "");
            handoff.putExtra("streamUrl", lastActiveStreamUrl != null ? lastActiveStreamUrl : "");
            handoff.putExtra("positionMs", lastActivePositionMs);
            handoff.putExtra("repeatMode", KovaWidgetStore.getRepeatMode(getApplicationContext()));
            handoff.putExtra("repeatCount", KovaWidgetStore.getRepeatCount(getApplicationContext()));
            String ytVid = KovaMediaPlaybackService.findYoutubeVideoIdForTrack(getApplicationContext(), tid);
            if (!ytVid.isEmpty()) {
                handoff.putExtra("youtubeVideoId", ytVid);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getApplicationContext().startForegroundService(handoff);
            } else {
                getApplicationContext().startService(handoff);
            }
            KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "Auto handoff triggered reason=" + reason + " track=" + lastActiveTitle + " posMs=" + lastActivePositionMs);
        } catch (Exception err) {
            KovaBetaLogger.log(getApplicationContext(), "ERROR", "APP_LIFE", reason + " handoff failed: " + err.getMessage());
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        foregroundVisible = false;
        KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "MainActivity onStop bgActive=" + backgroundPlaybackActive);
        handoffToNativeServiceIfNeeded("onStop");
        keepWebViewActiveInBackground(true);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus && backgroundPlaybackActive) {
            keepWebViewActiveInBackground(false);
        }
    }

    @Override
    public void onDestroy() {
        foregroundVisible = false;
        bgHandler.removeCallbacksAndMessages(null);
        boolean alreadyHeadless = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
        KovaBetaLogger.log(getApplicationContext(), "INFO", "APP_LIFE", "MainActivity onDestroy configChange=" + isChangingConfigurations() + " bgActive=" + backgroundPlaybackActive + " alreadyHeadless=" + alreadyHeadless + " track=" + lastActiveTitle);
        handoffToNativeServiceIfNeeded("onDestroy");
        if (activeInstance == this) {
            activeInstance = null;
            updaterWebViewRef = null;
        }
        ytdlpInteractiveExecutor.shutdownNow();
        ytdlpDownloadExecutor.shutdownNow();
        super.onDestroy();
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
        if (data != null && ("kova".equals(data.getScheme()) || "kova-beta".equals(data.getScheme()))) {
            KovaBetaLogger.log(getApplicationContext(), "INFO", "DEEP_LINK", "scheme=" + data.getScheme() + " host=" + data.getHost());
            if ("auth".equals(data.getHost())) {
                pendingAuthUrl = data.toString();
                dispatchPendingAuthToWebView();
            } else if ("widget".equals(data.getHost())) {
                pendingWidgetIntent = data.toString();
                dispatchPendingWidgetToWebView();
            }
        }
    }

    private void dispatchPendingWidgetToWebView() {
        if (pendingWidgetIntent == null || this.bridge == null || this.bridge.getWebView() == null) return;
        final String quotedUrl = JSONObject.quote(pendingWidgetIntent);
        this.bridge.getWebView().post(() -> {
            String js = "(function(){var u=" + quotedUrl + ";window.__kovaPendingWidgetIntent=u;window.dispatchEvent(new CustomEvent('kova-widget-open',{detail:u}));})();";
            this.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    private void dispatchNativeGoogleResult(String idToken, int code, String error) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        final JSONObject payload = new JSONObject();
        try {
            if (idToken != null && !idToken.isEmpty()) payload.put("idToken", idToken);
            if (code != 0) payload.put("code", code);
            if (error != null && !error.isEmpty()) payload.put("error", error);
        } catch (Exception ignored) {}
        final String json = payload.toString();
        this.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('kova-native-google-result',{detail:" + json + "}));";
            this.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == RC_GOOGLE_SIGN_IN) {
            if (data == null) {
                if (resultCode == RESULT_CANCELED) {
                    dispatchNativeGoogleResult(null, 12501, "CANCELLED");
                } else {
                    dispatchNativeGoogleResult(null, 12500, "NO_INTENT_DATA");
                }
                return;
            }
            try {
                Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                GoogleSignInAccount account = task.getResult(ApiException.class);
                String idToken = account != null ? account.getIdToken() : null;
                if (idToken != null && !idToken.isEmpty()) {
                    dispatchNativeGoogleResult(idToken, 0, null);
                } else if (resultCode == RESULT_CANCELED) {
                    dispatchNativeGoogleResult(null, 12501, "CANCELLED");
                } else {
                    dispatchNativeGoogleResult(null, 12500, "MISSING_ID_TOKEN");
                }
            } catch (ApiException e) {
                int statusCode = e.getStatusCode();
                if (statusCode == 12501) {
                    dispatchNativeGoogleResult(null, 12501, "CANCELLED");
                } else {
                    String errMsg = e.getMessage();
                    KovaBetaLogger.log(getApplicationContext(), "WARN", "AUTH", "GoogleSignIn ApiException status=" + statusCode + " resultCode=" + resultCode + " msg=" + (errMsg != null ? errMsg : ""));
                    dispatchNativeGoogleResult(null, statusCode, errMsg != null && !errMsg.isEmpty() ? errMsg : ("API_ERROR_" + statusCode));
                }
            } catch (Exception e) {
                if (resultCode == RESULT_CANCELED) {
                    dispatchNativeGoogleResult(null, 12501, "CANCELLED");
                } else {
                    dispatchNativeGoogleResult(null, 12500, e.getMessage());
                }
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void dispatchPendingAuthToWebView() {
        if (pendingAuthUrl == null || this.bridge == null || this.bridge.getWebView() == null) return;
        final String quotedUrl = JSONObject.quote(pendingAuthUrl);
        this.bridge.getWebView().post(() -> {
            String js = "(function(){var u=" + quotedUrl + ";window.__kovaPendingNativeAuth=u;window.dispatchEvent(new CustomEvent('kova-native-auth',{detail:u}));})();";
            this.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    public class KovaYtDlpBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return KovaYtDlpEngine.isAvailable();
        }

        @JavascriptInterface
        public boolean cancelResolve(String requestId) {
            try {
                String cleanReqId = requestId != null ? requestId.trim() : "";
                return KovaYtDlpEngine.cancelResolveForOwner("wv", cleanReqId);
            } catch (Throwable err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "YTDLP_RESOLVE", "cancelResolve bridge error: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public void resolveAudioUrl(final String videoId, final String query, final String requestId) {
            final String outReqId = requestId != null ? requestId : "";
            final String safeReqId = !outReqId.trim().isEmpty() ? outReqId.trim() : ("wv_" + System.nanoTime());
            KovaYtDlpEngine.cancelActiveResolve("pf");
            ytdlpInteractiveExecutor.execute(() -> {
                String url = KovaYtDlpEngine.resolveDirectStreamUrl(
                    getApplicationContext(),
                    videoId,
                    query,
                    null,
                    "wv",
                    safeReqId
                );
                final JSONObject payload = new JSONObject();
                try {
                    payload.put("requestId", outReqId);
                    payload.put("ok", url != null && !url.isEmpty());
                    if (url != null && !url.isEmpty()) payload.put("url", url);
                } catch (Exception ignored) {}
                final String json = payload.toString();
                runOnUiThread(() -> {
                    if (MainActivity.this.bridge != null && MainActivity.this.bridge.getWebView() != null) {
                        MainActivity.this.bridge.getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('kova-android-ytdlp-result',{detail:" + json + "}));",
                            null
                        );
                    }
                });
            });
        }

        @JavascriptInterface
        public void downloadAudioToCache(final String videoId, final String query, final String trackId, final String requestId) {
            ytdlpDownloadExecutor.execute(() -> {
                File f = KovaYtDlpEngine.downloadAudioFile(getApplicationContext(), videoId, query, trackId);
                String mime = "audio/mp4";
                if (f != null) {
                    String n = f.getName().toLowerCase(Locale.US);
                    if (n.endsWith(".webm") || n.endsWith(".opus")) mime = "audio/webm";
                    else if (n.endsWith(".mp3")) mime = "audio/mpeg";
                    else if (n.endsWith(".ogg")) mime = "audio/ogg";
                }
                final JSONObject payload = new JSONObject();
                try {
                    payload.put("requestId", requestId != null ? requestId : "");
                    payload.put("ok", f != null && f.exists() && f.length() >= 32000L);
                    payload.put("mimeType", mime);
                    if (f != null && f.exists()) payload.put("bytes", f.length());
                } catch (Exception ignored) {}
                final String json = payload.toString();
                runOnUiThread(() -> {
                    if (MainActivity.this.bridge != null && MainActivity.this.bridge.getWebView() != null) {
                        MainActivity.this.bridge.getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('kova-android-ytdlp-download',{detail:" + json + "}));",
                            null
                        );
                    }
                });
            });
        }

        @JavascriptInterface
        public boolean hasCachedAudio(String trackId) {
            return KovaYtDlpEngine.findCachedAudio(getApplicationContext(), trackId) != null;
        }

        @JavascriptInterface
        public boolean deleteCachedAudio(String trackId) {
            return KovaYtDlpEngine.deleteCachedAudio(getApplicationContext(), trackId);
        }

        @JavascriptInterface
        public String beginOfflineWrite(String trackId, String ext) {
            try {
                if (trackId == null || trackId.trim().isEmpty()) return "";
                File existing = KovaYtDlpEngine.findCachedAudio(getApplicationContext(), trackId.trim());
                if (existing != null && existing.exists() && existing.length() >= 262144L) {
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "OFFLINE_NATIVE", "Skipped beginOfflineWrite (already cached) file=" + existing.getName() + " bytes=" + existing.length());
                    return "";
                }
                String safeExt = (ext != null ? ext.trim().toLowerCase(Locale.US).replaceAll("[^a-z0-9]", "") : "m4a");
                if (safeExt.isEmpty() || safeExt.length() > 6) safeExt = "m4a";
                String key = KovaYtDlpEngine.safeTrackFileKey(trackId);
                File dir = KovaYtDlpEngine.getOfflineDir(getApplicationContext());
                String token = key + "_" + System.nanoTime();
                File partFile = new File(dir, key + "." + safeExt + ".stage.part");
                File finalFile = new File(dir, key + "." + safeExt);
                if (partFile.exists()) partFile.delete();
                if (!partFile.createNewFile()) return "";
                offlineStagingPartFiles.put(token, partFile);
                offlineStagingFinalFiles.put(token, finalFile);
                return token;
            } catch (Throwable err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "OFFLINE_NATIVE", "beginOfflineWrite failed: " + err.getMessage());
                return "";
            }
        }

        @JavascriptInterface
        public boolean appendOfflineChunk(String token, String base64Chunk) {
            if (token == null || base64Chunk == null) return false;
            File partFile = offlineStagingPartFiles.get(token);
            if (partFile == null) return false;
            try {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                if (bytes == null || bytes.length == 0) return true;
                try (FileOutputStream fos = new FileOutputStream(partFile, true)) {
                    fos.write(bytes);
                }
                return true;
            } catch (Throwable err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "OFFLINE_NATIVE", "appendOfflineChunk failed: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public boolean commitOfflineWrite(String token, long expectedBytes) {
            if (token == null) return false;
            File partFile = offlineStagingPartFiles.remove(token);
            File finalFile = offlineStagingFinalFiles.remove(token);
            if (partFile == null || finalFile == null || !partFile.exists()) return false;
            try {
                long actual = partFile.length();
                if (actual < 262144L || (expectedBytes > 0L && Math.abs(actual - expectedBytes) > 4096L)) {
                    partFile.delete();
                    return false;
                }
                if (finalFile.exists()) finalFile.delete();
                boolean renamed = partFile.renameTo(finalFile);
                if (!renamed) {
                    try (FileInputStream fis = new FileInputStream(partFile);
                         FileOutputStream fos = new FileOutputStream(finalFile)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = fis.read(buf)) != -1) fos.write(buf, 0, n);
                    }
                    partFile.delete();
                }
                KovaBetaLogger.log(getApplicationContext(), "INFO", "OFFLINE_NATIVE", "Staged native offline file=" + finalFile.getName() + " bytes=" + finalFile.length());
                return finalFile.exists() && finalFile.length() >= 262144L;
            } catch (Throwable err) {
                try { partFile.delete(); } catch (Throwable ignored) {}
                KovaBetaLogger.log(getApplicationContext(), "WARN", "OFFLINE_NATIVE", "commitOfflineWrite failed: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public void downloadUrlToOfflineCache(final String rawUrl, final String trackId, final int durationSec, final String requestId) {
            final String outReqId = requestId != null ? requestId : "";
            ytdlpDownloadExecutor.execute(() -> {
                boolean ok = false;
                boolean skipped = false;
                String mime = "audio/mp4";
                long bytes = 0L;
                String errMsg = "";
                File partFile = null;
                try {
                    String cleanUrl = rawUrl != null ? rawUrl.trim() : "";
                    if (trackId == null || trackId.trim().isEmpty()) {
                        errMsg = "invalid_url_or_track";
                    } else {
                        long minBytes = durationSec >= 60 ? 262144L : 131072L;
                        File existing = KovaYtDlpEngine.findCachedAudio(getApplicationContext(), trackId.trim());
                        if (existing != null && existing.exists() && existing.length() >= minBytes) {
                            String n = existing.getName().toLowerCase(Locale.US);
                            if (n.endsWith(".mp3")) mime = "audio/mpeg";
                            else if (n.endsWith(".webm")) mime = "audio/webm";
                            else if (n.endsWith(".opus") || n.endsWith(".ogg")) mime = "audio/ogg";
                            else mime = "audio/mp4";
                            ok = true;
                            skipped = true;
                            bytes = existing.length();
                            KovaBetaLogger.log(getApplicationContext(), "INFO", "OFFLINE_NATIVE", "Skipped redundant native offline download file=" + existing.getName() + " bytes=" + bytes);
                        } else if (!cleanUrl.startsWith("https://")) {
                            errMsg = "invalid_url_or_track";
                        } else {
                            String lower = cleanUrl.toLowerCase(Locale.US);
                            String ext = "m4a";
                            if (lower.contains(".mp3")) { ext = "mp3"; mime = "audio/mpeg"; }
                            else if (lower.contains(".webm")) { ext = "webm"; mime = "audio/webm"; }
                            else if (lower.contains(".opus")) { ext = "opus"; mime = "audio/ogg"; }
                            else if (lower.contains(".ogg")) { ext = "ogg"; mime = "audio/ogg"; }
                            String key = KovaYtDlpEngine.safeTrackFileKey(trackId);
                            File dir = KovaYtDlpEngine.getOfflineDir(getApplicationContext());
                            partFile = new File(dir, key + "." + ext + ".dl.part");
                            if (partFile.exists()) partFile.delete();
                            HttpURLConnection conn = null;
                            try {
                                URL u = new URL(cleanUrl);
                                conn = (HttpURLConnection) u.openConnection();
                                conn.setConnectTimeout(12000);
                                conn.setReadTimeout(25000);
                                conn.setInstanceFollowRedirects(true);
                                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36");
                                int code = conn.getResponseCode();
                                if (code >= 200 && code < 300) {
                                    String ct = conn.getContentType();
                                    if (ct != null) {
                                        String ctl = ct.toLowerCase(Locale.US);
                                        if (ctl.contains("mpeg") || ctl.contains("mp3")) { ext = "mp3"; mime = "audio/mpeg"; }
                                        else if (ctl.contains("webm")) { ext = "webm"; mime = "audio/webm"; }
                                        else if (ctl.contains("ogg") || ctl.contains("opus")) { ext = "ogg"; mime = "audio/ogg"; }
                                        else if (ctl.contains("mp4") || ctl.contains("m4a") || ctl.contains("aac")) { ext = "m4a"; mime = "audio/mp4"; }
                                    }
                                    long total = 0L;
                                    try (InputStream in = conn.getInputStream();
                                         FileOutputStream fos = new FileOutputStream(partFile)) {
                                        byte[] buf = new byte[16384];
                                        int n;
                                        while ((n = in.read(buf)) != -1) {
                                            fos.write(buf, 0, n);
                                            total += n;
                                            if (total > 80L * 1024L * 1024L) {
                                                errMsg = "file_too_large";
                                                break;
                                            }
                                        }
                                    }
                                    if (errMsg.isEmpty() && total >= minBytes) {
                                        File finalFile = new File(dir, key + "." + ext);
                                        if (finalFile.exists()) finalFile.delete();
                                        boolean renamed = partFile.renameTo(finalFile);
                                        if (!renamed) {
                                            try (FileInputStream fis = new FileInputStream(partFile);
                                                 FileOutputStream fos = new FileOutputStream(finalFile)) {
                                                byte[] buf = new byte[16384];
                                                int n;
                                                while ((n = fis.read(buf)) != -1) fos.write(buf, 0, n);
                                            }
                                            partFile.delete();
                                        }
                                        ok = finalFile.exists() && finalFile.length() >= minBytes;
                                        bytes = finalFile.length();
                                        KovaBetaLogger.log(getApplicationContext(), "INFO", "OFFLINE_NATIVE", "Downloaded native offline file=" + finalFile.getName() + " bytes=" + bytes);
                                    } else if (errMsg.isEmpty()) {
                                        errMsg = "too_small_" + total;
                                        partFile.delete();
                                    }
                                } else {
                                    errMsg = "http_" + code;
                                }
                            } finally {
                                if (conn != null) conn.disconnect();
                            }
                        }
                    }
                } catch (Throwable err) {
                    errMsg = err.getClass().getSimpleName() + ":" + err.getMessage();
                    if (partFile != null && partFile.exists()) {
                        try { partFile.delete(); } catch (Throwable ignored) {}
                    }
                }
                final JSONObject payload = new JSONObject();
                try {
                    payload.put("requestId", outReqId);
                    payload.put("ok", ok);
                    payload.put("mimeType", mime);
                    payload.put("bytes", bytes);
                    if (skipped) payload.put("skipped", true);
                    if (!errMsg.isEmpty()) payload.put("error", errMsg);
                } catch (Exception ignored) {}
                final String json = payload.toString();
                runOnUiThread(() -> {
                    if (MainActivity.this.bridge != null && MainActivity.this.bridge.getWebView() != null) {
                        MainActivity.this.bridge.getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('kova-android-offline-download',{detail:" + json + "}));",
                            null
                        );
                    }
                });
            });
        }

        @JavascriptInterface
        public String getCachedAudioBase64(String trackId) {
            File f = KovaYtDlpEngine.findCachedAudio(getApplicationContext(), trackId);
            if (f == null || f.length() > 16L * 1024L * 1024L) return "";
            try (FileInputStream fis = new FileInputStream(f);
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = fis.read(buf)) != -1) {
                    bos.write(buf, 0, n);
                }
                return Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            } catch (Exception ignored) {
                return "";
            }
        }
    }

    public class KovaBackgroundBridge {
        @JavascriptInterface
        public void syncPlayback(boolean enabled, boolean isPlaying, String title, String artist, String album) {
            syncPlaybackWithStream(enabled, isPlaying, lastActiveTrackId, title, artist, album, lastActiveStreamUrl, lastActivePositionMs);
        }

        @JavascriptInterface
        public void syncPlaybackWithStream(
            boolean enabled,
            boolean isPlaying,
            String trackId,
            String title,
            String artist,
            String album,
            String streamUrl,
            long positionMs
        ) {
            boolean headlessNow = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
            boolean inFreshHandoff = lastHandoffDispatchedAtMs > 0L && (SystemClock.elapsedRealtime() - lastHandoffDispatchedAtMs) < 5_000L;
            if (enabled && isPlaying) {
                backgroundPlaybackActive = true;
            } else if (!headlessNow && !inFreshHandoff) {
                backgroundPlaybackActive = false;
            }
            // During headless/handoff windows, never let WebView overwrite KovaWidgetStore or
            // dispatch trailing ACTION_UPDATE/ACTION_STOP intents that could interrupt native playback.
            if (headlessNow || inFreshHandoff) {
                return;
            }
            boolean trackChanged = trackId != null && !trackId.isEmpty() && !trackId.equals(lastActiveTrackId);
            if (trackId != null && !trackId.isEmpty()) lastActiveTrackId = trackId;
            if (title != null && !title.isEmpty()) lastActiveTitle = title;
            if (artist != null) lastActiveArtist = artist;
            String directStream = KovaMediaPlaybackService.unwrapDirectCdnUrl(streamUrl);
            if (!directStream.isEmpty() && directStream.startsWith("https://")) {
                lastActiveStreamUrl = directStream;
            } else if (trackChanged) {
                lastActiveStreamUrl = "";
            }
            if (positionMs >= 0L) lastActivePositionMs = positionMs;
            if (isPlaying || (!directStream.isEmpty() && directStream.startsWith("https://"))) {
                KovaWidgetStore.updateStreamContext(
                    getApplicationContext(),
                    lastActiveTrackId,
                    lastActiveTitle,
                    lastActiveArtist,
                    lastActiveStreamUrl,
                    lastActivePositionMs
                );
            }
            if (enabled && isPlaying && !foregroundVisible) {
                return;
            }
            if ((!enabled || !isPlaying) && !serviceStartedByApp) {
                return;
            }
            final String finalTrackId = lastActiveTrackId != null ? lastActiveTrackId : "";
            runOnUiThread(() -> {
                try {
                    Intent svc = new Intent(MainActivity.this, KovaMediaPlaybackService.class);
                    if (enabled && isPlaying) {
                        serviceStartedByApp = true;
                        svc.setAction(KovaMediaPlaybackService.ACTION_UPDATE);
                        svc.putExtra("isPlaying", true);
                        svc.putExtra("trackId", finalTrackId);
                        svc.putExtra("title", title != null ? title : "");
                        svc.putExtra("artist", artist != null ? artist : "");
                        svc.putExtra("album", album != null ? album : "");
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            startForegroundService(svc);
                        } else {
                            startService(svc);
                        }
                    } else if (serviceStartedByApp && !KovaMediaPlaybackService.isHeadlessRunning() && !KovaWidgetStore.isHeadlessActive(getApplicationContext())) {
                        serviceStartedByApp = false;
                        svc.setAction(KovaMediaPlaybackService.ACTION_STOP);
                        svc.putExtra("fromApp", true);
                        startService(svc);
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void updateStreamPosition(String trackId, String streamUrl, long positionMs) {
            boolean headlessNow = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
            boolean inFreshHandoff = lastHandoffDispatchedAtMs > 0L && (SystemClock.elapsedRealtime() - lastHandoffDispatchedAtMs) < 5_000L;
            if (headlessNow || inFreshHandoff) {
                return;
            }
            boolean trackChanged = trackId != null && !trackId.isEmpty() && !trackId.equals(lastActiveTrackId);
            if (trackId != null && !trackId.isEmpty()) lastActiveTrackId = trackId;
            String directStream = KovaMediaPlaybackService.unwrapDirectCdnUrl(streamUrl);
            if (!directStream.isEmpty() && directStream.startsWith("https://")) {
                lastActiveStreamUrl = directStream;
            } else if (trackChanged) {
                lastActiveStreamUrl = "";
            }
            if (positionMs >= 0L) lastActivePositionMs = positionMs;
            KovaWidgetStore.updateStreamContext(
                getApplicationContext(),
                lastActiveTrackId,
                lastActiveTitle,
                lastActiveArtist,
                lastActiveStreamUrl,
                lastActivePositionMs
            );
        }

        @JavascriptInterface
        public void syncWidgetState(String jsonPayload) {
            boolean headlessNow = KovaMediaPlaybackService.isHeadlessRunning() || KovaWidgetStore.isHeadlessActive(getApplicationContext());
            boolean inFreshHandoff = lastHandoffDispatchedAtMs > 0L && (SystemClock.elapsedRealtime() - lastHandoffDispatchedAtMs) < 5_000L;
            if (headlessNow || inFreshHandoff) {
                return;
            }
            KovaWidgetStore.saveSnapshot(getApplicationContext(), jsonPayload);
        }

        @JavascriptInterface
        public void setRepeatPreference(int mode, int count) {
            int clampedMode = Math.max(KovaWidgetStore.REPEAT_OFF, Math.min(KovaWidgetStore.REPEAT_ONE, mode));
            int normCount = (count == 1 || count == 3 || count == 5 || count == 10 || count == 15) ? count : -1;
            KovaWidgetStore.setRepeatMode(getApplicationContext(), clampedMode);
            KovaWidgetStore.setRepeatCount(getApplicationContext(), normCount);
            KovaMediaPlaybackService.resetRepeatsAndRefreshNotificationIfRunning(getApplicationContext());
            KovaWidgetStore.notifyWidgets(getApplicationContext(), true);
        }

        @JavascriptInterface
        public String getWidgetPlaybackSnapshot() {
            return KovaWidgetStore.getSyncSnapshotJson(getApplicationContext());
        }

        @JavascriptInterface
        public void prefetchNativeStream(
            final String trackId,
            final String title,
            final String artist,
            final String directUrl,
            final int durationSec,
            final String youtubeVideoId
        ) {
            try {
                KovaMediaPlaybackService.prefetchStreamForTrack(
                    getApplicationContext(),
                    trackId,
                    title,
                    artist,
                    directUrl,
                    durationSec,
                    youtubeVideoId
                );
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public String consumePendingWidgetIntent() {
            String out = pendingWidgetIntent;
            pendingWidgetIntent = null;
            return out != null ? out : "";
        }

        @JavascriptInterface
        public String consumePendingResumeSnapshot() {
            String out = pendingResumeSnapshotJson;
            pendingResumeSnapshotJson = null;
            return out != null ? out : "";
        }

        @JavascriptInterface
        public boolean isIgnoringBatteryOptimizations() {
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
                android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean requestBatteryOptimizationExemption() {
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
                android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName())) return true;
                runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Throwable ignored) {
                        try {
                            Intent fallback = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(fallback);
                        } catch (Throwable ignored2) {}
                    }
                });
                return true;
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean handoffToWidgetAndMinimize(
            final String jsonPayload,
            final String trackId,
            final String title,
            final String artist,
            final String streamUrl,
            final long positionMs
        ) {
            try {
                KovaBetaLogger.log(getApplicationContext(), "INFO", "WIDGET_HANDOFF", "trackId=" + trackId + " title=" + title + " posMs=" + positionMs + " hasStream=" + (streamUrl != null && !streamUrl.isEmpty()) + " resolving=" + (streamUrl == null || streamUrl.isEmpty()));
                if (jsonPayload != null && !jsonPayload.isEmpty()) {
                    KovaWidgetStore.saveSnapshot(getApplicationContext(), jsonPayload);
                }
                if (trackId != null && !trackId.isEmpty()) lastActiveTrackId = trackId;
                if (title != null && !title.isEmpty()) lastActiveTitle = title;
                if (artist != null) lastActiveArtist = artist;
                final String directStream = KovaMediaPlaybackService.unwrapDirectCdnUrl(streamUrl);
                if (!directStream.isEmpty() && directStream.startsWith("https://")) {
                    lastActiveStreamUrl = directStream;
                } else {
                    lastActiveStreamUrl = "";
                }
                final long safePos = Math.max(0L, positionMs);
                lastActivePositionMs = safePos;
                backgroundPlaybackActive = true;
                KovaWidgetStore.updateStreamContext(
                    getApplicationContext(),
                    lastActiveTrackId,
                    lastActiveTitle,
                    lastActiveArtist,
                    lastActiveStreamUrl,
                    safePos
                );
                if (lastActiveStreamUrl.isEmpty()) {
                    KovaWidgetStore.updateState(getApplicationContext(), false, KovaWidgetStore.getCurrentIndex(getApplicationContext()), lastActiveTitle, "Loading stream…", safePos);
                }
                runOnUiThread(() -> {
                    try {
                        Intent handoff = new Intent(getApplicationContext(), KovaMediaPlaybackService.class);
                        handoff.setAction(KovaMediaPlaybackService.ACTION_HANDOFF_PLAY);
                        handoff.putExtra("trackId", lastActiveTrackId != null ? lastActiveTrackId : "");
                        handoff.putExtra("title", lastActiveTitle != null ? lastActiveTitle : "");
                        handoff.putExtra("artist", lastActiveArtist != null ? lastActiveArtist : "");
                        handoff.putExtra("streamUrl", lastActiveStreamUrl != null ? lastActiveStreamUrl : "");
                        handoff.putExtra("positionMs", safePos);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            getApplicationContext().startForegroundService(handoff);
                        } else {
                            getApplicationContext().startService(handoff);
                        }
                        moveTaskToBack(true);
                    } catch (Exception err) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "WIDGET_HANDOFF", "UI dispatch error: " + err.getMessage());
                    }
                });
                return true;
            } catch (Exception err) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "WIDGET_HANDOFF", "handoff failed: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public boolean playNativeStream(
            final String streamUrl,
            final String trackId,
            final String title,
            final String artist,
            final long positionMs,
            final String headersJson
        ) {
            if (streamUrl == null || !streamUrl.startsWith("https://")) return false;
            try {
                KovaBetaLogger.log(getApplicationContext(), "INFO", "NATIVE_PLAY", "Native handoff trackId=" + trackId + " posMs=" + positionMs + " hasHeaders=" + (headersJson != null && !headersJson.isEmpty()));
                final String reqTrackId = trackId != null ? trackId : (lastActiveTrackId != null ? lastActiveTrackId : "");
                final String reqTitle = title != null ? title : (lastActiveTitle != null ? lastActiveTitle : "");
                final String reqArtist = artist != null ? artist : (lastActiveArtist != null ? lastActiveArtist : "");
                final long reqPosMs = Math.max(0L, positionMs);
                lastActiveTrackId = reqTrackId;
                lastActiveTitle = reqTitle;
                lastActiveArtist = reqArtist;
                lastActiveStreamUrl = streamUrl;
                lastActivePositionMs = reqPosMs;
                backgroundPlaybackActive = true;
                final long launchGen = headlessLaunchGen.incrementAndGet();
                pendingNativeStreamGen.set(launchGen);
                runOnUiThread(() -> {
                    if (launchGen != headlessLaunchGen.get()) {
                        pendingNativeStreamGen.compareAndSet(launchGen, 0L);
                        KovaBetaLogger.log(getApplicationContext(), "INFO", "NATIVE_PLAY", "Cancelled queued ACTION_PLAY_NATIVE_STREAM gen=" + launchGen);
                        return;
                    }
                    try {
                        Intent intent = new Intent(getApplicationContext(), KovaMediaPlaybackService.class);
                        intent.setAction(KovaMediaPlaybackService.ACTION_PLAY_NATIVE_STREAM);
                        intent.putExtra("streamUrl", streamUrl);
                        intent.putExtra("trackId", reqTrackId);
                        intent.putExtra("title", reqTitle);
                        intent.putExtra("artist", reqArtist);
                        intent.putExtra("positionMs", reqPosMs);
                        intent.putExtra("headersJson", headersJson != null ? headersJson : "");
                        intent.putExtra("launchGen", launchGen);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            getApplicationContext().startForegroundService(intent);
                        } else {
                            getApplicationContext().startService(intent);
                        }
                    } catch (Exception err) {
                        pendingNativeStreamGen.compareAndSet(launchGen, 0L);
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "NATIVE_PLAY", "Native handoff dispatch failed: " + err.getMessage());
                    }
                });
                return true;
            } catch (Exception err) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "NATIVE_PLAY", "Native handoff error: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public boolean stopHeadlessPlayback() {
            try {
                headlessLaunchGen.incrementAndGet();
                boolean wasPending = pendingNativeStreamGen.getAndSet(0L) != 0L;
                boolean isRunning = KovaMediaPlaybackService.isHeadlessRunning();
                boolean storeActive = KovaWidgetStore.isHeadlessActive(getApplicationContext());
                if (!wasPending && !isRunning && !storeActive) {
                    return false;
                }
                KovaMediaPlaybackService.cancelPendingForForegroundResume();
                KovaBetaLogger.log(getApplicationContext(), "INFO", "SVC_STATE", "JS bridge stopHeadlessPlayback requested (WebView takeover) pending=" + wasPending + " running=" + isRunning + " storeActive=" + storeActive);
                final Intent stopIntent = new Intent(getApplicationContext(), KovaMediaPlaybackService.class);
                stopIntent.setAction(KovaMediaPlaybackService.ACTION_STOP_HEADLESS);
                runOnUiThread(() -> {
                    try {
                        startService(stopIntent);
                    } catch (Throwable err) {
                        KovaBetaLogger.log(getApplicationContext(), "WARN", "SVC_STATE", "stopHeadlessPlayback dispatch error: " + err.getMessage());
                    }
                });
                return true;
            } catch (Throwable err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "SVC_STATE", "stopHeadlessPlayback bridge error: " + err.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public void resolveJioSaavnDirectAsync(
            final String title,
            final String artist,
            final int durationSec,
            final String quality,
            final String requestId
        ) {
            final String reqId = requestId != null ? requestId.trim() : "";
            new Thread(() -> {
                JSONObject res = KovaMediaPlaybackService.resolveDirectJioSaavnJson(
                    getApplicationContext(),
                    title != null ? title : "",
                    artist != null ? artist : "",
                    Math.max(0, durationSec),
                    quality != null ? quality : "original"
                );
                try {
                    res.put("requestId", reqId);
                } catch (Throwable ignored) {}
                final String json = res.toString();
                if (MainActivity.this.bridge != null && MainActivity.this.bridge.getWebView() != null) {
                    MainActivity.this.bridge.getWebView().post(() -> {
                        try {
                            String js = "window.dispatchEvent(new CustomEvent('kova-android-saavn-result',{detail:" + json + "}));";
                            MainActivity.this.bridge.getWebView().evaluateJavascript(js, null);
                        } catch (Throwable ignored) {}
                    });
                }
            }, "kova-saavn-direct").start();
        }

        @JavascriptInterface
        public boolean downloadToDevice(String rawUrl, String fileName, String mimeType) {
            if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
            try {
                URL parsed = new URL(rawUrl.trim());
                if (!"https".equalsIgnoreCase(parsed.getProtocol())) return false;
                String host = parsed.getHost() != null ? parsed.getHost().toLowerCase(Locale.ROOT) : "";
                if (host.isEmpty()
                    || host.equals("localhost")
                    || host.equals("127.0.0.1")
                    || host.equals("0.0.0.0")
                    || host.endsWith(".local")
                    || host.endsWith(".internal")
                    || host.startsWith("10.")
                    || host.startsWith("192.168.")
                    || host.startsWith("169.254.")
                    || host.matches("^172\\\\.(1[6-9]|2\\\\d|3[01])\\\\..*")) {
                    return false;
                }
                String safeName = (fileName != null ? fileName : "kova-track.m4a")
                    .replaceAll("[\\\\\\\\/:*?\\\"<>|\\\\p{Cntrl}]+", "_")
                    .trim();
                if (safeName.isEmpty()) safeName = "kova-track.m4a";
                if (safeName.length() > 140) safeName = safeName.substring(0, 140);
                String safeMime = (mimeType != null && mimeType.startsWith("audio/")) ? mimeType : "audio/mp4";

                final String finalUrl = parsed.toString();
                final String finalName = safeName;
                final String finalMime = safeMime;
                runOnUiThread(() -> {
                    try {
                        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                        if (dm == null) return;
                        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(finalUrl));
                        req.setTitle(finalName);
                        req.setDescription("Downloading audio via KOVA");
                        req.setMimeType(finalMime);
                        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "KOVA/" + finalName);
                        req.setAllowedOverMetered(true);
                        req.setAllowedOverRoaming(true);
                        dm.enqueue(req);
                    } catch (Exception ignored) {}
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    public class KovaAuthBridge {
        @JavascriptInterface
        public void startNativeGoogleSignIn(String serverClientId) {
            if (serverClientId == null || serverClientId.trim().isEmpty()) {
                dispatchNativeGoogleResult(null, 10, "MISSING_CLIENT_ID");
                return;
            }
            final String clientId = serverClientId.trim();
            runOnUiThread(() -> {
                try {
                    GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                        .requestIdToken(clientId)
                        .requestEmail()
                        .build();
                    GoogleSignInClient client = GoogleSignIn.getClient(MainActivity.this, gso);
                    client.signOut().addOnCompleteListener(MainActivity.this, ignored -> {
                        try {
                            startActivityForResult(client.getSignInIntent(), RC_GOOGLE_SIGN_IN);
                        } catch (Exception e) {
                            dispatchNativeGoogleResult(null, 12500, e.getMessage());
                        }
                    });
                } catch (Exception e) {
                    dispatchNativeGoogleResult(null, 12500, e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void openExternalAuth(String url) {
            if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return;
            runOnUiThread(() -> {
                Uri uri = Uri.parse(url);
                try {
                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                        .setShowTitle(true)
                        .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                        .build();
                    customTabsIntent.launchUrl(MainActivity.this, uri);
                } catch (Exception ignored) {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                }
            });
        }

        @JavascriptInterface
        public String consumePendingAuthUrl() {
            String out = pendingAuthUrl;
            pendingAuthUrl = null;
            return out != null ? out : "";
        }
    }

    public class KovaUpdaterBridge {
        private final String allowedApiHost = "${allowedApiHost}";
        private static final long MIN_APK_BYTES = 500_000L;
        private static final long MIN_REQUIRED_APK_SPACE_BYTES = 150_000_000L;
        private static final long STORAGE_HEADROOM_BYTES = 30_000_000L;

        private boolean isTrustedUpdateUrl(String rawUrl) {
            if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
            try {
                URL parsed = new URL(rawUrl.trim());
                if (!"https".equalsIgnoreCase(parsed.getProtocol())) return false;
                String userInfo = parsed.getUserInfo();
                if (userInfo != null && !userInfo.isEmpty()) return false;
                String host = parsed.getHost() != null ? parsed.getHost().toLowerCase(Locale.ROOT) : "";
                return "github.com".equals(host)
                    || host.endsWith(".githubusercontent.com")
                    || host.equals(allowedApiHost);
            } catch (Exception ignored) {
                return false;
            }
        }

        private void emitProgress(String status, int percent, String message) {
            MainActivity.emitUpdaterEvent(status, percent, message, null, lastUpdaterReceivedBytes, lastUpdaterTotalBytes);
        }

        private void emitProgress(String status, int percent, String message, String code) {
            MainActivity.emitUpdaterEvent(status, percent, message, code, lastUpdaterReceivedBytes, lastUpdaterTotalBytes);
        }

        private void emitProgress(String status, int percent, String message, String code, long receivedBytes, long totalBytes) {
            MainActivity.emitUpdaterEvent(status, percent, message, code, receivedBytes, totalBytes);
        }

        private File getUpdatesDir() {
            File updatesDir = new File(getCacheDir(), "updates");
            if (!updatesDir.exists()) updatesDir.mkdirs();
            return updatesDir;
        }

        private File getUpdateApkFile() {
            return MainActivity.findCachedUpdateApkFile(getApplicationContext());
        }

        private File getUpdatePartFile() {
            File updatesDir = getUpdatesDir();
            File[] files = updatesDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    if (f != null && f.isFile() && f.getName().endsWith(".part")) {
                        return f;
                    }
                }
            }
            return new File(updatesDir, MainActivity.buildSafeUpdateFileName(lastDownloadedVersionName) + ".part");
        }

        private void deleteStaleApkFilesExcept(File keepFile) {
            File updatesDir = getUpdatesDir();
            File[] files = updatesDir.listFiles();
            if (files == null) return;
            for (File f : files) {
                if (f == null || !f.isFile()) continue;
                String name = f.getName();
                if (!name.endsWith(".apk")) continue;
                if (keepFile != null && f.getAbsolutePath().equals(keepFile.getAbsolutePath())) continue;
                f.delete();
            }
        }

        private boolean isValidApkZip(File f) {
            if (f == null || !f.exists() || f.length() < MIN_APK_BYTES) return false;
            try (FileInputStream fis = new FileInputStream(f)) {
                byte[] header = new byte[4];
                int n = fis.read(header);
                if (n < 4 || header[0] != 0x50 || header[1] != 0x4B || header[2] != 0x03 || header[3] != 0x04) {
                    return false;
                }
            } catch (Exception ignored) {
                return false;
            }
            try (ZipFile zf = new ZipFile(f)) {
                return zf.getEntry("AndroidManifest.xml") != null && zf.getEntry("classes.dex") != null;
            } catch (Exception ignored) {
                return false;
            }
        }

        private boolean isValidHexSha256(String value) {
            if (value == null) return false;
            String trimmed = value.trim();
            return trimmed.length() == 64 && trimmed.matches("^[0-9a-fA-F]{64}$");
        }

        private String computeFileSha256Hex(File file) throws Exception {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[32768];
            try (FileInputStream fis = new FileInputStream(file)) {
                int n;
                while ((n = fis.read(buf)) != -1) {
                    digest.update(buf, 0, n);
                }
            }
            byte[] hash = digest.digest();
            char[] hexChars = "0123456789abcdef".toCharArray();
            char[] out = new char[hash.length * 2];
            for (int i = 0; i < hash.length; i++) {
                int v = hash[i] & 0xFF;
                out[i * 2] = hexChars[v >>> 4];
                out[i * 2 + 1] = hexChars[v & 0x0F];
            }
            return new String(out);
        }

        private Set<String> signatureHashes(Signature[] sigs) {
            Set<String> set = new HashSet<>();
            if (sigs == null) return set;
            for (Signature sig : sigs) {
                if (sig == null) continue;
                try {
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    byte[] h = md.digest(sig.toByteArray());
                    StringBuilder sb = new StringBuilder(h.length * 2);
                    for (byte b : h) {
                        sb.append(String.format(Locale.ROOT, "%02x", b & 0xFF));
                    }
                    set.add(sb.toString());
                } catch (Exception ignored) {}
            }
            return set;
        }

        private boolean areSignaturesCompatible(PackageInfo installed, PackageInfo archive) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                if (installed.signingInfo != null && archive.signingInfo != null) {
                    boolean instMulti = installed.signingInfo.hasMultipleSigners();
                    boolean archMulti = archive.signingInfo.hasMultipleSigners();
                    Set<String> instCurrent = signatureHashes(installed.signingInfo.getApkContentsSigners());
                    Set<String> archCurrent = signatureHashes(archive.signingInfo.getApkContentsSigners());
                    if (instCurrent.isEmpty() || archCurrent.isEmpty()) {
                        return false;
                    }
                    if (instMulti || archMulti) {
                        return instCurrent.equals(archCurrent);
                    }
                    if (instCurrent.equals(archCurrent)) {
                        return true;
                    }
                    Set<String> archHistory = signatureHashes(archive.signingInfo.getSigningCertificateHistory());
                    for (String instHash : instCurrent) {
                        if (archHistory.contains(instHash)) {
                            return true;
                        }
                    }
                    return false;
                }
                return false;
            }
            if (installed.signatures != null && installed.signatures.length > 0
                && archive.signatures != null && archive.signatures.length > 0) {
                Set<String> instSet = signatureHashes(installed.signatures);
                Set<String> archSet = signatureHashes(archive.signatures);
                return !instSet.isEmpty() && instSet.equals(archSet);
            }
            return false;
        }

        private long getVersionCodeCompat(PackageInfo info) {
            if (info == null) return 0L;
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : (long) info.versionCode;
        }

        private String formatMb(long bytes) {
            double mb = Math.max(0L, bytes) / 1048576.0;
            return String.format(Locale.ROOT, "%.1f", mb);
        }

        private void cleanupStaleApkIfNeeded() {
            if (updaterDownloading) return;
            try {
                File[] cachedFiles = getUpdatesDir().listFiles();
                if (cachedFiles != null) {
                    for (File cf : cachedFiles) {
                        if (cf != null && cf.isFile() && cf.getName().endsWith(".part")) {
                            cf.delete();
                        }
                    }
                }
                File apkFile = getUpdateApkFile();
                if (!apkFile.exists()) return;
                PackageManager pm = getPackageManager();
                PackageInfo archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
                PackageInfo installed = pm.getPackageInfo(getPackageName(), 0);
                if (archive == null) {
                    apkFile.delete();
                    return;
                }
                long archiveCode = getVersionCodeCompat(archive);
                long installedCode = getVersionCodeCompat(installed);
                if (archive.packageName != null
                    && archive.packageName.equals(getPackageName())
                    && installedCode >= archiveCode) {
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Cleaning up stale cached APK installed=" + installedCode + " cached=" + archiveCode);
                    apkFile.delete();
                    lastDownloadedVersionName = "";
                }
            } catch (Exception ignored) {}
        }

        private boolean verifyApkArchive(File apkFile, long expectedSizeBytes, String expectedSha256) {
            if (!isValidApkZip(apkFile)) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "INVALID_APK zip check failed len=" + (apkFile != null ? apkFile.length() : -1L));
                emitProgress("error", 0, "Downloaded file is not a valid APK. Please retry or download via browser.", "INVALID_APK");
                return false;
            }
            if (expectedSizeBytes > 0L && apkFile.length() != expectedSizeBytes) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "INCOMPLETE_DOWNLOAD actual=" + apkFile.length() + " expected=" + expectedSizeBytes);
                emitProgress("error", 0, "Downloaded APK size did not match expected size. Please retry.", "INCOMPLETE_DOWNLOAD");
                return false;
            }
            String cleanSha = expectedSha256 != null ? expectedSha256.trim() : "";
            if (isValidHexSha256(cleanSha)) {
                try {
                    String actualSha = computeFileSha256Hex(apkFile);
                    if (!actualSha.equalsIgnoreCase(cleanSha)) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "CHECKSUM_MISMATCH actual=" + actualSha + " expected=" + cleanSha);
                        emitProgress("error", 0, "APK integrity checksum did not match. Please retry or use the direct APK link.", "CHECKSUM_MISMATCH");
                        return false;
                    }
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "SHA-256 verified ok=" + actualSha);
                } catch (Exception shaErr) {
                    KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "SHA-256 verification error: " + shaErr.getMessage());
                    emitProgress("error", 0, "Could not verify APK checksum. Please retry.", "CHECKSUM_MISMATCH");
                    return false;
                }
            } else if (!cleanSha.isEmpty()) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "Ignoring malformed expectedSha256 len=" + cleanSha.length());
            }

            PackageManager pm = getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
            if (archive == null) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "getPackageArchiveInfo returned null len=" + apkFile.length());
                emitProgress("error", 0, "Downloaded APK appears corrupted. Please retry or download via browser.", "INVALID_APK");
                return false;
            }
            KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Archive pkg=" + archive.packageName + " installedPkg=" + getPackageName() + " size=" + apkFile.length());
            if (archive.packageName == null || !archive.packageName.equals(getPackageName())) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "PACKAGE_MISMATCH archive=" + archive.packageName + " installed=" + getPackageName());
                emitProgress("error", 0, "Update package ID does not match this app.", "PACKAGE_MISMATCH");
                return false;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                && archive.applicationInfo != null
                && archive.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "INSTALL_INCOMPATIBLE minSdk=" + archive.applicationInfo.minSdkVersion + " deviceSdk=" + Build.VERSION.SDK_INT);
                emitProgress("error", 0, "This update requires a newer Android version.", "INSTALL_INCOMPATIBLE");
                return false;
            }
            try {
                PackageInfo installed = pm.getPackageInfo(getPackageName(), flags);
                long archiveCode = getVersionCodeCompat(archive);
                long installedCode = getVersionCodeCompat(installed);
                if (archiveCode < installedCode) {
                    KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "VERSION_DOWNGRADE archive=" + archiveCode + " installed=" + installedCode);
                    emitProgress("error", 0, "Downloaded build (" + archiveCode + ") is older than the installed build (" + installedCode + ").", "VERSION_DOWNGRADE");
                    return false;
                }
                if (!areSignaturesCompatible(installed, archive)) {
                    KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "SIGNATURE_MISMATCH sdk=" + Build.VERSION.SDK_INT);
                    emitProgress("error", 0, "Signing key changed — uninstall the current build and install this APK fresh.", "SIGNATURE_MISMATCH");
                    return false;
                }
            } catch (Exception precheckErr) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "Installed package precheck skipped: " + precheckErr.getMessage());
            }
            return true;
        }

        private boolean movePartToFinalApk(File partFile, File finalFile) {
            try {
                if (finalFile.exists() && !finalFile.delete()) {
                    KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "Could not delete previous APK before rename");
                }
                if (partFile.renameTo(finalFile)) {
                    return true;
                }
                try (FileInputStream in = new FileInputStream(partFile);
                     FileOutputStream out = new FileOutputStream(finalFile)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                partFile.delete();
                return finalFile.exists() && finalFile.length() >= MIN_APK_BYTES;
            } catch (Exception err) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "movePartToFinalApk error: " + err.getMessage());
                return false;
            }
        }

        private boolean launchViaPackageInstallerSession(File apkFile) {
            PackageInstaller.Session session = null;
            int sessionId = -1;
            try {
                PackageInstaller installer = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(getPackageName());
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    try {
                        params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                    } catch (Throwable ignored) {
                        params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
                    }
                }
                params.setSize(apkFile.length());
                sessionId = installer.createSession(params);
                session = installer.openSession(sessionId);
                String sessionApkName = (apkFile.getName() != null && apkFile.getName().endsWith(".apk")) ? apkFile.getName() : "kova-update.apk";
                try (OutputStream out = session.openWrite(sessionApkName, 0L, apkFile.length());
                     FileInputStream in = new FileInputStream(apkFile)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    session.fsync(out);
                }
                Intent statusIntent = new Intent(getApplicationContext(), KovaInstallStatusReceiver.class);
                statusIntent.setAction(KovaInstallStatusReceiver.ACTION_INSTALL_STATUS);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    piFlags |= PendingIntent.FLAG_MUTABLE;
                }
                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                    getApplicationContext(),
                    sessionId,
                    statusIntent,
                    piFlags
                );
                emitProgress("installing", 100, "Opening Android package installer...", null, apkFile.length(), apkFile.length());
                session.commit(pendingIntent.getIntentSender());
                session.close();
                session = null;
                KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Committed PackageInstaller session=" + sessionId + " bytes=" + apkFile.length());
                return true;
            } catch (Exception err) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "PackageInstaller session failed (falling back to FileProvider): " + err.getClass().getSimpleName() + ": " + err.getMessage());
                if (session != null) {
                    try { session.abandon(); } catch (Exception ignored) {}
                    try { session.close(); } catch (Exception ignored) {}
                } else if (sessionId >= 0) {
                    try { getPackageManager().getPackageInstaller().abandonSession(sessionId); } catch (Exception ignored) {}
                }
                return false;
            }
        }

        private boolean launchViaFileProviderIntent(File apkFile) {
            try {
                final Uri apkUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".kovafileprovider",
                    apkFile
                );
                KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Launching FileProvider installer uri=" + apkUri);
                emitProgress("installing", 100, "Opening Android package installer...", null, apkFile.length(), apkFile.length());
                runOnUiThread(() -> {
                    try {
                        Intent installIntent = new Intent(Intent.ACTION_VIEW);
                        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                        installIntent.setClipData(ClipData.newRawUri("KOVA Update", apkUri));
                        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        List<ResolveInfo> resolvers = getPackageManager().queryIntentActivities(installIntent, PackageManager.MATCH_DEFAULT_ONLY);
                        KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Installer resolvers count=" + (resolvers != null ? resolvers.size() : 0));
                        for (ResolveInfo ri : resolvers) {
                            if (ri.activityInfo != null && ri.activityInfo.packageName != null) {
                                grantUriPermission(ri.activityInfo.packageName, apkUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            }
                        }
                        startActivity(installIntent);
                    } catch (Exception e) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "startActivity installer error: " + e.getMessage());
                        emitProgress("error", 0, "Android package manager declined this APK. Download directly using the APK button.", "INSTALL_FAILED");
                    }
                });
                return true;
            } catch (Exception e) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "launchViaFileProviderIntent error: " + e.getMessage());
                emitProgress("error", 0, "Could not launch package installer. Try downloading directly.", "INSTALL_FAILED");
                return false;
            }
        }

        private boolean launchApkInstaller(File apkFile, boolean alreadyVerified) {
            if (!alreadyVerified && !verifyApkArchive(apkFile, 0L, "")) {
                return false;
            }
            if (launchViaPackageInstallerSession(apkFile)) {
                return true;
            }
            return launchViaFileProviderIntent(apkFile);
        }

        @JavascriptInterface
        public boolean canInstallPackages() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
            try {
                return getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openInstallSettings() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
            pendingInstallPermissionResume = true;
            emitProgress("permission", 0, "Enable 'Install unknown apps' for KOVA, then return here to install.");
            runOnUiThread(() -> {
                try {
                    Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(permIntent);
                    return;
                } catch (Exception scopedErr) {
                    KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "Scoped unknown-sources intent failed, trying generic: " + scopedErr.getMessage());
                }
                try {
                    Intent fallbackIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(fallbackIntent);
                } catch (Exception fallbackErr) {
                    pendingInstallPermissionResume = false;
                    KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Generic unknown-sources intent failed: " + fallbackErr.getMessage());
                    emitProgress("error", 0, "Could not open 'Install unknown apps' settings. Open Settings → Apps → KOVA → Install unknown apps manually.", "INSTALL_FAILED");
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean cancelDownload() {
            updaterCancelRequested = true;
            final HttpURLConnection conn = activeUpdaterConnection;
            if (conn != null) {
                new Thread(() -> {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }).start();
            }
            if (!updaterDownloading) {
                File part = getUpdatePartFile();
                if (part.exists()) part.delete();
                emitProgress("error", 0, "Download cancelled.", "CANCELLED", 0L, 0L);
            }
            KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "cancelDownload requested downloading=" + updaterDownloading);
            return true;
        }

        @JavascriptInterface
        public boolean clearDownloadedApk() {
            clearUpdaterCacheFiles(getApplicationContext());
            lastUpdaterErrorCode = "";
            lastUpdaterErrorMessage = "";
            lastUpdaterReceivedBytes = 0L;
            lastUpdaterTotalBytes = 0L;
            lastUpdaterPercent = 0;
            KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "clearDownloadedApk executed");
            return true;
        }

        @JavascriptInterface
        public boolean hasDownloadedApk() {
            cleanupStaleApkIfNeeded();
            return isValidApkZip(getUpdateApkFile());
        }

        @JavascriptInterface
        public boolean openDownloadedApk() {
            cleanupStaleApkIfNeeded();
            File apkFile = getUpdateApkFile();
            if (!isValidApkZip(apkFile)) return false;
            if (!canInstallPackages()) {
                openInstallSettings();
                return false;
            }
            return launchApkInstaller(apkFile, false);
        }

        @JavascriptInterface
        public String getUpdateBridgeState() {
            cleanupStaleApkIfNeeded();
            JSONObject obj = new JSONObject();
            try {
                File apkFile = getUpdateApkFile();
                boolean hasApk = isValidApkZip(apkFile);
                long dlBytes = hasApk ? apkFile.length() : 0L;
                String dlVersion = lastDownloadedVersionName != null ? lastDownloadedVersionName : "";
                if (hasApk && dlVersion.isEmpty()) {
                    try {
                        PackageInfo archive = getPackageManager().getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
                        if (archive != null && archive.versionName != null) {
                            dlVersion = archive.versionName;
                            lastDownloadedVersionName = dlVersion;
                        }
                    } catch (Exception ignored) {}
                }
                obj.put("downloading", updaterDownloading);
                obj.put("percent", lastUpdaterPercent);
                obj.put("receivedBytes", lastUpdaterReceivedBytes);
                obj.put("totalBytes", lastUpdaterTotalBytes);
                obj.put("hasDownloadedApk", hasApk);
                obj.put("canInstall", canInstallPackages());
                obj.put("downloadedBytes", dlBytes);
                obj.put("downloadedVersionName", dlVersion);
                obj.put("lastErrorCode", lastUpdaterErrorCode != null ? lastUpdaterErrorCode : "");
                obj.put("lastErrorMessage", lastUpdaterErrorMessage != null ? lastUpdaterErrorMessage : "");
            } catch (Exception ignored) {}
            return obj.toString();
        }

        @JavascriptInterface
        public String getInstalledAppVersion() {
            JSONObject obj = new JSONObject();
            String certSha256 = "";
            try {
                int sigFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? PackageManager.GET_SIGNING_CERTIFICATES
                    : PackageManager.GET_SIGNATURES;
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), sigFlags);
                long code = getVersionCodeCompat(info);
                try {
                    Signature[] sigs = null;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        if (info.signingInfo != null) {
                            sigs = info.signingInfo.hasMultipleSigners()
                                ? info.signingInfo.getApkContentsSigners()
                                : info.signingInfo.getSigningCertificateHistory();
                            if (sigs == null || sigs.length == 0) {
                                sigs = info.signingInfo.getApkContentsSigners();
                            }
                        }
                    } else {
                        sigs = info.signatures;
                    }
                    if (sigs != null && sigs.length > 0) {
                        Signature leaf = sigs[sigs.length - 1];
                        if (leaf != null) {
                            MessageDigest md = MessageDigest.getInstance("SHA-256");
                            byte[] digest = md.digest(leaf.toByteArray());
                            StringBuilder sb = new StringBuilder(digest.length * 2);
                            for (byte b : digest) {
                                sb.append(String.format(Locale.ROOT, "%02x", b & 0xFF));
                            }
                            certSha256 = sb.toString();
                        }
                    }
                } catch (Throwable ignored) {}
                obj.put("versionName", info.versionName != null ? info.versionName : "0.0.0");
                obj.put("versionCode", code);
                obj.put("packageName", getPackageName());
                obj.put("isBetaClone", KovaBetaLogger.isBetaBuild());
                obj.put("signingCertSha256", certSha256);
            } catch (Exception ignored) {
                try {
                    obj.put("versionName", "0.0.0");
                    obj.put("versionCode", 0);
                    obj.put("packageName", getPackageName());
                    obj.put("isBetaClone", KovaBetaLogger.isBetaBuild());
                    obj.put("signingCertSha256", certSha256);
                } catch (Exception ignored2) {}
            }
            return obj.toString();
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(final String rawUrl, final String versionName) {
            return downloadAndInstallApkVerified(rawUrl, versionName, "", 0L);
        }

        @JavascriptInterface
        public boolean downloadAndInstallApkVerified(final String rawUrl, final String versionName, final String expectedSha256, final long expectedSizeBytes) {
            if (updaterDownloading) return true;
            final String safeVersion = (versionName != null && !versionName.trim().isEmpty()) ? versionName.trim() : "latest";
            final String safeExpectedSha = expectedSha256 != null ? expectedSha256.trim() : "";
            KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "downloadAndInstallApkVerified requested version=" + safeVersion + " expectedSize=" + expectedSizeBytes + " hasSha=" + (!safeExpectedSha.isEmpty()) + " url=" + rawUrl);
            if (!isTrustedUpdateUrl(rawUrl)) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "UNTRUSTED_URL: " + rawUrl);
                emitProgress("error", 0, "Blocked untrusted update source URL.", "UNTRUSTED_URL", 0L, 0L);
                return false;
            }
            if (!canInstallPackages()) {
                KovaBetaLogger.log(getApplicationContext(), "WARN", "UPDATER", "Missing REQUEST_INSTALL_PACKAGES permission -> opening settings");
                openInstallSettings();
                return false;
            }

            long preRequired = Math.max(expectedSizeBytes, MIN_REQUIRED_APK_SPACE_BYTES) + STORAGE_HEADROOM_BYTES;
            long preUsable = getCacheDir().getUsableSpace();
            if (preUsable > 0L && preUsable < preRequired) {
                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "STORAGE_LOW usable=" + preUsable + " required=" + preRequired);
                emitProgress("error", 0, "Not enough free storage space to download the update (" + formatMb(preRequired) + " MB required).", "STORAGE_LOW", 0L, expectedSizeBytes > 0L ? expectedSizeBytes : 0L);
                return false;
            }

            updaterCancelRequested = false;
            updaterDownloading = true;
            lastUpdaterErrorCode = "";
            lastUpdaterErrorMessage = "";
            lastUpdaterReceivedBytes = 0L;
            lastUpdaterTotalBytes = expectedSizeBytes > 0L ? expectedSizeBytes : 0L;
            lastUpdaterPercent = 0;
            emitProgress("downloading", 0, "Starting download...", null, 0L, lastUpdaterTotalBytes);

            new Thread(() -> {
                HttpURLConnection conn = null;
                InputStream in = null;
                FileOutputStream out = null;
                File partFile = null;
                File finalApkFile = null;
                try {
                    String currentUrl = rawUrl.trim();
                    int redirects = 0;
                    int finalHttpCode = -1;
                    boolean reachedFinalResponse = false;
                    while (redirects < 6) {
                        if (updaterCancelRequested) {
                            emitProgress("error", 0, "Download cancelled.", "CANCELLED", 0L, lastUpdaterTotalBytes);
                            return;
                        }
                        if (!isTrustedUpdateUrl(currentUrl)) {
                            KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Redirect blocked UNTRUSTED_URL: " + currentUrl);
                            emitProgress("error", 0, "Redirect host is not allowed for updates.", "UNTRUSTED_URL", 0L, 0L);
                            return;
                        }
                        conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                        activeUpdaterConnection = conn;
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(45000);
                        conn.setRequestProperty("Accept-Encoding", "identity");
                        conn.setRequestProperty("User-Agent", "KOVA-Android-Updater/1.0");
                        conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");
                        int code = conn.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            conn = null;
                            activeUpdaterConnection = null;
                            if (loc == null || loc.trim().isEmpty()) {
                                KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Redirect missing Location code=" + code);
                                emitProgress("error", 0, "Update server returned an invalid redirect.", "HTTP_ERROR", 0L, 0L);
                                return;
                            }
                            currentUrl = new URL(new URL(currentUrl), loc.trim()).toString();
                            redirects++;
                            continue;
                        }
                        finalHttpCode = code;
                        reachedFinalResponse = true;
                        break;
                    }
                    if (!reachedFinalResponse || conn == null) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Too many redirects count=" + redirects);
                        emitProgress("error", 0, "Update server redirected too many times. Try the direct APK link.", "HTTP_ERROR", 0L, 0L);
                        return;
                    }
                    if (finalHttpCode != HttpURLConnection.HTTP_OK) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Download HTTP error code=" + finalHttpCode + " redirects=" + redirects);
                        emitProgress("error", 0, "Could not download the latest APK (HTTP " + finalHttpCode + "). Try the direct APK link.", "HTTP_ERROR", 0L, 0L);
                        return;
                    }

                    long contentLength = conn.getContentLengthLong();
                    long total = contentLength > 0L ? contentLength : (expectedSizeBytes > 0L ? expectedSizeBytes : -1L);
                    long requiredBytes = Math.max(Math.max(expectedSizeBytes, Math.max(contentLength, 0L)), MIN_REQUIRED_APK_SPACE_BYTES) + STORAGE_HEADROOM_BYTES;
                    long usableBytes = getCacheDir().getUsableSpace();
                    if (usableBytes > 0L && usableBytes < requiredBytes) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "STORAGE_LOW after headers usable=" + usableBytes + " required=" + requiredBytes);
                        emitProgress("error", 0, "Not enough free storage space to download the update (" + formatMb(requiredBytes) + " MB required).", "STORAGE_LOW", 0L, Math.max(0L, total));
                        return;
                    }

                    File updatesDir = new File(getCacheDir(), "updates");
                    if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                        emitProgress("error", 0, "Could not prepare update cache directory.", "STORAGE_LOW", 0L, 0L);
                        return;
                    }
                    String versionedApkName = MainActivity.buildSafeUpdateFileName(safeVersion);
                    partFile = new File(updatesDir, versionedApkName + ".part");
                    finalApkFile = new File(updatesDir, versionedApkName);
                    String canonicalDir = updatesDir.getCanonicalPath() + File.separator;
                    if (!partFile.getCanonicalPath().startsWith(canonicalDir) || !finalApkFile.getCanonicalPath().startsWith(canonicalDir)) {
                        emitProgress("error", 0, "Invalid update destination path.", "INVALID_APK", 0L, 0L);
                        return;
                    }
                    if (partFile.exists()) partFile.delete();

                    long received = 0L;
                    int lastPct = -1;
                    long lastEmitMs = 0L;
                    long lastIndeterminateBytes = 0L;
                    lastUpdaterTotalBytes = Math.max(0L, total);
                    in = conn.getInputStream();
                    out = new FileOutputStream(partFile);
                    byte[] buffer = new byte[32768];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (updaterCancelRequested) {
                            KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Download cancelled at bytes=" + received);
                            out.close();
                            out = null;
                            partFile.delete();
                            emitProgress("error", 0, "Download cancelled.", "CANCELLED", received, Math.max(0L, total));
                            return;
                        }
                        out.write(buffer, 0, read);
                        received += read;
                        long nowMs = SystemClock.elapsedRealtime();
                        if (total > 0L) {
                            int pct = (int) Math.min(100L, (received * 100L) / total);
                            if (pct != lastPct && (pct == 100 || pct - lastPct >= 2 || (nowMs - lastEmitMs) >= 500L)) {
                                lastPct = pct;
                                lastEmitMs = nowMs;
                                emitProgress("downloading", pct, "Downloading v" + safeVersion + " (" + formatMb(received) + " / " + formatMb(total) + " MB)...", null, received, total);
                            }
                        } else if ((received - lastIndeterminateBytes) >= 1_000_000L || (nowMs - lastEmitMs) >= 700L) {
                            lastIndeterminateBytes = received;
                            lastEmitMs = nowMs;
                            emitProgress("downloading", 0, "Downloading v" + safeVersion + " (" + formatMb(received) + " MB)...", null, received, 0L);
                        }
                    }
                    out.flush();
                    out.close();
                    out = null;

                    if (updaterCancelRequested) {
                        if (partFile.exists()) partFile.delete();
                        emitProgress("error", 0, "Download cancelled.", "CANCELLED", received, Math.max(0L, total));
                        return;
                    }
                    if (contentLength > 0L && received != contentLength) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "INCOMPLETE_DOWNLOAD received=" + received + " contentLength=" + contentLength);
                        if (partFile.exists()) partFile.delete();
                        emitProgress("error", 0, "Download ended early (" + formatMb(received) + " / " + formatMb(contentLength) + " MB). Please retry.", "INCOMPLETE_DOWNLOAD", received, contentLength);
                        return;
                    }
                    if (expectedSizeBytes > 0L && received != expectedSizeBytes) {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "INCOMPLETE_DOWNLOAD received=" + received + " expectedSizeBytes=" + expectedSizeBytes);
                        if (partFile.exists()) partFile.delete();
                        emitProgress("error", 0, "Downloaded APK size mismatch (" + formatMb(received) + " / " + formatMb(expectedSizeBytes) + " MB). Please retry.", "INCOMPLETE_DOWNLOAD", received, expectedSizeBytes);
                        return;
                    }

                    emitProgress("verifying", 100, "Verifying APK integrity and signature...", null, received, Math.max(received, Math.max(0L, total)));
                    if (!verifyApkArchive(partFile, expectedSizeBytes, safeExpectedSha)) {
                        if (partFile.exists()) partFile.delete();
                        return;
                    }
                    deleteStaleApkFilesExcept(finalApkFile);
                    if (!movePartToFinalApk(partFile, finalApkFile)) {
                        if (partFile.exists()) partFile.delete();
                        emitProgress("error", 0, "Could not save verified update file. Check available storage.", "STORAGE_LOW", received, Math.max(0L, total));
                        return;
                    }
                    lastDownloadedVersionName = safeVersion;
                    KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "APK download verified bytes=" + received + " -> launchApkInstaller");
                    launchApkInstaller(finalApkFile, true);
                } catch (Exception e) {
                    if (partFile != null && partFile.exists()) partFile.delete();
                    if (updaterCancelRequested) {
                        KovaBetaLogger.log(getApplicationContext(), "INFO", "UPDATER", "Download cancelled (exception path): " + e.getMessage());
                        emitProgress("error", 0, "Download cancelled.", "CANCELLED", lastUpdaterReceivedBytes, lastUpdaterTotalBytes);
                    } else {
                        KovaBetaLogger.log(getApplicationContext(), "ERROR", "UPDATER", "Download exception: " + e.getMessage());
                        emitProgress("error", 0, "Update download failed. Check your connection or use the APK link.", "DOWNLOAD_FAILED", lastUpdaterReceivedBytes, lastUpdaterTotalBytes);
                    }
                } finally {
                    updaterDownloading = false;
                    activeUpdaterConnection = null;
                    try { if (in != null) in.close(); } catch (Exception ignored) {}
                    try { if (out != null) out.close(); } catch (Exception ignored) {}
                    try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
                }
            }).start();
            return true;
        }
    }

    public class KovaBetaLoggerBridge {
        @JavascriptInterface
        public boolean isBetaBuild() {
            return KovaBetaLogger.isBetaBuild();
        }

        @JavascriptInterface
        public String getPackageName() {
            return MainActivity.this.getPackageName();
        }

        @JavascriptInterface
        public void log(String level, String tag, String message) {
            KovaBetaLogger.log(getApplicationContext(), level, tag, message);
        }

        @JavascriptInterface
        public void logAppEvent(String level, String category, String event, String detailsJson) {
            String suffix = (detailsJson != null && !detailsJson.isEmpty() && !"{}".equals(detailsJson)) ? " | " + detailsJson : "";
            KovaBetaLogger.log(getApplicationContext(), level, category, (event != null ? event : "") + suffix);
        }

        @JavascriptInterface
        public void logBatchJsonl(String jsonl) {
            KovaBetaLogger.appendBatchJsonl(getApplicationContext(), jsonl);
        }

        @JavascriptInterface
        public String getNativeLogs() {
            return KovaBetaLogger.readAll(getApplicationContext());
        }

        @JavascriptInterface
        public String getNativeJsonl() {
            return KovaBetaLogger.readAllJsonl(getApplicationContext());
        }

        @JavascriptInterface
        public String getNativeLogStats() {
            return KovaBetaLogger.getStatsJson(getApplicationContext());
        }

        @JavascriptInterface
        public String getNativeStatsJson() {
            return KovaBetaLogger.getStatsJson(getApplicationContext());
        }

        @JavascriptInterface
        public void clearNativeLogs() {
            KovaBetaLogger.clear(getApplicationContext());
        }

        @JavascriptInterface
        public void markBug(String note, String snapshotJson) {
            KovaBetaLogger.markBug(getApplicationContext(), note, snapshotJson);
        }

        @JavascriptInterface
        public String saveLogToDownloads(String fileName, String content) {
            return KovaBetaLogger.saveToDownloads(getApplicationContext(), fileName, content);
        }

        @JavascriptInterface
        public String saveBinaryToDownloads(String fileName, String base64Content, String mimeType) {
            return KovaBetaLogger.saveBinaryToDownloads(getApplicationContext(), fileName, base64Content, mimeType);
        }

        @JavascriptInterface
        public String collectRecentLogcat() {
            return KovaBetaLogger.collectRecentLogcat(200);
        }

        @JavascriptInterface
        public void triggerTestCrash() {
            if (!KovaBetaLogger.isBetaBuild()) return;
            throw new RuntimeException("KOVA Beta forced diagnostic test crash");
        }
    }
}
`,
);

// 4g. Bump minSdkVersion to 24 in android/variables.gradle (required by youtubedl-android 0.18.1)
const variablesGradlePath = path.join(androidDir, 'variables.gradle');
if (fs.existsSync(variablesGradlePath)) {
  let vars = fs.readFileSync(variablesGradlePath, 'utf8');
  if (/minSdkVersion\s*=\s*\d+/.test(vars)) {
    vars = vars.replace(/minSdkVersion\s*=\s*\d+/, (match) => {
      const num = Number((match.match(/\d+/) || ['0'])[0]);
      return num < 24 ? 'minSdkVersion = 24' : match;
    });
  } else {
    vars = vars.replace(/ext\s*\{/, 'ext {\n    minSdkVersion = 24');
  }
  fs.writeFileSync(variablesGradlePath, vars);
}

// 5. Configure authentic Release signing + youtubedl-android (yt-dlp + ffmpeg + aria2c) in android/app/build.gradle
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  const versionCode = Number(process.env.KOVA_ANDROID_VERSION_CODE || '2000') || 2000;
  const versionName = (process.env.KOVA_ANDROID_VERSION_NAME || '2.0.0').replace(/^v/i, '');

  gradle = gradle.replace(/applicationId\s+"[^"]+"/, `applicationId "${targetAppId}"`);
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);
  gradle = gradle.replace(/minSdkVersion\s+(?:rootProject\.ext\.minSdkVersion|2[0-3]|1\d)/g, 'minSdkVersion 24');

  if (!gradle.includes('abiFilters')) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a', 'armeabi-v7a'\n        }`,
    );
  }
  if (!gradle.includes('useLegacyPackaging')) {
    gradle = gradle.replace(
      /android\s*\{/,
      `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n    }`,
    );
  }

  if (!gradle.includes('signingConfigs')) {
    const signingBlock = `    signingConfigs {
        release {
            storeFile file(System.getenv("KOVA_KEYSTORE_PATH") ?: "kova-release.keystore")
            storePassword System.getenv("KOVA_KEYSTORE_PASSWORD") ?: ""
            keyAlias System.getenv("KOVA_KEY_ALIAS") ?: "kova"
            keyPassword System.getenv("KOVA_KEY_PASSWORD") ?: ""
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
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
  if (!gradle.includes('androidx.browser:browser:')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "androidx.browser:browser:1.8.0"\n    implementation "com.google.android.gms:play-services-auth:21.3.0"`,
    );
  }
  if (!gradle.includes('io.github.junkfood02.youtubedl-android:')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"\n    implementation "io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1"`,
    );
  }
  if (!gradle.includes('androidx.media3:media3-exoplayer:')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "androidx.media3:media3-exoplayer:1.3.1"\n    implementation "androidx.media3:media3-exoplayer-hls:1.3.1"`,
    );
  }
  fs.writeFileSync(appGradlePath, gradle);
}

console.log('Configured Android project with curved Home-Screen Widget, headless MediaPlayer + Media3 ExoPlayer HLS service, on-device yt-dlp + ffmpeg (youtubedl-android 0.18.1, native HTTP downloader), adaptive icons, deep-link auth, and release signing.');
