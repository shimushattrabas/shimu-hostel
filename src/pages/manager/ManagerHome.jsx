import { motion } from "framer-motion";
import { ArrowRight, BriefcaseBusiness, Utensils } from "lucide-react";

import styles from "../../css/ManagerMealManagement.module.css";

function ManagerHome({ onOpenMealManagement }) {
  return (
    <motion.section
      className={styles.page}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleRow}>
          <span className={styles.pageIcon}><BriefcaseBusiness size={21} /></span>
          <div>
            <span className={styles.eyebrow}>MANAGER</span>
            <h1>Manager Dashboard</h1>
            <p>Your management workspace and meal tools.</p>
          </div>
        </div>
      </header>

      <button
        className={`${styles.optionCard} ${styles.managerDashboardCard}`}
        type="button"
        onClick={onOpenMealManagement}
      >
        <span className={styles.optionIcon}><Utensils size={21} /></span>
        <span className={styles.optionCopy}>
          <strong>Meal Management</strong>
          <small>Manage personal meal information and view member meal records.</small>
        </span>
        <ArrowRight size={19} className={styles.optionArrow} />
      </button>
    </motion.section>
  );
}

export default ManagerHome;
