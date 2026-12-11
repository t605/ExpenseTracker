import type { FirebaseOptions } from "firebase/app";

/**
 * Firebase web settings come from environment variables (.env.local on a computer, repository variables on
 * GitHub). They are public by design (every Firebase site ships them); the Firestore rules protect the data.
 * They are still kept out of the repository, as agreed.
 *
 * NEXT_PUBLIC_ variables are copied into the page at build time, so each must be read by its full name.
 */
const env = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

/** "1" to use the Auth and Firestore emulators on this computer instead of the real Firebase project. */
export const USE_EMULATORS = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "1";

/** Project id used with the emulators when no real project is set. "demo-" ids never reach Google. */
export const EMULATOR_PROJECT_ID = "demo-expense-tracker";

export const EMULATOR_HOSTS = {
  auth: "http://127.0.0.1:9099",
  firestore: { host: "127.0.0.1", port: 8080 },
};

/** The settings to start Firebase with, or null when Firebase is not set up (the app then stays in this browser). */
export function getFirebaseOptions(): FirebaseOptions | null {
  if (USE_EMULATORS) {
    const projectId = env.projectId || EMULATOR_PROJECT_ID;
    return { apiKey: env.apiKey || "demo-api-key", authDomain: `${projectId}.firebaseapp.com`, projectId };
  }
  if (!env.apiKey || !env.authDomain || !env.projectId || !env.appId) return null;
  return env;
}
