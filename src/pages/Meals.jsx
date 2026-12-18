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

const actions = [
  {
    id: "today",
    title: "Today's Meal Information",
    description: "View your personal meal/rice status for today.",
    Icon: CalendarDays,
  },
  {
    id: "off",
    title: "Turn Meal OFF",
    description: "Request to turn a meal off (workflow not implemented yet).",
    Icon: PowerOff,
  },
  {
    id: "on",
    title: "Turn Meal ON",
    description: "Request to turn a meal on (workflow not implemented yet).",
    Icon: Power,
  },
  {
    id: "guest",
    title: "Add Guest Meal",
    description: "Add guest meal details (workflow not implemented yet).",
    Icon: UserPlus,
  },
  {
    id: "change",
    title: "Change Meal Request",
    description: "Request a meal change (workflow not implemented yet).",
    Icon: RefreshCcw,
  },
  {
    id: "history",
    title: "Meal History",
    description: "View your recorded meal and rice history by month.",
    Icon: History,
  },
];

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
            <span className={styles.sectionEyebrow}>
              MEALS
            </span>
            <h2>Meal Actions</h2>
            <p className={styles.sectionIntro}>
              Select an action. Detailed workflows will be connected in the next steps.
            </p>
          </div>

          <div className={styles.headingIcon}>
            <CalendarDays size={21} />
          </div>
        </div>

        <div className={styles.actionGrid}>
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
              <strong className={styles.actionTitle}>{title}</strong>
              <span className={styles.actionDescription}>{description}</span>
            </motion.button>
          ))}
        </div>

        <p className={styles.mealsNote}>
          No meal records are preloaded on this page.
        </p>
      </section>
    </motion.div>
  );
}

export default Meals;
