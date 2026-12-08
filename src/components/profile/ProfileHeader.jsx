
import { Home, CalendarDays } from "lucide-react";
import styles from "./ProfileHeader.module.css";

function ProfileHeader({ profileImage, mode }) {

  const isCompact =
    mode === "compact" || mode === "scrollCompact";

  return (
    <div className={`${styles.profileHeader} ${styles[mode]}`}>

      {/* Cover Photo */}

      <div
        className={styles.coverTrack}
        data-profile-cover
      >
        <div className={styles.profileCover}>
          <img
            src="https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1400"
            alt="Hostel cover"
          />

          <div className={styles.coverOverlay}>
            <span>SHIMU HOSTEL</span>
          </div>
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
            src={profileImage}
            alt="Member profile"
          />
        </div>

        <div className={styles.profileDetails}>
          <h1>Muhammad Yeasin Arafat</h1>

          <p className={styles.profileDescription}>
            Hostel Member
          </p>

          <div className={styles.profileMeta}>
            <span>
              <Home size={15} />
              Block A
            </span>

            <span>
              <span className={styles.metaDot}></span>
              Room 101
            </span>

            <span>
              <CalendarDays size={15} />
              Joined Jan 2026
            </span>
          </div>
        </div>

        <div className={styles.memberStatus}>
          <span></span>
          Active Member
        </div>

      </section>
    </div>
  );
}

export default ProfileHeader;
