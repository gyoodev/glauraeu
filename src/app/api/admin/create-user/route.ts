import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebaseAdmin';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const idToken = authHeader.split('Bearer ')[1];
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    
    // Check if requester is admin
    const requesterDoc = await adminDb.collection('users').doc(decodedToken.uid).get();
    if (requesterDoc.data()?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { email, password, displayName, phoneNumber, role } = await req.json();

    if (!email || !displayName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 1. Create in Firebase Auth
    const userRecord = await adminAuth.createUser({
      email,
      password: password || Math.random().toString(36).slice(-10),
      displayName,
      phoneNumber: phoneNumber || undefined,
    });

    // 2. Get next numeric ID by querying the users collection
    let numericId = 1;
    try {
      const latestUser = await adminDb.collection('users')
        .orderBy('numericId', 'desc')
        .limit(1)
        .get();
      
      if (!latestUser.empty) {
        numericId = (latestUser.docs[0].data().numericId || 0) + 1;
      }
    } catch (e) {
      console.error('Error fetching latest numericId in API:', e);
      numericId = Math.floor(Date.now() / 1000);
    }

    // 3. Create User Profile in Firestore
    const userProfile = {
      userId: userRecord.uid,
      email: userRecord.email,
      name: displayName,
      displayName: displayName,
      phoneNumber: phoneNumber || '+359',
      role: role || 'customer',
      numericId: numericId,
      createdAt: new Date().toISOString(),
    };

    await adminDb.collection('users').doc(userRecord.uid).set(userProfile);

    return NextResponse.json({ success: true, uid: userRecord.uid, numericId });
  } catch (error: any) {
    console.error('Error creating user:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
