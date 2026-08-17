
// src/lib/firebaseAdmin.ts
import 'server-only';
import * as admin from 'firebase-admin';

function formatPrivateKey(key: string | undefined): string | undefined {
  if (!key) return undefined;
  let formatted = key.trim();
  
  // Remove wrapping single or double quotes
  if (
    (formatted.startsWith('"') && formatted.endsWith('"')) ||
    (formatted.startsWith("'") && formatted.endsWith("'"))
  ) {
    formatted = formatted.slice(1, -1).trim();
  }
  
  // Remove escaped quotes if present
  if (formatted.startsWith('\\"') && formatted.endsWith('\\"')) {
    formatted = formatted.slice(2, -2).trim();
  }
  
  // Replace literal '\n' and carriage returns
  formatted = formatted.replace(/\\n/g, '\n').replace(/\r/g, '');
  
  return formatted;
}

if (!admin.apps.length) {
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;

  if (privateKey && clientEmail && projectId) {
    try {
      const formattedKey = formatPrivateKey(privateKey);

      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: projectId,
          clientEmail: clientEmail,
          privateKey: formattedKey,
        }),
      });
      console.log('Firebase Admin initialized successfully.');
    } catch (error: any) {
      console.error('Firebase Admin initialization error:', error.message);
    }
  } else {
    console.warn('Firebase Admin credentials missing from environment.');
  }
}

const adminDb = admin.apps.length ? admin.firestore() : (null as any);
const adminAuth = admin.apps.length ? admin.auth() : (null as any);

export { adminDb, adminAuth };

