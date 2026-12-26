import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessAdmin,
  emailToDocKey,
  isCreatorAccount,
  isValidEmailAddress,
  normalizeEmail,
  PRIMARY_ADMIN_EMAIL,
  type RoleRecord,
} from '@/lib/rbac';
import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestoreListCollection,
  firestoreSetDoc,
  verifyFirebaseRequest,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonCors(body: unknown, init?: { status?: number }) {
  return NextResponse.json(body, {
    status: init?.status ?? 200,
    headers: CORS_HEADERS,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

async function resolveUidsForEmail(email: string, idToken: string): Promise<string[]> {
  const norm = normalizeEmail(email);
  if (!norm) return [];
  const [roles, users] = await Promise.all([
    firestoreListCollection<RoleRecord>('roles', idToken, 1000),
    firestoreListCollection<{ uid?: string; email?: string }>('users', idToken, 1000),
  ]);
  const uids = new Set<string>();
  for (const r of roles) {
    if (normalizeEmail(r.email) === norm && (r.uid || r._docId)) {
      uids.add(r.uid || r._docId);
    }
  }
  for (const u of users) {
    if (normalizeEmail(u.email) === norm && (u.uid || u._docId)) {
      uids.add(u.uid || u._docId);
    }
  }
  return Array.from(uids);
}

export async function POST(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return jsonCors({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return jsonCors({ error: 'Forbidden — Creator access only' }, { status: 403 });
  }

  let body: {
    email?: string;
    uid?: string;
    displayName?: string;
    role?: 'vip' | 'admin' | 'user';
    note?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonCors({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const role = body.role;
  const uid = typeof body.uid === 'string' ? body.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const displayName = (body.displayName || email.split('@')[0] || 'VIP Member').trim().slice(0, 80);
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 140) : '';

  if (!isValidEmailAddress(email)) {
    return jsonCors({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (role === 'admin') {
    return jsonCors(
      { error: 'Admin Console access is restricted strictly to the creator account.' },
      { status: 400 },
    );
  }
  if (role !== 'vip' && role !== 'user') {
    return jsonCors({ error: 'Invalid role specified.' }, { status: 400 });
  }
  if (email === PRIMARY_ADMIN_EMAIL) {
    return jsonCors({ error: 'Primary creator admin role cannot be modified.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const inviteId = emailToDocKey(email);

  if (role === 'user') {
    const matchedUids = new Set<string>(await resolveUidsForEmail(email, session.idToken));
    if (uid && /^[a-zA-Z0-9_-]{4,128}$/.test(uid)) matchedUids.add(uid);

    const ops: Array<Promise<{ ok: boolean; status: number }>> = [
      firestoreDeleteDoc(`vipInvites/${inviteId}`, session.idToken),
    ];
    for (const targetUid of matchedUids) {
      ops.push(firestoreDeleteDoc(`roles/${targetUid}`, session.idToken));
      ops.push(firestoreDeleteDoc(`chosenCircle/${targetUid}`, session.idToken));
    }

    const results = await Promise.all(ops);
    const failed = results.find((r) => !r.ok);
    if (failed) {
      return jsonCors({ error: 'Unable to revoke role at this time.' }, { status: 500 });
    }
    return jsonCors({ ok: true, action: 'revoked', email, inviteId });
  }

  // Upsert VIP invite (grants immediate real-time access to VIP Lounge upon verified sign-in)
  const existingInvite = await firestoreGetDoc<{ createdAt?: string }>(`vipInvites/${inviteId}`, session.idToken);
  const invitePayload: Record<string, unknown> = {
    id: inviteId,
    email,
    role: 'vip',
    grantedByUid: session.uid,
    createdAt: existingInvite?.createdAt || now,
    updatedAt: now,
  };
  if (note) {
    invitePayload.note = note;
  }

  const inviteWrite = await firestoreSetDoc(`vipInvites/${inviteId}`, invitePayload, session.idToken);
  if (!inviteWrite.ok) {
    return jsonCors({ error: 'Failed to save access grant.' }, { status: 500 });
  }

  const matchedUids = new Set<string>(await resolveUidsForEmail(email, session.idToken));
  if (uid && /^[a-zA-Z0-9_-]{4,128}$/.test(uid)) matchedUids.add(uid);

  const roleWrites = await Promise.all(
    Array.from(matchedUids).map(async (targetUid) => {
      const existingRole = await firestoreGetDoc<{ grantedAt?: string }>(`roles/${targetUid}`, session.idToken);
      return firestoreSetDoc(
        `roles/${targetUid}`,
        {
          uid: targetUid,
          email,
          displayName,
          role: 'vip',
          grantedByUid: session.uid,
          grantedAt: existingRole?.grantedAt || now,
          updatedAt: now,
        },
        session.idToken,
      );
    }),
  );
  if (roleWrites.some((res) => !res.ok)) {
    return jsonCors({ error: 'Saved invite, but failed to update one or more member role records.' }, { status: 500 });
  }

  return jsonCors({
    ok: true,
    action: 'granted',
    email,
    inviteId,
    role: 'vip',
  });
}

export async function DELETE(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return jsonCors({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return jsonCors({ error: 'Forbidden — Creator access only' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const email = normalizeEmail(searchParams.get('email'));
  const uid = (searchParams.get('uid') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

  if (!email && !uid) {
    return jsonCors({ error: 'Missing email or uid parameter.' }, { status: 400 });
  }
  if (email === PRIMARY_ADMIN_EMAIL) {
    return jsonCors({ error: 'Primary creator admin cannot be revoked.' }, { status: 400 });
  }

  const matchedUids = new Set<string>(email ? await resolveUidsForEmail(email, session.idToken) : []);
  if (uid) matchedUids.add(uid);

  const ops: Array<Promise<{ ok: boolean; status: number }>> = [];
  if (email) {
    ops.push(firestoreDeleteDoc(`vipInvites/${emailToDocKey(email)}`, session.idToken));
  }
  for (const targetUid of matchedUids) {
    ops.push(firestoreDeleteDoc(`roles/${targetUid}`, session.idToken));
    ops.push(firestoreDeleteDoc(`chosenCircle/${targetUid}`, session.idToken));
  }

  const results = await Promise.all(ops);
  if (results.some((r) => !r.ok)) {
    return jsonCors({ error: 'Failed to revoke access.' }, { status: 500 });
  }

  return jsonCors({ ok: true, revoked: true, email, uid });
}
