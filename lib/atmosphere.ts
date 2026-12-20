import type { MoodThemeId, SeasonId, SeasonMode, ThemeMode } from './types';

export interface MoodThemeDefinition {
  id: MoodThemeId;
  name: string;
  tagline: string;
  swatchHex: string;
  secondaryHex: string;
  dark: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    line: string;
    text: string;
    muted: string;
    signal: string;
    signalText: string;
    onSignal: string;
    glowA: string;
    glowB: string;
  };
  light: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    line: string;
    text: string;
    muted: string;
    signal: string;
    signalText: string;
    onSignal: string;
    glowA: string;
    glowB: string;
  };
}

export const MOOD_THEMES: MoodThemeDefinition[] = [
  {
    id: 'studio',
    name: 'Studio Original',
    tagline: 'Braun analog warmth & obsidian matte contrast',
    swatchHex: '#ff5a1f',
    secondaryHex: '#f59e0b',
    dark: {
      bg: '#08080b',
      surface: '#111116',
      surfaceAlt: '#1a1a22',
      line: '#282834',
      text: '#f4f3ee',
      muted: '#a2a09a',
      signal: '#ff5a1f',
      signalText: '#ff8152',
      onSignal: '#050505',
      glowA: 'rgba(255, 90, 31, 0.22)',
      glowB: 'rgba(99, 102, 241, 0.14)',
    },
    light: {
      bg: '#f6f7fb',
      surface: '#ffffff',
      surfaceAlt: '#eef1f7',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#111827',
      muted: '#5a6475',
      signal: '#e5531a',
      signalText: '#c2410c',
      onSignal: '#ffffff',
      glowA: 'rgba(229, 83, 26, 0.11)',
      glowB: 'rgba(251, 191, 36, 0.14)',
    },
  },
  {
    id: 'chill',
    name: 'Winter Glacial',
    tagline: 'Crisp arctic cyan & serene frosted studio clarity',
    swatchHex: '#38bdf8',
    secondaryHex: '#7dd3fc',
    dark: {
      bg: '#080c14',
      surface: '#101724',
      surfaceAlt: '#182234',
      line: 'rgba(255, 255, 255, 0.09)',
      text: '#f2f7fc',
      muted: '#9db1c7',
      signal: '#38bdf8',
      signalText: '#7dd3fc',
      onSignal: '#04101a',
      glowA: 'rgba(56, 189, 248, 0.20)',
      glowB: 'rgba(186, 230, 253, 0.12)',
    },
    light: {
      bg: '#f4f8fc',
      surface: '#ffffff',
      surfaceAlt: '#eaf2fa',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#0f172a',
      muted: '#4b5e73',
      signal: '#0284c7',
      signalText: '#0369a1',
      onSignal: '#ffffff',
      glowA: 'rgba(2, 132, 199, 0.10)',
      glowB: 'rgba(125, 211, 252, 0.18)',
    },
  },
  {
    id: 'focus',
    name: 'Spring Botanical',
    tagline: 'Mineral sage & fresh morning studio clarity',
    swatchHex: '#10b981',
    secondaryHex: '#34d399',
    dark: {
      bg: '#080d0b',
      surface: '#101915',
      surfaceAlt: '#17251f',
      line: 'rgba(255, 255, 255, 0.09)',
      text: '#f2f8f5',
      muted: '#9ab3a6',
      signal: '#10b981',
      signalText: '#34d399',
      onSignal: '#04120c',
      glowA: 'rgba(16, 185, 129, 0.18)',
      glowB: 'rgba(244, 114, 182, 0.10)',
    },
    light: {
      bg: '#f4faf7',
      surface: '#ffffff',
      surfaceAlt: '#e8f4ee',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#101c16',
      muted: '#486054',
      signal: '#059669',
      signalText: '#047857',
      onSignal: '#ffffff',
      glowA: 'rgba(5, 150, 105, 0.10)',
      glowB: 'rgba(110, 231, 183, 0.16)',
    },
  },
  {
    id: 'energetic',
    name: 'High Voltage',
    tagline: 'Crisp ruby pulse & adrenaline stage sheen',
    swatchHex: '#f43f5e',
    secondaryHex: '#fb7185',
    dark: {
      bg: '#0e090c',
      surface: '#181015',
      surfaceAlt: '#24171f',
      line: 'rgba(255, 255, 255, 0.09)',
      text: '#faf3f5',
      muted: '#b39ca5',
      signal: '#fb7185',
      signalText: '#fda4af',
      onSignal: '#16050a',
      glowA: 'rgba(244, 63, 94, 0.20)',
      glowB: 'rgba(251, 146, 60, 0.13)',
    },
    light: {
      bg: '#fcf5f7',
      surface: '#ffffff',
      surfaceAlt: '#f7eaee',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#1a1014',
      muted: '#5e4951',
      signal: '#e11d48',
      signalText: '#be123c',
      onSignal: '#ffffff',
      glowA: 'rgba(225, 29, 72, 0.10)',
      glowB: 'rgba(253, 164, 175, 0.16)',
    },
  },
  {
    id: 'melancholy',
    name: 'Rainy Dusk',
    tagline: 'Velvet indigo acoustics & late-night haze',
    swatchHex: '#6366f1',
    secondaryHex: '#a5b4fc',
    dark: {
      bg: '#090914',
      surface: '#121221',
      surfaceAlt: '#1b1b30',
      line: 'rgba(255, 255, 255, 0.09)',
      text: '#f3f3fb',
      muted: '#a1a1bc',
      signal: '#818cf8',
      signalText: '#a5b4fc',
      onSignal: '#080816',
      glowA: 'rgba(129, 140, 248, 0.20)',
      glowB: 'rgba(192, 132, 252, 0.12)',
    },
    light: {
      bg: '#f5f6fc',
      surface: '#ffffff',
      surfaceAlt: '#eaecf8',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#131424',
      muted: '#4d506b',
      signal: '#4f46e5',
      signalText: '#4338ca',
      onSignal: '#ffffff',
      glowA: 'rgba(79, 70, 229, 0.10)',
      glowB: 'rgba(165, 180, 252, 0.16)',
    },
  },
  {
    id: 'euphoria',
    name: 'Golden Autumn',
    tagline: 'Sunlit amber prism & warm maple foliage glow',
    swatchHex: '#f59e0b',
    secondaryHex: '#ea580c',
    dark: {
      bg: '#0d0a07',
      surface: '#17120c',
      surfaceAlt: '#241c13',
      line: 'rgba(255, 255, 255, 0.09)',
      text: '#faf6ee',
      muted: '#b5a692',
      signal: '#f59e0b',
      signalText: '#fbbf24',
      onSignal: '#120b03',
      glowA: 'rgba(245, 158, 11, 0.20)',
      glowB: 'rgba(234, 88, 12, 0.13)',
    },
    light: {
      bg: '#fcf9f2',
      surface: '#ffffff',
      surfaceAlt: '#f6efe0',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#1a150c',
      muted: '#5d523f',
      signal: '#d97706',
      signalText: '#b45309',
      onSignal: '#ffffff',
      glowA: 'rgba(217, 119, 6, 0.11)',
      glowB: 'rgba(252, 211, 77, 0.16)',
    },
  },
];

