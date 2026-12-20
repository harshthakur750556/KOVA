import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOOD_THEMES,
  SEASONS,
  detectSeasonForDate,
  getAutoMoodForSeason,
  getMoodCssTokens,
  getSeasonDisplayName,
  getSeasonalBackdropStyle,
  hasWinterSnow,
  resolveActiveSeason,
  resolvePreferredSeasonMode,
} from './atmosphere';

test('detectSeasonForDate resolves Dec/Jan/Feb as winter without christmas slate', () => {
  assert.equal(detectSeasonForDate(new Date('2026-12-08T12:00:00Z')), 'winter');
  assert.equal(detectSeasonForDate(new Date('2026-12-24T12:00:00Z')), 'winter');
  assert.equal(detectSeasonForDate(new Date('2026-01-15T12:00:00Z')), 'winter');
  assert.equal(detectSeasonForDate(new Date('2026-04-12T12:00:00Z')), 'spring');
  assert.equal(detectSeasonForDate(new Date('2026-07-18T12:00:00Z')), 'summer');
  assert.equal(detectSeasonForDate(new Date('2026-10-20T12:00:00Z')), 'autumn');
  assert.equal(
    SEASONS.some((s) => (s.id as string) === 'christmas'),
    false,
  );
});

test('resolveActiveSeason and getAutoMoodForSeason work automatically', () => {
  const dec24 = new Date('2026-12-24T12:00:00Z');
  assert.equal(resolveActiveSeason('auto', dec24), 'winter');
  assert.equal(getAutoMoodForSeason('winter'), 'studio');
  assert.equal(getAutoMoodForSeason('autumn'), 'studio');
  assert.equal(getAutoMoodForSeason('spring'), 'focus');
  assert.equal(getAutoMoodForSeason('summer'), 'euphoria');
  assert.equal(resolveActiveSeason('none', dec24), null);
});

test('hasWinterSnow is active only during winter', () => {
  assert.equal(hasWinterSnow('winter'), true);
  assert.equal(hasWinterSnow('spring'), false);
  assert.equal(hasWinterSnow('autumn'), false);
  assert.equal(hasWinterSnow(null), false);
});

test('every mood theme provides complete readable dark and light CSS tokens including text and glass tokens', () => {
  assert.ok(MOOD_THEMES.length >= 6);
  for (const mood of MOOD_THEMES) {
    const darkTokens = getMoodCssTokens(mood.id, 'dark');
    const lightTokens = getMoodCssTokens(mood.id, 'light');
    assert.ok(darkTokens['--kova-signal'].startsWith('#'));
    assert.ok(lightTokens['--kova-signal'].startsWith('#'));
    assert.ok(darkTokens['--kova-text'].startsWith('#'));
    assert.ok(lightTokens['--kova-text'].startsWith('#'));
    assert.ok(darkTokens['--kova-muted'].startsWith('#'));
    assert.ok(lightTokens['--kova-muted'].startsWith('#'));
    assert.ok(darkTokens['--kova-on-signal'].startsWith('#'));
    assert.ok(lightTokens['--kova-on-signal'].startsWith('#'));
    assert.ok(darkTokens['--kova-glass'].startsWith('rgba('));
    assert.ok(lightTokens['--kova-glass'].startsWith('rgba('));
    assert.ok(darkTokens['--kova-glass-panel'].startsWith('rgba('));
    assert.ok(lightTokens['--kova-glass-border'].startsWith('rgba('));
    assert.notEqual(darkTokens['--kova-text'], lightTokens['--kova-text']);
  }
});

test('resolvePreferredSeasonMode prioritizes query param over stored mode and falls back to auto', () => {
  assert.equal(resolvePreferredSeasonMode('?season=spring', 'winter'), 'spring');
  assert.equal(resolvePreferredSeasonMode('?season=invalid', 'autumn'), 'autumn');
  assert.equal(resolvePreferredSeasonMode('', 'none'), 'none');
  assert.equal(resolvePreferredSeasonMode(null, 'unknown'), 'auto');
  assert.equal(getSeasonDisplayName('winter'), 'Winter Frost');
  assert.equal(getSeasonDisplayName(null), 'Minimal Studio');
  assert.ok(getSeasonalBackdropStyle('dark', 'winter').includes('radial-gradient'));
});
