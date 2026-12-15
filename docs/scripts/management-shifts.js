const LOGIN_URL = "index.html";

let nursesList = [];
let wardsList = [];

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

function populateWardSelect(selectedWardNo = null) {
    const select = document.getElementById("edit-ward-no");
    if (!select) return;

    if (!Array.isArray(wardsList) || wardsList.length === 0) {
        select.innerHTML = `<option value="" disabled selected>No wards available</option>`;
        return;
    }

    select.innerHTML = wardsList
        .map((ward) => {
            const wardNo = ward.wardNo ?? ward.ward_no;
            const wardName = ward.wardName ?? ward.ward_name ?? "";
            const floor = ward.floor ?? "-";
            const isSelected =
                selectedWardNo !== null &&
                selectedWardNo !== undefined &&
                Number(wardNo) === Number(selectedWardNo);
            const label = `Ward ${wardNo}${wardName ? ` — ${wardName}` : ""} (Floor ${floor})`;
            return `<option value="${escapeHtml(wardNo)}"${isSelected ? " selected" : ""}>${escapeHtml(label)}</option>`;
        })
        .join("");
}

function openAssignmentModal(nurse) {
    const dialog = document.getElementById("assignment-dialog");
    const titleEl = document.getElementById("modal-nurse-title");
    const subtitleEl = document.getElementById("modal-nurse-subtitle");
    const nurseIdInput = document.getElementById("edit-nurse-id");
    const shiftInput = document.getElementById("edit-shift-hours");

    if (!dialog || !nurse) return;

    hideAlert("modal-alert-box");

    const nurseId = nurse.nurseId ?? nurse.userId ?? nurse.nurse_id;
    const nurseName = nurse.nurseName ?? nurse.name ?? `Nurse #${nurseId}`;
    const email = nurse.email ?? "";
    const wardNo = nurse.wardNo ?? nurse.ward_no ?? null;
    const shiftHours = nurse.shiftHours ?? nurse.shift_hours ?? "";

    if (titleEl) titleEl.textContent = `Assign Ward & Shift — ${nurseName}`;
    if (subtitleEl) {
        subtitleEl.textContent = `Nurse ID #${nurseId}${email ? ` · ${email}` : ""}`;
    }
    if (nurseIdInput) nurseIdInput.value = String(nurseId ?? "");
    if (shiftInput) shiftInput.value = shiftHours;

    populateWardSelect(wardNo);

    if (typeof dialog.showModal === "function") {
        dialog.showModal();
    }
}

function renderNurses(nurses) {
    const container = document.getElementById("nurses-container");
    if (!container) return;

    if (!Array.isArray(nurses) || nurses.length === 0) {
        container.innerHTML = "<article><p>No nurses found.</p></article>";
        return;
    }

    const cardsHtml = nurses
        .map((nurse) => {
            const nurseId = nurse.nurseId ?? nurse.userId ?? nurse.nurse_id;
            const nurseName = escapeHtml(nurse.nurseName ?? nurse.name ?? `Nurse #${nurseId}`);
            const email = escapeHtml(nurse.email ?? "-");
            const telNum = escapeHtml(nurse.telNum ?? nurse.tel_num ?? "-");
            const shiftHours = escapeHtml(nurse.shiftHours ?? nurse.shift_hours ?? "-");
            const wardNo = escapeHtml(nurse.wardNo ?? nurse.ward_no ?? "-");
            const wardName = escapeHtml(nurse.wardName ?? nurse.ward_name ?? "");
            const floor = escapeHtml(nurse.floor ?? "-");

            const wardLabel = wardName
                ? `Ward ${wardNo} — ${wardName} (Floor ${floor})`
                : `Ward ${wardNo} (Floor ${floor})`;

            return `
        <article class="nurse-card">
          <div>
            <header>
              <strong>${nurseName}</strong>
              <p class="card-meta"><small>Nurse ID #${escapeHtml(nurseId ?? "-")}</small></p>
            </header>
            <p class="card-meta"><strong>Email:</strong> ${email}</p>
            <p class="card-meta"><strong>Phone:</strong> ${telNum}</p>
            <p class="card-meta"><strong>Shift Hours:</strong> ${shiftHours}</p>
            <p class="card-meta"><strong>Assigned Ward:</strong> ${wardLabel}</p>
          </div>
          <footer class="card-footer">
            <button
              type="button"
              class="outline edit-assignment-btn"
              data-nurse-id="${escapeHtml(nurseId)}"
            >
              Edit Shift & Ward
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="nurses-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".edit-assignment-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const nurseId = Number(btn.dataset.nurseId);
            const target = nursesList.find(
                (item) => Number(item.nurseId ?? item.userId ?? item.nurse_id) === nurseId
            );
            if (target) {
                openAssignmentModal(target);
            }
        });
    });
}

async function loadData() {
    const container = document.getElementById("nurses-container");
    try {
        const [nursesRes, wardsRes] = await Promise.all([
            sendRequest("/management/nurses"),
            sendRequest("/management/wards"),
        ]);

        const nursesData = await parseJsonSafe(nursesRes);
        const wardsData = await parseJsonSafe(wardsRes);

        if (!wardsRes.ok) {
            showAlert(wardsData?.detail || "Failed to load wards.", true);
            wardsList = [];
        } else {
            wardsList = Array.isArray(wardsData) ? wardsData : wardsData?.wards || [];
        }

        if (!nursesRes.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(nursesData?.detail || "Failed to load nurses.")}</p></article>`;
            }
            return;
        }

        nursesList = Array.isArray(nursesData) ? nursesData : nursesData?.nurses || [];
        renderNurses(nursesList);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load nurse shifts.")}</p></article>`;
        }
    }
}

function bindModalEvents() {
    const dialog = document.getElementById("assignment-dialog");
    const closeBtn = document.getElementById("close-assignment-dialog-btn");
    const cancelBtn = document.getElementById("cancel-assignment-btn");
    const form = document.getElementById("assignment-form");
    const saveBtn = document.getElementById("save-assignment-btn");

    closeBtn?.addEventListener("click", () => dialog?.close());
    cancelBtn?.addEventListener("click", () => dialog?.close());

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");
        hideAlert("alert-box");

        const nurseId = Number(document.getElementById("edit-nurse-id")?.value);
        const wardNoRaw = document.getElementById("edit-ward-no")?.value;
        const shiftHours = document.getElementById("edit-shift-hours")?.value.trim();

        if (!nurseId || !wardNoRaw || !shiftHours) {
            showAlert("Please select a ward and enter shift hours.", true, "modal-alert-box");
            return;
        }

        if (saveBtn) saveBtn.disabled = true;

        try {
            const res = await sendRequest(`/management/nurses/${nurseId}/assignment`, {
                method: "PATCH",
                body: {
                    ward_no: Number(wardNoRaw),
                    shift_hours: shiftHours,
                },
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                showAlert(
                    data?.detail || "Could not update nurse ward and shift.",
                    true,
                    "modal-alert-box"
                );
                return;
            }

            dialog?.close();
            showAlert(data?.message || `Nurse #${nurseId} assignment updated.`);
            await loadData();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(
                    err.message || "Failed to update nurse ward and shift.",
                    true,
                    "modal-alert-box"
                );
            }
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });
}

function bindTopBarEvents() {
    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadData();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindTopBarEvents();
    bindModalEvents();
    await loadData();
});