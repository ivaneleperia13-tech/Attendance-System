import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  args.forEach((a) => {
    if (a === "--apply") out.apply = true;
    else if (a.startsWith("--serviceAccount=")) out.serviceAccount = a.split("=")[1];
    else if (a.startsWith("--projectId=")) out.projectId = a.split("=")[1];
    else if (a === "--help") out.help = true;
  });
  return out;
}

async function main() {
  const opts = parseArgs();
  if (opts.help || !opts.serviceAccount || !opts.projectId) {
    console.log("Usage: node migrate-fix-uids.js --projectId=<project-id> --serviceAccount=./sa.json [--apply]");
    console.log("Default: dry-run. Add --apply to perform writes.");
    process.exit(1);
  }

  const saPath = path.resolve(opts.serviceAccount);
  if (!fs.existsSync(saPath)) {
    console.error("Service account file not found:", saPath);
    process.exit(1);
  }
  const serviceAccount = JSON.parse(fs.readFileSync(saPath, "utf8"));

  if (!serviceAccount || typeof serviceAccount !== "object") {
    console.error("Invalid service account JSON at:", saPath);
    process.exit(1);
  }

  initializeApp({
    credential: cert(serviceAccount),
    projectId: opts.projectId
  });

  const db = getFirestore();
  const apply = !!opts.apply;

  console.log("Starting migration (apply = " + apply + ") ...");
  console.log("");

  // 1) Fix users collection: ensure uid field equals document id
  console.log("Scanning users collection...");
  const usersSnap = await db.collection("users").get();
  const userUpdates = [];
  usersSnap.forEach((doc) => {
    const data = doc.data() || {};
    const docId = doc.id;
    if (data.uid !== docId) {
      userUpdates.push({ docId, before: data.uid, after: docId });
    }
  });

  if (userUpdates.length === 0) {
    console.log("No user documents require uid correction.");
  } else {
    console.log(`Found ${userUpdates.length} user doc(s) to correct:`);
    userUpdates.forEach((u) => console.log(` users/${u.docId}: uid '${u.before}' -> '${u.after}'`));
    if (apply) {
      console.log("Applying user changes...");
      const batch = db.batch();
      userUpdates.forEach((u) => {
        const ref = db.collection("users").doc(u.docId);
        batch.set(ref, { uid: u.after }, { merge: true });
      });
      await batch.commit();
      console.log("User updates applied.");
    } else {
      console.log("Dry-run: no user writes performed. Re-run with --apply to apply changes.");
    }
  }
  console.log("");

  // 2) Fix attendance docs: ensure userId matches the UID prefix from the doc id
  console.log("Scanning attendance collection...");
  const attendanceSnap = await db.collection("attendance").get();
  const attendUpdates = [];
  attendanceSnap.forEach((doc) => {
    const data = doc.data() || {};
    const docId = doc.id;
    const underscoreIndex = docId.indexOf("_");
    if (underscoreIndex <= 0) {
      attendUpdates.push({ docId, reason: "unexpected id format, skipping" });
      return;
    }
    const uidPrefix = docId.slice(0, underscoreIndex);
    if (data.userId !== uidPrefix) {
      attendUpdates.push({ docId, before: data.userId, after: uidPrefix });
    }
  });

  if (attendUpdates.length === 0) {
    console.log("No attendance docs require userId correction.");
  } else {
    console.log(`Found ${attendUpdates.length} attendance doc(s) to correct:`);
    attendUpdates.forEach((a) => {
      if (a.reason) console.log(` attendance/${a.docId}: ${a.reason}`);
      else console.log(` attendance/${a.docId}: userId '${a.before}' -> '${a.after}'`);
    });
    if (apply) {
      console.log("Applying attendance changes...");
      const batchSize = 400;
      for (let i = 0; i < attendUpdates.length; i += batchSize) {
        const slice = attendUpdates.slice(i, i + batchSize).filter((s) => !s.reason);
        const batch = db.batch();
        slice.forEach((a) => {
          const ref = db.collection("attendance").doc(a.docId);
          batch.set(ref, { userId: a.after }, { merge: true });
        });
        await batch.commit();
        console.log(`Applied attendance updates for batch ${Math.floor(i / batchSize) + 1}`);
      }
      console.log("Attendance updates applied.");
    } else {
      console.log("Dry-run: no attendance writes performed. Re-run with --apply to apply changes.");
    }
  }

  console.log("");
  console.log("Migration complete.");
  if (!apply) {
    console.log("Dry-run was used. If the planned changes look correct, re-run with --apply to apply them.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(2);
});
