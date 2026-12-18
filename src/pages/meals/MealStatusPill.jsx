import { CheckCircle2, CircleDashed, Minus } from "lucide-react";

import styles from "../../css/Meals.module.css";

export const MEAL_STATUS_LABEL = {
  verified: "Verified",
  partial: "Partial",
  not_recorded: "Not recorded",
};

function MealStatusPill({ status }) {
  const resolvedStatus = MEAL_STATUS_LABEL[status] ? status : "not_recorded";
  const Icon = resolvedStatus === "verified"
    ? CheckCircle2
    : resolvedStatus === "partial"
      ? CircleDashed
      : Minus;

  return (
    <span className={`${styles.todayStatusPill} ${styles[resolvedStatus]}`}>
      <Icon size={13} />
      {MEAL_STATUS_LABEL[resolvedStatus]}
    </span>
  );
}

export default MealStatusPill;
