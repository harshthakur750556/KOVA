'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Film, Tv, ExternalLink, Download, Loader2, Music2 } from 'lucide-react';
import type { Track } from '@/lib/types';

export interface ActiveVideoInfo {
  track: Track;
  youtubeVideoId: string | null;
  youtubeEmbedUrl: string | null;
  youtubeWatchUrl: string | null;
  videoStreamUrl: string | null;
  videoThumbnailUrl: string | null;
  loading: boolean;
  error?: string | null;
}

interface MusicVideoModalProps {
  video: ActiveVideoInfo | null;
  onClose: () => void;
  onDownloadOffline: (track: Track) => void;
}

export function MusicVideoModal({ video, onClose, onDownloadOffline }: MusicVideoModalProps) {
  const [playerMode, setPlayerMode] = useState<'youtube' | 'hd_mp4'>('youtube');

  const canPlayMp4 = Boolean(video?.videoStreamUrl);
  const canPlayYt = Boolean(video?.youtubeEmbedUrl);
  const effectiveMode =
    playerMode === 'hd_mp4' && canPlayMp4
      ? 'hd_mp4'
      : canPlayYt
        ? 'youtube'
        : canPlayMp4
          ? 'hd_mp4'
          : 'youtube';

  return (
    <AnimatePresence>
      {video && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            data-testid="music-video-modal"
            className="fixed inset-4 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-4xl z-50 rounded-xl overflow-hidden border border-[#2a2a30] bg-[#0a0a0d] text-[#eeede6] shadow-2xl flex flex-col max-h-[90vh]"
            role="dialog"
            aria-label="Official Music Video Player"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[#222228] flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#ff5a1f]/15 text-[#ff5a1f] flex items-center justify-center shrink-0">
                  <Film className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#eeede6] truncate">{video.track.title}</div>
                  <div className="font-mono text-[11px] text-[#9b9990] truncate">
                    {video.track.artist} · Official Music Video
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canPlayYt && canPlayMp4 && (
                  <div className="hidden sm:flex items-center rounded-lg border border-[#28282f] bg-[#121217] p-0.5 font-mono text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('youtube')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        effectiveMode === 'youtube'
                          ? 'bg-[#ff5a1f] text-[#050505] font-semibold'
                          : 'text-[#9b9990] hover:text-[#eeede6]'
                      }`}
                    >
                      Official Full Video
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerMode('hd_mp4')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        effectiveMode === 'hd_mp4'
                          ? 'bg-[#ff5a1f] text-[#050505] font-semibold'
                          : 'text-[#9b9990] hover:text-[#eeede6]'
                      }`}
                    >
                      Direct HD Stream
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close music video"
                  className="w-8 h-8 rounded-lg border border-[#28282f] text-[#9b9990] hover:text-[#eeede6] hover:bg-[#1a1a22] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Video Canvas */}
            <div className="relative w-full aspect-video bg-black flex items-center justify-center">
              {video.loading ? (
                <div className="flex flex-col items-center gap-3 text-[#9b9990]">
                  <Loader2 className="w-7 h-7 text-[#ff5a1f] animate-spin" />
                  <span className="font-mono text-xs uppercase tracking-[0.14em]">
                    Resolving Official Music Video...
                  </span>
                </div>
              ) : effectiveMode === 'hd_mp4' && video.videoStreamUrl ? (
                <video
                  key={video.videoStreamUrl}
                  src={video.videoStreamUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : video.youtubeEmbedUrl ? (
                <iframe
                  key={video.youtubeEmbedUrl}
                  src={video.youtubeEmbedUrl}
                  title={`${video.track.title} — ${video.track.artist} Official Music Video`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-[#9b9990] px-6 text-center">
                  <Tv className="w-8 h-8 opacity-50" />
                  <p className="text-sm text-[#eeede6]">Official video stream unavailable for this track.</p>
                  <p className="text-xs text-[#9b9990]">
                    Audio playback remains active in Hi-Res mode.
                  </p>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3 border-t border-[#222228] bg-[#0e0e13] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#9b9990]">
                <Music2 className="w-3.5 h-3.5 text-[#ff5a1f]" />
                <span>Spotify Platinum Switch-to-Video Mode</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDownloadOffline(video.track)}
                  className="px-3 py-1.5 rounded-lg border border-[#28282f] bg-[#16161d] hover:border-[#ff5a1f] text-[#eeede6] font-mono text-[11px] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#ff5a1f]" />
                  {video.track.offlineCached ? 'Saved Offline' : 'Download Audio'}
                </button>
                {video.youtubeWatchUrl && (
                  <a
                    href={video.youtubeWatchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#ff5a1f] text-[#050505] font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition"
                  >
                    Open Source
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
