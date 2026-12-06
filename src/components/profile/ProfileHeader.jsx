
import { motion } from "framer-motion";
import { Home, CalendarDays } from "lucide-react";

function ProfileHeader({ profileImage, isScrolled }) {
  return (
    <>
      {/* Cover Photo */}
      <div className="profile-cover">
        <img
          src="https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1400"
          alt="Hostel cover"
        />

        <div className="cover-overlay">
          <span>SHIMU HOSTEL</span>
        </div>
      </div>

      {/* Profile Section */}
      <motion.section
        className={`profile-section ${isScrolled ? "is-scrolled" : ""}`}
        layout
        transition={{
          type: "spring",
          stiffness: 180,
          damping: 25
        }}
      >
        <motion.div className="profile-avatar" layout>
          <img
            src={profileImage}
            alt="Member profile"
          />
        </motion.div>

        <motion.div className="profile-details" layout>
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
        </motion.div>

        <div className="member-status">
          <span></span>
          Active Member
        </div>
      </motion.section>
    </>
  );
}

export default ProfileHeader;
