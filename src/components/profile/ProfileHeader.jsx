import { useEffect, useState } from "react";
import { Home, CalendarDays } from "lucide-react";
import styles from "./ProfileHeader.module.css";

function formatJoined(dateValue) {
  if (!dateValue) return "Joined";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "Joined";
  return `Joined ${d.toLocaleString("en-US", { month: "short", year: "numeric" })}`;
}

function resolveImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const value = url.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
  if (!apiBase) return value;
  return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
}

function ProfileHeader({ profileImage, mode, profile, profileActions = [], onProfileAction }) {
  const isCompact = mode === "compact" || mode === "scrollCompact";
  const isExpanded = mode === "expanded";
  const isManager = profile?.role === "manager";
  const isAdmin = profile?.role === "admin";
  const name = profile?.name || "Member";
  const block = profile?.block ? `Block ${profile.block}` : "Block";
  const room = profile?.room ? `Room ${profile.room}` : "Room";
  const joined = formatJoined(profile?.joinedAt);

  const defaultAvatar = profileImage || "";
  const resolvedAvatar = resolveImageUrl(profile?.profileImage) || defaultAvatar;
  const resolvedCover = resolveImageUrl(profile?.coverImage);

  const [avatarSrc, setAvatarSrc] = useState(resolvedAvatar);
  const [coverSrc, setCoverSrc] = useState(resolvedCover);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setAvatarSrc(resolvedAvatar);
    setAvatarFailed(false);
  }, [resolvedAvatar]);

  useEffect(() => {
    setCoverSrc(resolvedCover);
    setCoverFailed(false);
  }, [resolvedCover]);

  const showAvatar = avatarSrc && !avatarFailed;
  const showCover = coverSrc && !coverFailed;

  return (
    <div className={`${styles.profileHeader} ${styles[mode]}`}>

      {/* Cover Photo */}
      <div
        className={styles.coverTrack}
        data-profile-cover
      >
        <div className={styles.profileCover}>
          {showCover ? (
            <img
              src={coverSrc}
              alt="Hostel cover"
              onError={() => {
                // Fallback to clean default cover (no broken icon / no loop).
                setCoverFailed(true);
                setCoverSrc("");
              }}
            />
          ) : (
            <div className={styles.coverFallback} aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Profile Section */}

      <section
        className={`${styles.profileSection} ${
          isCompact ? styles.isCompact : ""
        }`}
      >

        <div className={styles.profileAvatar}>
          {showAvatar ? (
            <img
              src={avatarSrc}
              alt="Member profile"
              onError={() => {
                // Try local default avatar once; then stop to avoid infinite loop.
                if (defaultAvatar && avatarSrc !== defaultAvatar) {
                  setAvatarSrc(defaultAvatar);
                  setAvatarFailed(false);
                } else {
                  setAvatarFailed(true);
                  setAvatarSrc("");
                }
              }}
            />
          ) : (
            <div className={styles.avatarFallback} aria-label="Member profile">
              <span>{(name || "M").charAt(0).toUpperCase()}</span>
            </div>
          )}
        </div>

        <div className={styles.profileDetails}>
          <h1>{name}</h1>

          <p className={styles.profileDescription}>
            {isAdmin ? "Admin" : isManager ? "Hostel Manager" : "Hostel Member"}
          </p>

          <div className={styles.profileMeta}>
            <span>
              <Home size={15} />
              {block}
            </span>

            <span>
              <span className={styles.metaDot}></span>
              {room}
            </span>

            <span>
              <CalendarDays size={15} />
              {joined}
            </span>
          </div>
        </div>

        <div className={styles.memberStatus}>
          <span></span>
          {profile?.status === "active"
            ? (isAdmin ? "Active Admin" : isManager ? "Active Manager" : "Active Member")
            : (isAdmin ? "Admin" : isManager ? "Manager" : "Member")}
        </div>

        {isExpanded && profileActions.length > 0 && (
          <div className={styles.profileActions}>
            {profileActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  className={styles.profileActionButton}
                  onClick={() => onProfileAction?.(action.id)}
                >
                  <Icon size={15} />
                  {action.label}
                </button>
              );
            })}
          </div>
        )}

      </section>
    </div>
  );
}

export default ProfileHeader;
