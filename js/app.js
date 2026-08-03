import { login, logout, watchAuthState, registerAccount, requestPasswordReset } from "./auth.js";
import { getTodayRecord, checkIn, checkOut } from "./attendance.js";
// locations module will be dynamically imported to avoid hard import-time failures
let locationsModule = null; // will hold { getLocations, addLocation, updateLocation, deleteLocation }
import {
  getAdviserLogs,
  getAllLogs,
  getLogsForDate,
  filterLogsBySearch,
  deleteLog,
  deleteLogsInRange,
  updateAttendanceRecord,
  toCSV
} from "./logs.js";
import { getAllUsers, getStudentsForAdviser, updateUserProfile, setUserActive } from "./users.js";

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ───────────────────────── View switching ─────────────────────────
const views = {
  login: document.getElementById("view-login"),
  gate: document.getElementById("view-gate"),
  logs: document.getElementById("view-logs")
};
function showView(name) {
  Object.entries(views).forEach(([key, el]) => (el.hidden = key !== name));
}

// ───────────────────────── LOGIN ─────────────────────────
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.hidden = true;
  const submitBtn = loginForm.querySelector("button");
  submitBtn.disabled = true;
  submitBtn.textContent = "Checking…";

  const idNumber = document.getElementById("login-id").value;
  const password = document.getElementById("login-password").value;
  const result = await login(idNumber, password);

  submitBtn.disabled = false;
  submitBtn.textContent = "Scan credential";

  if (!result.ok) {
    loginError.textContent = result.reason;
    loginError.hidden = false;
    return;
  }
  routeByRole(result.profile);
});

function routeByRole(profile) {
  if (profile.role === "student") {
    enterGateView(profile);
  } else {
    enterLogsView(profile);
  }
}

// ───────────────────────── LOGIN PANEL SWITCHING ─────────────────────────
const panelLogin = document.getElementById("panel-login");
const panelRegister = document.getElementById("panel-register");
const panelRegisterSuccess = document.getElementById("panel-register-success");
const panelForgot = document.getElementById("panel-forgot");

function showPanel(panel) {
  [panelLogin, panelRegister, panelRegisterSuccess, panelForgot].forEach((p) => (p.hidden = p !== panel));
}

document.getElementById("show-register").addEventListener("click", () => showPanel(panelRegister));
document.getElementById("show-forgot").addEventListener("click", () => showPanel(panelForgot));
document.getElementById("back-to-login-1").addEventListener("click", () => showPanel(panelLogin));
document.getElementById("back-to-login-2").addEventListener("click", () => showPanel(panelLogin));
document.getElementById("back-to-login-3").addEventListener("click", () => showPanel(panelLogin));

// ───────────────────────── REGISTER ─────────────────────────
const registerForm = document.getElementById("register-form");
const registerError = document.getElementById("register-error");

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  registerError.hidden = true;

  const name = document.getElementById("reg-name").value;
  const email = document.getElementById("reg-email").value;
  const password = document.getElementById("reg-password").value;
  const confirm = document.getElementById("reg-password-confirm").value;
  const role = document.getElementById("reg-role").value;

  if (password !== confirm) {
    registerError.textContent = "Passwords don't match.";
    registerError.hidden = false;
    return;
  }

  const submitBtn = registerForm.querySelector("button");
  submitBtn.disabled = true;
  submitBtn.textContent = "Creating…";
  const result = await registerAccount({ name, email, password, role });
  submitBtn.disabled = false;
  submitBtn.textContent = "Create account";

  if (!result.ok) {
    registerError.textContent = result.reason;
    registerError.hidden = false;
    return;
  }
  registerForm.reset();
  showPanel(panelRegisterSuccess);
});

// ───────────────────────── FORGOT PASSWORD ─────────────────────────
const forgotForm = document.getElementById("forgot-form");
const forgotMessage = document.getElementById("forgot-message");

forgotForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("forgot-email").value;
  const submitBtn = forgotForm.querySelector("button");
  submitBtn.disabled = true;
  submitBtn.textContent = "Sending…";
  await requestPasswordReset(email);
  submitBtn.disabled = false;
  submitBtn.textContent = "Send reset link";
  // Same message whether or not the email exists, so this can't be used
  // to check which addresses have accounts.
  forgotMessage.textContent = "If that email is registered, a reset link is on its way.";
  forgotMessage.hidden = false;
  forgotForm.reset();
});

// ───────────────────────── STUDENT GATE VIEW ─────────────────────────
let currentProfile = null;
let currentRecord = null;

const gateBar = document.getElementById("gate-bar");
const gateBarLabel = document.getElementById("gate-bar-label");
const gateHint = document.getElementById("gate-hint");
const gateAction = document.getElementById("gate-action");
const gateLocationSelect = document.getElementById("gate-location-select");
const gateLocationCustom = document.getElementById("gate-location-custom");

// locations cache: id -> {id,name}
let locationsMap = new Map();

// Load locations from Firestore and populate the select. Call on app boot and after location edits.
async function loadLocationsIntoGate() {
  try {
    if (!locationsModule) {
      locationsModule = await import('./locations.js');
    }
    const rows = await locationsModule.getLocations();
    locationsMap = new Map(rows.map((r) => [r.id, r]));
    gateLocationSelect.innerHTML = "";
    // Add a blank/unspecified option
    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = "Unspecified";
    gateLocationSelect.appendChild(opt0);
    // Append active locations
    rows.filter((r) => r.active !== false).forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = r.name;
      gateLocationSelect.appendChild(opt);
    });
    // Add "Other" option
    const optOther = document.createElement("option");
    optOther.value = "__other";
    optOther.textContent = "Other...";
    gateLocationSelect.appendChild(optOther);
    // Ensure custom is hidden unless needed
    gateLocationCustom.style.display = "none";
  } catch (err) {
    console.error("Failed to load locations:", err);
    // fallback: keep a single Main Gate option
    gateLocationSelect.innerHTML = "<option value=\"\">Main Gate</option><option value=\"__other\">Other...</option>";
  }
}

// Helper returns { id: <id|null>, name: <string> }
function getSelectedLocation() {
  const sel = gateLocationSelect?.value || "";
  const custom = gateLocationCustom?.value?.trim() || "";
  if (sel === "__other") return { id: null, name: custom || "Unspecified" };
  if (!sel) return custom ? { id: null, name: custom } : { id: null, name: "Unspecified" };
  const entry = locationsMap.get(sel);
  return entry ? { id: entry.id, name: entry.name } : { id: null, name: custom || sel };
}

// Toggle custom input visibility when user picks "Other"
gateLocationSelect?.addEventListener("change", () => {
  if (gateLocationSelect.value === "__other") {
    gateLocationCustom.style.display = "inline-block";
    gateLocationCustom.focus();
  } else {
    gateLocationCustom.style.display = "none";
  }
});

const gateToday = document.getElementById("gate-today");

async function enterGateView(profile) {
  // Ensure we have a valid uid before proceeding — Firestore rules require the
  // authenticated user's UID to match the attendance record's userId. If uid is
  // missing, show an error and do not attempt reads/writes.
  if (!profile || !profile.uid) {
    alert('Your profile is missing a user identifier (uid). Please contact an administrator.');
    console.error('Cannot enter gate view: profile.uid is missing', profile);
    return;
  }
  currentProfile = profile;
  document.getElementById("gate-name").textContent = profile.name;
  document.getElementById("gate-idnum").textContent = profile.idNumber;
  showView("gate");
  await refreshGateState();
}

