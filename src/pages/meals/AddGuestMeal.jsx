import { useCallback, useMemo, useState } from "react";
import { Info } from "lucide-react";

import MealActionPage from "./MealActionPage";
import MealActionPopup from "./MealActionPopup";
import MealDateField from "./MealDateField";
import MealSlotPicker from "./MealSlotPicker";
import {
  canSubmitGuestMeal,
  getToggleDateBounds,
  isTodayOrFutureDate,
  isValidGuestQuantity,
} from "./mealDate";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

const GUEST_QUANTITIES = [1, 2, 3, 4, 5];

function AddGuestMeal({ onBack }) {
  const bounds = useMemo(() => getToggleDateBounds(), []);
  const [dateKey, setDateKey] = useState(bounds.today);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [quantity, setQuantity] = useState("");
  const [dateError, setDateError] = useState("");
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupKey, setPopupKey] = useState(0);

  const canSubmit = canSubmitGuestMeal({ dateKey, slot: selectedSlot, quantity, bounds });
  const dismissPopup = useCallback(() => setPopupVisible(false), []);

  const handleDateChange = (event) => {
    const nextDate = event.target.value;

    if (!nextDate) {
      setDateKey("");
      setSelectedSlot("");
      setQuantity("");
      setDateError("");
      return;
    }

    // Reject past or malformed values even if the native date picker is bypassed.
    if (!isTodayOrFutureDate(nextDate, bounds)) {
      setDateError("Past dates cannot be selected. Choose today or a future date.");
      return;
    }

    setDateKey(nextDate);
    setSelectedSlot("");
    setQuantity("");
    setDateError("");
  };

  const handleSlotToggle = (slotId) => {
    setSelectedSlot((current) => (current === slotId ? "" : slotId));
    setQuantity("");
  };

  const handleQuantityChange = (event) => {
    const nextQuantity = event.target.value;
    setQuantity(isValidGuestQuantity(nextQuantity) ? String(Number(nextQuantity)) : "");
  };

  const handleSubmit = () => {
    if (!canSubmitGuestMeal({ dateKey, slot: selectedSlot, quantity, bounds })) return;

    setPopupKey((current) => current + 1);
    setPopupVisible(true);
  };

  return (
    <>
      <MealActionPage config={MEAL_PAGES.guest} onBack={onBack}>
        <div className={styles.toggleForm}>
          <MealDateField
            id="guest-meal-date"
            label="Select date"
            value={dateKey}
            min={bounds.today}
            note={`Past dates cannot be selected. Business date uses ${bounds.timeZone}.`}
            error={dateError}
            onChange={handleDateChange}
          />

          <MealSlotPicker
            label="Select meal slot"
            selectedSlots={selectedSlot ? [selectedSlot] : []}
            onToggle={handleSlotToggle}
            single
          />

          {selectedSlot && (
            <div className={styles.toggleField}>
              <label htmlFor="guest-meal-quantity">Guest meal quantity</label>
              <select
                id="guest-meal-quantity"
                value={quantity}
                onChange={handleQuantityChange}
              >
                <option value="">Select quantity</option>
                {GUEST_QUANTITIES.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            className={styles.toggleSubmit}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            Request Guest Meal
          </button>

          <p className={styles.toggleNote}>
            <Info size={13} />
            This preview does not create guest meal records.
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

export default AddGuestMeal;
