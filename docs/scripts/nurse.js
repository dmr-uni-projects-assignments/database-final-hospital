const LOGIN_URL = "index.html";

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

function renderNurseProfile(assignment) {
    const container = document.getElementById("nurse-info-container");
    const subtitle = document.getElementById("nurse-subtitle");
    if (!container) return;

    if (!assignment || typeof assignment !== "object") {
        container.innerHTML =
            "<article><p>Nurse assignment details unavailable.</p></article>";
        return;
    }

    const name = escapeHtml(assignment.nurseName ?? assignment.name ?? "Nurse");
    const email = escapeHtml(assignment.email ?? "");
    const shiftHours = escapeHtml(assignment.shiftHours ?? assignment.shift_hours ?? "-");
    const wardNo = escapeHtml(assignment.wardNo ?? assignment.ward_no ?? "-");
    const wardName = escapeHtml(assignment.wardName ?? assignment.ward_name ?? "");
    const floor = escapeHtml(assignment.floor ?? "-");

    if (subtitle) {
        subtitle.textContent = `${name} · Shift: ${shiftHours} · Ward ${wardNo}${wardName ? ` (${wardName})` : ""}`;
    }

    container.innerHTML = `
        <article>
            <p class="card-meta"><strong>Nurse:</strong> ${name}${email ? ` (${email})` : ""}</p>
            <p class="card-meta"><strong>Shift Hours:</strong> ${shiftHours}</p>
            <p class="card-meta"><strong>Assigned Ward:</strong> Ward ${wardNo}${wardName ? ` — ${wardName}` : ""} (Floor ${floor})</p>
        </article>
    `;
}

async function loadNurseProfile() {
    const container = document.getElementById("nurse-info-container");
    try {
        const res = await sendRequest("/nurses/me/assignment");
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load nurse assignment.")}</p></article>`;
            }
            return;
        }
        renderNurseProfile(data?.assignment || data?.nurse || data?.profile || null);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load nurse assignment.")}</p></article>`;
        }
    }
}

function bindTopBarActions() {
    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadNurseProfile();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindTopBarActions();
    await loadNurseProfile();
});