import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTERFACE_SKINS,
  getInterfaceSkinCssTokens,
  getInterfaceSkinDefinition,
  getSkinBackdropStyle,
  resolveInterfaceSkinId,
  verifySkinContrastPass,
} from './interface-skins';

test('provides 5 curated studio skins with valid identifiers and names', () => {
  assert.equal(INTERFACE_SKINS.length, 5);
  const ids = INTERFACE_SKINS.map((s) => s.id);
  assert.deepEqual(ids, [
    'xeno',
    'velvet_vinyl',
    'kyoto_silk',
    'swiss_monolith',
    'nocturne_prism',
  ]);
});

test('resolves unknown skin keys safely to xeno and fetches skin definitions', () => {
  assert.equal(resolveInterfaceSkinId('velvet_vinyl'), 'velvet_vinyl');
  assert.equal(resolveInterfaceSkinId('unknown_theme'), 'xeno');
  assert.equal(resolveInterfaceSkinId(null), 'xeno');
  assert.equal(getInterfaceSkinDefinition('swiss_monolith').shape, 'sharp');
});

test('all 5 skins maintain strong WCAG AA+ contrast in both light and dark modes', () => {
  const check = verifySkinContrastPass();
  assert.equal(check.ok, true, check.failures.join('; '));
});

test('custom skins apply their own signal, background, and radius tokens across seasons', () => {
  const velvetTokens = getInterfaceSkinCssTokens({
    skinId: 'velvet_vinyl',
    theme: 'dark',
    moodTheme: 'chill',
    activeSeason: 'winter',
  });
  assert.equal(velvetTokens['--kova-signal'], '#f59e0b');
  assert.equal(velvetTokens['--kova-radius-card'], '1.85rem');

  const monolithTokens = getInterfaceSkinCssTokens({
    skinId: 'swiss_monolith',
    theme: 'light',
    moodTheme: 'energetic',
    activeSeason: 'summer',
  });
  assert.equal(monolithTokens['--kova-signal'], '#be123c');
  assert.equal(monolithTokens['--kova-radius-control'], '0.25rem');

  const backdrop = getSkinBackdropStyle('velvet_vinyl', 'dark');
  assert.ok(backdrop.includes('radial-gradient'));
});
