import type { AudioAddonServer, AudioSourceConfig, AudioSourceId, AudioSourcesState } from './types';

export const STORAGE_SOURCES_KEY = 'kova_audio_sources_v1';

export const DEFAULT_AUDIO_SOURCES: AudioSourceConfig[] = [
  {
    id: 'jiosaavn',
    name: 'JioSaavn HD',
    subtitle: '320kbps AAC · Primary Studio Match · Verified Full Length',
    badge: '320K AAC',
    enabled: true,
  },
  {
    id: 'saavn_mirror',
    name: 'Saavn Edge Mirror',
    subtitle: '320kbps AAC · Alternate Studio Index · Great when primary mismatches',
    badge: 'ALT 320K',
    enabled: true,
  },
  {
    id: 'audius',
    name: 'Audius Open',
    subtitle: 'Open MP3 Stream · Verified Artist First, Safe Full-Length Fallback',
    badge: 'OPEN MP3',
    enabled: true,
  },
  {
    id: 'archive_org',
    name: 'Archive.org Open',
    subtitle: 'Full-Length MP3 / M4A · Public Internet Archive Audio · CORS Ready',
    badge: 'ARCHIVE MP3',
    enabled: true,
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud Open',
    subtitle: 'Unencrypted HLS / MP3 Only · No DRM or 30s Previews · Best on Android',
    badge: 'HLS / MP3',
    enabled: true,
  },
  {
    id: 'invidious',
    name: 'Invidious Direct',
    subtitle: 'Direct M4A / Opus Full Audio · Independent Open Instances',
    badge: 'M4A DIRECT',
    enabled: true,
  },
  {
    id: 'piped',
    name: 'Piped Audio',
    subtitle: 'Opus & M4A · Direct Full Audio Streams · DSP Ready',
    badge: 'DIRECT OPUS',
    enabled: true,
  },
  {
    id: 'jamendo',
    name: 'Jamendo Open Web',
    subtitle: 'Full-Length Open Catalog · MP3 & FLAC Independent Streams',
    badge: 'OPEN WEB',
    enabled: true,
  },
  {
    id: 'youtube_music',
    name: 'YouTube Music',
    subtitle: 'Full Catalogue · Multi-Candidate Official Audio & Lyrics Fallback',
    badge: 'FULL CATALOG',
    enabled: true,
  },
];

export function buildPreferredSourceOrder(
  state: AudioSourcesState,
  preferredId: AudioSourceId,
): AudioSourceId[] {
  const rest = state.sources
    .filter((s) => s.enabled && s.id !== preferredId)
    .map((s) => s.id);
  return [preferredId, ...rest];
}

export function getDefaultSourcesState(): AudioSourcesState {
  return {
    sources: DEFAULT_AUDIO_SOURCES.map((s) => ({ ...s })),
    addons: [],
  };
}

export function sanitizeAddonUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 400) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function normalizeSourcesState(input: Partial<AudioSourcesState> | null | undefined): AudioSourcesState {
  const defaults = getDefaultSourcesState();
  if (!input || !Array.isArray(input.sources)) {
    return defaults;
  }

  const byId = new Map<AudioSourceId, AudioSourceConfig>(defaults.sources.map((s) => [s.id, { ...s }]));
  const ordered: AudioSourceConfig[] = [];
  const seen = new Set<AudioSourceId>();

  for (const item of input.sources) {
    if (!item || typeof item.id !== 'string') continue;
    const def = byId.get(item.id as AudioSourceId);
    if (!def || seen.has(def.id)) continue;
    seen.add(def.id);
    ordered.push({
      ...def,
      enabled: Boolean(item.enabled),
    });
  }

  for (const def of defaults.sources) {
    if (!seen.has(def.id)) {
      ordered.push({ ...def });
    }
  }

  const normalizedSources = ordered.map((s) => ({ ...s, alwaysOn: false }));

  const addons: AudioAddonServer[] = [];
  if (Array.isArray(input.addons)) {
    for (const rawAddon of input.addons) {
      if (!rawAddon || typeof rawAddon.url !== 'string') continue;
      const cleanUrl = sanitizeAddonUrl(rawAddon.url);
      if (!cleanUrl) continue;
      const name = String(rawAddon.name || '').trim().slice(0, 60) || new URL(cleanUrl).hostname;
      addons.push({
        id: String(rawAddon.id || `addon-${addons.length + 1}`),
        name,
        url: cleanUrl,
        enabled: rawAddon.enabled !== false,
      });
      if (addons.length >= 6) break;
    }
  }

  return { sources: normalizedSources, addons };
}

