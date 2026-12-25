import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BetaAnomalyDetector,
  buildBetaDiagnosticBundleFiles,
  buildBetaDiagnosticJsonl,
  buildBetaDiagnosticReport,
  buildGroupedErrorSummary,
  buildTraceHeaders,
  clearAllBetaDiagnosticLogs,
  createTraceId,
  formatBetaLogLine,
  getBetaDiagnosticSummary,
  getBetaLogEntries,
  isDiagnosticLoggingEnabled,
  logBetaEvent,
  markBetaBug,
  normalizeDiagnosticMessageSignature,
  redactEmailForLog,
  redactSensitiveString,
  redactUidForLog,
  sanitizeLogValue,
  sanitizeUrlForLog,
  withTraceId,
} from './beta-logger';
import { buildZipArchive, crc32Bytes, uint8ArrayToBase64 } from './beta-zip';
import { DIAGNOSTIC_COVERAGE_TABLE, runBetaSelfTests } from './beta-diagnostics-selftest';

test('beta-logger redacts sensitive tokens, emails, UIDs, and signed URL secrets while keeping diagnostic fields', async () => {
  await clearAllBetaDiagnosticLogs();
  assert.equal(
    redactSensitiveString('Authorization: Bearer eyJhbGciOi.payload.sig'),
    'Authorization: Bearer [REDACTED]',
  );
  assert.equal(
    redactSensitiveString('https://example.com/auth?idToken=secret123&mode=1&code=unavailable'),
    'https://example.com/auth?idToken=[REDACTED]&mode=1&code=unavailable',
  );
  assert.equal(redactEmailForLog('listener.demo@example.com'), 'li***@example.com');
  assert.equal(redactUidForLog('abcdefghijklmnop'), 'abcd...op');

  const safeUrl = sanitizeUrlForLog(
    'https://rr1.googlevideo.com/videoplayback?itag=140&expire=1900000000&sig=TOPSECRET&lsig=TOPSECRET2&code=unavailable',
  );
  assert.ok(safeUrl.includes('rr1.googlevideo.com/videoplayback'));
  assert.ok(safeUrl.includes('itag=140'));
  assert.ok(safeUrl.includes('expire=1900000000'));
  assert.ok(safeUrl.includes('code=unavailable'));
  assert.ok(!safeUrl.includes('TOPSECRET'));

  const sanitized = sanitizeLogValue({
    trackTitle: 'Midnight City',
    idToken: 'very-secret-token',
    password: 'hunter2',
    cloudUserEmail: 'listener.demo@example.com',
    cloudUserUid: 'abcdefghijklmnop',
    nested: {
      authorizationHeader: 'Bearer abcdef',
      status: 200,
    },
  }) as Record<string, unknown>;

  assert.equal(sanitized.trackTitle, 'Midnight City');
  assert.equal(sanitized.idToken, '[REDACTED]');
  assert.equal(sanitized.password, '[REDACTED]');
  assert.equal(sanitized.cloudUserEmail, 'li***@example.com');
  assert.equal(sanitized.cloudUserUid, 'abcd...op');
  assert.equal((sanitized.nested as Record<string, unknown>).authorizationHeader, '[REDACTED]');
  assert.equal((sanitized.nested as Record<string, unknown>).status, 200);
});

