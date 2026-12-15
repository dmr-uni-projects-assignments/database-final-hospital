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

function formatHour(aptHour) {
    if (aptHour === null || aptHour === undefined || aptHour === "") {
        return "-";
    }

    if (typeof aptHour === "number" || /^\d+$/.test(String(aptHour).trim())) {
        const totalSeconds = Number(aptHour);
        if (!Number.isNaN(totalSeconds) && totalSeconds >= 0) {
            const hours = Math.floor(totalSeconds / 3600) % 24;
            return `${String(hours).padStart(2, "0")}:00`;
        }
    }

    const raw = String(aptHour).trim();

    const timeMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
    if (timeMatch) {
        const hour = String(Number(timeMatch[1]) % 24).padStart(2, "0");
        return `${hour}:00`;
    }

    return raw;
}

function renderMedicalRecords(records) {
    const container = document.getElementById("records-container");
    if (!container) return;

    if (!Array.isArray(records) || records.length === 0) {
        container.innerHTML = "<article><p>No medical records found.</p></article>";
        return;
    }

    const cardsHtml = records
        .map((rec) => {
            const recordId = escapeHtml(rec.recordId ?? "-");
            const createdDate = escapeHtml(rec.createdDate ?? "-");
            const diagnosis = escapeHtml(rec.diagnosis ?? "-");
            const notes = escapeHtml(rec.notes ? String(rec.notes) : "-");
            const doctorName = escapeHtml(rec.doctorName ?? "-");
            const specialization = escapeHtml(rec.specializationName ?? "");
            const aptDate = escapeHtml(rec.aptDate ?? "-");
            const aptHour = escapeHtml(formatHour(rec.aptHour));

            const doctorLabel = specialization
                ? `${doctorName} (${specialization})`
                : doctorName;

            const aptLabel =
                rec.appointmentId !== null && rec.appointmentId !== undefined
                    ? `#${escapeHtml(rec.appointmentId)} (${aptDate}${aptHour ? ` · ${aptHour}` : ""})`
                    : "Unassigned";

            return `
        <article class="record-card">
          <div>
            <header>
              <strong>Record #${recordId}</strong>
              <p class="record-meta"><small>Created: ${createdDate}</small></p>
            </header>
            <p class="record-meta"><strong>Diagnosis:</strong> ${diagnosis}</p>
            <p class="record-meta"><strong>Notes:</strong> ${notes}</p>
            <p class="record-meta"><strong>Doctor:</strong> ${doctorLabel}</p>
            <p class="record-meta"><strong>Appointment:</strong> ${aptLabel}</p>
          </div>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="records-grid">${cardsHtml}</div>`;
}

async function loadMedicalRecords() {
    const container = document.getElementById("records-container");
    try {
        const res = await sendRequest("/patients/me/medical-records");
        const data = await parseJsonSafe(res);

        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load medical records.")}</p></article>`;
            }
            return;
        }

        const records = Array.isArray(data)
            ? data
            : data?.medical_records || data?.records || [];
        renderMedicalRecords(records);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load medical records.")}</p></article>`;
        }
    }
}

function bindLogout() {
    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindLogout();
    await loadMedicalRecords();
});