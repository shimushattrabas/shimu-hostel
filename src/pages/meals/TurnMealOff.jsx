import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOff({ onBack, apiBase, compact, showBack, enabled, config = MEAL_PAGES.off }) {
  return (
    <UpcomingMealRequests
      config={config}
      mode="off"
      onBack={onBack}
      apiBase={apiBase}
      compact={compact}
      showBack={showBack}
      enabled={enabled}
    />
  );
}

export default TurnMealOff;
