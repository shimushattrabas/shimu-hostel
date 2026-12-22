import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, RefreshCw, UsersRound } from "lucide-react";

import { apiRequest } from "../../api/client";
import { AdminMemberProfileHeader } from "../../components/profile/AdminMemberProfileDetails";
import defaultProfileImage from "../../assets/profile.png";
import { MEAL_NAVIGATION_ACTIONS, MealNavigationCards } from "../Meals";
import { MEAL_PAGES } from "../meals/mealPagesConfig";
import TurnMealOn from "../meals/TurnMealOn";
import TurnMealOff from "../meals/TurnMealOff";
import ChangeMealRequest from "../meals/ChangeMealRequest";
import styles from "../../css/ManagerMemberMealStatus.module.css";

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

function MemberCard({ member, onSelect }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = resolveImageUrl(member.profileImage);
  useEffect(() => setImageFailed(false), [image]);

  return (
    <button
      className={styles.memberCard}
      type="button"
      onClick={() => onSelect(member)}
      aria-label={`View ${member.name || "member"} profile, Block ${member.block}, Room ${member.room}`}
    >
      <img
        className={styles.memberAvatar}
        src={!imageFailed && image ? image : defaultProfileImage}
        alt=""
        loading="lazy"
        onError={() => setImageFailed(true)}
      />
      <span className={styles.memberIdentity}>
        <strong>{member.name || "Unnamed member"}</strong>
        <small>{member.memberId || "No Member ID"}</small>
        <span>Block {member.block} · Room {member.room || "Not set"}</span>
        {member.phone && <span>{member.phone}</span>}
      </span>
      <ArrowRight className={styles.memberArrow} size={18} aria-hidden="true" />
    </button>
  );
}

