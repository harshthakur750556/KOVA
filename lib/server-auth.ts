import type { NextRequest } from 'next/server';
import { firebaseConfig } from './firebase-config';
import {
  emailToDocKey,
  normalizeEmail,
  resolveEffectiveRole,
  type UserRole,
} from './rbac';

export interface VerifiedSession {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl?: string;
  role: UserRole;
  idToken: string;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const API_KEY = firebaseConfig.apiKey;
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;

export function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreDoc<T = Record<string, unknown>>(doc: FirestoreDocument): T & { _docId: string } {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  const segments = (doc.name || '').split('/');
  out._docId = segments[segments.length - 1] || '';
  return out as T & { _docId: string };
}

export function encodeFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function encodeFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 20 ? token : null;
}

export async function firestoreGetDoc<T = Record<string, unknown>>(
  docPath: string,
  idToken: string,
): Promise<(T & { _docId: string }) | null> {
  const cleanPath = docPath.replace(/^\/+/, '');
  const res = await fetch(`${FIRESTORE_BASE}/${cleanPath}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) return null;
  const doc = (await res.json()) as FirestoreDocument;
  return decodeFirestoreDoc<T>(doc);
}

export async function firestoreListCollection<T = Record<string, unknown>>(
  collectionPath: string,
  idToken: string,
  maxDocs = 250,
): Promise<Array<T & { _docId: string }>> {
  const cleanPath = collectionPath.replace(/^\/+/, '');
  const cap = Math.min(2000, Math.max(1, maxDocs));
  const out: Array<T & { _docId: string }> = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 6 && out.length < cap; page++) {
    const remaining = cap - out.length;
    const batchSize = Math.min(300, remaining);
    const qs = new URLSearchParams({ pageSize: String(batchSize) });
    if (pageToken) qs.set('pageToken', pageToken);

    const res = await fetch(`${FIRESTORE_BASE}/${cleanPath}?${qs.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Firestore list failed for ${cleanPath} (${res.status})`);
    }
    const data = (await res.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };
    for (const doc of data.documents || []) {
      out.push(decodeFirestoreDoc<T>(doc));
      if (out.length >= cap) break;
    }
    if (!data.nextPageToken || (data.documents || []).length === 0) {
      break;
    }
    pageToken = data.nextPageToken;
  }

  return out;
}

/**
 * Creates a document in a Firestore collection whose security rules explicitly permit
 * public `create` (e.g. `analyticsEvents`, `activityLogs`), enriched server-side with
 * Vercel Edge Geo headers while remaining 100% subject to `firestore.rules`.
 */
export async function firestoreCreatePublicDoc(
  collectionPath: string,
  docId: string,
  data: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanPath = collectionPath.replace(/^\/+/, '');
  const cleanId = docId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleanId.length < 4) {
    return { ok: false, status: 400, error: 'Invalid document ID' };
  }
  if (!PROJECT_ID || !API_KEY) {
    return { ok: false, status: 503, error: 'Firebase configuration missing' };
  }
  const url = `${FIRESTORE_BASE}/${cleanPath}?documentId=${encodeURIComponent(cleanId)}&key=${encodeURIComponent(API_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
    cache: 'no-store',
  });
  // 409 ALREADY_EXISTS means idempotent duplicate delivery — treat as success
  if (res.status === 409) {
    return { ok: true, status: 409 };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, status: res.status, error: text.slice(0, 300) };
  }
  return { ok: true, status: res.status };
}

export async function firestoreSetDoc(
  docPath: string,
  data: Record<string, unknown>,
  idToken: string,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanPath = docPath.replace(/^\/+/, '');
  const res = await fetch(`${FIRESTORE_BASE}/${cleanPath}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, status: res.status, error: text.slice(0, 300) };
  }
  return { ok: true, status: res.status };
}

export async function firestoreDeleteDoc(
  docPath: string,
  idToken: string,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanPath = docPath.replace(/^\/+/, '');
  const res = await fetch(`${FIRESTORE_BASE}/${cleanPath}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text().catch(() => '');
    return { ok: false, status: res.status, error: text.slice(0, 300) };
  }
  return { ok: true, status: res.status };
}

/**
 * Verifies a Firebase Auth ID token server-side via Google Identity Toolkit
 * and resolves the caller's effective RBAC role from Firestore rules-protected collections.
 */
export async function verifyFirebaseRequest(req: NextRequest): Promise<VerifiedSession | null> {
  const idToken = extractBearerToken(req);
  if (!idToken || !API_KEY || !PROJECT_ID) return null;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
      },
    );

    if (!lookupRes.ok) return null;
    const payload = (await lookupRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        photoUrl?: string;
        disabled?: boolean;
      }>;
    };

    const account = payload.users?.[0];
    if (!account || !account.localId || account.disabled) return null;

    const uid = account.localId;
    const email = normalizeEmail(account.email);
    const emailVerified = Boolean(account.emailVerified);
    const displayName = account.displayName?.trim() || email.split('@')[0] || 'KOVA Listener';

    // Primary admin shortcut still verified against Google Identity Toolkit emailVerified claim
    let role = resolveEffectiveRole({ email, emailVerified });

    if (role !== 'admin' && emailVerified) {
      const inviteKey = email ? emailToDocKey(email) : '';
      const [uidRoleDoc, inviteDoc] = await Promise.all([
        firestoreGetDoc<{ role?: string }>(`roles/${uid}`, idToken),
        inviteKey ? firestoreGetDoc<{ role?: string }>(`vipInvites/${inviteKey}`, idToken) : Promise.resolve(null),
      ]);

      role = resolveEffectiveRole({
        email,
        emailVerified,
        uidRole: uidRoleDoc?.role ?? null,
        inviteRole: inviteDoc?.role ?? null,
      });
    }

    return {
      uid,
      email,
      emailVerified,
      displayName,
      avatarUrl: account.photoUrl,
      role,
      idToken,
    };
  } catch {
    return null;
  }
}
