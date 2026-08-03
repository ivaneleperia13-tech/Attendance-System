// ─────────────────────────────────────────────────────────────
// USERS — admin account management, and adviser's own student roster
// ─────────────────────────────────────────────────────────────
import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  query,
  where,
  getDocs,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

export async function getAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

export async function getStudentsForAdviser(adviserUid) {
  const q = query(
    collection(db, "users"),
    where("role", "==", "student"),
    where("adviserId", "==", adviserUid)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

export async function updateUserProfile(uid, { name, role, adviserId }) {
  await updateDoc(doc(db, "users", uid), {
    name,
    role,
    adviserId: role === "student" ? adviserId || null : null
  });
}

export async function setUserActive(uid, active) {
  await updateDoc(doc(db, "users", uid), { active });
}