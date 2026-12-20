import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { apiRequest, clearToken, getToken } from "../../api/client";
import MealStatusPill from "./MealStatusPill";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

const config = MEAL_PAGES.today;
const SLOTS = ["breakfast", "lunch", "dinner"];

const getDhakaDate = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const addDate = (dateKey, amount) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
};

const formatDate = (dateKey) => new Date(`${dateKey}T12:00:00Z`).toLocaleDateString("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function TodayMealInformation({ onBack, isDemoPreview = false, apiBase = "/api/member" }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [selectedDate, setSelectedDate] = useState(getDhakaDate);
  const systemToday = getDhakaDate();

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

      const result = await apiRequest(`${apiBase}/meals/today?date=${encodeURIComponent(selectedDate)}`);
      setData(result.meal);
    } catch (err) {
      if (err.status === 401) {
        clearToken();
        setUnauthorized(true);
      } else if (err.status === 403) {
        setError(err.message || "You do not have permission to view this meal information");
      } else {
        setError(err.message || "Unable to load today's meal information");
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase, isDemoPreview, selectedDate]);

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

        <div className={styles.mealDateNavigation} aria-label="Meal information date navigation">
          <button type="button" onClick={() => setSelectedDate((date) => addDate(date, -1))}>
            <ChevronLeft size={18} />
            <span>Previous Day</span>
          </button>
          <strong>{formatDate(selectedDate)}</strong>
          <button
            type="button"
            onClick={() => setSelectedDate((date) => addDate(date, 1))}
            disabled={selectedDate >= systemToday}
          >
            <span>Next Day</span>
            <ChevronRight size={18} />
          </button>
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
              <span>Selected date status</span>
              <MealStatusPill status={today.overallStatus} />
            </div>

            <div className={styles.todaySlots}>
              {SLOTS.map((slotName) => {
                const slot = today.slots?.[slotName];
                const status = slot?.status || "not_recorded";
                const label = slotName.charAt(0).toUpperCase() + slotName.slice(1);
                const requested = today.requested?.[slotName] || {};
                const guest = today.guests?.[slotName] || {};
                const actualConfirmed = status === "verified";
                const requestedStatus = requested.status || "none";
                const isRequested = requestedStatus === "requested" || requestedStatus === "pending";
                const guestConfirmed = guest.status === "confirmed";
                const guestRequested = (guest.requestedMealCount || 0) > 0 || (guest.requestedRiceCount || 0) > 0;

                return (
                  <div key={slotName} className={styles.todaySlotCard}>
                    <div className={styles.todaySlotHeading}>
                      <strong>{label}</strong>
                      <span>{formatDate(selectedDate)}</span>
                    </div>
                    {actualConfirmed ? (
                      <div className={styles.mealInfoSection}>
                        <span>Actual meal/rice information</span>
                        <strong>Actual Meals Served: {slot?.mealCount || 0}</strong>
                        <strong>Actual Rice Served: {slot?.riceCount || 0} Pot(s)</strong>
                        <strong>Confirmed</strong>
                      </div>
                    ) : isRequested ? (
                      <div className={styles.mealInfoSection}>
                        <span>Expected meal information</span>
                        <strong>Requested meal quantity: {requested.mealCount || 0}</strong>
                        <strong>Requested rice quantity: {requested.riceCount || 0} Pot(s)</strong>
                        <strong>Pending Manager Confirmation</strong>
                      </div>
                    ) : (
                      <div className={styles.mealInfoSection}>
                        <span>Meal status</span>
                        <strong>Meal quantity: 0</strong>
                        <strong>Rice quantity: 0</strong>
                        <strong>{status === "not_recorded" ? "No request" : "Inactive"}</strong>
                      </div>
                    )}
                    {guestConfirmed ? (
                      <div className={styles.mealInfoSection}>
                        <span>Confirmed Guest Meal Information</span>
                        <strong>Guest Meals: {guest.mealCount || 0}</strong>
                        <strong>Guest Rice: {guest.riceCount || 0} Pots</strong>
                        <strong>Confirmed</strong>
                      </div>
                    ) : guestRequested ? (
                      <div className={styles.mealInfoSection}>
                        <span>Guest Meal Information</span>
                        <strong>Guest Meals: {guest.requestedMealCount || 0}</strong>
                        <strong>Guest Rice: {guest.requestedRiceCount || 0} Pots</strong>
                        <strong>Pending Manager Confirmation</strong>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className={styles.todayTotals}>
              <div>
                <span>Verified meals total</span>
                <strong>{today.totals?.mealCount ?? 0}</strong>
              </div>
              <div>
                <span>Verified rice total</span>
                <strong>{today.totals?.riceCount ?? 0}</strong>
              </div>
            </div>

            {!today.hasRecord && (
              <p className={styles.todayEmpty}>
                No confirmed meal record exists for this date.
              </p>
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
}

export default TodayMealInformation;
