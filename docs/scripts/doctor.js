const LOGIN_URL = "index.html";

let activeAppointments = [];
let selectedAppointment = null;
let currentPatientRecords = [];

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

function parseHourToSeconds(aptHour) {
    if (aptHour === null || aptHour === undefined || aptHour === "") {
        return Number.MAX_SAFE_INTEGER;
    }

    if (typeof aptHour === "number" || /^\d+$/.test(String(aptHour).trim())) {
        const num = Number(aptHour);
        if (!Number.isNaN(num) && num >= 0) {
            return num;
        }
    }

    const raw = String(aptHour).trim();
    const timeMatch = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
    if (timeMatch) {
        const hours = Number(timeMatch[1]);
        const minutes = Number(timeMatch[2]);
        const seconds = Number(timeMatch[3] ?? 0);
        return hours * 3600 + minutes * 60 + seconds;
    }

    return Number.MAX_SAFE_INTEGER;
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

function getStatusRank(status) {
    const normalized = String(status ?? "SCHEDULED").trim().toUpperCase();
    if (normalized === "COMPLETED") return 1;
    if (normalized === "CANCELLED" || normalized === "CANCELED") return 2;
    return 0;
}

function compareAppointments(a, b) {
    const rankDiff = getStatusRank(a.status) - getStatusRank(b.status);
    if (rankDiff !== 0) return rankDiff;

    const dateA = String(a.aptDate ?? a.apt_date ?? "");
    const dateB = String(b.aptDate ?? b.apt_date ?? "");
    if (dateA && dateB && dateA !== dateB) {
        return dateA.localeCompare(dateB);
    }
    if (dateA !== dateB) {
        return dateA ? -1 : 1;
    }

    const secA = parseHourToSeconds(a.aptHour ?? a.apt_hour);
    const secB = parseHourToSeconds(b.aptHour ?? b.apt_hour);
    if (secA !== secB) return secA - secB;

    const idA = Number(a.aptId ?? a.apt_id ?? a.id ?? 0);
    const idB = Number(b.aptId ?? b.apt_id ?? b.id ?? 0);
    return idA - idB;
}

function extractAppointmentsList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.appointments)) return data.appointments;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

function extractRecordsList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.medical_records)) return data.medical_records;
    if (Array.isArray(data?.records)) return data.records;
    if (Array.isArray(data?.medicalRecords)) return data.medicalRecords;
    return [];
}

