const LOGIN_URL = "index.html";

let allUsers = [];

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

function getUserRoles(user) {
    const roles = [];
    if (user.dob || user.gender || user.address || user.emergencyContact !== null && user.emergencyContact !== undefined) {
        roles.push("patient");
    }
    if (user.specializationId !== null && user.specializationId !== undefined || user.specializationName) {
        roles.push("doctor");
    }
    if (user.wardNo !== null && user.wardNo !== undefined || user.shiftHours || user.wardName) {
        roles.push("nurse");
    }
    if (user.departmentId !== null && user.departmentId !== undefined || user.departmentName) {
        roles.push("management");
    }
    if (roles.length === 0 && (user.salary !== null && user.salary !== undefined || user.hireDate)) {
        roles.push("staff");
    }
    return roles;
}

function getFilteredUsers() {
    const query = (document.getElementById("user-search")?.value || "").trim().toLowerCase();
    const roleFilter = (document.getElementById("role-filter")?.value || "all").toLowerCase();

    return allUsers.filter((user) => {
        const roles = getUserRoles(user);
        if (roleFilter !== "all" && !roles.includes(roleFilter)) {
            return false;
        }
        if (!query) return true;

        const haystack = [
            user.userId,
            user.name,
            user.email,
            user.telNum,
            user.specializationName,
            user.wardName,
            user.departmentName,
            ...roles,
        ]
            .filter((v) => v !== null && v !== undefined)
            .join(" ")
            .toLowerCase();

        return haystack.includes(query);
    });
}