test('beta-logger records unified JSONL fields, traceId propagation, grouped summaries, and reports', async () => {
  await clearAllBetaDiagnosticLogs();
  const traceId = createTraceId('play');
  assert.equal(buildTraceHeaders(traceId)['x-trace-id'], traceId);

  withTraceId(traceId, () => {
    logBetaEvent('AUDIO', 'load_track_start', { title: 'Starboy', artist: 'The Weeknd', trackId: 'tr_1' });
  });
  logBetaEvent('SOURCE_SWITCH', 'switch_failed', { target: 'jiosaavn', reason: 'no_match' }, 'warn');
  logBetaEvent('OFFLINE', 'download_failed', { trackId: 't1', status: 503, error: 'HTTP 503' }, 'error');
  logBetaEvent('OFFLINE', 'download_failed', { trackId: 't2', status: 503, error: 'HTTP 503' }, 'error');
  markBetaBug('audio stuttered after seek', { posSec: 32 });

  const entries = getBetaLogEntries();
  assert.equal(entries.length, 5);
  assert.equal(entries[0].traceId, traceId);
  assert.equal(entries[0].trackId, 'tr_1');
  assert.equal(entries[0].source, 'js');
  assert.ok(typeof entries[0].tsMs === 'number' && typeof entries[0].elapsedMs === 'number');
  assert.ok(formatBetaLogLine(entries[0]).includes('[AUDIO        ]'));
  assert.ok(formatBetaLogLine(entries[0]).includes(`[trace=${traceId}]`));

  const jsonlLines = buildBetaDiagnosticJsonl().trim().split('\n');
  assert.equal(jsonlLines.length, 5);
  const parsedFirst = JSON.parse(jsonlLines[0]) as { traceId: string; seq: number };
  assert.equal(parsedFirst.traceId, traceId);
  assert.equal(parsedFirst.seq, 1);

  const grouped = buildGroupedErrorSummary(entries);
  assert.equal(grouped[0].event, 'download_failed');
  assert.equal(grouped[0].count, 2);

  const summary = getBetaDiagnosticSummary();
  assert.equal(summary.totalAppLogs, 5);
  assert.equal(summary.warnCount, 2);
  assert.equal(summary.errorCount, 2);
  assert.equal(summary.byCategory.AUDIO, 1);
  assert.equal(summary.byCategory.OFFLINE, 2);
  assert.equal(summary.byCategory.BUG_MARK, 1);

  const report = buildBetaDiagnosticReport({
    installedVersionName: '0.1.99-2026.12.23',
    installedVersionCode: 1099,
    cloudUserUid: 'uid1234567890abcdef',
    cloudUserEmail: 'listener.demo@example.com',
    activeNav: 'playlists',
    currentTrackTitle: 'Starboy',
    isPlaying: true,
    offlineCount: 4,
    totalTracks: 12,
  });
  assert.ok(report.includes('KOVA BETA DIAGNOSTIC REPORT'));
  assert.ok(report.includes('GROUPED ERROR & ANOMALY COUNTS'));
  assert.ok(report.includes('FEATURE REGISTRY SNAPSHOT'));
  assert.ok(report.includes('dev_feature_registry'));
  assert.ok(report.includes('HIGHLIGHTED ERRORS & WARNINGS'));
  assert.ok(report.includes('switch_failed'));
  assert.ok(report.includes('download_failed'));
  assert.ok(report.includes('track="Starboy"'));
  assert.ok(!report.includes('listener.demo@example.com'));
  assert.ok(report.includes('li***@example.com'));
});

