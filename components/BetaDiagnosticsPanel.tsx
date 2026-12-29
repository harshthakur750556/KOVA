'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Bug,
  Check,
  Copy,
  Download,
  FileText,
  Flag,
  Layers,
  Play,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  clearAllBetaDiagnosticLogs,
  copyBetaDiagnosticLog,
  exportBetaDiagnosticLog,
  exportBetaDiagnosticZip,
  formatBetaLogLine,
  getBetaDiagnosticSummary,
  getBetaLogEntries,
  getNativeBetaLoggerBridge,
  markBetaBug,
  subscribeBetaLogs,
  type BetaDiagnosticReportContext,
  type BetaLogCategory,
  type BetaLogEntry,
  type BetaLogLevel,
} from '@/lib/beta-logger';
import {
  DIAGNOSTIC_COVERAGE_TABLE,
  runBetaSelfTests,
  type BetaSelfTestResult,
} from '@/lib/beta-diagnostics-selftest';
import {
  evaluateFeatureRegistry,
  FEATURE_CATEGORY_LABELS,
  type FeatureCategory,
} from '@/lib/feature-registry';
import { formatBytes } from '@/lib/audio-utils';
import { getOfflineVaultStats } from '@/lib/offline-vault';
import {
  fetchSourceHealthSummary,
  toFeatureRegistrySourceHealth,
  type SourceHealthSummary,
} from '@/lib/client-music-fallback';

interface BetaDiagnosticsPanelProps {
  diagContext?: BetaDiagnosticReportContext;
  compact?: boolean;
  onOpenFullTab?: () => void;
}

const FILTER_CATEGORIES: Array<{ id: 'ALL' | BetaLogCategory; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'AUDIO', label: 'Audio' },
  { id: 'PLAYER', label: 'Player' },
  { id: 'RESOLVER', label: 'Resolver' },
  { id: 'SOURCE_SWITCH', label: 'Source Switch' },
  { id: 'WIDGET', label: 'Widget' },
  { id: 'OFFLINE', label: 'Offline' },
  { id: 'NETWORK', label: 'Network' },
  { id: 'CRASH', label: 'Crash' },
  { id: 'BUG_MARK', label: 'Bug Marks' },
  { id: 'AUTH_SYNC', label: 'Auth & Sync' },
  { id: 'UPDATER', label: 'Updater' },
  { id: 'SELF_TEST', label: 'Self-Test' },
  { id: 'APP', label: 'App' },
];

const LEVEL_FILTERS: Array<{ id: 'ALL' | BetaLogLevel; label: string }> = [
  { id: 'ALL', label: 'All levels' },
  { id: 'error', label: 'Errors' },
  { id: 'warn', label: 'Warnings' },
  { id: 'anomaly', label: 'Anomalies' },
  { id: 'action', label: 'Actions' },
];

