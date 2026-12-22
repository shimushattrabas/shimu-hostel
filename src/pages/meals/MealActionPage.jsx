import { motion } from "framer-motion";
import { ArrowLeft, Construction } from "lucide-react";
import styles from "../../css/Meals.module.css";

function MealActionPage({
  config,
  onBack,
  children,
  headingAction = null,
  compact = false,
  showBack = true,
}) {
  const Icon = config.Icon;

  return (
    <motion.section
      className={`${styles.mealActionPage} ${compact ? styles.mealActionPageCompact : ""}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      {showBack && (
        <div className={styles.mealActionTopBar}>
          <button type="button" className={styles.backButton} onClick={onBack}>
            <ArrowLeft size={16} />
            <span>Back to Meals</span>
          </button>
        </div>
      )}

      <div className={`${styles.mealActionCard} ${compact ? styles.mealActionCardCompact : ""}`}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>{config.eyebrow}</span>
            <h2>{config.title}</h2>
            <p className={styles.sectionIntro}>{config.intro}</p>
          </div>
          {headingAction || (
            <div className={styles.headingIcon}>
              <Icon size={21} />
            </div>
          )}
        </div>

        {children || (
          <div className={styles.mealActionState}>
            <div className={styles.mealActionStateIcon}>
              <Construction size={24} />
            </div>
            <p className={styles.mealActionStateLabel}>UNDER DEVELOPMENT</p>
            <h3>{config.emptyTitle}</h3>
            <p>{config.emptyText}</p>
          </div>
        )}
      </div>
    </motion.section>
  );
}

export default MealActionPage;