function renderAppointments(appointments) {
    const container = document.getElementById("appointments-container");
    if (!container) return;

    if (!Array.isArray(appointments) || appointments.length === 0) {
        container.innerHTML =
            "<article><p>No appointments yet.</p></article>";
        return;
    }

    const sortedAppointments = [...appointments].sort(compareAppointments);

    const cardsHtml = sortedAppointments
        .map((apt) => {
            const aptId = apt.aptId ?? apt.apt_id ?? apt.id;
            const patientId = apt.patientId ?? apt.patient_id ?? "";
            const dateStr = escapeHtml(apt.aptDate ?? apt.apt_date ?? "-");
            const hourStr = escapeHtml(formatHour(apt.aptHour ?? apt.apt_hour));
            const patientName = escapeHtml(
                apt.patientName ?? apt.patient_name ?? `Patient #${patientId || "-"}`
            );
            const roomNo = escapeHtml(apt.roomNo ?? apt.room_no ?? "-");
            const roomType = escapeHtml(apt.roomTypeName ?? apt.room_type_name ?? "");
            const status = escapeHtml(apt.status ?? "SCHEDULED");
            const notes = escapeHtml(apt.description ?? "-");
            const recordIds = Array.isArray(apt.recordIds)
                ? apt.recordIds.join(", ")
                : (apt.recordId ?? apt.record_id ?? "None");

            const roomLabel = roomType ? `Room ${roomNo} (${roomType})` : `Room ${roomNo}`;

            return `
        <article class="apt-card">
          <div>
            <header>
              <strong>${dateStr} · ${hourStr}</strong>
              <p class="card-meta"><small>Appointment #${escapeHtml(aptId ?? "-")} · Status: ${status}</small></p>
            </header>
            <p class="card-meta"><strong>Patient:</strong> ${patientName}</p>
            <p class="card-meta"><strong>Room:</strong> ${roomLabel}</p>
            <p class="card-meta"><strong>Notes:</strong> ${notes}</p>
            <p class="card-meta"><strong>Assigned Records:</strong> ${escapeHtml(recordIds)}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="open-records-btn"
              data-apt-id="${escapeHtml(aptId)}"
              data-patient-id="${escapeHtml(patientId)}"
            >
              View / Manage Medical Records
            </button>
            <div class="grid">
              <button
                type="button"
                class="secondary outline status-apt-btn"
                data-apt-id="${escapeHtml(aptId)}"
                data-status="COMPLETED"
              >
                Mark Completed
              </button>
              <button
                type="button"
                class="secondary outline status-apt-btn"
                data-apt-id="${escapeHtml(aptId)}"
                data-status="CANCELLED"
              >
                Cancel
              </button>
            </div>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="appointments-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".open-records-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const aptId = Number(btn.dataset.aptId);
            const patientId = Number(btn.dataset.patientId);
            const apt = activeAppointments.find(
                (item) => Number(item.aptId ?? item.apt_id ?? item.id) === aptId
            ) || { aptId, patientId };
            await openRecordsModal(apt);
        });
    });

    container.querySelectorAll(".status-apt-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const aptId = btn.dataset.aptId;
            const nextStatus = btn.dataset.status;
            if (!aptId || !nextStatus) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/appointments/${aptId}/status`, {
                    method: "PATCH",
                    body: { status: nextStatus },
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(data?.detail || "Could not update appointment status", true);
                    return;
                }
                showAlert(`Appointment #${aptId} marked as ${nextStatus}.`);
                await loadAssignedAppointments();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to update appointment status", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

async function loadAssignedAppointments() {
    const container = document.getElementById("appointments-container");
    try {
        const res = await sendRequest("/doctors/me/appointments");
        if (res.status === 404 || res.status === 405) {
            activeAppointments = [];
            renderAppointments([]);
            return;
        }

        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load appointments.")}</p></article>`;
            }
            return;
        }

        activeAppointments = extractAppointmentsList(data);
        renderAppointments(activeAppointments);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load appointments.")}</p></article>`;
        }
    }
}

function populateRecordSelect(records) {
    const select = document.getElementById("existing-record-select");
    if (!select) return;

    if (!Array.isArray(records) || records.length === 0) {
        select.innerHTML = `<option value="" selected disabled>No existing records for this patient</option>`;
        return;
    }

    select.innerHTML = records
        .map((rec) => {
            const recId = rec.recordId ?? rec.record_id ?? rec.id;
            const diag = rec.diagnosis || "Untitled";
            const created = rec.createdDate ?? rec.created_date ?? "";
            const label = created ? `#${recId} — ${diag} (${created})` : `#${recId} — ${diag}`;
            return `<option value="${escapeHtml(recId)}">${escapeHtml(label)}</option>`;
        })
        .join("");
}

function startEditingRecord(record) {
    const section = document.getElementById("edit-record-section");
    const divider = document.getElementById("edit-record-divider");
    const idLabel = document.getElementById("edit-record-id-label");
    const idInput = document.getElementById("edit-record-id");
    const diagInput = document.getElementById("edit-record-diagnosis");
    const notesInput = document.getElementById("edit-record-notes");

    if (!section || !record) return;
    const recId = record.recordId ?? record.record_id ?? record.id;

    if (idLabel) idLabel.textContent = String(recId ?? "");
    if (idInput) idInput.value = String(recId ?? "");
    if (diagInput) diagInput.value = record.diagnosis ?? "";
    if (notesInput) notesInput.value = record.notes ?? "";

    if (divider) divider.hidden = false;
    section.hidden = false;
    diagInput?.focus();
}

function hideRecordEditor() {
    const section = document.getElementById("edit-record-section");
    const divider = document.getElementById("edit-record-divider");
    const form = document.getElementById("edit-record-form");
    if (section) section.hidden = true;
    if (divider) divider.hidden = true;
    form?.reset();
}

