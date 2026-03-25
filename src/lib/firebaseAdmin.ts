
// src/lib/firebaseAdmin.ts
import 'server-only';
import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;

  if (privateKey && clientEmail && projectId) {
    try {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: projectId,
          clientEmail: clientEmail,
          privateKey: privateKey.replace(/\\n/g, '\n'),
        }),
      });
    } catch (error: any) {
      // Avoid logging sensitive info
    }
  }
}

const adminDb = admin.apps.length ? admin.firestore() : null as any;
const adminAuth = admin.apps.length ? admin.auth() : null as any;

export { adminDb, adminAuth };
