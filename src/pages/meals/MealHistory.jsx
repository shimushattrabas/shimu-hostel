import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Utensils, Wheat } from "lucide-react";

import { apiRequest, clearToken, getToken } from "../../api/client";
import styles from "../../css/Meals.module.css";

const SLOTS = ["breakfast", "lunch", "dinner"];

const getDhakaMonth = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}`;
};

const shiftMonth = (monthKey, amount) => {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
};

const formatDate = (dateKey) => new Date(`${dateKey}T12:00:00Z`).toLocaleDateString("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const formatQuantity = (value) => Number(value || 0).toLocaleString("en", {
  maximumFractionDigits: 4,
});

const formatCalendarQuantity = (value) => Number(value || 0).toLocaleString("en", {
  maximumFractionDigits: 1,
});

const getDayStatusLabel = (status) => {
  if (status === "verified") return "Confirmed";
  if (status === "partial") return "Partial";
  return "Not recorded";
};

function MealHistory({ onBack, apiBase = "/api/member" }) {
  const [monthKey, setMonthKey] = useState(getDhakaMonth);
  const [data, setData] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setUnauthorized(false);
    try {
      const token = getToken();
      if (!token) {
        setUnauthorized(true);
        return;
      }
      const result = await apiRequest(`${apiBase}/meals/history?month=${encodeURIComponent(monthKey)}`);
      setData(result.history);
      if (!selectedDate.startsWith(monthKey)) {
        setSelectedDate(result.history?.meta?.today?.startsWith(monthKey)
          ? result.history.meta.today
          : `${monthKey}-01`);
      }
    } catch (err) {
      if (err.status === 401) {
        clearToken();
        setUnauthorized(true);
      } else {
        setError(err?.data?.message || err.message || "Unable to load meal history.");
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase, monthKey]);

  useEffect(() => {
    load();
  }, [monthKey, load]);

  const month = data?.month;
  const today = data?.meta?.today;
  const days = month?.days || [];
  const selectedDay = useMemo(
    () => days.find((day) => day.date === selectedDate) || null,
    [days, selectedDate]
  );
  const currentMonth = data?.meta?.currentMonth || getDhakaMonth();

  const leadingBlankCount = useMemo(() => {
    if (!days.length) return 0;
    const first = new Date(`${days[0].date}T12:00:00Z`);
    const saturdayFirst = (first.getUTCDay() + 1) % 7;
    return saturdayFirst;
  }, [days]);

  const moveMonth = (amount) => {
    const next = shiftMonth(monthKey, amount);
    if (next > currentMonth) return;
    setMonthKey(next);
  };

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
            <span className={styles.sectionEyebrow}>MEALS</span>
            <h2>Meal History</h2>
            <p className={styles.sectionIntro}>A simple record of your confirmed meals and rice.</p>
          </div>
          <div className={styles.headingIcon}><CalendarDays size={21} /></div>
        </div>

        {unauthorized ? (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Sign in required</p>
            <p>Please log in to view your meal history.</p>
          </div>
        ) : error ? (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Could not load meal history</p>
            <p>{error}</p>
            <button type="button" className={styles.todayRetryButton} onClick={load}>Retry</button>
          </div>
        ) : loading ? (
          <div className={styles.todayState}><p>Loading meal history...</p></div>
        ) : month ? (
          <>
            <section className={styles.historySummaryCard} aria-label="Monthly meal summary">
              <div className={styles.historyMealSummary}>
                <span className={`${styles.historySummaryIcon} ${styles.historyMealIcon}`}><Utensils size={18} /></span>
                <p>Total Meals</p>
                <strong>{formatQuantity(month.summary?.verifiedMealCount)}</strong>
              </div>
              <div className={styles.historyRiceSummary}>
                <span className={`${styles.historySummaryIcon} ${styles.historyRiceIcon}`}><Wheat size={18} /></span>
                <p>Total Rice</p>
                <strong>{formatQuantity(month.summary?.verifiedRiceCount)} <small>pots</small></strong>
              </div>
            </section>

            <section className={styles.historyCalendarCard} aria-label="Meal history calendar">
              <div className={styles.historyCalendarHeader}>
                <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">
                  <ChevronLeft size={18} />
                </button>
                <strong>{month.label}</strong>
                <button
                  type="button"
                  onClick={() => moveMonth(1)}
                  aria-label="Next month"
                  disabled={monthKey >= currentMonth}
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className={styles.historyWeekdays}>
                {["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              <div className={styles.historyCalendarGrid}>
                {Array.from({ length: leadingBlankCount }, (_, index) => (
                  <span className={styles.historyBlankTile} key={`blank-${index}`} />
                ))}
                {days.map((day) => {
                  const dateNumber = Number(day.date.slice(-2));
                  const hasConfirmedMeals = day.overallStatus === "verified" && day.mealCount > 0;
                  const isPartial = day.overallStatus === "partial";
                  const selected = day.date === selectedDate;
                  const isToday = day.date === today;
                  return (
                    <button
                      type="button"
                      key={day.date}
                      disabled={day.isFutureDate}
                      className={[
                        styles.historyTile,
                        hasConfirmedMeals ? styles.historyTileRecorded : "",
                        isPartial ? styles.historyTilePartial : "",
                        day.riceCount > 0 ? styles.historyTileHasRice : "",
                        day.isFutureDate ? styles.historyTileFuture : "",
                        selected ? styles.historyTileSelected : "",
                        isToday ? styles.historyTileToday : "",
                      ].join(" ")}
                      onClick={() => setSelectedDate(day.date)}
                      aria-pressed={selected}
                      aria-current={isToday ? "date" : undefined}
                      aria-label={day.isFutureDate
                        ? `${formatDate(day.date)}, upcoming`
                        : `${formatDate(day.date)}: ${day.mealCount || 0} meals, ${formatQuantity(day.riceCount)} rice, ${getDayStatusLabel(day.overallStatus)}`}
                    >
                      <span className={styles.historyMealNumber}>
                        <Utensils size={9} aria-hidden="true" />
                        <span className={styles.historyIndicatorCount}>
                          {day.isFutureDate ? "—" : formatCalendarQuantity(day.mealCount)}
                        </span>
                      </span>
                      <strong>{dateNumber}</strong>
                      <span className={styles.historyRiceNumber}>
                        <Wheat size={9} aria-hidden="true" />
                        <span className={styles.historyIndicatorCount}>
                          {day.isFutureDate ? "—" : formatCalendarQuantity(day.riceCount)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {selectedDay && (
              <section className={styles.historyDayDetails} aria-label="Selected date meal details">
                <div className={styles.historyDayHeading}>
                  <div>
                    <span>Selected date</span>
                    <strong>{formatDate(selectedDay.date)}</strong>
                  </div>
                  <span
                    className={[
                      styles.historyStatusDot,
                      selectedDay.overallStatus === "verified" ? styles.historyStatusVerified : "",
                      selectedDay.overallStatus === "partial" ? styles.historyStatusPartial : "",
                      selectedDay.overallStatus === "not_recorded" ? styles.historyStatusEmpty : "",
                    ].join(" ")}
                    role="img"
                    aria-label={`${getDayStatusLabel(selectedDay.overallStatus)} status`}
                  />
                </div>
                <div className={styles.historyDayTotals}>
                  <div><span>Confirmed meals</span><strong>{formatQuantity(selectedDay.mealCount)}</strong></div>
                  <div><span>Rice consumed</span><strong>{formatQuantity(selectedDay.riceCount)} <small>pots</small></strong></div>
                </div>
                <div className={styles.historySlotDetails}>
                  {SLOTS.map((slot) => {
                    const value = selectedDay.slots?.[slot];
                    const label = slot.charAt(0).toUpperCase() + slot.slice(1);
                    const confirmed = value?.status === "verified";
                    return (
                      <div className={styles.historySlotItem} key={slot}>
                        <div className={styles.historySlotHeading}>
                          <strong>{label}</strong>
                          <span className={confirmed
                            ? styles.historySlotConfirmed
                            : styles.historySlotUnrecorded}>
                            {confirmed ? "Confirmed" : "Not recorded"}
                          </span>
                        </div>
                        {confirmed && (
                          <small>
                            {formatQuantity(value.mealCount)} meals · {formatQuantity(value.riceCount)} rice
                          </small>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : null}
      </div>
    </motion.section>
  );
}

export default MealHistory;
