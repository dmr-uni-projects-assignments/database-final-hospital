const LOGIN_URL = "index.html";

let allRecords = [];

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function showAlert(message, isError = false, targetId = "alert-box") {
    const alertBox = document.getElementById(targetId);
    if (!alertBox) return;
    alertBox.hidden = false;
    alertBox.textContent = message;
    alertBox.dataset.type = isError ? "error" : "info";
}

function hideAlert(targetId = "alert-box") {
    const alertBox = document.getElementById(targetId);
    if (!alertBox) return;
    alertBox.hidden = true;
    alertBox.textContent = "";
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

function extractRecordsList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.medical_records)) return data.medical_records;
    if (Array.isArray(data?.records)) return data.records;
    if (Array.isArray(data?.medicalRecords)) return data.medicalRecords;
    return [];
}

function getFilteredRecords() {
    const query = (document.getElementById("record-search")?.value || "").trim().toLowerCase();
    if (!query) return allRecords;

    return allRecords.filter((rec) => {
        const haystack = [
            rec.recordId,
            rec.patientId,
            rec.patientName,
            rec.appointmentId,
            rec.createdDate,
            rec.diagnosis,
            rec.notes,
        ]
            .filter((v) => v !== null && v !== undefined)
            .join(" ")
            .toLowerCase();

        return haystack.includes(query);
    });
}

function renderRecords(records) {
    const container = document.getElementById("records-container");
    if (!container) return;

    if (!Array.isArray(records) || records.length === 0) {
        container.innerHTML = "<article><p>No matching medical records found.</p></article>";
        return;
    }

    const cardsHtml = records
        .map((rec) => {
            const recId = rec.recordId ?? rec.record_id ?? rec.id;
            const patientId = rec.patientId ?? rec.patient_id ?? "-";
            const patientName = rec.patientName ?? rec.patient_name ?? "";
            const patientLabel = escapeHtml(
                patientName ? `${patientName} (#${patientId})` : `Patient #${patientId}`
            );

            const aptId = rec.appointmentId ?? rec.appointment_id;
            const aptLabel =
                aptId !== null && aptId !== undefined && aptId !== ""
                    ? `Appointment #${escapeHtml(aptId)}`
                    : "Unlinked";

            const createdDate = escapeHtml(rec.createdDate ?? rec.created_date ?? "-");
            const diagnosis = escapeHtml(rec.diagnosis ?? "-");
            const notes = escapeHtml(rec.notes ?? "-");

            return `
        <article class="record-card">
          <div>
            <header>
              <strong>Record #${escapeHtml(recId ?? "-")}</strong>
              <p class="card-meta"><small>Created: ${createdDate} · ${aptLabel}</small></p>
            </header>
            <p class="card-meta"><strong>Patient:</strong> ${patientLabel}</p>
            <p class="card-meta"><strong>Diagnosis:</strong> ${diagnosis}</p>
            <p class="card-meta"><strong>Notes:</strong> ${notes}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="outline edit-record-btn"
              data-record-id="${escapeHtml(recId)}"
            >
              Edit Record
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="records-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".edit-record-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const recId = Number(btn.dataset.recordId);
            const target = allRecords.find(
                (item) => Number(item.recordId ?? item.record_id ?? item.id) === recId
            );
            if (target) openEditRecordModal(target);
        });
    });
}

function openEditRecordModal(rec) {
    const dialog = document.getElementById("edit-record-dialog");
    if (!dialog || !rec) return;

    hideAlert("modal-alert-box");

    const recId = rec.recordId ?? rec.record_id ?? rec.id;
    const patientId = rec.patientId ?? rec.patient_id ?? "-";
    const patientName = rec.patientName ?? rec.patient_name ?? "";
    const aptId = rec.appointmentId ?? rec.appointment_id;

    document.getElementById("edit-record-title").textContent = `Edit Medical Record #${recId}`;
    document.getElementById("edit-record-subtitle").textContent =
        patientName ? `Patient: ${patientName} (#${patientId})` : `Patient #${patientId}`;

    document.getElementById("edit-record-id").value = String(recId ?? "");
    document.getElementById("edit-record-diagnosis").value = rec.diagnosis ?? "";
    document.getElementById("edit-record-notes").value = rec.notes ?? "";
    document.getElementById("edit-record-created-date").value =
        rec.createdDate ?? rec.created_date ?? "";
    document.getElementById("edit-record-appointment-id").value =
        aptId !== null && aptId !== undefined ? String(aptId) : "";

    if (typeof dialog.showModal === "function") {
        dialog.showModal();
    }
}

async function loadRecords() {
    const container = document.getElementById("records-container");
    try {
        const res = await sendRequest("/management/medical-records");
        if (res.status === 404 || res.status === 405) {
            allRecords = [];
            renderRecords([]);
            return;
        }

        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load medical records.")}</p></article>`;
            }
            return;
        }

        allRecords = extractRecordsList(data);
        renderRecords(getFilteredRecords());
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load medical records.")}</p></article>`;
        }
    }
}

function bindEvents() {
    document.getElementById("record-search")?.addEventListener("input", () => {
        renderRecords(getFilteredRecords());
    });

    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadRecords();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });

    const dialog = document.getElementById("edit-record-dialog");
    const closeBtn = document.getElementById("close-edit-record-btn");
    const cancelBtn = document.getElementById("cancel-edit-record-btn");
    const form = document.getElementById("edit-record-form");
    const saveBtn = document.getElementById("save-record-btn");

    closeBtn?.addEventListener("click", () => dialog?.close());
    cancelBtn?.addEventListener("click", () => dialog?.close());

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");
        hideAlert("alert-box");

        const recordId = Number(document.getElementById("edit-record-id")?.value);
        const diagnosis = document.getElementById("edit-record-diagnosis")?.value.trim();
        const notesRaw = document.getElementById("edit-record-notes")?.value.trim();
        const createdDate = document.getElementById("edit-record-created-date")?.value;
        const aptRaw = document.getElementById("edit-record-appointment-id")?.value.trim();

        if (!recordId || !diagnosis || !createdDate) {
            showAlert("Diagnosis and created date are required.", true, "modal-alert-box");
            return;
        }

        const payload = {
            diagnosis,
            notes: notesRaw ? notesRaw : null,
            created_date: createdDate,
            appointment_id: aptRaw ? Number(aptRaw) : null,
        };

        if (saveBtn) saveBtn.disabled = true;
        try {
            const res = await sendRequest(`/management/medical-records/${recordId}`, {
                method: "PATCH",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                const detail = Array.isArray(data?.detail)
                    ? data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
                    : data?.detail || "Could not update medical record.";
                showAlert(detail, true, "modal-alert-box");
                return;
            }

            dialog?.close();
            showAlert(data?.message || `Medical record #${recordId} updated.`);
            await loadRecords();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to update medical record.", true, "modal-alert-box");
            }
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await loadRecords();
});