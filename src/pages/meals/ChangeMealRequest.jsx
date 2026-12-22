import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function ChangeMealRequest({ onBack, apiBase, compact, showBack, enabled, config = MEAL_PAGES.change }) {
  return (
    <UpcomingMealRequests
      config={config}
      mode="change"
      onBack={onBack}
      apiBase={apiBase}
      compact={compact}
      showBack={showBack}
      enabled={enabled}
    />
  );
}

export default ChangeMealRequest;
