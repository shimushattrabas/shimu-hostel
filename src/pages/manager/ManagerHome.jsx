import { motion } from "framer-motion";
import {
  ArrowRight,
  BriefcaseBusiness,
  ClipboardCheck,
  CookingPot,
  CreditCard,
  FileCheck2,
  HandCoins,
  ReceiptText,
  WalletCards,
  Utensils,
} from "lucide-react";

import styles from "../../css/ManagerMealManagement.module.css";
import { getRiceManagementText } from "../../i18n/riceManagement.js";

const riceText = getRiceManagementText();

function ManagerHome({
  onOpenMealManagement,
  onOpenCheckIns,
  onOpenMealBalance,
  onOpenRiceManagement,
  onOpenMealExpenses,
  onOpenCreditPayments,
  onOpenNextMonthBilling,
  onOpenMonthlyBasicOverview,
}) {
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

      <div className={styles.optionList}>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenCheckIns}
        >
          <span className={styles.optionIcon}><ClipboardCheck size={21} /></span>
          <span className={styles.optionCopy}>
            <strong>Meal Check-ins</strong>
            <small>Review member requests, record meals served, and confirm actuals.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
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
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenRiceManagement}
        >
          <span className={styles.optionIcon}><CookingPot size={21} /></span>
          <span className={styles.optionCopy}>
            <strong>{riceText.menuTitle}</strong>
            <small>{riceText.menuDescription}</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenMealBalance}
        >
          <span className={styles.optionIcon}><HandCoins size={21} /></span>
          <span className={styles.optionCopy}>
            <strong>Meal Balance</strong>
            <small>Review member deposits and manage meal funds.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenMealExpenses}
        >
          <span className={styles.optionIcon}><ReceiptText size={21} /></span>
          <span className={styles.optionCopy}>
            <strong>Meal Expenses</strong>
            <small>Record market purchases, outstanding credit, and current meal funds.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenCreditPayments}
        >
          <span
            className={`${styles.optionIcon} ${styles.bottomManagerIcon}`}
            style={{ color: "#f2763a" }}
          >
            <CreditCard size={21} style={{ color: "#f2763a", stroke: "#f2763a" }} />
          </span>
          <span className={styles.optionCopy}>
            <strong>Credit Payments</strong>
            <small>Record payments and review outstanding market credit.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenNextMonthBilling}
        >
          <span
            className={`${styles.optionIcon} ${styles.bottomManagerIcon}`}
            style={{ color: "#f2763a" }}
          >
            <WalletCards size={21} style={{ color: "#f2763a", stroke: "#f2763a" }} />
          </span>
          <span className={styles.optionCopy}>
            <strong>Next Month Billing</strong>
            <small>Prepare and save upcoming member-wise WiFi, electricity, gas, and Khala charges.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
        <button
          className={`${styles.optionCard} ${styles.managerDashboardCard}`}
          type="button"
          onClick={onOpenMonthlyBasicOverview}
        >
          <span className={styles.optionIcon}><FileCheck2 size={21} /></span>
          <span className={styles.optionCopy}>
            <strong>Monthly Basic Payment Preview</strong>
            <small>Review meal rates, rice balances, member additions, and publish the monthly overview.</small>
          </span>
          <ArrowRight size={19} className={styles.optionArrow} />
        </button>
      </div>
    </motion.section>
  );
}

export default ManagerHome;