export function toggleSourceEnabled(state: AudioSourcesState, id: AudioSourceId): AudioSourcesState {
  return {
    ...state,
    sources: state.sources.map((s) => {
      if (s.id !== id) return s;
      return { ...s, enabled: !s.enabled };
    }),
  };
}

export function moveSourcePriority(
  state: AudioSourcesState,
  id: AudioSourceId,
  direction: 'up' | 'down',
): AudioSourcesState {
  const idx = state.sources.findIndex((s) => s.id === id);
  if (idx === -1) return state;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= state.sources.length) return state;
  const next = [...state.sources];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return { ...state, sources: next };
}

export function addAddonServer(
  state: AudioSourcesState,
  name: string,
  rawUrl: string,
): { state: AudioSourcesState; error: string | null } {
  const cleanUrl = sanitizeAddonUrl(rawUrl);
  if (!cleanUrl) {
    return {
      state,
      error: 'Enter a valid public HTTPS addon server URL (e.g. https://music-addon.example.com/resolve).',
    };
  }
  if (state.addons.some((a) => a.url === cleanUrl)) {
    return { state, error: 'That addon server is already configured.' };
  }
  if (state.addons.length >= 6) {
    return { state, error: 'Up to 6 custom addon servers are supported.' };
  }
  const parsed = new URL(cleanUrl);
  const label = name.trim().slice(0, 60) || parsed.hostname.replace(/^www\./, '');
  const nextAddon: AudioAddonServer = {
    id: `addon-${Date.now().toString(36)}`,
    name: label,
    url: cleanUrl,
    enabled: true,
  };
  return {
    state: { ...state, addons: [...state.addons, nextAddon] },
    error: null,
  };
}

export function removeAddonServer(state: AudioSourcesState, addonId: string): AudioSourcesState {
  return {
    ...state,
    addons: state.addons.filter((a) => a.id !== addonId),
  };
}

export function toggleAddonEnabled(state: AudioSourcesState, addonId: string): AudioSourcesState {
  return {
    ...state,
    addons: state.addons.map((a) => (a.id === addonId ? { ...a, enabled: !a.enabled } : a)),
  };
}

export function serializeSourcesQueryParams(state: AudioSourcesState): string {
  const enabledOrder = state.sources.filter((s) => s.enabled).map((s) => s.id);
  const enabledAddons = state.addons.filter((a) => a.enabled).map((a) => a.url);
  const params = new URLSearchParams();
  if (enabledOrder.length > 0) params.set('order', enabledOrder.join(','));
  if (enabledAddons.length > 0) params.set('addons', enabledAddons.join(','));
  return params.toString();
}

/**
 * Verifies whether a candidate audio duration represents a FULL song and NOT a 30s/45s preview or YouTube Short.
 */
export function isFullLengthDuration(actualSec: number | null | undefined, expectedSec?: number | null): boolean {
  if (!actualSec || !Number.isFinite(actualSec)) return false;
  if (actualSec < 65 || actualSec > 960) return false;
  if (expectedSec && Number.isFinite(expectedSec) && expectedSec >= 90) {
    const minAcceptable = Math.max(65, Math.round(expectedSec * 0.65));
    if (actualSec < minAcceptable) return false;
  }
  return true;
}

/**
 * Verifies whether an HTTP Content-Length / total byte count is large enough to be a full song rather than a 30s preview.
 * A 30s MP3/AAC preview at 128kbps is ~480 KB; full songs (>=75s at >=96kbps) are >= 720 KB.
 */
export function isFullLengthByteSize(totalBytes: number | null | undefined): boolean {
  if (totalBytes === null || totalBytes === undefined || !Number.isFinite(totalBytes)) return true;
  return totalBytes >= 650_000;
}

const PREVIEW_ONLY_URL_PATTERNS = [
  'p.scdn.co/mp3-preview',
  'cdnt-preview.dzcdn.net',
  'cdns-preview',
  'dzcdn.net/media',
  'audio-ssl.itunes.apple.com',
  'cf-preview-media.sndcdn.com',
  '/mp3-preview/',
  'audiopreview',
];

/**
 * Detects known 30-second preview clip URLs (Spotify, Deezer, iTunes, etc.)
 * so they are never saved to widget snapshots, direct URL caches, or played as full songs.
 */
export function isKnownPreviewClipUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return PREVIEW_ONLY_URL_PATTERNS.some((pat) => lower.includes(pat));
}
