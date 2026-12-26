import { getMoodCssTokens } from './atmosphere';
import type { InterfaceSkinId, MoodThemeId, SeasonId, ThemeMode } from './types';

export type SkinCornerShape = 'rounded' | 'plush' | 'chamfered' | 'sharp';

export interface SkinModeTokens {
  bg: string;
  surface: string;
  surfaceAlt: string;
  glass: string;
  glassStrong: string;
  glassPanel: string;
  glassDeck: string;
  glassBorder: string;
  glassBorderHover: string;
  line: string;
  text: string;
  muted: string;
  signal: string;
  signalText: string;
  onSignal: string;
  glowA: string;
  glowB: string;
  disp: string;
}

export interface InterfaceSkinDefinition {
  id: InterfaceSkinId;
  name: string;
  subtitle: string;
  shapeLabel: string;
  shape: SkinCornerShape;
  radiusCard: string;
  radiusPanel: string;
  radiusControl: string;
  dark: SkinModeTokens;
  light: SkinModeTokens;
}

export const KOVA_SKIN_STORAGE_KEY = 'kova_ui_skin_v1';

export const INTERFACE_SKINS: InterfaceSkinDefinition[] = [
  {
    id: 'xeno',
    name: 'Xeno Studio',
    subtitle: 'Signature studio glass with seasonal harmony',
    shapeLabel: 'Rounded',
    shape: 'rounded',
    radiusCard: '1.15rem',
    radiusPanel: '1rem',
    radiusControl: '9999px',
    dark: {
      bg: '#0c0c0e',
      surface: '#151518',
      surfaceAlt: '#1c1c1f',
      glass: 'rgba(21, 21, 24, 0.92)',
      glassStrong: 'rgba(28, 28, 31, 0.97)',
      glassPanel: 'rgba(12, 12, 14, 0.96)',
      glassDeck: 'rgba(15, 15, 18, 0.97)',
      glassBorder: 'rgba(255, 255, 255, 0.08)',
      glassBorderHover: 'rgba(255, 255, 255, 0.16)',
      line: 'rgba(255, 255, 255, 0.08)',
      text: '#f5f5f7',
      muted: '#9a9aa2',
      signal: '#9b7bff',
      signalText: '#b79eff',
      onSignal: '#0c0c0e',
      glowA: 'rgba(155, 123, 255, 0.16)',
      glowB: 'rgba(155, 123, 255, 0.05)',
      disp: '#111114',
    },
    light: {
      bg: '#f6f7fb',
      surface: '#ffffff',
      surfaceAlt: '#eef1f7',
      glass: 'rgba(255, 255, 255, 0.84)',
      glassStrong: 'rgba(255, 255, 255, 0.96)',
      glassPanel: 'rgba(255, 255, 255, 0.90)',
      glassDeck: 'rgba(255, 255, 255, 0.94)',
      glassBorder: 'rgba(15, 23, 42, 0.08)',
      glassBorderHover: 'rgba(15, 23, 42, 0.16)',
      line: 'rgba(15, 23, 42, 0.08)',
      text: '#111827',
      muted: '#5a6475',
      signal: '#c9400e',
      signalText: '#a83308',
      onSignal: '#ffffff',
      glowA: 'rgba(229, 83, 26, 0.12)',
      glowB: 'rgba(56, 189, 248, 0.14)',
      disp: '#f1f4f9',
    },
  },
  {
    id: 'velvet_vinyl',
    name: 'Velvet Vinyl',
    subtitle: 'Plush analog warmth & espresso brass finish',
    shapeLabel: 'Plush',
    shape: 'plush',
    radiusCard: '1.85rem',
    radiusPanel: '1.25rem',
    radiusControl: '9999px',
    dark: {
      bg: '#120d0c',
      surface: '#1c1412',
      surfaceAlt: '#271c19',
      glass: 'rgba(32, 22, 19, 0.82)',
      glassStrong: 'rgba(43, 30, 26, 0.92)',
      glassPanel: 'rgba(24, 17, 15, 0.90)',
      glassDeck: 'rgba(26, 18, 16, 0.94)',
      glassBorder: 'rgba(245, 196, 146, 0.13)',
      glassBorderHover: 'rgba(245, 196, 146, 0.25)',
      line: 'rgba(245, 196, 146, 0.11)',
      text: '#fbf4ec',
      muted: '#c2aba0',
      signal: '#f59e0b',
      signalText: '#fbbf24',
      onSignal: '#160d05',
      glowA: 'rgba(245, 158, 11, 0.20)',
      glowB: 'rgba(234, 88, 12, 0.14)',
      disp: '#16100e',
    },
    light: {
      bg: '#faf5ef',
      surface: '#fffdf9',
      surfaceAlt: '#f2e8dc',
      glass: 'rgba(255, 252, 247, 0.85)',
      glassStrong: 'rgba(255, 253, 249, 0.96)',
      glassPanel: 'rgba(252, 247, 240, 0.92)',
      glassDeck: 'rgba(255, 252, 247, 0.95)',
      glassBorder: 'rgba(68, 42, 24, 0.10)',
      glassBorderHover: 'rgba(68, 42, 24, 0.20)',
      line: 'rgba(68, 42, 24, 0.09)',
      text: '#23160f',
      muted: '#6c564a',
      signal: '#b45309',
      signalText: '#92400e',
      onSignal: '#ffffff',
      glowA: 'rgba(180, 83, 9, 0.12)',
      glowB: 'rgba(245, 158, 11, 0.15)',
      disp: '#f4ebe0',
    },
  },
  {
    id: 'midnight_hifi',
    name: 'Midnight Hi-Fi',
    subtitle: 'Cobalt anodized aluminum & chamfered hardware',
    shapeLabel: 'Chamfered',
    shape: 'chamfered',
    radiusCard: '1rem',
    radiusPanel: '0.75rem',
    radiusControl: '0.65rem',
    dark: {
      bg: '#070b14',
      surface: '#0e1627',
      surfaceAlt: '#15223b',
      glass: 'rgba(14, 22, 39, 0.82)',
      glassStrong: 'rgba(20, 32, 56, 0.92)',
      glassPanel: 'rgba(10, 16, 29, 0.90)',
      glassDeck: 'rgba(11, 18, 33, 0.95)',
      glassBorder: 'rgba(96, 165, 250, 0.15)',
      glassBorderHover: 'rgba(96, 165, 250, 0.28)',
      line: 'rgba(148, 184, 255, 0.12)',
      text: '#eff6ff',
      muted: '#94abc9',
      signal: '#38bdf8',
      signalText: '#7dd3fc',
      onSignal: '#04121d',
      glowA: 'rgba(56, 189, 248, 0.20)',
      glowB: 'rgba(99, 102, 241, 0.16)',
      disp: '#0b1220',
    },
    light: {
      bg: '#f1f5fb',
      surface: '#ffffff',
      surfaceAlt: '#e4ecf7',
      glass: 'rgba(255, 255, 255, 0.84)',
      glassStrong: 'rgba(255, 255, 255, 0.96)',
      glassPanel: 'rgba(248, 251, 255, 0.92)',
      glassDeck: 'rgba(255, 255, 255, 0.96)',
      glassBorder: 'rgba(15, 36, 70, 0.10)',
      glassBorderHover: 'rgba(15, 36, 70, 0.20)',
      line: 'rgba(15, 36, 70, 0.09)',
      text: '#0c192c',
      muted: '#495d7a',
      signal: '#0369a1',
      signalText: '#075985',
      onSignal: '#ffffff',
      glowA: 'rgba(2, 132, 199, 0.12)',
      glowB: 'rgba(59, 130, 246, 0.14)',
      disp: '#e9f0fa',
    },
  },
  {
    id: 'kyoto_silk',
    name: 'Kyoto Mist',
    subtitle: 'Tranquil celadon paper & botanical jade glass',
    shapeLabel: 'Silk',
    shape: 'rounded',
    radiusCard: '1.55rem',
    radiusPanel: '1.05rem',
    radiusControl: '9999px',
    dark: {
      bg: '#08100e',
      surface: '#101d19',
      surfaceAlt: '#172a24',
      glass: 'rgba(16, 29, 25, 0.82)',
      glassStrong: 'rgba(22, 41, 35, 0.92)',
      glassPanel: 'rgba(11, 21, 18, 0.90)',
      glassDeck: 'rgba(13, 24, 21, 0.95)',
      glassBorder: 'rgba(110, 231, 183, 0.13)',
      glassBorderHover: 'rgba(110, 231, 183, 0.26)',
      line: 'rgba(167, 243, 208, 0.11)',
      text: '#eef8f4',
      muted: '#98b7ab',
      signal: '#2dd4bf',
      signalText: '#5eead4',
      onSignal: '#041613',
      glowA: 'rgba(45, 212, 191, 0.18)',
      glowB: 'rgba(16, 185, 129, 0.14)',
      disp: '#0d1714',
    },
    light: {
      bg: '#f2f7f4',
      surface: '#fcfefd',
      surfaceAlt: '#e4efe9',
      glass: 'rgba(252, 254, 253, 0.85)',
      glassStrong: 'rgba(255, 255, 255, 0.96)',
      glassPanel: 'rgba(247, 251, 249, 0.92)',
      glassDeck: 'rgba(255, 255, 255, 0.95)',
      glassBorder: 'rgba(15, 45, 34, 0.09)',
      glassBorderHover: 'rgba(15, 45, 34, 0.18)',
      line: 'rgba(15, 45, 34, 0.08)',
      text: '#11221b',
      muted: '#486257',
      signal: '#0f766e',
      signalText: '#115e59',
      onSignal: '#ffffff',
      glowA: 'rgba(13, 148, 136, 0.11)',
      glowB: 'rgba(16, 185, 129, 0.14)',
      disp: '#eaf3ee',
    },
  },
  {
    id: 'swiss_monolith',
    name: 'Swiss Monolith',
    subtitle: 'Architectural grid with crisp precision edges',
    shapeLabel: 'Architectural',
    shape: 'sharp',
    radiusCard: '0.5rem',
    radiusPanel: '0.375rem',
    radiusControl: '0.25rem',
    dark: {
      bg: '#09090b',
      surface: '#131317',
      surfaceAlt: '#1c1c22',
      glass: 'rgba(19, 19, 23, 0.86)',
      glassStrong: 'rgba(27, 27, 33, 0.95)',
      glassPanel: 'rgba(14, 14, 18, 0.93)',
      glassDeck: 'rgba(16, 16, 20, 0.96)',
      glassBorder: 'rgba(255, 255, 255, 0.12)',
      glassBorderHover: 'rgba(255, 255, 255, 0.25)',
      line: 'rgba(255, 255, 255, 0.11)',
      text: '#fafafa',
      muted: '#a1a1aa',
      signal: '#ff526f',
      signalText: '#ff8da1',
      onSignal: '#0a0a0c',
      glowA: 'rgba(255, 82, 111, 0.16)',
      glowB: 'rgba(161, 161, 170, 0.10)',
      disp: '#101014',
    },
    light: {
      bg: '#f4f4f5',
      surface: '#ffffff',
      surfaceAlt: '#e4e4e7',
      glass: 'rgba(255, 255, 255, 0.90)',
      glassStrong: 'rgba(255, 255, 255, 0.98)',
      glassPanel: 'rgba(250, 250, 250, 0.94)',
      glassDeck: 'rgba(255, 255, 255, 0.97)',
      glassBorder: 'rgba(9, 9, 11, 0.12)',
      glassBorderHover: 'rgba(9, 9, 11, 0.24)',
      line: 'rgba(9, 9, 11, 0.10)',
      text: '#09090b',
      muted: '#52525b',
      signal: '#be123c',
      signalText: '#9f1239',
      onSignal: '#ffffff',
      glowA: 'rgba(190, 18, 60, 0.09)',
      glowB: 'rgba(82, 82, 91, 0.10)',
      disp: '#ececef',
    },
  },
  {
    id: 'nocturne_prism',
    name: 'Nocturne Prism',
    subtitle: 'Smoked amethyst glass & iridescent dusk highlights',
    shapeLabel: 'Prism',
    shape: 'chamfered',
    radiusCard: '1.15rem',
    radiusPanel: '0.85rem',
    radiusControl: '0.75rem',
    dark: {
      bg: '#0c0814',
      surface: '#161024',
      surfaceAlt: '#211836',
      glass: 'rgba(22, 16, 36, 0.82)',
      glassStrong: 'rgba(32, 23, 52, 0.92)',
      glassPanel: 'rgba(16, 11, 27, 0.90)',
      glassDeck: 'rgba(18, 13, 30, 0.95)',
      glassBorder: 'rgba(196, 181, 253, 0.14)',
      glassBorderHover: 'rgba(196, 181, 253, 0.28)',
      line: 'rgba(196, 181, 253, 0.12)',
      text: '#f5f3ff',
      muted: '#b5a8d4',
      signal: '#a78bfa',
      signalText: '#c4b5fd',
      onSignal: '#0c0618',
      glowA: 'rgba(167, 139, 250, 0.22)',
      glowB: 'rgba(244, 114, 182, 0.15)',
      disp: '#110c1c',
    },
    light: {
      bg: '#f7f5fc',
      surface: '#ffffff',
      surfaceAlt: '#ede8f8',
      glass: 'rgba(255, 255, 255, 0.86)',
      glassStrong: 'rgba(255, 255, 255, 0.97)',
      glassPanel: 'rgba(250, 248, 255, 0.92)',
      glassDeck: 'rgba(255, 255, 255, 0.96)',
      glassBorder: 'rgba(49, 27, 94, 0.10)',
      glassBorderHover: 'rgba(49, 27, 94, 0.20)',
      line: 'rgba(49, 27, 94, 0.09)',
      text: '#1b1130',
      muted: '#594b78',
      signal: '#6d28d9',
      signalText: '#5b21b6',
      onSignal: '#ffffff',
      glowA: 'rgba(109, 40, 217, 0.11)',
      glowB: 'rgba(236, 72, 153, 0.12)',
      disp: '#efeaf9',
    },
  },
];

