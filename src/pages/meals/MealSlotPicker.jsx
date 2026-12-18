import { Check } from "lucide-react";

import { MEAL_SLOT_IDS } from "./mealDate";
import styles from "../../css/Meals.module.css";

const SLOT_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

export const MEAL_SLOTS = MEAL_SLOT_IDS.map((id) => ({ id, label: SLOT_LABELS[id] }));

function MealSlotPicker({
  label = "Select meal slots",
  selectedSlots,
  onToggle,
  disabled = false,
  single = false,
}) {
  return (
    <div className={styles.toggleField} role="group" aria-label={label}>
      <span className={styles.toggleFieldLabel} aria-hidden="true">{label}</span>
      <div className={styles.toggleSlotGrid}>
        {MEAL_SLOTS.map((slot) => {
          const checked = selectedSlots.includes(slot.id);

          return (
            <button
              key={slot.id}
              type="button"
              className={`${styles.toggleSlot} ${checked ? styles.selected : ""}`}
              aria-pressed={checked}
              disabled={disabled}
              onClick={() => onToggle(slot.id)}
            >
              <span className={styles.toggleSlotCheck}>
                {checked && <Check size={13} />}
              </span>
              {slot.label}
            </button>
          );
        })}
      </div>
      {single && (
        <p className={styles.toggleNote}>Select one meal slot for this guest meal.</p>
      )}
    </div>
  );
}

export default MealSlotPicker;
