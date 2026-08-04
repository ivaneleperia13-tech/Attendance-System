// ─────────────────────────────────────────────────────────────
// AUTH — maps to flowchart steps: USER LOGIN → Is Login Valid? → IDENTIFY USER ROLE
// ─────────────────────────────────────────────────────────────
import { auth, db } from "./firebase-config.js?v=20260804-9";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

function idToEmail(idNumber) {
  const trimmed = idNumber.trim();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  return `${trimmed.toLowerCase()}@attendance.local`;
}

export async function login(idNumber, password) {
  try {
    const email = idToEmail(idNumber);
    const cred = await signInWithEmailAndPassword(auth, email, password);
    // Debug logging to verify auth state after sign-in
    console.log('LOGIN: signInWithEmailAndPassword returned cred.user.uid =', cred.user?.uid);
    console.log('LOGIN: auth.currentUser?.uid =', auth.currentUser?.uid);

    const profile = await fetchProfile(cred.user.uid);

    if (!profile) {
      await signOut(auth);
      return { ok: false, reason: "No profile record found for this account." };
    }
    if (profile.selfRegistered && !cred.user.emailVerified) {
      await signOut(auth);
      return { ok: false, reason: "Please verify your email first — check your inbox for the link." };
    }
    if (profile.active === false) {
      await signOut(auth);
      return { ok: false, reason: "This account isn't active yet. If you just registered, an admin needs to approve you first." };
    }
    return { ok: true, profile };
  } catch (err) {
    return { ok: false, reason: friendlyAuthError(err) };
  }
}

export async function logout() {
  await signOut(auth);
}

export async function registerAccount({ name, email, password, role }) {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    await setDoc(doc(db, "users", cred.user.uid), {
      name: name.trim(),
      idNumber: email.trim().toLowerCase(),
      role,
      adviserId: null,
      active: false,
      selfRegistered: true
    });
    await sendEmailVerification(cred.user);
    await signOut(auth);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: friendlyAuthError(err) };
  }
}

export async function requestPasswordReset(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: friendlyAuthError(err) };
  }
}

export async function fetchProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return { uid, ...snap.data() };
}

export function watchAuthState(callback) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) return callback(null);
    const profile = await fetchProfile(user.uid);
    callback(profile);
  });
}

function friendlyAuthError(err) {
  switch (err.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect ID/email or password.";
    case "auth/email-already-in-use":
      return "An account with that email already exists.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Try again in a moment.";
    default:
      return "Something went wrong. Check your connection and try again.";
  }
}