test('BetaAnomalyDetector flags every Phase 3 anomaly rule accurately', async () => {
  await clearAllBetaDiagnosticLogs();
  assert.equal(
    BetaAnomalyDetector.checkDownloadFileSize({ trackId: 't1', durationSec: 200, actualBytes: 143_360 }),
    true,
  );
  assert.equal(
    BetaAnomalyDetector.checkDownloadFileSize({
      trackId: 't1',
      durationSec: 200,
      expectedBytes: 3_200_000,
      actualBytes: 2_800_000,
    }),
    true,
  );
  assert.equal(
    BetaAnomalyDetector.checkDownloadFileSize({
      trackId: 't1',
      durationSec: 200,
      expectedBytes: 3_200_000,
      actualBytes: 3_200_000,
    }),
    false,
  );

  assert.equal(BetaAnomalyDetector.recordResolveAttempt('loop-t', 1000), false);
  assert.equal(BetaAnomalyDetector.recordResolveAttempt('loop-t', 5000), false);
  assert.equal(BetaAnomalyDetector.recordResolveAttempt('loop-t', 12000), true);

  assert.equal(
    BetaAnomalyDetector.checkPlaybackStall({ trackId: 'st', isPlaying: true, positionSec: 12, nowMs: 1000 }),
    false,
  );
  assert.equal(
    BetaAnomalyDetector.checkPlaybackStall({ trackId: 'st', isPlaying: true, positionSec: 12.1, nowMs: 4500 }),
    true,
  );

  assert.equal(BetaAnomalyDetector.checkStateDesync({ uiTrackId: 'a', serviceTrackId: 'b', nowMs: 1000 }), false);
  assert.equal(BetaAnomalyDetector.checkStateDesync({ uiTrackId: 'a', serviceTrackId: 'b', nowMs: 3500 }), true);

  assert.equal(BetaAnomalyDetector.checkDualEngine(['html_audio', 'yt_iframe'], 'a'), true);
  assert.equal(BetaAnomalyDetector.checkStaleResult({ requestedTrackId: 'old', currentTrackId: 'new' }), true);
  assert.equal(BetaAnomalyDetector.checkEmptyDownloadTarget({ trackId: 'x', videoId: '', url: '' }), true);

  BetaAnomalyDetector.recordTap('tap1', 'Play', 'tr_tap', 1000);
  assert.equal(BetaAnomalyDetector.checkUnresponsiveTaps(4500), 1);

  assert.ok(getBetaDiagnosticSummary().anomalyCount >= 8);
});

