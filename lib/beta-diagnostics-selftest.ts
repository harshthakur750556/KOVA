import {
  BetaAnomalyDetector,
  buildBetaDiagnosticBundleFiles,
  buildTraceHeaders,
  createTraceId,
  logBetaEvent,
  markBetaBug,
  redactEmailForLog,
  redactSensitiveString,
  sanitizeUrlForLog,
} from './beta-logger';
import { buildZipArchive } from './beta-zip';

export interface DiagnosticCoverageRow {
  component: string;
  eventsLogged: string;
  file: string;
  layer: 'ui' | 'js' | 'api' | 'android' | 'storage';
  status: 'active' | 'partial';
}

/**
 * Phase 0 Inventory — grounded strictly in real repository files.
 */
export const DIAGNOSTIC_COVERAGE_TABLE: DiagnosticCoverageRow[] = [
  {
    component: 'Web Shell & Lifecycle',
    eventsLogged: 'boot, storage_estimate, visibility_change, page_hide, online/offline, console_error/warn, window_error, unhandled_rejection',
    file: 'lib/beta-logger.ts',
    layer: 'js',
    status: 'active',
  },
  {
    component: 'Main Player UI & Controls',
    eventsLogged: 'navigation, source switch, batch download, offline vault actions, bug mark, settings diagnostics',
    file: 'components/KovaApp.tsx',
    layer: 'ui',
    status: 'active',
  },
  {
    component: 'Audio Engine (HTMLAudio + YouTube IFrame)',
    eventsLogged: 'load_track, source failover, html_audio_play_rejected, truncated blob eviction, decode errors',
    file: 'lib/audio-engine.ts',
    layer: 'js',
    status: 'active',
  },
  {
    component: 'Offline IndexedDB Vault',
    eventsLogged: 'cache writes/evictions, MIME normalization, partial blob guards, startup pruning hooks',
    file: 'lib/offline-vault.ts',
    layer: 'storage',
    status: 'active',
  },
  {
    component: 'API Full-Audio Resolver',
    eventsLogged: 'x-trace-id echo, provider selection, duration/quality, HTTP status, latencyMs',
    file: 'app/api/full-audio/route.ts',
    layer: 'api',
    status: 'active',
  },
  {
    component: 'API yt-dlp Audio Streamer',
    eventsLogged: 'x-trace-id echo, downloader backend, HTTP 200/206/404/503 status, failure reason, latencyMs',
    file: 'app/api/ytdlp-audio/route.ts',
    layer: 'api',
    status: 'active',
  },
  {
    component: 'API Health Probe',
    eventsLogged: 'x-trace-id echo, ok status, runtime probe',
    file: 'app/api/health/route.ts',
    layer: 'api',
    status: 'active',
  },
  {
    component: 'Android Native Logger v2',
    eventsLogged: 'async JSONL writer, 50 MB rotation, dropped counter, uncaught crash handler, ApplicationExitInfo, logcat tail, ZIP export',
    file: 'scripts/configure-android-project.mjs (KovaBetaLogger.java)',
    layer: 'android',
    status: 'active',
  },
  {
    component: 'Android Media Playback Service',
    eventsLogged: 'SVC_CMD, SVC_RESOLVE tiers 0-3, SVC_PLAYER prepare/stall/error/complete, SVC_TASK onTaskRemoved',
    file: 'scripts/configure-android-project.mjs (KovaMediaPlaybackService.java)',
    layer: 'android',
    status: 'active',
  },
  {
    component: 'Android Home Widgets (3 variants)',
    eventsLogged: 'WIDGET_STORE saveSnapshot, WIDGET_HANDOFF stream presence, widget command dispatch',
    file: 'scripts/configure-android-project.mjs (KovaWidgetStore.java)',
    layer: 'android',
    status: 'active',
  },
  {
    component: 'Android On-Device yt-dlp Engine',
    eventsLogged: 'YTDLP_INIT, YTDLP_RESOLVE, YTDLP_DL command, target URL, bytes, stderr errors',
    file: 'scripts/configure-android-project.mjs (KovaYtDlpEngine.java)',
    layer: 'android',
    status: 'active',
  },
  {
    component: 'Android APK Updater & Auth Bridge',
    eventsLogged: 'UPDATER archive/signature/download/redirect checks, DEEP_LINK scheme/host, MainActivity lifecycle',
    file: 'scripts/configure-android-project.mjs (MainActivity.java)',
    layer: 'android',
    status: 'active',
  },
  {
    component: 'Beta Diagnostics Panel & Registry',
    eventsLogged: 'JSONL viewer, filters, search, trace filter, bug marker, ZIP/TXT export, Feature Registry, Self-Test',
    file: 'components/BetaDiagnosticsPanel.tsx',
    layer: 'ui',
    status: 'active',
  },
];

