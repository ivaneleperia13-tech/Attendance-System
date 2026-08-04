import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";
import path from "path";

const serviceAccount = JSON.parse(readFileSync(path.join(process.cwd(), "keys", "service-account.json"), "utf8"));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function main() {
  const snap = await db.collection("attendance").get();
  let changed = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    const updates = {};

    if ((data.checkInLocation === undefined || data.checkInLocation === null) && data.checkInLocationName && data.checkInLocationName !== "") {
      updates.checkInLocation = data.checkInLocationName;
    }
    if ((data.checkOutLocation === undefined || data.checkOutLocation === null) && data.checkOutLocationName && data.checkOutLocationName !== "") {
      updates.checkOutLocation = data.checkOutLocationName;
    }

    if (Object.keys(updates).length > 0) {
      await docSnap.ref.set(updates, { merge: true });
      changed++;
      console.log(`updated ${docSnap.id}:`, updates);
    }
  }

  console.log(`changedDocs=${changed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
