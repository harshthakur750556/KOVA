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
import { InAppSignInView } from '@/components/InAppSignInView';

export default function SignInPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [cloudConnected, setCloudConnected] = useState(true);
  const [appRuntimeKind, setAppRuntimeKind] = useState<AppRuntimeKind>('web');

  useEffect(() => {
    setAppRuntimeKind(getAppRuntimeKind(readBrowserPlatformSignals()));
    void verifyFirestoreConnection().then(setCloudConnected);
    const unsub = subscribeAuth(setUser);
    return () => unsub();
  }, []);

  return (
    <main className="min-h-screen bg-[var(--kova-bg)] text-[var(--kova-text)] px-4 sm:px-8 py-8 sm:py-12 flex justify-center">
      <div className="w-full max-w-3xl">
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