function renderPatientRecords(records) {
    const listEl = document.getElementById("patient-records-list");
    if (!listEl) return;

    currentPatientRecords = Array.isArray(records) ? records : [];
    populateRecordSelect(currentPatientRecords);

    if (currentPatientRecords.length === 0) {
        listEl.innerHTML = "<p>No medical records found for this patient.</p>";
        return;
    }

    const aptId =
        selectedAppointment?.aptId ?? selectedAppointment?.apt_id ?? selectedAppointment?.id;

    const cardsHtml = currentPatientRecords
        .map((rec) => {
            const recId = rec.recordId ?? rec.record_id ?? rec.id;
            const created = escapeHtml(rec.createdDate ?? rec.created_date ?? "-");
            const diagnosis = escapeHtml(rec.diagnosis ?? "-");
            const notes = escapeHtml(rec.notes ?? "-");
            const recAptId = rec.appointmentId ?? rec.appointment_id;
            const assignedTag =
                recAptId !== null && recAptId !== undefined
                    ? `Appointment #${escapeHtml(recAptId)}`
                    : "Not linked to an appointment";

            const isCurrentApt =
                aptId !== undefined &&
                recAptId !== null &&
                recAptId !== undefined &&
                Number(recAptId) === Number(aptId);

            return `
        <article class="record-card">
          <div>
            <header>
              <strong>Record #${escapeHtml(recId ?? "-")}</strong>
              <p class="card-meta"><small>Created: ${created} · ${assignedTag}</small></p>
            </header>
            <p class="card-meta"><strong>Diagnosis:</strong> ${diagnosis}</p>
            <p class="card-meta"><strong>Notes:</strong> ${notes}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="secondary outline edit-record-btn"
              data-record-id="${escapeHtml(recId)}"
            >
              Update Record
            </button>
            ${aptId && !isCurrentApt
                    ? `<button
                    type="button"
                    class="outline assign-this-record-btn"
                    data-record-id="${escapeHtml(recId)}"
                  >
                    Assign to Appointment #${escapeHtml(aptId)}
                  </button>`
                    : ""
                }
          </footer>
        </article>
      `;
        })
        .join("");

    listEl.innerHTML = `<div class="records-grid">${cardsHtml}</div>`;

    listEl.querySelectorAll(".edit-record-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const recId = Number(btn.dataset.recordId);
            const target = currentPatientRecords.find(
                (r) => Number(r.recordId ?? r.record_id ?? r.id) === recId
            );
            if (target) startEditingRecord(target);
        });
    });

    listEl.querySelectorAll(".assign-this-record-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const recId = Number(btn.dataset.recordId);
            await assignAppointmentToRecord(recId);
        });
    });
}

async function loadPatientRecords(patientId) {
    const listEl = document.getElementById("patient-records-list");
    if (listEl) listEl.innerHTML = "<p>Loading medical records...</p>";

    try {
        const res = await sendRequest(`/doctors/patients/${patientId}/medical-records`);
        const data = await parseJsonSafe(res);

        if (!res.ok) {
            if (listEl) {
                listEl.innerHTML = `<p>${escapeHtml(data?.detail || "Failed to load medical records.")}</p>`;
            }
            return;
        }

        renderPatientRecords(extractRecordsList(data));
    } catch (err) {
        if (err.message !== "Unauthorized" && listEl) {
            listEl.innerHTML = `<p>${escapeHtml(err.message || "Failed to load medical records.")}</p>`;
        }
    }
}

