import {
  BadgeCheck,
  CalendarDays,
  Droplet,
  Home,
  Phone,
  UserRound,
  Wallet,
} from "lucide-react";

import "../../css/AdminSection.css";
import styles from "../../css/Settings.module.css";
import defaultProfileImage from "../../assets/profile.png";

const toDisplay = (value, fallback = "Not provided") => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" && value.trim() === "") return fallback;
  return value;
};

const formatDate = (value) => {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const rentType = (block) => (block === "A" ? "Postpaid" : block === "B" ? "Prepaid" : "Not provided");
const statusLabel = (status) => (status === "active" ? "Active" : status === "ex_member" ? "Ex-Member" : "Not provided");

function resolveImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const value = url.trim();
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
  if (apiBase) return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
  if (value.startsWith("uploads/") || value.startsWith("/uploads/")) return "";
  return value;
}

function InfoRow({ label, value, icon: Icon }) {
  const shown = toDisplay(value);
  const isEmpty = shown === "Not provided";
  return (
    <div className={styles.infoRow}>
      <span className={styles.infoIcon}>{Icon ? <Icon size={16} /> : null}</span>
      <span className={styles.infoLabel}>{label}</span>
      <span className={`${styles.infoValue} ${isEmpty ? styles.infoEmpty : ""}`}>{shown}</span>
    </div>
  );
}

export function AdminMemberProfileHeader({ member: detail }) {
  return (
    <div className={styles.profileHeroCard}>
      <div className={styles.profileHeroCover}>
        {resolveImageUrl(detail.coverImage) ? (
          <img src={resolveImageUrl(detail.coverImage)} alt="Cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />
        ) : (
          <div className={styles.profileHeroCoverFallback} aria-hidden="true" />
        )}
      </div>
      <div className={styles.profileHeroBody}>
        <div className={styles.profileHeroAvatar}>
          <img
            src={resolveImageUrl(detail.profileImage) || defaultProfileImage}
            alt="Profile"
            onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = defaultProfileImage; }}
          />
        </div>
        <div className={styles.profileHeroText}>
          <strong className={styles.profileHeroName} title={detail.name || "Member"}>
            {detail.name || "Member"}
          </strong>
          <span className={styles.profileHeroMeta}>
            {detail.memberId ? `${detail.memberId} · ` : ""}
            {detail.block ? `Block ${detail.block}` : "Block not set"}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function AdminMemberProfileDetails({ member: detail }) {
  return (
    <div className={styles.profileDetailsWrap}>
      <AdminMemberProfileHeader member={detail} />
      <section className={styles.infoSection}>
        <h3>PERSONAL INFORMATION</h3>
        <div className={styles.infoList}>
          <InfoRow label="Full Name" value={detail.name} icon={UserRound} />
          <InfoRow label="Member ID" value={detail.memberId} icon={BadgeCheck} />
          <InfoRow label="Login User ID" value={detail.account?.loginId} icon={BadgeCheck} />
          <InfoRow label="Personal Phone Number" value={detail.phone} icon={Phone} />
          <InfoRow label="Blood Group" value={detail.bloodGroup} icon={Droplet} />
        </div>
      </section>

      <section className={styles.infoSection}>
        <h3>PARENT / GUARDIAN</h3>
        <div className={styles.infoList}>
          <InfoRow label="Father's Name" value={detail.fatherName} icon={UserRound} />
          <InfoRow label="Father's Phone Number" value={detail.fatherPhone} icon={Phone} />
          <InfoRow label="Mother's Name" value={detail.motherName} icon={UserRound} />
          <InfoRow label="Mother's Phone Number" value={detail.motherPhone} icon={Phone} />
          <InfoRow label="Additional Parent Phone Number" value={detail.additionalParentPhone} icon={Phone} />
        </div>
      </section>

      <section className={styles.infoSection}>
        <h3>HOSTEL INFORMATION</h3>
        <div className={styles.infoList}>
          <InfoRow label="Block" value={detail.block ? `Block ${detail.block}` : ""} icon={Home} />
          <InfoRow label="Room Number" value={detail.room} icon={Home} />
          <InfoRow label="Monthly Rent" value={typeof detail.monthlyRent === "number" ? `BDT ${detail.monthlyRent.toLocaleString("en-US")}` : ""} icon={Wallet} />
          <InfoRow label="Rent Payment Type" value={rentType(detail.block)} icon={BadgeCheck} />
          <InfoRow label="Account Status" value={statusLabel(detail.status)} icon={BadgeCheck} />
          <InfoRow label="Joined Date" value={formatDate(detail.joinedAt)} icon={CalendarDays} />
        </div>
        <p className="vm-form-note"><UserRound size={14} /> Login User ID is read-only for admins. Members can change their own Login User ID from Password &amp; Security.</p>
      </section>
    </div>
  );
}