async function refreshGateState() {
  if (!currentProfile || !currentProfile.uid) {
    // Defensive: don't call Firestore if we don't have a valid uid — this avoids
    // triggering permission errors from security rules that require matching uids.
    gateBar.dataset.state = "closed";
    gateBarLabel.textContent = "Profile incomplete";
    gateHint.textContent = "Contact an administrator to fix your account.";
    gateAction.textContent = "Check in";
    gateAction.dataset.action = "in";
    gateAction.disabled = true;
    gateToday.hidden = true;
    return;
  }

  currentRecord = await getTodayRecord(currentProfile.uid);

  if (!currentRecord) {
    gateBar.dataset.state = "closed";
    gateBarLabel.textContent = "Not checked in";
    gateHint.textContent = "Confirm your location, then check in.";
    gateAction.textContent = "Check in";
    gateAction.dataset.action = "in";
    gateAction.disabled = false;
    gateToday.hidden = true;
  } else if (currentRecord.checkInTime && !currentRecord.checkOutTime) {
    gateBar.dataset.state = "open";
    gateBarLabel.textContent = "Checked in — gate open";
    gateHint.textContent = "Check out when you leave.";
    gateAction.textContent = "Check out";
    gateAction.dataset.action = "out";
    gateAction.disabled = false;
    showTodayTimes();
  } else {
    gateBar.dataset.state = "done";
    gateBarLabel.textContent = "Done for today";
    gateHint.textContent = "You've already checked in and out today.";
    gateAction.disabled = true;
    showTodayTimes();
  }
}

