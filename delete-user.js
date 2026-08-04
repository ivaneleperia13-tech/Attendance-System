// ─────────────────────────────────────────────────────────────
// ADMIN SCRIPT — fully removes a login (Auth account + Firestore profile).
// Usage: node delete-user.js --uid <uid>
// ─────────────────────────────────────────────────────────────
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";

const serviceAccount = JSON.parse(readFileSync("./keys/service-account.json", "utf8"));
const app = initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth(app);
const db = getFirestore(app);

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : null;
}

async function main() {
  const uid = arg("uid");
  if (!uid) {
    console.error("Required: --uid <uid>");
    process.exit(1);
  }
  await auth.deleteUser(uid);
  await db.collection("users").doc(uid).delete();
  console.log(`Deleted auth account and profile for uid ${uid}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
