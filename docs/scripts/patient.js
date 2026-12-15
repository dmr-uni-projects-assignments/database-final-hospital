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

function formatFee(fee) {
  if (fee === null || fee === undefined || fee === "") return "-";
  const num = Number(fee);
  return Number.isNaN(num) ? String(fee) : num.toLocaleString();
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

function renderAppointments(appointments) {
  const container = document.getElementById("appointments-container");
  if (!container) return;

  if (!Array.isArray(appointments) || appointments.length === 0) {
    container.innerHTML = "<article><p>No active scheduled appointments.</p></article>";
    return;
  }

  const cardsHtml = appointments
    .map((apt) => {
      const dateStr = escapeHtml(apt.aptDate ?? "-");
      const hourStr = escapeHtml(formatHour(apt.aptHour));
      const doctorStr = escapeHtml(apt.doctorName ?? "-");
      const specStr = escapeHtml(apt.specializationName ?? "-");
      const roomNoStr = escapeHtml(apt.roomNo ?? "-");
      const roomTypeStr = escapeHtml(apt.roomTypeName ?? "-");
      const feeStr = escapeHtml(formatFee(apt.consultFee));
      const notesStr = escapeHtml(apt.description ?? "-");
      const statusStr = escapeHtml(apt.status ?? "SCHEDULED");
      const aptIdStr = escapeHtml(apt.aptId);

      return `
        <article class="apt-card">
          <div>
            <header>
              <strong>${dateStr} · ${hourStr}</strong>
              <p class="apt-meta"><small>Status: ${statusStr}</small></p>
            </header>
            <p class="apt-meta"><strong>Doctor:</strong> ${doctorStr} (${specStr})</p>
            <p class="apt-meta"><strong>Room:</strong> Room ${roomNoStr} (${roomTypeStr})</p>
            <p class="apt-meta"><strong>Fee:</strong> ${feeStr}</p>
            <p class="apt-meta"><strong>Notes:</strong> ${notesStr}</p>
          </div>
          <footer>
            <button
              type="button"
              class="secondary outline cancel-apt-btn"
              data-apt-id="${aptIdStr}"
            >
              Cancel Appointment
            </button>
          </footer>
        </article>
      `;
    })
    .join("");

  container.innerHTML = `<div class="appointments-grid">${cardsHtml}</div>`;

  container.querySelectorAll(".cancel-apt-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const aptId = btn.dataset.aptId;
      if (!aptId) return;
      hideAlert();
      btn.disabled = true;
      try {
        const res = await sendRequest(`/appointments/${aptId}/status`, {
          method: "PATCH",
          body: { status: "CANCELLED" },
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          showAlert(data?.detail || "Could not cancel appointment", true);
          return;
        }
        showAlert("Appointment cancelled.");
        await loadActiveAppointments();
      } catch (err) {
        if (err.message !== "Unauthorized") {
          showAlert(err.message || "Failed to cancel appointment", true);
        }
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function loadActiveAppointments() {
  const container = document.getElementById("appointments-container");
  try {
    const res = await sendRequest("/appointments/active");
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      if (container) {
        container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load appointments.")}</p></article>`;
      }
      return;
    }
    renderAppointments(data?.appointments || []);
  } catch (err) {
    if (err.message !== "Unauthorized" && container) {
      container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load appointments.")}</p></article>`;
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
  await loadActiveAppointments();
});