function showTodayTimes() {
  gateToday.hidden = false;
  document.getElementById("gate-in-time").textContent = fmt(currentRecord.checkInTime);
  document.getElementById("gate-out-time").textContent = fmt(currentRecord.checkOutTime);
}
function fmt(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

import { auth as firebaseAuth } from "./firebase-config.js";

gateAction.addEventListener("click", async () => {
  gateAction.disabled = true;
  const location = getSelectedLocation();
  try {
    // Debug: log the signed-in UID and currentProfile to help diagnose permission errors
    console.log('DEBUG: auth.currentUser?.uid =', firebaseAuth.currentUser?.uid);
    console.log('DEBUG: currentProfile =', currentProfile);

    // Require an active authenticated user before attempting Firestore writes.
    if (!firebaseAuth.currentUser) {
      // If auth.currentUser is missing, the browser session isn't authenticated —
      // prevent the action and prompt the user to sign in again.
      alert('Your session is not signed in. Please sign out and sign in again.');
      showPanel(panelLogin);
      showView('login');
      return;
    }

    // Ensure the signed-in UID matches the profile that was used to render the gate.
    if (!currentProfile || !currentProfile.uid) {
      throw new Error('Profile is incomplete — missing uid');
    }
    if (firebaseAuth.currentUser.uid !== currentProfile.uid) {
      // Signed-in user doesn't match the displayed profile: prevent accidental writes.
      alert('Signed-in account does not match the displayed profile. Please sign out and sign in again.');
      try { await logout(); } catch (e) { /* ignore logout failures */ }
      showPanel(panelLogin);
      showView('login');
      return;
    }
    if (gateAction.dataset.action === "in") {
      await checkIn(currentProfile, location);
    } else {
      await checkOut(currentProfile.uid, location);
    }
  } catch (err) {
    // Give more detailed error output to help diagnose Firestore rule denials
    console.error('Attendance action failed:', err?.code || 'no-code', err?.message || err, err?.stack || '');
    // Show friendly message and include error code so user can report it to admin
    alert('Could not complete attendance action: ' + (err?.code ? err.code + ' - ' : '') + (err?.message || err.toString()));
  } finally {
    try {
      await refreshGateState();
    } catch (err) {
      console.error('refreshGateState failed:', err);
      // avoid uncaught promise rejections — update UI to a safe state
      gateBar.dataset.state = "closed";
      gateBarLabel.textContent = "Error checking status";
      gateHint.textContent = "Contact an administrator.";
      gateAction.textContent = "Check in";
      gateAction.dataset.action = "in";
      gateAction.disabled = true;
      gateToday.hidden = true;
    } finally {
      gateAction.disabled = false;
    }
  }
});

document.getElementById("gate-logout").addEventListener("click", async () => {
  await logout();
  showPanel(panelLogin);
  showView("login");
});

// ───────────────────────── ADVISER / ADMIN LOG VIEW ─────────────────────────
let logsProfile = null;
let allLoadedLogs = [];
let editingLogId = null;

const logsTbody = document.getElementById("logs-tbody");
const logsEmpty = document.getElementById("logs-empty");
const logsSearch = document.getElementById("logs-search");
const logsStart = document.getElementById("logs-start");
const logsEnd = document.getElementById("logs-end");
const logsSummary = document.getElementById("logs-summary");
const logsTabs = document.getElementById("logs-tabs");
const tabLogs = document.getElementById("tab-logs");
const tabAccounts = document.getElementById("tab-accounts");
const bulkDeleteWrap = document.getElementById("bulk-delete-wrap");

async function enterLogsView(profile) {
  logsProfile = profile;
  document.getElementById("logs-name").textContent = profile.name;
  document.getElementById("logs-role").textContent = profile.role;
  document.getElementById("logs-scope").textContent =
    profile.role === "admin"
      ? "Viewing all records. You can search, filter, export, and delete."
      : "Viewing records for your assigned students only.";
  document.getElementById("logs-admin-col").hidden = profile.role !== "admin";
  bulkDeleteWrap.hidden = profile.role !== "admin";
  logsTabs.hidden = profile.role !== "admin";
  // Show Manage locations button to admins
  if (profile.role === "admin") {
    const btn = document.getElementById("manage-locations-btn");
    if (btn) btn.style.display = "inline-block";
  }
  showView("logs");
  await loadLogs();
  await loadSummary();
}

async function loadLogs() {
  const startDate = logsStart.value || undefined;
  const endDate = logsEnd.value || undefined;
  allLoadedLogs =
    logsProfile.role === "admin"
      ? await getAllLogs({ startDate, endDate })
      : await getAdviserLogs(logsProfile.uid);
  renderLogs();
}

/**
 * Today's present / checked-out / absent counts.
 * Admin sees the whole student body; an adviser sees only their own students.
 */
async function loadSummary() {
  const today = todayKey();
  const [todaysLogs, roster] =
    logsProfile.role === "admin"
      ? await Promise.all([getLogsForDate(today), getAllUsers()])
      : await Promise.all([
          getAdviserLogs(logsProfile.uid).then((rows) => rows.filter((r) => r.date === today)),
          getStudentsForAdviser(logsProfile.uid)
        ]);

  const students = roster.filter((u) => u.role === "student");
  const present = todaysLogs.filter((l) => l.checkInTime && !l.checkOutTime).length;
  const completed = todaysLogs.filter((l) => l.checkInTime && l.checkOutTime).length;
  const checkedInIds = new Set(todaysLogs.map((l) => l.userId));
  const absent = Math.max(students.length - checkedInIds.size, 0);

  logsSummary.innerHTML = "";
  const cards = [
    { label: logsProfile.role === "admin" ? "Students" : "Assigned students", value: students.length, cls: "" },
    { label: "Present (checked in)", value: present, cls: "summary__card--present" },
    { label: "Completed today", value: completed, cls: "" },
    { label: "Not checked in yet", value: absent, cls: "summary__card--absent" }
  ];
  cards.forEach((c) => {
    const div = document.createElement("div");
    div.className = `summary__card ${c.cls}`;
    div.innerHTML = `<div class="summary__value">${c.value}</div><div class="summary__label">${c.label}</div>`;
    logsSummary.appendChild(div);
  });
}

function renderLogs() {
  const filtered = filterLogsBySearch(allLoadedLogs, logsSearch.value);
  logsTbody.innerHTML = "";
  logsEmpty.hidden = filtered.length > 0;

  filtered.forEach((log) => {
    if (editingLogId === log.id) {
      logsTbody.appendChild(buildEditRow(log));
      return;
    }
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td style="font-family: var(--body)">${escapeHtml(log.name || "—")}</td>
      <td>${escapeHtml(log.idNumber || "—")}</td>
      <td>${escapeHtml(log.date || "—")}</td>
      <td>${fmt(log.checkInTime)}</td>
      <td>${fmt(log.checkOutTime)}</td>
      <td>${escapeHtml(log.checkInLocation || "—")}</td>
      <td>${escapeHtml(log.checkOutLocation || "—")}</td>
    `;
    if (logsProfile.role === "admin") {
      const td = document.createElement("td");
      const editBtn = document.createElement("button");
      editBtn.className = "link-action";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        editingLogId = log.id;
        renderLogs();
      });
      const delBtn = document.createElement("button");
      delBtn.className = "link-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        if (!confirm("Delete this attendance record?")) return;
        await deleteLog(log.id);
        await loadLogs();
        await loadSummary();
      });
      td.appendChild(editBtn);
      td.appendChild(delBtn);
      tr.appendChild(td);
    }
    logsTbody.appendChild(tr);
  });
}

function toDatetimeLocal(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildEditRow(log) {
  const tr = document.createElement("tr");
  tr.className = "edit-row";
  tr.innerHTML = `
    <td style="font-family: var(--body)">${escapeHtml(log.name || "—")}</td>
    <td>${escapeHtml(log.idNumber || "—")}</td>
    <td>${escapeHtml(log.date || "—")}</td>
    <td><input type="datetime-local" id="edit-in" value="${toDatetimeLocal(log.checkInTime)}" /></td>
    <td><input type="datetime-local" id="edit-out" value="${toDatetimeLocal(log.checkOutTime)}" /></td>
    <td><input type="text" class="field__input field__input--inline" id="edit-in-loc" value="${escapeHtml(log.checkInLocation || "")}" /></td>
    <td><input type="text" class="field__input field__input--inline" id="edit-out-loc" value="${escapeHtml(log.checkOutLocation || "")}" /></td>
    <td></td>
  `;
  const actionsTd = tr.lastElementChild;
  const saveBtn = document.createElement("button");
  saveBtn.className = "link-action";
  saveBtn.textContent = "Save";
  saveBtn.addEventListener("click", async () => {
    const inVal = tr.querySelector("#edit-in").value;
    const outVal = tr.querySelector("#edit-out").value;
    await updateAttendanceRecord(log.id, {
      checkInTime: inVal ? new Date(inVal) : null,
      checkOutTime: outVal ? new Date(outVal) : null,
      checkInLocation: tr.querySelector("#edit-in-loc").value,
      checkOutLocation: tr.querySelector("#edit-out-loc").value
    });
    editingLogId = null;
    await loadLogs();
    await loadSummary();
  });
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "link-danger";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", () => {
    editingLogId = null;
    renderLogs();
  });
  actionsTd.appendChild(saveBtn);
  actionsTd.appendChild(cancelBtn);
  return tr;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

document.getElementById("logs-filter").addEventListener("click", () => {
  editingLogId = null;
  loadLogs();
});
logsSearch.addEventListener("input", renderLogs);
document.getElementById("logs-export").addEventListener("click", () => {
  const filtered = filterLogsBySearch(allLoadedLogs, logsSearch.value);
  const csv = toCSV(filtered);
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById("bulk-delete-btn").addEventListener("click", async () => {
  const startDate = logsStart.value || undefined;
  const endDate = logsEnd.value || undefined;
  if (!startDate && !endDate) {
    alert("Set at least one date first, to avoid wiping every record.");
    return;
  }
  if (!confirm(`Delete ALL records from ${startDate || "the beginning"} to ${endDate || "today"}? This cannot be undone.`)) return;
  const count = await deleteLogsInRange(startDate, endDate);
  alert(`Deleted ${count} record(s).`);
  await loadLogs();
  await loadSummary();
});
document.getElementById("logs-logout").addEventListener("click", async () => {
  await logout();
  showPanel(panelLogin);
  showView("login");
});

// ───────────────────────── Tabs (admin only) ─────────────────────────
logsTabs.addEventListener("click", async (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  logsTabs.querySelectorAll(".tab-btn").forEach((b) => b.setAttribute("aria-selected", b === btn));
  const showAccounts = btn.dataset.tab === "accounts";
  tabLogs.hidden = showAccounts;
  tabAccounts.hidden = !showAccounts;
  if (showAccounts) await loadAccounts();
});

// ───────────────────────── Accounts (admin only) ─────────────────────────
let allUsers = [];
const accountsTbody = document.getElementById("accounts-tbody");
const accountsSearch = document.getElementById("accounts-search");

async function loadAccounts() {
  allUsers = await getAllUsers();
  // Build a cached list of advisers for autocomplete and display
  adviserList = allUsers.filter((x) => x.role === "adviser");
  renderAccounts();
}

// Cached adviser list (uid + name)
let adviserList = [];

// Modal wiring for adviser selection
const adviserModal = document.getElementById("adviser-modal");
const adviserModalSelect = document.getElementById("adviser-modal-select");
const adviserModalCancel = document.getElementById("adviser-modal-cancel");
const adviserModalConfirm = document.getElementById("adviser-modal-confirm");
let adviserModalTargetUid = null;

function openAdviserModal(targetUid, currentAdviserId) {
  adviserModalTargetUid = targetUid;
  // populate select
  adviserModalSelect.innerHTML = "";
  const emptyOpt = document.createElement("option");
  emptyOpt.value = "";
  emptyOpt.textContent = "(Unassigned)";
  adviserModalSelect.appendChild(emptyOpt);
  adviserList.forEach((a) => {
    const opt = document.createElement("option");
    opt.value = a.uid;
    opt.textContent = `${a.name} (${a.uid})`;
    if (a.uid === currentAdviserId) opt.selected = true;
    adviserModalSelect.appendChild(opt);
  });
  adviserModal.removeAttribute("hidden");
  adviserModalSelect.focus();
}

adviserModalCancel.addEventListener("click", (e) => {
  e.preventDefault();
  adviserModal.setAttribute("hidden", "");
  adviserModalTargetUid = null;
});

adviserModalConfirm.addEventListener("click", async (e) => {
  e.preventDefault();
  const selected = adviserModalSelect.value || null;
  try {
    if (!adviserModalTargetUid) throw new Error("No target user");
    // Update only the adviser field for the target user
    const userObj = allUsers.find((x) => x.uid === adviserModalTargetUid);
    if (!userObj) throw new Error("User not found");
    await updateUserProfile(adviserModalTargetUid, {
      name: userObj.name,
      role: userObj.role,
      adviserId: selected
    });
    showToast("Adviser updated", "success");
    await loadAccounts();
  } catch (err) {
    console.error("Failed updating adviser:", err);
    showToast("Failed updating adviser: " + (err?.message || err), "error");
  } finally {
    adviserModal.setAttribute("hidden", "");
    adviserModalTargetUid = null;
  }
});

// Small toast helper used by various actions to show transient feedback.
function showToast(message, type = "info", duration = 3000) {
  try {
    const d = document.createElement("div");
    d.className = `toast ${type === "success" ? "toast--success" : type === "error" ? "toast--error" : ""}`;
    d.textContent = message;
    document.body.appendChild(d);
    // Force a layout so the transition will run
    // eslint-disable-next-line no-unused-expressions
    d.offsetHeight;
    d.classList.add("show");
    setTimeout(() => {
      d.classList.remove("show");
      setTimeout(() => d.remove(), 220);
    }, duration);
  } catch (e) {
    // If toast fails for any reason, fall back to alert
    console.error("showToast failed:", e);
    try { alert(message); } catch (e2) { /* ignore */ }
  }
}

// Locations modal wiring
const manageLocationsBtn = document.getElementById("manage-locations-btn");
const locationsModal = document.getElementById("locations-modal");
const locationsList = document.getElementById("locations-list");
const locationsNewName = document.getElementById("locations-new-name");
const locationsAddBtn = document.getElementById("locations-add-btn");
const locationsModalClose = document.getElementById("locations-modal-close");

async function refreshLocationsModal() {
  try {
    if (!locationsModule) {
      locationsModule = await import('./locations.js');
    }
    const rows = await locationsModule.getLocations();
    locationsList.innerHTML = "";
    rows.forEach((r) => {
      const div = document.createElement("div");
      div.style.display = "flex";
      div.style.justifyContent = "space-between";
      div.style.alignItems = "center";
      div.style.padding = "6px 4px";
      div.innerHTML = `<div>${escapeHtml(r.name)} <small style=\"color:var(--text-muted)\">(${r.id})</small></div>`;
      const del = document.createElement("button");
      del.className = "link-danger";
      del.textContent = "Delete";
      del.addEventListener("click", async () => {
        if (!confirm(`Delete location ${r.name}?`)) return;
        try {
          await locationsModule.deleteLocation(r.id);
          showToast("Deleted", "success");
          await loadLocationsIntoGate();
          await refreshLocationsModal();
        } catch (err) {
          console.error("Failed deleting location:", err);
          showToast("Delete failed: " + (err?.message || err), "error");
        }
      });
      div.appendChild(del);
      locationsList.appendChild(div);
    });
  } catch (err) {
    console.error("Failed loading locations for modal:", err);
    locationsList.textContent = "Failed to load locations";
  }
}

