// ─────────────────────────────────────────────────────────────
// FIREBASE CONFIG
// ─────────────────────────────────────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getAuth, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBoYnaKXGVQxEvyYfwHo6punsvqbOxUF8g",
  authDomain: "check-in-and-check-out-c675f.firebaseapp.com",
  projectId: "check-in-and-check-out-c675f",
  storageBucket: "check-in-and-check-out-c675f.firebasestorage.app",
  messagingSenderId: "980885757877",
  appId: "1:980885757877:web:0752944c367572ecfe03fc"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Persist auth in browser local storage so auth.currentUser is available across reloads.
await setPersistence(auth, browserLocalPersistence);
export const db = getFirestore(app);