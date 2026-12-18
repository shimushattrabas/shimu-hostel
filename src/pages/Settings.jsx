
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Utensils,
  Wheat,
  Moon,
  Bell,
  Languages,
  LockKeyhole,
  ShieldCheck,
  Info,
  ChevronRight,
  ArrowLeft,
  Settings as SettingsIcon,
  Construction,
} from "lucide-react";

import styles from "../css/Settings.module.css";

import profileImage from "../assets/profile.png";

const settingGroups = [
  {
    title: "PERSONAL",
    items: [
      {
        id: "profile",
        title: "Profile Photo",
        description: "Change your profile picture",
        icon: Camera,
      },
      {
        id: "daily-meal",
        title: "Daily Meal Setup",
        description: "Set your usual daily meal count",
        icon: Utensils,
      },
      {
        id: "daily-rice",
        title: "Daily Rice Setup",
        description: "Set your usual daily rice count",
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
        description: "Choose Light or Dark appearance",
        icon: Moon,
        extra: "Light / Dark",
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

function Settings({ embedded = false, onBack = null }) {
  const [selectedSetting, setSelectedSetting] = useState(null);

  const openSetting = (item) => {
    setSelectedSetting(item);
  };

  const goBack = () => {
    setSelectedSetting(null);
  };

  return (
    <div className={styles.settingsPage}>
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
                    <button
                      type="button"
                      className={styles.headerBackButton}
                      onClick={onBack}
                    >
                      <ArrowLeft size={15} />
                      Back
                    </button>

                    <div className={styles.headingIcon}>
                      <SettingsIcon size={24} />
                    </div>
                  </div>
                ) : (
                  <div className={styles.headingIcon}>
                    <SettingsIcon size={24} />
                  </div>
                )}
              </div>
            )}

            <div className={styles.accountCard}>
              <div className={styles.accountAvatar}>
                <img src={profileImage} alt="Profile" />
                <span><Camera size={12} /></span>
              </div>

              <div className={styles.accountInfo}>
                <strong>Muhammad Yeasin Arafat</strong>
                <span>Hostel Member · Block A</span>
              </div>

              <div className={styles.accountArrow}>
                <ChevronRight size={19} />
              </div>
            </div>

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
                        <span className={styles.settingIcon}>
                          <Icon size={20} />
                        </span>

                        <span className={styles.settingText}>
                          <strong>{item.title}</strong>
                          <small>{item.description}</small>
                        </span>

                        {item.extra && (
                          <span className={styles.settingExtra}>
                            {item.extra}
                          </span>
                        )}

                        <ChevronRight
                          className={styles.settingChevron}
                          size={18}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className={styles.versionInfo}>
              <span>SHIMU HOSTEL</span>
              <small>Version 1.0 · Under Development</small>
            </div>
          </motion.div>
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
                {(() => {
                  const Icon = selectedSetting.icon;
                  return <Icon size={23} />;
                })()}
              </span>

              <div>
                <span className={styles.eyebrow}>SETTINGS</span>
                <h2>{selectedSetting.title}</h2>
              </div>
            </div>

            <div className={styles.developmentContent}>
              <div className={styles.constructionIcon}>
                <Construction size={38} />
              </div>

              <h3>Coming Soon!</h3>

              <p>
                এই সেকশনটি এখনো তৈরি হয়নি।
                <br />
                কাজটি বর্তমানে প্রক্রিয়াধীন রয়েছে।
              </p>

              <span className={styles.developmentBadge}>
                UNDER DEVELOPMENT
              </span>

              <button
                type="button"
                className={styles.goBackButton}
                onClick={goBack}
              >
                <ArrowLeft size={18} />
                Go Back
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.bottomSpace} />
    </div>
  );
}

export default Settings;
