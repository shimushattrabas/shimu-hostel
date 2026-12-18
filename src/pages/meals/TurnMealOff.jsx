import MealTogglePage from "./MealTogglePage";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOff({ onBack }) {
  return (
    <MealTogglePage
      config={MEAL_PAGES.off}
      mode="off"
      onBack={onBack}
    />
  );
}

export default TurnMealOff;