export interface SeasonDefinition {
  id: SeasonId;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
}

export const SEASONS: SeasonDefinition[] = [
  {
    id: 'winter',
    label: 'Winter Frost',
    shortLabel: 'Winter',
    description: 'Realistic 3D crystalline snowfall, frost structures, and active snow piling physics on UI surfaces.',
    accentHex: '#38bdf8',
  },
  {
    id: 'spring',
    label: 'Spring Blossom',
    shortLabel: 'Spring',
    description: 'Drifting sakura petals across fresh glass surfaces and botanical card crests.',
    accentHex: '#f472b6',
  },
  {
    id: 'summer',
    label: 'Summer Solstice',
    shortLabel: 'Summer',
    description: 'Golden sunlit fireflies, prism rays, and warm solar horizon accents.',
    accentHex: '#f59e0b',
  },
  {
    id: 'autumn',
    label: 'Autumn Leaves',
    shortLabel: 'Autumn',
    description: 'Curved 3D maple & oak leaves tumbling in the breeze with amber canopy structures.',
    accentHex: '#ea580c',
  },
];

export const KOVA_THEME_STORAGE_KEY = 'kova_theme_v2';
export const KOVA_SEASON_STORAGE_KEY = 'kova_season_mode_v1';

export const VALID_MOOD_IDS = new Set<MoodThemeId>(MOOD_THEMES.map((m) => m.id));
export const VALID_SEASON_MODES = new Set<SeasonMode>([
  'auto',
  'winter',
  'spring',
  'summer',
  'autumn',
  'none',
]);

/**
 * Automatically maps calendar date to active seasonal aesthetic:
 * - Dec, Jan, Feb: 'winter'
 * - Mar – May: 'spring'
 * - Jun – Aug: 'summer'
 * - Sep – Nov: 'autumn'
 */
export function detectSeasonForDate(date: Date = new Date()): SeasonId {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  return 'autumn';
}

/**
 * Automatically chooses the cohesive mood palette for the active season.
 */
export function getAutoMoodForSeason(season: SeasonId | null): MoodThemeId {
  if (season === 'winter') return 'studio';
  if (season === 'spring') return 'focus';
  if (season === 'summer') return 'euphoria';
  if (season === 'autumn') return 'studio';
  return 'studio';
}

export function resolvePreferredSeasonMode(
  searchString?: string | null,
  storedMode?: string | null,
): SeasonMode {
  if (searchString) {
    try {
      const qs = searchString.startsWith('?') ? searchString.slice(1) : searchString;
      const param = new URLSearchParams(qs).get('season');
      if (param && VALID_SEASON_MODES.has(param as SeasonMode)) {
        return param as SeasonMode;
      }
    } catch {
      /* ignore */
    }
  }
  if (storedMode && VALID_SEASON_MODES.has(storedMode as SeasonMode)) {
    return storedMode as SeasonMode;
  }
  return 'auto';
}

