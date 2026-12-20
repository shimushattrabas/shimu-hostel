import UpcomingMealRequests from "./UpcomingMealRequests";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOff({ onBack }) {
  return (
    <UpcomingMealRequests
      config={MEAL_PAGES.off}
      mode="off"
      onBack={onBack}
    />
  );
}

export default TurnMealOff;
