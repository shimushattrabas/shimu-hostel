
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Utensils, Wheat, Users, CalendarDays } from "lucide-react";

import styles from "../css/Meals.module.css";

// December 2026 Demo Data
const initialSelectedDay = {
  day: 7,
  meal: 3,
  rice: 3,
  guest: false
};

const initialDays = Array.from({ length: 24 }, (_, index) => ({
  day: index + 8,
  meal: 3,
  rice: 3,
  guest: false
}));

function Meals({ profileImage }) {
  const [selectedDay, setSelectedDay] = useState(initialSelectedDay);
  const [days, setDays] = useState(initialDays);

  const selectDay = (day) => {
    setDays((previousDays) =>
      previousDays.map((item) =>
        item.day === day.day ? selectedDay : item
      )
    );

    setSelectedDay(day);
  };

  const formatDate = (day) => {
    const date = new Date(2026, 11, day);

    return {
      weekday: date.toLocaleDateString("en-US", {
        weekday: "short"
      }),
      month: date.toLocaleDateString("en-US", {
        month: "short"
      })
    };
  };

  return (
    <div className={styles.mealsPage}>

      {/* Meals Section */}
      <section className={styles.mealsSection}>

        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>
              DAILY MEAL PLANNER
            </span>

            <h2>Set Your Meals</h2>
          </div>

          <div className={styles.headingIcon}>
            <CalendarDays size={21} />
          </div>
        </div>

        {/* Selected Day Card */}
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedDay.day}
            layoutId={`meal-day-${selectedDay.day}`}
            className={styles.selectedCard}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
          >
            <div className={styles.selectedCardTop}>
              <div>
                <span className={styles.todayLabel}>
                  {selectedDay.day === 7 ? "TODAY" : "SELECTED DATE"}
                </span>

                <h3>
                  {selectedDay.day} December 2026
                </h3>
              </div>

              <div className={styles.selectedCalendarIcon}>
                <CalendarDays size={21} />
              </div>
            </div>

            <div className={styles.mealStats}>

              <div className={styles.statItem}>
                <div className={styles.statIcon}>
                  <Utensils size={18} />
                </div>

                <span>Meal</span>
                <strong>{selectedDay.meal}</strong>
              </div>

              <div className={styles.statItem}>
                <div className={styles.statIcon}>
                  <Wheat size={18} />
                </div>

                <span>Rice</span>
                <strong>{selectedDay.rice}</strong>
              </div>

              <div className={styles.statItem}>
                <div className={styles.statIcon}>
                  <Users size={18} />
                </div>

                <span>Guest Meal</span>
                <strong>{selectedDay.guest ? "Yes" : "No"}</strong>
              </div>

            </div>

            <button
              className={styles.changeButton}
              onClick={() => alert("Meal editing will be added in the next step.")}
            >
              Change Meal Information
            </button>
          </motion.div>
        </AnimatePresence>

        {/* Remaining Days */}
        <div className={styles.remainingHeading}>
          <div>
            <h3>Remaining Days</h3>
            <p>Select a date to view its meal information</p>
          </div>

          <span>{days.length} Days</span>
        </div>

        <motion.div layout className={styles.daysGrid}>
          <AnimatePresence>
            {days.map((day) => {
              const date = formatDate(day.day);

              return (
                <motion.button
                  layout
                  layoutId={`meal-day-${day.day}`}
                  key={day.day}
                  className={styles.dayCard}
                  onClick={() => selectDay(day)}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 25
                  }}
                >
                  <div className={styles.dayCardDate}>
                    <strong>{day.day}</strong>

                    <div>
                      <span>{date.weekday}</span>
                      <small>{date.month} 2026</small>
                    </div>
                  </div>

                  <div className={styles.dayCardStats}>
                    <span>Meal: {day.meal}</span>
                    <span>Rice: {day.rice}</span>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </motion.div>

      </section>
    </div>
  );
}

export default Meals;
