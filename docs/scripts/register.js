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

function bindRegisterForm() {
  const form = document.getElementById("register-form");
  const submitBtn = document.getElementById("submit-register-btn");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const telRaw = document.getElementById("reg-tel").value.trim();
    const emergencyRaw = document.getElementById("reg-emergency").value.trim();

    const payload = {
      name: document.getElementById("reg-name").value.trim(),
      email: document.getElementById("reg-email").value.trim(),
      tel_num: telRaw ? Number(telRaw) : null,
      dob: document.getElementById("reg-dob").value,
      gender: document.getElementById("reg-gender").value,
      address: document.getElementById("reg-address").value.trim(),
      emergency_contact: Number(emergencyRaw),
    };

    if (submitBtn) submitBtn.disabled = true;

    try {
      const regRes = await sendRequest("/auth/register", {
        method: "POST",
        skipVerify: true,
        body: payload,
      });
      const regData = await parseJsonSafe(regRes);

      if (!regRes.ok) {
        showAlert(regData?.detail || "Registration failed", true);
        return;
      }

      const verifyRes = await sendRequest("/auth/verify-code", {
        method: "POST",
        skipVerify: true,
        body: { user_id: regData.user_id, code: regData.code },
      });
      const verifyData = await parseJsonSafe(verifyRes);

      if (!verifyRes.ok) {
        showAlert(verifyData?.detail || "Account created, please sign in on the login page.", true);
        return;
      }

      if (verifyData?.token) {
        localStorage.setItem("token", verifyData.token);
      }
      window.location.href = "patient.html";
    } catch (err) {
      showAlert(err.message || "Registration request failed", true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindRegisterForm();
});