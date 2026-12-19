import { motion } from "framer-motion";
import { UserRound } from "lucide-react";

import SettingsPage from "./Settings";
import styles from "../css/Settings.module.css";

function Profile({ profile = null, onProfileUpdated = null, isDemoPreview = false }) {
  return (
    <motion.div
      className={styles.settingsPage}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <div className={styles.pageHeading}>
        <div>
          <span className={styles.eyebrow}>ACCOUNT</span>
          <h2>Profile</h2>
          <p>Your account details and settings are managed here</p>
        </div>

        <div className={styles.headingIcon}>
          <UserRound size={24} />
        </div>
      </div>

      <SettingsPage
        embedded
        profile={profile}
        onProfileUpdated={onProfileUpdated}
        isDemoPreview={isDemoPreview}
      />
    </motion.div>
  );
}

export default Profile;
