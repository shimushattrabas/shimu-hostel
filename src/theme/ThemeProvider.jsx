import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest, getToken } from "../api/client";

const ThemeContext = createContext(null);
const THEME_OPTIONS = ["light", "dark", "system"];
const GUEST_THEME_KEY = "shimu_theme_guest";
const ACCOUNT_THEME_PREFIX = "shimu_theme_account:";

function isThemeOption(value) {
  return THEME_OPTIONS.includes(value);
}

function getAccountId(token) {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

function readPreference(key) {
  try {
    const stored = localStorage.getItem(key);
    return isThemeOption(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function savePreference(key, preference) {
  try {
    localStorage.setItem(key, preference);
  } catch (error) {
    console.error("Unable to cache the theme preference:", error);
  }
}

function getInitialPreference() {
  const token = getToken();
  const accountId = getAccountId(token);
  return readPreference(accountId ? `${ACCOUNT_THEME_PREFIX}${accountId}` : GUEST_THEME_KEY);
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(getInitialPreference);
  const [accountId, setAccountId] = useState(() => getAccountId(getToken()));
  const [persistenceError, setPersistenceError] = useState("");
  const saveQueue = useRef(Promise.resolve());
  const saveRevision = useRef(0);

  const applyPreference = useCallback((nextPreference) => {
    setPreference(nextPreference);
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const resolved = nextPreference === "system"
      ? (media.matches ? "dark" : "light")
      : nextPreference;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
  }, []);

  useEffect(() => {
    applyPreference(preference);
    if (preference !== "system") return undefined;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => {
      document.documentElement.dataset.theme = media.matches ? "dark" : "light";
      document.documentElement.style.colorScheme = media.matches ? "dark" : "light";
    };
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, [applyPreference, preference]);

  useEffect(() => {
    let active = true;
    const refreshAccountPreference = () => {
      const token = getToken();
      const nextAccountId = getAccountId(token);
      setAccountId(nextAccountId);
      setPersistenceError("");

      if (!token || !nextAccountId) {
        const guestPreference = readPreference(GUEST_THEME_KEY);
        applyPreference(guestPreference);
        return;
      }

      const cacheKey = `${ACCOUNT_THEME_PREFIX}${nextAccountId}`;
      const cachedPreference = readPreference(cacheKey);
      applyPreference(cachedPreference);
      apiRequest("/api/auth/me")
        .then((data) => {
          if (!active || getAccountId(getToken()) !== nextAccountId) return;
          const savedPreference = isThemeOption(data?.account?.themePreference)
            ? data.account.themePreference
            : "system";
          savePreference(cacheKey, savedPreference);
          applyPreference(savedPreference);
        })
        .catch((error) => {
          if (!active || error.status === 401 || error.status === 403) return;
          setPersistenceError(error.message || "Unable to load the account theme preference.");
        });
    };

    refreshAccountPreference();
    window.addEventListener("shimu:auth-change", refreshAccountPreference);
    window.addEventListener("storage", refreshAccountPreference);
    return () => {
      active = false;
      window.removeEventListener("shimu:auth-change", refreshAccountPreference);
      window.removeEventListener("storage", refreshAccountPreference);
    };
  }, [applyPreference]);

  const setThemePreference = useCallback((nextPreference, { localOnly = false } = {}) => {
    if (!isThemeOption(nextPreference)) {
      return Promise.reject(new Error("Choose Light, Dark, or System."));
    }

    applyPreference(nextPreference);
    setPersistenceError("");
    const currentToken = getToken();
    const currentAccountId = localOnly ? null : getAccountId(currentToken);
    const storageKey = currentAccountId
      ? `${ACCOUNT_THEME_PREFIX}${currentAccountId}`
      : GUEST_THEME_KEY;
    savePreference(storageKey, nextPreference);

    if (!currentAccountId || !currentToken) {
      return Promise.resolve({ persisted: false });
    }

    const revision = ++saveRevision.current;
    const save = saveQueue.current
      .catch(() => undefined)
      .then(() => apiRequest("/api/auth/theme", {
        method: "PATCH",
        body: { themePreference: nextPreference },
        token: currentToken,
      }));
    saveQueue.current = save;
    return save.then((data) => {
      const savedPreference = isThemeOption(data?.themePreference) ? data.themePreference : nextPreference;
      savePreference(storageKey, savedPreference);
      if (revision === saveRevision.current && getAccountId(getToken()) === currentAccountId) {
        applyPreference(savedPreference);
        setPersistenceError("");
      }
      return { persisted: true };
    }).catch((error) => {
      setPersistenceError(error.message || "Unable to save the theme preference.");
      throw error;
    });
  }, [applyPreference]);

  const setAuthenticatedThemePreference = useCallback((nextPreference) => {
    if (!isThemeOption(nextPreference)) return;
    const nextAccountId = getAccountId(getToken());
    if (!nextAccountId) return;
    setAccountId(nextAccountId);
    savePreference(`${ACCOUNT_THEME_PREFIX}${nextAccountId}`, nextPreference);
    applyPreference(nextPreference);
  }, [applyPreference]);

  const value = useMemo(() => ({
    preference,
    setThemePreference,
    setAuthenticatedThemePreference,
    accountId,
    persistenceError,
  }), [accountId, persistenceError, preference, setAuthenticatedThemePreference, setThemePreference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within a ThemeProvider.");
  return context;
}
