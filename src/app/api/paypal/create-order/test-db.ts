
import * as admin from 'firebase-admin';
import dotenv from 'dotenv';
dotenv.config();

const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;

console.log("Project ID:", projectId);
console.log("Client Email:", clientEmail);
console.log("Private Key exists:", !!privateKey);

if (privateKey && clientEmail && projectId) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: projectId,
        clientEmail: clientEmail,
        privateKey: privateKey.replace(/\\n/g, '\n'),
      }),
    });
    const db = admin.firestore();
    db.collection("settings").doc("websiteSettings").get().then(doc => {
      if (doc.exists) {
        console.log("Document data:", doc.data());
      } else {
        console.log("Document does not exist!");
      }
      process.exit(0);
    }).catch(err => {
      console.error("Firestore error:", err);
      process.exit(1);
    });
  } catch (error) {
    console.error("Init error:", error);
    process.exit(1);
  }
} else {
  console.log("Env vars missing!");
  process.exit(1);
}
