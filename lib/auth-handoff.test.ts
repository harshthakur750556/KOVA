import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidDeepLink,
  buildExternalGoogleLoginUrl,
  canUseFirebasePopupInRuntime,
  encodeGoogleHandoffToken,
  parseGoogleHandoffInput,
  shouldFallbackToBrowserHandoffOnNativeError,
} from './auth-handoff.ts';

test('canUseFirebasePopupInRuntime blocks popups strictly on Capacitor mobile_app', () => {
  assert.equal(canUseFirebasePopupInRuntime('mobile_app'), false);
  assert.equal(canUseFirebasePopupInRuntime('web'), true);
  assert.equal(canUseFirebasePopupInRuntime('desktop_app'), true);
  assert.equal(canUseFirebasePopupInRuntime('pwa'), true);
});

test('shouldFallbackToBrowserHandoffOnNativeError skips fallback only on user cancellation', () => {
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError(12501), false);
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError('CANCELLED'), false);
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError('auth/popup-closed-by-user'), false);
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError(10), true);
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError('DEVELOPER_ERROR'), true);
  assert.equal(shouldFallbackToBrowserHandoffOnNativeError('UNAVAILABLE'), true);
});

test('buildExternalGoogleLoginUrl formats desktop and android URLs', () => {
  assert.equal(
    buildExternalGoogleLoginUrl({ mode: 'android', webOrigin: 'https://xeno-kova.vercel.app/' }),
    'https://xeno-kova.vercel.app/auth/app-login?mode=android',
  );
  assert.equal(
    buildExternalGoogleLoginUrl({
      mode: 'android',
      webOrigin: 'https://xeno-kova.vercel.app/',
      scheme: 'kova-beta',
    }),
    'https://xeno-kova.vercel.app/auth/app-login?mode=android&scheme=kova-beta&beta=1',
  );
  assert.equal(
    buildExternalGoogleLoginUrl({
      mode: 'desktop',
      callbackUrl: 'http://127.0.0.1:41234/auth-callback',
      webOrigin: 'https://xeno-kova.vercel.app',
    }),
    'https://xeno-kova.vercel.app/auth/app-login?mode=desktop&callback=http%3A%2F%2F127.0.0.1%3A41234%2Fauth-callback',
  );
});

test('encodeGoogleHandoffToken and parseGoogleHandoffInput round-trip credentials', () => {
  const token = encodeGoogleHandoffToken({
    idToken: 'header.payload.sig',
    accessToken: 'ya29.access',
    email: 'listener@gmail.com',
  });
  const body = token.slice('kova_auth_v1.'.length);
  assert.ok(!/[+/=]/.test(body), 'handoff token must be URL-safe base64url without padding');
  const parsed = parseGoogleHandoffInput(token);
  assert.deepEqual(parsed, {
    idToken: 'header.payload.sig',
    accessToken: 'ya29.access',
    email: 'listener@gmail.com',
    displayName: undefined,
  });

  // Guard against browser Buffer polyfills that throw "Unknown encoding: base64url"
  const origToString = Buffer.prototype.toString;
  Buffer.prototype.toString = function patched(encoding?: BufferEncoding, start?: number, end?: number) {
    if (encoding === 'base64url') {
      throw new TypeError('Unknown encoding: base64url');
    }
    return origToString.call(this, encoding, start, end);
  };
  try {
    const unicodeToken = encodeGoogleHandoffToken({
      idToken: 'header.payload.sig',
      displayName: 'Harsh ♫',
    });
    assert.deepEqual(parseGoogleHandoffInput(unicodeToken), {
      idToken: 'header.payload.sig',
      accessToken: undefined,
      email: undefined,
      displayName: 'Harsh ♫',
    });
  } finally {
    Buffer.prototype.toString = origToString;
  }
});

test('parseGoogleHandoffInput parses Android deep link and raw JWT', () => {
  const link = buildAndroidDeepLink({
    idToken: 'eyJ.abc.xyz',
    accessToken: 'ya29.tok',
    email: 'xeno@gmail.com',
  });
  const fromLink = parseGoogleHandoffInput(link);
  assert.equal(fromLink?.idToken, 'eyJ.abc.xyz');
  assert.equal(fromLink?.accessToken, 'ya29.tok');
  assert.equal(fromLink?.email, 'xeno@gmail.com');

  const betaLink = buildAndroidDeepLink(
    {
      idToken: 'eyJ.beta.xyz',
      email: 'dev@gmail.com',
    },
    'kova-beta',
  );
  assert.ok(betaLink.startsWith('kova-beta://auth?'));
  assert.equal(parseGoogleHandoffInput(betaLink)?.idToken, 'eyJ.beta.xyz');

  const fromJwt = parseGoogleHandoffInput('eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.sig123');
  assert.deepEqual(fromJwt, { idToken: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.sig123' });
});