export type SelfTestStatus = 'PASS' | 'FAIL' | 'MANUAL';

export interface BetaSelfTestResult {
  id: string;
  label: string;
  status: SelfTestStatus;
  traceId: string;
  latencyMs: number;
  detail: string;
}

export async function runBetaSelfTests(options?: {
  probeHealthUrl?: string;
  checkOfflineVault?: () => Promise<number>;
  onRapidPlayPauseBurst?: (count: number, traceId: string) => Promise<void> | void;
}): Promise<BetaSelfTestResult[]> {
  const results: BetaSelfTestResult[] = [];

  const pushResult = (
    id: string,
    label: string,
    status: SelfTestStatus,
    traceId: string,
    startedMs: number,
    detail: string,
  ) => {
    const res: BetaSelfTestResult = {
      id,
      label,
      status,
      traceId,
      latencyMs: Math.max(0, Math.round(performance.now() - startedMs)),
      detail,
    };
    results.push(res);
    logBetaEvent(
      'SELF_TEST',
      `selftest_${id}`,
      { status, latencyMs: res.latencyMs, detail },
      status === 'FAIL' ? 'error' : 'info',
      { traceId },
    );
  };

  // 1. Unified JSONL schema + traceId round-trip
  {
    const tid = createTraceId('st_log');
    const t0 = performance.now();
    try {
      const entry = logBetaEvent('SELF_TEST', 'schema_probe', { ok: true }, 'info', { traceId: tid });
      const valid =
        entry.traceId === tid &&
        typeof entry.tsMs === 'number' &&
        typeof entry.elapsedMs === 'number' &&
        typeof entry.seq === 'number' &&
        entry.source === 'js';
      pushResult(
        'jsonl_schema',
        'JSONL schema & traceId round-trip',
        valid ? 'PASS' : 'FAIL',
        tid,
        t0,
        valid ? `seq=${entry.seq} session=${entry.sessionId}` : 'Missing structured JSONL fields',
      );
    } catch (err) {
      pushResult('jsonl_schema', 'JSONL schema & traceId round-trip', 'FAIL', tid, t0, String(err));
    }
  }

  // 2. Privacy redaction check (preserves host, path, itag, expiry, error code)
  {
    const tid = createTraceId('st_priv');
    const t0 = performance.now();
    try {
      const maskedEmail = redactEmailForLog('selftest.user@example.com');
      const redactedText = redactSensitiveString(
        'Bearer abc123 token=xyz987 code=unavailable user=selftest.user@example.com',
      );
      const safeUrl = sanitizeUrlForLog(
        'https://rr1.googlevideo.com/videoplayback?itag=140&expire=1900000000&sig=SECRET&lsig=SECRET2&code=unavailable',
      );
      const ok =
        maskedEmail === 'se***@example.com' &&
        !redactedText.includes('abc123') &&
        !redactedText.includes('xyz987') &&
        !redactedText.includes('selftest.user@example.com') &&
        redactedText.includes('code=unavailable') &&
        safeUrl.includes('rr1.googlevideo.com/videoplayback') &&
        safeUrl.includes('itag=140') &&
        safeUrl.includes('expire=1900000000') &&
        !safeUrl.includes('SECRET');
      pushResult(
        'privacy_redaction',
        'Privacy redaction (keeps itag/expire/code)',
        ok ? 'PASS' : 'FAIL',
        tid,
        t0,
        ok ? 'Secrets masked; host/itag/code preserved' : `Unexpected output: ${safeUrl}`,
      );
    } catch (err) {
      pushResult('privacy_redaction', 'Privacy redaction', 'FAIL', tid, t0, String(err));
    }
  }

  // 3. Anomaly detector rules check
  {
    const tid = createTraceId('st_anom');
    const t0 = performance.now();
    try {
      const flaggedSmall = BetaAnomalyDetector.checkDownloadFileSize({
        trackId: 'st-track',
        durationSec: 200,
        actualBytes: 143_360,
        traceId: tid,
      });
      const flaggedEmpty = BetaAnomalyDetector.checkEmptyDownloadTarget({
        trackId: 'st-track',
        videoId: '',
        url: '',
        traceId: tid,
      });
      const flaggedDual = BetaAnomalyDetector.checkDualEngine(['html_audio', 'yt_iframe'], 'st-track');
      const ok = flaggedSmall && flaggedEmpty && flaggedDual;
      pushResult(
        'anomaly_rules',
        'Anomaly detectors (size, empty target, dual engine)',
        ok ? 'PASS' : 'FAIL',
        tid,
        t0,
        ok ? 'All probed anomaly detectors fired accurately' : 'One or more detectors failed to fire',
      );
    } catch (err) {
      pushResult('anomaly_rules', 'Anomaly detectors', 'FAIL', tid, t0, String(err));
    }
  }

  // 4. ZIP export archive integrity check
  {
    const tid = createTraceId('st_zip');
    const t0 = performance.now();
    try {
      const files = buildBetaDiagnosticBundleFiles({ activeNav: 'settings' });
      const zip = buildZipArchive(files);
      const validMagic =
        zip.length > 100 && zip[0] === 0x50 && zip[1] === 0x4b && zip[2] === 0x03 && zip[3] === 0x04;
      const required = [
        'events.jsonl',
        'summary.json',
        'device.json',
        'state-snapshot.json',
        'crashes.json',
        'report.txt',
      ];
      const allPresent = required.every((name) => name in files);
      pushResult(
        'zip_bundle',
        'ZIP bundle integrity (6 files, PK header)',
        validMagic && allPresent ? 'PASS' : 'FAIL',
        tid,
        t0,
        validMagic && allPresent
          ? `ZIP valid (${zip.length} bytes, ${required.length} entries)`
          : 'Missing bundle files or invalid ZIP signature',
      );
    } catch (err) {
      pushResult('zip_bundle', 'ZIP bundle integrity', 'FAIL', tid, t0, String(err));
    }
  }

  // 5. Bug marker capture check
  {
    const tid = createTraceId('st_bug');
    const t0 = performance.now();
    try {
      const marked = markBetaBug('self-test marker verification', { source: 'selftest' });
      pushResult(
        'bug_marker',
        'Bug marker snapshot capture',
        marked.category === 'BUG_MARK' ? 'PASS' : 'FAIL',
        tid,
        t0,
        `Recorded seq=${marked.seq}`,
      );
    } catch (err) {
      pushResult('bug_marker', 'Bug marker snapshot capture', 'FAIL', tid, t0, String(err));
    }
  }

  // 6. Rapid 20 play/pause tap burst check
  {
    const tid = createTraceId('st_tap20');
    const t0 = performance.now();
    if (options?.onRapidPlayPauseBurst) {
      try {
        await options.onRapidPlayPauseBurst(20, tid);
        pushResult(
          'rapid_play_pause_20',
          '20 rapid play/pause taps',
          'PASS',
          tid,
          t0,
          'Dispatched 20 rapid commands without exception',
        );
      } catch (err) {
        pushResult('rapid_play_pause_20', '20 rapid play/pause taps', 'FAIL', tid, t0, String(err));
      }
    } else {
      pushResult(
        'rapid_play_pause_20',
        '20 rapid play/pause taps',
        'MANUAL',
        tid,
        t0,
        'Tap Play/Pause rapidly 20x during playback and inspect logs for MediaPlayer -38 or dual engines.',
      );
    }
  }

  // 7. Health endpoint + x-trace-id header echo check
  {
    const tid = createTraceId('st_api');
    const t0 = performance.now();
    if (typeof fetch !== 'undefined' && options?.probeHealthUrl) {
      try {
        const res = await fetch(options.probeHealthUrl, {
          headers: buildTraceHeaders(tid),
        });
        const echoed = res.headers.get('x-trace-id');
        pushResult(
          'api_trace_echo',
          'API /api/health x-trace-id propagation',
          res.ok && echoed === tid ? 'PASS' : 'FAIL',
          tid,
          t0,
          `HTTP ${res.status} echoed=${echoed || 'none'}`,
        );
      } catch (err) {
        pushResult('api_trace_echo', 'API /api/health x-trace-id propagation', 'FAIL', tid, t0, String(err));
      }
    } else {
      pushResult(
        'api_trace_echo',
        'API /api/health x-trace-id propagation',
        'MANUAL',
        tid,
        t0,
        'Skipped in non-network environment.',
      );
    }
  }

  // 8. Offline vault probe
  {
    const tid = createTraceId('st_vault');
    const t0 = performance.now();
    if (options?.checkOfflineVault) {
      try {
        const count = await options.checkOfflineVault();
        pushResult(
          'offline_vault',
          'Offline vault metadata probe',
          'PASS',
          tid,
          t0,
          `Verified ${count} stored record(s)`,
        );
      } catch (err) {
        pushResult('offline_vault', 'Offline vault metadata probe', 'FAIL', tid, t0, String(err));
      }
    } else {
      pushResult(
        'offline_vault',
        'Offline vault metadata probe',
        'MANUAL',
        tid,
        t0,
        'Open Offline Library to verify cached tracks.',
      );
    }
  }

  // Honest MANUAL steps requiring human / physical device interaction (never faked as PASS)
  const manualSteps: Array<{ id: string; label: string; detail: string }> = [
    { id: 'online_play', label: 'Online play', detail: 'Play an uncached song and verify audio starts cleanly.' },
    { id: 'offline_play', label: 'Offline play', detail: 'Play a cached song with Airplane Mode enabled.' },
    { id: 'seek', label: 'Seek beyond 30 s', detail: 'Scrub past 0:30 and confirm no demuxer seek error.' },
    { id: 'next_prev', label: 'Next / Previous controls', detail: 'Skip forward and back and verify stale resolves cancel.' },
    { id: 'widget_killed', label: 'Widget controls with app killed', detail: 'Swipe app away, tap Widget Play/Next, verify playback.' },
    { id: 'source_switch', label: 'Source switching', detail: 'Switch provider during playback and check traceId logs.' },
    { id: 'batch_download_5', label: '5-track batch download', detail: 'Queue 5 offline tracks and confirm full byte sizes.' },
    { id: 'network_toggle', label: 'Network off / on recovery', detail: 'Disable data for 10 s, re-enable, verify recovery.' },
    { id: 'google_signin', label: 'Google sign-in', detail: 'Test native sign-in & kova-beta:// browser fallback.' },
    { id: 'restart_resume', label: 'App restart & resume', detail: 'Force-stop app, reopen, confirm last song & position.' },
    { id: 'forced_crash', label: 'Forced test crash in export', detail: 'Beta APK only: tap Test Crash, reopen, export ZIP.' },
  ];

  for (const step of manualSteps) {
    pushResult(step.id, step.label, 'MANUAL', createTraceId('man'), performance.now(), step.detail);
  }

  return results;
}
