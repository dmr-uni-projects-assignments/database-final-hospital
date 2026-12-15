const LOGIN_URL = "index.html";

let wardsList = [];
let roomsList = [];

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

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

function formatErrorDetail(data, fallback) {
    if (!data) return fallback;
    if (Array.isArray(data.detail)) {
        return data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ");
    }
    return data.detail || fallback;
}

function renderWards(wards) {
    const container = document.getElementById("wards-container");
    if (!container) return;

    if (!Array.isArray(wards) || wards.length === 0) {
        container.innerHTML = "<article><p>No wards found.</p></article>";
        return;
    }

    const cardsHtml = wards
        .map((ward) => {
            const wardNo = ward.wardNo ?? ward.ward_no;
            const wardName = escapeHtml(ward.wardName ?? ward.ward_name ?? "-");
            const floor = escapeHtml(ward.floor ?? "-");

            return `
        <article class="facility-card">
          <div>
            <header>
              <strong>Ward ${escapeHtml(wardNo ?? "-")}</strong>
            </header>
            <p class="card-meta"><strong>Name:</strong> ${wardName}</p>
            <p class="card-meta"><strong>Floor:</strong> ${floor}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="secondary outline delete-ward-btn"
              data-ward-no="${escapeHtml(wardNo)}"
              data-ward-name="${wardName}"
            >
              Delete Ward
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="items-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".delete-ward-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const wardNo = Number(btn.dataset.wardNo);
            const wardName = btn.dataset.wardName || `Ward ${wardNo}`;
            if (!wardNo) return;

            const confirmed = window.confirm(`Delete ${wardName} (#${wardNo})?`);
            if (!confirmed) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/management/wards/${wardNo}`, {
                    method: "DELETE",
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(formatErrorDetail(data, "Could not delete ward."), true);
                    return;
                }
                showAlert(data?.message || `Ward #${wardNo} deleted.`);
                await loadWards();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to delete ward.", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

function renderRooms(rooms) {
    const container = document.getElementById("rooms-container");
    if (!container) return;

    if (!Array.isArray(rooms) || rooms.length === 0) {
        container.innerHTML = "<article><p>No rooms to display.</p></article>";
        return;
    }

    const cardsHtml = rooms
        .map((room) => {
            const roomNo = room.roomNo ?? room.room_no;
            const roomTypeId = room.roomTypeId ?? room.room_type_id ?? "-";
            const roomTypeName = room.roomTypeName ?? room.room_type_name ?? "";
            const typeLabel = escapeHtml(
                roomTypeName ? `${roomTypeName} (Type #${roomTypeId})` : `Type #${roomTypeId}`
            );
            const isAvailable = Boolean(room.isAvailable ?? room.is_available);
            const statusText = escapeHtml(isAvailable ? "Available" : "Unavailable");

            return `
        <article class="facility-card">
          <div>
            <header>
              <strong>Room ${escapeHtml(roomNo ?? "-")}</strong>
              <p class="card-meta"><small>Status: ${statusText}</small></p>
            </header>
            <p class="card-meta"><strong>Room Type:</strong> ${typeLabel}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="secondary outline delete-room-btn"
              data-room-no="${escapeHtml(roomNo)}"
            >
              Delete Room
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="items-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".delete-room-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const roomNo = Number(btn.dataset.roomNo);
            if (!roomNo) return;

            const confirmed = window.confirm(`Delete Room #${roomNo}?`);
            if (!confirmed) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/management/rooms/${roomNo}`, {
                    method: "DELETE",
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(formatErrorDetail(data, "Could not delete room."), true);
                    return;
                }
                showAlert(data?.message || `Room #${roomNo} deleted.`);
                await loadRooms();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to delete room.", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

async function loadWards() {
    const container = document.getElementById("wards-container");
    try {
        const res = await sendRequest("/management/wards");
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(formatErrorDetail(data, "Failed to load wards."))}</p></article>`;
            }
            return;
        }
        wardsList = Array.isArray(data) ? data : data?.wards || [];
        renderWards(wardsList);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load wards.")}</p></article>`;
        }
    }
}

async function loadRooms() {
    const container = document.getElementById("rooms-container");
    try {
        const res = await sendRequest("/management/rooms");
        if (res.status === 404 || res.status === 405) {
            roomsList = [];
            renderRooms([]);
            return;
        }
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(formatErrorDetail(data, "Failed to load rooms."))}</p></article>`;
            }
            return;
        }
        roomsList = Array.isArray(data) ? data : data?.rooms || [];
        renderRooms(roomsList);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load rooms.")}</p></article>`;
        }
    }
}

function bindFormsAndActions() {
    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await Promise.all([loadWards(), loadRooms()]);
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });

    const wardForm = document.getElementById("create-ward-form");
    const wardBtn = document.getElementById("create-ward-btn");
    wardForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const wardNo = Number(document.getElementById("ward-no")?.value);
        const wardName = document.getElementById("ward-name")?.value.trim();
        const floor = Number(document.getElementById("ward-floor")?.value);

        if (!wardNo || !wardName || Number.isNaN(floor)) {
            showAlert("Please provide a valid ward number, ward name, and floor.", true);
            return;
        }

        if (wardBtn) wardBtn.disabled = true;
        try {
            const res = await sendRequest("/management/wards", {
                method: "POST",
                body: {
                    ward_no: wardNo,
                    ward_name: wardName,
                    floor,
                },
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                showAlert(formatErrorDetail(data, "Could not create ward."), true);
                return;
            }
            wardForm.reset();
            showAlert(data?.message || "Ward created.");
            await loadWards();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to create ward.", true);
            }
        } finally {
            if (wardBtn) wardBtn.disabled = false;
        }
    });

    const roomForm = document.getElementById("create-room-form");
    const roomBtn = document.getElementById("create-room-btn");
    roomForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const roomNo = Number(document.getElementById("room-no")?.value);
        const roomTypeId = Number(document.getElementById("room-type-id")?.value);
        const isAvailable = document.getElementById("room-available")?.value === "true";

        if (!roomNo || !roomTypeId) {
            showAlert("Please provide a valid room number and room type ID.", true);
            return;
        }

        if (roomBtn) roomBtn.disabled = true;
        try {
            const res = await sendRequest("/management/rooms", {
                method: "POST",
                body: {
                    room_no: roomNo,
                    room_type_id: roomTypeId,
                    is_available: isAvailable,
                },
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                showAlert(formatErrorDetail(data, "Could not create room."), true);
                return;
            }
            roomForm.reset();
            showAlert(data?.message || "Room created.");
            await loadRooms();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to create room.", true);
            }
        } finally {
            if (roomBtn) roomBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindFormsAndActions();
    await Promise.all([loadWards(), loadRooms()]);
}); s