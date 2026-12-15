const LOGIN_URL = "index.html";

let allAppointments = [];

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

function formatHourValue(aptHour) {
    if (aptHour === null || aptHour === undefined || aptHour === "") {
        return "09:00:00";
    }

    if (typeof aptHour === "number" || /^\d+$/.test(String(aptHour).trim())) {
        const totalSeconds = Number(aptHour);
        if (!Number.isNaN(totalSeconds) && totalSeconds >= 0) {
            const hours = Math.floor(totalSeconds / 3600) % 24;
            return `${String(hours).padStart(2, "0")}:00:00`;
        }
    }

    const raw = String(aptHour).trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
    if (match) {
        const hour = String(Number(match[1]) % 24).padStart(2, "0");
        return `${hour}:00:00`;
    }

    return raw;
}

function formatHourDisplay(aptHour) {
    const normalized = formatHourValue(aptHour);
    const match = normalized.match(/^(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : escapeHtml(aptHour ?? "-");
}

function ensureHourOption(selectEl, hourTimeStr) {
    if (!selectEl || !hourTimeStr) return;
    const exists = Array.from(selectEl.options).some((opt) => opt.value === hourTimeStr);
    if (!exists) {
        const opt = document.createElement("option");
        opt.value = hourTimeStr;
        opt.textContent = hourTimeStr.slice(0, 5);
        selectEl.appendChild(opt);
    }
    selectEl.value = hourTimeStr;
}

function getFilteredAppointments() {
    const query = (document.getElementById("apt-search")?.value || "").trim().toLowerCase();
    const statusFilter = (document.getElementById("status-filter")?.value || "all").toUpperCase();

    return allAppointments.filter((apt) => {
        const status = String(apt.status ?? "SCHEDULED").toUpperCase();
        if (statusFilter !== "ALL" && status !== statusFilter) {
            return false;
        }
        if (!query) return true;

        const haystack = [
            apt.aptId,
            apt.patientId,
            apt.patientName,
            apt.doctorId,
            apt.doctorName,
            apt.roomNo,
            apt.roomTypeName,
            apt.aptDate,
            apt.aptHour,
            apt.status,
            apt.description,
        ]
            .filter((v) => v !== null && v !== undefined)
            .join(" ")
            .toLowerCase();

        return haystack.includes(query);
    });
}

function renderAppointments(appointments) {
    const container = document.getElementById("appointments-container");
    if (!container) return;

    if (!Array.isArray(appointments) || appointments.length === 0) {
        container.innerHTML = "<article><p>No matching appointments found.</p></article>";
        return;
    }

    const cardsHtml = appointments
        .map((apt) => {
            const aptId = apt.aptId ?? apt.apt_id ?? apt.id;
            const dateStr = escapeHtml(apt.aptDate ?? apt.apt_date ?? "-");
            const hourStr = escapeHtml(formatHourDisplay(apt.aptHour ?? apt.apt_hour));
            const status = escapeHtml(apt.status ?? "SCHEDULED");

            const patientId = apt.patientId ?? apt.patient_id ?? "-";
            const patientName = apt.patientName ?? apt.patient_name ?? "";
            const patientLabel = escapeHtml(
                patientName ? `${patientName} (#${patientId})` : `Patient #${patientId}`
            );

            const doctorId = apt.doctorId ?? apt.doctor_id ?? "-";
            const doctorName = apt.doctorName ?? apt.doctor_name ?? "";
            const doctorLabel = escapeHtml(
                doctorName ? `${doctorName} (#${doctorId})` : `Doctor #${doctorId}`
            );

            const roomNo = escapeHtml(apt.roomNo ?? apt.room_no ?? "-");
            const roomType = escapeHtml(apt.roomTypeName ?? apt.room_type_name ?? "");
            const roomLabel = roomType ? `Room ${roomNo} (${roomType})` : `Room ${roomNo}`;

            const desc = escapeHtml(apt.description ?? "-");

            return `
        <article class="apt-card">
          <div>
            <header>
              <strong>${dateStr} · ${hourStr}</strong>
              <p class="card-meta"><small>Appointment #${escapeHtml(aptId ?? "-")} · Status: ${status}</small></p>
            </header>
            <p class="card-meta"><strong>Patient:</strong> ${patientLabel}</p>
            <p class="card-meta"><strong>Doctor:</strong> ${doctorLabel}</p>
            <p class="card-meta"><strong>Room:</strong> ${roomLabel}</p>
            <p class="card-meta"><strong>Notes:</strong> ${desc}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="outline edit-apt-btn"
              data-apt-id="${escapeHtml(aptId)}"
            >
              Edit Appointment
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="appointments-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".edit-apt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const aptId = Number(btn.dataset.aptId);
            const target = allAppointments.find(
                (item) => Number(item.aptId ?? item.apt_id ?? item.id) === aptId
            );
            if (target) openEditAppointmentModal(target);
        });
    });
}

function openEditAppointmentModal(apt) {
    const dialog = document.getElementById("edit-apt-dialog");
    if (!dialog || !apt) return;

    hideAlert("modal-alert-box");

    const aptId = apt.aptId ?? apt.apt_id ?? apt.id;
    const doctorId = apt.doctorId ?? apt.doctor_id ?? "";
    const roomNo = apt.roomNo ?? apt.room_no ?? "";
    const aptDate = apt.aptDate ?? apt.apt_date ?? "";
    const hourTime = formatHourValue(apt.aptHour ?? apt.apt_hour);
    const status = String(apt.status ?? "SCHEDULED").toUpperCase();
    const description = apt.description ?? "";

    document.getElementById("edit-apt-title").textContent = `Edit Appointment #${aptId}`;
    document.getElementById("edit-apt-subtitle").textContent =
        `Patient #${apt.patientId ?? apt.patient_id ?? "-"} · Current: ${aptDate} ${formatHourDisplay(apt.aptHour ?? apt.apt_hour)} (${status})`;

    document.getElementById("edit-apt-id").value = String(aptId ?? "");
    document.getElementById("edit-doctor-id").value = String(doctorId);
    document.getElementById("edit-room-no").value = String(roomNo);
    document.getElementById("edit-apt-date").value = String(aptDate);
    ensureHourOption(document.getElementById("edit-apt-hour"), hourTime);
    document.getElementById("edit-apt-status").value = status;
    document.getElementById("edit-apt-description").value = description;

    if (typeof dialog.showModal === "function") {
        dialog.showModal();
    }
}

async function loadAppointments() {
    const container = document.getElementById("appointments-container");
    try {
        const res = await sendRequest("/management/appointments");
        if (res.status === 404 || res.status === 405) {
            allAppointments = [];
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

        allAppointments = Array.isArray(data) ? data : data?.appointments || [];
        renderAppointments(getFilteredAppointments());
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load appointments.")}</p></article>`;
        }
    }
}

function bindEvents() {
    document.getElementById("apt-search")?.addEventListener("input", () => {
        renderAppointments(getFilteredAppointments());
    });

    document.getElementById("status-filter")?.addEventListener("change", () => {
        renderAppointments(getFilteredAppointments());
    });

    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadAppointments();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });

    const dialog = document.getElementById("edit-apt-dialog");
    const closeBtn = document.getElementById("close-edit-apt-btn");
    const cancelBtn = document.getElementById("cancel-edit-apt-btn");
    const form = document.getElementById("edit-apt-form");
    const saveBtn = document.getElementById("save-apt-btn");

    closeBtn?.addEventListener("click", () => dialog?.close());
    cancelBtn?.addEventListener("click", () => dialog?.close());

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");
        hideAlert("alert-box");

        const aptId = Number(document.getElementById("edit-apt-id")?.value);
        const doctorId = Number(document.getElementById("edit-doctor-id")?.value);
        const roomNo = Number(document.getElementById("edit-room-no")?.value);
        const aptDate = document.getElementById("edit-apt-date")?.value;
        const aptHour = document.getElementById("edit-apt-hour")?.value;
        const status = document.getElementById("edit-apt-status")?.value;
        const descRaw = document.getElementById("edit-apt-description")?.value.trim();

        if (!aptId || !doctorId || !roomNo || !aptDate || !aptHour || !status) {
            showAlert("Please complete all required appointment fields.", true, "modal-alert-box");
            return;
        }

        const payload = {
            doctor_id: doctorId,
            room_no: roomNo,
            apt_date: aptDate,
            apt_hour: aptHour,
            status,
            description: descRaw ? descRaw : null,
        };

        if (saveBtn) saveBtn.disabled = true;
        try {
            const res = await sendRequest(`/management/appointments/${aptId}`, {
                method: "PATCH",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                const detail = Array.isArray(data?.detail)
                    ? data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
                    : data?.detail || "Could not update appointment.";
                showAlert(detail, true, "modal-alert-box");
                return;
            }

            dialog?.close();
            showAlert(data?.message || `Appointment #${aptId} updated.`);
            await loadAppointments();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to update appointment.", true, "modal-alert-box");
            }
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await loadAppointments();
});