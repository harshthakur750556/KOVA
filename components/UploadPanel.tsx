'use client';

import React, { useRef, useState } from 'react';
import { Upload, Disc3, CheckCircle2, FileAudio } from 'lucide-react';
import { detectCodecFromFilename, formatBytes, parseArtistAndTitle, pickCoverForSeed } from '@/lib/audio-utils';
import { saveOfflineAudioBlob } from '@/lib/offline-vault';
import type { Track } from '@/lib/types';

interface UploadPanelProps {
  onAddTracks: (tracks: Track[]) => void;
}

const SUPPORTED_FORMATS = [
  { codec: 'FLAC', spec: 'Up to 24-bit / 192 kHz · Bit-Perfect' },
  { codec: 'ALAC', spec: 'Apple Lossless · 24-bit / 192 kHz' },
  { codec: 'WAV / AIFF', spec: 'Uncompressed PCM Studio Masters' },
  { codec: 'DSD64 / 128', spec: '1-bit / 2.8 MHz & 5.6 MHz Direct Stream' },
  { codec: 'MP3 / AAC / OPUS', spec: 'Legacy & Adaptive Archival Streams' },
];

export function UploadPanel({ onAddTracks }: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importedNames, setImportedNames] = useState<string[]>([]);

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setImporting(true);
    const created: Track[] = [];
    const names: string[] = [];

    for (const file of Array.from(fileList)) {
      const meta = detectCodecFromFilename(file.name);
      const { artist, title } = parseArtistAndTitle(file.name);
      const { coverUrl, preset } = pickCoverForSeed(`${artist}:${title}`);
      const id = `kova-loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const localObjectUrl = URL.createObjectURL(file);

      let durationSec = 220;
      try {
        durationSec = await new Promise<number>((resolve) => {
          const audio = new Audio();
          audio.preload = 'metadata';
          audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) && audio.duration > 1 ? Math.round(audio.duration) : 220);
          audio.onerror = () => resolve(220);
          audio.src = localObjectUrl;
        });
      } catch {
        durationSec = 220;
      }

      const cached = await saveOfflineAudioBlob(id, file);
      created.push({
        id,
        title,
        artist,
        album: 'Local Master Import',
        year: new Date().getFullYear(),
        durationSec,
        codec: meta.codec,
        bitDepth: meta.bitDepth,
        sampleRateKhz: meta.sampleRateKhz,
        bitrateKbps: meta.bitrateKbps,
        fileSizeBytes: file.size || 24_000_000,
        coverUrl,
        source: 'local',
        synthPreset: preset,
        liked: false,
        offlineCached: cached,
        localObjectUrl,
        addedAt: new Date().toISOString(),
      });
      names.push(`${file.name} (${formatBytes(file.size)})`);
    }

    onAddTracks(created);
    setImportedNames(names);
    setImporting(false);
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <header className="space-y-2 border-b border-[var(--kova-line)] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
          Direct Bit-Perfect Ingest
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
          Upload Studio Masters
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Drop lossless audio files from your local drive. KOVA preserves original bit-depth and caches the raw audio binary directly in your browser IndexedDB Offline Vault for zero-network playback.
        </p>
      </header>

      {/* Drag & Drop Deck */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void processFiles(e.dataTransfer.files);
        }}
        className={`border border-dashed p-10 text-center transition ${
          dragging
            ? 'border-[#ff5a1f] bg-[#ff5a1f]/10'
            : 'border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-muted)]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".flac,.alac,.m4a,.wav,.aiff,.aif,.dsf,.dff,.mp3,.aac,.opus,.ogg,audio/*"
          onChange={(e) => void processFiles(e.target.files)}
          className="hidden"
        />
        <div className="w-12 h-12 mx-auto mb-4 flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#ff5a1f]">
          <Upload className="w-5 h-5" />
        </div>
        <h2 className="font-shoulders text-2xl uppercase tracking-wide text-[var(--kova-text)]">
          {importing ? 'Decoding & Caching Masters...' : 'Drop FLAC, ALAC, WAV, AIFF or DSD Files'}
        </h2>
        <p className="font-mono text-xs text-[var(--kova-muted)] mt-1.5">
          Zero transcoding. Stored offline immediately and synced to your KOVA catalog.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={importing}
          className="mt-5 px-5 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
        >
          Browse Local Drive
        </button>
      </div>

      {importedNames.length > 0 && (
        <div className="border border-[#ff5a1f]/50 bg-[var(--kova-surface)] p-4 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
            <CheckCircle2 className="w-4 h-4" />
            <span>Ingested {importedNames.length} Master{importedNames.length > 1 ? 's' : ''} into Offline Vault</span>
          </div>
          <ul className="space-y-1 font-mono text-xs text-[var(--kova-muted)]">
            {importedNames.map((n, idx) => (
              <li key={idx} className="flex items-center gap-2">
                <FileAudio className="w-3.5 h-3.5 text-[#ff5a1f]" />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Supported Formats Spec Table */}
      <section className="space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-muted)]">
          Verified High-Resolution Decoder Matrix
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--kova-line)] border border-[var(--kova-line)]">
          {SUPPORTED_FORMATS.map((fmt) => (
            <div key={fmt.codec} className="bg-[var(--kova-surface)] p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--kova-text)]">{fmt.codec}</span>
                <Disc3 className="w-3.5 h-3.5 text-[#ff5a1f]" />
              </div>
              <p className="text-xs text-[var(--kova-muted)]">{fmt.spec}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
