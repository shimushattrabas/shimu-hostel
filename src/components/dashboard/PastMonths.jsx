
import { motion } from "framer-motion";
import { CalendarDays, ChevronRight } from "lucide-react";
import styles from "./PastMonths.module.css";

function PastMonths() {
  return (
    <motion.section
      className={styles.pastMonthsSection}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className={styles.pastMonthsHeading}>
        <div>
          <span className={styles.sectionEyebrow}>
            YOUR HISTORY
          </span>

          <h2>Past Months</h2>
        </div>

        <CalendarDays size={20} />
      </div>

      <button className={styles.pastMonthsButton}>
        <span>View Previous Records</span>
        <ChevronRight size={18} />
      </button>
    </motion.section>
  );
}

export default PastMonths;
