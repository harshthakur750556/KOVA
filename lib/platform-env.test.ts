import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isInstalledAppEnvironment,
  isMobileEnvironment,
  shouldHideAppsSectionInSettings,
} from './platform-env';

test('desktop web browser shows Apps section in Settings', () => {
  const desktopWeb = {
    viewportWidth: 1440,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36',
    isStandalonePwa: false,
    isCapacitorNative: false,
    isElectronApp: false,
  };
  assert.equal(isMobileEnvironment(desktopWeb), false);
  assert.equal(isInstalledAppEnvironment(desktopWeb), false);
  assert.equal(shouldHideAppsSectionInSettings(desktopWeb), false);
});

test('mobile viewport or mobile UA hides Apps section in Settings', () => {
  assert.equal(shouldHideAppsSectionInSettings({ viewportWidth: 390, userAgent: 'Mozilla/5.0' }), true);
  assert.equal(
    shouldHideAppsSectionInSettings({
      viewportWidth: 1200,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
    }),
    true,
  );
});

test('installed desktop or mobile app (Electron, Capacitor, PWA standalone) hides Apps section on any platform', () => {
  assert.equal(
    shouldHideAppsSectionInSettings({ viewportWidth: 1440, isElectronApp: true }),
    true,
  );
  assert.equal(
    shouldHideAppsSectionInSettings({ viewportWidth: 1440, isStandalonePwa: true }),
    true,
  );
  assert.equal(
    shouldHideAppsSectionInSettings({ viewportWidth: 1080, isCapacitorNative: true }),
    true,
  );
  assert.equal(
    shouldHideAppsSectionInSettings({
      viewportWidth: 1440,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Electron/31.0.0 Chrome/126.0.0.0',
    }),
    true,
  );
});
