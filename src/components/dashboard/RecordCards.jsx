
import { Utensils, TrendingUp, CalendarDays } from "lucide-react";
import { motion } from "framer-motion";
import styles from "./RecordCards.module.css";

function RecordCards() {
  return (
    <section className={styles.recordsSection}>

      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.sectionEyebrow}>
            YOUR ACTIVITY
          </span>

          <h2>
            Your Records
            <span className={styles.monthLabel}>
              December
            </span>
          </h2>
        </div>

        <div className={styles.monthIcon}>
          <CalendarDays size={21} />
        </div>
      </div>

      {/* Meal Card */}
      <motion.div
        className={`${styles.recordCard} ${styles.mealCard}`}
        whileHover={{ y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <div className={`${styles.recordIcon} ${styles.mealIcon}`}>
          <Utensils size={25} />
        </div>

        <div className={styles.recordInfo}>
          <span>MEALS CONSUMED</span>
          <strong>54</strong>
          <small>Total meals this month</small>
        </div>

        <div className={`${styles.recordDecoration} ${styles.mealDecoration}`}>
          <Utensils size={85} />
        </div>
      </motion.div>

      {/* Rice Card */}
      <motion.div
        className={`${styles.recordCard} ${styles.riceCard}`}
        whileHover={{ y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <div className={`${styles.recordIcon} ${styles.riceIcon}`}>
          <TrendingUp size={25} />
        </div>

        <div className={styles.recordInfo}>
          <span>RICE CONSUMED</span>
          <strong>43</strong>
          <small>Total rice this month</small>
        </div>

        <div className={`${styles.recordDecoration} ${styles.riceDecoration}`}>
          <TrendingUp size={85} />
        </div>
      </motion.div>

    </section>
  );
}

export default RecordCards;
