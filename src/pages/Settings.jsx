import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Utensils,
  Wheat,
  Moon,
  Bell,
  Languages,
  LockKeyhole,
  ShieldCheck,
  Info,
  ChevronRight,
  ArrowLeft,
  Settings as SettingsIcon,
  Construction,
  Eye,
  EyeOff,
  UserRound,
  Phone,
  Droplet,
  Home,
  CalendarDays,
  BadgeCheck,
  Wallet,
  ImagePlus,
  X,
  RefreshCw,
} from "lucide-react";

import styles from "../css/Settings.module.css";
import defaultProfileImage from "../assets/profile.png";
import { apiRequest } from "../api/client";

const RENT_PAYMENT_TYPE = { A: "Postpaid", B: "Prepaid" };

const settingGroups = [
  {
    title: "PERSONAL",
    items: [
      {
        id: "daily-meal",
        title: "Daily Meal Setup",
        description: "Set your usual daily meal count",
        icon: Utensils,
      },
      {
        id: "daily-rice",
        title: "Daily Rice Setup",
        description: "Set your usual daily rice count",
        icon: Wheat,
      },
    ],
  },
  {
    title: "APPEARANCE",
    items: [
      {
        id: "theme",
        title: "Theme",
        description: "Choose Light or Dark appearance",
        icon: Moon,
        extra: "Light / Dark",
      },
    ],
  },
  {
    title: "PREFERENCES",
    items: [
      {
        id: "notifications",
        title: "Notifications",
        description: "Manage your app notifications",
        icon: Bell,
      },
      {
        id: "language",
        title: "Language",
        description: "Choose your preferred language",
        icon: Languages,
        extra: "English",
      },
    ],
  },
  {
    title: "ACCOUNT & SECURITY",
    items: [
      {
        id: "password",
        title: "Password & Security",
        description: "Change password and account security",
        icon: LockKeyhole,
      },
      {
        id: "privacy",
        title: "Privacy",
        description: "Manage your personal information",
        icon: ShieldCheck,
      },
      {
        id: "about",
        title: "About Shimu Hostel",
        description: "App information and version",
        icon: Info,
      },
    ],
  },
];

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatRent(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "";
  return `BDT ${value.toLocaleString("en-US")}`;
}

