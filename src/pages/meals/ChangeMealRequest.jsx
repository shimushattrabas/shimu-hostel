import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function ChangeMealRequest({ onBack }) {
  return (
    <UpcomingMealRequests
      config={MEAL_PAGES.change}
      mode="change"
      onBack={onBack}
    />
  );
}

export default ChangeMealRequest;
