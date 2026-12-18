import { useCallback, useMemo, useState } from "react";
import { Info } from "lucide-react";

import MealActionPage from "./MealActionPage";
import MealActionPopup from "./MealActionPopup";
import MealDateField from "./MealDateField";
import MealSlotPicker from "./MealSlotPicker";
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
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupKey, setPopupKey] = useState(0);

  const isOff = mode === "off";
  const canSubmit = canSubmitMealToggle({ dateKey, slots: selectedSlots, mode, bounds });
  const dismissPopup = useCallback(() => setPopupVisible(false), []);

  const handleDateChange = (event) => {
    const nextDate = event.target.value;

    if (!nextDate) {
      setDateKey("");
      setSelectedSlots([]);
      setDateError("");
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
  };

  const toggleSlot = (slotId) => {
    setSelectedSlots((current) => (
      current.includes(slotId)
        ? current.filter((id) => id !== slotId)
        : [...current, slotId]
    ));
  };

  const handleSubmit = () => {
    // Re-check before showing the popup so a manually entered value cannot bypass the restriction.
    if (!canSubmitMealToggle({ dateKey, slots: selectedSlots, mode, bounds })) return;

    setPopupKey((current) => current + 1);
    setPopupVisible(true);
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
            {config.title}
          </button>

          <p className={styles.toggleNote}>
            <Info size={13} />
            This preview does not change meal records.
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

export default MealTogglePage;