async function assignAppointmentToRecord(recordId) {
    const aptId =
        selectedAppointment?.aptId ?? selectedAppointment?.apt_id ?? selectedAppointment?.id;
    if (!recordId || !aptId) {
        showAlert("Missing appointment or medical record selection.", true, "modal-alert-box");
        return;
    }

    hideAlert("modal-alert-box");

    const res = await sendRequest(`/doctors/medical-records/${recordId}/assign-appointment`, {
        method: "PATCH",
        body: { appointment_id: Number(aptId) },
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
        showAlert(
            data?.detail || "Could not assign appointment to record",
            true,
            "modal-alert-box"
        );
        return;
    }

    showAlert(
        data?.message || `Appointment #${aptId} assigned to Medical Record #${recordId}.`,
        false,
        "modal-alert-box"
    );

    const patientId = selectedAppointment?.patientId ?? selectedAppointment?.patient_id;
    if (patientId) {
        await loadPatientRecords(patientId);
    }
    await loadAssignedAppointments();
}

async function openRecordsModal(apt) {
    selectedAppointment = apt;
    hideAlert("modal-alert-box");
    hideRecordEditor();

    const dialog = document.getElementById("records-dialog");
    const titleEl = document.getElementById("records-modal-title");
    const subtitleEl = document.getElementById("records-modal-subtitle");

    const aptId = apt.aptId ?? apt.apt_id ?? apt.id;
    const patientId = apt.patientId ?? apt.patient_id;
    const patientName =
        apt.patientName ?? apt.patient_name ?? `Patient #${patientId ?? "-"}`;

    if (titleEl) titleEl.textContent = `Medical Records — ${patientName}`;
    if (subtitleEl) {
        subtitleEl.textContent = `Appointment #${aptId ?? "-"} (${apt.aptDate ?? "-"} · ${formatHour(apt.aptHour)})`;
    }

    if (dialog && typeof dialog.showModal === "function") {
        dialog.showModal();
    }

    if (patientId) {
        await loadPatientRecords(patientId);
    } else {
        renderPatientRecords([]);
    }
}

function bindRecordsModal() {
    const dialog = document.getElementById("records-dialog");
    const closeBtn = document.getElementById("close-records-dialog-btn");
    const assignForm = document.getElementById("assign-existing-form");
    const createForm = document.getElementById("create-record-form");
    const editForm = document.getElementById("edit-record-form");
    const cancelEditBtn = document.getElementById("cancel-record-edit-btn");

    closeBtn?.addEventListener("click", () => {
        dialog?.close();
    });

    cancelEditBtn?.addEventListener("click", () => {
        hideRecordEditor();
    });

    assignForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const recordId = Number(document.getElementById("existing-record-select")?.value);
        if (!recordId) return;

        try {
            await assignAppointmentToRecord(recordId);
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to assign record", true, "modal-alert-box");
            }
        }
    });

    createForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");

        const patientId = Number(
            selectedAppointment?.patientId ?? selectedAppointment?.patient_id
        );
        const aptId = Number(
            selectedAppointment?.aptId ?? selectedAppointment?.apt_id ?? selectedAppointment?.id
        );
        const diagnosis = document.getElementById("new-record-diagnosis")?.value.trim();
        const notesRaw = document.getElementById("new-record-notes")?.value.trim();

        if (!patientId || !diagnosis) {
            showAlert("Patient and diagnosis are required.", true, "modal-alert-box");
            return;
        }

        const payload = {
            patient_id: patientId,
            appointment_id: aptId || null,
            diagnosis,
            notes: notesRaw ? notesRaw : null,
        };

        try {
            const res = await sendRequest("/doctors/medical-records", {
                method: "POST",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                showAlert(data?.detail || "Could not create medical record", true, "modal-alert-box");
                return;
            }

            createForm.reset();
            showAlert(
                data?.message || "New medical record created and assigned.",
                false,
                "modal-alert-box"
            );
            await loadPatientRecords(patientId);
            await loadAssignedAppointments();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to create medical record", true, "modal-alert-box");
            }
        }
    });

    editForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");

        const recordId = Number(document.getElementById("edit-record-id")?.value);
        const diagnosis = document.getElementById("edit-record-diagnosis")?.value.trim();
        const notesRaw = document.getElementById("edit-record-notes")?.value.trim();

        if (!recordId || !diagnosis) {
            showAlert("Record ID and diagnosis are required.", true, "modal-alert-box");
            return;
        }

        const payload = {
            diagnosis,
            notes: notesRaw ? notesRaw : null,
        };

        try {
            const res = await sendRequest(`/doctors/medical-records/${recordId}`, {
                method: "PATCH",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                showAlert(data?.detail || "Could not update medical record", true, "modal-alert-box");
                return;
            }

            hideRecordEditor();
            showAlert(
                data?.message || `Medical record #${recordId} updated.`,
                false,
                "modal-alert-box"
            );

            const patientId = selectedAppointment?.patientId ?? selectedAppointment?.patient_id;
            if (patientId) {
                await loadPatientRecords(patientId);
            }
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to update medical record", true, "modal-alert-box");
            }
        }
    });
}

function bindTopBarActions() {
    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadAssignedAppointments();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindTopBarActions();
    bindRecordsModal();
    await loadAssignedAppointments();
});