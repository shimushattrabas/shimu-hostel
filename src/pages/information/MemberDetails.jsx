import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, BadgeCheck, CalendarDays, Home, UserRound } from "lucide-react";

import { apiRequest } from "../../api/client";
import defaultProfileImage from "../../assets/profile.png";
import styles from "../../css/AllMembers.module.css";

const resolveImageUrl = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:5000" : "")
  ).replace(/\/+$/, "");
  if (apiBase) return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
  if (value.startsWith("uploads/") || value.startsWith("/uploads/")) return "";
  return value;
};

const formatDate = (value) => {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function DetailRow({ icon: Icon, label, value }) {
  return (
    <div className={styles.detailRow}>
      <span className={styles.detailIcon}><Icon size={16} aria-hidden="true" /></span>
      <span className={styles.detailLabel}>{label}</span>
      <strong className={styles.detailValue}>{value || "Not provided"}</strong>
    </div>
  );
}

export default function MemberDetails({ memberId, onBack }) {
  const reduceMotion = useReducedMotion();
  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);

  const loadMember = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await apiRequest(`/api/member/members/${encodeURIComponent(memberId)}`);
      setMember(result.member);
      setImageFailed(false);
    } catch (error) {
      setLoadError(error?.data?.message || error.message || "Unable to load member profile.");
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    loadMember();
  }, [loadMember]);

  const image = resolveImageUrl(member?.profileImage);

  return (
    <main className={styles.profilePage}>
      <button className={styles.backButton} type="button" onClick={onBack}>
        <ArrowLeft size={16} />
        All Members
      </button>

      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.p
            key="loading"
            className={styles.state}
            role="status"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            Loading member profile...
          </motion.p>
        ) : loadError ? (
          <motion.div
            key="error"
            className={styles.stateError}
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.22 }}
          >
            <p>{loadError}</p>
            <button type="button" className={styles.retryButton} onClick={loadMember}>Try again</button>
          </motion.div>
        ) : member ? (
          <motion.div
            key={member.memberId}
            className={styles.profileContent}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.28, ease: "easeOut" }}
          >
            <section className={styles.profileHero}>
              <img
                className={styles.profileAvatar}
                src={!imageFailed && image ? image : defaultProfileImage}
                alt=""
                onError={() => setImageFailed(true)}
              />
              <div className={styles.profileIdentity}>
                <span className={styles.profileEyebrow}>ACTIVE HOSTEL MEMBER</span>
                <h1>{member.name || "Unnamed member"}</h1>
                <span className={styles.profileMemberId}>
                  <BadgeCheck size={15} aria-hidden="true" />
                  {member.memberId || "No Member ID"}
                </span>
              </div>
            </section>

            <section className={styles.profileDetails} aria-labelledby="member-details-heading">
              <header className={styles.detailsHeading}>
                <span className={styles.detailsHeadingIcon}><UserRound size={17} /></span>
                <h2 id="member-details-heading">Member Information</h2>
              </header>
              <DetailRow icon={Home} label="Block" value={`Block ${member.block}`} />
              <DetailRow icon={Home} label="Room number" value={member.room} />
              <DetailRow icon={CalendarDays} label="Joined" value={formatDate(member.joinedAt)} />
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
