// ─────────────────────────────────────────────────────────────
// LOGS — maps to: SELECT LOG OPTION
//   Adviser → View ONLY assigned students' logs & summaries
//   Admin   → View ALL logs, search, filter, export & manage records
// ─────────────────────────────────────────────────────────────
import { db } from "./firebase-config.js?v=20260804-9";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  deleteDoc,
  updateDoc,
  doc,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

export async function getAdviserLogs(adviserUid) {
  const q = query(
    collection(db, "attendance"),
    where("adviserId", "==", adviserUid),
    orderBy("date", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getAllLogs({ startDate, endDate } = {}) {
  let q = collection(db, "attendance");
  const clauses = [];
  if (startDate) clauses.push(where("date", ">=", startDate));
  if (endDate) clauses.push(where("date", "<=", endDate));
  q = clauses.length ? query(q, ...clauses, orderBy("date", "desc")) : query(q, orderBy("date", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function filterLogsBySearch(logs, term) {
  if (!term) return logs;
  const t = term.trim().toLowerCase();
  return logs.filter(
    (l) => l.name?.toLowerCase().includes(t) || l.idNumber?.toLowerCase().includes(t)
  );
}

export async function deleteLog(logId) {
  await deleteDoc(doc(db, "attendance", logId));
}

export async function getLogsForDate(dateKey) {
  const q = query(collection(db, "attendance"), where("date", "==", dateKey));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function updateAttendanceRecord(logId, { checkInTime, checkOutTime, checkInLocation, checkOutLocation, checkInLocationName, checkOutLocationName }) {
  const updates = {};
  if (checkInTime !== undefined) updates.checkInTime = checkInTime ? Timestamp.fromDate(checkInTime) : null;
  if (checkOutTime !== undefined) updates.checkOutTime = checkOutTime ? Timestamp.fromDate(checkOutTime) : null;
  if (checkInLocation !== undefined) updates.checkInLocation = checkInLocation;
  if (checkInLocationName !== undefined) updates.checkInLocationName = checkInLocationName;
  if (checkOutLocation !== undefined) updates.checkOutLocation = checkOutLocation;
  if (checkOutLocationName !== undefined) updates.checkOutLocationName = checkOutLocationName;
  if (Object.keys(updates).length) {
    await updateDoc(doc(db, "attendance", logId), updates);
  }
}

export async function deleteLogsInRange(startDate, endDate) {
  const clauses = [];
  if (startDate) clauses.push(where("date", ">=", startDate));
  if (endDate) clauses.push(where("date", "<=", endDate));
  const q = clauses.length ? query(collection(db, "attendance"), ...clauses) : collection(db, "attendance");
  const snap = await getDocs(q);
  await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, "attendance", d.id))));
  return snap.docs.length;
}

function getLocationName(log, side) {
  if (side === "in") {
    return log.checkInLocation ?? log.checkInLocationName ?? "Unspecified";
  }
  return log.checkOutLocation ?? log.checkOutLocationName ?? "Unspecified";
}

export function toCSV(logs) {
  const header = ["Name", "ID Number", "Date", "Check-In", "Check-Out", "In Location", "Out Location"];
  const rows = logs.map((l) => [
    l.name || "",
    l.idNumber || "",
    l.date || "",
    formatTime(l.checkInTime),
    formatTime(l.checkOutTime),
    getLocationName(l, "in"),
    getLocationName(l, "out")
  ]);
  return [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
}

function csvEscape(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatTime(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleString();
}
