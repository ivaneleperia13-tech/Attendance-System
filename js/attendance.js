import { db, auth } from "./firebase-config.js?v=20260804-9";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function recordId(uid) {
  return `${uid}_${todayKey()}`;
}

export async function getTodayRecord(uid) {
  const userUid = uid || auth.currentUser?.uid;
  if (!userUid) return null;
  const ref = doc(db, "attendance", recordId(userUid));
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function checkIn(profile, locationObj) {
  const userUid = auth.currentUser?.uid;
  if (!userUid) throw new Error("No authenticated user — cannot check in.");
  const ref = doc(db, "attendance", recordId(userUid));
  const inLocationName = locationObj?.name || "Unspecified";
  await setDoc(ref, {
    userId: userUid,
    name: profile?.name || null,
    idNumber: profile?.idNumber || null,
    adviserId: profile?.adviserId || null,
    date: todayKey(),
    checkInTime: serverTimestamp(),
    checkOutTime: null,
    checkInLocation: inLocationName,
    checkInLocationName: inLocationName,
    checkInLocationId: locationObj?.id || null,
    checkOutLocation: null,
    checkOutLocationName: null,
    checkOutLocationId: null
  });
}

export async function checkOut(uid, locationObj) {
  const userUid = auth.currentUser?.uid || uid;
  if (!userUid) throw new Error("No authenticated user — cannot check out.");
  const ref = doc(db, "attendance", recordId(userUid));
  const outLocationName = locationObj?.name || "Unspecified";
  await setDoc(
    ref,
    {
      checkOutTime: serverTimestamp(),
      checkOutLocation: outLocationName,
      checkOutLocationName: outLocationName,
      checkOutLocationId: locationObj?.id || null
    },
    { merge: true }
  );
}
