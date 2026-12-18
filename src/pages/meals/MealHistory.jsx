import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";

import { apiRequest, clearToken, getToken } from "../../api/client";
import MealActionPage from "./MealActionPage";
import MealStatusPill from "./MealStatusPill";
import {
  MEAL_SLOT_IDS,
  getCurrentMonthKey,
  getMonthLabel,
  isCurrentOrPastMonth,
} from "./mealDate";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

const config = MEAL_PAGES.history;
const SLOT_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

const displayValue = (value) => (
  value === null || value === undefined ? "Not recorded" : value
);

const formatDayLabel = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatSlotSummary = (slot) => {
  if (slot?.status !== "verified") return "Not recorded";
  return `Meals ${displayValue(slot.mealCount)}, Rice ${displayValue(slot.riceCount)}`;
};

function MealHistory({ onBack, isDemoPreview = false, apiBase = "/api/member" }) {
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthKey());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [monthError, setMonthError] = useState("");
  const [expandedDate, setExpandedDate] = useState("");
  const requestRef = useRef(0);

  const currentMonthKey = data?.meta?.currentMonth || getCurrentMonthKey();
  const selectedMonthLabel = getMonthLabel(selectedMonth);

  const load = useCallback(async (monthToLoad = selectedMonth) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    setLoading(true);
    setError("");
    setUnauthorized(false);
    setData(null);

    if (!isCurrentOrPastMonth(monthToLoad, getCurrentMonthKey())) {
      setError("Invalid month selection. Choose the current month or an earlier month.");
      setLoading(false);
      return;
    }

    try {
      const month = encodeURIComponent(monthToLoad);
      let result;
      if (isDemoPreview) {
        result = await apiRequest(
          `/api/dev/demo/member-meals-history?month=${month}`,
          { token: null },
        );
      } else {
        if (!getToken()) {
          setUnauthorized(true);
          return;
        }
        result = await apiRequest(`${apiBase}/meals/history?month=${month}`);
      }

      if (result?.success === false || !result?.history) {
        throw new Error(result?.message || "Unable to load meal history");
      }
      if (requestId === requestRef.current) setData(result.history);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      if (err.status === 401 || err.status === 403) {
        clearToken();
        setUnauthorized(true);
      } else {
        setError(err.message || "Unable to load meal history");
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [apiBase, isDemoPreview, selectedMonth]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMonthChange = (event) => {
    const nextMonth = event.target.value;

    if (!isCurrentOrPastMonth(nextMonth, getCurrentMonthKey())) {
      setMonthError("Future months cannot be selected. Choose the current month or earlier.");
      return;
    }

    setMonthError("");
    if (nextMonth === selectedMonth) return;

    setExpandedDate("");
    setSelectedMonth(nextMonth);
  };

  const summary = data?.month?.summary;
  const days = data?.month?.days || [];

  const overviewCards = summary ? [
    { label: "Verified meals", value: summary.verifiedMealCount },
    { label: "Verified rice", value: summary.verifiedRiceCount },
    { label: "Verified meal slots", value: summary.verifiedSlotCount },
    { label: "Partially recorded dates", value: summary.partialDateCount },
    { label: "Dates with no record", value: summary.noRecordDateCount },
  ] : [];

  return (
    <MealActionPage config={config} onBack={onBack}>
      <div className={styles.historyContent}>
        <div className={styles.historyControls}>
          <label htmlFor="meal-history-month">View month</label>
          <input
            id="meal-history-month"
            type="month"
            value={selectedMonth}
            max={currentMonthKey}
            onChange={handleMonthChange}
          />
          <span>{selectedMonthLabel}</span>
        </div>

        {isDemoPreview && (
          <p className={styles.historyDemoNote}>
            Demo preview mode (development only). Showing isolated demo records.
          </p>
        )}

        {monthError && <p className={styles.toggleError}>{monthError}</p>}

        {loading && (
          <div className={styles.todayState}>
            <p>Loading meal history...</p>
          </div>
        )}

        {!loading && unauthorized && (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Sign in required</p>
            <p>Please log in to view your meal history.</p>
          </div>
        )}

        {!loading && !unauthorized && error && (
          <div className={styles.todayState}>
            <p className={styles.todayStateTitle}>Could not load meal history</p>
            <p>{error}</p>
            <button type="button" className={styles.todayRetryButton} onClick={() => load()}>
              Retry
            </button>
          </div>
        )}

        {!loading && !unauthorized && !error && data && (
          <div className={styles.historyBody}>
            <div className={styles.historyOverview}>
              {overviewCards.map((card) => (
                <div key={card.label} className={styles.historyOverviewCard}>
                  <span>{card.label}</span>
                  <strong>{displayValue(card.value)}</strong>
                </div>
              ))}
            </div>

            {summary?.recordedDateCount === 0 && (
              <p className={styles.todayEmpty}>
                No meal records were saved for {selectedMonthLabel}. Dates without records are shown as Not recorded.
              </p>
            )}

            <div className={styles.historyListHeading}>
              <h3>Daily history</h3>
              <span>{data.meta.timeZone} · {days.length} calendar dates</span>
            </div>

            <div className={styles.historyDayList}>
              {days.map((day) => {
                const expanded = expandedDate === day.date;
                const detailsId = `meal-history-${day.date}`;

                return (
                  <motion.div
                    key={day.date}
                    className={`${styles.historyDayCard} ${day.isFutureDate ? styles.historyFutureDay : ""}`}
                    layout
                  >
                    <button
                      type="button"
                      className={styles.historyDayButton}
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => setExpandedDate(expanded ? "" : day.date)}
                    >
                      <span className={styles.historyDayDate}>
                        <strong>{formatDayLabel(day.date)}</strong>
                        <small>
                          {day.weekday}
                          {day.isFutureDate ? " · Future date" : ""}
                        </small>
                      </span>
                      <MealStatusPill status={day.overallStatus} />
                      <ChevronDown
                        size={16}
                        className={expanded ? styles.historyChevronOpen : styles.historyChevron}
                      />
                    </button>

                    <div className={styles.historySlotPreview}>
                      {MEAL_SLOT_IDS.map((slotId) => (
                        <span key={slotId}>
                          <strong>{SLOT_LABELS[slotId].charAt(0)}</strong>:&nbsp;
                          {formatSlotSummary(day.slots?.[slotId])}
                        </span>
                      ))}
                    </div>

                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          id={detailsId}
                          className={styles.historyDayDetails}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: "easeOut" }}
                        >
                          {MEAL_SLOT_IDS.map((slotId) => {
                            const slot = day.slots?.[slotId];

                            return (
                              <div key={slotId} className={styles.historySlotRow}>
                                <strong>{SLOT_LABELS[slotId]}</strong>
                                <MealStatusPill status={slot?.status} />
                                <span>Meals: {displayValue(slot?.mealCount)}</span>
                                <span>Rice: {displayValue(slot?.riceCount)}</span>
                              </div>
                            );
                          })}
                          {!day.hasRecord && (
                            <p className={styles.historyDayNote}>
                              No record was saved for this date.
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </MealActionPage>
  );
}

export default MealHistory;
