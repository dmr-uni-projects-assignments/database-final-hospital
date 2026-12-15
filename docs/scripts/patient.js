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

function renderAppointments(appointments) {
  const container = document.getElementById("appointments-container");
  if (!container) return;

  if (!Array.isArray(appointments) || appointments.length === 0) {
    container.innerHTML = "<p>No active scheduled appointments.</p>";
    return;
  }

  const rowsHtml = appointments
    .map((apt) => {
      const desc = apt.description ? String(apt.description) : "-";
      return `
        <tr>
          <td>${apt.aptDate ?? "-"}</td>
          <td>${apt.aptHour ?? "-"}</td>
          <td>${apt.doctorName ?? "-"} (${apt.specializationName ?? "-"})</td>
          <td>Room ${apt.roomNo ?? "-"} (${apt.roomTypeName ?? "-"})</td>
          <td>${formatFee(apt.consultFee)}</td>
          <td>${desc}</td>
          <td>
            <button
              type="button"
              class="secondary outline cancel-apt-btn"
              data-apt-id="${apt.aptId}"
            >
              Cancel
            </button>
          </td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <div style="overflow-x: auto;">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Time</th>
            <th>Doctor</th>
            <th>Room</th>
            <th>Fee</th>
            <th>Notes</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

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
        container.innerHTML = `<p>${data?.detail || "Failed to load appointments."}</p>`;
      }
      return;
    }
    renderAppointments(data?.appointments || []);
  } catch (err) {
    if (err.message !== "Unauthorized" && container) {
      container.innerHTML = `<p>${err.message || "Failed to load appointments."}</p>`;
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