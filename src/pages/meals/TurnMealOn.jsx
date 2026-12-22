import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOn({ onBack, apiBase, compact, showBack, enabled, config = MEAL_PAGES.on }) {
  return (
    <UpcomingMealRequests
      config={config}
      mode="on"
      onBack={onBack}
      apiBase={apiBase}
      compact={compact}
      showBack={showBack}
      enabled={enabled}
    />
  );
}

export default TurnMealOn;
