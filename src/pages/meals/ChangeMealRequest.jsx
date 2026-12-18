import { useCallback, useMemo, useState } from "react";
import { Check, Info } from "lucide-react";

import MealActionPage from "./MealActionPage";
import MealActionPopup from "./MealActionPopup";
import MealDateField from "./MealDateField";
import MealSlotPicker, { MEAL_SLOTS } from "./MealSlotPicker";
import {
  canSubmitMealChange,
  getToggleDateBounds,
  isTodayOrFutureDate,
} from "./mealDate";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

function ChangeMealRequest({ onBack }) {
  const bounds = useMemo(() => getToggleDateBounds(), []);
  const [dateKey, setDateKey] = useState(bounds.today);
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [riceBySlot, setRiceBySlot] = useState({});
  const [dateError, setDateError] = useState("");
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupKey, setPopupKey] = useState(0);

  const canSubmit = canSubmitMealChange({ dateKey, slots: selectedSlots, bounds });
  const dismissPopup = useCallback(() => setPopupVisible(false), []);

  const handleDateChange = (event) => {
    const nextDate = event.target.value;

    if (!nextDate) {
      setDateKey("");
      setSelectedSlots([]);
      setRiceBySlot({});
      setDateError("");
      return;
    }

    // Reject past or malformed values even if the native date picker is bypassed.
    if (!isTodayOrFutureDate(nextDate, bounds)) {
      setDateError("Past dates cannot be selected. Choose today or a future date.");
      return;
    }

    // A different date starts with a clean meal/rice selection.
    if (nextDate !== dateKey) {
      setDateKey(nextDate);
      setSelectedSlots([]);
      setRiceBySlot({});
    }

    setDateError("");
  };

  const toggleSlot = (slotId) => {
    const isRemoving = selectedSlots.includes(slotId);

    setSelectedSlots((current) => (
      isRemoving
        ? current.filter((id) => id !== slotId)
        : [...current, slotId]
    ));

    setRiceBySlot((current) => {
      const next = { ...current };
      if (isRemoving) {
        delete next[slotId];
      } else {
        next[slotId] = false;
      }
      return next;
    });
  };

  // Rice never changes the meal selection; it only updates this slot's preference.
  const toggleRice = (slotId) => {
    if (!selectedSlots.includes(slotId)) return;
    setRiceBySlot((current) => ({ ...current, [slotId]: !current[slotId] }));
  };

  const handleSubmit = () => {
    if (!canSubmitMealChange({ dateKey, slots: selectedSlots, bounds })) return;

    setPopupKey((current) => current + 1);
    setPopupVisible(true);
  };

  return (
    <>
      <MealActionPage config={MEAL_PAGES.change} onBack={onBack}>
        <div className={styles.toggleForm}>
          <MealDateField
            id="change-meal-date"
            label="Select date"
            value={dateKey}
            min={bounds.today}
            note={`Past dates cannot be selected. Business date uses ${bounds.timeZone}.`}
            error={dateError}
            onChange={handleDateChange}
          />

          <MealSlotPicker
            label="Select meals for this date"
            selectedSlots={selectedSlots}
            onToggle={toggleSlot}
            disabled={!dateKey}
          />

          <div className={styles.toggleField} role="group" aria-label="Rice for selected meals">
            <span className={styles.toggleFieldLabel} aria-hidden="true">
              Rice for selected meals
            </span>

            {selectedSlots.length === 0 ? (
              <p>Select a meal slot to choose rice.</p>
            ) : (
              <div className={styles.riceList}>
                {MEAL_SLOTS
                  .filter((slot) => selectedSlots.includes(slot.id))
                  .map((slot) => {
                    const riceSelected = Boolean(riceBySlot[slot.id]);

                    return (
                      <div key={slot.id} className={styles.riceRow}>
                        <span>{slot.label}</span>
                        <button
                          type="button"
                          className={`${styles.riceToggle} ${riceSelected ? styles.selected : ""}`}
                          aria-pressed={riceSelected}
                          onClick={() => toggleRice(slot.id)}
                        >
                          <span className={styles.toggleSlotCheck}>
                            {riceSelected && <Check size={13} />}
                          </span>
                          {riceSelected ? "Rice included" : "Rice not included"}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <button
            type="button"
            className={styles.toggleSubmit}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            Submit Meal Request
          </button>

          <p className={styles.toggleNote}>
            <Info size={13} />
            This preview does not submit requests or change meal records.
          </p>
        </div>
      </MealActionPage>

      <MealActionPopup
        visible={popupVisible}
        popupKey={popupKey}
        onDismiss={dismissPopup}
      />
    </>
  );
}

export default ChangeMealRequest;
