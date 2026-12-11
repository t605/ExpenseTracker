import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { EMULATOR_HOSTS, USE_EMULATORS, getFirebaseOptions } from "./config";

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let services: FirebaseServices | null = null;

/** Starts Firebase once, in the browser. Returns null when Firebase is not set up. */
export function getFirebase(): FirebaseServices | null {
  if (services) return services;
  if (typeof window === "undefined") return null;
  const options = getFirebaseOptions();
  if (!options) return null;
  const app = getApps().length ? getApp() : initializeApp(options);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (USE_EMULATORS) {
    connectAuthEmulator(auth, EMULATOR_HOSTS.auth, { disableWarnings: true });
    connectFirestoreEmulator(db, EMULATOR_HOSTS.firestore.host, EMULATOR_HOSTS.firestore.port);
  }
  services = { app, auth, db };
  return services;
}
