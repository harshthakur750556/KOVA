/**
 * Power-saving preferences (Settings → Performance).
 *
 * Mirrors the shape of Telegram's "Power saving" sheet: a few presets, plus
 * individual switches for each expensive effect. Everything resolves to CSS
 * attributes on <html> so a toggle takes effect on the next frame without a
 * re-render of the whole app.
 */

export type PerfPreset = 'auto' | 'on' | 'off' | 'custom';

export interface PerfFlags {
  /** Collapse transitions/keyframes and Motion animations. */
  reduceMotion: boolean;
  /** Allow backdrop-filter glass planes. */
  blur: boolean;
  /** Seasonal WebGL scene, aurora gradients, drifting crystals. */
  backgroundFx: boolean;
  /** Canvas spectrum/waveform meters. */
  visualizers: boolean;
  /** Glow + drop shadows (focus rings are always kept). */
  shadows: boolean;
  /** Cap decorative canvases at 30fps instead of 60. */
  capFps: boolean;
}

export interface PerfSettings extends PerfFlags {
  preset: PerfPreset;
}

export const PERF_SETTINGS_KEY = 'kova_perf_settings_v1';

/** Everything on: the app at full fidelity. */
export const RICH_FLAGS: PerfFlags = {
  reduceMotion: false,
  blur: true,
  backgroundFx: true,
  visualizers: true,
  shadows: true,
  capFps: false,
};

/** Everything off: spreadsheet mode. */
export const SAVER_FLAGS: PerfFlags = {
  reduceMotion: true,
  blur: false,
  backgroundFx: false,
  visualizers: false,
  shadows: false,
  capFps: true,
};

/** Middle ground used by the automatic profile on mid-range devices. */
export const BALANCED_FLAGS: PerfFlags = {
  reduceMotion: false,
  blur: true,
  backgroundFx: true,
  visualizers: true,
  shadows: true,
  capFps: true,
};

export const DEFAULT_SETTINGS: PerfSettings = { preset: 'auto', ...RICH_FLAGS };

const FLAG_KEYS: Array<keyof PerfFlags> = [
  'reduceMotion',
  'blur',
  'backgroundFx',
  'visualizers',
  'shadows',
  'capFps',
];

export function flagsForPreset(preset: Exclude<PerfPreset, 'custom'>, tier: 'low' | 'mid' | 'high'): PerfFlags {
  if (preset === 'on') return { ...SAVER_FLAGS };
  if (preset === 'off') return { ...RICH_FLAGS };
  // auto
  if (typeof window !== 'undefined') {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) return { ...SAVER_FLAGS, visualizers: true };
  }
  if (tier === 'low') return { ...SAVER_FLAGS };
  if (tier === 'mid') return { ...BALANCED_FLAGS };
  return { ...RICH_FLAGS };
}

/** The effective switches for the current preset + device tier. */
export function resolveFlags(settings: PerfSettings, tier: 'low' | 'mid' | 'high'): PerfFlags {
  if (settings.preset === 'custom') {
    return {
      reduceMotion: settings.reduceMotion,
      blur: settings.blur,
      backgroundFx: settings.backgroundFx,
      visualizers: settings.visualizers,
      shadows: settings.shadows,
      capFps: settings.capFps,
    };
  }
  return flagsForPreset(settings.preset, tier);
}

export function readSettings(): PerfSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(PERF_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PerfSettings>;
    const preset: PerfPreset =
      parsed.preset === 'on' || parsed.preset === 'off' || parsed.preset === 'custom' || parsed.preset === 'auto'
        ? parsed.preset
        : 'auto';
    const merged: PerfSettings = { ...DEFAULT_SETTINGS, ...parsed, preset };
    for (const key of FLAG_KEYS) merged[key] = Boolean(merged[key]);
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(settings: PerfSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PERF_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode / quota — settings simply do not persist */
  }
}

/** Push the resolved switches onto <html> so CSS and canvases can read them. */
export function applyFlagsToDocument(flags: PerfFlags): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.setAttribute('data-kova-motion', flags.reduceMotion ? 'reduced' : 'full');
  el.setAttribute('data-kova-blur', flags.blur ? 'on' : 'off');
  el.setAttribute('data-kova-bgfx', flags.backgroundFx ? 'on' : 'off');
  el.setAttribute('data-kova-vis', flags.visualizers ? 'on' : 'off');
  el.setAttribute('data-kova-shadow', flags.shadows ? 'on' : 'off');
  el.setAttribute('data-kova-fps', flags.capFps ? 'cap' : 'full');
}

/**
 * Pre-paint bootstrap: reads the saved preset, resolves it against the device
 * profile and writes the attributes before the first frame is painted.
 */
export const PERF_BOOTSTRAP_SCRIPT = `(function(){try{
var d=document.documentElement;
var n=navigator||{},c=n.connection||{},m=n.deviceMemory||4,h=n.hardwareConcurrency||4,s=0;
if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){s+=99}
if(c.saveData||c.effectiveType==='slow-2g'||c.effectiveType==='2g'){s+=3}
if(m<=2){s+=3}else if(m<=4){s+=2}else if(m<=8){s+=1}
if(h<=2){s+=3}else if(h<=4){s+=2}else if(h<=6){s+=1}
if(window.innerWidth<=480){s+=1}
var tier=s>=4?'low':(s>=2?'mid':'high');
d.setAttribute('data-kova-perf',tier);
var preset='auto',f={reduceMotion:s>=99,blur:true,backgroundFx:true,visualizers:true,shadows:true,capFps:false};
if(tier==='low'){f={reduceMotion:true,blur:false,backgroundFx:false,visualizers:false,shadows:false,capFps:true}}
else if(tier==='mid'){f.capFps=true}
try{
  var raw=localStorage.getItem('${PERF_SETTINGS_KEY}');
  if(raw){var st=JSON.parse(raw);preset=st.preset||'auto';
    if(preset==='custom'){f={reduceMotion:!!st.reduceMotion,blur:!!st.blur,backgroundFx:!!st.backgroundFx,visualizers:!!st.visualizers,shadows:!!st.shadows,capFps:!!st.capFps}}
    else if(preset==='on'){f={reduceMotion:true,blur:false,backgroundFx:false,visualizers:false,shadows:false,capFps:true}}
    else if(preset==='off'){f={reduceMotion:false,blur:true,backgroundFx:true,visualizers:true,shadows:true,capFps:false}}
  }
}catch(e){}
d.setAttribute('data-kova-motion',f.reduceMotion?'reduced':'full');
d.setAttribute('data-kova-blur',f.blur?'on':'off');
d.setAttribute('data-kova-bgfx',f.backgroundFx?'on':'off');
d.setAttribute('data-kova-vis',f.visualizers?'on':'off');
d.setAttribute('data-kova-shadow',f.shadows?'on':'off');
d.setAttribute('data-kova-fps',f.capFps?'cap':'full');
}catch(e){}})();`;
