import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, UsersRound } from "lucide-react";

import { apiRequest } from "../../api/client";
import defaultProfileImage from "../../assets/profile.png";
import styles from "../../css/AllMembers.module.css";
import MemberDetails from "./MemberDetails";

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

function MemberCard({ member, onOpenMember, reduceMotion, index }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = resolveImageUrl(member.profileImage);
  useEffect(() => setImageFailed(false), [image]);

  return (
    <motion.button
      className={styles.memberCard}
      type="button"
      onClick={() => onOpenMember(member)}
      aria-label={`View ${member.name || "member"} profile, Block ${member.block}, Room ${member.room}`}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0.12 : 0.28,
        delay: reduceMotion ? 0 : Math.min(index * 0.035, 0.28),
        ease: "easeOut",
      }}
      whileHover={reduceMotion ? undefined : { y: -2 }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
    >
      <img
        className={styles.memberAvatar}
        src={!imageFailed && image ? image : defaultProfileImage}
        alt=""
        loading="lazy"
        onError={() => setImageFailed(true)}
      />
      <div className={styles.memberIdentity}>
        <strong title={member.name || "Unnamed member"}>{member.name || "Unnamed member"}</strong>
        <span className={styles.memberId}>{member.memberId || "No Member ID"}</span>
        <span className={styles.memberDetails}>
          <span>Room {member.room || "Not set"}</span>
          <span>Block {member.block}</span>
        </span>
      </div>
    </motion.button>
  );
}

export default function AllMembersDirectory({ onBack }) {
  const reduceMotion = useReducedMotion();
  const [directory, setDirectory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await apiRequest("/api/member/members");
      setDirectory(result);
    } catch (error) {
      setLoadError(error?.data?.message || error.message || "Unable to load members.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const blockOrder = useMemo(() => (
    ["A", "B"].filter((block) => directory?.blocks?.some((group) => group.block === block))
  ), [directory]);
  const membersByBlock = useMemo(() => new Map(
    (directory?.blocks || []).map(({ block, members }) => [block, members]),
  ), [directory]);
  const totalMembers = useMemo(() => (
    (directory?.blocks || []).reduce((total, group) => total + group.members.length, 0)
  ), [directory]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {selectedMemberId ? (
        <motion.div
          key={`member-${selectedMemberId}`}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.24, ease: "easeOut" }}
        >
          <MemberDetails
            memberId={selectedMemberId}
            onBack={() => setSelectedMemberId("")}
          />
        </motion.div>
      ) : (
        <motion.main
          key="directory"
          className={styles.directoryPage}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.24, ease: "easeOut" }}
        >
          <header className={styles.directoryHeader}>
            <button className={styles.backButton} type="button" onClick={onBack}>
              <ArrowLeft size={16} />
              Information
            </button>
            <div className={styles.pageHeading}>
              <span className={styles.headingIcon}><UsersRound size={20} /></span>
              <div>
                <span className={styles.eyebrow}>HOSTEL COMMUNITY</span>
                <h1>All Members</h1>
                <p>Active hostel members, organized by block.</p>
              </div>
            </div>
            {!loading && !loadError && (
              <p className={styles.memberCount}>{totalMembers} active {totalMembers === 1 ? "member" : "members"}</p>
            )}
          </header>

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
                Loading active members...
              </motion.p>
            ) : loadError ? (
              <motion.div
                key="error"
                className={styles.stateError}
                role="alert"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <p>{loadError}</p>
                <button type="button" className={styles.retryButton} onClick={loadDirectory}>Try again</button>
              </motion.div>
            ) : (
              <motion.div
                key="members"
                className={styles.blockList}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduceMotion ? 0.12 : 0.2 }}
              >
                {blockOrder.map((block) => {
                  const members = membersByBlock.get(block) || [];
                  return (
                    <section className={styles.blockGroup} key={block} aria-labelledby={`block-${block}-heading`}>
                      <header className={styles.blockHeading}>
                        <h2 id={`block-${block}-heading`}>Block {block} Members</h2>
                        <span>{members.length}</span>
                      </header>
                      {members.length ? (
                        <div className={styles.memberGrid}>
                          {members.map((member, index) => (
                            <MemberCard
                              key={member.memberId}
                              member={member}
                              onOpenMember={() => setSelectedMemberId(member.memberId)}
                              reduceMotion={reduceMotion}
                              index={index}
                            />
                          ))}
                        </div>
                      ) : (
                        <p className={styles.emptyBlock}>No active members in this block.</p>
                      )}
                    </section>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.main>
      )}
    </AnimatePresence>
  );
}
