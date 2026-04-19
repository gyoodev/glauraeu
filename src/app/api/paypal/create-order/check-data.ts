
import * as admin from 'firebase-admin';
import dotenv from 'dotenv';
dotenv.config();

const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;

if (privateKey && clientEmail && projectId) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: projectId,
      clientEmail: clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    }),
  });
  const db = admin.firestore();
  db.collection("settings").get().then(snapshot => {
    console.log("Documents in 'settings':", snapshot.docs.map(d => d.id));
    snapshot.docs.forEach(doc => {
        console.log(`Data for ${doc.id}:`, doc.data());
    });
    process.exit(0);
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
} else {
  console.log("Env vars missing!");
  process.exit(1);
}