export function BetaDiagnosticsPanel({
  diagContext,
  compact = false,
  onOpenFullTab,
}: BetaDiagnosticsPanelProps) {
  const [entries, setEntries] = useState<BetaLogEntry[]>([]);
  const [nativeLogs, setNativeLogs] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | BetaLogCategory>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<'ALL' | BetaLogLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [traceFilter, setTraceFilter] = useState<string | null>(null);
  const [selectedRegistryCategory, setSelectedRegistryCategory] = useState<'ALL' | FeatureCategory>('ALL');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [viewMode, setViewMode] = useState<'app' | 'native' | 'registry' | 'selftest'>('app');
  const [bugNote, setBugNote] = useState('');
  const [selfTests, setSelfTests] = useState<BetaSelfTestResult[]>([]);
  const [runningSelfTests, setRunningSelfTests] = useState(false);
  const [busyExport, setBusyExport] = useState(false);
  const [busyZip, setBusyZip] = useState(false);
  const [busyCopy, setBusyCopy] = useState(false);
  const [copiedOk, setCopiedOk] = useState(false);
  const [copiedRegistry, setCopiedRegistry] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [sourceHealthSummary, setSourceHealthSummary] = useState<SourceHealthSummary | null>(null);

  const loadSourceHealth = useCallback((forceRefresh = false) => {
    void fetchSourceHealthSummary({ forceRefresh })
      .then((res) => {
        setSourceHealthSummary(res);
      })
      .catch(() => {
        /* keep previous state */
      });
  }, []);

  const reloadLogs = useCallback(() => {
    setEntries(getBetaLogEntries());
    try {
      const rawNative = getNativeBetaLoggerBridge()?.getNativeLogs?.() || '';
      setNativeLogs(rawNative);
    } catch {
      setNativeLogs('');
    }
    loadSourceHealth(true);
    setTick((t) => t + 1);
  }, [loadSourceHealth]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      setEntries(getBetaLogEntries());
      try {
        const rawNative = getNativeBetaLoggerBridge()?.getNativeLogs?.() || '';
        setNativeLogs(rawNative);
      } catch {
        setNativeLogs('');
      }
      loadSourceHealth(false);
      setTick((t) => t + 1);
    }, 0);
    const unsub = subscribeBetaLogs(() => {
      setEntries(getBetaLogEntries());
      setTick((t) => t + 1);
    });
    return () => {
      window.clearTimeout(initialTimer);
      unsub();
    };
  }, [loadSourceHealth]);

  const summary = useMemo(() => {
    void tick;
    return getBetaDiagnosticSummary();
  }, [tick]);

  const filteredAppEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries
      .filter((e) => (selectedCategory === 'ALL' ? true : e.category === selectedCategory))
      .filter((e) => (selectedLevel === 'ALL' ? true : e.level === selectedLevel))
      .filter((e) => (traceFilter ? e.traceId === traceFilter : true))
      .filter((e) =>
        onlyIssues ? e.level === 'error' || e.level === 'warn' || e.level === 'anomaly' : true,
      )
      .filter((e) => {
        if (!q) return true;
        const hay = `${e.category} ${e.event} ${e.traceId || ''} ${e.trackId || ''} ${e.error || ''} ${e.details ? JSON.stringify(e.details) : ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(-220)
      .reverse();
  }, [entries, selectedCategory, selectedLevel, traceFilter, onlyIssues, searchQuery]);

  const nativePreviewLines = useMemo(() => {
    if (!nativeLogs.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return nativeLogs
      .trim()
      .split(/\r?\n/)
      .filter((line) => (q ? line.toLowerCase().includes(q) : true))
      .slice(-200)
      .reverse();
  }, [nativeLogs, searchQuery]);

  const featureRegistry = useMemo(() => {
    void tick;
    return evaluateFeatureRegistry({
      isBetaBuild: summary.isBetaClone || true,
      packageName: summary.packageName || undefined,
      offlineCount: diagContext?.offlineCount,
      totalTracks: diagContext?.totalTracks,
      cloudUserUid: diagContext?.cloudUserUid,
      firestoreReachable: diagContext?.firestoreReachable,
      sourceHealth: toFeatureRegistrySourceHealth(sourceHealthSummary),
    });
  }, [
    tick,
    summary.isBetaClone,
    summary.packageName,
    diagContext?.offlineCount,
    diagContext?.totalTracks,
    diagContext?.cloudUserUid,
    diagContext?.firestoreReachable,
    sourceHealthSummary,
  ]);

  const filteredRegistryEntries = useMemo(() => {
    return featureRegistry.entries.filter((entry) =>
      selectedRegistryCategory === 'ALL' ? true : entry.category === selectedRegistryCategory,
    );
  }, [featureRegistry.entries, selectedRegistryCategory]);

  const handleMarkBug = useCallback(() => {
    const note = bugNote.trim() || 'Marked from Beta Diagnostics Panel';
    const marked = markBetaBug(note, {
      activeNav: diagContext?.activeNav,
      isPlaying: diagContext?.isPlaying,
      currentTrackTitle: diagContext?.currentTrackTitle,
      activeSourceLabel: diagContext?.activeSourceLabel,
      offlineCount: diagContext?.offlineCount,
      totalTracks: diagContext?.totalTracks,
    });
    setBugNote('');
    setStatusMessage(`Marked bug [trace=${marked.traceId}] with state snapshot.`);
    reloadLogs();
  }, [bugNote, diagContext, reloadLogs]);

  const handleRunSelfTests = useCallback(async () => {
    setRunningSelfTests(true);
    setViewMode('selftest');
    try {
      const results = await runBetaSelfTests({
        probeHealthUrl: '/api/health',
        checkOfflineVault: async () => {
          const stats = await getOfflineVaultStats();
          return stats.count;
        },
      });
      setSelfTests(results);
      const passed = results.filter((r) => r.status === 'PASS').length;
      const failed = results.filter((r) => r.status === 'FAIL').length;
      const manual = results.filter((r) => r.status === 'MANUAL').length;
      setStatusMessage(`Self-test finished: ${passed} PASS, ${failed} FAIL, ${manual} MANUAL.`);
      reloadLogs();
    } finally {
      setRunningSelfTests(false);
    }
  }, [reloadLogs]);

  const handleCopyRegistry = useCallback(async () => {
    const json = JSON.stringify(featureRegistry, null, 2);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
        setCopiedRegistry(true);
        setStatusMessage(`Copied Feature Registry snapshot (${featureRegistry.totalFeatures} features) as JSON.`);
        window.setTimeout(() => setCopiedRegistry(false), 2400);
        return;
      }
    } catch {
      /* fallback below */
    }
    if (typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = json;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        ta.remove();
        setCopiedRegistry(true);
        setStatusMessage(`Copied Feature Registry snapshot (${featureRegistry.totalFeatures} features) as JSON.`);
        window.setTimeout(() => setCopiedRegistry(false), 2400);
      } catch {
        setStatusMessage('Could not copy Feature Registry JSON.');
      }
    }
  }, [featureRegistry]);

  const handleExportZip = useCallback(async () => {
    setBusyZip(true);
    setStatusMessage(null);
    try {
      const res = await exportBetaDiagnosticZip(diagContext);
      if (res.ok) {
        setStatusMessage(
          `Saved ${formatBytes(res.bytes)} diagnostic ZIP bundle (JSONL + summary + device + state + crashes) to ${res.location}.`,
        );
      } else {
        setStatusMessage(res.error || 'Could not export Beta diagnostic ZIP.');
      }
    } finally {
      setBusyZip(false);
    }
  }, [diagContext]);

  const handleDownload = useCallback(async () => {
    setBusyExport(true);
    setStatusMessage(null);
    try {
      const res = await exportBetaDiagnosticLog(diagContext);
      if (res.ok) {
        setStatusMessage(
          `Saved ${formatBytes(res.bytes)} report to ${res.location}. Paste its contents in chat so every bug can be traced.`,
        );
      } else {
        setStatusMessage(res.error || 'Could not export Beta diagnostic log.');
      }
    } finally {
      setBusyExport(false);
    }
  }, [diagContext]);

  const handleCopy = useCallback(async () => {
    setBusyCopy(true);
    setStatusMessage(null);
    try {
      const res = await copyBetaDiagnosticLog(diagContext);
      if (res.ok) {
        setCopiedOk(true);
        setStatusMessage(
          `Copied full diagnostic log (${res.chars.toLocaleString()} chars) to clipboard.`,
        );
        window.setTimeout(() => setCopiedOk(false), 2400);
      } else {
        setStatusMessage('Clipboard access unavailable — use Download Log (.txt) instead.');
      }
    } finally {
      setBusyCopy(false);
    }
  }, [diagContext]);

  const handleClear = useCallback(async () => {
    await clearAllBetaDiagnosticLogs();
    setNativeLogs('');
    setEntries([]);
    setTraceFilter(null);
    setSelfTests([]);
    setStatusMessage('Cleared stored app and native diagnostic logs.');
    setTick((t) => t + 1);
  }, []);

  if (compact) {
    return (
      <section
        data-testid="beta-diagnostics-compact-card"
        className="rounded-3xl border border-[var(--kova-signal)]/35 bg-[var(--kova-surface)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--kova-signal)]/15 text-[var(--kova-signal)] flex items-center justify-center shrink-0">
              <Bug className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-[var(--kova-text)]">
                  {summary.isBetaClone ? 'KOVA Beta Developer Tools' : 'Developer Logs & Feature Registry'}
                </h3>
                {summary.packageName && (
                  <span className="font-mono text-[10px] text-[var(--kova-muted)]">
                    {summary.packageName}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--kova-muted)] leading-snug">
                {summary.totalAppLogs} app events · {summary.nativeLines} native lines ·{' '}
                {summary.errorCount} errors · {summary.anomalyCount} anomalies · {featureRegistry.totalFeatures} features.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="beta-diag-compact-zip-btn"
              onClick={() => void handleExportZip()}
              disabled={busyZip}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              {busyZip ? 'Packing...' : 'Export ZIP'}
            </button>
            <button
              type="button"
              data-testid="beta-diag-compact-download-btn"
              onClick={() => void handleDownload()}
              disabled={busyExport}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {busyExport ? 'Saving...' : '.txt'}
            </button>
            <button
              type="button"
              data-testid="beta-diag-compact-copy-btn"
              onClick={() => void handleCopy()}
              disabled={busyCopy}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {copiedOk ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedOk ? 'Copied' : 'Copy'}
            </button>
            {onOpenFullTab && (
              <button
                type="button"
                data-testid="beta-diag-open-inspector-btn"
                onClick={onOpenFullTab}
                className="min-h-[44px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-transparent hover:bg-[var(--kova-surface-alt)] text-xs font-semibold text-[var(--kova-muted)] hover:text-[var(--kova-text)] transition cursor-pointer whitespace-nowrap"
              >
                Logs &amp; Self-Test
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="rounded-2xl bg-[var(--kova-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--kova-text)]">
            {statusMessage}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-5" data-testid="beta-diagnostics-panel">
      {/* Header & Export Controls */}
      <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
              {summary.isBetaClone ? 'Beta Clone Telemetry Vault (JSONL v2)' : 'App & Native Telemetry Vault (JSONL v2)'}
            </div>
            <h3 className="text-base font-bold text-[var(--kova-text)]">
              Persistent Bug, Trace &amp; Anomaly Logger
            </h3>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Unified JSONL events with traceId propagation, automatic anomaly detection, redacted emails/tokens/signed URLs (keeping host, itag, expiry, and error codes), 50 MB native rotation, and full ZIP diagnostic bundles.
            </p>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">App Events</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--kova-text)]">
              {summary.totalAppLogs}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">Native Lines</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--kova-text)]">
              {summary.nativeLines}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">Errors</div>
            <div className="text-lg font-mono font-bold tabular-nums text-rose-500">
              {summary.errorCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">Anomalies</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-500">
              {summary.anomalyCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">Dropped</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--kova-muted)]">
              {summary.droppedCount + summary.nativeDroppedCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/55 px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--kova-muted)]">Features</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--kova-signal)]">
              {featureRegistry.activeCount}/{featureRegistry.totalFeatures}
            </div>
          </div>
        </div>

        {/* Mark Bug Row */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={bugNote}
            onChange={(e) => setBugNote(e.target.value)}
            placeholder="Describe what just went wrong (saved with live state snapshot)..."
            data-testid="beta-diag-bug-note-input"
            className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]"
          />
          <button
            type="button"
            data-testid="beta-diag-mark-bug-btn"
            onClick={handleMarkBug}
            className="min-h-[42px] px-4 rounded-xl border border-amber-500/50 bg-amber-500/12 text-amber-500 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-amber-500/20 transition cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5" />
            Mark Bug
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="beta-diag-zip-btn"
            onClick={() => void handleExportZip()}
            disabled={busyZip}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Archive className="w-4 h-4" />
            {busyZip ? 'Packing ZIP...' : 'Export ZIP Bundle'}
          </button>

          <button
            type="button"
            data-testid="beta-diag-download-btn"
            onClick={() => void handleDownload()}
            disabled={busyExport}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {busyExport ? 'Exporting...' : 'Download .txt'}
          </button>

          <button
            type="button"
            data-testid="beta-diag-copy-btn"
            onClick={() => void handleCopy()}
            disabled={busyCopy}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {copiedOk ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            {copiedOk ? 'Copied Report' : 'Copy Log'}
          </button>

          <button
            type="button"
            data-testid="beta-diag-refresh-btn"
            onClick={reloadLogs}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>

          <button
            type="button"
            data-testid="beta-diag-clear-btn"
            onClick={() => void handleClear()}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--kova-line)] bg-transparent hover:border-rose-500/50 hover:text-rose-500 text-xs font-semibold text-[var(--kova-muted)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        {statusMessage && (
          <div
            data-testid="beta-diag-status-banner"
            className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--kova-text)] leading-relaxed"
          >
            {statusMessage}
          </div>
        )}
      </section>

      {/* Log Stream, Feature Registry & Self-Test Viewer */}
      <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('app')}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'app'
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              App Timeline ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => {
                reloadLogs();
                setViewMode('native');
              }}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'native'
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              Native Android Log ({summary.nativeLines})
            </button>
            <button
              type="button"
              data-testid="beta-diag-tab-registry"
              onClick={() => {
                reloadLogs();
                setViewMode('registry');
              }}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'registry'
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Feature Registry ({featureRegistry.totalFeatures})
            </button>
            <button
              type="button"
              data-testid="beta-diag-tab-selftest"
              onClick={() => setViewMode('selftest')}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'selftest'
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/12 text-[var(--kova-text)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Self-Test &amp; Coverage
            </button>
          </div>

          {viewMode === 'app' && (
            <button
              type="button"
              onClick={() => setOnlyIssues((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                onlyIssues
                  ? 'border-amber-500/60 bg-amber-500/12 text-amber-500'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Issues Only
            </button>
          )}

          {viewMode === 'registry' && (
            <button
              type="button"
              data-testid="beta-diag-copy-registry-btn"
              onClick={() => void handleCopyRegistry()}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)]/60 text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedRegistry ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRegistry ? 'Copied JSON' : 'Copy Registry JSON'}
            </button>
          )}

          {viewMode === 'selftest' && (
            <button
              type="button"
              data-testid="beta-diag-run-selftest-btn"
              disabled={runningSelfTests}
              onClick={() => void handleRunSelfTests()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {runningSelfTests ? 'Running...' : 'Run Self-Test'}
            </button>
          )}
        </div>

        {(viewMode === 'app' || viewMode === 'native') && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--kova-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event, trackId, traceId, error code..."
                data-testid="beta-diag-search-input"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] outline-none focus:border-[var(--kova-signal)]"
              />
            </div>
            {viewMode === 'app' && (
              <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {LEVEL_FILTERS.map((lv) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => setSelectedLevel(lv.id)}
                    className={`shrink-0 h-9 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                      selectedLevel === lv.id
                        ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/15 text-[var(--kova-text)]'
                        : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 text-[var(--kova-muted)]'
                    }`}
                  >
                    {lv.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {viewMode === 'app' && traceFilter && (
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--kova-signal-text)]">
            <span>Filtered by trace: {traceFilter}</span>
            <button
              type="button"
              onClick={() => setTraceFilter(null)}
              className="underline cursor-pointer"
            >
              Clear trace filter
            </button>
          </div>
        )}

        {viewMode === 'app' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTER_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 h-8 px-3 rounded-lg border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {viewMode === 'registry' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setSelectedRegistryCategory('ALL')}
              className={`shrink-0 h-8 px-3 rounded-lg border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                selectedRegistryCategory === 'ALL'
                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                  : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              All ({featureRegistry.totalFeatures})
            </button>
            {(Object.keys(FEATURE_CATEGORY_LABELS) as FeatureCategory[]).map((catId) => {
              const active = selectedRegistryCategory === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setSelectedRegistryCategory(catId)}
                  className={`shrink-0 h-8 px-3 rounded-lg border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)]'
                      : 'border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {FEATURE_CATEGORY_LABELS[catId]}
                </button>
              );
            })}
          </div>
        )}

        <div
          data-testid="beta-diag-log-viewport"
          className="h-96 overflow-auto rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 p-3 font-mono text-[11px] leading-relaxed text-[var(--kova-text)] space-y-1.5"
        >
          {viewMode === 'app' ? (
            filteredAppEntries.length === 0 ? (
              <div className="text-[var(--kova-muted)] py-8 text-center">
                No matching diagnostic events recorded yet. Reproduce an issue and tap Refresh.
              </div>
            ) : (
              filteredAppEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`whitespace-pre-wrap break-all ${
                    entry.level === 'error'
                      ? 'text-rose-500'
                      : entry.level === 'warn' || entry.level === 'anomaly'
                        ? 'text-amber-500'
                        : 'text-[var(--kova-text)]'
                  }`}
                >
                  <span>{formatBetaLogLine(entry)}</span>
                  {entry.traceId && (
                    <button
                      type="button"
                      onClick={() => setTraceFilter(entry.traceId)}
                      className="ml-2 text-[10px] underline opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      trace
                    </button>
                  )}
                </div>
              ))
            )
          ) : viewMode === 'native' ? (
            nativePreviewLines.length === 0 ? (
              <div className="text-[var(--kova-muted)] py-8 text-center">
                No native Android log lines recorded (web/desktop session or waiting on native service events).
              </div>
            ) : (
              nativePreviewLines.map((line, idx) => (
                <div key={idx} className="whitespace-pre-wrap break-all">
                  {line}
                </div>
              ))
            )
          ) : viewMode === 'registry' ? (
            <div className="space-y-2 font-sans" data-testid="feature-registry-list">
              {filteredRegistryEntries.map((item) => {
                const statusTone =
                  item.status === 'active'
                    ? 'text-emerald-500'
                    : item.status === 'unavailable'
                      ? 'text-rose-500'
                      : item.status === 'degraded'
                        ? 'text-orange-500'
                        : item.status === 'beta_only'
                          ? 'text-amber-500'
                          : 'text-[var(--kova-muted)]';
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-[var(--kova-text)] truncate">
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--kova-muted)]">
                          {item.id}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[10px] font-mono uppercase">
                        <span className="text-[var(--kova-signal-text)]">
                          {item.channel === 'beta_dev' ? 'Beta Dev Only' : 'Stable + Beta'}
                        </span>
                        <span className={`font-semibold ${statusTone}`}>{item.status}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--kova-muted)] leading-snug">
                      {item.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono text-[var(--kova-muted)]">
                      <span>{FEATURE_CATEGORY_LABELS[item.category]}</span>
                      <span>· {item.detail}</span>
                      {item.bridgeOrApi && <span>· {item.bridgeOrApi}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4 font-sans" data-testid="beta-diag-selftest-view">
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--kova-text)]">
                  Phase 6 Self-Test Results
                </div>
                {selfTests.length === 0 ? (
                  <div className="text-xs text-[var(--kova-muted)] py-3">
                    Tap &ldquo;Run Self-Test&rdquo; to verify JSONL schema, privacy redaction, anomaly detectors, ZIP bundle integrity, and /api/health x-trace-id propagation. Physical device checks are honestly marked MANUAL.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {selfTests.map((st) => {
                      const tone =
                        st.status === 'PASS'
                          ? 'text-emerald-500'
                          : st.status === 'FAIL'
                            ? 'text-rose-500'
                            : 'text-amber-500';
                      return (
                        <div
                          key={st.id}
                          className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-2.5 flex flex-wrap items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--kova-text)]">
                              {st.label}
                            </div>
                            <div className="text-[11px] text-[var(--kova-muted)]">{st.detail}</div>
                            <div className="font-mono text-[10px] text-[var(--kova-muted)]">
                              trace={st.traceId} · {st.latencyMs}ms
                            </div>
                          </div>
                          <span className={`font-mono text-[11px] font-bold shrink-0 ${tone}`}>
                            {st.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--kova-text)]">
                  Phase 0 Diagnostic Coverage Table ({DIAGNOSTIC_COVERAGE_TABLE.length} components)
                </div>
                <div className="space-y-1.5">
                  {DIAGNOSTIC_COVERAGE_TABLE.map((row) => (
                    <div
                      key={row.component}
                      className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-2.5 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--kova-text)]">
                          {row.component}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-emerald-500">
                          {row.layer} · {row.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--kova-muted)]">
                        {row.eventsLogged}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--kova-muted)]">
                        {row.file}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
