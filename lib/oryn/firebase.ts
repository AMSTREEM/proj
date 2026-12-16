import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { enableNetwork, getFirestore } from 'firebase/firestore'

// Public Firebase web settings. Environment variables override these defaults,
// so deployments can point to another Firebase project without changing code.
const fallbackConfig = {
  projectId: 'marine-root-06t0w',
  appId: '1:1058026335447:web:9507db754c075fa051d492',
  apiKey: 'AIzaSyDE0vBi1tCn9qIXux5ESectH7DXYIsPti4',
  authDomain: 'marine-root-06t0w.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-4736794b-9660-4422-a12e-1218605f3e58',
  storageBucket: 'marine-root-06t0w.firebasestorage.app',
  messagingSenderId: '1058026335447',
  measurementId: '',
}

const firebaseConfig = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || fallbackConfig.projectId,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || fallbackConfig.appId,
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || fallbackConfig.apiKey,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket,
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId,
  measurementId:
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || fallbackConfig.measurementId || undefined,
}

const firestoreDatabaseId =
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || fallbackConfig.firestoreDatabaseId

const app = getApps().length ? getApp() : initializeApp(firebaseConfig)

export const db = getFirestore(app, firestoreDatabaseId)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const firebaseApiKey = firebaseConfig.apiKey

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    // This is a network recovery step, not a credential or database-read test.
    await enableNetwork(db)
    return Boolean(app.options.projectId && db.app.name)
  } catch {
    return false
  }
}
