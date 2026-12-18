import { Utensils, TrendingUp, CalendarDays, Wallet } from "lucide-react";
import { motion } from "framer-motion";
import styles from "./RecordCards.module.css";

function getMealRiceStatusLabel(status) {
  if (status === "verified") return "Verified";
  if (status === "partial") return "Partial";
  if (status === "not_recorded") return "Not recorded";
  return "Status unavailable";
}

function getDepositStatusLabel(status) {
  if (status === "recorded") return "Recorded";
  if (status === "not_recorded") return "Not recorded";
  return "Status unavailable";
}

function getStatusClass(status) {
  if (status === "verified" || status === "recorded") return styles.statusVerified;
  if (status === "partial") return styles.statusPartial;
  if (status === "not_recorded") return styles.statusNotRecorded;
  return styles.statusUnknown;
}

function formatValue(item) {
  if (!item || item.status === "not_recorded" || item.value === null || item.value === undefined) return "Not recorded";
  return item.value;
}

function formatDeposit(item) {
  if (!item || item.status === "not_recorded" || item.value === null || item.value === undefined) return "Not recorded";
  return `৳ ${Number(item.value).toLocaleString("en-BD")}`;
}

function RecordCards({ currentMonth, monthLabel }) {
  const mealsItem = currentMonth?.meals;
  const riceItem = currentMonth?.rice;
  const depositItem = currentMonth?.deposit;
  const meals = formatValue(mealsItem);
  const rice = formatValue(riceItem);
  const deposit = formatDeposit(depositItem);
  const mealsStatus = mealsItem?.status;
  const riceStatus = riceItem?.status;
  const depositStatus = depositItem?.status;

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
              {monthLabel || "Current Month"}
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
          <strong>{meals}</strong>
          <small>
            <span className={`${styles.statusBadge} ${getStatusClass(mealsStatus)}`}>
              {getMealRiceStatusLabel(mealsStatus)}
            </span>
            <span className={styles.statusNote}>Total actual meals this month</span>
          </small>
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
          <strong>{rice}</strong>
          <small>
            <span className={`${styles.statusBadge} ${getStatusClass(riceStatus)}`}>
              {getMealRiceStatusLabel(riceStatus)}
            </span>
            <span className={styles.statusNote}>Total actual rice this month</span>
          </small>
        </div>

        <div className={`${styles.recordDecoration} ${styles.riceDecoration}`}>
          <TrendingUp size={85} />
        </div>
      </motion.div>

      {/* Deposit Card */}
      <motion.div
        className={`${styles.recordCard} ${styles.depositCard}`}
        whileHover={{ y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <div className={`${styles.recordIcon} ${styles.depositIcon}`}>
          <Wallet size={25} />
        </div>

        <div className={styles.recordInfo}>
          <span className={styles.depositLabel}>TOTAL DEPOSIT</span>
          <strong className={styles.depositValue}>{deposit}</strong>
          <small>
            <span className={`${styles.statusBadge} ${getStatusClass(depositStatus)}`}>
              {getDepositStatusLabel(depositStatus)}
            </span>
            <span className={styles.statusNote}>Your own deposit this month</span>
          </small>
        </div>

        <div className={`${styles.recordDecoration} ${styles.depositDecoration}`}>
          <Wallet size={85} />
        </div>
      </motion.div>

    </section>
  );
}

export default RecordCards;
