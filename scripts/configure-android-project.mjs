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
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'android.permission.POST_NOTIFICATIONS',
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

// 4a. Generate real Android Foreground Media Service (AudioFocus + MediaSession + PARTIAL_WAKE_LOCK + WifiLock + Lockscreen Notification)
const javaPkgDir = path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'xeno', 'kova');
fs.mkdirSync(javaPkgDir, { recursive: true });
fs.writeFileSync(
  path.join(javaPkgDir, 'KovaMediaPlaybackService.java'),
  `package com.xeno.kova;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

public class KovaMediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "kova_media_playback_channel";
    public static final int NOTIFICATION_ID = 4109;
    public static final String ACTION_UPDATE = "com.xeno.kova.ACTION_BG_UPDATE";
    public static final String ACTION_PLAY_PAUSE = "com.xeno.kova.ACTION_MEDIA_PLAY_PAUSE";
    public static final String ACTION_NEXT = "com.xeno.kova.ACTION_MEDIA_NEXT";
    public static final String ACTION_PREV = "com.xeno.kova.ACTION_MEDIA_PREV";
    public static final String ACTION_STOP = "com.xeno.kova.ACTION_BG_STOP";

    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private MediaSession mediaSession;
    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            MainActivity.dispatchJsMediaEvent("kova-media-play-pause");
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        initMediaSession();
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "KovaStudioMediaSession");
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    MainActivity.dispatchJsMediaEvent("kova-media-play-pause");
                }

                @Override
                public void onPause() {
                    MainActivity.dispatchJsMediaEvent("kova-media-play-pause");
                }

                @Override
                public void onSkipToNext() {
                    MainActivity.dispatchJsMediaEvent("kova-media-next");
                }

                @Override
                public void onSkipToPrevious() {
                    MainActivity.dispatchJsMediaEvent("kova-media-prev");
                }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void updateMediaSession(String title, String artist, String album, boolean isPlaying) {
        if (mediaSession == null) return;
        try {
            MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title != null && !title.isEmpty() ? title : "KOVA Studio Audio")
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist != null && !artist.isEmpty() ? artist : "KOVA")
                .putString(MediaMetadata.METADATA_KEY_ALBUM, album != null ? album : "KOVA");
            mediaSession.setMetadata(meta.build());

            long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
            PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setState(isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, isPlaying ? 1.0f : 0.0f)
                .build();
            mediaSession.setPlaybackState(state);
            mediaSession.setActive(isPlaying);
        } catch (Exception ignored) {}
    }

    private void requestAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();
                    audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setOnAudioFocusChangeListener(focusListener)
                        .build();
                }
                audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
        } catch (Exception ignored) {}
    }

    private void abandonAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            } else {
                audioManager.abandonAudioFocus(focusListener);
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
            channel.setDescription("Keeps KOVA studio music playing while screen is off or app is in background");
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
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(12L * 60L * 60L * 1000L);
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
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {}
    }

    private PendingIntent actionPendingIntent(String action, int reqCode) {
        Intent i = new Intent(this, KovaMediaPlaybackService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private Notification buildNotification(String title, String artist, boolean isPlaying) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 100, openIntent, openFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        builder.setContentTitle(title != null && !title.isEmpty() ? title : "KOVA Studio Audio")
            .setContentText(artist != null && !artist.isEmpty() ? artist : (isPlaying ? "Playing in background" : "Paused"))
            .setSmallIcon(getApplicationInfo().icon)
            .setContentIntent(contentIntent)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Prev", actionPendingIntent(ACTION_PREV, 101)).build())
            .addAction(new Notification.Action.Builder(
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                isPlaying ? "Pause" : "Play",
                actionPendingIntent(ACTION_PLAY_PAUSE, 102)
            ).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", actionPendingIntent(ACTION_NEXT, 103)).build());

        if (mediaSession != null) {
            builder.setStyle(new Notification.MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        }

        return builder.build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_UPDATE;
        if (ACTION_STOP.equals(action)) {
            abandonAudioFocus();
            releaseLocks();
            if (mediaSession != null) {
                try { mediaSession.setActive(false); } catch (Exception ignored) {}
            }
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY_PAUSE.equals(action)) {
            MainActivity.dispatchJsMediaEvent("kova-media-play-pause");
            return START_STICKY;
        }
        if (ACTION_NEXT.equals(action)) {
            MainActivity.dispatchJsMediaEvent("kova-media-next");
            return START_STICKY;
        }
        if (ACTION_PREV.equals(action)) {
            MainActivity.dispatchJsMediaEvent("kova-media-prev");
            return START_STICKY;
        }

        String title = intent != null ? intent.getStringExtra("title") : "KOVA Studio";
        String artist = intent != null ? intent.getStringExtra("artist") : "Playing in background";
        String album = intent != null ? intent.getStringExtra("album") : "KOVA";
        boolean isPlaying = intent == null || intent.getBooleanExtra("isPlaying", true);

        if (isPlaying) {
            requestAudioFocus();
            acquireLocks();
        } else {
            abandonAudioFocus();
            releaseLocks();
        }
        updateMediaSession(title, artist, album, isPlaying);

        Notification notif = buildNotification(title, artist, isPlaying);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notif);
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (!MainActivity.isActiveInstanceAlive()) {
            abandonAudioFocus();
            releaseLocks();
            stopForeground(true);
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        abandonAudioFocus();
        releaseLocks();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {}
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`,
);

