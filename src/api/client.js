const configuredApiUrl = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");

// Local development keeps the existing default. Production builds must receive
// the real backend URL at build time; they must never silently use localhost.
const API_BASE = configuredApiUrl || (import.meta.env.DEV ? "http://localhost:5000" : "");

const requireApiBase = () => {
  if (!API_BASE) {
    throw new Error(
      "VITE_API_URL is not configured. Set the GitHub repository variable to the public backend URL and rebuild the frontend."
    );
  }
  return API_BASE;
};
export const getApiBaseUrl = requireApiBase;

export const getToken = () => localStorage.getItem("shimu_token");
export const setToken = (token) => {
  localStorage.setItem("shimu_token", token);
  window.dispatchEvent(new Event("shimu:auth-change"));
};
export const clearToken = () => {
  localStorage.removeItem("shimu_token");
  window.dispatchEvent(new Event("shimu:auth-change"));
};

export async function apiRequest(path, { method = "GET", body, token = getToken(), headers = {} } = {}) {
  const res = await fetch(`${requireApiBase()}${path}`, {
    method,
    // Session/profile reads must reflect the latest saved image references.
    cache: "no-store",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const error = new Error(data?.message || `Request failed (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}
