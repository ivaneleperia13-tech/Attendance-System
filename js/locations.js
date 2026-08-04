import { db } from "./firebase-config.js?v=20260804-9";
import {
  collection,
  getDocs,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

// "settings/locations" alone is only 2 path segments, which Firestore
// treats as a DOCUMENT path, not a collection — collection() requires an
// odd number of segments. Adding "items" makes it a real subcollection:
// settings (collection) → locations (doc) → items (collection).
function locationsCollection() {
  return collection(db, "settings", "locations", "items");
}
function locationDoc(id) {
  return doc(db, "settings", "locations", "items", id);
}

export async function getLocations() {
  const snap = await getDocs(locationsCollection());
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addLocation(name) {
  const ref = await addDoc(locationsCollection(), {
    name: name,
    active: true,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateLocation(id, updates) {
  await setDoc(locationDoc(id), { ...updates, updatedAt: serverTimestamp() }, { merge: true });
}

export async function deleteLocation(id) {
  await deleteDoc(locationDoc(id));
}
