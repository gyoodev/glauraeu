// src/lib/firebaseAdmin.ts
import 'server-only';
import * as admin from 'firebase-admin';

function formatPrivateKey(key: string | undefined): string | undefined {
  if (!key) return undefined;
  let formatted = key.trim();
  
  // If base64 encoded without headers
  if (!formatted.includes('BEGIN PRIVATE KEY') && !formatted.includes('BEGIN RSA PRIVATE KEY')) {
    try {
      const decoded = Buffer.from(formatted, 'base64').toString('utf-8');
      if (decoded.includes('BEGIN PRIVATE KEY') || decoded.includes('BEGIN RSA PRIVATE KEY')) {
        formatted = decoded.trim();
      }
    } catch {
      // not base64
    }
  }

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
  
  // Replace literal '\\n' and '\n' with actual newlines
  formatted = formatted.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r/g, '');
  
  return formatted;
}

function initFirebaseAdmin(): admin.app.App | null {
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

  if (privateKey && clientEmail && projectId) {
    try {
      const formattedKey = formatPrivateKey(privateKey);

      const app = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: projectId,
          clientEmail: clientEmail,
          privateKey: formattedKey,
        }),
      });

      try {
        app.firestore().settings({ ignoreUndefinedProperties: true });
      } catch (settingsErr) {
        console.debug('Firestore settings already applied or error:', settingsErr);
      }

      console.log('Firebase Admin initialized successfully.');
      return app;
    } catch (error: any) {
      console.error('Firebase Admin initialization error:', error.message);
      return null;
    }
  } else {
    console.warn('Firebase Admin credentials missing from environment (privateKey, clientEmail, or projectId).');
    return null;
  }
}

const app = initFirebaseAdmin();

const adminDb = admin.apps.length ? admin.firestore() : (null as any);
const adminAuth = admin.apps.length ? admin.auth() : (null as any);

if (adminDb) {
  try {
    adminDb.settings({ ignoreUndefinedProperties: true });
  } catch {}
}

export { adminDb, adminAuth, initFirebaseAdmin };
