import { Home, CalendarDays } from "lucide-react";
import styles from "./ProfileHeader.module.css";

function formatJoined(dateValue) {
  if (!dateValue) return "Joined";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "Joined";
  return `Joined ${d.toLocaleString("en-US", { month: "short", year: "numeric" })}`;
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
  const coverImage = profile?.coverImage || "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT7XCTXr2KfbfdezKU-WmdSTWuyz1I95HXwNuOo-cw6RxEBchSr6joRr84f&s=10";
  // https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1400
  const avatar = profile?.profileImage || profileImage || "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSRt-bzdXBYuGrX4KiOJJnnahNnHL3paYKMVoTOwy8MkV_8XxgEWtbpTig&s=10";

  return (
    <div className={`${styles.profileHeader} ${styles[mode]}`}>

      {/* Cover Photo */}
      <div
        className={styles.coverTrack}
        data-profile-cover
      >
        <div className={styles.profileCover}>
          <img
            src={coverImage}
            alt="Hostel cover"
          />
        </div>
      </div>

      {/* Profile Section */}

      <section
        className={`${styles.profileSection} ${
          isCompact ? styles.isCompact : ""
        }`}
      >

        <div className={styles.profileAvatar}>
          <img
            src={avatar}
            alt="Member profile"
          />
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
