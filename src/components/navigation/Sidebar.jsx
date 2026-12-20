import { useEffect, useState } from "react";
import { Home } from "lucide-react";

function resolveImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const value = url.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
  if (!apiBase) return value;
  return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
}

function Sidebar({ navigation, activeTab, onNavigate, profileImage, profile }) {
  const name = profile?.name || "Member";
  const roleLabel = profile?.role === "admin"
    ? "Admin"
    : profile?.role === "manager"
      ? "Hostel Manager"
      : "Hostel Member";

  const avatar = resolveImageUrl(profile?.profileImage) || resolveImageUrl(profileImage) || profileImage || "";
  const [src, setSrc] = useState(avatar);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(avatar);
    setFailed(false);
  }, [avatar]);

  return (
    <aside className="desktop-sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <Home size={23} />
        </div>
        <span>Shimu Hostel</span>
      </div>

      <p className="sidebar-caption">MENU</p>

      {navigation.map((item) => {
        const Icon = item.icon;

        return (
          <button
            key={item.id}
            className={`sidebar-link ${
              activeTab === item.id ? "active" : ""
            }`}
            onClick={() => onNavigate(item.id)}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </button>
        );
      })}

      <div className="sidebar-profile">
        {src && !failed ? (
          <img
            src={src}
            alt="Member profile"
            onError={() => {
              const fallback = resolveImageUrl(profileImage) || profileImage || "";
              if (fallback && src !== fallback) {
                setSrc(fallback);
                setFailed(false);
              } else {
                setFailed(true);
                setSrc("");
              }
            }}
          />
        ) : (
          <div
            aria-label="Member profile"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "var(--dash-tint, #edf6ef)",
              color: "var(--dash-primary-strong, #4f7f61)",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {(name || "M").charAt(0).toUpperCase()}
          </div>
        )}

        <div>
          <strong>{name}</strong>
          <small>{roleLabel}</small>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
