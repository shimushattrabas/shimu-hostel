
import { Home, CalendarDays } from "lucide-react";

function ProfileHeader({ profileImage, isCompact, showCover }) {
  return (
    <>
      {showCover && (
        <div className="profile-cover">
          <img
            src="https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1400"
            alt="Hostel cover"
          />

          <div className="cover-overlay">
            <span>SHIMU HOSTEL</span>
          </div>
        </div>
      )}

      <section
        className={`profile-section ${isCompact ? "is-scrolled" : ""}`}
      >
        <div className="profile-avatar">
          <img
            src={profileImage}
            alt="Member profile"
          />
        </div>

        <div className="profile-details">
          <h1>Muhammad Yeasin Arafat</h1>

          <p className="profile-description">
            Hostel Member
          </p>

          <div className="profile-meta">
            <span>
              <Home size={15} />
              Block A
            </span>

            <span>
              <span className="meta-dot"></span>
              Room 101
            </span>

            <span>
              <CalendarDays size={15} />
              Joined Jan 2026
            </span>
          </div>
        </div>

        <div className="member-status">
          <span></span>
          Active Member
        </div>
      </section>
    </>
  );
}

export default ProfileHeader;
