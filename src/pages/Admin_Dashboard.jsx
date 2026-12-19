import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { apiRequest, clearToken, getToken } from "../api/client";
import Dashboard from "./Member_Dashboard";
import "../css/Admin_Dashboard.css";

function AdminDashboard() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("loading");
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    const verifyAccess = async () => {
      setStatus("loading");
      setError("");

      if (!getToken()) {
        setStatus("signin");
        return;
      }

      try {
        // Role and block permissions come from the authenticated backend session.
        const data = await apiRequest("/api/auth/me");
        if (!active) return;

        if (data?.account?.role !== "admin") {
          setStatus("forbidden");
          return;
        }

        // Use the same authenticated profile endpoint as Settings for image
        // references. This keeps the Admin header/sidebar in sync after login
        // and after a replacement, instead of relying only on session state.
        let nextAccount = data.account;
        try {
          const profileData = await apiRequest("/api/auth/profile");
          const profile = profileData?.account?.profile;
          if (profile && nextAccount?.user) {
            nextAccount = {
              ...nextAccount,
              user: {
                ...nextAccount.user,
                ...profile,
              },
            };
          }
        } catch {
          // /api/auth/me already resolved image paths; keep the session account.
        }

        if (!active) return;
        setAccount(nextAccount);
        setStatus("allowed");
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          clearToken();
          setStatus("signin");
        } else {
          setError(err.message || "Unable to verify admin access");
          setStatus("error");
        }
      }
    };

    verifyAccess();
    return () => { active = false; };
  }, [attempt]);

  const signOut = useCallback(() => {
    clearToken();
    navigate("/login");
  }, [navigate]);

  const handleProfileUpdated = useCallback((patch = {}) => {
    setAccount((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        user: {
          ...prev.user,
          ...(patch.profileImage !== undefined ? { profileImage: patch.profileImage } : {}),
          ...(patch.coverImage !== undefined ? { coverImage: patch.coverImage } : {}),
        },
      };
    });
  }, []);

  // Existing Account.managedBlocks is the project's manager-responsibility
  // permission field. An admin with assigned blocks keeps both admin and
  // manager navigation.
  const hasManagerResponsibilities = Boolean(account?.managedBlocks?.length);

  if (status === "allowed") {
    return (
      <div className="admin-dashboard">
        <Dashboard
          mode="admin"
          basePath="/admin"
          authAccount={account}
          hasManagerResponsibilities={hasManagerResponsibilities}
          onProfileUpdated={handleProfileUpdated}
        />
      </div>
    );
  }

  const content = {
    loading: {
      title: "Loading Admin Dashboard...",
      text: "Verifying your authenticated admin session.",
      action: null,
    },
    signin: {
      title: "Sign in required",
      text: "Please log in with an admin account to view the Admin Dashboard.",
      action: { label: "Go to Login", onClick: () => navigate("/login") },
    },
    forbidden: {
      title: "Admin access required",
      text: "This account does not have admin access. Unrelated roles cannot open the Admin Dashboard.",
      action: { label: "Sign out", onClick: signOut },
    },
    error: {
      title: "Could not verify access",
      text: error,
      action: { label: "Retry", onClick: () => setAttempt((value) => value + 1) },
    },
  }[status] || { title: "", text: "", action: null };

  return (
    <div className="admin-dashboard">
      <div className="admin-access-screen">
        <div className="admin-access-card">
          <h2>{content.title}</h2>
          <p>{content.text}</p>
          {content.action && (
            <button type="button" onClick={content.action.onClick}>
              {content.action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
