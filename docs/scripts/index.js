const ROLE_PAGES = {
  management: "management.html",
  doctor: "doctor.html",
  nurse: "nurse.html",
  patient: "patient.html",
};

let pendingUserId = null;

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

function resolveRolePage(user) {
  if (!user || typeof user !== "object") return ROLE_PAGES.patient;
  if (user.is_management) return ROLE_PAGES.management;
  if (user.is_doctor) return ROLE_PAGES.doctor;
  if (user.is_nurse) return ROLE_PAGES.nurse;
  return ROLE_PAGES.patient;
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

function completeLogin(data) {
  if (data?.token) {
    localStorage.setItem("token", data.token);
  }
  window.location.href = resolveRolePage(data?.user);
}

async function checkExistingSession() {
  const token = localStorage.getItem("token");
  if (!token || !token.includes(":")) return;

  const idx = token.indexOf(":");
  const userId = Number(token.slice(0, idx).trim());
  const code = token.slice(idx + 1).trim();
  if (!Number.isInteger(userId) || userId <= 0 || !code) {
    localStorage.removeItem("token");
    return;
  }

  try {
    const res = await sendRequest("/auth/verify-code", {
      method: "POST",
      skipVerify: true,
      body: { user_id: userId, code },
    });
    if (res.ok) {
      const data = await parseJsonSafe(res);
      completeLogin(data);
    } else if (res.status === 401) {
      localStorage.removeItem("token");
    }
  } catch {
    // Allow manual sign-in if offline or unreachable
  }
}

function bindEmailForm() {
  const form = document.getElementById("email-form");
  const otpBox = document.getElementById("otp-box");
  const otpHint = document.getElementById("otp-hint");
  const otpInput = document.getElementById("otp-code");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const email = document.getElementById("login-email").value.trim();
    try {
      const res = await sendRequest("/auth/request-code", {
        method: "POST",
        skipVerify: true,
        body: { email },
      });
      const data = await parseJsonSafe(res);

      if (!res.ok) {
        otpBox.hidden = true;
        pendingUserId = null;
        showAlert(data?.detail || "Could not find account or send 2FA pass", true);
        return;
      }

      pendingUserId = data.user_id;
      otpBox.hidden = false;
      if (otpHint) {
        otpHint.textContent = `Enter the password we sent to your email.`;
      }
      if (otpInput) {
        otpInput.value = "";
        otpInput.focus();
      }
    } catch (err) {
      showAlert(err.message || "Request failed", true);
    }
  });
}

function bindOtpForm() {
  const form = document.getElementById("otp-form");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const code = document.getElementById("otp-code").value.trim();
    if (!pendingUserId) {
      showAlert("Please enter your email first to request a 2FA pass.", true);
      return;
    }

    try {
      const res = await sendRequest("/auth/verify-code", {
        method: "POST",
        skipVerify: true,
        body: { user_id: pendingUserId, code },
      });
      const data = await parseJsonSafe(res);

      if (!res.ok) {
        showAlert(data?.detail || "Invalid 2FA pass", true);
        return;
      }

      completeLogin(data);
    } catch (err) {
      showAlert(err.message || "Verification failed", true);
    }
  });
}

function bindBottomLoginButton() {
  const btn = document.getElementById("bottom-login-btn");
  btn?.addEventListener("click", () => {
    const otpBox = document.getElementById("otp-box");
    if (otpBox && !otpBox.hidden) {
      document.getElementById("otp-form")?.requestSubmit();
    } else {
      document.getElementById("email-form")?.requestSubmit();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindEmailForm();
  bindOtpForm();
  bindBottomLoginButton();
  checkExistingSession();
});