function getRentPaymentType(profile) {
  if (!profile?.block) return "";
  return RENT_PAYMENT_TYPE[profile.block] || "";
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

function addCacheParam(url, key, value) {
  if (!url || typeof url !== "string") return url;
  const encoded = encodeURIComponent(value);
  const pattern = new RegExp(`([?&])${key}=[^&#]*`);
  if (pattern.test(url)) return url.replace(pattern, `$1${key}=${encoded}`);
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}${key}=${encoded}`;
}

function waitForImage(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!url || typeof url !== "string") {
      resolve(false);
      return;
    }
    const img = new Image();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = url;
  });
}

// Targeted image-only refresh. Bypasses browser cache for profile/cover images
// without touching auth cookies/tokens/localStorage/session state.
async function loadFreshImageUrl(url, { timeoutMs = 8000 } = {}) {
  if (!url || typeof url !== "string") return { ok: false, displayUrl: "" };
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const freshUrl = addCacheParam(url, "sync", stamp);

  // Prefer a blob URL: fetch bytes with no-store so the browser does not reuse a
  // stale cached image. This only affects this image request, not auth/session.
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(freshUrl, {
      method: "GET",
      cache: "no-store",
      mode: "cors",
      credentials: "omit",
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const blob = await res.blob();
      if (blob && blob.size > 0 && String(blob.type || "").startsWith("image/")) {
        const objectUrl = URL.createObjectURL(blob);
        const loaded = await waitForImage(objectUrl, 4000);
        if (loaded) {
          return { ok: true, displayUrl: objectUrl, sourceUrl: freshUrl, objectUrl };
        }
        URL.revokeObjectURL(objectUrl);
      }
    }
  } catch {
    // Fall back to a cache-busted direct URL below.
  }

  const loadedDirect = await waitForImage(freshUrl, timeoutMs);
  if (loadedDirect) return { ok: true, displayUrl: freshUrl, sourceUrl: freshUrl, objectUrl: "" };
  return { ok: false, displayUrl: "", sourceUrl: freshUrl, objectUrl: "" };
}

function revokeObjectUrl(url) {
  if (typeof url === "string" && url.startsWith("blob:")) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read the selected file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load the selected image."));
    img.src = src;
  });
}

async function cropImageToDataUrl(imageSrc, crop, output) {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image cropping is not supported in this browser.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, output.width, output.height);
  ctx.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    output.width,
    output.height
  );
  // JPEG keeps size reasonable for upload/storage.
  return canvas.toDataURL("image/jpeg", 0.9);
}

function CropperModal({ title, aspect, output, imageSrc, onClose, onConfirm, busy, error }) {
  const containerRef = useRef(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    let mounted = true;
    loadImage(imageSrc).then((img) => {
      if (mounted) setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
    }).catch(() => {});
    return () => { mounted = false; };
  }, [imageSrc]);

  useEffect(() => {
    const update = () => {
      const el = containerRef.current;
      if (!el) return;
      const width = el.clientWidth;
      const height = Math.round(width / aspect);
      setFrame({ width, height });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [aspect]);

  const baseScale = useMemo(() => {
    if (!frame.width || !frame.height || !imageSize.width || !imageSize.height) return 1;
    return Math.max(frame.width / imageSize.width, frame.height / imageSize.height);
  }, [frame, imageSize]);

  const scale = baseScale * zoom;
  const displayWidth = imageSize.width * scale;
  const displayHeight = imageSize.height * scale;
  const minX = Math.min(0, frame.width - displayWidth);
  const minY = Math.min(0, frame.height - displayHeight);
  const clampOffset = (next) => ({
    x: Math.min(0, Math.max(minX, next.x)),
    y: Math.min(0, Math.max(minY, next.y)),
  });

  useEffect(() => {
    // Center image when frame/image/zoom changes.
    setOffset(() => clampOffset({
      x: (frame.width - displayWidth) / 2,
      y: (frame.height - displayHeight) / 2,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame.width, frame.height, imageSize.width, imageSize.height, zoom]);

  const onPointerDown = (event) => {
    if (!frame.width) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag({ x: event.clientX, y: event.clientY, offset });
  };
  const onPointerMove = (event) => {
    if (!drag) return;
    setOffset(clampOffset({
      x: drag.offset.x + (event.clientX - drag.x),
      y: drag.offset.y + (event.clientY - drag.y),
    }));
  };
  const onPointerUp = () => setDrag(null);

  const handleConfirm = async () => {
    if (!frame.width || !frame.height || !imageSize.width) return;
    try {
      const crop = {
        x: Math.max(0, (-offset.x) / scale),
        y: Math.max(0, (-offset.y) / scale),
        width: Math.min(imageSize.width, frame.width / scale),
        height: Math.min(imageSize.height, frame.height / scale),
      };
      const dataUrl = await cropImageToDataUrl(imageSrc, crop, output);
      await onConfirm(dataUrl);
    } catch (err) {
      // Parent displays upload errors; cropping errors are surfaced via alert fallback.
      console.error("Image crop/save failed:", err);
    }
  };

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <div>
            <span className={styles.eyebrow}>CROP IMAGE</span>
            <h3>{title}</h3>
          </div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div
          ref={containerRef}
          className={styles.cropFrame}
          style={{ height: frame.height || 220 }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          {imageSrc && (
            <img
              src={imageSrc}
              alt="Crop preview"
              className={styles.cropImage}
              draggable={false}
              style={{
                width: displayWidth ? `${displayWidth}px` : "auto",
                height: displayHeight ? `${displayHeight}px` : "auto",
                transform: `translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          )}
          <div className={styles.cropGrid} aria-hidden="true" />
        </div>

        <label className={styles.zoomRow}>
          <span>Zoom</span>
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>

        <p className={styles.helperText}>Drag the image to adjust the crop. The saved image will be resized for profile use.</p>
        {error && <div className={styles.inlineError} role="alert" style={{ marginTop: 12 }}>{error}</div>}

        <div className={styles.modalActions}>
          <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={styles.primaryButton} onClick={handleConfirm} disabled={busy || !imageSize.width}>
            {busy ? "Saving..." : "Save Photo"}
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, icon: Icon }) {
  const display = value === null || value === undefined || value === "" ? "Not provided" : value;
  const isEmpty = display === "Not provided";
  return (
    <div className={styles.infoRow}>
      <span className={styles.infoIcon}>{Icon ? <Icon size={16} /> : null}</span>
      <span className={styles.infoLabel}>{label}</span>
      <span className={`${styles.infoValue} ${isEmpty ? styles.infoEmpty : ""}`}>{display}</span>
    </div>
  );
}

