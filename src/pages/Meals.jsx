import { motion } from "framer-motion";
import {
  CalendarDays,
  Power,
  PowerOff,
  UserPlus,
  RefreshCcw,
  History,
} from "lucide-react";

import styles from "../css/Meals.module.css";

export const MEAL_NAVIGATION_ACTIONS = [
  {
    id: "today",
    title: "Meal Information",
    description: "View your personal meal/rice status for today or a previous date.",
    Icon: CalendarDays,
  },
  {
    id: "off",
    title: "Turn Meal OFF",
    description: "Turn off an upcoming meal without changing your weekly setup.",
    Icon: PowerOff,
  },
  {
    id: "on",
    title: "Turn Meal ON",
    description: "Restore an upcoming meal from your saved weekly setup.",
    Icon: Power,
  },
  {
    id: "guest",
    title: "Guest Meal",
    description: "Add and manage guest meal requests.",
    Icon: UserPlus,
  },
  {
    id: "change",
    title: "Change Meal Request",
    description: "Temporarily change a meal and rice request.",
    Icon: RefreshCcw,
  },
  {
    id: "history",
    title: "Meal History",
    description: "See your meals and rice in a simple monthly calendar.",
    Icon: History,
  },
];

export function MealNavigationCards({ actions = MEAL_NAVIGATION_ACTIONS, onNavigate, className = "" }) {
  return (
    <div className={`${styles.actionGrid} ${className}`.trim()}>
      {actions.map(({ id, title, description, Icon }) => (
        <motion.button
          key={id}
          type="button"
          className={styles.actionCard}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => onNavigate?.(id)}
        >
          <div className={styles.actionIcon}>
            <Icon size={20} />
          </div>
          <div className={styles.actionCopy}>
            <strong className={styles.actionTitle}>{title}</strong>
            <span className={styles.actionDescription}>{description}</span>
          </div>
        </motion.button>
      ))}
    </div>
  );
}

function Meals({ onNavigate }) {
  return (
    <motion.div
      className={styles.mealsPage}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <section className={styles.mealsSection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>MEALS</span>
            <h2>Meal Actions</h2>
            <p className={styles.sectionIntro}>
              Review today&apos;s information or manage upcoming meal requests.
            </p>
          </div>
          <div className={styles.headingIcon}>
            <CalendarDays size={21} />
          </div>
        </div>
        <MealNavigationCards actions={MEAL_NAVIGATION_ACTIONS} onNavigate={onNavigate} />
        <p className={styles.mealsNote}>
          Meal requests remain separate from actual records until manager confirmation.
        </p>
      </section>
    </motion.div>
  );
}

export default Meals;
