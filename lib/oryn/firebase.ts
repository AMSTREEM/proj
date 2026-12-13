import { getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import fallbackConfig from './firebase-config.json'

const firebaseConfig = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || fallbackConfig.projectId,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || fallbackConfig.appId,
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || fallbackConfig.apiKey,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || fallbackConfig.measurementId || undefined,
}

const firestoreDatabaseId =
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || fallbackConfig.firestoreDatabaseId || '(default)'

const existingApp = getApps().find((candidate) => candidate.name === '[DEFAULT]')
const app = existingApp ?? initializeApp(firebaseConfig)

if (app.options.projectId !== firebaseConfig.projectId) {
  throw new Error(
    `Firebase app project mismatch: initialized for "${app.options.projectId}", expected "${firebaseConfig.projectId}". Check duplicate Firebase initialization and NEXT_PUBLIC_FIREBASE_PROJECT_ID.`,
  )
}

export const db =
  firestoreDatabaseId === '(default)' ? getFirestore(app) : getFirestore(app, firestoreDatabaseId)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const firebaseApiKey = firebaseConfig.apiKey
