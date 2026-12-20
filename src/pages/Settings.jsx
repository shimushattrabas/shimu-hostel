import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Camera,
  Utensils,
  Wheat,
  Sun,
  Moon,
  Monitor,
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
  UserCog,
  LogOut,
} from "lucide-react";

import styles from "../css/Settings.module.css";
import defaultProfileImage from "../assets/profile.png";
import { apiRequest, clearToken } from "../api/client";
import { useTheme } from "../theme/ThemeProvider";
import WeeklySetupPage from "./settings/WeeklySetupPage";

const RENT_PAYMENT_TYPE = { A: "Postpaid", B: "Prepaid" };

const settingGroups = [
  {
    title: "PERSONAL",
    items: [
      {
        id: "daily-meal",
        title: "Daily Meal Setup",
        description: "Choose recurring meals for Saturday through Friday",
        icon: Utensils,
      },
      {
        id: "daily-rice",
        title: "Daily Rice Setup",
        description: "Set your usual rice quantity for each weekday",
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
        description: "Choose Light, Dark or System appearance",
        icon: Moon,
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

function ProfileDetailsPage({ profile, loading, error, onBack, onRefresh, onOpenImage }) {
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


        {loading && <div className={styles.stateCard}>Loading profile details...</div>}
        {!loading && error && (
          <div className={styles.stateCardError}>
            <p>{error}</p>
            <button type="button" className={styles.secondaryButton} onClick={onRefresh}>Try Again</button>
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

function PasswordSecurityPage({ onBack }) {
  const [mode, setMode] = useState("menu"); // menu | password | loginId
  const prefersReducedMotion = useReducedMotion();
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [loginForm, setLoginForm] = useState({ currentPassword: "", newLoginId: "", confirmLoginId: "" });
  const [loginShow, setLoginShow] = useState({ current: false });
  const [loginSaving, setLoginSaving] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginSuccess, setLoginSuccess] = useState("");

  const onChange = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setError("");
    setSuccess("");
  };

  const onLoginChange = (key) => (e) => {
    setLoginForm((prev) => ({ ...prev, [key]: e.target.value }));
    setLoginError("");
    setLoginSuccess("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!form.currentPassword || !form.newPassword || !form.confirmPassword) {
      setError("All fields are required.");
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

  const submitLoginId = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoginSuccess("");
    const currentPassword = loginForm.currentPassword;
    const newLoginId = loginForm.newLoginId.trim().toLowerCase();
    const confirmLoginId = loginForm.confirmLoginId.trim().toLowerCase();
    if (!currentPassword || !newLoginId || !confirmLoginId) {
      setLoginError("All fields are required.");
      return;
    }
    if (newLoginId.length < 3 || newLoginId.length > 40 || !/^[a-z0-9._-]+$/.test(newLoginId)) {
      setLoginError("Login User ID must be 3-40 characters and use only letters, numbers, dot, underscore, or hyphen.");
      return;
    }
    if (newLoginId !== confirmLoginId) {
      setLoginError("New Login User ID and confirmation do not match.");
      return;
    }
    setLoginSaving(true);
    try {
      const data = await apiRequest("/api/auth/change-login-id", {
        method: "POST",
        body: { currentPassword, newLoginId, confirmLoginId },
      });
      setLoginSuccess(data?.message || "Login User ID changed successfully. Please use your new Login User ID next time you sign in.");
      setLoginForm({ currentPassword: "", newLoginId: "", confirmLoginId: "" });
    } catch (err) {
      setLoginError(err?.data?.message || err.message || "Unable to change Login User ID.");
    } finally {
      setLoginSaving(false);
    }
  };

  const title = mode === "password" ? "Change Password" : mode === "loginId" ? "Change Login User ID" : "Password & Security";
  const subtitle = mode === "password"
    ? "Update your account password securely."
    : mode === "loginId"
      ? "Change your own Login User ID. Your current password is required."
      : "Protect your account and keep your sign-in details up to date.";
  const HeadingIcon = mode === "password" ? LockKeyhole : mode === "loginId" ? UserCog : ShieldCheck;
  const contentMotion = prefersReducedMotion ? {} : {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -6 },
    transition: { duration: 0.2, ease: "easeOut" },
  };
  const cardMotion = prefersReducedMotion ? {} : {
    whileHover: { y: -2 },
    whileTap: { scale: 0.985 },
    transition: { type: "spring", stiffness: 420, damping: 28 },
  };

  return (
    <motion.div
      className={`${styles.settingsPage} ${styles.securityPage}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -12 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28 }}
    >
      <div className={styles.inner}>
        <button type="button" className={styles.backButton} onClick={mode === "menu" ? onBack : () => { setMode("menu"); setError(""); setSuccess(""); setLoginError(""); setLoginSuccess(""); }}>
          <ArrowLeft size={18} />
          {mode === "menu" ? "Settings" : "Password & Security"}
        </button>

        <div className={styles.securityHeading}>
          <div className={styles.securityHeadingIcon}><HeadingIcon size={22} /></div>
          <div className={styles.securityHeadingText}>
            <span className={styles.eyebrow}>ACCOUNT &amp; SECURITY</span>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {mode === "menu" && (
            <motion.div key="security-menu" className={styles.securityMenu} {...contentMotion}>
              <motion.button type="button" className={styles.settingItem} onClick={() => setMode("password")} {...cardMotion}>
                <div className={styles.iconWrapper}><LockKeyhole size={20} /></div>
                <div className={styles.settingText}>
                  <span className={styles.settingTitle}>Change Password</span>
                  <span className={styles.settingSubtitle}>Update your account password</span>
                </div>
                <ChevronRight size={18} className={styles.arrow} />
              </motion.button>
              <motion.button type="button" className={styles.settingItem} onClick={() => setMode("loginId")} {...cardMotion}>
                <div className={styles.iconWrapper}><UserCog size={20} /></div>
                <div className={styles.settingText}>
                  <span className={styles.settingTitle}>Change Login User ID</span>
                  <span className={styles.settingSubtitle}>Update the ID you use to sign in</span>
                </div>
                <ChevronRight size={18} className={styles.arrow} />
              </motion.button>
            </motion.div>
          )}

          {mode === "password" && (
            <motion.form key="change-password" className={styles.securityForm} onSubmit={submit} {...contentMotion}>
              <label className={styles.field}>
                <span>Current Password</span>
                <div className={`${styles.inputWrap} ${styles.inputWrapPassword}`}>
                  <input type={show.current ? "text" : "password"} value={form.currentPassword} onChange={onChange("currentPassword")} autoComplete="current-password" placeholder="Enter current password" />
                  <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, current: !p.current }))} aria-label={show.current ? "Hide current password" : "Show current password"}>
                    {show.current ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>
              <label className={styles.field}>
                <span>New Password</span>
                <div className={`${styles.inputWrap} ${styles.inputWrapPassword}`}>
                  <input type={show.next ? "text" : "password"} value={form.newPassword} onChange={onChange("newPassword")} autoComplete="new-password" placeholder="Enter new password" />
                  <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, next: !p.next }))} aria-label={show.next ? "Hide new password" : "Show new password"}>
                    {show.next ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>
              <label className={styles.field}>
                <span>Confirm New Password</span>
                <div className={`${styles.inputWrap} ${styles.inputWrapPassword}`}>
                  <input type={show.confirm ? "text" : "password"} value={form.confirmPassword} onChange={onChange("confirmPassword")} autoComplete="new-password" placeholder="Confirm new password" />
                  <button type="button" className={styles.eyeButton} onClick={() => setShow((p) => ({ ...p, confirm: !p.confirm }))} aria-label={show.confirm ? "Hide confirmation password" : "Show confirmation password"}>
                    {show.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>
              {error && <p className={styles.formError} role="alert">{error}</p>}
              {success && <p className={styles.formSuccess} role="status">{success}</p>}
              <button type="submit" className={styles.primaryButton} disabled={saving}>{saving ? "Changing Password..." : "Change Password"}</button>
            </motion.form>
          )}

          {mode === "loginId" && (
            <motion.form key="change-login-id" className={styles.securityForm} onSubmit={submitLoginId} {...contentMotion}>
              <label className={styles.field}>
                <span>Current Password</span>
                <div className={`${styles.inputWrap} ${styles.inputWrapPassword}`}>
                  <input type={loginShow.current ? "text" : "password"} value={loginForm.currentPassword} onChange={onLoginChange("currentPassword")} autoComplete="current-password" placeholder="Enter current password" />
                  <button type="button" className={styles.eyeButton} onClick={() => setLoginShow((p) => ({ ...p, current: !p.current }))} aria-label={loginShow.current ? "Hide current password" : "Show current password"}>
                    {loginShow.current ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>
              <label className={styles.field}>
                <span>New Login User ID</span>
                <div className={styles.inputWrap}>
                  <input type="text" value={loginForm.newLoginId} onChange={onLoginChange("newLoginId")} autoComplete="username" placeholder="e.g. member.name" autoCapitalize="none" spellCheck={false} />
                </div>
                <span className={styles.fieldHint}>Use 3-40 characters: letters, numbers, dot, underscore, or hyphen.</span>
              </label>
              <label className={styles.field}>
                <span>Confirm New Login User ID</span>
                <div className={styles.inputWrap}>
                  <input type="text" value={loginForm.confirmLoginId} onChange={onLoginChange("confirmLoginId")} autoComplete="username" placeholder="Confirm new Login User ID" autoCapitalize="none" spellCheck={false} />
                </div>
              </label>
              {loginError && <p className={styles.formError} role="alert">{loginError}</p>}
              {loginSuccess && <p className={styles.formSuccess} role="status">{loginSuccess}</p>}
              <button type="submit" className={styles.primaryButton} disabled={loginSaving}>{loginSaving ? "Changing Login User ID..." : "Change Login User ID"}</button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function ThemeSettingsPage({ onBack, isDemoPreview }) {
  const { preference, setThemePreference, persistenceError } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [saveMessage, setSaveMessage] = useState("");
  const options = [
    { id: "light", title: "Light", description: "A bright, clear interface", icon: Sun },
    { id: "dark", title: "Dark", description: "Comfortable in low light", icon: Moon },
    { id: "system", title: "System", description: "Follow your device settings", icon: Monitor },
  ];

  const chooseTheme = async (value) => {
    setSaveMessage("");
    try {
      const result = await setThemePreference(value, { localOnly: isDemoPreview });
      setSaveMessage(result.persisted
        ? "Preference saved to your account."
        : "Preference saved on this device.");
    } catch (error) {
      setSaveMessage(error.message || "Unable to save your theme preference.");
    }
  };

  return (
    <motion.div
      className={`${styles.settingsPage} ${styles.themeSettingsPage}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22 }}
    >
      <div className={styles.inner}>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={18} />
          Settings
        </button>

        <div className={styles.securityHeading}>
          <div className={styles.securityHeadingIcon}><Moon size={22} /></div>
          <div className={styles.securityHeadingText}>
            <span className={styles.eyebrow}>APPEARANCE</span>
            <h2>Choose your theme</h2>
            <p>Your role colors stay the same in every appearance.</p>
          </div>
        </div>

        <div className={styles.themeOptions} role="radiogroup" aria-label="Color theme">
          {options.map(({ id, title, description, icon: Icon }, index) => {
            const selected = preference === id;
            return (
              <button
                type="button"
                key={id}
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                className={`${styles.themeOption} ${selected ? styles.themeOptionSelected : ""}`}
                onClick={() => chooseTheme(id)}
                onKeyDown={(event) => {
                  const direction = ["ArrowRight", "ArrowDown"].includes(event.key)
                    ? 1
                    : ["ArrowLeft", "ArrowUp"].includes(event.key)
                      ? -1
                      : 0;
                  if (!direction) return;
                  event.preventDefault();
                  const nextIndex = (index + direction + options.length) % options.length;
                  const nextOption = event.currentTarget.parentElement?.querySelectorAll('[role="radio"]')[nextIndex];
                  nextOption?.focus();
                  chooseTheme(options[nextIndex].id);
                }}
              >
                <span className={styles.themeOptionIcon}><Icon size={20} /></span>
                <span className={styles.themeOptionText}>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <span className={styles.themeRadio} aria-hidden="true">
                  {selected && <span />}
                </span>
              </button>
            );
          })}
        </div>

        {saveMessage && (
          <p
            className={persistenceError ? styles.themeSaveError : styles.themeSaveStatus}
            role={persistenceError ? "alert" : "status"}
          >
            {saveMessage}
          </p>
        )}
        {!saveMessage && persistenceError && (
          <p className={styles.themeSaveError} role="alert">{persistenceError}</p>
        )}
        {isDemoPreview && <p className={styles.themeHelper}>Demo preview preferences are saved on this device only.</p>}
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
  const navigate = useNavigate();
  const { preference } = useTheme();
  const [selectedSetting, setSelectedSetting] = useState(null);
  const [profile, setProfile] = useState(profileProp);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [imageModal, setImageModal] = useState(null); // { kind, src, title, aspect, output }
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");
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

  const loadProfile = async () => {
    if (isDemoPreview) {
      setProfileError("Profile details are available after signing in to a real or demo account.");
      return;
    }
    setProfileLoading(true);
    setProfileError("");
    try {
      const data = await apiRequest("/api/auth/profile");
      const next = data?.account?.profile || null;
      const nextProfile = next
        ? {
            ...next,
            role: data?.account?.role || profile?.role,
            loginId: data?.account?.loginId || profile?.loginId,
          }
        : null;

      setProfile((prev) => ({
        ...prev,
        ...nextProfile,
        role: data?.account?.role || prev?.role,
        loginId: data?.account?.loginId || prev?.loginId,
      }));

      if (typeof onProfileUpdated === "function" && nextProfile) {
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
    if (item.id === "theme") {
      setSelectedSetting({ ...item, type: "theme" });
      return;
    }
    if (item.id === "daily-meal" || item.id === "daily-rice") {
      setSelectedSetting({ ...item, type: item.id });
      return;
    }
    setSelectedSetting({ ...item, type: "placeholder" });
  };

  const goBack = () => {
    setSelectedSetting(null);
    setImageError("");
  };

  const handleLogout = () => {
    clearToken();
    navigate("/", { replace: true });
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
                        {item.id === "theme" && (
                          <span className={styles.settingExtra}>
                            {preference.charAt(0).toUpperCase() + preference.slice(1)}
                          </span>
                        )}
                        <ChevronRight className={styles.settingChevron} size={18} />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            {!isDemoPreview && (
              <button type="button" className={styles.logoutButton} onClick={handleLogout}>
                <LogOut size={17} />
                Logout
              </button>
            )}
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
            onRefresh={loadProfile}
            onOpenImage={openImagePicker}
          />
        ) : selectedSetting.type === "password" ? (
          <PasswordSecurityPage onBack={goBack} />
        ) : selectedSetting.type === "theme" ? (
          <ThemeSettingsPage onBack={goBack} isDemoPreview={isDemoPreview} />
        ) : selectedSetting.type === "daily-meal" || selectedSetting.type === "daily-rice" ? (
          <WeeklySetupPage
            mode={selectedSetting.type === "daily-meal" ? "meal" : "rice"}
            onBack={goBack}
            isDemoPreview={isDemoPreview}
          />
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
