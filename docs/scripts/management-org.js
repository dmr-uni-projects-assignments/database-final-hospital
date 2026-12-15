const LOGIN_URL = "index.html";

let specializationsList = [];
let departmentsList = [];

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

function renderSpecializations(items) {
    const container = document.getElementById("specializations-container");
    if (!container) return;

    if (!Array.isArray(items) || items.length === 0) {
        container.innerHTML = "<article><p>No specializations found.</p></article>";
        return;
    }

    const cardsHtml = items
        .map((spec) => {
            const specId = spec.specializationId ?? spec.specialization_id;
            const specName = escapeHtml(spec.specializationName ?? spec.specialization_name ?? "-");
            const fee = escapeHtml(spec.consultFee ?? spec.consult_fee ?? "-");

            return `
        <article class="org-card">
          <div>
            <header>
              <strong>${specName}</strong>
              <p class="card-meta"><small>Specialization #${escapeHtml(specId ?? "-")}</small></p>
            </header>
            <p class="card-meta"><strong>Consultation Fee:</strong> ${fee}</p>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="secondary outline delete-specialization-btn"
              data-spec-id="${escapeHtml(specId)}"
              data-spec-name="${specName}"
            >
              Delete Specialization
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="items-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".delete-specialization-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const specId = Number(btn.dataset.specId);
            const specName = btn.dataset.specName || `Specialization #${specId}`;
            if (!specId) return;

            const confirmed = window.confirm(`Delete ${specName} (#${specId})?`);
            if (!confirmed) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/management/specializations/${specId}`, {
                    method: "DELETE",
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(formatErrorDetail(data, "Could not delete specialization."), true);
                    return;
                }
                showAlert(data?.message || `Specialization #${specId} deleted.`);
                await loadSpecializations();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to delete specialization.", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

function renderDepartments(items) {
    const container = document.getElementById("departments-container");
    if (!container) return;

    if (!Array.isArray(items) || items.length === 0) {
        container.innerHTML = "<article><p>No departments found.</p></article>";
        return;
    }

    const cardsHtml = items
        .map((dept) => {
            const deptId = dept.departmentId ?? dept.department_id;
            const deptName = escapeHtml(dept.departmentName ?? dept.department_name ?? "-");

            return `
        <article class="org-card">
          <div>
            <header>
              <strong>${deptName}</strong>
              <p class="card-meta"><small>Department #${escapeHtml(deptId ?? "-")}</small></p>
            </header>
          </div>
          <footer class="card-actions">
            <button
              type="button"
              class="secondary outline delete-department-btn"
              data-dept-id="${escapeHtml(deptId)}"
              data-dept-name="${deptName}"
            >
              Delete Department
            </button>
          </footer>
        </article>
      `;
        })
        .join("");

    container.innerHTML = `<div class="items-grid">${cardsHtml}</div>`;

    container.querySelectorAll(".delete-department-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const deptId = Number(btn.dataset.deptId);
            const deptName = btn.dataset.deptName || `Department #${deptId}`;
            if (!deptId) return;

            const confirmed = window.confirm(`Delete ${deptName} (#${deptId})?`);
            if (!confirmed) return;

            hideAlert();
            btn.disabled = true;
            try {
                const res = await sendRequest(`/management/departments/${deptId}`, {
                    method: "DELETE",
                });
                const data = await parseJsonSafe(res);
                if (!res.ok) {
                    showAlert(formatErrorDetail(data, "Could not delete department."), true);
                    return;
                }
                showAlert(data?.message || `Department #${deptId} deleted.`);
                await loadDepartments();
            } catch (err) {
                if (err.message !== "Unauthorized") {
                    showAlert(err.message || "Failed to delete department.", true);
                }
            } finally {
                btn.disabled = false;
            }
        });
    });
}

async function loadSpecializations() {
    const container = document.getElementById("specializations-container");
    try {
        const res = await sendRequest("/management/specializations");
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(formatErrorDetail(data, "Failed to load specializations."))}</p></article>`;
            }
            return;
        }
        specializationsList = Array.isArray(data) ? data : data?.specializations || [];
        renderSpecializations(specializationsList);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load specializations.")}</p></article>`;
        }
    }
}

async function loadDepartments() {
    const container = document.getElementById("departments-container");
    try {
        const res = await sendRequest("/management/departments");
        const data = await parseJsonSafe(res);
        if (!res.ok) {
            if (container) {
                container.innerHTML = `<article><p>${escapeHtml(formatErrorDetail(data, "Failed to load departments."))}</p></article>`;
            }
            return;
        }
        departmentsList = Array.isArray(data) ? data : data?.departments || [];
        renderDepartments(departmentsList);
    } catch (err) {
        if (err.message !== "Unauthorized" && container) {
            container.innerHTML = `<article><p>${escapeHtml(err.message || "Failed to load departments.")}</p></article>`;
        }
    }
}

function bindEvents() {
    document.getElementById("refresh-btn")?.addEventListener("click", async () => {
        hideAlert();
        await Promise.all([loadSpecializations(), loadDepartments()]);
    });

    document.getElementById("logout-btn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        window.location.href = LOGIN_URL;
    });

    const createSpecForm = document.getElementById("create-specialization-form");
    const createSpecBtn = document.getElementById("create-specialization-btn");
    createSpecForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const specName = document.getElementById("specialization-name")?.value.trim();
        const feeRaw = document.getElementById("consult-fee")?.value.trim();
        const consultFee = feeRaw !== "" ? Number(feeRaw) : NaN;

        if (!specName || Number.isNaN(consultFee) || consultFee < 0) {
            showAlert("Please provide a valid specialization name and consultation fee.", true);
            return;
        }

        if (createSpecBtn) createSpecBtn.disabled = true;
        try {
            const res = await sendRequest("/management/specializations", {
                method: "POST",
                body: {
                    specialization_name: specName,
                    consult_fee: consultFee,
                },
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                showAlert(formatErrorDetail(data, "Could not create specialization."), true);
                return;
            }
            createSpecForm.reset();
            showAlert(data?.message || "Specialization created.");
            await loadSpecializations();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to create specialization.", true);
            }
        } finally {
            if (createSpecBtn) createSpecBtn.disabled = false;
        }
    });

    const createDeptForm = document.getElementById("create-department-form");
    const createDeptBtn = document.getElementById("create-department-btn");
    createDeptForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const deptName = document.getElementById("department-name")?.value.trim();
        if (!deptName) {
            showAlert("Please provide a department name.", true);
            return;
        }

        if (createDeptBtn) createDeptBtn.disabled = true;
        try {
            const res = await sendRequest("/management/departments", {
                method: "POST",
                body: {
                    department_name: deptName,
                },
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                showAlert(formatErrorDetail(data, "Could not create department."), true);
                return;
            }
            createDeptForm.reset();
            showAlert(data?.message || "Department created.");
            await loadDepartments();
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to create department.", true);
            }
        } finally {
            if (createDeptBtn) createDeptBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await Promise.all([loadSpecializations(), loadDepartments()]);
});