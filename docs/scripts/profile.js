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

function populateProfileForm(profile) {
    if (!profile || typeof profile !== "object") return;

    const nameEl = document.getElementById("prof-name");
    const emailEl = document.getElementById("prof-email");
    const telEl = document.getElementById("prof-tel");
    const dobEl = document.getElementById("prof-dob");
    const genderEl = document.getElementById("prof-gender");
    const addressEl = document.getElementById("prof-address");
    const emergencyEl = document.getElementById("prof-emergency");

    if (nameEl && profile.name != null) nameEl.value = profile.name;
    if (emailEl && profile.email != null) emailEl.value = profile.email;
    if (telEl && profile.telNum != null) telEl.value = profile.telNum;
    if (dobEl && profile.dob != null) dobEl.value = String(profile.dob).slice(0, 10);
    if (genderEl && profile.gender != null) genderEl.value = profile.gender;
    if (addressEl && profile.address != null) addressEl.value = profile.address;
    if (emergencyEl && profile.emergencyContact != null) {
        emergencyEl.value = profile.emergencyContact;
    }
}

async function loadCurrentProfile() {
    const token = localStorage.getItem("token");
    if (!token || !token.includes(":")) return;

    const idx = token.indexOf(":");
    const userId = Number(token.slice(0, idx).trim());
    const code = token.slice(idx + 1).trim();
    if (!Number.isInteger(userId) || userId <= 0 || !code) return;

    try {
        const res = await sendRequest("/auth/verify-code", {
            method: "POST",
            skipVerify: true,
            body: { user_id: userId, code },
        });
        if (!res.ok) return;
        const data = await parseJsonSafe(res);
        populateProfileForm(data?.user);
    } catch {
        // User can still enter fields manually if needed
    }
}

function buildUpdatePayload() {
    const payload = {};

    const name = document.getElementById("prof-name")?.value.trim();
    const email = document.getElementById("prof-email")?.value.trim();
    const telRaw = document.getElementById("prof-tel")?.value.trim();
    const dob = document.getElementById("prof-dob")?.value;
    const gender = document.getElementById("prof-gender")?.value;
    const address = document.getElementById("prof-address")?.value.trim();
    const emergencyRaw = document.getElementById("prof-emergency")?.value.trim();

    if (name) payload.name = name;
    if (email) payload.email = email;
    if (telRaw) payload.tel_num = Number(telRaw);
    if (dob) payload.dob = dob;
    if (gender) payload.gender = gender;
    if (address) payload.address = address;
    if (emergencyRaw) payload.emergency_contact = Number(emergencyRaw);

    return payload;
}

function bindProfileForm() {
    const form = document.getElementById("profile-form");
    const saveBtn = document.getElementById("save-profile-btn");

    form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert();

        const payload = buildUpdatePayload();
        if (Object.keys(payload).length === 0) {
            showAlert("Enter at least one field to update.", true);
            return;
        }

        if (saveBtn) saveBtn.disabled = true;

        try {
            const res = await sendRequest("/patients/me", {
                method: "PATCH",
                body: payload,
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                showAlert(data?.detail || "Failed to update profile", true);
                return;
            }

            populateProfileForm(data?.profile);
            showAlert(data?.message || "Profile updated.");
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to update profile", true);
            }
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });
}

function bindDeleteAccount() {
    const checkbox = document.getElementById("confirm-delete-checkbox");
    const deleteBtn = document.getElementById("delete-account-btn");

    checkbox?.addEventListener("change", () => {
        if (deleteBtn) deleteBtn.disabled = !checkbox.checked;
    });

    deleteBtn?.addEventListener("click", async () => {
        if (!checkbox?.checked) return;
        hideAlert();
        deleteBtn.disabled = true;

        try {
            const res = await sendRequest("/patients/me", {
                method: "DELETE",
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                showAlert(data?.detail || "Failed to delete account", true);
                deleteBtn.disabled = !checkbox.checked;
                return;
            }

            localStorage.removeItem("token");
            window.location.href = LOGIN_URL;
        } catch (err) {
            if (err.message !== "Unauthorized") {
                showAlert(err.message || "Failed to delete account", true);
                deleteBtn.disabled = !checkbox.checked;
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
    bindProfileForm();
    bindDeleteAccount();
    bindLogout();
    await loadCurrentProfile();
});