test('ZIP diagnostic bundle contains all required files and valid PKZIP signatures', async () => {
  await clearAllBetaDiagnosticLogs();
  logBetaEvent('APP', 'bundle_check', { ok: true });
  const files = buildBetaDiagnosticBundleFiles({ activeNav: 'settings' });
  assert.ok('events.jsonl' in files);
  assert.ok('summary.json' in files);
  assert.ok('device.json' in files);
  assert.ok('state-snapshot.json' in files);
  assert.ok('crashes.json' in files);
  assert.ok('report.txt' in files);

  const zip = buildZipArchive(files, new Date('2026-12-24T12:00:00Z'));
  assert.equal(zip[0], 0x50); // P
  assert.equal(zip[1], 0x4b); // K
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);
  assert.equal(crc32Bytes(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.ok(uint8ArrayToBase64(zip).length > 100);
});

test('Phase 0 coverage table and Phase 6 self-tests keep manual steps honest', async () => {
  await clearAllBetaDiagnosticLogs();
  assert.ok(DIAGNOSTIC_COVERAGE_TABLE.length >= 10);
  const results = await runBetaSelfTests();
  const byId = new Map(results.map((r) => [r.id, r]));
  assert.equal(byId.get('jsonl_schema')?.status, 'PASS');
  assert.equal(byId.get('privacy_redaction')?.status, 'PASS');
  assert.equal(byId.get('anomaly_rules')?.status, 'PASS');
  assert.equal(byId.get('zip_bundle')?.status, 'PASS');
  assert.equal(byId.get('bug_marker')?.status, 'PASS');
  // Steps requiring physical user/device interaction must NEVER report PASS
  assert.equal(byId.get('google_signin')?.status, 'MANUAL');
  assert.equal(byId.get('widget_killed')?.status, 'MANUAL');
  assert.equal(byId.get('forced_crash')?.status, 'MANUAL');
});

test('beta-logger clears all stored entries cleanly', async () => {
  await clearAllBetaDiagnosticLogs();
  logBetaEvent('WIDGET', 'handoff_ok', { trackId: 'tr_1' });
  assert.equal(getBetaLogEntries().length, 1);
  await clearAllBetaDiagnosticLogs();
  assert.equal(getBetaLogEntries().length, 0);
  assert.equal(getBetaDiagnosticSummary().totalAppLogs, 0);
});

test('beta-logger disables persistence strictly when NEXT_PUBLIC_KOVA_BETA_BUILD is 0', async () => {
  await clearAllBetaDiagnosticLogs();
  const prev = process.env.NEXT_PUBLIC_KOVA_BETA_BUILD;
  process.env.NEXT_PUBLIC_KOVA_BETA_BUILD = '0';
  try {
    assert.equal(isDiagnosticLoggingEnabled(), false);
    logBetaEvent('AUDIO', 'should_not_persist', { title: 'Test' });
    assert.equal(getBetaLogEntries().length, 0);
  } finally {
    if (prev === undefined) {
      delete process.env.NEXT_PUBLIC_KOVA_BETA_BUILD;
    } else {
      process.env.NEXT_PUBLIC_KOVA_BETA_BUILD = prev;
    }
  }
  assert.equal(isDiagnosticLoggingEnabled(), true);
});

test('beta-logger preserves boolean has* flags while redacting string/object secrets', async () => {
  await clearAllBetaDiagnosticLogs();
  const sanitized = sanitizeLogValue({
    hasToken: false,
    hasAuthToken: true,
    has_token: true,
    hasTokenString: 'eyJhbGciOiJIUzI1NiJ9.secret',
    hasIdToken: 'super-secret-jwt',
    hasRefreshToken: { raw: 'nope' },
    token: true,
    accessToken: 'abc123',
    authorization: 'Bearer xyz',
  }) as Record<string, unknown>;

  assert.equal(sanitized.hasToken, false);
  assert.equal(sanitized.hasAuthToken, true);
  assert.equal(sanitized.has_token, true);
  assert.equal(sanitized.hasTokenString, '[REDACTED]');
  assert.equal(sanitized.hasIdToken, '[REDACTED]');
  assert.equal(sanitized.hasRefreshToken, '[REDACTED]');
  assert.equal(sanitized.token, '[REDACTED]');
  assert.equal(sanitized.accessToken, '[REDACTED]');
  assert.equal(sanitized.authorization, '[REDACTED]');
});

test('beta-logger preserves >420-char Firebase error messages and keeps earliest error in highlighted report', async () => {
  await clearAllBetaDiagnosticLogs();
  const longFirebaseMsg =
    '[2026-12-24T15:02:14.965Z]  @firebase/firestore: Firestore (13.5.0): Could not reach Cloud Firestore backend. Connection failed 1 times. Most recent error: FirebaseError: [code=unavailable]: The operation could not be completed\n' +
    'This typically indicates that your device does not have a healthy Internet connection at the moment. The client will operate in offline mode until it is able to successfully connect to the backend. '.repeat(2) +
    'END_MARKER_UNAVAILABLE';
  assert.ok(longFirebaseMsg.length > 520 && longFirebaseMsg.length < 900);

  logBetaEvent('APP', 'console_error', { message: longFirebaseMsg }, 'error');
  logBetaEvent('AUTH_SYNC', 'firestore_connectivity_check', { ok: false, code: 'unavailable' }, 'warn');
  for (let i = 0; i < 45; i += 1) {
    const rpc = i % 2 === 0 ? 'Write' : 'Listen';
    const hex = (0x61a53f84 + i).toString(16);
    logBetaEvent(
      'APP',
      'console_warn',
      {
        message: `[2026-12-24T15:02:${String(i % 60).padStart(2, '0')}.000Z]  @firebase/firestore: Firestore (13.5.0): WebChannelConnection RPC '${rpc}' stream 0x${hex} transport errored. Name:  Message: `,
      },
      'warn',
    );
  }

  const firstEntry = getBetaLogEntries()[0];
  assert.ok(String(firstEntry.details?.message).includes('END_MARKER_UNAVAILABLE'));
  assert.ok(String(firstEntry.details?.message).includes('code=unavailable'));

  const mockNativeLogs = [
    '[2026-12-24T15:02:53.175Z] [ANOMALY] [YTDLP_TIMEOUT] Destroyed hung yt-dlp process after 12000ms videoId=NEWGwxKKzFU procId=kova_res_1',
    '[2026-12-24T15:03:25.078Z] [ANOMALY] [YTDLP_TIMEOUT] Destroyed hung yt-dlp process after 12000ms videoId=PzNLMmAOlEU procId=kova_res_2',
    '[2026-12-24T15:02:38.728Z] [ERROR] [YTDLP_RESOLVE] [trace=wgt_1] Stream resolve failed timedOut=false elapsedMs=9026 videoId=XsZZQPKLChY ',
    '[2026-12-24T15:08:01.224Z] [ERROR] [YTDLP_RESOLVE] [trace=wgt_2] Stream resolve failed timedOut=false elapsedMs=4760 videoId=XsZZQPKLChY ',
    '[2026-12-24T15:07:54.404Z] [ERROR] [SVC_PLAYER] [trace=wgt_3] handleTrackFailure idx=0 title=A Nonsense Christmas consecutive=1',
    '[2026-12-24T15:02:53.194Z] [WARN] [YTDLP_RESOLVE] Stream resolve failed timedOut=true elapsedMs=12108 videoId=NEWGwxKKzFU ',
  ].join('\n');

  const g = globalThis as unknown as { window?: unknown };
  const prevWindow = g.window;
  g.window = {
    innerWidth: 433,
    innerHeight: 902,
    location: { origin: 'https://localhost', protocol: 'https:', hostname: 'localhost' },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 16; wv)', onLine: true },
    KovaBetaLogger: {
      getNativeLogs: () => mockNativeLogs,
      getNativeLogStats: () =>
        JSON.stringify({
          bytes: 1234,
          lineCount: 53,
          nativeLogLines: 6,
          nativeJsonlLines: 47,
          isBetaClone: true,
          packageName: 'com.xeno.kova.beta',
        }),
    },
  };
  try {
    const grouped = buildGroupedErrorSummary(getBetaLogEntries(), mockNativeLogs);
    const writeGroup = grouped.find(
      (x) => x.category === 'APP' && x.event === 'console_warn' && x.error?.includes("RPC 'Write'"),
    );
    const listenGroup = grouped.find(
      (x) => x.category === 'APP' && x.event === 'console_warn' && x.error?.includes("RPC 'Listen'"),
    );
    assert.equal(writeGroup?.count, 23);
    assert.equal(listenGroup?.count, 22);
    assert.ok(writeGroup?.error?.includes('0x<id>'));

    const nativeTimeoutGroup = grouped.find(
      (x) => x.category === 'NATIVE' && x.event === 'YTDLP_TIMEOUT' && x.level === 'anomaly',
    );
    const nativeResolveErrGroup = grouped.find(
      (x) => x.category === 'NATIVE' && x.event === 'YTDLP_RESOLVE' && x.level === 'error',
    );
    const nativePlayerErrGroup = grouped.find(
      (x) => x.category === 'NATIVE' && x.event === 'SVC_PLAYER' && x.level === 'error',
    );
    assert.equal(nativeTimeoutGroup?.count, 2);
    assert.equal(nativeResolveErrGroup?.count, 2);
    assert.equal(nativePlayerErrGroup?.count, 1);

    const report = buildBetaDiagnosticReport({ cloudUserUid: 'uid-abc123456' });
    assert.ok(report.includes('nativeLogLines=6'));
    assert.ok(report.includes('nativeJsonlLines=47'));
    assert.ok(report.includes('nativeErrors=3'));
    assert.ok(report.includes('nativeWarnings=1'));
    assert.ok(report.includes('[ANOMALY] NATIVE.YTDLP_TIMEOUT'));
    assert.ok(report.includes('[ERROR] NATIVE.SVC_PLAYER'));
    assert.ok(report.includes('firestore_cloud_sync'));
    assert.ok(report.includes('[INACTIVE   ] [sync_auth     ] [ALL     ] firestore_cloud_sync'));

    const highlightedSection = report.split('HIGHLIGHTED ERRORS & WARNINGS')[1].split('NATIVE ANDROID')[0];
    assert.ok(highlightedSection.includes('END_MARKER_UNAVAILABLE'));
    assert.ok(highlightedSection.includes('console_error'));
  } finally {
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
  }
});

