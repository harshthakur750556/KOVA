'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Settings2, Check, Loader2 } from 'lucide-react';
import type { Track, VideoQuality } from '@/lib/types';
import { loadYouTubeIframeApi, type YTPlayerInstance } from '@/lib/audio-engine';
import { AlbumArt } from './AlbumArt';

interface AutoVideoCoverProps {
  track: Track;
  activeVideoId: string | null;
  candidateVideoIds: string[];
  videoStreamUrl: string | null;
  resolvingVideo: boolean;
  isPlaying: boolean;
  currentTime: number;
  videoQuality: VideoQuality;
  onChangeVideoQuality: (q: VideoQuality) => void;
  sizes?: string;
  priority?: boolean;
  className?: string;
  testIdPrefix?: string;
}

const QUALITY_OPTIONS: Array<{ value: VideoQuality; label: string; shortLabel: string; ytCode: string }> = [
  { value: 'auto', label: 'Auto (Recommended)', shortLabel: 'AUTO', ytCode: 'default' },
  { value: 'hd1080', label: '1080p Full HD', shortLabel: '1080P', ytCode: 'hd1080' },
  { value: 'hd720', label: '720p HD', shortLabel: '720P', ytCode: 'hd720' },
  { value: 'large', label: '480p Standard', shortLabel: '480P', ytCode: 'large' },
  { value: 'medium', label: '360p Data Saver', shortLabel: '360P', ytCode: 'medium' },
  { value: 'small', label: '240p Low', shortLabel: '240P', ytCode: 'small' },
  { value: 'off', label: 'Cover Art Only', shortLabel: 'ART', ytCode: 'default' },
];

