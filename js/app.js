import { login, logout, watchAuthState, registerAccount, requestPasswordReset } from "./auth.js?v=20260804-2";
import { getTodayRecord, checkIn, checkOut } from "./attendance.js?v=20260804-2";
let locationsModule = null;
import {
  getAdviserLogs,
  getAllLogs,
  getLogsForDate,
  filterLogsBySearch,
  deleteLog,
  deleteLogsInRange,
  updateAttendanceRecord,
  toCSV
} from "./logs.js?v=20260804-2";
import { getAllUsers, getStudentsForAdviser, updateUserProfile, setUserActive, deleteUserProfile } from "./users.js?v=20260804-2";

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function refreshIcons() {
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function setupMobileSidebar(menuBtnId, sidebarId, overlayId) {
  const menuBtn = document.getElementById(menuBtnId);
  const sidebar = document.getElementById(sidebarId);
  const overlay = document.getElementById(overlayId);
  if (!menuBtn || !sidebar || !overlay) return;
  menuBtn.addEventListener("click", () => {
    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
  });
  overlay.addEventListener("click", () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  });
}

setupMobileSidebar("gate-menu-btn", "gate-sidebar", "gate-sidebar-overlay");
setupMobileSidebar("logs-menu-btn", "logs-sidebar", "logs-sidebar-overlay");
refreshIcons();

const views = {
  login: document.getElementById("view-login"),
  gate: document.getElementById("view-gate"),
  logs: document.getElementById("view-logs")
};
function showView(name) {
  Object.entries(views).forEach(([key, el]) => (el.hidden = key !== name));
}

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
  submitBtn.textContent = "Sign in";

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
  forgotMessage.textContent = "If that email is registered, a reset link is on its way.";
  forgotMessage.hidden = false;
  forgotForm.reset();
});

let currentProfile = null;
let currentRecord = null;

const gateBar = document.getElementById("gate-bar");
const gateBarLabel = document.getElementById("gate-bar-label");
const gateHint = document.getElementById("gate-hint");
const gateAction = document.getElementById("gate-action");
const gateLocationSelect = document.getElementById("gate-location-select");
const gateLocationCustom = document.getElementById("gate-location-custom");

let locationsMap = new Map();

async function loadLocationsIntoGate() {
  try {
    if (!locationsModule) {
      locationsModule = await import('./locations.js');
    }
    const rows = await locationsModule.getLocations();
    locationsMap = new Map(rows.map((r) => [r.id, r]));
    gateLocationSelect.innerHTML = "";
    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = "Unspecified";
    gateLocationSelect.appendChild(opt0);
    rows.filter((r) => r.active !== false).forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = r.name;
      gateLocationSelect.appendChild(opt);
    });
    const optOther = document.createElement("option");
    optOther.value = "__other";
    optOther.textContent = "Other...";
    gateLocationSelect.appendChild(optOther);
    gateLocationCustom.hidden = true;
  } catch (err) {
    console.error("Failed to load locations:", err);
    gateLocationSelect.innerHTML = "<option value=\"\">Main Gate</option><option value=\"__other\">Other...</option>";
  }
}

function getSelectedLocation() {
  const sel = gateLocationSelect?.value || "";
  const custom = gateLocationCustom?.value?.trim() || "";
  if (sel === "__other") return { id: null, name: custom || "Unspecified" };
  if (!sel) return custom ? { id: null, name: custom } : { id: null, name: "Unspecified" };
  const entry = locationsMap.get(sel);
  return entry ? { id: entry.id, name: entry.name || "Unspecified" } : { id: null, name: custom || sel || "Unspecified" };
}

gateLocationSelect?.addEventListener("change", () => {
  if (gateLocationSelect.value === "__other") {
    gateLocationCustom.hidden = false;
    gateLocationCustom.focus();
  } else {
    gateLocationCustom.hidden = true;
  }
});

const gateToday = document.getElementById("gate-today");
const gateStatusShort = document.getElementById("gate-status-short");
const gateBarBadgeText = document.getElementById("gate-bar-badge-text");