export const VALID_SKIN_IDS = new Set<InterfaceSkinId>(INTERFACE_SKINS.map((s) => s.id));

export function resolveInterfaceSkinId(raw?: string | null): InterfaceSkinId {
  if (raw && VALID_SKIN_IDS.has(raw as InterfaceSkinId)) {
    return raw as InterfaceSkinId;
  }
  return 'xeno';
}

export function getInterfaceSkinDefinition(id: InterfaceSkinId): InterfaceSkinDefinition {
  return INTERFACE_SKINS.find((s) => s.id === id) || INTERFACE_SKINS[0];
}

export function getInterfaceSkinCssTokens(params: {
  skinId: InterfaceSkinId;
  theme: ThemeMode;
  moodTheme: MoodThemeId;
  activeSeason: SeasonId | null;
}): Record<string, string> {
  const skin = getInterfaceSkinDefinition(params.skinId);
  const p = params.theme === 'dark' ? skin.dark : skin.light;

  const baseTokens: Record<string, string> =
    params.skinId === 'xeno' && params.activeSeason !== null && params.theme === 'light'
      ? {
          ...getMoodCssTokens(params.moodTheme, params.theme),
          '--kova-disp': p.disp,
        }
      : {
          '--kova-bg': p.bg,
          '--kova-surface': p.surface,
          '--kova-surface-alt': p.surfaceAlt,
          '--kova-glass': p.glass,
          '--kova-glass-strong': p.glassStrong,
          '--kova-glass-panel': p.glassPanel,
          '--kova-glass-deck': p.glassDeck,
          '--kova-glass-border': p.glassBorder,
          '--kova-glass-border-hover': p.glassBorderHover,
          '--kova-line': p.line,
          '--kova-text': p.text,
          '--kova-muted': p.muted,
          '--kova-signal': p.signal,
          '--kova-signal-text': p.signalText,
          '--kova-on-signal': p.onSignal,
          '--kova-glow-a': p.glowA,
          '--kova-glow-b': p.glowB,
          '--kova-disp': p.disp,
        };

  return {
    ...baseTokens,
    '--kova-radius-card': skin.radiusCard,
    '--kova-radius-panel': skin.radiusPanel,
    '--kova-radius-control': skin.radiusControl,
  };
}