manageLocationsBtn?.addEventListener("click", async () => {
  locationsModal.removeAttribute("hidden");
  await refreshLocationsModal();
  locationsNewName.value = "";
});

locationsAddBtn?.addEventListener("click", async () => {
  const name = locationsNewName.value.trim();
  if (!name) return;
  try {
    if (!locationsModule) locationsModule = await import('./locations.js');
    await locationsModule.addLocation(name);
    showToast("Added", "success");
    locationsNewName.value = "";
    await loadLocationsIntoGate();
    await refreshLocationsModal();
  } catch (err) {
    console.error("Failed adding location:", err);
    showToast("Add failed: " + (err?.message || err), "error");
  }
});

locationsModalClose?.addEventListener("click", (e) => {
  e.preventDefault();
  locationsModal.setAttribute("hidden", "");
});

function renderAccounts() {
  const term = accountsSearch.value.trim().toLowerCase();
  const filtered = term
    ? allUsers.filter((u) => u.name?.toLowerCase().includes(term) || u.idNumber?.toLowerCase().includes(term))
    : allUsers;

  accountsTbody.innerHTML = "";
  filtered.forEach((u) => {
    const tr = document.createElement("tr");
    const isActive = u.active !== false;

    const roleSelect = document.createElement("select");
    roleSelect.className = "field__input";
    ["student", "adviser", "admin"].forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r;
      opt.textContent = r;
      opt.selected = u.role === r;
      roleSelect.appendChild(opt);
    });

    // Build the Assigned Adviser display: show name (uid) or a placeholder, plus an Edit button
    const adviserTd = document.createElement("td");

    const adviserDisplay = document.createElement("div");
    adviserDisplay.style.display = "flex";
    adviserDisplay.style.alignItems = "center";
    adviserDisplay.style.gap = "8px";

    const adviserPill = document.createElement("span");
    adviserPill.className = "pill";
    adviserPill.style.fontSize = "0.85rem";
    adviserPill.style.padding = "6px 10px";
    adviserPill.style.background = "transparent";
    adviserPill.style.border = "1px dashed var(--line)";
    adviserPill.style.color = "var(--text)";
    adviserPill.textContent = "—";

    const editAdviserBtn = document.createElement("button");
    editAdviserBtn.className = "link-action";
    editAdviserBtn.textContent = "Edit";

    // Update adviser pill content based on current user data
    function refreshAdviserPill() {
      const aid = u.adviserId;
      if (!aid) {
        adviserPill.textContent = "Unassigned";
      } else {
        const adv = adviserList.find((a) => a.uid === aid);
        adviserPill.textContent = adv ? `${adv.name} (${adv.uid})` : aid;
      }
    }

    // Clicking Edit opens a modal to choose an adviser (admins only; only for students)
    editAdviserBtn.addEventListener("click", (e) => {
      e.preventDefault();
      openAdviserModal(u.uid, u.adviserId);
    });

    adviserDisplay.appendChild(adviserPill);
    adviserDisplay.appendChild(editAdviserBtn);
    adviserTd.appendChild(adviserDisplay);

    // show current adviser info
    refreshAdviserPill();

    const uidTd = document.createElement("td");
    uidTd.textContent = u.uid || "—";

    const nameTd = document.createElement("td");
    nameTd.style.fontFamily = "var(--body)";
    nameTd.textContent = u.name || "—";

    const idTd = document.createElement("td");
    idTd.textContent = u.idNumber || "—";

    const roleTd = document.createElement("td");
    // Prevent an admin from changing their own role
    if (u.uid === logsProfile.uid) {
      roleSelect.disabled = true;
      roleSelect.title = "You cannot change your own role";
    }

    // Enable/disable the Edit adviser button depending on role and current user's privileges
    const canEditAdviser = () => logsProfile && logsProfile.role === "admin" && roleSelect.value === "student";
    editAdviserBtn.disabled = !canEditAdviser();

    roleSelect.addEventListener("change", () => {
      if (!canEditAdviser()) {
        // Clear adviser assignment when role is no longer student
        u.adviserId = null;
        adviserPill.textContent = "Unassigned";
        editAdviserBtn.disabled = true;
      } else {
        editAdviserBtn.disabled = false;
        refreshAdviserPill();
      }
    });

    roleTd.appendChild(roleSelect);

    // adviserTd already built above; skip creating again here

    const statusTd = document.createElement("td");
    const isPending = !isActive && u.selfRegistered;
    const pillClass = isActive ? "pill--active" : isPending ? "pill--pending" : "pill--inactive";
    const pillLabel = isActive ? "Active" : isPending ? "Pending approval" : "Disabled";
    statusTd.innerHTML = `<span class="pill ${pillClass}">${pillLabel}</span>`;

    const actionsTd = document.createElement("td");
    const saveBtn = document.createElement("button");
    saveBtn.className = "link-action";
    saveBtn.textContent = "Save";
    saveBtn.addEventListener("click", async () => {
      try {
        // Immediate feedback: disable the button and show saving state
        saveBtn.disabled = true;
        const prevText = saveBtn.textContent;
        saveBtn.textContent = "Saving…";

        // If this row represents the currently signed-in admin, prevent changing their role.
        const roleToSave = u.uid === logsProfile.uid ? u.role : roleSelect.value;
        // adviserId now comes from the user object (may have been changed via modal)
        const adviserToSave = roleSelect.value === "student" ? u.adviserId || null : null;

        await updateUserProfile(u.uid, {
          name: u.name,
          role: roleToSave,
          adviserId: adviserToSave
        });

        // Notify success with a transient toast
        showToast("Saved", "success");
      } catch (err) {
        console.error("Failed saving user profile:", err);
        showToast("Save failed: " + (err?.message || err), "error");
      } finally {
        // Re-load the accounts list (this will re-render rows)
        await loadAccounts();
      }
    });
    const toggleBtn = document.createElement("button");
    toggleBtn.className = "link-danger";
    toggleBtn.textContent = isActive ? "Disable" : isPending ? "Approve" : "Enable";
    toggleBtn.addEventListener("click", async () => {
      await setUserActive(u.uid, !isActive);
      await loadAccounts();
    });
    actionsTd.appendChild(saveBtn);
    actionsTd.appendChild(toggleBtn);

    tr.append(nameTd, uidTd, idTd, roleTd, adviserTd, statusTd, actionsTd);
    accountsTbody.appendChild(tr);
  });
}

accountsSearch.addEventListener("input", renderAccounts);

// ───────────────────────── Boot: resume session if already signed in ─────────────────────────
watchAuthState((profile) => {
  if (profile) {
    routeByRole(profile);
  } else {
    // No authenticated profile — clear any UI state that may reference a stale profile
    currentProfile = null;
    currentRecord = null;
    showPanel(panelLogin);
    showView("login");
  }
});

// Load locations for the gate on startup
loadLocationsIntoGate().catch((e) => console.error('Failed initial load of locations:', e));