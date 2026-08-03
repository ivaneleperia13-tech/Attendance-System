// ─────────────────────────────────────────────────────────────
// ADMIN SCRIPT — run with Node.js to create a login account.
// ─────────────────────────────────────────────────────────────
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";

const serviceAccount = JSON.parse(readFileSync("./service-account.json", "utf8"));
const app = initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth(app);
const db = getFirestore(app);

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : fallback;
}

async function main() {
  const idNumber = arg("id");
  const name = arg("name");
  const password = arg("password");
  const role = arg("role", "student"); // student | adviser | admin
  const adviserId = arg("adviserId", null);

  if (!idNumber || !name || !password) {
    console.error("Required: --id --name --password  (optional: --role, --adviserId)");
    process.exit(1);
  }

  const email = `${idNumber.trim().toLowerCase()}@attendance.local`;
  const userRecord = await auth.createUser({ email, password, displayName: name });

  await db.collection("users").doc(userRecord.uid).set({
    name,
    idNumber,
    role,
    adviserId: role === "student" ? adviserId : null
  });

  console.log(`Created ${role}: ${name} (${idNumber}) → uid ${userRecord.uid}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});