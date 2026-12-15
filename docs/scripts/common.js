const API_BASE_URL = window.API_BASE_URL || "http://127.0.0.1:8000";
const TOKEN_KEY = "token";
const LOGIN_PAGE = "index.html";

function redirectToLogin() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.href = LOGIN_PAGE;
}

function parseToken(token) {
  if (!token || !token.includes(":")) return null;
  const idx = token.indexOf(":");
  const userId = Number(token.slice(0, idx).trim());
  const code = token.slice(idx + 1).trim();
  if (!Number.isInteger(userId) || userId <= 0 || !code) return null;
  return { user_id: userId, code };
}

async function sendRequest(url, options = {}) {
  const { skipVerify = false, ...fetchOptions } = options;
  const token = localStorage.getItem(TOKEN_KEY);

  if (!skipVerify) {
    const parsed = parseToken(token);
    if (!parsed) {
      redirectToLogin();
      throw new Error("Missing or invalid token");
    }

    const verifyRes = await fetch(`${API_BASE_URL}/auth/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    });

    if (verifyRes.status === 401) {
      redirectToLogin();
      throw new Error("Unauthorized");
    }
  }

  const fullUrl =
    url.startsWith("http://") || url.startsWith("https://")
      ? url
      : `${API_BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;

  const headers = new Headers(fetchOptions.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (
    fetchOptions.body &&
    typeof fetchOptions.body === "object" &&
    !(fetchOptions.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
    fetchOptions.body = JSON.stringify(fetchOptions.body);
  }

  const res = await fetch(fullUrl, { ...fetchOptions, headers });

  if (res.status === 401) {
    redirectToLogin();
    throw new Error("Unauthorized");
  }

  return res;
}

window.sendRequest = sendRequest;