function renderUsers(users) {
    const container = document.getElementById("users-container");
    if (!container) return;

    if (!Array.isArray(users) || users.length === 0) {
        container.innerHTML = "<article><p>No matching users found.</p></article>";
        return;
    }

    const cardsHtml = users
        .map((user) => {
            const userId = user.userId ?? user.user_id;
            const roles = getUserRoles(user);
            const roleLabel = roles.length ? roles.map((r) => r.toUpperCase()).join(" · ") : "USER";

            const name = escapeHtml(user.name ?? "-");
            const email = escapeHtml(user.email ?? "-");
            const telNum = escapeHtml(user.telNum ?? user.tel_num ?? "-");

            const extraLines = [];
            if (roles.includes("patient")) {
                const dob = escapeHtml(user.dob ?? "-");
                const gender = escapeHtml(user.gender ?? "-");
                const address = escapeHtml(user.address ?? "-");
                const emergency = escapeHtml(user.emergencyContact ?? user.emergency_contact ?? "-");
                extraLines.push(
                    `<p class="card-meta"><strong>Patient:</strong> ${gender}, DOB ${dob}, Emergency ${emergency}</p>`,
                    `<p class="card-meta"><strong>Address:</strong> ${address}</p>`
                );
            }
            if (user.salary !== null && user.salary !== undefined || user.hireDate) {
                const salary = escapeHtml(user.salary ?? "-");
                const hireDate = escapeHtml(user.hireDate ?? user.hire_date ?? "-");
                const bossId = escapeHtml(user.bossId ?? user.boss_id ?? "-");
                extraLines.push(
                    `<p class="card-meta"><strong>Staff:</strong> Salary ${salary}, Hired ${hireDate}, Boss #${bossId}</p>`
                );
            }
            if (roles.includes("doctor")) {
                const specName = escapeHtml(user.specializationName ?? "-");
                const specId = escapeHtml(user.specializationId ?? "-");
                extraLines.push(
                    `<p class="card-meta"><strong>Doctor:</strong> ${specName} (ID #${specId})</p>`
                );
            }
            if (roles.includes("nurse")) {
                const wardName = escapeHtml(user.wardName ?? "-");
                const wardNo = escapeHtml(user.wardNo ?? "-");
                const shift = escapeHtml(user.shiftHours ?? "-");
                extraLines.push(
                    `<p class="card-meta"><strong>Nurse:</strong> Ward ${wardNo} (${wardName}), Shift ${shift}</p>`
                );
            }
            if (roles.includes("management")) {
                const deptName = escapeHtml(user.departmentName ?? "-");
                const deptId = escapeHtml(user.departmentId ?? "-");
                extraLines.push(
                    `<p class="card-meta"><strong>Management:</strong> ${deptName} (Dept #${deptId})</p>`
                );
            }

            return `
        <article class="user-card">
          <div>
            <header>
              <strong>${name}</strong>
              <p class="card-meta"><small>User #${escapeHtml(userId ?? "-")} · ${escapeHtml(roleLabel)}</small></p>
            </header>
            <p class="card-meta"><strong>Email:</strong> ${email}</p>
            <p class="card-meta"><strong>Phone:</strong> ${telNum}</p>
            ${extraLines.join("")}
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="outline edit-user-btn"
              data-user-id="${escapeHtml(userId)}"
            >
              Edit User
            </button>
            <button
              type="button"
              class="secondary outline delete-user-btn"
              data-user-id="${escapeHtml(userId)}"
              data-user-name="${name}"
            >
              Delete Account
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="users-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".edit-user-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const userId = Number(btn.dataset.userId);
            const target = allUsers.find((u) => Number(u.userId ?? u.user_id) === userId);
            if (target) openEditUserModal(target);
        });
    });

    container.querySelectorAll(".delete-user-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const userId = Number(btn.dataset.userId);
            const userName = btn.dataset.userName || `User #${userId}`;
            if (!userId) return;

            const confirmed = window.confirm(
                `Delete account for ${userName} (#${userId})? This will also remove their patient appointments and medical records.`
            );
            if (!confirmed) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/management/users/${userId}`, {
                    method: "DELETE",
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(data?.detail || "Could not delete user account.", true);
                    return;
                }
                showAlert(data?.message || `User #${userId} deleted.`);
                await loadUsers();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to delete user account.", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

function openEditUserModal(user) {
    const dialog = document.getElementById("edit-user-dialog");
    if (!dialog || !user) return;

    hideAlert("modal-alert-box");

    const userId = user.userId ?? user.user_id;
    document.getElementById("edit-user-title").textContent = `Edit User #${userId}`;
    document.getElementById("edit-user-subtitle").textContent = `${user.name ?? ""} (${user.email ?? ""})`;
    document.getElementById("edit-user-id").value = String(userId ?? "");

    document.getElementById("edit-user-name").value = user.name ?? "";
    document.getElementById("edit-user-email").value = user.email ?? "";
    document.getElementById("edit-user-tel").value =
        user.telNum !== null && user.telNum !== undefined ? String(user.telNum) : "";

    document.getElementById("edit-pat-dob").value = user.dob ?? "";
    document.getElementById("edit-pat-gender").value = user.gender ?? "";
    document.getElementById("edit-pat-address").value = user.address ?? "";
    document.getElementById("edit-pat-emergency").value =
        user.emergencyContact !== null && user.emergencyContact !== undefined
            ? String(user.emergencyContact)
            : "";

    document.getElementById("edit-staff-salary").value =
        user.salary !== null && user.salary !== undefined ? String(user.salary) : "";
    document.getElementById("edit-staff-hire-date").value = user.hireDate ?? "";
    document.getElementById("edit-staff-boss-id").value =
        user.bossId !== null && user.bossId !== undefined ? String(user.bossId) : "";

    document.getElementById("edit-doc-spec-id").value =
        user.specializationId !== null && user.specializationId !== undefined
            ? String(user.specializationId)
            : "";
    document.getElementById("edit-nurse-ward-no").value =
        user.wardNo !== null && user.wardNo !== undefined ? String(user.wardNo) : "";
    document.getElementById("edit-mgmt-dept-id").value =
        user.departmentId !== null && user.departmentId !== undefined
            ? String(user.departmentId)
            : "";

    if (typeof dialog.showModal === "function") {
        dialog.showModal();
    }
}

function buildUserUpdatePayload() {
    const telRaw = document.getElementById("edit-user-tel").value.trim();
    const dobVal = document.getElementById("edit-pat-dob").value;
    const genderVal = document.getElementById("edit-pat-gender").value;
    const addressVal = document.getElementById("edit-pat-address").value.trim();
    const emergencyRaw = document.getElementById("edit-pat-emergency").value.trim();

    const salaryRaw = document.getElementById("edit-staff-salary").value.trim();
    const hireDateVal = document.getElementById("edit-staff-hire-date").value;
    const bossRaw = document.getElementById("edit-staff-boss-id").value.trim();

    const specRaw = document.getElementById("edit-doc-spec-id").value.trim();
    const wardRaw = document.getElementById("edit-nurse-ward-no").value.trim();
    const deptRaw = document.getElementById("edit-mgmt-dept-id").value.trim();

    const payload = {
        name: document.getElementById("edit-user-name").value.trim(),
        email: document.getElementById("edit-user-email").value.trim(),
        tel_num: telRaw ? Number(telRaw) : null,
    };

    if (dobVal) payload.dob = dobVal;
    if (genderVal) payload.gender = genderVal;
    if (addressVal) payload.address = addressVal;
    if (emergencyRaw) payload.emergency_contact = Number(emergencyRaw);

    if (salaryRaw !== "") payload.salary = Number(salaryRaw);
    if (hireDateVal) payload.hire_date = hireDateVal;
    payload.boss_id = bossRaw ? Number(bossRaw) : null;

    if (specRaw) payload.specialization_id = Number(specRaw);
    if (wardRaw) payload.ward_no = Number(wardRaw);
    if (deptRaw) payload.department_id = Number(deptRaw);

    return payload;
}

async function loadUsers() {
    const container = document.getElementById("users-container");
    try {
        const res = await sendRequest("/management/users");
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(data?.detail || "Failed to load users.")}</p></article>`;
            }
            return;
        }
        allUsers = Array.isArray(data) ? data : data?.users || [];
        renderUsers(getFilteredUsers());
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load users.")}</p></article>`;
        }
    }
}

function bindEvents() {
    document.getElementById("user-search")?.addEventListener("input", () => {
        renderUsers(getFilteredUsers());
    });

    document.getElementById("role-filter")?.addEventListener("change", () => {
        renderUsers(getFilteredUsers());
    });

    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await loadUsers();
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });

    const dialog = document.getElementById("edit-user-dialog");
    const closeBtn = document.getElementById("close-edit-user-btn");
    const cancelBtn = document.getElementById("cancel-edit-user-btn");
    const form = document.getElementById("edit-user-form");
    const saveBtn = document.getElementById("save-user-btn");

    closeBtn?.addEventListener("click", () => dialog?.close());
    cancelBtn?.addEventListener("click", () => dialog?.close());

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert("modal-alert-box");
        hideAlert("alert-box");

        const userId = Number(document.getElementById("edit-user-id")?.value);
        if (!userId) return;

        const payload = buildUserUpdatePayload();
        if (!payload.name || !payload.email) {
            showAlert("Name and email are required.", true, "modal-alert-box");
            return;
        }

        if (saveBtn) saveBtn.disabled = true;
        try {
            const res = await sendRequest(`/management/users/${userId}`, {
                method: "PATCH",
                body: payload,
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                const detail = Array.isArray(data?.detail)
                    ? data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
                    : data?.detail || "Could not update user.";
                showAlert(detail, true, "modal-alert-box");
                return;
            }
            dialog?.close();
            showAlert(data?.message || `User #${userId} updated.`);
            await loadUsers();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to update user.", true, "modal-alert-box");
            }
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await loadUsers();
});