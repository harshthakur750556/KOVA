import type { ExternalPlaylistProvider, LyricLine } from './types';

export function parseLrc(lrc: string): LyricLine[] {
  if (!lrc || !lrc.trim()) return [];
  const lines = lrc.split(/\r?\n/);
  const result: LyricLine[] = [];
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const matches = Array.from(rawLine.matchAll(tagRegex));
    const text = rawLine.replace(tagRegex, '').trim();
    if (matches.length === 0 || !text) continue;
    for (const m of matches) {
      const min = Number(m[1] || 0);
      const sec = Number(m[2] || 0);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw.padEnd(3, '0')) / 1000;
      result.push({ timeSec: Math.max(0, min * 60 + sec + frac), text });
    }
  }
  return result.sort((a, b) => a.timeSec - b.timeSec);
}

export function getActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (currentTimeSec + 0.15 >= lines[i].timeSec) active = i;
    else break;
  }
  return active;
}

export function detectExternalPlaylistProvider(input: string): ExternalPlaylistProvider {
  const lower = input.trim().toLowerCase();
  if (lower.includes('open.spotify.com') || lower.startsWith('spotify:')) return 'spotify';
  if (lower.includes('music.youtube.com') || lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('music.apple.com')) return 'apple_music';
  if (lower.includes('tidal.com')) return 'tidal';
  if (lower.includes('soundcloud.com')) return 'soundcloud';
  return 'm3u';
}

export function parseExternalTracklistText(raw: string): Array<{ artist: string; title: string }> {
  const rows = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        Boolean(l) &&
        !l.startsWith('#EXTM3U') &&
        !l.startsWith('http') &&
        !l.startsWith('/') &&
        !/^[a-zA-Z]:\\/.test(l),
    );

  const out: Array<{ artist: string; title: string }> = [];
  for (const row of rows) {
    let cleaned = row;
    if (cleaned.startsWith('#EXTINF:')) {
      const commaIdx = cleaned.indexOf(',');
      if (commaIdx === -1) continue;
      cleaned = cleaned.slice(commaIdx + 1).trim();
    } else if (cleaned.startsWith('#')) {
      continue;
    }
    cleaned = cleaned.replace(/^\d+[\s.)_-]+/, '').trim();
    if (!cleaned) continue;
    const parts = cleaned.split(/\s[-–—]\s/);
    if (parts.length >= 2) {
      out.push({ artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() });
    } else {
      out.push({ artist: 'External Sync', title: cleaned });
    }
  }
  return out.slice(0, 40);
}

const STUDIO_LRC_LIBRARY: Record<string, string> = {
  'solstice drift': `[00:00.00] Tape heads engaged · 24-bit / 96 kHz master
[00:06.00] Amber light breaks across the brushed aluminum console
[00:14.00] Low harmonic tides hold steady in the quiet room
[00:24.00] Every transient hangs suspended before the solstice turns
[00:36.00] Drifting past the meridian where analog meets silence
[00:48.00] Warm glass resonance rings through the midnight monitors
[01:02.00] Hold the clock steady, let the stereo image widen
[01:18.00] No compression, no ceiling, only air and iron oxide`,

  'warm meridian': `[00:00.00] Reference pulse locked · FLAC 24/96
[00:07.00] Across the southern line the winter static fades
[00:16.00] Soft Rhodes harmonics trace a copper horizon
[00:28.00] Footsteps in an empty studio, reel turning slow
[00:40.00] We measure distance by the decay of a single chord`,

  'chrome nocturne': `[00:00.00] Master clock 192 kHz · ALAC Bit-Perfect
[00:05.00] Reflections move across obsidian glass at 2:00 AM
[00:14.00] Cold steel arpeggios cut cleanly through the fog
[00:25.00] Signal orange flickers on the recessed OLED meter
[00:38.00] Driving down wet concrete with zero noise floor
[00:52.00] Nocturne in chrome and sub-bass gravity`,

  'velvet static': `[00:00.00] Direct Stream Digital · DSD64 1-Bit / 2.8 MHz
[00:08.00] Fine grain snow settles on the acoustic diffuser
[00:18.00] A cello bow draws velvet across a midnight wire
[00:30.00] Breathe in the room tone between each heartbeat
[00:44.00] Nothing is lost when the waveform stays whole`,

  'mineral echoes': `[00:00.00] Uncompressed PCM · WAV 24/96
[00:06.00] Stone towers stand silent inside the coastal mist
[00:16.00] Drops of rain echo against wet basalt walls
[00:28.00] Clean harmonics bloom and vanish in open water
[00:42.00] Stillness carved into ninety-six thousand slices per second`,

  'glass meridian': `[00:00.00] Prism master · FLAC 24/88.2
[00:07.00] White light splits clean through optical quartz
[00:17.00] Orange beam cuts the dark table in two
[00:29.00] Every overtone crystal clear on planar drivers
[00:44.00] Follow the refraction all the way to dawn`,

  'tape study no. 4': `[00:00.00] Quarter-inch reel · AIFF 24/96
[00:06.00] Capstan spins up, subtle hiss warms the floor
[00:16.00] Four chords looped in Tokyo midnight rain
[00:28.00] Magnetic dust remembers every quiet room we left`,
};

export function getFallbackLrcForTrack(title: string, artist: string, durationSec = 220): string {
  const key = title.trim().toLowerCase();
  if (STUDIO_LRC_LIBRARY[key]) return STUDIO_LRC_LIBRARY[key];
  const step = Math.max(8, Math.floor(Math.min(durationSec, 180) / 8));
  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `[${m}:${s}.00]`;
  };
  return [
    `${fmt(0)} ${title} — ${artist}`,
    `${fmt(step)} Bit-perfect master locked · KOVA synced lyrics preview`,
    `${fmt(step * 2)} Listening in studio reference clarity`,
    `${fmt(step * 3)} Dynamics expanding across the stereo soundstage`,
    `${fmt(step * 4)} Paste any .LRC file in the Lyrics Drawer to customize timing`,
    `${fmt(step * 5)} Every detail preserved from first transient to final decay`,
  ].join('\n');
}
