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
