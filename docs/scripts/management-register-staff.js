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

function syncRoleFields() {
    const role = document.getElementById("reg-role")?.value || "doctor";

    const doctorBox = document.getElementById("doctor-fields");
    const nurseBox = document.getElementById("nurse-fields");
    const mgmtBox = document.getElementById("management-fields");

    const specInput = document.getElementById("reg-specialization-id");
    const wardInput = document.getElementById("reg-ward-no");
    const shiftInput = document.getElementById("reg-shift-hours");
    const deptInput = document.getElementById("reg-department-id");

    if (doctorBox) doctorBox.hidden = role !== "doctor";
    if (nurseBox) nurseBox.hidden = role !== "nurse";
    if (mgmtBox) mgmtBox.hidden = role !== "management";

    if (specInput) specInput.required = role === "doctor";
    if (wardInput) wardInput.required = role === "nurse";
    if (shiftInput) shiftInput.required = role === "nurse";
    if (deptInput) deptInput.required = role === "management";
}

function renderCreatedStaff(data) {
    const resultBox = document.getElementById("result-box");
    if (!resultBox || !data) return;

    const userId = escapeHtml(data.user_id ?? data.userId ?? "-");
    const name = escapeHtml(data.name ?? "-");
    const email = escapeHtml(data.email ?? "-");
    const role = escapeHtml(data.role ?? "-");
    const code = escapeHtml(data.code ?? "-");

    resultBox.hidden = false;
    resultBox.innerHTML = `
    <hr />
    <p><strong>Staff Account Created</strong></p>
    <p>User ID: #${userId} · Role: ${role}</p>
    <p>Name: ${name} · Email: ${email}</p>
    <p>2FA Code: <code>${code}</code></p>
  `;
}

function bindRegisterStaffForm() {
    const form = document.getElementById("register-staff-form");
    const submitBtn = document.getElementById("submit-register-staff-btn");
    const roleSelect = document.getElementById("reg-role");

    roleSelect?.addEventListener("change", syncRoleFields);

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const role = roleSelect?.value || "doctor";
        const telRaw = document.getElementById("reg-tel").value.trim();
        const salaryRaw = document.getElementById("reg-salary").value.trim();
        const bossRaw = document.getElementById("reg-boss-id").value.trim();

        const payload = {
            role,
            name: document.getElementById("reg-name").value.trim(),
            email: document.getElementById("reg-email").value.trim(),
            tel_num: telRaw ? Number(telRaw) : null,
            salary: salaryRaw !== "" ? Number(salaryRaw) : null,
            hire_date: document.getElementById("reg-hire-date").value,
            boss_id: bossRaw ? Number(bossRaw) : null,
        };

        if (role === "doctor") {
            const specRaw = document.getElementById("reg-specialization-id").value.trim();
            payload.specialization_id = specRaw ? Number(specRaw) : null;
        } else if (role === "nurse") {
            const wardRaw = document.getElementById("reg-ward-no").value.trim();
            payload.ward_no = wardRaw ? Number(wardRaw) : null;
            payload.shift_hours = document.getElementById("reg-shift-hours").value.trim();
        } else if (role === "management") {
            const deptRaw = document.getElementById("reg-department-id").value.trim();
            payload.department_id = deptRaw ? Number(deptRaw) : null;
        }

        if (submitBtn) submitBtn.disabled = true;

        try {
            const res = await sendRequest("/auth/admin/register", {
                method: "POST",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                const detail = Array.isArray(data?.detail)
                    ? data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
                    : data?.detail || "Staff registration failed";
                showAlert(detail, true);
                return;
            }

            form.reset();
            syncRoleFields();
            renderCreatedStaff(data);
            showAlert("Staff account created successfully.");
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Registration request failed", true);
            }
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    syncRoleFields();
    bindRegisterStaffForm();
});