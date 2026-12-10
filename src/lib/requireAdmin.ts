import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebaseAdmin';

export type AdminCheck =
  | { ok: true; uid: string }
  | { ok: false; response: NextResponse };

/**
 * Verifies the Firebase ID token and the `admin` role on the user document.
 * Use this in every server route that performs privileged work.
 */
export async function requireAdmin(req: NextRequest): Promise<AdminCheck> {
  if (!adminAuth || !adminDb) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'server_not_configured', message: 'Firebase Admin is not configured on the server.' },
        { status: 500 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'unauthorized' }, { status: 401 }),
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(authHeader.slice('Bearer '.length));
    const profile = await adminDb.collection('users').doc(decoded.uid).get();

    if (profile.data()?.role !== 'admin') {
      return {
        ok: false,
        response: NextResponse.json({ error: 'forbidden' }, { status: 403 }),
      };
    }

    return { ok: true, uid: decoded.uid };
  } catch (error: any) {
    console.error('Admin authorization failed:', error?.message || error);
    return {
      ok: false,
      response: NextResponse.json({ error: 'unauthorized' }, { status: 401 }),
    };
  }
}