export function applyInterfaceAppearanceToDocument(params: {
  skinId: InterfaceSkinId;
  theme: ThemeMode;
  moodTheme: MoodThemeId;
  activeSeason: SeasonId | null;
}): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', params.theme === 'dark');
  root.setAttribute('data-skin', params.skinId);
  root.setAttribute('data-mood', params.moodTheme);
  root.setAttribute('data-season', params.activeSeason ?? 'none');
  const tokens = getInterfaceSkinCssTokens(params);
  for (const [k, v] of Object.entries(tokens)) {
    root.style.setProperty(k, v);
  }
}

export function getSkinBackdropStyle(skinId: InterfaceSkinId, theme: ThemeMode): string {
  const skin = getInterfaceSkinDefinition(skinId);
  const p = theme === 'dark' ? skin.dark : skin.light;
  const veil =
    theme === 'dark'
      ? `linear-gradient(180deg, rgba(6, 7, 11, 0.58), rgba(6, 7, 11, 0.88))`
      : `linear-gradient(180deg, rgba(255, 255, 255, 0.62), rgba(248, 250, 252, 0.88))`;
  return `radial-gradient(circle at 14% 12%, ${p.glowA}, transparent 48%), radial-gradient(circle at 86% 84%, ${p.glowB}, transparent 50%), ${veil}`;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getHexContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function verifySkinContrastPass(): {
  ok: boolean;
  failures: string[];
} {
  const failures: string[] = [];
  for (const skin of INTERFACE_SKINS) {
    for (const mode of ['dark', 'light'] as const) {
      const p = skin[mode];
      const bodyRatio = getHexContrastRatio(p.text, p.surface);
      const mutedRatio = getHexContrastRatio(p.muted, p.surface);
      const signalTextRatio = getHexContrastRatio(p.signalText, p.surface);
      const buttonRatio = getHexContrastRatio(p.onSignal, p.signal);
      if (bodyRatio < 10) {
        failures.push(`${skin.id} (${mode}) text/surface contrast ${bodyRatio.toFixed(2)} below 10`);
      }
      if (mutedRatio < 4.5) {
        failures.push(`${skin.id} (${mode}) muted/surface contrast ${mutedRatio.toFixed(2)} below 4.5`);
      }
      if (signalTextRatio < 4.5) {
        failures.push(`${skin.id} (${mode}) signalText/surface contrast ${signalTextRatio.toFixed(2)} below 4.5`);
      }
      if (buttonRatio < 4.5) {
        failures.push(`${skin.id} (${mode}) onSignal/signal contrast ${buttonRatio.toFixed(2)} below 4.5`);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}
