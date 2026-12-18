import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays } from "lucide-react";

import { apiRequest, clearToken, getToken } from "../../api/client";
import MealStatusPill from "./MealStatusPill";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

const config = MEAL_PAGES.today;
const SLOTS = ["breakfast", "lunch", "dinner"];

function TodayMealInformation({ onBack, isDemoPreview = false, apiBase = "/api/member" }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setUnauthorized(false);
    try {
      if (isDemoPreview) {
        const result = await apiRequest("/api/dev/demo/member-meals-today", { token: null });
        setData(result.meal);
        return;
      }

      const token = getToken();
      if (!token) {
        setUnauthorized(true);
        return;
      }

      const result = await apiRequest(`${apiBase}/meals/today`);
      setData(result.meal);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearToken();
        setUnauthorized(true);
      } else {
        setError(err.message || "Unable to load today's meal information");
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase, isDemoPreview]);

  useEffect(() => {
    load();
  }, [load]);

  const today = data?.today;

  return (
    <motion.section
      className={styles.mealActionPage}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <div className={styles.mealActionTopBar}>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Back to Meals</span>
        </button>
      </div>

      <div className={styles.mealActionCard}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>{config.eyebrow}</span>
            <h2>{config.title}</h2>
            <p className={styles.sectionIntro}>{config.intro}</p>
          </div>
          <div className={styles.headingIcon}>
            <CalendarDays size={21} />
          </div>
        </div>

        {loading && (
          <div className={styles.todayState}>
            <p>Loading today's meal information...</p>
          </div>
        )}

        {!loading && unauthorized && (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Sign in required</p>
            <p>Please log in to view your meal information.</p>
          </div>
        )}

        {!loading && !unauthorized && error && (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Could not load meal information</p>
            <p>{error}</p>
            <button type="button" className={styles.todayRetryButton} onClick={load}>
              Retry
            </button>
          </div>
        )}

        {!loading && !unauthorized && !error && today && (
          <div className={styles.todayContent}>
            <p className={styles.todayMeta}>
              {today.date} · {data?.meta?.timeZone}
              {isDemoPreview ? " · Demo preview" : ""}
            </p>

            <div className={styles.todayOverall}>
              <span>Today's status</span>
              <MealStatusPill status={today.overallStatus} />
            </div>

            <div className={styles.todaySlots}>
              {SLOTS.map((slotName) => {
                const slot = today.slots?.[slotName];
                const status = slot?.status || "not_recorded";
                const label = slotName.charAt(0).toUpperCase() + slotName.slice(1);

                return (
                  <div key={slotName} className={styles.todaySlotCard}>
                    <div className={styles.todaySlotHeading}>
                      <strong>{label}</strong>
                      <MealStatusPill status={status} />
                    </div>
                    <p>
                      Meals: {slot?.mealCount ?? "Not recorded"}
                    </p>
                    <p>
                      Rice: {slot?.riceCount ?? "Not recorded"}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className={styles.todayTotals}>
              <div>
                <span>Verified meals total</span>
                <strong>{today.totals?.mealCount ?? "Not recorded"}</strong>
              </div>
              <div>
                <span>Verified rice total</span>
                <strong>{today.totals?.riceCount ?? "Not recorded"}</strong>
              </div>
            </div>

            {!today.hasRecord && (
              <p className={styles.todayEmpty}>
                No meal record has been saved for today yet. Missing records are shown as "Not recorded", not zero.
              </p>
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
}

export default TodayMealInformation;
