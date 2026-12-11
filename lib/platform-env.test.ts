import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAppRuntimeKind,
  isInstalledAppEnvironment,
  isMobileEnvironment,
  resolvePublicShareOrigin,
  shouldHideAppsSectionInSettings,
  shouldShowCloudSessionCard,
} from './platform-env.ts';

test('desktop web browser shows Apps section and Cloud Session card', () => {
  const desktopWeb = {
    viewportWidth: 1440,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36',
    isStandalonePwa: false,
    isCapacitorNative: false,
    isElectronApp: false,
  };
  assert.equal(isMobileEnvironment(desktopWeb), false);
  assert.equal(isInstalledAppEnvironment(desktopWeb), false);
  assert.equal(getAppRuntimeKind(desktopWeb), 'web');
  assert.equal(shouldHideAppsSectionInSettings(desktopWeb), false);
  assert.equal(shouldShowCloudSessionCard(desktopWeb), true);
});

test('mobile web browsers keep Apps section and Cloud Session card visible', () => {
  const narrowMobileWeb = { viewportWidth: 390, userAgent: 'Mozilla/5.0' };
  const androidChromeWeb = {
    viewportWidth: 1200,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
  };
  assert.equal(isMobileEnvironment(narrowMobileWeb), true);
  assert.equal(isMobileEnvironment(androidChromeWeb), true);
  assert.equal(getAppRuntimeKind(androidChromeWeb), 'web');
  assert.equal(shouldHideAppsSectionInSettings(narrowMobileWeb), false);
  assert.equal(shouldShowCloudSessionCard(narrowMobileWeb), true);
  assert.equal(shouldShowCloudSessionCard(androidChromeWeb), true);
});

test('installed desktop or mobile app (Electron, Capacitor, PWA) hides Apps section and This Session card', () => {
  const electronSignals = { viewportWidth: 1440, isElectronApp: true };
  const androidSignals = { viewportWidth: 412, isCapacitorNative: true };
  const androidBuildTarget = { viewportWidth: 412, appTarget: 'android' as const };
  const pwaSignals = { viewportWidth: 1440, isStandalonePwa: true };

  assert.equal(getAppRuntimeKind(electronSignals), 'desktop_app');
  assert.equal(getAppRuntimeKind(androidSignals), 'mobile_app');
  assert.equal(getAppRuntimeKind(androidBuildTarget), 'mobile_app');
  assert.equal(getAppRuntimeKind(pwaSignals), 'pwa');

  assert.equal(shouldHideAppsSectionInSettings(electronSignals), true);
  assert.equal(shouldHideAppsSectionInSettings(androidSignals), true);
  assert.equal(shouldHideAppsSectionInSettings(androidBuildTarget), true);
  assert.equal(shouldHideAppsSectionInSettings(pwaSignals), true);

  assert.equal(shouldShowCloudSessionCard(electronSignals), false);
  assert.equal(shouldShowCloudSessionCard(androidSignals), false);
  assert.equal(shouldShowCloudSessionCard(androidBuildTarget), false);
  assert.equal(shouldShowCloudSessionCard(pwaSignals), false);
  assert.equal(
    shouldShowCloudSessionCard({
      viewportWidth: 1440,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Electron/35.2.0 Chrome/130.0.0.0',
    }),
    false,
  );
});

test('resolvePublicShareOrigin avoids leaking localhost for installed desktop and mobile shells', () => {
  assert.equal(
    resolvePublicShareOrigin({ isCapacitorNative: true }, 'https://localhost', 'https://xeno-kova.vercel.app'),
    'https://xeno-kova.vercel.app',
  );
  assert.equal(
    resolvePublicShareOrigin({ isElectronApp: true }, 'http://localhost:41234', 'https://xeno-kova.vercel.app'),
    'https://xeno-kova.vercel.app',
  );
  assert.equal(
    resolvePublicShareOrigin({ isElectronApp: false, isCapacitorNative: false }, 'https://xeno-kova.vercel.app'),
    'https://xeno-kova.vercel.app',
  );
});