test('beta-logger regression: native header counts ignore markers in INFO and count lowercase [warn]', async () => {
  await clearAllBetaDiagnosticLogs();
  const mockNativeLogs = [
    '[2026-12-24T15:10:00.000Z] [INFO] [YTDLP_RESOLVE] stderr snippet contained [ERROR] and [ANOMALY] text',
    '[2026-12-24T15:10:01.000Z] [warn] [YTDLP_RESOLVE] retrying after transient stall',
    '[2026-12-24T15:10:02.000Z] [ERROR] [SVC_PLAYER] genuine error',
    '[2026-12-24T15:10:03.000Z] [ANOMALY] [YTDLP_TIMEOUT] genuine anomaly',
  ].join('\n');

  const g = globalThis as unknown as { window?: unknown };
  const prevWindow = g.window;
  g.window = {
    innerWidth: 433,
    innerHeight: 902,
    location: { origin: 'https://localhost', protocol: 'https:', hostname: 'localhost' },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 16; wv)', onLine: true },
    KovaBetaLogger: {
      getNativeLogs: () => mockNativeLogs,
      getNativeLogStats: () =>
        JSON.stringify({
          bytes: 512,
          lineCount: 4,
          nativeLogLines: 4,
          nativeJsonlLines: 0,
          isBetaClone: true,
          packageName: 'com.xeno.kova.beta',
        }),
    },
  };
  try {
    const report = buildBetaDiagnosticReport();
    assert.ok(report.includes('anomalies=1 (app=0, native=1)'));
    assert.ok(report.includes('nativeErrors=1'));
    assert.ok(report.includes('nativeWarnings=1'));
  } finally {
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
  }
});

