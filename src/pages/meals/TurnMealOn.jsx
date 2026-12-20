import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOn({ onBack }) {
  return (
    <UpcomingMealRequests
      config={MEAL_PAGES.on}
      mode="on"
      onBack={onBack}
    />
  );
}

export default TurnMealOn;
