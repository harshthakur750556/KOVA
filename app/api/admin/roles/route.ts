import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessAdmin,
  emailToDocKey,
  isValidEmailAddress,
  normalizeEmail,
  PRIMARY_ADMIN_EMAIL,
} from '@/lib/rbac';
import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestoreSetDoc,
  verifyFirebaseRequest,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const role = body.role;
  const uid = typeof body.uid === 'string' ? body.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const displayName = (body.displayName || email.split('@')[0] || 'Special Consumer').trim().slice(0, 80);
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 140) : '';

  if (!isValidEmailAddress(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (role !== 'vip' && role !== 'admin' && role !== 'user') {
    return NextResponse.json({ error: 'Invalid role specified.' }, { status: 400 });
  }
  if (email === PRIMARY_ADMIN_EMAIL && role !== 'admin') {
    return NextResponse.json({ error: 'Primary creator admin role cannot be downgraded.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const inviteId = emailToDocKey(email);

  if (role === 'user') {
    // Revoke both invite and optional UID role doc
    const results = await Promise.all([
      firestoreDeleteDoc(`vipInvites/${inviteId}`, session.idToken),
      uid ? firestoreDeleteDoc(`roles/${uid}`, session.idToken) : Promise.resolve({ ok: true, status: 200 }),
    ]);
    const failed = results.find((r) => !r.ok);
    if (failed) {
      return NextResponse.json({ error: 'Unable to revoke role at this time.' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, action: 'revoked', email, inviteId });
  }

  // Upsert email-based VIP/Admin invite (grants immediate access upon verified Google sign-in)
  const existingInvite = await firestoreGetDoc<{ createdAt?: string }>(`vipInvites/${inviteId}`, session.idToken);
  const invitePayload: Record<string, unknown> = {
    id: inviteId,
    email,
    role,
    grantedByUid: session.uid,
    createdAt: existingInvite?.createdAt || now,
    updatedAt: now,
  };
  if (note) {
    invitePayload.note = note;
  }

  const inviteWrite = await firestoreSetDoc(`vipInvites/${inviteId}`, invitePayload, session.idToken);
  if (!inviteWrite.ok) {
    return NextResponse.json({ error: 'Failed to save access grant.' }, { status: 500 });
  }

  // If UID is also known, keep /roles/{uid} synced as well
  if (uid && uid.length >= 4 && uid.length <= 128) {
    const existingRole = await firestoreGetDoc<{ grantedAt?: string }>(`roles/${uid}`, session.idToken);
    await firestoreSetDoc(
      `roles/${uid}`,
      {
        uid,
        email,
        displayName,
        role,
        grantedByUid: session.uid,
        grantedAt: existingRole?.grantedAt || now,
        updatedAt: now,
      },
      session.idToken,
    );
  }

  return NextResponse.json({
    ok: true,
    action: 'granted',
    email,
    inviteId,
    role,
  });
}

export async function DELETE(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const email = normalizeEmail(searchParams.get('email'));
  const uid = (searchParams.get('uid') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

  if (!email && !uid) {
    return NextResponse.json({ error: 'Missing email or uid parameter.' }, { status: 400 });
  }
  if (email === PRIMARY_ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Primary creator admin cannot be revoked.' }, { status: 400 });
  }

  const ops: Array<Promise<{ ok: boolean; status: number }>> = [];
  if (email) {
    ops.push(firestoreDeleteDoc(`vipInvites/${emailToDocKey(email)}`, session.idToken));
  }
  if (uid) {
    ops.push(firestoreDeleteDoc(`roles/${uid}`, session.idToken));
  }

  const results = await Promise.all(ops);
  if (results.some((r) => !r.ok)) {
    return NextResponse.json({ error: 'Failed to revoke access.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, revoked: true, email, uid });
}
