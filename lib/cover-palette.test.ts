import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdaptiveBackdropTheme,
  getSamplableImageUrl,
  pickVibrantDominantRgb,
  rgbToHsl,
} from './cover-palette';

describe('cover-palette', () => {
  it('picks vibrant crimson dominant color over dark/neutral pixels', () => {
    // 12 pixels: 4 near-black, 4 bright crimson, 4 mid-white
    const pixels = new Uint8ClampedArray([
      8, 8, 10, 255,
      10, 10, 12, 255,
      5, 5, 5, 255,
      12, 12, 12, 255,
      198, 28, 42, 255,
      204, 32, 46, 255,
      190, 24, 38, 255,
      210, 36, 50, 255,
      248, 248, 248, 255,
      250, 250, 250, 255,
      252, 252, 252, 255,
      246, 246, 246, 255,
    ]);

    const rgb = pickVibrantDominantRgb(pixels);
    assert.ok(rgb.r > 170, `expected strong red channel, got ${rgb.r}`);
    assert.ok(rgb.g < 60, `expected low green channel, got ${rgb.g}`);
  });

  it('builds deep tinted backdrop in dark mode and airy light wash in light mode', () => {
    const crimson = { r: 200, g: 30, b: 44 };
    const darkPalette = buildAdaptiveBackdropTheme(crimson, 'dark');
    const lightPalette = buildAdaptiveBackdropTheme(crimson, 'light');

    assert.equal(darkPalette.isDark, true);
    assert.equal(lightPalette.isDark, false);
    assert.equal(darkPalette.artistMeltEnd, '#090b12');
    assert.equal(lightPalette.artistMeltEnd, '#f6f7fb');

    // Parse rgb(...) from surfaceTop
    const parseRgb = (css: string) => {
      const m = css.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
      assert.ok(m, `Expected rgb() string, got ${css}`);
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
    };

    const darkTop = rgbToHsl(parseRgb(darkPalette.surfaceTop));
    const lightTop = rgbToHsl(parseRgb(lightPalette.surfaceTop));

    assert.ok(darkTop.l < 0.25, `Dark mode top surface should be deep/dark (l=${darkTop.l})`);
    assert.ok(lightTop.l > 0.80, `Light mode top surface should be bright/pastel (l=${lightTop.l})`);
    assert.ok(darkTop.s > 0.2, 'Dark tint should preserve cover hue richness');
    assert.ok(lightTop.s > 0.15, 'Light wash should preserve cover hue tint');
  });

  it('rewrites external artwork URLs through same-origin Next image optimizer for CORS-safe sampling', () => {
    assert.equal(getSamplableImageUrl('/covers/solstice-drift.jpg'), '/covers/solstice-drift.jpg');
    assert.equal(
      getSamplableImageUrl('https://i.scdn.co/image/ab67616d0000b2734d02949f4eaa850b2c178e70'),
      '/_next/image?url=https%3A%2F%2Fi.scdn.co%2Fimage%2Fab67616d0000b2734d02949f4eaa850b2c178e70&w=96&q=75',
    );
  });
});
