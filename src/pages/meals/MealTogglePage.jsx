import { useMemo, useState } from "react";
import { Info } from "lucide-react";

import MealActionPage from "./MealActionPage";
import MealDateField from "./MealDateField";
import MealSlotPicker from "./MealSlotPicker";
import useMealRequest from "./useMealRequest";
import {
  canSubmitMealToggle,
  getToggleDateBounds,
  isOffDateAllowed,
} from "./mealDate";
import styles from "../../css/Meals.module.css";

function MealTogglePage({ config, mode, onBack }) {
  const bounds = useMemo(() => getToggleDateBounds(), []);
  const [dateKey, setDateKey] = useState("");
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [dateError, setDateError] = useState("");
  const {
    request,
    loading,
    saving,
    error,
    success,
    update,
    setSuccess,
  } = useMealRequest(dateKey);

  const isOff = mode === "off";
  const canSubmit = canSubmitMealToggle({ dateKey, slots: selectedSlots, mode, bounds })
    && !loading && !saving;

  const handleDateChange = (event) => {
    const nextDate = event.target.value;

    if (!nextDate) {
      setDateKey("");
      setSelectedSlots([]);
      setDateError("");
      setSuccess("");
      return;
    }

    if (isOff && !isOffDateAllowed(nextDate, bounds)) {
      setDateKey("");
      setSelectedSlots([]);
      setDateError("Turn Meal Off is available only for today and tomorrow.");
      return;
    }

    setDateKey(nextDate);
    setSelectedSlots([]);
    setDateError("");
    setSuccess("");
  };

  const toggleSlot = (slotId) => {
    setSelectedSlots((current) => (
      current.includes(slotId)
        ? current.filter((id) => id !== slotId)
        : [...current, slotId]
    ));
  };

  const handleSubmit = async () => {
    // Re-check in the submit handler so a manually entered date cannot bypass the restriction.
    if (!canSubmitMealToggle({ dateKey, slots: selectedSlots, mode, bounds })) return;
    try {
      const slots = Object.fromEntries(selectedSlots.map((slot) => {
        const existing = request?.slots?.[slot];
        const isTurningOn = !isOff;
        return [slot, isTurningOn
          ? {
            mealCount: 1,
            riceCount: existing?.riceCount || request?.weeklyRiceBySlot?.[slot] || 0,
          }
          : { mealCount: 0, riceCount: 0 }];
      }));
      await update({ slots });
      setSelectedSlots([]);
      setSuccess(isOff ? "Meal request turned off for the selected date." : "Meal request turned on for the selected date.");
    } catch {
      // The request hook presents the API error.
    }
  };

  return (
    <>
      <MealActionPage config={config} onBack={onBack}>
        <div className={styles.toggleForm}>
          <MealDateField
            id="meal-toggle-date"
            label="Select date"
            value={dateKey}
            min={isOff ? bounds.today : undefined}
            max={isOff ? bounds.tomorrow : undefined}
            note={isOff
              ? `Only today (${bounds.today}) and tomorrow (${bounds.tomorrow}) can be selected.`
              : `Business date uses ${bounds.timeZone}.`}
            error={dateError}
            onChange={handleDateChange}
          />

          {request && (
            <div className={styles.toggleCurrentStatus}>
              Current request: {["breakfast", "lunch", "dinner"].map((slot) => (
                <span key={slot}>
                  {slot.charAt(0).toUpperCase() + slot.slice(1)} {request.slots[slot]?.mealCount ? "ON" : "OFF"}
                </span>
              ))}
            </div>
          )}

          <MealSlotPicker
            selectedSlots={selectedSlots}
            onToggle={toggleSlot}
            disabled={!dateKey}
          />

          <button
            type="button"
            className={styles.toggleSubmit}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {saving ? "Saving request…" : config.title}
          </button>

          <p className={styles.toggleNote}>
            <Info size={13} />
            This updates your date-specific request, not the actual meal record.
          </p>
          {error && <p className={styles.requestFeedbackError} role="alert">{error}</p>}
          {dateError && <p className={styles.requestFeedbackError} role="alert">{dateError}</p>}
          {success && <p className={styles.requestFeedbackSuccess} role="status">{success}</p>}
          {loading && <p className={styles.requestFeedback}>Loading your saved request…</p>}
        </div>
      </MealActionPage>
    </>
  );
}

export default MealTogglePage;
