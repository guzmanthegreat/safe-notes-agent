import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, getFirestore, runTransaction, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyDAojMfQZ0MZl3RvmXx07vOHh7sJokNxwg",
  authDomain: "automate-9aa60.firebaseapp.com",
  projectId: "automate-9aa60",
  storageBucket: "automate-9aa60.firebasestorage.app",
  messagingSenderId: "661371099345",
  appId: "1:661371099345:web:56778dca728481a5c04df0"
});

const auth = getAuth(app);
const db = getFirestore(app);
let currentUser;
let signInStarted = false;

export const firebaseReady = new Promise((resolve, reject) => {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      resolve(user);
    } else if (!signInStarted) {
      signInStarted = true;
      try { await signInAnonymously(auth); } catch (error) { reject(error); }
    }
  }, reject);
});

async function noteReference(filename) {
  await firebaseReady;
  return doc(db, "users", currentUser.uid, "notes", filename);
}

export async function listStoredNotes() {
  await firebaseReady;
  const snapshot = await getDocs(collection(db, "users", currentUser.uid, "notes"));
  return snapshot.docs.map((item) => item.data().filename || item.id).sort();
}

export async function createStoredNote(filename, content) {
  const reference = await noteReference(filename);
  if ((await getDoc(reference)).exists()) throw new Error("That note already exists.");
  await setDoc(reference, { filename, content, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function readStoredNote(filename) {
  const snapshot = await getDoc(await noteReference(filename));
  if (!snapshot.exists()) throw new Error("That note does not exist.");
  return snapshot.data().content;
}

export async function appendStoredNote(filename, newContent) {
  const reference = await noteReference(filename);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("That note does not exist.");
    const existing = snapshot.data().content || "";
    const separator = existing && !existing.endsWith("\n") ? "\n" : "";
    transaction.update(reference, { content: `${existing}${separator}${newContent}`, updatedAt: serverTimestamp() });
  });
}

export async function replaceStoredNote(filename, content) {
  const reference = await noteReference(filename);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("That note does not exist.");
    transaction.update(reference, { content, updatedAt: serverTimestamp() });
  });
}

export async function deleteStoredNote(filename) {
  const reference = await noteReference(filename);
  if (!(await getDoc(reference)).exists()) throw new Error("That note does not exist.");
  await deleteDoc(reference);
}

export async function logStoredAction(action, status, message = "") {
  await firebaseReady;
  await addDoc(collection(db, "users", currentUser.uid, "actions"), {
    action,
    status,
    message: String(message).slice(0, 500),
    createdAt: serverTimestamp()
  });
}