function ProfileDetailsPage({ profile, loading, error, onBack, onRefresh, onOpenImage, uploadNotice, onDismissNotice, syncing = false }) {
  const rentPaymentType = getRentPaymentType(profile);
  const nameRef = useRef(null);
  const [nameFontSize, setNameFontSize] = useState(20);

  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;

    const fit = () => {
      const max = window.innerWidth <= 420 ? 18 : 20;
      const min = 13;
      let size = max;
      el.style.fontSize = `${size}px`;
      // Reduce font size until the full name fits on one line (no ellipsis).
      // Allow a small buffer for subpixel/layout differences.
      while (size > min && el.scrollWidth > el.clientWidth + 1) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
      setNameFontSize(size);
    };

    fit();
    const raf = window.requestAnimationFrame(fit);
    window.addEventListener("resize", fit);
    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(fit);
      observer.observe(el);
      if (el.parentElement) observer.observe(el.parentElement);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      if (observer) observer.disconnect();
    };
  }, [profile?.name]);

  return (
    <motion.div
      key="profile-details"
      className={styles.developmentPage}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.22 }}
    >
      <div className={styles.detailHeading}>
        <span className={styles.detailIcon}><UserRound size={23} /></span>
        <div>
          <span className={styles.eyebrow}>SETTINGS</span>
          <h2>Member Profile Details</h2>
        </div>
      </div>

      <div className={styles.profileDetailsWrap}>
        <div className={styles.profileHeroCard}>
          <div className={styles.profileHeroCover}>
            {profile?.coverImage ? (
              <img src={resolveImageUrl(profile.coverImage)} alt="Cover" />
            ) : (
              <div className={styles.profileHeroCoverFallback} aria-hidden="true" />
            )}
            <button type="button" className={styles.coverEditButton} onClick={() => onOpenImage("cover")}>
              <ImagePlus size={14} /> Change Cover
            </button>
          </div>
          <div className={styles.profileHeroBody}>
            <div className={styles.profileHeroAvatar}>
              <img src={resolveImageUrl(profile?.profileImage) || defaultProfileImage} alt="Profile" />
              <button type="button" className={styles.avatarEditButton} onClick={() => onOpenImage("profile")} aria-label="Change profile photo">
                <Camera size={14} />
              </button>
            </div>
            <div className={styles.profileHeroText}>
              <strong
                ref={nameRef}
                className={styles.profileHeroName}
                style={{ fontSize: `${nameFontSize}px` }}
                title={profile?.name || "Member"}
              >
                {profile?.name || "Member"}
              </strong>
              <span className={styles.profileHeroMeta}>
                {profile?.memberId ? `${profile.memberId} · ` : ""}
                {profile?.block ? `Block ${profile.block}` : "Block not set"}
              </span>
            </div>
          </div>
        </div>

        <div className={styles.profileActionsRow}>
          <button
            type="button"
            className={styles.syncButton}
            onClick={onRefresh}
            disabled={syncing}
          >
            <RefreshCw size={15} className={syncing ? styles.spin : ""} />
            {syncing ? "Syncing..." : "Sync Photos"}
          </button>
          <span className={styles.syncHint}>Fetch the latest profile and cover photo from server/GitHub.</span>
        </div>

        {loading && <div className={styles.stateCard}>Loading profile details...</div>}
        {!loading && error && (
          <div className={styles.stateCardError}>
            <p>{error}</p>
            <button type="button" className={styles.secondaryButton} onClick={onRefresh}>Try Again</button>
          </div>
        )}

        {uploadNotice && (
          <div className={styles.infoNotice} role="status">
            <div className={styles.infoNoticeText}>
              <strong>{uploadNotice.title}</strong>
              <p>{uploadNotice.message}</p>
              {uploadNotice.messageBn ? <p className={styles.infoNoticeBn}>{uploadNotice.messageBn}</p> : null}
            </div>
            <div className={styles.infoNoticeActions}>
              {onRefresh && (
                <button type="button" className={styles.secondaryButton} onClick={onRefresh}>
                  Retry Sync
                </button>
              )}
              {onDismissNotice && (
                <button type="button" className={styles.noticeDismiss} onClick={onDismissNotice} aria-label="Dismiss">
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && !error && (
          <>
            <section className={styles.infoSection}>
              <h3>PERSONAL INFORMATION</h3>
              <div className={styles.infoList}>
                <InfoRow label="Full Name" value={profile?.name} icon={UserRound} />
                <InfoRow label="Member ID" value={profile?.memberId} icon={BadgeCheck} />
                <InfoRow label="Personal Phone Number" value={profile?.phone} icon={Phone} />
                <InfoRow label="Blood Group" value={profile?.bloodGroup} icon={Droplet} />
              </div>
            </section>

            <section className={styles.infoSection}>
              <h3>PARENT / GUARDIAN</h3>
              <div className={styles.infoList}>
                <InfoRow label="Father's Name" value={profile?.fatherName} icon={UserRound} />
                <InfoRow label="Father's Phone Number" value={profile?.fatherPhone} icon={Phone} />
                <InfoRow label="Mother's Name" value={profile?.motherName} icon={UserRound} />
                <InfoRow label="Mother's Phone Number" value={profile?.motherPhone} icon={Phone} />
                <InfoRow label="Additional Parent Phone Number" value={profile?.additionalParentPhone} icon={Phone} />
              </div>
            </section>

            <section className={styles.infoSection}>
              <h3>HOSTEL INFORMATION</h3>
              <div className={styles.infoList}>
                <InfoRow label="Block" value={profile?.block ? `Block ${profile.block}` : ""} icon={Home} />
                <InfoRow label="Room Number" value={profile?.room} icon={Home} />
                <InfoRow label="Monthly Rent" value={formatRent(profile?.monthlyRent)} icon={Wallet} />
                <InfoRow label="Rent Payment Type" value={rentPaymentType} icon={BadgeCheck} />
                <InfoRow label="Account Status" value={profile?.status === "active" ? "Active" : profile?.status} icon={BadgeCheck} />
                <InfoRow label="Joined" value={formatDate(profile?.joinedAt)} icon={CalendarDays} />
              </div>
            </section>
          </>
        )}

        <button type="button" className={styles.goBackButton} onClick={onBack}>
          <ArrowLeft size={18} />
          Go Back
        </button>
      </div>
    </motion.div>
  );
}

function PasswordChangePage({ onBack }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const onChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setError("");
    setSuccess("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");

    if (!form.currentPassword || !form.newPassword || !form.confirmPassword) {
      setError("Please fill in all password fields.");
      return;
    }
    if (form.newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (form.currentPassword === form.newPassword) {
      setError("New password must be different from the current password.");
      return;
    }

    setSaving(true);
    try {
      const data = await apiRequest("/api/auth/change-password", {
        method: "POST",
        body: {
          currentPassword: form.currentPassword,
          newPassword: form.newPassword,
          confirmPassword: form.confirmPassword,
        },
      });
      setSuccess(data?.message || "Password changed successfully.");
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      key="password-change"
      className={styles.developmentPage}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.22 }}
    >
      <div className={styles.detailHeading}>
        <span className={styles.detailIcon}><LockKeyhole size={23} /></span>
        <div>
          <span className={styles.eyebrow}>ACCOUNT & SECURITY</span>
          <h2>Change Password</h2>
        </div>
      </div>

      <div className={styles.formCard}>
        <p className={styles.formIntro}>
          Enter your current password, then choose a new password for your account.
        </p>

        <form className={styles.passwordForm} onSubmit={submit}>
          <label className={styles.field}>
            <span>Current Password</span>
            <div className={styles.inputWrap}>
              <input
                type={show.current ? "text" : "password"}
                value={form.currentPassword}
                onChange={onChange("currentPassword")}
                autoComplete="current-password"
                placeholder="Enter current password"
              />
              <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, current: !p.current }))} aria-label={show.current ? "Hide current password" : "Show current password"}>
                {show.current ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <label className={styles.field}>
            <span>New Password</span>
            <div className={styles.inputWrap}>
              <input
                type={show.next ? "text" : "password"}
                value={form.newPassword}
                onChange={onChange("newPassword")}
                autoComplete="new-password"
                placeholder="Enter new password"
              />
              <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, next: !p.next }))} aria-label={show.next ? "Hide new password" : "Show new password"}>
                {show.next ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <label className={styles.field}>
            <span>Confirm New Password</span>
            <div className={styles.inputWrap}>
              <input
                type={show.confirm ? "text" : "password"}
                value={form.confirmPassword}
                onChange={onChange("confirmPassword")}
                autoComplete="new-password"
                placeholder="Confirm new password"
              />
              <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, confirm: !p.confirm }))} aria-label={show.confirm ? "Hide confirmation password" : "Show confirmation password"}>
                {show.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {error && <div className={styles.inlineError} role="alert">{error}</div>}
          {success && <div className={styles.inlineSuccess} role="status">{success}</div>}

          <button type="submit" className={styles.primaryButton} disabled={saving}>
            {saving ? "Changing Password..." : "Change Password"}
          </button>
        </form>

        <button type="button" className={styles.goBackButton} onClick={onBack}>
          <ArrowLeft size={18} />
          Go Back
        </button>
      </div>
    </motion.div>
  );
}

