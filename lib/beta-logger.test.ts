import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBetaDiagnosticReport,
  clearAllBetaDiagnosticLogs,
  formatBetaLogLine,
  getBetaDiagnosticSummary,
  getBetaLogEntries,
  isDiagnosticLoggingEnabled,
  logBetaEvent,
  redactSensitiveString,
  sanitizeLogValue,
} from './beta-logger';

test('beta-logger redacts sensitive tokens and bearer headers cleanly', async () => {
  await clearAllBetaDiagnosticLogs();
  assert.equal(
    redactSensitiveString('Authorization: Bearer eyJhbGciOi.payload.sig'),
    'Authorization: Bearer [REDACTED]',
  );
  assert.equal(
    redactSensitiveString('https://example.com/auth?idToken=secret123&mode=1'),
    'https://example.com/auth?idToken=[REDACTED]&mode=1',
  );

  const sanitized = sanitizeLogValue({
    trackTitle: 'Midnight City',
    idToken: 'very-secret-token',
    password: 'hunter2',
    nested: {
      authorizationHeader: 'Bearer abcdef',
      status: 200,
    },
  }) as Record<string, unknown>;

  assert.equal(sanitized.trackTitle, 'Midnight City');
  assert.equal(sanitized.idToken, '[REDACTED]');
  assert.equal(sanitized.password, '[REDACTED]');
  assert.equal((sanitized.nested as Record<string, unknown>).authorizationHeader, '[REDACTED]');
  assert.equal((sanitized.nested as Record<string, unknown>).status, 200);
});

test('beta-logger records structured logs, summary counters, and formats chronological report', async () => {
  await clearAllBetaDiagnosticLogs();
  logBetaEvent('AUDIO', 'load_track_start', { title: 'Starboy', artist: 'The Weeknd' });
  logBetaEvent('SOURCE_SWITCH', 'switch_failed', { target: 'jiosaavn', reason: 'no_match' }, 'warn');
  logBetaEvent('OFFLINE', 'download_failed', { trackId: 't1', status: 503 }, 'error');

  const entries = getBetaLogEntries();
  assert.equal(entries.length, 3);
  assert.ok(formatBetaLogLine(entries[0]).includes('[AUDIO        ] load_track_start'));

  const summary = getBetaDiagnosticSummary();
  assert.equal(summary.totalAppLogs, 3);
  assert.equal(summary.warnCount, 1);
  assert.equal(summary.errorCount, 1);
  assert.equal(summary.byCategory.AUDIO, 1);
  assert.equal(summary.byCategory.OFFLINE, 1);

  const report = buildBetaDiagnosticReport({
    installedVersionName: '0.1.99-2026.12.23',
    installedVersionCode: 1099,
    activeNav: 'playlists',
    currentTrackTitle: 'Starboy',
    isPlaying: true,
    offlineCount: 4,
    totalTracks: 12,
  });
  assert.ok(report.includes('KOVA BETA DIAGNOSTIC REPORT'));
  assert.ok(report.includes('FEATURE REGISTRY SNAPSHOT'));
  assert.ok(report.includes('dev_feature_registry'));
  assert.ok(report.includes('HIGHLIGHTED ERRORS & WARNINGS (2 most recent)'));
  assert.ok(report.includes('switch_failed'));
  assert.ok(report.includes('download_failed'));
  assert.ok(report.includes('track="Starboy"'));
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