function AllMemberMealStatus({ apiBase = "/api/manager", onBack }) {
  const reduceMotion = useReducedMotion();
  const [directory, setDirectory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState(null);
  const [selectedAction, setSelectedAction] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const profileRequestId = useRef(0);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await apiRequest(`${apiBase}/members`);
      setDirectory(result);
    } catch (error) {
      setLoadError(error?.data?.message || error.message || "Unable to load members.");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const blockOrder = useMemo(() => {
    const preferred = directory?.blockOrder || [];
    return ["A", "B"].sort((left, right) => preferred.indexOf(left) - preferred.indexOf(right));
  }, [directory]);

  const membersByBlock = useMemo(() => new Map(
    (directory?.blocks || []).map(({ block, members }) => [block, members])
  ), [directory]);

  const openProfile = async (member) => {
    const requestId = profileRequestId.current + 1;
    profileRequestId.current = requestId;
    setSelected(member);
    setSelectedAction(null);
    setProfile(null);
    setProfileError("");
    setProfileLoading(true);
    try {
      const result = await apiRequest(`${apiBase}/members/${encodeURIComponent(member.memberKey)}`);
      if (profileRequestId.current === requestId) setProfile(result.member);
    } catch (error) {
      if (profileRequestId.current === requestId) {
        setProfileError(error?.data?.message || error.message || "Unable to load member profile.");
      }
    } finally {
      if (profileRequestId.current === requestId) setProfileLoading(false);
    }
  };

  const closeProfile = () => {
    profileRequestId.current += 1;
    setSelected(null);
    setSelectedAction(null);
    setProfile(null);
    setProfileError("");
  };

  const authorizedBlocks = directory?.authorizedBlocks || [];
  const canManageSelected = selected && authorizedBlocks.includes(selected.block);
  const memberMealApiBase = selected
    ? `${apiBase}/members/${encodeURIComponent(selected.memberKey)}`
    : "";
  const memberName = profile?.name || selected?.name || "this member";
  const actionConfigs = {
    on: {
      ...MEAL_PAGES.on,
      intro: `Restore an upcoming meal for ${memberName} using the member's saved weekly meal and rice setup.`,
    },
    off: {
      ...MEAL_PAGES.off,
      intro: `Turn off an upcoming meal for ${memberName} without changing the member's weekly setup.`,
    },
    change: {
      ...MEAL_PAGES.change,
      intro: `Temporarily adjust one of ${memberName}'s upcoming meal requests without changing the weekly setup.`,
    },
  };
  const mealActivityCards = ["on", "off", "change"].map((id) => {
    const action = MEAL_NAVIGATION_ACTIONS.find((item) => item.id === id);
    const descriptions = {
      on: `Restore an upcoming meal from ${memberName}'s saved weekly setup.`,
      off: `Turn off an upcoming meal without changing ${memberName}'s weekly setup.`,
      change: `Temporarily change ${memberName}'s meal and rice request.`,
    };
    return { ...action, description: descriptions[id] };
  });
  const SelectedMealAction = {
    on: TurnMealOn,
    off: TurnMealOff,
    change: ChangeMealRequest,
  }[selectedAction];
  const pageKey = selected && selectedAction && profile
    ? `action-${selected.memberKey}-${selectedAction}`
    : selected
      ? `member-${selected.memberKey}`
      : "directory";

  return (
    <main className={styles.page}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pageKey}
          style={{ width: "100%" }}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.24, ease: "easeOut" }}
        >
        {selected && selectedAction && profile && SelectedMealAction ? (
          <>
            <button className={styles.backButton} type="button" onClick={() => setSelectedAction(null)}>
              <ArrowLeft size={16} />
              Meal Activities
            </button>
            <section className={styles.selectedAction} aria-label={`${actionConfigs[selectedAction].title} for ${memberName}`}>
              <SelectedMealAction
                apiBase={memberMealApiBase}
                config={actionConfigs[selectedAction]}
                enabled={canManageSelected}
                showBack={false}
              />
            </section>
          </>
        ) : !selected ? (
          <div>
          <header className={styles.header}>
            <button className={styles.backButton} type="button" onClick={onBack}>
              <ArrowLeft size={16} />
              Meal Management
            </button>
            <div className={styles.heading}>
              <span className={styles.headingIcon}><UsersRound size={20} /></span>
              <div>
                <span className={styles.eyebrow}>MEMBER MEAL MANAGEMENT</span>
                <h1>All Member Meal Status</h1>
                <p>Browse active hostel members by block and open a profile to manage meals.</p>
              </div>
            </div>
          </header>
          <section className={styles.directory} aria-label="Active members by block">
            <div className={styles.directoryToolbar}>
              <p>{directory ? `${(directory.blocks || []).reduce((total, group) => total + group.members.length, 0)} active members` : "Active hostel members"}</p>
              <button type="button" className={styles.refreshButton} onClick={loadDirectory} disabled={loading}>
                <RefreshCw size={15} className={loading ? styles.spinning : ""} />
                Refresh
              </button>
            </div>
            {loading && <div className={styles.state} role="status">Loading active members...</div>}
            {!loading && loadError && (
              <div className={styles.stateError} role="alert">
                <p>{loadError}</p>
                <button type="button" className={styles.retryButton} onClick={loadDirectory}>Try again</button>
              </div>
            )}
            {!loading && !loadError && blockOrder.map((block) => {
              const members = membersByBlock.get(block) || [];
              return (
                <section className={`${styles.blockGroup} ${block === "B" ? styles.blockGroupB : ""}`} key={block}>
                  <header className={styles.blockHeading}>
                    <div>
                      <h2>Block {block}</h2>
                      <p>Active members in Block {block}</p>
                    </div>
                    <span>{members.length}</span>
                  </header>
                  {members.length ? (
                    <div className={styles.memberGrid}>
                      {members.map((member) => (
                        <MemberCard key={member.memberKey} member={member} onSelect={openProfile} />
                      ))}
                    </div>
                  ) : (
                    <p className={styles.emptyBlock}>No active members in this block.</p>
                  )}
                </section>
              );
            })}
          </section>
          </div>
        ) : (
        <section className={styles.profileView} aria-label={`${memberName} profile and meal activities`}>
          <header className={styles.activitiesHeading}>
            <h2 id="meal-activities-heading">Meal Activities</h2>
            <button className={styles.backButton} type="button" onClick={closeProfile}>
              <ArrowLeft size={15} />
              All Member Meal Status
            </button>
          </header>
          {profileLoading && <div className={styles.state} role="status">Loading member profile...</div>}
          {!profileLoading && profileError && (
            <div className={styles.stateError} role="alert">
              <p>{profileError}</p>
              <button type="button" className={styles.retryButton} onClick={() => openProfile(selected)}>Try again</button>
            </div>
          )}
          {!profileLoading && !profileError && profile && (
            <div className={styles.profileActivitiesContent}>
              <AdminMemberProfileHeader member={profile} />
              <MealNavigationCards
                actions={mealActivityCards}
                onNavigate={setSelectedAction}
                className={styles.mealActivityGrid}
              />
            </div>
          )}
        </section>
        )}
        </motion.div>
      </AnimatePresence>
    </main>
  );
}

export default AllMemberMealStatus;
