import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Building2, RefreshCw, ShieldCheck } from "lucide-react";

import "../css/Welcome.css";
import { apiRequest, clearToken, getToken } from "../api/client";
import { waitForBackend } from "../utils/backendStartup";
import { getDashboardPathForAccount } from "../utils/sessionRouting";

function Welcome() {
  const navigate = useNavigate();
  const startupStartedRef = useRef(false);
  const [status, setStatus] = useState("Checking server...");
  const [connectionError, setConnectionError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (startupStartedRef.current) return;
    startupStartedRef.current = true;

    const start = async () => {
      setConnectionError("");

      try {
        await waitForBackend({ onStatus: (nextStatus) => {
          setStatus(nextStatus);
        } });
      } catch (error) {
        setConnectionError(error.message || "Unable to connect to the server.");
        setStatus("Connection problem");
        return;
      }

      const token = getToken();
      if (!token) {
        navigate("/login", { replace: true });
        return;
      }

      setStatus("Verifying session...");

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          const session = await apiRequest("/api/auth/me", { token });

          const path = getDashboardPathForAccount(session?.account);
          if (!path) {
            clearToken();
            navigate("/login", { replace: true });
            return;
          }

          setStatus("Welcome back!");
          navigate(path, { replace: true });
          return;
        } catch (error) {
          if (error.status === 401 || error.status === 403) {
            clearToken();
            navigate("/login", { replace: true });
            return;
          }

          if (attempt < 3) {
            await new Promise((resolve) => window.setTimeout(resolve, 1000));
          } else {
            setConnectionError(error.message || "Unable to verify your session.");
            setStatus("Connection problem");
          }
        }
      }
    };

    start();
  }, [navigate, retryKey]);

  const retry = () => {
    startupStartedRef.current = false;
    setStatus("Checking server...");
    setConnectionError("");
    setRetryKey((value) => value + 1);
  };

  return (
    <motion.main
      className="intro-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="intro-ambient intro-ambient-one" />
      <div className="intro-ambient intro-ambient-two" />

      <section className="intro-card" aria-live="polite">
        <motion.div
          className="intro-brand-mark"
          initial={{ scale: 0.82, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <Building2 size={34} strokeWidth={1.8} />
        </motion.div>

        <motion.div
          className="intro-brand"
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <span>শিমু ছাত্রাবাস</span>
          <h1>Shimu Hostel</h1>
        </motion.div>

        <div className="intro-progress" aria-hidden="true">
          <span />
        </div>

        <div className="intro-status">
          {!connectionError ? (
            <ShieldCheck size={17} />
          ) : (
            <RefreshCw size={17} />
          )}
          <span>{status}</span>
        </div>

        {connectionError && (
          <div className="intro-error">
            <p>{connectionError}</p>
            <button type="button" onClick={retry}>
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        )}
      </section>
    </motion.main>
  );
}

export default Welcome;