export function AutoVideoCover({
  track,
  activeVideoId,
  candidateVideoIds,
  videoStreamUrl,
  resolvingVideo,
  isPlaying,
  currentTime,
  videoQuality,
  onChangeVideoQuality,
  sizes = '300px',
  priority = false,
  className = '',
  testIdPrefix = 'cover-video',
}: AutoVideoCoverProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [ytVideoVisible, setYtVideoVisible] = useState(false);
  const [ytFailedAll, setYtFailedAll] = useState(false);
  const [mp4Ready, setMp4Ready] = useState(false);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const mp4Ref = useRef<HTMLVideoElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const currentTimeRef = useRef(currentTime);
  const videoQualityRef = useRef(videoQuality);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    videoQualityRef.current = videoQuality;
  }, [videoQuality]);

  // Deduplicated ordered YouTube Music video candidates
  const orderedIds = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const add = (id?: string | null) => {
      if (id && !seen.has(id)) {
        seen.add(id);
        list.push(id);
      }
    };
    add(activeVideoId);
    for (const id of candidateVideoIds) add(id);
    if (track.youtubeVideoIds) {
      for (const id of track.youtubeVideoIds) add(id);
    }
    add(track.youtubeVideoId);
    return list;
  }, [activeVideoId, candidateVideoIds, track.youtubeVideoId, track.youtubeVideoIds]);

  const idsKey = orderedIds.join(',');
  const activeCandidateId = orderedIds[candidateIdx] || null;
  const videoEnabled = videoQuality !== 'off';

  // Reset candidate index when track or candidate list changes
  useEffect(() => {
    queueMicrotask(() => {
      setCandidateIdx(0);
      setYtVideoVisible(false);
      setYtFailedAll(false);
      setMp4Ready(false);
    });
  }, [track.id, idsKey]);

  // Mount & control muted YouTube Music IFrame directly inside the cover art slot
  useEffect(() => {
    if (!videoEnabled || !activeCandidateId || ytFailedAll) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          /* ignore */
        }
        playerRef.current = null;
        playerReadyRef.current = false;
      }
      queueMicrotask(() => setYtVideoVisible(false));
      return;
    }

    let cancelled = false;

    async function mountOrLoad() {
      const YT = await loadYouTubeIframeApi();
      if (cancelled || !YT || !YT.Player || !hostRef.current) return;

      const selectedOpt = QUALITY_OPTIONS.find((o) => o.value === videoQualityRef.current);
      const ytQuality = selectedOpt?.ytCode || 'default';

      if (playerRef.current && playerReadyRef.current) {
        try {
          playerRef.current.mute();
          playerRef.current.loadVideoById({
            videoId: activeCandidateId!,
            startSeconds: Math.max(0, Math.floor(currentTimeRef.current)),
            suggestedQuality: ytQuality,
          });
          if (videoQualityRef.current !== 'auto') {
            playerRef.current.setPlaybackQuality?.(ytQuality);
            playerRef.current.setPlaybackQualityRange?.(ytQuality, ytQuality);
          }
          if (!isPlayingRef.current) {
            playerRef.current.pauseVideo();
          }
          return;
        } catch {
          try {
            playerRef.current.destroy();
          } catch {
            /* ignore */
          }
          playerRef.current = null;
          playerReadyRef.current = false;
        }
      }

      if (!hostRef.current) return;
      hostRef.current.innerHTML = '';
      const targetEl = document.createElement('div');
      targetEl.style.width = '100%';
      targetEl.style.height = '100%';
      hostRef.current.appendChild(targetEl);

      try {
        const player = new YT.Player(targetEl, {
          width: '100%',
          height: '100%',
          videoId: activeCandidateId!,
          playerVars: {
            autoplay: isPlayingRef.current ? 1 : 0,
            mute: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            loop: 1,
            playlist: activeCandidateId!,
            start: Math.max(0, Math.floor(currentTimeRef.current)),
            origin: typeof window !== 'undefined' ? window.location.origin : '',
          },
          events: {
            onReady: (ev) => {
              if (cancelled) {
                try {
                  ev.target.destroy();
                } catch {
                  /* ignore */
                }
                return;
              }
              playerRef.current = ev.target;
              playerReadyRef.current = true;
              try {
                ev.target.mute();
                if (videoQualityRef.current !== 'auto') {
                  ev.target.setPlaybackQuality?.(ytQuality);
                  ev.target.setPlaybackQualityRange?.(ytQuality, ytQuality);
                }
                if (currentTimeRef.current > 1) {
                  ev.target.seekTo(currentTimeRef.current, true);
                }
                if (isPlayingRef.current) {
                  ev.target.playVideo();
                } else {
                  ev.target.pauseVideo();
                }
              } catch {
                /* ignore */
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              // 1 = PLAYING
              if (ev.data === 1) {
                setYtVideoVisible(true);
                try {
                  ev.target.mute();
                  if (videoQualityRef.current !== 'auto') {
                    const opt = QUALITY_OPTIONS.find((o) => o.value === videoQualityRef.current);
                    if (opt) ev.target.setPlaybackQuality?.(opt.ytCode);
                  }
                } catch {
                  /* ignore */
                }
              }
            },
            onError: () => {
              if (cancelled) return;
              setYtVideoVisible(false);
              setCandidateIdx((prev) => {
                if (prev + 1 < orderedIds.length) {
                  return prev + 1;
                }
                setYtFailedAll(true);
                return prev;
              });
            },
          },
        });
        playerRef.current = player;
      } catch {
        setYtFailedAll(true);
      }
    }

    void mountOrLoad();

    return () => {
      cancelled = true;
    };
  }, [activeCandidateId, videoEnabled, ytFailedAll, orderedIds.length]);

  // Clean up YouTube player on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          /* ignore */
        }
        playerRef.current = null;
        playerReadyRef.current = false;
      }
    };
  }, []);

  // Sync play/pause state with master audio engine
  useEffect(() => {
    if (playerRef.current && playerReadyRef.current) {
      try {
        playerRef.current.mute();
        if (isPlaying) {
          playerRef.current.playVideo();
        } else {
          playerRef.current.pauseVideo();
        }
      } catch {
        /* ignore */
      }
    }
    if (mp4Ref.current) {
      if (isPlaying) void mp4Ref.current.play().catch(() => {});
      else mp4Ref.current.pause();
    }
  }, [isPlaying]);

  // Keep video time synced to audio engine (re-sync if user seeks or drift > 2.2s)
  useEffect(() => {
    if (!playerRef.current || !playerReadyRef.current || !ytVideoVisible) return;
    try {
      const vt = playerRef.current.getCurrentTime();
      if (Number.isFinite(vt) && Math.abs(vt - currentTime) > 2.2) {
        playerRef.current.seekTo(currentTime, true);
      }
    } catch {
      /* ignore */
    }
  }, [currentTime, ytVideoVisible]);

  // Apply video quality changes immediately
  const handleSelectQuality = (nextQuality: VideoQuality) => {
    onChangeVideoQuality(nextQuality);
    setMenuOpen(false);
    if (nextQuality === 'off') return;
    const opt = QUALITY_OPTIONS.find((o) => o.value === nextQuality);
    if (opt && playerRef.current && playerReadyRef.current && activeCandidateId) {
      try {
        playerRef.current.setPlaybackQuality?.(opt.ytCode);
        playerRef.current.setPlaybackQualityRange?.(opt.ytCode, opt.ytCode);
        // Reload at current timestamp with suggestedQuality so resolution switches immediately
        playerRef.current.loadVideoById({
          videoId: activeCandidateId,
          startSeconds: Math.max(0, Math.floor(currentTimeRef.current)),
          suggestedQuality: opt.ytCode,
        });
        playerRef.current.mute();
        if (!isPlayingRef.current) playerRef.current.pauseVideo();
      } catch {
        /* ignore */
      }
    }
  };

  const currentOpt = QUALITY_OPTIONS.find((o) => o.value === videoQuality) || QUALITY_OPTIONS[0];
  const showMp4Fallback = videoEnabled && (ytFailedAll || orderedIds.length === 0) && Boolean(videoStreamUrl);
  const videoActive = videoEnabled && (ytVideoVisible || (showMp4Fallback && mp4Ready));

  return (
    <div
      data-testid={`${testIdPrefix}-container`}
      data-video-active={videoActive ? 'true' : 'false'}
      data-video-quality={videoQuality}
      className={`relative overflow-hidden bg-[var(--kova-surface-alt)] ${className}`}
    >
      {/* Always-ready Base Layer: High-Res Album Cover (zero flicker while video loads) */}
      <AlbumArt src={track.coverUrl} alt={`${track.album} cover artwork`} sizes={sizes} priority={priority} />

      {/* Automatic YouTube Music Video Layer (replaces cover seamlessly, muted & synced) */}
      {videoEnabled && activeCandidateId && !ytFailedAll && (
        <div
          className={`absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-500 ${
            ytVideoVisible ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={!ytVideoVisible}
        >
          {/* Scale 16:9 YouTube player cleanly to cover square artwork frame edge-to-edge */}
          <div
            ref={hostRef}
            className="absolute inset-0 w-full h-full scale-[1.82] origin-center"
          />
        </div>
      )}

      {/* Fallback MP4 Music Video Layer (if YouTube embed is restricted) */}
      {showMp4Fallback && videoStreamUrl && (
        <video
          ref={mp4Ref}
          src={`/api/audio-proxy?url=${encodeURIComponent(videoStreamUrl)}`}
          autoPlay={isPlaying}
          muted
          loop
          playsInline
          onPlaying={() => setMp4Ready(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 pointer-events-none ${
            mp4Ready ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Subtle bottom scrim strictly for quality control legibility */}
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />

      {/* Bottom Controls Strip: Quiet Source Label + Quality Settings Button */}
      <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 z-10">
        <div className="font-mono text-[10px] tracking-[0.08em] text-white/85 truncate drop-shadow-sm">
          {videoQuality === 'off' ? (
            <span>Cover Art</span>
          ) : resolvingVideo && !videoActive ? (
            <span className="inline-flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin text-[#ff5a1f]" />
              YT Music
            </span>
          ) : videoActive ? (
            <span>YT Music Video</span>
          ) : (
            <span>{orderedIds.length > 0 ? 'YT Music Ready' : 'Cover Art'}</span>
          )}
        </div>

        <button
          type="button"
          data-testid={`${testIdPrefix}-quality-btn`}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          aria-label="Video quality settings"
          aria-expanded={menuOpen}
          className="h-7 px-2 rounded-lg bg-black/75 hover:bg-black/90 border border-white/15 text-white font-mono text-[10px] tracking-[0.06em] inline-flex items-center gap-1 backdrop-blur-md transition cursor-pointer shrink-0"
        >
          <Settings2 className="w-3 h-3 text-[#ff5a1f]" />
          <span>{currentOpt.shortLabel}</span>
        </button>
      </div>

      {/* Inline Video Quality Settings Menu */}
      {menuOpen && (
        <div
          data-testid={`${testIdPrefix}-quality-menu`}
          className="absolute right-2.5 bottom-11 z-20 w-48 rounded-xl border border-white/15 bg-[#0c0c10]/95 backdrop-blur-xl shadow-2xl p-1.5 space-y-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-[#9b9990] border-b border-white/10 mb-1">
            Video Quality
          </div>
          {QUALITY_OPTIONS.map((opt) => {
            const active = videoQuality === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                data-testid={`${testIdPrefix}-quality-${opt.value}`}
                onClick={() => handleSelectQuality(opt.value)}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-[#ff5a1f]/18 text-[#ff7a49] font-medium'
                    : 'text-[#e8e7e0] hover:bg-white/10'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-[#ff5a1f] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
