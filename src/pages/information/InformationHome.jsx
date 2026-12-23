import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ReceiptText, ShoppingBasket, UsersRound } from "lucide-react";

import styles from "../../css/AllMembers.module.css";

export default function InformationHome({ onOpenAllMembers, onOpenMealMarketInformation, onOpenMonthlyBasicOverview }) {
  const reduceMotion = useReducedMotion();

  return (
    <main className={styles.informationHome}>
      <header className={styles.informationHeading}>
        <span className={styles.eyebrow}>HOSTEL INFORMATION</span>
        <h1>Information</h1>
        <p>Browse useful information about your hostel community.</p>
      </header>

      <div className={styles.informationLinks}>
        <motion.button
          className={styles.navigationCard}
          type="button"
          onClick={onOpenAllMembers}
          whileHover={reduceMotion ? undefined : { y: -2 }}
          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          <span className={styles.navigationIcon}><UsersRound size={21} /></span>
          <span className={styles.navigationText}>
            <strong>All Members</strong>
            <small>Browse active members by hostel block</small>
          </span>
          <ArrowRight className={styles.navigationArrow} size={19} aria-hidden="true" />
        </motion.button>

        <motion.button
          className={styles.navigationCard}
          type="button"
          onClick={onOpenMonthlyBasicOverview}
          whileHover={reduceMotion ? undefined : { y: -2 }}
          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          <span className={styles.navigationIcon}><ReceiptText size={21} /></span>
          <span className={styles.navigationText}>
            <strong>Monthly Basic Payment</strong>
            <small>View your published monthly basic payment overview</small>
          </span>
          <ArrowRight className={styles.navigationArrow} size={19} aria-hidden="true" />
        </motion.button>

        <motion.button
          className={styles.navigationCard}
          type="button"
          onClick={onOpenMealMarketInformation}
          whileHover={reduceMotion ? undefined : { y: -2 }}
          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          <span className={styles.navigationIcon}><ShoppingBasket size={21} /></span>
          <span className={styles.navigationText}>
            <strong>Meal Expenses &amp; Market Information</strong>
            <small>View meal fund totals and recorded market purchases</small>
          </span>
          <ArrowRight className={styles.navigationArrow} size={19} aria-hidden="true" />
        </motion.button>
      </div>
    </main>
  );
}