// 4b. Configure MainActivity.java with KovaAndroidAuth + KovaAndroidBackground bridges + full background WebView continuity
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
fs.writeFileSync(
  mainActivityPath,
  `package com.xeno.kova;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static volatile MainActivity activeInstance = null;
    private String pendingAuthUrl = null;
    private volatile boolean backgroundPlaybackActive = false;

    public static boolean isActiveInstanceAlive() {
        MainActivity inst = activeInstance;
        return inst != null && !inst.isDestroyed();
    }

    public static void dispatchJsMediaEvent(final String eventName) {
        MainActivity inst = activeInstance;
        if (inst == null || inst.bridge == null || inst.bridge.getWebView() == null) return;
        inst.bridge.getWebView().post(() -> {
            String js = "window.dispatchEvent(new CustomEvent('" + eventName + "'));";
            inst.bridge.getWebView().evaluateJavascript(js, null);
        });
    }

    private void keepWebViewActiveInBackground() {
        if (!backgroundPlaybackActive || this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        webView.onResume();
        webView.resumeTimers();
        dispatchJsMediaEvent("kova-bg-recover");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = this;

        // Request POST_NOTIFICATIONS on Android 13+ so background media controls appear in lockscreen & shade
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4109);
            }
        }

        // Android 13+ predictive back gesture & hardware back: minimize to background when audio is playing
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (backgroundPlaybackActive) {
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
            webView.addJavascriptInterface(new KovaAuthBridge(), "KovaAndroidAuth");
            webView.addJavascriptInterface(new KovaBackgroundBridge(), "KovaAndroidBackground");
        }
        captureIntentAuth(getIntent());
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep WebView timers and JS playback queue running when screen turns off or app backgrounds!
        keepWebViewActiveInBackground();
    }

    @Override
    public void onStop() {
        super.onStop();
        // Capacitor BridgeActivity pauses WebView onStop — immediately resume when background audio is active!
        keepWebViewActiveInBackground();
    }

    @Override
    public void onDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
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

    public class KovaBackgroundBridge {
        @JavascriptInterface
        public void syncPlayback(boolean enabled, boolean isPlaying, String title, String artist, String album) {
            backgroundPlaybackActive = enabled && isPlaying;
            runOnUiThread(() -> {
                try {
                    Intent svc = new Intent(MainActivity.this, KovaMediaPlaybackService.class);
                    if (enabled && isPlaying) {
                        svc.setAction(KovaMediaPlaybackService.ACTION_UPDATE);
                        svc.putExtra("isPlaying", true);
                        svc.putExtra("title", title != null ? title : "");
                        svc.putExtra("artist", artist != null ? artist : "");
                        svc.putExtra("album", album != null ? album : "");
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            startForegroundService(svc);
                        } else {
                            startService(svc);
                        }
                    } else {
                        svc.setAction(KovaMediaPlaybackService.ACTION_STOP);
                        startService(svc);
                    }
                } catch (Exception ignored) {}
            });
        }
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