export function resolveActiveSeason(mode: SeasonMode, date: Date = new Date()): SeasonId | null {
  if (mode === 'none') return null;
  if (mode === 'auto') return detectSeasonForDate(date);
  return mode;
}

export function getSeasonDisplayName(season: SeasonId | null): string {
  if (!season) return 'Minimal Studio';
  return SEASONS.find((s) => s.id === season)?.label || 'Minimal Studio';
}

export function getMoodTheme(id: MoodThemeId): MoodThemeDefinition {
  return MOOD_THEMES.find((m) => m.id === id) || MOOD_THEMES[0];
}

export function getMoodCssTokens(id: MoodThemeId, theme: ThemeMode): Record<string, string> {
  const def = getMoodTheme(id);
  const p = theme === 'dark' ? def.dark : def.light;
  const isDark = theme === 'dark';

  const darkGlassMap: Record<MoodThemeId, { glass: string; strong: string; panel: string; deck: string; border: string }> = {
    studio: {
      glass: 'rgba(20, 20, 26, 0.78)',
      strong: 'rgba(28, 28, 36, 0.90)',
      panel: 'rgba(13, 13, 18, 0.88)',
      deck: 'rgba(15, 15, 22, 0.92)',
      border: 'rgba(255, 255, 255, 0.09)',
    },
    chill: {
      glass: 'rgba(16, 23, 36, 0.78)',
      strong: 'rgba(22, 32, 49, 0.90)',
      panel: 'rgba(11, 16, 26, 0.88)',
      deck: 'rgba(12, 18, 29, 0.92)',
      border: 'rgba(186, 230, 253, 0.12)',
    },
    focus: {
      glass: 'rgba(16, 25, 21, 0.78)',
      strong: 'rgba(22, 36, 30, 0.90)',
      panel: 'rgba(11, 18, 15, 0.88)',
      deck: 'rgba(12, 20, 17, 0.92)',
      border: 'rgba(167, 243, 208, 0.11)',
    },
    energetic: {
      glass: 'rgba(24, 16, 21, 0.78)',
      strong: 'rgba(34, 22, 29, 0.90)',
      panel: 'rgba(16, 10, 14, 0.88)',
      deck: 'rgba(18, 12, 16, 0.92)',
      border: 'rgba(253, 164, 175, 0.11)',
    },
    melancholy: {
      glass: 'rgba(18, 18, 33, 0.78)',
      strong: 'rgba(26, 26, 46, 0.90)',
      panel: 'rgba(12, 12, 24, 0.88)',
      deck: 'rgba(14, 14, 28, 0.92)',
      border: 'rgba(199, 210, 254, 0.11)',
    },
    euphoria: {
      glass: 'rgba(23, 18, 12, 0.78)',
      strong: 'rgba(34, 26, 17, 0.90)',
      panel: 'rgba(15, 12, 8, 0.88)',
      deck: 'rgba(18, 14, 10, 0.92)',
      border: 'rgba(253, 230, 138, 0.12)',
    },
  };

  const glass = isDark
    ? darkGlassMap[def.id]
    : {
        glass: 'rgba(255, 255, 255, 0.82)',
        strong: 'rgba(255, 255, 255, 0.95)',
        panel: 'rgba(255, 255, 255, 0.88)',
        deck: 'rgba(255, 255, 255, 0.94)',
        border: 'rgba(15, 23, 42, 0.08)',
      };

  return {
    '--kova-bg': p.bg,
    '--kova-surface': p.surface,
    '--kova-surface-alt': p.surfaceAlt,
    '--kova-glass': glass.glass,
    '--kova-glass-strong': glass.strong,
    '--kova-glass-panel': glass.panel,
    '--kova-glass-deck': glass.deck,
    '--kova-glass-border': glass.border,
    '--kova-glass-border-hover': isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(15, 23, 42, 0.16)',
    '--kova-line': p.line,
    '--kova-text': p.text,
    '--kova-muted': p.muted,
    '--kova-signal': p.signal,
    '--kova-signal-text': p.signalText,
    '--kova-on-signal': p.onSignal,
    '--kova-glow-a': p.glowA,
    '--kova-glow-b': p.glowB,
  };
}

export function getSeasonalBackdropStyle(theme: ThemeMode, season: SeasonId | null): string {
  const mood = getAutoMoodForSeason(season);
  const def = getMoodTheme(mood);
  const p = theme === 'dark' ? def.dark : def.light;
  const veil =
    theme === 'dark'
      ? `linear-gradient(180deg, rgba(8,10,16,0.68), rgba(8,10,16,0.90))`
      : `linear-gradient(180deg, rgba(244,247,252,0.72), rgba(244,247,252,0.92))`;
  return `radial-gradient(circle at 16% 10%, ${p.glowA}, transparent 46%), radial-gradient(circle at 84% 86%, ${p.glowB}, transparent 48%), ${veil}`;
}

export function hasWinterSnow(season: SeasonId | null): boolean {
  return season === 'winter';
}