function Settings({
  embedded = false,
  onBack = null,
  profile: profileProp = null,
  onProfileUpdated = null,
  isDemoPreview = false,
}) {
  const [selectedSetting, setSelectedSetting] = useState(null);
  const [profile, setProfile] = useState(profileProp);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [imageModal, setImageModal] = useState(null); // { kind, src, title, aspect, output }
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");
  const [uploadNotice, setUploadNotice] = useState(null);
  const fileInputRef = useRef(null);
  const pendingKindRef = useRef(null);

  useEffect(() => {
    if (profileProp) setProfile((prev) => ({ ...prev, ...profileProp }));
  }, [profileProp]);

  const displayName = profile?.name || "Member";
  const displayRole = profile?.role === "admin"
    ? "Admin"
    : profile?.role === "manager"
      ? "Hostel Manager"
      : "Hostel Member";
  const displayBlock = profile?.block ? ` · Block ${profile.block}` : "";
  const avatar = resolveImageUrl(profile?.profileImage) || defaultProfileImage;

  const loadProfile = async ({ sync = false } = {}) => {
    if (isDemoPreview) {
      setProfileError("Profile details are available after signing in to a real or demo account.");
      return;
    }
    setProfileLoading(true);
    setProfileError("");
    if (sync) setUploadNotice(null);
    try {
      // no-store is applied by apiRequest; this fetches latest DB image paths.
      const data = await apiRequest("/api/auth/profile");
      const next = data?.account?.profile || null;

      if (!next) {
        setProfileError("Unable to load profile details.");
        return;
      }

      const previousProfileImage = profile?.profileImage || "";
      const previousCoverImage = profile?.coverImage || "";

      if (sync) {
        // Targeted image-only refresh: force fresh image bytes (no auth/session changes).
        const [profileResult, coverResult] = await Promise.all([
          next.profileImage
            ? loadFreshImageUrl(next.profileImage)
            : Promise.resolve({ ok: true, displayUrl: "", objectUrl: "" }),
          next.coverImage
            ? loadFreshImageUrl(next.coverImage)
            : Promise.resolve({ ok: true, displayUrl: "", objectUrl: "" }),
        ]);

        const syncedProfile = {
          ...next,
          profileImage: next.profileImage ? (profileResult.displayUrl || previousProfileImage || next.profileImage) : "",
          coverImage: next.coverImage ? (coverResult.displayUrl || previousCoverImage || next.coverImage) : "",
        };

        // Keep local details in sync (and preserve any existing fields).
        setProfile((prev) => ({
          ...prev,
          ...syncedProfile,
          role: data?.account?.role || prev?.role,
          loginId: data?.account?.loginId || prev?.loginId,
        }));

        const allLoaded = profileResult.ok && coverResult.ok;
        if (allLoaded) {
          // Propagate only after images actually loaded.
          if (typeof onProfileUpdated === "function") {
            onProfileUpdated({
              profileImage: syncedProfile.profileImage || "",
              coverImage: syncedProfile.coverImage || "",
            });
          }
          // Revoke old blob URLs after state has moved to the new ones.
          revokeObjectUrl(previousProfileImage);
          revokeObjectUrl(previousCoverImage);
          setUploadNotice({
            title: "Sync completed",
            message: "Profile photo and cover photo were refreshed from the latest saved image paths.",
            messageBn: "প্রোফাইল ছবি ও কভার ফটো সফলভাবে Sync হয়েছে।",
          });
        } else {
          // Do not claim success; keep existing displayed images where possible.
          // Still update non-image profile fields.
          if (typeof onProfileUpdated === "function") {
            const patch = {};
            if (!next.profileImage) patch.profileImage = "";
            if (!next.coverImage) patch.coverImage = "";
            if (Object.keys(patch).length > 0) onProfileUpdated(patch);
          }
          // Revoke any newly created blob URLs we did not adopt.
          if (!profileResult.ok) revokeObjectUrl(profileResult.objectUrl);
          if (!coverResult.ok) revokeObjectUrl(coverResult.objectUrl);
          setUploadNotice({
            title: "Sync could not refresh images",
            message: "The latest saved image path was fetched, but the image could not be loaded right now. Please press Retry Sync.",
            messageBn: "সর্বশেষ ছবি পাওয়া গেছে, কিন্তু এখন লোড করা যায়নি। অনুগ্রহ করে আবার Sync চাপুন।",
          });
        }
        return;
      }

      // Normal (non-sync) profile load: update details and image refs.
      const nextProfile = { ...next };
      setProfile((prev) => ({
        ...prev,
        ...nextProfile,
        role: data?.account?.role || prev?.role,
        loginId: data?.account?.loginId || prev?.loginId,
      }));
      if (typeof onProfileUpdated === "function") {
        onProfileUpdated({
          profileImage: nextProfile.profileImage || "",
          coverImage: nextProfile.coverImage || "",
        });
      }
    } catch (err) {
      setProfileError(err?.data?.message || err.message || "Unable to load profile details.");
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    // Load own profile when settings is shown so the card is real.
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSetting = (item) => {
    setImageError("");
    if (item.id === "profile-photo") {
      openImagePicker("profile");
      return;
    }
    if (item.id === "profile") {
      setSelectedSetting({ ...item, type: "profile" });
      if (!profile?.memberId && !isDemoPreview) loadProfile();
      return;
    }
    if (item.id === "password") {
      setSelectedSetting({ ...item, type: "password" });
      return;
    }
    setSelectedSetting({ ...item, type: "placeholder" });
  };

  const goBack = () => {
    setSelectedSetting(null);
    setImageError("");
  };

  const openImagePicker = (kind) => {
    setImageError("");
    if (isDemoPreview) {
      setImageError("Sign in to upload a profile or cover photo.");
      return;
    }
    pendingKindRef.current = kind;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Please select an image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setImageError("Please choose an image smaller than 8 MB before cropping.");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const kind = pendingKindRef.current || "profile";
      setImageModal({
        kind,
        src: dataUrl,
        title: kind === "cover" ? "Adjust Cover Photo" : "Adjust Profile Photo",
        aspect: kind === "cover" ? 16 / 7 : 1,
        output: kind === "cover" ? { width: 1200, height: 525 } : { width: 512, height: 512 },
      });
      setImageError("");
    } catch (err) {
      setImageError(err.message || "Unable to read the selected image.");
    }
  };

  const submitImage = async (croppedDataUrl) => {
    if (!imageModal) return;
    setImageBusy(true);
    setImageError("");
    setUploadNotice(null);
    try {
      const data = await apiRequest("/api/auth/profile-image", {
        method: "POST",
        body: { kind: imageModal.kind, imageData: croppedDataUrl },
      });
      const nextUrl = data?.image?.url;
      if (!nextUrl) {
        throw new Error("Upload completed but no image URL was returned.");
      }

      setProfile((prev) => ({
        ...prev,
        profileImage: imageModal.kind === "profile" ? nextUrl : prev?.profileImage,
        coverImage: imageModal.kind === "cover" ? nextUrl : prev?.coverImage,
      }));
      if (typeof onProfileUpdated === "function") {
        onProfileUpdated({
          profileImage: imageModal.kind === "profile" ? nextUrl : undefined,
          coverImage: imageModal.kind === "cover" ? nextUrl : undefined,
        });
      }
      setImageModal(null);

      // Confirm the returned URL can be loaded now. If GitHub/CDN propagation is slow,
      // keep the saved URL in state and show an informational (non-error) message.
      const kindLabel = imageModal.kind === "cover" ? "Cover photo" : "Profile photo";
      const cleanup = data?.image?.previousCleanup || data?.cleanup || null;
      const cleanupFailed = Boolean(cleanup?.error);
      const loaded = await waitForImage(nextUrl);
      if (!loaded || cleanupFailed) {
        setUploadNotice({
          title: `${kindLabel} uploaded successfully`,
          message: cleanupFailed
            ? "The new image is saved, but removing the older file needs attention. The displayed image is already the new one."
            : "It may take a little time for the updated image to appear on your main profile. Please wait a moment, then refresh if needed.",
          messageBn: cleanupFailed
            ? "নতুন ছবি সংরক্ষিত হয়েছে, তবে পুরনো ফাইল অপসারণে সমস্যা হয়েছে। প্রদর্শিত ছবি নতুনই।"
            : "আপনার ছবি সফলভাবে আপলোড হয়েছে। মূল প্রোফাইলে প্রদর্শিত হতে কিছুটা সময় লাগতে পারে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন, তারপর দরকার হলে রিফ্রেশ করুন।",
        });
      }
    } catch (err) {
      setImageError(err?.data?.message || err.message || "Unable to upload image.");
    } finally {
      setImageBusy(false);
    }
  };

  const profileCard = (
    <button
      type="button"
      className={`${styles.accountCard} ${styles.accountCardButton}`}
      onClick={() => openSetting({ id: "profile", title: "Member Profile Details", icon: UserRound })}
    >
      <div className={styles.accountAvatar}>
        <img src={avatar} alt="Profile" />
        <span><Camera size={12} /></span>
      </div>

      <div className={styles.accountInfo}>
        <strong>{displayName}</strong>
        <span>{displayRole}{displayBlock}</span>
      </div>

      <div className={styles.accountArrow}>
        <ChevronRight size={19} />
      </div>
    </button>
  );

  return (
    <div className={styles.settingsPage}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className={styles.hiddenInput}
        onChange={handleFileChange}
      />

      <AnimatePresence mode="wait">
        {!selectedSetting ? (
          <motion.div
            key="settings-home"
            className={styles.settingsHome}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {!embedded && (
              <div className={styles.pageHeading}>
                <div>
                  <span className={styles.eyebrow}>PREFERENCES</span>
                  <h2>Settings</h2>
                  <p>Customize your Shimu Hostel experience</p>
                </div>

                {onBack ? (
                  <div className={styles.headingActions}>
                    <button type="button" className={styles.headerBackButton} onClick={onBack}>
                      <ArrowLeft size={15} />
                      Back
                    </button>
                    <div className={styles.headingIcon}><SettingsIcon size={24} /></div>
                  </div>
                ) : (
                  <div className={styles.headingIcon}><SettingsIcon size={24} /></div>
                )}
              </div>
            )}

            {imageError && <div className={styles.inlineErrorBanner}>{imageError}</div>}

            {profileCard}

            {settingGroups.map((group) => (
              <section className={styles.settingGroup} key={group.title}>
                <h3>{group.title}</h3>

                <div className={styles.settingList}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        type="button"
                        className={styles.settingItem}
                        key={item.id}
                        onClick={() => openSetting(item)}
                      >
                        <span className={styles.settingIcon}><Icon size={20} /></span>
                        <span className={styles.settingText}>
                          <strong>{item.title}</strong>
                          <small>{item.description}</small>
                        </span>
                        {item.extra && <span className={styles.settingExtra}>{item.extra}</span>}
                        <ChevronRight className={styles.settingChevron} size={18} />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className={styles.versionInfo}>
              <span>SHIMU HOSTEL</span>
              <small>Version 1.0 · Under Development</small>
            </div>
          </motion.div>
        ) : selectedSetting.type === "profile" ? (
          <ProfileDetailsPage
            profile={profile}
            loading={profileLoading}
            error={profileError}
            onBack={goBack}
            onRefresh={() => loadProfile({ sync: true })}
            syncing={profileLoading}
            onOpenImage={openImagePicker}
            uploadNotice={uploadNotice}
            onDismissNotice={() => setUploadNotice(null)}
          />
        ) : selectedSetting.type === "password" ? (
          <PasswordChangePage onBack={goBack} />
        ) : (
          <motion.div
            key="setting-detail"
            className={styles.developmentPage}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.22 }}
          >
            <div className={styles.detailHeading}>
              <span className={styles.detailIcon}>
                {(() => { const Icon = selectedSetting.icon; return <Icon size={23} />; })()}
              </span>
              <div>
                <span className={styles.eyebrow}>SETTINGS</span>
                <h2>{selectedSetting.title}</h2>
              </div>
            </div>

            <div className={styles.developmentContent}>
              <div className={styles.constructionIcon}><Construction size={38} /></div>
              <h3>Coming Soon!</h3>
              <p>
                এই সেকশনটি এখনো তৈরি হয়নি।
                <br />
                কাজটি বর্তমানে প্রক্রিয়াধীন রয়েছে।
              </p>
              <span className={styles.developmentBadge}>UNDER DEVELOPMENT</span>

              <button type="button" className={styles.goBackButton} onClick={goBack}>
                <ArrowLeft size={18} />
                Go Back
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {imageModal && (
        <CropperModal
          title={imageModal.title}
          aspect={imageModal.aspect}
          output={imageModal.output}
          imageSrc={imageModal.src}
          busy={imageBusy}
          error={imageError}
          onClose={() => { if (!imageBusy) { setImageModal(null); setImageError(""); } }}
          onConfirm={submitImage}
        />
      )}

      <div className={styles.bottomSpace} />
    </div>
  );
}

export default Settings;
