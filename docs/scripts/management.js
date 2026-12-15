const LOGIN_URL = "index.html";

const MANAGEMENT_APPS = [
    {
        id: "shifts",
        title: "Nurse Shifts & Wards",
        scope: "Shift Manager",
        description: "View nurses and assign or update ward assignments and shift hours.",
        href: "management-shifts.html",
        shiftManagerOnly: true,
        nonShiftManagerOnly: false,
    },
    {
        id: "register-staff",
        title: "Register Staff",
        scope: "Management Staff",
        description: "Register new users into the clinic as Doctor, Nurse, or Management staff.",
        href: "management-register-staff.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
    {
        id: "users",
        title: "Users & Accounts",
        scope: "Management Staff",
        description: "View all users and their details, update account fields, or delete user accounts.",
        href: "management-users.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
    {
        id: "appointments",
        title: "Appointments",
        scope: "Management Staff",
        description: "Review and edit clinic appointments, doctors, rooms, times, and statuses.",
        href: "management-appointments.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
    {
        id: "records",
        title: "Medical Records",
        scope: "Management Staff",
        description: "View and update patient medical records, diagnoses, notes, and linked visits.",
        href: "management-records.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
    {
        id: "facilities",
        title: "Wards & Rooms",
        scope: "Management Staff",
        description: "Create and delete clinic wards and examination/treatment rooms.",
        href: "management-facilities.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
    {
        id: "org",
        title: "Specializations & Departments",
        scope: "Management Staff",
        description: "Create and delete medical specializations and management departments.",
        href: "management-org.html",
        shiftManagerOnly: false,
        nonShiftManagerOnly: true,
    },
];

function showAlert(message, isError = false) {
    const alertBox = document.getElementById("alert-box");
    if (!alertBox) return;
    alertBox.hidden = false;
    alertBox.textContent = message;
    alertBox.dataset.type = isError ? "error" : "info";
}

function hideAlert() {
    const alertBox = document.getElementById("alert-box");
    if (!alertBox) return;
    alertBox.hidden = true;
    alertBox.textContent = "";
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

async function parseJsonSafe(res) {
    const text = await res.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return { detail: text };
    }
}

async function detectManagerContext() {
    let departmentName = "";
    let userName = "";
    let userEmail = "";

    const token = localStorage.getItem("token");
    if (token && token.includes(":")) {
        const idx = token.indexOf(":");
        const userId = Number(token.slice(0, idx).trim());
        const code = token.slice(idx + 1).trim();
        if (Number.isInteger(userId) && userId > 0 && code) {
            try {
                const res = await sendRequest("/auth/verify-code", {
                    method: "POST",
                    skipVerify: true,
                    body: { user_id: userId, code },
                });
                if (res.ok) {
                    const data = await parseJsonSafe(res);
                    const user = data?.user || {};
                    userName = user.name || "";
                    userEmail = user.email || "";
                    departmentName =
                        user.managementDepartment ||
                        user.management_department ||
                        user.departmentName ||
                        user.department_name ||
                        "";
                }
            } catch {
                // Ignore verify-code fallback issues
            }
        }
    }

    let isShiftManager = departmentName.trim().toLowerCase() === "shift manager";
    let detectedNonShift = false;

    if (!departmentName) {
        try {
            const probe = await sendRequest("/management/users");
            if (probe.ok) {
                detectedNonShift = true;
                isShiftManager = false;
            } else if (probe.status === 403) {
                isShiftManager = true;
            }
        } catch {
            // Leave as unknown/default
        }
    }

    return {
        userName,
        userEmail,
        departmentName: departmentName || (isShiftManager ? "Shift Manager" : detectedNonShift ? "Management" : ""),
        isShiftManager,
        detectedNonShift,
    };
}

function renderManagerContext(ctx) {
    const cardEl = document.getElementById("manager-role-card");
    const subtitleEl = document.getElementById("manager-subtitle");
    if (!cardEl) return;

    const nameText = escapeHtml(ctx.userName || "Management User");
    const emailText = escapeHtml(ctx.userEmail || "");
    const deptText = escapeHtml(ctx.departmentName || "Unassigned Department");

    if (subtitleEl) {
        subtitleEl.textContent = ctx.departmentName
            ? `${ctx.departmentName} — Choose a management app`
            : "Choose a management app";
    }

    const accessSummary = ctx.isShiftManager
        ? "Shift Manager access: assign and update nurse wards and shift hours."
        : "Management access: manage staff registration, users, appointments, medical records, wards/rooms, and specializations/departments (excluding nurse shifts).";

    cardEl.innerHTML = `
    <article>
      <p class="app-meta"><strong>Signed in as:</strong> ${nameText}${emailText ? ` (${emailText})` : ""}</p>
      <p class="app-meta"><strong>Department:</strong> ${deptText}</p>
      <p class="app-meta"><small>${escapeHtml(accessSummary)}</small></p>
    </article>
  `;
}

function renderAppsList(ctx) {
    const container = document.getElementById("apps-container");
    if (!container) return;

    const visibleApps = MANAGEMENT_APPS.filter((app) => {
        if (ctx.departmentName) {
            if (ctx.isShiftManager) return app.shiftManagerOnly;
            return app.nonShiftManagerOnly;
        }
        return true;
    });

    const cardsHtml = visibleApps
        .map((app) => {
            const title = escapeHtml(app.title);
            const scope = escapeHtml(app.scope);
            const desc = escapeHtml(app.description);
            const href = escapeHtml(app.href);

            return `
        <article class="app-card">
          <div>
            <header>
              <strong>${title}</strong>
              <p class="app-meta"><small>${scope}</small></p>
            </header>
            <p class="app-meta">${desc}</p>
          </div>
          <footer class="app-footer">
            <a href="${href}" role="button" class="outline">Open ${title}</a>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="apps-grid">${cardsHtml}</div>`;
}

function bindLogout() {
    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindLogout();
    try {
        const ctx = await detectManagerContext();
        renderManagerContext(ctx);
        renderAppsList(ctx);
    } catch (err) {
        if (err.message !== "Unauthorized") {
            showAlert(err.message || "Failed to load management apps", true);
        }
    }
});