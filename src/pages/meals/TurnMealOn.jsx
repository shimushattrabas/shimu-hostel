import MealTogglePage from "./MealTogglePage";
import { MEAL_PAGES } from "./mealPagesConfig";

function TurnMealOn({ onBack }) {
  return (
    <MealTogglePage
      config={MEAL_PAGES.on}
      mode="on"
      onBack={onBack}
    />
  );
}

export default TurnMealOn;
