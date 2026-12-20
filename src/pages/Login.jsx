import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  LockKeyhole,
  UserRound,
  Home,
  ShieldCheck
} from "lucide-react";

import "../css/Login.css";
import { apiRequest, setToken, clearToken } from "../api/client";
import { useTheme } from "../theme/ThemeProvider";

function Login() {
  const navigate = useNavigate();
  const { setAuthenticatedThemePreference } = useTheme();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { loginId, password },
        token: null,
      });
      setToken(data.token);
      setAuthenticatedThemePreference(data.account?.themePreference || "system");
      // Role comes from the backend login response; member behavior is unchanged.
      const role = data.account?.role;
      navigate(role === "manager" ? "/manager" : role === "admin" ? "/admin" : "/dashboard");
    } catch (err) {
      clearToken();
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.main
      className="login-page"
      initial={{ opacity: 0, scale: 1.04, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -15 }}
      transition={{
        duration: 0.45,
        ease: [0.22, 1, 0.36, 1]
      }}
    >

      {/* Background Decorations */}
      <div className="login-orb orb-one"></div>
      <div className="login-orb orb-two"></div>
      <div className="login-orb orb-three"></div>

      {/* Back Button */}
      <button
        className="back-button"
        onClick={() => navigate("/")}
      >
        <ArrowLeft size={19} />
        <span>Back to Welcome</span>
      </button>

      {/* Login Container */}
      <section className="login-container">

        {/* Left Side */}
        <div className="login-intro">

          <div className="login-brand">
            <div className="login-brand-icon">
              <Home size={25} />
            </div>
            <span>Shimu Hostel</span>
          </div>

          <div className="intro-content">
            <span className="intro-tag">
              <span className="intro-dot"></span>
              WELCOME BACK
            </span>

            <h1>
              Your Home.
              <br />
              Your <span>Space.</span>
            </h1>

            <p>
              Every great day starts with a place
              you belong. Welcome back to Shimu
              Hostel.
            </p>

            <div className="intro-decoration">
              <div className="decoration-circle">
                <Home size={34} />
              </div>
              <div className="decoration-lines">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>

          <div className="intro-footer">
            A place to belong. A family to grow with.
          </div>

        </div>

        {/* Right Side */}
        <div className="login-form-area">

          <div className="login-heading">
            <span className="form-eyebrow">
              MEMBER ACCESS
            </span>

            <h2>Welcome Back!</h2>

            <p>
              Enter your credentials to continue.
            </p>
          </div>

          <form onSubmit={handleLogin}>

            <div className="form-group">
              <label htmlFor="loginId">
                Login ID
              </label>

              <div className="input-wrapper">
                <UserRound size={19} />

                <input
                  id="loginId"
                  type="text"
                  placeholder="Enter your login ID"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">
                Password
              </label>

              <div className="input-wrapper">
                <LockKeyhole size={19} />

                <input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && (
              <p style={{ color: "var(--dash-status-error-text, #b42318)", fontSize: 13, marginBottom: 12 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              className="login-submit"
              disabled={loading}
            >
              <span>{loading ? "Logging in..." : "Login"}</span>
              <ArrowRight size={19} />
            </button>

          </form>

          <div className="login-security">
            <ShieldCheck size={17} />
            <span>Shimu Hostel Member Portal</span>
          </div>

        </div>

      </section>

      <footer className="login-bottom">
        © Shimu Hostel · All rights reserved
      </footer>

    </motion.main>
  );
}

export default Login;