function setGateStatus(label, short, badge) {
  gateBarLabel.textContent = label;
  if (gateStatusShort) gateStatusShort.textContent = short;
  if (gateBarBadgeText) gateBarBadgeText.textContent = badge;
}

async function enterGateView(profile) {
  if (!profile || !profile.uid) {
    alert('Your profile is missing a user identifier (uid). Please contact an administrator.');
    console.error('Cannot enter gate view: profile.uid is missing', profile);
    return;
  }
  currentProfile = profile;
  document.getElementById("gate-name").textContent = profile.name;
  document.getElementById("gate-idnum").textContent = profile.idNumber;
  document.getElementById("gate-hero-name").textContent = profile.name;
  document.getElementById("gate-hero-id").textContent = profile.idNumber || "Student";
  showView("gate");
  refreshIcons();
  await loadLocationsIntoGate();
  await refreshGateState();
}

async function refreshGateState() {
  if (!currentProfile || !currentProfile.uid) {
    gateBar.dataset.state = "closed";
    setGateStatus("Profile incomplete", "Error", "Inactive");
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
    setGateStatus("Not checked in yet", "Out", "Closed");
    gateHint.textContent = "Confirm your location, then check in.";
    gateAction.textContent = "Check in";
    gateAction.dataset.action = "in";
    gateAction.disabled = false;
    gateToday.hidden = true;
    document.getElementById("gate-in-time").textContent = "—";
    document.getElementById("gate-out-time").textContent = "—";
  } else if (currentRecord.checkInTime && !currentRecord.checkOutTime) {
    gateBar.dataset.state = "open";
    setGateStatus("Checked in — gate open", "In", "Open");
    gateHint.textContent = "Check out when you leave.";
    gateAction.textContent = "Check out";
    gateAction.dataset.action = "out";
    gateAction.disabled = false;
    showTodayTimes();
  } else {
    gateBar.dataset.state = "done";
    setGateStatus("Done for today", "Done", "Complete");
    gateHint.textContent = "You've already checked in and out today.";
    gateAction.disabled = true;
    showTodayTimes();
  }
  refreshIcons();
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
    console.log('DEBUG: auth.currentUser?.uid =', firebaseAuth.currentUser?.uid);
    console.log('DEBUG: currentProfile =', currentProfile);

    if (!firebaseAuth.currentUser) {
      alert('Your session is not signed in. Please sign out and sign in again.');
      showPanel(panelLogin);
      showView('login');
      return;
    }

    if (!currentProfile || !currentProfile.uid) {
      throw new Error('Profile is incomplete — missing uid');
    }
    if (firebaseAuth.currentUser.uid !== currentProfile.uid) {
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
    console.error('Attendance action failed:', err?.code || 'no-code', err?.message || err, err?.stack || '');
    alert('Could not complete attendance action: ' + (err?.code ? err.code + ' - ' : '') + (err?.message || err.toString()));
  } finally {
    try {
      await refreshGateState();
    } catch (err) {
      console.error('refreshGateState failed:', err);
      gateBar.dataset.state = "closed";
      setGateStatus("Error checking status", "Error", "Error");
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
const tabDashboard = document.getElementById("tab-dashboard");
const tabLogs = document.getElementById("tab-logs");
const tabAccounts = document.getElementById("tab-accounts");
const bulkDeleteWrap = document.getElementById("bulk-delete-wrap");
const logsPageTitle = document.getElementById("logs-page-title");
const attendanceChart = document.getElementById("attendance-chart");
const logsSidebarNav = document.getElementById("logs-sidebar-nav");

const TAB_TITLES = { dashboard: "Dashboard", logs: "Logs", accounts: "Accounts" };

function switchLogsTab(tab) {
  tabDashboard.hidden = tab !== "dashboard";
  tabLogs.hidden = tab !== "logs";
  tabAccounts.hidden = tab !== "accounts";
  if (logsPageTitle) logsPageTitle.textContent = TAB_TITLES[tab] || "Dashboard";
  logsTabs.querySelectorAll(".tab-btn").forEach((b) => {
    b.setAttribute("aria-selected", b.dataset.tab === tab ? "true" : "false");
  });
  logsSidebarNav?.querySelectorAll(".sidebar__link[data-tab]").forEach((link) => {
    link.classList.toggle("sidebar__link--active", link.dataset.tab === tab);
  });
  refreshIcons();
}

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
  logsTabs.hidden = false;

  const isAdmin = profile.role === "admin";
  logsSidebarNav?.querySelectorAll(".sidebar__link--admin").forEach((el) => {
    el.hidden = !isAdmin;
  });
  const manageBtn = document.getElementById("manage-locations-btn");
  if (manageBtn) manageBtn.hidden = !isAdmin;

  switchLogsTab("dashboard");
  showView("logs");
  refreshIcons();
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
    {
      label: logsProfile.role === "admin" ? "Students" : "Assigned students",
      suffix: "Total",
      desc: "Enrolled in your scope",
      value: students.length,
      cls: "summary__card--students",
      icon: "users"
    },
    {
      label: "Present",
      suffix: "Checked in",
      desc: "Currently on campus today",
      value: present,
      cls: "summary__card--present",
      icon: "user-check"
    },
    {
      label: "Completed",
      suffix: "Today",
      desc: "Checked in and out today",
      value: completed,
      cls: "summary__card--completed",
      icon: "calendar-check"
    },
    {
      label: "Not checked in",
      suffix: "Yet",
      desc: "No check-in recorded today",
      value: absent,
      cls: "summary__card--absent",
      icon: "bell"
    }
  ];
  cards.forEach((c) => {
    const div = document.createElement("div");
    div.className = `summary__card ${c.cls}`;
    div.innerHTML = `
      <div class="summary__card-icon"><i data-lucide="${c.icon}"></i></div>
      <div class="summary__card-head">
        <div class="summary__value">${c.value}</div>
        <span class="summary__suffix">${c.suffix}</span>
      </div>
      <p class="summary__label">${c.label}</p>
      <p class="summary__desc">${c.desc}</p>
    `;
    logsSummary.appendChild(div);
  });

  renderDonutChart({ present, completed, absent, total: students.length });
  refreshIcons();
}

function renderDonutChart({ present, completed, absent, total }) {
  if (!attendanceChart) return;
  const segments = [
    { value: present, color: "#22C55E", label: "Present" },
    { value: completed, color: "#7C3AED", label: "Completed" },
    { value: absent, color: "#F59E0B", label: "Not checked in" }
  ];
  const sum = segments.reduce((a, s) => a + s.value, 0) || 1;
  const r = 80;
  const cx = 100;
  const cy = 100;
  const stroke = 28;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  const arcs = segments.map((s) => {
    const pct = s.value / sum;
    const dash = pct * circumference;
    const gap = circumference - dash;
    const arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${dash} ${gap}" stroke-dashoffset="${-offset}" stroke-linecap="butt"/>`;
    offset += dash;
    return arc;
  }).join("");

  const legend = segments.map((s) => `
    <div class="chart-legend__item">
      <span class="chart-legend__dot" style="background:${s.color}"></span>
      <span>${s.label}</span>
      <span class="chart-legend__value">${s.value}</span>
    </div>
  `).join("");

  attendanceChart.innerHTML = `
    <div class="donut-chart">
      <svg viewBox="0 0 200 200">${arcs}</svg>
      <div class="donut-chart__center">
        <span class="donut-chart__total">${total}</span>
        <span class="donut-chart__label">Students</span>
      </div>
    </div>
    <div class="chart-legend">${legend}</div>
  `;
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
    const inLocation = log.checkInLocation ?? log.checkInLocationName ?? "Unspecified";
    const outLocation = log.checkOutLocation ?? log.checkOutLocationName ?? "Unspecified";
    tr.innerHTML = `
      <td style="font-family: var(--body)">${escapeHtml(log.name || "—")}</td>
      <td>${escapeHtml(log.idNumber || "—")}</td>
      <td>${escapeHtml(log.date || "—")}</td>
      <td>${fmt(log.checkInTime)}</td>
      <td>${fmt(log.checkOutTime)}</td>
      <td>${escapeHtml(inLocation)}</td>
      <td>${escapeHtml(outLocation)}</td>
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
  const inLocation = log.checkInLocation ?? log.checkInLocationName ?? "";
  const outLocation = log.checkOutLocation ?? log.checkOutLocationName ?? "";
  tr.innerHTML = `
    <td style="font-family: var(--body)">${escapeHtml(log.name || "—")}</td>
    <td>${escapeHtml(log.idNumber || "—")}</td>
    <td>${escapeHtml(log.date || "—")}</td>
    <td><input type="datetime-local" id="edit-in" value="${toDatetimeLocal(log.checkInTime)}" /></td>
    <td><input type="datetime-local" id="edit-out" value="${toDatetimeLocal(log.checkOutTime)}" /></td>
    <td><input type="text" class="field__input field__input--inline" id="edit-in-loc" value="${escapeHtml(inLocation)}" /></td>
    <td><input type="text" class="field__input field__input--inline" id="edit-out-loc" value="${escapeHtml(outLocation)}" /></td>
    <td></td>
  `;
  const actionsTd = tr.lastElementChild;
  const saveBtn = document.createElement("button");
  saveBtn.className = "link-action";
  saveBtn.textContent = "Save";
  saveBtn.addEventListener("click", async () => {
    const inVal = tr.querySelector("#edit-in").value;
    const outVal = tr.querySelector("#edit-out").value;
    const inLocationValue = tr.querySelector("#edit-in-loc").value;
    const outLocationValue = tr.querySelector("#edit-out-loc").value;
    await updateAttendanceRecord(log.id, {
      checkInTime: inVal ? new Date(inVal) : null,
      checkOutTime: outVal ? new Date(outVal) : null,
      checkInLocation: inLocationValue,
      checkOutLocation: outLocationValue,
      checkInLocationName: inLocationValue,
      checkOutLocationName: outLocationValue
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

logsTabs.addEventListener("click", async (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  const tab = btn.dataset.tab;
  switchLogsTab(tab);
  if (tab === "accounts") await loadAccounts();
});

logsSidebarNav?.addEventListener("click", async (e) => {
  const link = e.target.closest(".sidebar__link[data-tab]");
  if (!link) return;
  const tab = link.dataset.tab;
  switchLogsTab(tab);
  if (tab === "accounts") await loadAccounts();
  document.getElementById("logs-sidebar")?.classList.remove("open");
  document.getElementById("logs-sidebar-overlay")?.classList.remove("show");
});

let allUsers = [];
const accountsTbody = document.getElementById("accounts-tbody");
const accountsSearch = document.getElementById("accounts-search");

async function loadAccounts() {
  allUsers = await getAllUsers();
  adviserList = allUsers.filter((x) => x.role === "adviser");
  renderAccounts();
}

let adviserList = [];

const adviserModal = document.getElementById("adviser-modal");
const adviserModalSelect = document.getElementById("adviser-modal-select");
const adviserModalCancel = document.getElementById("adviser-modal-cancel");
const adviserModalConfirm = document.getElementById("adviser-modal-confirm");
let adviserModalTargetUid = null;

function openAdviserModal(targetUid, currentAdviserId) {
  adviserModalTargetUid = targetUid;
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

function showToast(message, type = "info", duration = 3000) {
  try {
    const d = document.createElement("div");
    d.className = `toast ${type === "success" ? "toast--success" : type === "error" ? "toast--error" : ""}`;
    d.textContent = message;
    document.body.appendChild(d);
    d.offsetHeight;
    d.classList.add("show");
    setTimeout(() => {
      d.classList.remove("show");
      setTimeout(() => d.remove(), 220);
    }, duration);
  } catch (e) {
    console.error("showToast failed:", e);
    try { alert(message); } catch (e2) { /* ignore */ }
  }
}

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
      div.innerHTML = `<div>${escapeHtml(r.name)} <small style="color:var(--text-muted)">(${r.id})</small></div>`;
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

document.getElementById("sidebar-locations-btn")?.addEventListener("click", () => {
  manageLocationsBtn?.click();
  document.getElementById("logs-sidebar")?.classList.remove("open");
  document.getElementById("logs-sidebar-overlay")?.classList.remove("show");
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

    function refreshAdviserPill() {
      const aid = u.adviserId;
      if (!aid) {
        adviserPill.textContent = "Unassigned";
      } else {
        const adv = adviserList.find((a) => a.uid === aid);
        adviserPill.textContent = adv ? `${adv.name} (${adv.uid})` : aid;
      }
    }

    editAdviserBtn.addEventListener("click", (e) => {
      e.preventDefault();
      openAdviserModal(u.uid, u.adviserId);
    });

    adviserDisplay.appendChild(adviserPill);
    adviserDisplay.appendChild(editAdviserBtn);
    adviserTd.appendChild(adviserDisplay);

    refreshAdviserPill();

    const uidTd = document.createElement("td");
    uidTd.textContent = u.uid || "—";

    const nameTd = document.createElement("td");
    nameTd.style.fontFamily = "var(--body)";
    nameTd.textContent = u.name || "—";

    const idTd = document.createElement("td");
    idTd.textContent = u.idNumber || "—";

    const roleTd = document.createElement("td");
    if (u.uid === logsProfile.uid) {
      roleSelect.disabled = true;
      roleSelect.title = "You cannot change your own role";
    }

    const canEditAdviser = () => logsProfile && logsProfile.role === "admin" && roleSelect.value === "student";
    editAdviserBtn.disabled = !canEditAdviser();

    roleSelect.addEventListener("change", () => {
      if (!canEditAdviser()) {
        u.adviserId = null;
        adviserPill.textContent = "Unassigned";
        editAdviserBtn.disabled = true;
      } else {
        editAdviserBtn.disabled = false;
        refreshAdviserPill();
      }
    });

    roleTd.appendChild(roleSelect);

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
        saveBtn.disabled = true;
        const prevText = saveBtn.textContent;
        saveBtn.textContent = "Saving…";

        const roleToSave = u.uid === logsProfile.uid ? u.role : roleSelect.value;
        const adviserToSave = roleSelect.value === "student" ? u.adviserId || null : null;

        await updateUserProfile(u.uid, {
          name: u.name,
          role: roleToSave,
          adviserId: adviserToSave
        });

        showToast("Saved", "success");
      } catch (err) {
        console.error("Failed saving user profile:", err);
        showToast("Save failed: " + (err?.message || err), "error");
      } finally {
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

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "link-danger";
    deleteBtn.textContent = "Delete";
    if (u.uid === logsProfile.uid) {
      deleteBtn.disabled = true;
      deleteBtn.title = "You cannot delete your own account";
    } else {
      deleteBtn.addEventListener("click", async () => {
        if (!confirm(`Delete ${u.name || u.idNumber}? They lose access immediately. For full removal also run: node delete-user.js --uid ${u.uid}`)) return;
        try {
          await deleteUserProfile(u.uid);
          showToast("Account deleted", "success");
        } catch (err) {
          console.error("Failed deleting user:", err);
          showToast("Delete failed: " + (err?.message || err), "error");
        } finally {
          await loadAccounts();
        }
      });
    }
    actionsTd.appendChild(deleteBtn);

    tr.append(nameTd, uidTd, idTd, roleTd, adviserTd, statusTd, actionsTd);
    accountsTbody.appendChild(tr);
  });
}

accountsSearch.addEventListener("input", renderAccounts);

watchAuthState((profile) => {
  if (profile) {
    routeByRole(profile);
  } else {
    currentProfile = null;
    currentRecord = null;
    showPanel(panelLogin);
    showView("login");
  }
});

loadLocationsIntoGate().catch((e) => console.error('Failed initial load of locations:', e));