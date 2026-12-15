import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
} from 'firebase/firestore';

// Firebase Web configuration is public client configuration, not a server secret.
// Access is protected by Firebase Authentication and firestore.rules.
const firebaseConfig = {
  apiKey: 'AIzaSyDZYp0PWmF2CtlXZaHE5YNJQhZ--sr1pR8',
  authDomain: 'frame-personal-archive.firebaseapp.com',
  projectId: 'frame-personal-archive',
  storageBucket: 'frame-personal-archive.firebasestorage.app',
  messagingSenderId: '12804443322',
  appId: '1:12804443322:web:de29e7795e1fe15c0cc683',
};

const app = initializeApp(firebaseConfig);
const isNative = Capacitor.isNativePlatform();
let auth;
try {
  auth = isNative
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : getAuth(app);
} catch (error) {
  // HMR or a second initialization can raise auth/already-initialized.
  auth = getAuth(app);
}

let firestore;
try {
  firestore = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch (error) {
  // Reuse an instance if another part of the app has initialized Firestore.
  firestore = getFirestore(app);
}

const libraryRef = (uid) => collection(firestore, 'users', uid, 'library');
const itemRef = (uid, id) => doc(firestore, 'users', uid, 'library', id);

function assertUid(uid) {
  if (!uid || typeof uid !== 'string') throw new Error('برای همگام‌سازی باید وارد حساب Google شوی.');
}

async function signInGoogle() {
  if (isNative) {
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result?.credential?.idToken;
    if (!idToken) throw new Error('ورود Google انجام شد اما شناسه ورود دریافت نشد. تنظیمات Android Firebase و SHA-1 را بررسی کن.');
    const credential = GoogleAuthProvider.credential(idToken);
    return signInWithCredential(auth, credential);
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

async function signOutGoogle() {
  if (isNative) {
    try { await FirebaseAuthentication.signOut(); } catch (error) { console.warn('Native Google sign-out:', error); }
  }
  await signOut(auth);
}

async function fetchLibrary(uid) {
  assertUid(uid);
  const snapshot = await getDocsFromServer(libraryRef(uid));
  return snapshot.docs.map((entry) => entry.data());
}

async function saveItem(uid, item) {
  assertUid(uid);
  if (!item?.id) throw new Error('شناسه عنوان معتبر نیست.');
  await setDoc(itemRef(uid, item.id), { ...item, deleted: false }, { merge: true });
}

async function saveTombstone(uid, id, updatedAt) {
  assertUid(uid);
  if (!id) throw new Error('شناسه عنوان معتبر نیست.');
  // Overwrite the full item so Firestore Rules can validate the compact tombstone shape.
  await setDoc(itemRef(uid, id), { id, deleted: true, updatedAt });
}

async function saveItems(uid, records) {
  assertUid(uid);
  const list = Array.isArray(records) ? records : [];
  for (let offset = 0; offset < list.length; offset += 400) {
    const batch = writeBatch(firestore);
    for (const item of list.slice(offset, offset + 400)) {
      if (!item?.id) continue;
      batch.set(itemRef(uid, item.id), { ...item, deleted: false }, { merge: true });
    }
    await batch.commit();
  }
}

function listenLibrary(uid, onChanges, onError) {
  assertUid(uid);
  return onSnapshot(libraryRef(uid), (snapshot) => {
    const changes = snapshot.docChanges().map((change) => ({
      type: change.type,
      data: change.doc.data(),
    }));
    if (changes.length) onChanges(changes, snapshot.metadata);
  }, onError);
}

window.KinoKeepsFirebase = Object.freeze({
  configured: true,
  projectId: firebaseConfig.projectId,
  isNative,
  signInGoogle,
  signOutGoogle,
  onAuthStateChanged: (callback) => onAuthStateChanged(auth, callback),
  fetchLibrary,
  saveItem,
  saveItems,
  saveTombstone,
  listenLibrary,
});
