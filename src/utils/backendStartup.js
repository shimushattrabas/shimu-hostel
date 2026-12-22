import { getApiBaseUrl } from "../api/client";

export async function waitForBackend({
  maxAttempts = 12,
  timeoutMs = 4500,
  onStatus,
} = {}) {
  const baseUrl = getApiBaseUrl();

  let consecutiveFailures = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt === 1) onStatus?.("Checking server...");
    else if (consecutiveFailures >= 2) onStatus?.("Almost there...");
    else onStatus?.("Waking up server...");

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        cache: "no-store",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (response.ok && data?.database === "Connected") {
        onStatus?.("Almost there...");
        return data;
      }

      consecutiveFailures += 1;
      onStatus?.(consecutiveFailures >= 2 ? "Almost there..." : "Waking up server...");
    } catch {
      consecutiveFailures += 1;
      onStatus?.(consecutiveFailures >= 2 ? "Almost there..." : "Waking up server...");
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (attempt < maxAttempts) {
      const delay = Math.min(6000, 1200 * (1.35 ** (attempt - 1)));
      await new Promise((resolve) => window.setTimeout(resolve, delay));
    }
  }

  const error = new Error("The backend is currently unavailable.");
  error.code = "BACKEND_UNAVAILABLE";
  throw error;
}
