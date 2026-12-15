const LOGIN_URL = "index.html";
const HOME_URL = "patient.html";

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

function populateHourlyOptions() {
  const select = document.getElementById("apt-hour");
  if (!select) return;
  select.innerHTML = "";
  for (let h = 0; h < 24; h += 1) {
    const hh = String(h).padStart(2, "0");
    const option = document.createElement("option");
    option.value = `${hh}:00:00`;
    option.textContent = `${hh}:00`;
    select.appendChild(option);
  }
  select.value = "09:00:00";
}

function formatFee(fee) {
  if (fee === null || fee === undefined || fee === "") return "-";
  const num = Number(fee);
  return Number.isNaN(num) ? String(fee) : num.toLocaleString();
}

async function loadBookingOptions() {
  const doctorSelect = document.getElementById("apt-doctor");
  const roomSelect = document.getElementById("apt-room");
  const dateInput = document.getElementById("apt-date");

  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  try {
    const [docRes, roomRes] = await Promise.all([
      sendRequest("/appointments/doctors"),
      sendRequest("/appointments/rooms"),
    ]);

    const docData = await parseJsonSafe(docRes);
    const roomData = await parseJsonSafe(roomRes);

    if (doctorSelect && docRes.ok) {
      const doctors = docData?.doctors || [];
      doctorSelect.innerHTML = doctors.length
        ? doctors
            .map(
              (d) =>
                `<option value="${d.doctorId}">${d.doctorName} — ${d.specializationName} (Fee: ${formatFee(d.consultFee)})</option>`
            )
            .join("")
        : `<option value="" disabled selected>No doctors available</option>`;
    }

    if (roomSelect && roomRes.ok) {
      const rooms = roomData?.rooms || [];
      roomSelect.innerHTML = rooms.length
        ? rooms
            .map(
              (r) =>
                `<option value="${r.roomNo}" ${r.isAvailable ? "" : "disabled"}>Room ${r.roomNo} — ${r.roomTypeName}${r.isAvailable ? "" : " (Unavailable)"}</option>`
            )
            .join("")
        : `<option value="" disabled selected>No rooms available</option>`;
    }
  } catch (err) {
    if (err.message !== "Unauthorized") {
      showAlert(err.message || "Failed to load booking options", true);
    }
  }
}

async function checkSlotAvailability() {
  const statusEl = document.getElementById("slot-status-text");
  const doctorId = document.getElementById("apt-doctor")?.value;
  const roomNo = document.getElementById("apt-room")?.value;
  const aptDate = document.getElementById("apt-date")?.value;
  const aptHour = document.getElementById("apt-hour")?.value;

  if (!doctorId || !roomNo || !aptDate || !aptHour) {
    if (statusEl) statusEl.textContent = "Select doctor, room, date, and hour first.";
    return;
  }

  if (statusEl) statusEl.textContent = "Checking slot availability...";

  try {
    const params = new URLSearchParams({
      doctor_id: doctorId,
      room_no: roomNo,
      apt_date: aptDate,
      apt_hour: aptHour,
    });
    const res = await sendRequest(`/appointments/availability?${params.toString()}`);
    const data = await parseJsonSafe(res);

    if (!res.ok) {
      if (statusEl) statusEl.textContent = data?.detail || "Could not check availability.";
      return;
    }

    if (statusEl) {
      statusEl.textContent = data?.canBook
        ? "Slot is available for booking."
        : "Slot is unavailable (doctor or room is busy or unavailable).";
    }
  } catch (err) {
    if (err.message !== "Unauthorized" && statusEl) {
      statusEl.textContent = err.message || "Failed to check availability.";
    }
  }
}

function bindCreateAppointmentForm() {
  const checkBtn = document.getElementById("check-slot-btn");
  const form = document.getElementById("create-apt-form");
  const statusEl = document.getElementById("slot-status-text");

  checkBtn?.addEventListener("click", async () => {
    await checkSlotAvailability();
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const descriptionRaw = document.getElementById("apt-description")?.value.trim();
    const payload = {
      doctor_id: Number(document.getElementById("apt-doctor")?.value),
      room_no: Number(document.getElementById("apt-room")?.value),
      apt_date: document.getElementById("apt-date")?.value,
      apt_hour: document.getElementById("apt-hour")?.value,
      description: descriptionRaw ? descriptionRaw : null,
    };

    try {
      const res = await sendRequest("/appointments", {
        method: "POST",
        body: payload,
      });
      const data = await parseJsonSafe(res);

      if (!res.ok) {
        if (statusEl) statusEl.textContent = data?.detail || "Booking failed.";
        showAlert(data?.detail || "Could not create appointment", true);
        return;
      }

      window.location.href = HOME_URL;
    } catch (err) {
      if (err.message !== "Unauthorized") {
        showAlert(err.message || "Failed to create appointment", true);
      }
    }
  });
}

function bindLogout() {
  document.getElementById("logout-btn")?.addEventListener("click", () => {
    localStorage.removeItem("token");
    window.location.href = LOGIN_URL;
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  populateHourlyOptions();
  bindCreateAppointmentForm();
  bindLogout();
  await loadBookingOptions();
});