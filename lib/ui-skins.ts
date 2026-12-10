/**
 * Interface skins.
 *
 * KOVA ships with its own identity ("Xeno"), and can be re-skinned to look like
 * the streaming services people already know. A skin is a token set plus a small
 * CSS layer (app/skins.css) that adjusts shape, depth and type — not a separate
 * layout, so every view keeps working and stays in sync.
 */

export type SkinId = 'xeno' | 'spotify' | 'ytmusic' | 'applemusic' | 'soundcloud' | 'tidal';

export type SkinMode = 'dark' | 'light';

export interface SkinDef {
  id: SkinId;
  name: string;
  blurb: string;
  /** Three colours used to draw the picker preview. */
  swatch: { bg: string; surface: string; accent: string };
  /** Skins that only exist in one mode force it, whatever the theme toggle says. */
  forceMode?: SkinMode;
  /** Preview hint for the picker card. */
  shape: 'glass' | 'pill' | 'square' | 'round' | 'sharp';
}

export const SKIN_STORAGE_KEY = 'kova_skin_v1';

export const SKINS: SkinDef[] = [
  {
    id: 'xeno',
    name: 'Xeno',
    blurb: 'KOVA’s own frosted glass, warm signal orange',
    swatch: { bg: '#090b12', surface: '#121520', accent: '#ff6b35' },
    shape: 'glass',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    blurb: 'Near-black, green accent, pill buttons',
    swatch: { bg: '#121212', surface: '#181818', accent: '#1ed760' },
    forceMode: 'dark',
    shape: 'pill',
  },
  {
    id: 'ytmusic',
    name: 'YouTube Music',
    blurb: 'Flat black, red accent, white play pills',
    swatch: { bg: '#030303', surface: '#212121', accent: '#ff0000' },
    forceMode: 'dark',
    shape: 'round',
  },
  {
    id: 'applemusic',
    name: 'Apple Music',
    blurb: 'Bright, soft depth, rounded red-pink accents',
    swatch: { bg: '#ffffff', surface: '#f5f5f7', accent: '#fa2d48' },
    forceMode: 'light',
    shape: 'round',
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    blurb: 'Light grey, orange waveform accents, tight corners',
    swatch: { bg: '#f2f2f2', surface: '#ffffff', accent: '#ff5500' },
    forceMode: 'light',
    shape: 'square',
  },
  {
    id: 'tidal',
    name: 'TIDAL',
    blurb: 'Monochrome, sharp edges, cyan highlights',
    swatch: { bg: '#000000', surface: '#111111', accent: '#00c8ff' },
    forceMode: 'dark',
    shape: 'sharp',
  },
];

const SKIN_IDS = new Set<string>(SKINS.map((s) => s.id));

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && SKIN_IDS.has(value);
}

export function getSkin(id: SkinId): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

export function readSkin(): SkinId {
  if (typeof window === 'undefined') return 'xeno';
  try {
    const raw = window.localStorage.getItem(SKIN_STORAGE_KEY);
    return isSkinId(raw) ? raw : 'xeno';
  } catch {
    return 'xeno';
  }
}

export function writeSkin(id: SkinId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SKIN_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

/**
 * Applies a skin to <html>: the attribute drives every CSS rule, and a skin with a
 * fixed mode also pins the light/dark class so JS branches agree with the palette.
 */
export function applySkin(id: SkinId): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.setAttribute('data-kova-skin', id);
  const forced = getSkin(id).forceMode;
  if (forced === 'dark') {
    el.classList.add('dark');
  } else if (forced === 'light') {
    el.classList.remove('dark');
  } else {
    // Leaving a fixed-mode skin: give the user their own light/dark choice back.
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem('kova_theme_v2');
    } catch {
      saved = null;
    }
    if (saved === 'dark') el.classList.add('dark');
    else el.classList.remove('dark');
  }
}

/** Pre-paint: avoid a flash of the previous skin on reload. */
export const SKIN_BOOTSTRAP_SCRIPT = `(function(){try{
var ids=['xeno','spotify','ytmusic','applemusic','soundcloud','tidal'];
var forced={spotify:'dark',ytmusic:'dark',tidal:'dark',applemusic:'light',soundcloud:'light'};
var s=null;try{s=localStorage.getItem('${SKIN_STORAGE_KEY}')}catch(e){}
if(ids.indexOf(s)<0)s='xeno';
var d=document.documentElement;
d.setAttribute('data-kova-skin',s);
var m=forced[s];
if(m==='dark')d.classList.add('dark');
else if(m==='light')d.classList.remove('dark');
}catch(e){}})();`;