test('beta-logger regression: case-sensitive has* allowlist and non-boolean redaction', () => {
  const sanitized = sanitizeLogValue({
    hasToken: true,
    hasTokenFalse: false,
    has_token: false,
    hasAuthToken: true,
    hashToken: true,
    hasmytoken: true,
    hastoken: true,
    hasTokenStr: 'secret',
    hasTokenNum: 42,
    hasTokenObj: { nested: 'x' },
    hasTokenArr: ['secret'],
    hasTokenNull: null,
  }) as Record<string, unknown>;

  assert.equal(sanitized.hasToken, true);
  assert.equal(sanitized.hasTokenFalse, false);
  assert.equal(sanitized.has_token, false);
  assert.equal(sanitized.hasAuthToken, true);
  assert.equal(sanitized.hashToken, '[REDACTED]');
  assert.equal(sanitized.hasmytoken, '[REDACTED]');
  assert.equal(sanitized.hastoken, '[REDACTED]');
  assert.equal(sanitized.hasTokenStr, '[REDACTED]');
  assert.equal(sanitized.hasTokenNum, '[REDACTED]');
  assert.equal(sanitized.hasTokenObj, '[REDACTED]');
  assert.equal(sanitized.hasTokenArr, '[REDACTED]');
  assert.equal(sanitized.hasTokenNull, '[REDACTED]');
});

test('beta-logger regression: normalizeDiagnosticMessageSignature trims before timestamp strip and normalizes videoId ending in dash/underscore', () => {
  assert.equal(
    normalizeDiagnosticMessageSignature(
      "   [2026-12-24T15:02:14.965Z] @firebase/firestore: RPC 'Write' stream 0x61a53f84 transport errored.",
    ),
    "@firebase/firestore: RPC 'Write' stream 0x<id> transport errored.",
  );
  assert.equal(
    normalizeDiagnosticMessageSignature('Stream resolve failed videoId=abc1234567- elapsedMs=900'),
    'Stream resolve failed videoId=<id> elapsedMs=<ms>',
  );
  assert.equal(
    normalizeDiagnosticMessageSignature('Stream resolve failed videoId=abc1234567_'),
    'Stream resolve failed videoId=<id>',
  );
  assert.equal(
    normalizeDiagnosticMessageSignature('Stream resolve failed videoId=abc123456789'),
    'Stream resolve failed videoId=abc123456789',
  );
});
