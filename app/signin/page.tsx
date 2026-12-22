'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import {
  registerWithEmailVault,
  sendPasswordResetVault,
  signInWithEmailVault,
  signInWithGoogleBrowserHandoff,
  signInWithGoogleCredentialToken,
  signInWithGoogleVault,
  signOutVault,
  subscribeAuth,
  verifyFirestoreConnection,
} from '@/lib/firebase';
import { getAppRuntimeKind, readBrowserPlatformSignals, type AppRuntimeKind } from '@/lib/platform-env';
import { useKovaThemeSync } from '@/hooks/use-kova-theme';
import { KovaAmbientBackdrop } from '@/components/SeasonalAtmosphere';
import { InAppSignInView } from '@/components/InAppSignInView';

export default function SignInPage() {
  const router = useRouter();
  const { theme, activeSeason, moodTheme, uiSkin } = useKovaThemeSync();
  const [user, setUser] = useState<User | null>(null);
  const [cloudConnected, setCloudConnected] = useState(true);
  const [appRuntimeKind, setAppRuntimeKind] = useState<AppRuntimeKind>('web');

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setAppRuntimeKind(getAppRuntimeKind(readBrowserPlatformSignals()));
      }
    });
    void verifyFirestoreConnection().then((ok) => {
      if (active) setCloudConnected(ok);
    });
    const unsub = subscribeAuth(setUser);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  return (
    <main
      data-skin={uiSkin}
      data-mood={moodTheme}
      data-season={activeSeason ?? 'none'}
      className="relative min-h-dvh bg-[var(--kova-bg)] text-[var(--kova-text)] px-4 sm:px-8 py-8 flex items-center justify-center overflow-hidden"
    >
      <KovaAmbientBackdrop season={activeSeason} theme={theme} skinId={uiSkin} />
      <div className="relative z-10 w-full max-w-5xl">
        <InAppSignInView
          user={user}
          appRuntimeKind={appRuntimeKind}
          cloudConnected={cloudConnected}
          onEmailSignIn={async (email, password) => {
            await signInWithEmailVault(email, password);
          }}
          onEmailRegister={async (email, password, displayName) => {
            await registerWithEmailVault(email, password, displayName);
          }}
          onPasswordReset={async (email) => {
            await sendPasswordResetVault(email);
          }}
          onGoogleSignIn={async () => {
            await signInWithGoogleVault();
          }}
          onGoogleBrowserFallback={async () => {
            await signInWithGoogleBrowserHandoff();
          }}
          onTokenSignIn={async (token) => {
            await signInWithGoogleCredentialToken(token);
          }}
          onSignOut={() => void signOutVault()}
          onOpenSync={() => router.push('/')}
          onBackToPlayer={() => router.push('/')}
        />
      </div>
    </main>
  );
}
