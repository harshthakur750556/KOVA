'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  Check,
  Copy,
  Download,
  FileText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  clearAllBetaDiagnosticLogs,
  copyBetaDiagnosticLog,
  exportBetaDiagnosticLog,
  formatBetaLogLine,
  getBetaDiagnosticSummary,
  getBetaLogEntries,
  getNativeBetaLoggerBridge,
  subscribeBetaLogs,
  type BetaDiagnosticReportContext,
  type BetaLogCategory,
  type BetaLogEntry,
} from '@/lib/beta-logger';
import { formatBytes } from '@/lib/audio-utils';

interface BetaDiagnosticsPanelProps {
  diagContext?: BetaDiagnosticReportContext;
  compact?: boolean;
  onOpenFullTab?: () => void;
}

const FILTER_CATEGORIES: Array<{ id: 'ALL' | BetaLogCategory; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'AUDIO', label: 'Audio' },
  { id: 'SOURCE_SWITCH', label: 'Source Switch' },
  { id: 'WIDGET', label: 'Widget' },
  { id: 'OFFLINE', label: 'Offline' },
  { id: 'AUTH_SYNC', label: 'Auth & Sync' },
  { id: 'UPDATER', label: 'Updater' },
  { id: 'APP', label: 'App' },
];

export function BetaDiagnosticsPanel({
  diagContext,
  compact = false,
  onOpenFullTab,
}: BetaDiagnosticsPanelProps) {
  const [entries, setEntries] = useState<BetaLogEntry[]>([]);
  const [nativeLogs, setNativeLogs] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | BetaLogCategory>('ALL');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [viewMode, setViewMode] = useState<'app' | 'native'>('app');
  const [busyExport, setBusyExport] = useState(false);
  const [busyCopy, setBusyCopy] = useState(false);
  const [copiedOk, setCopiedOk] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const reloadLogs = useCallback(() => {
    setEntries(getBetaLogEntries());
    try {
      const rawNative = getNativeBetaLoggerBridge()?.getNativeLogs?.() || '';
      setNativeLogs(rawNative);
    } catch {
      setNativeLogs('');
    }
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      reloadLogs();
    }, 0);
    const unsub = subscribeBetaLogs(() => {
      setEntries(getBetaLogEntries());
      setTick((t) => t + 1);
    });
    return () => {
      window.clearTimeout(initialTimer);
      unsub();
    };
  }, [reloadLogs]);

  const summary = useMemo(() => {
    void tick;
    return getBetaDiagnosticSummary();
  }, [tick]);

  const filteredAppEntries = useMemo(() => {
    return entries
      .filter((e) => (selectedCategory === 'ALL' ? true : e.category === selectedCategory))
      .filter((e) => (onlyIssues ? e.level === 'error' || e.level === 'warn' : true))
      .slice(-140)
      .reverse();
  }, [entries, selectedCategory, onlyIssues]);

  const nativePreviewLines = useMemo(() => {
    if (!nativeLogs.trim()) return [];
    return nativeLogs.trim().split(/\r?\n/).slice(-140).reverse();
  }, [nativeLogs]);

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
                  {summary.isBetaClone ? 'KOVA Beta Testing Telemetry' : 'Diagnostic Log Collector'}
                </h3>
                {summary.packageName && (
                  <span className="font-mono text-[10px] text-[var(--kova-muted)]">
                    {summary.packageName}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--kova-muted)] leading-snug">
                {summary.totalAppLogs} app events · {summary.nativeLines} native lines ·{' '}
                {summary.errorCount} errors recorded locally. Download the `.txt` log after testing bugs and paste it back.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="beta-diag-compact-download-btn"
              onClick={() => void handleDownload()}
              disabled={busyExport}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {busyExport ? 'Saving...' : 'Download Log (.txt)'}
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
                Inspect Logs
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
              {summary.isBetaClone ? 'Beta Clone Telemetry Vault' : 'App & Native Telemetry Vault'}
            </div>
            <h3 className="text-base font-bold text-[var(--kova-text)]">
              Persistent Bug &amp; Playback Trace
            </h3>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Records startup, Google Auth &amp; Firestore sync, source switching, offline downloads, APK updater checks, and Android widget playback into persistent local storage even when minimized.
            </p>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
            <div className="text-[11px] text-[var(--kova-muted)]">Warnings</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-500">
              {summary.warnCount}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="beta-diag-download-btn"
            onClick={() => void handleDownload()}
            disabled={busyExport}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {busyExport ? 'Exporting Log...' : 'Download Log (.txt)'}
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

      {/* Log Stream Viewer */}
      <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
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
              Warnings &amp; Errors Only
            </button>
          )}
        </div>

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

        <div
          data-testid="beta-diag-log-viewport"
          className="h-80 overflow-auto rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/65 p-3 font-mono text-[11px] leading-relaxed text-[var(--kova-text)] space-y-1"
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
                      : entry.level === 'warn'
                        ? 'text-amber-500'
                        : 'text-[var(--kova-text)]'
                  }`}
                >
                  {formatBetaLogLine(entry)}
                </div>
              ))
            )
          ) : nativePreviewLines.length === 0 ? (
            <div className="text-[var(--kova-muted)] py-8 text-center">
              No native Android log lines recorded (web/desktop session or waiting on native service events).
            </div>
          ) : (
            nativePreviewLines.map((line, idx) => (
              <div key={idx} className="whitespace-pre-wrap break-all">
                {line}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
